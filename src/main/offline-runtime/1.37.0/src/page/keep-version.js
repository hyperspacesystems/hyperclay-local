/**
 * keep-version.js — the files the block editor keeps as versions: a page file showing one
 * page state. The request itself is core/keep-version.js.
 *
 * Loaded with the page journal, only where a page can journal. The browser copy that keeps
 * replaced words when the host keeps no version (replaced-copies.js) arrives with it.
 */

import { captureRecoveryPage } from "../core/snapshot.js";
import { serializeLive } from "../live/ops.js";
import { ARTICLE, pageTags, renderFromTags } from "./save-projection.js";

export { hostKeepVersionHref, keepVersion, replacedTypingLabel } from "../core/keep-version.js";
export { REPLACED_CHANNEL, replacedChannel, replacedBlocks, keepCopy, readCopies, createCopySource } from "./replaced-copies.js";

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
