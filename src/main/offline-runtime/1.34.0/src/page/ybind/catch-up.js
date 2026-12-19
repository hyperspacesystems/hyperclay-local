import * as Y from "../../vendor/yjs.vendor.js";
import { canon, hash64, parseModel, project } from "../projection.js";
import { blockFromItem, readBack } from "../adopt.js";
import { mergePageModels } from "../merge.js";
import { blocksFromYValue } from "./decode.js";
import { countOps, createPageDoc } from "./layout.js";
import { docFromValue, enc, OUTSIDE_CLIENTS, YDecodeError } from "./provider.js";
import { canonicalPageBytes } from "./recovery-proof.js";
import { keyUpdates, validateBlocks, writeBlocks } from "./external.js";

const body = ({ id: _id, parent, ...rest }) => canon({ ...rest, parent: parent ?? null });
const sameItems = (a, b) => a.length === b.length && a.every((item, i) => item.id === b[i].id && body(item) === body(b[i]));

function keepIdsInPlace(article, base, opts) {
  const count = new Map();
  for (const el of article.querySelectorAll("[data-id]")) count.set(el.getAttribute("data-id"), (count.get(el.getAttribute("data-id")) ?? 0) + 1);
  const ids = new Set(base.map((item) => item.id));
  const copied = new Set([...count].filter(([id, n]) => n > 1 && ids.has(id)).map(([id]) => id));
  if (!copied.size) return article;
  const single = (id) => count.get(id) === 1 && ids.has(id);
  const was = new Map();
  let rank = 0;
  for (const item of base) {
    was.set(item.id, rank);
    if (single(item.id)) rank++;
  }
  const copy = article.cloneNode(true);
  const at = new Map();
  rank = 0;
  for (const el of copy.querySelectorAll("[data-id]")) {
    const id = el.getAttribute("data-id");
    if (copied.has(id)) at.set(id, [...(at.get(id) ?? []), { el, rank }]);
    if (single(id)) rank++;
  }
  const stored = new Map(base.map((item) => [item.id, item]));
  // A copy right beside its original ties on place; the one whose content is the stored block's keeps the id.
  const isStored = (id, index) => {
    const probe = copy.cloneNode(true);
    [...probe.querySelectorAll("[data-id]")].filter((el) => el.getAttribute("data-id") === id).forEach((el, j) => { if (j !== index) el.removeAttribute("data-id"); });
    const item = parseModel(probe, opts).find((candidate) => candidate.id === id);
    return Boolean(item) && body(item) === body(stored.get(id));
  };
  for (const [id, found] of at) {
    const distance = (entry) => Math.abs(entry.rank - was.get(id));
    const best = Math.min(...found.map(distance));
    const tied = found.map((entry, index) => ({ entry, index })).filter(({ entry }) => distance(entry) === best);
    const keep = (tied.length > 1 && tied.find(({ index }) => isStored(id, index)) || tied[0]).entry;
    for (const entry of found) if (entry !== keep) entry.el.removeAttribute("data-id");
  }
  return copy;
}

// Ids the file states once, for blocks (data-id) and for table and board parts (data-col).
function givenIds(article) {
  const count = new Map();
  for (const el of article.querySelectorAll("[data-id], [data-col]")) {
    for (const name of ["data-id", "data-col"]) {
      const id = el.getAttribute(name);
      if (id) count.set(`${name}|${id}`, (count.get(`${name}|${id}`) ?? 0) + 1);
    }
  }
  return new Set([...count].filter(([, n]) => n === 1).map(([key]) => key.slice(key.indexOf("|") + 1)));
}

// A part the file gives no id gets the id of the stored part it matches: first by content,
// in order, then by place. The same file read twice then gives the same parts.
function claimIds(parts, previous, given, same) {
  const free = previous.filter((part) => !given.has(part.id));
  const used = new Set();
  const renamed = new Map();
  const claimed = new Set();
  const take = (part, k) => {
    used.add(free[k].id);
    renamed.set(part.id, free[k].id);
    const next = { ...part, id: free[k].id };
    claimed.add(next);
    return next;
  };
  let from = 0;
  const first = parts.map((part) => {
    if (given.has(part.id)) return part;
    for (let k = from; k < free.length; k++) {
      if (used.has(free[k].id) || !same(part, free[k])) continue;
      from = k + 1;
      return take(part, k);
    }
    return part;
  });
  const out = first.map((part, i) => {
    if (given.has(part.id) || renamed.has(part.id) || used.has(part.id)) return part;
    const k = free.findIndex((candidate) => candidate.id === previous[i]?.id);
    return k >= 0 && !used.has(free[k].id) ? take(part, k) : part;
  });
  // A copy that kept a stated-twice id its original then claimed by content gets its own id.
  const fixed = out.map((part, i) => (!claimed.has(part) && !given.has(part.id) && used.has(part.id) ? { ...part, id: `${part.id}-${hash64(canon(part) + "|" + i).slice(0, 8)}` } : part));
  return { out: fixed, renamed };
}

function keepPartIds(target, base, given) {
  const was = new Map(base.map((item) => [item.id, item]));
  return target.map((item) => {
    const old = was.get(item.id);
    if (!old || old.t !== item.t) return item;
    if (item.t === "table") {
      const cols = claimIds(item.cols, old.cols, given, (a, b) => (a.name ?? "") === (b.name ?? ""));
      const key = (id) => cols.renamed.get(id) ?? id;
      const rows = item.rows.map((row) => ({ ...row, cells: Object.fromEntries(Object.entries(row.cells).map(([col, cell]) => [key(col), cell])) }));
      return { ...item, cols: cols.out, rows: claimIds(rows, old.rows, given, (a, b) => canon(a.cells) === canon(b.cells)).out };
    }
    if (item.t === "board") {
      const columns = claimIds(item.columns, old.columns, given, (a, b) => a.name === b.name);
      const cards = item.cards.map((card) => ({ ...card, col: columns.renamed.get(card.col) ?? card.col }));
      return { ...item, columns: columns.out, cards: claimIds(cards, old.cards, given, (a, b) => a.title === b.title && a.col === b.col).out };
    }
    return item;
  });
}

export function outsideClient(history, writer = "") {
  return (OUTSIDE_CLIENTS | parseInt(hash64(`blockeditor-outside:v1:${history}:${writer}`).slice(0, 6), 16)) >>> 0;
}

export function catchUpPage(value, article, { doc, merge3, mergeJson, clientID }) {
  if (!Number.isInteger(clientID) || clientID < 2) throw new YDecodeError("invalid-client", "A catch-up needs the outside writer's client id");
  const current = blocksFromYValue(value);
  if (!Object.keys(current).length) throw new YDecodeError("empty-state", "A catch-up needs a seeded page state");
  const seed = `${article.getAttribute("data-rev") ?? ""}|${hash64(enc(canonicalPageBytes(value)))}`;
  const base = readBack(current, doc, seed);
  const known = new Map(base.map((item) => [item.id, item]));
  const placed = keepIdsInPlace(article, base, { seed, known });
  const given = givenIds(placed);
  let target = keepPartIds(mergePageModels(base, base, parseModel(placed, { seed, known }), { doc, merge3, mergeJson, keepIds: given }).items, base, given);
  if (!target.length) {
    const empty = project({ [`b-a${hash64(`empty|${article.getAttribute("data-rev") ?? ""}`).slice(0, 12)}`]: { t: "paragraph", pos: "1", c: "" } });
    target = base.length === 1 && body(base[0]) === body(empty[0]) ? base : empty;
  }
  if (sameItems(base, target)) return { value, update: null, updates: {}, rung: null, items: target };
  const was = new Map(base.map((item) => [item.id, item]));
  const nested = new Set();
  for (const item of [...base, ...target]) if (item.parent) { nested.add(item.id); nested.add(item.parent); }
  const entries = target.map((item) => {
    const before = was.get(item.id);
    const { pos: _pos, ...block } = before && body(before) === body(item) ? current[item.id] : blockFromItem(item, current[item.id] ?? null);
    return { id: item.id, ...block };
  });
  const rungs = [() => false, (id) => nested.has(id), () => true];
  let last = null;
  for (let rung = 0; rung < rungs.length; rung++) {
    const kept = Object.fromEntries(Object.entries(current).filter(([id]) => !rungs[rung](id)));
    const ydoc = docFromValue(value, { strict: true });
    ydoc.clientID = clientID;
    const pending = [];
    const onUpdate = (bytes) => pending.push(bytes);
    ydoc.on("updateV2", onUpdate);
    try {
      writeBlocks(countOps(createPageDoc(ydoc)), validateBlocks(JSON.parse(JSON.stringify(entries)), kept, { adoptIds: true }));
      if (!pending.length) throw new YDecodeError("cannot-land", "The write changed nothing");
      const update = pending.length === 1 ? pending[0] : Y.mergeUpdatesV2(pending);
      const { value: next, updates } = keyUpdates(value, [update], `o${clientID.toString(36)}-`);
      if (!sameItems(readBack(blocksFromYValue(next), doc, seed), target)) throw new YDecodeError("cannot-land", `The write on rung ${rung} does not show the article`);
      return { value: next, update, updates, rung, items: target };
    } catch (error) {
      if (!(error instanceof YDecodeError)) throw error;
      last = error;
    } finally {
      ydoc.off("updateV2", onUpdate);
      ydoc.destroy();
    }
  }
  throw new YDecodeError("cannot-land", last.message);
}
