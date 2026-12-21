import * as Y from "../../vendor/yjs.vendor.js";
import { OUTSIDE_CLIENTS, docFromValue, enc } from "./provider.js";

// The origin that takes this tab's own words back out after an outside edit replaced the
// same words. It is this tab's change to the page, offered and saved like typing, but no
// step of the tab's own Undo.
export const OVERLAP_ORIGIN = "blockeditor-overlap";

const OUTSIDE_KEY = /^o([0-9a-z]+)-/;

// An update a host wrote to catch the page up with an outside edit: its key names a client
// in the outside range (catch-up.js keyUpdates).
export function isOutsideKey(key) {
  const match = OUTSIDE_KEY.exec(key);
  return Boolean(match) && parseInt(match[1], 36) >= OUTSIDE_CLIENTS;
}

// How far this document's own client is held by a page value: its items at or past this
// clock are typing that value does not hold.
export function heldClock(value, client) {
  const doc = docFromValue(value);
  try { return Y.getState(doc.store, client); } finally { doc.destroy(); }
}

const countable = (item) => item instanceof Y.Item && item.countable;

// The text character on this tab's side of an anchor: walked out of the tab's own unheld
// characters, so the anchor names text the outside edit was computed against.
function anchorOf(store, id, unheld, step) {
  while (id && unheld(id)) {
    const item = Y.getItem(store, id);
    if (step < 0) id = id.clock > item.id.clock ? Y.createID(id.client, id.clock - 1) : item.origin;
    else id = id.clock < item.id.clock + item.length - 1 ? Y.createID(id.client, id.clock + 1) : item.rightOrigin;
  }
  return id ?? null;
}

// Text this tab deleted before the outside edit arrived and that the edit deleted too, read
// outward from an anchor through the run of text that was already gone.
function sharedDelete(store, id, step, before, outside) {
  if (!id) return false;
  let item = Y.getItem(store, id);
  while (item) {
    if (countable(item)) {
      if (!item.deleted || !Y.isDeleted(before, item.id)) return false;
      if (Y.isDeleted(outside, item.id)) return true;
    }
    item = step < 0 ? item.left : item.right;
  }
  return false;
}

/**
 * This tab's typing an outside update replaced: runs of the tab's own characters that the
 * held value does not contain, where the update deleted the text on both sides of the run,
 * or deleted text the tab had already deleted beside it (one word replaced twice).
 *
 * @param {Y.Doc} ydoc - the tab's document, after the update was applied
 * @param {Uint8Array} update - the outside update (V2)
 * @param {Object} options
 * @param {Object} options.before - the document's delete set before the update
 * @param {number} options.from - heldClock() of the value the update was computed against
 * @returns {Array<{client: number, clock: number, len: number}>}
 */
export function displacedTyping(ydoc, update, { before, from }) {
  const client = ydoc.clientID;
  const structs = ydoc.store.clients.get(client) ?? [];
  const outside = Y.decodeUpdateV2(update).ds;
  const unheld = (id) => id.client === client && id.clock >= from;
  const replaced = (id) => Boolean(id) && Y.isDeleted(outside, id);
  const runs = [];
  for (const item of structs) {
    if (!countable(item) || item.deleted || !(item.parent instanceof Y.Text)) continue;
    const start = Math.max(item.id.clock, from);
    const end = item.id.clock + item.length;
    if (start >= end) continue;
    const left = anchorOf(ydoc.store, Y.createID(client, start), unheld, -1);
    const right = anchorOf(ydoc.store, Y.createID(client, end - 1), unheld, 1);
    const surrounded = replaced(left) && replaced(right);
    if (surrounded || sharedDelete(ydoc.store, left, -1, before, outside) || sharedDelete(ydoc.store, right, 1, before, outside)) {
      runs.push({ client, clock: start, len: end - start });
    }
  }
  return runs;
}

// Where a character sits among the visible text of its parent.
function indexOf(item) {
  let index = 0;
  for (let at = item.parent._start; at && at !== item; at = at.right) if (countable(at) && !at.deleted) index += at.length;
  return index;
}

/**
 * Take runs of this tab's own characters out of the page in one transaction. A character
 * already gone stays gone.
 */
export function removeTyping(ydoc, runs) {
  const cuts = [];
  for (const run of runs) {
    for (const item of ydoc.store.clients.get(run.client) ?? []) {
      const from = Math.max(item.id.clock, run.clock);
      const to = Math.min(item.id.clock + item.length, run.clock + run.len);
      if (from >= to || !countable(item) || item.deleted || !(item.parent instanceof Y.Text)) continue;
      cuts.push({ parent: item.parent, index: indexOf(item) + from - item.id.clock, len: to - from });
    }
  }
  if (!cuts.length) return 0;
  cuts.sort((a, b) => b.index - a.index);
  ydoc.transact(() => { for (const cut of cuts) cut.parent.delete(cut.index, cut.len); }, OVERLAP_ORIGIN);
  return cuts.reduce((sum, cut) => sum + cut.len, 0);
}

// The same update always names the same version, so a retry or a second delivery of one
// outside edit keeps one copy.
function digest(bytes) {
  let hash = 0x811c9dc5;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return `${hash.toString(36)}${bytes.length.toString(36)}`;
}

/**
 * The overlap rule for one tab. Every update from the outside range is applied through
 * receive(); when it replaced words this tab typed and has not had held yet, the tab's page
 * from just before the update is kept as a version, and only once the version is durable
 * do the tab's words leave the page. A host that keeps no versions leaves both texts.
 *
 * @param {Object} options
 * @param {Y.Doc} options.ydoc
 * @param {Object} options.store - the page store: its authoritative value is what the
 *   update was computed against
 * @param {?Function} options.keep - async ({ state, key }) => boolean
 */
export function createOutsideOverlap({ ydoc, store, keep = null }) {
  let disposed = false;
  let queue = Promise.resolve();
  const receive = (key, update, apply) => {
    if (!keep || !isOutsideKey(key)) return apply();
    const from = heldClock(store.authoritative, ydoc.clientID);
    if (Y.getState(ydoc.store, ydoc.clientID) <= from) return apply();
    const before = Y.createDeleteSetFromStructStore(ydoc.store);
    const page = Y.encodeStateAsUpdateV2(ydoc);
    apply();
    const runs = displacedTyping(ydoc, update, { before, from });
    if (!runs.length) return undefined;
    const state = { v: 1, g: store.value?.g ?? 0, y: { seed: enc(page) } };
    const request = { state, key: `overlap:${ydoc.clientID.toString(36)}:${digest(update)}` };
    queue = queue.then(async () => {
      const kept = await keep(request).catch(() => false);
      if (kept === true && !disposed) removeTyping(ydoc, runs);
    });
    return undefined;
  };
  return {
    receive,
    idle: () => queue,
    dispose() { disposed = true; },
  };
}
