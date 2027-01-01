// The tab side of headless services (clay.use("service:<slug>")): a page Hyperclay
// Desktop serves calls an installed service by the ops it declares. Calls are short
// POSTs; every call of the page hears its progress and result on one event
// stream per tab, so a page calling several services never uses up the browser's
// connections. Hyperclay Desktop checks everything again: nothing here is a security
// boundary.

// SLOTS bound how many calls a tab has open at once, so a page that calls
// services heavily never starves the save lane or live sync, which hold
// connections of their own.
const SLOTS = { call: 2, meta: 1 };
// RECONNECT_WAITS are the pauses before each try to reopen the event stream.
// When every try fails, Hyperclay Desktop is gone and waiting calls end as host-stopped.
const RECONNECT_WAITS = [250, 1000, 2000, 4000, 8000];
// HELLO_WAIT is how long a fresh stream may take to say hello.
const HELLO_WAIT = 10000;
// IDLE_CLOSE_MS is how long an idle event stream stays open after the last call
// finishes before closing so idle tabs do not hold an HTTP/1.1 connection.
const IDLE_CLOSE_MS = 5000;

export const SERVICE_SLUG_RE = /^[a-z][a-z0-9-]{1,30}[a-z0-9]$/;

export class ServiceError extends Error {
  constructor(code, message) {
    super(message || code || "The service call failed.");
    this.name = "ServiceError";
    this.code = code || "service_failed";
  }
}

const clients = new Map();

// pageService is the tab's handle for one installed service, or null when the
// host cannot describe it. The describe probe is passive: it never opens the
// event stream and never asks the person anything.
// onRefused, when given, hears why the host refused (clay.use's console note).
export async function pageService(post, slug, onRefused) {
  let client = clients.get(post);
  if (!client) {
    client = makeTabServiceClient(post);
    clients.set(post, client);
  }
  let info;
  try {
    info = await client.describe(slug);
  } catch (error) {
    onRefused?.(`service:${slug}`, error);
    return null;
  }
  if (!info || typeof info.name !== "string" || !Array.isArray(info.ops)) return null;
  const ops = Object.freeze(info.ops.map(String));
  return Object.freeze({
    name: info.name,
    summary: typeof info.summary === "string" ? info.summary : "",
    ops,
    call: (op, args = {}, opts = {}) => client.invoke(info.name, op, args, opts),
  });
}

function newServiceId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function makeTabServiceClient(post) {
  const eventsURL = post.replace("/_/service-call/", "/_/service-events/");
  const headers = () => ({ "Content-Type": "application/json", "Document-URL": location.href });

  const slots = { call: { open: 0, waiting: [] }, meta: { open: 0, waiting: [] } };
  function releaseSlot(slot) {
    while (slot.waiting.length > 0) {
      const next = slot.waiting.shift();
      if (next.onAbort) next.signal.removeEventListener("abort", next.onAbort);
      if (next.signal?.aborted) {
        next.reject(new ServiceError("cancelled", "The call was cancelled."));
        continue;
      }
      // Hand the open slot directly to the next queued caller so a fresh call
      // cannot jump ahead and open an extra concurrent POST.
      next.resolve();
      return;
    }
    slot.open--;
  }

  async function postJSON(kind, payload, signal) {
    if (signal?.aborted) throw new ServiceError("cancelled", "The call was cancelled.");
    const slot = slots[kind];
    if (slot.open >= SLOTS[kind]) {
      await new Promise((resolve, reject) => {
        const waiter = { resolve, reject, signal, onAbort: null };
        if (signal) {
          waiter.onAbort = () => {
            const at = slot.waiting.indexOf(waiter);
            if (at >= 0) {
              slot.waiting.splice(at, 1);
              reject(new ServiceError("cancelled", "The call was cancelled."));
            }
          };
          signal.addEventListener("abort", waiter.onAbort, { once: true });
        }
        slot.waiting.push(waiter);
      });
    } else {
      slot.open++;
    }
    if (signal?.aborted) {
      releaseSlot(slot);
      throw new ServiceError("cancelled", "The call was cancelled.");
    }
    try {
      let res;
      try {
        res = await fetch(post, {
          method: "POST",
          credentials: "same-origin",
          headers: headers(),
          body: JSON.stringify(payload),
          signal,
        });
      } catch {
        if (signal?.aborted) throw new ServiceError("cancelled", "The call was cancelled.");
        throw new ServiceError("host_stopped", "Hyperclay Desktop is not running.");
      }
      const reply = await res.json().catch(() => null);
      if (reply?.ok === true) return reply.value;
      throw new ServiceError(reply?.code || "service_failed", reply?.message);
    } finally {
      releaseSlot(slot);
    }
  }

  // watched holds the calls this tab waits on, by id. A call is started once
  // Hyperclay Desktop answered its invoke POST; before that the host does not know it,
  // so a reconnect must not ask for its result.
  const watched = new Map();

  let listening = null;
  let currentStream = null;
  let idleTimer = null;
  let failures = 0;
  let dropped = false;

  function cancelIdleClose() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  }

  function scheduleIdleClose() {
    if (watched.size > 0 || !currentStream || idleTimer) return;
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (watched.size > 0 || !currentStream) return;
      const s = currentStream;
      s.idle = true;
      currentStream = null;
      listening = null;
      s.stop.abort();
      s.reader?.cancel().catch(() => {});
    }, IDLE_CLOSE_MS);
  }

  function closeStream() {
    cancelIdleClose();
    if (!currentStream) return;
    const s = currentStream;
    s.idle = true;
    currentStream = null;
    listening = null;
    s.stop.abort();
    s.reader?.cancel().catch(() => {});
  }

  function watch(id, onProgress) {
    cancelIdleClose();
    const w = { onProgress, started: false, missed: false, settled: false };
    w.done = new Promise((resolve, reject) => {
      w.resolve = (value) => {
        if (w.settled) return;
        w.settled = true;
        watched.delete(id);
        scheduleIdleClose();
        resolve(value);
      };
      w.reject = (error) => {
        if (w.settled) return;
        w.settled = true;
        watched.delete(id);
        scheduleIdleClose();
        reject(error);
      };
    });
    watched.set(id, w);
    return w;
  }

  // recover asks the host for a started call's result and ends the call's
  // promise. A call still running keeps waiting for its result frame; anything
  // else the host answers ends the call.
  function recover(id, w) {
    return postJSON("meta", { type: "result", id }).then(
      (value) => w.resolve(value),
      (error) => {
        if (error?.code !== "running") w.reject(error);
      },
    );
  }

  function dispatch(e) {
    const w = watched.get(String(e.id));
    if (!w) return;
    if (e.type === "progress") {
      try {
        w.onProgress?.(e.data);
      } catch (error) {
        console.error(error);
      }
    } else if (e.type === "result") {
      if (e.ok === true) w.resolve(e.value);
      else w.reject(new ServiceError(e.code || "service_failed", e.message));
    }
  }

  // listening resolves once the host said hello on a fresh stream. After any
  // drop, the first hello asks for the result of every started call, since
  // progress and results sent while the stream was closed are gone.
  function listen() {
    if (listening) return listening;
    listening = new Promise((ready, fail) => {
      let said = false;
      const stop = new AbortController();
      const stream = { stop, idle: false, reader: null };
      currentStream = stream;
      const late = setTimeout(() => {
        if (!said) stop.abort();
      }, HELLO_WAIT);
      (async () => {
        const res = await fetch(eventsURL, { credentials: "same-origin", headers: { "Document-URL": location.href }, signal: stop.signal });
        if (!res.ok || !res.body) throw new Error("refused");
        const reader = res.body.getReader();
        stream.reader = reader;
        if (stream.idle) {
          reader.cancel().catch(() => {});
          return;
        }
        const decoder = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) return;
          buf += decoder.decode(value, { stream: true });
          let nl;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl);
            buf = buf.slice(nl + 1);
            let e;
            try {
              e = JSON.parse(line);
            } catch {
              continue;
            }
            if (e?.type === "hello") {
              said = true;
              clearTimeout(late);
              failures = 0;
              ready();
              if (dropped) {
                dropped = false;
                for (const [id, w] of [...watched]) {
                  if (w.started) recover(id, w);
                  else w.missed = true;
                }
              }
            } else if (e?.type === "lagged") {
              reader.cancel().catch(() => {});
              return;
            } else if (e && typeof e === "object") {
              dispatch(e);
            }
          }
        }
      })()
        .catch(() => {})
        .finally(() => {
          clearTimeout(late);
          if (currentStream === stream) {
            currentStream = null;
            listening = null;
          }
          if (stream.idle) {
            if (!said) fail(new ServiceError("host_stopped", "Hyperclay Desktop is not running."));
            return;
          }
          dropped = true;
          if (!said) {
            failures++;
            fail(new ServiceError("host_stopped", "Hyperclay Desktop is not running."));
          }
          reconnect();
        });
    });
    return listening;
  }

  // reconnect reopens the stream while this tab waits on calls. When Hyperclay Desktop
  // stays unreachable, every waiting call ends as host-stopped.
  function reconnect() {
    if (watched.size === 0) return;
    if (failures > RECONNECT_WAITS.length) {
      failures = 0;
      for (const w of [...watched.values()]) w.reject(new ServiceError("host_stopped", "Hyperclay Desktop is not running."));
      return;
    }
    setTimeout(() => {
      if (watched.size > 0 && !listening) listen().catch(() => {});
    }, RECONNECT_WAITS[Math.min(failures, RECONNECT_WAITS.length - 1)]);
  }

  function invoke(slug, op, args = {}, opts = {}) {
    if (typeof op !== "string" || op.length === 0) return Promise.reject(new TypeError("Pass an op name to service.call."));
    const signal = opts?.signal;
    if (signal?.aborted) return Promise.reject(new ServiceError("cancelled", "The call was cancelled."));
    if (args != null && (typeof args !== "object" || Array.isArray(args))) return Promise.reject(new TypeError("Service args must be an object."));
    const id = newServiceId();
    const w = watch(id, typeof opts?.onProgress === "function" ? opts.onProgress : null);
    const reqAC = new AbortController();
    const onAbort = () => {
      if (w.started) {
        postJSON("meta", { type: "cancel", id }).catch(() => {});
      } else {
        reqAC.abort();
        w.reject(new ServiceError("cancelled", "The call was cancelled."));
      }
    };
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
      w.done.finally(() => signal.removeEventListener("abort", onAbort)).catch(() => {});
    }
    const payload = {
      type: "invoke",
      id,
      service: slug,
      op,
      args: args ?? {},
      timeoutMs: Number.isFinite(opts?.timeoutMs) && opts.timeoutMs > 0 ? Math.floor(opts.timeoutMs) : undefined,
    };
    listen()
      .then(() => {
        if (signal?.aborted || reqAC.signal.aborted) throw new ServiceError("cancelled", "The call was cancelled.");
        return postJSON("call", payload, reqAC.signal);
      })
      .then(
        () => {
          if (signal?.aborted) {
            postJSON("meta", { type: "cancel", id }).catch(() => {});
            return;
          }
          w.started = true;
          if (w.missed) recover(id, w);
        },
        (error) => w.reject(error),
      );
    return w.done;
  }

  return { describe: (slug) => postJSON("meta", { type: "describe", service: slug }), invoke, close: closeStream };
}

// Tests only.
export function resetPageServices() {
  for (const client of clients.values()) client.close();
  clients.clear();
}
