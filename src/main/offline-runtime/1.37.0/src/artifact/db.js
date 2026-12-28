import { cloneJson, serializeLive } from "../live/ops.js";
import { newId } from "./id.js";
import { failure, isObject, LONGEST_LOCK_MS } from "./shared.js";

const alike = (test) => (a, b) => typeof a === typeof b && test(a, b);
const TESTS = {
  "==": (a, b) => a === b,
  "!=": (a, b) => a !== b,
  "<": alike((a, b) => a < b),
  "<=": alike((a, b) => a <= b),
  ">": alike((a, b) => a > b),
  ">=": alike((a, b) => a >= b),
  in: (a, b) => b.includes(a),
  "not-in": (a, b) => a !== undefined && !b.includes(a),
  "array-contains": (a, b) => Array.isArray(a) && a.includes(b),
  "array-contains-any": (a, b) => Array.isArray(a) && b.some((item) => a.includes(item)),
};
const KINDS = ["null", "boolean", "number", "string"];
const kindOf = (value) => (value === null ? "null" : typeof value);
const field = (value, name) => name.split(".").reduce((node, key) => node?.[key], value);
const invalid = (message) => failure("invalid_argument", message);

function pathOf(path, parity, what) {
  const parts = String(path).split("/");
  if (parts.some((part) => !part) || parts.length % 2 !== parity) throw invalid(`"${path}" is not the path of a ${what}`);
  return parts.join("/");
}

function recordOf(value) {
  let copy;
  try {
    copy = JSON.parse(JSON.stringify(value));
  } catch {}
  if (!isObject(copy)) throw invalid("A record is an object that JSON can hold");
  return copy;
}

// A page sends only what changes, such as one of the votes of a person: objects go into each other at every depth, and
// anything else takes the place of what was there.
const merged = (old, part) => (isObject(old) && isObject(part) ? Object.fromEntries([...Object.entries(old), ...Object.keys(part).map((key) => [key, merged(Object.hasOwn(old, key) ? old[key] : undefined, part[key])])]) : part);

/** `claude.use("db")`: records by path, in collections, over the shared data of the page. */
export function createDb(shared) {
  const metadata = (waits) => ({ fromCache: shared.where === "starting", hasPendingWrites: waits });

  function snapshotOf(path) {
    const value = shared.read("docs", path);
    return {
      id: path.split("/").at(-1),
      path,
      exists: value !== undefined,
      // A copy each time: a page changes what it is given and sends it back.
      data: () => (value === undefined ? undefined : cloneJson(value)),
      metadata: metadata(shared.waits("docs", path)),
      get ref() { return doc(path); },
    };
  }

  // Many pages skip a snapshot, or a whole list of them, while their own write is under way.
  function give(snapshot, sure = !snapshot.metadata.hasPendingWrites) {
    for (const one of snapshot.docs ?? [snapshot]) shared.gave(one.path, one.data(), sure);
    return snapshot;
  }

  // Calls `next` with what `take` finds, now and whenever that is something else. A write that is done counts: a page
  // that skips its own unfinished writes would hear nothing more.
  function watch(take, args) {
    const next = args.find((arg) => typeof arg === "function");
    if (!next) throw invalid("onSnapshot takes a function");
    let last = null;
    const look = () => {
      const snapshot = take();
      const text = serializeLive([snapshot.metadata, (snapshot.docs ?? [snapshot]).map((one) => [one.path, one.data() ?? null])]);
      if (text === last || !watching) return;
      last = text;
      give(snapshot);
      try {
        next(snapshot);
      } catch (error) {
        console.error(error);
      }
    };
    let watching = true;
    const off = shared.watch(look);
    queueMicrotask(look);
    return () => {
      watching = false;
      off();
    };
  }

  const read = async (take) => {
    await shared.soon();
    return give(take(), true);
  };

  function doc(path) {
    const at = pathOf(path, 0, "record");
    const take = () => snapshotOf(at);
    return {
      id: at.split("/").at(-1),
      path: at,
      get: () => read(take),
      async set(value, { merge = false } = {}) {
        const record = recordOf(value);
        if (merge) await shared.soon();
        return shared.write("docs", at, merge && shared.has("docs", at) ? merged(shared.known(at), record) : record);
      },
      async update(part) {
        const changes = recordOf(part);
        await shared.soon();
        if (!shared.has("docs", at)) throw invalid(`There is no record "${at}"`);
        return shared.write("docs", at, merged(shared.known(at), changes));
      },
      async acquire({ holder, ttlMs = 30_000 } = {}) {
        if (typeof holder !== "string" || !holder) throw invalid("acquire() takes the name of a holder");
        return shared.lock(at, holder, Math.min(Math.max(ttlMs, 1000), LONGEST_LOCK_MS));
      },
      delete: async () => shared.write("docs", at, undefined),
      onSnapshot: (...args) => watch(take, args),
    };
  }

  function query(path, steps) {
    const inside = (key) => key.startsWith(path + "/") && !key.slice(path.length + 1).includes("/");
    const take = () => {
      const docs = steps.reduce((found, step) => step(found), shared.keys("docs").filter(inside).map(snapshotOf));
      return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach((one) => fn(one)), metadata: metadata(docs.some((one) => one.metadata.hasPendingWrites)) };
    };
    const then = (step) => query(path, [...steps, step]);
    return {
      get: () => read(take),
      onSnapshot: (...args) => watch(take, args),
      where(name, test, wanted) {
        if (!Object.hasOwn(TESTS, test)) throw invalid(`where() does not know "${test}"`);
        return then((docs) => docs.filter((one) => TESTS[test](field(one.data(), name), wanted)));
      },
      orderBy: (name, direction = "asc") => then((docs) => docs.map((one) => [field(one.data(), name), one]).sort(([a], [b]) => {
        if (a === undefined || b === undefined) return (a === undefined) - (b === undefined);
        return (KINDS.indexOf(kindOf(a)) - KINDS.indexOf(kindOf(b)) || (a < b ? -1 : a > b ? 1 : 0)) * (direction === "desc" ? -1 : 1);
      }).map(([, one]) => one)),
      limit: (count) => then((docs) => docs.slice(0, count)),
    };
  }

  function collection(path) {
    const at = pathOf(path, 1, "collection");
    const one = (id = newId()) => doc(at + "/" + id);
    return {
      ...query(at, []),
      id: at.split("/").at(-1),
      path: at,
      doc: one,
      async add(value) {
        const ref = one();
        await ref.set(value);
        return ref;
      },
    };
  }

  return { doc, collection };
}
