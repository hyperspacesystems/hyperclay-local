import { extractData, applyData, engine } from "../../vendor/hyper-html-api-data.vendor.js";
import { draftGate, draftSlot, setDraftStoreFailed } from "../../core/draft-mode.js";

export const KEY_PREFIX = "clay:visitor-drafts:";
export const RECORD_VERSION = 1;
const LINEAGE = 32;
// What one tab's journal slot in `localStorage` may hold, and what its unconfirmed
// operations may hold in memory, in characters of JSON.
export const SLOT_LIMIT = 512 * 1024;
export const PENDING_LIMIT = 16 * 1024 * 1024;

export const newRecordId = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

function textMark(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36) + "." + text.length.toString(36);
}

// The document a pathname names, spelled the way the hosts resolve it: the path up to
// and including the first segment that ends in .html or .htmlclay (anything after it is
// a route inside that document), repeated slashes as one, the root index.html as "/",
// and "/" for a host that serves one document at every path.
export function draftPath(pathname = window.location.pathname) {
  const clean = String(pathname || "/").replace(/\/{2,}/g, "/");
  const file = clean.match(/^(.*?\/[^/]+\.(?:html|htmlclay))(?:\/|$)/i);
  const path = file ? file[1] : "/";
  return path.toLowerCase() === "/index.html" ? "/" : path;
}

export const legacyKey = (slot) => KEY_PREFIX + slot;
export const draftKey = (slot, path = draftPath()) => `${KEY_PREFIX}${slot}@${path}`;

export function safeStorage() {
  try { return window.localStorage; } catch { return null; }
}

const isPlain = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function pathParts(label) {
  const parts = [];
  for (const match of label.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) {
    parts.push(match[2] !== undefined ? Number(match[2]) : match[1]);
  }
  return parts;
}

function dropPath(data, label) {
  const parts = pathParts(label);
  let node = data;
  for (let i = 0; i < parts.length - 1; i++) {
    node = node?.[parts[i]];
    if (node == null || typeof node !== "object") return;
  }
  if (node && typeof node === "object") delete node[parts[parts.length - 1]];
}

// True when everything `wanted` says is present in `got`. Extra fields in `got`
// (a rule the draft predates) and key order do not matter.
export function fitsInto(wanted, got) {
  if (Array.isArray(wanted)) {
    return Array.isArray(got) && got.length === wanted.length && wanted.every((item, i) => fitsInto(item, got[i]));
  }
  if (isPlain(wanted)) {
    return isPlain(got) && Object.keys(wanted).every((name) => fitsInto(wanted[name], got[name]));
  }
  return wanted === got;
}

export function same(a, b) {
  return fitsInto(a, b) && fitsInto(b, a);
}

const STORE_SEL = 'script[type="application/json"][merge][clay~="live"]';
const ARTICLE_SEL = "article[data-blockeditor]";
const HANDLER_SEL = "[onbeforesave], [onbeforesnapshot]";
const isPagePart = (name) => name === "blockeditor" || /^blockeditor\.\d+$/.test(name);
const canonical = (live) => JSON.stringify(Object.keys(live).sort().map((name) => [name, live[name]]));

// A page document's page: every live store's value and the article the save projected
// from them. Null for a document that is not one page, or whose store does not parse.
function readUnit(source) {
  const articles = source.querySelectorAll(ARTICLE_SEL);
  if (articles.length !== 1) return null;
  const live = {};
  for (const tag of source.querySelectorAll(STORE_SEL)) {
    try { live[tag.getAttribute("merge")] = JSON.parse(tag.textContent); } catch { return null; }
  }
  return { live, blockeditor: { rev: articles[0].getAttribute("data-rev") || "", html: articles[0].innerHTML } };
}

const sameUnit = (a, b) => (!a || !b ? a === b : a.blockeditor.rev === b.blockeditor.rev && canonical(a.live) === canonical(b.live));

// One page content, one mark: two pages `sameUnit` calls the same carry the same one.
export const unitMark = (unit) => (isPlain(unit?.live) && isPlain(unit?.blockeditor) ? `${unit.blockeditor.rev}:${textMark(canonical(unit.live))}` : null);

function unitOf(record) {
  if (!isPlain(record?.live) || !isPlain(record?.blockeditor)) return null;
  const { live, blockeditor } = record;
  if (!Object.keys(live).length || typeof blockeditor.rev !== "string" || typeof blockeditor.html !== "string") return null;
  return { live, blockeditor };
}

const hasIds = (rows) => Array.isArray(rows)
  && rows.every((row) => isPlain(row) && (typeof row.id === "string" || typeof row.id === "number"))
  && new Set(rows.map((row) => row.id)).size === rows.length;

// Fields a draft predates take the page's current value, matched by row id, so
// the engine pairs rows by what the visitor saved rather than by position.
function complete(draft, page, top = false) {
  if (isPlain(draft) && isPlain(page)) {
    const out = { ...draft };
    for (const name of Object.keys(page)) {
      if (name in draft) out[name] = complete(draft[name], page[name]);
      else if (!top) out[name] = page[name];
    }
    return out;
  }
  if (hasIds(draft) && hasIds(page)) {
    const byId = new Map(page.map((row) => [row.id, row]));
    return draft.map((row) => (byId.has(row.id) ? complete(row, byId.get(row.id)) : row));
  }
  return draft;
}

const sameIds = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);

// Rows matched by id, when neither tab reordered the rows all three still have: a row
// one tab added is kept where that tab put it, a row one tab removed goes unless the
// other tab changed it, and a row both kept merges field by field. Anything else is
// null, and the caller treats the list as one value.
function mergeRows(base, mine, theirs) {
  const index = (rows) => new Map(rows.map((row) => [row.id, row]));
  const was = index(base);
  const mineById = index(mine);
  const theirsById = index(theirs);
  const shared = (rows) => rows.filter((row) => was.has(row.id) && mineById.has(row.id) && theirsById.has(row.id)).map((row) => row.id);
  const order = shared(base);
  if (!sameIds(order, shared(mine)) || !sameIds(order, shared(theirs))) return null;
  for (const [id, row] of was) {
    if (mineById.has(id) && !theirsById.has(id) && !same(mineById.get(id), row)) return null;
    if (!mineById.has(id) && theirsById.has(id) && !same(theirsById.get(id), row)) return null;
  }
  let conflict = false;
  const out = [];
  for (const row of mine) {
    if (was.has(row.id) && !theirsById.has(row.id)) continue;
    if (!theirsById.has(row.id)) { out.push(row); continue; }
    const part = mergeValue(was.get(row.id), row, theirsById.get(row.id), true);
    conflict ||= part.conflict;
    out.push(part.value);
  }
  theirs.forEach((row, i) => {
    if (was.has(row.id) || mineById.has(row.id)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.findIndex((kept) => kept.id === theirs[j].id);
      if (k !== -1) { at = k + 1; break; }
    }
    out.splice(at, 0, row);
  });
  return { value: out, conflict };
}

function mergeValue(base, mine, theirs, rows) {
  if (same(mine, theirs) || same(theirs, base)) return { value: mine, conflict: false };
  if (same(mine, base)) return { value: theirs, conflict: false };
  if (isPlain(mine) && isPlain(theirs)) {
    const value = {};
    let conflict = false;
    for (const name of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const part = mergeValue(isPlain(base) ? base[name] : undefined, mine[name], theirs[name], rows);
      conflict ||= part.conflict;
      if (part.value !== undefined) value[name] = part.value;
    }
    return { value, conflict };
  }
  if (rows && hasIds(base) && hasIds(mine) && hasIds(theirs)) {
    const merged = mergeRows(base, mine, theirs);
    if (merged) return merged;
  }
  return { value: mine, conflict: true };
}

function countIds(value, counts = new Map()) {
  if (Array.isArray(value)) {
    if (hasIds(value)) for (const row of value) counts.set(row.id, (counts.get(row.id) || 0) + 1);
    for (const item of value) countIds(item, counts);
  } else if (isPlain(value)) {
    for (const item of Object.values(value)) countIds(item, counts);
  }
  return counts;
}

// Three-way merge of this tab's value with another tab's, from the value both started
// at. Objects merge per field and lists of rows with ids merge per row. A list merge that
// would hold one id in two places (a card moved to different lists in each tab) is
// undone, and that list is a conflict this tab wins, as is any reorder.
export function merge3(base, mine, theirs) {
  const merged = mergeValue(base, mine, theirs, true);
  const before = countIds(mine);
  for (const [id, count] of countIds(merged.value)) {
    if (count > 1 && count > (before.get(id) || 0)) return mergeValue(base, mine, theirs, false);
  }
  return merged;
}

const RAW_TEXT = new Set(["script", "style", "textarea", "title", "xmp", "iframe", "noembed", "noframes", "noscript", "plaintext"]);
const TAG_NAME = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/y;
const TAG_ATTR = /\s+([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>][^\s>]*)))?/y;
const TAG_CLOSE = /\s*(\/?)>/y;

function parseSimpleSelector(selector) {
  if (typeof selector !== "string") return null;
  let rest = selector.trim();
  if (!rest || /[\s>+~,]/.test(rest)) return null;
  let tag = null;
  const attrs = [];
  const tagMatch = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(rest);
  if (tagMatch) {
    tag = tagMatch[1].toLowerCase();
    rest = rest.slice(tagMatch[0].length);
  }
  while (rest.length > 0) {
    const idMatch = /^#([^\s.#\[]+)/.exec(rest);
    if (idMatch) {
      attrs.push({ attr: "id", value: idMatch[1] });
      rest = rest.slice(idMatch[0].length);
      continue;
    }
    const attrMatch = /^\[([^\s=\]]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/.exec(rest);
    if (attrMatch) {
      attrs.push({ attr: attrMatch[1].toLowerCase(), value: attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? null });
      rest = rest.slice(attrMatch[0].length);
      continue;
    }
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
    if (tag.closing) {
      depth -= 1;
      if (depth === 0) { end = at; return false; }
    } else if (!tag.selfClosing) depth += 1;
    return true;
  });
  return end < 0 ? null : { start: open.end, end, inner: html.slice(open.end, end) };
}

export function rawRegionInner(html, selector) {
  return findRawRegion(html, selector)?.inner ?? null;
}

export function spliceRawRegion(html, selector, inner) {
  const found = findRawRegion(html, selector);
  return found ? html.slice(0, found.start) + inner + html.slice(found.end) : null;
}

// Compares served DOM innerHTML (which writes bare boolean attributes as `attr=""` and `\u00a0`
// as `&nbsp;`) against serialized region bytes so an untouched sheet is never falsely recorded.
function servedRegionMark(inner) {
  return textMark(
    inner
      .replace(/&nbsp;/g, "\u00a0")
      .replace(/<(?:"[^"]*"|'[^']*'|[^>"'])+>/g, (tag) =>
        tag.replace(/\s(grid|item|sheet-commit|rules|stale|hidden|n|t|open|stacked|spill|labels)=""(?=[\s/>])/gi, " $1"),
      )
      // The sheet engine splits a long tab's rows into groups when it opens, which is no edit.
      .replaceAll("</tbody><tbody>\n", "")
      .trim(),
  );
}

// A region's inner HTML cut where the codec cuts it, as parts that join back to it exactly.
function splitRegion(inner, def) {
  const chunks = inner === "" ? [""] : inner.split(/(?=<section\b|<tbody\b)|(?<=<\/tbody>|<\/section>)/).filter(Boolean);
  const order = [];
  const parts = {};
  const counts = new Map();
  let sid = "_";
  for (const chunk of chunks) {
    const m = /^<section\b[^>]*\bdata-id=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(chunk);
    if (m) sid = m[1] ?? m[2] ?? m[3];
    const n = counts.get(sid) ?? 0;
    counts.set(sid, n + 1);
    const id = `${sid}:${n}`;
    order.push(id);
    parts[id] = chunk;
  }
  return { selector: def.selector, codec: def.codec, mark: textMark(inner), servedMark: servedRegionMark(inner), order, parts };
}

export function storageFailure(doc, error) {
  setDraftStoreFailed(true);
  doc.dispatchEvent(new CustomEvent("clay:drafts-store-failed", { detail: { error } }));
  const failure = new Error("Couldn't save in this browser. Storage is full or turned off.");
  failure.code = "draft-storage";
  return failure;
}

const savedAtOf = (raw) => {
  try { return String(JSON.parse(raw)?.savedAt ?? ""); } catch { return ""; }
};

// A draft saved before drafts were scoped to the document's path lives under the slot
// alone. It is copied into this path's key with its UI memory, and never written or
// removed: a tab still on an older ClayJS may write it again, and another document on
// this origin with the same slot may still need it. The marker keeps the old record's
// savedAt, so a later write by such a tab is caught up on the next load, and a reset
// never brings the old draft back.
export function adoptLegacy(slot, { path = draftPath(), storage = safeStorage() } = {}) {
  const from = legacyKey(slot);
  const to = draftKey(slot, path);
  const marker = to + ":legacy";
  try {
    const generation = storage?.getItem(to);
    const old = storage?.getItem(from);
    if (old == null) {
      // A visitor who only dismissed the intro has UI memory and no draft; it is copied once too.
      const ui = storage?.getItem(from + ":ui");
      if (ui != null && storage.getItem(to + ":ui") == null && storage.getItem(to + ":ui-legacy") == null) {
        storage.setItem(to + ":ui", ui);
        storage.setItem(to + ":ui-legacy", "1");
      }
      return "none";
    }
    const stamp = savedAtOf(old);
    const seen = storage.getItem(marker);
    if (seen === stamp) return "none";
    // A visitor who wrote to this document while the copy ran keeps what they typed.
    const current = storage.getItem(to);
    if (current !== generation) return "none";
    if (current == null || (seen != null && savedAtOf(current) === seen)) {
      storage.setItem(to, old);
    } else if (current !== old) {
      storage.setItem(to + ":conflict", old);
      console.warn("visitor-drafts: an older tab changed this draft after it moved; its copy was kept under", to + ":conflict");
    }
    if (seen == null) {
      const ui = storage.getItem(from + ":ui");
      if (ui != null && storage.getItem(to + ":ui") == null) storage.setItem(to + ":ui", ui);
    }
    storage.setItem(marker, stamp);
    return "copied";
  } catch {
    return "failed";
  }
}

// The `site` key holds values the server writes into every page of a multi-page site from its
// site.json. A draft must never capture or replay them, or a returning visitor would see stale ones.
function withoutSiteKey(value) {
  if (!isPlain(value) || !("site" in value)) return value;
  const { site, ...rest } = value;
  return rest;
}

export function createStore({ doc = document, storage = safeStorage(), gate = draftGate, now = () => new Date(), path = draftPath(), fallback = null, slotLimit = SLOT_LIMIT, pendingLimit = PENDING_LIMIT } = {}) {
  const slot = draftSlot(doc);
  const key = draftKey(slot, path);
  const foundRules = engine.findRulesIn(doc, "api");
  const rawRules = withoutSiteKey(foundRules.rules);
  const rules = {};
  const regionDefs = {};
  for (const [name, rule] of Object.entries(rawRules)) {
    const codec = foundRules.version === "2" ? engine.codecOf(rule) : null;
    if (codec) regionDefs[name] = { selector: codec.selector, codec: codec.name };
    else rules[name] = rule;
  }
  const hasRegionRules = Object.keys(regionDefs).length > 0;

  let lastRaw = null;
  let base = null;
  // The served page's data, read before any restore, and the stored data this tab's next
  // operation is built on: the record it restored or last took in with its own operations
  // laid over, or the served page's while nothing is stored.
  let seed = null;
  let tip = null;
  // Nothing of a draft is on this page yet: no restore, no operation, nothing taken in.
  let fresh = true;
  let unparked = null;
  let stopped = false;
  // This tab's own last write: its record id, its ancestry, and the data of the record it
  // was built on. A read in one tab can miss a write another tab made a few milliseconds
  // earlier, so a record whose ancestry lacks this write never saw it.
  let own = null;
  // The page as the served file states it, read once before any restore: an untouched
  // page is never recorded, so the owner's later page reaches a visitor who never wrote in it.
  let served;
  // The page this tab's editor holds as its starting point, and the page in the record
  // this tab last read or wrote. Null when no page is recorded.
  let editorUnit = null;
  let seenUnit = null;

  // The page's regions as the served file states them, read once before any restore, and the
  // regions this tab's editor holds and the ones its record last held.
  let servedRegions;
  let editorRegions = {};
  let seenRegions = {};

  const readServed = () => { if (served === undefined) served = readUnit(doc); };

  function recordable(unit) {
    if (!unit) return null;
    readServed();
    if (!served) return unit;
    const differs = unit.blockeditor.rev !== served.blockeditor.rev ||
      Object.keys(unit.live).some((name) => !isPagePart(name) && JSON.stringify(unit.live[name]) !== JSON.stringify(served.live[name]));
    // An untouched page is never recorded, so the owner's later page reaches a visitor who
    // never wrote in it. Once this tab has held a recorded page, every page is recorded,
    // even one returned to the served text, so a deletion reaches the other tabs too.
    return differs || editorUnit || seenUnit ? unit : null;
  }

  const readServedRegions = () => {
    if (servedRegions) return servedRegions;
    servedRegions = {};
    for (const [rKey, def] of Object.entries(regionDefs)) {
      const el = doc.querySelector(def.selector);
      if (el) servedRegions[rKey] = splitRegion(el.innerHTML, def);
    }
    return servedRegions;
  };

  // A page's codec regions: read verbatim from the raw HTML string (never via DOMParser
  // .innerHTML, which rewrites `<table grid>` -> `<table grid="">` and `\u00a0` -> `&nbsp;`).
  function readRegions(parsed, html) {
    const out = {};
    for (const [rKey, def] of Object.entries(regionDefs)) {
      const inner = typeof html === "string" ? rawRegionInner(html, def.selector) : parsed.querySelector(def.selector)?.innerHTML ?? null;
      if (inner !== null) out[rKey] = splitRegion(inner, def);
    }
    return out;
  }

  // An untouched region is never recorded, so the owner's later page reaches a visitor who
  // never wrote in it. Once this tab has held a record's region, every region is recorded.
  function recordableRegions(current) {
    readServedRegions();
    const out = {};
    for (const [rKey, reg] of Object.entries(current)) {
      if (reg.servedMark !== servedRegions[rKey]?.servedMark || editorRegions[rKey] || seenRegions[rKey]) out[rKey] = reg;
    }
    return out;
  }

  function sameRegionState(a, b) {
    for (const rKey of Object.keys(regionDefs)) {
      if (a?.[rKey]?.mark !== b?.[rKey]?.mark) return false;
    }
    return true;
  }

  // Runs once the article exists. The visitor-drafts module runs before the page and live
  // plugins and registers first, so on a page still parsing this listener runs before theirs.
  function whenArticle(fn) {
    if (doc.querySelector(ARTICLE_SEL) || doc.readyState !== "loading") return fn();
    doc.addEventListener("DOMContentLoaded", fn, { once: true });
  }

  // The stored values go into the store tags as JSON text with `<` escaped, so a value
  // cannot close its tag. The article is left alone: the editor renders from the store.
  function placeUnit(unit) {
    readServed();
    const article = doc.querySelector(ARTICLE_SEL);
    if (!article) return false;
    const tags = new Map([...doc.querySelectorAll(STORE_SEL)].map((tag) => [tag.getAttribute("merge"), tag]));
    for (const [name, tag] of tags) if (isPagePart(name) && !(name in unit.live)) tag.remove();
    for (const [name, value] of Object.entries(unit.live)) {
      let tag = tags.get(name);
      if (!tag) {
        tag = doc.createElement("script");
        tag.setAttribute("type", "application/json");
        tag.setAttribute("merge", name);
        tag.setAttribute("clay", "live");
        article.parentNode.insertBefore(tag, article);
      }
      tag.textContent = JSON.stringify(value).replace(/</g, "\\u003c");
    }
    return true;
  }

  const newId = newRecordId;

  // A record's ancestry is the ids it descends from, nearest first, ending at the empty
  // slot it grew from, or at a record from a runtime that kept no ids, named by its bytes.
  // Start over gives the empty slot a new id, so a write from before it never reads as
  // built on the same slot as one after it.
  const resetKey = key + ":reset";
  function rootId() {
    try { return "root:" + (storage?.getItem(resetKey) ?? ""); } catch { return "root:"; }
  }

  const legacyId = (raw) => "legacy:" + textMark(raw);

  function lineageOf(record, raw) {
    if (!record) return null;
    if (!record.id) return [legacyId(raw)];
    return Array.isArray(record.ancestry) ? [record.id, ...record.ancestry].slice(0, LINEAGE) : null;
  }

  // A record that descends from this tab's own last write's parent but not from that write
  // dropped it unseen, however many writes since. Merged from this tab's write, its missing
  // rows would read as deletions; merged from that parent, both sides' work is kept. A full
  // ancestry without this write may have seen it long ago or never, and keeping this tab's
  // rows is the side that loses nothing. With no ancestry the record is taken as it is.
  function forked(record) {
    if (!own || own.raw !== lastRaw || !own.ancestry || !record?.id || record.id === own.id) return false;
    const seen = record.ancestry;
    if (!Array.isArray(seen) || seen.includes(own.id)) return false;
    return seen.includes(own.ancestry[0]) || seen.length >= LINEAGE;
  }

  function getRaw() {
    try {
      if (!storage) return null;
      const raw = storage.getItem(key);
      return raw == null && fallback ? storage.getItem(fallback) : raw;
    } catch { return null; }
  }

  function parse(raw) {
    try {
      const parsed = JSON.parse(raw);
      if (isPlain(parsed) && (parsed.v === 1 || parsed.v === 2) && parsed.idb !== true && isPlain(parsed.data)) return parsed;
    } catch {}
    return null;
  }

  function read() {
    const raw = getRaw();
    if (raw == null) return null;
    return { raw, record: parse(raw) };
  }

  function live() {
    return extractData(doc, rules);
  }

  // What a save would store right now: persisted controls keep typing in their
  // live value, which only the save capture copies into the markup.
  function captured() {
    const getHTML = window.clay?.getHTML;
    if (typeof getHTML !== "function") return live();
    return extractData(new DOMParser().parseFromString(getHTML.call(window.clay), "text/html"), rules);
  }

  function storedKeys() {
    try {
      if (typeof storage.keys === "function") return storage.keys();
      const names = [];
      for (let i = 0; i < storage.length; i++) names.push(storage.key(i));
      return names;
    } catch {
      return [];
    }
  }

  function snapshot() {
    try { return JSON.stringify(captured()); } catch { return null; }
  }

  function park(raw, { keepSlot = false } = {}) {
    const kept = storedKeys().find((name) => name.startsWith(key + ":unreadable:") && storage.getItem(name) === raw);
    if (kept) {
      unparked = null;
      if (!keepSlot) { try { storage.removeItem(key); } catch {} }
      return kept;
    }
    const parkedKey = key + ":unreadable:" + now().toISOString();
    try {
      storage.setItem(parkedKey, raw);
    } catch {
      unparked = raw;
      console.warn("visitor-drafts: this browser's saved copy no longer fits the page, and there is no room to keep it aside; nothing will be saved over it");
      return null;
    }
    unparked = null;
    if (!keepSlot) { try { storage.removeItem(key); } catch {} }
    console.warn(keepSlot
      ? "visitor-drafts: part of this browser's saved copy no longer fits the page; the original was kept under"
      : "visitor-drafts: this browser's saved copy no longer fits the page; it was kept under", parkedKey);
    return parkedKey;
  }

  // Applies `data` to a copy of the page first, so a draft that does not fit never
  // touches the live page. Top-level keys that do not read back are dropped.
  function fit(data) {
    const wanted = complete(JSON.parse(JSON.stringify(data)), live(), true);
    const dropped = [];
    for (let attempt = 0; attempt < 4; attempt++) {
      const trial = doc.cloneNode(true);
      try {
        applyData(trial, wanted, rules);
      } catch (error) {
        const unknown = error?.details?.unknownKeys ?? error?.unknownKeys;
        if (Array.isArray(unknown) && unknown.length) {
          for (const label of unknown) dropPath(wanted, label);
          continue;
        }
        const failing = Object.keys(wanted).filter((name) => {
          try { applyData(doc.cloneNode(true), { [name]: wanted[name] }, rules); return false; } catch { return true; }
        });
        if (!failing.length) return null;
        for (const name of failing) delete wanted[name];
        dropped.push(...failing);
        continue;
      }
      const got = extractData(trial, rules);
      const misfits = Object.keys(wanted).filter((name) => !fitsInto(wanted[name], got[name]));
      if (!misfits.length) return { data: wanted, dropped };
      for (const name of misfits) delete wanted[name];
      dropped.push(...misfits);
    }
    return null;
  }

  function parkedResult({ raw, record }) {
    const parkedKey = park(raw);
    if (!parkedKey) lastRaw = raw;
    base = live();
    tip = record?.data ?? base;
    return parkedKey
      ? { restored: false, hadDraft: true, parked: true }
      : { restored: false, hadDraft: true, parked: false, blocked: true };
  }

  const seedData = () => (seed ??= live());

  // `found` is the record to put on the page: the one `localStorage` holds, or the
  // database's when the page waited for it (null: it holds none).
  function restore(found = read()) {
    seedData();
    readServedRegions();
    if (!found) {
      base = tip = seed;
      whenArticle(readServed);
      return { restored: false, hadDraft: false };
    }
    fresh = false;
    if (!found.record) return parkedResult(found);
    const unit = unitOf(found.record);
    const regionsHtml = isPlain(found.regionsHtml) ? found.regionsHtml : null;
    const hasRegions = Boolean(regionsHtml && Object.keys(regionsHtml).length > 0);
    const hasData = Object.keys(found.record.data).length > 0;
    const fitted = hasData ? fit(found.record.data) : { data: {}, dropped: [] };
    const dataFits = Boolean(fitted) && (!hasData || Object.keys(fitted.data).length > 0);
    // The page does not depend on the rules: a page or a region is placed even when no saved
    // field fits, and the whole record is kept aside as well.
    if (!unit && !hasRegions && !dataFits) return parkedResult(found);
    if (!unit && !hasRegions && !hasData) return parkedResult(found);
    if (hasData && dataFits) applyData(doc, fitted.data, rules);
    for (const [rKey, reg] of Object.entries(regionsHtml ?? {})) {
      const el = doc.querySelector(reg.selector);
      if (!el) continue;
      el.innerHTML = reg.html;
      const split = splitRegion(reg.html, regionDefs[rKey] ?? reg);
      editorRegions[rKey] = split;
      seenRegions[rKey] = split;
    }
    if (unit) {
      whenArticle(() => {
        if (placeUnit(unit)) return;
        console.warn("visitor-drafts: this browser's saved page has no page to go into; it was kept aside");
        park(found.raw, { keepSlot: true });
      });
      editorUnit = unit;
      seenUnit = unit;
    }
    lastRaw = found.raw;
    base = live();
    tip = found.record.data;
    if (!dataFits || fitted.dropped.length) {
      const parkedKey = park(found.raw, { keepSlot: true });
      return { restored: true, hadDraft: true, data: dataFits ? fitted.data : {}, partial: true, parked: Boolean(parkedKey), blocked: !parkedKey };
    }
    return { restored: true, hadDraft: true, data: fitted.data };
  }

  // `base` may hold fields this page cannot read (carried from a tab on newer
  // rules), so only what the page captures is compared.
  function changed() {
    if (stopped) return false;
    try {
      const getHTML = window.clay?.getHTML;
      if (typeof getHTML !== "function") return !fitsInto(live(), base);
      const html = getHTML.call(window.clay);
      const parsed = new DOMParser().parseFromString(html, "text/html");
      const unit = recordable(readUnit(parsed));
      // A page equal to the one another tab recorded and this tab took in is not this tab's change.
      if (!fitsInto(extractData(parsed, rules), base) || (!sameUnit(unit, editorUnit) && !sameUnit(unit, seenUnit))) return true;
      if (!hasRegionRules) return false;
      const current = recordableRegions(readRegions(parsed, html));
      return !sameRegionState(current, editorRegions) && !sameRegionState(current, seenRegions);
    } catch { return true; }
  }

  // One copy, the latest: a save that would replace another tab's change keeps it
  // here first, and does not save at all when there is no room for it.
  function keepConflict(raw) {
    const conflictKey = key + ":conflict";
    try {
      storage.setItem(conflictKey, raw);
    } catch (error) {
      throw storageFailure(doc, error);
    }
    console.warn("visitor-drafts: another tab changed the same thing; its copy was kept under", conflictKey);
  }

  // Another tab may have written since this tab last read or wrote: what only it
  // changed is taken. Fields the stored record has and this page's rules lack (a
  // tab opened before the owner added a field) are carried through, at any depth.
  function merge(mine) {
    const current = getRaw();
    const record = current == null ? null : parse(current);
    if (!record) return { data: mine, stored: null, ancestry: [rootId()], parentData: base };
    let data = mine;
    if (current !== lastRaw) {
      const merged = merge3(forked(record) ? own.parentData : base, mine, record.data);
      if (merged.conflict) keepConflict(current);
      data = merged.value;
    }
    data = complete(data, record.data);
    return { data, stored: same(data, record.data) ? current : null, ancestry: lineageOf(record, current), parentData: record.data };
  }

  function adopt(data) {
    const fitted = fit(data);
    if (!fitted || !Object.keys(fitted.data).length) return null;
    applyData(doc, fitted.data, rules);
    try { window.Sap?.refresh?.(); } catch {}
    doc.dispatchEvent(new CustomEvent("clay:drafts-restored", { detail: { restored: true, hadDraft: true, parked: false, external: true } }));
    return fitted.data;
  }

  // With the database as the record, a save is an operation: for each key the page changed,
  // the stored value it was built on (`b`, absent when nothing was) and the value now (`m`).
  // `tab.ops` are the ones the database has not confirmed, oldest first, under the Start
  // over marker this page booted on; `sizes` runs beside them. A copy that fits goes into
  // this tab's journal slot at once, so closing the tab loses nothing: `journaled` is the
  // last sequence number the slot holds.
  const tab = { id: newId(), reset: "", acked: 0, seq: 0, journaled: 0, ops: [], sizes: [] };
  try { tab.reset = storage?.getItem(resetKey) ?? ""; } catch {}
  try {
    const known = JSON.parse(window.sessionStorage.getItem(key + ":generation"));
    if (known?.marker === tab.reset && typeof known.reset === "string") tab.reset = known.reset;
  } catch {}
  const slotKey = `${key}:op:${tab.id}`;
  const chain = () => ({ tab: tab.id, reset: tab.reset, acked: tab.acked, at: now().getTime(), ops: tab.ops });

  function journal() {
    try {
      if (!tab.ops.length) {
        tab.journaled = tab.seq;
        storage.removeItem(slotKey);
        return;
      }
      const text = JSON.stringify(chain());
      if (text.length > slotLimit) return;
      storage.setItem(slotKey, text);
      tab.journaled = tab.seq;
    } catch {}
  }

  // What the page held before its unconfirmed operations, for a page load that falls back
  // to `localStorage` after it made some.
  let before = null;

  // The dirty gate's token for the snapshot `base` was last compared with: taken before
  // that snapshot, in its task. Null while that is not known.
  let capturedAt = null;

  const pageOf = (html) => (html === undefined ? doc : new DOMParser().parseFromString(html, "text/html"));

  // `at` is the gate token of the snapshot `html` was serialized from.
  function capture(html, { reset = tab.reset, at = null } = {}) {
    if (stopped) return null;
    const parsed = pageOf(html);
    const mineRegions = hasRegionRules ? recordableRegions(readRegions(parsed, html)) : {};
    const op = captureData(extractData(parsed, rules), recordable(readUnit(parsed)), mineRegions, reset);
    capturedAt = at;
    return op;
  }

  // The page as it is now.
  function captureNow(reset = tab.reset) {
    if (stopped) return null;
    const at = gate()?.token() ?? null;
    return capture(window.clay.getHTML(), { reset, at });
  }

  // The last capture of a generation that has ended. A capture runs the page's save
  // handlers, and a handler that writes a changing value makes a field differ with no
  // edit behind it. So on a page with a save handler that has recorded no edit since
  // `base` was captured, the fields are what `base` holds, and only the page editor's
  // part, which no handler writes, is compared.
  function captureLate(reset = tab.reset) {
    if (stopped) return null;
    const settled = capturedAt !== null && doc.querySelector(HANDLER_SEL) !== null && gate()?.unchangedSince(capturedAt) === true;
    const html = window.clay?.getHTML?.();
    const parsed = pageOf(html);
    const mineRegions = hasRegionRules ? recordableRegions(readRegions(parsed, html)) : {};
    return captureData(settled ? base : extractData(parsed, rules), recordable(readUnit(parsed)), mineRegions, reset);
  }

  function captureData(mine, mineUnit, mineRegions = {}, reset = tab.reset) {
    if (unparked != null && park(unparked, { keepSlot: true }) === null) {
      throw storageFailure(doc, new Error("an earlier saved copy could not be kept aside"));
    }
    // Too much is waiting: nothing more is taken until it drains, and the page keeps it.
    if (tab.sizes.reduce((sum, size) => sum + size, 0) >= pendingLimit) throw storageFailure(doc, new Error("too many changes are waiting to be saved"));
    const regionsOp = {};
    for (const [rKey, reg] of Object.entries(mineRegions)) {
      if (reg.mark === editorRegions[rKey]?.mark) continue;
      regionsOp[rKey] = { selector: reg.selector, codec: reg.codec, seen: seenRegions[rKey]?.mark ?? null, mark: reg.mark, order: reg.order, parts: reg.parts };
    }
    const regionsChanged = Object.keys(regionsOp).length > 0;
    const unitChanged = !sameUnit(mineUnit, editorUnit);
    const keys = {};
    for (const name of Object.keys(mine)) {
      if (name in base && fitsInto(mine[name], base[name])) continue;
      // Fields the stored value has and this page's rules lack are carried through.
      keys[name] = name in tip ? { b: tip[name], m: complete(mine[name], tip[name]) } : { m: mine[name] };
    }
    if (!Object.keys(keys).length && !unitChanged && !regionsChanged) {
      if (!tab.ops.length) {
        setDraftStoreFailed(false);
        doc.dispatchEvent(new CustomEvent("clay:drafts-saved", { detail: { data: mine, unchanged: true } }));
      }
      return null;
    }
    if (!tab.ops.length) before = { base, editorUnit, seenUnit, editorRegions: { ...editorRegions }, seenRegions: { ...seenRegions } };
    const op = { seq: ++tab.seq, savedAt: now().toISOString(), keys, ...(unitChanged && { unit: { seen: unitMark(seenUnit), to: mineUnit } }), ...(regionsChanged && { regions: regionsOp }) };
    base = { ...base };
    tip = { ...tip };
    for (const name of Object.keys(keys)) {
      base[name] = mine[name];
      tip[name] = keys[name].m;
    }
    if (unitChanged) editorUnit = seenUnit = mineUnit;
    for (const [rKey, reg] of Object.entries(regionsOp)) editorRegions[rKey] = seenRegions[rKey] = reg;
    fresh = false;
    tab.reset = reset;
    tab.ops.push(op);
    tab.sizes.push(JSON.stringify(op).length);
    journal();
    return op;
  }

  // A hide's synchronous half of a save. False while an operation is neither in the
  // journal slot nor confirmed: closing the tab now could lose it.
  function keep() {
    if (stopped) return true;
    try {
      if (changed()) captureNow();
    } catch { return false; }
    return tab.journaled === tab.seq;
  }

  function acknowledge(seq) {
    if (seq <= tab.acked) return false;
    tab.acked = seq;
    const done = tab.ops.filter((op) => op.seq <= seq).length;
    tab.ops.splice(0, done);
    tab.sizes.splice(0, done);
    journal();
    return done > 0;
  }

  function drop() {
    tab.ops.length = 0;
    tab.sizes.length = 0;
    journal();
  }

  // The database did not open: what the journal holds goes back to being this page's
  // unsaved changes, for `write` to save.
  function release() {
    if (tab.ops.length) ({ base, editorUnit, seenUnit, editorRegions, seenRegions } = before);
    capturedAt = null;
    drop();
  }

  // A page with nothing unsaved takes in what the database holds: the keys whose stored
  // value is no longer the one this tab was built on.
  function take(data, regionsHtml = null) {
    let dataUpdated = false;
    let regionUpdated = false;
    const moved = Object.fromEntries(Object.entries(data ?? {}).filter(([name, value]) => !same(value, tip[name])));
    if (Object.keys(moved).length) {
      const shown = adopt(moved);
      tip = { ...tip, ...moved };
      if (shown) base = { ...base, ...shown };
      fresh = false;
      dataUpdated = true;
    }
    for (const [rKey, reg] of Object.entries(regionsHtml ?? {})) {
      if (textMark(reg.html) === seenRegions[rKey]?.mark) continue;
      const el = doc.querySelector(reg.selector);
      if (el) el.innerHTML = reg.html;
      const split = splitRegion(reg.html, regionDefs[rKey] ?? reg);
      editorRegions[rKey] = split;
      seenRegions[rKey] = split;
      doc.dispatchEvent(new CustomEvent("clay:drafts-region-external", { detail: { key: rKey, selector: reg.selector, codec: reg.codec, html: reg.html } }));
      fresh = false;
      regionUpdated = true;
    }
    return Boolean(dataUpdated || regionUpdated);
  }

  // The generation this page shows has ended, by this tab's Start over or another tab's:
  // nothing more is saved from it.
  function stop({ keepPending = false } = {}) {
    stopped = true;
    if (!keepPending) drop();
  }

  const journalSlots = () => storedKeys().filter((name) => name.startsWith(key + ":op:"));

  function write(html) {
    if (stopped) return null;
    if (unparked != null && park(unparked, { keepSlot: true }) === null) {
      throw storageFailure(doc, new Error("an earlier saved copy could not be kept aside"));
    }
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const mine = extractData(parsed, rules);
    const mineUnit = recordable(readUnit(parsed));
    if (hasRegionRules) {
      const mineRegions = recordableRegions(readRegions(parsed, html));
      if (Object.keys(mineRegions).length > 0) throw storageFailure(doc, new Error("drafts with regions require IndexedDB"));
    }
    const mineChanged = !sameUnit(mineUnit, editorUnit);
    const current = getRaw();
    if (fitsInto(mine, base) && !mineChanged && (current === lastRaw || current == null)) {
      setDraftStoreFailed(false);
      doc.dispatchEvent(new CustomEvent("clay:drafts-saved", { detail: { data: mine, unchanged: true } }));
      return mine;
    }
    const { data, stored, ancestry, parentData } = merge(mine);
    const record = current == null ? null : parse(current);
    const theirs = unitOf(record);
    // A tab whose page did not change keeps the recorded page: its editor may hold an older one.
    // Both tabs changed it: this tab's page is written and the other is kept aside, as
    // for any field both tabs changed.
    const unit = mineChanged ? mineUnit : (record ? theirs : mineUnit);
    if (mineChanged && record && !sameUnit(theirs, seenUnit)) keepConflict(current);
    const id = newId();
    const raw = stored && sameUnit(unit, theirs)
      ? stored
      : JSON.stringify({ v: RECORD_VERSION, savedAt: now().toISOString(), id, ancestry, reset: tab.reset, data, ...(unit && { live: unit.live, blockeditor: unit.blockeditor }) });
    if (raw !== stored) {
      try {
        if (!storage) throw new Error("no storage");
        storage.setItem(key, raw);
      } catch (error) {
        throw storageFailure(doc, error);
      }
      own = { id, ancestry, parentData, raw };
    }
    const taken = Object.keys(mine).filter((name) => !fitsInto(mine[name], data[name]));
    if (taken.length) adopt(Object.fromEntries(taken.map((name) => [name, data[name]])));
    lastRaw = raw;
    base = data;
    if (mineChanged) editorUnit = mineUnit;
    // Only a page this tab wrote, or the first record, is one this tab has seen: a page kept
    // from another tab is not in this tab's editor yet.
    if (mineChanged || !record) seenUnit = unit;
    setDraftStoreFailed(false);
    doc.dispatchEvent(new CustomEvent("clay:drafts-saved", { detail: { data } }));
    return data;
  }

  function writeLive() {
    try { write(window.clay.getHTML()); return true; } catch { return false; }
  }

  function flush() {
    if (stopped || !changed()) return true;
    return writeLive();
  }

  // A storage event can arrive late, so read the slot itself rather than trusting
  // the event's value. A tab with its own edit merges at its next save instead.
  function adoptExternal() {
    if (stopped) return false;
    const raw = getRaw();
    // Another tab pressed Start over: this tab follows it, or its next save would
    // write the discarded draft back.
    if (raw == null && lastRaw != null && !changed()) {
      stopped = true;
      window.location.reload();
      return true;
    }
    if (raw == null || raw === lastRaw || changed()) return false;
    const record = parse(raw);
    // That tab never saw this tab's last write: this tab writes both back instead of
    // adopting a record that dropped its own work.
    if (forked(record) && typeof window.clay?.getHTML === "function") return writeLive();
    const adopted = record && adopt(record.data);
    if (!adopted && !unitOf(record)) return false;
    lastRaw = raw;
    base = { ...base, ...(adopted || {}) };
    return true;
  }

  // The page another tab recorded since this tab last read or wrote one, or null. `record`
  // is the database's; without one the copy in `localStorage` is read.
  function externalUnit(record) {
    if (stopped) return null;
    if (record === undefined) {
      const raw = getRaw();
      record = raw == null ? null : parse(raw);
    }
    const theirs = unitOf(record);
    return theirs && !sameUnit(theirs, seenUnit) ? theirs : null;
  }

  // This tab's editor took that page in beside its own: it is no longer another tab's.
  function adoptedUnit(unit) {
    seenUnit = unit;
  }

  function clear() {
    stop();
    unparked = null;
    setDraftStoreFailed(false);
    try { storage.removeItem(key); } catch {}
    const match = /^(\d+)~/.exec(tab.reset);
    const gen = match ? Number(match[1]) : tab.reset === "" ? 1 : null;
    try { storage.setItem(resetKey, gen === null ? newId() : `${gen + 1}~${newId()}`); } catch {}
  }

  return {
    slot, key, rules, read, restore, write, writeLive, flush, changed, adoptExternal, externalUnit, adoptedUnit, park, clear, snapshot,
    tab: tab.id, slotKey, chain, capture, captureNow, captureLate, keep, acknowledge, release, take, stop, journalSlots,
    seed: seedData,
    servedUnit: () => { readServed(); return served; },
    fitsInto,
    same,
    // For the session, which is fetched after the boot and imports nothing from here.
    merge3,
    unitMark,
    newId,
    spliceRegion: spliceRawRegion,
    failed: (error) => storageFailure(doc, error),
    generation: () => tab.reset,
    enter: (reset) => { tab.reset = reset; },
    hasRegions: () => hasRegionRules,
    fresh: () => fresh,
    shown: () => base !== null,
    pending: () => tab.ops.length,
    unsafe: () => tab.journaled < tab.seq,
    stopped: () => stopped,
    // What `localStorage` holds at the draft's key, whatever wrote it: a record, the head of
    // a draft whose full record is only in the database (`idb`), or nothing readable.
    held() {
      try {
        const held = JSON.parse(getRaw());
        return isPlain(held) ? held : null;
      } catch { return null; }
    },
    // A draft is kept when `localStorage` holds its copy or head, or any tab's journal.
    kept: () => Boolean(read()) || tab.ops.length > 0 || journalSlots().length > 0,
  };
}
