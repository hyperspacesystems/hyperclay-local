// The structural edits of a blocks container. Each works on the DOM alone, runs
// inside the caller's undo commit, and answers where the caret goes next as
// { block, offset } (a character count into the block, which survives an undo
// rewriting the block's text), or { select } for a neighbour to highlight, or
// null when the key is not this layer's.
import { host } from "./host.js";
import { atTop, blankRow, blocksIn, canRepeat, clearWords, exampleAfter, family, firstRow, freshen, imageIn, imageParts, isLocked, kindOf, lastRow, lookOf, newRowAfter, proseAfter, rowOf, siblingRow, soleElement, unitOf } from "./rules.js";

const clean = (node) => host.RichClay.savedClone(node);
const VISIBLE = /[^\s​﻿]/;
const MEDIA = "img, hr, input, iframe, svg, video, audio, canvas, object, embed";
// Containers a row may leave with Enter on an empty last row, as a list item does.
const LEAVES = new Set(["UL", "OL", "BLOCKQUOTE"]);

const holdsSomething = (el) => VISIBLE.test(el.textContent) || el.querySelector(MEDIA) !== null;

// The caret as a character count into a block, and back.
export function textOffset(block, node, offset) {
  const range = block.ownerDocument.createRange();
  range.selectNodeContents(block);
  range.setEnd(node, offset);
  return range.toString().length;
}

export function pointAt(block, offset) {
  const walker = block.ownerDocument.createTreeWalker(block, 4);
  let left = Math.max(0, offset);
  let last = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (left <= node.data.length) return { node, offset: left };
    left -= node.data.length;
    last = node;
  }
  if (last) return { node: last, offset: last.data.length };
  // An empty block: inside its look, so the first letter typed wears it.
  return { node: lookOf(block).at(-1) ?? block, offset: 0 };
}

// Removes a row, the link or <picture> that held only it, and the list or quote it
// leaves empty.
function removeRow(row, container) {
  let parent = row.parentElement;
  row.remove();
  while (parent !== container && (parent.nodeName === "A" || parent.nodeName === "PICTURE") && !parent.firstElementChild && !parent.textContent.trim()) {
    const emptied = parent;
    parent = parent.parentElement;
    emptied.remove();
  }
  if (LEAVES.has(parent.nodeName) && !firstRow(parent) && parent !== container) rowOf(parent, container).remove();
}

// After a cut, each half drops the inline wrappers the cut split and left empty: the
// last-child chain of the upper half (`end`) and the first-child chain of the lower.
// An icon, an anchor or any other empty element the cut never touched stays. A half
// with no words left keeps its look and a <br>, so it still shows a line.
function tidy(block, end) {
  if (!holdsSomething(block)) {
    clearWords(block);
    return;
  }
  const chain = [];
  for (let at = end ? block.lastChild : block.firstChild; at?.nodeType === 1; at = end ? at.lastChild : at.firstChild) {
    if (at.matches(`br, ${MEDIA}`) || !host.RichClay.isInlineNode(at)) break;
    chain.push(at);
  }
  for (const el of chain.reverse()) {
    if (el.textContent === "" && !el.querySelector(`br, ${MEDIA}`)) el.remove();
  }
}

// Enter in a <pre> is a newline. One that ends the block shows no line until a
// second follows it.
function newline(block, range) {
  const doc = block.ownerDocument;
  range.deleteContents();
  const text = doc.createTextNode("\n");
  range.insertNode(text);
  const rest = doc.createRange();
  rest.selectNodeContents(block);
  rest.setStartAfter(text);
  if (rest.toString() === "") text.data = "\n\n";
  return { block, offset: textOffset(block, text, 1) };
}

// The rest of the block after the caret becomes a new row of the same look. A
// wrapper the caret was inside is copied into both halves (a bold phrase stays bold
// on both sides); each copy drops its id and gets a new data-id.
function split(block, row, range) {
  if (!range.collapsed) range.deleteContents();
  const tail = block.ownerDocument.createRange();
  tail.setStart(range.startContainer, range.startOffset);
  tail.setEnd(block, block.childNodes.length);
  let depth = 0;
  for (let at = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentNode; at && at !== block; at = at.parentNode) depth++;
  const moved = tail.extractContents();
  for (let copy = moved.firstChild, i = 0; i < depth && copy?.nodeType === 1; i++, copy = copy.firstChild) {
    copy.removeAttribute("id");
    if (copy.hasAttribute("data-id")) copy.setAttribute("data-id", host.newId());
  }
  const made = blankRow(row, block, clean);
  made.block.replaceChildren(moved);
  tidy(block, true);
  tidy(made.block, false);
  row.after(made.row);
  return { block: made.block, offset: 0 };
}

// Enter on the empty last item of a list (or last paragraph of a quote) leaves it:
// the item goes, and a paragraph like the page's own follows the list.
function leave(row, block, container) {
  const list = row.parentElement;
  const listRow = rowOf(list, container);
  const made = newRowAfter(listRow, list, proseAfter(listRow, block, container), clean);
  listRow.after(made.row);
  removeRow(row, container);
  return { block: made.block, offset: 0 };
}

export function enter(block, container, range, { atStart, atEnd }) {
  if (block.nodeName === "PRE") return newline(block, range);
  const row = rowOf(block, container);
  if (!canRepeat(row)) return null;
  const parent = row.parentElement;
  if (LEAVES.has(parent.nodeName) && parent !== container && row === lastRow(parent) && !holdsSomething(block)) return leave(row, block, container);
  if (range.collapsed && atEnd) {
    const made = newRowAfter(row, block, exampleAfter(block, container), clean);
    row.after(made.row);
    return { block: made.block, offset: 0 };
  }
  if (range.collapsed && atStart && holdsSomething(block)) {
    row.before(blankRow(row, block, clean).row);
    return { block, offset: 0 };
  }
  return split(block, row, range);
}

// The block beside `row` across its parent: the block the sibling row holds, or
// the last (back) or first block inside a sibling that holds several (a list, a
// card). Null when there is no sibling, or it is locked or holds no block.
function beside(row, back) {
  const sibling = siblingRow(row, back);
  if (!sibling || isLocked(sibling)) return null;
  const top = atTop(sibling);
  if (top) return { ...top, nested: false };
  const inside = blocksIn(sibling);
  const entry = back ? inside.at(-1) : inside[0];
  return entry ? { ...entry, nested: true } : null;
}

// What Backspace or Delete removes when it lands on `other`: its unit, unless that
// unit also holds the block the caret is in. A cell that cannot repeat is never
// removed.
function removable(other, block, container) {
  const unit = unitOf(other, container);
  const target = unit.contains(block) ? rowOf(other, container) : unit;
  return canRepeat(target) ? target : null;
}

// Drops the <br> that held an empty line open, once words are joined after it.
function dropPlaceholder(block) {
  const inner = lookOf(block).at(-1) ?? block;
  if (inner.lastChild?.nodeName === "BR") inner.lastChild.remove();
}

// A copy of `from`'s words goes to the end of `into`, inside `into`'s look when both
// wear the same one, and `from`'s row goes whole. Copied rather than moved, so the
// step is a change to one block's content and a removal of the other row, and undo
// puts the row back exactly as it was. `into` must be the mounted block, so the page's
// undo records the words it gains as that block's content.
export function join(into, from, container) {
  dropPlaceholder(into);
  const offset = into.textContent.length;
  const a = lookOf(into);
  const b = lookOf(from);
  const same = a.length === b.length && a.every((el, i) => el.cloneNode(false).isEqualNode(b[i].cloneNode(false)));
  const source = clean(same ? (b.at(-1) ?? from) : from);
  dropPlaceholder(source);
  (same ? (a.at(-1) ?? into) : into).append(...source.childNodes);
  removeRow(rowOf(from, container), container);
  return { block: into, offset };
}

// Backspace at the start of `block` (back) or Delete at its end. An empty block goes
// and the caret moves to its neighbour. A neighbour of the same kind joins: the answer
// is { join: [into, from] } for the caller to mount `into` and run join(). An image,
// a divider or a block of another kind is highlighted first and removed by the next
// press. Answers { stay: true } when the key should do nothing at all. A held key
// (`repeat`) still joins and removes an empty block, but never highlights or
// removes a neighbour: it stops at the block's edge until the key is pressed again.
export function edge(block, container, back, selected, repeat = false) {
  const row = rowOf(block, container);
  const other = beside(row, back);
  if (!other || !canRepeat(row)) return { stay: true };
  if (!holdsSomething(block)) {
    if (repeat && other.media) return { stay: true };
    removeRow(row, container);
    if (other.media) return { select: removable(other.block, block, container) };
    return { block: other.block, offset: back ? other.block.textContent.length : 0 };
  }
  const target = removable(other.block, block, container);
  if (target && target === selected) {
    if (repeat) return { stay: true };
    removeRow(target, container);
    return { block, offset: back ? 0 : block.textContent.length };
  }
  if (!other.media && !other.nested && kindOf(other.block) === kindOf(block)) {
    return { join: back ? [other.block, block] : [block, other.block] };
  }
  return target && !repeat ? { select: target } : { stay: true };
}

// The selected unit, removed by Backspace or Delete with no block mounted.
export function removeUnit(unit, container) {
  removeRow(unit, container);
}

// A copy of the unit right after it: no id, fresh data-ids, no editor state.
export function duplicate(unit) {
  const copy = freshen(clean(unit));
  unit.after(copy);
  return copy;
}

// Rows from a blocks clipboard, each made a new node, go after `unit` in order.
// Answers the last.
export function insertRows(unit, rows) {
  let at = unit;
  for (const row of rows) {
    at.after(freshen(row));
    at = row;
  }
  return at;
}

// Pasted words: each newline inside a paragraph is a line break.
// A pasted paragraph as nodes: plain text with its line breaks, or a copy of the
// fragment the clipboard's HTML made.
function words(doc, text) {
  if (typeof text !== "string") return doc.importNode(text, true);
  const out = doc.createDocumentFragment();
  text.split("\n").forEach((line, i) => {
    if (i) out.append(doc.createElement("br"));
    out.append(line);
  });
  return out;
}

// Plain text of several paragraphs pasted at the caret in `block`: the first goes in
// at the caret, each later one is a new block of the kind Enter would make there, and
// the last one joins the words that followed the caret. The first and the last go in
// together and the block splits between them, so every row is whole before it enters
// the page and undo records one insertion per row. Answers the caret: the end of the
// last paragraph.
const lengthOf = (paragraph) => (typeof paragraph === "string" ? paragraph.replaceAll("\n", "") : paragraph.textContent).length;

export function pasteParagraphs(block, container, range, paragraphs) {
  const doc = block.ownerDocument;
  const row = rowOf(block, container);
  const example = exampleAfter(block, container);
  range.deleteContents();
  const rest = doc.createRange();
  rest.setStart(range.startContainer, range.startOffset);
  rest.setEnd(block, block.childNodes.length);
  const joins = holdsSomething(rest.cloneContents());
  if (!holdsSomething(block)) dropPlaceholder(block);
  const lead = words(doc, paragraphs[0]);
  const leadEnd = lead.lastChild;
  if (joins) lead.append(words(doc, paragraphs.at(-1)));
  range.insertNode(lead);
  let tail = null;
  if (joins) {
    const cut = doc.createRange();
    cut.setStartAfter(leadEnd);
    tail = split(block, row, cut).block;
  }
  let last = { row, block };
  for (const text of paragraphs.slice(1, joins ? -1 : undefined)) {
    const made = newRowAfter(last.row, last.block, example, clean);
    (lookOf(made.block).at(-1) ?? made.block).replaceChildren(words(doc, text));
    last.row.after(made.row);
    last = made;
  }
  if (tail) return { block: tail, offset: lengthOf(paragraphs.at(-1)) };
  return { block: last.block, offset: last.block.textContent.length };
}

// A new picture in an image's place: the new address, with every other size of the
// old picture (srcset, sizes, a <picture>'s sources) gone. Width, height and the
// description stay.
export function setSource(img, src) {
  img.setAttribute("src", src);
  img.removeAttribute("srcset");
  img.removeAttribute("sizes");
  if (img.parentElement?.nodeName === "PICTURE") for (const source of img.parentElement.querySelectorAll("source")) source.remove();
}

// The link around an image: `href` set on the one it has, else a new link around its
// frame. An empty `href` takes the link away and keeps what it held.
export function setLink(img, href) {
  const { frame, link, own } = imageParts(img);
  if (link && !own) return;
  if (!href) return link?.replaceWith(...link.childNodes);
  if (link) return link.setAttribute("href", href);
  const wrap = img.ownerDocument.createElement("a");
  wrap.setAttribute("href", href);
  frame.replaceWith(wrap);
  wrap.append(frame);
}

// A copied picture made new: it shows `src` with no description and links nowhere,
// any other picture in the copy (a figure of two) goes, and a figure's caption is
// emptied. Answers the copy's new root, which is the picture when the copy was its link.
function blankImage(copy, src) {
  const img = imageIn(copy);
  const frameOf = (at) => (at.parentElement?.nodeName === "PICTURE" ? at.parentElement : at);
  const linkOf = (frame) => (frame.parentElement?.nodeName === "A" && soleElement(frame.parentElement) === frame && !frame.parentElement.textContent.trim() ? frame.parentElement : null);
  for (const other of [...copy.querySelectorAll("img")]) {
    if (other === img) continue;
    const frame = frameOf(other);
    (linkOf(frame) ?? frame).remove();
  }
  setSource(img, src);
  img.setAttribute("alt", "");
  for (const caption of copy.querySelectorAll("figcaption")) clearWords(caption);
  const frame = frameOf(img);
  const link = linkOf(frame);
  if (!link) return copy;
  if (link === copy) {
    frame.remove();
    return frame;
  }
  link.replaceWith(frame);
  return copy;
}

// A new image row to place beside `row`, showing `src`: a blank copy of the example's
// row when its tag family fits there, else the example's picture inside a blank copy
// of `row`'s wrappers. A bare <img> stands in when the page has no example.
export function imageRow(row, block, example, src) {
  if (example && family(example.row) === family(row)) return freshen(blankImage(clean(example.row), src));
  const doc = row.ownerDocument;
  const media = example ? freshen(blankImage(clean(example.block), src), false) : blankImage(doc.createElement("img"), src);
  if (block === row && family(row) === "FLOW") return freshen(media);
  const shell = blankRow(row, block, clean);
  if (shell.block === shell.row) shell.row.replaceChildren(media);
  else shell.block.replaceWith(media);
  return shell.row;
}
