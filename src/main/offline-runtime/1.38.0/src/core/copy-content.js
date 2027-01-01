// Copy-only content: marked regions that stay in the file, in normal saves, in snapshots
// and in recovery storage, and are removed only from the bytes of a copy someone asks for.
// The removal is a splice on the original string using parse5's source offsets, so every
// byte outside a removed range survives, templates and implicit end tags included.
// Site analytics (the injected tag, a standalone analytics bundle, and the analytics plugin on the clay.js tag) never travels with a copy.

import { parse } from "../vendor/parse5.vendor.js";

const CLAY = "clay";
const PAID_ONLY = "data-paid-only";
const NO_COPY = "no-copy";
const CONDITIONAL_FORMS = "no-copy-unless:paid-forms";
const CONDITIONAL_OWNER = "no-copy-unless:owner";
const CLAY_TOKENS = /[\t\n\f\r ]+/;

function attributeOf(node, name) {
  return node.attrs?.find((attr) => attr.name === name)?.value ?? null;
}

function childrenOf(node) {
  return node.content ? [...(node.childNodes || []), node.content] : (node.childNodes || []);
}

function eachElement(node, visit) {
  visit(node);
  for (const child of childrenOf(node)) eachElement(child, visit);
}

function clayTokensOf(node) {
  return (attributeOf(node, CLAY) ?? "").split(CLAY_TOKENS);
}

// Site analytics never travels with a copy: the platform's injected tag (data-clay-analytics), a
// standalone analytics bundle, and the `analytics` plugin on the clay.js tag all go. The plugin is
// cut out of the src attribute's own bytes, so the rest of the tag and the file stay as written.
const CLAY_SRC = /\bclay(?:\.(?:min|standalone))?\.js\?/;
const ANALYTICS_ATTR = "data-clay-analytics";
// Matches standalone ClayJS/Hyperclay analytics bundles without catching unrelated third-party scripts.
const ANALYTICS_BUNDLE = /^(?:(?:https?:)?\/\/(?:(?:[\w-]+\.)?clayjs\.com\/v\d+|[^/\s]+\/_)|\/_)\/analytics\.js(?:[?#][^\s]*)?$/i;
const ATTR_PARTS = /^([^=]+=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]*))$/;
const PLUGINS_PARAM = /(\?|&amp;|&)(plugins)=([^&#]*)/gi;
const PLUGIN_SEPARATOR = /,|%2C/i;

function decodePluginToken(token) {
  try { return decodeURIComponent(token.replace(/\+/g, " ")); } catch { return token; }
}

function isAnalyticsElement(node) {
  if (node.tagName !== "script") return false;
  if (node.attrs?.some((attr) => attr.name === ANALYTICS_ATTR)) return true;
  const src = attributeOf(node, "src");
  return typeof src === "string" && ANALYTICS_BUNDLE.test(src.trim());
}

// The raw `src="..."` text with `analytics` removed from every `plugins=` parameter inside the
// attribute value, preserving quotes and untouched bytes, or null when nothing changed.
function withoutAnalyticsPlugin(raw) {
  const parts = ATTR_PARTS.exec(raw);
  if (!parts) return null;
  const prefix = parts[1];
  const quote = parts[2] !== undefined ? "\"" : parts[3] !== undefined ? "'" : "";
  let inner = parts[2] ?? parts[3] ?? parts[4] ?? "";
  let changed = false;

  for (;;) {
    PLUGINS_PARAM.lastIndex = 0;
    let match;
    let found = null;
    while ((match = PLUGINS_PARAM.exec(inner)) !== null) {
      const [whole, lead, paramKey, value] = match;
      const tokens = value.split(PLUGIN_SEPARATOR);
      if (!tokens.some((token) => decodePluginToken(token).trim().toLowerCase() === "analytics")) continue;
      const kept = tokens
        .map((token) => token.trim())
        .filter((token) => token && decodePluginToken(token).trim().toLowerCase() !== "analytics");
      found = { match, whole, lead, paramKey, value, kept };
      break;
    }
    if (!found) break;
    changed = true;
    const { match: m, whole, lead, paramKey, value, kept } = found;
    const before = inner.slice(0, m.index);
    const after = inner.slice(m.index + whole.length);
    if (kept.length) {
      const sep = value.match(PLUGIN_SEPARATOR)?.[0] ?? ",";
      inner = `${before}${lead}${paramKey}=${kept.join(sep)}${after}`;
    } else if (lead !== "?") {
      inner = before + after;
    } else {
      const next = /^(?:&amp;|&)/i.exec(after);
      inner = next ? `${before}?${after.slice(next[0].length)}` : before + after;
    }
  }

  return changed ? `${prefix}${quote}${inner}${quote}` : null;
}

function analyticsPluginRange(html, node, ranges) {
  if (node.tagName !== "script") return;
  const value = attributeOf(node, "src");
  const location = node.sourceCodeLocation?.attrs?.src;
  if (!value || !CLAY_SRC.test(value) || !location) return;
  const replacement = withoutAnalyticsPlugin(html.slice(location.startOffset, location.endOffset));
  if (replacement !== null) ranges.push({ start: location.startOffset, end: location.endOffset, replacement });
}

// The marker is compared to a feature key exactly: no trim, no lowercase, so a typo, an
// empty value or `FORMS` strips nothing and the content stays, which is the direction
// that fails closed. `clay="no-copy-unless:paid-forms"` is the approved spelling of the
// same condition.
function paidMarkersOf(node) {
  const markers = [];
  const value = attributeOf(node, PAID_ONLY);
  if (value !== null) markers.push(value);
  if (clayTokensOf(node).includes(CONDITIONAL_FORMS)) markers.push("forms");
  return [...new Set(markers)];
}

function lastDescendantEnd(node) {
  let end = null;
  eachElement(node, (entry) => {
    const entryEnd = entry.sourceCodeLocation?.endOffset;
    if (typeof entryEnd === "number" && entryEnd >= 0 && (end === null || entryEnd > end)) end = entryEnd;
  });
  return end;
}

function endOffsetFor(node) {
  const location = node.sourceCodeLocation;
  if (typeof location?.endOffset === "number" && location.endOffset >= 0) return location.endOffset;
  const fallback = lastDescendantEnd(node) ?? location?.startTag?.endOffset ?? null;
  if (fallback === null) return null;
  console.warn(`clayjs: <${node.tagName}> has no end offset; removing through ${fallback}`);
  return fallback;
}

function markedRanges(html, features, owner) {
  const ranges = [];
  eachElement(parse(html, { sourceCodeLocationInfo: true }), (node) => {
    const markers = paidMarkersOf(node);
    const tokens = clayTokensOf(node);
    analyticsPluginRange(html, node, ranges);
    const unconditional = tokens.includes(NO_COPY) || (!owner && tokens.includes(CONDITIONAL_OWNER)) || isAnalyticsElement(node);
    const conditional = features === null ? markers.length > 0 : markers.some((marker) => features.includes(marker));
    if (!unconditional && !conditional) return;
    const start = node.sourceCodeLocation?.startOffset;
    const end = typeof start === "number" ? endOffsetFor(node) : null;
    if (typeof start === "number" && start >= 0 && end !== null && end > start) ranges.push({ start, end });
  });
  return ranges.filter((range, index) => !ranges.some((other, otherIndex) =>
    otherIndex !== index && other.start <= range.start && range.end <= other.end));
}

function leadingRunStart(html, start) {
  const newline = html.lastIndexOf("\n", start - 1);
  if (newline < 0 || /\S/.test(html.slice(newline + 1, start))) return start;
  return html[newline - 1] === "\r" ? newline - 1 : newline;
}

function spliceRanges(html, ranges) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  let stripped = html;
  let limit = html.length;
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const { start, end, replacement } = sorted[index];
    if (end > limit) continue;
    const from = replacement === undefined ? leadingRunStart(html, start) : start;
    if (from >= end) continue;
    stripped = stripped.slice(0, from) + (replacement ?? "") + stripped.slice(end);
    limit = from;
  }
  return stripped;
}

// `features` decides the conditional regions: null (the default, and the offline
// destination) strips every one of them, while a list strips only the missing features
// it names. Unconditional `no-copy` content always goes. `no-copy-unless:owner` marks what
// other people wrote into the page: it goes too, unless the caller knows that the copy is
// for the page's owner.
export function stripCopyContent(html, features = null, { owner = false } = {}) {
  if (typeof html !== "string" || !/clay|data-paid-only|analytics\.js/i.test(html)) return html;
  return spliceRanges(html, markedRanges(html, features, owner));
}
