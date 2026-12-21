export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
export const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'fonts.bunny.net'];

export function createShareRender(doc, fontHosts = FONT_HOSTS) {
  const win = doc.defaultView;
  const PURE = { '#ffffff': '#F6F7F9', '#000000': '#0B0C13' };
  const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'emoji', 'math', 'fangsong']);
  const BASE_CSS = '*,*::before,*::after{box-sizing:border-box}[hidden]{display:none !important}';
  let uaCache = null;

  const style = (el) => win.getComputedStyle(el);
  function parseRgb(v) {
    const m = /rgba?\(([^)]+)\)/.exec(v || '');
    if (!m) return null;
    const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  const hex = (c) => '#' + [c.r, c.g, c.b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
  const lin = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: 1 });
  function ensure(fg, bg, min) {
    if (contrast(fg, bg) >= min) return fg;
    const target = lum(bg) > 0.4 ? { r: 11, g: 12, b: 19 } : { r: 246, g: 247, b: 249 };
    for (let t = 0.1; t <= 1.0001; t += 0.1) { const c = mix(fg, target, t); if (contrast(c, bg) >= min) return c; }
    return target;
  }
  const offPure = (h) => PURE[h.toLowerCase()] || h;

  function uaDefaults() {
    if (uaCache) return uaCache;
    const frame = doc.createElement('iframe');
    frame.setAttribute('style', 'position:absolute;width:0;height:0;border:0;visibility:hidden');
    doc.documentElement.appendChild(frame);
    const d = frame.contentDocument;
    d.open(); d.write('<!doctype html><html><body><h1>x</h1><code>x</code><a href="#">x</a><button>x</button></body></html>'); d.close();
    const cs = (sel, p) => frame.contentWindow.getComputedStyle(d.querySelector(sel)).getPropertyValue(p);
    uaCache = { h1: cs('h1', 'font-family'), body: cs('body', 'font-family'), mono: cs('code', 'font-family'), color: cs('body', 'color'), link: cs('a', 'color'), buttonBg: cs('button', 'background-color') };
    frame.remove();
    return uaCache;
  }

  function first(selector) {
    for (const el of doc.querySelectorAll(selector)) if (!el.closest('template') && !el.closest('[hidden]')) return el;
    return null;
  }

  function rootCustomProperties() {
    const names = new Set();
    const visit = (rules) => {
      for (const rule of rules) {
        if (rule.cssRules && !rule.selectorText) { try { visit(rule.cssRules); } catch {} }
        if (rule.styleSheet) { try { visit(rule.styleSheet.cssRules); } catch {} }
        if (rule.selectorText && /(^|,)\s*(:root|html)\s*(,|$)/i.test(rule.selectorText)) {
          for (let i = 0; i < rule.style.length; i++) if (rule.style[i].startsWith('--')) names.add(rule.style[i]);
        }
      }
    };
    for (const sheet of doc.styleSheets) { try { visit(sheet.cssRules); } catch {} }
    const inline = doc.documentElement.style;
    for (let i = 0; i < inline.length; i++) if (inline[i].startsWith('--')) names.add(inline[i]);
    const cs = style(doc.documentElement);
    const out = {};
    for (const n of names) out[n] = cs.getPropertyValue(n).trim();
    return out;
  }

  function splitFamilies(list) {
    const out = []; let cur = '', q = null;
    for (const ch of list) { if (q) { if (ch === q) q = null; else cur += ch; continue; } if (ch === '"' || ch === "'") { q = ch; continue; } if (ch === ',') { out.push(cur.trim()); cur = ''; continue; } cur += ch; }
    if (cur.trim()) out.push(cur.trim());
    return out.filter(Boolean);
  }
  function installed(family) {
    const c = doc.createElement('canvas').getContext('2d');
    const text = 'mmmmmmmmmmlli1WQ@#';
    return ['monospace', 'serif', 'sans-serif'].some((g) => { c.font = '72px ' + g; const a = c.measureText(text).width; c.font = '72px "' + family + '", ' + g; return c.measureText(text).width !== a; });
  }
  function usable(list) {
    const web = new Map();
    for (const f of doc.fonts) {
      const name = f.family.replace(/^["']|["']$/g, '');
      web.set(name, web.get(name) || f.status === 'loaded');
    }
    const keep = splitFamilies(list).filter((f) => GENERIC.has(f.toLowerCase()) || (web.has(f) ? web.get(f) : installed(f)));
    if (!keep.some((f) => !GENERIC.has(f.toLowerCase()))) return '';
    return keep.map((f) => GENERIC.has(f.toLowerCase()) ? f : '"' + f + '"').join(', ');
  }
  function colorOf(value) {
    const el = doc.createElement('i');
    el.style.color = value;
    if (!el.style.color) return null;
    doc.documentElement.appendChild(el);
    const c = parseRgb(style(el).color);
    el.remove();
    return c;
  }

  async function measure() {
    await Promise.race([doc.fonts.ready, new Promise((r) => win.setTimeout(r, 3000))]);
    const ua = uaDefaults();
    const probes = [];
    const probe = (tag) => {
      const el = doc.createElement(tag);
      el.textContent = 'x';
      el.setAttribute('style', 'position:absolute;left:-9999px;top:0');
      (doc.body || doc.documentElement).appendChild(el);
      probes.push(el);
      return el;
    };
    try {
      const look = {};
      const h1 = first('body h1') || probe('h1');
      const code = first('body code, body pre, body kbd, body samp') || probe('code');
      const body = doc.body || doc.documentElement;
      const family = (el) => style(el).getPropertyValue('font-family');
      const heading = family(h1), bodyFont = family(body), mono = family(code);
      const set = (k, v) => { const u = usable(v); if (u) look[k] = u; };
      if (heading !== ua.h1 && heading !== ua.body) set('--share-page-font-heading', heading);
      else if (bodyFont !== ua.body) set('--share-page-font-heading', bodyFont);
      if (bodyFont !== ua.body) set('--share-page-font-body', bodyFont);
      if (mono !== ua.mono) set('--share-page-font-mono', mono);
      let bg = parseRgb(style(body).backgroundColor);
      if (!bg || bg.a === 0) bg = parseRgb(style(doc.documentElement).backgroundColor);
      const bgSet = bg && bg.a > 0;
      const textColor = parseRgb(style(body).color);
      const bgRef = bgSet ? bg : { r: 255, g: 255, b: 255 };
      if (bgSet) look['--share-page-bg'] = offPure(hex(bg));
      if ((bgSet || style(body).color !== ua.color) && textColor) look['--share-page-text'] = offPure(hex(ensure(textColor, bgRef, 4.5)));
      const vars = rootCustomProperties();
      const named = Object.keys(vars).find((n) => /accent|primary|brand|highlight/i.test(n) && colorOf(vars[n]));
      let accent = named ? colorOf(vars[named]) : null;
      if (!accent) {
        const a = first('body a[href]');
        if (a) { const c = style(a).color; if (c !== ua.link && c !== style(body).color) accent = parseRgb(c); }
      }
      if (!accent) {
        const b = first('body button');
        if (b) { const c = style(b).backgroundColor; const p = parseRgb(c); if (p && p.a > 0 && c !== ua.buttonBg) accent = p; }
      }
      if (accent) look['--share-page-accent'] = offPure(hex(ensure(accent, bgRef, 3)));
      for (const k of Object.keys(vars)) if (k.startsWith('--share-page-') && vars[k]) look[k] = vars[k];
      return { look, rootVars: vars };
    } finally {
      for (const el of probes) el.remove();
    }
  }

  function absoluteUrls(cssText, base) {
    return cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => {
      try { return 'url("' + new URL(u, base).href + '")'; } catch { return m; }
    });
  }
  function fontHost(href) {
    try { return fontHosts.includes(new URL(href).hostname); } catch { return false; }
  }
  function eachRule(visit, opaque) {
    const walk = (sheet) => {
      let rules;
      try { rules = sheet.cssRules; } catch { if (sheet.href && fontHost(sheet.href)) opaque(sheet.href); return; }
      const base = sheet.href || doc.baseURI;
      for (const rule of Array.from(rules)) {
        if (rule.type === win.CSSRule.IMPORT_RULE) { if (rule.styleSheet) walk(rule.styleSheet); continue; }
        visit(rule, base);
      }
    };
    for (const sheet of Array.from(doc.styleSheets)) {
      if (sheet.ownerNode && sheet.ownerNode.closest && sheet.ownerNode.closest('template')) continue;
      walk(sheet);
    }
  }

  function fontFaceCss() {
    const imports = [];
    const out = [];
    eachRule((rule, base) => { if (rule.type === win.CSSRule.FONT_FACE_RULE) out.push(absoluteUrls(rule.cssText, base)); }, (href) => imports.push('@import url("' + href + '");'));
    return imports.concat(out).join('\n');
  }

  function collectPageCss() {
    const imports = [];
    const out = [];
    eachRule((rule, base) => {
      if (rule.type === win.CSSRule.FONT_FACE_RULE || rule.type === win.CSSRule.NAMESPACE_RULE || rule.type === win.CSSRule.CHARSET_RULE) return;
      out.push(absoluteUrls(rule.cssText, base));
    }, (href) => imports.push('@import url("' + href + '") layer(inherited);'));
    return imports.concat('@layer inherited {\n' + out.join('\n').replace(/!\s*important/gi, '') + '\n}').join('\n');
  }

  function stripToFonts() {
    const keep = (sheet) => {
      let rules;
      try { rules = sheet.cssRules; } catch { return; }
      for (let i = rules.length - 1; i >= 0; i--) {
        const r = rules[i];
        if (r.type === win.CSSRule.FONT_FACE_RULE) continue;
        if (r.type === win.CSSRule.IMPORT_RULE && r.styleSheet) { keep(r.styleSheet); continue; }
        sheet.deleteRule(i);
      }
    };
    for (const sheet of Array.from(doc.styleSheets)) keep(sheet);
    for (const el of [doc.documentElement, doc.body]) {
      if (!el) continue;
      for (const a of Array.from(el.attributes)) if (a.name !== 'lang' && a.name !== 'dir') el.removeAttribute(a.name);
    }
    doc.querySelectorAll('base').forEach((b) => b.remove());
    if (doc.body) doc.body.replaceChildren();
  }

  function mount({ templateInner, plan, look = {}, rootVars = {}, inherit = '' }) {
    const host = doc.createElement('div');
    const vars = Object.entries(look).map(([k, v]) => k + ':' + v).join(';');
    host.setAttribute('style', 'position:absolute;left:0;top:0;width:1200px;height:630px;box-sizing:border-box;overflow:hidden;' + vars);
    for (const [k, v] of Object.entries(plan.hostAttrs || {})) host.setAttribute(k, v);
    const root = host.attachShadow({ mode: 'open' });
    const base = doc.createElement('style');
    base.textContent = BASE_CSS;
    root.appendChild(base);
    const pageVars = Object.entries(rootVars).map(([k, v]) => k + ':' + v).join(';');
    if (pageVars) { const v = doc.createElement('style'); v.textContent = ':host{' + pageVars + '}'; root.appendChild(v); }
    if (inherit) { const page = doc.createElement('style'); page.textContent = inherit; root.appendChild(page); }
    const t = doc.createElement('template');
    t.innerHTML = templateInner;
    root.appendChild(t.content.cloneNode(true));
    const els = Array.from(root.querySelectorAll('[share-image-field],[share-image-text],[share-image-count-items],[share-image-src],[share-field],[share-text],[share-count],[share-src]'));
    for (const s of plan.slots || []) {
      const el = els[s.i];
      if (!el) continue;
      if (s.hidden) { el.setAttribute('hidden', ''); continue; }
      if ('src' in s && el.tagName === 'IMG') el.setAttribute('src', s.src);
      else if ('text' in s) el.textContent = s.text;
    }
    (doc.body || doc.documentElement).appendChild(host);
    return host;
  }

  async function settle(host, ms) {
    const imgs = Array.from(host.shadowRoot.querySelectorAll('img[src]'));
    const deadline = new Promise((r) => win.setTimeout(r, ms));
    await Promise.race([Promise.all([doc.fonts.ready, ...imgs.map((i) => i.decode().catch(() => { i.setAttribute('data-broken', ''); }))]), deadline]);
    const broken = imgs.filter((i) => i.hasAttribute('data-broken') || !i.naturalWidth);
    for (const i of broken) {
      i.setAttribute('hidden', '');
      if (i.matches('[share-image-field="image"],[share-field="image"]')) host.setAttribute('data-missing-image', '');
    }
    const r = host.getBoundingClientRect();
    const overflow = [];
    for (const el of host.shadowRoot.querySelectorAll('*')) {
      const b = el.getBoundingClientRect();
      if (b.width && (b.right > r.right + 0.5 || b.bottom > r.bottom + 0.5 || b.left < r.left - 0.5 || b.top < r.top - 0.5)) overflow.push(el.localName + (typeof el.className === 'string' && el.className ? '.' + el.className.split(/\s+/)[0] : ''));
    }
    const clipped = [];
    for (const el of host.shadowRoot.querySelectorAll('[share-image-field],[share-image-text],[share-field],[share-text]')) {
      if (el.hidden || el.localName === 'img') continue;
      const lh = parseFloat(win.getComputedStyle(el).lineHeight) || parseFloat(win.getComputedStyle(el).fontSize) * 1.2;
      if (el.scrollHeight - el.clientHeight > lh / 2 || el.scrollWidth - el.clientWidth > lh / 2) clipped.push(el.getAttribute('share-image-field') || el.getAttribute('share-field') || el.getAttribute('share-image-text') || el.getAttribute('share-text'));
    }
    const families = Array.from(doc.fonts).filter((f) => f.status === 'loaded').map((f) => f.family);
    return { width: r.width, height: r.height, overflow: overflow.slice(0, 5), clipped, brokenImages: broken.length, loadedFonts: Array.from(new Set(families)) };
  }

  return { measure, fontFaceCss, collectPageCss, stripToFonts, mount, settle };
}

export function renderPageScript() {
  return 'window.__shareRender = (' + createShareRender.toString() + ')(document, ' + JSON.stringify(FONT_HOSTS) + ');';
}
