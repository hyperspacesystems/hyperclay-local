import { protectIcon } from "../../ui/bevel-controls.js";
import { set } from "../../lib/hostile-css.js";

// The pieces of the sheet's interface, each its own plugin: a part's file adds its builder here,
// and chrome.js draws the ones the page loaded. `plugins=sheet` brings them all, and a page
// leaves one out with `exclude=sheet-toolbar`.
export const sheetParts = new Map();

// The menu bar, as Google Sheets names it.
export const TOP_MENUS = ["File", "Edit", "View", "Insert", "Format", "Data", "Help"];

export const svgFill = (d) => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
// The sheet's icons: one 24 px line set, drawn at 18 px.
export const line = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const CARET = '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 3.6 5 6.4l2.8-2.8"/></svg>';

// Bevel controls rebuild their inline style on each state change; pinned declarations survive it.
export function pinStyle(el, props) {
  if (el.pin) el.pin(props);
  else for (const [prop, value] of Object.entries(props)) set(el, prop, value);
}

export function appendSvg(parent, markup, size) {
  const holder = parent.ownerDocument.createElement("span");
  holder.innerHTML = markup;
  const svg = holder.firstElementChild;
  if (svg) {
    protectIcon(svg, size);
    parent.append(svg);
  }
  return svg;
}
