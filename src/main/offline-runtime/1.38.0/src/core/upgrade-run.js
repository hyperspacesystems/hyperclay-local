import { replace as replaceDocument } from "./save-replace.js";
import { lastSeenEtag, seedEtag } from "./etag.js";
import { claimDocumentOperation, releaseDocumentOperation } from "./save-core.js";
import { isNewerVersion } from "./version.js";
import { isPageName } from "../lib/page-name.js";
import { upgrade, readMeta } from "../vendor/hyper-html-api-upgrade.vendor.js";

const RAW_TEXT = new Set(["script", "style", "textarea", "title", "xmp", "iframe", "noembed", "noframes", "noscript", "plaintext"]);
const TAG_NAME = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/y;
const TAG_ATTR = /\s+([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>][^\s>]*)))?/y;
const TAG_CLOSE = /\s*(\/?)>/y;
const CODEC_RULE = /^(.*?)@codec\(([^)]+)\)$/;

function parseSimpleSelector(selector) {
  if (typeof selector !== "string") return null;
  let rest = selector.trim();
  if (!rest || /[\s>+~,]/.test(rest)) return null;
  let tag = null;
  const attrs = [];
  const tagMatch = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(rest);
  if (tagMatch) { tag = tagMatch[1].toLowerCase(); rest = rest.slice(tagMatch[0].length); }
  while (rest.length > 0) {
    const idMatch = /^#([^\s.#\[]+)/.exec(rest);
    if (idMatch) { attrs.push({ attr: "id", value: idMatch[1] }); rest = rest.slice(idMatch[0].length); continue; }
    const attrMatch = /^\[([^\s=\]]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/.exec(rest);
    if (attrMatch) { attrs.push({ attr: attrMatch[1].toLowerCase(), value: attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? null }); rest = rest.slice(attrMatch[0].length); continue; }
    return null;
  }
  return tag || attrs.length > 0 ? { tag, attrs } : null;
}

function tagAt(html, at) {
  TAG_NAME.lastIndex = at;
  const name = TAG_NAME.exec(html);
  if (!name) return null;
  const attrs = new Map();
  let i = TAG_NAME.lastIndex;
  for (;;) {
    TAG_ATTR.lastIndex = i;
    const attr = TAG_ATTR.exec(html);
    if (!attr) break;
    attrs.set(attr[1].toLowerCase(), attr[2] ?? attr[3] ?? attr[4] ?? "");
    i = TAG_ATTR.lastIndex;
  }
  TAG_CLOSE.lastIndex = i;
  const close = TAG_CLOSE.exec(html);
  if (!close) return null;
  return { closing: name[1] === "/", selfClosing: close[1] === "/", name: name[2].toLowerCase(), attrs, start: at, end: TAG_CLOSE.lastIndex };
}

function walkRaw(html, from, onTag) {
  let i = from;
  let template = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) return;
    if (html.startsWith("<!--", lt)) {
      if (html[lt + 4] === ">") { i = lt + 5; continue; }
      if (html.startsWith("->", lt + 4)) { i = lt + 6; continue; }
      const end = html.indexOf("-->", lt + 4);
      if (end < 0) return;
      i = end + 3;
      continue;
    }
    if (html[lt + 1] === "!" || html[lt + 1] === "?") {
      const end = html.indexOf(">", lt);
      if (end < 0) return;
      i = end + 1;
      continue;
    }
    const tag = tagAt(html, lt);
    if (!tag) { i = lt + 1; continue; }
    if (tag.name === "template" && !tag.selfClosing) template = Math.max(0, template + (tag.closing ? -1 : 1));
    else if (template === 0 && onTag(tag, lt) === false) return;
    i = tag.end;
    if (!tag.closing && !tag.selfClosing && RAW_TEXT.has(tag.name)) {
      const closeRe = new RegExp(`</${tag.name}(?=[\\s/>])`, "gi");
      closeRe.lastIndex = i;
      const found = closeRe.exec(html);
      if (!found) return;
      i = found.index;
    }
  }
}

function findRawRegion(html, selector) {
  if (typeof html !== "string") return null;
  const want = parseSimpleSelector(selector);
  if (!want) return null;
  let open = null;
  walkRaw(html, 0, (tag) => {
    if (tag.closing) return true;
    if (want.tag && tag.name !== want.tag) return true;
    for (const clause of want.attrs) {
      if (!tag.attrs.has(clause.attr)) return true;
      if (clause.value !== null && tag.attrs.get(clause.attr) !== clause.value) return true;
    }
    open = tag;
    return false;
  });
  if (!open) return null;
  if (open.selfClosing) return { start: open.end, end: open.end, inner: "" };
  let depth = 1;
  let end = -1;
  walkRaw(html, open.end, (tag, at) => {
    if (tag.name !== open.name) return true;
    if (tag.closing) { depth -= 1; if (depth === 0) { end = at; return false; } }
    else if (!tag.selfClosing) depth += 1;
    return true;
  });
  return end < 0 ? null : { start: open.end, end, inner: html.slice(open.end, end) };
}

const rawRegionInner = (html, selector) => findRawRegion(html, selector)?.inner ?? null;
const spliceRawRegion = (html, selector, inner) => {
  const found = findRawRegion(html, selector);
  return found ? html.slice(0, found.start) + inner + html.slice(found.end) : null;
};

function codecRulesIn(doc) {
  const tag = doc?.querySelector?.('script[data-rules-name~="api"]');
  if (!tag || String(tag.getAttribute("data-rules-version") || "1").trim() !== "2") return {};
  let parsed;
  try { parsed = JSON.parse(tag.textContent || ""); } catch { return {}; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const out = {};
  for (const [key, rule] of Object.entries(parsed)) {
    if (typeof rule !== "string") continue;
    const m = CODEC_RULE.exec(rule.trim());
    if (m && m[1].trim() && m[2].trim()) out[key] = { selector: m[1].trim(), codec: m[2].trim() };
  }
  return out;
}

const MANIFEST_FAILED = "The new version could not be downloaded. Nothing was changed.";
const SAVE_FAILED = "The upgrade could not be saved. Nothing was changed.";
const CONFLICT = "This document changed somewhere else. Reload and try again.";
const BUSY = "Something else is changing this document. Nothing was changed.";
const UNDECLARED = "This document does not say which parts are its data, so it cannot be upgraded safely. Nothing was changed.";
const PAGE_LOST = "The new version has no place for this page's content. Nothing was changed.";

async function digestOf(bytes) {
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function fetchOrNull(fetchFn, url) {
  try {
    const res = await fetchFn(url, { credentials: "omit" });
    if (!res || !res.ok) return null;
    return res;
  } catch {
    return null;
  }
}

function manifestUrl(update, doc, loc) {
  if (update && typeof update.latestUrl === "string" && update.latestUrl) return update.latestUrl;
  const source = readMeta(doc, "hyper-source");
  if (!source) return null;
  try {
    const url = new URL(source, loc ? loc.href : undefined);
    url.pathname = url.pathname.replace(/\.html$/, ".json");
    return url.href;
  } catch {
    return null;
  }
}

function templateOf(doc) {
  const value = readMeta(doc, "clay-template");
  if (!value) return null;
  const [id, variant] = value.split(/\s+/);
  return id && variant ? { id, variant } : null;
}

function leavesOf(value, path = "", out = []) {
  if (Array.isArray(value)) {
    value.forEach((item, i) => leavesOf(item, `${path}[${i}]`, out));
    return out;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) leavesOf(item, path ? `${path}.${key}` : key, out);
    return out;
  }
  if (value !== null && value !== undefined) out.push({ path, value });
  return out;
}

const anyRow = (path) => path.replace(/\[\d+\]/g, "[]");

// Where a value is after a declared rename, in the same row.
function renamedPath(path, renames) {
  const to = renames[anyRow(path)];
  if (typeof to !== "string") return null;
  const rows = path.match(/\[\d+\]/g) || [];
  return to.replace(/\[\]/g, () => rows.shift() ?? "[0]");
}

// A value is kept when it is in the row it was in. A release may put rows in another order, so a row that moved
// counts when all of it moved together: two values that only changed places are lost.
export function lostValues(before, after, renames = {}) {
  const now = new Map(leavesOf(after).map(({ path, value }) => [path, String(value)]));
  const holds = ({ path, value }, place = (name) => name) =>
    [path, renamedPath(path, renames)].some((name) => name !== null && now.get(place(name)) === String(value));

  const rows = new Map();
  for (const leaf of leavesOf(before)) {
    const row = /^[^[]*\[\d+\]/.exec(leaf.path)?.[0] ?? leaf.path;
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(leaf);
  }
  const sizes = new Map();
  for (const path of now.keys()) {
    const [, list, i] = /^([^[]*)\[(\d+)\]/.exec(path) ?? [];
    if (list !== undefined) sizes.set(list, Math.max(sizes.get(list) ?? 0, Number(i) + 1));
  }

  const taken = new Set();
  const spot = (row, leaves) => {
    const list = row.replace(/\[\d+\]$/, "");
    const target = renamedPath(leaves[0].path, renames)?.split("[")[0] ?? list;
    for (let i = 0; i < Math.max(sizes.get(list) ?? 0, sizes.get(target) ?? 0); i += 1) {
      if (taken.has(`${target}[${i}]`)) continue;
      if (leaves.every((leaf) => holds(leaf, (name) => name.replace(/\[\d+\]/, `[${i}]`)))) return `${target}[${i}]`;
    }
    return null;
  };

  const lost = [];
  const moved = [];
  for (const [row, leaves] of rows) {
    const missing = leaves.filter((leaf) => !holds(leaf));
    if (!missing.length) taken.add(row.replace(/^[^[]*/, renamedPath(leaves[0].path, renames)?.split("[")[0] ?? row.split("[")[0]));
    else if (row.endsWith("]")) moved.push([row, leaves, missing]);
    else lost.push(...missing);
  }
  for (const [row, leaves, missing] of moved) {
    const found = spot(row, leaves);
    if (found) taken.add(found);
    else lost.push(...missing);
  }
  return lost.map(({ path, value }) => ({ path: anyRow(path), value }));
}

async function evaluateTransform(code) {
  const blob = new Blob([code], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  try {
    return await new Function("url", "return import(url)")(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function declaredRenames(htmlText) {
  const sourceDoc = new DOMParser().parseFromString(htmlText, "text/html");
  const tag = sourceDoc.querySelector('script[type="text/hyper-upgrade"]');
  if (!tag) return {};
  const mod = await evaluateTransform(tag.textContent || "");
  return mod && mod.renames && typeof mod.renames === "object" ? mod.renames : {};
}

// The page editor's content is its article and the live stores beside it, not values a
// rules tag can name: the upgrade carries them whole into the new version's article.
const PAGE_STORE = 'script[clay~="live"][merge]';

function carryPage(doc, afterDoc, article) {
  const target = afterDoc.querySelector("article[data-blockeditor]");
  if (!target) return null;
  target.replaceWith(afterDoc.importNode(article, true));
  for (const store of doc.querySelectorAll(PAGE_STORE)) {
    const name = store.getAttribute("merge");
    if (name !== "blockeditor" && !name.startsWith("blockeditor.")) continue;
    const copy = afterDoc.importNode(store, true);
    const existing = [...afterDoc.querySelectorAll(PAGE_STORE)].find((el) => el.getAttribute("merge") === name);
    if (existing) existing.replaceWith(copy);
    else afterDoc.querySelector("article[data-blockeditor]").after(copy);
  }
  const doctype = afterDoc.doctype ? `<!DOCTYPE ${afterDoc.doctype.name}>\n` : "";
  return doctype + afterDoc.documentElement.outerHTML;
}

export async function prepare(update, {
  doc = document,
  sourceHtml = null,
  loc = location,
  fetchFn = (url, init) => fetch(url, init),
} = {}) {
  const clay = (typeof window !== "undefined" && window.clay) || {};
  if (clay.isDraftMode) return { ok: false, code: "draft" };
  if (!update || typeof update.version !== "string") return { ok: false, code: "unavailable", message: MANIFEST_FAILED };

  const latestUrl = manifestUrl(update, doc, loc);
  if (!latestUrl) return { ok: false, code: "unavailable", message: MANIFEST_FAILED };

  const manifestRes = await fetchOrNull(fetchFn, latestUrl);
  if (!manifestRes) return { ok: false, code: "unavailable", message: MANIFEST_FAILED };
  let latest;
  try {
    latest = await manifestRes.json();
  } catch {
    return { ok: false, code: "unavailable", message: MANIFEST_FAILED };
  }
  if (!latest || typeof latest !== "object") return { ok: false, code: "unavailable", message: MANIFEST_FAILED };

  const template = templateOf(doc);
  if (!template || latest.id !== template.id || latest.variant !== template.variant) {
    return { ok: false, code: "template", message: "This upgrade is for a different document." };
  }
  const fromVersion = readMeta(doc, "hyper-version");
  if (!fromVersion || typeof latest.version !== "string" || !isNewerVersion(latest.version, fromVersion)) {
    return { ok: false, code: "not-newer", message: "There is no newer version to install." };
  }
  if (typeof latest.html !== "string" || !latest.html) return { ok: false, code: "unavailable", message: MANIFEST_FAILED };

  let htmlUrl;
  try {
    htmlUrl = new URL(latest.html, latestUrl).href;
  } catch {
    return { ok: false, code: "unavailable", message: MANIFEST_FAILED };
  }
  if (!/^https:\/\/hyperclay\.com\/templates\//.test(htmlUrl)) {
    return { ok: false, code: "source", message: "This upgrade is not from the template host." };
  }

  const htmlRes = await fetchOrNull(fetchFn, htmlUrl);
  if (!htmlRes) return { ok: false, code: "unavailable", message: MANIFEST_FAILED };
  let htmlText;
  try {
    htmlText = await htmlRes.text();
  } catch {
    return { ok: false, code: "unavailable", message: MANIFEST_FAILED };
  }
  const digest = await digestOf(new TextEncoder().encode(htmlText));
  if (!digest || digest !== String(latest.sha256 || "").toLowerCase()) {
    return { ok: false, code: "unavailable", message: MANIFEST_FAILED };
  }

  let result;
  let renames;
  try {
    renames = await declaredRenames(htmlText);
    result = await upgrade.run({
      sourceUrl: htmlUrl,
      doc,
      loc,
      fromVersion,
      fetchFn: async () => ({ ok: true, status: 200, text: async () => htmlText }),
    });
  } catch (err) {
    return { ok: false, code: "transform", message: err && err.message ? err.message : MANIFEST_FAILED };
  }
  const afterDoc = new DOMParser().parseFromString(result.html, "text/html");
  const before = upgrade.extractAll(doc).dataByName;
  const article = doc.querySelector("article[data-blockeditor]");
  if (!article && !Object.keys(before || {}).length) {
    return { ok: false, code: "undeclared", message: UNDECLARED };
  }
  let html = result.html;
  if (article) {
    const carried = carryPage(doc, afterDoc, article);
    if (!carried) return { ok: false, code: "lost", lost: [], discarded: 0, message: PAGE_LOST };
    html = carried;
  }
  // Preserve canonical `@codec(...)` region bytes (e.g. bare `<table grid>`, literal `\u00a0`)
  // verbatim from `sourceHtml`, bypassing `DOMParser` + `.outerHTML` serialization.
  if (typeof sourceHtml === "string") {
    const codecRules = codecRulesIn(doc);
    for (const def of Object.values(codecRules)) {
      const inner = rawRegionInner(sourceHtml, def.selector);
      if (inner === null) continue;
      const spliced = spliceRawRegion(html, def.selector, inner);
      if (spliced !== null) html = spliced;
    }
  }
  const after = upgrade.extractAll(afterDoc).dataByName;
  const lost = lostValues(before, after, renames);
  const discarded = result.summary && result.summary.totals ? result.summary.totals.discarded || 0 : 0;
  if (lost.length || discarded > 0) {
    return { ok: false, code: "lost", lost, discarded, message: lossMessage(lost, discarded) };
  }
  return { ok: true, html, version: result.toVersion || latest.version };
}

function lossMessage(lost, discarded) {
  const names = lost.slice(0, 5).map(({ path }) => path);
  const more = lost.length > names.length ? ` and ${lost.length - names.length} more` : "";
  if (names.length) return `This upgrade would lose data: ${names.join(", ")}${more}. Nothing was changed.`;
  return `This upgrade would lose ${discarded} value${discarded === 1 ? "" : "s"}. Nothing was changed.`;
}

function flushFailure(err) {
  const state = err && err.state;
  if (state === "conflict") return { ok: false, code: "conflict", message: CONFLICT };
  const reason = err && err.message ? err.message : "The document could not be saved.";
  return { ok: false, code: "flush", state: state || "failed", message: reason };
}

export async function apply(update, {
  doc = document,
  loc = location,
  fetchFn = (url, init) => fetch(url, init),
  clay = typeof window !== "undefined" ? window.clay : null,
  reload = () => window.location.reload(),
  replace = null,
  etag,
} = {}) {
  const pageClay = clay || {};
  if (pageClay.isDraftMode) return { ok: false, code: "draft" };

  // An upgrade flushes this generation and then replaces it with another, so it speaks
  // for the whole document while it runs: a mode switch cannot start its barrier in the
  // middle of one, and two upgrades cannot interleave their flushes and writes.
  const operation = claimDocumentOperation("upgrade");
  if (!operation) return { ok: false, code: "busy", message: BUSY };
  try {
    return await applyUnderSlot(update, { doc, loc, fetchFn, clay, reload, replace, etag });
  } finally {
    releaseDocumentOperation(operation);
  }
}

async function applyUnderSlot(update, { doc, loc, fetchFn, clay, reload, replace, etag }) {
  const pageClay = clay || {};

  if (pageClay.isEditMode && pageClay.save && typeof pageClay.save.flush === "function") {
    let flushed;
    try {
      flushed = await pageClay.save.flush();
    } catch (err) {
      return flushFailure(err);
    }
    if (flushed && typeof flushed.state === "string" && flushed.state !== "saved" && flushed.state !== "clean" && flushed.state !== "view") {
      return { ok: false, code: "flush", state: flushed.state, message: "This document has changes that could not be saved. Nothing was changed." };
    }
  }

  // The stamp is read before the capture, so it can only be older than the bytes the
  // upgrade starts from: a save that lands while the capture runs or the release
  // downloads makes the write below fail instead of being overwritten by it.
  // A tab that has never saved learns its stamp from discovery here, before the capture,
  // not inside the write after the download, when it would describe a later version.
  if (etag === undefined && !lastSeenEtag()) {
    try { await seedEtag(); } catch {}
  }
  const stamp = etag !== undefined ? etag : lastSeenEtag();

  // An editing tab's live article holds the editor, not the page: the upgrade starts from
  // the document as a save writes it.
  let source = doc;
  let sourceHtml = null;
  if (pageClay.isEditMode && typeof pageClay.getHTML === "function") {
    try {
      sourceHtml = await pageClay.getHTML();
      source = new DOMParser().parseFromString(sourceHtml, "text/html");
    } catch {
      return { ok: false, code: "failed", message: SAVE_FAILED };
    }
  } else {
    // A view-mode tab's live document can change under the download (a disk frame from
    // another tab), so it is copied now, at the same moment as the stamp.
    sourceHtml = "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
    source = new DOMParser().parseFromString(sourceHtml, "text/html");
  }
  const prepared = await prepare(update, { doc: source, sourceHtml, loc, fetchFn });
  if (!prepared.ok) return prepared;

  const save = typeof replace === "function"
    ? replace
    : pageClay.save && typeof pageClay.save.replace === "function"
      ? pageClay.save.replace
      : replaceDocument;
  let result;
  try {
    result = await save(prepared.html, { etag: stamp });
  } catch {
    return { ok: false, code: "failed", message: SAVE_FAILED };
  }
  if (!result || !result.ok) {
    const code = result && result.code ? result.code : "failed";
    if (code === "conflict") return { ok: false, code, message: CONFLICT };
    if (code === "forbidden") return { ok: false, code, message: "You are not allowed to save this document." };
    if (code === "unsupported") return { ok: false, code, message: "This host cannot save the upgrade." };
    return { ok: false, code, message: SAVE_FAILED };
  }
  reload();
  return { ok: true, html: prepared.html, version: prepared.version, etag: result.etag };
}

function element(doc, tag, props = {}) {
  const node = doc.createElement(tag);
  node.setAttribute("clay", "editor-ui");
  for (const [key, value] of Object.entries(props)) {
    if (key === "style") node.setAttribute("style", value);
    else if (key === "text") node.textContent = value;
    else node.setAttribute(key, value);
  }
  return node;
}

function downloadName(loc) {
  const last = (loc && loc.pathname ? loc.pathname : "/").split("/").filter(Boolean).pop();
  let name = last || "page.html";
  try {
    name = decodeURIComponent(name);
  } catch {}
  return isPageName(name) ? name : `${name}.html`;
}

// A view-mode tab has no save capture, and edits nothing, so the copy is the stored file
// this upgrade is about to replace. Only a host without version history asks for it.
export async function pageBytes(clay, { loc = location, fetchFn = (url, init) => fetch(url, init) } = {}) {
  if (typeof clay.getHTML === "function") return clay.getHTML();
  const res = await fetchFn(loc.href, { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) throw new Error(`copy fetch ${res.status}`);
  return res.text();
}

export async function downloadCopy({ clay, doc = document, loc = location, fetchFn } = {}) {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return false;
  try {
    let bytes = await pageBytes(clay, { loc, fetchFn });
    if (typeof bytes === "string" && /clay|data-paid-only/i.test(bytes)) {
      const { stripCopyContent } = await import("./copy-content.js");
      bytes = stripCopyContent(bytes);
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: "text/html" }));
    const a = doc.createElement("a");
    a.setAttribute("clay", "editor-ui");
    a.href = url;
    a.download = downloadName(loc);
    a.style.setProperty("display", "none", "important");
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 40000);
    return true;
  } catch {
    return false;
  }
}

async function hasHistory(clay) {
  const host = clay && clay.host;
  if (!host || !host.versions) return false;
  try {
    return (await host.versions) === true;
  } catch {
    return false;
  }
}

export async function start(update, options = {}) {
  const doc = options.doc || document;
  const clay = options.clay || (typeof window !== "undefined" ? window.clay : null) || {};
  if (clay.isDraftMode) return null;
  if (!update || typeof update.version !== "string") return null;

  const versions = await hasHistory(clay);
  const root = element(doc, "div", {
    role: "dialog",
    "aria-modal": "true",
    "data-clay-upgrade": "",
    style: "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,17,21,.42);font-family:system-ui,-apple-system,'Segoe UI',sans-serif;",
  });
  const panel = element(doc, "div", {
    style: "width:min(460px,100%);padding:20px;border-radius:14px;background:var(--clay-ui-bg,#fff);color:var(--clay-ui-fg,#1f2328);box-shadow:0 18px 48px -16px rgba(0,0,0,.55);font-size:14px;line-height:1.5;",
  });
  const title = element(doc, "h2", { text: `Upgrade to version ${update.version}`, style: "margin:0 0 8px;font-size:16px;" });
  const body = element(doc, "p", {
    text: `Your data moves into version ${update.version}. The page's layout and code are replaced; your current version stays in this document's history.`,
    style: "margin:0 0 16px;",
  });
  const status = element(doc, "p", { role: "status", style: "margin:0 0 12px;min-height:1.5em;" });
  const actions = element(doc, "div", { style: "display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;" });
  const buttonStyle = "padding:7px 12px;border-radius:8px;border:1px solid rgba(23,28,36,.2);background:transparent;color:inherit;font:inherit;cursor:pointer;";
  const cancel = element(doc, "button", { type: "button", text: "Cancel", style: buttonStyle });
  const download = versions ? null : element(doc, "button", { type: "button", text: "Download a copy first", style: buttonStyle });
  const agree = element(doc, "button", {
    type: "button",
    text: "Upgrade",
    style: `${buttonStyle}border-color:transparent;background:#2f6fed;color:#fff;font-weight:600;`,
  });
  if (!versions) agree.disabled = true;

  if (download) actions.append(download);
  actions.append(cancel, agree);
  panel.append(title, body, status, actions);
  root.append(panel);
  doc.body.appendChild(root);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    root.remove();
  };

  if (download) {
    download.addEventListener("click", async () => {
      if (await downloadCopy({ clay, doc, loc: options.loc, fetchFn: options.fetchFn })) {
        agree.disabled = false;
        status.textContent = "Your copy was downloaded.";
      } else {
        status.textContent = "The copy could not be downloaded. Nothing was changed.";
      }
    });
  }

  cancel.addEventListener("click", close);

  let resolveDone;
  const done = new Promise((resolve) => {
    resolveDone = resolve;
  });

  agree.addEventListener("click", async () => {
    agree.disabled = true;
    if (download) download.disabled = true;
    status.textContent = `Upgrading to version ${update.version}…`;
    const result = await apply(update, options);
    if (result.ok) {
      close();
      resolveDone(result);
      return;
    }
    status.textContent = result.message || SAVE_FAILED;
    agree.disabled = false;
    if (download) download.disabled = false;
    resolveDone(result);
  });

  return { root, title, body, status, cancel, download, upgrade: agree, close, done };
}
