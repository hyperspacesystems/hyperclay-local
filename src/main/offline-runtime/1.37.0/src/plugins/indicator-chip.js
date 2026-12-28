// The save chip's drawing: loaded at the person's first input or the first save state,
// so a page nobody edits never pays for the surface it is drawn with.
import { set, style } from "../lib/hostile-css.js";
import { bevelButton, bevelSurface, bevelText, pageScheme, paintLook } from "../ui/bevel-controls.js";
import { TOKENS, FONT_SANS } from "../ui/bevel.js";
import { saidByHost, saveFeedback, FAILURE_CLAIMED } from "../core/save-feedback.js";

const UNSAVED_TOOLS = Symbol.for("clay.unsavedTools");

// No 'conflict' here on purpose. core/conflict-notice.js owns that state now,
// and it ships in every document rather than only the ones that turned this chip on.
// Both listen to clay:save-conflict, so keeping a label here put a chip in the corner
// saying the same thing as the bar at the same moment. Dropping it from this side
// leaves core unaware that this plugin exists, which is the direction that
// dependency has to point.
const LABELS = {
  error: "Couldn't save",
  offline: "Offline, will retry",
  blocked: "Can't save here",
  unavailable: "Can't save changes",
  stalled: "Saving, still retrying",
  browser: "Changes are only stored in this browser",
  reload: "Page updated, reload to keep editing",
  unsaved: "Not saved yet",
  "too-large": "Change too large to save",
  full: "Page is full, can't save changes",
};

// The page's states that are no failure: a file opened from disk, kept in this browser, a
// page changed again outside the editor, and unsaved edits on a manual-save page. They show
// beside clay-ui's toasts, in the surface's own colours.
const CALM = new Set(["browser", "reload", "unsaved"]);
// A state no later save state may clear or cover: only the page that drew it takes it down
// (standDown), or the chip goes with its plugin (remove).
const PINNED = new Set(["reload", "too-large", "full"]);
const CALM_LOOK = [
  `background:${TOKENS.surface}`,
  `color:${TOKENS.ink}`,
  `border-color:${TOKENS["line-2"]}`,
];

// The chip has words only for a save that did not go through or a manual-save page waiting
// to be saved. A save on its way takes down an unsaved reminder, leaves a standing failure
// up, and a save that landed takes the chip down. The block editor's retrying takes down a
// plain "Couldn't save" (it keeps trying on its own and says so here if that runs long) but
// leaves "Offline, will retry" up, which is still true and says more.
const QUIET = new Set(["saving", "pending", "acknowledged"]);
const CLEARS = new Set(["saved", "checkpointed"]);

const ALARM = [
  `background:${TOKENS["ox-soft"]}`,
  `color:${TOKENS.ox}`,
  `border-color:color-mix(in srgb, ${TOKENS.ox} 28%, ${TOKENS["ox-soft"]})`,
];

// Somebody who may no longer edit: their link was turned off, or they were taken out of a team.
const REVOKED = "You can no longer edit this page. Download a copy to keep your changes.";
const wordsOf = (state, detail) => (state === "blocked" && detail?.code === "revoked" ? REVOKED : (state === "error" && saidByHost(detail).detail) || LABELS[state]);

const UNSAVED_WAIT_MS = 3000;
const domSavesOnItsOwn = () =>
  typeof document === "undefined" ||
  Boolean(
    document.documentElement?.hasAttribute?.("autosave") ||
      document.documentElement?.hasAttribute?.("clay-autosave") ||
      document.querySelector?.("article[data-blockeditor], [data-sheet], [clay~='live'][merge]"),
  );
const savesOnItsOwn = (tools) =>
  domSavesOnItsOwn() || tools.autosaveActive() || tools.pageLiveState() !== null;

let el = null;
let pinned = null;
let waiting = 0;
let cleanCheck = 0;
let unsavedListeners = null;
let stopMutationWatch = null;
let activeTools = null;

function disarmUnsavedWatch() {
  clearTimeout(waiting);
  waiting = 0;
  clearTimeout(cleanCheck);
  cleanCheck = 0;
  unsavedListeners?.abort();
  unsavedListeners = null;
  stopMutationWatch?.();
  stopMutationWatch = null;
}

function armUnsavedWatch(tools) {
  if (unsavedListeners || typeof document === "undefined") return;
  activeTools = tools;
  unsavedListeners = new AbortController();
  const { signal } = unsavedListeners;
  const onClean = () => {
    if (el?.dataset.state === "unsaved") hide();
    disarmUnsavedWatch();
  };
  const onConflict = () => {
    clearTimeout(waiting);
    waiting = 0;
    clearTimeout(cleanCheck);
    cleanCheck = 0;
    if (el?.dataset.state === "unsaved") hide();
  };
  const onActivity = () => {
    if (typeof document === "undefined") return;
    if (el?.dataset.state === "unsaved") {
      clearTimeout(cleanCheck);
      cleanCheck = setTimeout(() => {
        cleanCheck = 0;
        if (typeof document !== "undefined" && el?.dataset.state === "unsaved" && !tools.hasUnsavedChanges()) hide();
      }, 120);
    } else if (!el?.dataset.state) {
      scheduleWait(tools);
    }
  };
  document.addEventListener("clay:clean", onClean, { signal });
  document.addEventListener("clay:save-conflict", onConflict, { signal });
  document.addEventListener("input", onActivity, { capture: true, signal });
  document.addEventListener("change", onActivity, { capture: true, signal });
  document.addEventListener("keyup", onActivity, { capture: true, signal });
  stopMutationWatch = tools.Mutation.onAnyChange({ omitChangeDetails: true, require: "dirty" }, onActivity);
}

function scheduleWait(tools) {
  clearTimeout(waiting);
  waiting = 0;
  if (savesOnItsOwn(tools) || tools.isDraftMode() || tools.learnedHostWritable() === false) {
    disarmUnsavedWatch();
    return;
  }
  armUnsavedWatch(tools);
  let rev = tools.gateRevision();
  queueMicrotask(() => {
    rev = tools.gateRevision();
  });
  waiting = setTimeout(() => {
    waiting = 0;
    if (savesOnItsOwn(tools) || tools.isDraftMode() || tools.learnedHostWritable() === false || !tools.unsavedForHost()) {
      disarmUnsavedWatch();
      return;
    }
    if (!tools.gestureSeen() || tools.gateRevision() !== rev || tools.isSaveInProgress()) return scheduleWait(tools);
    if (el?.dataset.state || document.documentElement.getAttribute("savestatus") === "conflict") return;
    if (tools.hasUnsavedChanges()) paint("unsaved", { action: { label: "Save", save: true } });
  }, UNSAVED_WAIT_MS);
}

function waitForSave(key) {
  clearTimeout(waiting);
  waiting = 0;
  if (domSavesOnItsOwn()) {
    disarmUnsavedWatch();
    return;
  }
  const tools = globalThis[UNSAVED_TOOLS];
  if (!tools || (key && tools.key !== key)) return;
  if (typeof document !== "undefined") scheduleWait(tools);
}

function ensure() {
  // Looked up on every call, never trusted once detached: a live-sync morph or a
  // caller can empty the body, and a detached chip would swallow every later state.
  if (el && el.isConnected) return el;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el = bevelSurface("div", [
    "position:fixed", "right:16px", "bottom:16px", "z-index:2147483000",
    "display:flex", "align-items:center", "gap:10px", "max-width:min(420px,calc(100vw - 32px))",
    "padding:4px 12px", `font:500 13px/1.6 ${FONT_SANS}`,
    "opacity:0", `transition:${reduced ? "none" : "opacity .25s"}`, "pointer-events:none",
    `color-scheme:${pageScheme()}`,
  ]);
  el.setAttribute("data-clay-indicator", "");
  el.setAttribute("role", "status");
  document.body.appendChild(el);
  return el;
}

function hide() {
  if (!el) return;
  set(el, "opacity", "0");
  el.textContent = "";
  delete el.dataset.state;
}

// Another notice is already saying this, so the chip says nothing: two save notices at once
// read as one problem reported twice.
export function standDown() {
  pinned = null;
  hide();
}

// The words, and the one button a state may carry: the chip itself never takes the
// pointer, only its button does.
// Bevel sizes a button for touch itself on coarse pointers and narrow screens; elsewhere
// the chip's button keeps the desktop floor.
const touchSized = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse), (max-width: 760px)").matches;

function buttonsOf(state, detail) {
  if (Array.isArray(detail?.actions)) return detail.actions.filter(Boolean);
  if (state === "error") return saidByHost(detail).actions;
  return detail?.action ? [detail.action] : [];
}

function draw(node, text, actions) {
  const multi = actions.length > 1;
  node.replaceChildren(bevelText("span", multi ? ["color:inherit", "margin-right:4px"] : ["color:inherit"], text));
  set(node, "gap", multi ? "6px" : "10px");
  set(node, "padding", actions.length ? "3px 3px 3px 12px" : "4px 12px");
  if (!actions.length) return;
  const extra = touchSized() ? ["pointer-events:auto"] : ["min-height:28px", "pointer-events:auto"];
  for (const action of actions) {
    const button = bevelButton(action.label, { small: true, onClick: action.onClick, extra });
    if (action.save) button.setAttribute("trigger-save", "");
    node.append(button);
  }
}

function paint(state, detail) {
  const node = ensure();
  draw(node, wordsOf(state, detail), buttonsOf(state, detail));
  node.dataset.state = state;
  style(node, CALM.has(state) ? CALM_LOOK : ALARM);
  paintLook(node, { background: null });
  set(node, "opacity", "1");
  pinned = PINNED.has(state) ? { state, detail } : null;
}

// True while a pinned state holds the chip; a chip a morph took out of the page is drawn again.
function held() {
  if (!pinned) return false;
  if (!el?.isConnected) paint(pinned.state, pinned.detail);
  return true;
}

// True when the state leaves nothing to draw.
function settled(state) {
  if (QUIET.has(state)) {
    if (state === "saving") {
      clearTimeout(waiting);
      waiting = 0;
      if (el?.dataset.state === "unsaved") hide();
    }
    return true;
  }
  if (CLEARS.has(state)) {
    hide();
    if (activeTools && !domSavesOnItsOwn()) scheduleWait(activeTools);
    return true;
  }
  if (state === "retrying") {
    if (el?.dataset.state === "error") hide();
    return true;
  }
  return !LABELS[state];
}

export function show(state, detail) {
  if (state === "unsaved") return waitForSave(detail);
  if (held() || settled(state)) return;
  // Read here, after every listener has seen the event, so the order they subscribed in
  // does not matter. The block editor reports a failure it claimed as its own page state;
  // an offline save it claimed is still this chip's to say, and clay-ui leaves it alone.
  const claimed = Boolean(detail?.[FAILURE_CLAIMED]);
  if ((state === "error" || state === "blocked") && claimed) return;
  // A failed or offline save is the persistent toast's to report when clay-ui is loaded.
  // Blocked is the exception: the page cannot save at all, so the chip stays even beside
  // the generic toast.
  if (saveFeedback.toasts && !claimed && state !== "blocked") {
    hide();
    return;
  }
  paint(state, detail);
}

// The block editor's own states (plugins/page.js): its save problems show here and
// nowhere else, whatever else the page loaded.
export function showPage(detail) {
  const state = detail?.state;
  if (held()) return;
  if (detail?.noticed) return hide();
  if (settled(state)) return;
  if (state === "stalled" && el?.dataset.state === "offline") return;
  paint(state, detail);
}

export function remove() {
  disarmUnsavedWatch();
  activeTools = null;
  pinned = null;
  el?.remove();
  el = null;
}
