import { FEATURES, featureForNode, featureForType } from "../page/features/registry.js";
import { mergeEngine } from "../sync/merge-engine.js";
import { registerUnsavedState, reloadAfterDiscard } from "../lib/unsaved-state.js";
import Mutation from "../lib/mutation.js";
import { hostMeta } from "../core/host-meta.js";
import { savePageForce, holdAllSaves, releaseAllSaves, suspendAutosave, resumeAutosave, getLastSavedBytes, savesAdmitted, claimFailure } from "../core/save.js";
import { saveFeedback } from "../core/save-feedback.js";
import { setSaveHeader, onSaveAccepted } from "../core/save-core.js";
import { lastSeenEtag, representedEtag, recordEtag } from "../core/etag.js";
import { captureForSaveAndComparison } from "../core/snapshot.js";
import { storeOf, stageStore, closeStore, checkpointWithin, requestCheckpoint, requestExitCheckpoint, fastLane, localLane, lanePending, pageLaneReady, pageWriterReady, registerPageCheckpoints } from "./live.js";
import { serializeLive } from "../live/ops.js";
import { parseJsonRelaxed } from "../vendor/hyper-morph-json.vendor.js";
import { saveStateFor, pageStateFor, downloadPageCopy, downloadSnapshot } from "../page/save-states.js";
import toast, { toastPersistent, dismissPersistent } from "../ui/toast-lazy.js";
import { claim } from "../page/runtime-owner.js";
import { authorIdentity } from "../page/ybind/author.js";
import { createInstall, disposeInstall, addDisposer, finishError, isCurrent, ownsView, runBoot, activateInput } from "../page/boot.js";
import { capabilityAdvertised } from "../page/tool-capability.js";
import { startsAtImport, isDraftMode, fromDisk } from "../core/is-edit-mode.js";
import { toolViews } from "../page/tool-views.js";
import { style } from "../lib/hostile-css.js";
import { addViewHook } from "../page/view-hooks.js";
import { previewShown } from "../page/ai-preview.js";

const ARTICLE_SEL = "article[data-blockeditor]";
const TAG_SEL = 'script[type="application/json"][merge="blockeditor"][clay~="live"]';
const BLOCKED = { state: "blocked", code: "unsupported-host", message: "This host does not support page editing" };
const CHANGED_TEXT = "This page was changed outside the editor. Reload to see it.";
const KEEP_DEADLINE_MS = 5000;
const RETRY_BOUND_MS = 45000;
const GENERIC_ERROR = "Couldn't save";
const GENERIC_OFFLINE = "Offline, will retry";
const TOO_LARGE_TEXT = "Change too large to save";
// A page kept only in this browser (a visitor's draft, a copy of a page its host cannot
// save) stores no uploads: a picture goes inside the document, as on any host that stores
// no files (page/media.js), and reaches the file with the download.
const localUpload = () => Promise.resolve({ ok: false, code: "unsupported", msg: "" });
const localMeta = () => ({ spec: null, extensions: ["blockeditor"], document: null });
// A file opened from disk keeps its page in this browser through the demo plugin, which
// answers the page's saves (loader-logic.js adds it there).
const inBrowser = fromDisk && !isDraftMode;
const localOnly = (inst) => isDraftMode || fromDisk || inst?.copy === true;
const DOWNLOAD_LABEL = "Download copy";
const downloadLabel = (code) => (code === "revoked" ? "Download" : DOWNLOAD_LABEL);
// The reason a held save returns while a copy is open. It is not shown on screen.
const COPY_HOLD = "This page is a copy its host cannot save; download it to keep the changes.";
const CLIENT_KEY = /^[ur][0-9a-z]+(-[0-9a-z]+){2}$/;
export const PAGE_FULL_MESSAGE = "Page is full, can't save changes";
const OVERWRITTEN_TEXT = "Some changes you made were replaced by a change made outside the editor.";
const REPLACED_HOLD = "The page was changed outside the editor; reload to see it.";
const LOADING_MS = 150;
const LOADING_TEXT = "Loading the editor\u2026";
// The hold a managed session keeps between preparation and its commit: no save, no
// checkpoint and no live frame of this tab's reaches the file while the mode is still
// view. Released without replay, because a save missed here belongs to no session.
const SESSION_HOLD = "the page session has not committed yet";

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// A tag that is not a page this release reads. It is decided from the JSON alone, so a
// page that cannot be booted says so without the page's own code.
function unreadablePage(value) {
  if (!isPlainObject(value)) {
    console.warn("clayjs: page plugin: the page tag is not JSON, leaving the page as saved HTML");
    return "invalid-blockeditor-json";
  }
  if (value.v !== 1 || !isPlainObject(value.y) || Object.hasOwn(value, "blocks") || Object.hasOwn(value, "deleted")) {
    console.warn("clayjs: page plugin: the page tag is not a strict Yjs page, leaving the page as saved HTML");
    return "unsupported-blockeditor-format";
  }
  return null;
}

// The page's own code reaches ProseMirror and Yjs, so it is a separate download: the
// plugin chunk evaluates without either vendor, and the room join starts while it
// arrives. Every step that needs it awaits the one boot-pack import, which carries the
// page code and the parts they share in one static graph, so a module they share is
// never linked by two imports at once; the pack starts the editor's own download
// beside it. A step that needs it awaits pageCodeReady(); the synchronous paths read
// pageCode, which the boot has awaited before the room's state reaches them.
let pageCode = null;
let pageCodeLoading = null;
// A copy a code swap imports (lib/runtime-swap.js) stays inert until copy.start below.
const importedBySwap = globalThis[Symbol.for("clay.swap.importing")] === "clay:blockeditor";
function pageCodeReady() {
  // A live copy takes the page's saves with its code even when a module of that code first
  // ran for a swap, which left the projection to copy.start.
  pageCodeLoading ??= import("../page/boot-pack.js").then((pack) => {
    if (!importedBySwap) pack.takeSaves();
    return (pageCode = pack);
  });
  return pageCodeLoading;
}

// The parts a document asks for, read off the document itself: the state a view holds
// can have gained a block the saved article never had, from the room or from an
// adoption, and input waits for those parts as it does for the saved article's.
function docFeatureIds(doc) {
  const ids = new Set();
  doc.forEach((node) => {
    const id = featureForNode(node);
    if (id) ids.add(id);
  });
  return [...ids];
}

// A wait longer than a moment says so. One quiet line inside the article, drawn as
// editor UI so it never reaches a snapshot, and gone the moment the boot settles.
function clearLoadingStatus(inst) {
  if (inst.statusTimer) {
    clearTimeout(inst.statusTimer);
    inst.statusTimer = null;
  }
  inst.statusNote?.remove();
  inst.statusNote = null;
}

function armLoadingStatus(inst, article) {
  clearLoadingStatus(inst);
  inst.statusTimer = setTimeout(() => {
    inst.statusTimer = null;
    if (!isCurrent(inst)) return;
    const note = article.ownerDocument.createElement("div");
    note.className = "blockeditor-boot-status";
    note.setAttribute("clay", "editor-ui");
    note.setAttribute("sap-ignore", "");
    note.setAttribute("role", "status");
    style(note, [
      "display:block", "margin:0 0 1em", "font:500 13px/1.6 system-ui, sans-serif",
      "color:color-mix(in srgb, currentColor 55%, transparent)", "user-select:none",
    ]);
    note.textContent = LOADING_TEXT;
    article.prepend(note);
    inst.statusNote = note;
  }, LOADING_MS);
}

let generation = 0;
let active = null;
// A boot that ends in error says so after the installation it ended is gone, so the
// result outlives the dispose that releases what that boot started.
let ended = null;

// Shorter than installAdoption's 10 s hold, so an unelected room still adopts.
export const WRITER_WAIT_MS = 8_000;
// ai-edit loads late, after the editor takes input, so the first /ai or Revise can
// arrive before `clay.aiEdit` exists. The wait is bounded like the menu's own.
const AI_EDIT_WAIT_MS = 8_000;
const AI_UNAVAILABLE = "AI tool making isn't available on this page right now.";

function whenPresent(get, ms) {
  return new Promise((resolve) => {
    const start = Date.now();
    const tick = () => {
      const value = get();
      if (value || Date.now() - start >= ms) resolve(value || null);
      else setTimeout(tick, 50);
    };
    tick();
  });
}

function scrollToHashBlock(view, loc = globalThis.location) {
  const raw = loc?.hash?.slice(1);
  if (!raw) return;
  let id;
  try { id = decodeURIComponent(raw); } catch { return; }
  let found = -1;
  view.state.doc.forEach((node, pos) => { if (found < 0 && node.attrs.id === id) found = pos; });
  if (found < 0) return;
  globalThis.requestAnimationFrame?.(() => view.nodeDOM(found)?.scrollIntoView?.({ block: "start" }));
}

// The save chip is where the page's save problems show. Without the indicator plugin
// nothing else draws it, so the page draws it, from the first state it has words for.
const CHIP_SHOWS = new Set(["blocked", "unavailable", "stalled", "browser", "reload", "too-large", "full"]);
let chipModule = null;
// A load that failed (the network was down at the first problem) is tried again at the next.
const chipDrawing = () => (chipModule ??= import("./indicator-chip.js").catch((error) => { chipModule = null; throw error; }));

function dispatchState(state, code = null, message = "", extra = null) {
  const detail = extra ? { state, code, message, ...extra } : { state, code, message };
  document.dispatchEvent(new CustomEvent("clay:blockeditor-save-state", { detail }));
  if (!saveFeedback.chip && (chipModule || CHIP_SHOWS.has(state))) chipDrawing().then((m) => m.showPage(detail), () => {});
}

function showAction(inst, state, code, message, action) {
  inst.chipShown = true;
  dispatchState(state, code, message, { action });
}

function dropAction(inst) {
  if (!inst.chipShown) return;
  inst.chipShown = false;
  chipDrawing().then((m) => m.standDown(), () => {});
}

function holdCopy(inst) {
  if (!inst.copy || inst.copyHeld) return;
  inst.copyHeld = true;
  holdAllSaves(COPY_HOLD);
}

function releaseCopy(inst) {
  dropAction(inst);
  if (!inst.copyHeld) return;
  inst.copyHeld = false;
  releaseAllSaves({ replay: false, reason: COPY_HOLD });
}

function dismissGeneric() {
  dismissPersistent(GENERIC_ERROR);
  dismissPersistent(GENERIC_OFFLINE);
}

function clearRetry(inst) {
  if (inst.retryTimer) {
    clearTimeout(inst.retryTimer);
    inst.retryTimer = null;
  }
  inst.retryShown = false;
}

function armRetry(inst, code, message) {
  dismissGeneric();
  dispatchState("retrying", code, message);
  // One clock for a run of temporary failures: a later retry of the same save
  // does not push the bound out again, and once it has passed the chip says so.
  if (inst.retryTimer || inst.retryShown) return;
  inst.retryTimer = setTimeout(() => {
    inst.retryTimer = null;
    inst.retryShown = true;
    inst.chipShown = true;
    dispatchState("stalled", code, message);
  }, RETRY_BOUND_MS);
}

// A session's save problems end with it: the retry clock stops and the chip it drew goes.
function endSaveStates(inst) {
  clearRetry(inst);
  dropAction(inst);
}

// Saving is impossible here until a save lands: the chip says so, with a download, and
// the leave-page warning stops trusting the journal.
function showBlocked(inst, code, message, state = "blocked") {
  clearRetry(inst);
  dismissGeneric();
  inst.cannotSave = true;
  showAction(inst, state, code, message, { label: downloadLabel(code), onClick: () => downloadTypedCopy(inst) });
}

// A file opened from disk is saved into this browser, and the chip keeps saying so.
function showInBrowser(inst) {
  showAction(inst, "browser", null, "", { label: DOWNLOAD_LABEL, onClick: downloadPageCopy });
}

function showSaved(inst) {
  clearRetry(inst);
  inst.cannotSave = false;
  if (inBrowser && !inst.copy) return showInBrowser(inst);
  inst.chipShown = false;
  dispatchState("saved", null, "");
}

// A file this tab's page no longer lives in: it holds no Block editor page at all, or, on a
// host that keeps page data, its untagged article is neither the one this tab last saved
// nor a page state the room gave it, so the history this tab edits ended outside the room.
// A host that keeps no page data sends every file untagged, and a lone article is merged
// (adopt-boot.js); two articles are a file still being written.
function historyEnded(inst, html) {
  if (typeof html !== "string" || !html) return false;
  let doc;
  try { doc = new DOMParser().parseFromString(html, "text/html"); } catch { return false; }
  if (doc.querySelector(TAG_SEL)) return false;
  const articles = doc.querySelectorAll(ARTICLE_SEL);
  if (!articles.length) return true;
  if (inst.mergeTagless || articles.length !== 1) return false;
  const rev = articles[0].getAttribute("data-rev");
  return rev !== inst.savedRev && !deliveredRev(inst, rev);
}

// A file the room already gave this tab: the page write that produced it went through the
// room, so the file's data-rev is the rev of a page state this tab has held, not a replacement.
function deliveredRev(inst, rev) {
  if (!pageCode || !inst.deliveredValues || !rev) return false;
  return [inst.store?.value, inst.store?.authoritative, ...inst.deliveredValues].some((value) => {
    if (!value) return false;
    try { return pageCode.renderFromTags([JSON.stringify(value)]).rev === rev; } catch { return false; }
  });
}

function savedRevOf(inst) {
  if (!inst.store || !pageCode) return inst.savedRev;
  try { return pageCode.renderFromTags([JSON.stringify(inst.store.value)]).rev; } catch { return inst.savedRev; }
}

// Nothing of this tab's may reach the file again: the editor is read-only, the
// binding is detached from the store (no frame, no flush), and every save is
// held, so the old article cannot be written back over the replacement.
function stopEditing(inst) {
  const view = inst.view;
  if (view) {
    view.setProps({ editable: () => false });
    view.setProps({ dispatchTransaction: (tr) => view.updateState(view.state.apply(tr)) });
  }
  try { inst.binding?.dispose(); } catch (error) { console.error("clayjs: page plugin binding failed to dispose", error); }
  inst.copies?.refresh();
  if (inst.savesHeld) return;
  inst.savesHeld = true;
  holdAllSaves(REPLACED_HOLD);
}

// A copy in this browser keeps the earlier file for Download only up to 1 MiB: the words in its
// blocks are what must survive, and whole files would crowd out the page journal's budget.
const COPY_FILE_LIMIT = 1024 * 1024;

// Whether a new file still holds a Block editor page, so a reload onto it can show Recover.
// Unknown (no file came with the news) counts as yes.
function holdsEditor(html) {
  if (typeof html !== "string" || !html) return true;
  try {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return Boolean(doc.querySelector(ARTICLE_SEL) || doc.querySelector(TAG_SEL));
  } catch {
    return true;
  }
}

function tabFileOrNull(inst, base) {
  try { return tabFileOf(inst, base); } catch (error) { console.error("clayjs: page plugin could not capture the tab's file", error); return null; }
}

// The tab's own page as a file, when the store no longer holds it (another page replaced it,
// or the room refused it): the saved document with the article rendered from the tab's
// document, and no page tag, which only the store's page may carry.
function tabFileOf(inst, base = captureForSaveAndComparison({ emitForSync: false }).forSave) {
  if (!inst.tabValue || !pageCode || typeof base !== "string") return base;
  const doc = new DOMParser().parseFromString(base, "text/html");
  const articles = doc.querySelectorAll(ARTICLE_SEL);
  if (articles.length !== 1) return base;
  const rendered = pageCode.renderFromTags([JSON.stringify(inst.tabValue)]);
  articles[0].innerHTML = rendered.html;
  if (rendered.rev == null) articles[0].removeAttribute("data-rev");
  else articles[0].setAttribute("data-rev", rendered.rev);
  for (const tag of doc.querySelectorAll(TAG_SEL)) tag.remove();
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
}

const downloadTabCopy = (inst) => downloadSnapshot(inst.tabFile ?? tabFileOf(inst));

// The page as it stands in this tab: on a room that keeps the host's order, typing it has not confirmed is in the
// tab's document only, and a capture of the page would leave it out.
function downloadTypedCopy(inst) {
  if (!inst.binding || !pageCode) return downloadPageCopy();
  inst.tabValue = pageCode.yValueOf(inst.binding.ydoc);
  return downloadTabCopy(inst);
}

// The page an article shows, read the way a page is seeded from one; null when it cannot be read.
function valueOfArticle(html) {
  if (typeof html !== "string" || !pageCode) return null;
  try {
    const article = new DOMParser().parseFromString(`<article>${html}</article>`, "text/html").querySelector("article");
    return pageCode.seedPageFromArticle(article);
  } catch {
    return null;
  }
}

// The page a whole file's one article shows.
function valueOfFile(html) {
  if (typeof html !== "string" || !html) return null;
  let doc;
  try { doc = new DOMParser().parseFromString(html, "text/html"); } catch { return null; }
  const articles = doc.querySelectorAll(ARTICLE_SEL);
  return articles.length === 1 ? valueOfArticle(articles[0].innerHTML) : null;
}

function reloadAction(inst, onAttempt = null) {
  let asked = false;
  let timer = null;
  addDisposer(inst, () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  });
  return {
    label: "Reload",
    onClick: () => {
      if (asked || active !== inst) return;
      asked = true;
      onAttempt?.(true);
      timer = setTimeout(() => {
        timer = null;
        asked = false;
        if (active === inst) onAttempt?.(false);
      }, 1000);
      timer?.unref?.();
      reloadAfterDiscard({
        isCurrent: () => active === inst,
        reload: () => globalThis.location?.reload?.(),
      });
    },
  };
}

function stopInChip(inst, state, code, message, { reload = true } = {}) {
  if (inst.replaced) return;
  inst.replaced = true;
  const unsaved = holdsUnsaved(inst);
  stopEditing(inst);
  clearRetry(inst);
  dismissGeneric();
  let reloading = false;
  let held = null;
  if (unsaved) {
    held = registerUnsavedState({ id: "page:stopped", isPending: () => !reloading });
    addDisposer(inst, () => held.dispose());
    held.changed();
  }
  const download = { label: DOWNLOAD_LABEL, onClick: () => downloadTabCopy(inst) };
  const actions = reload
    ? [reloadAction(inst, (next) => { reloading = next; held?.changed(); }), download]
    : [download];
  inst.chipShown = true;
  dispatchState(state, code, message, actions.length === 1 ? { action: actions[0] } : { actions });
}

const showTooLarge = (inst) => stopInChip(inst, "too-large", "too-large", TOO_LARGE_TEXT);
// A reload replays the refused edit and is refused again, so the chip offers only the download.
const showFull = (inst, code) => stopInChip(inst, "full", code, PAGE_FULL_MESSAGE, { reload: false });

// A version of this tab's page in the host's history: `html` as it stands, or the page file
// showing `state`. Discovery and the request share one deadline, at which the request is
// aborted. The version's name, or null when this host keeps no versions or did not confirm one.
async function keepPageVersion({ html = null, state = null, key }) {
  const modules = await pageRecovery();
  if (!modules) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), KEEP_DEADLINE_MS);
  const expired = new Promise((resolve) => controller.signal.addEventListener("abort", () => resolve(null), { once: true }));
  try {
    const href = await Promise.race([modules.keep.hostKeepVersionHref().catch(() => null), expired]);
    const file = href ? html ?? modules.keep.versionFileOf(state) : null;
    if (!file) return null;
    const receipt = await Promise.race([
      modules.keep.keepVersion({ html: file, label: modules.keep.replacedTypingLabel(), key, href, signal: controller.signal }),
      expired,
    ]);
    return receipt?.ok === true ? receipt.version : null;
  } finally {
    clearTimeout(timer);
  }
}

// Where this browser may keep replaced words for this page: the recovery service's channel,
// pinned to the principal the host names. Null for a draft, a copy or a file from disk, on a
// page with no recovery service, and when the host names people but not this one.
function copiesOf(inst, modules, meta) {
  const service = globalThis.window?.clay?.recovery ?? null;
  if (localOnly(inst) || !service || !meta) return null;
  const authority = modules.replay.pageAuthority({ meta });
  const channel = authority ? modules.keep.replacedChannel(service) : null;
  return channel ? { channel, principalId: authority.principalId } : null;
}

// Words an outside change replaced, kept where this tab can keep them: "host" when a version
// in the host's history holds them, "browser" when a copy in this browser does (Recover lists
// it), and "memory" when nothing kept them and this tab is their only copy. A person who
// cannot read the host's history keeps a browser copy too. With `early`, the browser copy is
// written while the host is still asked, because the editor already shows the change.
async function keepReplaced(inst, modules, { key, version, html = null, blocks = [], reason, early = false }) {
  const meta = await hostMeta().catch(() => null);
  const copies = modules && blocks.length ? copiesOf(inst, modules, meta) : null;
  const copy = (hostVersion = null) => modules.keep.keepCopy(copies.channel, key, {
    v: 1,
    reason,
    at: Date.now(),
    blocks,
    ...(typeof html === "string" && html.length <= COPY_FILE_LIMIT && { html }),
    principalId: copies.principalId,
    ...(hostVersion && { hostVersion }),
  });
  const staged = early && copies ? copy() : null;
  const kept = await keepPageVersion({ ...version, key });
  if (kept && meta?.document?.versions === true) {
    const insurance = await staged;
    if (insurance?.ok) await copies.channel.dismiss(insurance.id, { revision: insurance.revision }).catch(() => null);
    inst.copies?.refresh();
    return "host";
  }
  const browser = copies ? await (staged ?? copy(kept)) : null;
  inst.copies?.refresh();
  if (browser?.ok) return "browser";
  // A version this person cannot open is no copy of theirs: the tab keeps the words itself.
  return "memory";
}

// Words this browser kept for the page in an earlier tab, listed in Recover beside moved
// typing, on a page that can keep them.
async function attachCopies(inst) {
  if (localOnly(inst) || !globalThis.window?.clay?.recovery) return;
  const modules = await pageRecovery();
  const meta = modules ? await hostMeta().catch(() => null) : null;
  if (!isCurrent(inst) || !inst.recover) return;
  const copies = modules ? copiesOf(inst, modules, meta) : null;
  if (!copies) return;
  inst.copies = modules.keep.createCopySource({
    ...copies,
    page: () => (inst.replaced || !inst.binding || !pageCode ? null : pageCode.yValueOf(inst.binding.ydoc)),
    download: (row) => downloadSnapshot(row.html),
  });
  addDisposer(inst, () => {
    inst.copies?.dispose();
    inst.copies = null;
  });
  inst.recover.attachCopies(inst.copies);
}

// One reload onto a changed file per half minute: a host that ends the history again at the
// next boot leaves the tab as it is instead of reloading it over and over.
const LEFT_KEY = "clay:blockeditor-left";
function reloadOnce() {
  try {
    const storage = globalThis.sessionStorage;
    if (!storage) return false;
    const last = Number(storage.getItem(LEFT_KEY));
    if (last && Date.now() - last < 30_000) return false;
    const stamp = String(Date.now());
    storage.setItem(LEFT_KEY, stamp);
    if (storage.getItem(LEFT_KEY) !== stamp) return false;
  } catch {
    return false;
  }
  globalThis.location?.reload?.();
  return true;
}

// The page changed again within half a minute: the chip says so and offers the reload, once.
function showReload(inst) {
  clearRetry(inst);
  showAction(inst, "reload", null, "", reloadAction(inst));
}

// Nothing kept the tab's typing: the tab stays, read-only, offers its copy, and leaving warns.
function holdTabCopy(inst) {
  const held = registerUnsavedState({ id: "page:replaced", isPending: () => true });
  addDisposer(inst, () => held.dispose());
  held.changed();
  const download = { label: "Download your copy", onClick: () => downloadTabCopy(inst) };
  toastPersistent(CHANGED_TEXT, "warning", {
    actions: [{ label: "Reload", onClick: () => window.location.reload() }, download],
  });
}

// The host no longer opens this page for this person. The tab stays, read-only, so that they can
// copy their words or download them, and leaving warns while some of them were never saved.
function holdLostPage(inst, unsaved) {
  if (unsaved) {
    const held = registerUnsavedState({ id: "page:lost", isPending: () => true });
    addDisposer(inst, () => held.dispose());
    held.changed();
  }
  showAction(inst, "blocked", "revoked", "", { label: downloadLabel("revoked"), onClick: () => downloadTabCopy(inst) });
}

const NO_ACCESS = new Set([401, 403, 404, 410]);
const pageRefused = () => fetch(globalThis.location.href, { cache: "no-store" }).then((response) => NO_ACCESS.has(response.status), () => false);

// Does this tab hold anything the file it last saved does not: typing the room has not
// confirmed, or confirmed typing no save has written yet.
function holdsUnsaved(inst) {
  const binding = inst.binding;
  if (binding && (inst.store?.pending?.length || binding.provider.pending || binding.provider.reconcilePending)) return true;
  if (!inst.tabValue || !pageCode) return false;
  try { return pageCode.renderFromTags([JSON.stringify(inst.tabValue)]).rev !== inst.savedRev; } catch { return true; }
}

// The file is no longer this tab's page: nothing more of this tab's reaches it, its unsaved
// page is kept as a version or, failing that, its replaced words as a copy in this browser,
// and the tab reloads onto the file. A second end within half a minute leaves the tab
// read-only with Reload in the save chip. Only typing nothing kept holds the tab open with a
// notice that offers its copy. `html` is the new file, when it arrived with the news. Without it
// the page may be one this person can no longer open, and a reload would show them that instead.
async function leaveForNewFile(inst, html = null) {
  if (inst.replaced) return;
  inst.replaced = true;
  const binding = inst.binding;
  if (binding && pageCode) inst.tabValue = pageCode.yValueOf(binding.ydoc);
  const unsaved = holdsUnsaved(inst);
  // Live sync has already put the new file in this document: when it holds no editor, the tab's
  // file is drawn on the last file it saved instead.
  const gone = !holdsEditor(html);
  const base = gone ? inst.lastFile ?? null : undefined;
  const replaced = unsaved && inst.tabValue
    ? { state: inst.tabValue, file: gone && !base ? null : tabFileOrNull(inst, base), base, held: [valueOfArticle(inst.savedHtml ?? inst.bootHtml), valueOfFile(html)], key: `left:${binding.ydoc.clientID.toString(36)}` }
    : null;
  stopEditing(inst);
  let kept = "none";
  if (replaced) {
    const modules = await pageRecovery();
    const blocks = modules ? modules.keep.replacedBlocks(replaced.state, replaced.held) : [];
    inst.tabFile = replaced.file;
    const version = replaced.base && modules ? { html: modules.keep.pageFileOf(replaced.base, replaced.state), state: replaced.state } : { state: replaced.state };
    kept = await keepReplaced(inst, modules, { key: replaced.key, version, html: replaced.file, blocks, reason: "changed-outside" }).catch(() => "memory");
  }
  const refused = html === null && await pageRefused();
  if (active !== inst) return;
  if (refused) return holdLostPage(inst, unsaved);
  if (kept === "memory") return holdTabCopy(inst);
  if (kept === "browser" && gone) return showReload(inst);
  if (reloadOnce()) return;
  showReload(inst);
}

// Words an adoption replaced go to version history, or this browser keeps them, with nothing
// on screen. Only when neither can keep them does the tab say so, with its copy to download.
async function keepAdopted(inst, counts) {
  const key = `adopted:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const modules = await pageRecovery();
  const before = valueOfFile(counts.copy);
  const after = inst.binding && pageCode ? pageCode.yValueOf(inst.binding.ydoc) : null;
  const blocks = modules && before ? modules.keep.replacedBlocks(before, [valueOfArticle(inst.savedHtml ?? inst.bootHtml), after]) : [];
  const kept = await keepReplaced(inst, modules, { key, version: { html: counts.copy }, html: counts.copy, blocks, reason: "merged-over", early: true }).catch(() => "memory");
  if (kept !== "memory") return;
  const held = registerUnsavedState({ id: "page:overwritten", isPending: () => true });
  addDisposer(inst, () => held.dispose());
  held.changed();
  toastPersistent(OVERWRITTEN_TEXT, "warning", {
    actions: [{ label: "Download your copy", onClick: () => downloadSnapshot(counts.copy) }],
  });
}

// A replaced tab holds every save, so a save state that arrives after it is about a page the
// tab no longer edits, and changes nothing on screen.
function applySaveState(inst, state, code, message) {
  if (inst.replaced) return;
  if (state === "saved") showSaved(inst);
  else if (state === "retrying") armRetry(inst, code, message);
  else if (state === "blocked") showBlocked(inst, code, message);
}

function listen(inst, type, handler) {
  document.addEventListener(type, handler);
  inst.listeners.push([type, handler]);
}

// On a page that loads `undo` there is one history and it is the page's: every route the
// editor offers walks it, and the editor's own stack only says where its steps sit on it.
const paged = () => window.clay?.undo?.pageHistory === true;

// The page's own history, the one the editor's Cmd+Z already uses: nothing is undoable
// while a proposal is only a preview, because Discard is the whole of that change and
// Keep is the one step worth undoing.
function pageHistory(inst) {
  if (paged()) {
    const history = window.clay.undo;
    return {
      undo: () => history.undo(),
      redo: () => history.redo(),
      get canUndo() { return !!history.canUndo; },
      get canRedo() { return !!history.canRedo; },
    };
  }
  const binding = inst?.binding;
  const um = binding?.bridge?.um;
  if (!binding || !um) return null;
  const showing = () => {
    const view = inst.view;
    return Boolean(view && !view.isDestroyed && previewShown(view.state));
  };
  const focus = () => inst.view?.focus?.();
  return {
    undo: () => {
      if (binding.undo()) focus();
    },
    redo: () => {
      if (binding.redo()) focus();
    },
    get canUndo() {
      return um.undoStack.length > 0 && !showing();
    },
    get canRedo() {
      return um.redoStack.length > 0 && !showing();
    },
  };
}

// One event for whatever presents the history, the same one plugins/undo.js emits: after
// every entry the page's stack takes or replays, and whenever a preview comes up or goes.
function notifyHistory(inst) {
  // The undo plugin announces the one page history itself; a second event from here would
  // say the editor's own stack decides what is undoable.
  if (paged()) return;
  const history = pageHistory(inst);
  document.dispatchEvent(new CustomEvent("clay:undo-change", {
    detail: { canUndo: !!history?.canUndo, canRedo: !!history?.canRedo },
  }));
}

function listenForSaves(inst) {
  // Retrying and blocked carry the editor's own notices, so core adds no generic one on
  // top; a plain error is left to the generic "Couldn't save".
  const reportFailure = (event, state) => {
    if (state !== "error") claimFailure(event);
    applySaveState(inst, state, event.detail?.code ?? null, event.detail?.msg ?? "");
  };
  listen(inst, "clay:save-blocked", (event) => {
    claimFailure(event);
    applySaveState(inst, "blocked", "revoked", "");
  });
  listen(inst, "clay:save-error", (event) => {
    const code = event.detail?.code ?? null;
    // The host holds exactly what this tab would have written: nothing to report.
    if (code === "blockeditor-nothing-to-write") return claimFailure(event);
    reportFailure(event, saveStateFor({ code }));
  });
  listen(inst, "clay:save-offline", (event) => {
    reportFailure(event, saveStateFor({ code: event.detail?.code ?? null, offline: true }));
    if (!saveFeedback.chip) chipDrawing().then((m) => m.show("offline", event.detail), () => {});
  });
  listen(inst, "clay:save-conflict", (event) => {
    const code = event.detail?.code ?? null;
    applySaveState(inst, saveStateFor({ code }), code, event.detail?.msg ?? "");
  });
  const onRefusedFirstWrite = (event) => { retryFirstWrite(inst, event); };
  listen(inst, "clay:save-conflict", onRefusedFirstWrite);
  listen(inst, "clay:save-error", onRefusedFirstWrite);
  listen(inst, "clay:save-saved", (event) => {
    applySaveState(inst, saveStateFor({ ok: true }), null, event.detail?.msg ?? "");
    inst.copies?.refresh();
    const bytes = getLastSavedBytes();
    const savedArticle = typeof bytes === "string" ? new DOMParser().parseFromString(bytes, "text/html").querySelector(ARTICLE_SEL) : null;
    // The rev of the bytes that saved, never of the store now: typing the room confirmed while
    // this save was in flight is not in the file yet.
    inst.savedRev = savedArticle?.getAttribute("data-rev") ?? savedRevOf(inst);
    if (savedArticle) {
      inst.savedHtml = savedArticle.innerHTML;
      inst.lastFile = bytes;
    }
    inst.adoption?.saved(bytes);
  });
  listen(inst, "clay:live-notice", (event) => {
    if (event.detail?.name !== "blockeditor") return;
    if (event.detail?.code === "op-too-large") return;
    if (event.detail?.code === "unknown-store") {
      leaveForNewFile(inst);
      return;
    }
    const code = event.detail?.code ?? null;
    applySaveState(inst, saveStateFor({ code }), code, event.detail?.message ?? "");
  });
}

// The page the host stores now, including any merge state it keeps beside the file.
async function readStoredArticle() {
  if (isDraftMode) return null;
  const response = await fetch(new URL(globalThis.location.href).href, { cache: "no-store" });
  if (!response?.ok) return null;
  const html = await response.text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  const article = doc.querySelector(ARTICLE_SEL);
  if (!article) return null;
  const tag = doc.querySelector(TAG_SEL);
  // The served root attribute names the stored document (spec §4). A host may add a weak
  // HTTP ETag of its own, which names the response, never the document.
  const header = response.headers?.get?.("etag") || null;
  const etag = doc.documentElement.getAttribute("documentetag") || (header && !/^W\//.test(header) ? header : null);
  return { article, value: tag ? parseJsonRelaxed(tag.textContent) : null, etag };
}

// The page tag a host stored, as the JSON it holds: a host may keep the whole script element.
function pageTagBody(tag) {
  const element = /^\s*<script\b[^>]*>([\s\S]*)<\/script>\s*$/i.exec(tag);
  return element ? element[1] : tag;
}

// A host that keeps one page history across outside edits states the page for the file that
// just arrived: the store takes it as it takes a room's, so this tab's unsaved work stays over
// it and the binding applies only the updates it lacks. "stale" when the host already holds
// a newer file, whose own event follows; "missing" when it states no page for these bytes.
async function takeHostState(inst, href, etag) {
  if (!etag) return "missing";
  const { readPageState } = await import("../page/checkpoint-proof.js");
  const read = await readPageState({ href, etag });
  if (!isCurrent(inst) || !inst.store) return "stale";
  if (!read.ok) return read.code === "etag-mismatch" ? "stale" : "missing";
  let value = null;
  try { value = parseJsonRelaxed(pageTagBody(read.tag)); } catch { value = null; }
  if (unreadablePage(value)) return "missing";
  return inst.store.rebase(value, { source: "state" }) === false ? "missing" : "taken";
}

// A refused first write: the stored document has moved on, or it does not descend
// from the seed this tab staged. The stored document is read once, its merge state is
// kept (or seeded from the article), this tab's pending edit replays over it, and the write goes
// out once more against the version just read. A second refusal keeps the text in the
// tab and shows the conflict, exactly as a lone refusal does.
async function retryFirstWrite(inst, event) {
  const staged = inst.staged;
  if (!staged || inst.staleRetry || inst.replaced) return;
  const refusal = event?.detail?.code ?? null;
  if (refusal !== "blockeditor-lineage-stale" && refusal !== "conflict") return;
  if (!inst.store || !staged.isPending()) return;
  inst.staleRetry = true;
  try {
    const found = await readStoredArticle();
    if (!found || !isCurrent(inst)) return;
    const page = await pageCodeReady();
    if (!isCurrent(inst)) return;
    const seed = found.value ?? page.seedPageFromArticle(found.article.cloneNode(true));
    // This tab's next write is conditional on the version it has just read.
    const at = found.etag ?? event?.detail?.etag ?? null;
    if (at) recordEtag(at);
    // The tab's own edit replays over the stored page state; an op the
    // stored article cannot hold is dropped by the store, never written over it.
    inst.store.rebase(seed, { source: "state" });
    await savePageForce();
  } catch (error) {
    console.warn("clayjs: page plugin could not offer the refused first write again", error);
  }
}

const STORE_CODE_WARNING = "clayjs: page store carries code the article does not; using the article instead";

function warnStoreCodeMismatch(inst) {
  if (!inst || inst.warnedStoreCode) return;
  inst.warnedStoreCode = true;
  console.warn(STORE_CODE_WARNING);
}

// A store that has joined a room holds the room's page, which is newer than any file,
// so the file's article is no record to check it against.
const storeInRoom = (store) => store?.handle?.status?.mode === "fast";

// The article the page this session holds renders: the store's page when it states this
// article's code, or else the file the session booted from.
function savedArticle(inst) {
  let html = inst.savedHtml ?? inst.bootHtml;
  let rev = inst.savedRev ?? inst.bootRev;
  if (inst.store && pageCode) {
    const recordArticle = document.createElement("article");
    recordArticle.innerHTML = html;
    if (!storeInRoom(inst.store) && !pageCode.storeCodeMatches(inst.store.value, recordArticle)) {
      warnStoreCodeMismatch(inst);
    } else {
      try {
        const rendered = pageCode.renderFromTags([JSON.stringify(inst.store.value)]);
        html = rendered.html;
        rev = rendered.rev;
      } catch (error) {
        console.error("clayjs: page plugin could not render the saved article", error);
      }
    }
  }
  return { html, rev };
}

function setArticle(article, { html, rev }) {
  article.innerHTML = html;
  if (rev == null) article.removeAttribute("data-rev");
  else article.setAttribute("data-rev", rev);
}

function restoreArticle(inst) {
  if (inst.article) setArticle(inst.article, savedArticle(inst));
}

// The editor this install mounted; a code swap's still picture of the last copy's editor
// (stillOf) is not it.
const SHELL = ".blockeditor-shell:not([data-still])";

// A code swap (lib/runtime-swap.js) leaves the page open for the next copy of this code:
// the store stays open, the Yjs document carries over with everything this code remembers
// about it (its undo steps, its moves, what the file is owed: keptWith in
// page/ybind/layout.js), peers keep seeing this tab's caret, and a still picture of the
// editor holds the article until the next copy's editor replaces it. The next copy takes all
// of it in `begin`. A copy that fails to open hands it all back the same way, to the copy
// that opens after it (closeEditor), and a page no copy took goes when the swap ends
// (untilSwapEnds), so a failed swap loses nothing the person had.
function keepSession(inst, carry) {
  dropKept(carry.kept);
  carry.kept = null;
  // The page the copy before this one handed over: what this copy has not taken from it yet
  // goes on beside what it built.
  const taken = inst.kept;
  inst.kept = null;
  const ydoc = inst.binding?.ydoc ?? taken?.ydoc ?? null;
  const store = inst.store ?? taken?.store ?? null;
  // This copy's own article once it mounted one; before that, the page it boots from is not
  // read yet, and the article the copy before it left stands.
  const article = inst.article ? savedArticle(inst) : taken?.article ?? null;
  // A tab whose saves stopped never swaps.
  if (!ydoc || !store || !article || inst.replaced || inst.bindingPartial) {
    dropKept(taken);
    return;
  }
  const kept = {
    store,
    // The page history the document holds: a store that moves on to another one before the
    // next binding gets a document of its own (carriedDoc).
    g: inst.binding ? (store.value?.g ?? 0) : taken.g,
    pageStore: inst.pageStore ?? taken?.pageStore ?? null,
    staged: inst.staged ?? taken?.staged ?? null,
    ydoc,
    article,
    still: taken?.still?.isConnected ? taken.still : null,
    presence: inst.awareness?.handOver() ?? taken?.presence ?? null,
    // No copy answers for the editor's steps on the page's history (plugins/undo.js) until
    // the next one's editor is up, so that history waits: an Undo pressed meanwhile would
    // find those steps gone and drop them.
    history: taken?.history ?? (paged() ? window.clay.undo.hold() : null),
  };
  if (taken) Object.assign(taken, { ydoc: null, pageStore: null, staged: null, presence: null, history: null, still: null });
  inst.handedOver = carry.kept = kept;
  untilSwapEnds(carry, kept);
}

// The next copy lets the page's history go once its editor takes input. The swap ends when
// the slot says it did (swapped, failed or stopped; "kept" only means the copy before is
// opening again, and that copy takes the page itself): the history no longer waits then,
// even for a next copy that never learned to let it go (older code), and a page no copy
// took goes, so a still picture never outlives the swap.
const SWAP_ENDED = new Set(["swapped", "failed", "stopped"]);

function untilSwapEnds(carry, kept) {
  const ended = (event) => {
    if (event.detail?.name !== "clay:blockeditor" || !SWAP_ENDED.has(event.detail.kind)) return;
    document.removeEventListener("clay:app-change", ended);
    if (carry.kept === kept) {
      carry.kept = null;
      dropKept(kept);
    }
    kept.history?.();
    kept.history = null;
  };
  document.addEventListener("clay:app-change", ended);
}

// The page a code swap's old copy left open, taken once by the session that starts after it.
function takeKept(carry) {
  const kept = carry?.kept ?? null;
  if (carry) carry.kept = null;
  return kept;
}

// What the next copy did not take: the document goes, the store closes, the caret leaves
// the peers' pages, and an article the still picture holds shows the page again.
function dropKept(kept) {
  if (!kept) return;
  try { kept.ydoc?.destroy(); } catch (error) { console.error("clayjs: page plugin document failed to destroy", error); }
  if (kept.pageStore) {
    try { closeStore("blockeditor", kept.pageStore); } catch (error) { console.error("clayjs: page plugin store failed to close", error); }
  }
  try { kept.staged?.close(); } catch (error) { console.error("clayjs: page plugin staged store failed to close", error); }
  kept.presence?.();
  kept.history?.();
  if (kept.still?.isConnected) {
    Mutation.pause();
    setArticle(kept.still.parentNode, kept.article);
    Mutation.resume();
  }
  Object.assign(kept, { ydoc: null, pageStore: null, staged: null, presence: null, history: null, still: null });
}

// The editor as the person sees it, frozen: no input, no focus and no ids, so it holds the
// article while the next copy's editor opens and answers nothing meanwhile.
function stillOf(inst) {
  const shell = inst.article?.querySelector(SHELL);
  if (!shell) return null;
  const still = shell.cloneNode(true);
  still.setAttribute("inert", "");
  still.setAttribute("data-still", "");
  still.removeAttribute("id");
  for (const el of still.querySelectorAll("[id]")) el.removeAttribute("id");
  return still;
}

// Like the boot's move, the picture is presentation, not an edit.
function showStill(inst, still) {
  Mutation.pause();
  try {
    inst.article.replaceChildren(still);
  } finally {
    Mutation.resume();
  }
  inst.handedOver.still = still;
}

// The article the page renders, standing in for the live one that a still picture holds.
function keptArticle(element, saved) {
  const copy = element.cloneNode(false);
  setArticle(copy, saved);
  return copy;
}

// The Yjs document a code swap carried over, when this session edits the same store and
// rebuilt nothing from the article; otherwise it goes now, and what this code remembers
// about it goes with it.
function carriedDoc(inst, store, source) {
  const kept = inst.kept;
  if (!kept?.ydoc) return null;
  // Taken off the carry once the binding over it exists, so a binding that fails to build
  // leaves it there, for the copy after this one (keepSession) or for dropKept.
  if (kept.store === store && !source.codeMismatch && (store.value?.g ?? 0) === kept.g) return kept.ydoc;
  try { kept.ydoc.destroy(); } catch (error) { console.error("clayjs: page plugin document failed to destroy", error); }
  kept.ydoc = null;
  return null;
}

// What a mounted editor installs besides its view: the document listeners that
// follow saves and replacements, the room's subscription to it, its unsaved
// participant, the recovery list, the tool views and this install's claim on the
// article. A boot that ends without an editor releases the same resources here, so
// nothing stays wired to a view that is gone.
function releaseMounted(inst) {
  for (const [type, handler] of inst.listeners) document.removeEventListener(type, handler);
  inst.listeners = [];
  try { inst.adoption?.dispose(); } catch (error) { console.error("clayjs: page plugin adoption failed to dispose", error); }
  inst.adoption = null;
  try { inst.recover?.destroy(); } catch (error) { console.error("clayjs: page plugin recover list failed to dispose", error); }
  inst.recover = null;
  inst.awareness?.dispose();
  inst.awareness = null;
  inst.toolHost?.dispose();
  inst.toolHost = null;
  if (inst.view) toolViews.delete(inst.view);
  if (inst.article) {
    const shell = inst.article.querySelector(SHELL);
    if (shell) shell.remove();
  }
  try { inst.binding?.dispose(); } catch (error) { console.error("clayjs: page plugin binding failed to dispose", error); }
  // A code swap hands the document and the store to the next copy (keepSession).
  if (!inst.handedOver) {
    try { inst.binding?.ydoc?.destroy(); } catch (error) { console.error("clayjs: page plugin document failed to destroy", error); }
  }
  if (!inst.handedOver) {
    try { inst.staged?.close(); } catch (error) { console.error("clayjs: page plugin staged store failed to close", error); }
  }
  inst.staged = null;
  if (inst.pageStore && !inst.handedOver) {
    try { closeStore("blockeditor", inst.pageStore); } catch (error) { console.error("clayjs: page plugin store failed to close", error); }
  }
  inst.pageStore = null;
  inst.binding = null;
  inst.flush = null;
  inst.releaseArticle?.();
  inst.releaseArticle = null;
  dropKept(inst.kept);
  inst.kept = null;
}

// Adoption did not land, so this tab must not hold a view of its own making: the
// mounted editor and everything it subscribed are released, its shell leaves the
// article, and the article comes back from the state the room accepted (or the
// source captured before the mount). The editor's own DOM is never read back into
// the page.
function abandonEditor(inst) {
  inst.titleObserver?.dispose();
  inst.titleObserver = null;
  clearLoadingStatus(inst);
  closeEditor(inst);
}

// Every end of this install's editor. A copy a code swap opened that ends before its session
// joined (`enable` finished) failed to open, so it hands the page on as the copy before it
// did (keepSession), with the person's place when its editor had already taken it. A page handed on keeps a still picture of the editor on screen: this
// copy's, or the one the copy before it left when this copy's never replaced it. Any other
// end shows the page the host accepted.
function closeEditor(inst) {
  // Only the first end decides: a late one (a copy given up on whose boot settles after
  // another copy took the page) must not touch the carry again.
  const carry = !inst.closed && inst.context?.reason === "code-changed" ? inst.context.carry : null;
  inst.closed = true;
  if (carry && !inst.joined && !inst.handedOver) {
    if (inst.inputOpen) keepPlace(inst, carry);
    keepSession(inst, carry);
  }
  // The picture is taken while the view still draws the editor.
  const still = inst.handedOver && !inst.handedOver.still?.isConnected ? stillOf(inst) : null;
  if (inst.view && !inst.view.isDestroyed) {
    try { inst.view.destroy(); } catch (error) { console.error("clayjs: page plugin view failed to destroy", error); }
  }
  releaseMounted(inst);
  if (still) showStill(inst, still);
  else if (!inst.handedOver?.still?.isConnected) restoreArticle(inst);
}

function dispose() {
  generation += 1;
  const inst = active;
  active = null;
  setSaveHeader("Blockeditor-Write", null);
  registerPageCheckpoints(null);
  if (!inst) return;
  disposeInstall(inst);
  endSaveStates(inst);
  releaseCopy(inst);
  for (const message of inst.notices?.values() ?? []) dismissPersistent(message);
  if (inst.savesHeld) {
    inst.savesHeld = false;
    releaseAllSaves({ replay: false, reason: REPLACED_HOLD });
  }
  inst.titleObserver?.dispose();
  inst.titleObserver = null;
  clearLoadingStatus(inst);
  // A session torn down from here rather than by its own lease gives back the holds
  // it took, so nothing it closed stays closed.
  if (inst.sessionHeld) releaseAllSaves({ replay: false, reason: SESSION_HOLD });
  if (inst.autosaveSuspended) resumeAutosave();
  closeEditor(inst);
}

// The page's journal, its replay, the proof that retires it and the version route that
// keeps what cannot be placed, all imported the first time a page can actually journal: a
// reader, a page without a pinned identity and a host with no recovery service pay for
// none of it.
let recoveryModules = null;

function pageRecovery() {
  if (!recoveryModules) {
    recoveryModules = Promise.all([
      import("../page/ybind/recovery-replay.js"),
      import("../page/checkpoint-proof.js"),
      import("../page/keep-version.js"),
    ])
      .then(([replay, proof, keep]) => ({ replay, proof, keep }))
      .catch((error) => {
        console.warn("clayjs: page journal could not load", error);
        return null;
      });
  }
  return recoveryModules;
}

// A visitor's draft has no recovery identity on this host: its record in this browser is the copy.
// What this session journals under, or null when this page cannot pin an identity or this
// host has no recovery service: the document is then edited with no local copy, as before.
async function openJournal(inst, meta, store) {
  const service = globalThis.window?.clay?.recovery ?? null;
  if (localOnly(inst) || !service || !store) return null;
  const modules = await pageRecovery();
  if (!modules) return null;
  try {
    return modules.replay.openPageJournal({
      meta,
      service,
      base: modules.replay.journalBase(store.value),
    });
  } catch (error) {
    console.warn("clayjs: page journal could not open", error);
    return null;
  }
}

// Replay once, after the authority snapshot is adopted and before input starts. Typing
// from a closed tab merges; what cannot be placed goes to version history afterwards,
// with nothing on screen.
async function replayJournal(inst) {
  const journal = inst.binding?.journal;
  if (!journal || !inst.store) return null;
  const modules = await pageRecovery();
  // A session that ended meanwhile may have handed its document to another copy (keepSession).
  if (!modules || !isCurrent(inst) || inst.binding?.journal !== journal) return null;
  const outcome = await modules.replay.replayInto({ journal, state: inst.store.value, into: inst.binding.ydoc });
  if (!isCurrent(inst) || !inst.binding) return outcome;
  // The recovered page is this tab's page now: it is offered to the room exactly as an
  // edit would be, and it is not one more journal and not one giant undo step.
  installJournalStatus(inst, modules);
  if (outcome.replayed.length) inst.binding.provider.settle();
  inst.recovered = outcome.pending;
  const shadow = watchCompositions(inst, modules);
  keepLeftovers(inst, modules, outcome, shadow);
  return outcome;
}

// Leftover typing goes to the host's version history, never in the way of input. A host
// with no keep-version route keeps nothing, and the journal keeps its copy.
async function keepLeftovers(inst, modules, outcome, shadow) {
  const href = await modules.keep.hostKeepVersionHref().catch(() => null);
  if (!isCurrent(inst) || !inst.binding) return;
  const keep = href ? (request) => modules.keep.keepVersion({ ...request, href }) : null;
  await modules.replay.keepLeftovers({
    channel: inst.binding.journal.channel,
    leftover: outcome.leftover,
    keep,
    fileOf: modules.keep.versionFileOf,
    shadow,
    into: inst.binding.ydoc,
  }).catch((error) => console.warn("clayjs: leftover typing could not be kept as a version", error));
}

// Text composed in a block stays on this device until the journal holds it: one shadow,
// alive exactly as long as the session that mounted it.
function watchCompositions(inst, modules) {
  if (inst.composition) return inst.composition;
  const journal = inst.binding?.journal;
  let shadow = null;
  try {
    shadow = modules.replay.openImeShadow({ channel: modules.replay.pageImeChannel(globalThis.window?.clay?.recovery ?? null), key: journal?.key ?? "" });
  } catch {
    shadow = null;
  }
  if (!shadow) return null;
  const detach = modules.replay.watchComposition({ root: inst.view?.dom ?? null, shadow, journal });
  addDisposer(inst, detach);
  inst.composition = shadow;
  return shadow;
}

// One accepted save retires the records a proof covers, and no others.
function installCheckpointProof(inst) {
  registerPageCheckpoints(async ({ capture, state, article, etag }) => {
    const journal = inst.binding?.journal;
    if (!journal) return;
    const modules = await pageRecovery();
    const context = modules ? await journal.context() : null;
    if (!context) return;
    // Where this host serves the page state, if it serves one at all: asked here, because
    // a page that journals nothing never needs the answer.
    const { hostPageStateHref } = await import("../core/host-meta.js");
    const answer = await modules.proof.checkpointAccepted({
      channel: journal.channel,
      records: journal.records(),
      capture,
      accepted: context,
      article,
      state,
      etag,
      href: await hostPageStateHref(),
    });
    if (!answer.ok) return;
    journal.retire(answer.retired);
    inst.pageStatus?.checkpoint();
    if (inst.recovered?.length) inst.recovered = await modules.replay.settleRecovered({ channel: journal.channel, entries: inst.recovered, state: answer.proof.state });
    await journal.rebase?.(modules.replay.journalBase(answer.proof.state));
  });
}

// Both live in the journal's module, which a page without a journal never loads.
function installJournalStatus(inst, modules) {
  const journal = inst.binding?.journal;
  if (!journal || inst.pageStatus) return inst.pageStatus ?? null;
  inst.pageStatus = modules.replay.watchJournal({
    journal,
    store: inst.store,
    reduce: pageStateFor,
    onState: (state) => dispatchState(state),
    onUnavailable: (code) => showBlocked(inst, code, "", "unavailable"),
  });
  addDisposer(inst, () => inst.pageStatus?.dispose());
  return inst.pageStatus;
}

// The page store the session mounts, brought to the file the reader holds. A page store's
// value is a set of Yjs updates and this tab's own unsaved ops are updates of their own, so
// installing the file's value as the store's own leaves the unconfirmed work replayed over
// the page the file states; the binding that mounts next applies both sets in one Y
// document, which is the merge. False when the store cannot take the value, and the entry
// refuses rather than mounting a page the file does not state.
function mergeRepresentedPage(store, value) {
  if (unreadablePage(value)) return false;
  if (serializeLive(store.authoritative) === serializeLive(value)) return true;
  try {
    return store.rebase(value, { source: "state" });
  } catch (error) {
    console.warn("clayjs: page plugin could not reconcile the open page store with the saved file", error);
    return false;
  }
}

export function createSteps(inst, options) {
  let meta = null;
  let binding = null;
  let editorView = null;
  let editorReadyResolve = null;
  let identity = null;
  let features = null;
  let featuresReady = null;
  let savedContent = [];
  let toolsStore = null;
  let pageAiReady = null;
  let toolsOpening = null;
  let chrome = null;
  let setEditorActive = null;

  // The view parts install onto the editor, which exists only after the mount; an
  // install that starts before it waits here, and a disposed install releases it.
  const editorReady = new Promise((resolve) => { editorReadyResolve = resolve; });
  inst.editorReadyResolve = editorReadyResolve;
  addDisposer(inst, () => editorReadyResolve?.());
  addDisposer(inst, () => clearLoadingStatus(inst));

  // The format gate, fetched when a newer-format command first asks for it: neither
  // the gate nor its host adapter is on the editor's ready path. One gate per session,
  // built against this editor installation, and disposed with the editor.
  let formatGate = null;
  let formatGateLoading = null;
  inst.loadFormatGate = () => {
    if (formatGate) return Promise.resolve(formatGate);
    formatGateLoading ??= Promise.all([import("../page/format-gate.js"), import("../page/format-host.js")])
      .then(([{ createFormatGate }, { createFormatHost }]) => {
        const host = createFormatHost();
        formatGate = createFormatGate({
          host,
          supported: host.supported,
          installed: () => identity?.token ?? null,
          revision: () => null,
          // A floor rise moves this tab to the lane scope of the format it now
          // writes, so a tab that cannot read that format never shares it. The
          // transport is this tab's to create, on its own schedule, so the gate
          // asks for it by the move rather than by the object.
          lane: {
            switchScope: (next, options) => {
              const transport = localLane();
              if (!transport) return { status: "refused", code: "lane-unavailable" };
              return transport.switchScope(next, { ...options, covered: Boolean(options?.covered) || !lanePending() });
            },
          },
        });
        return formatGate;
      })
      .catch((error) => {
        formatGateLoading = null;
        throw error;
      });
    return formatGateLoading;
  };

  // A document with a tool block, at boot or when one arrives, opens the store its
  // tools keep state in and the host that mounts them. A document with no tool
  // never waits for either.
  const TOOLS_SEL = 'script[type="application/json"][merge="blockeditor.tools"][clay~="live"]';
  const openTools = () => {
    if (toolsOpening) return toolsOpening;
    toolsOpening = (async () => {
      // A tool written into the article by hand or by an agent arrives without the
      // store its state lives in, and without one the tool could not keep its state:
      // the page gets the empty store an editor-made page starts with.
      if (!document.querySelector(TOOLS_SEL)) {
        const tools = document.createElement("script");
        tools.setAttribute("type", "application/json");
        tools.setAttribute("merge", "blockeditor.tools");
        tools.setAttribute("clay", "live");
        tools.textContent = "{}";
        document.head.appendChild(tools);
      }
      if (document.querySelector(TOOLS_SEL)) {
        try {
          toolsStore = window.clay.live("blockeditor.tools");
          await toolsStore.ready;
        } catch (error) {
          console.warn("clayjs: page plugin could not open the tool store", error);
        }
      }
      if (!isCurrent(inst)) return null;
      const [{ createToolHost }, { tablesFromDoc }] = await Promise.all([
        import("../page/tools.js"),
        import("../page/tool-data.js"),
      ]);
      if (!isCurrent(inst)) return null;
      const toolHost = createToolHost({
        store: toolsStore, mode: "edit",
        tables: () => tablesFromDoc(editorView?.state.doc ?? binding.doc()).map(({ id, cols, rows }) => ({ id, cols, rows })),
      });
      inst.toolHost = toolHost;
      return toolHost;
    })().catch((error) => {
      toolsOpening = null;
      throw error;
    });
    return toolsOpening;
  };

  // The document's own switches travel with it: their rows in the page menu write them
  // into the page's live store, and a document that never touched one opens no store at
  // all. Turning a switch off hides a tag; the owner and due values stay in the file.
  const SETTINGS_SEL = 'script[type="application/json"][merge="blockeditor.settings"][clay~="live"]';
  const SETTING_ROWS = [["assignees", "Checklist assignees"], ["dates", "Checklist due dates"]];
  const SETTING_KEYS = SETTING_ROWS.map(([key]) => key);
  let settingsOpening = null;
  let settingsValue = { assignees: true, dates: true };

  // Both switches default to on, and anything but an explicit false leaves them on.
  const settingsFrom = (value) => ({
    assignees: value?.assignees !== false,
    dates: value?.dates !== false,
  });

  function readSettings() {
    const tag = document.querySelector(SETTINGS_SEL);
    if (!tag) return settingsFrom(null);
    let value = null;
    try { value = JSON.parse(tag.textContent); } catch (error) { value = null; }
    return settingsFrom(value);
  }

  // The switches are rows in the page menu, beside the page's other settings. The menu can
  // arrive after the editor, so the rows are drawn again when it does.
  function drawSettings() {
    const menu = window.clay?.menu;
    if (typeof menu?.addItem !== "function" || !isCurrent(inst)) return;
    for (const [key, label] of SETTING_ROWS) {
      menu.addItem({ id: `blockeditor.${key}`, label, toggle: true, checked: settingsValue[key], run: () => flipSetting(key) });
    }
  }

  // The row turns at once, and goes back with a toast when the store refuses the write.
  function flipSetting(key) {
    const before = settingsValue;
    const on = !before[key];
    applySettings({ ...before, [key]: on });
    inst.settings.set(key, on).catch(() => {
      applySettings(before);
      toast("That setting could not be saved.", "error");
    });
  }

  function applySettings(next) {
    settingsValue = settingsFrom(next);
    drawSettings();
    const dom = inst.view && !inst.view.isDestroyed ? inst.view.dom : null;
    if (!dom) return;
    for (const key of SETTING_KEYS) {
      if (settingsValue[key]) dom.removeAttribute(`data-${key}`);
      else dom.setAttribute(`data-${key}`, "false");
    }
  }

  const openSettings = () => {
    if (settingsOpening) return settingsOpening;
    settingsOpening = (async () => {
      if (!document.querySelector(SETTINGS_SEL)) {
        const tag = document.createElement("script");
        tag.setAttribute("type", "application/json");
        tag.setAttribute("merge", "blockeditor.settings");
        tag.setAttribute("clay", "live");
        tag.textContent = "{}";
        document.head.appendChild(tag);
      }
      let handle = null;
      try {
        handle = window.clay.live("blockeditor.settings");
        await handle.ready;
      } catch (error) {
        console.warn("clayjs: page plugin could not open the settings store", error);
        settingsOpening = null;
        return null;
      }
      if (!isCurrent(inst)) return null;
      applySettings(handle.data);
      // A peer's change hides or shows the tags here too, without the view remounting.
      handle.on("change", () => applySettings(handle.data));
      return handle;
    })();
    return settingsOpening;
  };

  // The switches' API: what the document shows now, and a switch that writes the
  // document's store and takes effect here at once, without waiting for the change.
  inst.settings = {
    read: () => ({ ...settingsValue }),
    // A switch takes true or false.
    set: async (key, value) => {
      if (!SETTING_KEYS.includes(key)) throw new TypeError(`clayjs: "${key}" is not a page setting`);
      const handle = await openSettings();
      if (!handle) throw new Error("clayjs: the page settings store could not be opened");
      const stored = value !== false;
      const next = { ...settingsFrom(handle.data), [key]: stored };
      handle.set([key], stored);
      applySettings(next);
    },
  };
  // One notice per feature a person needed and that failed, until Retry succeeds.
  const notices = new Map();
  const notifyFailed = (id) => {
    if (notices.has(id)) return;
    const message = `The ${id} controls could not load. Reload the page after saving.`;
    notices.set(id, message);
    toastPersistent(message, "warning", {
      actions: [{
        label: "Retry",
        onClick: () => {
          features.ensure(id).then(() => {
            const open = notices.get(id);
            if (!open) return;
            notices.delete(id);
            dismissPersistent(open);
          }, () => {});
        },
      }],
    });
  };
  inst.notices = notices;
  // Making or revising a tool opens the store and the host first, so the panel keeps
  // what it makes; the panel itself is ai-edit's, on a target this page builds.
  const openAi = async ({ target = null, remove = null } = {}) => {
    if (chrome && editorView && remove) chrome.holdSlashRange(editorView, remove);
    await features.ensure("tool").catch(() => {});
    if (!isCurrent(inst) || !editorView) return;
    const held = remove ? chrome.heldSlashRange(editorView.state) : null;
    const surface = await (pageAiReady ?? Promise.resolve(null));
    if (!surface || !isCurrent(inst)) return;
    const aiTarget = target ? surface.reviseTool(target.toolId) : surface.newTool(held);
    const ai = window.clay?.aiEdit || await whenPresent(() => window.clay?.aiEdit, AI_EDIT_WAIT_MS);
    if (!isCurrent(inst)) return;
    if (!ai?.openTarget) {
      toast(AI_UNAVAILABLE, "warning");
      return;
    }
    ai.openTarget(aiTarget);
  };
  const aiRequested = () => capabilityAdvertised(meta);

  // The article, its page tag and the file they describe, or the reason the page
  // is not edit mode's to mount. The file it found is captured here, before anything
  // moves; what the tag decodes to is the page's own code's to say, so it arrives in
  // source.ready while the room joins, and the join never waits for it.
  function readSource(inst) {
    const liveArticles = document.querySelectorAll(ARTICLE_SEL);
    // The file the reader represents, when there is one, states the page this session
    // edits; the live DOM is only the page an explicit edit boot found.
    const represented = typeof inst.context?.represented?.bytes === "string"
      ? new DOMParser().parseFromString(inst.context.represented.bytes, "text/html")
      : null;
    const articles = represented ? represented.querySelectorAll(ARTICLE_SEL) : liveArticles;
    const tags = represented ? represented.querySelectorAll(TAG_SEL) : document.querySelectorAll(TAG_SEL);
    if (!articles.length && !tags.length) return { ok: false, reason: "no-blockeditor" };
    // A page saved without its merge state (Hyperclay Desktop, an outside edit, a download)
    // is booted from its article alone: the seed is deterministic, so every tab
    // rebuilding the same article holds the same state and their edits merge. The tag
    // that states it is built here but reaches the document only for the first save
    // that writes it, so a boot that ends before that save leaves no tag behind for
    // the next install to read as a page the file already has.
    const seeded = articles.length === 1 && tags.length === 0;
    if (articles.length !== 1 || (!seeded && tags.length !== 1)) {
      console.warn(`clayjs: page plugin needs exactly one article[data-blockeditor] and one merge="blockeditor" live tag; found ${articles.length} article(s) and ${tags.length} tag(s), leaving the page as saved HTML`);
      return { ok: false, reason: "ambiguous-blockeditor" };
    }
    const element = liveArticles[0];
    if (!element) return { ok: false, reason: "no-blockeditor" };
    // The file the reader represented is the page this session edits: its tag and the
    // article the seed is built from come off those bytes once, so a tag another tab
    // changed and a reader's own local state cannot reach what is staged. The live
    // article stays the node the editor mounts over.
    // While a code swap's still picture holds the live article, the page it stands for is the
    // one the copy before this one kept.
    const seedNode = inst.kept?.still?.isConnected ? keptArticle(element, inst.kept.article) : articles[0];
    const tagNode = tags[0];
    // A code swap that hands over the open store hands over the page itself: the store's
    // value, not the tag the page loaded with (live.js never writes it back) or the file the
    // host stored, which the room may already be ahead of.
    const handed = inst.kept?.store && storeOf("blockeditor") === inst.kept.store ? inst.kept.store : null;
    // A tag this tab can read on its own is read here, so a page it cannot boot says so
    // before the room is opened.
    let value = handed ? handed.value : null;
    if (handed) {
      const unreadable = unreadablePage(value);
      if (unreadable) return { ok: false, reason: unreadable };
    } else if (!seeded) {
      try { value = parseJsonRelaxed(tagNode?.textContent); } catch (error) { value = null; }
      const unreadable = unreadablePage(value);
      if (unreadable) return { ok: false, reason: unreadable };
    }
    const source = { article: seedNode.cloneNode(true), tags: value ? [value] : null, element, blocks: null, seeded, seedValue: seeded && handed ? value : null, fromStore: handed !== null };
    source.ready = (async () => {
      const code = await pageCodeReady();
      if (!isCurrent(inst)) return { ok: false, cancelled: true };
      if (seeded && !handed) {
        try {
          const meta = await hostMeta();
          const href = meta?.extensions?.includes("blockeditor-recovery-v1") && meta.document?.blockeditorState?.href;
          const etag = inst.context?.represented ? inst.context.represented.etag : representedEtag() ?? lastSeenEtag();
          if (href && etag) {
            const { readPageState } = await import("../page/checkpoint-proof.js");
            const stored = await readPageState({ href, etag });
            if (!isCurrent(inst)) return { ok: false, cancelled: true };
            if (stored.ok) {
              if (stored.etag !== etag) return { ok: false, reason: "etag-mismatch" };
              value = parseJsonRelaxed(stored.tag);
              source.persisted = true;
            } else if (stored.code !== "no-blockeditor-state") {
              return { ok: false, reason: stored.code };
            }
          } else if (href) {
            const stored = await readStoredArticle();
            if (!isCurrent(inst)) return { ok: false, cancelled: true };
            if (!stored || !stored.article.isEqualNode(source.article)) return { ok: false, reason: "stale-document" };
            value = stored.value;
            source.persisted = value !== null;
          }
          value = source.seedValue = value ?? code.seedPageFromArticle(source.article.cloneNode(true));
        } catch (error) {
          console.warn("clayjs: page plugin could not rebuild the page it found, leaving the page as saved HTML", error);
          return { ok: false, reason: "invalid-blockeditor-source" };
        }
        const unreadable = unreadablePage(value);
        if (unreadable) return { ok: false, reason: unreadable };
        source.tags = [value];
      }
      try {
        source.blocks = code.blocksFromYValue(value);
      } catch (error) {
        console.warn("clayjs: page plugin: the page tag is not a valid Yjs page, leaving the page as saved HTML", error);
        return { ok: false, reason: "invalid-blockeditor-json" };
      }
      if (!code.storeCodeMatches(value, source.article)) {
        warnStoreCodeMismatch(inst);
        try {
          value = source.seedValue = code.seedPageFromArticle(source.article.cloneNode(true));
          source.blocks = code.blocksFromYValue(value);
        } catch (error) {
          console.warn("clayjs: page plugin could not rebuild the page it found, leaving the page as saved HTML", error);
          return { ok: false, reason: "invalid-blockeditor-source" };
        }
        source.tags = [value];
        source.persisted = false;
        source.codeMismatch = true;
      }
      return { ok: true };
    })();
    armLoadingStatus(inst, element);
    return { ok: true, source };
  }

  // The page's own code, the editor it starts and the feature views the saved article
  // demands are separate downloads, and the page's own starts here beside the room join.
  // Nothing evaluates the editor until the coordinator calls it; the parts are
  // installed at the mount, so a failed one is the loader's own Retry notice there.
  async function loadEditorAssets(inst, source) {
    const codeImport = pageCodeReady();
    codeImport.catch(() => null);
    const read = await source.ready;
    if (!read.ok) return read;
    if (!isCurrent(inst)) return { ok: false, cancelled: true };
    const code = await codeImport;
    const featureIds = [...new Set(Object.values(source.blocks).map((block) => featureForType(block.t)).filter(Boolean))];
    features = code.createFeatureLoader({
      load: (id) => FEATURES[id].load(),
      install: async (id, mod) => {
        if (!editorView) await editorReady;
        if (!isCurrent(inst) || !editorView) return null;
        const undo = () => (paged() ? window.clay.undo.undo() : binding.undo());
        const redo = () => (paged() ? window.clay.undo.redo() : binding.redo());
        const context = { view: editorView, upload: localOnly(inst) ? localUpload : options.upload, board: binding.board, undo, redo, revise: aiRequested() ? (toolId) => { openAi({ target: { toolId } }); } : null };
        if (id === "tool") {
          context.toolHost = await openTools();
          if (!isCurrent(inst)) return null;
        }
        return editor.installPageFeature(context, id, mod);
      },
      reportError: (error, id) => {
        console.error("clayjs: an editor feature failed to load", error);
        notifyFailed(id);
      },
    });
    // The fetch only warms the module: the install waits for the mounted view, and the
    // boot waits for that install before it enables input. A failure here is reported
    // by that install, which offers the feature's Retry.
    for (const id of featureIds) features.prepare(id).catch(() => null);
    let editor = null;
    try {
      editor = await import("../page/editor.js");
      setEditorActive = editor.setEditorActive;
      chrome = { holdSlashRange: code.holdSlashRange, heldSlashRange: code.heldSlashRange };
    } catch (error) {
      // A host that blocked the download keeps the saved article and reads this reason.
      console.error("clayjs: page plugin could not load the editor", error);
      return { ok: false, reason: "editor-assets-failed" };
    }
    if (!isCurrent(inst)) return { ok: false, cancelled: true };
    return { ok: true, editor: editor.createPageEditor, refreshView: editor.refreshMountedView, featureIds, code };
  }

  async function prepareAuthority(inst, source) {
    // The page's own code, with the editor it starts and the parts they share, is one
    // download: it starts here, beside authority, and only a page that must rebuild
    // its tag waits for it before the join. Nothing else on this path touches a vendor.
    const codePromise = pageCodeReady();
    // A visitor's draft and a copy never ask the host: the editor's only store is this browser's.
    try { meta = localOnly(inst) ? localMeta() : await hostMeta(); } catch (error) { meta = null; }
    if (!isCurrent(inst)) return { ok: false, cancelled: true };
    if (!meta || !Array.isArray(meta.extensions) || !meta.extensions.includes("blockeditor")) {
      // A managed session's entry is the coordinator's to refuse, so it keeps the blocked notice.
      if (inst.context) {
        showBlocked(inst, BLOCKED.code, BLOCKED.message);
        return { ok: false, reason: "missing-capability" };
      }
      // A host that cannot save this page: the editor opens over a copy of it in this tab,
      // whose saves go nowhere until the person downloads it.
      inst.copy = true;
      meta = localMeta();
    }
    holdCopy(inst);

    // A host that keeps no page data keeps its files untagged, and every one of them
    // is merged by the boot instead of being read as a replacement.
    inst.mergeTagless = !meta.extensions.includes("live-data");
    // The one declaration that lets a host answer a seed-only body with nothing-to-write.
    setSaveHeader("Blockeditor-Write", "v1");
    // A seeded page is the one boot whose join needs the page code, which rebuilds
    // the seed the article states.
    let read = null;
    let code = null;
    if (source.seeded) {
      read = await source.ready;
      if (!read.ok) return read;
      code = await codePromise;
      if (!isCurrent(inst)) return { ok: false, cancelled: true };
    }
    // A tagless document has no page store for a room to hold, so its own is staged:
    // the seed in memory and no write until a person edits. A tagged document opens
    // the state the file already has.
    let handle;
    // Whether this session's own value is the store's: only a store the application
    // opened itself keeps a page of its own.
    let ownsStore = true;
    try {
      if (source.seeded) {
        // A code swap hands over the store this page staged, which its first save took into
        // the room (keepSession).
        const kept = inst.kept?.staged && storeOf("blockeditor") === inst.kept.store ? inst.kept.staged : null;
        if (kept) inst.kept.staged = null;
        const staged = kept ?? stageStore("blockeditor", {
          value: source.seedValue,
          represented: options.represented ?? { bytes: source.article.outerHTML, etag: representedEtag() ?? lastSeenEtag() },
          persisted: source.persisted,
        });
        inst.staged = staged;
        handle = staged.handle;
      } else {
        const found = storeOf("blockeditor");
        // A code swap hands over the store the page opened (keepSession): still open, and
        // still this session's own.
        const handed = found !== null && inst.kept?.pageStore === found;
        ownsStore = found === null || handed;
        handle = window.clay.live("blockeditor");
        if (found === null) inst.pageStore = storeOf("blockeditor");
        else if (handed) {
          inst.pageStore = found;
          inst.kept.pageStore = null;
        }
      }
    } catch (error) {
      console.warn("clayjs: page plugin could not open the page store", error);
      return { ok: false, reason: "missing-blockeditor-store" };
    }
    try {
      await handle.ready;
    } catch (error) {
      console.warn("clayjs: page plugin could not join the page room", error);
      return { ok: false, reason: "admission-failed" };
    }
    if (!isCurrent(inst)) return { ok: false, cancelled: true };
    // A tag the page's own code cannot decode is the boot's reason to stop, and both
    // branches report the same one, so whichever settles first does not change it.
    read ??= await source.ready;
    if (!read.ok) return read;
    // A store the application opened itself keeps the page it was opened from, and the
    // file the reader holds is the page this session edits: the store is brought to that
    // file before anything mounts on it, and a store that cannot take it refuses the
    // entry rather than mounting a page the file does not state. A store that has joined
    // a room is the exception: the room is newer than any file, and its value stands.
    const inRoom = storeInRoom(storeOf("blockeditor"));
    code ??= await codePromise;
    if (!isCurrent(inst)) return { ok: false, cancelled: true };
    const store = storeOf("blockeditor");
    if (!store) return { ok: false, reason: "missing-blockeditor-store" };
    if (!inRoom && (source.codeMismatch || !code.storeCodeMatches(store.value, source.article))) {
      warnStoreCodeMismatch(inst);
      let rebuilt = source.seedValue;
      if (!rebuilt) {
        try {
          rebuilt = code.seedPageFromArticle(source.article.cloneNode(true));
        } catch (error) {
          console.warn("clayjs: page plugin could not rebuild the page it found, leaving the page as saved HTML", error);
          return { ok: false, reason: "invalid-blockeditor-source" };
        }
      }
      source.seedValue = rebuilt;
      source.tags = [rebuilt];
      source.blocks = code.blocksFromYValue(rebuilt);
      source.codeMismatch = true;
      const dropIds = store.pendingEntries().map((item) => item.id);
      store.rebase(rebuilt, { source: "state", ...(dropIds.length && { dropIds }) });
    } else if (!ownsStore && !inRoom && !source.fromStore && !mergeRepresentedPage(store, source.tags?.[0])) {
      return { ok: false, reason: "stale-store" };
    }
    inst.store = store;
    inst.deliveredValues = [];
    const offDelivered = store.onRebase((event) => {
      if (!event.next) return;
      inst.deliveredValues.push(event.next);
      if (inst.deliveredValues.length > 20) inst.deliveredValues.shift();
    });
    addDisposer(inst, () => offDelivered?.());
    // A copy saves nowhere, so its typing is unsaved from the first keystroke until the tab
    // closes, whatever the local lane has confirmed.
    if (inst.copy) {
      let edited = false;
      const copySource = registerUnsavedState({ id: "page:copy", isPending: () => edited });
      const offCopy = store.onLocal(() => { if (!edited) { edited = true; copySource.changed(); } });
      addDisposer(inst, () => { offCopy?.(); copySource.dispose(); });
    }
    // The save chip is in memory before the first outage, so a page without the indicator
    // plugin can still show it while the network is down.
    if (!saveFeedback.chip) {
      const preload = setTimeout(() => { if (!saveFeedback.chip) chipDrawing().catch(() => {}); }, 3000);
      addDisposer(inst, () => clearTimeout(preload));
    }

    let flushFailed = false;
    let registered = null;
    const trackFlush = async (call) => {
      const result = await call();
      flushFailed = result?.ok === false;
      registered?.changed();
      return result;
    };
    identity = authorIdentity();
    // The journal is installed before the editor is enabled, and whether or not this tab
    // can reach the room: a refused offer, a lost room and an oversize update all leave
    // the work in a document that a crash must still be able to recover.
    const journal = await openJournal(inst, meta, store);
    if (!isCurrent(inst)) return { ok: false, cancelled: true };
    const ydoc = carriedDoc(inst, store, source);
    // A binding that fails partway leaves its listeners on the document and the store it was
    // building over, so neither can go back to the copy before this one (keepSession).
    inst.bindingPartial = true;
    binding = code.createYPageBinding({
      store,
      ...(ydoc && { ydoc }),
      onStopped: (reason) => {
        inst.tabValue = code.yValueOf(binding.ydoc);
        if (reason === "lineage") {
          fastLane()?.abandon?.("blockeditor");
          leaveForNewFile(inst);
        } else if (reason === "blockeditor-full" || reason === "compaction-failed") {
          showFull(inst, reason);
        } else {
          showTooLarge(inst);
        }
      },
      authorToken: identity.token,
      ownedTokens: identity.owned,
      checkpointWithin,
      requestCheckpoint,
      requestExitCheckpoint: (options) => requestExitCheckpoint({ name: store.name, ...options }),
      journal,
      keepOverlap: ({ state, key }) => keepPageVersion({ state, key }).then((version) => version !== null),
      // An exit holds admission closed, which is the only time this tab's own input
      // still owing the file holds the leave: outside one, the binding reports what it
      // always reported.
      exitClosed: () => !savesAdmitted(),
      registerUnsavedState: (def) => {
        registered = registerUnsavedState({
          id: def.id,
          isPending: () => flushFailed || def.isPending(),
          isKept: () => Boolean(journal) && !journal.failure && journal.pending() === 0 && !inst.cannotSave,
          flush: (options) => trackFlush(() => def.flush(options)),
        });
        return registered;
      },
    });
    inst.binding = binding;
    inst.bindingPartial = false;
    if (ydoc) inst.kept.ydoc = null;
    if (journal) installCheckpointProof(inst);
    inst.flush = (options) => trackFlush(() => binding.flush(options));
    listenForSaves(inst);
    return { ok: true, store, handle };
  }

// Other people's carets arrive on their own: the decorations load only where a
// host offers page awareness, after the editor is mounted, so neither a reader nor
// an editor on a host without presence pays for them.
function installAwareness(inst, view) {
  // The caret the copy before this one left on the peers' pages (keepSession): this editor
  // takes it over, or takes it back when it installs none.
  const kept = inst.kept?.presence ?? null;
  if (inst.kept) inst.kept.presence = null;
  import("../page/awareness.js").then(async (mod) => {
    if (inst.view !== view) { kept?.(); return; }
    // An editor that already takes input (enable ran first) publishes as any other does.
    const handle = await mod.installPageAwareness({ binding: inst.binding, view, kept: kept !== null && !inst.inputOpen });
    if (!handle) { kept?.(); return; }
    if (inst.view !== view || view.isDestroyed) { handle.dispose(); return; }
    inst.awareness = handle;
  }).catch((error) => {
    kept?.();
    console.error("clayjs: page plugin remote carets failed to load", error);
  });
}

function mountAndAttach(inst, source, loaded) {
    const article = source.element;
    // The reader that showed this article gives its claim up here and keeps its queue,
    // so a preparation that fails after this point hands the article back.
    inst.context?.reader?.yieldArticle?.();
    // The claim comes before this install records the article as its own to
    // restore: a claim another runtime holds is refused, and neither the owner's
    // article nor this install's restoration ownership may change.
    try {
      inst.releaseArticle = claim(article, "editor");
    } catch (error) {
      console.error("clayjs: page plugin could not claim the article", error);
      return { ok: false, reason: "article-owned" };
    }
    inst.source = source;
    inst.article = article;
    inst.bootHtml = source.article.innerHTML;
    inst.bootRev = source.article.getAttribute("data-rev");
    inst.savedRev = inst.bootRev;
    listen(inst, "clay:sync-applied", (event) => {
      if (!inst.replaced && historyEnded(inst, event.detail?.html)) leaveForNewFile(inst, event.detail.html);
    });

    // A page with blocks whose view parts are still coming keeps its saved article on
    // screen, and the editor out of sight, until they are here. One with none of those
    // blocks has nothing to wait for, so its saved article goes now. Either way it is
    // this capture, taken before anything changes, that puts the article back.
    savedContent = [...article.childNodes].filter((node) => node !== inst.statusNote);
    // The shell is built out of the page, in an element of the same document, so a
    // creation that fails never leaves half an editor over the saved article.
    const staging = article.ownerDocument.createElement("div");
    let view = null;
    try {
      view = loaded.editor(staging, {
        doc: binding.doc(),
        dispatch: binding.dispatch,
        history: false,
        undo: () => (paged() ? window.clay.undo.undo() : binding.undo()),
        redo: () => (paged() ? window.clay.undo.redo() : binding.redo()),
        board: binding.board,
        editable: false,
        features,
        upload: localOnly(inst) ? localUpload : options.upload,
        onAiTool: aiRequested() ? (_view, remove) => { openAi({ remove }); } : null,
        reviseTool: aiRequested() ? (toolId) => { openAi({ target: { toolId } }); } : null,
        formatGate: inst.loadFormatGate,
      });
    } catch (error) {
      console.error("clayjs: page plugin could not mount the editor", error);
      staging.replaceChildren();
      inst.releaseArticle?.();
      inst.releaseArticle = null;
      inst.article = null;
      return { ok: false, reason: "mount-failed" };
    }
    editorView = view;
    inst.view = view;
    // The AI surface is the page's own, and it arrives beside the editor rather than in
    // the plugin chunk: nothing rewrites a page until a person asks it to.
    pageAiReady = import("../page/ai-surface.js")
      .then(({ createPageAi }) => {
        if (!isCurrent(inst) || inst.view !== view) return null;
        inst.pageAi = createPageAi({
          getView: () => inst.view,
          store: () => toolsStore,
          acceptState: options.acceptState,
        });
        return inst.pageAi;
      })
      .catch((error) => {
        console.warn("clayjs: page plugin could not load the AI surface", error);
        return null;
      });
    applySettings(readSettings());
    listen(inst, "clay:menu-ready", drawSettings);
    addDisposer(inst, () => {
      for (const [key] of SETTING_ROWS) window.clay?.menu?.removeItem?.(`blockeditor.${key}`);
    });
    // A document that states settings opens their store so a peer's change reaches this
    // tab; one that states none opens it when a switch is first written.
    if (document.querySelector(SETTINGS_SEL)) openSettings().catch(() => null);
    else listen(inst, "clay:sync-applied", () => {
      if (!settingsOpening && document.querySelector(SETTINGS_SEL)) openSettings().catch(() => null);
    });
    const shell = view.dom.closest(".blockeditor-shell");
    // A shell still waiting for its boot takes no input of any kind: a control inside
    // a non-editable editor would otherwise write before the boot says ready. It is
    // cleared at the one place input is enabled.
    if (shell) shell.inert = true;
    if (loaded.featureIds.length && shell) shell.style.visibility = "hidden";
    // One synchronous move: the finished shell replaces the saved surface as a
    // single change, and the article element itself stays where it is. The editor
    // chunk can land after the boot settle, so the move is paused: it is the editor
    // presenting the saved surface, never an edit to save.
    Mutation.pause();
    try {
      if (!loaded.featureIds.length) for (const node of savedContent) node.remove();
      if (shell) article.appendChild(shell);
    } finally {
      Mutation.resume();
    }
    loaded.refreshView?.(view);
    binding.attach(view);
    // Every mounted editor hands its own steps to the page's history through this adapter,
    // made here whether or not a session is live yet: the adapter reads the history per
    // step and follows the session as it starts, stops and starts again.
    const um = binding.bridge?.um;
    if (um) {
      const bridge = pageCode.createHistoryBridge({
        um,
        undo: () => binding.undo(),
        redo: () => binding.redo(),
        article,
        focus: () => inst.view?.focus?.(),
      });
      addDisposer(inst, bridge.dispose);
    }
    // The page's history tells whoever presents it once it exists (a menu opened before the
    // editor came up gets its Undo row then), and once per entry it takes or replays. A
    // peer's typing takes none of them: their work is not this tab's to undo.
    if (um) {
      const notify = () => notifyHistory(inst);
      um.on("stack-item-added", notify);
      um.on("stack-item-popped", notify);
      um.on("stack-cleared", notify);
      addDisposer(inst, () => {
        um.off("stack-item-added", notify);
        um.off("stack-item-popped", notify);
        um.off("stack-cleared", notify);
      });
      notify();
    }
    // A proposal shown or cleared changes what the pair may do without touching the stack,
    // so the change of that flag is what is told, not every transaction.
    let previewWas = previewShown(view.state);
    addDisposer(inst, addViewHook(view, {
      update: (next) => {
        const previewIs = previewShown(next.state);
        if (previewIs === previewWas) return;
        previewWas = previewIs;
        // A proposal on screen owns the moment: the page's history is held, so Cmd+Z can
        // undo nothing behind it, and released when the proposal goes.
        if (paged()) {
          if (previewIs) inst.releaseHold = window.clay.undo.hold();
          else {
            inst.releaseHold?.();
            inst.releaseHold = null;
          }
        }
        notifyHistory(inst);
      },
    }));
    addDisposer(inst, () => {
      inst.releaseHold?.();
      inst.releaseHold = null;
    });
    installAwareness(inst, view);
    editorReadyResolve();
    // The parts the saved article demands install onto the mounted view now, whether
    // their fetch already landed or is still on the wire; the saved article stays and
    // input stays off until they are in.
    featuresReady = Promise.allSettled(loaded.featureIds.map((id) => features.ensure(id)));
    // A code swap puts the person back where they were instead.
    if (inst.context?.reason !== "code-changed") scrollToHashBlock(view);
    inst.recover = loaded.code.createRecoverList({
      binding,
      view,
      mount: view.dom.closest(".blockeditor-shell") ?? article,
      ownTokens: [identity.token, ...identity.owned],
      onRestored: (id) => loaded.code.focusBlock(view, id),
      onStale: () => toast("That change was updated. The list now shows the latest version.", "warning"),
    });
    attachCopies(inst).catch((error) => console.warn("clayjs: kept copies could not be listed", error));
    inst.titleObserver = loaded.code.observeDocumentTitle(view);
    return { ok: true, view, featureIds: loaded.featureIds };
  }

  // Whether the room's page state already carries the hand edit: merging the article's
  // changes into the room's blocks changes nothing. It is the comparison a checkpoint
  // makes before it decides the room holds an edit, run against the room's state
  // instead of the saved tag, so a room a peer changed after the adoption holds the
  // edit too.
  async function roomHoldsArticle(inst, found) {
    try {
      const code = await pageCodeReady();
      const { HyperMorph } = await mergeEngine();
      const blocks = code.blocksFromYValue(inst.store.authoritative);
      const current = code.readBack(blocks, document);
      const merged = code.mergePageModels(found.baseItems, current, found.parsed, {
        doc: document,
        merge3: HyperMorph.merge3,
        mergeJson: HyperMorph.mergeJson,
      });
      return code.canon(merged.items) === code.canon(current);
    } catch {
      return false;
    }
  }

  // A tab that is not the room's writer does not adopt: the elected writer lands the
  // hand edit, and it reaches this tab as a page update through the room, which the
  // store hands to this tab's binding. A room that already holds the edit has nothing
  // to wait for. Otherwise the saved article stays up and takes no typing until the
  // writer's adoption arrives, and the wait is bounded like adoption itself.
  async function awaitWriterAdoption(inst, found) {
    const code = await pageCodeReady();
    if (await roomHoldsArticle(inst, found)) return { ok: true, outcome: "writer-adopts" };
    return new Promise((resolve) => {
      let off = null;
      let timer = null;
      let done = false;
      const finish = (result) => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        timer = null;
        off?.();
        off = null;
        resolve(result);
      };
      addDisposer(inst, () => finish({ ok: false, cancelled: true }));
      off = inst.store.onRebase((event) => {
        if (event.source === "remote") finish({ ok: true, outcome: "writer-adopts" });
      });
      timer = setTimeout(() => {
        console.warn("page: gave up waiting for the writer\u0027s adoption; the hand edit was not adopted");
        finish({ ok: false, reason: "adoption-timeout" });
      }, code.ADOPTION_TIMEOUT_MS);
    });
  }

  async function adoptSource(inst, source, mounted) {
    const code = await pageCodeReady();
    const hostState = meta?.document?.blockeditorState ?? null;
    // A hand-edited article is adopted by the room's elected writer only. With a
    // lane but no writer yet, this tab claims the room (a redundant set of an
    // existing Yjs update: a valid nonempty frame that changes nothing) and then
    // waits for the election, so exactly one tab adopts.
    // A seeded page was built from this article: nothing to adopt.
    const found = source.seeded || source.codeMismatch ? { kind: "untouched" } : code.classifyFile(source.article, source.tags);
    const needsAdoption = found.kind === "adopt";
    const awaitWriter = async () => {
      const lane = await pageLaneReady();
      if (!lane) return;
      if (!isCurrent(inst)) return;
      if (lane.status.writer === null) {
        const y = inst.store.value.y;
        const keys = Object.keys(y);
        // A compacting room admits only whole client keys: an existing one again, or this
        // tab's document under a fresh one.
        const me = binding.ydoc.clientID.toString(36);
        const key = inst.store.room?.compaction?.v === 1
          ? keys.find((k) => CLIENT_KEY.test(k)) ?? `u${me}-claim-0`
          : keys.length ? keys[0] : `claim-${me}`;
        const value = Object.hasOwn(y, key) ? y[key] : code.yValueOf(binding.ydoc).y.seed;
        inst.store.handle.set(["y", key], value);
        // The session is not admitted until the commit, so its ops stay in the tab: the
        // claim alone is framed now, before adoption writes anything, or no election runs.
        lane.release("blockeditor");
      }
      // A lane that never reports a writer must not cost the hand edit: give up
      // before adoption's own bound, and adopt as the file-mode tab would.
      let timer;
      await Promise.race([pageWriterReady(), new Promise((resolve) => { timer = setTimeout(resolve, WRITER_WAIT_MS); })]);
      clearTimeout(timer);
    };
    const ready = needsAdoption ? awaitWriter() : Promise.resolve();

    const adoption = code.installAdoption({
      view: mounted.view,
      source,
      ready,
      isAdopter: () => {
        const lane = fastLane();
        return !lane || lane.status.writer === null ? true : lane.isWriter();
      },
      requestCheckpoint: () => checkpointWithin(0),
      snapshot: () => captureForSaveAndComparison({ emitForSync: false }).forSave,
      mergeTagless: inst.mergeTagless,
      seeded: source.seeded,
      writerReady: awaitWriter,
      adopted: (rev) => fastLane()?.adopted?.("blockeditor", rev, inst.store.mark),
      takeHostState: inst.mergeTagless && hostState?.generation && hostState.href ? (etag) => takeHostState(inst, hostState.href, etag) : null,
      notice: (counts) => {
        if (counts.copy) keepAdopted(inst, counts);
      },
    });
    inst.adoption = adoption;

    let outcome = await adoption.idle();
    if (!outcome) {
      await replayJournal(inst);
      return { ok: true, outcome: "unchanged" };
    }
    // Another tab is the room's writer, so this tab's adoption is the one that tab
    // lands: the wait ends when it reaches this tab, or as the timeout a refusal is.
    if (outcome.outcome === "writer-adopts") outcome = await awaitWriterAdoption(inst, found);
    // Adoption refused, timed out or failed: the room's state is the page's, not the
    // view this tab built over the saved article, so the editor goes and the article
    // comes back from what the room accepted. A disposed install restores nothing:
    // dispose already did.
    if (!outcome.ok && isCurrent(inst)) abandonEditor(inst);
    else if (isCurrent(inst)) await replayJournal(inst);
    return outcome;
  }

  // Everything input waits for, checked without turning anything on: the parts the
  // saved article demands, any part the document gained while the page booted, and this
  // installation's own view still in the article it claimed.
  async function prepareInput(inst, mounted) {
    // A replacement that landed while the page was still booting keeps the editor
    // read-only: the notice is already up, and this tab must not edit the old article.
    if (inst.replaced) return { ok: false, reason: "blockeditor-replaced" };
    await featuresReady;
    if (!isCurrent(inst)) return { ok: false, cancelled: true };
    // The gate: this installation's own view, still in the article it claimed, over
    // the binding the room accepted. Anything else is not something to type into.
    const shell = mounted.view.dom.closest(".blockeditor-shell");
    if (!ownsView(inst, mounted) || !shell || !shell.isConnected || mounted.view.isDestroyed) {
      return { ok: false, reason: "view-detached" };
    }
    // The document the view holds can ask for a part the saved article never did: a
    // peer put a table in the room, or a hand edit spliced one in during adoption.
    // Those are the last parts input waits for, before the article gives way.
    const booted = new Set(mounted.featureIds ?? []);
    const late = docFeatureIds(mounted.view.state.doc).filter((id) => !booted.has(id));
    if (late.length) {
      await Promise.allSettled(late.map((id) => features.ensure(id)));
      if (!isCurrent(inst)) return { ok: false, cancelled: true };
    }
    return { ok: true };
  }

  // The one place the saved article gives way to the editor, and the only place input
  // opens. It changes activation only, and only after preparation already passed, so
  // the commit that enters edit cannot fail here.
  function openInput(inst, mounted) {
    const shell = mounted.view.dom.closest(".blockeditor-shell");
    // Like the boot move, revealing the editor over the saved surface is presentation, not an edit.
    const showEditor = () => {
      Mutation.pause();
      try {
        for (const node of savedContent) node.remove();
        if (shell) shell.style.visibility = "";
      } finally {
        Mutation.resume();
      }
    };
    // A replacement that landed during the feature wait keeps the editor read-only,
    // exactly as one that landed before it does.
    if (inst.replaced) {
      showEditor();
      stopEditing(inst);
      return { ok: false, reason: "blockeditor-replaced" };
    }
    if (inst.inputOpen) return { ok: true };
    if (!ownsView(inst, mounted) || !shell || !shell.isConnected || mounted.view.isDestroyed) {
      return { ok: false, reason: "view-detached" };
    }
    showEditor();
    shell.inert = false;
    setEditorActive?.(mounted.view, true);
    inst.inputOpen = true;
    // The page's history waited for this editor (keepSession): it answers from here on.
    inst.kept?.history?.();
    if (inst.kept) inst.kept.history = null;
    clearLoadingStatus(inst);
    return { ok: true };
  }

  // A refused or unfinished exit closes admission again without touching a buffer, so
  // a `resume` puts the very same session back.
  function closeInput(inst) {
    if (!inst.inputOpen) return false;
    setEditorActive?.(inst.view, false, { quiesce: true });
    return true;
  }

  // A tab whose saves stopped stays read-only: a refused exit or code swap gives back only
  // what it took.
  function resumeInput(inst) {
    if (!inst.inputOpen || inst.replaced || inst.savesHeld) return false;
    setEditorActive?.(inst.view, true);
    return true;
  }

  // The legacy boot: preparation and the commit are one, because there is no
  // coordinator to wait for.
  async function enableInput(inst, mounted) {
    const prepared = await prepareInput(inst, mounted);
    if (!prepared.ok) return prepared;
    return openInput(inst, mounted);
  }

  // A boot that ends without an editor gives up what its branches acquired: the room's
  // subscription, its save participant and its listeners. A boot that mounted a view
  // releases its own through the paths above and keeps the editor on screen.
  const release = (inst) => {
    if (inst.view) return;
    abandonEditor(inst);
  };

  const steps = { readSource, loadEditorAssets, prepareAuthority, mountAndAttach, adoptSource, prepareInput, openInput, closeInput, resumeInput, enableInput, release };
  inst.steps = steps;
  return steps;
}

async function run(inst, options = {}, { activate = true } = {}) {
  return runBoot(inst, createSteps(inst, options), { activate });
}

// One installation, and the boot it runs. A managed session is the same installation
// with its commit left to the coordinator: `activate: false` stops the boot where the
// editor is staged and still takes no input.
function begin(options = {}, { activate = true, context = null } = {}) {
  dispose();
  ended = null;
  const gen = ++generation;
  const inst = {
    ...createInstall({
      gen,
      isCurrent: () => gen === generation && (context?.isCurrent?.() ?? true),
      onPhase: (result) => {
        // A settled boot says so by taking the waiting line away, whatever it settled
        // as: there is nothing left to wait for.
        if (result.phase === "ready" || result.phase === "blocked" || result.phase === "error") clearLoadingStatus(inst);
        if (result.phase === "ready" && inst.copy) showAction(inst, "unavailable", BLOCKED.code, BLOCKED.message, { label: DOWNLOAD_LABEL, onClick: downloadPageCopy });
        else if (result.phase === "ready" && inBrowser) showInBrowser(inst);
        // A copy whose editor could not load (its code did not download) keeps the page as
        // saved, with its download.
        if ((result.phase === "blocked" || result.phase === "error") && inst.copy) {
          releaseCopy(inst);
          showBlocked(inst, BLOCKED.code, BLOCKED.message);
        }
        options.onPhase?.(result);
      },
    }),
    article: null, view: null, binding: null, adoption: null, source: null, store: null, toolHost: null, pageAi: null, bootHtml: "", bootRev: null, lastFile: null, tabFile: undefined, savedHtml: null, savedRev: null, warnedStoreCode: false, staged: null, pageStore: null, releaseArticle: null, replaced: false, savesHeld: false, flush: null, loadFormatGate: null, listeners: [], retryTimer: null, retryShown: false, statusTimer: null, statusNote: null, notices: null, editorReadyResolve: null, context, inputOpen: false, joined: false, closed: false, bindingPartial: false, sessionHeld: false, autosaveSuspended: false, staleRetry: false,
    kept: context?.reason === "code-changed" ? takeKept(context.carry) : null, handedOver: null, releaseCaret: null,
    copy: options.copy === true, copyHeld: false, chipShown: false, cannotSave: false,
  };
  active = inst;
  const boot = run(inst, options, { activate }).catch((error) => {
    console.error("clayjs: page plugin failed to install", error);
    ended = finishError(inst, "boot-failed");
    if (active === inst) dispose();
    return ended;
  });
  return { inst, boot };
}

function install(options = {}) {
  return begin(options).boot;
}

// What a session's own end gives back, whether or not the coordinator still calls the
// page: its view, its listeners, its binding and its staged store go, and the article
// comes back from the page the host accepted rather than from the editor's own DOM.
function endSession(inst) {
  // A session that ended once already let the header go, and it may be another copy's now.
  if (active === inst) {
    active = null;
    generation += 1;
    setSaveHeader("Blockeditor-Write", null);
  }
  disposeInstall(inst);
  endSaveStates(inst);
  releaseCopy(inst);
  inst.titleObserver?.dispose();
  inst.titleObserver = null;
  clearLoadingStatus(inst);
  closeEditor(inst);
  inst.view = null;
}

// The save hold a managed session takes between its preparation and its commit: given
// back once, by the enable that commits it or by the preparation that fails.
function releaseSessionHold(inst) {
  if (!inst.sessionHeld) return;
  inst.sessionHeld = false;
  releaseAllSaves({ replay: false, reason: SESSION_HOLD });
}

// What both roads hold between the commit that enters edit and the one that leaves it:
// a refused exit is `quiesce` then `resume`, and the committed exit is `dispose`. Only a
// session preparation holds takes a save hold to give back; an adopted one took none.
function sessionLease(inst, { held = true } = {}) {
  return {
    // Synchronous after preparation: it opens admission, input and the lane's writes,
    // and nothing it does can fail. An adopted session is already open.
    enable() {
      if (!held) return;
      releaseSessionHold(inst);
      activateInput(inst);
      returnToPlace(inst);
      // The caret the copy before this one left goes now unless this editor has the focus.
      inst.awareness?.settle?.();
      inst.joined = true;
    },
    quiesce(detail) {
      // A composition in flight is not this session's to cut: the exit is refused, and
      // the text stays where the person is typing it.
      if (inst.view?.composing) {
        throw Object.assign(new Error("clayjs: a composition is still in progress"), { code: "composition" });
      }
      if (detail?.reason === "code-changed") {
        refuseCodeSwap(inst);
        // Holding input takes the focus away, so it is noted first.
        inst.hadFocus = !!inst.view?.hasFocus();
        // Peers keep seeing this tab's caret while the editor changes copies.
        inst.releaseCaret = inst.awareness?.hold() ?? null;
      }
      inst.steps?.closeInput?.(inst);
      // Scheduled autosaves stop here; the buffers, the selection and the exit's own
      // flush stay exactly as they were.
      if (!inst.autosaveSuspended) {
        inst.autosaveSuspended = true;
        suspendAutosave();
      }
    },
    resume() {
      releaseSessionHold(inst);
      if (inst.autosaveSuspended) {
        inst.autosaveSuspended = false;
        resumeAutosave();
      }
      inst.steps?.resumeInput?.(inst);
      inst.releaseCaret?.();
      inst.releaseCaret = null;
    },
    dispose(detail) {
      if (detail?.carry) keepPlace(inst, detail.carry);
      if (detail?.reason === "code-changed" && detail.carry) keepSession(inst, detail.carry);
      inst.releaseCaret = null;
      releaseSessionHold(inst);
      if (inst.autosaveSuspended) {
        inst.autosaveSuspended = false;
        resumeAutosave();
      }
      endSession(inst);
    },
  };
}

// A code swap (lib/runtime-swap.js) waits out anything the person would lose or have to
// start again: an upload in flight or waiting on their choice (a failed one has nothing
// left to wait for), an AI proposal on screen, an open dialog, or typing in a field outside
// the editor's text (a card's title, a link's address), which keeps it only once the field
// commits. A tab whose saves stopped keeps its own way out (leaveForNewFile) and never swaps.
function refuseCodeSwap(inst) {
  if (inst.replaced || inst.savesHeld) {
    throw Object.assign(new Error("clayjs: this tab's saves are stopped, so its code does not swap"), { code: "locked" });
  }
  const view = inst.view;
  if (previewShown(view?.state) || view?.dom.querySelector('.blockeditor-upload:not([data-state="error"])') || document.querySelector("dialog[open]") || typingOutside(view)) {
    throw Object.assign(new Error("clayjs: the editor is waiting on an upload, a proposal, a dialog or a field"), { code: "pending-input" });
  }
}

const UNTYPED = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

// A window the person left has already blurred the field, which committed it.
function typingOutside(view) {
  const active = document.activeElement;
  if (!active || !document.hasFocus() || view?.dom.contains(active)) return false;
  return active.isContentEditable === true || active.tagName === "TEXTAREA" || (active.tagName === "INPUT" && !UNTYPED.has(active.type));
}

// Where the person is, carried to the next copy of this code (page/swap-place.js), which
// puts it back once its own editor takes input.
function keepPlace(inst, carry) {
  if (inst.view && !inst.view.isDestroyed && pageCode) carry.place = { ...pageCode.placeOf(inst.view), focused: inst.hadFocus ?? false };
}

function returnToPlace(inst) {
  const carry = inst.context?.carry;
  if (!carry?.place) return;
  const place = carry.place;
  carry.place = null;
  if (inst.view && !inst.view.isDestroyed) pageCode?.returnToPlace(inst.view, place);
}

// What the coordinator holds between the commit that enters edit and the one that
// leaves it: preparation is `ready`, the commit is `enable`, a refused exit is
// `quiesce` then `resume`, and the committed exit is `dispose`.
export function preparePageSession(context = null, options = {}) {
  holdAllSaves(SESSION_HOLD);
  const { inst, boot } = begin(options, { activate: false, context });
  inst.sessionHeld = true;
  const lease = sessionLease(inst, { held: true });
  // A code swap's copy the coordinator gave up on (the join's deadline; lib/app-versions.js
  // then opens the copy before it again at once) ends now rather than when its boot
  // settles: the page it took over goes back for that copy (closeEditor), its save hold
  // with it. Its boot finds itself stale
  // after that, and a late dispose finds no article to write.
  if (context?.reason === "code-changed") {
    context.signal?.addEventListener("abort", () => {
      releaseSessionHold(inst);
      endSession(inst);
      inst.article = null;
    }, { once: true });
  }
  // The facade reads a session as the boot that is staging it, so it settles at the
  // staging or at the blocked outcome, and never rejects.
  page.ready = boot.then(() => page.status);
  const ready = boot.then((result) => {
    if (!result?.deferred) {
      throw Object.assign(new Error("clayjs: the page session could not prepare"), { code: result?.reason ?? "load-failed" });
    }
    return undefined;
  });
  // A preparation the coordinator never holds, and never disposes either, must not
  // keep the page's saves closed: it gives its hold back as it fails, and a reader that
  // yielded the article takes it back before the failure reaches the coordinator.
  ready.catch(() => {
    releaseSessionHold(inst);
    try { context?.reader?.reclaimArticle?.(); } catch (error) { console.error("clayjs: the reader could not take the article back", error); }
  });
  return { ready, ...lease };
}

/**
 * The page as a mode participant: the editor the commit that enters edit opens, over
 * the page the host already stores, and the one the exit takes back. `prepare` stages
 * the article, the room and the editor without taking input or writing; the commit
 * enables the same session.
 */
export function pageParticipant(options = {}) {
  return {
    id: "clay:blockeditor",
    // After live (200) and upload (340): the page builds its stores over the admission
    // those two already opened.
    order: 400,
    prepare(context = {}) {
      // An adoption is the session this tab's edit boot started: the exit takes that one
      // back, and the entry starts none.
      if (context.initial === true) {
        if (!active) return { enable() {}, quiesce() {}, resume() {}, dispose() {} };
        return sessionLease(active, { held: false });
      }
      return preparePageSession(context, options);
    },
  };
}

// One participant per copy of this code, so the lifecycle and a code swap name the same
// session (lib/app-versions.js keeps it as the swap slot's session).
let participant = null;
export const modeParticipant = (options) => (participant ??= pageParticipant(options));

// clay.blockeditor stays the object the page got at boot. After a code swap
// (lib/runtime-swap.js) this key names the object of the copy that runs now, and an older
// copy's object answers for that one.
const CURRENT = Symbol.for("clay.blockeditor.current");
const newer = () => {
  const current = globalThis[CURRENT];
  return current && current !== page ? current : null;
};
let readyNow = null;

export const page = {
  get ready() {
    return newer() ? newer().ready : readyNow;
  },
  set ready(value) {
    readyNow = value;
  },
  install(options) {
    return newer() ? newer().install(options) : install(options);
  },
  get status() {
    return newer() ? newer().status : (active?.result ?? ended);
  },
  flush(options = {}) {
    if (newer()) return newer().flush(options);
    const inst = active;
    if (!inst || !inst.flush) return Promise.resolve({ ok: false, code: "disposed" });
    return inst.flush(options);
  },
  dispose() {
    return newer() ? newer().dispose() : dispose();
  },
  get view() {
    return newer() ? newer().view : (active?.view ?? null);
  },
  // The page's chosen-area AI, read by ai-edit at use time: null until the editor is up.
  get ai() {
    return newer() ? newer().ai : (active?.pageAi ?? null);
  },
  // The document's history, for the Claygoo menu: null until its editor is up.
  get history() {
    if (newer()) return newer().history;
    return active ? pageHistory(active) : null;
  },
  // The document's settings, for the panel that switches them.
  get settings() {
    return newer() ? newer().settings : (active?.settings ?? null);
  },
};

// A copy that a code swap imports (importedBySwap, above) waits for copy.start: two copies
// would each install, and each answer every accepted save and every other tab's draft.
let listening = null;

function listenAsCopy() {
  if (listening) return;
  listening = new AbortController();
  const { signal } = listening;
  // The page's accepted bytes are the only thing that clears what this tab owes the file,
  // and one observer per copy is enough: the hook API has no unsubscribe, so a binding
  // registers none of its own and the current session's binding answers each save.
  onSaveAccepted((html) => {
    if (signal.aborted) return;
    const binding = active?.binding;
    if (!binding?.filePending()) return;
    const state = pageCode?.acceptedPageState(html);
    if (state) binding.acceptFile(state);
  });
  if (!isDraftMode) return;
  // Another tab of this visitor's draft recorded its page: it joins this tab's in one Y
  // document, the same merge a represented page takes, and the next save records both.
  document.addEventListener("clay:drafts-blockeditor-external", (event) => {
    const { live, adopted } = event.detail || {};
    if (!live || typeof live !== "object") return;
    let merged = true;
    for (const [name, value] of Object.entries(live)) {
      const store = storeOf(name);
      if (!store) continue;
      try {
        const ok = name === "blockeditor" ? mergeRepresentedPage(store, value) : store.rebase(value, { source: "state" });
        if (ok === false) merged = false;
      } catch (error) {
        console.warn("clayjs: another tab's page could not join this one", error);
        merged = false;
      }
    }
    // The provider re-offers this tab's own edits on a timer; a hide before it fires would
    // capture the other tab's page alone. Reconcile now, so a capture holds both.
    if (merged) active?.binding?.provider?.settle?.();
    if (merged) adopted?.();
  }, { signal });
  if (!importedBySwap) document.dispatchEvent(new CustomEvent("clay:drafts-blockeditor-listening"));
}

/**
 * This copy of the Block editor's code. A code swap starts the copy it imported and
 * retires the one it replaces, or the reverse when the new copy fails.
 */
export const copy = {
  start() {
    listenAsCopy();
    const started = listening;
    // A copy retired before its code arrived (a swap that fell back) leaves saves alone.
    return pageCodeReady().then((pack) => {
      if (listening === started) pack.takeSaves();
    });
  },
  retire() {
    listening?.abort();
    listening = null;
  },
};

if (!importedBySwap) listenAsCopy();

// A live entry imports this module while the committed mode is still view: the install
// belongs to the explicit edit boot alone, and a managed session starts its own.
page.ready = !importedBySwap && startsAtImport() ? install() : null;

export default page;
