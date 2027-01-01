// Browser-backed demo mode: the page saves into the visitor's localStorage
// instead of a server, and restores itself on the next load. Setup:
//
//   <html autosave demo-key="my-page-v1">          <!-- both attributes optional -->
//   <script>window.clayEditMode = true;</script>   <!-- before the clay.js tag -->
//   <script src="https://clayjs.com/v1/clay.js?plugins=demo"></script>
//
// The fetch shim answers POST /_/save the way a clayjs server would, so the
// whole real pipeline (savestatus, events, autosave, ⌘S) runs unchanged. The
// stored body comes from the clay:snapshot-ready clone (pre-strip, the same
// source live-sync morphs from), not the POSTed payload: the payload has
// richclay's runtime state stripped, and morphing toward it would disable the
// live editors. richclay chrome and squire artifacts are dropped from storage
// because richclay recreates them. The shim answers after a short delay:
// localStorage is instant, and the saving state only shows past save.js's
// 500ms debounce, so an instant answer would keep it invisible.
//
// A demo on the web never shows the leave-page warning: nothing it saves is worth a
// prompt, so an unsaved demo edit never blocks a click away. A file opened from disk is
// somebody's own, so leaving it stores what a save has not stored yet, and the warning
// comes when that cannot be done or when the page saves only by hand.
//
// The storage key includes <html demo-key> (fallback: the page's pathname).
// Bump the attribute whenever the page's authored content changes, or
// returning visitors' old saved bodies morph over the new page.
//
// ClayJS adds this plugin by itself on a page opened from disk (file://), so a
// plain HTML file keeps its edits in this browser until Hyperclay Desktop or another host
// opens it. On such a page the file can also change under the browser's copy (an
// agent rewrites it): a copy made before the file changed on disk is moved aside
// (EARLIER_KEY) instead of covering the new file.

import { morph } from "../vendor/hyper-morph.vendor.js";
import { STRIP_FROM_SAVE } from "../lib/region-policy.js";
import { isEditMode } from "../core/is-edit-mode.js";
import { ownedBytes } from "../lib/owned-regions.js";
import { documentName, downloadHtml } from "../core/download.js";
import { onlyStarting, startFromKeptCopy } from "../core/save.js";
import { captureForSave } from "../core/snapshot.js";
import { bytesUnsaved } from "../core/unsaved-warning.js";
import { autosaveActive } from "../lib/autosave-state.js";
import { packed, packedIn, spliced } from "../pack/form.js";

const KEY = "clay:demo:" +
  (document.documentElement.getAttribute("demo-key") || window.location.pathname);
const LATENCY_MS = 800;
// A file opened from disk can change under its browser copy (an agent rewrites it). The copy
// remembers the file's lastModified it was made against; a file that changed since wins, and
// the browser copy moves aside for the person to download. A browser that reports the load
// time instead of the file's time gives no usable answer, so the copy always records the
// time but a load whose time is its own load time never moves a copy aside (a file an agent
// wrote seconds before it opened lands there too, and has no older copy to cover it).
const fromDisk = window.location.protocol === "file:";
const BASE_KEY = KEY + ":base";
const EARLIER_KEY = KEY + ":earlier";
const fileTime = Date.parse(document.lastModified);
const fileTimeKnown = fromDisk && Number.isFinite(fileTime) &&
  Math.abs(fileTime - (performance.timeOrigin || Date.now())) > 2000;
let movedAside = false;
let site = null;
let otherPagesChanged = false;
let leaves = 0;
// What the demo's fake server must not persist. The region half comes from
// region-policy's STRIP_FROM_SAVE rather than being re-listed here: this used to
// name "[save-remove]" alone and so missed the canonical clay="no-save" spelling,
// which meant the demo saved the very regions no-save promises it never will. The
// rest is editor chrome the real save lane strips by other means.
const CHROME_SELECTOR = [
  STRIP_FROM_SAVE,
  "[data-richclay-toolbar]",
  "[data-richclay-menu]",
  "[data-richclay-dialog]",
  "[data-richclay-live]",
  "[data-richclay-float]",
  "#squire-selection-start",
  "#squire-selection-end",
  ".squire-image-resize-container",
].join(",");

// A downloaded page has its photos and ClayJS in it (pack/form.js), several megabytes that a save would store once more, and
// a browser gives every file on this disk about five together. What the file itself holds is stored as its address with no
// bytes, and gets them back from the file.
const inFile = new Map();
const asFiled = fromDisk ? document.documentElement.outerHTML : "";
for (const { start, end, from } of packedIn(asFiled)) if (!inFile.has(from)) inFile.set(from, asFiled.slice(start, end));

function withoutFiles(html) {
  if (!inFile.size) return html;
  return spliced(html, packedIn(html)
    .filter(({ start, end, from }) => inFile.get(from) === html.slice(start, end))
    .map(({ start, end, type, from }) => ({ start, end, put: packed({ type, from, base64: "" }) })));
}

function withFiles(html) {
  return spliced(html, packedIn(html)
    .filter(({ end, dataStart }) => dataStart === end)
    .map(({ start, end, from }) => ({ start, end, put: inFile.get(from) ?? from })));
}

let failNextSave = false;
let snapshotBody = null;
let snapshotLive = null;
let storedLast = null;
let startingOver = false;
const snapshotNow = () => JSON.stringify([snapshotBody, snapshotLive]);

// A live store's tag in the head (a Block editor page keeps its whole page there) is page
// content the body alone does not hold. Each one is stored by its merge name or id.
const LIVE_KEY = KEY + ":live";
const EARLIER_LIVE_KEY = KEY + ":earlier:live";
const HEAD_LIVE = 'head script[clay~="live"]';
const liveName = (tag) => tag.getAttribute("merge") || tag.id || null;

function headLive(root) {
  const out = {};
  for (const tag of root.querySelectorAll(HEAD_LIVE)) {
    const name = liveName(tag);
    if (name) out[name] = withoutFiles(tag.textContent);
  }
  return Object.keys(out).length ? out : null;
}

function putHeadLive(stored) {
  let live = null;
  try { live = JSON.parse(stored); } catch { return; }
  if (!live || typeof live !== "object") return;
  for (const tag of document.querySelectorAll(HEAD_LIVE)) {
    const name = liveName(tag);
    if (name && typeof live[name] === "string") tag.textContent = withFiles(live[name]);
  }
}

document.addEventListener("clay:snapshot-ready", (event) => {
  snapshotBody = ownedBytes(event.detail.documentElement.querySelector("body")?.outerHTML || "") || null;
  snapshotLive = headLive(event.detail.documentElement);
});

// False when the browser has no room for it, or gives none.
function store(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll(CHROME_SELECTOR).forEach((node) => node.remove());
  let before = [];
  try {
    before = [KEY, LIVE_KEY].map((key) => [key, localStorage.getItem(key)]);
    localStorage.setItem(KEY, withoutFiles(doc.body.outerHTML));
    if (snapshotLive) localStorage.setItem(LIVE_KEY, JSON.stringify(snapshotLive));
    else localStorage.removeItem(LIVE_KEY);
    if (fromDisk) localStorage.setItem(BASE_KEY, document.lastModified);
    storedLast = snapshotNow();
    return true;
  } catch {
    // Half of a save is a page that does not fit itself, so the copy from before stays whole.
    try {
      for (const [key, value] of before) {
        if (value === null) localStorage.removeItem(key);
        else if (localStorage.getItem(key) !== value) localStorage.setItem(key, value);
      }
    } catch {}
    return false;
  }
}

// A save comes seconds after the last change, and every link between the pages of an app is a way to leave before that.
function losesOnLeave() {
  if (!fromDisk || startingOver || onlyStarting() || !bytesUnsaved()) return false;
  if (!autosaveActive()) return true;
  let html;
  try { html = captureForSave(); } catch { return true; }
  // Stored by this tab already: another tab of the file can have stored newer work since.
  if (snapshotNow() === storedLast) return false;
  if (!snapshotBody || !store(snapshotBody)) return true;
  site?.leave(html);
  leaves += 1;
  return false;
}

if (fromDisk) {
  window.addEventListener("pagehide", losesOnLeave);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") losesOnLeave(); });
}

function postedHtml(raw) {
  return typeof raw === "string" ? raw : "";
}

const realFetch = window.fetch.bind(window);

function isSaveUrl(input) {
  const target = typeof input === "string" ? input : (input && input.url) || "";
  try {
    const path = new URL(target, window.location.href).pathname;
    return path === "/_/save" || path.startsWith("/_/save/");
  } catch {
    return false;
  }
}

window.fetch = (url, options = {}) => {
  const method = (options.method || (url && url.method) || "GET").toUpperCase();
  if (method !== "POST" || !isSaveUrl(url)) {
    return realFetch(url, options);
  }
  const leavesBefore = leaves;
  return new Promise((resolve) => {
    setTimeout(() => {
      if (failNextSave) {
        failNextSave = false;
        resolve(new Response(JSON.stringify({ msg: "Server not responding", msgType: "error" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        }));
        return;
      }
      const html = postedHtml(options.body);
      if (!store(snapshotBody || html)) {
        resolve(new Response(JSON.stringify({ msg: "Couldn't save in this browser (storage is full or blocked)", msgType: "error" }), {
          status: 507,
          headers: { "Content-Type": "application/json" },
        }));
        return;
      }
      // Leaving the page has stored newer values than this save was sent with.
      const siteData = leaves === leavesBefore ? site?.save(html) : null;
      resolve(new Response(JSON.stringify({ msg: "Saved in your browser", msgType: "success", ...(siteData ? { siteData } : {}) }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }));
    }, LATENCY_MS);
  });
};

// Only a page that names shared values asks for this code, and its folder says whether it is one of an app's pages.
const namesShared = () => /\bsite\b/.test(document.querySelector('script[data-rules-name~="api"]')?.textContent ?? "");

async function restore() {
  const opening = fromDisk && namesShared()
    ? import("./demo-site.js").then(({ openSite }) => openSite({ html: withoutFiles(asFiled), withoutFiles, withFiles })).catch(() => null)
    : null;
  const own = await restoreOwn();
  site = await opening;
  otherPagesChanged = site?.put() === true;
  if (own || otherPagesChanged) startFromKeptCopy();
}

// True when this browser had a copy of the page and the page shows it.
async function restoreOwn() {
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { return false; }
  if (!saved) return false;
  if (fileTimeKnown) {
    let base = null;
    try { base = localStorage.getItem(BASE_KEY); } catch {}
    if (base && base !== document.lastModified) {
      try {
        localStorage.setItem(EARLIER_KEY, saved);
        const live = localStorage.getItem(LIVE_KEY);
        if (live) localStorage.setItem(EARLIER_LIVE_KEY, live);
        else localStorage.removeItem(EARLIER_LIVE_KEY);
        localStorage.removeItem(KEY);
        localStorage.removeItem(LIVE_KEY);
        localStorage.removeItem(BASE_KEY);
      } catch {}
      movedAside = true;
      console.info("clayjs: this file changed on disk since it was edited in this browser, so the file is shown; the browser's copy is kept to download.");
      return false;
    }
  }
  try {
    const live = localStorage.getItem(LIVE_KEY);
    if (live) putHeadLive(live);
  } catch {}
  const doc = new DOMParser().parseFromString(withFiles(saved), "text/html");

  // The body was stored from an edit-mode page, so every [editable] in it carries
  // the contenteditable richclay adds at runtime. Morphing that into a view-mode
  // load would hand a visitor a fully editable document. Drop the runtime
  // attribute, never the element: [contenteditable] cannot join CHROME_SELECTOR,
  // whose matches are removed outright, and doing that deletes real content.
  if (!isEditMode) {
    for (const el of doc.querySelectorAll(":is([editable], [clay-editable])[contenteditable]")) {
      el.removeAttribute("contenteditable");
    }
  }

  await morph(document.body, doc.body, {
    morphStyle: "outerHTML",
    ignoreActiveValue: true,
    scripts: { handle: true, matchMode: "smart" },
  });
  return true;
}

export const ready = restore();

export const demo = {
  key: KEY,
  fromDisk,
  losesOnLeave,
  failNext() { failNextSave = true; },
  reset() {
    startingOver = true;
    localStorage.removeItem(KEY);
    localStorage.removeItem(LIVE_KEY);
    site?.forget();
    window.location.reload();
  },
  // True when this load moved an older browser copy aside because the file changed on disk.
  movedAside() { return movedAside; },
  hasEdits() {
    try { return otherPagesChanged || localStorage.getItem(KEY) !== null; } catch { return false; }
  },
  hasEarlier() {
    try { return Boolean(localStorage.getItem(EARLIER_KEY)); } catch { return false; }
  },
  // The page as it is now, with the browser's older body in place of this one.
  async downloadEarlier() {
    let body = null;
    try { body = localStorage.getItem(EARLIER_KEY); } catch {}
    if (!body) return false;
    const current = typeof window.clay?.getHTML === "function" ? window.clay.getHTML({ purpose: "export" }) : document.documentElement.outerHTML;
    const doc = new DOMParser().parseFromString(typeof current === "string" ? current : "", "text/html");
    const old = new DOMParser().parseFromString(withFiles(body), "text/html");
    doc.body.replaceWith(doc.importNode(old.body, true));
    let live = null;
    try { live = JSON.parse(localStorage.getItem(EARLIER_LIVE_KEY) || "null"); } catch {}
    if (live && typeof live === "object") {
      for (const tag of doc.querySelectorAll(HEAD_LIVE)) {
        const name = liveName(tag);
        if (name && typeof live[name] === "string") tag.textContent = withFiles(live[name]);
      }
    }
    return downloadHtml({ html: "<!DOCTYPE html>\n" + doc.documentElement.outerHTML, name: documentName() + "-earlier.html" });
  },
};
