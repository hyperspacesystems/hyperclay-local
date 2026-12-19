/**
 * recovery-replay.js — rebuild a page from one journaled capsule, and decide whether it
 * may be replayed at all.
 *
 * A capsule is one immutable base and everything the episode put on top of it: the
 * dependencies it received (a peer update a later local insert was built on) and the
 * local work it owns. Replaying all three into a fresh Y.Doc rebuilds the page as this
 * tab had it, read back through the strict decoder — no room, no host, no store.
 *
 * Admission is a separate question from reconstruction: a journal replays only into the
 * authority and principal it was written under, only into the host history it was written
 * in, only while the current page still contains the capsule's base, and only into a page
 * sharing its ancestry.
 */

import * as Y from "../../vendor/yjs.vendor.js";
import { toBase64 } from "../../vendor/yjs.vendor.js";
import { NET } from "./layout.js";
import { blocksFromYValue } from "./decode.js";
import { sameAuthority, hostIdentityOf, pathIdentityOf } from "../../recovery/identity.js";
import { sameHistory, sharesAncestry, lineageOf } from "./lineage.js";
import { canonicalPageBytes, containsUpdate, digestHex, validatePageCheckpoint } from "./recovery-proof.js";
import { RECOVERY_ORIGIN, yValueOf } from "./provider.js";
import { registerUnsavedState } from "../../lib/unsaved-state.js";

/** The channel this adapter journals and replays: one name, one version, everywhere. */
export const PAGE_CHANNEL = "page.yjs";
export const PAGE_CHANNEL_VERSION = 1;

// When one writer's batches are merged into its capsule: past either threshold, and never
// over a record the store has not confirmed.
export const COMPACT_BATCHES = 64;
export const COMPACT_BYTES = 1024 * 1024;

/** The channel's own merge, for the binary store's compaction. */
export const mergePageUpdates = (parts) => Y.mergeUpdatesV2(parts);

export class PageReplayError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "PageReplayError";
    this.code = code;
  }
}

const fail = (code, message) => { throw new PageReplayError(code, message); };
const identityKey = (id) => (typeof id === "string" ? id : JSON.stringify(id));
const bytesOf = (value) => {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return null;
};
const sameId = (a, b) => identityKey(a) === identityKey(b);

function merge(values) {
  const parts = values.map(bytesOf).filter((bytes) => bytes && bytes.length);
  if (!parts.length) return new Uint8Array(0);
  if (parts.length === 1) return parts[0].slice();
  return Y.mergeUpdatesV2(parts);
}

/**
 * One writer's capsule and its batches as three self-contained updates.
 *
 * Batches are folded in by origin, so a duplicate batch or an update already compacted
 * into the capsule changes nothing: Yjs merges by operation identity. A batch naming
 * another capsule is an error rather than another page's bytes.
 *
 * @param {{capsule: Object, batches?: Array<Object>}} options
 * @returns {Object}
 */
export function accumulateCapsule({ capsule, batches = [] } = {}) {
  if (!capsule || capsule.kind !== "binary" || !capsule.payload) fail("invalid-capsule", "Replay needs a binary capsule");
  if (capsule.version !== undefined && capsule.version !== 1) fail("unknown-version", `Unknown page recovery capsule version: ${capsule.version}`);
  const dependencies = [capsule.payload.dependencies];
  const owned = [capsule.payload.owned];
  const seen = new Set();
  for (const batch of batches) {
    if (!batch || batch.kind !== "binary-batch" || !batch.payload) fail("invalid-batch", "Replay reads binary batches only");
    if (batch.capsuleId !== undefined && !sameId(batch.capsuleId, capsule.id)) fail("foreign-batch", "A batch belongs to another capsule");
    if (batch.id !== undefined) {
      if (seen.has(identityKey(batch.id))) continue;
      seen.add(identityKey(batch.id));
    }
    if (batch.origin === "dependency") dependencies.push(batch.payload);
    else owned.push(batch.payload);
  }
  return {
    id: capsule.id,
    context: capsule.context ?? null,
    revision: capsule.revision ?? 0,
    acknowledged: capsule.acknowledged ?? null,
    base: merge([capsule.payload.base]),
    dependencies: merge(dependencies),
    owned: merge(owned),
  };
}

// The capsule as one page value: the exact bytes a save would carry, so the strict
// decoder reads the same state a checkpoint would.
export function replayPageValue({ capsule, batches = [] } = {}) {
  const parts = accumulateCapsule({ capsule, batches });
  const doc = new Y.Doc();
  try {
    for (const bytes of [parts.base, parts.dependencies, parts.owned]) if (bytes.length) Y.applyUpdateV2(doc, bytes, NET);
    if (doc.store.pendingStructs || doc.store.pendingDs) fail("unresolved-update", "The capsule's updates are missing a prerequisite");
    return { v: 1, g: 0, y: { seed: toBase64(Y.encodeStateAsUpdateV2(doc)) } };
  } finally {
    doc.destroy();
  }
}

/**
 * The whole page a capsule reconstructs, decoded through the strict decoder.
 *
 * @param {{capsule: Object, batches?: Array<Object>}} options
 * @returns {Object} the block model, by block id
 */
export function reconstructPage({ capsule, batches = [] } = {}) {
  return blocksFromYValue(replayPageValue({ capsule, batches }));
}

/**
 * The capsule's parts, if this page may replay them.
 *
 * `current` is the page as it is now: its own authority, generation and accepted state.
 * A journal from another authority or principal is never applied, a journal from another
 * host history is a page that was replaced while the tab was away, and a page that no
 * longer contains the capsule's base has nothing to replay it onto. Saves and outside
 * edits since the journal was written are not a reason: the page still contains its base.
 *
 * @param {{capsule: Object, batches?: Array<Object>, current: {context: Object, state: Object}}} options
 * @returns {Object} the accumulated parts, ready to apply
 */
export function admitCapsule({ capsule, batches = [], current } = {}) {
  const parts = accumulateCapsule({ capsule, batches });
  if (!parts.context?.authority) fail("missing-identity", "A capsule with no authority is never replayed");
  if (!current?.context?.authority) fail("missing-identity", "Replay needs the page's own authority");
  if (!ownsAuthority(current.context, parts.context.authority)) fail("foreign-authority", "This journal belongs to another document or account");
  if (!parts.owned.length) fail("nothing-owned", "This capsule owns no local work");
  if (!sameHistory(parts.context.lineage, current.context.lineage)) fail("foreign-generation", "This journal belongs to another history of this page");
  const stateBytes = canonicalPageBytes(current.state);
  if (parts.base.length && !containsUpdate(stateBytes, parts.base)) fail("missing-base", "The page no longer contains the journal's base");
  // The reconstructed page is what has to share this page's ancestry, base included:
  // this tab's own inserts carry its client alone, and never the page's.
  const rebuilt = merge([parts.base, parts.dependencies, parts.owned]);
  if (!sharesAncestry(current.state, { v: 1, g: 0, y: { seed: toBase64(rebuilt) } })) fail("foreign-lineage", "This journal shares no ancestry with this page");
  return parts;
}

// A page journals under one principal, and also opens the journals it recorded under the
// principal it used before the host named one.
const ownsAuthority = (context, authority) =>
  sameAuthority(authority, context.authority) ||
  (context.former ?? []).some((principalId) => sameAuthority(authority, { ...context.authority, principalId }));

/**
 * One writer's capsules, each with the batches that belong to it.
 *
 * A session that died before its batches were compacted leaves them behind, so a
 * capsule is only ever read together with every batch naming it, whichever session
 * wrote it.
 *
 * @param {Array<Object>} [records] - what the channel listed
 * @returns {Array<{capsule: Object, batches: Array<Object>}>}
 */
export function capsulesOf(records = []) {
  const capsules = new Map();
  const batches = new Map();
  for (const record of records || []) {
    if (!record || record.supported === false) continue;
    if (record.kind === "binary") {
      capsules.set(identityKey(record.id), record);
      continue;
    }
    if (record.kind !== "binary-batch" || record.capsuleId === undefined) continue;
    const key = identityKey(record.capsuleId);
    const list = batches.get(key) ?? [];
    list.push(record);
    batches.set(key, list);
  }
  return [...capsules.entries()].map(([key, capsule]) => ({ capsule, batches: batches.get(key) ?? [] }));
}

/**
 * Apply an admitted capsule's three parts into a live document.
 *
 * The recovery origin is its own: the provider offers the result to the room, and the
 * journal never takes it as this tab's own work, so a recovery is never journaled twice.
 *
 * @param {Object} doc - the Y.Doc the page is being edited in
 * @param {Object} parts - an `accumulateCapsule` result
 */
export function applyCapsule(doc, parts) {
  for (const bytes of [parts.base, parts.dependencies, parts.owned]) {
    if (bytes && bytes.length) Y.applyUpdateV2(doc, bytes, RECOVERY_ORIGIN);
  }
}

function alreadyHeld(entry, current) {
  try {
    const { owned } = accumulateCapsule({ capsule: entry.capsule, batches: entry.batches });
    return owned.length > 0 && containsUpdate(canonicalPageBytes(current.state), owned);
  } catch {
    return false;
  }
}

// Refusals of this page's own journals: the work may still matter, so whether it does is
// read from its text rather than from its bytes.
const SAME_PAGE = new Set(["foreign-generation", "missing-base", "foreign-lineage"]);

// Does an update insert any text? Read from its own structs, so it needs no base: a
// journal of deletions, splits or format changes inserts none.
function insertsText(update) {
  try {
    const { structs } = Y.decodeUpdateV2(update);
    return structs.some(({ content }) => {
      if (typeof content?.str === "string") return content.str.length > 0;
      if (Array.isArray(content?.arr)) return content.arr.some((value) => typeof value === "string" && value.length > 0);
      return false;
    });
  } catch {
    return true;
  }
}

// Is `text` what deleting from `before` leaves? Then nothing in it was typed.
function onlyDeleted(text, before) {
  let at = 0;
  for (const char of before) if (char === text[at]) at += 1;
  return at === text.length;
}

const blocksOrEmpty = (bytes) => {
  try {
    return bytes.length ? blocksFromYValue({ v: 1, g: 0, y: { seed: toBase64(bytes) } }) ?? {} : {};
  } catch {
    return {};
  }
};

/**
 * Text this capsule typed that the page does not hold anywhere.
 *
 * A capsule is worth keeping only for that text: a string it typed
 * into a block that the same block of the page no longer contains, and that no block of
 * the page shows whole. Words that only turn up inside another block's text are not held.
 * Anything that cannot be read is treated as holding text, so a capsule is only ever
 * dropped on evidence.
 *
 * @param {{capsule: Object, batches?: Array<Object>}} entry
 * @param {{state: Object}} current
 * @returns {boolean}
 */
export function holdsUnsavedText(entry, current) {
  let parts;
  let rebuilt;
  let now;
  try {
    parts = accumulateCapsule({ capsule: entry.capsule, batches: entry.batches });
    if (!parts.owned.length || !insertsText(parts.owned)) return false;
    rebuilt = reconstructPage({ capsule: entry.capsule, batches: entry.batches });
    now = blocksFromYValue(current.state);
  } catch {
    return true;
  }
  if (!rebuilt || !now) return true;
  const before = blocksOrEmpty(parts.base);
  const held = new Set(Object.values(now).flatMap((block) => blockStrings(block)));
  return Object.entries(rebuilt).some(([id, block]) => {
    const was = blockStrings(before[id]);
    const same = blockStrings(now[id]);
    return blockStrings(block).some((text) => {
      if (was.some((old) => text === old || onlyDeleted(text, old))) return false;
      return !same.some((kept) => kept.includes(text)) && !held.has(text);
    });
  });
}

// Every string a person can type into a block: its text, table cells, board card titles,
// column names, captions. Structural keys are left out, so a move alone is never typing.
const STRUCTURAL = new Set(["pos", "parent", "t", "id", "baseId", "m", "col", "align"]);
export function blockStrings(block, out = []) {
  if (typeof block === "string") {
    if (block) out.push(block);
  } else if (Array.isArray(block)) {
    for (const item of block) blockStrings(item, out);
  } else if (block && typeof block === "object") {
    for (const [key, value] of Object.entries(block)) if (!STRUCTURAL.has(key)) blockStrings(value, out);
  }
  return out;
}

/**
 * Remove one capsule and its batches from the store, batches first: a removal cut short
 * leaves the capsule, never batches no capsule names.
 *
 * @param {Object} channel - the `page.yjs` channel api
 * @param {{capsule: Object, batches?: Array<Object>}} entry
 * @returns {Promise<{ok: boolean}>}
 */
export async function forgetCapsule(channel, { capsule, batches = [] } = {}) {
  if (!channel || !capsule) return { ok: false, code: "unavailable" };
  let ok = true;
  for (const record of [...batches, capsule]) {
    try {
      const receipt = await channel.dismiss(record.id, { revision: record.revision });
      if (!receipt?.ok && receipt?.code !== "missing") ok = false;
    } catch {
      ok = false;
    }
  }
  return { ok };
}

/**
 * Replay every capsule this page may replay, and sort the rest.
 *
 * An admitted capsule is applied: saves and outside edits since it was written are one
 * history, so its typing merges. Typing the page still cannot show after the replay is a
 * leftover, and so is a capsule of this page from another history whose typing the page
 * lacks: both go to version history, never on screen. A capsule of this page that holds no
 * typed text the page lacks is dropped. One from another account, one that cannot be read,
 * and one whose work needs items nothing holds any more are kept as they are: never
 * applied, shown or deleted.
 *
 * @param {{records?: Array<Object>, current: {context: Object, state: Object}, into: Object}} options
 * @returns {{replayed: Array<Object>, dropped: Array<Object>, leftover: Array<Object>, kept: Array<Object>, pending: Array<Object>}}
 *   `pending`: the replayed capsules whose typing the page shows, for `settleRecovered`;
 *   `applied`: the work applied, for the journal to carry
 */
export function replayJournals({ records = [], current, into } = {}) {
  const dropped = [];
  const leftover = [];
  const kept = [];
  const admitted = [];
  for (const entry of capsulesOf(records)) {
    let parts;
    try {
      parts = admitCapsule({ capsule: entry.capsule, batches: entry.batches, current });
    } catch (error) {
      const code = error?.code ?? "invalid-capsule";
      if (code === "nothing-owned" || (SAME_PAGE.has(code) && !holdsUnsavedText(entry, current))) dropped.push(entry);
      else if (SAME_PAGE.has(code)) leftover.push({ ...entry, code });
      else kept.push({ ...entry, code });
      continue;
    }
    // Holding a capsule's items is not showing its typing: a save of a page that replayed
    // typing out of sight holds it too.
    if (alreadyHeld(entry, current) && !holdsUnsavedText(entry, current)) dropped.push(entry);
    else admitted.push({ entry, parts });
  }
  const { landing, stranded } = landable(current.state, admitted);
  const replayed = [];
  for (const { entry, parts } of landing) {
    applyCapsule(into, parts);
    replayed.push({ ...entry, revision: parts.revision });
  }
  for (const { entry } of stranded) kept.push({ ...entry, code: "missing-dependency" });
  // The replay check: typing into a block another writer deleted since applies and shows
  // nothing, so what the page shows after the replay is what decides, and typing someone
  // deleted after seeing it is not a leftover.
  if (landing.length) {
    const shown = { state: yValueOf(into) };
    for (const { entry, parts } of landing) {
      if (holdsUnsavedText(entry, shown) && strandedTyping(parts.owned, into)) leftover.push({ ...entry, revision: parts.revision, code: "not-shown" });
    }
  }
  // A save holds a leftover's items without showing its typing, so only the replayed
  // capsules the page shows may wait for one.
  const left = new Set(leftover.map(versionKey));
  const applied = landing.length ? merge(landing.flatMap(({ parts }) => [parts.dependencies, parts.owned])) : null;
  return { replayed, dropped, leftover, kept, pending: replayed.filter((entry) => !left.has(versionKey(entry))), applied };
}

// Is any of this typing still in the page but out of sight? Typing a writer saw and
// deleted or replaced was taken out on purpose, and typing another writer edited around
// still shows. Typing whose block a concurrent edit removed is still there, only hidden:
// taking it out of a copy of the page changes nothing anyone sees. A field a concurrent
// write won over was never seen, and work that cannot be read counts as hidden too.
const MAX_CHECKED = 32;
function strandedTyping(owned, doc) {
  const typed = [];
  try {
    const deleted = Y.createDeleteSetFromStructStore(doc.store);
    for (const struct of Y.decodeUpdateV2(owned).structs) {
      if (!(struct instanceof Y.Item)) continue;
      const item = Y.getItem(doc.store, struct.id);
      if (!carriesText(doc, item, struct.content)) continue;
      if (liveIn(deleted, struct)) typed.push(struct);
      else if (item.parentSub !== null && !replacedOnPurpose(item)) return true;
    }
  } catch {
    return true;
  }
  if (!typed.length) return false;
  if (typed.length > MAX_CHECKED) return true;
  const bytes = Y.encodeStateAsUpdateV2(doc);
  const shown = visiblePage(yValueOf(doc));
  return typed.some((struct) => {
    const copy = new Y.Doc({ gc: false });
    try {
      Y.applyUpdateV2(copy, bytes);
      takeOut(copy, struct);
      return visiblePage(yValueOf(copy)) === shown;
    } catch {
      return true;
    } finally {
      copy.destroy();
    }
  });
}

const visiblePage = (value) => JSON.stringify(blocksFromYValue(value));

function liveIn(deleted, { id, length }) {
  for (let at = id.clock; at < id.clock + length; at++) if (!Y.isDeleted(deleted, { client: id.client, clock: at })) return true;
  return false;
}

// Text in the flow, or a string a person typed into a block's fields.
const FIELD_ROOTS = new Set(["attrs", "boardFields", "tableFields"]);
function carriesText(doc, item, content) {
  if (content instanceof Y.ContentString) return true;
  if (item.parentSub === null || STRUCTURAL.has(item.parentSub)) return false;
  let type = item.parent;
  while (type?._item) type = type._item.parent;
  const root = [...doc.share].find(([, shared]) => shared === type)?.[0];
  return FIELD_ROOTS.has(root) && blockStrings(content.getContent()).length > 0;
}

// A field value is replaced on purpose when a later value was written while it was the
// value its writer saw.
function replacedOnPurpose(item) {
  const last = item.id.clock + item.length - 1;
  for (let other = item.parent._map.get(item.parentSub); other; other = other.left) {
    if (other !== item && other.origin?.client === item.id.client && other.origin.clock === last) return true;
  }
  return false;
}

function takeOut(doc, { id, length }) {
  doc.transact((transaction) => {
    const end = id.clock + length;
    Y.getItemCleanEnd(transaction, doc.store, { client: id.client, clock: end - 1 });
    for (let at = id.clock; at < end;) {
      const item = Y.getItemCleanStart(transaction, { client: id.client, clock: at });
      if (!item.deleted) item.delete(transaction);
      at = item.id.clock + item.length;
    }
  });
}

// The admitted capsules whose work lands on this page together. One that needs items no
// other capsule and no save holds any more would leave the page unreadable, so it is never
// applied: it waits on this device instead.
function landable(state, admitted) {
  if (!admitted.length) return { landing: [], stranded: [] };
  const base = canonicalPageBytes(state);
  const lands = (group) => {
    const doc = new Y.Doc();
    try {
      Y.applyUpdateV2(doc, base);
      for (const { parts } of group) for (const bytes of [parts.base, parts.dependencies, parts.owned]) if (bytes?.length) Y.applyUpdateV2(doc, bytes);
      return !doc.store.pendingStructs && !doc.store.pendingDs;
    } finally {
      doc.destroy();
    }
  };
  if (lands(admitted)) return { landing: admitted, stranded: [] };
  const landing = [];
  let rest = admitted;
  for (let grew = true; grew && rest.length; ) {
    grew = false;
    for (const candidate of rest) {
      if (!lands([...landing, candidate])) continue;
      landing.push(candidate);
      grew = true;
    }
    rest = rest.filter((candidate) => !landing.includes(candidate));
  }
  return { landing, stranded: rest };
}

/**
 * The context one episode's capsules are journaled under.
 *
 * A host that persists a page generation names it; without one, the generation is the
 * digest of the accepted base, so a page rebuilt from other bytes is another generation
 * and a page that has not changed keeps its own.
 *
 * @param {Object} options
 * @param {{host: string, documentId: string, principalId: string}} options.authority
 * @param {?string} options.generation
 * @param {?Uint8Array} options.base - the accepted state captured at the episode's start
 * @param {number} [options.formatFloor]
 * @returns {Promise<Object>}
 */
export async function pageJournalContext({ authority, generation = null, base = null, formatFloor = 0, former = [] } = {}) {
  const bytes = bytesOf(base) ?? new Uint8Array(0);
  const token = typeof generation === "string" && generation ? generation : await digestHex(bytes);
  return { authority, lineage: await lineageOf(token, bytes), formatFloor, ...(former.length && { former }) };
}

/**
 * The authority this page journals under, or null when it cannot be pinned.
 *
 * A host with no accounts names the principal itself, in `blockeditorState.principal`. A
 * host that names people names the account too, and an answer without one is not a
 * principal: replay waits for the next boot rather than filing work under a guess. A
 * host with no people support gives its document to whoever holds it, so the document's
 * own host identity is the principal there.
 *
 * `scope` records how the document was named. A host that gives the document an identity
 * of its own is `"host"`; a host that gives it none, a local file among them, is `"path"`,
 * and then the exact pathname is the whole of what this page's identity is.
 *
 * @param {Object} [options]
 * @param {?Object} [options.meta] - the host's discovery answer
 * @param {?Location} [options.location]
 * @param {?Element} [options.root]
 * @returns {?{host: string, documentId: string, principalId: string, scope: "host"|"path"}}
 */
export function pageAuthority({ meta = null, location: where = globalThis.location, root = globalThis.document?.documentElement } = {}) {
  const host = where?.origin ?? "";
  if (!host) return null;
  const hostIdentity = hostIdentityOf(root);
  const scope = hostIdentity ? "host" : "path";
  const documentId = hostIdentity?.identity ?? pathIdentityOf(where?.pathname ?? "/").identity;
  if (!documentId) return null;
  const named = meta?.document?.blockeditorState?.principal;
  const principalId = typeof named === "string" && named ? named : accountOf(meta, documentId);
  if (!principalId) return null;
  return { host, documentId, principalId, scope };
}

// The principal a page journaled under before its host named one.
function accountOf(meta, documentId) {
  const people = meta?.document?.people;
  return people && typeof people === "object" ? people.me?.id ?? null : documentId;
}

/**
 * The principals this page journaled under before its host named one, so their journals
 * stay this page's after an update.
 *
 * @param {Object} options
 * @param {?Object} options.meta - the host's discovery answer
 * @param {{documentId: string, principalId: string}} options.authority - from pageAuthority
 * @returns {Array<string>}
 */
export function formerPrincipals({ meta = null, authority } = {}) {
  if (!authority) return [];
  const earlier = accountOf(meta, authority.documentId);
  return earlier && earlier !== authority.principalId ? [earlier] : [];
}

const journalKey = (id) => (typeof id === "string" ? id : JSON.stringify(id));

// Is `next` a later accepted state than `base`? A state vector only grows, so one that
// is behind the base anywhere is an older save that finished late.
function newer(next, base) {
  if (!base.length) return true;
  const ahead = Y.decodeStateVector(Y.encodeStateVectorFromUpdateV2(base));
  const behind = Y.decodeStateVector(Y.encodeStateVectorFromUpdateV2(next));
  for (const [client, clock] of ahead) if ((behind.get(client) ?? 0) < clock) return false;
  return true;
}

// The part of a capsule the new base does not already hold: work a compaction merged in
// before the save that covered it reads as nothing once that save is the base.
function unsaved(base, part) {
  const bytes = bytesOf(part);
  if (!bytes || !bytes.length) return new Uint8Array(0);
  return containsUpdate(base, bytes) ? new Uint8Array(0) : bytes;
}

/**
 * The accepted page state an episode starts from, as the bytes its capsule keeps.
 *
 * @param {Object} state - a version 1 page value
 * @returns {Uint8Array}
 */
export const journalBase = (state) => canonicalPageBytes(state);

/**
 * The page channel of one recovery service, registered once per page load.
 *
 * A channel is registered at its own version and nothing calls it until a page can
 * actually journal: a reader and a page without a pinned identity register nothing.
 *
 * @param {Object} service - `clay.recovery`
 * @returns {Object} the channel api
 */
// Kept on the page, not in this module: a copy of this module a code swap runs
// (lib/runtime-swap.js) journals on the channel the first copy registered.
const channels = (globalThis[Symbol.for("clay.blockeditor.recoveryChannels")] ??= new WeakMap());
export function pageChannel(service) {
  if (!service) return null;
  const existing = channels.get(service);
  if (existing) return existing;
  const channel = service.register({
    channel: PAGE_CHANNEL,
    version: PAGE_CHANNEL_VERSION,
    validateCheckpoint: validatePageCheckpoint,
    merge: mergePageUpdates,
  });
  channels.set(service, channel);
  return channel;
}

/**
 * One session's journal in the shared recovery store.
 *
 * Every local update is handed over as it happens: the bytes and the id are fixed
 * synchronously, so a buffer reused after the call cannot change what was written, and
 * the append resolves only once its transaction committed. Nothing here waits for the
 * room, the network or the editor. Compaction names only the records the store has
 * confirmed, because an append still in flight or refused has no revision to swap and
 * must keep exactly the bytes it was given.
 *
 * @param {Object} options
 * @param {Object} options.channel - the `page.yjs` channel api
 * @param {string} options.key - the document this episode belongs to
 * @param {Function|Object} options.context - (base) => Promise<context>, or the context
 * @param {?Uint8Array} [options.base] - the accepted state the episode started from
 * @returns {Object}
 */
const MAX_HELD = 64;

export function createPageJournal({ channel, key, context, base = null, onChange = () => {} }) {
  const records = new Map();
  const waiting = [];
  const awaiting = [];
  const inflight = new Set();
  let bytesOfBase = bytesOf(base) ?? new Uint8Array(0);
  let resolved = null;
  let failure = null;
  let batches = 0;
  let batchBytes = 0;
  let episode = false;
  let carryBase = true;
  let holding = false;
  let rebasing = Promise.resolve(null);
  let compacting = null;
  let closed = false;
  let carried = [];

  const journal = {
    channel,
    key,
    onChange,
    // The context of the base the journal holds now: an accepted save moves it.
    context: () => ready.then(() => resolved),
    local: (bytes) => send(bytes, "local"),
    // A peer's updates on their own are not this tab's work to keep, and a page that has
    // journaled nothing owns nothing: until this tab types they wait in memory, and they
    // join its first batch, because that typing can be built on them.
    dependency: (bytes) => { if (episode) send(bytes, "dependency"); else hold(bytes); },
    // Work this session replayed from another one waits the same way.
    carry: (bytes) => hold(bytes),
    records: () => [...records.values()],
    names,
    // The next record this journal commits, or null when the store refuses one or the
    // session closes.
    next: () => new Promise((resolve) => { awaiting.push(resolve); }),
    // Does the work this journal holds carry exactly this block's text? The episode's own
    // base is here, so the answer needs no store and no page.
    covers: (blockId, text) => {
      const owned = [...records.values()].map((record) => record.update).filter((update) => update && update.byteLength);
      const capsule = {
        kind: "binary",
        version: 1,
        id: "journal",
        revision: 0,
        payload: {
          base: bytesOfBase,
          dependencies: new Uint8Array(0),
          owned: owned.length ? Y.mergeUpdatesV2(owned) : new Uint8Array(0),
        },
      };
      return coversText([capsule], blockId, text);
    },
    pending: () => inflight.size + (holding ? waiting.length : 0) + (failure ? 1 : 0),
    get failure() { return failure; },
    retire,
    rebase,
    compact,
    // An acknowledgement is metadata: it says a room holds the bytes and retires nothing.
    acknowledged: () => {
      if (closed || !resolved || !records.size || typeof channel.markAcknowledged !== "function") return Promise.resolve(null);
      return Promise.resolve(channel.markAcknowledged({ records: names(), authority: resolved.authority })).catch(() => null);
    },
    close: () => {
      closed = true;
      waiting.length = 0;
      settle(null);
    },
    get closed() { return closed; },
  };

  const ready = Promise.resolve()
    .then(() => (typeof context === "function" ? context(bytesOfBase) : context))
    .catch(() => null)
    .then((value) => {
      resolved = value && value.authority ? value : null;
      if (!resolved) {
        closed = true;
        failure = "unavailable";
        waiting.length = 0;
        journal.onChange();
        return null;
      }
      for (const run of waiting.splice(0)) run(resolved);
      return resolved;
    });

  function settle(value) {
    for (const resolve of awaiting.splice(0)) resolve(value);
  }

  function retire(list) {
    for (const item of list || []) {
      const key = journalKey(item?.id);
      const record = records.get(key);
      if (!record) continue;
      records.delete(key);
      batches = Math.max(0, batches - 1);
      batchBytes = Math.max(0, batchBytes - (record.update?.byteLength ?? 0));
    }
  }

  // An accepted save is the base the next replay starts from: the page reopens on it,
  // and the batches it retired are no longer there to build on. Rebases run one at a
  // time, appends wait for them, and a save older than the base already held is ignored.
  function rebase(state) {
    rebasing = rebasing.then(() => moveBase(bytesOf(state))).catch(() => null);
    return rebasing;
  }

  async function moveBase(next) {
    if (closed || !resolved || !next || !next.length || !newer(next, bytesOfBase)) return null;
    holding = true;
    try {
      while (inflight.size && !closed) await journal.next();
      if (closed) return null;
      const moved = typeof context === "function" ? await context(next) : context;
      if (!moved || !moved.authority) return null;
      if (episode) {
        const answer = typeof channel.rebase === "function"
          ? await channel.rebase({
              key,
              context: moved,
              rebuild: (payload) => ({
                base: next,
                dependencies: unsaved(next, payload.dependencies),
                owned: unsaved(next, payload.owned),
              }),
            })
          : null;
        // A writer whose capsule never reached the store starts its next one on this base.
        if (answer?.code === "missing") carryBase = true;
        else if (!answer?.ok) return null;
      }
      carried = carried.filter((bytes) => !containsUpdate(next, bytes));
      bytesOfBase = next;
      resolved = moved;
      for (const record of records.values()) record.context = moved;
      return moved;
    } finally {
      holding = false;
      if (resolved) for (const run of waiting.splice(0)) run(resolved);
    }
  }

  function names() {
    return [...records.values()].map(({ id, revision }) => ({ id, revision }));
  }

  function hold(bytes) {
    if (closed || !bytes?.byteLength) return;
    carried.push(bytes.slice());
    if (carried.length > MAX_HELD) carried = [merge(carried)];
  }

  function compact() {
    if (compacting || closed || !records.size || typeof channel.compact !== "function") return compacting;
    const named = names();
    compacting = Promise.resolve()
      .then(() => channel.compact({ records: named }))
      .then((receipt) => {
        if (!receipt?.ok) return receipt;
        retire(receipt.retired);
        return receipt;
      })
      .catch(() => null)
      .then((receipt) => {
        compacting = null;
        journal.onChange();
        return receipt;
      });
    return compacting;
  }

  function write(context, bytes, origin, first) {
    let answer;
    try {
      answer = channel.append({ key, context, update: bytes, origin, base: first ? bytesOfBase : null });
    } catch (_) {
      failure = "error";
      settle(null);
      journal.onChange();
      return;
    }
    const token = {};
    inflight.add(token);
    Promise.resolve(answer).then(
      (receipt) => {
        inflight.delete(token);
        if (!receipt || receipt.ok !== true) {
          failure = receipt?.code ?? "error";
          settle(null);
          journal.onChange();
          return;
        }
        failure = null;
        if (!receipt.skipped) {
          records.set(journalKey(receipt.id), { id: receipt.id, revision: receipt.revision, update: bytes, context });
          batches += 1;
          batchBytes += bytes.byteLength;
        }
        journal.onChange();
        settle({ id: receipt.id, revision: receipt.revision });
        if (batches >= COMPACT_BATCHES || batchBytes >= COMPACT_BYTES) compact();
      },
      () => {
        inflight.delete(token);
        failure = "error";
        settle(null);
        journal.onChange();
      },
    );
  }

  function dispatch(context, bytes, origin) {
    const first = carryBase;
    carryBase = false;
    write(context, bytes, origin, first);
  }

  function send(bytes, origin) {
    if (closed || !bytes || !bytes.byteLength || typeof channel.append !== "function") return;
    if (!episode && carried.length) enqueue(merge(carried.splice(0)), "dependency");
    episode = true;
    enqueue(bytes, origin);
  }

  function enqueue(bytes, origin) {
    if (resolved && !holding) dispatch(resolved, bytes, origin);
    else waiting.push((context) => dispatch(context, bytes, origin));
  }

  return journal;
}

/**
 * This session's journal, opened from the host's own answer, or null.
 *
 * A host that cannot name who is writing, or a tab with no recovery service, journals
 * nothing: a page that cannot pin its identity never replays across sessions.
 *
 * @param {Object} options
 * @param {?Object} options.meta - the host's discovery answer
 * @param {Object} options.service - `clay.recovery`
 * @param {?Uint8Array} options.base - the accepted state captured before input
 * @param {Function} [options.onChange]
 * @returns {?Object}
 */
export function openPageJournal({ meta = null, service = null, base = null, onChange = () => {}, location, root } = {}) {
  const authority = pageAuthority({ meta, location, root });
  if (!authority) return null;
  const channel = pageChannel(service);
  if (!channel) return null;
  const generation = meta?.document?.blockeditorState?.generation ?? null;
  const formatFloor = Array.isArray(meta?.extensions) && meta.extensions.includes("blockeditor-format-v1") ? 1 : 0;
  const former = formerPrincipals({ meta, authority });
  return createPageJournal({
    channel,
    key: [authority.host, authority.documentId].join(":"),
    context: (accepted) => pageJournalContext({ authority, generation, base: accepted, formatFloor, former }),
    base,
    onChange,
  });
}

/**
 * Where this tab's typing lives, and the wait that lets an exit leave edit.
 *
 * The answer is only ever as strong as the evidence behind it: a write whose transaction
 * has not committed is Pending, committed records are Stored, a room's confirmation makes
 * them Shared, and only a checkpoint that covers them makes the page Saved. The same
 * handle is the exit's barrier for the journal: every append already handed over commits,
 * and the store's own writes are down, before it answers. A journal that cannot write at
 * all holds nothing and says so once, as Unavailable, so a person is never stranded in
 * edit by a device that has stopped taking bytes.
 *
 * @param {Object} options
 * @param {Object} options.journal - this session's page journal
 * @param {?Object} [options.store] - the live page store, for its confirmations
 * @param {Function} [options.reduce] - the precedence reducer, (facts) => state or null
 * @param {Function} [options.onState] - (state) for every state the facts change to
 * @param {Function} [options.onUnavailable] - (code) when the journal cannot write
 * @returns {{checkpoint: Function, state: Function, dispose: Function}}
 */
export function watchJournal({ journal, store = null, reduce = () => null, onState = () => {}, onUnavailable = () => {} } = {}) {
  if (!journal) return { checkpoint() {}, state: () => null, dispose() {} };
  const seen = { acknowledged: false, checkpointed: false };
  let last = null;
  const state = () => {
    const failure = journal.failure ?? null;
    const records = journal.records().length;
    return reduce({
      unavailable: Boolean(failure),
      pending: failure ? 0 : journal.pending(),
      journaled: seen.acknowledged ? 0 : records,
      acknowledged: seen.acknowledged ? records : 0,
      checkpointed: seen.checkpointed && !records,
    });
  };
  const publish = () => {
    const next = state();
    if (!next || next === last) return last;
    last = next;
    if (next === "unavailable") onUnavailable(journal.failure);
    else onState(next);
    return next;
  };
  // The binding owns this callback and hears every append and refusal through it.
  const inner = journal.onChange;
  journal.onChange = () => { inner?.(); publish(); };
  // Work handed over now is work no room has seen and no checkpoint covers.
  const offLocal = store?.onLocal?.(() => {
    seen.acknowledged = false;
    seen.checkpointed = false;
    publish();
  });
  const offConfirm = store?.onConfirm?.(() => {
    seen.acknowledged = true;
    publish();
  });
  const blocked = () => Boolean(journal.failure);
  const source = registerUnsavedState({
    id: "page:journal",
    isPending: () => !blocked() && journal.pending() > 0,
    flush: async () => {
      if (blocked()) return { ok: true };
      while (!blocked() && journal.pending() > 0) {
        if (!(await journal.next())) break;
      }
      await Promise.resolve(journal.channel?.flush?.()).catch(() => null);
      return { ok: blocked() || journal.pending() === 0 };
    },
  });
  publish();
  return {
    checkpoint() {
      seen.checkpointed = true;
      publish();
    },
    state,
    dispose() {
      journal.onChange = inner;
      offLocal?.();
      offConfirm?.();
      source.dispose();
    },
  };
}

/** The label of an automatic version that keeps typing (placeholder copy, final wording in M8). */
export function unsavedTypingLabel(at = Date.now()) {
  const time = new Date(at);
  const pad = (n) => String(n).padStart(2, "0");
  return `Unsaved typing from ${pad(time.getHours())}:${pad(time.getMinutes())}`;
}

// When the typing was last journaled: the newest record of the capsule.
const typedAt = (records) => Math.max(0, ...records.map((record) => (typeof record?.updated === "number" ? record.updated : typeof record?.created === "number" ? record.created : 0))) || Date.now();

/**
 * The key a version of one capsule revision is kept under: a retry, or a second tab, gets
 * the version the first one made.
 *
 * @param {{capsule: Object}} entry
 * @returns {string}
 */
export const versionKey = (entry) => `${identityKey(entry.capsule.id)}:${entry.capsule.revision ?? 0}`;

// One tab acts on one record at a time. The lock is taken only when it is free, so a tab
// booting beside another leaves the work to the one that has it rather than waiting.
const RECORD_LOCK = "clay-recovery-record:";
function withRecord(key, run) {
  const locks = globalThis.navigator?.locks;
  if (typeof locks?.request !== "function") return run();
  return locks.request(`${RECORD_LOCK}${key}`, { ifAvailable: true }, (lock) => (lock ? run() : { ok: false, code: "busy" }));
}

// Ask the host to keep one version, and read its answer: only a receipt with a version
// name says the bytes are durable.
async function keptBy(keep, request) {
  try {
    const receipt = await keep(request);
    return receipt?.ok === true && typeof receipt.version === "string" && receipt.version ? receipt : { ok: false, code: receipt?.code ?? "unavailable" };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

/**
 * Keep one capsule's typing as a version of the page, then forget the capsule.
 *
 * The version is the page the capsule rebuilds, so the typing sits where it was typed. The
 * capsule and its batches leave the store only once the host answered with the version
 * that holds them; any other answer keeps them for the next boot.
 *
 * @param {Object} options
 * @param {Object} options.channel - the `page.yjs` channel api
 * @param {{capsule: Object, batches?: Array<Object>}} options.entry
 * @param {Function} options.keep - ({html, label, key}) => Promise<{ok, version}>
 * @param {Function} options.fileOf - (page value) => the HTML file that shows it
 * @returns {Promise<{ok: boolean, version?: string, code?: string}>}
 */
export function keepCapsule({ channel, entry, keep, fileOf }) {
  return withRecord(versionKey(entry), async () => {
    let html;
    try {
      html = fileOf(replayPageValue(entry));
    } catch {
      html = null;
    }
    if (typeof html !== "string" || !html) return { ok: false, code: "unreadable" };
    const receipt = await keptBy(keep, { html, label: unsavedTypingLabel(typedAt([entry.capsule, ...(entry.batches ?? [])])), key: versionKey(entry) });
    if (!receipt.ok) return receipt;
    await forgetCapsule(channel, entry);
    return { ok: true, version: receipt.version };
  });
}

// The page with one composed text in place: in the block it was typed in, or after the
// page's last block when that block is gone.
async function composedPage(value, blockId, text) {
  const { readYValue, writeYValue } = await import("./external.js");
  const read = await readYValue(value);
  if (typeof read.blocks[blockId]?.c === "string") {
    return (await writeYValue(value, { expectedRevision: read.revision, changes: [{ id: blockId, content: { c: text } }] })).value;
  }
  const kept = idsInOrder(read.blocks).map((id) => {
    const { pos: _pos, ...block } = read.blocks[id];
    return { id, ...block };
  });
  return (await writeYValue(value, { expectedRevision: read.revision, blocks: [...kept, { t: "paragraph", c: text }] })).value;
}

/**
 * Text composed in a crashed tab, kept as a version when the page does not show it.
 *
 * A shadow the page shows, in its own block or as a whole block, is dismissed. Any other
 * is kept as a version of the page with that text in place, and dismissed once the host
 * answered with the version.
 *
 * @param {Object} options
 * @param {?Object} options.shadow - from openImeShadow
 * @param {Object} options.page - the page value after the replay
 * @param {?Function} options.keep
 * @param {?Function} options.fileOf
 * @returns {Promise<Array<Object>>}
 */
export async function keepCompositions({ shadow = null, page, keep = null, fileOf = null } = {}) {
  if (!shadow) return [];
  let listed;
  try {
    listed = await shadow.list();
  } catch {
    return [];
  }
  const blocks = blocksOrEmptyValue(page);
  const out = [];
  for (const entry of imeEntries(listed?.ok ? listed.records : [])) {
    const own = blockText(blocks[entry.blockId]);
    const shown = own.includes(entry.text) || Object.values(blocks).some((block) => blockText(block) === entry.text);
    if (!shown && (!keep || !fileOf)) continue;
    const key = `${identityKey(entry.id)}:${entry.revision}`;
    out.push(await withRecord(key, async () => {
      let receipt = { ok: true, version: null };
      if (!shown) {
        let html;
        try {
          html = fileOf(await composedPage(page, entry.blockId, entry.text));
        } catch {
          html = null;
        }
        if (typeof html !== "string" || !html) return { ok: false, code: "unreadable" };
        receipt = await keptBy(keep, { html, label: unsavedTypingLabel(entry.created ?? Date.now()), key });
        if (!receipt.ok) return receipt;
      }
      try {
        await shadow.channel.dismiss(entry.id, { revision: entry.revision });
      } catch {}
      return receipt;
    }));
  }
  return out;
}

const blocksOrEmptyValue = (value) => {
  try {
    return blocksFromYValue(value) ?? {};
  } catch {
    return {};
  }
};

/**
 * Replay this page's journal once, after the authority snapshot is adopted.
 *
 * Admitted typing merges into `into`, and capsules that hold nothing the page lacks
 * leave the store. Leftovers come back for `keepLeftovers`, which needs the host and so
 * runs after input is open.
 *
 * @param {{journal: Object, state: Object, into: Object}} options
 * @returns {Promise<{replayed: Array, dropped: Array, leftover: Array, kept: Array, pending: Array}>}
 */
export async function replayInto({ journal, state, into } = {}) {
  const none = { replayed: [], dropped: [], leftover: [], kept: [], pending: [] };
  if (!journal) return none;
  const context = await journal.context();
  if (!context || journal.closed) return none;
  const listed = await journal.channel.list();
  // A journal its binding closed meanwhile no longer speaks for `into`: a code swap may have
  // handed that document to another copy.
  if (!listed?.ok || journal.closed) return none;
  // This tab's own records are its live journal, not leftovers: replaying them would forget a
  // capsule the journal goes on appending to.
  const own = journal.channel.writerId;
  const records = own ? listed.records.filter((record) => record.writerId !== own) : listed.records;
  const outcome = replayJournals({ records, current: { context, state }, into });
  for (const entry of outcome.dropped) await forgetCapsule(journal.channel, entry);
  // Typing this session makes next to the replayed text is built on it.
  if (outcome.applied?.length) journal.carry?.(outcome.applied);
  return outcome;
}

/**
 * Keep leftover typing as versions of the page, with nothing on screen.
 *
 * Each leftover capsule, and each composition the page does not show, becomes one
 * version, and leaves this device only once the host answered with it. With no `keep`,
 * nothing is kept or deleted: the journal is the only copy, and stays.
 *
 * @param {Object} options
 * @param {Object} options.channel - the `page.yjs` channel api
 * @param {Array<Object>} [options.leftover] - from replayInto
 * @param {?Function} [options.keep] - ({html, label, key}) => Promise<{ok, version}>
 * @param {?Function} [options.fileOf] - (page value) => the HTML file that shows it
 * @param {?Object} [options.shadow] - the composition shadow, from openImeShadow
 * @param {?Object} [options.into] - the Y.Doc the page is edited in
 * @returns {Promise<Array<{ok: boolean, version?: string, code?: string}>>}
 */
export async function keepLeftovers({ channel, leftover = [], keep = null, fileOf = null, shadow = null, into = null } = {}) {
  const versions = [];
  if (keep && fileOf) for (const entry of leftover) versions.push(await keepCapsule({ channel, entry, keep, fileOf }));
  if (into) versions.push(...(await keepCompositions({ shadow, page: yValueOf(into), keep, fileOf })));
  return versions;
}

/**
 * Forget the replayed capsules an accepted save now holds, and name the rest.
 *
 * A replayed capsule the page shows is the only copy of its typing until a save that holds
 * it is accepted: the state is the one the save's proof was made over. Leftovers never
 * come here: a save holds their items without showing them.
 *
 * @param {{channel: Object, entries?: Array<Object>, state: Object}} options
 * @returns {Promise<Array<Object>>} the capsules still waiting
 */
export async function settleRecovered({ channel, entries = [], state } = {}) {
  const waiting = [];
  for (const entry of entries) {
    if (alreadyHeld(entry, { state })) await forgetCapsule(channel, entry);
    else waiting.push(entry);
  }
  return waiting;
}

/**
 * Keep the visible text of a block while a composition is open in it, and let it go once
 * a journaled update carries that text.
 *
 * A composition is never forced into a transaction. Its block's text is staged as it
 * changes; composition end retires it when the journal holds the same text, now or with
 * the next record it commits.
 *
 * @param {{root: ?Element, shadow: ?Object, journal: ?Object}} options
 * @returns {Function} detach
 */
export function watchComposition({ root = null, shadow = null, journal = null } = {}) {
  if (!root || !shadow) return () => {};
  const composing = new Map();
  const blockOf = (event) => {
    const element = event?.target?.closest?.("[data-id]") ?? null;
    return { blockId: element?.getAttribute?.("data-id") ?? null, text: element?.textContent ?? "" };
  };
  const settle = async (blockId, text) => {
    for (let tries = 0; tries < 2; tries++) {
      const covered = journal?.covers ? journal.covers(blockId, text) : false;
      const receipt = await shadow.clear({ blockId, text, covered }).catch(() => null);
      if (receipt?.ok || tries || !journal?.next || !(await journal.next())) return;
    }
  };
  const onCompose = (event) => {
    const found = blockOf(event);
    if (!found.blockId) return;
    composing.set(found.blockId, found.text);
    shadow.keep(found);
  };
  const onComposed = (event) => {
    const found = blockOf(event);
    if (!found.blockId) return;
    const kept = composing.get(found.blockId);
    composing.delete(found.blockId);
    settle(found.blockId, found.text || kept || "");
  };
  root.addEventListener("compositionstart", onCompose);
  root.addEventListener("compositionupdate", onCompose);
  root.addEventListener("compositionend", onComposed);
  return () => {
    root.removeEventListener("compositionstart", onCompose);
    root.removeEventListener("compositionupdate", onCompose);
    root.removeEventListener("compositionend", onComposed);
  };
}

const posOf = (block) => (typeof block?.pos === "string" ? block.pos : "");
const idsInOrder = (blocks) =>
  Object.keys(blocks).sort((a, b) => {
    const left = posOf(blocks[a]);
    const right = posOf(blocks[b]);
    if (left !== right) return left < right ? -1 : 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });

// The text of one block, cells included.
function blockText(block) {
  if (typeof block?.c === "string") return block.c;
  if (!block?.rows) return "";
  const parts = [];
  for (const row of Object.values(block.rows)) {
    for (const cell of Object.values(row?.cells ?? {})) {
      const text = typeof cell === "string" ? cell : typeof cell?.c === "string" ? cell.c : "";
      if (text) parts.push(text);
    }
  }
  return parts.join(" ");
}

/**
 * The page a set of records reconstructs, block by block.
 *
 * Records arrive in the store's shape — capsules with their batches — or as the updates
 * a live journal holds, and both read back as one page: they share a lineage, and Yjs
 * merges them by operation identity.
 *
 * @param {Array<Object>} [records]
 * @returns {?Object} the block model, by block id, or null when it cannot be decoded
 */
function pageOf(records = []) {
  const doc = new Y.Doc();
  try {
    for (const entry of capsulesOf(records)) {
      let parts;
      try {
        parts = accumulateCapsule(entry);
      } catch (_) {
        continue;
      }
      for (const bytes of [parts.base, parts.dependencies, parts.owned]) if (bytes.length) Y.applyUpdateV2(doc, bytes, NET);
    }
    for (const record of records || []) {
      const update = bytesOf(record?.update);
      if (update && update.length) Y.applyUpdateV2(doc, update, NET);
    }
    return blocksFromYValue({ v: 1, g: 0, y: { seed: toBase64(Y.encodeStateAsUpdateV2(doc)) } });
  } catch (_) {
    return null;
  } finally {
    doc.destroy();
  }
}

/**
 * Whether a capsule's own blocks reconstruct to exactly this text.
 *
 * Composition end asks this before retiring a shadow: an update the journal holds is a
 * transaction, and only a transaction carrying the same visible text means the typing
 * reached the document.
 *
 * @param {Array<Object>} records - the journal's records
 * @param {?string} blockId
 * @param {string} text
 * @returns {boolean}
 */
export function coversText(records = [], blockId = null, text = "") {
  const id = blockId == null ? "" : String(blockId);
  const want = typeof text === "string" ? text : "";
  if (!id || !want) return false;
  const blocks = pageOf(records);
  return Boolean(blocks && blocks[id] && blockText(blocks[id]) === want);
}

/** The channel a composition's visible text is kept on while it is not a transaction. */
export const IME_CHANNEL = "page.ime";
export const IME_VERSION = 1;

const IME_PREFIX = "composing:";

const imeChannels = (globalThis[Symbol.for("clay.blockeditor.imeChannels")] ??= new WeakMap());

/**
 * The composition-shadow channel of one recovery service.
 *
 * @param {Object} service - `clay.recovery`
 * @returns {?Object} the channel api
 */
export function pageImeChannel(service) {
  if (!service) return null;
  const existing = imeChannels.get(service);
  if (existing) return existing;
  const channel = service.register({ channel: IME_CHANNEL, version: IME_VERSION });
  imeChannels.set(service, channel);
  return channel;
}

/**
 * The shadow one composing block's visible text is kept under.
 *
 * Composition is never forced into a transaction: while it is active the block's text is
 * staged on a text channel, so a crash offers it as text. Composition end retires the
 * shadow only when a journaled update carries the same text — `covered`, or answered
 * from the records given — and anything else is kept and offered, because that typing
 * never reached the document.
 *
 * @param {{channel: ?Object, key: string}} options
 * @returns {?Object}
 */
export function openImeShadow({ channel = null, key = "" } = {}) {
  if (!channel) return null;

  async function drop(blockId) {
    let listed;
    try {
      listed = await channel.list();
    } catch (_) {
      return 0;
    }
    if (!listed?.ok) return 0;
    let retired = 0;
    for (const record of listed.records) {
      if (record?.payload?.blockId !== blockId) continue;
      try {
        const receipt = await channel.dismiss(record.id, { revision: record.revision });
        if (receipt?.ok) retired += 1;
      } catch (_) {}
    }
    return retired;
  }

  return {
    key,
    channel,
    keep({ blockId = null, text = "" } = {}) {
      const id = blockId == null ? "" : String(blockId);
      const value = typeof text === "string" ? text : "";
      if (!id || !value) return null;
      return channel.stage({ key: `${IME_PREFIX}${id}`, kind: "text", payload: { blockId: id, text: value } });
    },
    async clear({ blockId = null, text = "", covered = null, records = [] } = {}) {
      const id = blockId == null ? "" : String(blockId);
      if (!id) return { ok: false, code: "invalid" };
      const carried = typeof covered === "boolean" ? covered : coversText(records, id, text);
      if (!carried) return { ok: false, code: "not-covered" };
      const retired = await drop(id);
      return retired ? { ok: true, retired } : { ok: false, code: "not-covered" };
    },
    async list() {
      return channel.list();
    },
    dispose() {
      return channel.flush();
    },
  };
}

/**
 * The composition shadows a page's store holds, as text.
 *
 * @param {Array<Object>} [records] - the composition channel's records
 * @returns {Array<{id: *, revision: number, blockId: string, text: string}>}
 */
export function imeEntries(records = []) {
  const out = [];
  for (const record of records || []) {
    if (!record || record.supported === false) continue;
    const payload = record.payload;
    if (!payload || typeof payload.text !== "string" || !payload.text) continue;
    if (typeof payload.blockId !== "string" || !payload.blockId) continue;
    out.push({ id: record.id, revision: record.revision, blockId: payload.blockId, text: payload.text, created: record.created });
  }
  return out;
}
