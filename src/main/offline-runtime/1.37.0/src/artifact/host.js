import { createFastLane } from "../live/fast-lane.js";
import { serverTransport } from "../live/server-lane.js";
import { LIVE_EVENTS, streamClosed, streamEvent, streamOpened } from "../live/stream-bridge.js";
import { STORE } from "./shared.js";
import { newId } from "./id.js";

const META_MS = 6000;
const RETRY_MS = 1000;
const RETRY_MAX_MS = 30_000;
const LOOK_MS = 5000;
const LOOK_QUIET_MS = 30_000;
const HIDDEN_MS = 5000;
const RELOAD_MS = 10_000;
const TICK_MS = 15_000;
const ASLEEP_MS = 90_000; // a browser runs the timers of a hidden tab once a minute

// An answer that says nothing about this page: the host is busy, starting, or was not reached in time.
const isPassing = (status) => status >= 500 || status === 408 || status === 425 || status === 429;

// What the host says about this page. null: there is no host here that knows live data. undefined: it did not answer, and
// it may have the data of this page, so nobody may take over.
async function askHost() {
  if (!/^https?:$/.test(location.protocol)) return null;
  try {
    const response = await fetch("/_/meta", { headers: { "Document-URL": location.href }, credentials: "same-origin", redirect: "manual", signal: AbortSignal.timeout?.(META_MS) });
    if (isPassing(response.status)) return undefined;
    if (!response.ok) return null;
    const meta = await response.json().catch(() => null);
    return typeof meta?.spec === "number" && meta.extensions?.includes("live-data") ? meta : null;
  } catch {
    return undefined;
  }
}

// Somebody who may only read is in no room and hears nothing, so the page asks: often for a minute after a change, seldom
// after that, and never while nobody looks at it. A host that does not answer this keeps the page as it was opened.
function lookAgain({ store }) {
  let etag = null;
  let changed = Date.now();
  let timer = null;
  async function look() {
    clearTimeout(timer);
    timer = null;
    if (document.hidden) return;
    let wait = LOOK_QUIET_MS;
    try {
      const response = await fetch("/_/sync/data?store=" + STORE, { headers: { "Document-URL": location.href, ...(etag && { "If-None-Match": etag }) }, credentials: "same-origin", redirect: "manual" });
      if (response.status >= 400 && !isPassing(response.status)) return document.removeEventListener("visibilitychange", look);
      if (response.status === 200) {
        const value = await response.json();
        etag = response.headers.get("ETag");
        changed = Date.now();
        store.rebase(value, { through: store.mark });
      }
      if (response.status < 400 && Date.now() - changed < 60_000) wait = LOOK_MS;
    } catch {}
    timer ??= setTimeout(look, wait);
  }
  document.addEventListener("visibilitychange", look);
  look();
}

// Somebody put other data in the place of what this tab holds, such as an older version with its own entries. Many pages
// write back what they miss, and that would undo it, so the page is loaded again. The host counts such changes in
// `replaced`. A person may stay when the browser asks, and is then asked again.
function loadsAgain(transport) {
  let known = null;
  let asked = 0;
  function isOver(state) {
    if (typeof state?.epoch !== "string") return false;
    const now = state.replaced ?? 0;
    known ??= now;
    if (now <= known) return false;
    if (Date.now() - asked > RELOAD_MS) {
      asked = Date.now();
      location.reload();
    }
    return true;
  }
  return {
    ...transport,
    start: (handlers) => transport.start({ ...handlers, state: (state) => isOver(state) || handlers.state(state) }),
    async fetchState(...args) {
      const state = await transport.fetchState(...args);
      return isOver(state) ? null : state;
    },
  };
}

/** Finds out who keeps the data of this page, and joins the room that puts its changes in order. */
export function joinHost(shared) {
  const { store, become } = shared;
  const clientId = newId();
  let lane = null;
  let source = null;
  let turn = 0;
  let resting = false;
  let hiddenTimer = null;

  function onlyRead() {
    become("viewer");
    lookAgain(shared);
  }

  function join() {
    let noStore = false;
    lane = createFastLane({
      transport: loadsAgain(serverTransport({ keepalive: true })),
      entries: new Map([[STORE, { store }]]),
      taken: () => become("room"),
      // The host has a room for this page and no such tag in it, or none any more, so it cannot keep this data.
      onLeave(name, { epoch }) {
        if (!epoch || lane.status.stopped || (shared.where !== "starting" && lane.roomBound(name) && !noStore)) return;
        become("browser");
        lane.stop();
      },
      onStop() {
        close();
        if (shared.where !== "browser") onlyRead();
      },
    });
    store.onDelivery(({ phase, code }) => { if (phase === "left") noStore = code === "no-store"; });
    store.onLocal((ops) => {
      if (resting) open();
      lane.local(STORE, ops, store.mark);
    });
    lane.start();
  }

  function close() {
    turn += 1;
    streamClosed();
    source?.close();
    source = null;
  }

  async function open(delay = RETRY_MS) {
    const mine = (turn += 1);
    resting = false;
    const later = (ms = delay) => setTimeout(() => { if (mine === turn) open(Math.min(ms * 2, RETRY_MAX_MS)); }, ms);
    const meta = await askHost();
    if (mine !== turn) return;
    if (meta === undefined || (meta === null && lane)) return later();
    const { writable = meta === null, owner = false, people } = meta?.document ?? {};
    shared.meet({ id: people?.me?.id, owner, writable, people: [people?.me, ...(people?.members ?? [])].filter(Boolean) });
    if (meta === null) return become("browser");
    if (!writable) return lane ? lane.stop() : onlyRead();
    if (!lane) join();
    let wait = delay;
    const query = new URLSearchParams({ "document-url": location.href, lane: "live", "resume-id": clientId, "client-id": clientId });
    const stream = new EventSource("/_/sync?" + query);
    source = stream;
    stream.onopen = () => {
      wait = RETRY_MS;
      streamOpened({ clientId, lane: "live" });
    };
    // A browser opens a stream again by itself, except after an answer such as 403 or 503.
    stream.onerror = () => {
      streamClosed();
      if (stream.readyState === EventSource.CLOSED) later(wait);
    };
    for (const type of LIVE_EVENTS) stream.addEventListener(type, (event) => streamEvent(type, JSON.parse(event.data)));
    if (document.hidden) shownOrHidden();
  }

  function rest() {
    if (!source) return;
    close();
    resting = true;
  }

  // Without HTTP/2 a browser has six connections for one address, and a stream holds one of them. So a tab nobody looks
  // at gives its stream back, as live sync does, and reads what is new when it is shown.
  function shownOrHidden() {
    clearTimeout(hiddenTimer);
    if (document.hidden) hiddenTimer = setTimeout(() => (shared.unfinished ? shownOrHidden() : rest()), HIDDEN_MS);
    else if (resting) open();
  }

  // A stream can die without a word, while a laptop sleeps or when the network changes.
  function reopen() {
    if (source?.readyState !== EventSource.OPEN) return;
    close();
    open();
  }
  let tick = Date.now();
  setInterval(() => {
    const slept = Date.now() - tick > ASLEEP_MS;
    tick = Date.now();
    if (slept) reopen();
  }, TICK_MS);
  window.addEventListener("online", reopen);
  document.addEventListener("visibilitychange", shownOrHidden);
  window.addEventListener("pagehide", rest);
  window.addEventListener("pageshow", shownOrHidden);

  open();
}
