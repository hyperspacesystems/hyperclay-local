// The attributes, tags and script media types whose values run as code in a page.
// ai-edit refuses a reply that adds one, page boot checks the page store against
// the saved article with the same list, and Hyperclay Desktop's code fingerprint counts
// every one through tests/fixtures/codeset/code-list.json (tests/unit/code-list.test.js).
export const ACTIVE_ATTR_FORMS = [
  'on', 'inert-on', 'editmode:on', 'hx-', 'data-hx-', 'x-', '@', ':', 'v-',
  'data-on-', 'data-on:', 'data-init', 'data-effect', 'calc:', 'text:', 'attr:',
  'class:', 'css:', 'set:', 'move:', 'sort:', 'trigger-', 'from:', 'mount:', 'with:', 'bind:',
];
export const ACTIVE_EXACT_ATTRS = new Set(['srcdoc', 'editmode:resource']);
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const ACTIVE_ATTR = new RegExp(
  `^(?:(?:${ACTIVE_ATTR_FORMS.map(literal).join('|')})|(?:${[...ACTIVE_EXACT_ATTRS].map(literal).join('|')})$)`,
);
export const SAP_ATTRS = new Set([
  'sap', 'text', 'show', 'effect', 'invalid', 'confirm', 'detail',
  'each', 'key', 'bind', 'scope', 'state', 'items', 'plugins', 'use',
]);
export const ACTIVE_TAGS = new Set(['iframe', 'frame', 'object', 'embed', 'base', 'link']);
// The keys of a page tool's artifact whose strings run: its javascript and html, and
// the fallback shown before it mounts (src/page/rich/tool-runtime.js).
export const TOOL_CODE_KEYS = ['javascript', 'html', 'fallbackHtml'];
export const DATA_SCRIPT_TYPES = new Set(['application/json', 'application/ld+json']);
export const EXEC_CALL = /\.\s*exec\s*(?:\?\.|\.)\s*([A-Za-z_$][A-Za-z0-9_$]*)|\.\s*exec\s*(?:\?\.)?\s*\[\s*(?:'([^'\\]+)'|"([^"\\]+)"|`([^`\\$]+)`)\s*\]/g;
export const SURROGATE_ESCAPE = /\\u[dD][89a-fA-F][0-9a-fA-F]{2}/;

// URL parsing removes tab, CR and LF anywhere and controls and spaces at the start,
// so "java&#9;script:" is still a javascript: URL.
export function isScriptURL(value) {
  const url = String(value ?? '').replace(/[\t\n\r]/g, '').replace(/^[\u0000- ]+/, '').toLowerCase();
  return url.startsWith('javascript:') || url.startsWith('vbscript:');
}

const HTML_NS = 'http://www.w3.org/1999/xhtml';

// Where SapJS compiles its directive attributes, decided as Hyperclay Desktop's code
// fingerprint decides it (internal/codeset/v2.go): inside a [sap] root; inside a
// template once the page uses SapJS, since add-from clones it into a root; anywhere
// once a script calls Sap.mount; never under sap-ignore, or in a table a grid root
// leaves alone. A state is { in, grid, opaque }: inside a compiled place, under a
// root with the grid plugin, inside a part SapJS leaves alone.

// sapScope reads whether the pages under roots use SapJS and mount by hand.
export function sapScope(...roots) {
  const scope = { page: false, everywhere: false };
  for (const root of roots) {
    if (!root) continue;
    for (const { el } of sapWalk(root, scope, sapStart(scope), { self: root.nodeType === 1 })) {
      if (el.hasAttribute('sap')) scope.page = true;
      if (el.localName === 'script' && (el.textContent || '').includes('Sap.mount')) {
        scope.page = scope.everywhere = true;
        return scope;
      }
    }
  }
  return scope;
}

export function sapStart(scope) {
  return { in: scope.everywhere, grid: false, opaque: false };
}

// sapEnter is the state inside el, for its own attributes and its children.
export function sapEnter(el, scope, st) {
  let next = st;
  if (el.namespaceURI === HTML_NS) {
    if (el.hasAttribute('sap-ignore') || (el.localName === 'table' && el.hasAttribute('grid') && st.grid && !el.hasAttribute('sap'))) {
      next = { in: false, grid: st.grid, opaque: true };
    } else if (el.localName === 'template' && scope.page && !st.opaque) {
      next = { ...st, in: true };
    }
  }
  if (el.hasAttribute('sap')) {
    next = { in: true, grid: (el.getAttribute('plugins') || '').split(/\s+/).includes('grid'), opaque: false };
  }
  return next;
}

// sapStateAt is the state inside el where it stands in its document.
export function sapStateAt(el, scope) {
  const chain = [];
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) chain.unshift(node);
  return chain.reduce((st, node) => sapEnter(node, scope, st), sapStart(scope));
}

// sapWalk yields every element under root, and root itself when self is set, with
// whether SapJS compiles its directives there. It follows a template's content, and
// leaves a noscript's content and whatever skip names to their own element.
export function* sapWalk(root, scope, st, { self = false, skip = null } = {}) {
  if (!self) {
    for (const el of root.children) yield* sapWalk(el, scope, st, { self: true, skip });
    return;
  }
  const inner = sapEnter(root, scope, st);
  yield { el: root, inSap: inner.in };
  if (skip?.(root) || (root.localName === 'noscript' && root.namespaceURI === HTML_NS)) return;
  yield* sapWalk(root.localName === 'template' && root.content ? root.content : root, scope, inner, { skip });
}
