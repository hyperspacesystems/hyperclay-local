// The save chip's drawing: loaded at the person's first input or the first save state,
// so a page nobody edits never pays for the surface it is drawn with.
import { set, style } from "../lib/hostile-css.js";
import { bevelButton, bevelSurface, bevelText, pageScheme, paintLook } from "../ui/bevel-controls.js";
import { TOKENS, FONT_SANS } from "../ui/bevel.js";
import { saveFeedback, FAILURE_CLAIMED } from "../core/save-feedback.js";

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
  "too-large": "Change too large to save",
  full: "Page is full, can't save changes",
};

// The page's states that are no failure: a file opened from disk, kept in this browser, and a
// page changed again outside the editor, whose typing is already kept. They show beside
// clay-ui's toasts, in the surface's own colours.
const CALM = new Set(["browser", "reload"]);
// A state no later save state may clear or cover: only the page that drew it takes it down
// (standDown), or the chip goes with its plugin (remove).
const PINNED = new Set(["reload", "too-large", "full"]);
const CALM_LOOK = [
  `background:${TOKENS.surface}`,
  `color:${TOKENS.ink}`,
  `border-color:${TOKENS["line-2"]}`,
];

// The chip has words only for a save that did not go through. A save on its way says
// nothing and leaves a standing failure up, and a save that landed takes the chip down.
// The block editor's retrying takes down a plain "Couldn't save" (it keeps trying on its
// own and says so here if that runs long) but leaves "Offline, will retry" up, which is
// still true and says more.
const QUIET = new Set(["saving", "pending", "acknowledged"]);
const CLEARS = new Set(["saved", "checkpointed"]);

const ALARM = [
  `background:${TOKENS["ox-soft"]}`,
  `color:${TOKENS.ox}`,
  `border-color:color-mix(in srgb, ${TOKENS.ox} 28%, ${TOKENS["ox-soft"]})`,
];

let el = null;
let pinned = null;

function ensure() {
  // Looked up on every call, never trusted once detached: a live-sync morph or a
  // caller can empty the body, and a detached chip would swallow every later state.
  if (el && el.isConnected) return el;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el = bevelSurface("div", [
    "position:fixed", "right:16px", "bottom:16px", "z-index:2147483000",
    "display:flex", "align-items:center", "gap:10px",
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

function buttonsOf(detail) {
  if (Array.isArray(detail?.actions)) return detail.actions.filter(Boolean);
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
    node.append(bevelButton(action.label, { small: true, onClick: action.onClick, extra }));
  }
}

function paint(state, detail) {
  const node = ensure();
  draw(node, LABELS[state], buttonsOf(detail));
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
  if (QUIET.has(state)) return true;
  if (CLEARS.has(state)) {
    hide();
    return true;
  }
  if (state === "retrying") {
    if (el?.dataset.state === "error") hide();
    return true;
  }
  return !LABELS[state];
}

export function show(state, detail) {
  if (held() || settled(state)) return;
  // Read here, after every listener has seen the event, so the order they subscribed in
  // does not matter. The block editor reports a failure it claimed as its own page state;
  // an offline save it claimed is still this chip's to say, and clay-ui leaves it alone.
  const claimed = Boolean(detail?.[FAILURE_CLAIMED]);
  if (state === "error" && claimed) return;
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
  pinned = null;
  el?.remove();
  el = null;
}
