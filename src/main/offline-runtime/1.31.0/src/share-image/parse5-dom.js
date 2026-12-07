export function createParse5Dom({ parse, adapter, selectAll, is }) {
  const wrapCache = new WeakMap();
  const isTag = (n) => n && (n.type === 'tag' || n.type === 'script' || n.type === 'style');
  function wrap(n) {
    if (!n) return null;
    let w = wrapCache.get(n);
    if (!w) { w = n.type === 'root' ? new Root(n) : isTag(n) ? new El(n) : new Text(n); wrapCache.set(n, w); }
    return w;
  }
  const elementKids = (n) => (n.children || []).filter(isTag);

  class Base {
    constructor(n) { this.n = n; }
    get firstChild() { return wrap(this.n.children?.[0]); }
    get nextSibling() { return wrap(this.n.next); }
    get parentNode() { return wrap(this.n.parent); }
    querySelectorAll(sel) { return selectAll(sel, this.n.type === 'root' ? this.n : this.n.children || []).map(wrap); }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  class Text extends Base {
    get nodeType() { return this.n.type === 'text' ? 3 : 8; }
    get data() { return this.n.data; }
  }
  class El extends Base {
    get nodeType() { return 1; }
    get tagName() { return this.n.name.toUpperCase(); }
    getAttribute(a) { return this.n.attribs && Object.prototype.hasOwnProperty.call(this.n.attribs, a) ? this.n.attribs[a] : null; }
    hasAttribute(a) { return !!this.n.attribs && Object.prototype.hasOwnProperty.call(this.n.attribs, a); }
    get firstElementChild() { return wrap(elementKids(this.n)[0]); }
    get nextElementSibling() { let s = this.n.next; while (s && !isTag(s)) s = s.next; return wrap(s); }
    get content() { return this.n.name === 'template' ? wrap(this.n.children?.[0]) : undefined; }
    get textContent() { let o = ''; const w = (x) => { for (const c of x.children || []) { if (c.type === 'text') o += c.data; else w(c); } }; w(this.n); return o; }
    closest(sel) { for (let p = this.n; p; p = p.parent) if (isTag(p) && is(p, sel)) return wrap(p); return null; }
  }
  class Root extends Base {
    get nodeType() { return this.n.parent ? 11 : 9; }
    get head() { return this.querySelector('head'); }
    get body() { return this.querySelector('body'); }
  }

  return {
    parseDocument(html) {
      return wrap(parse(html, { treeAdapter: adapter, scriptingEnabled: true }));
    },
  };
}
