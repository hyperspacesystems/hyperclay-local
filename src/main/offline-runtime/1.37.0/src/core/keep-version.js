/**
 * keep-version.js — keep a page as a version in the host's own history.
 *
 * A host whose history a person can go back to may also take a version from the page:
 * discovery names the route as `document.keepVersion.href`. The page posts a whole HTML
 * file, a label and a key, and the host answers with the version's name only once the
 * bytes are durable. The same key answers with the same version, so a retry or a second
 * tab never makes a second one. A host that names no route keeps nothing, and the caller
 * keeps its own copy.
 *
 * Fetched where it is needed: by live sync when another edit replaces typed words, by the
 * conflict notice, and by the block editor's journal through page/keep-version.js.
 */

import { hostMeta } from "./host-meta.js";

const KEEP_DEADLINE_MS = 5000;

// A host that has enough versions for now says when it takes the next one: until then a
// page is not sent to it again.
let fullUntil = 0;

// Retry-After is a number of seconds or a date; a host that names neither gets a minute,
// and none gets more than an hour.
function secondsToWait(res) {
  const named = res.headers?.get?.("Retry-After") ?? "";
  const seconds = /^\d+$/.test(named) ? Number(named) : (Date.parse(named) - Date.now()) / 1000;
  return seconds > 0 ? Math.min(seconds, 3600) : 60;
}

/**
 * Where this host keeps a version the page hands it, or null.
 *
 * @returns {Promise<?string>}
 */
export async function hostKeepVersionHref() {
  const meta = await hostMeta();
  const href = meta?.document?.keepVersion?.href;
  return typeof href === "string" && href ? href : null;
}

/**
 * Ask the host to keep one version of this page.
 *
 * Only a 200 whose body names the version is a receipt. A refusal, a lost reply or an
 * answer without a name keeps nothing, and the caller's copy stays where it is.
 *
 * @param {Object} options
 * @param {string} options.html - the whole HTML file to keep
 * @param {string} options.label - what the version is called in the list
 * @param {string} options.key - the same key gets the same version back
 * @param {?string} options.href - from hostKeepVersionHref()
 * @param {?AbortSignal} [options.signal] - aborts the request, body included
 * @param {Function} [options.fetch]
 * @returns {Promise<{ok: true, version: string}|{ok: false, code: string}>}
 */
export async function keepVersion({ html, label = "", key, href, signal = null, fetch: doFetch = globalThis.fetch } = {}) {
  if (typeof html !== "string" || !html || typeof key !== "string" || !key) return { ok: false, code: "invalid" };
  if (typeof href !== "string" || !href) return { ok: false, code: "no-keep-version" };
  if (typeof doFetch !== "function") return { ok: false, code: "unavailable" };
  const base = globalThis.location?.href ?? "http://localhost/";
  let url;
  try {
    url = new URL(href, base);
  } catch {
    return { ok: false, code: "no-keep-version" };
  }
  if (url.origin !== new URL(base).origin) return { ok: false, code: "no-keep-version" };
  if (Date.now() < fullUntil) return { ok: false, code: "unavailable" };
  let res;
  try {
    res = await doFetch(url.href, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "Document-URL": globalThis.location?.href ?? base },
      body: JSON.stringify({ html, label: typeof label === "string" ? label : "", key }),
      cache: "no-store",
      redirect: "manual",
      ...(signal && { signal }),
    });
  } catch {
    return { ok: false, code: "unavailable" };
  }
  if (!res || typeof res.status !== "number") return { ok: false, code: "unavailable" };
  if (res.status === 429) fullUntil = Date.now() + secondsToWait(res) * 1000;
  if (res.status === 413) return { ok: false, code: "too-large" };
  if (!res.ok) return { ok: false, code: res.status === 404 ? "no-keep-version" : "unavailable" };
  let body;
  try {
    body = JSON.parse(await res.text());
  } catch {
    return { ok: false, code: signal?.aborted ? "unavailable" : "invalid-answer" };
  }
  if (body?.ok !== true || typeof body.version !== "string" || !body.version) return { ok: false, code: "invalid-answer" };
  return { ok: true, version: body.version };
}

/** The label of a version that keeps this tab's page from before an outside edit replaced its typing (placeholder copy, final wording in M8). */
export function replacedTypingLabel(time = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `Replaced typing from ${pad(time.getHours())}:${pad(time.getMinutes())}`;
}

// Typed words, as against a changed attribute or a moved element.
const holdsWords = ({ kind, recovery }) => kind === "text" || kind === "json" || !!recovery?.text ||
  ["inserted", "edited"].includes(recovery?.structure?.localAction);

/** Keep the page another edit took words from, when it did take words. */
export const keepLostWords = async (html, conflicts) => conflicts.some(holdsWords) && keepReplacedPage(html);

/**
 * Keep a page as a version before words typed in it leave this tab. Never throws, and
 * never takes longer than its deadline.
 *
 * @param {?string} html - the whole HTML file with the words in it
 * @returns {Promise<boolean>} whether the host confirmed the version
 */
export async function keepReplacedPage(html) {
  if (!html) return false;
  const controller = new AbortController();
  let timer;
  const expired = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(false);
    }, KEEP_DEADLINE_MS);
  });
  const kept = async () => {
    const href = await hostKeepVersionHref();
    if (!href || controller.signal.aborted) return false;
    const key = `replaced:${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    return (await keepVersion({ html, label: replacedTypingLabel(), key, href, signal: controller.signal })).ok;
  };
  try {
    return await Promise.race([kept().catch(() => false), expired]);
  } finally {
    clearTimeout(timer);
  }
}
