import { isDraftMode, isEditMode, isOwner } from "../core/is-edit-mode.js";
import { hasSaveToken } from "../core/host-attrs.js";
import { draftGate, draftSlot, draftStoreFailed, setDraftTransport, setDraftFlush, setDraftUnconfirmed } from "../core/draft-mode.js";
import { reloadAfterDiscard } from "../core/unsaved-warning.js";
import { createStore, adoptLegacy, draftPath, legacyKey, safeStorage, storageFailure } from "./visitor-drafts/store.js";
import { createUiMemory } from "./visitor-drafts/ui-memory.js";
import { rememberSource, downloadUrl } from "./visitor-drafts/source.js";
import { DOWNLOAD_URL, backToDraft, editOriginal, inertVisitorDrafts } from "./visitor-drafts/inert.js";

let store = null;
// This tab's side of the draft database, once it has opened. Without one, `localStorage`
// holds the record for this page load, as it did before the database.
let session = null;
let direct = true;
let database = false;
let opening = Promise.resolve();
// The database did not open and the full draft is only there: nothing is saved over it
// for the rest of this page load.
let refused = false;
let restoredDetail = null;
let downloadLink = DOWNLOAD_URL;
let source = null;
let ready = Promise.resolve();
let errorPromptPromise = null;
let showStorageError = () => Promise.resolve(null);

function clickHostDownload(href) {
  const a = document.createElement("a");
  a.setAttribute("clay", "no-save no-watch no-snapshot");
  a.setAttribute("data-hcp-link", "");
  a.href = href;
  a.style.setProperty("display", "none", "important");
  document.body.appendChild(a);
  a.click();
  a.remove();
}
// Settles once the draft is on the page. Already settled for a first visit and for a
// draft `localStorage` holds in full; the loader awaits it before the next plugin loads.
let restoring = Promise.resolve();
// The synchronous half of a save: false while something this tab changed is neither
// stored nor in its journal slot.
let keep = () => true;
// A promise while the page's last changes are not yet where the download page reads them,
// null once they are.
let settle = () => null;
// Past this deadline the download uses this page's current HTML.
const DOWNLOAD_WAIT_MS = 3000;

// The chip is a convenience: a failed import leaves the draft working without it.
function mountChip() {
  return import("./visitor-drafts/owner-chip.js")
    .then((m) => m.mountOwnerChip())
    .catch((error) => {
      console.warn("visitor-drafts: the owner chip did not load", error);
      return null;
    });
}

// Most visitors never see the intro (no template, a draft already kept, or dismissed),
// so it is fetched only for a page that has one; a failed import costs only the intro.
function mountIntroLate(options) {
  if (!options.template) return Promise.resolve(null);
  return import("./visitor-drafts/intro.js")
    .then((m) => m.mountIntro(options))
    .catch((error) => {
      console.warn("visitor-drafts: the intro did not load", error);
      return null;
    });
}

const slot = draftSlot();
const rulesTag = document.querySelector('script[data-rules-name~="api"]');

if (isDraftMode && slot && rulesTag) {
  const path = draftPath();
  const moved = adoptLegacy(slot, { path });
  const local = safeStorage();
  store = createStore({ path, fallback: moved === "failed" ? legacyKey(slot) : null });
  direct = !(typeof globalThis.indexedDB?.open === "function" && globalThis.IDBKeyRange);
  database = !direct;
  // The session loads beside the database open, off the path of a draft `localStorage` holds
  // in full. Until it is there a save still makes its operation and journals it.
  opening = direct ? Promise.resolve() : import("./visitor-drafts/session.js")
    .then((m) => m.openSession({ store, storage: local, reload: () => reloadAfterDiscard({ isCurrent: () => true, reload: () => window.location.reload() }) }))
    .then((opened) => { session = opened; }, () => { direct = true; });

  setDraftTransport((html, at = null) => {
    const recapture = !restoredDetail;
    return restoring.then(() => {
      if (refused) throw storageFailure(document, new Error("the draft database did not open"));
      if (recapture) [at, html] = [draftGate()?.token() ?? null, window.clay.getHTML()];
      if (direct) return void store.write(html);
      store.capture(html, { at });
      return opening.then(() => {
        if (session) return session.sync().then(() => {});
        store.write(html);
      });
    });
  });

  const memory = createUiMemory(store.key, local);
  source = rememberSource(memory);
  downloadLink = downloadUrl(source);

  function finish(result) {
    const bootClay = window.clay;
    restoredDetail = { restored: result.restored, hadDraft: result.hadDraft, parked: Boolean(result.parked), ...(result.partial && { partial: true }), ...(result.blocked && { blocked: true }) };
    document.dispatchEvent(new CustomEvent("clay:drafts-restored", { detail: restoredDetail }));
    const appName = document.querySelector('meta[name="application-name"]')?.content?.trim() || document.title.split(/:|\s\|\s/)[0].trim() || "This app";
    const template = document.querySelector("template[visitor-intro]");
    const ensureErrorPrompt = () => {
      errorPromptPromise ??= import("./visitor-drafts/prompt.js")
        .then((m) => m.mountPrompt({ memory, appName, link: downloadLink, settle: () => settle(), canDownloadCurrent: () => !refused && !restoredDetail.blocked }))
        .catch((error) => {
          errorPromptPromise = null;
          console.warn("visitor-drafts: the storage error card did not load", error);
          return null;
        });
      return errorPromptPromise;
    };
    showStorageError = () => ensureErrorPrompt().then((prompt) => { prompt?.showError(); return prompt; });
    document.addEventListener("clay:drafts-store-failed", () => { if (window.clay === bootClay) showStorageError(); });
    document.addEventListener("clay:drafts-saved", () => { if (window.clay === bootClay) errorPromptPromise?.then((prompt) => prompt?.clearError()); });
    const start = () => {
      const initialError = draftStoreFailed() ? showStorageError() : Promise.resolve(null);
      ready = Promise.all([
        initialError,
        mountIntroLate({
          memory,
          template,
          appName,
          hadDraft: result.hadDraft || store.kept(),
          downloadLink,
          onDownload: () => visitorDrafts.download(),
          hasDraft: () => store.kept() || store.changed(),
        }),
        isOwner ? mountChip() : Promise.resolve(null),
      ]).then(([prompt]) => prompt);
    };
    document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start, { once: true }) : start();
  }

  keep = () => {
    if (refused) return false;
    if (!restoredDetail) return true;
    if (direct) return store.flush();
    const safe = store.keep();
    session?.hide();
    return safe;
  };
  setDraftFlush(keep);
  setDraftUnconfirmed(() => !direct && store.unsafe());
  settle = () => {
    if (refused) return Promise.resolve(false);
    if (!restoredDetail) return restoring.then(() => settle());
    if (direct) {
      return store.flush() ? null : Promise.resolve(false);
    }
    const safe = store.keep();
    if (!store.pending()) return safe ? null : Promise.resolve(false);
    const committed = opening.then(() => session ? session.sync().then(() => true) : store.flush()).catch(() => false);
    let timer;
    return Promise.race([committed, new Promise((resolve) => { timer = setTimeout(() => resolve(false), DOWNLOAD_WAIT_MS); })])
      .finally(() => clearTimeout(timer));
  };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") keep(); });
  window.addEventListener("pagehide", keep);
  // A link marked clay-wait-drafts (the host's download and host actions) waits for this
  // page's last changes to reach the download page before it navigates, like the prompt's
  // Download button. A new tab or a modified click leaves this page open, so it does not wait.
  let leaving = false;
  document.addEventListener("click", async (event) => {
    // composedPath reaches into open shadow roots such as Hyperclay's trial bar.
    const link = event.composedPath().find((node) => node instanceof Element && node.matches("a[clay-wait-drafts][href]"));
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target && link.target !== "_self") return;
    if (leaving) { event.preventDefault(); return; }
    const waiting = settle();
    if (!waiting) return;
    event.preventDefault();
    leaving = true;
    let timer;
    await Promise.race([waiting, new Promise((resolve) => { timer = setTimeout(resolve, DOWNLOAD_WAIT_MS); })]);
    clearTimeout(timer);
    leaving = false;
    window.location.assign(link.href);
  }, true);

  // Another tab's save reaches a page on the database through its session. With
  // `localStorage` as the record it arrives as that key's storage event, once the page
  // editor listens (an event before that is missed), and when the tab comes back from the
  // page cache.
  const takeOtherTab = () => {
    if (!direct || refused || !restoredDetail) return;
    // Read before adopting: adopting reads the record as this tab's own.
    const unit = store.externalUnit();
    // A page another tab wrote goes to the page editor, which merges it into its own.
    if (unit) document.dispatchEvent(new CustomEvent("clay:drafts-blockeditor-external", { detail: { live: unit.live, adopted: () => store.adoptedUnit(unit) } }));
    store.adoptExternal();
  };
  window.addEventListener("storage", (event) => { if (event.key === store.key) takeOtherTab(); });
  document.addEventListener("clay:drafts-blockeditor-listening", takeOtherTab);
  window.addEventListener("pageshow", (event) => { if (event.persisted) takeOtherTab(); });

  const held = store.held();
  const head = held?.v === 2 && held.idb === true;
  const hasJournal = !direct && store.hasRegions() && store.journalSlots().length > 0;
  const foreignReset = !direct && held?.v === 1 && held.w === undefined && store.generation() !== "";
  if (head || hasJournal || foreignReset || (!direct && held?.w && held.w.reset !== store.generation())) {
    // The full draft is only in the database, an unsettled journal slot is waiting to commit,
    // or this copy is from before the last Start over: the page waits for the database's record,
    // and plugins that read the document wait with the page.
    restoring = opening.then(() => session?.first).then((result) => {
      if (result) {
        const applied = store.restore(result.record && { raw: JSON.stringify(result.record), record: result.record, regionsHtml: result.regionsHtml });
        return finish(result.partial ? { ...applied, partial: true } : applied);
      }
      throw new Error("the draft database did not open");
    }).catch((error) => {
      if (!head) {
        if (!foreignReset) { try { local?.removeItem(store.key); } catch {} }
        return finish(store.restore());
      }
      refused = true;
      storageFailure(document, error);
      finish({ restored: false, hadDraft: true, blocked: true });
    });
  } else {
    finish(store.restore());
    // The database did not open: `localStorage` is the record for this page load, and what
    // this tab journaled while it waited is saved there.
    opening.then(() => {
      if (session) return;
      // `localStorage` holds no region, so the journal stays for a load where the database opens.
      if (store.hasRegions() && store.pending()) return void storageFailure(document, new Error("the draft database did not open"));
      store.release();
      store.flush();
    });
  }
} else if (!slot || !rulesTag) {
  const missing = [];
  if (!slot) missing.push('a visitor-drafts="<slot>" attribute on <html>');
  if (!rulesTag) missing.push('a <script data-rules-name~="api"> rules tag');
  console.warn(`visitor-drafts: this page keeps no draft (missing ${missing.join(" and ")})`);
} else if (isOwner && isEditMode && !hasSaveToken()) {
  ready = mountChip();
}

export { ready, restoring };

export const visitorDrafts = store ? {
  active: true,
  slot: store.slot,
  key: store.key,
  hasDraft: () => store.kept(),
  restored: () => restoredDetail,
  saveNow() {
    if (refused || !restoredDetail) return false;
    if (direct) return store.writeLive();
    try { store.captureNow(); } catch { return false; }
    session?.sync().catch(() => {});
    return !store.unsafe();
  },
  reset() {
    if (!database) {
      store.clear();
      window.location.reload();
      return true;
    }
    // The generation ends in the database before the page loads again.
    opening.then(() => {
      if (session) return session.startOver();
      if (direct && !refused) return store.clear();
      throw new Error("the draft database did not open");
    }).then(() => window.location.reload(), (error) => storageFailure(document, error));
    return true;
  },
  onRestore(fn) {
    if (restoredDetail) {
      fn(restoredDetail);
      return true;
    }
    document.addEventListener("clay:drafts-restored", (event) => fn(event.detail), { once: true });
    return false;
  },
  editOriginal,
  backToDraft,
  downloadUrl: () => downloadLink,
  download: () => ready.then(async () => {
    const canDownload = !refused && !restoredDetail?.blocked;
    if (!canDownload) {
      if (errorPromptPromise) {
        const prompt = await errorPromptPromise;
        return prompt?.download(false);
      }
      clickHostDownload(downloadLink);
      return;
    }
    const saved = await settle();
    const rescue = saved === false || draftStoreFailed();
    if (!rescue) {
      clickHostDownload(downloadLink);
      return;
    }
    const prompt = await showStorageError();
    return prompt?.download(true);
  }),
  source,
} : inertVisitorDrafts();

// Internal to the visitor menu; owner saving and the public visitorDrafts API stay separate.
export async function recoveryDrafts() {
  await restoring;
  await opening;
  if (!store || !session || refused) return null;
  const { createRecovery } = await import("./visitor-drafts/recovery.js");
  return createRecovery({ store, session });
}
