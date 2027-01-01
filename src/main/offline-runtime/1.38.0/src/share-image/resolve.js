import { withoutEnding } from '../lib/page-name.js';

const ASCII_WS_RUN = /[\t\n\f\r ]+/g;
const ASCII_EDGE = /^[\t\n\f\r ]+|[\t\n\f\r ]+$/g;
const SKIP_TEXT = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'TITLE', 'DESC']);
const ALLOWED_PSEUDOS = new Set(['not', 'has', 'nth-child', 'nth-last-child', 'nth-of-type', 'nth-last-of-type', 'first-child', 'last-child', 'first-of-type', 'last-of-type', 'only-child', 'only-of-type', 'root']);
// Each binding kind's attribute, then the name ClayJS 1.32 wrote for it. Both are read; the editor writes only the first.
export const BINDINGS = {
  field: ['share-image-field', 'share-field'],
  text: ['share-image-text', 'share-text'],
  count: ['share-image-count-items', 'share-count'],
  src: ['share-image-src', 'share-src'],
};
const BINDING_ATTRS = Object.values(BINDINGS).flat();
export const FIELDS = ['title', 'description', 'image', 'site'];
export const MANAGED_IMAGE = /^\/_\/uploads\/[^?#]+\/share-image-[0-9a-f]{8,64}\.png$/;

export function defaultImageAllowed(src) {
  const s = String(src ?? '').trim();
  return (s.startsWith('/_/uploads/') && !s.startsWith('//')) || /^data:image\//i.test(s);
}

export function normalizeText(value) {
  return String(value ?? '').replace(ASCII_WS_RUN, ' ').replace(ASCII_EDGE, '');
}

export function codePoints(value) {
  let n = 0;
  for (const _ of String(value)) n += 1;
  return n;
}

export function titleSize(title) {
  const n = codePoints(title);
  return n < 45 ? 'sm' : n <= 90 ? 'md' : 'lg';
}

function upper(el) { return String(el.tagName || el.nodeName || '').toUpperCase(); }

export function textOf(el) {
  let out = '';
  const walk = (node) => {
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) out += c.data;
      else if (c.nodeType === 1 && upper(c) === 'BR') out += ' ';
      else if (c.nodeType === 1 && !SKIP_TEXT.has(upper(c))) walk(c);
    }
  };
  walk(el);
  return normalizeText(out);
}

export function selectorProblem(selector) {
  const s = String(selector ?? '').trim();
  if (!s) return 'empty selector';
  let quote = null, bracket = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '[') { bracket++; continue; }
    if (ch === ']') { bracket--; continue; }
    if (bracket) continue;
    if (ch === ':') {
      if (s[i + 1] === ':') return 'pseudo-elements are not allowed';
      const m = /^[a-zA-Z-]+/.exec(s.slice(i + 1));
      const name = m ? m[0].toLowerCase() : '';
      if (!ALLOWED_PSEUDOS.has(name)) return ':' + name + ' is not in the share-image selector subset';
      if (name === 'has' && /^\(\s*[>+~]/.test(s.slice(i + 4))) return ':has() with a leading combinator is not in the share-image selector subset';
    }
  }
  return null;
}

function outsideTemplates(nodes) {
  return nodes.filter((el) => !(el.closest && el.closest('template')));
}

function selectAll(doc, selector) {
  if (selectorProblem(selector)) return null;
  try { return outsideTemplates(Array.from(doc.querySelectorAll(selector))); } catch { return null; }
}

function metaContent(doc, attr, name) {
  for (const m of outsideTemplates(Array.from(doc.querySelectorAll('head meta')))) {
    if (String(m.getAttribute(attr) || '').trim().toLowerCase() === name) return normalizeText(m.getAttribute('content'));
  }
  return '';
}

function firstText(doc, selector) {
  for (const el of outsideTemplates(Array.from(doc.querySelectorAll(selector))).filter((e) => !e.closest('[hidden]'))) {
    const t = textOf(el);
    if (t) return t;
  }
  return '';
}

export function findCardTemplate(doc) {
  const head = doc.head || doc.querySelector('head');
  if (!head) return null;
  for (let c = head.firstElementChild; c; c = c.nextElementSibling) {
    if (upper(c) === 'TEMPLATE' && c.hasAttribute('share-image')) return c;
  }
  return null;
}

export function handSetImage(doc) {
  for (const m of outsideTemplates(Array.from(doc.querySelectorAll('head meta')))) {
    if (String(m.getAttribute('property') || '').trim().toLowerCase() !== 'og:image') continue;
    const og = normalizeText(m.getAttribute('content'));
    if (og && !MANAGED_IMAGE.test(og)) return og;
  }
  return '';
}

export function pageImage(doc, imageAllowed = defaultImageAllowed) {
  for (const img of outsideTemplates(Array.from(doc.querySelectorAll('body img[src]'))).filter((e) => !e.closest('[hidden]'))) {
    const src = String(img.getAttribute('src') || '').trim();
    if (src && !MANAGED_IMAGE.test(src) && imageAllowed(src)) return src;
  }
  return '';
}

export function resolveFields(doc, { fileName = '', site = '', imageAllowed = defaultImageAllowed } = {}) {
  const stem = withoutEnding(fileName);
  const title = metaContent(doc, 'property', 'og:title') || firstText(doc, 'body h1') ||
    normalizeText((doc.querySelector('head title') || doc.querySelector('title'))?.textContent) || firstText(doc, 'body h2') || normalizeText(stem);
  const description = metaContent(doc, 'property', 'og:description') || metaContent(doc, 'name', 'description');
  const siteName = metaContent(doc, 'property', 'og:site_name') || normalizeText(site);
  return { title, description, image: pageImage(doc, imageAllowed), site: siteName };
}

function contentRoot(template) { return template.content || template; }

function bindingOf(el) {
  for (const [kind, names] of Object.entries(BINDINGS)) {
    for (const attr of names) if (el.hasAttribute(attr)) return { kind, attr, value: el.getAttribute(attr) };
  }
  return null;
}

export function bindingElements(template) {
  const root = contentRoot(template);
  return Array.from(root.querySelectorAll(BINDING_ATTRS.map((a) => '[' + a + ']').join(','))).filter((el) => {
    const t = el.closest ? el.closest('template') : null;
    return !t || t === template;
  });
}

export function starterTemplates(parseDocument, htmlByName) {
  const cache = new Map();
  return (name) => {
    if (!cache.has(name)) cache.set(name, htmlByName && htmlByName[name] ? findCardTemplate(parseDocument('<!doctype html><html><head>' + htmlByName[name] + '</head><body></body></html>')) : null);
    return cache.get(name);
  };
}

function firstHeading(node) {
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.nodeType !== 1) continue;
    if (upper(c) === 'H1') return c;
    if (upper(c) === 'TEMPLATE') continue;
    const found = firstHeading(c);
    if (found) return found;
  }
  return null;
}

function headlineText(template, elements, slots) {
  const h1 = firstHeading(contentRoot(template));
  if (!h1) return null;
  const shown = new Map(elements.map((el, i) => [el, slots[i]]));
  let out = '';
  const walk = (node) => {
    const slot = shown.get(node);
    if (slot) { if (!slot.hidden && 'text' in slot) out += slot.text; return; }
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) out += c.data;
      else if (c.nodeType === 1 && upper(c) === 'BR') out += ' ';
      else if (c.nodeType === 1 && !SKIP_TEXT.has(upper(c))) walk(c);
    }
  };
  walk(h1);
  return normalizeText(out);
}

export function resolveShareCard(doc, opts = {}) {
  const template = opts.template || findCardTemplate(doc);
  const imageAllowed = opts.imageAllowed || defaultImageAllowed;
  const hand = handSetImage(doc);
  if (hand) return { mode: 'hand-set', image: hand };
  const named = template ? String(template.getAttribute('share-image') || '').trim().toLowerCase() : '';
  if (template && template.hasAttribute('disabled')) return { mode: 'none', starter: named };
  const fields = resolveFields(doc, { ...opts, imageAllowed });
  const starter = template ? named : (fields.image ? 'split-folio' : 'leaf-frame');
  const cardTemplate = template || (opts.starterTemplate ? opts.starterTemplate(starter) : null);
  const slots = [];
  const problems = [];
  let imageBound = false;
  let imageMissing = false;
  const elements = cardTemplate ? bindingElements(cardTemplate) : null;
  (elements || []).forEach((el, i) => {
    const fallback = textOf(el);
    const { kind, attr, value: raw } = bindingOf(el);
    let value = '';
    if (kind === 'field') {
      const name = String(raw).trim().toLowerCase();
      if (!FIELDS.includes(name)) problems.push({ i, attr, value: name, reason: 'unknown field' });
      value = fields[name] || '';
      if (name === 'image') { imageBound = true; if (!value) imageMissing = true; slots.push({ i, kind, field: name, src: value, hidden: !value }); return; }
    } else if (kind === 'text') {
      const found = selectAll(doc, raw);
      if (!found) problems.push({ i, attr, value: raw, reason: selectorProblem(raw) || 'invalid selector' });
      value = found && found.length ? textOf(found[0]) : '';
    } else if (kind === 'count') {
      const found = selectAll(doc, raw);
      if (!found) problems.push({ i, attr, value: raw, reason: selectorProblem(raw) || 'invalid selector' });
      value = found && found.length ? String(found.length) : '';
    } else {
      const found = selectAll(doc, raw);
      if (!found) problems.push({ i, attr, value: raw, reason: selectorProblem(raw) || 'invalid selector' });
      const matched = found && found.length ? String(found[0].getAttribute('src') || '').trim() : '';
      if (matched && !imageAllowed(matched)) problems.push({ i, attr, value: matched, reason: 'image is not on this host' });
      const src = matched && imageAllowed(matched) ? matched : '';
      slots.push({ i, kind, src, hidden: !src });
      return;
    }
    const text = value || fallback;
    slots.push({ i, kind, text, hidden: !text });
  });
  const headline = cardTemplate ? headlineText(cardTemplate, elements, slots) : null;
  const hostAttrs = { 'data-title-size': titleSize(headline ?? fields.title) };
  if (imageBound && imageMissing) hostAttrs['data-missing-image'] = '';
  const inherit = Boolean(cardTemplate && cardTemplate.hasAttribute('inherit-styles'));
  return { mode: template ? 'card' : 'default', starter, fields, slots, hostAttrs, inherit, problems };
}
