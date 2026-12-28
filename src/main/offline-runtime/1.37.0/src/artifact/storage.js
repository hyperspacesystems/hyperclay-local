import { failure } from "./shared.js";

const MINE = "data/users/me/";

/** `window.storage`: strings by key, shared with everybody who opens the page or kept for this person alone. */
export function createStorage(shared) {
  const nameOf = (key, everybody) => (everybody ? "" : MINE) + key;
  return {
    async get(key, everybody = false) {
      if (everybody) await shared.soon();
      const value = shared.read("kv", nameOf(key, everybody));
      if (value === undefined) throw failure("not_found", `Nothing is stored under "${key}"`);
      return { key, value, shared: everybody };
    },
    async set(key, value, everybody = false) {
      if (typeof value !== "string") throw failure("invalid_argument", "window.storage keeps text");
      await shared.write("kv", nameOf(key, everybody), value);
      return { key, value, shared: everybody };
    },
    async delete(key, everybody = false) {
      await shared.write("kv", nameOf(key, everybody), undefined);
      return { key, deleted: true, shared: everybody };
    },
    async list(prefix = "", everybody = false) {
      if (everybody) await shared.soon();
      const keys = shared.keys("kv").filter((key) => key.startsWith(MINE) !== everybody).map((key) => (everybody ? key : key.slice(MINE.length)));
      return { keys: keys.filter((key) => key.startsWith(prefix)), prefix, shared: everybody };
    },
  };
}
