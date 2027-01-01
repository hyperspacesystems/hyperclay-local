// ClayJS inside a downloaded page. The page keeps its script tags, and each address in them gives way to the packed form of
// that script (scripts/build-chunks.mjs makes one of every script). The first one carries the chunks of ClayJS that this
// page can ask for. What those are, manifest.json of the release says: it is the list the loader itself was built with.
import { tagsIn } from "./places.js";

const AT_ONCE = 12;
// What the loader brings in by itself for something a page holds, and a word that is then in the page or in its scripts.
// It has to be in the file, because the loader looks before anything the person did comes back.
const BRINGS = [
  [/\bsap\b/, ["derive"]],
  [/\bblocks\b/, ["blocks"]],
  [/message-form|data-type=\\?["']?form\b/, ["message"]],
  [/\bclay-variant\b/, ["menu"]],
  [/\bhyper-source\b/, ["upgrade"]],
  [/\bvisitor-drafts\b/, ["visitor-drafts", "visitor-menu"]],
];
const NOTICE = "/* ClayJS, https://clayjs.com. Third-party code inside keeps its own license: https://clayjs.com/THIRD-PARTY-NOTICES.md */\n";
// A release by its address. lib/offline-runtime.js reads one with more care, and it is part of what every page starts with:
// an import of it here would split it from that and cost each page view one more request.
const RELEASE = /^\/(?:v(\d+)|(\d+\.\d+\.\d+))\/(.+)$/;
// Scripts that are one file each. sap.js looks for its plugins beside itself, and takes the ones that are there before it.
const isOneFile = (path) => path === "sap.js" || path === "clay-data.js" || /^sap-plugins\/[\w-]+\.js$/.test(path);
const SAP_PLUGINS = { grid: ["grid", "grid-functions", "grid-formats", "grid-regex"] };

const listed = (params, key) => (params.get(key) ?? "").split(",").map((name) => name.trim()).filter(Boolean);

/** The plugins that a page with this clay.js tag can load, in any mode. */
function pluginsFor(manifest, params, html) {
  const excluded = new Set(listed(params, "exclude"));
  const names = new Set([...manifest.defaults, "demo", ...listed(params, "plugins"), ...BRINGS.flatMap(([word, brought]) => (word.test(html) ? brought : []))]);
  for (const name of names) {
    if (excluded.has(name)) names.delete(name);
    else for (const implied of manifest.implies[name] ?? []) names.add(implied);
  }
  return names;
}

/**
 * The chunks a page can ask for: those its scripts start with, and every one that these import, at once or later.
 * @param {object} manifest - m/manifest.json of the release
 * @param {{ html: string, scripts: { path: string, params: URLSearchParams }[] }} page
 */
export function chunksFor(manifest, { html, scripts }) {
  const { entries, files, plugins } = manifest;
  const fileOf = (path) => entries[path];
  const wanted = new Set(scripts.flatMap(({ path, params }) => (path === "clay.js" ? [...pluginsFor(manifest, params, html)].flatMap((name) => plugins[name] ?? []) : manifest.satellites[path])));
  const loader = fileOf("loader.js");
  const editor = [...wanted].includes("plugins/page.js");
  // The loader names every plugin and every library of clay.assets, and this page asks for a few of them.
  const left = new Set([...Object.values(plugins).flat().filter((path) => !wanted.has(path)), ...(editor || /\bassets\b/.test(html) ? [] : manifest.assets)].map(fileOf));
  const found = new Set();
  const todo = [...wanted].map(fileOf);
  if (scripts.some(({ path }) => path === "clay.js")) todo.push(loader, ...manifest.core.map(fileOf));
  while (todo.length) {
    const file = todo.pop();
    if (found.has(file)) continue;
    found.add(file);
    todo.push(...files[file].imports, ...files[file].dynamicImports.filter((next) => file !== loader || !left.has(next)));
  }
  return [...found];
}

const IMPORT = /(\bimport\()?(["'])(\.{1,2}\/[^"'\\]+\.js)\2(\))?/g;

/** A chunk for the registry: its code in pieces, with the name of an imported chunk between two of them. */
export function piecesOf(name, code, { imports, dynamicImports }) {
  const pieces = [""];
  const add = (text) => { pieces[pieces.length - 1] += text; };
  let at = 0;
  for (const match of code.matchAll(IMPORT)) {
    const [whole, later, quote, address] = match;
    const file = new URL(address, "https://m/" + name).pathname.slice(1);
    if (!(later ? dynamicImports : imports).includes(file)) continue;
    add(code.slice(at, match.index));
    if (later) add("globalThis.clay.__packed.load(" + JSON.stringify(file));
    else {
      add(quote);
      pieces.push(file, quote);
    }
    at = match.index + whole.length - (later && match[4] ? 1 : 0);
  }
  add(code.slice(at));
  return pieces;
}

async function gzipped(text) {
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

// sap.js as one text with its plugins that the page's own markup names, which register themselves before it. A plugin of the
// page itself is in the page.
async function withSapPlugins(code, html, text) {
  const named = new Set();
  for (const { attrs } of tagsIn(html)) if (attrs.sap) for (const name of attrs.plugins?.value.match(/[\w-]+/g) ?? []) named.add(name);
  const files = [...named].flatMap((name) => SAP_PLUGINS[name] ?? []);
  return [...(await Promise.all(files.map((name) => text("sap-plugins/" + name + ".js")))), code].join("\n;");
}

/**
 * ClayJS from one release, for gather() in pack.js.
 * @param {object} release
 * @param {string} release.base - the address of the folder that has clay.js and m/, with a slash at its end
 * @param {(href: string, kind: string) => Promise<{ blob: Blob } | null>} release.read
 * @returns {(hrefs: string[], html: string) => Promise<Map<string, { code: string, file: Blob }> | null>} the scripts by their address,
 * with the file each one was. Null when one of them is not a script of this release: two releases on one page do not work together
 */
export function runtimeFrom({ base, read }) {
  const blobOf = async (path) => {
    const file = await read(new URL(path, base).href, "script");
    if (!file?.blob) throw new Error("clayjs: the release has no " + path);
    return file.blob;
  };
  const text = async (path) => (await blobOf(path)).text();
  let release = null;
  const manifestOf = () => (release ??= text("m/manifest.json").then(JSON.parse));

  function scriptAt(href, version) {
    const url = new URL(href);
    const here = url.href.startsWith(base) ? url.pathname.slice(new URL(base).pathname.length) : null;
    const [, major, exact, path] = (url.origin === "https://clayjs.com" && RELEASE.exec(url.pathname)) || [];
    const same = major ? major === version.split(".")[0] : exact === version;
    return { path: here ?? (same ? path : null), params: url.searchParams };
  }

  return async function scriptsFor(hrefs, html) {
    const manifest = await manifestOf();
    if (!manifest.packed) return null;
    const scripts = hrefs.map((href) => ({ href, ...scriptAt(href, manifest.version) }));
    if (scripts.some(({ path }) => !manifest.packed.scripts[path] && !isOneFile(path))) return null;
    const chunked = scripts.filter(({ path }) => !isOneFile(path));
    const chunks = chunked.length ? chunksFor(manifest, { html, scripts: chunked }) : [];
    const packed = {};
    const queue = [...chunks];
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let file; (file = queue.shift()); ) packed[file] = piecesOf(file, await text("m/" + file), manifest.files[file]);
    }));
    const head = chunks.length ? NOTICE + (await text("m/" + manifest.packed.registry)).trim() + "(\"" + (await gzipped(JSON.stringify(packed))) + "\");\n" : "";
    const found = new Map();
    for (const { href, path } of scripts) {
      const file = await blobOf(path);
      const own = manifest.packed.scripts[path];
      const code = own ? (href === chunked[0].href ? head : "") + (await text("m/" + own)) : path === "sap.js" ? await withSapPlugins(await file.text(), html, text) : await file.text();
      found.set(href, { code, file });
    }
    return found;
  };
}
