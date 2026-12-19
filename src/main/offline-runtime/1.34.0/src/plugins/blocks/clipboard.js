// The blocks clipboard: what a copy of a unit writes and what a paste reads back. The
// HTML flavor wraps the unit's saved form in <div data-clay-blocks>, so only blocks
// copied from a blocks page paste as blocks. A table row also travels inside
// <table data-clay-rows>, because the HTML parser drops a <tr> outside a table.
import { host } from "./host.js";
import { atTop, blocksIn } from "./rules.js";

const MARKER = "data-clay-blocks";
const ROWS = "data-clay-rows";

export function clipboardHTML(unit) {
  const doc = unit.ownerDocument;
  const marker = doc.createElement("div");
  marker.setAttribute(MARKER, "");
  let into = marker;
  if (unit.nodeName === "TR") {
    const table = doc.createElement("table");
    table.setAttribute(ROWS, "");
    marker.append(table);
    into = table.createTBody();
  }
  into.append(host.RichClay.savedClone(unit));
  return marker.outerHTML;
}

const textOf = (block) => (block.nodeName === "PRE" ? block.textContent : block.textContent.replace(/\s+/g, " ").trim());

// The plain-text flavor: one paragraph per text block.
export function unitText(unit) {
  const top = atTop(unit);
  return (top ? [top] : blocksIn(unit)).filter((entry) => !entry.media).map((entry) => textOf(entry.block)).filter(Boolean).join("\n\n");
}

// The rows a blocks clipboard holds, or null for any other HTML. Any site can write
// the marker, so the rows are sanitized: they keep the markup a block wears and lose
// scripts, event handlers and javascript: links.
export function rowsFrom(html) {
  if (!html?.includes(MARKER)) return null;
  const fragment = window.DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true, ADD_ATTR: ["editable", "clay-editable", "target"], FORBID_TAGS: ["style", "form"] });
  const marker = fragment.querySelector(`[${MARKER}]`);
  if (!marker) return null;
  const table = marker.querySelector(`:scope > table[${ROWS}]`);
  return table ? [...table.rows] : [...marker.children];
}

// Plain text split at its blank lines, or null when it holds one paragraph.
export function paragraphsOf(text) {
  const paragraphs = (text ?? "").replace(/\r\n?/g, "\n").split(/\n[ \t]*\n/).map((part) => part.trim()).filter(Boolean);
  return paragraphs.length > 1 ? paragraphs : null;
}

// Where one paragraph of HTML copied from another page or app ends and the next begins.
const PARAGRAPH = "address, article, aside, blockquote, dd, div, dl, dt, figcaption, figure, footer, h1, h2, h3, h4, h5, h6, header, li, main, nav, ol, p, section, table, tbody, td, th, thead, tr, ul";
// What each paragraph keeps: its words, line breaks, links, and the formatting
// richclay's own paste keeps. Everything else goes, its words kept.
const WORDS = { ALLOWED_TAGS: ["a", "b", "strong", "i", "em", "u", "s", "code", "sub", "sup", "br"], ALLOWED_ATTR: ["href", "title"], RETURN_DOM_FRAGMENT: true };
const VISIBLE = /[^\s\u200B\uFEFF]/;
const SPACE = /[ \t\n\r\f]+/g;

// HTML copied from another page or app, as one fragment per paragraph, or null when it
// holds one paragraph (richclay's own paste takes that) or is code laid out line by line.
// Bold and italic written as styles (Google Docs) become <b> and <i>, and a wrapper
// that holds paragraphs (Google Docs' outer <b>) is not formatting.
export function paragraphsFromHTML(html) {
  const body = new DOMParser().parseFromString(html, "text/html").body;
  const styled = [...body.querySelectorAll("[style]")];
  if (body.querySelector("pre") || styled.some((el) => /white-space\s*:\s*pre/i.test(el.getAttribute("style")))) return null;
  for (const el of styled) styleAsTags(el);
  const runs = [];
  let run = null;
  const flush = () => {
    if (run) runs.push(run);
    run = null;
  };
  const walk = (parent) => {
    for (const node of [...parent.childNodes]) {
      if (node.nodeType === 1 && (node.matches(PARAGRAPH) || node.querySelector(PARAGRAPH))) {
        flush();
        walk(node);
        flush();
      } else {
        (run ??= body.ownerDocument.createElement("div")).append(node.cloneNode(true));
      }
    }
  };
  walk(body);
  flush();
  const paragraphs = runs.map((holder) => tidy(window.DOMPurify.sanitize(holder.innerHTML, WORDS))).filter((fragment) => VISIBLE.test(fragment.textContent));
  return paragraphs.length > 1 ? paragraphs : null;
}

function styleAsTags(el) {
  const style = el.getAttribute("style");
  const weight = /font-weight\s*:\s*([a-z0-9]+)/i.exec(style)?.[1].toLowerCase();
  const bold = weight === "bold" || weight === "bolder" || Number(weight) >= 600;
  const strong = el.localName === "b" || el.localName === "strong";
  if (strong && (weight === "normal" || Number(weight) <= 400)) {
    el.replaceWith(...el.childNodes);
    return;
  }
  const italic = /font-style\s*:\s*italic/i.test(style) && el.localName !== "i" && el.localName !== "em";
  for (const tag of [bold && !strong && "b", italic && "i"].filter(Boolean)) {
    const wrap = el.ownerDocument.createElement(tag);
    wrap.append(...el.childNodes);
    el.append(wrap);
  }
}

// A paragraph's spacing as the page would show it, with no line breaks at its edges.
function tidy(fragment) {
  const walker = fragment.ownerDocument.createTreeWalker(fragment, 4);
  const texts = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node);
  for (const text of texts) text.data = text.data.replace(SPACE, " ");
  for (const text of texts) if ((text.data = text.data.trimStart())) break;
  for (const text of texts.reverse()) if ((text.data = text.data.trimEnd())) break;
  const blank = (node) => node && (node.nodeName === "BR" || (node.nodeType === 3 && !node.data));
  while (blank(fragment.firstChild)) fragment.firstChild.remove();
  while (blank(fragment.lastChild)) fragment.lastChild.remove();
  return fragment;
}
