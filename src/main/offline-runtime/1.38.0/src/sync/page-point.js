/**
 * page-point.js — a place on the page, said so another window can find it.
 *
 * A place is an element and where it lies in that element's box. The element is named by
 * the nearest `data-id` or `id` that is the only one of its kind, plus the child path from
 * there (editing-path.js). One number per axis: 0 to 1 is a share of the box, below 0 is
 * pixels before it, above 1 is pixels past it.
 */

import { LOCAL, elementAt, pathOf, sharedChildren } from './editing-path.js';

export const NO_CURSORS = `${LOCAL}, [sheet-workbook], [clay~="no-cursors"]`;
const MAX_NAME = 128;
const NAMES = ['data-id', 'id'];

const round = (value) => Math.round(value * 1e4) / 1e4;

function only(attr, value) {
  const found = document.querySelectorAll(`[${attr}="${CSS.escape(value)}"]`);
  return found.length === 1 ? found[0] : null;
}

export function nameOf(element) {
  for (let base = element; base && base !== document.body; base = base.parentElement) {
    for (const attr of NAMES) {
      const value = base.getAttribute(attr);
      if (!value || value.length > MAX_NAME || only(attr, value) !== base) continue;
      if (base === element) return { [attr]: value };
      const path = pathOf(element, base);
      return path === null ? null : { [attr]: value, path };
    }
  }
  const path = pathOf(element);
  return path === null ? null : { path };
}

export function elementOf(on) {
  const attr = NAMES.find((name) => name in on);
  const base = attr ? only(attr, on[attr]) : document.body;
  return base && on.path !== undefined ? elementAt(on.path, base) : base;
}

function boxOf(element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height, scale: element.offsetWidth && width ? width / element.offsetWidth : 1 };
}

const inFlow = (element) => !/fixed|sticky/.test(getComputedStyle(element).position);

// The child a gap belongs to. A bar that stays on screen is nobody's neighbour.
function nearestIn(parent, x, y) {
  const near = [];
  for (const child of sharedChildren(parent)) {
    const { left, top, right, bottom, width, height } = child.getBoundingClientRect();
    if (width && height) near.push([Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom)), child]);
  }
  return near.sort(([a], [b]) => a - b).find(([, child]) => inFlow(child))?.[1] ?? null;
}

const isText = (element) => /^(inline|contents)$/.test(getComputedStyle(element).display) && element.firstChild;

/** The element a point belongs to: a box, and one short enough to stand for the point in a page of another width. */
export function anchorAt(x, y) {
  let element = document.elementFromPoint(x, y);
  if (!element || element.closest(NO_CURSORS)) return null;
  while (element.parentElement && (!(element instanceof HTMLElement) || isText(element))) element = element.parentElement;
  while (element.contains(document.body) || element.offsetHeight > window.innerHeight / 2) {
    const inner = nearestIn(element, x, y);
    if (!inner) break;
    element = inner;
  }
  return element;
}

const along = (at, start, size, scale) =>
  at < start ? (at - start) / scale : at > start + size ? 1 + (at - start - size) / scale : size ? (at - start) / size : 0;
const back = (value, start, size, scale) =>
  value < 0 ? start + value * scale : value > 1 ? start + size + (value - 1) * scale : start + value * size;

/** Where client point x, y is on the page, or null where nothing may be told. */
export function pointAt(x, y) {
  const element = anchorAt(x, y);
  const on = element && nameOf(element);
  if (!on) return null;
  const { left, top, width, height, scale } = boxOf(element);
  return { on, x: round(along(x, left, width, scale)), y: round(along(y, top, height, scale)), scale };
}

/** Where that place is in this window now. A gap that is narrower here ends at the edge of the window. */
export function placeIn(element, x, y) {
  const { left, top, width, height, scale } = boxOf(element);
  let across = back(x, left, width, scale);
  if (x < 0 && left >= 0) across = Math.max(0, across);
  if (x > 1 && left + width <= window.innerWidth) across = Math.min(window.innerWidth - 2, across);
  return { x: across, y: back(y, top, height, scale), scale };
}

const inside = (value) => value >= 0 && value <= 1;
const liesOver = (element) => /fixed|sticky|absolute/.test(getComputedStyle(element).position);

/** Whether a place is in its element, not in a gap beside it. */
export const isIn = ({ x, y }) => inside(x) && inside(y);

/** Whether the place shows: nothing lies over it and no scroller, dialog or closed part hides it. */
export function shows(element, pointer, place) {
  const top = document.elementFromPoint(place.x, place.y);
  if (!top || top.closest(NO_CURSORS)) return false;
  if (isIn(pointer)) return element.contains(top);
  if (top.contains(element)) return true;
  const parent = element.parentElement;
  if (!parent?.contains(top)) return false;
  for (let over = top; over !== parent; over = over.parentElement) if (liesOver(over)) return false;
  return true;
}
