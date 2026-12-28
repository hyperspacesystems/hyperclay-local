import { MAX_OPS, FRAME_BYTES } from "../live/fast-lane.js";
import { applyOp, checkOp, cloneJson, diffOps, overlaps, sameLive, serializeLive } from "../live/ops.js";
import { createStore } from "../live/store.js";
import { opsShelf, personalShelf, tellKeptHere } from "./browser.js";
import { newId } from "./id.js";

export const STORE = "claude";
const STORE_BYTES = 4 * 1024 * 1024; // LIVE_LIMITS.storeBytes in the room
const FIRST_READ_MS = 1000;
const PERSONAL = /^data\/users\//;
const NEW_OBJECT = "clay:new";
export const LONGEST_LOCK_MS = 600_000;

const encoder = new TextEncoder();
const sizeOf = (value) => encoder.encode(serializeLive(value)).length;
export const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const at = (value, path) => path.reduce((node, key) => (node !== null && typeof node === "object" && Object.hasOwn(node, key) ? node[key] : undefined), value);

export const failure = (code, message) => Object.assign(new Error(message), { code });
// The code a page hears for a change that the host refused. Any other refusal means that the change no longer fits.
const REFUSED = { "too-large": "quota_exceeded", revoked: "permission_denied" };
const SAID = {
  conflict: "Somebody else changed this at the same moment, so your change was not kept.",
  permission_denied: "Only people who can edit this page can add or change anything here.",
  quota_exceeded: "This page has reached its 4 MB limit and cannot keep anything new.",
  unavailable: "This browser cannot keep anything on the page, often because browser storage is turned off.",
};

// What changes in a record, as changes to clay.live's data. A part that the page never saw goes as one change for each
// value in it, so that two people who make the same record at the same moment both keep what they put in. All changes of
// one part go in one frame: a tab that closes halfway leaves no half record.
function changesOf(path, before, next) {
  if (next === undefined) return [{ op: "del", path }];
  const ops = before === undefined ? [{ op: "set", path, value: next }] : diffOps(before, next, path);
  return ops.flatMap((op) => (op.op === "set" && at(before, op.path.slice(path.length)) === undefined ? partsOf(op) : [op]));
}

function partsOf({ path, value }, depth = 8) {
  const walk = (part, into, deep) => {
    if (!isObject(part) || !deep) return [{ op: "set", path: into, value: part }];
    const keys = Object.keys(part);
    if (keys.length) return keys.flatMap((key) => walk(part[key], [...into, key], deep - 1));
    // Makes the object when it is missing, and leaves it alone when somebody already put something in it.
    return [{ op: "set", path: [...into, NEW_OBJECT], value: 0 }, { op: "del", path: [...into, NEW_OBJECT] }];
  };
  const ops = walk(value, path, depth);
  return depth && (ops.length > MAX_OPS || sizeOf(ops) > FRAME_BYTES * 0.9) ? partsOf({ path, value }, depth - 1) : ops;
}

/** `file` with the changes on top. A change that no longer fits is left out. */
export function withOps(file, ops) {
  return ops.reduce((value, op) => {
    try {
      checkOp(value, op);
      return applyOp(value, op);
    } catch {
      return value;
    }
  }, cloneJson(file));
}

// What the page knows of a record without the changes that were refused. The page still believes in them and sends them
// again with its next write, which is compared with this.
function withoutOps(known, before, ops) {
  const [area, name] = ops[0].path;
  const root = (value) => ({ [area]: value === undefined ? {} : { [name]: value } });
  const undo = ops.map(({ path }) => {
    const missing = path.findIndex((_key, i) => i && at(root(before), path.slice(0, i + 1)) === undefined);
    return missing < 0 ? { op: "set", path, value: at(before, path.slice(2)) } : { op: "del", path: path.slice(0, missing + 1) };
  });
  return at(withOps(root(known), undo), [area, name]);
}

export function valueIn(tag) {
  try {
    const value = JSON.parse(tag.textContent);
    return isObject(value) ? value : {};
  } catch {
    return {};
  }
}

/**
 * The data of the page: `docs` by path and `kv` by key. `where` says who keeps it: "starting" while nobody knows,
 * "room" (the host, for everybody), "viewer" (the host, and this person may only read) or "browser" (this browser only).
 */
export function createShared(tag) {
  const store = createStore({ name: STORE, value: valueIn(tag) });
  const personal = personalShelf();
  // What the page last saw of each record. A write is compared with that and not with the newest value, or it would take
  // back what others changed in between.
  const seen = new Map();
  // What the page was given while its own write was under way. Many pages skip that, so nobody knows whether it was used.
  const maybeSeen = new Map();
  const waiting = new Set();
  // Every write since the oldest one that still waits.
  const written = [];
  const refusals = [];
  const watchers = new Set();
  let where = "starting";
  let ordered = 0;
  let telling = false;
  let count = 0;
  let known;
  let meet;
  const met = new Promise((resolve) => { meet = resolve; });
  const answered = Promise.race([new Promise((resolve) => { known = resolve; }), new Promise((resolve) => { setTimeout(resolve, FIRST_READ_MS); })]);

  function tell() {
    if (telling) return;
    telling = true;
    queueMicrotask(() => {
      telling = false;
      for (const watcher of [...watchers]) watcher();
    });
  }

  const holds = (ops) => [...new Map(ops.map((op) => [JSON.stringify(op.path), op])).values()].every((op) => {
    const value = at(store.authoritative, op.path);
    return op.op === "del" ? value === undefined : value !== undefined && sameLive(value, op.value);
  });
  const askFirst = (event) => event.preventDefault();

  const covers = (path, other) => path.length <= other.length && overlaps(path, other);
  // A write that was lost goes out after later ones of this tab, and must not undo them: what they replaced is left out,
  // and what they put inside of it is set again.
  function sendAgain(write) {
    const later = written.filter((other) => other.no > write.no && !other.code).flatMap((other) => other.ops);
    const left = write.ops.filter((op) => !later.some(({ path }) => covers(path, op.path)));
    write.ops = [...left, ...later.filter(({ path }) => left.some((op) => covers(op.path, path)))];
    send(write);
  }

  // What the page wrote before the room answered, about a record the file does not have, adds what the room does not have
  // either. Or a poll goes back to 0 because one person's connection was slow.
  function addOnly() {
    const isThere = (op) => at(store.authoritative, op.path) !== undefined;
    const early = [...waiting].filter((write) => write.early);
    for (const write of early) write.ops = write.ops.filter((op) => !isThere(op));
    const dropIds = store.pendingEntries().filter(({ id, op }) => isThere(op) && early.some(({ first, last }) => id >= first && id <= last)).map(({ id }) => id);
    if (dropIds.length) store.rebase(store.authoritative, { dropIds });
  }

  function send(write) {
    write.first = store.mark + 1;
    try {
      if (where === "viewer") write.code = "permission_denied";
      else store.handle.update(() => {
        for (const op of write.ops) op.op === "del" ? store.handle.delete(op.path) : store.handle.set(op.path, op.value);
      });
    } catch {
      // The page changed an entry of a list that is shorter by now.
      write.code = "conflict";
    }
    write.last = store.mark;
    settleWrites();
  }

  // A write is done when none of its changes waits any more. It is kept when somebody put them in order, and goes out
  // again when nobody knows: the request was lost, and the room has no record of it. To set a value twice does no harm.
  function settleWrites() {
    const open = new Set(store.pendingEntries().map((entry) => entry.id));
    for (const write of [...waiting]) {
      if (write.last === null || [...open].some((id) => id >= write.first && id <= write.last)) continue;
      const code = write.code ?? refusals.find(({ from, through }) => from <= write.last && through >= write.first)?.code;
      if (!code && write.last > ordered && !holds(write.ops)) {
        write.last = null;
        queueMicrotask(() => sendAgain(write));
        continue;
      }
      waiting.delete(write);
      if (!code) write.resolve();
      else {
        write.code = code;
        seen.set(write.key, withoutOps(seen.get(write.key), write.before, write.ops));
        write.reject(failure(code, SAID[code]));
      }
    }
    const [oldest] = waiting;
    while (written.length && !(oldest?.no <= written[0].no)) written.shift();
    if (!waiting.size) refusals.length = 0;
    if (waiting.size) window.addEventListener("beforeunload", askFirst);
    else window.removeEventListener("beforeunload", askFirst);
  }

  const refuse = (code, from = 0, through = store.mark) => refusals.push({ code, from, through });
  store.onDelivery(({ phase, code, from, through }) => {
    if (phase === "echoed" || phase === "landed") ordered = Math.max(ordered, through);
    if (phase === "refused") refuse(REFUSED[code] ?? "conflict", from, through);
  });
  store.onRebase(() => {
    if (where === "starting") addOnly();
    settleWrites();
    tell();
  });
  store.handle.on("change", tell);

  function become(next) {
    if (where === next) return;
    where = next;
    if (next === "browser") keepHere();
    if (next === "viewer") {
      refuse("permission_denied");
      store.rebase(store.authoritative, { through: store.mark });
    }
    known();
    tell();
  }

  // Nobody else will keep what is added here. It goes on top of the file as single changes, so that a newer copy of the
  // file shows both.
  function keepHere() {
    const file = cloneJson(store.authoritative);
    const shelf = opsShelf();
    const show = () => store.rebase(withOps(file, shelf.read()), { through: store.mark });
    const keep = (ops) => {
      try {
        shelf.add(ops);
        ordered = store.mark;
        tellKeptHere();
      } catch (error) {
        refuse(error?.name === "QuotaExceededError" ? "quota_exceeded" : "unavailable");
      }
      show();
    };
    const early = store.pending;
    if (early.length) keep(early);
    else show();
    store.onLocal(keep);
    window.addEventListener("storage", (event) => { if (event.key === shelf.key) show(); });
  }

  const waits = (area, key) => !PERSONAL.test(key) && store.pending.some((op) => overlaps(op.path, [area, key]));
  const value = (area, key) => (PERSONAL.test(key) ? personal.read()[area + "/" + key] : at(store.value, [area, key]));
  // What the page may have started from when it writes a record.
  function basesOf(area, name) {
    const now = value(area, name);
    const key = area + "/" + name;
    const known = now === undefined ? [] : [seen, maybeSeen].filter((map) => map.has(key)).map((map) => map.get(key));
    return known.length ? known : [now];
  }

  async function write(area, name, next) {
    const key = area + "/" + name;
    if (PERSONAL.test(name)) {
      try {
        personal.set(key, next);
      } catch (error) {
        const code = error?.name === "QuotaExceededError" ? "quota_exceeded" : "unavailable";
        throw failure(code, SAID[code]);
      }
      tell();
      return;
    }
    const now = value(area, name);
    if (now === undefined && next === undefined) return;
    // The page started from the one that makes the fewest changes. When both do, nobody's change is taken back.
    const { before, ops } = basesOf(area, name).map((base) => ({ before: base, ops: changesOf([area, name], base, next) })).reduce((best, each) => (each.ops.length < best.ops.length ? each : best));
    if (next !== undefined && sizeOf(store.value) + sizeOf(next) - (now === undefined ? 0 : sizeOf(now)) > STORE_BYTES) throw failure("quota_exceeded", SAID.quota_exceeded);
    seen.set(key, next === undefined ? undefined : cloneJson(next));
    maybeSeen.delete(key);
    if (!ops.length) return;
    const early = where === "starting" && at(store.authoritative, [area, name]) === undefined;
    const write = { no: (count += 1), key, ops, before, early, last: null };
    const done = new Promise((resolve, reject) => { Object.assign(write, { resolve, reject }); });
    waiting.add(write);
    written.push(write);
    send(write);
    await done;
  }

  // The room puts all claims in one order, and the oldest one counts. So of two people who take the last place at the
  // same moment, only one is told that it is theirs.
  const claimsOn = (path) => Object.entries(store.value.locks ?? {}).filter(([, claim]) => claim.path === path && claim.until > Date.now());
  function dropClaims(before) {
    for (const [key, claim] of Object.entries(store.value.locks ?? {})) if (claim.until <= before) write("locks", key, undefined).catch(() => {});
  }
  async function lock(path, holder, ms) {
    await answered;
    const answer = ([, claim], acquired) => ({ acquired, expiresAt: new Date(claim.until).toISOString(), ...(acquired && { holder }), version: 0 });
    const [held] = claimsOn(path);
    if (held && held[1].holder !== holder) return answer(held, false);
    const key = held?.[0] ?? "l" + newId();
    const mine = { path, holder, until: Date.now() + ms };
    await write("locks", key, mine);
    const [first] = claimsOn(path);
    if (first?.[0] !== key) {
      write("locks", key, undefined).catch(() => {});
      return answer(first ?? [key, mine], false);
    }
    setTimeout(() => dropClaims(mine.until), ms);
    // Whoever closed the page left a claim behind.
    dropClaims(mine.until - ms - LONGEST_LOCK_MS);
    return answer([key, mine], true);
  }

  return {
    store,
    become,
    /** Tells who looks at the page, `{ id, owner, writable, people }`, once the host said it. Only the first answer counts. */
    meet,
    met,
    get where() {
      return where;
    },
    /** Whether a write still waits for its answer. */
    get unfinished() {
      return waiting.size > 0;
    },
    /** Resolves when it is known who keeps the data, and a second after the page opened at the latest. */
    soon: () => answered,
    keys: (area) => [
      ...Object.keys(store.value[area] ?? {}),
      ...Object.keys(personal.read()).filter((key) => key.startsWith(area + "/")).map((key) => key.slice(area.length + 1)),
    ],
    has: (area, key) => value(area, key) !== undefined,
    read(area, key) {
      const found = value(area, key);
      return found === undefined ? undefined : cloneJson(found);
    },
    /** The page was given the record `path`. Not `sure`: it came while the page had a write under way. */
    gave(path, found, sure) {
      const key = "docs/" + path;
      if (sure) maybeSeen.delete(key);
      (sure ? seen : maybeSeen).set(key, found);
    },
    /** The record as the page knows it. */
    known: (path) => basesOf("docs", path)[0],
    waits,
    watch(watcher) {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    /** `next` undefined takes the record out. Resolves when the change is kept, and throws a `code` when it is not. */
    write,
    /** Holds the record `path` for `holder`, for `ms` at most, unless somebody else holds it. It stops nobody from writing. */
    lock,
  };
}
