import { isDeepStrictEqual } from 'node:util';
import { parse } from 'parse5';
import { parseJsonRelaxed } from 'hyper-morph/json-parse';
import { LIVE_LIMITS, cloneJson, formatBy, serializeLive, stampOf, textHash, unionRanges } from '../rooms/index.js';
import { attr, scriptOf, scriptTagsIn, shortened, storeName, textOf, tokensOf } from '../rooms/live-data-tags.js';
import { ARTIFACT_SCRIPT, countsIn, cut, insertionPoint } from '../artifact/lines.js';
import { blocksFromYValue } from '../../page/ybind/decode.js';
import { YDecodeError } from '../../page/ybind/provider.js';
import { MARKS, OPAQUE, canon, fragmentCleaner, renderBlocks } from '../../page/projection.js';
import { classifyFile, readBack } from '../../page/adopt.js';
import { merge3, mergeJson } from 'hyper-morph';
import { mergePageModels } from '../../page/merge.js';
import { documentTitle } from '../../page/document-title.js';

const PAGE = /^blockeditor(\.[0-9]+)?$/;
const TITLE_MODE = 'clay-seo-title-mode';
const escapeAttr = (value) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

function provenanceOf(room, store) {
  const frames = unionRanges(store.log.filter((entry) => entry.from && entry.seq <= room.seq)
    .map((entry) => [entry.from, [[entry.n, entry.n]]]));
  if (!frames.length || !Number.isSafeInteger(room.seq + 1)) return null;
  return formatBy({ v: 2, frames, ancestors: [], capture: [`checkpoint_${textHash(room.epoch)}`, room.seq + 1] });
}

export function captureCheckpoint(room, { nodeId, roomKey }) {
  if (!room || room.key !== roomKey || String(room.nodeId) !== String(nodeId)) throw new TypeError('The room identity changed');
  const { epoch, seq } = room;
  const generation = room.blockeditorTransition?.id ?? null;
  const stores = [...room.stores].filter(([, store]) => !store.ephemeral).map(([name, store]) => {
    const text = serializeLive(store.value);
    return { name, value: cloneJson(store.value), text, liveAt: stampOf(epoch, seq, text), provenance: provenanceOf(room, store) };
  });
  return { roomKey, nodeId, epoch, generation, seq, stores, adopted: room.adopted ?? null };
}

function inspect(html) {
  const { text, place } = shortened(html);
  const root = parse(text, { sourceCodeLocationInfo: true });
  const placed = (location) => Object.fromEntries(Object.entries(location).map(([key, value]) =>
    [key, value !== null && typeof value === 'object' ? placed(value) : /Offset$/.test(key) ? place(value) : value]));
  const tags = new Map();
  const duplicates = new Set();
  const articles = [];
  const titleModes = [];
  let head = null;
  let body = null;
  let title = null;
  function visit(node, inert = false) {
    if (!node.tagName) { for (const child of node.childNodes ?? []) visit(child, inert); return; }
    const blocked = inert || node.tagName === 'template' || node.tagName === 'noscript';
    if (!blocked && node.tagName === 'head') head = node;
    if (!blocked && node.tagName === 'body') body = node;
    if (!blocked && node.parentNode === head && node.tagName === 'title' && !title) title = node;
    if (!blocked && node.parentNode === head && node.tagName === 'meta' && (attr(node, 'name') ?? '').trim().toLowerCase() === TITLE_MODE) {
      titleModes.push(attr(node, 'content'));
    }
    if (!blocked && node.tagName === 'article' && attr(node, 'data-blockeditor') !== undefined) articles.push(node);
    const name = !blocked && node.tagName === 'script' ? storeName(node) : null;
    if (name) {
      if (tags.has(name)) duplicates.add(name);
      else tags.set(name, scriptOf(node, html, place));
    }
    for (const child of node.childNodes ?? []) visit(child, blocked);
    if (node.content) visit(node.content, blocked);
  }
  visit(root);
  for (const name of duplicates) tags.delete(name);
  if (text !== html) {
    for (const node of new Set([head, body, title, ...articles, ...(head?.childNodes ?? []), ...(body?.childNodes ?? [])])) {
      if (node?.sourceCodeLocation) node.sourceCodeLocation = placed(node.sourceCodeLocation);
    }
  }
  return { article: articles.length === 1 ? articles[0] : null, tags, head, body, title, titleModes };
}

function startTag(html, tag, store) {
  const removed = Object.entries(tag.attrsAt)
    .filter(([name]) => name === 'live-at' || name === 'live-by')
    .map(([, range]) => range).sort((a, b) => b.start - a.start);
  let raw = html.slice(tag.start, tag.textStart);
  for (const range of removed) {
    const at = range.start - tag.start;
    raw = raw.slice(0, /\s/.test(raw[at - 1]) ? at - 1 : at) + raw.slice(range.end - tag.start);
  }
  const insert = ` live-at="${escapeAttr(store.liveAt)}"${store.provenance ? ` live-by="${escapeAttr(store.provenance)}"` : ''}`;
  return raw.slice(0, -1) + insert + '>';
}

function projection(capture) {
  const page = capture.stores.find((store) => store.name === 'blockeditor');
  if (!page || capture.stores.some((store) => PAGE.test(store.name) && store.name !== 'blockeditor')) return { kind: 'refused', reason: 'invalid-document' };
  try {
    const blocks = blocksFromYValue(page.value);
    if (Object.values(blocks).some((block) => block.t === 'tool' || (block.t === 'table' && !Object.keys(block.cols ?? {}).length))) {
      return { kind: 'refused', reason: 'unsupported-projection' };
    }
    return { kind: 'ok', blocks };
  } catch (error) {
    if (error instanceof YDecodeError) {
      return { kind: 'refused', reason: error.code === 'incomplete-update' || error.code === 'unresolved-update' ? 'incomplete-blockeditor'
        : error.code === 'unsupported-content' ? 'unknown-blockeditor-content' : 'invalid-document' };
    }
    throw error;
  }
}

const holdsStores = (tags, capture) => capture.stores.every(({ name }) => tags.get(name)?.closed && !tokensOf(tags.get(name)).includes('ephemeral'));

function placements(html, capture) {
  const { article, tags, head, body, title, titleModes } = inspect(html);
  if (!article?.sourceCodeLocation?.startTag || !article.sourceCodeLocation.endTag ||
    !holdsStores(tags, capture)) return null;
  const articleStart = article.sourceCodeLocation.startOffset;
  const articleEnd = article.sourceCodeLocation.endOffset;
  if (capture.stores.some((store) => {
    const tag = tags.get(store.name);
    return tag.start < articleEnd && tag.end > articleStart;
  })) return null;
  return { article, tags, head, body, title, titleModes };
}

function storesOnly(html, capture) {
  if (capture.stores.some((store) => PAGE.test(store.name))) return null;
  // Only the article of the block editor needs the whole tree, and that of a page of 2 MB does not fit in a Worker.
  const { article, tags } = /data-blockeditor/i.test(html) ? inspect(html)
    : { article: null, tags: new Map([...storesOf(html)].filter(([, same]) => same.length === 1).map(([name, [tag]]) => [name, tag])) };
  return article || !holdsStores(tags, capture) ? { kind: 'refused', reason: 'invalid-document' } : { kind: 'ok', tags };
}

function storeEdits(html, tags, capture) {
  return capture.stores.flatMap((store) => {
    const tag = tags.get(store.name);
    return [
      { start: tag.start, end: tag.textStart, text: startTag(html, tag, store) },
      { start: tag.textStart, end: tag.textEnd, text: store.text },
    ];
  });
}

function storesCurrent(html, tags, capture) {
  return capture.stores.every((store) => {
    try {
      return canon(parseJsonRelaxed(textOf(html, tags.get(store.name)))) === canon(store.value);
    } catch { return false; }
  });
}

function replace(html, edits) {
  return edits.sort((a, b) => b.start - a.start).reduce((out, edit) =>
    out.slice(0, edit.start) + edit.text + out.slice(edit.end), html);
}

const customTitleOf = (titleModes) =>
  titleModes.some((content) => String(content ?? '').trim().toLowerCase() === 'custom');

const escapeTitle = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function titleTextOf(node) {
  let out = '';
  const walk = (current) => {
    for (const child of current.childNodes ?? []) {
      if (child.nodeName === '#text') out += child.value;
      else walk(child);
    }
  };
  if (node) walk(node);
  return out;
}

// A title with no element of its own goes after the head's start tag, else before its
// first child, else before the body starts.
function titleAt(placement) {
  const head = placement.head?.sourceCodeLocation;
  if (head?.startTag) return head.startTag.endOffset;
  const inside = (placement.head?.childNodes ?? []).find((node) => node.sourceCodeLocation);
  if (inside) return inside.sourceCodeLocation.startOffset;
  const body = placement.body?.sourceCodeLocation;
  if (body?.startTag) return body.startTag.startOffset;
  const first = (placement.body?.childNodes ?? []).find((node) => node.sourceCodeLocation);
  return first ? first.sourceCodeLocation.startOffset : null;
}

function titleEdit(placement, title) {
  if (placement.title) {
    const loc = placement.title.sourceCodeLocation;
    if (!loc?.startTag || !loc.endTag) return null;
    return { start: loc.startTag.endOffset, end: loc.endTag.startOffset, text: escapeTitle(title) };
  }
  const at = titleAt(placement);
  return at === null ? null : { start: at, end: at, text: `<title>${escapeTitle(title)}</title>` };
}

// Whether the room's blocks already carry everything the hand-edited article
// changed since its tag was written: merging those changes in changes nothing.
function holdsEdit(found, blocks, doc, balanceFragment) {
  const current = readBack(blocks, doc, "", { balanceFragment });
  const merged = mergePageModels(found.baseItems, current, found.parsed, { doc, merge3, mergeJson });
  return canon(merged.items) === canon(current);
}

// Whether a page document (its page tag included) holds an article edited
// outside the editor since the tag was written, so open tabs must adopt it.
// A save asks this several times of the same document (before the write, for
// the recovered copy, for the adoption offer): the last answer is kept.
let lastAdoption = { html: null, answer: false };

export function needsAdoption(html, { createDocument }) {
  if (typeof html !== 'string' || typeof createDocument !== 'function') return false;
  if (lastAdoption.html === html) return lastAdoption.answer;
  const answer = adoptionNeeded(html, createDocument);
  lastAdoption = { html, answer };
  return answer;
}

function adoptionNeeded(html, createDocument) {
  const { article: node, tags } = inspect(html);
  const loc = node?.sourceCodeLocation;
  if (!loc?.startTag || !loc.endTag) return false;
  const pageTags = [...tags].filter(([name]) => PAGE.test(name)).map(([, tag]) => tag);
  if (!pageTags.length) return false;
  const doc = createDocument();
  try {
    const values = pageTags.map((tag) => parseJsonRelaxed(textOf(html, tag)));
    const article = doc.createElement('article');
    const revision = attr(node, 'data-rev');
    if (revision !== undefined) article.setAttribute('data-rev', revision);
    article.innerHTML = html.slice(loc.startTag.endOffset, loc.endTag.startOffset);
    return classifyFile(article, values).kind === 'adopt';
  } catch {
    return false;
  } finally {
    doc.defaultView?.close?.();
  }
}

// An article that carries a semantic envelope holds content this renderer cannot
// project from the room's blocks. Rewriting it would drop that content, so the
// checkpoint refuses instead, leaving the file as it stands.
const holdsEnvelope = (html) => html.includes(`${OPAQUE}="`) || html.includes(`${MARKS}="`);

// recovery: render the room's blocks even over an article it has not merged, for
// a recovered copy of its edits (the file itself keeps the outside edit).
export function renderCheckpoint(currentHtml, capture, { createDocument, balanceFragment = null, recovery = false }) {
  const only = storesOnly(currentHtml, capture);
  if (only) return only.kind === 'ok' ? { kind: 'ok', html: replace(currentHtml, storeEdits(currentHtml, only.tags, capture)), revision: null } : only;
  const placement = placements(currentHtml, capture);
  if (!placement || typeof createDocument !== 'function') return { kind: 'refused', reason: 'invalid-document' };
  const decoded = projection(capture);
  if (decoded.kind === 'refused') return decoded;
  const doc = createDocument();
  if (!doc?.createElement) return { kind: 'refused', reason: 'invalid-document' };
  let rendered;
  try {
    const article = doc.createElement('article');
    const articleLoc = placement.article.sourceCodeLocation;
    const revision = attr(placement.article, 'data-rev');
    if (revision !== undefined) article.setAttribute('data-rev', revision);
    article.innerHTML = currentHtml.slice(articleLoc.startTag.endOffset, articleLoc.endTag.startOffset);
    const pageValues = [...placement.tags].filter(([name]) => PAGE.test(name)).map(([, tag]) => parseJsonRelaxed(textOf(currentHtml, tag)));
    const found = classifyFile(article, pageValues);
    // A tab that merged this article says so on the frame that carried the
    // merge; otherwise the blocks must show the edit.
    if (!recovery && found.kind === 'adopt' && capture.adopted !== found.A && !holdsEdit(found, decoded.blocks, doc, balanceFragment)) return { kind: 'refused', reason: 'needs-adoption' };
    const current = currentHtml.slice(articleLoc.startTag.endOffset, articleLoc.endTag.startOffset);
    rendered = renderBlocks(decoded.blocks, { clean: fragmentCleaner(doc, { balanceFragment }) });
    if (current !== rendered.html && holdsEnvelope(current)) return { kind: 'refused', reason: 'unknown-blockeditor-content' };
  }
  catch (error) {
    if (error instanceof YDecodeError || error instanceof SyntaxError) return { kind: 'refused', reason: 'invalid-document' };
    throw error;
  }
  finally { doc.defaultView?.close?.(); }
  const edits = storeEdits(currentHtml, placement.tags, capture);
  const articleLoc = placement.article.sourceCodeLocation;
  const articleOpen = currentHtml.slice(articleLoc.startTag.startOffset, articleLoc.startTag.endOffset);
  const rev = ` data-rev="${rendered.rev}"`;
  const revLoc = articleLoc.attrs?.['data-rev'];
  const articleStart = revLoc ? articleOpen.slice(0, revLoc.startOffset - articleLoc.startTag.startOffset) +
    articleOpen.slice(revLoc.endOffset - articleLoc.startTag.startOffset) : articleOpen;
  edits.push({ start: articleLoc.startTag.startOffset, end: articleLoc.startTag.endOffset, text: articleStart.slice(0, -1) + rev + '>' });
  edits.push({ start: articleLoc.startTag.endOffset, end: articleLoc.endTag.startOffset, text: rendered.html });
  if (!customTitleOf(placement.titleModes)) {
    const edit = titleEdit(placement, documentTitle(rendered.model, { currentTitle: titleTextOf(placement.title), keepWithoutHeading: true }));
    if (edit) edits.push(edit);
  }
  return { kind: 'ok', html: replace(currentHtml, edits), revision: rendered.rev };
}

export function isCheckpointCurrent(currentHtml, capture) {
  const only = storesOnly(currentHtml, capture);
  if (only) return only.kind === 'ok' && storesCurrent(currentHtml, only.tags, capture);
  const placement = placements(currentHtml, capture);
  if (!placement) return false;
  const decoded = projection(capture);
  if (decoded.kind === 'refused') return false;
  const rendered = renderBlocks(decoded.blocks);
  const articleLoc = placement.article.sourceCodeLocation;
  if (attr(placement.article, 'data-rev') !== rendered.rev ||
    currentHtml.slice(articleLoc.startTag.endOffset, articleLoc.endTag.startOffset) !== rendered.html) return false;
  if (!customTitleOf(placement.titleModes) && titleTextOf(placement.title) !== documentTitle(rendered.model, { currentTitle: titleTextOf(placement.title), keepWithoutHeading: true })) return false;
  return storesCurrent(currentHtml, placement.tags, capture);
}

const encoder = new TextEncoder();
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => (isObject(value) && Object.hasOwn(value, key) ? value[key] : undefined);
const isKept = (tag) => tokensOf(tag).includes('kept');

// One value out of three: `now` is stored, `sent` is in the new version, and `from` is what the sender started from.
// Without `proved` nobody knows what the sender started from, so the new version can only add. A value that both sides
// changed stays as it is stored: the new version is kept as a version of the file, and what people typed is nowhere else.
function merged(now, sent, from, how, count) {
  if (sent === undefined) {
    if (now === undefined || !how.proved || from === undefined) return now;
    if (how.tracked && isDeepStrictEqual(now, from)) {
      count.removed += 1;
      return undefined;
    }
    count[how.tracked ? 'notUsed' : 'putBack'] += 1;
    return now;
  }
  const isUntouched = () => how.proved && from !== undefined && isDeepStrictEqual(sent, from);
  if (now === undefined) {
    if (isUntouched()) return undefined;
    count.added += 1;
    return sent;
  }
  if (isObject(now) && isObject(sent)) {
    const keys = new Set([...Object.keys(now), ...Object.keys(sent)]);
    return Object.fromEntries([...keys].map((key) => [key, merged(own(now, key), own(sent, key), own(from, key), how, count)]).filter(([, value]) => value !== undefined));
  }
  if (isDeepStrictEqual(now, sent) || isUntouched()) return now;
  if (how.proved && from !== undefined && isDeepStrictEqual(now, from)) {
    count.added += 1;
    return sent;
  }
  count.notUsed += 1;
  return now;
}

// The live tags of a page by name. A name can stand in a file twice.
function storesOf(html) {
  const stores = new Map();
  for (const script of html === null ? [] : scriptTagsIn(html)) {
    const name = storeName(script);
    if (stores.has(name)) stores.get(name).push(script);
    else if (name) stores.set(name, [script]);
  }
  return stores;
}

// The value of all tags of one name. Two tags of one name are joined, so that neither loses its entries.
function valueOf(html, tags) {
  return tags.reduce((all, tag) => {
    try {
      const value = cloneJson(parseJsonRelaxed(textOf(html, tag).trim() || '{}'));
      if (value === null || typeof value !== 'object') return all;
      return all === null ? value : merged(all, value, undefined, {}, {});
    } catch (error) {
      if (error instanceof RangeError) throw error;
      return all;
    }
  }, null);
}

/**
 * What a page becomes when a new version arrives: the new version, with the data of the stored one in every tag that is
 * marked "live kept". Everything outside those tags is the new version, byte for byte.
 *
 * @param {object} options
 * @param {string} options.html - the new version
 * @param {string|null} options.stored - the page as it is stored
 * @param {string|null} [options.base] - the version the sender says it started from. It counts for a tag that still
 *   carries the live-at stamp of that version.
 * @param {boolean} [options.tracked] - the new version was made out of `base` itself, by an edit of its text or by a
 *   desktop that keeps count, so an entry that is not in it was taken out
 * @returns {{ html: string, stores: Record<string, { kept: Record<string, number>, added: number, removed: number, putBack: number, notUsed: number, tooLarge?: true }> }}
 *   For each tag: how many entries every collection holds now (`kept`), and how many places in the data the new version
 *   changed (`added`), took out (`removed`), had left out and got back (`putBack`), or brought in vain because the stored
 *   page had changed there too (`notUsed`). `tooLarge`: both together are too large for a room, or nested too deep to
 *   join, so all of what is stored stays and nothing of the new data is used.
 */
export function keepStores({ html, stored, base = null, tracked = false }) {
  if (![html, stored].some((text) => /\bkept\b/.test(text ?? ''))) return { html, stores: {} };
  const held = storesOf(stored);
  const sent = storesOf(html);
  const started = base === stored ? held : storesOf(base);
  const stores = {};
  const edits = [];
  const absent = [];
  for (const name of new Set([...held.keys(), ...sent.keys()])) {
    const old = held.get(name) ?? [];
    const tags = sent.get(name) ?? [];
    const before = started.get(name) ?? [];
    if (!old.some(isKept) && tags.filter(isKept).length < 2) continue;
    const stamp = tags.length === 1 && before.length === 1 ? attr(tags[0], 'live-at') : undefined;
    const proved = tags.length === 1 && before.length === 1 && (tracked || (Boolean(stamp) && stamp === attr(before[0], 'live-at')));
    let count = { added: 0, removed: 0, putBack: 0, notUsed: 0 };
    let now = null;
    let value = null;
    let next = null;
    let fits = true;
    let same = true;
    try {
      now = valueOf(stored, old);
      value = valueOf(html, tags);
      next = now ?? value;
      if (now !== null && value !== null) {
        next = merged(now, value, proved ? valueOf(base, before) ?? undefined : undefined, { proved, tracked }, count);
        fits = encoder.encode(serializeLive(next)).length <= LIVE_LIMITS.storeBytes;
        same = isDeepStrictEqual(now, next);
      } else if (now !== null && tags.length) count.notUsed += 1;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      fits = false;
    }
    if (!fits) {
      next = now;
      same = true;
      count = { added: 0, removed: 0, putBack: 0, notUsed: 1 };
    }
    stores[name] = { kept: countsIn(next), ...count, ...(!fits && { tooLarge: true }) };
    // The start tag comes along with the data it belongs to: it carries the stamp that places the data in the room.
    const [source, [tag, ...others]] = old.length && (now !== null || value === null || !fits) ? [stored, old] : [html, tags];
    const unchanged = next === null || (!others.length && same);
    const text = source.slice(tag.start, tag.textStart) + (unchanged ? source.slice(tag.textStart, tag.textEnd) : serializeLive(next)) + (source.slice(tag.textEnd, tag.end) || '</script>');
    if (!tags.length) absent.push(`\n${text}`);
    tags.forEach((each, i) => edits.push(i ? cut(html, each) : { start: each.start, end: each.end, text }));
  }
  if (absent.length) {
    const at = insertionPoint(html);
    edits.push({ start: at, end: at, text: absent.join('') });
  }
  return { html: replace(html, edits), stores };
}

/** The page without its kept data and without the script line a host adds, to tell whether two versions are the same page. */
export function pageOnly(html) {
  if (!/\bkept\b|\/artifact\.js/.test(html)) return html;
  const isLine = (script) => (storeName(script) !== null && isKept(script)) || ARTIFACT_SCRIPT.test(attr(script, 'src') ?? '');
  return replace(html, scriptTagsIn(html).filter(isLine).map((script) => cut(html, script)));
}
