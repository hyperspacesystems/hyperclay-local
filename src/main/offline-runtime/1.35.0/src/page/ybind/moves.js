import * as Y from "../../vendor/yjs.vendor.js";
import { LOCAL, REMOTE_META, idKey, mintOp, deleteFlow, keptWith } from "./layout.js";
import { state as pmState } from "../../vendor/prosemirror.vendor.js";
import { walk } from "./walk.js";
import { docOf } from "./doc.js";
import { createProjectionMap } from "./projection-map.js";
import { beforeFence } from "./writer.js";
import { coversOriginal, unitIds } from "./origins.js";
import { COPY_ACTIVE, REMOVE, TEXT_DELETE, attrKey, copyActiveKey, parseGoneIntents, parsePhysicalKey, physicalKeyOf, recoveredRoot, removeKey, restoreKey, visibleOriginIndex } from "./recovery.js";

const refuse = (code) => ({ status: "refused", code });

const attrsKey = (attrs) => {
  if (!attrs) return "";
  const out = [];
  for (const key of Object.keys(attrs).sort()) out.push(`${key}=${JSON.stringify(attrs[key])}`);
  return out.join("\n");
};

const visibleBlocks = (pd, current, view) => {
  const doc = view ? view.state.doc : null;
  const settled = doc && doc.childCount === current.visible.length && current.visible.every((seg, index) => doc.child(index).attrs.id === seg.id);
  const source = settled ? doc : docOf(pd, current);
  const out = [];
  source.forEach((node) => {
    if (node.attrs.id === null || node.attrs.id === undefined) return;
    out.push({ id: node.attrs.id, parent: node.attrs.parent ?? null, t: node.type.name });
  });
  return out;
};

const ancestors = (byId, id) => {
  const out = [];
  let cur = byId.get(id)?.parent ?? null;
  let guard = 0;
  while (cur !== null && cur !== undefined && guard++ <= byId.size) {
    out.push(cur);
    cur = byId.get(cur)?.parent ?? null;
  }
  return out;
};

const isAncestor = (byId, ancestor, id) => ancestors(byId, id).includes(ancestor);
const inSubtree = (byId, id, root) => id === root || isAncestor(byId, root, id);

const setAttr = (pd, seg, id, field, value) => {
  if (seg?.recovered) {
    const key = attrKey(seg.sourceKey, field);
    if ((pd.gone.has(key) ? pd.gone.get(key) : seg.fields?.[field] ?? null) !== value) pd.gone.set(key, value);
    return;
  }
  let map = pd.attrs.get(id);
  if (!map) { map = new Y.Map(); pd.attrs.set(id, map); }
  if (map.get(field) !== value) map.set(field, value);
};

const setParent = (pd, seg, id, parent) => setAttr(pd, seg, id, "parent", parent);

const MAX_INDENT = 8;
const ATTR_RULES = {
  indent: (value, block) => block.t === "list_item" && Number.isInteger(value) && value >= 0 && value <= MAX_INDENT,
  open: (value, block) => block.t === "toggle" && typeof value === "boolean",
  parent: (value, block, byId) => value === null || (typeof value === "string" && byId.get(value)?.t === "toggle" && !inSubtree(byId, value, block.id)),
};

const attrChanges = (args, byId) => {
  if (args?.attrs === undefined) return [];
  if (!args.attrs || typeof args.attrs !== "object" || Array.isArray(args.attrs)) return null;
  const out = [];
  for (const [id, fields] of Object.entries(args.attrs)) {
    const block = byId.get(id);
    if (!block || !fields || typeof fields !== "object" || Array.isArray(fields)) return null;
    for (const [field, value] of Object.entries(fields)) {
      if (!ATTR_RULES[field] || !ATTR_RULES[field](value, block, byId)) return null;
      out.push({ id, field, value });
    }
  }
  return out;
};

const flowUnits = (pd, origins) => {
  const ids = unitIds(pd.flow, 0, pd.flow.length);
  const out = [];
  let at = 0;
  for (const part of pd.flow.toDelta()) {
    const attrs = part.attributes;
    if (typeof part.insert === "string") {
      for (let i = 0; i < part.insert.length; i++) out.push({ ch: part.insert[i], attrs, source: origins.resolve(ids[at++]) });
    } else out.push({ embed: part.insert, attrs, source: origins.resolve(ids[at++]) });
  }
  if (at !== ids.length) throw new Error(`The flow delta has ${at} units but the document has ${ids.length}`);
  return out;
};

const liveRemovals = (pd, current, selected) => {
  const observed = new Map();
  for (const seg of current.visible) if (selected.has(seg.id) && seg.brk) observed.set(physicalKeyOf(seg.brk), seg.id);
  for (const id of selected) for (const key of current.copies.get(id) ?? []) observed.set(key, id);
  const out = [];
  for (let it = pd.flow._start; it; it = it.right) {
    if (it.deleted || !(it.content instanceof Y.ContentEmbed)) continue;
    const id = it.content.embed?.b;
    if (id === undefined || observed.get(physicalKeyOf(it.id)) !== id) continue;
    let end = null;
    for (let next = it.right; next; next = next.right) {
      if (next.deleted || !(next.content instanceof Y.ContentEmbed)) continue;
      const other = next.content.embed?.b;
      if (other === undefined || other === id) continue;
      end = physicalKeyOf(next.id);
      break;
    }
    out.push({ key: physicalKeyOf(it.id), blockId: id, end });
  }
  return out;
};

export function moveBlocks({ pd, view, um, origins, render, walked = null }, args = {}) {
  const ids = Array.isArray(args?.ids) ? [...new Set(args.ids)] : [];
  const afterId = args?.afterId === undefined ? null : args.afterId;
  const hasParent = args?.parent !== undefined;

  const current = walked ?? walk(pd, origins);
  // An opaque block is an operation this runtime must refuse before writing: it
  // has no turn-into, it cannot be carried, and its record is never rewritten.
  const protectedIds = new Set(current.visible.filter((seg) => seg.opaque).map((seg) => seg.id));
  const list = visibleBlocks(pd, current, view);
  const byId = new Map(list.map((block) => [block.id, block]));
  const order = list.map((block) => block.id);

  if (!ids.length) return refuse("missing-source");
  for (const id of ids) if (!byId.has(id)) return refuse("missing-source");
  const changes = attrChanges(args, byId);
  if (!changes) return refuse("invalid-attrs");
  const parentChanges = changes.filter((change) => change.field === "parent");

  const roots = new Set(ids.filter((id) => !ids.some((other) => other !== id && isAncestor(byId, other, id))));
  const selected = list.filter((block) => ids.some((root) => inSubtree(byId, block.id, root)));
  const selectedSet = new Set(selected.map((block) => block.id));
  if (selected.some((block) => protectedIds.has(block.id)) || changes.some((change) => protectedIds.has(change.id))) return refuse("unsupported-format");

  const segments = new Map(current.visible.map((seg) => [seg.id, seg]));
  for (const block of selected) {
    const seg = segments.get(block.id);
    if (!seg || seg.implicit || !seg.brk) return refuse("missing-source");
  }

  let parent;
  if (hasParent) parent = args.parent ?? null;
  else {
    const parents = new Set(selected.filter((block) => roots.has(block.id)).map((block) => block.parent));
    if (parents.size !== 1) return refuse("invalid-parent");
    parent = [...parents][0];
  }
  if (hasParent && parent !== null) {
    const node = byId.get(parent);
    if (!node || node.t !== "toggle") return refuse("invalid-parent");
    if (selectedSet.has(parent)) return refuse("cycle");
  }
  if (afterId !== null) {
    if (typeof afterId !== "string" || !byId.has(afterId)) return refuse("missing-destination");
    if (selectedSet.has(afterId)) return refuse("cycle");
    if (byId.get(afterId).parent !== parent) return refuse("missing-destination");
  }

  const remaining = list.filter((block) => !selectedSet.has(block.id));
  let insertAt = 0;
  if (afterId === null) {
    if (parent !== null) {
      const first = remaining.findIndex((block) => block.parent === parent);
      const own = remaining.findIndex((block) => block.id === parent);
      insertAt = first >= 0 ? first : own < 0 ? 0 : own + 1;
    }
  } else {
    insertAt = remaining.findIndex((block) => block.id === afterId) + 1;
    while (insertAt < remaining.length && inSubtree(byId, remaining[insertAt].id, afterId)) insertAt++;
  }

  const desired = [...remaining.slice(0, insertAt), ...selected, ...remaining.slice(insertAt)];
  const sameOrder = desired.length === order.length && desired.every((block, index) => block.id === order[index]);
  const movedRoots = selected.filter((block) => roots.has(block.id) && block.parent !== parent);
  const movedIds = selected.map((block) => block.id);
  if (sameOrder && !movedRoots.length && !changes.length) return { status: "unchanged" };

  const caret = (() => {
    const sel = view?.state.selection;
    if (!(sel instanceof pmState.TextSelection)) return null;
    const at = (pos) => { const $pos = view.state.doc.resolve(pos); return $pos.depth ? { id: $pos.node(1).attrs.id, offset: $pos.parentOffset } : null; };
    const anchor = at(sel.anchor), head = at(sel.head);
    return anchor && head && (selectedSet.has(anchor.id) || selectedSet.has(head.id)) ? { anchor, head } : null;
  })();
  const restoreCaret = () => {
    if (!caret || !view) return;
    const place = ({ id, offset }) => {
      let found = null;
      view.state.doc.forEach((node, pos) => { if (found === null && node.attrs.id === id) found = pos + 1 + Math.min(offset, node.content.size); });
      return found;
    };
    const anchor = place(caret.anchor), head = place(caret.head);
    if (anchor !== null && head !== null) view.dispatch(view.state.tr.setSelection(pmState.TextSelection.create(view.state.doc, anchor, head)).setMeta(REMOTE_META, true).setMeta("addToHistory", false));
  };
  if (sameOrder) {
    um?.stopCapturing();
    pd.ydoc.transact(() => {
      if (parentChanges.length) for (const change of parentChanges) setParent(pd, segments.get(change.id), change.id, change.value);
      else for (const block of movedRoots) setParent(pd, segments.get(block.id), block.id, parent);
      for (const change of changes) if (change.field !== "parent") setAttr(pd, segments.get(change.id), change.id, change.field, change.value);
    }, LOCAL);
    um?.stopCapturing();
    render();
    restoreCaret();
    return { status: "moved", ids: movedIds };
  }

  const sv = [...Y.decodeStateVector(Y.encodeStateVector(pd.ydoc)).entries()].sort((left, right) => left[0] - right[0]);
  const operationId = mintOp(pd);
  const units = flowUnits(pd, origins);
  const before = createProjectionMap(current, pd.flow.length);
  const captured = [];
  let cursor = 0;
  for (const seg of current.visible) {
    if (selectedSet.has(seg.id)) {
      const block = [];
      for (const [from, to] of before.physicalRanges(cursor, cursor + seg.len)) for (let unit = from; unit < to; unit++) block.push(units[unit]);
      captured.push({ seg, units: block });
    }
    cursor += seg.len;
  }
  for (let index = 0; index < captured.length; index++) {
    const block = captured[index];
    if (block.seg.id !== movedIds[index]) throw new Error(`Captured ${block.seg.id} where ${movedIds[index]} was expected`);
    if (!block.units.length || block.units[0].embed === undefined || block.units[0].embed.b !== block.seg.id) throw new Error(`The selected block ${block.seg.id} has no physical marker to copy`);
  }

  const removals = liveRemovals(pd, current, selectedSet);
  const intents = parseGoneIntents(pd.gone);
  const promotions = new Map();
  for (const block of selected) {
    const seg = segments.get(block.id);
    if (!seg.recovered) continue;
    const removalsOf = current.removals.filter((removal) => removal.sourceKey === seg.sourceKey);
    const winner = recoveredRoot(seg.sourceKey, removalsOf, intents);
    const baseline = intents.restores.find((restore) => restore.key === winner?.key)?.baseline ?? { type: seg.t, attrs: seg.fields ?? {} };
    promotions.set(seg.sourceKey, { covers: removalsOf.map((removal) => removal.key), baseline: JSON.parse(JSON.stringify(baseline)) });
  }
  if (!removals.length) throw new Error("The selected blocks have no live physical markers to retire");

  um?.stopCapturing();
  pd.ydoc.transact(() => {
    for (const removal of removals) pd.gone.set(removeKey(removal.key, operationId), { blockId: removal.blockId, end: removal.end, sv });

    const after = walk(pd, origins);
    const map = createProjectionMap(after, pd.flow.length);
    const afterIds = after.visible.map((seg) => seg.id);
    let index = 0;
    if (insertAt > 0) {
      const found = afterIds.indexOf(remaining[insertAt - 1].id);
      index = found < 0 ? 0 : found + 1;
    }
    let position = 0;
    for (let i = 0; i < index; i++) position += after.visible[i].len;
    let cursor = map.toPhysical(position, "before");
    const spans = [];
    for (const block of captured) {
      const start = cursor;
      let text = null, textAttrs = null;
      const flush = () => {
        if (text === null) return;
        beforeFence(pd, cursor, after.fences, () => pd.flow.insert(cursor, text, { ...textAttrs }));
        cursor += text.length;
        text = null;
      };
      for (const unit of block.units) {
        if (unit.ch !== undefined) {
          if (text !== null && attrsKey(unit.attrs) !== attrsKey(textAttrs)) flush();
          if (text === null) { text = ""; textAttrs = unit.attrs; }
          text += unit.ch;
        } else {
          flush();
          beforeFence(pd, cursor, after.fences, () => pd.flow.insertEmbed(cursor, unit.embed, unit.attrs));
          cursor += 1;
        }
      }
      flush();
      const dest = unitIds(pd.flow, start, cursor);
      if (dest.length !== block.units.length) throw new Error(`Copied ${block.seg.id} as ${dest.length} units instead of ${block.units.length}`);
      for (let i = 1; i < block.units.length; i++) spans.push({ dest: dest[i], source: block.units[i].source });
      origins.recordBoundary(dest[0], block.seg.recovered ? { blockId: block.seg.id, kind: "copy", recoveryOf: block.seg.sourceKey } : { blockId: block.seg.id, kind: "copy" });
      if (block.seg.recovered) pd.gone.set(restoreKey(block.seg.sourceKey, operationId), promotions.get(block.seg.sourceKey));
      pd.gone.set(copyActiveKey(physicalKeyOf(dest[0])), true);
    }
    if (spans.length) origins.recordSpans(spans);
    if (parentChanges.length) for (const change of parentChanges) setParent(pd, segments.get(change.id), change.id, change.value);
    else for (const block of movedRoots) setParent(pd, segments.get(block.id), block.id, parent);
    for (const change of changes) if (change.field !== "parent") setAttr(pd, segments.get(change.id), change.id, change.field, change.value);
  }, LOCAL);
  um?.stopCapturing();
  render();
  restoreCaret();
  return { status: "moved", ids: movedIds };
}

const CARRY = "blockeditor-move-carry";

const COPY_ACTIVE_KEYS = `["${COPY_ACTIVE}",`;
const REMOVE_KEYS = `["${REMOVE}",`;
const TEXT_DELETE_KEYS = `["${TEXT_DELETE}",`;

const startOf = (pd, sourceKey) => {
  const id = parsePhysicalKey(sourceKey);
  if (!id) return null;
  let it = null;
  try { it = Y.getItem(pd.ydoc.store, id); } catch { return null; }
  return it instanceof Y.Item && !it.deleted && it.parent === pd.flow ? it : null;
};

const targetOf = (pd, origins, walked, map, blockId) => {
  let cursor = 0, seg = null;
  for (const candidate of walked.visible) {
    if (candidate.id === blockId) { seg = candidate; break; }
    cursor += candidate.len;
  }
  if (!seg || seg.implicit || seg.atom || seg.opaque || !seg.brk) return null;
  const places = new Map();
  let head = null;
  for (const [from, to] of map.physicalRanges(cursor, cursor + seg.len)) {
    const ids = unitIds(pd.flow, from, to);
    for (let i = 0; i < ids.length; i++) {
      if (head === null) head = from;
      else places.set(idKey(origins.resolve(ids[i])), from + i);
    }
  }
  return head === null ? null : { head, places };
};

const formatsBefore = (pd, stop) => {
  const out = new Map();
  for (let it = pd.flow._start; it && it !== stop; it = it.right) {
    if (it.deleted || !(it.content instanceof Y.ContentFormat)) continue;
    if (it.content.value === null) out.delete(it.content.key);
    else out.set(it.content.key, it.content.value);
  }
  return out;
};

const rangesOf = (ranges) => {
  const set = Y.createDeleteSet();
  for (const { client, clock, len } of ranges) (set.clients.get(client) ?? set.clients.set(client, []).get(client)).push({ clock, len });
  return set;
};

const markerOf = (it) => it.content instanceof Y.ContentEmbed && it.content.embed?.b !== undefined;

// The block a unit was typed into: the first block marker on the chain of left neighbours
// each unit was inserted after. The chain never changes, so every tab finds the same block,
// and a word has one home copy whose owner alone may carry it.
const homeOf = (pd, homes, it) => {
  const path = [];
  let at = it, home = null;
  for (;;) {
    const known = homes.get(at);
    if (known !== undefined) { home = known; break; }
    path.push(at);
    let next = null;
    if (at.origin) try { next = Y.getItem(pd.ydoc.store, at.origin); } catch { next = null; }
    if (!(next instanceof Y.Item)) break;
    if (markerOf(next)) { home = next; break; }
    at = next;
  }
  for (const item of path) homes.set(item, home);
  return home;
};

// The history steps a unit belongs to: Undo or Redo of each takes the unit out when it is in
// the step's `insertions`, and puts it back when it is in its `deletions`. A unit revived by an
// earlier Undo has a fresh clock whose origin resolves back to the step's original clock.
const stepsHolding = (um, field, id, source = null) => {
  const out = [];
  for (const step of um.undoStack) if (Y.isDeleted(step[field], id) || (source && Y.isDeleted(step[field], source))) out.push(step);
  for (const step of um.redoStack) if (Y.isDeleted(step[field], id) || (source && Y.isDeleted(step[field], source))) out.push(step);
  return out;
};

const stepRankOf = (um, step) => {
  if (!um) return 0;
  const i = um.undoStack.indexOf(step);
  return i >= 0 ? i : um.undoStack.length + Math.max(0, um.redoStack.indexOf(step));
};

function insertCarried(pd, origins, fences, start, units, um, inserted) {
  const self = pd.ydoc.clientID;
  const add = (step, clock, len) => (inserted.get(step) ?? inserted.set(step, []).get(step)).push({ client: self, clock, len });
  const stepsOf = (unit) => unit.steps ?? unit.into?.insertions ?? [];
  const assign = (before, after, list) => {
    let holder = null, bestRank = Infinity;
    for (const unit of list) for (const step of stepsOf(unit)) {
      const r = stepRankOf(um, step);
      if (holder === null || r < bestRank) { holder = step; bestRank = r; }
    }
    for (let clock = before, u = 0; clock < after;) {
      const it = Y.getItem(pd.ydoc.store, { client: self, clock });
      const end = Math.min(after, it.id.clock + it.length);
      if (it.countable) for (let c = clock; c < end; c++, u++) for (const step of stepsOf(list[u])) add(step, c, 1);
      else if (it.content instanceof Y.ContentFormat) {
        const fsteps = new Set();
        for (const unit of list) for (const step of unit.fmt?.get(it.content.key) ?? []) fsteps.add(step);
        if (fsteps.size) for (const step of fsteps) add(step, clock, end - clock);
        else if (holder) add(holder, clock, end - clock);
      } else if (holder) add(holder, clock, end - clock);
      clock = end;
    }
  };
  let cursor = start, text = "", attrs = null, list = [];
  const put = () => {
    if (!text) return;
    const chars = text, span = list;
    const before = Y.getState(pd.ydoc.store, self);
    beforeFence(pd, cursor, fences, () => pd.flow.insert(cursor, chars, { ...attrs }));
    cursor += chars.length;
    text = "";
    list = [];
    assign(before, Y.getState(pd.ydoc.store, self), span);
  };
  for (const unit of units) {
    if (unit.ch === undefined) {
      put();
      const before = Y.getState(pd.ydoc.store, self);
      beforeFence(pd, cursor, fences, () => pd.flow.insertEmbed(cursor, { ...unit.embed }, { ...unit.attrs }));
      cursor += 1;
      assign(before, Y.getState(pd.ydoc.store, self), [unit]);
      continue;
    }
    if (text && attrsKey(unit.attrs) !== attrsKey(attrs)) put();
    attrs = unit.attrs;
    text += unit.ch;
    list.push(unit);
  }
  put();
  const dest = unitIds(pd.flow, start, cursor);
  if (dest.length !== units.length) throw new Error(`Carried ${dest.length} units instead of ${units.length}`);
  origins.recordSpans(dest.map((id, i) => ({ dest: id, source: units[i].source })));
  return dest;
}

// Runs a carry, last place first, in one transaction no history tracks. Each removal and each
// inserted unit names the history steps it joins (`into`, or null for none): what a removal
// takes out goes in their `deletions`, so they put it back, and what an insertion adds, format
// items included, goes in their `insertions`, so they take it out.
function applyCarry(pd, origins, fences, placed, ops, um = null) {
  const deleted = new Map(), inserted = new Map();
  ops.sort((a, b) => b.at - a.at || (a.units ? 1 : 0) - (b.units ? 1 : 0));
  pd.ydoc.transact((tr) => {
    let run = null;
    const cut = () => {
      if (!run) return;
      const steps = run.into?.deletions ?? [];
      const sizes = steps.length ? new Map([...tr.deleteSet.clients].map(([client, ranges]) => [client, ranges.length])) : null;
      deleteFlow(pd, run.from, run.to - run.from);
      if (sizes) for (const [client, ranges] of tr.deleteSet.clients) for (const { clock, len } of ranges.slice(sizes.get(client) ?? 0)) {
        const struct = Y.getItem(pd.ydoc.store, { client, clock });
        if (struct instanceof Y.Item) struct.keep = true;
        for (const step of steps) (deleted.get(step) ?? deleted.set(step, []).get(step)).push({ client, clock, len });
      }
      run = null;
    };
    for (const op of ops) {
      if (!op.units) {
        if (run && op.at === run.from - 1 && op.into === run.into) run.from = op.at;
        else { cut(); run = { from: op.at, to: op.at + 1, into: op.into }; }
        continue;
      }
      cut();
      placed.push({ ids: insertCarried(pd, origins, fences, op.at, op.units, um, inserted) });
    }
    cut();
  }, CARRY);
  for (const [step, ranges] of deleted) step.deletions = Y.mergeDeleteSets([step.deletions, rangesOf(ranges)]);
  for (const [step, ranges] of inserted) step.insertions = Y.mergeDeleteSets([step.insertions, rangesOf(ranges)]);
}

// Only a copy's own words move, only deletions a person's record backs are mirrored, and the
// words join the history step that shows the region again, so that step puts each word back
// exactly where it was typed. A region a Redo hid again is only mirrored: what reached it
// since the Undo is set aside, as before the carry existed.
function carryAcross({ pd, origins, walked, placed }, owned, homes, flip = null, records = false) {
  const entries = walked.hidden.filter((entry) => owned.has(entry.key));
  if (!entries.length) return false;
  const self = pd.ydoc.clientID;
  const deletes = flip !== null || records ? parseGoneIntents(pd.gone).textDeletes.filter((record) => record.actor !== self) : [];
  const removed = new Map();
  const taken = new Set();
  const inserts = [];
  const steps = new Map();
  const intoOf = (owner) => {
    if (!owner.step) return null;
    if (!steps.has(owner)) steps.set(owner, { deletions: [owner.step], insertions: [owner.step] });
    return steps.get(owner);
  };
  let visible = null, map = null;
  for (const entry of entries) {
    const owner = owned.get(entry.key);
    const { left, past } = owner;
    const start = startOf(pd, entry.sourceKey);
    if (!start) continue;
    const live = new Map(entry.items.map((item) => [item.id, item]));
    const region = [];
    for (let it = start.right; it; it = it.right) {
      if (it.countable && !it.deleted && !live.has(idKey(it.id))) break;
      region.push(it);
    }
    const words = new Set(owner.copy ? region.filter((it) => !it.deleted && it.countable && !markerOf(it) && !left.has(`${idKey(it.id)}+${it.length}`) && homeOf(pd, homes, it) === start) : []);
    const covering = deletes.filter((record) => region.some((it) => it.deleted && it.countable && it.id.client === record.client && record.clock < it.id.clock + it.length && it.id.clock < record.clock + record.length));
    if (!words.size && !covering.length) continue;
    const seen = owner.seen ?? new Map(entry.sv);
    const fresh = (client, clock) => clock >= (seen.get(client) ?? 0);
    const formats = words.size ? formatsBefore(pd, start) : null;
    let attrs = null;
    const units = [];
    const shown = new Map();
    for (const it of region) {
      if (!it.countable) {
        if (formats && it.content instanceof Y.ContentFormat && (!it.deleted || Y.isDeleted(past, it.id))) {
          if (it.content.value === null) formats.delete(it.content.key);
          else formats.set(it.content.key, it.content.value);
          attrs = null;
        }
        continue;
      }
      const item = it.deleted ? null : live.get(idKey(it.id));
      const word = words.has(it);
      for (let offset = 0; offset < it.length; offset++) {
        const id = { client: it.id.client, clock: it.id.clock + offset };
        const source = origins.resolve(id);
        const key = idKey(source);
        if (!it.deleted) shown.set(key, true);
        else if (covering.length && coversOriginal(covering, self, id) && shown.get(key) !== true && (!owner.alive || fresh(id.client, id.clock) || owner.alive.has(idKey(id)))) shown.set(key, false);
        units.push({ it, item, offset, id, source, key, attrs: word ? (attrs ??= Object.fromEntries(formats)) : null });
      }
    }
    map ??= createProjectionMap(walked, pd.flow.length);
    const target = targetOf(pd, origins, walked, map, entry.blockId);
    if (!target) {
      for (const it of words) left.add(`${idKey(it.id)}+${it.length}`);
      continue;
    }
    if (covering.length) for (const [key, place] of target.places) if (shown.get(key) === false && !removed.has(place)) removed.set(place, null);
    const groups = new Map();
    let at = target.head + 1;
    for (const unit of units) {
      const { it, item, offset, id, source } = unit;
      if (unit.attrs) {
        if (!taken.has(unit.key) && !(visible ??= visibleOriginIndex(pd.flow, walked, origins))(source.client, source.clock)) {
          taken.add(unit.key);
          const into = intoOf(owner);
          removed.set(item.at + offset, into);
          const group = groups.get(at) ?? groups.set(at, []).get(at);
          group.push(item.kind === "text" ? { ch: it.content.str[offset], attrs: unit.attrs, source, into } : { embed: it.content.embed, attrs: unit.attrs, source, into });
          continue;
        }
        left.add(`${idKey(it.id)}+${it.length}`);
      }
      const place = target.places.get(unit.key);
      if (place !== undefined) at = place + 1;
    }
    for (const [place, list] of groups) inserts.push({ at: place, units: list });
  }
  if (!removed.size && !inserts.length) return false;
  applyCarry(pd, origins, walked.fences, placed, [...[...removed].map(([at, into]) => ({ at, into })), ...inserts]);
  return true;
}

// Words this tab typed into a block a peer's move then hid, which the move had not seen. This
// tab is their only author, so it alone copies them into the block's one shown copy, each after
// the same neighbour with its marks, and the deletions it made there that the move had not
// seen are mirrored the same way. The originals stay where they were typed, so the mover's
// Undo shows them there again, and each copy joins the history steps that hold its original,
// so one Undo takes both out and one Redo brings both back. Only live words are copied: a word
// this tab undid before the move is copied when its Redo brings it back. A word with no history
// step, a block that shows nowhere or twice, or a non-empty block whose copy holds none of
// its earlier text leaves the word aside for Recover, as before the carry existed; when both
// the block at the move and its shown copy are empty, the word is copied at the start.
function carryOwn({ pd, origins, walked, placed, um }, mine, keys = null, wipedKeys = null) {
  const records = parseGoneIntents(pd.gone).textDeletes.filter((record) => mine.clients.has(record.actor));
  const entries = walked.hidden.filter((entry) => entry.key.startsWith(REMOVE_KEYS)
    && (keys === null || keys.has(entry.key))
    && (records.length || entry.items.some((item) => item.kind !== "marker" && mine.clients.has(item.client))));
  if (!entries.length) return false;
  const shared = new Map();
  const intoOf = (field, id, source = null) => {
    const steps = stepsHolding(um, field, id, source);
    if (!steps.length) return null;
    const key = `${field}\u0000${steps.map((step) => um.undoStack.includes(step) ? `u${um.undoStack.indexOf(step)}` : `r${um.redoStack.indexOf(step)}`).join(",")}`;
    return shared.get(key) ?? shared.set(key, field === "insertions" ? { deletions: [], insertions: steps } : { deletions: steps, insertions: [] }).get(key);
  };
  const ops = [];
  const mirrored = new Map();
  const carried = new Set();
  const stamped = [];
  let visible = null, map = null;
  for (const entry of entries) {
    if (walked.visible.filter((seg) => seg.id === entry.blockId).length !== 1) continue;
    const start = startOf(pd, entry.sourceKey);
    if (!start) continue;
    const live = new Map(entry.items.map((item) => [item.id, item]));
    const seen = new Map(entry.sv);
    const unseen = (id) => id.clock >= (seen.get(id.client) ?? 0);
    // A deletion has no clock of its own: its record, written in the same transaction, does.
    const removals = records.filter((record) => { const item = pd.gone._map.get(record.key); return item && unseen(item.id); });
    const removedSources = new Set();
    for (const record of removals) for (const piece of origins.resolveRange(record.client, record.clock, record.length)) {
      for (let i = 0; i < piece.length; i++) removedSources.add(idKey({ client: piece.client, clock: piece.clock + i }));
    }
    const units = [];
    const formatSteps = new Map();
    for (let it = start.right; it; it = it.right) {
      if (!it.countable) {
        if (!it.deleted && it.content instanceof Y.ContentFormat) {
          if (it.content.value === null) formatSteps.delete(it.content.key);
          else formatSteps.set(it.content.key, stepsHolding(um, "insertions", it.id));
        }
        continue;
      }
      if (!it.deleted && (!live.has(idKey(it.id)) || markerOf(it))) break;
      for (let offset = 0; offset < it.length; offset++) {
        const id = { client: it.id.client, clock: it.id.clock + offset };
        const source = origins.resolve(id);
        const stamp = `${entry.key}\u0000${idKey(id)}`;
        const unit = { it, offset, id, source, key: idKey(source), stamp, carry: null, mirror: null, fmt: null };
        units.push(unit);
        if (it.deleted) {
          if (removedSources.has(unit.key)) unit.mirror = intoOf("deletions", id, source);
        } else if (mine.clients.has(id.client) && unseen(id) && !mine.carried.has(stamp) && !carried.has(unit.key) && !(visible ??= visibleOriginIndex(pd.flow, walked, origins))(source.client, source.clock)) {
          unit.carry = intoOf("insertions", id, source);
          unit.attrs = live.get(idKey(it.id)).raw;
          for (const fkey of Object.keys(unit.attrs ?? {})) {
            const fsteps = formatSteps.get(fkey);
            if (fsteps?.length) (unit.fmt ??= new Map()).set(fkey, fsteps);
          }
        }
      }
    }
    if (!units.some((unit) => unit.carry || unit.mirror)) continue;
    const earlierIds = new Set();
    let liveEarlier = false;
    for (const unit of units) if (!unseen(unit.id)) {
      earlierIds.add(idKey(unit.id));
      if (!unit.it.deleted) liveEarlier = true;
    }
    let wipedEarlier = false;
    if (!liveEarlier && earlierIds.size > 0 && wipedKeys?.size) {
      for (const rec of parseGoneIntents(pd.gone).textDeletes) {
        if (!wipedKeys.has(rec.key)) continue;
        for (const piece of origins.resolveRange(rec.client, rec.clock, rec.length)) {
          for (let i = 0; i < piece.length; i++) if (earlierIds.has(idKey({ client: piece.client, clock: piece.clock + i }))) wipedEarlier = true;
        }
      }
    }
    const anchoredToEarlier = liveEarlier || (earlierIds.size > 0 && (
      wipedEarlier || units.some((unit) => unit.carry && unit.it.rightOrigin && earlierIds.has(idKey(unit.it.rightOrigin)))
    ));
    map ??= createProjectionMap(walked, pd.flow.length);
    const target = targetOf(pd, origins, walked, map, entry.blockId);
    if (!target || (!(!anchoredToEarlier && target.places.size === 0) && !units.some((unit) => target.places.has(unit.key)))) continue;
    let at = target.head + 1, group = null;
    for (const unit of units) {
      if (unit.carry) {
        if (!group || group.at !== at) ops.push(group = { at, units: [] });
        const { it, offset, source } = unit;
        group.units.push(it.content instanceof Y.ContentString ? { ch: it.content.str[offset], attrs: unit.attrs, source, into: unit.carry, fmt: unit.fmt } : { embed: it.content.embed, attrs: unit.attrs, source, into: unit.carry, fmt: unit.fmt });
        carried.add(unit.key);
        stamped.push(unit.stamp);
        continue;
      }
      const place = target.places.get(unit.key);
      if (place === undefined) continue;
      if (unit.mirror && !mirrored.has(place)) mirrored.set(place, unit.mirror);
      at = place + 1;
    }
  }
  for (const [at, into] of mirrored) ops.push({ at, into });
  if (!ops.length) return false;
  applyCarry(pd, origins, walked.fences, placed, ops, um);
  for (const key of stamped) mine.carried.add(key);
  return true;
}

const eachUnit = (pd, set, f) => {
  for (const [client, ranges] of set.clients) for (const { clock, len } of ranges) {
    for (let at = clock; at < clock + len;) {
      let it = null;
      try { it = Y.getItem(pd.ydoc.store, { client, clock: at }); } catch { break; }
      const end = Math.min(clock + len, it.id.clock + it.length);
      if (it instanceof Y.Item && it.parent === pd.flow && it.countable) for (let unit = at; unit < end; unit++) f(it, { client, clock: unit });
      at = end;
    }
  }
};

const recorded = (records, id) => records.some((record) => record.client === id.client && id.clock >= record.clock && id.clock < record.clock + record.length);

const gone = (pd, id) => {
  try { return Y.getItem(pd.ydoc.store, id).deleted; } catch { return true; }
};

// Before a step is replayed. Any word authored by this tab that the step inserted, or that a
// carry or another replay moved (that unit and its source unit are both gone, and no person's
// record deleted them), is followed to every live unit holding it, so the typist's Undo takes
// the word out wherever a peer's move copied it. A unit the step would re-create is left out
// when nothing holds its word any more, so a Redo never brings back a word its typist undid
// or a person deleted.
const hasCopyFlip = (pd, set) => {
  for (const [client, ranges] of set.clients) for (const { clock, len } of ranges) {
    for (let at = clock; at < clock + len;) {
      let it = null;
      try { it = Y.getItem(pd.ydoc.store, { client, clock: at }); } catch { break; }
      if (it instanceof Y.Item && it.parent === pd.gone && typeof it.parentSub === "string" && it.parentSub.startsWith(COPY_ACTIVE_KEYS)) return true;
      at = it instanceof Y.Item ? it.id.clock + it.length : at + 1;
    }
  }
  return false;
};

const isMoveStep = (pd, step) => hasCopyFlip(pd, step.insertions) || hasCopyFlip(pd, step.deletions);

const followStep = (pd, origins, step, mine = null, direction = "undo") => {
  const move = direction === "undo" && isMoveStep(pd, step);
  const words = new Map();
  if (!move) {
    const dead = [], own = [];
    eachUnit(pd, step.insertions, (it, id) => {
      if (it.deleted) dead.push(id);
      else if (mine?.clients.has(origins.resolve(id).client)) own.push(id);
    });
    const records = dead.length ? parseGoneIntents(pd.gone).textDeletes : [];
    for (const id of own) {
      const source = origins.resolve(id);
      const word = words.get(idKey(source)) ?? words.set(idKey(source), { source, follow: false, redo: [] }).get(idKey(source));
      word.follow = true;
    }
    for (const id of dead) {
      const source = origins.resolve(id);
      const word = words.get(idKey(source)) ?? words.set(idKey(source), { source, follow: false, redo: [] }).get(idKey(source));
      if (!word.follow && mine?.clients.has(source.client) && !recorded(records, id) && gone(pd, source)) word.follow = true;
    }
  }
  if (direction === "redo") {
    let deletedSources = null, homes = null;
    eachUnit(pd, step.deletions, (it, id) => {
      if (markerOf(it) || Y.isDeleted(step.insertions, id)) return;
      const source = origins.resolve(id);
      const key = idKey(source);
      if (words.has(key)) { words.get(key).redo.push(id); return; }
      if (mine?.undone?.has(key)) return;
      let home = null;
      try { home = homeOf(pd, (homes ??= new WeakMap()), Y.getItem(pd.ydoc.store, source)); } catch { home = null; }
      if (home && origins.boundaryOf(home.id)?.kind === "removed") return;
      if (!deletedSources) {
        deletedSources = new Set();
        for (const rec of parseGoneIntents(pd.gone).textDeletes) {
          for (const piece of origins.resolveRange(rec.client, rec.clock, rec.length)) {
            for (let i = 0; i < piece.length; i++) deletedSources.add(idKey({ client: piece.client, clock: piece.clock + i }));
          }
        }
      }
      if (deletedSources.has(key)) return;
      const word = { source, follow: false, redo: [id] };
      words.set(key, word);
    });
  } else {
    eachUnit(pd, step.deletions, (it, id) => words.get(idKey(origins.resolve(id)))?.redo.push(id));
  }
  if (!words.size) return;
  const wanted = new Map();
  for (const word of words.values()) {
    if (!word.follow && !word.redo.length) continue;
    word.lives = [];
    (wanted.get(word.source.client) ?? wanted.set(word.source.client, []).get(word.source.client)).push(word);
  }
  if (!wanted.size) return;
  for (let it = pd.flow._start; it; it = it.right) {
    if (it.deleted || !it.countable) continue;
    let at = it.id.clock;
    for (const piece of origins.resolveRange(it.id.client, it.id.clock, it.length)) {
      for (const word of wanted.get(piece.client) ?? []) {
        const offset = word.source.clock - piece.clock;
        if (offset >= 0 && offset < piece.length) word.lives.push({ item: it, client: it.id.client, clock: at + offset, len: 1 });
      }
      at += piece.length;
    }
  }
  const adds = [];
  for (const list of wanted.values()) for (const word of list) {
    if (word.follow) for (const live of word.lives) {
      live.item.keep = true;
      adds.push({ client: live.client, clock: live.clock, len: live.len });
    }
    if (!word.lives.length) for (const id of word.redo) adds.push({ client: id.client, clock: id.clock, len: 1 });
  }
  if (adds.length) step.insertions = Y.mergeDeleteSets([step.insertions, rangesOf(adds)]);
};

function cleanUndone(pd, origins, um, mine) {
  if (!mine.undone?.size) return false;
  const ops = [];
  let at = 0;
  for (let it = pd.flow._start; it; it = it.right) {
    if (it.deleted || !it.countable) continue;
    let clock = it.id.clock, offset = 0;
    for (const piece of origins.resolveRange(it.id.client, clock, it.length)) {
      for (let i = 0; i < piece.length; i++) {
        const source = { client: piece.client, clock: piece.clock + i };
        if (mine.undone.has(idKey(source))) {
          const id = { client: it.id.client, clock: clock + i };
          const deletions = stepsHolding(um, "deletions", id, source);
          ops.push({ at: at + offset + i, into: deletions.length ? { deletions, insertions: [] } : null });
        }
      }
      clock += piece.length;
      offset += piece.length;
    }
    at += it.length;
  }
  if (!ops.length) return false;
  applyCarry(pd, origins, [], [], ops, um);
  return true;
}

// A carried unit an Undo deleted and a Redo brought back lives on as a new item; Yjs links
// the old one to it (`redone`), so a placed group keeps following its words.
const followRedone = (pd, id) => {
  for (let at = id, guard = 0; guard < 64; guard++) {
    let it;
    try { it = Y.getItem(pd.ydoc.store, at); } catch { return at; }
    if (!it.deleted || !it.redone) return at;
    at = { client: it.redone.client, clock: it.redone.clock + (at.clock - it.id.clock) };
  }
  return id;
};

const holds = (it, id) => id !== null && it.id.client === id.client && id.clock >= it.id.clock && id.clock < it.id.clock + it.length;

// A block marker another tab inserted between a carried word and the unit the carry put it
// after, without having seen the word (its right neighbour lies past the word). Yjs orders such
// ties by client number, so the word can end up inside that tab's new block. Returns the marker
// nearest the unit the carry put the word after.
const cutIn = (pd, ids) => {
  let item;
  try { item = Y.getItem(pd.ydoc.store, ids[0]); } catch { return null; }
  if (item.id.clock !== ids[0].clock || !item.origin) return null;
  const between = [item];
  let edge = null;
  for (let it = item.left; it && !holds(it, item.origin); it = it.left) {
    if (markerOf(it) && it.id.client !== pd.ydoc.clientID && !between.some((other) => holds(other, it.rightOrigin))) edge = it;
    between.push(it);
  }
  return edge;
};

const isCutIn = (pd, id) => {
  let item;
  try { item = Y.getItem(pd.ydoc.store, id); } catch { return false; }
  for (let guard = 0; guard < 64 && item.origin && item.left && holds(item.left, item.origin) && item.left.id.client === item.id.client && !markerOf(item.left); guard++) {
    item = item.left;
  }
  if (!item.origin) return false;
  const between = [item];
  for (let it = item.left; it && !holds(it, item.origin); it = it.left) {
    if (markerOf(it) && it.id.client !== item.id.client && !between.some((other) => holds(other, it.rightOrigin))) return true;
    between.push(it);
  }
  return false;
};

// The carrying tab alone puts such a word back in front of that marker, into the block it was
// carried to. If that block is hidden by then, the word is set aside there as any hidden word is.
// The word it puts back joins every history step that held the word it replaces, so the Undo
// that would have taken that word out takes this one out.
const reseat = (pd, origins, walked, placed, um) => {
  const map = createProjectionMap(walked, pd.flow.length);
  const winners = new Map(), drops = [], bySource = new Map();
  let cursor = 0;
  for (const seg of walked.visible) {
    let head = null;
    for (const [from, to] of map.physicalRanges(cursor, cursor + seg.len)) {
      const ids = unitIds(pd.flow, from, to);
      for (let i = 0; i < ids.length; i++) {
        if (head === null && seg.brk) { head = from + i; continue; }
        const id = ids[i];
        const source = origins.resolve(id);
        const sk = idKey(source);
        if (!seg.recovered) {
          const entry = { seg: seg.id, id, source, at: from + i, original: id.client === source.client && id.clock === source.clock };
          (bySource.get(sk) ?? bySource.set(sk, []).get(sk)).push(entry);
        }
        const key = `${seg.id}\u0000${sk}`;
        const cur = winners.get(key);
        if (!cur) winners.set(key, { id, source, at: from + i });
        else if (id.client < cur.id.client || (id.client === cur.id.client && id.clock < cur.id.clock)) {
          drops.push({ ...cur, win: id });
          winners.set(key, { id, source, at: from + i });
        } else drops.push({ id, source, at: from + i, win: cur.id });
      }
    }
    cursor += seg.len;
  }
  // A source showing in two paragraphs at once (e.g. a concurrent marker pulled the original
  // into another shown block while a carry copied it, or two tabs copied it into two blocks):
  // keep the original if one is shown (preserving Undo/Redo links), else prefer a copy that was
  // not cut in by a foreign marker, breaking ties by lowest (client, clock).
  const dropped = new Set(drops.map((d) => d.at));
  for (const list of bySource.values()) {
    const alive = list.filter((e) => !dropped.has(e.at));
    if (alive.length < 2) continue;
    let win = alive.find((e) => e.original);
    if (!win) {
      if (alive.some((e) => isCutIn(pd, e.id))) continue;
      win = alive.reduce((best, e) => (e.id.client < best.id.client || (e.id.client === best.id.client && e.id.clock < best.id.clock)) ? e : best);
    }
    for (const e of alive) {
      if (e === win || e.seg === win.seg) continue;
      drops.push({ id: e.id, source: e.source, at: e.at, win: win.id });
      dropped.add(e.at);
    }
  }
  const dropLinks = new Map();
  if (drops.length) {
    for (const { id, source, win } of drops) {
      const steps = stepsHolding(um, "insertions", id, source);
      if (!steps.length) continue;
      const winItem = Y.getItem(pd.ydoc.store, win);
      if (winItem instanceof Y.Item) winItem.keep = true;
      for (const step of steps) (dropLinks.get(step) ?? dropLinks.set(step, []).get(step)).push({ client: win.client, clock: win.clock, len: 1 });
    }
    drops.sort((a, b) => b.at - a.at);
    pd.ydoc.transact(() => { for (const { at } of drops) deleteFlow(pd, at, 1); }, CARRY);
    for (const [step, ranges] of dropLinks) step.insertions = Y.mergeDeleteSets([step.insertions, rangesOf(ranges)]);
  }
  const kept = [], moved = [];
  for (const group of placed) {
    const live = group.ids.map((id) => followRedone(pd, id)).filter((id) => id && !gone(pd, id));
    if (!live.length) continue;
    const edge = cutIn(pd, live);
    if (edge) moved.push({ group, edge, live: new Set(live.map(idKey)) });
    else kept.push(live.length === group.ids.length ? group : { ids: live });
  }
  if (!moved.length) return { placed: drops.length ? kept : placed, acted: drops.length > 0 };
  const links = new Map();
  pd.ydoc.transact(() => {
    for (const { edge, live } of moved) {
      const formats = new Map();
      const units = [];
      let at = 0;
      for (let it = pd.flow._start; it; it = it.right) {
        if (it.content instanceof Y.ContentFormat) {
          if (!it.deleted) { if (it.content.value === null) formats.delete(it.content.key); else formats.set(it.content.key, it.content.value); }
          continue;
        }
        if (it.deleted || !it.countable) continue;
        for (let offset = 0; offset < it.length; offset++) {
          const id = { client: it.id.client, clock: it.id.clock + offset };
          if (live.has(idKey(id))) {
            const source = origins.resolve(id);
            units.push({ at: at + offset, ch: it.content instanceof Y.ContentString ? it.content.str[offset] : undefined, embed: it.content.embed, attrs: Object.fromEntries(formats), source, steps: stepsHolding(um, "insertions", id, source) });
          }
        }
        at += it.length;
      }
      for (let i = units.length - 1; i >= 0; i--) deleteFlow(pd, units[i].at, 1);
      let cursor = 0;
      for (let it = pd.flow._start; it && it !== edge; it = it.right) if (!it.deleted && it.countable) cursor += it.length;
      kept.push({ ids: insertCarried(pd, origins, [...walked.fences, edge.id], cursor, units, um, links) });
    }
  }, CARRY);
  for (const [step, ranges] of links) step.insertions = Y.mergeDeleteSets([step.insertions, rangesOf(ranges)]);
  return { placed: kept, acted: true };
};

// Whether Yjs will change anything when it pops this step. It pops every step that would not,
// in the same press, so each of those needs its moved words followed too.
const acts = (pd, step) => {
  const store = pd.ydoc.store;
  for (const [client, ranges] of step.insertions.clients) for (const { clock, len } of ranges) {
    for (let at = clock; at < clock + len;) {
      let it;
      try { it = Y.getItem(store, { client, clock: at }); } catch { break; }
      let live = it;
      while (live instanceof Y.Item && live.redone) { try { live = Y.getItem(store, live.redone); } catch { break; } }
      if (live instanceof Y.Item && !live.deleted) return true;
      at = it.id.clock + it.length;
    }
  }
  for (const [client, ranges] of step.deletions.clients) for (const { clock } of ranges) {
    if (!Y.isDeleted(step.insertions, { client, clock })) return true;
  }
  return false;
};

const liveIn = (pd, sourceKey) => {
  const live = new Set();
  for (let it = startOf(pd, sourceKey)?.right ?? null; it; it = it.right) {
    if (!it.countable || it.deleted) continue;
    if (markerOf(it)) break;
    for (let offset = 0; offset < it.length; offset++) live.add(idKey({ client: it.id.client, clock: it.id.clock + offset }));
  }
  return live;
};

// Only the tab whose own Undo retired a copy carries that copy's words: a word's home copy is
// fixed (homeOf), so no two tabs carry the same word. A Redo carries nothing forward and
// mirrors only the recorded loss of a unit alive at the Undo (`alive`) or newer (`seen`).
// The other way, only the tab that typed a word carries it out of a region a peer's move hid
// (carryOwn), so again no two tabs carry one word.
//
// What it remembers is the document's, not this copy's (keptWith): the regions this tab's
// Undo or Redo hid (`owned`), what each source held when it last showed (`shown`), the words
// it carried (`placed`), the client numbers this tab has written as (`clients`: a code swap
// writes on as a new one, binding.js), the words it copied out of a peer's move (`carried`,
// by entry and unit, so a copy a person deletes is never copied again), and the words this
// tab undid and has not redone (`undone`, so a peer move or carry arriving late cannot leave
// an undone word showing or waiting in Recover). Change what any of them holds and
// CARRY_SHAPE changes with it: a copy that finds another number starts empty, and typing
// that reaches a region retired before it is set aside for Recover, as after a reload.
const CARRY_SHAPE = 3;

// `authors(client)` says whose words this tab carries out of a peer's move; by default the
// clients this tab has written as, so each word has one carrier.
export function createMoveCarry({ pd, origins, um, walked, authors = null }) {
  const kept = keptWith(pd.ydoc);
  const state = kept.moves?.shape === CARRY_SHAPE ? kept.moves : (kept.moves = { shape: CARRY_SHAPE, owned: new Map(), shown: new Map(), placed: [], clients: new Set(), carried: new Set(), undone: new Set() });
  const { owned, shown } = state;
  state.clients.add(pd.ydoc.clientID);
  const homes = new WeakMap();
  let flip = null;
  const run = (flipped = null, records = false) => owned.size > 0 && carryAcross({ pd, origins, walked: walked(), placed: state.placed }, owned, homes, flipped, records);
  const mine = authors ? { clients: { has: authors }, carried: state.carried, undone: state.undone } : state;
  const own = (keys = null, wipedKeys = null) => {
    state.clients.add(pd.ydoc.clientID);
    return carryOwn({ pd, origins, walked: walked(), placed: state.placed, um }, mine, keys, wipedKeys);
  };
  const settle = () => {
    const res = reseat(pd, origins, walked(), state.placed, um);
    state.placed = res.placed;
    return res.acted;
  };
  return {
    note(t) {
      const keys = [...(t.changed.get(pd.gone) ?? [])].filter((key) => typeof key === "string");
      if (!keys.some((key) => key.startsWith(COPY_ACTIVE_KEYS))) return;
      const hidden = new Set();
      const past = rangesOf([...t.deleteSet.clients].flatMap(([client, ranges]) => ranges.map(({ clock, len }) => ({ client, clock, len }))));
      for (const key of keys) {
        const copy = key.startsWith(COPY_ACTIVE_KEYS);
        if (!copy && !key.startsWith(REMOVE_KEYS)) continue;
        if (pd.gone.has(key) === copy) {
          owned.delete(key);
          if (!copy) shown.set(key, { seen: t.afterState, alive: liveIn(pd, JSON.parse(key)[1]) });
          continue;
        }
        hidden.add(key);
        owned.set(key, { copy, left: new Set(), past, seen: null, alive: null, step: null, ...(copy ? null : shown.get(key)) });
      }
      if (hidden.size) flip = hidden;
    },
    replay(direction) {
      state.clients.add(pd.ydoc.clientID);
      const pending = direction === "undo" ? um.undoStack : um.redoStack;
      for (let i = pending.length - 1; i >= 0; i--) {
        followStep(pd, origins, pending[i], mine, direction);
        if (acts(pd, pending[i])) break;
      }
      const inverse = direction === "undo" ? um.redoStack : um.undoStack;
      const size = inverse.length;
      flip = null;
      if (um[direction]() === null) return false;
      const flipped = flip;
      flip = null;
      if (inverse.length > size) {
        const pushed = inverse[inverse.length - 1];
        if (flipped) for (const key of flipped) owned.get(key).step = pushed;
        if (!flipped && !isMoveStep(pd, pushed)) {
          if (direction === "undo") {
            eachUnit(pd, pushed.deletions, (it, id) => {
              const source = origins.resolve(id);
              if (mine.clients.has(source.client)) mine.undone.add(idKey(source));
            });
          }
          eachUnit(pd, pushed.insertions, (it, id) => {
            const source = origins.resolve(id);
            if (mine.clients.has(source.client)) mine.undone.delete(idKey(source));
          });
        }
      }
      run(flipped);
      own();
      return true;
    },
    // The next copy after a code swap: what reached the document while no copy listened (the
    // next binding catches the document up before its bridge exists) is carried now, as
    // `received` would have carried it.
    resume() {
      run(null, true);
      own();
      cleanUndone(pd, origins, um, mine);
      settle();
    },
    received(transactions) {
      let late = false, records = false;
      const hid = new Set(), wipedKeys = new Set();
      for (const t of transactions) {
        if (t.local) continue;
        late = true;
        for (const key of t.changed.get(pd.gone) ?? []) {
          if (typeof key !== "string") continue;
          if (key.startsWith(TEXT_DELETE_KEYS)) { records = true; wipedKeys.add(key); }
          else if (key.startsWith(REMOVE_KEYS) && pd.gone.has(key)) hid.add(key);
        }
      }
      if (!late) return false;
      let acted = Boolean(run(null, records));
      if (hid.size && own(hid, wipedKeys)) acted = true;
      if (cleanUndone(pd, origins, um, mine)) acted = true;
      if (settle()) acted = true;
      return acted;
    },
  };
}
