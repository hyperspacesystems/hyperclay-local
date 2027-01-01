import { overlaps } from "../live/ops.js";
import { newId } from "./id.js";

const NOTICE = "What you type or add here stays only in this browser. Other people do not get it, and it is not in the file.";

// People keep these for years, so each says in which form it is.
const FORM = 1;

function shelf(name, empty) {
  const key = `clay-artifact:${location.pathname}:${name}`;
  return {
    key,
    read() {
      try {
        const { v, data } = JSON.parse(localStorage.getItem(key));
        return v === FORM ? data : empty;
      } catch {
        return empty;
      }
    },
    write: (data) => localStorage.setItem(key, JSON.stringify({ v: FORM, data })),
  };
}

/** What only this person sees. A file that everybody can open is no place for it. */
export function personalShelf() {
  const { read, write } = shelf("personal", {});
  return {
    read,
    set(key, value) {
      const { [key]: _, ...others } = read();
      write(value === undefined ? others : { ...others, [key]: value });
    },
  };
}

let mine;
/** An id for whoever uses this browser on this page, where the host names nobody. */
export function browserId() {
  const { read, write } = shelf("me", null);
  mine = read() ?? mine ?? newId();
  try {
    write(mine);
  } catch {}
  return mine;
}

/** The changes made on this page in this browser, one or two for each place that changed. */
export function opsShelf() {
  const { key, read, write } = shelf("shared", []);
  const covers = (path, other) => path.length <= other.length && overlaps(path, other);
  const added = (list, op) => {
    // "Set it, take it out again" is how an empty object is made (partsOf in shared.js), so a removal keeps the set.
    const made = op.op === "del" && list.some((old) => old.op === "set" && old.path.length === op.path.length && covers(op.path, old.path));
    return [...list.filter((old) => !covers(op.path, old.path)), ...(made ? [{ op: "set", path: op.path, value: null }] : []), op];
  };
  return { key, read, add: (ops) => write(ops.reduce(added, read())) };
}

// Chrome gives a script from another address no address of its own, so a relative import() finds nothing there.
const address = document.currentScript?.src;
// In a downloaded page this script is packed (src/pack/form.js), and nothing lies beside it.
const packed = address?.startsWith("data:");
const here = packed ? "https://clayjs.com/v1/" : address;
let told = false;
/** Says once that nobody else gets what is added here. ClayJS's toast is larger than this whole script, so it is fetched. */
export async function tellKeptHere() {
  if (told) return;
  told = true;
  try {
    const { toastPersistent } = await import(new URL("./src/ui/toast.js", here).href);
    toastPersistent(NOTICE, "info");
  } catch {
    if (packed) alert(NOTICE);
    else console.warn(NOTICE);
  }
}
