// What a blocks container is made of, found on demand from the DOM: which element
// is a text block, which one is media, which wrappers travel with a block (its row),
// what a block looks like (its kind), and what a new block copies.
import { host } from "./host.js";

const isInlineNode = (node) => host.RichClay.isInlineNode(node);

export const BLOCKS = '[editable~="blocks"], [clay-editable~="blocks"]';
export const CARD = '[editable~="block"], [clay-editable~="block"]';
const OFF = '[editable~="off"], [clay-editable~="off"]';
// Editor chrome: ClayJS's own, and richclay's toolbar and popovers, which richclay
// places beside the block it edits. Never a block, never a sibling row.
export const CHROME = '[editor-ui], [clay~="editor-ui"], [data-richclay-toolbar], [data-richclay-menu], [data-richclay-dialog], [data-richclay-link-popover], [data-richclay-live], [data-richclay-float]';

// Subtrees the blocks layer never edits, moves or offers a grip in. A field that
// already has an owner (an ordinary editable, a persist control, an authored
// contenteditable, a sortable list) keeps that owner.
const LOCKED = [
  OFF, CHROME, '[clay~="freeze"]', "[hidden]", '[aria-hidden="true"]', "[inert]",
  '[editable]:not([editable~="blocks"]):not([editable~="block"]):not([editable~="off"])',
  '[clay-editable]:not([clay-editable~="blocks"]):not([clay-editable~="block"]):not([clay-editable~="off"])',
  "[richclay]", "[data-richclay]:not([data-richclay-runtime-marker])",
  "[contenteditable]:not([data-richclay-active])", "[persist]", "[sortable]",
  "form", "button", "select", "textarea", "input", "label", "svg", "math", "script", "style",
  "template", "noscript", "iframe", "video", "audio", "canvas", "object", "embed", "nav", "dialog", "map",
].join(", ");

const TABLE_PARTS = new Set(["TABLE", "THEAD", "TBODY", "TFOOT", "TR", "COLGROUP", "COL"]);
const LISTS = new Set(["UL", "OL", "DL", "MENU"]);
const VOID = new Set(["AREA", "BASE", "BR", "COL", "EMBED", "HR", "IMG", "INPUT", "LINK", "META", "PARAM", "SOURCE", "TRACK", "WBR"]);
// Text blocks that stay blocks when emptied, so an empty paragraph left by Enter is
// still a paragraph. A <td> is not among them: an empty cell is an email spacer.
const TEXT_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "DT", "DD", "BLOCKQUOTE", "FIGCAPTION", "PRE", "CAPTION", "ADDRESS", "SUMMARY", "LEGEND"]);
// A row never climbs into these: a list or a quote holds its own rows, and a section
// holding one paragraph is a section, not that paragraph's wrapper.
const STOP_CLIMB = new Set(["UL", "OL", "DL", "MENU", "BLOCKQUOTE", "BODY", "MAIN", "SECTION", "ARTICLE", "ASIDE", "HEADER", "FOOTER", "FIGURE", "DETAILS", "FIELDSET"]);
// Rows that cannot be copied beside themselves: a new one would be a new column, a
// second caption or a second summary. Enter there is a line break.
const SINGLE = new Set(["TD", "TH", "CAPTION", "FIGCAPTION", "SUMMARY", "LEGEND"]);
// Inline wrappers a new block keeps when they wrap all of the example's words. A link
// or a code span is content, not the block's look.
const LOOK = new Set(["SPAN", "FONT", "B", "STRONG", "I", "EM", "U", "S", "SMALL"]);
const BOLD = new Set(["B", "STRONG"]);
const HEADING = /^H[1-6]$/;
const VISIBLE = /[^\s​‌‍﻿]/;

const isElement = (node) => node?.nodeType === 1;
const isBlank = (node) => node.nodeType === 8 || (node.nodeType === 3 && !VISIBLE.test(node.data)) || (isElement(node) && node.matches(CHROME));
const content = (el) => [...el.childNodes].filter((node) => !isBlank(node));
export const soleElement = (el) => {
  const nodes = content(el);
  return nodes.length === 1 && isElement(nodes[0]) ? nodes[0] : null;
};
// The row before or after `row`, and a parent's first and last rows, past chrome.
export function siblingRow(row, back) {
  let at = back ? row.previousElementSibling : row.nextElementSibling;
  while (at?.matches(CHROME)) at = back ? at.previousElementSibling : at.nextElementSibling;
  return at;
}
export const firstRow = (parent) => [...parent.children].find((el) => !el.matches(CHROME)) ?? null;
export const lastRow = (parent) => [...parent.children].findLast((el) => !el.matches(CHROME)) ?? null;
const hidden = (el) => {
  const style = el.ownerDocument.defaultView.getComputedStyle(el);
  return style.display === "none" || style.visibility === "hidden";
};

export const isLocked = (el) => el.matches(LOCKED);

export function isTextBlock(el) {
  if (!isElement(el) || el.namespaceURI !== "http://www.w3.org/1999/xhtml") return false;
  if (TABLE_PARTS.has(el.nodeName) || LISTS.has(el.nodeName) || VOID.has(el.nodeName) || isInlineNode(el)) return false;
  if (![...el.childNodes].every(isInlineNode) || el.querySelector("input, iframe")) return false;
  if (VISIBLE.test(el.textContent)) return true;
  if (el.querySelector("img")) return false;
  return TEXT_TAGS.has(el.nodeName) || el.querySelector("br") !== null;
}

// An image that carries no picture a person placed: a tracking pixel or a hidden one.
const isPixel = (img) => {
  const size = (name) => parseFloat(img.getAttribute(name) || img.style[name] || "");
  return size("width") <= 2 || size("height") <= 2 || hidden(img);
};

function isMedia(el) {
  if (el.nodeName === "HR" || el.nodeName === "FIGURE") return true;
  if (el.nodeName === "IMG") return !isPixel(el);
  return el.nodeName === "PICTURE" && el.querySelector("img") !== null;
}

// A linked image, or an <img> inside its <picture>, is one media block.
function mediaRoot(el) {
  let at = el;
  while (["A", "PICTURE"].includes(at.parentElement?.nodeName) && soleElement(at.parentElement) === at) at = at.parentElement;
  return at;
}

// A media block's outermost element: the media itself, or the link that holds only it
// (a linked image, a linked <picture>), which is not media on its own.
function isMediaRoot(el) {
  const inner = el.nodeName === "A" ? soleElement(el) : el;
  return Boolean(inner) && isMedia(inner) && mediaRoot(inner) === el;
}

// The block under a click or a caret: { block, media } or null. Walks to the
// container, so a block inside a locked subtree is never returned.
export function blockOf(target, container) {
  let found = null;
  let el = isElement(target) ? target : target?.parentElement;
  for (; el && el !== container; el = el.parentElement) {
    if (isLocked(el)) return null;
    if (isTextBlock(el)) found = { block: el, media: false };
    else if (isMedia(el) && !(found && !found.media)) found = { block: mediaRoot(el), media: true };
  }
  return el === container ? found : null;
}

// The block plus every wrapper that holds only it: a single-cell table row, a
// one-child <div>, an <a> around an image. The climb stops at a parent with more
// than one child, at a card, at a locked or list-like parent and at the container.
export function rowOf(block, container) {
  let row = block;
  for (let parent = row.parentElement; parent && parent !== container; parent = parent.parentElement) {
    if (STOP_CLIMB.has(parent.nodeName) || parent.matches(CARD) || isLocked(parent) || soleElement(parent) !== row) break;
    row = parent;
  }
  return row;
}

// What moves, duplicates and deletes: the card a block sits in, else its row.
export function unitOf(block, container) {
  const card = block.closest(CARD);
  return card && card !== container && container.contains(card) ? card : rowOf(block, container);
}

export const canRepeat = (row) => !SINGLE.has(row.nodeName);

// What the layer moves, duplicates, copies and deletes whole: a card, or the row a
// block sits at the top of. Never one in a locked or hidden subtree, and never one
// that cannot repeat beside itself (a cell, a caption).
export function isUnit(el, container) {
  if (!isElement(el) || el === container || !container.contains(el) || !canRepeat(el) || hidden(el)) return false;
  for (let at = el; at !== container; at = at.parentElement) if (isLocked(at)) return false;
  if (el.matches(CARD)) return true;
  const top = atTop(el);
  return Boolean(top) && unitOf(top.block, container) === el;
}

// The units beside `unit` in its parent, itself included, in order: where a move or
// a drag may put it.
export const siblingUnits = (unit, container) => [...unit.parentElement.children].filter((el) => isUnit(el, container));

// The text block a unit opens on: the one at its top, else its first. Null for media.
export function firstTextBlock(unit) {
  const top = atTop(unit);
  if (top) return top.media ? null : top.block;
  return blocksIn(unit).find((entry) => !entry.media)?.block ?? null;
}

// The inline wrappers that hold all of a block's words, outermost first. A trailing
// <br> is the empty line's placeholder, not content.
export function lookOf(block) {
  const chain = [];
  for (let at = block; ; ) {
    const nodes = content(at).filter((node, i, all) => !(node.nodeName === "BR" && i === all.length - 1 && all.length > 1));
    const next = nodes.length === 1 ? nodes[0] : null;
    if (!isElement(next) || !LOOK.has(next.nodeName)) return chain;
    chain.push(next);
    at = next;
  }
}

const weightOf = (block, chain) => {
  if (chain.some((el) => BOLD.has(el.nodeName))) return 700;
  const weight = block.ownerDocument.defaultView.getComputedStyle(chain.at(-1) ?? block).fontWeight;
  return weight === "bold" || weight === "bolder" ? 700 : parseInt(weight, 10) || 400;
};

// The look of a block: its tag and classes, plus computed size and weight when the
// tag does not already say heading. An email's styled heading cell and its body cell
// share a tag and differ here.
export function kindOf(block) {
  const classes = [...block.classList].filter((name) => !name.startsWith("richclay-")).sort();
  const base = [block.localName, ...classes].join(".");
  if (HEADING.test(block.nodeName)) return base;
  const chain = lookOf(block);
  const face = block.ownerDocument.defaultView.getComputedStyle(chain.at(-1) ?? block);
  return `${base}|${face.fontSize}|${weightOf(block, chain)}`;
}

// A block whose only content is one link: an email or landing page button.
export function isButton(block) {
  const at = lookOf(block).at(-1) ?? block;
  const only = soleElement(at);
  return only?.nodeName === "A" && VISIBLE.test(only.textContent);
}

export function isHeadingLike(block) {
  if (HEADING.test(block.nodeName) || block.getAttribute("role") === "heading") return true;
  return block.nodeName !== "LI" && weightOf(block, lookOf(block)) >= 600;
}

// Paragraph-like: a text block a new paragraph may copy.
export const isProse = (block, container) =>
  !isHeadingLike(block) && !isButton(block) && block.nodeName !== "PRE" && block.nodeName !== "LI" && canRepeat(rowOf(block, container));

// Every block in the container in document order, found on demand. Locked and hidden
// subtrees are skipped whole, a text block's inside is never entered, and an image
// inside a figure is part of the figure.
export function blocksIn(container) {
  const walker = container.ownerDocument.createTreeWalker(container, 1, {
    acceptNode(el) {
      if (isLocked(el) || hidden(el)) return 2;
      if (isTextBlock(el)) return 1;
      if (isMediaRoot(el) && !el.parentElement.closest("figure")) return 1;
      return 3;
    },
  });
  const out = [];
  for (let el = walker.nextNode(); el; el = walker.nextNode()) {
    const media = !isTextBlock(el);
    out.push({ block: el, media });
    if (el.nodeName !== "FIGURE") walker.currentNode = lastDescendant(el);
  }
  return out;
}
const lastDescendant = (el) => {
  let at = el;
  while (at.lastElementChild) at = at.lastElementChild;
  return at;
};

// The kind that follows a heading on this page: the most common prose kind directly
// after a heading-like block. Null when the page never shows one.
export function followerKind(blocks, container) {
  const counts = new Map();
  blocks.forEach((entry, i) => {
    const next = blocks[i + 1];
    if (entry.media || !next || next.media || !isHeadingLike(entry.block) || !isProse(next.block, container)) return;
    const kind = kindOf(next.block);
    counts.set(kind, (counts.get(kind) || 0) + 1);
  });
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// The outer tag family a row needs from its parent: a row among rows, an item among
// items, anything else among flow content.
export const family = (row) => (row.nodeName === "TR" ? "TR" : row.nodeName === "LI" ? "LI" : /^D[TD]$/.test(row.nodeName) ? "DL" : "FLOW");

// After a first child, the second one of the same kind: a first child often has its
// top margin zeroed by the page's CSS, and a copy placed second would collapse.
function preferSecond(row, block) {
  if (firstRow(row.parentElement) !== row) return { row, block };
  const next = siblingRow(row, false);
  const nextBlock = next && blockAtTop(next);
  return nextBlock && kindOf(nextBlock) === kindOf(block) ? { row: next, block: nextBlock } : { row, block };
}

// The block a row holds under its single-child wrappers, text or media.
export function atTop(row) {
  for (let at = row; at; at = soleElement(at)) {
    if (isTextBlock(at)) return { block: at, media: false };
    if (isMedia(at)) return { block: mediaRoot(at), media: true };
  }
  return null;
}
export const blockAtTop = (row) => {
  const top = atTop(row);
  return top && !top.media ? top.block : null;
};

// The example a new block after `block` copies. Prose and list items copy
// themselves. A heading, a button or a bold label is followed by proseAfter().
export function exampleAfter(block, container) {
  const row = rowOf(block, container);
  if (isProse(block, container) || family(row) === "LI" || family(row) === "DL") return preferSecond(row, block);
  return proseAfter(row, block, container);
}

// The prose a new row after `row` copies: the prose block right after it, else the
// nearest block of the kind that follows headings on this page, else the nearest
// prose block to `block`, else nothing (null): a bare <p>.
export function proseAfter(row, block, container) {
  const sibling = siblingRow(row, false);
  const next = sibling && blockAtTop(sibling);
  if (next && isProse(next, container)) return { row: rowOf(next, container), block: next };
  const blocks = blocksIn(container);
  return proseNear(block, container, blocks, followerKind(blocks, container));
}

// Every block, nearest to `block` first in reading order.
function byDistance(blocks, block) {
  const at = blocks.findIndex((entry) => entry.block === block || entry.block.contains(block) || block.contains(entry.block));
  return blocks.map((entry, i) => ({ ...entry, distance: Math.abs(i - at) })).sort((a, b) => a.distance - b.distance);
}

// The prose block nearest to `block` in reading order, of the `wanted` kind when the
// page has one.
function proseNear(block, container, blocks = blocksIn(container), wanted = null) {
  const near = byDistance(blocks, block).filter((entry) => !entry.media && isProse(entry.block, container));
  const pick = (wanted && near.find((entry) => kindOf(entry.block) === wanted)) || near[0];
  return pick ? preferSecond(rowOf(pick.block, container), pick.block) : null;
}

// The image a press on a media block meant: the <img> pressed, else the block's
// first. Null for a rule.
export function imageIn(block, target = null) {
  const pressed = target?.closest?.("img");
  if (pressed && block.contains(pressed)) return pressed;
  return block.nodeName === "IMG" ? block : block.querySelector("img");
}

// An image's frame (the <picture> around it, else the image) and the link around it
// inside its blocks container, or null. `own` says whether that link holds the frame
// alone; a link that holds more (a card that is one link) belongs to what it wraps.
export function imageParts(img) {
  const container = img.parentElement?.closest(BLOCKS);
  const frame = img.parentElement?.nodeName === "PICTURE" ? img.parentElement : img;
  const found = img.closest("a");
  const link = found && found !== container && container?.contains(found) ? found : null;
  return { frame, link, own: Boolean(link) && soleElement(link) === frame && !link.textContent.trim() };
}

// The example a new image row copies: the media block with an image nearest to
// `block` in reading order, with its row. Null on a page that shows no image.
export function imageNear(block, container) {
  const pick = byDistance(blocksIn(container), block).find((entry) => entry.media && imageIn(entry.block));
  return pick ? { row: rowOf(pick.block, container), block: pick.block } : null;
}

// A text block a structural undo step may hold, in the page or not: undo asks about
// a removed row's nodes with the parent they left.
export function isBlockField(node, parent = null) {
  if (node?.nodeType !== 1 || !isTextBlock(node) || isLocked(node)) return false;
  let at = node.parentElement ?? parent;
  let jumped = !node.parentElement;
  while (at) {
    if (at.matches(BLOCKS)) return true;
    if (isLocked(at)) return false;
    if (!at.parentElement && !jumped && parent) {
      at = parent;
      jumped = true;
    } else at = at.parentElement;
  }
  return false;
}

const URL_REF = /url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g;
const ID_LISTS = new Set(["for", "headers", "aria-controls", "aria-describedby", "aria-labelledby"]);

// An attribute's value with each id it points at passed through `to`, which answers the
// new id or undefined to leave it: url(#id) in any attribute or style, a "#id" link, and
// the id lists of a label, a table cell and ARIA.
function retarget({ name, value }, to) {
  if (name === "href" || name === "xlink:href") return value.startsWith("#") && to(value.slice(1)) ? `#${to(value.slice(1))}` : value;
  if (ID_LISTS.has(name)) {
    const ids = value.trim().split(/\s+/);
    return ids.some((id) => to(id)) ? ids.map((id) => to(id) ?? id).join(" ") : value;
  }
  return value.includes("#") ? value.replace(URL_REF, (match, quote, id) => (to(id) ? `url(${quote}#${to(id)}${quote})` : match)) : value;
}

// Every copy is a new node: a fresh data-id on each copied element that had one, and
// on the root when it is a row. An id the copy points at itself (an SVG gradient, clip
// path or mask, a label's field) gets a fresh value that its references follow, so the
// copy never leans on the original; every other id goes.
export function freshen(root, stamp = true) {
  const elements = [root, ...root.querySelectorAll("*")];
  const owned = new Set(elements.map((el) => el.getAttribute("id")).filter(Boolean));
  const renamed = new Map();
  for (const el of elements) {
    for (const attr of el.attributes) {
      retarget(attr, (id) => {
        if (owned.has(id) && !renamed.has(id)) renamed.set(id, `${id}-${host.newId()}`);
      });
    }
  }
  for (const el of elements) {
    const id = el.getAttribute("id");
    if (id && renamed.has(id)) el.setAttribute("id", renamed.get(id));
    else if (id !== null) el.removeAttribute("id");
    if (renamed.size) {
      for (const attr of [...el.attributes]) {
        const value = retarget(attr, (to) => renamed.get(to));
        if (value !== attr.value) el.setAttributeNS(attr.namespaceURI, attr.name, value);
      }
    }
    if ((stamp && el === root) || el.hasAttribute("data-id")) el.setAttribute("data-id", host.newId());
  }
  return root;
}

const pathTo = (from, to) => {
  const path = [];
  for (let at = to; at !== from; at = at.parentNode) path.unshift([...at.parentNode.childNodes].indexOf(at));
  return path;
};
const follow = (from, path) => path.reduce((at, index) => at.childNodes[index], from);

// Empties a block down to its look: the inline wrappers that held all of its words
// stay, and the innermost holds a <br> so the empty line still shows. Answers the
// element the caret goes in.
export function clearWords(block) {
  const chain = lookOf(block);
  [block, ...chain].forEach((el, i) => {
    for (const node of [...el.childNodes]) if (node !== chain[i]) node.remove();
  });
  const inner = chain.at(-1) ?? block;
  inner.append(block.ownerDocument.createElement("br"));
  return inner;
}

// A copy of `root` with `block`'s words removed. `clean` turns a live node into the
// node as it would save (RichClay.savedClone), so a mounted example copies no editor
// state.
function blank(root, block, clean, stamp) {
  const copy = clean(root);
  const target = follow(copy, pathTo(root, block));
  clearWords(target);
  return { row: freshen(copy, stamp), block: target };
}
export const blankRow = (row, block, clean) => blank(row, block, clean, true);

const paragraph = (doc) => {
  const p = doc.createElement("p");
  p.append(doc.createElement("br"));
  return p;
};

// The new row placed after `row`: a blank copy of the example's row when its tag
// family fits beside `row`, else the example's blank block inside a blank copy of
// `row`'s wrappers. A bare <p> stands in when the page has no example.
export function newRowAfter(row, block, example, clean) {
  if (example && family(example.row) === family(row)) return blank(example.row, example.block, clean, true);
  const inner = example ? blank(example.block, example.block, clean, false).block : paragraph(row.ownerDocument);
  if (block === row) return { row: freshen(inner), block: inner };
  const shell = blank(row, block, clean, true);
  shell.block.replaceWith(inner);
  return { row: shell.row, block: inner };
}
