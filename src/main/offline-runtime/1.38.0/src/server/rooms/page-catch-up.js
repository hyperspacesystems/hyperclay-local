import { load } from 'cheerio';
import { merge3, mergeJson } from 'hyper-morph';
import { catchUpPage } from '../../page/ybind/catch-up.js';
import { foldPage } from '../../page/ybind/fold.js';
import { blocksFromPageValues } from '../../page/ybind/decode.js';
import { fragmentCleaner, parseModel, project, renderModel, revOf } from '../../page/projection.js';
import { blockeditorFormatFloor } from '../../core/page-format.js';
import { articleOf, stampPageRev } from './page-rebase.js';
import { inert } from './page-state.js';
import { inspectPage } from './page-admission.js';
import { serializeLive } from './live-data-ops.js';

// The stored page tag with a new value. live-at and live-by name the room write that made
// the old text, so the new text carries neither, as a tab's own save does.
function retag(tag, value) {
  const node = load(tag, { sourceCodeLocationInfo: true })('script[merge="blockeditor"]').get(0);
  const { startTag, attrs = {} } = node.sourceCodeLocation;
  let open = tag.slice(startTag.startOffset, startTag.endOffset);
  const stamps = Object.entries(attrs).filter(([name]) => name === 'live-at' || name === 'live-by').map(([, at]) => at).sort((a, b) => b.startOffset - a.startOffset);
  for (const at of stamps) {
    const from = at.startOffset - startTag.startOffset;
    open = open.slice(0, /\s/.test(open[from - 1]) ? from - 1 : from) + open.slice(at.endOffset - startTag.startOffset);
  }
  return `${open}${serializeLive(value)}</script>`;
}

// The file as a tab's save of value writes it (save-projection.js projectInto): the
// article rendered from the page state and stamped with its revision, the rest kept.
function savedFile(html, value, doc) {
  const blocks = blocksFromPageValues([value]);
  const model = project(blocks);
  const fallbackOf = (id) => (typeof blocks[id]?.artifact?.fallbackHtml === 'string' ? blocks[id].artifact.fallbackHtml : '');
  const [start, end] = articleOf(html, doc).inner;
  // Through the document, as a tab's save serializes it (open="", &nbsp;), so a checkout
  // of a tab-saved file comes back byte for byte.
  const holder = doc.createElement('article');
  holder.innerHTML = renderModel(model, { fallbackOf, clean: fragmentCleaner(doc) });
  const body = html.slice(0, start) + holder.innerHTML + html.slice(end);
  return stampPageRev(body, revOf(model), blockeditorFormatFloor(html));
}

// Whether the article was changed after the editor last wrote it: its data-rev no longer
// names its own content. A file an editor saved (a tab, Hyperclay Desktop, a catch-up) reads false.
export function articleEditedByHand(html, createDocument) {
  const found = articleOf(html, createDocument());
  if (!found) return false;
  const rev = found.article.getAttribute('data-rev');
  return !rev || revOf(parseModel(found.article, { seed: rev })) !== rev;
}

// One outside edit of a page file, as the host sees it: tag is the stored page tag exactly
// as the host holds it, html the file on disk. The answer says what the host does next.
export function catchUpFile({ tag, html, createDocument, clientID }) {
  const doc = createDocument();
  const found = articleOf(html, doc);
  if (!found) {
    const count = load(html)('article[data-blockeditor]').toArray().filter((node) => !inert(node)).length;
    if (!count) return { kind: 'unmanaged' };
    return { kind: 'pending', code: count > 1 ? 'ambiguous-article' : 'unclosed-article' };
  }
  const page = typeof tag === 'string' ? inspectPage(tag) : { kind: 'none' };
  if (page.kind !== 'yjs') return { kind: 'fresh', code: 'invalid-state' };
  try {
    const out = catchUpPage(page.tags[0][1], found.article, { doc, merge3, mergeJson, clientID });
    if (!out.update) return { kind: 'unchanged' };
    return { kind: 'edited', tag: retag(tag, out.value), html: savedFile(html, out.value, doc), update: out.update, rung: out.rung };
  } catch (error) {
    if (!error?.code) throw error;
    if (error.code === 'empty-state') return { kind: 'fresh', code: error.code };
    return { kind: 'pending', code: error.code, message: error.message };
  }
}

// The stored page tag with its history folded into one update of the same page, when no tab
// holds the history open. Every item gets a new id, so the folded tag is a new generation.
export function foldFile({ tag, minBytes, keep, saves }) {
  const page = typeof tag === 'string' ? inspectPage(tag) : { kind: 'none' };
  if (page.kind !== 'yjs') return { kind: 'unchanged', code: 'invalid-state' };
  try {
    const out = foldPage(page.tags[0][1], { minBytes, keep, saves });
    if (!out.value) return { kind: 'unchanged', code: out.code };
    return { kind: 'folded', tag: retag(tag, out.value), before: out.before, after: out.after };
  } catch (error) {
    if (!error?.code) throw error;
    return { kind: 'unchanged', code: error.code };
  }
}
