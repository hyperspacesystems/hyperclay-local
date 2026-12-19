// A separate file this page uses changed on the host: a stylesheet or a script, sent as a
// notification frame { data: { kind: "file-changed", path, change, stamp } }. A
// stylesheet reloads in place. A classic script that belongs to a clay.start app that
// used app reloads in place too, and its clay.start call becomes the app's next version.
// Anything else that is code cannot be applied without a reload: ClayJS reports it as
// stale (clay:file-change), and the code notice offers the reload.
import { urlAttrFor, isSuperseded, reloadElement } from "../lib/authored-url.js";
import { ownsAdoptedScript, expectScript, showCodeNotice } from "../lib/app-versions.js";

const DEBOUNCE_MS = 300;
const timers = new Map();

function emit(detail) {
  const event = new CustomEvent("clay:file-change", { detail, cancelable: true });
  document.dispatchEvent(event);
  if (!event.defaultPrevented) showCodeNotice("onFileChange", detail);
}
const isCode = (path) => /\.(m?js)$/i.test(path);
const isStyle = (path) => /\.css$/i.test(path);

function sameOrigin(el) {
  const attr = urlAttrFor(el);
  if (!attr) return null;
  try {
    const url = new URL(el.getAttribute("clay-authored-url") ?? el.getAttribute(attr), document.baseURI);
    return url.origin === location.origin ? url : null;
  } catch {
    return null;
  }
}

const decode = (p) => {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
};

// ClayJS's own files sit under the folder clay.js loaded from, which the loader keeps on
// a global key. The loader imports them, so no tag on the page names them.
function isRuntimeFile(path) {
  const base = globalThis[Symbol.for("clay.runtimeBase")];
  if (typeof base !== "string") return false;
  try {
    const url = new URL(base + "/", location.href);
    return url.origin === location.origin && decode(path).startsWith(decode(url.pathname));
  } catch {
    return false;
  }
}

/** Elements on the page whose URL is this path on this origin. */
export function elementsFor(path) {
  const want = decode(path);
  return [...document.querySelectorAll('link[rel~="stylesheet"][href], script[src]')].filter((el) => {
    if (isSuperseded(el)) return false;
    const url = sameOrigin(el);
    return !!url && decode(url.pathname) === want;
  });
}


function reloadScript(el, path, stamp) {
  const copy = reloadElement(el, stamp);
  if (!copy) return;
  expectScript(el, copy, "file-changed");
  emit({ path, kind: "swapping" });
}

function apply({ path, stamp }) {
  const matched = elementsFor(path);
  if (isStyle(path)) {
    const targets = matched.length ? matched : [...document.querySelectorAll('link[rel~="stylesheet"][href]')].filter((el) => !isSuperseded(el) && sameOrigin(el));
    for (const el of targets) reloadElement(el, stamp);
    if (targets.length) emit({ path, kind: "reloaded" });
    return;
  }
  if (!isCode(path)) return;
  const app = (el) => el.getAttribute("type") !== "module" && ownsAdoptedScript(el);
  // ClayJS's own code: lib/runtime-swap.js compares it with what this tab booted.
  if (isRuntimeFile(path) && !matched.some(app)) return void import("../lib/runtime-swap.js").then((m) => m.noticed(path, emit), () => emit({ path, kind: "stale" }));
  if (!matched.length) {
    // A module may import it, and the browser keeps imported modules by URL.
    const modules = [...document.querySelectorAll('script[type="module"]')].some((s) => !s.src || sameOrigin(s));
    if (modules) emit({ path, kind: "stale" });
    return;
  }
  for (const el of matched) {
    if (app(el)) reloadScript(el, path, stamp);
    else emit({ path, kind: "stale" });
  }
}

/** Live sync and the reader's stream call this for every file-changed notification. */
export function onFileChanged(info) {
  if (!info || typeof info.path !== "string" || info.change === "unlink") return;
  clearTimeout(timers.get(info.path));
  timers.set(info.path, setTimeout(() => {
    timers.delete(info.path);
    apply(info);
  }, DEBOUNCE_MS));
}
