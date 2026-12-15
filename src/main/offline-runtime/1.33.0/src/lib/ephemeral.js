import { isPolicyAttribute } from "./region-capabilities.js";

// Tab-local state on saved elements. The ephemeral attribute holds words a
// script sets for this tab (selected, dragging), and an ephemeral:NAME marker
// makes the element's own NAME attribute tab-local too. A dialog's open is
// tab-local with no marker: showModal() sets it, and a dialog saved open is
// always a bug. Like route-active, none of it is saved, synced, undone or
// counted as a change. The marker itself is ordinary saved content.

export const EPHEMERAL_ATTR = "ephemeral";
const MARKER = "ephemeral:";
// Identity, region attributes (a marker must not switch a region off) and form
// state (persist owns those) can never be ephemeral.
const NEVER = new Set([
  "class", "id", "data-id", "value", "checked", "selected",
  "save-remove", "save-ignore", "save-freeze", "mutations-ignore", "snapshot-remove",
]);
const never = (name) => name === "children" || NEVER.has(name) || isPolicyAttribute(name);

// ephemeral:children makes the element's child nodes this tab's: the element saves,
// merges and moves with its record, and the file always holds it empty.
export const EPHEMERAL_CHILDREN = "ephemeral:children";
export const EPHEMERAL_CHILDREN_SELECTOR = "[ephemeral\\:children]";

export const holdsEphemeralChildren = (el) => !!el && el.nodeType === 1 && el.hasAttribute(EPHEMERAL_CHILDREN);

/** True when `node` is a child, or deeper, of an ephemeral:children element. */
export function insideEphemeralChildren(node) {
  const parent = node && node.parentElement;
  return !!parent && !!parent.closest(EPHEMERAL_CHILDREN_SELECTOR);
}

/** Empty every ephemeral:children element in a capture, the root included. */
export function emptyEphemeralChildren(root) {
  if (!root || root.nodeType !== 1) return;
  if (holdsEphemeralChildren(root)) root.replaceChildren();
  for (const host of root.querySelectorAll(EPHEMERAL_CHILDREN_SELECTOR)) host.replaceChildren();
  for (const template of root.querySelectorAll("template")) {
    for (const child of template.content.children) emptyEphemeralChildren(child);
  }
}

export function isEphemeralAttr(name, el) {
  if (name === EPHEMERAL_ATTR) return true;
  if (!name || !el || el.nodeType !== 1 || never(name) || name.startsWith(MARKER)) return false;
  if (name === "open" && el.localName === "dialog") return true;
  return el.hasAttribute(MARKER + name);
}

/** True when `el` carries an ephemeral:NAME marker for `name`. */
export function isMarkedAttr(name, el) {
  return !!el && el.nodeType === 1 && el.hasAttribute(MARKER + name);
}

function stripElement(el) {
  if (el.localName === "dialog" && el.hasAttribute("open")) el.removeAttribute("open");
  if (el.hasAttribute(EPHEMERAL_ATTR)) el.removeAttribute(EPHEMERAL_ATTR);
  const attrs = el.attributes;
  let names = null;
  for (let i = 0; i < attrs.length; i++) {
    const name = attrs[i].name;
    if (!name.startsWith(MARKER)) continue;
    const target = name.slice(MARKER.length);
    if (target && !never(target)) (names || (names = [])).push(target);
  }
  if (names) for (const name of names) el.removeAttribute(name);
}

/** Remove ephemeral state from a snapshot clone, in place: the root, every descendant, and template contents. */
export function stripEphemeral(root) {
  if (!root || root.nodeType !== 1) return;
  emptyEphemeralChildren(root);
  stripElement(root);
  for (const el of root.querySelectorAll("*")) {
    stripElement(el);
    if (el.localName === "template" && el.content) {
      for (const child of el.content.children) stripEphemeral(child);
    }
  }
  if (root.localName === "template" && root.content) {
    for (const child of root.content.children) stripEphemeral(child);
  }
}

function words(el) {
  return (el.getAttribute(EPHEMERAL_ATTR) || "").split(/\s+/).filter(Boolean);
}

function write(el, list) {
  if (list.length) el.setAttribute(EPHEMERAL_ATTR, list.join(" "));
  else el.removeAttribute(EPHEMERAL_ATTR);
}

export const ephemeral = {
  has(el, word) {
    return words(el).includes(word);
  },
  add(el, word) {
    const list = words(el);
    if (!list.includes(word)) write(el, [...list, word]);
  },
  remove(el, word) {
    const list = words(el);
    if (list.includes(word)) write(el, list.filter((w) => w !== word));
  },
  toggle(el, word, force) {
    const on = force === undefined ? !ephemeral.has(el, word) : !!force;
    if (on) ephemeral.add(el, word);
    else ephemeral.remove(el, word);
    return on;
  },
};
