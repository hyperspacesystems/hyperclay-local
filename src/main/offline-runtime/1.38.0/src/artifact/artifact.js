/**
 * The entry for dist/artifact.js, the first script of an HTML page that Claude made. It answers the calls such a page
 * makes, over a live data tag and the room of the host. It must not load anything that saves the page or turns on edit
 * mode: the page draws itself, and saving what it drew would double it.
 */
import { inAppWindow } from "../core/app-bridge.js";
import { complete, sampleHere } from "./ask.js";
import { createDb } from "./db.js";
import { joinHost } from "./host.js";
import { createUser } from "./people.js";
import { createShared, STORE, valueIn } from "./shared.js";
import { createStorage } from "./storage.js";

// null for every other name, as the page expects where a call cannot work.
function answers(shared) {
  const mayWrite = async () => {
    await shared.soon();
    return shared.where !== "viewer";
  };
  const all = {
    db: createDb(shared),
    user: createUser(shared, mayWrite),
    downloads: { save },
  };
  return async (name) => (name === "sample" ? sampleHere() : Object.hasOwn(all, name) ? all[name] : null);
}

// What a page brings itself under the same name counts instead.
const offer = (object, name, get) =>
  Object.defineProperty(object, name, { configurable: true, get, set: (value) => Object.defineProperty(object, name, { value, configurable: true, writable: true }) });

async function save({ filename = "download", data }) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

function install(line) {
  const dataTag = () => document.querySelector(`script[merge="${STORE}"][clay~="live"]`);
  const shared = createShared(dataTag());
  window.claude = { use: answers(shared) };

  // A page that can use an older call and a newer one tries the older one first. window.storage then looks every few
  // seconds, where db hears at once, and complete can neither stop nor show an answer while it comes. The names come from
  // the host, because the page's own scripts are not there yet.
  const named = line?.dataset.calls?.split(/\s+/);
  const uses = (name) => (named ? named.includes(name) : [...document.scripts].some((script) => new RegExp(`\\buse\\s*\\(\\s*["']${name}["']`).test(script.textContent)));
  const storage = createStorage(shared);
  offer(window, "storage", () => (shared.keys("kv").length || !uses("db") ? storage : undefined));
  offer(window.claude, "complete", () => (inAppWindow() && !uses("sample") ? complete : undefined));
  if (dataTag() || document.readyState !== "loading") return joinHost(shared);
  // Somebody put the tag further down. The browser has not read it yet, and it holds the only data a plain file has.
  document.addEventListener("DOMContentLoaded", () => {
    shared.store.rebase(valueIn(dataTag()));
    joinHost(shared);
  });
}

if (!window.claude) install(document.currentScript);
