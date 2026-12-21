// The in-cell editor's size: at least its cell, as wide as its text up to the room it has
// to its right, then wrapping and growing down.

import { set } from "../lib/hostile-css.js";

// A textarea draws its first line under its top padding, where a cell centres its text: the
// editor's line (its font size times 1.35) gets the cell's inside height less the line as
// padding above and below, so the text stays where it was when editing starts.
export function centredLine(field, height) {
  const style = field.ownerDocument.defaultView.getComputedStyle(field);
  const frame = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
  const line = Math.round((parseFloat(style.fontSize) || 13) * 1.35);
  const pad = Math.max(0, (height - frame - line) / 2);
  return [`line-height:${line}px`, `padding-top:${pad}px`, `padding-bottom:${pad}px`];
}

export function editorBox({ cellWidth, textWidth, room }) {
  const most = Math.max(cellWidth, room);
  return { width: Math.min(most, Math.max(cellWidth, textWidth)), wrap: textWidth > most };
}

// Sizes the editor's field over the cells to its right. `slot` is the box the overlay
// layer keeps on the edited cell; `rightEdge` is the scroll area's right edge on screen.
// The field is a Bevel control, whose styles are all !important, so each size goes on as
// !important too: a plain style.width loses to them and the editor never grows.
export function fitEditor(field, slot, rightEdge) {
  const cell = slot.getBoundingClientRect();
  if (cell.width <= 0) return;
  set(field, "white-space", "pre");
  set(field, "width", "0px");
  const frame = field.offsetWidth - field.clientWidth;
  const box = editorBox({ cellWidth: cell.width, textWidth: field.scrollWidth + frame, room: rightEdge - cell.left });
  set(field, "width", `${box.width}px`);
  set(field, "white-space", box.wrap ? "pre-wrap" : "pre");
  set(field, "overflow-wrap", box.wrap ? "anywhere" : "normal");
  set(field, "height", "0px");
  set(field, "height", `${Math.max(cell.height, field.scrollHeight + (field.offsetHeight - field.clientHeight))}px`);
}
