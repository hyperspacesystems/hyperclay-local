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
 * Loaded with the page journal, only where a page can journal. The browser copy that keeps
 * replaced words when the host keeps no version (replaced-copies.js) arrives with it.
 */

import { hostMeta } from "../core/host-meta.js";
import { captureRecoveryPage } from "../core/snapshot.js";
import { serializeLive } from "../live/ops.js";
import { ARTICLE, pageTags, renderFromTags } from "./save-projection.js";

export { REPLACED_CHANNEL, replacedChannel, replacedBlocks, keepCopy, readCopies, createCopySource } from "./replaced-copies.js";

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

/**
 * A page file showing another page state: the same file, with its one page tag holding
 * `state` and its article drawn from it. Null when the file is not one Block editor page.
 *
 * @param {string} html - a whole page file
 * @param {Object} state - a version 1 page value
 * @returns {?string}
 */
export function pageFileOf(html, state) {
  if (typeof html !== "string" || !state) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const tags = pageTags(doc);
  const article = doc.querySelector(ARTICLE);
  if (tags.length !== 1 || !article) return null;
  const text = serializeLive(state);
  const rendered = renderFromTags([text]);
  tags[0].textContent = text;
  article.innerHTML = rendered.html;
  article.setAttribute("data-rev", rendered.rev);
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html)?.[0];
  return `${doctype ? `${doctype}\n` : ""}${doc.documentElement.outerHTML}`;
}

/**
 * This page's file as it would be saved now, showing `state` instead.
 *
 * @param {Object} state - a version 1 page value
 * @returns {?string}
 */
export const versionFileOf = (state) => pageFileOf(captureRecoveryPage(), state);
