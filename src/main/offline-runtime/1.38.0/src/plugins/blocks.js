// editable="blocks": edit a finished page as it is. One richclay inline editor at a
// time, mounted on the block a person clicks; Enter, Backspace, Delete and the arrows
// at a block's edge make, join and leave blocks, each one step of the page's undo
// history. Escape selects the unit a block moves with (its card or its row), and the
// keys, the clipboard, the grip and the grip's menu duplicate, copy, move and delete a
// unit whole. A press on an image opens its popover, and a file dropped or pasted on
// the page replaces an image or lands as a new one (./blocks/image.js). Under a
// finger, a bar on top of the keyboard holds the unit's actions (./blocks/phone-bar.js).
// Nothing scans or rewrites the page on open: blocks are found on demand, walking up
// from a click or a caret (./blocks/rules.js).
import { startsAtImport } from "../core/is-edit-mode.js";
import { createMenu } from "../ui/bevel-menu.js";
import { startDrag } from "../ui/drag-gesture.js";
import { say } from "../ui/toast-lazy.js";
import { borrow, host } from "./blocks/host.js";
import { BLOCKS, CHROME, atTop, blockOf, blocksIn, canRepeat, clearWords, family, firstTextBlock, imageIn, imageNear, isBlockField, isLocked, isUnit, lookOf, rowOf, siblingRow, siblingUnits, unitOf } from "./blocks/rules.js";
import { duplicate, edge, enter, imageRow, insertRows, join, pasteParagraphs, pointAt, removeUnit, setLink, setSource, textOffset } from "./blocks/edit.js";
import { clipboardHTML, paragraphsFromHTML, paragraphsOf, rowsFrom, unitText } from "./blocks/clipboard.js";
import { aspectOf, canStore, createImagePanel, imageFile, store } from "./blocks/image.js";
import { createOverlay } from "./blocks/overlay.js";
import { createPhoneBar } from "./blocks/phone-bar.js";

const TOOLBAR = ["bold", "italic", "code", "link"];
const ARROWS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
const MODIFIERS = new Set(["Shift", "Meta", "Control", "Alt", "CapsLock"]);
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const CLIPBOARD_KEYS = new Set(["c", "x", "v"]);

const inChrome = (event) => event.composedPath().some((node) => node.nodeType === 1 && node.matches(CHROME));
const tokensOf = (container) => (container.getAttribute("editable") ?? container.getAttribute("clay-editable") ?? "").split(/\s+/);
const optionsFor = (container) => ({ inline: true, keepTextShape: true, toolbarOnSelect: true, toolbar: tokensOf(container).includes("no-toolbar") ? false : TOOLBAR });
// Cmd on a Mac and Ctrl elsewhere, Shift exactly as asked, and no Alt.
const chord = (event, shift) => (MAC ? event.metaKey : event.ctrlKey) && event.shiftKey === shift && !event.altKey;
const bare = (event) => !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey;
const coarse = () => window.matchMedia?.("(pointer: coarse)").matches === true;
// The blocks container a unit sits in, or null once it has left the page.
const containerOf = (el) => (el?.isConnected ? el.parentElement?.closest(BLOCKS) ?? null : null);

// Moving the editor from one block to another is not an edit: the mount, the strip
// and the zero-width cleanup Squire does on blur stay out of history.
const quietly = (fn) => {
  const hub = window.clay?.Mutation;
  if (typeof hub?.pause !== "function") return fn();
  hub.pause();
  try {
    return fn();
  } finally {
    hub.resume();
  }
};

// The undo commit for one structural step, and the id of the entry it made (null
// when it changed nothing, or the page has no undo).
function step(label, fn) {
  const undo = window.clay?.undo;
  if (typeof undo?.commit !== "function") return { result: fn(), id: null };
  const before = undo.history.at(-1)?.id ?? null;
  let result;
  undo.commit(label, () => { result = fn(); });
  const id = undo.history.at(-1)?.id ?? null;
  return { result, id: id !== before ? id : null };
}

function caretOffset(block) {
  const selection = block.ownerDocument.getSelection();
  if (!selection?.rangeCount || !block.contains(selection.anchorNode)) return 0;
  return textOffset(block, selection.anchorNode, selection.anchorOffset);
}

function place(block, point) {
  if (!point) return;
  block.ownerDocument.getSelection()?.collapse(point.node, point.offset);
}

// The caret position under a screen point, inside `block`, or null.
function pointUnder(block, x, y) {
  const doc = block.ownerDocument;
  const position = doc.caretPositionFromPoint?.(x, y);
  const range = position ? null : doc.caretRangeFromPoint?.(x, y);
  const node = position ? position.offsetNode : range?.startContainer;
  const offset = position ? position.offset : range?.startOffset;
  return node && block.contains(node) ? { node, offset } : null;
}

// Up and Down land in the next block at the caret's own horizontal spot, on its
// last line going up and its first line going down. A browser finds a caret only
// under a point in the window, so a block past its edge (the one after a picture, or
// below the last visible line) comes into view first.
function pointFrom(block, x, up) {
  let box = block.getBoundingClientRect();
  if (!box.height) return null;
  const view = block.ownerDocument.defaultView;
  const line = () => (up ? box.bottom - 2 : box.top + 2);
  if (line() < 0 || line() > view.innerHeight) {
    block.scrollIntoView({ block: "nearest", behavior: "instant" });
    box = block.getBoundingClientRect();
  }
  return pointUnder(block, Math.min(Math.max(x, box.left + 1), box.right - 1), line());
}

// The words of a freshly duplicated block, selected so typing replaces them.
function selectWords(block) {
  const range = block.ownerDocument.createRange();
  range.selectNodeContents(lookOf(block).at(-1) ?? block);
  const selection = block.ownerDocument.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

let session = null;

function createSession(root) {
  return {
    root, admitted: false, block: null, container: null, leaving: null, selected: null, typing: false,
    hover: null, under: null, hovering: 0, gripUnit: null, drag: null, menu: null, releaseMoves: null,
    overlay: null, steps: new Map(), off: [], undo: null, copying: null, image: null, panel: null, bar: null,
  };
}

function mount(record, block, container, point) {
  if (record.block === block) {
    place(block, point);
    return;
  }
  const previous = record.block;
  const previousContainer = record.container;
  const mounted = quietly(() => {
    record.block = block;
    record.container = container;
    const editor = new host.RichClay(block, optionsFor(container));
    if (editor.unsupported) {
      // A block richclay refuses (one holding its own editable field) gets no editor,
      // and the previous block keeps its own.
      host.RichClay.stripElement(block);
      record.block = previous;
      record.container = previousContainer;
      return false;
    }
    block.addEventListener("richclay:unmount", () => gone(record, block), { once: true });
    block.focus({ preventScroll: true });
    place(block, point);
    if (previous) host.RichClay.stripElement(previous);
    return true;
  });
  if (!mounted) return;
  record.typing = true;
  record.hover = null;
  record.overlay?.show("focus", block);
  showTools(record);
  showGrip(record);
}

// The editor went away. When the layer asked (`unmount`), the block is done. Otherwise
// something else ended it: undo removed the block, the page left Edit, or a live sync
// update stripped the editor from the block the person is typing in. A block still on
// the page in an admitted session gets its editor back, with the caret where it was.
function gone(record, block) {
  if (record.block !== block) return;
  const asked = record.leaving === block;
  const offset = asked ? 0 : caretOffset(block);
  record.leaving = null;
  record.block = null;
  record.overlay?.show("focus", null);
  showTools(record);
  showGrip(record);
  if (asked) return;
  queueMicrotask(() => {
    if (!record.admitted || record.block || !block.isConnected) return;
    const container = block.closest(BLOCKS);
    if (container && isBlockField(block)) mount(record, block, container, pointAt(block, offset));
  });
}

function unmount(record) {
  record.typing = false;
  const block = record.block;
  if (!block) return;
  record.leaving = block;
  quietly(() => host.RichClay.stripElement(block));
  gone(record, block);
}

// A key, a press or a step that picks a block or a unit also takes the grip back from
// whatever unit the pointer last passed over.
function select(record, unit) {
  record.selected = unit;
  record.hover = null;
  record.overlay?.show("selected", unit);
  showTools(record);
  showGrip(record);
}

// The unit the keys, the clipboard and the grip act on: the selected one, else the
// unit of the block being typed in. Null when that is not a unit (a cell, a caption).
function current(record) {
  const el = record.selected ?? (record.block && unitOf(record.block, record.container));
  const container = containerOf(el);
  return container && isUnit(el, container) ? el : null;
}

// The grip sits beside the unit the pointer last passed over, else the current unit,
// and holds still while its menu is open or a drag runs. Under a finger it shows only
// beside a selected unit: a phone leaves no margin, so beside the block being typed in
// it would cover the block's first words.
function showGrip(record) {
  if (!record.overlay || record.drag || record.menu?.isOpen) return;
  const typing = coarse() && record.block && !record.selected;
  record.gripUnit = typing ? null : (record.hover?.isConnected && record.hover) || current(record);
  record.overlay.show("grip", record.gripUnit);
}

// The image popover shows while the unit of the image a press or Enter picked stays
// selected. Under a finger, the phone bar shows while a block is typed in or a unit
// is selected, except under the popover, which holds the image's own actions.
function showTools(record) {
  if (!record.overlay) return;
  const img = record.image;
  record.image = img?.isConnected && record.selected?.contains(img) ? img : null;
  const unit = current(record);
  record.panel.show(record.image, Boolean(unit));
  const anchor = coarse() && !record.image ? record.block ?? record.selected : null;
  const units = anchor && unit ? siblingUnits(unit, containerOf(unit)) : [];
  const at = units.indexOf(unit);
  record.bar.show(anchor && { anchor, unit, back: at > 0, on: at >= 0 && at < units.length - 1 });
}

// The unit a press on media selects: its unit when that can repeat, else the media
// block itself (an image in a table cell).
function mediaUnit(target) {
  const container = target.closest(BLOCKS);
  const hit = container && blockOf(target, container);
  if (!hit?.media) return null;
  const unit = unitOf(hit.block, container);
  return canRepeat(unit) ? unit : hit.block;
}

// The unit holding `target`, when `target` is in a block of a blocks container.
function unitUnder(target) {
  const container = target?.closest?.(BLOCKS);
  const hit = container && blockOf(target, container);
  if (!hit) return null;
  const unit = unitOf(hit.block, container);
  return isUnit(unit, container) ? unit : null;
}

function onPointerDown(record, event) {
  if (!record.admitted || event.button !== 0 || inChrome(event)) return;
  const container = event.target.closest?.(BLOCKS);
  const hit = container && blockOf(event.target, container);
  // A touch picks an image on the click that ends a tap, so a scroll that starts on a
  // picture neither opens its popover nor closes the keyboard.
  record.tapped = hit?.media && event.pointerType === "touch" ? event.target : null;
  if (record.tapped) return;
  select(record, null);
  if (!hit) return unmount(record);
  if (hit.media) return pickMedia(record, hit.block, event.target);
  // A touch mounts on the click that ends a tap, so a scroll never opens the keyboard.
  if (hit.block !== record.block && event.pointerType !== "touch") mount(record, hit.block, container);
}

function pickMedia(record, block, target) {
  unmount(record);
  record.image = imageIn(block, target);
  select(record, mediaUnit(target));
}

// The grip follows the pointer from unit to unit, at most once a frame. Space between
// units keeps it where it is, so the pointer can travel to it.
function onPointerMove(record, event) {
  if (!record.admitted || inChrome(event)) return;
  record.under = event.target;
  record.hovering ||= requestAnimationFrame(() => {
    record.hovering = 0;
    const unit = unitUnder(record.under);
    if (!unit || unit === record.hover) return;
    record.hover = unit;
    showGrip(record);
  });
}

// A plain click on a link in a block would leave the page; Cmd or Ctrl still opens it.
function onClick(record, event) {
  if (!record.admitted || inChrome(event)) return;
  const container = event.target.closest?.(BLOCKS);
  const hit = container && blockOf(event.target, container);
  if (!hit) return;
  if (event.target.closest("a[href]") && !event.metaKey && !event.ctrlKey && !event.shiftKey) event.preventDefault();
  if (hit.media) {
    if (record.tapped === event.target) {
      select(record, null);
      pickMedia(record, hit.block, event.target);
    }
    record.tapped = null;
    return;
  }
  if (hit.block !== record.block) mount(record, hit.block, container);
  const selection = hit.block.ownerDocument.getSelection();
  if (!selection?.rangeCount || !hit.block.contains(selection.anchorNode)) place(hit.block, pointUnder(hit.block, event.clientX, event.clientY) ?? pointAt(hit.block, Infinity));
}

// Focus that moves to a page control or another field ends the block's editor and
// the highlight. Focus in ClayJS's own interface keeps both.
function onFocusIn(record, event) {
  if (inChrome(event)) return;
  if (record.block && !record.block.contains(event.target)) unmount(record);
  if (record.selected && !record.selected.contains(event.target)) select(record, null);
}

// A key typed in ClayJS's own interface, or in a field that is not the mounted block,
// is never a key for the highlighted block.
function typesElsewhere(record, event) {
  if (inChrome(event)) return true;
  const target = event.composedPath()[0];
  if (target?.nodeType !== 1 || record.block?.contains(target)) return false;
  return target.matches("input, textarea, select") || Boolean(target.closest('[contenteditable]:not([contenteditable="false"])'));
}

function onKeyDown(record, event) {
  if (!record.admitted || event.isComposing || MODIFIERS.has(event.key) || typesElsewhere(record, event)) return;
  if (!record.block && !record.selected) return;
  // Cmd+D is the browser's bookmark key, so it is taken even where nothing repeats.
  if (chord(event, false) && event.key.toLowerCase() === "d") {
    event.preventDefault();
    const unit = current(record);
    if (unit) duplicateUnit(record, unit);
    return;
  }
  if (event.key === "Tab" && bare(event)) {
    record.hover = null;
    showGrip(record);
    if (!record.gripUnit) return;
    event.preventDefault();
    record.overlay.grip.focus();
    return;
  }
  if (record.block) typingKey(record, event);
  else selectedKey(record, event);
}

// While typing, Escape stops typing and selects the block's unit. A neighbour that
// Backspace highlighted is cleared by any key but a second Backspace or Delete, which
// arrives as a richclay:edge and removes it there.
function typingKey(record, event) {
  const { key } = event;
  if (record.selected) {
    if (key !== "Backspace" && key !== "Delete") select(record, null);
    return;
  }
  if (key !== "Escape") return;
  event.preventDefault();
  const container = record.container;
  const unit = unitOf(record.block, container);
  unmount(record);
  select(record, isUnit(unit, container) ? unit : null);
}

// A selected unit: Escape clears it, Backspace and Delete remove it, the up and down
// arrows select the unit above or below among its siblings, Cmd+Shift with them moves
// it there, and Enter opens its first text block, or the popover of an image with
// none. Cmd+C, Cmd+X and Cmd+V keep it for the clipboard event that follows. Any
// other key clears it.
function selectedKey(record, event) {
  const { key } = event;
  const unit = record.selected;
  if (key === "Escape") return select(record, null);
  if (chord(event, false) && CLIPBOARD_KEYS.has(key.toLowerCase())) return;
  if (key === "Backspace" || key === "Delete") {
    event.preventDefault();
    return deleteUnit(record, unit);
  }
  const own = current(record);
  const vertical = key === "ArrowUp" || key === "ArrowDown";
  if (own && vertical && chord(event, true)) {
    event.preventDefault();
    return moveUnit(record, own, key === "ArrowUp");
  }
  if (own && vertical && bare(event)) {
    event.preventDefault();
    const units = siblingUnits(own, containerOf(own));
    const next = units[units.indexOf(own) + (key === "ArrowUp" ? -1 : 1)];
    if (next) select(record, next);
    return;
  }
  const block = own && key === "Enter" && bare(event) && firstTextBlock(own);
  if (block) {
    event.preventDefault();
    const container = containerOf(own);
    select(record, null);
    return mount(record, block, container, pointAt(block, Infinity));
  }
  const img = key === "Enter" && bare(event) && imageIn(unit);
  if (img) {
    event.preventDefault();
    record.image = img;
    showTools(record);
    return record.panel.focus();
  }
  select(record, null);
}

// The last unit of its parent, when it is one text block, is emptied instead and opened
// for typing, so the parent keeps a block: Duplicate and paste make blocks only beside one.
function deleteUnit(record, unit, label = "Delete") {
  const container = containerOf(unit);
  if (!container) return;
  if (record.block && unit.contains(record.block)) unmount(record);
  select(record, null);
  const top = atTop(unit);
  if (top && !top.media && siblingUnits(unit, container).length === 1) {
    // Emptied with its editor mounted, as Enter splits a block, so undo reads the
    // block in the form the editor keeps.
    mount(record, top.block, container, pointAt(top.block, 0));
    step(label, () => clearWords(top.block));
    return mount(record, top.block, container, pointAt(top.block, 0));
  }
  step(label, () => removeUnit(unit, container));
}

// Delete from the phone bar or the image popover leaves the unit beside the deleted one
// selected, so on a phone the bar, and its Undo, stay in reach.
function removeCurrent(record) {
  const unit = current(record);
  if (!unit) return;
  const units = siblingUnits(unit, containerOf(unit));
  const at = units.indexOf(unit);
  const near = units[at + 1] ?? units[at - 1] ?? null;
  deleteUnit(record, unit);
  if (!record.block && near?.isConnected) select(record, near);
}

// The copy goes right after the unit. Its first text block opens with every word
// selected, so typing replaces them; a copy with no text (an image) is selected.
function duplicateUnit(record, unit) {
  const container = containerOf(unit);
  if (!container) return;
  const before = record.block ? { block: record.block, offset: caretOffset(record.block) } : null;
  const { result: copy, id } = step("Duplicate", () => duplicate(unit));
  const block = firstTextBlock(copy);
  if (!block) {
    unmount(record);
    return select(record, copy);
  }
  select(record, null);
  mount(record, block, container, null);
  selectWords(block);
  if (id && before) record.steps.set(id, { before, after: { block, offset: block.textContent.length } });
}

// One sibling up or down, through clay.sortable.move: one "Move" step in undo.
function moveUnit(record, unit, back) {
  const container = containerOf(unit);
  if (!container) return;
  const units = siblingUnits(unit, container);
  const other = units[units.indexOf(unit) + (back ? -1 : 1)];
  if (!other) return;
  unmount(record);
  host.move(unit, unit.parentElement, back ? other : siblingRow(other, false));
  select(record, unit);
}

// The menu's Copy runs the browser's own copy, so onCopy writes exactly what Cmd+C
// writes. The async clipboard, which a browser may rewrite, is the fallback.
function copyUnit(record, unit) {
  record.copying = unit;
  try {
    document.execCommand?.("copy");
  } catch {}
  const wrote = record.copying === null;
  record.copying = null;
  if (wrote) return;
  const clip = navigator.clipboard;
  const refused = () => say("This browser didn't let the page use the clipboard.", "error");
  if (!clip) return refused();
  const html = clipboardHTML(unit);
  const text = unitText(unit);
  const written = typeof clip.write === "function" && typeof ClipboardItem === "function"
    ? clip.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })])
    : clip.writeText(text);
  written.catch(refused);
}

// Cmd+C and Cmd+X on a selected unit take the whole unit. While typing, the clipboard
// is the text editor's.
function onCopy(record, event) {
  const asked = record.copying;
  const unit = asked || (record.admitted && !record.block && !typesElsewhere(record, event) && current(record));
  if (!unit || !event.clipboardData) return;
  record.copying = null;
  event.preventDefault();
  event.clipboardData.setData("text/html", clipboardHTML(unit));
  event.clipboardData.setData("text/plain", unitText(unit));
  if (event.type === "cut") deleteUnit(record, unit, "Cut");
}

// A paste while typing or with a unit selected. Blocks copied from a blocks page land
// after the current unit, and so does an image file, as a new image row; plain text
// of several paragraphs, with no HTML beside it, becomes one block per paragraph.
// Anything else is richclay's own paste, which keeps the links and bold of HTML
// copied from another page.
function onPaste(record, event) {
  if (!record.admitted || !event.clipboardData || typesElsewhere(record, event)) return;
  if (!record.block && !record.selected) return;
  const data = event.clipboardData;
  const html = data.getData("text/html");
  const rows = rowsFrom(html);
  const file = !holdsWords(data, html) && imageFile(data);
  const done = (rows?.length && pasteRows(record, rows)) || (file && pasteImage(record, file)) || (record.block && pasteSplit(record, html ? paragraphsFromHTML(html) : paragraphsOf(data.getData("text/plain"))));
  if (!done) return;
  event.preventDefault();
  event.stopPropagation();
}

// A spreadsheet's copy holds its cells as words and a picture of them, and the words
// win. A copied image's HTML is a lone <img>, which holds none.
function holdsWords(data, html) {
  if (data.getData("text/plain").trim()) return true;
  return Boolean(html) && Boolean(new DOMParser().parseFromString(html, "text/html").body.textContent.trim());
}

// Rows land only where they fit beside the current unit: rows among table rows,
// items among list items, anything else among flow content.
function pasteRows(record, rows) {
  const unit = current(record);
  if (!unit || !rows.every((row) => family(row) === family(unit))) return false;
  const container = containerOf(unit);
  const before = record.block ? { block: record.block, offset: caretOffset(record.block) } : null;
  const { result: last, id } = step("Paste", () => insertRows(unit, rows));
  const block = before && firstTextBlock(last);
  if (!block) {
    unmount(record);
    select(record, last);
    return true;
  }
  const offset = block.textContent.length;
  mount(record, block, container, pointAt(block, offset));
  if (id) record.steps.set(id, { before, after: { block, offset } });
  return true;
}

// The new row goes after the current unit, in the wrappers of the block at its top.
// A table row of several cells has no one cell to put it in: that paste is richclay's.
function pasteImage(record, file) {
  const unit = current(record);
  const block = unit && (atTop(unit)?.block ?? unit);
  if (!unit || !canStore() || (block === unit && family(unit) === "TR")) return false;
  addImage(record, { row: unit, block, after: true, container: containerOf(unit) }, file, "Paste");
  return true;
}

// Several paragraphs, of plain text or copied from another page, land as blocks shaped
// like the one the caret is in. One paragraph is richclay's own paste.
function pasteSplit(record, paragraphs) {
  const { block, container } = record;
  const selection = block.ownerDocument.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (!paragraphs || !range || block.nodeName === "PRE" || !canRepeat(rowOf(block, container))) return false;
  if (!block.contains(range.startContainer) || !block.contains(range.endContainer)) return false;
  const before = { block, offset: caretOffset(block) };
  const { result, id } = step("Paste", () => pasteParagraphs(block, container, range, paragraphs));
  mount(record, result.block, container, pointAt(result.block, result.offset));
  if (id) record.steps.set(id, { before, after: result });
  return true;
}

// A new image row beside `row`, copied from the nearest image on the page and cropped
// to its shape. It lands after the upload, as one step, while the page is still in
// Edit and its row is still there.
async function addImage(record, { row, block, after, container }, file, label) {
  const example = imageNear(block, container);
  const src = await store(file, example && aspectOf(imageIn(example.block), false));
  if (!src || !record.admitted || !row.isConnected || !row.contains(block)) return;
  step(label, () => {
    const made = imageRow(row, block, example, src);
    if (after) row.after(made);
    else row.before(made);
  });
}

// A new picture for an image, cropped to its shape, lands as one step, while the page
// is still in Edit and the image is still there.
async function replaceImage(record, img, file) {
  record.panel?.busy(img, true);
  const src = await store(file, aspectOf(img));
  record.panel?.busy(img, false);
  if (src && record.admitted && img.isConnected) step("Replace image", () => setSource(img, src));
}

// A link wraps or unwraps a lone image, which changes the unit it moves with, so the
// selection follows it while its popover stays open.
function linkImage(record, img, href) {
  step("Link image", () => setLink(img, href));
  if (record.image === img) select(record, mediaUnit(img));
}

// Where a dragged file lands: { img } replaces an image, { row, block, after,
// container } adds a new image row above or below a row, and {} refuses it. Null
// outside a blocks container and in a locked subtree, which keep the browser's own
// drop (a form's file field, a page's own drop zone).
function dropTarget(event) {
  const container = event.target.closest?.(BLOCKS);
  if (!container) return null;
  for (let el = event.target; el !== container; el = el.parentElement) if (isLocked(el)) return null;
  const own = blockOf(event.target, container);
  const img = own?.media && imageIn(own.block, event.target);
  if (img) return { img };
  const hit = own ?? blockNear(event.target, event.clientY);
  const row = hit && rowOf(hit.block, container);
  if (!row || !canRepeat(row)) return {};
  const box = row.getBoundingClientRect();
  return { row, block: hit.block, after: event.clientY >= box.top + box.height / 2, container };
}

// A margin or a cell's padding belongs to the element around the blocks, so a drop in
// the gap between two blocks takes the block of the child row nearest the pointer.
function blockNear(target, y) {
  let best = null;
  for (const child of target.children) {
    if (isLocked(child)) continue;
    const entry = atTop(child) ?? blocksIn(child)[0];
    if (!entry) continue;
    const box = child.getBoundingClientRect();
    const distance = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
    if (!best || distance < best.distance) best = { block: entry.block, distance };
  }
  return best;
}

// The outline on the image a drop replaces, or the drop line where a new row lands.
function showDrop(record, at) {
  record.overlay.show("target", at?.img ?? null);
  const pair = at?.row && (at.after ? [at.row, siblingRow(at.row, false)] : [siblingRow(at.row, true), at.row]);
  record.overlay.line(pair ? lineAt(pair, 1) : null);
}

// A file dragged over a blocks container shows where it would land. The browser never
// opens it in place of the page: anywhere else in the container, the drop is refused.
function onDragOver(record, event) {
  if (!record.admitted || !event.dataTransfer?.types.includes("Files")) return;
  const at = dropTarget(event);
  const fits = Boolean(at && (at.img || at.row) && canStore());
  showDrop(record, fits ? at : null);
  if (!at) return;
  event.preventDefault();
  event.stopPropagation();
  event.dataTransfer.dropEffect = fits ? "copy" : "none";
}

// A drag that leaves the window or is cancelled leaves no outline or line behind.
function onDragLeave(record, event) {
  if (record.admitted && !event.relatedTarget) showDrop(record, null);
}

function onDrop(record, event) {
  if (!record.admitted || !event.dataTransfer?.types.includes("Files")) return;
  const at = dropTarget(event);
  showDrop(record, null);
  if (!at) return;
  event.preventDefault();
  event.stopPropagation();
  const file = imageFile(event.dataTransfer);
  if (!file || !canStore()) return;
  if (at.img) replaceImage(record, at.img, file);
  else if (at.row) addImage(record, at, file, "Add image");
}

// A press on the grip drags its unit among its siblings; a press that never drags
// opens the menu.
function onGripDown(record, event) {
  const unit = record.gripUnit;
  if (!record.admitted || event.button !== 0 || record.drag || !containerOf(unit)) return;
  record.drag = startDrag({
    handle: record.overlay.grip,
    event,
    scrollFrom: unit,
    editable: () => record.admitted,
    onStart: (s) => {
      unmount(record);
      select(record, unit);
      s.units = siblingUnits(unit, containerOf(unit));
    },
    onMove: (s) => track(record, s, unit),
    onDrop: (s) => dropUnit(record, s, unit),
    onClick: () => openMenu(record, unit),
    onEnd: () => {
      record.drag = null;
      record.overlay?.line(null);
      showGrip(record);
    },
  });
}

// Enter or Space on the focused grip opens the menu; a pointer's click already did.
function onGripClick(record, event) {
  if (event.detail === 0 && containerOf(record.gripUnit)) openMenu(record, record.gripUnit);
}

// Tab from the grip goes back to the block being typed in. Shift+Tab stops there; a
// plain Tab goes on from it, so focus reaches the page's next control after the block.
function onGripKey(record, event) {
  if (event.key !== "Tab" || !record.block) return;
  if (event.shiftKey) event.preventDefault();
  record.block.focus({ preventScroll: true });
}

function openMenu(record, unit) {
  const units = siblingUnits(unit, containerOf(unit));
  const at = units.indexOf(unit);
  const keys = (mac, other) => (coarse() ? undefined : MAC ? mac : other);
  record.menu.open({
    anchor: record.overlay.grip,
    label: "Block actions",
    items: [
      { id: "duplicate", label: "Duplicate", detail: keys("⌘D", "Ctrl+D"), onSelect: () => duplicateUnit(record, unit) },
      { id: "move-up", label: "Move up", disabled: at < 1, onSelect: () => moveUnit(record, unit, true) },
      { id: "move-down", label: "Move down", disabled: at === units.length - 1, onSelect: () => moveUnit(record, unit, false) },
      { id: "copy", label: "Copy", detail: keys("⌘C", "Ctrl+C"), onSelect: () => copyUnit(record, unit) },
      { id: "delete", label: "Delete", danger: true, onSelect: () => deleteUnit(record, unit) },
    ],
  });
}

// The gap a drag would drop the unit in: before the first sibling unit whose middle
// is below the pointer, or after the last. The two gaps beside the unit itself move
// nothing, so they show no line.
function track(record, s, unit) {
  const { units } = s;
  const below = units.findIndex((other) => {
    const box = other.getBoundingClientRect();
    return s.y < box.top + box.height / 2;
  });
  const gap = below < 0 ? units.length : below;
  const at = units.indexOf(unit);
  s.gap = gap === at || gap === at + 1 ? null : gap;
  record.overlay.line(s.gap === null ? null : lineAt(units, s.gap));
}

// The 2px bar for a gap: halfway between the two units, or just past the first or
// the last, as wide as the units beside it.
function lineAt(units, gap) {
  const above = units[gap - 1]?.getBoundingClientRect();
  const below = units[gap]?.getBoundingClientRect();
  const edges = [above, below].filter(Boolean);
  const left = Math.min(...edges.map((box) => box.left));
  const right = Math.max(...edges.map((box) => box.right));
  const top = above && below ? (above.bottom + below.top) / 2 : below ? below.top - 2 : above.bottom + 2;
  return { left, top, width: right - left };
}

function dropUnit(record, s, unit) {
  if (s.gap == null) return;
  const { units } = s;
  host.move(unit, unit.parentElement, s.gap < units.length ? units[s.gap] : siblingRow(units.at(-1), false));
  select(record, unit);
}

function onEdge(record, event) {
  const block = event.target;
  if (!record.admitted || block !== record.block) return;
  const container = record.container;
  const { key, range, atStart, atEnd, rect, repeat } = event.detail;
  if (ARROWS.has(key)) return move(record, event, block, container, key, rect);
  const before = { block, offset: caretOffset(block) };
  const label = key === "Enter" ? "New block" : "Delete";
  const { result, id } = step(label, () => {
    const done = key === "Enter" ? enter(block, container, range, { atStart, atEnd }) : edge(block, container, key === "Backspace", record.selected, repeat);
    if (!done?.join) return done;
    const [into, from] = done.join;
    mount(record, into, container, null);
    return join(into, from, container);
  });
  if (!result) return;
  event.preventDefault();
  if (result.stay) return;
  select(record, result.select ?? null);
  if (result.block) {
    mount(record, result.block, container, pointAt(result.block, result.offset));
    if (id) record.steps.set(id, { before, after: { block: result.block, offset: result.offset } });
  }
}

function move(record, event, block, container, key, rect) {
  const blocks = blocksIn(container).filter((entry) => !entry.media);
  const at = blocks.findIndex((entry) => entry.block === block);
  const back = key === "ArrowUp" || key === "ArrowLeft";
  const next = blocks[at + (back ? -1 : 1)]?.block;
  if (!next) return;
  event.preventDefault();
  const vertical = key === "ArrowUp" || key === "ArrowDown";
  mount(record, next, container, (vertical && rect && pointFrom(next, rect.left, back)) || pointAt(next, back ? Infinity : 0));
}

// After an undo or redo, the caret goes back into the block it belongs to, mounting
// that block, but only when the person was typing in a block when they asked. A
// selected unit the replay took off the page is no longer selected. While the image
// whose popover is open is still there, its unit is selected again, since an undone
// or redone link changes which element that unit is.
// The popover reads the image first, so it never writes back what the replay undid.
function onReplay(record, receipt) {
  record.panel?.refresh();
  if (record.image?.isConnected) {
    const unit = mediaUnit(record.image);
    if (unit !== record.selected) select(record, unit);
  } else if (!record.selected?.isConnected) select(record, null);
  if (!receipt?.ok || !record.typing) return;
  const own = record.steps.get(receipt.entryId);
  const hint = receipt.caret;
  const target = own
    ? own[receipt.direction === "redo" ? "after" : "before"]
    : hint?.root ? { block: hint.root, offset: hint.textOffset } : null;
  const block = target?.block;
  const container = block?.isConnected && block.closest(BLOCKS);
  if (!container || !isBlockField(block)) return;
  mount(record, block, container, pointAt(block, target.offset));
}

// The browser keeps the caret inside the visual viewport, not above the phone bar
// that covers its bottom, so a caret the bar hides scrolls up past it.
function clearOfBar(record) {
  const top = record.overlay?.barTop();
  const selection = document.getSelection();
  if (top == null || !record.block || !selection?.rangeCount || !record.block.contains(selection.focusNode)) return;
  const range = selection.getRangeAt(0);
  const at = range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
  const rect = [...range.getClientRects()].at(-1) ?? at.getBoundingClientRect();
  if (rect.bottom > top - 4) window.scrollBy(0, rect.bottom - top + 12);
}

// A block that a structural step holds reads the same to undo whether its editor is
// mounted or not: the content it would save.
const blockForm = (node, parent) => (isBlockField(node, parent) ? host.fieldForm(node) : undefined);

function follow(record) {
  const undo = window.clay?.undo;
  if (!record.admitted || !undo?.addDurableForm || record.undo?.engine === undo) return;
  unfollow(record);
  const replay = (receipt) => onReplay(record, receipt);
  const forget = undo.addDurableForm(blockForm);
  undo.on("undo", replay);
  undo.on("redo", replay);
  record.undo = { engine: undo, stop: () => { forget(); undo.off("undo", replay); undo.off("redo", replay); } };
}

function unfollow(record) {
  record.undo?.stop();
  record.undo = null;
}

// A unit moves among its own siblings through clay.sortable.move, whose parent no
// `sortable` attribute declares.
const admitUnit = (item, parent) => {
  const container = parent.closest(BLOCKS);
  return Boolean(container) && isUnit(item, container);
};

function listen(record) {
  const doc = record.root.ownerDocument || record.root;
  const on = (target, type, handler, options) => {
    const listener = (event) => handler(record, event);
    target.addEventListener(type, listener, options);
    record.off.push(() => target.removeEventListener(type, listener, options));
  };
  on(doc, "pointerdown", onPointerDown, true);
  on(doc, "pointermove", onPointerMove, { capture: true, passive: true });
  on(doc, "click", onClick, true);
  on(doc, "focusin", onFocusIn, true);
  on(doc, "keydown", onKeyDown, true);
  on(doc, "copy", onCopy, true);
  on(doc, "cut", onCopy, true);
  on(doc, "paste", onPaste, true);
  on(doc, "dragover", onDragOver, true);
  on(doc, "dragleave", onDragLeave, true);
  on(doc, "drop", onDrop, true);
  on(doc, "richclay:edge", onEdge, false);
  on(doc, "clay:undo-session", follow, false);
  on(doc, "clay:ready", follow, false);
  on(doc, "clay:undo-change", (record, event) => record.bar?.history(Boolean(event.detail?.canUndo)), false);
  on(doc, "selectionchange", clearOfBar, false);
  if (window.visualViewport) on(window.visualViewport, "resize", clearOfBar, false);
  on(record.overlay.grip, "pointerdown", onGripDown, false);
  on(record.overlay.grip, "click", onGripClick, false);
  on(record.overlay.grip, "keydown", onGripKey, false);
}

// One edit session. `enable` starts listening, draws the overlay with its menu, image
// popover and phone bar, admits unit moves and follows the page's undo; `quiesce`
// stops mounting; `resume` is the refused exit; `dispose` ends a drag, closes the
// menu, unmounts the block, removes the overlay and every listener, and forgets the
// steps.
function blocksLease(record) {
  return {
    enable() {
      if (record.admitted) return;
      record.admitted = true;
      record.overlay = createOverlay(record.root.ownerDocument || record.root);
      record.menu = createMenu({ container: record.overlay.layer, getReturnFocus: () => record.overlay?.grip });
      record.panel = createImagePanel(record.overlay, {
        replace: (img, file) => replaceImage(record, img, file),
        describe: (img, text) => step("Describe image", () => img.setAttribute("alt", text)),
        link: (img, href) => linkImage(record, img, href),
        duplicate: () => duplicateUnit(record, current(record)),
        remove: () => removeCurrent(record),
        close: () => select(record, null),
      });
      record.bar = createPhoneBar(record.overlay, {
        undo: () => window.clay?.undo?.undo(),
        move: (back) => moveUnit(record, current(record), back),
        duplicate: () => duplicateUnit(record, current(record)),
        remove: () => removeCurrent(record),
        done: () => {
          unmount(record);
          select(record, null);
        },
      });
      record.bar.history(Boolean(window.clay?.undo?.canUndo));
      record.releaseMoves = host.admitMoves(admitUnit);
      listen(record);
      follow(record);
    },
    quiesce() {
      record.admitted = false;
    },
    resume() {
      record.admitted = true;
    },
    dispose() {
      record.admitted = false;
      record.drag?.stop();
      record.menu?.dispose();
      record.menu = null;
      record.releaseMoves?.();
      record.releaseMoves = null;
      cancelAnimationFrame(record.hovering);
      record.hovering = 0;
      unmount(record);
      select(record, null);
      for (const off of record.off.splice(0)) off();
      unfollow(record);
      record.overlay?.remove();
      record.overlay = null;
      record.panel = null;
      record.bar = null;
      record.image = null;
      record.gripUnit = null;
      record.steps.clear();
      if (session === record) session = null;
    },
  };
}

const isStale = (context) => Boolean(context?.signal?.aborted || (typeof context?.isCurrent === "function" && !context.isCurrent()));

export function blocksParticipant(root = document) {
  return {
    id: "clay:blocks",
    order: 360,
    async prepare(context = {}) {
      if (context.initial === true) return adopt();
      await borrow();
      if (isStale(context)) throw Object.assign(new Error("clay:blocks prepared for a stale generation"), { code: "stale-document" });
      return blocksLease(session || (session = createSession(root)));
    },
  };
}

async function adopt() {
  const lease = await ready;
  return { enable() {}, quiesce: () => lease?.quiesce(), resume: () => lease?.resume(), dispose: () => lease?.dispose() };
}

async function init() {
  if (!startsAtImport()) return null;
  const lease = await blocksParticipant().prepare();
  lease.enable();
  return lease;
}

const ready = init();

export { init, ready };
export { blocksParticipant as modeParticipant };
export default init;
