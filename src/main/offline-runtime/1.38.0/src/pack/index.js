// Downloads a page as one HTML file that has everything in it. It runs on the page's own address with the session of the
// person who downloads, so a file gets in only when the page would show it to them.
import { stripCopyContent } from "../core/copy-content.js";
import { downloadHtml, wholeUploads, withoutPageStore } from "../core/download.js";
import { isPageName } from "../lib/page-name.js";
import { decoded, spliced } from "./form.js";
import { gather, sizeOf, write } from "./pack.js";
import { fit } from "./photos.js";
import { tagsIn } from "./places.js";
import { runtimeFrom } from "./runtime.js";
import { WORDS } from "./words.js";
import { filesIn, zipOf } from "./zip.js";

const READ_MS = 30000;
const SAY_WORKING_MS = 1000;
const IN_ZIP_MIN = 100 * 1024;
const PUBLIC_CLAYJS = "https://clayjs.com/v1/";

// A file is read as the page itself reads it. A host can give one only to the page it belongs to.
const readAs = (page) => async (href) => {
  const own = new URL(href).origin === location.origin;
  const response = await fetch(href, { ...(own ? { credentials: "same-origin", referrer: page } : { credentials: "omit" }), signal: AbortSignal.timeout(READ_MS) });
  if (response.status === 404 || response.status === 410) return { gone: true };
  return response.ok ? { blob: await response.blob(), type: response.headers.get("Content-Type") ?? "" } : null;
};

// A Blob, because downloadHtml would read a page of 7 MB once more for what stays behind in a copy.
async function saveFile(contents, name, type) {
  if (!(await downloadHtml({ html: new Blob([contents]), name, type }))) throw new Error("the browser took no file");
}
const onTheWeb = () => /^https?:$/.test(location.protocol);
const leaving = (html) => (onTheWeb() ? wholeUploads(html) : html);

// The folder of the ClayJS that this page runs. A page that runs none says where one is.
async function releaseHere() {
  const booted = await globalThis.clay?.__runtime;
  return booted?.chunks ? new URL("..", booted.dir).href : null;
}

// A host that has its own ClayJS can name it by an address that works only there. The file gets the public one, so it also
// works from a disk that has internet, in Hyperclay Desktop and on another host.
function withPublicClayjs(html, base, address) {
  if (!base || base.startsWith(PUBLIC_CLAYJS)) return html;
  const folder = new URL(base).pathname;
  const changes = [];
  for (const { name, attrs } of tagsIn(html)) {
    const named = name === "script" ? attrs.src : name === "link" ? attrs.href : null;
    const at = named?.value.indexOf(folder) ?? -1;
    if (at >= 0 && URL.canParse(named.value, address) && new URL(named.value, address).href.startsWith(base)) changes.push({ start: named.start, end: named.start + at + folder.length, put: PUBLIC_CLAYJS });
  }
  return spliced(html, changes);
}

const parserFor = async (html) => (/type\s*=\s*["']?(?:module|importmap)\b/i.test(html) ? (await import("../vendor/es-module-lexer.vendor.js")).parse : null);

/** How many entries people added to a page that keeps its data for claude.ai's calls. */
export function entriesIn(html) {
  let entries = 0;
  for (const { name, attrs, text } of tagsIn(html)) {
    if (name !== "script" || attrs.merge?.value !== "claude" || !text) continue;
    try {
      const { docs, kv } = JSON.parse(html.slice(text.start, text.end));
      entries += Object.keys(docs ?? {}).length + Object.keys(kv ?? {}).length;
    } catch {}
  }
  return entries;
}

// The page beside a folder with its pictures and videos, each as it is.
async function zipFor(gathered, name) {
  const files = new Map();
  const taken = new Set();
  for (const { file } of gathered.places) {
    if (files.has(file) || !["picture", "media"].includes(file.kind) || file.blob.size < IN_ZIP_MIN) continue;
    const coded = new URL(file.href).pathname.split("/").pop() || "file";
    const last = (decoded(coded) ?? coded).replace(/[^\w.-]+/g, "-");
    const dot = last.lastIndexOf(".") > 0 ? last.lastIndexOf(".") : last.length;
    let free = last;
    for (let n = 2; taken.has(free.toLowerCase()); n += 1) free = last.slice(0, dot) + "-" + n + last.slice(dot);
    taken.add(free.toLowerCase());
    files.set(file, "uploads/" + free);
  }
  const page = leaving(await write(gathered, files));
  return zipOf([{ name, blob: new Blob([page]) }, ...[...files].map(([{ blob }, path]) => ({ name: path, blob }))]);
}

async function askInWindow(question) {
  const { askHowToDownload } = await import("./window.js");
  return askHowToDownload(question);
}

/**
 * @param {object} page
 * @param {string} page.html - the page as a copy of it leaves this host, with its addresses as they are
 * @param {string} page.name - the name of the file
 * @param {(text: string) => void} page.say - shows a short note
 * @param {Function} [page.ask] - gets { title, text, stays, first, second } and answers "first", "second" or null
 * @param {string} [page.release] - the address of the folder with the ClayJS that goes into the file
 * @param {Function} [page.read]
 * @param {Function} [page.save]
 * @returns {Promise<"file"|"zip"|"linked"|null>} what was downloaded. Null when the person closed the window
 */
export async function downloadPage({ html: page, name, say, ask = askInWindow, save = saveFile, address = location.href, read = readAs(address), release = null }) {
  const base = release ?? (await releaseHere());
  const html = withPublicClayjs(page, base, address);
  const linked = async () => (await save(leaving(html), name, "text/html"), "linked");
  let working = false;
  const waiting = setTimeout(() => (working = true, say(WORDS.working(name))), SAY_WORKING_MS);
  const nothing = () => (working && say(WORDS.stopped), null);
  let gathered, fitted;
  try {
    gathered = await gather(html, { address, read, parse: await parserFor(html), clayjs: base && runtimeFrom({ base, read }) });
    fitted = await fit(gathered);
  } catch (error) {
    console.warn("clayjs: the page could not be packed, so its files stay on the web", error);
    await linked();
    return (say(WORDS.done(name, entriesIn(html), false) + " " + WORDS.online), "linked");
  } finally {
    clearTimeout(waiting);
  }
  const left = new Set(gathered.stays.filter(({ why }) => why !== "gone").map(({ href }) => href)).size;
  const stays = gathered.runtimeLost ? WORDS.online : left ? WORDS.stays(left) : "";
  const done = (kind, file) => (say([WORDS.done(file, entriesIn(html), kind === "file"), kind === "file" ? stays : ""].filter(Boolean).join(" ")), kind);
  const asFile = async () => (await save(leaving(await write(gathered, fitted.smaller)), name, "text/html"), done("file", name));
  const asZip = async () => {
    const zipName = name.replace(/\.\w+$/, "") + ".zip";
    await save(await zipFor(gathered, name), zipName, "application/zip");
    return done("zip", zipName);
  };
  if (fitted.state === "whole") return asFile();
  if (fitted.state === "smaller") {
    const text = WORDS.smaller({ photos: gathered.photos.length, bytes: sizeOf(gathered, fitted.smaller), side: fitted.side });
    const answer = await ask({ title: WORDS.smallerTitle, text, stays, first: WORDS.smallerFile, second: WORDS.smallerZip });
    return answer === "first" ? asFile() : answer === "second" ? asZip() : nothing();
  }
  const answer = await ask({ title: WORDS.largeTitle, text: WORDS.large, stays, first: WORDS.largeZip, second: WORDS.largeFile });
  return answer === "first" ? asZip() : answer === "second" ? done(await linked(), name) : nothing();
}

const namedIn = (name) => name.split("/").map(encodeURIComponent).join("/");

/**
 * Downloads an app of several pages: the zip that its host makes, with everything a page shows from the web in that page. The
 * pictures and other files that lie beside the pages stay there.
 * @param {object} app
 * @param {Blob} app.zip
 * @param {string} app.name - the name of the zip
 * @param {string} app.address - where the folder with the pages is on the web, with a slash at its end
 * @param {(text: string) => void} app.say
 * @param {string} [app.release]
 * @param {Function} [app.read]
 * @param {Function} [app.save]
 */
export async function downloadPages({ zip, name, address, say, save = saveFile, read = null, release = null }) {
  const waiting = setTimeout(() => say(WORDS.working(name)), SAY_WORKING_MS);
  const left = new Set();
  let whole = zip;
  let note = "";
  let online = false;
  try {
    const base = release ?? (await releaseHere());
    const clayjs = base && runtimeFrom({ base, read: read ?? readAs(address) });
    const files = await filesIn(zip);
    const beside = new Set(files.map((file) => new URL(namedIn(file.name), address).href));
    const packed = [];
    for (const { name: path, blob } of files) {
      const page = isPageName(path) ? textOf(await blob.arrayBuffer()) : null;
      if (page === null) {
        packed.push({ name: path, blob });
        continue;
      }
      const at = new URL(namedIn(path), address).href;
      const html = withPublicClayjs(page, base, at);
      const readHere = read ?? readAs(at);
      const gathered = await gather(html, { address: at, read: async (href, kind) => (beside.has(href) ? null : readHere(href, kind)), parse: await parserFor(html), clayjs });
      online ||= gathered.runtimeLost;
      for (const { href, why } of gathered.stays) if (why !== "gone" && !beside.has(href)) left.add(href);
      packed.push({ name: path, blob: new Blob([leaving(await write(gathered, (await fit(gathered)).smaller))]) });
    }
    whole = await zipOf(packed);
    note = online ? WORDS.online : left.size ? WORDS.stays(left.size) : "";
  } catch (error) {
    console.warn("clayjs: the pages could not be packed, so their files stay on the web", error);
    note = WORDS.online;
  } finally {
    clearTimeout(waiting);
  }
  await save(whole, name, "application/zip");
  say([WORDS.done(name, 0, false), note].filter(Boolean).join(" "));
}

function textOf(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Downloads a page as this host stores it. What only works here, and what only its owner sees, stays behind.
 * "html" is the text of the page, or its bytes: a page in an older encoding is saved as it is, because every accented letter
 * in it would be lost in a text.
 */
export async function downloadCopy({ html, ...page }) {
  const text = typeof html === "string" ? html : textOf(html);
  if (text !== null) return downloadPage({ html: stripCopyContent(onTheWeb() ? withoutPageStore(text) : text), ...page });
  await (page.save ?? saveFile)(html, page.name, "text/html");
  page.say(WORDS.done(page.name, 0, false));
  return "linked";
}
