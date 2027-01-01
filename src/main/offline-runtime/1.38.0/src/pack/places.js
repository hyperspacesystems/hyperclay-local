// Where a page names a file that its look or its work needs, and what kind of file each one is. Only addresses that a
// browser loads by itself count, and whole strings in the page's data and scripts that can only be the address of a
// picture. A link a person clicks is none of them: a browser does not open a packed file from a link.
//
// A miss here is a picture that stays on the web, and never a page that comes back changed: taking files out again does
// not read the page at all (form.js).

const PICTURE_NAME = String.raw`\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)`;
const PICTURE = new RegExp(PICTURE_NAME + "$", "i");
const FONT = /\.(?:woff2?|ttf|otf|eot)$/i;
const SHEET = /\.css$/i;
const RAW_TEXT = new Set(["script", "style", "textarea", "title", "noembed", "noframes", "iframe", "xmp", "plaintext"]);
const JAVASCRIPT = /^(?:|module|(?:text|application)\/(?:x-)?(?:java|ecma)script|text\/(?:babel|jsx|typescript))$/i;
const CLOSING = {};
const closingOf = (name) => (CLOSING[name] ??= new RegExp("</" + name + "(?=[\\s/>])", "gi"));

// An address in a string of data or of a script. A slash there may be written "\/".
const STRING = new RegExp(String.raw`(\\?["'])((?:https:|(?:\.{1,2})?(?:\\?/))(?:\\/|[^"'\\<>\s\x60$]){1,2000}?)\1`, "g");
const ENTITY = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: "\u00a0" };

export const plain = (text) => text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|quot|apos|lt|gt|nbsp));/gi, (all, tens, hex, name) => {
  if (name) return ENTITY[name.toLowerCase()];
  const code = tens ? Number(tens) : parseInt(hex, 16);
  return code <= 0x10ffff ? String.fromCodePoint(code) : all;
});
const pathOf = (address) => address.replace(/[?#].*$/s, "");
const isOther = (address) => !address || /^(?:data|blob|javascript|about|mailto|tel|file|#)/i.test(address);

/** The files a style names. "quotes" are the ways a quote is written where the style stands. */
export function* placesInStyle(css, at = 0, read = (text) => text.replace(/\\([^\da-f\n])/gi, "$1")) {
  const token = /\/\*[\s\S]*?\*\/|@font-face\b[^{]{0,100}\{|@import\s+(?!url\()(?:&quot;|&#39;|["'])|url\(\s*|\}/gi;
  let font = false;
  let sheet = false;
  for (let match; (match = token.exec(css)); ) {
    const [found] = match;
    if (found.startsWith("/*")) continue;
    if (found === "}") {
      font = false;
      continue;
    }
    if (/^@font-face/i.test(found)) {
      font = true;
      continue;
    }
    sheet = /^@import/i.test(found) || /@import\s+$/i.test(css.slice(Math.max(0, match.index - 40), match.index));
    let start = token.lastIndex;
    const quote = /^@import/i.test(found) ? /(&quot;|&#39;|["'])$/.exec(found)[1] : (/^(?:&quot;|&#39;|["'])/.exec(css.slice(start, start + 6)) ?? [""])[0];
    if (quote && !/^@import/i.test(found)) start += quote.length;
    const end = quote ? css.indexOf(quote, start) : start + /^[^\s)"'(<>]*/.exec(css.slice(start, start + 4000))[0].length;
    if (end < 0) return;
    const raw = css.slice(start, end);
    token.lastIndex = end;
    const address = read(raw);
    if (isOther(address)) continue;
    const path = pathOf(address);
    yield { start: at + start, end: at + end, address, kind: sheet || SHEET.test(path) ? "sheet" : font || FONT.test(path) ? "font" : "picture" };
  }
}

function* placesInSet(value, at) {
  const entry = /[\s,]*([^\s,][^\s]*)((?:\s+[^\s,]+)?\s*(?:,|$))?/g;
  for (let match; (match = entry.exec(value)) && match[1]; ) {
    const raw = match[1].replace(/,+$/, "");
    const start = match.index + match[0].indexOf(match[1]);
    if (match[1] !== raw) entry.lastIndex = start + match[1].length;
    if (!isOther(raw)) yield { start: at + start, end: at + start + raw.length, address: plain(raw), kind: "picture" };
  }
}

function* placesInStrings(text, at) {
  for (const match of text.matchAll(STRING)) {
    const address = match[2].replaceAll("\\/", "/");
    const start = at + match.index + match[1].length;
    if (PICTURE.test(pathOf(address))) yield { start, end: start + match[2].length, address, kind: "picture" };
  }
}

// The addresses of an import map: what a name stands for. One that ends in a slash stands for a whole folder.
function* placesInMap(text, at) {
  for (const match of text.matchAll(/:\s*"((?:https:|\.{0,2}\/)[^"\\]*)"/g)) {
    const start = match.index + match[0].length - 1 - match[1].length;
    yield { start: at + start, end: at + start + match[1].length, address: match[1], kind: match[1].endsWith("/") ? "folder" : "module" };
  }
}

/** The files the imports of a module name. "parse" is es-module-lexer's. */
export function* placesInModule(code, parse, at = 0) {
  let imports;
  try {
    [imports] = parse(code);
  } catch {
    return;
  }
  for (const { n, s, e, d } of imports) {
    if (!n || !/^(?:https?:\/\/|\.{0,2}\/)/.test(n)) continue;
    const quoted = d > -1 ? 1 : 0;
    yield { start: at + s + quoted, end: at + e - quoted, address: n, kind: "module" };
  }
}

/** The tags of a page with their attributes, and the text of a script or a style, each with its place. */
export function* tagsIn(html) {
  const next = /<(?:!--|([a-z][^\s/>]*))/gi;
  for (let open; (open = next.exec(html)); ) {
    if (!open[1]) {
      const end = /--!?>/g;
      end.lastIndex = open.index + 2;
      next.lastIndex = end.exec(html) ? end.lastIndex : html.length;
      continue;
    }
    const name = open[1].toLowerCase();
    const attribute = /[\s/]*(?:>|([^\s/>=][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>][^\s>]*)))?)/y;
    attribute.lastIndex = next.lastIndex;
    const attrs = {};
    let ended = false;
    for (let match; !ended && (match = attribute.exec(html)); ) {
      if (!match[1]) {
        ended = true;
        break;
      }
      const value = match[2] ?? match[3] ?? match[4] ?? "";
      const end = attribute.lastIndex - (match[2] !== undefined || match[3] !== undefined ? 1 : 0);
      const key = match[1].toLowerCase();
      if (!Object.hasOwn(attrs, key)) attrs[key] = { value, start: end - value.length, end, quoted: match[4] === undefined };
    }
    if (!ended) continue;
    next.lastIndex = attribute.lastIndex;
    let text = null;
    if (RAW_TEXT.has(name)) {
      const closing = closingOf(name);
      closing.lastIndex = next.lastIndex;
      const end = closing.exec(html)?.index ?? html.length;
      text = { start: next.lastIndex, end };
      next.lastIndex = end;
    }
    yield { name, attrs, text };
  }
}

const value = (tag, name) => plain(tag.attrs[name]?.value ?? "").trim();
const SOURCES = { img: { src: "picture", srcset: "set" }, source: { srcset: "set", src: "media" }, video: { poster: "picture", src: "media" }, audio: { src: "media" }, track: { src: "media" }, image: { href: "picture", "xlink:href": "picture" }, input: { src: "picture" }, iframe: { src: "frame" }, embed: { src: "frame" }, object: { data: "frame" }, use: { href: "frame", "xlink:href": "frame" } };
const LINKS = [[/\bstylesheet\b/, "sheet"], [/\bicon\b|apple-touch-icon/, "picture"]];

/**
 * Every place in a page where it names a file.
 * @param {string} html
 * @param {{ parse?: Function }} [options] - es-module-lexer's parse. Without it the imports of a script in the page stay.
 * @returns {{ start: number, end: number, address: string, kind: string, tag?: object }[]} in the order they stand in the page
 */
export function placesIn(html, { parse = null } = {}) {
  const places = [];
  const take = (attr, kind, tag) => {
    const address = plain(attr.value).trim();
    const start = attr.start + (attr.value.length - attr.value.trimStart().length);
    if (!isOther(address)) places.push({ start, end: start + attr.value.trim().length, address, kind, tag });
  };
  for (const tag of tagsIn(html)) {
    const { name, attrs, text } = tag;
    if (name === "base") continue;
    for (const [key, attr] of Object.entries(attrs)) {
      const kind = SOURCES[name]?.[key];
      if (kind === "set") places.push(...placesInSet(attr.value, attr.start));
      else if (kind) take(attr, kind, tag);
      else if (key === "style") places.push(...placesInStyle(attr.value, attr.start, plain));
      else if (name === "link" && key === "href") {
        const found = LINKS.find(([rel]) => rel.test(value(tag, "rel").toLowerCase()));
        if (found) take(attr, found[1], tag);
      } else if (name === "script" && key === "src") {
        if (JAVASCRIPT.test(value(tag, "type"))) take(attr, /^module$/i.test(value(tag, "type")) ? "module" : "script", tag);
      } else if (key.startsWith("data-") && PICTURE.test(pathOf(attr.value)) && /^(?:https:|\.{0,2}\/)/.test(attr.value)) take(attr, "picture", tag);
    }
    if (!text) continue;
    const inside = html.slice(text.start, text.end);
    if (name === "style") places.push(...placesInStyle(inside, text.start));
    else if (name === "script" && !attrs.src) {
      if (/^importmap$/i.test(value(tag, "type"))) places.push(...placesInMap(inside, text.start));
      else {
        const imports = parse && /^module$/i.test(value(tag, "type")) ? [...placesInModule(inside, parse, text.start)] : [];
        places.push(...imports, ...[...placesInStrings(inside, text.start)].filter((place) => !imports.some((other) => other.start === place.start)));
      }
    }
  }
  return places.sort((a, b) => a.start - b.start);
}

/** Where a page's own addresses start from: its base tag, or its own address. */
export function baseOf(html, address) {
  for (const tag of tagsIn(html)) if (tag.name === "base" && tag.attrs.href) return new URL(value(tag, "href"), address).href;
  return address;
}
