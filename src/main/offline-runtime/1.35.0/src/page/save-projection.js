// The page's save transform: the clone's article is rendered from the clone's
// own page tags, which plugins/live.js has already written with the values this
// save carries. Statically importing save-freeze.js makes ES module evaluation
// register its transform first, so its restore of the load-time article can
// never run after this and undo it.
import "../attrs/save-freeze.js";
import {
  ACTIVE_ATTR,
  ACTIVE_TAGS,
  DATA_SCRIPT_TYPES,
  EXEC_CALL,
  SAP_ATTRS,
  SURROGATE_ESCAPE,
  TOOL_CODE_KEYS,
  isScriptURL,
  sapScope,
  sapStart,
  sapStateAt,
  sapWalk,
} from "../core/code-attrs.js";
import { addDocumentTransform } from "../core/snapshot.js";
import { parseJsonRelaxed } from "../vendor/hyper-morph-json.vendor.js";
import { fragmentCleaner, project, renderModel, revOf } from "./projection.js";
import { documentTitle } from "./document-title.js";
import { customTitle, writeTitle } from "./document-title-dom.js";
import { blocksFromPageValues } from "./ybind/decode.js";
import { YDecodeError } from "./ybind/provider.js";

export const ARTICLE = "article[data-blockeditor]";
const PAGE = /^blockeditor(\.[0-9]+)?$/;

export function pageTags(root) {
  return [...root.querySelectorAll('script[merge][clay~="live"]')].filter((el) => PAGE.test(el.getAttribute("merge")));
}

// Captures run several times per save (save, comparison, dirty) and once per
// incoming frame (the merge's save clone). Comparison and dirty clones have
// neither the article nor the tags, so they return at once; the rest share one
// render while the tags hold the same text.
let memo = null;

export function renderFromTags(texts) {
  const key = texts.join("\u0000");
  if (memo && memo.key === key) return memo;
  const values = texts.map((text) => {
    try { return parseJsonRelaxed(text); }
    catch { throw new YDecodeError("invalid-json", "Cannot read the page data as JSON"); }
  });
  const blocks = blocksFromPageValues(values);
  const model = project(blocks);
  const fallbackOf = (id) => {
    const html = blocks[id]?.artifact?.fallbackHtml;
    return typeof html === "string" ? html : "";
  };
  memo = { key, html: renderModel(model, { fallbackOf, clean: fragmentCleaner(document) }), rev: revOf(model), model, title: documentTitle(model) };
  return memo;
}

export function projectInto(clone) {
  const article = clone.querySelector(ARTICLE);
  if (!article) return;
  const tags = pageTags(clone);
  if (!tags.length) return;
  const { html, rev, title } = renderFromTags(tags.map((el) => el.textContent));
  if (article.innerHTML !== html) article.innerHTML = html;
  article.setAttribute("data-rev", rev);
  if (!customTitle(clone)) writeTitle(clone, title);
}

/**
 * The page state a final save clone carries, or null.
 *
 * One page tag is one page state: a Yjs page never has two, a tag holding plain block
 * data is a page's own content rather than one, and a tag that does not parse is not one
 * either. The value is copied, because the store keeps writing to its own after the
 * capture and a checkpoint must prove the bytes this capture sent.
 *
 * Registered with core/snapshot only by the recovery integration, so a page that
 * journals nothing never reads it.
 *
 * @param {HTMLElement} root - the save clone, after every transform
 * @returns {?Object}
 */
export function pageStateOfClone(root) {
  const tags = pageTags(root);
  if (tags.length !== 1) return null;
  let value;
  try { value = parseJsonRelaxed(tags[0].textContent); }
  catch { return null; }
  const { v, g, y } = value ?? {};
  if (v !== 1 || !y || typeof y !== "object" || Array.isArray(y)) return null;
  return { v, g, y: { ...y } };
}

/**
 * The canonical article one page state projects to.
 *
 * The same projection the save writes into the capture's article, run over the state a
 * capture pinned or a host handed back. A state whose projection is not the article
 * that was accepted is not a proof of those bytes, whichever transform changed it.
 *
 * @param {Object|string} state - a page value, or the page tag text holding one
 * @returns {string}
 */
export function articleOfPageState(state) {
  return renderFromTags([typeof state === "string" ? state : JSON.stringify(state)]).html;
}

/**
 * The page state a save the host accepted carries, or null.
 *
 * A request body is not a capture: whoever answers it may have been a host that rewrote the
 * bytes, an older save answering after this tab typed again, or something that is not a page
 * at all. So the state has to be there, has to decode, and has to be the one the accepted
 * article projects — otherwise these bytes prove nothing about the input this tab holds.
 *
 * @param {string} html - the exact body the host accepted
 * @returns {?Object}
 */
export function acceptedPageState(html) {
  if (typeof html !== "string") return null;
  try {
    const root = new DOMParser().parseFromString(html, "text/html");
    const state = pageStateOfClone(root);
    const article = root.querySelector(ARTICLE);
    if (!state || !article) return null;
    // Compare as parsed markup: the projection writes some empty attributes bare,
    // and a parsed article serializes every attribute with a value.
    const rendered = root.createElement("article");
    rendered.innerHTML = articleOfPageState(state);
    return article.innerHTML === rendered.innerHTML ? state : null;
  } catch {
    return null;
  }
}

// The store code check: the article is the code of record for a Block page, so the
// page store is used only when the code it would run equals the code the article
// carries. A tool is a section straight under the article carrying its data script,
// compared by its code keys; everything else is walked for code wherever it sits.

function attrsOf(el) {
  return [...el.attributes]
    .map((a) => `${a.name.toLowerCase()}=${a.value}`)
    .sort()
    .join(" ");
}

function leaksAttributes(css) {
  const plain = css
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex) => String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)))
    .replace(/\\(.)/g, "$1")
    .toLowerCase();
  return plain.includes("[") && /url\(|@import|image-set\(|image\(/.test(plain);
}

function scriptMediaType(script) {
  return (script.getAttribute("type") || "").trim().toLowerCase().split(";")[0].trim();
}

const toolScriptOf = (section) => [...section.children].find((el) => el.localName === "script" && el.hasAttribute("data-tool"));

function isTool(el, article) {
  return el.parentElement === article && el.localName === "section" && el.getAttribute("data-type") === "tool" && !!toolScriptOf(el);
}

function readTools(article, codeTexts) {
  const tools = new Map();
  for (const section of article.children) {
    if (!isTool(section, article)) continue;
    const id = section.getAttribute("data-id") ?? "";
    if (tools.has(id)) return null;
    const text = toolScriptOf(section).textContent || "";
    if (SURROGATE_ESCAPE.test(text)) return null;
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return null;
    }
    const art = parsed?.artifact;
    if (art != null && (typeof art !== "object" || Array.isArray(art))) return null;
    tools.set(id, TOOL_CODE_KEYS.map((key) => {
      const val = typeof art?.[key] === "string" ? art[key] : "";
      codeTexts.push(val);
      return val;
    }));
  }
  return tools;
}

function outsideCodeTexts(doc, scope) {
  const out = [];
  const root = doc?.documentElement;
  if (!root) return out;
  const article = (el) => el.matches(ARTICLE);
  for (const { el, inSap } of sapWalk(root, scope, sapStart(scope), { self: true, skip: article })) {
    if (article(el)) continue;
    if (el.localName === "script" && !DATA_SCRIPT_TYPES.has(scriptMediaType(el))) out.push(el.textContent || "");
    for (const attr of el.attributes) {
      const name = attr.name.toLowerCase();
      if (ACTIVE_ATTR.test(name) || (inSap && SAP_ATTRS.has(name)) || isScriptURL(attr.value)) out.push(attr.value);
    }
  }
  return out;
}

function collectDataScript(text, attrs, parts, codeTexts) {
  if (SURROGATE_ESCAPE.test(text)) {
    parts.add(`data-script|${attrs}|${text.trim()}`);
    codeTexts.push(text);
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parts.add(`data-script|${attrs}|${text.trim()}`);
    codeTexts.push(text);
    return;
  }
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const art = node.artifact;
    if (art && typeof art === "object" && !Array.isArray(art)) {
      const fields = TOOL_CODE_KEYS.map((key) => {
        const val = typeof art[key] === "string" ? art[key] : "";
        codeTexts.push(val);
        return `${key}=${val}`;
      });
      parts.add(`tool|${fields.join("\0")}`);
    }
    for (const val of Object.values(node)) visit(val);
  };
  visit(parsed);
}

function collectActiveParts(article, scope, st, seedTexts) {
  const parts = new Set();
  const codeTexts = [...seedTexts];
  const rest = [];
  const tool = (el) => isTool(el, article);
  for (const { el, inSap } of sapWalk(article, scope, st, { skip: tool })) {
    const tag = el.tagName.toLowerCase();
    const isToolSection = tool(el);
    if (tag === "script") {
      if (DATA_SCRIPT_TYPES.has(scriptMediaType(el))) {
        collectDataScript(el.textContent || "", attrsOf(el), parts, codeTexts);
      } else {
        parts.add(`script|${attrsOf(el)}|${(el.textContent || "").trim()}`);
        codeTexts.push(el.textContent || "");
      }
    } else if (tag === "noscript") {
      parts.add(`noscript|${attrsOf(el)}|${el.innerHTML.trim()}`);
    } else if (tag === "style") {
      if (leaksAttributes(el.textContent || "")) {
        parts.add(`style|${attrsOf(el)}|${(el.textContent || "").trim()}`);
      }
    } else if (
      ACTIVE_TAGS.has(tag) ||
      (tag === "meta" && el.hasAttribute("http-equiv")) ||
      ((tag === "animate" || tag === "set") && /href/i.test(el.getAttribute("attributeName") || ""))
    ) {
      parts.add(`tag|${tag}|${attrsOf(el)}`);
    }
    for (const attr of el.attributes) {
      const name = attr.name.toLowerCase();
      if (isToolSection && (name === "data-id" || name === "data-type")) continue;
      if (ACTIVE_ATTR.test(name) || (inSap && SAP_ATTRS.has(name)) || isScriptURL(attr.value)) {
        parts.add(`attr|${tag}|${name}|${attr.value}`);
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
  for (const text of codeTexts) scan(text);
  while (queue.length) {
    const name = queue.shift();
    for (const item of byName.get(name) || []) {
      parts.add(`attr|${item.tag}|${item.name}|${item.value}`);
      scan(item.value);
    }
  }
  return parts;
}

// storeCodeMatches reports whether the code the page store would run equals the
// code the saved article carries, per tool id (javascript, html, fallbackHtml)
// and across every other element's active tags, scripts and code attributes.
// Prose, layout and tool state never mismatch.
export function storeCodeMatches(storeValue, article) {
  if (storeValue == null || !article) return false;
  let rendered;
  try {
    rendered = renderFromTags([typeof storeValue === "string" ? storeValue : JSON.stringify(storeValue)]);
  } catch {
    return false;
  }
  const doc = article.ownerDocument ?? document;
  const storeArticle = doc.createElement("article");
  storeArticle.innerHTML = rendered.html;

  const storeToolTexts = [];
  const articleToolTexts = [];
  const storeTools = readTools(storeArticle, storeToolTexts);
  const articleTools = readTools(article, articleToolTexts);
  if (!storeTools || !articleTools || storeTools.size !== articleTools.size) return false;
  for (const [id, want] of articleTools) {
    const got = storeTools.get(id);
    if (!got || got.some((val, i) => val !== want[i])) return false;
  }

  const scope = sapScope(doc.documentElement, article, storeArticle);
  const st = sapStateAt(article, scope);
  const outer = outsideCodeTexts(doc, scope);
  const storeParts = collectActiveParts(storeArticle, scope, st, [...outer, ...storeToolTexts]);
  const articleParts = collectActiveParts(article, scope, st, [...outer, ...articleToolTexts]);
  if (storeParts.size !== articleParts.size) return false;
  for (const part of storeParts) {
    if (!articleParts.has(part)) return false;
  }
  return true;
}

const SAVES = Symbol.for("clay.blockeditor.saves");

/**
 * Make this copy's projection the one every save runs. A page registers one transform,
 * keyed by the snapshot module it registered with, so a code swap changes which copy
 * projects without moving it among the page's other transforms.
 */
export function takeSaves() {
  const slots = (globalThis[SAVES] ??= new WeakMap());
  let slot = slots.get(addDocumentTransform);
  if (!slot) {
    slot = { project: null };
    slots.set(addDocumentTransform, slot);
    addDocumentTransform((clone) => slot.project(clone), { required: true });
  }
  slot.project = projectInto;
}

// A copy that a code swap imports (lib/runtime-swap.js) waits for plugins/page.js copy.start.
if (globalThis[Symbol.for("clay.swap.importing")] !== "clay:blockeditor") takeSaves();
