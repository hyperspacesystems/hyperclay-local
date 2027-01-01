import { defaultTreeAdapter, parse } from 'parse5';
import { parseStamp } from './live-data-ops.js';
import { parseBy } from './live-provenance.js';

const NAME = /^[A-Za-z0-9_.:-]{1,64}$/;
// Long runs that cannot change how the rest of a page is read: base64, and the JSON of a data tag. parse5 takes text one
// character at a time and needs about 30 bytes for each, so a picture of 4 MB inside a page took 400 MB.
// Only a tag with plain attributes counts, because a ">" inside a value does not end the tag.
// The end of a run is searched for and not matched: a pattern remembers each character it took, and V8 gives up at a
// picture of 8 MB.
const OPENING = /;base64,|<script(?=[^<>]{0,500}\bapplication\/json\b)(?:\s+[\w:.-]+(?:=(?:"[^"<>]*"|'[^'<>]*'|[^\s"'<>=`]+))?){1,40}\s*>/gi;
const NOT_BASE64 = /[^A-Za-z0-9+/=]/g;
const LONG = 2048;

export const attr = (node, name) => node.attrs.find((item) => item.name === name)?.value;
export const tokensOf = (node) => (attr(node, 'clay') ?? '').split(/\s+/);

/** The name of the live store a script element holds, or null when it is not a live tag. */
export function storeName(node) {
  const name = attr(node, 'merge');
  if (!name || !NAME.test(name) || attr(node, 'src') !== undefined || !tokensOf(node).includes('live')) return null;
  const type = (attr(node, 'type') ?? '').split(';')[0].trim().toLowerCase();
  return type === 'application/json' || type.endsWith('+json') ? name : null;
}

function endOfBase64(html, start) {
  NOT_BASE64.lastIndex = start;
  return NOT_BASE64.exec(html)?.index ?? html.length;
}

/** Where the text of a data tag ends, or -1 when something else than its end tag comes first. */
function endOfData(html, start) {
  const end = html.indexOf('<', start);
  return /^<\/script/i.test(html.slice(end, end + 8)) ? end : -1;
}

/** A page without its long runs, to parse; `place` gives the place in the page itself for a place in `text`. */
export function shortened(html) {
  const cuts = [], kept = [];
  let from = 0, gone = 0;
  OPENING.lastIndex = 0;
  for (let found; (found = OPENING.exec(html)); ) {
    const start = found.index + found[0].length;
    const end = found[0][0] === ';' ? endOfBase64(html, start) : endOfData(html, start);
    if (end - start < LONG) {
      OPENING.lastIndex = found.index + 1; // the tag of a data block may hold a picture itself
      continue;
    }
    OPENING.lastIndex = end;
    if (/--!?>/.test(html.slice(found.index, end))) continue;
    kept.push(html.slice(from, start + 1));
    cuts.push([start + 1 - gone, end - start - 1]);
    gone += end - start - 1;
    from = end;
  }
  const text = kept.join('') + html.slice(from);
  return { text, place: (offset) => cuts.reduce((sum, [at, length]) => (offset >= at ? sum + length : sum), offset) };
}

/** A script element of parse5 with its places in the page itself. Without its end tag it runs to the end: a file that was cut off. */
export function scriptOf({ attrs, sourceCodeLocation: { startOffset, startTag, endTag, attrs: at = {} } }, html, place) {
  return {
    attrs,
    attrsAt: Object.fromEntries(Object.entries(at).map(([name, range]) => [name, { start: place(range.startOffset), end: place(range.endOffset) }])),
    closed: Boolean(endTag),
    start: place(startOffset),
    textStart: place(startTag.endOffset),
    textEnd: endTag ? place(endTag.startOffset) : html.length,
    end: endTag ? place(endTag.endOffset) : html.length,
  };
}

/**
 * The scripts of a page as a browser finds them, outside <template> and <noscript>, each as `scriptOf` gives it.
 * Parsed with parse5, as a browser parses it: htmlparser2 is ten times faster but splits a tag differently on input
 * outside writers can produce (a JSON string holding `<!--<script>`, scripts inside <svg> or <iframe>). parse5 needs the
 * open elements and the last child of each, so the rest of the tree is let go: the whole tree of a page of 4 MB does not
 * fit in a Worker.
 */
export function scriptTagsIn(html) {
  const { text, place } = shortened(html);
  const nodes = [];
  const thin = {
    ...defaultTreeAdapter,
    createElement(...args) {
      const node = defaultTreeAdapter.createElement(...args);
      if (node.tagName === 'script') nodes.push(node);
      return node;
    },
    appendChild(parentNode, node) {
      parentNode.childNodes = [node];
      node.parentNode = parentNode;
    },
    insertBefore(parentNode, node) { node.parentNode = parentNode; },
    insertText(parentNode) { thin.appendChild(parentNode, thin.createTextNode('')); },
    insertTextBefore() {},
    // parse5 takes the first child out again and again until none is left, so the parent has to let go of it.
    detachNode(node) {
      if (node.parentNode) node.parentNode.childNodes = [];
      node.parentNode = null;
    },
    getNodeSourceCodeLocation: (node) => node?.sourceCodeLocation,
    setNodeSourceCodeLocation(node, location) { if (node) node.sourceCodeLocation = location; },
  };
  parse(text, { sourceCodeLocationInfo: true, treeAdapter: thin });
  // The content of a <template> hangs on a fragment of its own, and parse5 reads <noscript> as text, as a browser does.
  const shown = nodes.filter((node) => {
    let top = node;
    while (top.parentNode) top = top.parentNode;
    return top.nodeName === '#document';
  });
  return shown.map((node) => scriptOf(node, html, place));
}

/** The text of a script. A browser reads a null character as U+FFFD. */
export const textOf = (html, { textStart, textEnd }) => html.slice(textStart, textEnd).replaceAll('\0', '\ufffd');

/**
 * The live tags in a document: inline JSON scripts with a valid merge name and
 * the live token, outside <template> and <noscript>. A name used twice is skipped
 * entirely unless includeDuplicates is requested for admission checks.
 * @param {string} html
 * @param {{ includeDuplicates?: boolean }} options
 * @returns {{ name: string, ephemeral: boolean, text: string, at: { epoch: string, seq: number, hash: string } | null, by: { client: string, n: number } | null }[]}
 */
export function liveTags(html, { includeDuplicates = false } = {}) {
  const tags = scriptTagsIn(html).filter(storeName).map((script) => ({
    name: storeName(script),
    ephemeral: tokensOf(script).includes('ephemeral'),
    text: textOf(html, script),
    at: parseStamp(attr(script, 'live-at')),
    by: parseBy(attr(script, 'live-by')),
  }));
  if (includeDuplicates) return tags;
  const counts = new Map();
  for (const { name } of tags) counts.set(name, (counts.get(name) ?? 0) + 1);
  return tags.filter(({ name }) => counts.get(name) === 1);
}
