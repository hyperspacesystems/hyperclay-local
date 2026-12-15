// The edits the Share image section makes to a file's card. A draft is one design's
// `<template share-image>` as HTML, without `disabled`. The section keeps one draft per design while
// it is open, edits drafts as strings, and on Done writes one into the document's head.
import { BINDINGS as NAMES, findCardTemplate, MANAGED_IMAGE } from "../../share-image/resolve.js";
import { STARTER_HTML, STARTER_ORDER } from "../../share-image/starters.js";

export const DESIGNS = STARTER_ORDER;

const BINDINGS = Object.values(NAMES).flat();
const FIELD = NAMES.field[0];
const isFieldBound = (el) => NAMES.field.some((name) => el.hasAttribute(name));
const LEGACY_IN_CSS = /\[(\s*)share-(field|text|count|src)(?![\w-])/g;
const POINTERS = ["og:image", "twitter:image"];
const POINTER_DETAILS = ["og:image:width", "og:image:height", "og:image:type"];

export function parseDraft(draft) {
  const holder = document.createElement("template");
  holder.innerHTML = String(draft || "").trim();
  const el = holder.content.firstElementChild;
  return el && el.localName === "template" && el.hasAttribute("share-image") ? el : null;
}

const nameOf = (template) => String(template.getAttribute("share-image") || "").trim().toLowerCase();

export const starterDraft = (name) => STARTER_HTML[name] || "";

// A card saved by ClayJS 1.32 carries the old binding names, in its markup and in its CSS selectors.
// The editor hands it on under the current names, so a saved starter still reads as that starter.
function renameLegacy(content) {
  for (const [current, old] of Object.values(NAMES)) {
    for (const el of content.querySelectorAll("[" + old + "]")) {
      if (!el.hasAttribute(current)) el.setAttribute(current, el.getAttribute(old));
      el.removeAttribute(old);
    }
  }
  for (const style of content.querySelectorAll("style")) {
    style.textContent = style.textContent.replace(LEGACY_IN_CSS, (_, space, kind) => "[" + space + NAMES[kind][0]);
  }
}

// The file's card as a draft, or null when it has none.
export function readCard(doc = document) {
  const template = findCardTemplate(doc);
  if (!template) return null;
  const copy = template.cloneNode(true);
  copy.removeAttribute("disabled");
  renameLegacy(copy.content);
  return { name: nameOf(template), draft: copy.outerHTML, disabled: template.hasAttribute("disabled") };
}

// A draft in a form where attribute order and runs of white space do not count: putting a binding
// back adds it after the element's other attributes, and the editor re-indents the CSS.
function canonical(template) {
  const copy = template.cloneNode(true);
  const sortAttributes = (el) => {
    const attrs = [...el.attributes].map((a) => [a.name, a.value]).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
    for (const [name] of attrs) el.removeAttribute(name);
    for (const [name, value] of attrs) el.setAttribute(name, value);
  };
  const visit = (root) => {
    for (const el of root.querySelectorAll("*")) {
      sortAttributes(el);
      if (el.localName === "template") visit(el.content);
    }
  };
  sortAttributes(copy);
  visit(copy.content);
  return copy.outerHTML.replace(/\s+/g, " ").replace(/>\s+</g, "><").trim();
}

export function sameDraft(a, b) {
  const x = parseDraft(a);
  const y = parseDraft(b);
  return !!x && !!y && canonical(x) === canonical(y);
}

function edit(draft, change) {
  const template = parseDraft(draft);
  if (!template) return draft;
  change(template.content);
  return template.outerHTML;
}

// The resolver's headline rule: the first h1, not looking inside a nested template.
function firstHeading(root) {
  for (const el of root.children) {
    if (el.localName === "h1") return el;
    if (el.localName === "template") continue;
    const found = firstHeading(el);
    if (found) return found;
  }
  return null;
}

const bound = (el) => BINDINGS.some((name) => el.hasAttribute(name));

// The typed headline, or null while the headline is bound to the page.
export function headlineOf(draft) {
  const template = parseDraft(draft);
  const h1 = template && firstHeading(template.content);
  return h1 && !bound(h1) ? h1.textContent : null;
}

// A typed headline replaces the h1's binding with literal text; null puts the binding back.
export function setHeadline(draft, value) {
  return edit(draft, (content) => {
    const h1 = firstHeading(content);
    if (!h1) return;
    if (value == null) {
      for (const name of BINDINGS) h1.removeAttribute(name);
      h1.setAttribute(FIELD, "title");
      h1.textContent = "";
    } else {
      for (const name of BINDINGS) h1.removeAttribute(name);
      h1.textContent = value;
    }
  });
}

// The card's photo slot: its image binding, or once a photo replaced the binding, the first img
// that carries no binding at all.
const unbound = (img) => !BINDINGS.some((name) => img.hasAttribute(name));
// A card photo the host stored: once one fills the slot, the slot is that image, not an earlier logo.
const PHOTO_SRC = /\/share-photo-[0-9a-f]{16}\.(?:jpg|png)$/;

function photoSlot(content) {
  if (!content) return null;
  const images = [...content.querySelectorAll("img")];
  return images.find((img) => NAMES.field.some((name) => String(img.getAttribute(name) || "").trim().toLowerCase() === "image"))
    || images.find((img) => unbound(img) && PHOTO_SRC.test(img.getAttribute("src") || ""))
    || images.find(unbound)
    || null;
}

export const hasPhotoSlot = (draft) => !!photoSlot(parseDraft(draft)?.content);

export function photoOf(draft) {
  const img = photoSlot(parseDraft(draft)?.content);
  return img && !isFieldBound(img) ? img.getAttribute("src") || "" : "";
}

// A photo becomes the img's src and removes its image binding; "" puts the binding back.
export function setPhoto(draft, src) {
  return edit(draft, (content) => {
    const img = photoSlot(content);
    if (!img) return;
    if (src) {
      for (const name of NAMES.field) img.removeAttribute(name);
      img.setAttribute("src", src);
    } else {
      img.setAttribute(FIELD, "image");
      img.removeAttribute("src");
    }
  });
}

// Edited means the HTML or CSS differs from the starter; a typed headline or a photo is not.
export function isEdited(name, draft) {
  const starter = starterDraft(name);
  return !!starter && !sameDraft(setPhoto(setHeadline(draft, null), ""), starter);
}

function dedent(text) {
  const lines = String(text).replace(/^\s*\n/, "").replace(/\s+$/, "").split("\n");
  const indents = lines.filter((line) => line.trim()).map((line) => line.match(/^ */)[0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return lines.map((line) => line.slice(cut)).join("\n");
}

// The editor's two tabs: the CSS is the template's own style element, the HTML is the rest.
export function splitDraft(draft) {
  const template = parseDraft(draft);
  if (!template) return { html: "", css: "" };
  const style = [...template.content.children].find((el) => el.localName === "style");
  const css = style ? style.textContent : "";
  if (style) style.remove();
  return { html: dedent(template.innerHTML), css: dedent(css) };
}

export function joinDraft(draft, { html, css }) {
  const template = parseDraft(draft);
  if (!template) return draft;
  template.innerHTML = "\n" + html + "\n";
  if (String(css).trim()) {
    const style = document.createElement("style");
    style.textContent = "\n" + css + "\n";
    template.content.prepend(style);
  }
  return template.outerHTML;
}

// Writes the draft as the file's card, in place of the card it has, or at the end of the head.
export function writeCard(doc, draft, { disabled = false } = {}) {
  const fresh = parseDraft(draft);
  if (!fresh || !doc.head) return false;
  const node = doc.importNode(fresh, true);
  node.toggleAttribute("disabled", disabled);
  const current = findCardTemplate(doc);
  if (current) current.replaceWith(node);
  else doc.head.append(node);
  return true;
}

export function setCardDisabled(doc, disabled) {
  const template = findCardTemplate(doc);
  if (!template) return false;
  template.toggleAttribute("disabled", disabled);
  return true;
}

const keyOf = (meta) => String(meta.getAttribute("property") || meta.getAttribute("name") || "").trim().toLowerCase();
const contentOf = (meta) => String(meta.getAttribute("content") || "").trim();
const headMetas = (doc) => (doc.head ? [...doc.head.children].filter((el) => el.localName === "meta") : []);

// The og:image and twitter:image tags that hold a share image address, and the og:image details
// that describe one.
export function managedPointers(doc) {
  const metas = headMetas(doc);
  const managed = metas.some((m) => keyOf(m) === "og:image" && MANAGED_IMAGE.test(contentOf(m)));
  return metas.filter((m) => (POINTERS.includes(keyOf(m)) && MANAGED_IMAGE.test(contentOf(m))) || (managed && POINTER_DETAILS.includes(keyOf(m))));
}

// The og:image and twitter:image tags someone set by hand, and the og:image details that describe
// a hand-set og:image.
export function handSetPointers(doc) {
  const metas = headMetas(doc);
  const handSet = (m) => contentOf(m) && !MANAGED_IMAGE.test(contentOf(m));
  const ogHandSet = metas.some((m) => keyOf(m) === "og:image" && handSet(m));
  return metas.filter((m) => (POINTERS.includes(keyOf(m)) && handSet(m)) || (ogHandSet && POINTER_DETAILS.includes(keyOf(m))));
}

export function removeAll(metas) {
  for (const meta of metas) meta.remove();
  return metas.length;
}
