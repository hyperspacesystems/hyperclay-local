/**
 * ai-edit — comment-to-edit AI editing over clay.wire.
 *
 * Direct editing stays primary: text units carry editmode:contenteditable, so a
 * click places the caret and a figure keeps its own interactivity. This adds the
 * comment box on demand: Cmd+J (Ctrl+J elsewhere) or the small chip at the end of a
 * selection, for the block around it; on pages built from [data-edit-id] sections,
 * also a hover chip near the unit, a click on bare section padding, and the fixed
 * bottom-right bubble for the whole document.
 *
 * The request leaves as a named helper request on the wire
 * (`clay.wire.send(payload, { helper: "ai-edit" })`) and comes back as the edited
 * element's own HTML. A named request defaults to `document: "none"`, so the host
 * writes nothing: this page morphs the result in and Keep saves it through
 * `clay.save()`, exactly as before.
 *
 * Dormant unless the host lists an `ai-edit` helper: then nothing is built and the
 * page is just a page. Listed as unavailable (the host's toggle is off), the
 * shortcut opens the panel with a note and no Send, and the state is checked again
 * each time the panel opens.
 *
 * The bus version previewed the reply as it streamed. The wire carries status lines
 * only — replaceable progress, capped and droppable — so the page shows throttled
 * status lines ("Writing, 1.8 KB") and then the result once, with Keep/Discard as
 * before. `@page` reads the saved file from disk rather than a copy in the payload:
 * the plugin saves first and then sends `{ page: true }`, because a whole page never
 * fits the envelope.
 *
 * The comment box is compose only: a click anywhere outside it closes it, keeping the
 * text as a draft for that target, and Send moves the whole live state to one compact
 * bar at the bottom of the viewport. The bar carries the host's progress and Stop, the
 * reply's warnings and Keep/Discard, and then the save, so no part of a running edit
 * depends on a popover the person may want out of the way.
 *
 * Undo integration: observers pause at request start. On Keep the element is rewound
 * to the snapshot while still paused, observers resume, then one final morph lands
 * the whole AI edit as a single undoable step. On Discard the rewind happens under
 * pause, so history never sees the edit at all.
 *
 * All injected chrome is runtime-only (`no-save no-watch no-snapshot`): never saved,
 * invisible to the mutation system (its status text changes constantly), absent from
 * every snapshot and from what peers receive.
 */
import { loadedEngine, mergeEngine } from "../sync/merge-engine.js";
import Mutation from "../lib/mutation.js";
import { isEditMode, startsAtImport } from "../core/is-edit-mode.js";
import { deepActiveElement } from "../dom/active-element.js";
import { holdAllSaves, releaseAllSaves } from "../core/save.js";
import { STRIP_FROM_SAVE, SNAPSHOT_REMOVE_SELECTOR } from "../lib/region-policy.js";
import { enableContentEditable } from "../core/admin-contenteditable.js";
import onDomReady from "../lib/dom-ready.js";
import wire from "./wire.js";
import { set } from "../lib/hostile-css.js";
import { bevelBox, bevelButton, bevelSurface, bevelText, bevelInput, bevelIconButton, pageScheme, paintLook, setShown, RUNTIME_ONLY } from "../ui/bevel-controls.js";
import { TOKENS, GLYPHS, FONT_SANS, FONT_MONO, SHADOW } from "../ui/bevel.js";
import { ACTIVE_ATTR, ACTIVE_TAGS, DATA_SCRIPT_TYPES, EXEC_CALL, SAP_ATTRS, SURROGATE_ESCAPE, TOOL_CODE_KEYS, isScriptURL, sapScope, sapStart, sapStateAt, sapWalk } from "../core/code-attrs.js";

const HELPER = "ai-edit";
const UNIT_SELECTOR = "h1,h2,h3,h4,h5,h6,p,figure";
// Outside [data-edit-id] sections: the nearest text block that holds the whole
// selection, else the nearest container that does. A selection across top-level blocks
// edits the whole page.
const BLOCK_SELECTOR = "p,h1,h2,h3,h4,h5,h6,li,dt,dd,blockquote,pre,figcaption,td,th";
const CONTAINER_SELECTOR = "section,article,aside,header,footer,nav,main,div,ul,ol,dl,table,figure,form";
const NOT_TEXT = "script,style,template,textarea,input,select,button,iframe,svg,math";
const TOO_LARGE = "This section is too large for AI editing. Select a smaller part.";
const SAVE_FAILED = "The save did not finish; the edit is still on the page.";

let requestCounter = 0;
let session = null; // one edit at a time
let panel, ring, textarea, statusEl, pointer, chip, docBubble, targetMenu;
let bar, barStatus, barStop, barKeep, barRevert, barClose;
let buttons = {};
// A visible bar is chrome in its own right, so its mode is tracked explicitly rather
// than inferred from the session: Error and Saving outlive the session.
let barMode = null;  // "working", "ready", "saving" or "error"
// One request's whole life on the bar, Working through Ready or Error to Saving. A save
// continuation or a close timer from an older lifecycle must never touch a newer bar.
let barLifecycle = null;
let barCloseTimer = null;
let panelPointerDown = false; // the last pointerdown began in the panel: its click is not a page click
let drafts = new WeakMap();  // compose text a target keeps while the panel is shut
// A WeakMap cannot be read back, and an exit has to know whether anything typed here is
// still unsent, so the targets that hold a draft are counted beside it.
const drafted = new Set();
let anchorEl = null;    // element the panel is currently anchored to
let chipTarget = null;  // unit the hover chip currently points at
let chipHideTimer = null;
let pendingSelection; // { text, start, end } for the open panel, or undefined

let chipSelection;       // the selection the chip was raised for; undefined for the hover chip
let selectionTimer = null;
let anchorRange = null;  // the selection the open panel was raised for
let returnFocus = null;  // where focus goes back to when the panel closes
let helperState = null;  // "ready" or "unavailable"
let helperNote = '';     // the host's own word on why the helper is off
let offShown = null;     // the off message the status line shows, while it shows one
let helperSessions = false; // the host lists live sessions for this page
let sessionListToken = 0; // the latest list-sessions answer
let sessionRefresh = null; // in-flight openPanel refresh awaited before submit
let sessionTargets = { enabled: false, bound: null, sessions: [] };
let selectedTarget = null; // the live session a turn goes to; null is Quick edit
let targetPicked = false; // the person chose a target in this tab
let targetMenuOpen = false;
let listeners = null;    // the AbortController every handler one session added listens on
let observers = [];      // the page observers that session opened
let styleEl = null;      // the one stylesheet the chrome needed
let picker = null;       // the area picker while it is over the page
let chromeToken = 0;     // the latest init(); a teardown retires the one before it

function dropDraft(el) {
  drafts.delete(el);
  drafted.delete(el);
}

function keepDraft(el, text) {
  if (!text) {
    dropDraft(el);
    return;
  }
  drafts.set(el, text);
  drafted.add(el);
}

const HIGHLIGHT = 'clay-ai-edit';
const OFF_MESSAGE = 'AI editing is turned off. Turn it on from the app’s menu.';

// ---------------------------------------------------------------- transport

// The helper's state as this host lists it: "ready", "unavailable" (listed, but the
// host's toggle is off), or null when there is no ai-edit helper to talk to.
async function helperStateNow() {
  const list = await wire.helpers();
  const helper = list.find(h => h.name === HELPER);
  // A host advertises Mode 2 on the helper itself; without it this page never asks
  // for a session list, so an older host, an untrusted file and every page that
  // predates live sessions behave exactly as they did.
  helperSessions = helper?.sessions === true;
  helperNote = typeof helper?.note === 'string' ? helper.note.trim().slice(0, 200) : '';
  return helper && (helper.state === 'ready' || helper.state === 'unavailable') ? helper.state : null;
}

// ---------------------------------------------------------------- live sessions

const KIND_NAMES = { claude: 'Claude Code', agy: 'Antigravity' };

// Only what the host chose to say: an opaque handle, a name, a program, a folder's own
// name and two booleans. No path, no pid and no id reaches the page.
function liveTarget(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.handle !== 'string' || raw.handle === '') return null;
  return {
    handle: raw.handle,
    kind: typeof raw.kind === 'string' ? raw.kind : '',
    label: typeof raw.label === 'string' && raw.label ? raw.label : 'Session',
    folder: typeof raw.folder === 'string' ? raw.folder : '',
    live: raw.live === true,
    busy: raw.busy === true,
  };
}

function targetMeta(target) {
  return [KIND_NAMES[target.kind] || '', target.folder, target.busy ? 'Busy' : ''].filter(Boolean).join(' \u00b7 ');
}

function sessionsListed() {
  return sessionTargets.enabled && (!!sessionTargets.bound || sessionTargets.sessions.length > 0);
}

function paintTarget() {
  if (!buttons.target) return;
  const listed = sessionsListed();
  const wanted = listed && (helperState === 'ready' || helperState === 'unavailable') && !anchorEl?.aiTarget;
  if (wanted && helperState !== 'ready' && !selectedTarget) {
    selectedTarget = sessionTargets.bound || sessionTargets.sessions[0] || null;
  }
  buttons.target.setLabel(selectedTarget ? `Session: ${selectedTarget.label}` : 'Quick edit');
  buttons.target.setAttribute('aria-expanded', targetMenuOpen ? 'true' : 'false');
  setShown(buttons.target, wanted, 'inline-flex');
  if (wanted) paintLook(buttons.target);
  else closeTargetMenu();
}

function pickTarget(target) {
  selectedTarget = target;
  targetPicked = true;
  closeTargetMenu();
  paintTarget();
  textarea.focus({ preventScroll: true });
}

function targetOption(text, metaText, onPick) {
  const row = part(bevelBox('div', [
    'display:flex', 'flex-direction:column', 'align-items:flex-start', 'gap:2px',
    'padding:4px 2px', 'min-width:0', 'max-width:100%', 'overflow:hidden', 'cursor:pointer',
  ]), 'target-option');
  const pick = part(bevelButton(text, {
    small: true,
    variant: 'quiet',
    extra: ['max-width:100%', 'overflow:hidden', 'text-overflow:ellipsis', 'white-space:nowrap'],
  }), 'target-option-pick');
  row.addEventListener('click', onPick);
  row.append(pick);
  if (metaText) {
    row.append(part(bevelText('div', [
      'display:block', 'max-width:100%', 'overflow:hidden', 'text-overflow:ellipsis', 'white-space:nowrap',
      `color:${TOKENS.muted}`, `font:12px/1.4 ${FONT_MONO}`,
    ], metaText), 'target-option-meta'));
  }
  return row;
}

function renderTargetMenu() {
  if (!targetMenu) return;
  targetMenu.replaceChildren();
  if (helperState === 'ready') {
    targetMenu.append(targetOption('Quick edit', 'Edit once without a live session', () => pickTarget(null)));
  }
  targetMenu.append(part(bevelText('div', ['display:block', 'margin-top:6px', `color:${TOKENS.muted}`, `font:600 11px/1.4 ${FONT_MONO}`], 'Live sessions'), 'target-heading'));
  const list = sessionTargets.sessions.slice();
  const bound = sessionTargets.bound;
  // The file's own session leads the list even when it is a closed, resumable one the
  // host did not report as running: the person has to see what is selected.
  if (bound && !list.some(s => s.handle === bound.handle)) list.unshift(bound);
  if (!list.length) {
    targetMenu.append(part(bevelText('div', ['display:block', `color:${TOKENS.muted}`, `font:12px/1.4 ${FONT_MONO}`], 'No Claude Code or Antigravity sessions are running.'), 'target-empty'));
    return;
  }
  for (const target of list) targetMenu.append(targetOption(target.label, targetMeta(target), () => pickTarget(target)));
}

function openTargetMenu() {
  if (!targetMenu) return;
  renderTargetMenu();
  targetMenuOpen = true;
  buttons.target?.setAttribute('aria-expanded', 'true');
  setShown(targetMenu, true);
  paintLook(targetMenu);
  placePanelAgain();
}

function closeTargetMenu() {
  targetMenuOpen = false;
  buttons.target?.setAttribute('aria-expanded', 'false');
  if (targetMenu) setShown(targetMenu, false);
}

// A passive question, asked when the composer opens: a host that cannot answer, a page
// that is not the owner's, or an error all read the same and leave no pill on screen.
async function refreshSessions() {
  if (!panel || panel.hidden) return;
  const token = ++sessionListToken;
  if ((helperState !== 'ready' && helperState !== 'unavailable') || !helperSessions || anchorEl?.aiTarget) {
    sessionTargets = { enabled: false, bound: null, sessions: [] };
    selectedTarget = null;
    targetPicked = false;
    paintTarget();
    if (!panel.hidden && !session) applyHelperState();
    return;
  }
  let result = null;
  try {
    const handle = wire.send({ op: 'list-sessions' }, { helper: HELPER });
    const outcome = await handle?.done;
    if (outcome?.state === 'done') result = outcome.result;
  } catch {
    result = null;
  }
  if (token !== sessionListToken || !panel || panel.hidden) return;
  const data = result && typeof result === 'object' ? result : {};
  const sessions = Array.isArray(data.sessions) ? data.sessions.map(liveTarget).filter(Boolean) : [];
  sessionTargets = { enabled: data.enabled === true, bound: liveTarget(data.bound), sessions };
  // David's rule: a file bound to a session starts on it, and a file bound to nothing
  // starts on Quick edit. A target the person picked by hand stays picked while that
  // session is still listed — if it disappeared or sessions turned off, reset cleanly.
  if (!sessionTargets.enabled) {
    selectedTarget = null;
    targetPicked = false;
  } else if (!targetPicked) {
    selectedTarget = sessionTargets.bound;
  } else if (selectedTarget) {
    const all = sessionTargets.bound ? [sessionTargets.bound, ...sessions] : sessions;
    const match = all.find(s => s.handle === selectedTarget.handle);
    if (match) {
      selectedTarget = match;
    } else {
      selectedTarget = sessionTargets.bound;
      targetPicked = false;
    }
  }
  if (helperState !== 'ready' && sessionsListed() && !selectedTarget) {
    selectedTarget = sessionTargets.bound || sessionTargets.sessions[0] || null;
  }
  paintTarget();
  if (!panel.hidden && !session) applyHelperState();
  if (targetMenuOpen) renderTargetMenu();
}

// The page half of "rewrite a chosen area", read at use time: it is null until the
// page plugin's own dynamic import lands, and on any page that is no Block document.
const pageAi = () => window.clay?.blockeditor?.ai || null;

// A Block document whose own surface has not loaded yet (or failed): the DOM path
// must stand down, because morphing the editor would replace it.
const isBlockDoc = () => !!window.clay?.editPlugins?.includes('blockeditor') && !!document.querySelector('article[data-blockeditor]');
const blockDocWithoutSurface = () => isBlockDoc() && !pageAi()?.active();

// ---------------------------------------------------------------- observers (undo/autosave)

function pauseObservers() {
  Mutation.pause();
}

function resumeObservers() {
  Mutation.resume();
}

// ---------------------------------------------------------------- units

// The editable unit for an interaction: nearest heading/paragraph/figure inside a
// [data-edit-id] section, else the section itself.
function unitFrom(target) {
  if (!(target instanceof Element)) return null;
  const section = target.closest('[data-edit-id]');
  if (!section) return null;
  const unit = target.closest(UNIT_SELECTOR);
  return unit && section.contains(unit) ? unit : section;
}

function editLabel(el) {
  if (el === document.body) return 'document';
  const own = el.getAttribute('data-edit-id');
  if (own) return own;
  const section = el.closest('[data-edit-id]');
  if (!section) return el.id ? '#' + el.id : el.tagName.toLowerCase();
  return section.getAttribute('data-edit-id') + ' \u203a ' + el.tagName.toLowerCase();
}

function liveRange() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  return selection.getRangeAt(0);
}

// The element a selection edits. Section pages keep their unit rules; everywhere
// else it is the block around the whole selection, so a backward selection and a
// forward one land on the same element.
function targetFromRange(range) {
  // A Block document has its own selection toolbar, and its blocks are ProseMirror
  // DOM: the page surface names the area instead.
  if (pageAi() || blockDocWithoutSurface()) return null;
  let node = range.commonAncestorContainer;
  if (node.nodeType !== 1) node = node.parentElement;
  if (!node || !document.body.contains(node)) return null;
  // A selection across top-level blocks has only the page around it.
  if (node === document.body) return document.body;
  if (node.closest('[data-clay-ai-edit]') || node.closest(STRIP_FROM_SAVE) || node.closest(NOT_TEXT)) return null;
  if (node.closest('[data-edit-id]')) return unitFrom(node);
  const target = node.closest(BLOCK_SELECTOR) || node.closest(CONTAINER_SELECTOR);
  return target && target !== document.body ? target : null;
}

// The selected text, whole, with its character offsets inside the target's text,
// so a phrase that appears twice is unambiguous.
function selectionIn(range, target) {
  if (!range || !target || !target.contains(range.commonAncestorContainer)) return undefined;
  const text = range.toString();
  if (!text.trim()) return undefined;
  const before = document.createRange();
  before.selectNodeContents(target);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return { text, start, end: start + text.length };
}

function quoteFromSelection(scope) {
  const range = liveRange();
  if (!range) return undefined;
  if (scope === document.body) {
    const text = range.toString();
    return text.trim() ? { text, start: undefined, end: undefined } : undefined;
  }
  return selectionIn(range, scope);
}

function strippedBodyHTML() {
  const clone = document.body.cloneNode(true);
  clone.querySelectorAll(STRIP_FROM_SAVE).forEach(node => node.remove());
  return clone.outerHTML;
}

// ---------------------------------------------------------------- morphing

function morphTo(el, content, scripts) {
  const { HyperMorph } = loadedEngine();
  return HyperMorph.morph(el, content, { morphStyle: 'outerHTML', restoreFocus: true, scripts });
}

// Session-aware morph. Document mode morphs the whole body but vetoes removal of the
// chrome this plugin injected (the model never saw it, so a plain morph would delete
// the panel mid-flight). Either way, re-run the contenteditable pass afterwards: a
// reply may drop the runtime attribute.
// Forward morphs three-way merge mergeable script tags ([merge] + rules tags)
// against the snapshot the model saw, so data the user changed mid-flight survives
// the reply. Rewinds must restore the snapshot exactly, so they disable merging.
function sessionMorph(s, content, { rewind = false } = {}) {
  const { HyperMorph, mergeTagRecognizers } = loadedEngine();
  // handle:false: a reply's scripts never run, so the preview cannot execute code
  // before Keep, and neither can a rewind.
  const scripts = rewind
    ? { merge: false, handle: false }
    : { mergeBase: s.snapshot, mergeTags: mergeTagRecognizers, handle: false };
  if (s.docMode) {
    if (typeof content === 'string') {
      // Parse to an element ourselves: hyper-morph parses a body string into a
      // full document and would insert DOMParser's synthesized empty <head>
      // alongside the morphed body. An element gets sibling-free treatment.
      content = new DOMParser().parseFromString(content, 'text/html').body;
    }
    HyperMorph.morph(document.body, content, {
      morphStyle: 'outerHTML',
      restoreFocus: document.activeElement?.localName !== 'clay-editor-ui',
      scripts,
      callbacks: {
        beforeNodeRemoved: node => !(node.nodeType === 1 && node.matches(STRIP_FROM_SAVE))
      }
    });
  } else {
    morphTo(s.el, content, scripts);
  }
  enableContentEditable();
}

// Extract a morphable single-root candidate from a (possibly partial, possibly
// fenced) reply. Returns an inert element or null. Template parsing auto-closes
// half-open tags and never executes scripts — but silently strips <body> tags, so a
// body candidate parses via DOMParser (equally inert).
function candidateFrom(html, tag) {
  const start = html.search(new RegExp('<' + tag + '(\\s|>)', 'i'));
  if (start === -1) return null;
  const cleaned = html.slice(start).replace(/\s*`{1,3}\s*$/, '');
  if (tag.toLowerCase() === 'body') {
    return new DOMParser().parseFromString(cleaned, 'text/html').body;
  }
  const template = document.createElement('template');
  template.innerHTML = cleaned;
  const candidate = template.content.firstElementChild;
  if (!candidate || candidate.tagName.toLowerCase() !== tag.toLowerCase()) return null;
  return candidate;
}

// ---------------------------------------------------------------- session lifecycle

function newSession(el, comment, quote, { contextRefsOf, wantsPage }) {
  const docMode = el === document.body;
  const elementHTML = docMode ? strippedBodyHTML() : el.outerHTML;
  const payload = {
    id: 'req-' + Date.now().toString(36) + '-' + (++requestCounter),
    editId: editLabel(el),
    tag: el.tagName.toLowerCase(),
    elementHTML,
    comment,
    contextRefs: contextRefsOf(comment)
  };
  if (quote) {
    payload.quote = quote.text;
    if (Number.isInteger(quote.start)) payload.selection = { start: quote.start, end: quote.end };
  }
  // Document mode reads the live page itself, and every other @page request reads
  // the file from disk: the plugin saves first, then asks for it by flag.
  if (!docMode && wantsPage(comment)) payload.page = true;
  return {
    id: payload.id,
    el,
    docMode,
    tag: payload.tag,
    reassertId: docMode ? null : el.getAttribute('data-edit-id'),
    snapshot: elementHTML,
    payload,
    state: 'requesting',
    paused: false,
    handle: null,
    finalCandidate: null
  };
}

async function sendRequest(el, comment, quote) {
  if (el.aiTarget) return sendTargetRequest(el, comment, quote);
  // The comment conventions load here, where a request is sent, not at boot: a page
  // whose composer is never typed into does not fetch them.
  const { MAX_PAYLOAD_BYTES, contextRefsOf, wantsPage } = await import("../lib/ai-comment.js");
  session = newSession(el, comment, quote, { contextRefsOf, wantsPage });
  // Refused here, before anything is sent or paused: the envelope would refuse it
  // anyway, and a refusal the page cannot explain is worse than one it can.
  if (new Blob([JSON.stringify(session.payload)]).size > MAX_PAYLOAD_BYTES) {
    // Not a Send: the box stays open with its text, draft included.
    session = null;
    setStatus(TOO_LARGE, 'warn');
    return;
  }
  // The sent comment is this target's draft until the reply is ready: Error, Stop, a
  // refused reply, a morph failure and a host cancellation all leave it in place.
  keepDraft(el, comment);
  closePanelForSend();
  session.paused = true;
  pauseObservers();
  barLifecycle = {};
  showBar('working');
  setBarStatus('Sending\u2026');
  // @page reads the file the host has on disk, so the page has to be on disk first.
  if (session.payload.page) await window.clay.save();
  if (!session) return; // cancelled while saving
  // The host owns the deadline; this side only renders. A named request defaults to
  // `document: "none"`, so nothing here asks anyone to write the file.
  // Only the live session's statuses land: a line from a request the user already
  // cancelled or replaced must not repaint the bar.
  const handle = wire.send(session.payload, {
    helper: HELPER,
    onStatus: ({ text }) => { if (session?.handle === handle) setBarStatus(text); }
  });
  session.handle = handle;
  const outcome = await handle.done;
  if (!session || session.handle !== handle) return;
  // The engine is fetched here, where a reply is applied, not at boot.
  await mergeEngine();
  if (!session || session.handle !== handle) return;
  if (outcome.state === 'done') onDone(outcome.result || {});
  else if (outcome.state === 'cancelled') onError('Hyperclay Desktop stopped this edit.');
  else onError(outcome.error || 'the helper reported an error');
}

// A Mode 2 turn: a live Claude Code or Antigravity session does the writing in its own
// checkout and the host hands the file back through live-sync. Nothing here pauses the
// observers or holds saves — the person keeps editing and the page keeps morphing while
// the session works — and the file the session reads is the one on disk because this
// save went first. There is no preview to keep or rewind: Keep is the file the session
// already wrote, and Undo is the host’s copy from before the turn.
async function sendSessionTurn(el, comment, quote) {
  const { contextRefsOf } = await import("../lib/ai-comment.js");
  const target = selectedTarget;
  if (!target) return;
  const docMode = el === document.body;
  const payload = {
    id: 'turn-' + Date.now().toString(36) + '-' + (++requestCounter),
    op: 'session-turn',
    sessionHandle: target.handle,
    editId: editLabel(el),
    tag: el.tagName.toLowerCase(),
    elementHTML: docMode ? strippedBodyHTML() : el.outerHTML,
    comment,
    contextRefs: contextRefsOf(comment),
    quote: quote?.text,
    selection: Number.isInteger(quote?.start) ? { start: quote.start, end: quote.end } : undefined,
    userActivated: Boolean(navigator.userActivation?.isActive),
  };
  const live = {
    id: payload.id,
    el,
    docMode,
    mode: 'session',
    state: 'session-waiting',
    handle: null,
    turnId: null,
    undoAvailable: false,
  };
  session = live;
  // The sent comment is this target’s draft until the turn lands.
  keepDraft(el, comment);
  closePanelForSend();
  barLifecycle = {};
  showBar('session-waiting');
  setBarStatus(`Sending to ${target.label}`);
  try {
    const { flushSave } = await import("../core/flush-save.js");
    await flushSave({ allowUndefined: true, errorPrefix: 'Could not save this HTML file' });
  } catch (error) {
    if (session !== live) return;
    session = null;
    showBar('error');
    setBarStatus(error?.message || SAVE_FAILED, 'warn');
    return;
  }
  if (session !== live) return; // dismissed while saving
  const handle = wire.send(payload, {
    helper: HELPER,
    onStatus: ({ text }) => { if (session === live && text) setBarStatus(text); },
  });
  live.handle = handle;
  const outcome = await handle.done;
  if (session !== live) return;
  if (outcome.state === 'done') {
    dropDraft(el);
    live.state = 'session-updated';
    live.turnId = outcome.result?.turnId ?? null;
    live.undoAvailable = Boolean(outcome.result?.undoAvailable);
    showBar('session-updated');
    const by = outcome.result?.target || target.label;
    setBarStatus(outcome.result?.note ? `Updated by ${by} · ${outcome.result.note}` : `Updated by ${by}`);
    return;
  }
  if (outcome.state === 'cancelled') {
    // Dismissed here, the bar is already gone; stopped from the host, it goes now.
    session = null;
    closeBar();
    return;
  }
  onError(outcome.error || 'Hyperclay Desktop could not send this edit to the session.');
}

// A page area's request. Nothing morphs and no save hold is taken, so the page keeps
// autosaving while a person types during a long request, and Keep is the target's own
// one undoable transaction. Only the bar and the panel belong to this plugin here.
async function sendTargetRequest(target, comment, quote) {
  const live = {
    id: null,
    el: target,
    target,
    docMode: false,
    state: 'requesting',
    paused: false,
    held: false,
    handle: null,
    finalCandidate: null
  };
  session = live;
  // A refusal is the box's answer: the comment stays in it, unsent and still a draft.
  let started;
  try {
    started = await target.start(comment, quote);
  } catch (error) {
    onError(error?.message || 'the helper reported an error');
    return;
  }
  if (session !== live) return; // stopped while the request was being built
  if (started.status !== 'ok') {
    session = null;
    setStatus(started.message, 'warn');
    return;
  }
  live.id = started.id;
  keepDraft(target, comment);
  closePanelForSend();
  barLifecycle = {};
  showBar('working');
  setBarStatus('Sending\u2026');
  const handle = started.send({
    onStatus: ({ text }) => { if (session === live) setBarStatus(text); }
  });
  live.handle = handle;
  const outcome = await handle.done;
  if (session !== live) return;
  if (outcome.state !== 'done') {
    if (outcome.state === 'cancelled') onError('Hyperclay Desktop stopped this edit.');
    else onError(outcome.error || 'the helper reported an error');
    return;
  }
  live.state = 'deciding';
  let result;
  try {
    result = await target.propose(outcome.result || {});
  } catch (error) {
    onError(error?.message || 'the reply could not be applied');
    return;
  }
  if (session !== live) return;
  if (result.status !== 'ready') {
    onError(result.message);
    return;
  }
  dropDraft(target);
  showBar('ready');
  setBarStatus(readyText(result.warnings || [], (outcome.result || {}).model), result.warnings?.length ? 'warn' : '');
}

// What a reply may not add: anything that runs code. Each part is counted, and the
// reply is refused when it holds more of any part than the element the model was
// given, so a page's own scripts and handlers are not a reason to refuse an edit
// near them, while a copied handler or a changed script is. What counts as code is
// core/code-attrs.js.

function scriptMediaType(script) {
  return (script.getAttribute('type') || '').trim().toLowerCase().split(';')[0].trim();
}

function countDataScript(text, attrs, add, codeTexts) {
  if (SURROGATE_ESCAPE.test(text)) {
    add('data-script ' + attrs + '|' + text.trim());
    codeTexts.push(text);
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    add('data-script ' + attrs + '|' + text.trim());
    codeTexts.push(text);
    return;
  }
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const art = node.artifact;
    if (art && typeof art === 'object' && !Array.isArray(art)) {
      const fields = TOOL_CODE_KEYS.map((key) => {
        const val = typeof art[key] === 'string' ? art[key] : '';
        codeTexts.push(val);
        return `${key}=${val}`;
      });
      add('tool ' + fields.join('\0'));
    }
    for (const val of Object.values(node)) visit(val);
  };
  visit(parsed);
}

// A stylesheet that selects on an attribute and fetches a URL can read the save token
// on <html> one character at a time. Escapes are decoded first, since CSS lets
// "u\\72l(" spell url(.
function leaksAttributes(css) {
  const plain = css
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex) => String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)))
    .replace(/\\(.)/g, '$1')
    .toLowerCase();
  return plain.includes('[') && /url\(|@import|image-set\(|image\(/.test(plain);
}

function attrsOf(el) {
  return [...el.attributes].map(a => a.name.toLowerCase() + '=' + a.value).sort().join(' ');
}

// The code of the page around an edit, whose exec calls name the attributes that are
// code in the edit too. leaveOut is the body in doc mode, which the edit replaces.
function pageCodeTexts(root, scope, leaveOut = null) {
  const codeTexts = [];
  if (!root) return codeTexts;
  for (const { el, inSap } of sapWalk(root, scope, sapStart(scope), { self: true, skip: (el) => el === leaveOut })) {
    if (el === leaveOut) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'script') {
      if (DATA_SCRIPT_TYPES.has(scriptMediaType(el))) countDataScript(el.textContent, '', () => {}, codeTexts);
      else codeTexts.push(el.textContent);
    }
    for (const attr of el.attributes) {
      const name = attr.name.toLowerCase();
      if (ACTIVE_ATTR.test(name) || (inSap && SAP_ATTRS.has(name)) || isScriptURL(attr.value)) codeTexts.push(attr.value);
    }
  }
  return codeTexts;
}

// Every code part of root and what it holds, template content included. SapJS
// directives count only where SapJS compiles them: st is the state root stands in.
function activeParts(root, scope, st, extraCodeTexts = []) {
  const parts = new Map();
  const codeTexts = [];
  const rest = [];
  const add = (part) => parts.set(part, (parts.get(part) || 0) + 1);
  for (const { el, inSap } of sapWalk(root, scope, st, { self: true })) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'script') {
      if (DATA_SCRIPT_TYPES.has(scriptMediaType(el))) {
        countDataScript(el.textContent, attrsOf(el), add, codeTexts);
      } else {
        add('script ' + attrsOf(el) + '|' + el.textContent.trim());
        codeTexts.push(el.textContent);
      }
    } else if (tag === 'noscript') {
      // Parsed here with scripting off, so its content reads as elements or text; a
      // browser running scripts reads it as raw text, where "</noscript>" inside an
      // attribute ends it and a <script> after that runs. Its markup counts as a whole.
      add('noscript ' + attrsOf(el) + '|' + el.innerHTML.trim());
    } else if (tag === 'style') {
      if (leaksAttributes(el.textContent)) add('style ' + attrsOf(el) + '|' + el.textContent.trim());
    } else if (ACTIVE_TAGS.has(tag) || (tag === 'meta' && el.hasAttribute('http-equiv'))) {
      add(tag + ' ' + attrsOf(el));
    } else if ((tag === 'animate' || tag === 'set') && /href/i.test(el.getAttribute('attributeName') || '')) {
      add(tag + ' ' + attrsOf(el));
    }
    for (const attr of el.attributes) {
      const name = attr.name.toLowerCase();
      if (ACTIVE_ATTR.test(name) || (inSap && SAP_ATTRS.has(name))) {
        add(tag + ' ' + name + '=' + (name === 'srcdoc' ? attr.value : attr.value.trim()));
        codeTexts.push(attr.value);
      } else if (isScriptURL(attr.value)) {
        add(tag + ' ' + name + '=' + attr.value);
        codeTexts.push(attr.value);
      } else {
        rest.push({ tag, name, value: attr.value });
      }
    }
  }
  const byName = new Map();
  for (const item of rest) {
    let list = byName.get(item.name);
    if (!list) {
      list = [];
      byName.set(item.name, list);
    }
    list.push(item);
  }
  const seen = new Set();
  const queue = [];
  const scan = (text) => {
    EXEC_CALL.lastIndex = 0;
    let m;
    while ((m = EXEC_CALL.exec(text)) !== null) {
      const name = (m[1] || m[2] || m[3] || m[4]).toLowerCase();
      if (!seen.has(name)) {
        seen.add(name);
        queue.push(name);
      }
    }
  };
  for (const text of extraCodeTexts) scan(text);
  for (const text of codeTexts) scan(text);
  while (queue.length) {
    const name = queue.shift();
    for (const item of byName.get(name) || []) {
      add(item.tag + ' ' + item.name + '=' + item.value.trim());
      scan(item.value);
    }
  }
  return parts;
}

// live is the element the reply replaces: the body in doc mode, whose page code is
// then the head's and the root element's own.
function addsActiveContent(candidate, snapshot, docMode, live) {
  const original = docMode
    ? new DOMParser().parseFromString(snapshot, 'text/html').body
    : (() => { const t = document.createElement('template'); t.innerHTML = snapshot; return t.content.firstElementChild; })();
  const page = document.documentElement;
  const scope = sapScope(page, original, candidate);
  const extra = pageCodeTexts(page, scope, docMode ? live : null);
  const st = sapStateAt(live?.parentElement ?? null, scope);
  const before = original ? activeParts(original, scope, st, extra) : new Map();
  for (const [part, count] of activeParts(candidate, scope, st, extra)) if (count > (before.get(part) || 0)) return true;
  return false;
}

const ACTIVE_REFUSED = 'The reply adds a script or event handler, so it was not applied. AI editing changes content, not code.';

function onDone(payload) {
  if (!session || session.state !== 'requesting') return;
  session.state = 'deciding';

  const warnings = [];
  let candidate = candidateFrom(payload.html || '', session.tag);
  if (!candidate) {
    onError(`reply is not a single <${session.tag}> element`);
    return;
  }
  if (!session.docMode) { // template parsing strips <body>, making this check meaningless there
    const template = document.createElement('template');
    template.innerHTML = payload.html || '';
    if (template.content.children.length > 1) {
      warnings.push('reply had extra root elements \u2014 kept the first');
    }
  }
  if (session.reassertId) candidate.setAttribute('data-edit-id', session.reassertId);
  if (addsActiveContent(candidate, session.snapshot, session.docMode, session.el)) {
    onError(ACTIVE_REFUSED);
    return;
  }

  holdAllSaves();
  session.held = true;

  session.finalCandidate = candidate;
  try {
    sessionMorph(session, candidate); // authoritative morph from the full final HTML
  } catch (error) {
    onError('the reply could not be applied: ' + (error?.message || error));
    return;
  }
  positionChrome();
  dropDraft(session.el); // delivered: the comment is no longer this target's draft
  showBar('ready');
  setBarStatus(readyText(warnings, payload.model), warnings.length ? 'warn' : '');
}

// The reply's own caveats ride with the invitation to keep it, and the model that
// wrote it is named when the host said which one it was.
function readyText(warnings, model) {
  const parts = ['Edit ready.', ...warnings.map(w => '\u26a0 ' + w)];
  if (model) parts.push(`(${model})`);
  return parts.join(' ');
}

function onError(message) {
  if (!session) return;
  revertSession();
  showBar('error');
  setBarStatus(message, 'warn');
}

// Rewind to the pre-edit snapshot and release observers. The paused rewind means
// undo history never sees the abandoned edit.
function revertSession() {
  const s = session;
  session = null;
  if (!s) return;
  if (s.mode === 'session') {
    positionChrome();
    return;
  }
  if (s.target) {
    s.target.discard();
    positionChrome();
    return;
  }
  try {
    if ((s.state === 'requesting' || s.state === 'deciding') && loadedEngine()) {
      sessionMorph(s, s.snapshot, { rewind: true });
    }
  } finally {
    if (s.paused) resumeObservers();
    if (s.held) releaseAllSaves();
    positionChrome();
  }
}

async function keepSession() {
  const s = session;
  if (!s) return;
  session = null;
  if (s.mode === 'session') { closeBar(); return; }
  if (s.target) return keepTarget(s.target);
  // What is on screen is what Keep keeps: the preview may have been edited by hand.
  const liveResult = s.docMode ? strippedBodyHTML() : s.el.outerHTML;
  try {
    sessionMorph(s, s.snapshot, { rewind: true }); // rewind while observers are still paused
  } finally {
    if (s.paused) resumeObservers();    // boundary drain discards the rewind
    if (s.held) releaseAllSaves({ replay: false });
  }
  sessionMorph(s, liveResult);  // recorded: the whole edit = one undo step
  positionChrome();
  showBar('saving');
  setBarStatus('Saving\u2026');
  const lifecycle = barLifecycle;
  const result = await window.clay.save();
  // An older lifecycle's save answers an older bar, and has nothing to say to this one.
  if (lifecycle !== barLifecycle) return;
  if (result && result.ok === false) {
    showBar('error'); // a failed or conflicting save stays on screen until it is dismissed
    setBarStatus(result.msg || SAVE_FAILED, 'warn');
    return;
  }
  setBarStatus((result && result.msg) || 'Saved', result && result.msgType === 'error' ? 'warn' : '');
  scheduleBarClose();
}

// The page area keeps itself: one transaction, its own preview cleared, and the save
// flushed by the surface. A stale result touches nothing and says so on the bar.
async function keepTarget(target) {
  positionChrome();
  showBar('saving');
  setBarStatus('Saving\u2026');
  const lifecycle = barLifecycle;
  let result;
  try {
    result = await target.keep();
  } catch (error) {
    result = { status: 'failed', message: error?.message || SAVE_FAILED };
  }
  if (lifecycle !== barLifecycle) return;
  if (!result || result.status !== 'kept') {
    showBar('error');
    setBarStatus((result && result.message) || SAVE_FAILED, 'warn');
    return;
  }
  setBarStatus(result.message || 'Saved');
  scheduleBarClose();
}

// Stop is live from the moment the request starts, which includes the window where an
// @page save is still in flight and there is no handle yet. Nothing is left on screen:
// the edit is rewound and the bar goes with it.
function stopSession() {
  // A Mode 2 turn only ever took the wire: dismissing it drops the request and the
  // bar, and touches neither the page nor its save lane.
  if (session?.mode === 'session') {
    session.handle?.cancel();
    session = null;
    closeBar();
    return;
  }
  session?.handle?.cancel();
  revertSession();
  closeBar();
}

// Undo is the host's own copy of the file, not a local DOM rewind: this side has no
// pre-turn DOM to go back to, so it asks and then says what happened.
async function undoTurn() {
  const s = session;
  if (!s || s.mode !== 'session') return;
  session = null;
  const lifecycle = barLifecycle;
  showBar('session-undoing');
  setBarStatus('Restoring previous version');
  let outcome;
  try {
    const handle = wire.send({ op: 'undo-turn', turnId: s.turnId }, { helper: HELPER });
    outcome = await handle.done;
  } catch (error) {
    outcome = { state: 'error', error: error?.message };
  }
  if (lifecycle !== barLifecycle || !bar) return;
  if (outcome?.state === 'done' && outcome.result?.ok) {
    setBarStatus('Restored previous version');
    scheduleBarClose();
    return;
  }
  showBar('error');
  setBarStatus(outcome?.error || 'Could not restore the previous version.', 'warn');
}

// ---------------------------------------------------------------- chrome

// Everything below is drawn on somebody else's page, so it follows the hostile-CSS
// contract: runtime-only, no ids or classes, every declaration inline and !important
// from all:initial, in Bevel material from the generated subset. Show and hide go
// through setShown and positions through set(), both !important, so no page rule can
// reveal a hidden part or move a placed one.
const FLOATING = ['z-index:99999', 'padding:0', 'display:inline-grid', 'place-items:center', 'line-height:1', `box-shadow:${SHADOW}`];

function marked(el, name, value) {
  el.setAttribute(name, value);
  return el;
}

function part(el, name) {
  el.setAttribute('data-clay-ai-edit-part', name);
  return el;
}

function buildChrome() {
  const { signal } = listeners;
  styleEl = document.createElement('style');
  styleEl.setAttribute('clay', RUNTIME_ONLY);
  styleEl.textContent = `
    [editmode\\:contenteditable][contenteditable]:focus {
      outline: 1px solid #4a4a6a; outline-offset: 4px; border-radius: 2px;
    }
    ::highlight(clay-ai-edit) { background-color: ${TOKENS['brass-soft']} !important; }
  `;
  document.head.appendChild(styleEl);

  const scheme = `color-scheme:${pageScheme()}`;

  ring = marked(bevelBox('div', [
    'box-sizing:content-box', 'position:fixed', 'z-index:99998', 'pointer-events:none',
    `border:2px solid ${TOKENS.brass}`, 'border-radius:0', scheme,
  ]), 'data-clay-ai-edit', 'ring');
  setShown(ring, false);

  panel = marked(bevelSurface('div', [
    'position:fixed', 'z-index:99999', 'width:min(28rem, calc(100vw - 32px))',
    'padding:12px', 'border-radius:12px', `box-shadow:${SHADOW}`, `font:13px/1.5 ${FONT_SANS}`, scheme,
  ]), 'data-clay-ai-edit', 'panel');
  setShown(panel, false);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'AI edit');

  // The notch on the panel's edge that points at the selected words.
  pointer = part(bevelBox('div', [
    'position:absolute', 'width:12px', 'height:12px', 'pointer-events:none',
    `background:${TOKENS.surface}`, `border-left:1px solid ${TOKENS['line-2']}`, `border-top:1px solid ${TOKENS['line-2']}`,
  ]), 'pointer');
  setShown(pointer, false);

  textarea = part(bevelInput('textarea', {
    rules: ['flex:1', 'min-width:0', 'min-height:40px', 'max-height:9.5em', 'resize:none', 'overflow-y:auto',
      'padding:8px 12px', `font:15px/1.45 ${FONT_SANS}`],
  }), 'input');
  textarea.rows = 1;
  textarea.placeholder = 'Describe the change';
  textarea.setAttribute('aria-label', 'Describe the change');
  textarea.title = 'Enter sends · Shift+Enter adds a line · @fable or @codex picks another agent · @file.ext adds context';

  statusEl = part(bevelText('div', [
    'display:block', 'margin-top:0', `color:${TOKENS.muted}`, `font:12.5px/1.5 ${FONT_MONO}`,
  ]), 'status');
  statusEl.setAttribute('role', 'status');
  statusEl.setAttribute('aria-live', 'polite');

  buttons.send = part(bevelButton('Send', { variant: 'primary', extra: ['min-height:40px', 'flex:none'] }), 'send');
  setShown(buttons.send, true, 'inline-flex');

  const row = bevelBox('div', ['display:flex', 'align-items:flex-start', 'gap:8px']);
  row.append(textarea, buttons.send);

  // The target is a footer of one compact button; the sessions themselves open in a
  // dropdown inside this same composer, so the choice never leaves the box.
  buttons.target = part(bevelButton('Quick edit', {
    small: true,
    variant: 'quiet',
    extra: ['flex:none', 'margin-top:8px', 'align-self:flex-start', 'max-width:100%', 'overflow:hidden', 'text-overflow:ellipsis', 'white-space:nowrap'],
  }), 'target');
  buttons.target.setAttribute('aria-haspopup', 'true');
  buttons.target.setAttribute('aria-expanded', 'false');
  setShown(buttons.target, false, 'inline-flex');

  targetMenu = part(bevelBox('div', [
    'display:none', 'margin-top:8px', 'padding:8px', 'border-radius:10px',
    'max-height:220px', 'overflow-y:auto', 'min-width:0', 'max-width:100%',
    `border:1px solid ${TOKENS['line-2']}`, `background:${TOKENS.ground}`,
  ]), 'target-menu');
  setShown(targetMenu, false);

  panel.append(pointer, row, targetMenu, statusEl, buttons.target);

  // One line, bottom centre, never wider than the viewport it is centred in: the live
  // state of an edit that no longer has a popover. The text takes what the controls
  // leave and ellipsises there, so a long host line cannot push a button off a 375px
  // screen; its full wording stays in the DOM and in the accessible name.
  bar = marked(bevelSurface('div', [
    'position:fixed', 'left:50%', 'bottom:16px', 'transform:translateX(-50%)',
    'z-index:99999', 'width:min(35rem, calc(100vw - 32px))',
    'padding:8px 10px', 'border-radius:12px', 'gap:8px', 'align-items:center',
    `box-shadow:${SHADOW}`, `font:13px/1.5 ${FONT_SANS}`, scheme,
  ]), 'data-clay-ai-edit', 'status-bar');
  setShown(bar, false, 'flex');

  barStatus = part(bevelText('div', [
    'display:block', 'flex:1', 'min-width:0', 'overflow:hidden', 'text-overflow:ellipsis',
    'white-space:nowrap', `color:${TOKENS.muted}`, `font:12.5px/1.5 ${FONT_MONO}`,
  ]), 'bar-status');
  barStatus.setAttribute('role', 'status');
  barStatus.setAttribute('aria-live', 'polite');

  barStop = part(bevelButton('Stop', { extra: ['flex:none'] }), 'bar-stop');
  barKeep = part(bevelButton('Keep', { variant: 'primary', extra: ['flex:none'] }), 'bar-keep');
  barRevert = part(bevelButton('Discard', { variant: 'quiet', extra: ['flex:none'] }), 'bar-revert');
  barClose = part(bevelIconButton(GLYPHS.toastClose, { label: 'Dismiss error' }), 'bar-close');
  barClose.pin({ flex: 'none' });
  for (const control of [barStop, barKeep, barRevert, barClose]) setShown(control, false, 'inline-flex');
  bar.append(barStatus, barStop, barKeep, barRevert, barClose);

  chip = marked(bevelButton('AI', {
    small: true,
    extra: ['position:fixed', 'width:26px', 'height:26px', `font:600 11px/1 ${FONT_SANS}`, ...FLOATING, scheme],
  }), 'data-clay-ai-edit', 'chip');
  chip.title = 'Comment on this (\u2318J)';
  setShown(chip, false, 'inline-grid');

  docBubble = marked(bevelButton('AI', {
    extra: ['position:fixed', 'width:40px', 'height:40px', `font:600 14px/1 ${FONT_SANS}`, ...FLOATING, scheme],
  }), 'data-clay-ai-edit', 'bubble');
  docBubble.title = 'Comment on the whole page';
  placeBubble();

  document.body.append(ring, panel, bar, chip, docBubble);
  syncBubble();

  buttons.send.addEventListener('click', submit);
  buttons.target.addEventListener('click', () => { if (targetMenuOpen) closeTargetMenu(); else openTargetMenu(); });
  barStop.addEventListener('click', stopSession);
  barKeep.addEventListener('click', keepSession);
  barRevert.addEventListener('click', () => {
    if (session?.mode === 'session') { undoTurn(); return; }
    revertSession();
    closeBar();
  });
  barClose.addEventListener('click', () => { if (barMode === 'error') closeBar(); });
  textarea.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!buttons.send.hidden) submit();
    }
  });

  // One line to start, growing with the request up to the max-height.
  textarea.addEventListener('input', fitTextarea);

  chip.addEventListener('mousedown', (event) => event.preventDefault()); // keeps the page's selection alive
  chip.addEventListener('click', () => {
    const target = chipTarget;
    const selection = chipSelection;
    hideChip();
    if (target && !session && !barMode) openPanel(target, selection || quoteFromSelection(target));
  });
  docBubble.addEventListener('click', () => {
    if (session || barMode) return;
    // Like a click outside, a second click keeps a typed comment: it closes an empty panel only.
    if (!panel.hidden && anchorEl === document.body) {
      if (textarea.value.trim()) textarea.focus();
      else closePanel();
      return;
    }
    openPanel(document.body, quoteFromSelection(document.body));
  });

  window.addEventListener('scroll', () => { positionChrome(); hideChip(); }, { passive: true, signal });
  window.addEventListener('resize', () => { placeBubble(); if (panel && !panel.hidden) fitTextarea(); positionChrome(); }, { passive: true, signal });
  // A docked CMS sidebar shifts the page under this chrome.
  const replace = () => { placeBubble(); positionChrome(); };
  document.addEventListener('hcms:open', () => { replace(); setTimeout(replace, 350); }, { signal });
  document.addEventListener('hcms:close', () => { replace(); setTimeout(replace, 350); }, { signal });
  const bodyChildren = new MutationObserver(() => syncBubble());
  bodyChildren.observe(document.body, { childList: true });
  observers.push(bodyChildren);

  // A target removed from the page ends its edit, so the save hold and the paused
  // observers never outlive it. A running bar is no exception: it is torn down with
  // the target it was describing.
  const targetGone = new MutationObserver(() => {
    if (anchorEl && !anchorEl.isConnected) anchorGone();
  });
  targetGone.observe(document.body, { childList: true, subtree: true });
  observers.push(targetGone);
}

// The panel's height changes as the box grows and the status line fills, so it is
// placed again after each change.
function placePanelAgain() {
  if (anchorEl?.isConnected) positionChrome();
}

function fitTextarea() {
  set(textarea, 'height', 'auto');
  if (textarea.value) set(textarea, 'height', textarea.scrollHeight + 2 + 'px');
  placePanelAgain();
}

// The whole-page bubble belongs to pages built from [data-edit-id] sections, and it
// stands down while the bar holds the screen. A plain page gets the selection chip and
// the shortcut instead.
function syncBubble() {
  const doc = docBubble?.ownerDocument;
  if (!doc) return;
  const wanted = !barMode && helperState === 'ready' && !!doc.querySelector('[data-edit-id]');
  setShown(docBubble, wanted, 'inline-grid');
  if (wanted) paintLook(docBubble);
}

// The selected words stay marked while the person types, through the CSS Custom
// Highlight API, so the page's DOM never changes.
function highlight(range) {
  if (!range || typeof window.Highlight !== 'function' || !window.CSS?.highlights) return;
  window.CSS.highlights.set(HIGHLIGHT, new window.Highlight(range));
}

function clearHighlight() {
  window.CSS?.highlights?.delete(HIGHLIGHT);
}

function applyHelperState() {
  const on = helperState === 'ready' || (sessionsListed() && !anchorEl?.aiTarget);
  textarea.disabled = !on;
  if (on) {
    if (offShown && statusEl.textContent === offShown) setStatus('');
    offShown = null;
  } else {
    offShown = helperNote || OFF_MESSAGE;
    setStatus(offShown, 'warn');
  }
  setShown(buttons.send, on, 'inline-flex');
  syncBubble();
}

// The host's toggle can change while the page is open, so each opening asks again.
function refreshHelperState() {
  return helperStateNow().then((state) => {
    if (!panel) return; // the session this asked for has ended
    helperState = state || 'unavailable';
    if (!panel.hidden && !session) applyHelperState();
    else syncBubble();
  }).catch(() => {});
}

// The bubble sits in the bottom-right corner.
function placeBubble() {
  if (!docBubble) return;
  docBubble.pin({ right: '16px', bottom: '16px' });
  paintLook(docBubble);
}

// ---------------------------------------------------------------- hover chip

function showChipFor(unit) {
  clearTimeout(chipHideTimer);
  chipHideTimer = null;
  chipTarget = unit;
  chipSelection = undefined;
  const rect = unit.getBoundingClientRect();
  chip.pin({
    left: Math.min(rect.right + 8, window.innerWidth - 34) + 'px',
    top: Math.max(8, rect.top) + 'px',
  });
  setShown(chip, true, 'inline-grid');
  paintLook(chip);
}

function hideChip() {
  clearTimeout(chipHideTimer);
  chipHideTimer = null;
  setShown(chip, false, 'inline-grid');
  chipTarget = null;
  chipSelection = undefined;
}

function scheduleChipHide() {
  if (chip.hidden || chipHideTimer) return;
  chipHideTimer = setTimeout(hideChip, 400);
}

// The chip at the end of a selection: for people who do not know the shortcut, and
// for browsers that keep Ctrl+J for themselves.
function showChipForSelection() {
  if (session || barMode || !panel.hidden || helperState !== 'ready' || pageOwnsFocus()) return;
  const range = liveRange();
  const target = range && targetFromRange(range);
  const selection = target && selectionIn(range, target);
  if (!selection) {
    if (chipSelection) hideChip();
    return;
  }
  const rects = typeof range.getClientRects === 'function' ? range.getClientRects() : [];
  const end = rects.length ? rects[rects.length - 1] : target.getBoundingClientRect();
  clearTimeout(chipHideTimer);
  chipHideTimer = null;
  chipTarget = target;
  chipSelection = selection;
  chip.pin({
    left: Math.min(end.right + 6, window.innerWidth - 34) + 'px',
    top: Math.max(8, end.top + end.height / 2 - 13) + 'px',
  });
  setShown(chip, true, 'inline-grid');
  paintLook(chip);
}

// Compose-only messages: the host's switch being off and a request too large to send
// both belong to the box the person is typing in, because the box stays open for them.
function setStatus(text, tone) {
  set(statusEl, 'margin-top', text ? '8px' : '0');
  statusEl.textContent = text || '';
  if (tone === 'warn') statusEl.setAttribute('data-tone', 'warn');
  else statusEl.removeAttribute('data-tone');
  set(statusEl, 'color', tone === 'warn' ? TOKENS.ox : TOKENS.muted);
  placePanelAgain();
}

function setBarStatus(text, tone) {
  barStatus.textContent = text || '';
  // A warning says what to do next, so it wraps instead of ending in an ellipsis.
  set(barStatus, 'white-space', tone === 'warn' ? 'normal' : 'nowrap');
  if (tone === 'warn') barStatus.setAttribute('data-tone', 'warn');
  else barStatus.removeAttribute('data-tone');
  set(barStatus, 'color', tone === 'warn' ? TOKENS.ox : TOKENS.muted);
}

// One place decides what a bar state looks like, so the bubble and the ring can never
// disagree with it. A pending delayed close belongs to the state that scheduled it.
function showBar(mode) {
  clearTimeout(barCloseTimer);
  barCloseTimer = null;
  const wasOpen = !!barMode;
  const focused = document.activeElement;
  barMode = mode;
  const controls = {
    working: [barStop],
    ready: [barKeep, barRevert],
    error: [barClose],
    saving: [],
    'session-waiting': [barStop],
    'session-updated': [barKeep, barRevert],
    'session-undoing': [],
  }[mode] || [];
  // A Mode 2 turn has nothing to preview and nothing to rewind: while it waits the
  // only control is Dismiss, and once it lands Keep or Undo. A host that kept no copy
  // of the file drops Undo rather than offering it.
  const shown = mode === 'session-updated' && session?.mode === 'session' && !session.undoAvailable
    ? controls.filter(control => control !== barRevert)
    : controls;
  barStop.setLabel(mode === 'session-waiting' ? 'Dismiss' : 'Stop');
  barRevert.setLabel(mode === 'session-updated' ? 'Undo' : 'Discard');
  const all = [barStop, barKeep, barRevert, barClose];
  for (const control of all) {
    setShown(control, shown.includes(control), 'inline-flex');
  }
  hideChip();
  setShown(bar, true, 'flex');
  syncBubble();
  positionChrome();
  paintLook(bar);
  // The bar opens on the control that belongs to its state, and a state change moves
  // focus only when the button holding it has just gone away.
  const first = shown[0];
  if (first && (!wasOpen || (all.includes(focused) && !shown.includes(focused)))) {
    first.focus({ preventScroll: true });
  }
}

function scheduleBarClose() {
  clearTimeout(barCloseTimer);
  const lifecycle = barLifecycle;
  barCloseTimer = setTimeout(() => {
    if (lifecycle && lifecycle === barLifecycle) closeBar();
  }, 1500);
}

// The bar is over: the edit it described is finished, so the target goes with it.
function closeBar(lifecycle) {
  if (lifecycle !== undefined && lifecycle !== barLifecycle) return; // a stale teardown
  clearTimeout(barCloseTimer);
  barCloseTimer = null;
  barLifecycle = null;
  if (!panel.hidden) storeDraft(); // an open composer keeps its text through a teardown
  barMode = null;
  setShown(bar, false, 'flex');
  setBarStatus('');
  anchorEl = null;
  anchorRange = null;
  returnFocus = null;
  pendingSelection = undefined;
  clearHighlight();
  setShown(panel, false);
  textarea.value = '';
  setShown(ring, false);
  setShown(pointer, false);
  syncBubble();
}

// The ring follows the target while anything is on screen for it, which includes every
// bar mode; the panel is placed only while it is the thing on screen.
function positionChrome() {
  // A Block document keeps a fixed bar of its own at the bottom on a phone, and the
  // editor already reserves the room for it: the status bar sits above that.
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
  set(bar, 'bottom', pageAi()?.active() && coarse ? '112px' : '16px');
  if (!anchorEl) return;
  if (!anchorEl.isConnected) { anchorGone(); return; }
  if (anchorEl === document.body) {
    // document mode: no ring, panel pinned above the bubble
    setShown(ring, false);
    setShown(pointer, false);
    if (panel.hidden) return;
    const bubble = docBubble.getBoundingClientRect();
    const width = panel.offsetWidth || 480;
    set(panel, 'left', Math.max(16, Math.min((bubble.right || window.innerWidth - 16) - width, window.innerWidth - width - 16)) + 'px');
    set(panel, 'top', Math.max(16, (bubble.top || window.innerHeight - 56) - (panel.offsetHeight || 120) - 12) + 'px');
    return;
  }
  const rect = anchorEl.getBoundingClientRect();
  // With selected words the highlight marks them until Send; the ring is for a whole element and for a running edit.
  setShown(ring, !!barMode || !pendingSelection || !!session);
  set(ring, 'left', rect.left - 5 + 'px');
  set(ring, 'top', rect.top - 5 + 'px');
  set(ring, 'width', rect.width + 6 + 'px');
  set(ring, 'height', rect.height + 6 + 'px');
  if (panel.hidden) return;
  // Under the selection while it is still in the page, else under the element.
  const at = anchorRange && anchorRange.startContainer.isConnected && typeof anchorRange.getBoundingClientRect === 'function'
    ? anchorRange.getBoundingClientRect() : null;
  const place = at && (at.width || at.height) ? at : rect;
  const panelWidth = panel.offsetWidth || 480;
  const left = Math.max(16, Math.min(place.left, window.innerWidth - panelWidth - 16));
  let top = place.bottom + 10;
  const panelHeight = panel.offsetHeight || 120;
  if (top + panelHeight > window.innerHeight - 16) {
    top = Math.max(16, place.top - panelHeight - 10);
  }
  set(panel, 'left', left + 'px');
  set(panel, 'top', top + 'px');

  // The pointer sits above the start of the selection, on the top edge, or on the
  // bottom edge when the panel had to open above it.
  const below = top >= place.bottom;
  const tip = Math.max(14, Math.min(place.left + 10 - left, panelWidth - 28));
  setShown(pointer, true);
  set(pointer, 'left', tip + 'px');
  set(pointer, 'top', below ? '-7px' : (panelHeight - 6) + 'px');
  set(pointer, 'transform', below ? 'rotate(45deg)' : 'rotate(225deg)');
}

function openPanel(el, quote) {
  // A composer already open on the same target keeps its box as it is. On another target
  // its text travels with the person and the old target's draft is cleared.
  const wasOpen = !panel.hidden;
  const sameTarget = wasOpen && anchorEl === el;
  const changedTarget = wasOpen && !!anchorEl && anchorEl !== el;
  const carried = changedTarget ? textarea.value : null;
  if (changedTarget) dropDraft(anchorEl);
  const range = quote ? liveRange() : null; // read before focus moves into the panel
  const active = document.activeElement;
  returnFocus = active && active !== document.body && !panel.contains(active) ? active : null;
  anchorEl = el;
  anchorRange = range ? range.cloneRange() : null;
  hideChip();
  setShown(panel, true);
  pendingSelection = quote;
  const shown = quote
    ? (quote.text.trim().length > 400 ? quote.text.trim().slice(0, 400) + '\u2026' : quote.text.trim())
    : (el.aiTarget ? el.label : '');
  panel.dataset.quote = shown;
  setStatus('');
  if (!sameTarget) textarea.value = carried ? carried : (drafts.get(el) || '');
  highlight(anchorRange);
  applyHelperState();
  positionChrome();
  fitTextarea();
  paintLook(panel);
  paintLook(ring);
  closeTargetMenu();
  paintTarget();
  textarea.focus();
  // The helper's own answer decides whether this composer may ask for sessions at all.
  // Keep the promise so a fast submit awaits fresh session handles before sending.
  const pending = refreshHelperState().then(refreshSessions).catch(() => {});
  sessionRefresh = pending.finally(() => { if (sessionRefresh === pending) sessionRefresh = null; });
}

// Typing that was not sent is not thrown away: it is the target's draft until the
// panel is opened on that target again.
function storeDraft() {
  if (!anchorEl) return;
  keepDraft(anchorEl, textarea.value);
}

function closePanel() {
  if (session) { session.handle?.cancel(); revertSession(); }
  const back = returnFocus;
  const hadFocus = panel.contains(document.activeElement);
  storeDraft();
  anchorEl = null;
  anchorRange = null;
  returnFocus = null;
  pendingSelection = undefined;
  clearHighlight();
  picker?.close();
  closeTargetMenu();
  setShown(panel, false);
  setShown(ring, false);
  textarea.value = '';
  fitTextarea();
  if (hadFocus && back && back.isConnected) back.focus({ preventScroll: true });
}

// The send path closes the box without cancelling anything and without letting the
// target go: the request is now about that element, and the ring stays on it.
function closePanelForSend() {
  picker?.close();
  anchorRange = null;
  returnFocus = null;
  pendingSelection = undefined;
  clearHighlight();
  closeTargetMenu();
  setShown(panel, false);
  textarea.value = '';
  fitTextarea();
  positionChrome();
  paintLook(ring);
}

// The target is gone from the page: whatever was live for it ends, and no observer,
// save hold or piece of chrome is left behind.
function abandonTarget() {
  const s = session;
  if (s) { s.handle?.cancel(); revertSession(); }
  closeBar();
}

// A live-sync morph can replace the element a Mode 2 turn was opened on, and that is
// the session doing its job: the bar and the turn stay, only the ring and the pointer
// have nothing left to point at.
function sessionTurnLive() {
  return session?.mode === 'session' || barMode === 'session-waiting' ||
    barMode === 'session-updated' || barMode === 'session-undoing';
}

function anchorGone() {
  if (sessionTurnLive()) {
    anchorEl = null;
    setShown(ring, false);
    setShown(pointer, false);
    return;
  }
  abandonTarget();
}

async function submit() {
  const openEl = anchorEl;
  const openQuote = pendingSelection;
  if (!openEl || session) return;
  if (sessionRefresh) {
    await sessionRefresh;
    if (!panel || panel.hidden || anchorEl !== openEl || session) return;
  }
  const comment = textarea.value.trim();
  if (!comment) return;
  // A Block document keeps its own surface and its own one-shot contract: a session
  // never takes its place.
  if (selectedTarget && !openEl.aiTarget) sendSessionTurn(openEl, comment, openQuote);
  else if (helperState === 'ready') sendRequest(openEl, comment, openQuote);
}

// ---------------------------------------------------------------- interactions

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');

// Cmd+J on a Mac, Ctrl+J elsewhere. event.code covers keyboard layouts where the
// J key types another letter.
function isShortcut(event) {
  const modifier = IS_MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (!modifier || event.shiftKey || event.altKey || event.repeat || event.isComposing) return false;
  return event.code === 'KeyJ' || (event.key || '').toLowerCase() === 'j';
}

// A field the page owns keeps its own Ctrl+J, and so does the panel's own box.
function pageOwnsFocus() {
  const el = deepActiveElement();
  if (!el || el === document.body) return false;
  if (panel && panel.contains(el)) return !panel.hidden;
  return el.matches('input,textarea,select');
}

// An Escape the page owns stays the page's: it was already handled, a modal is up, or the
// caret is in a field the page owns. Nothing this plugin drew counts as somebody else's.
const MODAL_SELECTOR = '[data-clay-modal], dialog[open], [aria-modal="true"]';
const PAGE_FIELD = 'input,textarea,select,[contenteditable=""],[contenteditable="true"]';

function escapeIsMine(event) {
  if (event.defaultPrevented) return false;
  if (document.querySelector(MODAL_SELECTOR)) return false;
  const el = deepActiveElement();
  if (!el || el === document.body) return true;
  if (panel.contains(el) || bar.contains(el)) return true;
  if (el.isContentEditable === true) return false;
  return !el.matches(PAGE_FIELD);
}

function wireInteractions() {
  const { signal } = listeners;
  // Clicks: text units are contenteditable (caret) and figures keep their own
  // interactivity, so neither is intercepted, and nothing here prevents the click from
  // landing. Any click on the page away from ClayJS chrome closes the box, a click
  // inside the anchored element included: the caret goes where the person clicked and
  // what they had typed waits as that target's draft. Bare section padding still opens
  // the box, and clicking another section moves it there.
  // Where the pointer went down decides whose click this is: a drag that starts in the
  // box and ends on the page is still the box's, not a click away from it.
  document.addEventListener('pointerdown', (event) => {
    panelPointerDown = panel.contains(event.target);
  }, { capture: true, signal });

  document.addEventListener('click', (event) => {
    const startedInPanel = panelPointerDown;
    panelPointerDown = false;
    if (startedInPanel) return;
    // The dropdown answers a click off it before the composer answers it.
    if (targetMenuOpen && !panel.contains(event.target)) { closeTargetMenu(); return; }
    if (panel.contains(event.target) || bar.contains(event.target) || chip.contains(event.target) || docBubble.contains(event.target) || picker?.contains(event.target)) return;
    if (session || barMode) return; // one edit at a time, and the bar owns the screen
    const section = event.target.closest?.('[data-edit-id]');
    const unit = section ? unitFrom(event.target) : null;
    if (section && unit === section) {
      const same = !panel.hidden && section === anchorEl;
      if (!panel.hidden) closePanel();
      if (!same) openPanel(section, quoteFromSelection(section));
    } else if (!panel.hidden) {
      closePanel();
    }
  }, { signal });

  // Hover chip: follows the unit under the cursor while no panel is open.
  let lastMove = 0;
  document.addEventListener('mousemove', (event) => {
    const now = Date.now();
    if (now - lastMove < 80) return;
    lastMove = now;
    if (session || barMode || !panel.hidden) { scheduleChipHide(); return; }
    if (helperState !== 'ready' || chipSelection) return;
    if (chip.contains(event.target)) { clearTimeout(chipHideTimer); chipHideTimer = null; return; }
    const unit = unitFrom(event.target);
    if (unit) showChipFor(unit);
    else scheduleChipHide();
  }, { signal });

  document.addEventListener('keydown', (event) => {
    if (isShortcut(event)) {
      if (barMode || session || pageOwnsFocus()) return;
      const ai = pageAi();
      if (ai?.active()) {
        // A selection, or the block the caret sits in; with neither, edit mode opens
        // the whole-page compose box rather than swallowing the key.
        const chosen = ai.targetFromSelection() ?? (isEditMode ? ai.wholePage?.() : null);
        if (!chosen) return;
        event.preventDefault();
        openPanel(chosen, chosen.quote);
        return;
      }
      // A Block document whose surface is not ready has no DOM path to fall back on.
      if (blockDocWithoutSurface()) return;
      if (anchorEl && !anchorEl.isConnected) closePanel();
      const range = liveRange();
      let target = range ? targetFromRange(range) : null;
      if (!target) {
        // Section pages: a caret inside a unit, or the unit under the hover chip.
        const selection = window.getSelection();
        let node = selection && selection.anchorNode;
        if (node && node.nodeType !== 1) node = node.parentElement;
        target = (node && unitFrom(node)) || chipTarget;
      }
      // Nothing to open: in edit mode the whole page opens, and a host listing AI
      // editing as unavailable opens it too so the person reads why. Otherwise the
      // key stays the browser's.
      if (!target) {
        if (!isEditMode && helperState !== 'unavailable') return;
        target = document.body;
      }
      event.preventDefault();
      openPanel(target, quoteFromSelection(target));
      return;
    }
    if (event.key !== 'Escape') return;
    if (!escapeIsMine(event)) return;
    if (targetMenuOpen) { closeTargetMenu(); return; }
    // The bar answers before the box: Working stops, Ready keeps (the edit is one undo
    // step, so keeping is the safe answer), Error and Saving have nothing to do.
    if (barMode === 'working') { stopSession(); return; }
    if (barMode === 'ready' || barMode === 'session-updated') { keepSession(); return; }
    if (barMode === 'error') { closeBar(); return; }
    if (barMode) return;
    if (!panel.hidden) closePanel();
  }, { signal });

  document.addEventListener('selectionchange', () => {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(showChipForSelection, 150);
  }, { signal });
}

// ---------------------------------------------------------------- boot

async function loadHelper() {
  const token = ++chromeToken;
  helperState = await helperStateNow();
  return token === chromeToken;
}

function build() {
  if (!helperState || panel) return;
  listeners = new AbortController();
  buildChrome();
  wireInteractions();
}

// Whether this host lists an ai-edit helper at all, ready or turned off. The menu asks
// before it offers Ask AI, so a page whose host cannot answer never shows the item.
async function available() {
  await (boot || loadHelper());
  return helperState === 'ready' || helperState === 'unavailable';
}

async function init() {
  if (!startsAtImport() || panel) return;  // an owner/editor feature, built once
  if (!(await loadHelper())) return;
  build();
}

// A target the composer can be opened on: a connected content element of this
// document. ClayJS chrome, transient UI, everything the save strips and everything
// that holds no text are not targets.
function canOpenTarget(el) {
  return el instanceof Element && el.ownerDocument === document &&
    document.body.contains(el) && !el.closest('[data-clay-ai-edit]') &&
    !el.closest(STRIP_FROM_SAVE) && !el.closest(SNAPSHOT_REMOVE_SELECTOR) && !el.closest(NOT_TEXT);
}

// `await clay.aiEdit.open(element, { prompt: 'Add a bar chart above the table. Keep the table.' })`
// opens the existing composer and returns true when opened, false when unavailable,
// busy or the target cannot be edited. It does not send automatically. The prompt
// seeds an empty per-target draft; previously typed text is preserved. The target
// must be a connected content element in this document. Controls and transient UI
// are not valid targets. A listed but disabled helper opens the existing setup
// explanation with Send unavailable, just like the keyboard shortcut.
async function open(el, { prompt } = {}) {
  // A Block document is rewritten through its own surface: only the whole document
  // is a DOM entry point, and any element inside the editor is refused. This is the
  // guard that keeps the morph path off the editor.
  if (blockDocWithoutSurface()) return false;
  if (pageAi()?.active() && el !== document.body) return false;
  if (!canOpenTarget(el)) return false;
  await init();
  // A click listener that calls this runs its microtasks before the same click reaches
  // the click-away handler, so the opening has to wait for that event to finish.
  await new Promise(resolve => setTimeout(resolve, 0));
  if (!panel || session || barMode) return false;
  const ai = pageAi();
  const target = ai?.active() ? ai.wholePage() : el;
  if (target === el ? !canOpenTarget(el) : !target.isConnected) return false;
  if (!panel.hidden && anchorEl === target) {
    textarea.focus();
    return true;
  }
  if (typeof prompt === 'string' && !drafts.has(target)) keepDraft(target, prompt);
  openPanel(target, null);
  return true;
}

// `clay.aiEdit.openTarget(target)` opens the composer on a target the page built
// itself, such as a tool block's Revise or the new tool `/ai` asked for. Returns true
// when the composer is showing for it.
async function openTarget(target) {
  if (!target || target.aiTarget !== true) return false;
  await init();
  // The click or the key that asked is still travelling to the click-away handler, as
  // in open().
  await new Promise(resolve => setTimeout(resolve, 0));
  if (!panel || session || barMode) return false;
  if (!target.isConnected) return false;
  if (!panel.hidden && anchorEl === target) {
    textarea.focus();
    return true;
  }
  openPanel(target, target.quote ?? null);
  return true;
}

// `await clay.aiEdit.pick()` starts the area picker: the page under the pointer, one
// click per block, and the composer on whatever is chosen. A Block document names its
// own targets; anywhere else the picker hit-tests the page itself. Returns true when
// the picker is up, false when there is nothing to pick with.
async function pick() {
  await init();
  if (blockDocWithoutSurface()) return false;
  // The click that called this is still travelling to the click-away handler, exactly
  // as in open().
  await new Promise(resolve => setTimeout(resolve, 0));
  if (!panel || session || barMode) return false;
  if (picker?.picking) return true;
  const ai = pageAi();
  // The overlay loads here, where it is opened, not at boot. A failed fetch is the
  // same answer as nothing to pick with: the menu says so and nothing else changes.
  const mod = await import("./ai-edit/picker.js").catch(() => null);
  if (!mod) return false;
  picker = mod.createPicker({
    surface: ai?.active() ? ai : null,
    onPicked: (target) => openPanel(target, target.quote),
    onWholePage: () => openPanel(ai?.active() ? ai.wholePage() : document.body),
    onCancel: () => { if (!panel.hidden) closePanel(); },
  });
  picker.open();
  return true;
}

/**
 * A committed exit: the chrome, every handler this session added and every page
 * observer go. What the person typed is a draft, and an exit that could not represent it
 * never gets here, so nothing unsent is thrown away by this.
 */
function teardown() {
  chromeToken++;
  const s = session;
  session = null;
  try {
    s?.handle?.cancel();
    if (s) {
      if (s.paused) resumeObservers();
      if (s.held) releaseAllSaves();
    }
  } catch {}
  clearTimeout(selectionTimer);
  selectionTimer = null;
  clearTimeout(chipHideTimer);
  chipHideTimer = null;
  clearTimeout(barCloseTimer);
  barCloseTimer = null;
  clearHighlight();
  listeners?.abort();
  listeners = null;
  for (const observer of observers) observer.disconnect();
  observers = [];
  picker?.close();
  picker = null;
  for (const node of [styleEl, ring, panel, bar, chip, docBubble]) node?.remove();
  styleEl = ring = panel = textarea = statusEl = pointer = bar = barStatus = null;
  barStop = barKeep = barRevert = barClose = chip = docBubble = targetMenu = null;
  buttons = {};
  barMode = null;
  barLifecycle = null;
  anchorEl = null;
  anchorRange = null;
  returnFocus = null;
  pendingSelection = undefined;
  chipTarget = null;
  chipSelection = undefined;
  panelPointerDown = false;
  helperState = null;
  helperSessions = false;
  helperNote = '';
  offShown = null;
  sessionListToken++;
  sessionRefresh = null;
  sessionTargets = { enabled: false, bound: null, sessions: [] };
  selectedTarget = null;
  targetPicked = false;
  targetMenuOpen = false;
  drafts = new WeakMap();
  drafted.clear();
}

/**
 * ai-edit as a mode lease.
 *
 * Preparing this lease asks the host whether it lists a ready helper, which is safe while
 * the committed mode is still view; the commit that enters edit builds the chrome, inert
 * until somebody opens it, exactly as `clay.aiEdit.init()` does. What a session adds is
 * everything still unresolved — a request on the wire, a preview waiting for Keep or
 * Discard, a comment typed and not sent — so `quiesce` refuses the exit and `resume`
 * leaves that same preview, comment and selection timer exactly as they were.
 * `dispose` (after the barrier) stops every editor-only handler and takes the chrome
 * down, so a save or selection event in view draws nothing. `initial: true` adopts the
 * chrome the boot's own import built, and asks the host nothing a second time.
 */
export function aiEditParticipant() {
  return {
    id: "clay:ai-edit",
    order: 950, // after the wire (900): this request is sent through it
    prepare(context = {}) {
      const initial = context.initial === true;
      return {
        ready: initial ? boot : loadHelper(),
        enable() {
          if (!initial) build();
        },
        quiesce() {
          const unsent = panel && !panel.hidden && textarea.value.trim() !== '';
          const pending = [];
          if (session) pending.push(session.id);
          if (picker?.picking) pending.push('picker');
          if (barMode === 'saving') pending.push('save');
          if (unsent) pending.push('prompt');
          if (!pending.length) return;
          throw Object.assign(new Error('clay.aiEdit: an edit here is still unresolved'), {
            code: 'pending-input',
            pending,
          });
        },
        resume() {},
        dispose() {
          teardown();
        },
      };
    },
  };
}

// The boot's own answer, which an explicit edit boot's exit adopts rather than re-asking.
let boot = null;
onDomReady(() => { boot = init().then(() => {}, () => {}); });

export { aiEditParticipant as modeParticipant };

export const aiEdit = { init, open, openTarget, pick, available };
