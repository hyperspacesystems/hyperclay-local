// clay.start(name, fn): app code that keeps up with its file. Each call that runs gives fn
// a version of the app. When live sync runs a changed copy of the app's script, its
// clay.start call becomes the next version: ClayJS stops the running one (aborts
// app.signal, runs app.cleanup functions last first, removes what app.editorUI marked,
// and the effects and save hooks it registered stop with the signal) and starts the
// new one, with no reload. Only a version that used app (app.signal, app.cleanup or
// app.editorUI) is ever stopped: an app that never did holds listeners ClayJS cannot
// remove, so it keeps its old code and the change is reported as stale instead.
//
// Calls made while a merge runs its scripts wait for settleMerge, inside the merge's
// mutation pause, so the new version starts after the merge has placed every node and
// before clay:sync-applied. A swap waits while someone is mid-gesture in the old
// version's editor UI, for at most appVersionOptions.waitMs, and for a running entry or
// exit with no limit.
//
// app.editSession(open) hands ClayJS the function that opens the app's editor. The edit
// session belongs to the version: registered for the next entry in view, opened in the
// running session in edit, and closed when the version stops. A swap while that editor is
// open asks it to let go first and waits, with no limit, while it holds typing it cannot
// hand over yet. The page's first clay.start calls run before Sap draws the page
// (runEarlyStarts, called by src/loader.js).
import { registerModeParticipant, releaseModeParticipants, modeState } from "../core/is-edit-mode.js";

// waitMs: how long a swap waits for someone to finish in the old version's editor UI.
export const appVersionOptions = { waitMs: 10000 };
// How long a swap an editor refused waits before it asks again, unless the person pauses
// (pointer up, composition end, focus moving) sooner.
const RETRY_MS = 1000;
// An app's editor opens after ClayJS's own (orders 10 to 960) and closes before them.
const APP_SESSION_ORDER = 1000;
const RAPID_SWAPS = 5;
const RAPID_MS = 10000;

const slots = new Map();
// Edit session id -> the version holding it, so two live apps never share one.
const claimed = new Map();
let lifecycle = null;
let merge = null;
let moduleRuns = 0;
let gestures = null;
// Set once the loader runs the page's first clay.start calls (runEarlyStarts).
let earlyStarted = false;

// Shared with lib/effect.js and core/snapshot.js on global keys, not imports (lib/effect.js
// says why): the stack of starting versions' signals, and effect.js's savedWrite.
const STARTING = Symbol.for("clay.startingSignals");
const savedWrite = (records) => globalThis[Symbol.for("clay.savedWrite")]?.(records) ?? null;

const label = (name) => (name ? `clay.start("${name}")` : "clay.start()");
const isModule = (el) => el?.getAttribute?.("type") === "module";
// The notice a person sees when code cannot switch (core/code-notice.js), fetched on first
// need. Every outcome reaches it once it is loaded, so a fixed version can take the bar
// away. A listener that cancels the event draws its own message instead.
const NOTICE_KINDS = new Set(["kept", "failed", "stale"]);
let notices = null;
export function showCodeNotice(handler, detail) {
  if (notices) return notices[handler](detail);
  if (!NOTICE_KINDS.has(detail.kind)) return;
  import("../core/code-notice.js").then(
    (module) => {
      notices = module;
      module[handler](detail);
    },
    (err) => console.error("clayjs: the code notice could not load", err),
  );
}

function emit(detail) {
  const event = new CustomEvent("clay:app-change", { detail, cancelable: true });
  document.dispatchEvent(event);
  if (!event.defaultPrevented) showCodeNotice("onAppChange", detail);
}
const errorDetail = (err) => (err == null ? undefined : { message: String(err?.message ?? err) });

const editing = () => modeState().mode !== "view";
// No entry or exit is running. A refused entry leaves the page `blocked`, which is settled.
const settled = () => ["idle", "blocked"].includes(modeState().phase);
// The mode controller, fetched only when an edit session is open or a transition runs.
const loadLifecycle = async () => (lifecycle ??= await import("../core/mode-lifecycle.js"));
const liveSessions = (version) => !!version && version.sessions.length > 0 && editing();

function paused(fn) {
  const Mutation = window.clay?.Mutation;
  Mutation?.pause();
  try {
    return fn();
  } finally {
    Mutation?.resume();
  }
}

function markEditorUI(el) {
  const tokens = (el.getAttribute("clay") || "").split(/\s+/).filter(Boolean);
  if (!tokens.includes("editor-ui")) el.setAttribute("clay", [...tokens, "editor-ui"].join(" "));
}

function runCleanup(fn) {
  try {
    fn();
  } catch (err) {
    console.error("clay.start: a cleanup function threw:", err);
  }
}

function makeVersion(slot, fn, script) {
  const controller = new AbortController();
  const version = { slot, fn, script, number: ++slot.count, controller, cleanups: [], ui: new Set(), adopted: false, stopped: false, moduleRuns, sessions: [], attached: false, reason: null, joined: null };
  const adopt = () => { version.adopted = true; };
  version.app = Object.create(window.clay, {
    name: { value: slot.name, enumerable: true },
    version: { value: version.number, enumerable: true },
    memory: { value: slot.memory, enumerable: true },
    active: { get: () => !controller.signal.aborted, enumerable: true },
    // Not enumerable: copying app ({ ...app }) must not count as using it.
    signal: { get: () => { adopt(); return controller.signal; } },
    cleanup: {
      value(cleanup) {
        adopt();
        if (version.stopped) runCleanup(cleanup);
        else version.cleanups.push(cleanup);
      },
    },
    editSession: {
      value(open, options = {}) {
        adopt();
        if (typeof open !== "function" && !(slot.internal && options.participant)) throw new TypeError(`${label(slot.name)}: app.editSession needs the function that opens the app's editor`);
        if (version.stopped) return;
        const id = options.participant?.id ?? options.id ?? (slot.name || "app");
        const order = options.participant?.order ?? options.order ?? APP_SESSION_ORDER;
        if (typeof id !== "string" || !id || (!slot.internal && id.startsWith("clay:"))) throw new TypeError(`${label(slot.name)}: app.editSession needs an id that is a non-empty string not starting with "clay:"`);
        if (!Number.isFinite(order)) throw new TypeError(`${label(slot.name)}: app.editSession's order must be a number`);
        const holder = claimed.get(id);
        if (holder && !holder.stopped) throw new TypeError(`${label(slot.name)}: another edit session already uses the id "${id}". Give each app its own name, or pass { id }.`);
        claimed.set(id, version);
        // A version that stopped never opens its editor, even for an entry that collected it first.
        // ClayJS's own editor hands its participant over, so the lifecycle and the slot hold
        // the same object.
        const participant = slot.internal && options.participant ? options.participant : { id, order, prepare: (context) => (version.stopped ? null : open(context)) };
        version.sessions.push(participant);
        if (version.attached) attachOne(version, participant, version.reason);
      },
    },
    editorUI: {
      value(el) {
        adopt();
        markEditorUI(el);
        if (version.stopped) queueMicrotask(() => el.remove());
        else version.ui.add(el);
        return el;
      },
    },
  });
  return version;
}

function stop(version, reason = "code-changed") {
  if (!version || version.stopped) return;
  version.stopped = true;
  // The editor closes first, in the state a mode exit leaves it in: its lease is disposed
  // while the rest of the version still runs, and its id is free for the next version.
  if (version.sessions.length) {
    releaseModeParticipants(version.sessions, { reason, carry: version.slot.internal ? version.slot.memory : undefined });
    for (const { id } of version.sessions) if (claimed.get(id) === version) claimed.delete(id);
  }
  version.controller.abort();
  for (const cleanup of version.cleanups.splice(0).reverse()) runCleanup(cleanup);
  for (const el of version.ui) el.remove();
  version.ui.clear();
}

function moduleScriptOf() {
  const found = [...document.querySelectorAll('script[type="module"]')].filter((s) => s.textContent.includes(".start("));
  return found.length === 1 ? found[0] : null;
}

// Starts fn as the slot's next version. A throw leaves the half-started version as
// slot.current for the caller to stop.
function begin(slot, fn, script) {
  const version = makeVersion(slot, fn, script);
  slot.current = version;
  slot.script = script ?? slot.script ?? (slot.internal ? null : moduleScriptOf());
  slot.next = null;
  const starting = (globalThis[STARTING] ??= []);
  starting.push(version.controller.signal);
  try {
    return { version, result: fn(version.app) };
  } finally {
    starting.pop();
  }
}

// A start that throws leaves nothing running, so the next change to its code starts
// fresh rather than being reported as an app that cannot switch.
function first(slot, fn, script) {
  const reason = slot.count ? "code-changed" : "load";
  let started;
  try {
    started = begin(slot, fn, script);
  } catch (err) {
    stop(slot.current);
    slot.current = null;
    throw err;
  }
  const { version, result } = started;
  attach(version, reason);
  emit({ name: slot.name, version: version.number, kind: "started", reason });
  if (result && typeof result.then === "function") {
    result.then(null, () => {
      if (slot.current !== version) return;
      stop(version);
      slot.current = null;
    });
  }
  return result;
}

function noteRapid(slot) {
  if (slot.internal) return;
  const now = Date.now();
  slot.swapTimes = slot.swapTimes.filter((t) => now - t < RAPID_MS);
  slot.swapTimes.push(now);
  if (slot.swapTimes.length > RAPID_SWAPS && !slot.warnedRapid && window.clay?.isEditMode) {
    slot.warnedRapid = true;
    console.warn(`${label(slot.name)} restarted more than ${RAPID_SWAPS} times in ${RAPID_MS / 1000} seconds. Something rewrites the app's own script on every save; keep changing data in <script type="application/json">, not in the app script.`);
  }
}

function savedWriteWatch(slot) {
  // ClayJS's own editor writes the article as it mounts, on purpose.
  if (slot.internal || window.clay?.isEditMode !== true || slot.warnedWrite) return () => {};
  const observer = new MutationObserver(() => {});
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  return () => {
    const records = observer.takeRecords();
    observer.disconnect();
    const target = records.length ? savedWrite(records) : null;
    if (target) {
      slot.warnedWrite = true;
      console.warn(`${label(slot.name)}: the new version changed saved content while starting. Every open tab runs the start code at the same time when the code changes, so start code should only read the file and draw inside clay="editor-ui" or clay="no-dirty".`);
    }
  };
}

function focusedIn(version) {
  if (!version) return null;
  const active = document.activeElement;
  if (!active || active === document.body) return null;
  for (const el of version.ui) if (el.contains(active)) return active;
  return null;
}

// The caret in a text control or an editable element, as text offsets that survive the
// element being drawn again.
function caretOf(el) {
  try {
    if (typeof el.selectionStart === "number") return { start: el.selectionStart, end: el.selectionEnd };
  } catch {}
  if (!el.isContentEditable && !el.hasAttribute("contenteditable")) return null;
  const selection = document.getSelection?.();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!el.contains(range.startContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(el);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return { start, end: start + range.toString().length };
}

function placeCaret(el, caret) {
  if (!caret) return;
  try {
    if (typeof el.selectionStart === "number") {
      el.setSelectionRange(caret.start, caret.end);
      return;
    }
  } catch {
    return;
  }
  const selection = document.getSelection?.();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let seen = 0;
  let placed = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const next = seen + node.length;
    if (!placed && caret.start <= next) {
      range.setStart(node, caret.start - seen);
      placed = true;
    }
    if (placed && caret.end <= next) {
      range.setEnd(node, caret.end - seen);
      break;
    }
    seen = next;
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

// The record an unsent field belongs to, named the way the unsent plugin names it.
const recordOf = (el) => el.closest("[unsent-key]")?.getAttribute("unsent-key") || el.closest("[data-id]")?.getAttribute("data-id") || null;

// Where the person's focus and caret were, taken before a version stops: in its editor UI
// for a plain swap, anywhere on the page for a swap inside an edit session, whose fields
// are page content the new editor may draw again.
function focusSnapshot(version, anywhere) {
  const el = anywhere ? document.activeElement : focusedIn(version);
  if (!el || el === document.body || el === document.documentElement) return null;
  return {
    el,
    inUI: !!focusedIn(version),
    session: anywhere,
    id: el.id || null,
    name: el.getAttribute("name"),
    unsent: el.getAttribute("unsent"),
    record: el.hasAttribute("unsent") ? recordOf(el) : null,
    tag: el.tagName,
    label: el.getAttribute("aria-label"),
    caret: caretOf(el),
  };
}

// The element that took the place of a focused one the swap removed: the same id, else
// the same name, else the same unsent field of the same record, else the same tag and
// aria-label. Only a single match counts. A control in the editor UI is looked for in the
// new version's editor UI only.
function counterpart(snapshot, version) {
  const roots = snapshot.inUI ? [...version.ui] : [...version.ui, document];
  const find = (selector, test) => {
    for (const root of roots) {
      const found = [...(root.matches?.(selector) ? [root] : []), ...root.querySelectorAll(selector)].filter(test);
      if (found.length) return found.length === 1 ? found[0] : null;
    }
    return null;
  };
  const { id, name, unsent, record, tag, label } = snapshot;
  return (
    (id && find("[id]", (el) => el.id === id)) ||
    (name && find("[name]", (el) => el.getAttribute("name") === name)) ||
    (unsent && find("[unsent]", (el) => el.getAttribute("unsent") === unsent && recordOf(el) === record)) ||
    (label && find("[aria-label]", (el) => el.tagName === tag && el.getAttribute("aria-label") === label)) ||
    null
  );
}

// Focus and caret go back where the person was: on the same element if it survived, else
// on its counterpart. A control in the editor UI keeps its value too, because nothing else
// holds it. Page content never does, and nothing does after a swap inside an edit session:
// the new editor opened on the record and its unsent drafts, which already hold every
// character the old editor's quiesce let go of, so copying a value could only bring back
// older text.
function handOver(snapshot, version) {
  if (!snapshot) return;
  let target = snapshot.el;
  if (target.isConnected) {
    if (document.activeElement === target) return;
  } else {
    target = counterpart(snapshot, version);
    if (!target) return;
    if (snapshot.inUI && !snapshot.session && "value" in snapshot.el && "value" in target) target.value = snapshot.el.value;
  }
  target.focus();
  placeCaret(target, snapshot.caret);
}

function swap(slot, fn, script, reason) {
  const old = slot.current;
  const focused = focusSnapshot(old, false);
  noteRapid(slot);
  stop(old, reason);
  const done = savedWriteWatch(slot);
  let started;
  try {
    started = begin(slot, fn, script);
  } catch (err) {
    done();
    keepOld(slot, old, script, reason, err, focused);
    return;
  }
  done();
  attach(started.version, reason);
  handOver(focused, started.version);
  emit({ name: slot.name, version: started.version.number, kind: "swapped", reason });
  const { result, version } = started;
  if (result && typeof result.then === "function") {
    result.then(null, (err) => {
      if (slot.current === version) paused(() => keepOld(slot, old, script, reason, err));
    });
  }
}

// The new code failed to start: stop what it built and run the previous code again on
// the same memory, with its editor and the person's focus back. The slot keeps the new
// script element, so the next fix is a new version. `held`: as for attach.
function keepOld(slot, old, script, reason, err, focused = null, held = false) {
  stop(slot.current, reason);
  console.error(`${label(slot.name)}: the new code failed to start, so the previous version is running again.`, err);
  const bothFailed = (again) => {
    stop(slot.current, reason);
    slot.current = null;
    console.error(`${label(slot.name)}: the previous code failed to start too. Reload the page.`, again);
    emit({ name: slot.name, version: slot.count, kind: "failed", reason, error: errorDetail(err) });
  };
  let restarted;
  try {
    restarted = begin(slot, old.fn, script);
  } catch (again) {
    bothFailed(again);
    return Promise.resolve({ ok: false });
  }
  const { version, result } = restarted;
  const joined = attach(version, reason, held).then((answer) => {
    if (slot.current !== version) return answer;
    // An editor that cannot open again either leaves the page to a reload, as a start
    // that throws does.
    if (answer.ok) handOver(focused, version);
    else paused(() => bothFailed(answer.message ?? answer.code));
    return answer;
  });
  emit({ name: slot.name, version: version.number, kind: "kept", reason, error: errorDetail(err) });
  if (result && typeof result.then === "function") {
    result.then(null, (again) => {
      if (slot.current === version) paused(() => bothFailed(again));
    });
  }
  return joined;
}

function stale(slot, script, reason) {
  slot.script = script;
  if (!slot.warnedStale) {
    slot.warnedStale = true;
    console.warn(`${label(slot.name)} changed, but its code never uses app.signal, app.cleanup or app.editorUI, so ClayJS cannot stop the old version. Reload to run the new code. To update in place, start with clay.start((app) => ...) and pass { signal: app.signal } to addEventListener.`);
  }
  emit({ name: slot.name, version: slot.current?.number ?? null, kind: "stale", reason });
}

function removed(slot) {
  const version = slot.current;
  slot.waiting = null;
  slot.next = null;
  if (!version.adopted) {
    stale(slot, null, "script-removed");
    return;
  }
  slot.script = null;
  // An open editor is asked to let go first, as for a swap, after the same quiet moment,
  // and a running entry or exit is waited out.
  if (liveSessions(version) || (version.sessions.length && !settled())) {
    const turn = ++slot.turn;
    whenQuiet(slot, () => removeInSession(slot, version, turn));
    return;
  }
  stop(version, "script-removed");
  slot.current = null;
  emit({ name: slot.name, version: null, kind: "stopped", reason: "script-removed" });
}

function failedToRun(slot, fresh, error, reason = slot.nextReason ?? "code-changed") {
  slot.script = fresh;
  console.error(`${label(slot.name)}: the new code did not run, so the previous version keeps running.`, error);
  emit({ name: slot.name, version: slot.current.number, kind: "kept", reason, error: errorDetail(error) });
}

function trackGestures() {
  if (gestures) return gestures;
  gestures = { pointers: new Set(), composing: false, waiters: new Set() };
  const wake = () => setTimeout(() => { for (const w of [...gestures.waiters]) w(); }, 0);
  document.addEventListener("pointerdown", (e) => gestures.pointers.add(e.pointerId), true);
  for (const type of ["pointerup", "pointercancel"]) {
    document.addEventListener(type, (e) => { gestures.pointers.delete(e.pointerId); wake(); }, true);
  }
  document.addEventListener("compositionstart", () => { gestures.composing = true; }, true);
  document.addEventListener("compositionend", () => { gestures.composing = false; wake(); }, true);
  document.addEventListener("focusout", wake, true);
  // A pointer whose up event never comes (a right-click menu took it, or the window lost
  // focus mid-drag) must not hold every later swap for the longest wait.
  const lost = () => { gestures.pointers.clear(); wake(); };
  document.addEventListener("contextmenu", lost, true);
  window.addEventListener("blur", lost);
  return gestures;
}

// Focus in an open edit session's editor is no reason to wait: that editor hands its typing
// over through quiesce. A pointer or a composition still is, because quiesce cannot see either.
function busy(version) {
  const g = trackGestures();
  return g.pointers.size > 0 || g.composing || (!liveSessions(version) && !!focusedIn(version));
}

// Runs the swap now when nobody is mid-gesture in the old version's editor UI and no
// entry or exit is running, or else when they finish. A gesture is waited out for at most
// appVersionOptions.waitMs (then focus and value move to the control with the same id or
// name in the new version's editor UI), or with no limit while the app's editor is open;
// a transition with no limit, because it has a deadline of its own. A newer change while
// waiting replaces the waiting one.
function whenQuiet(slot, run) {
  if (!busy(slot.current) && settled()) return run();
  if (slot.waiting) {
    slot.waiting.run = run;
    return;
  }
  const waiting = (slot.waiting = { run });
  const g = trackGestures();
  const afterTransition = (then) => loadLifecycle().then((lc) => lc.whenIdle()).then(then, then);
  // removed() drops a waiting swap: its app is gone, so the wait ends with nothing to run.
  const go = () => {
    clearTimeout(timer);
    g.waiters.delete(check);
    if (slot.waiting !== waiting) return;
    if (!settled()) return afterTransition(go);
    slot.waiting = null;
    if (slot.current) paused(waiting.run);
  };
  const check = () => { if (slot.waiting !== waiting || (!busy(slot.current) && settled())) go(); };
  // An app whose editor is open waits out a pointer or a composition with no time limit:
  // cutting either short would lose what the person is in the middle of.
  const expire = () => {
    if (slot.waiting === waiting && liveSessions(slot.current) && busy(slot.current)) timer = setTimeout(expire, appVersionOptions.waitMs);
    else go();
  };
  let timer = setTimeout(expire, appVersionOptions.waitMs);
  g.waiters.add(check);
  if (!settled()) afterTransition(check);
}

function isDuplicate(slot, script) {
  if (script) return !!slot.script && (slot.script === script || slot.script.isConnected);
  return slot.current.moduleRuns >= moduleRuns;
}

function handle(call) {
  const { slot, fn, script } = call;
  if (!slot.current) return first(slot, fn, script);
  if (!call.reload && isDuplicate(slot, script)) {
    if (window.clay?.isEditMode) console.warn(`${label(slot.name)} was called again by another script, so the second call was ignored. Give each app its own name.`);
    return undefined;
  }
  const reason = call.reason ?? "code-changed";
  if (!slot.current.adopted) return stale(slot, script, reason);
  // A swap may wait for a quiet moment. Point the slot at its new script now, so a merge
  // during the wait sees the app's script on the page and does not stop the app.
  if (script) slot.script = script;
  // Each change takes a turn: a swap waiting for an editor gives up once a newer one came.
  const turn = ++slot.turn;
  whenQuiet(slot, () => (liveSessions(slot.current) ? swapInSession(slot, fn, script, reason, turn) : swap(slot, fn, script, reason)));
  return undefined;
}

// Hands the version's edit sessions to the mode controller once its start function has
// returned, so a start that throws leaves none behind: registered for the next entry in
// view, opened in the running session in edit. `held`: the caller already holds the
// controller's transition slot (a swap), and taking it again would wait on itself.
function attach(version, reason, held = false) {
  version.attached = true;
  version.reason = reason;
  version.joined = version.sessions.length
    ? (async () => {
        for (const participant of version.sessions) {
          const answer = await attachOne(version, participant, reason, held);
          if (!answer.ok) return answer;
        }
        return { ok: true };
      })()
    : Promise.resolve({ ok: true });
  return version.joined;
}

async function attachOne(version, participant, reason, held = false) {
  try {
    if (!held && !settled()) await (await loadLifecycle()).whenIdle();
    if (version.stopped) return { ok: false, code: "stopped" };
    if (!editing()) {
      registerModeParticipant(participant);
      return { ok: true };
    }
    const lc = await loadLifecycle();
    const extra = version.slot.internal ? { carry: version.slot.memory } : undefined;
    const join = () => (version.stopped ? { ok: false, code: "stopped" } : lc.joinParticipant(participant, reason, extra));
    const answer = await (held ? join() : lc.holdTransitions(join));
    // The session ended while this waited for the slot: the page is in view, so register.
    if (answer.code === "not-editing") return attachOne(version, participant, reason, held);
    if (!answer.ok && !version.stopped) console.error(`${label(version.slot.name)}: its editor could not open (${answer.code}).`, answer.message ?? "");
    return answer;
  } catch (err) {
    console.error(`${label(version.slot.name)}: its editor could not open.`, err);
    return { ok: false, code: "load-failed", message: String(err?.message ?? err) };
  }
}

// Asks again after an editor refused: at the person's next pause, or after RETRY_MS,
// unless a newer change to the app took the slot's turn meanwhile.
function later(slot, turn, again) {
  const g = trackGestures();
  const go = () => {
    clearTimeout(timer);
    g.waiters.delete(go);
    if (slot.turn === turn && slot.current) again();
  };
  const timer = setTimeout(go, RETRY_MS);
  g.waiters.add(go);
}

// A swap while the old version's editor is open in the edit session. The transition slot
// is held throughout, so no entry or exit runs between the old editor closing and the new
// one opening. The old editor is asked to let go first; one holding typing it cannot hand
// over yet refuses, and the swap asks again at the next pause, with no time limit.
async function swapInSession(slot, fn, script, reason, turn) {
  const lc = await loadLifecycle();
  const answer = await lc.holdTransitions(async () => {
    const old = slot.current;
    if (slot.turn !== turn || !old) return { ok: true };
    // An exit ran while this waited for the slot: nothing is open, so it is a plain swap.
    if (!liveSessions(old)) {
      paused(() => swap(slot, fn, script, reason));
      return { ok: true };
    }
    // ClayJS's own editor: a tab that booted in edit holds its session outside any lease.
    if (slot.internal) for (const participant of old.sessions) await lc.adoptParticipant(participant);
    const quiet = await lc.quiesceParticipants(old.sessions, { reason });
    // A tab whose saves stopped has its own way out, and never swaps.
    if (quiet.ok === false) return quiet.code === "locked" ? { ok: false } : { waiting: true };
    if (slot.internal) {
      const saved = await lc.saveBarrier();
      if (!saved.ok) {
        lc.resumeParticipants(old.sessions);
        // A save the host refused or never answered, or work waiting on its person, does not
        // change at the next pause: the swap asks again once a save lands, so the editor does
        // not close every second.
        return { waiting: true, untilSaved: saved.code !== "busy" };
      }
    }
    // ClayJS's own editor puts the caret and the scroll back itself (plugins/page.js).
    const focused = slot.internal ? null : focusSnapshot(old, true);
    noteRapid(slot);
    const done = savedWriteWatch(slot);
    let started;
    try {
      started = paused(() => {
        stop(old, reason);
        return begin(slot, fn, script);
      });
    } catch (err) {
      done();
      await paused(() => keepOld(slot, old, script, reason, err, focused, true));
      return { ok: false };
    }
    done();
    const joined = await attach(started.version, reason, true);
    if (slot.current !== started.version) return { ok: false };
    if (!joined.ok) {
      await paused(() => keepOld(slot, old, script, reason, joined.message ?? joined.code, focused, true));
      return { ok: false };
    }
    handOver(focused, started.version);
    emit({ name: slot.name, version: started.version.number, kind: "swapped", reason });
    const { result, version } = started;
    if (result && typeof result.then === "function") {
      result.then(null, (err) => {
        if (slot.current === version) paused(() => keepOld(slot, old, script, reason, err));
      });
    }
    return { ok: true };
  });
  if (!answer?.waiting) return;
  const again = () => whenQuiet(slot, () => swapInSession(slot, fn, script, reason, turn));
  if (answer.untilSaved) lc.nextAcceptedSave().then(() => { if (slot.turn === turn && slot.current) again(); });
  else later(slot, turn, again);
}

// The app's script left the page while its editor is open: the editor is asked to let go
// as for a swap, then the version stops.
async function removeInSession(slot, version, turn) {
  const lc = await loadLifecycle();
  const answer = await lc.holdTransitions(async () => {
    if (slot.turn !== turn || slot.current !== version) return { ok: true };
    if (liveSessions(version)) {
      const quiet = await lc.quiesceParticipants(version.sessions, { reason: "script-removed" });
      if (quiet.ok === false) return { waiting: true };
    }
    paused(() => stop(version, "script-removed"));
    slot.current = null;
    emit({ name: slot.name, version: null, kind: "stopped", reason: "script-removed" });
    return { ok: true };
  });
  if (answer?.waiting) later(slot, turn, () => removeInSession(slot, version, turn));
}

/**
 * ClayJS's own code as a slot (lib/runtime-swap.js). The copy the page booted with is
 * already running, so it is adopted rather than started: `fn(app, true)` only registers
 * what stopping it must undo, and keepOld runs `fn` again as a plain start. `sessions`
 * are the participants whose leases the lifecycle already holds for it.
 */
export function adoptRuntime(name, fn, sessions = []) {
  const slot = slotFor(name);
  if (slot.current) return;
  slot.internal = true;
  const version = makeVersion(slot, fn, null);
  slot.current = version;
  fn(version.app, true);
  Object.assign(version, { adopted: true, attached: true, reason: "load", joined: Promise.resolve({ ok: true }) });
  version.sessions.push(...sessions);
}

/** The next copy of ClayJS's own code, swapped in like an app's next version. */
export function startRuntime(name, fn) {
  trackGestures();
  const call = { slot: slotFor(name), fn, script: null, reload: true, reason: "code-changed" };
  return Promise.resolve().then(() => paused(() => handle(call)));
}

function slotFor(name) {
  let slot = slots.get(name);
  if (!slot) slots.set(name, (slot = { name, memory: {}, count: 0, current: null, script: null, next: null, nextReason: null, swapTimes: [], waiting: null, turn: 0 }));
  return slot;
}

/** clay.start, after boot. The bootstrap stub passes document.currentScript, read at call time. */
export function startCall(name, fn, script) {
  trackGestures();
  const call = { slot: slotFor(String(name)), fn, script: script ?? null, reload: false };
  // The reloaded copy of the app's file is calling: claim it now, while the script runs,
  // so an error the same file throws after this call does not count as a failed start.
  if (script && script === call.slot.next) {
    call.slot.next = null;
    call.reload = true;
    call.reason = call.slot.nextReason;
  }
  if (merge) {
    return new Promise((resolve, reject) => {
      call.settle = { resolve, reject };
      merge.calls.push(call);
    });
  }
  return Promise.resolve().then(() => (call.slot.current ? paused(() => handle(call)) : handle(call)));
}

/**
 * The page's first clay.start calls, which the bootstrap queued, run here: the loader calls
 * this after the plugins are ready and before Sap draws the page, so what a start function
 * defines (helpers a Sap expression reads) exists by the first paint. Each start runs now,
 * and the bootstrap hands its result to the caller once clay.ready resolves. Resolves once
 * the edit sessions these starts handed over have registered, or joined the boot's session
 * within the transition deadline. It never waits for an async start function to finish:
 * one that awaits clay.ready would be waiting for itself.
 */
export async function runEarlyStarts(queue) {
  earlyStarted = true;
  trackGestures();
  while (queue.length) {
    const joins = [];
    for (const call of queue.splice(0)) {
      const slot = slotFor(String(call.name));
      call.ran = true;
      try {
        call.value = handle({ slot, fn: call.fn, script: call.script ?? null, reload: false });
      } catch (err) {
        call.threw = true;
        call.value = err;
      }
      if (slot.current?.joined) joins.push(slot.current.joined);
    }
    await Promise.all(joins);
  }
}

/**
 * Point the bootstrap's clay.start straight at startCall. The loader's hand-off fetches this
 * module on the first call, but a call made while a merge or a reloaded file runs must be
 * claimed with no fetch in between, so both take the hand-off over first. Once the loader
 * runs the page's first calls they take it even before the loader installs its own: a
 * changed app's call left in the bootstrap would read as a repeated name, and the merge
 * that ran it would stop the version it meant to replace. Before that, calls keep waiting
 * in the bootstrap.
 */
export function takeStart(clay = window.clay) {
  if (clay && (clay.__startCall || earlyStarted) && clay.__startCall !== startCall) {
    Object.defineProperty(clay, "__startCall", { value: startCall, configurable: true, writable: true });
  }
  return startCall;
}

/** Live sync calls this right before a merge runs, and settleMerge right after it applied. */
export function beginMerge() {
  takeStart();
  if (merge) settleMerge(null);
  const m = { calls: [], errors: [], failedLoads: new Map() };
  // Capture phase: a script that fails to load fires a non-bubbling error on itself. The
  // merge waits for every new external script to load or fail, so both land in here.
  m.onError = (e) => {
    if (e.target instanceof HTMLScriptElement) m.failedLoads.set(e.target, `could not load ${e.target.getAttribute("src")}`);
    else if (e.target === window || !e.target) m.errors.push(e.error ?? e.message);
  };
  m.onViolation = (e) => m.errors.push(`Content Security Policy blocked ${e.blockedURI || "an inline script"}`);
  window.addEventListener("error", m.onError, true);
  document.addEventListener("securitypolicyviolation", m.onViolation);
  merge = m;
}

/**
 * Called inside the merge's mutation pause once the merge applied (report from
 * mergeDocument, or null when the merge failed). New versions start here, then slots whose
 * script the merge replaced without a call, or removed, then apps the merge added.
 */
export function settleMerge(report) {
  const m = merge;
  if (!m) return;
  merge = null;
  window.removeEventListener("error", m.onError, true);
  document.removeEventListener("securitypolicyviolation", m.onViolation);
  const swapped = report?.scripts?.swapped ?? new Map();
  if (report?.scripts?.executed?.some(isModule)) moduleRuns++;
  const run = (call) => {
    try {
      call.settle.resolve(handle(call));
    } catch (err) {
      call.settle.reject(err);
    }
  };
  const answered = new Set();
  const firsts = [];
  for (const call of m.calls) {
    if (call.slot.current) {
      answered.add(call.slot);
      run(call);
    } else firsts.push(call);
  }
  // A merge that failed (no report) left the page half applied: a script it took out
  // says nothing about the app, which keeps running until a merge that completes.
  if (report) for (const slot of slots.values()) {
    if (answered.has(slot) || !slot.current || !slot.script || slot.script.isConnected || slot.next?.isConnected) continue;
    const fresh = swapped.get(slot.script);
    if (fresh && isModule(fresh)) slot.script = fresh;
    else if (fresh && m.failedLoads.has(fresh)) failedToRun(slot, fresh, m.failedLoads.get(fresh));
    else if (fresh && m.errors.length) failedToRun(slot, fresh, m.errors[0]);
    else removed(slot);
  }
  for (const call of firsts) run(call);
}

/** Whether el is the script of a running app that used app, so reloading it swaps the app. */
export function ownsAdoptedScript(el) {
  for (const slot of slots.values()) if (slot.script === el && slot.current?.adopted) return true;
  return false;
}

/**
 * A new copy of an app's external script is loading because its file changed
 * (sync/file-change.js). Its clay.start call is the app's next version. (A merge that
 * changes the tag needs none of this: the merge waits for the new script to load.) If it fails to load, or throws before calling clay.start, the running version
 * stays; if it runs without calling clay.start, the app's code is gone and the app stops.
 */
export function expectScript(old, fresh, reason) {
  takeStart();
  const owners = [...slots.values()].filter((slot) => slot.script === old && slot.current);
  for (const slot of owners) {
    slot.next = fresh;
    slot.nextReason = reason;
  }
  if (!owners.length) return;
  const src = fresh.src;
  const settle = (outcome) => {
    window.removeEventListener("error", onRunError);
    fresh.removeEventListener("load", onLoad);
    fresh.removeEventListener("error", onLoadError);
    for (const slot of owners) {
      if (slot.next !== fresh || !slot.current) continue;
      slot.next = null;
      paused(() => outcome(slot));
    }
  };
  const onRunError = (event) => {
    if (event.filename === src) settle((slot) => failedToRun(slot, fresh, event.error ?? event.message));
  };
  const onLoad = () => settle((slot) => {
    slot.script = fresh;
    removed(slot);
  });
  const onLoadError = () => settle((slot) => failedToRun(slot, fresh, `could not load ${fresh.getAttribute("clay-authored-url") ?? fresh.getAttribute("src")}`));
  window.addEventListener("error", onRunError);
  fresh.addEventListener("load", onLoad, { once: true });
  fresh.addEventListener("error", onLoadError, { once: true });
}

/** For tests: forget every slot. */
export function resetAppVersions() {
  for (const slot of slots.values()) stop(slot.current);
  slots.clear();
  claimed.clear();
  merge = null;
  moduleRuns = 0;
  earlyStarted = false;
}
