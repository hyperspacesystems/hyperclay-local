/**
 * replaced-copies.js — the words an outside change replaced, kept in this browser when the
 * host keeps no version of them.
 *
 * One record per replacement on the recovery service's `blockeditor-replaced` channel:
 * the tab's blocks whose words the pages it compares against do not hold, as plain text,
 * and the whole earlier file when it fits the budget. The service scopes records like the
 * page journal (origin, the host's file id or the exact path, edit or draft mode), and each
 * record is pinned to the principal the host names, so another account on this browser
 * reads nothing. A browser copy is never a host receipt: it advances no save watermark and
 * retires no journal.
 */

import { blocksFromYValue } from "./ybind/decode.js";
import { blockStrings } from "./ybind/recovery-replay.js";

export const REPLACED_CHANNEL = "blockeditor-replaced";
export const REPLACED_VERSION = 1;
export const COPY_KIND = "blockeditor-copy";
// A copy whose words also sit in a version the host confirmed goes a day after it was taken.
export const HOST_BACKED_MS = 24 * 60 * 60 * 1000;

const BUDGET_CODES = new Set(["over-budget", "quota"]);

// Kept on the page, not in this module: a copy of this module a code swap runs keeps
// using the channel the first copy registered.
const channels = (globalThis[Symbol.for("clay.blockeditor.replacedChannels")] ??= new WeakMap());

/**
 * The replaced-words channel of one recovery service, registered once per page load.
 *
 * @param {?Object} service - `clay.recovery`
 * @returns {?Object} the channel api
 */
export function replacedChannel(service) {
  if (!service || typeof service.register !== "function") return null;
  const existing = channels.get(service);
  if (existing) return existing;
  let channel;
  try {
    channel = service.register({ channel: REPLACED_CHANNEL, version: REPLACED_VERSION });
  } catch {
    return null;
  }
  channels.set(service, channel);
  return channel;
}

const readBlocks = (value) => {
  if (!value) return null;
  try {
    return blocksFromYValue(value) ?? null;
  } catch {
    return null;
  }
};

const posOf = (block) => (typeof block?.pos === "string" ? block.pos : "");
const inOrder = (blocks) =>
  Object.keys(blocks).sort((a, b) => {
    const left = posOf(blocks[a]);
    const right = posOf(blocks[b]);
    if (left !== right) return left < right ? -1 : 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });

// Values a block carries that nobody typed: list kinds, code languages, image sources, sort and
// chart settings, a tool's code. Restore would put them back as paragraphs of their own.
const SETTINGS = new Set(["kind", "lang", "src", "sort", "dir", "source", "x", "artifact"]);
function withoutSettings(value) {
  if (Array.isArray(value)) return value.map(withoutSettings);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !SETTINGS.has(key)).map(([key, item]) => [key, withoutSettings(item)]));
}
const typedStrings = (block) => blockStrings(withoutSettings(block)).filter((text) => !text.startsWith("data:"));

// Is one typed string held by any of these pages: inside the same block, or shown whole by
// any block. The comparison holdsUnsavedText makes for a journal.
function heldBy(pages, id, text) {
  return pages.some((page) => page.whole.has(text) || blockStrings(page.blocks[id]).some((kept) => kept.includes(text)));
}

const pagesOf = (values) =>
  values.map(readBlocks).filter(Boolean).map((blocks) => ({
    blocks,
    whole: new Set(Object.values(blocks).flatMap((block) => blockStrings(block))),
  }));

/**
 * The blocks of a page whose typed words none of the held pages holds, as plain text.
 *
 * Each block keeps the id of the block before it, so Restore can put its words back where
 * they were. A block's strings (its text, cells, card titles, captions) are joined by line.
 *
 * @param {Object} value - the tab's page value
 * @param {Array<?Object>} [held] - page values whose words are not at risk
 * @returns {Array<{id: string, t: string, text: string, after: ?string}>}
 */
export function replacedBlocks(value, held = []) {
  const blocks = readBlocks(value);
  if (!blocks) return [];
  const pages = pagesOf(held);
  const out = [];
  let after = null;
  for (const id of inOrder(blocks)) {
    const lost = typedStrings(blocks[id]).filter((text) => !heldBy(pages, id, text));
    if (lost.length) out.push({ id, t: typeof blocks[id].t === "string" ? blocks[id].t : "paragraph", text: lost.join("\n"), after });
    after = id;
  }
  return out;
}

/**
 * The stored blocks whose words a page still does not hold. A block the page holds every
 * line of is gone from the answer.
 *
 * @param {Array<Object>} blocks - a record's blocks
 * @param {?Object} page - the page value now
 * @returns {Array<Object>}
 */
export function stillMissing(blocks = [], page = null) {
  const pages = pagesOf([page]);
  if (!pages.length) return blocks;
  const out = [];
  for (const block of blocks) {
    const lines = String(block?.text ?? "").split("\n").filter(Boolean);
    const lost = lines.filter((text) => !heldBy(pages, block.id, text));
    if (lost.length) out.push({ ...block, text: lost.join("\n") });
  }
  return out;
}

// Did this store commit exactly the record staged? The flush that wrote it names it; when an
// earlier flush beat this one to it, the store is read for the same id and revision.
async function committed(channel, staged, receipt) {
  if (receipt?.stored?.some((item) => item.id === staged.id && item.revision === staged.revision)) return true;
  const listed = await channel.list().catch(() => null);
  return Boolean(listed?.ok && listed.records.some((record) => record.id === staged.id && record.revision === staged.revision));
}

async function stageOnce(channel, key, payload) {
  let staged;
  try {
    staged = channel.stage({ key, kind: COPY_KIND, payload });
  } catch {
    return { ok: false, code: "invalid" };
  }
  const receipt = await channel.flush().catch(() => ({ ok: false, code: "error" }));
  if (await committed(channel, staged, receipt)) return { ok: true, id: staged.id, revision: staged.revision };
  await channel.dismiss(staged.id, { revision: staged.revision }).catch(() => null);
  return { ok: false, code: receipt?.code ?? "unavailable" };
}

/**
 * Keep one copy in this browser, and answer only once the store committed it.
 *
 * A copy the budget refuses with its earlier file is kept again without the file; the
 * words are what must survive. Earlier records are never touched by a refusal.
 *
 * @param {?Object} channel - from replacedChannel()
 * @param {string} key - one key per replacement
 * @param {Object} payload - { v, reason, at, blocks, html?, principalId, hostVersion? }
 * @returns {Promise<{ok: true, id: *, revision: number}|{ok: false, code: string}>}
 */
export async function keepCopy(channel, key, payload) {
  if (!channel) return { ok: false, code: "unavailable" };
  const first = await stageOnce(channel, key, payload);
  if (first.ok || typeof payload?.html !== "string" || !BUDGET_CODES.has(first.code)) return first;
  const { html: _file, ...words } = payload;
  return stageOnce(channel, key, words);
}

/**
 * This principal's copies for this page, oldest first, with what the page holds again left
 * out. A copy the page holds whole, and a host-backed copy past its day, are dismissed.
 *
 * @param {?Object} channel
 * @param {Object} options
 * @param {string} options.principalId
 * @param {?Object} [options.page] - the page value now; null leaves every block in
 * @param {number} [options.now]
 * @returns {Promise<Array<{id: *, revision: number, at: number, reason: string, blocks: Array, html: ?string}>>}
 */
export async function readCopies(channel, { principalId, page = null, now = Date.now() } = {}) {
  if (!channel || !principalId) return [];
  const listed = await channel.list().catch(() => null);
  if (!listed?.ok) return [];
  const rows = [];
  for (const record of listed.records) {
    const payload = record?.payload;
    if (record.kind !== COPY_KIND || record.supported === false || payload?.v !== 1) continue;
    if (payload.principalId !== principalId || !Array.isArray(payload.blocks)) continue;
    const blocks = stillMissing(payload.blocks, page);
    const expired = typeof payload.hostVersion === "string" && now - payload.at >= HOST_BACKED_MS;
    if (!blocks.length || expired) {
      await channel.dismiss(record.id, { revision: record.revision }).catch(() => null);
      continue;
    }
    rows.push({ id: record.id, revision: record.revision, at: payload.at, reason: payload.reason, blocks, html: typeof payload.html === "string" ? payload.html : null });
  }
  return rows.sort((a, b) => a.at - b.at);
}

/**
 * The Recover list's second source: this browser's copies for this page and principal.
 *
 * Reads are queued one after another, so a prune and a dismissal never race. The list
 * reads again when the window regains focus or the page is shown again.
 *
 * @param {Object} options
 * @param {Object} options.channel
 * @param {string} options.principalId
 * @param {Function} [options.page] - () => the page value now, or null
 * @param {Function} [options.download] - (row) => a download of row.html
 * @returns {{subscribe: Function, refresh: Function, dismiss: Function, download: Function, readonly rows: Array, dispose: Function}}
 */
export function createCopySource({ channel, principalId, page = () => null, download = () => false }) {
  const listeners = new Set();
  let rows = [];
  let queue = Promise.resolve();
  let disposed = false;
  const read = async () => {
    if (disposed) return rows;
    const found = await readCopies(channel, { principalId, page: page() });
    if (disposed) return rows;
    rows = found;
    for (const fn of listeners) fn(rows);
    return rows;
  };
  const refresh = () => (queue = queue.then(read, read));
  const onShown = () => { refresh(); };
  globalThis.addEventListener?.("focus", onShown);
  globalThis.addEventListener?.("pageshow", onShown);
  refresh();
  return {
    subscribe(fn) {
      listeners.add(fn);
      fn(rows);
      return () => listeners.delete(fn);
    },
    refresh,
    async dismiss(row) {
      await channel.dismiss(row.id, { revision: row.revision }).catch(() => null);
      return refresh();
    },
    download: (row) => (row?.html ? download(row) : false),
    get rows() { return rows; },
    dispose() {
      disposed = true;
      listeners.clear();
      globalThis.removeEventListener?.("focus", onShown);
      globalThis.removeEventListener?.("pageshow", onShown);
    },
  };
}
