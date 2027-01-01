// Puts the files a page names into the page (form.js says how they stand there). The caller reads the files, so the same
// code packs a page in a browser and in a test.
import { fits, packed, packedHash, spliced } from "./form.js";
import { baseOf, placesIn, placesInModule, placesInStyle, plain, tagsIn } from "./places.js";

const MB = 1024 * 1024;
/** What a packed page may weigh. Every host takes a page of 8 MB back, and it still goes with an email. */
export const PACKED_MAX = 7.5 * MB;
// A photo inside a style sheet cannot get smaller, so a large one stays on the web.
const INSIDE_MAX = MB;
const LARGEST = { script: 4 * MB, module: 4 * MB, sheet: 4 * MB, font: 4 * MB, media: 2 * MB, picture: 100 * MB };
const PHOTO = /^image\/(?:jpeg|png|webp|avif|bmp)$/;
const PHOTO_MIN = 100 * 1024;
const AT_ONCE = 6;

// ClayJS finds its other files by its own address, so it goes in as a whole (runtime.js) or not at all. artifact.js needs nothing else.
const CLAYJS = /^https?:\/\/(?:(?:[\w-]+\.)*clayjs\.com\/|(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/(?:@panphora\/clayjs|hyperclayjs)\b|(?:[\w-]+\.)*hyperclay\.com\/(?:public\/)?js\/|[^/]+\/(?:_\/(?:lib|clayjs)|js\/vendor\/hyperclayjs)\/)/i;
const ARTIFACT = /\/artifact\.js(?:[?#]|$)/i;
// A script that loads its other files from where it came from finds nothing from a packed address.
const OWN_ADDRESS = /\bcurrentScript\b[^;]{0,80}\.\s*src\b|\bimport\s*\.\s*meta\b/;
// Leaflet finds the pins of a map through the address of its style sheet.
const LOOKS_FOR = /\b(?:link|script)\[(?:href|src)[$*^~|]?=\\?["']?([^"'\]\\]+)/g;
const lookedFor = (text) => [...text.matchAll(LOOKS_FOR)].map(([, name]) => name);
const LOADS_OTHERS = /\bcreateElement\(\s*["'`]script\b|\bimport\s*\(/;
const asksForItsAddress = (text) => OWN_ADDRESS.test(text) || (/\bcurrentScript\b/.test(text) && LOADS_OTHERS.test(text));
const isCode = (kind) => kind === "script" || kind === "module";
const isClayjs = (kind, href) => (isCode(kind) || kind === "folder") && CLAYJS.test(href) && !ARTIFACT.test(href);

const TYPES = { woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", svg: "image/svg+xml", bmp: "image/bmp", ico: "image/x-icon", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav", vtt: "text/vtt" };
const SAME_TYPE = { "image/jpg": "image/jpeg", "image/pjpeg": "image/jpeg", "image/vnd.microsoft.icon": "image/x-icon" };
const TYPE = /^[\w.+-]+\/[\w.+-]+$/;
const WANTED = { picture: /^image\//, font: /^(?:font\/|application\/(?:x-)?font|application\/vnd\.ms-fontobject)/, media: /^(?:video|audio)\/|^text\/vtt$/ };

function typeOf(kind, href, given) {
  if (kind === "sheet") return /^text\/(?:css|plain)\b|^$/.test(given) ? "text/css;charset=utf-8" : null;
  if (isCode(kind)) return /javascript|ecmascript|^text\/plain\b|^application\/octet-stream|^$/.test(given) ? "text/javascript;charset=utf-8" : null;
  const first = given.split(";")[0].trim().toLowerCase();
  const type = SAME_TYPE[first] ?? first;
  if (TYPE.test(type) && WANTED[kind].test(type)) return type;
  const named = TYPES[/\.(\w+)$/.exec(new URL(href).pathname)?.[1].toLowerCase()];
  return named && WANTED[kind].test(named) && !/^text\/html/.test(type) ? named : null;
}

// Google sends some fonts as text/html, so the first bytes say what they are.
const FONT_STARTS = { wOF2: "font/woff2", wOFF: "font/woff", OTTO: "font/otf", "\0\x01\0\0": "font/ttf" };
const fontType = async (blob) => FONT_STARTS[String.fromCharCode(...(await bytesOf(blob.slice(0, 4))))] ?? null;

// Which kinds of files the page's own content policy keeps out when they are packed.
const DIRECTIVES = { picture: ["img-src"], font: ["font-src"], media: ["media-src"], sheet: ["style-src-elem", "style-src"], script: ["script-src-elem", "script-src"], module: ["script-src-elem", "script-src"] };
function keptOut(html) {
  const out = new Set();
  for (const { name, attrs } of tagsIn(html)) {
    if (name !== "meta" || !/^content-security-policy$/i.test(attrs["http-equiv"]?.value ?? "")) continue;
    const rules = plain(attrs.content?.value ?? "").toLowerCase().split(";").map((rule) => rule.trim().split(/\s+/));
    for (const [kind, names] of Object.entries(DIRECTIVES)) {
      const sources = [...names, "default-src"].map((each) => rules.find(([rule]) => rule === each)).find(Boolean);
      if (sources && !sources.includes("data:")) out.add(kind);
      if (kind === "script" && sources && !sources.includes("blob:")) out.add("clayjs");
    }
  }
  return out;
}

// Not blob.text(): that drops a byte order mark, and with it the hash of the file.
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
// It throws for a text in another encoding, which therefore stays on the web: a packed one always counts as UTF-8.
const textOf = async (blob) => new TextDecoder("utf-8", { ignoreBOM: true, fatal: true }).decode(await bytesOf(blob));

function resolved(address, base) {
  try {
    return new URL(address, base).href;
  } catch {
    return null;
  }
}

async function base64Of(blob) {
  const bytes = await bytesOf(blob);
  if (bytes.toBase64) return bytes.toBase64();
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

const hexOf = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
// Null on a page without https, where a browser makes no hashes.
const nameOf = async (blob) => (crypto.subtle ? hexOf(new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())).subarray(0, 8)) : null);

// A browser only looks at the longest kind of hash that a tag gives.
async function hashBeside(integrity, text) {
  const long = /\bsha512-/.test(integrity) ? "512" : "384";
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-" + long, new TextEncoder().encode(text)));
  return `sha${long}-${btoa(String.fromCharCode(...hash))}`;
}

// Google Fonts names a file for each script of the world. Only the ones the page has letters of come along.
function wanted(css, at, letters) {
  const end = css.indexOf("}", at);
  const range = /unicode-range\s*:\s*([^;}]+)/i.exec(css.slice(css.lastIndexOf("{", at), end < 0 ? css.length : end))?.[1];
  if (!range) return true;
  return range.split(",").some((part) => {
    const [, from, to] = /U\+([\da-f?]{1,6})(?:-([\da-f]{1,6}))?/i.exec(part) ?? [];
    if (!from) return true;
    const low = parseInt(from.replaceAll("?", "0"), 16), high = parseInt(to ?? from.replaceAll("?", "f"), 16);
    return letters().some((letter) => letter >= low && letter <= high);
  });
}

/**
 * Reads every file a page names.
 * @param {string} html
 * @param {object} how
 * @param {string} how.address - the page's own address
 * @param {(href: string, kind: string) => Promise<{ blob: Blob, type?: string } | { gone: true } | null>} how.read - null for a file that cannot be read
 * @param {Function} [how.parse] - es-module-lexer's parse. Without it a module that imports others stays on the web
 * @param {ReturnType<import("./runtime.js").runtimeFrom>} [how.clayjs] - without it ClayJS stays on the web
 */
export async function gather(html, { address, read, parse = null, clayjs = null }) {
  const base = baseOf(html, address);
  const { origin } = new URL(address);
  const policy = keptOut(html);
  const places = placesIn(html, { parse }).map((place) => ({ ...place, raw: html.slice(place.start, place.end), href: resolved(place.address, base) }));
  const reads = new Map();
  const files = new Map();
  let used = null;
  const letters = () => (used ??= [...new Set(html)].map((letter) => letter.codePointAt(0)));

  // Two files are the same module only when their addresses are the same, so one inside another has the name the page gives it.
  const names = new Map();
  let modulesStay = false;
  for (const { kind, href, raw } of places) {
    if (kind !== "module" || !href) continue;
    if (names.has(href) && names.get(href) !== raw) modulesStay = true;
    names.set(href, raw);
  }

  const runtimeAt = places.filter(({ kind, href }) => href && isClayjs(kind, href));
  let runtimeLost = false;
  async function runtimeHere() {
    if (!clayjs || !runtimeAt.length || policy.has("clayjs") || runtimeAt.some(({ kind }) => kind !== "script" || policy.has(kind))) return null;
    try {
      return await clayjs([...new Set(runtimeAt.map(({ href }) => href))], html);
    } catch (error) {
      console.warn("clayjs: ClayJS stays on the web", error);
      runtimeLost = true;
      return null;
    }
  }
  const runtime = (await runtimeHere()) ?? new Map();

  function readOnce(href, kind) {
    if (!reads.has(href)) reads.set(href, Promise.resolve(read(href, kind)).catch(() => null));
    return reads.get(href);
  }

  // The files inside a style sheet or a module. One that stays gets its whole address, because a packed file has no folder.
  async function filled(text, inside, from, trail) {
    const changes = [];
    const left = [];
    for (const place of inside) {
      const href = resolved(place.address, from);
      if (!href) continue;
      const other = place.kind === "font" && !wanted(text, place.start, letters);
      let file = other ? { stays: "letters" } : await load(href, place.kind, trail);
      if (!file.stays && place.kind !== "module" && file.blob.size > INSIDE_MAX) file = { stays: "large" };
      if (file.stays ? !other : file.left) left.push(...(file.left ?? [{ href, kind: place.kind, why: file.stays }]));
      changes.push({ ...place, put: file.stays ? href : packed({ type: file.type, from: (place.kind === "module" && names.get(href)) || href, of: file.of, base64: await base64Of(file.blob) }) });
    }
    return { full: spliced(text, changes), left };
  }

  // Another chain can be waiting for this one, so only a file that is ready is shared, and never one in the making.
  async function load(href, kind, trail = []) {
    const key = kind + " " + href;
    if (trail.includes(key)) {
      if (kind === "module") modulesStay = true;
      return { stays: "circle" };
    }
    const file = files.get(key) ?? (await fileOf(href, kind, [...trail, key]).catch(() => ({ stays: "unreadable" })));
    files.set(key, files.get(key) ?? file);
    if (kind === "module" && file.stays && file.stays !== "clayjs") modulesStay = true;
    return files.get(key);
  }

  async function fileOf(href, kind, trail) {
    if (new URL(href).origin !== origin && !href.startsWith("https:")) return { stays: "not-https" };
    if (isClayjs(kind, href)) {
      const script = runtime.get(href);
      if (!script) return { stays: "clayjs" };
      const other = script.code !== (await script.file.text());
      return { href, kind, type: "text/javascript;charset=utf-8", blob: new Blob([script.code]), of: other ? await nameOf(script.file) : null, changed: other ? script.code : null, left: [], looks: [] };
    }
    // A page in a frame, a drawing with many icons and a folder of modules are more than one file.
    if (!LARGEST[kind]) return { stays: "not-one-file" };
    if (policy.has(kind)) return { stays: "policy" };
    const answer = await readOnce(href, kind);
    if (!answer?.blob) return { stays: answer?.gone ? "gone" : "unreadable" };
    const type = typeOf(kind, href, answer.type ?? answer.blob.type ?? "") ?? (kind === "font" ? await fontType(answer.blob) : null);
    if (!type) return { stays: "other-kind" };
    if (answer.blob.size > LARGEST[kind]) return { stays: "large" };
    let { blob } = answer;
    let changed = null;
    let of = null;
    let left = [];
    let looks = [];
    if (kind === "sheet" || isCode(kind)) {
      const text = await textOf(blob);
      if (isCode(kind) && !ARTIFACT.test(href) && asksForItsAddress(text)) return { stays: "own-address" };
      if (isCode(kind)) looks = lookedFor(text);
      if (kind === "module" && !parse && /\bimport\b|\bfrom\s*["']/.test(text)) return { stays: "imports" };
      const inside = kind === "sheet" ? placesInStyle(text) : kind === "module" ? placesInModule(text, parse) : [];
      const { full, left: others } = await filled(text, inside, href, trail);
      left = others;
      if (full !== text) [of, blob, changed] = [await nameOf(blob), new Blob([full]), full];
      if (blob.size > LARGEST[kind]) return { stays: "large" };
    }
    return { href, kind, type, blob, of, changed, left, looks, photo: PHOTO.test(type) && blob.size > PHOTO_MIN };
  }

  async function fileFor({ start, raw, href, kind, tag }) {
    if (!href || !fits(html[start - 1], raw)) return { stays: "address" };
    const file = await load(href, kind);
    const hash = tag?.attrs.integrity;
    // A style sheet with a hash needs a second one for its packed form, and a browser only passes over the "?" in a quoted one.
    return file.changed && hash && !(hash.quoted && crypto.subtle) ? { stays: "integrity" } : file;
  }

  const queue = [...places];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let place; (place = queue.shift()); ) place.file = await fileFor(place);
  }));
  if (modulesStay) for (const place of places) if (place.kind === "module" && !place.file.stays) place.file = { stays: "modules" };
  const looked = [...lookedFor(html), ...[...files.values()].flatMap(({ looks }) => looks ?? [])];
  for (const place of places) {
    if (["sheet", "script"].includes(place.kind) && !place.file.stays && looked.some((name) => place.href.includes(name))) place.file = { stays: "looked-for" };
  }
  if (runtimeAt.some(({ file }) => file.stays)) for (const place of runtimeAt) place.file = { stays: "clayjs" };
  const goes = places.filter(({ file }) => !file.stays);
  return {
    html,
    runtimeLost,
    places: goes,
    stays: places.flatMap(({ href, address: named, kind, file }) => (file.stays ? [{ href: href ?? named, kind, why: file.stays }] : file.left)),
    photos: [...new Set(goes.filter(({ file }) => file.photo).map(({ file }) => file))],
  };
}

const encodedSize = ({ blob, type }, from) => Math.ceil(blob.size / 3) * 4 + type.length + from.length * 1.5 + 44;

/** What the packed page weighs, with the photos in "smaller" in the place of their own. Text counts as UTF-8. */
export function sizeOf({ html, places }, smaller = new Map()) {
  return new Blob([html]).size + places.reduce((sum, { start, end, file }) => sum + encodedSize({ ...file, ...smaller.get(file) }, html.slice(start, end)), 0);
}

/**
 * The packed page. "instead" gives what stands in the place of a photo: { blob, type } for another one, or a text.
 * @returns {Promise<string>}
 */
export async function write({ html, places }, instead = new Map()) {
  const changes = [];
  const written = new Map();
  for (const { start, end, file, tag } of places) {
    const other = instead.get(file);
    if (typeof other === "string") {
      changes.push({ start, end, put: other });
      continue;
    }
    const { blob, type } = other ?? file;
    if (!written.has(blob)) written.set(blob, { of: other ? await nameOf(file.blob) : file.of, base64: await base64Of(blob) });
    changes.push({ start, end, put: packed({ type, from: html.slice(start, end), ...written.get(blob) }) });
    const hash = tag?.attrs.integrity;
    if (hash && file.changed) changes.push({ start: hash.end, end: hash.end, put: packedHash(await hashBeside(hash.value, file.changed)) });
  }
  return spliced(html, changes.sort((a, b) => a.start - b.start || a.end - b.end));
}
