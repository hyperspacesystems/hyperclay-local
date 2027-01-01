// What all pages of an app show, such as its name or its menu, for pages opened from disk. On the web these values are in
// the folder's site.json, and the host puts them on every page. A page from disk can neither read nor write that file, so a
// value that somebody changes is kept in this browser and each page takes it when it opens (core/site-edits.js).
//
// The folder that has site.json is the app, as on a host. A page without one shares nothing, so two apps that lie side by
// side in Downloads do not change each other.
//
// Kept for each value, both as JSON: `was`, what the pages' files say, and `value`, what it is now. A page whose file says
// something else is a newer one, or another app in the same place, and shows its own. The time of the file cannot tell: Safari
// gives the time of the load. `but` lists the pages that hold a value of their own which no other page can show.
import { isEditMode } from "../core/is-edit-mode.js";
import { captureForSave } from "../core/snapshot.js";
import { behindOn, problemWith, putShared, ready, settleShared, sharedIn, sharedOf, takeShared } from "../core/site-edits.js";
import { bytesUnsaved } from "../core/unsaved-warning.js";
import { autosaveActive } from "../lib/autosave-state.js";

// Pages in folders inside the app belong to it too. More levels than this would only look around on the person's disk.
const LEVELS = 4;
// A disk in the network can be slow, and a page that opens without its values would put older ones over newer ones later.
const WAIT_MS = 5000;

// A preload says whether a file is there, also where a page may not read it.
function isThere(href) {
  return new Promise((done) => {
    const link = document.createElement("link");
    const answer = (there) => { link.remove(); done(there); };
    link.setAttribute("clay", "no-save no-watch no-snapshot");
    link.rel = "preload";
    link.as = "fetch";
    link.onload = () => answer(true);
    link.onerror = () => answer(false);
    link.href = href;
    document.head.append(link);
  });
}

async function siteFile() {
  let folder = new URL(".", window.location.href);
  for (let level = 0; level < LEVELS; level += 1) {
    const file = new URL("site.json", folder);
    if (await isThere(file.href)) return file.pathname;
    const above = new URL("..", folder);
    if (above.href === folder.href) return null;
    folder = above;
  }
  return null;
}

/**
 * @param {object} page
 * @param {string} page.html - this page as its file has it
 * @param {(text: string) => string} page.withoutFiles - leaves out the bytes that the file has
 * @param {(text: string) => string} page.withFiles - puts them in again
 * @returns {Promise<object|null>} null when this page is not part of an app with shared values
 */
export async function openSite({ html: own, withoutFiles, withFiles }) {
  const file = await Promise.race([siteFile(), new Promise((done) => setTimeout(done, WAIT_MS, null))]);
  if (!file) return null;
  await ready;
  const key = "clay:demo:" + file;
  const here = window.location.pathname;
  const filed = sharedOf(own);
  let seen = null;

  function kept() {
    try {
      seen = localStorage.getItem(key);
      return JSON.parse(seen) ?? {};
    } catch {
      return {};
    }
  }
  function keep(all) {
    const text = JSON.stringify(all);
    try {
      localStorage.setItem(key, text);
      seen = text;
      return true;
    } catch {
      return false;
    }
  }
  const forHere = (all) => Object.fromEntries(Object.entries(all)
    .filter(([name, one]) => one?.was !== undefined && one.was === filed[name] && !one.but?.includes(here))
    .map(([name, one]) => [name, JSON.parse(withFiles(one.value))]));

  // Another tab or window of the app can have changed a value while the person was not in this one.
  function catchUp() {
    if (document.visibilityState !== "visible") return;
    const before = seen;
    const values = forHere(kept());
    if (seen === before) return;
    if (!isEditMode) putShared(values);
    // Taking a value saves the page, and here only the person says when.
    else if (!autosaveActive() && bytesUnsaved()) seen = before;
    else takeShared(values, captureForSave({ emitForSync: false }));
  }
  document.addEventListener("visibilitychange", catchUp);
  window.addEventListener("focus", catchUp);

  const site = {
    put: () => putShared(forHere(kept())),
    // What a host answers about shared values. The page's own copy is stored already and stays, whatever happens here.
    save(html) {
      const page = sharedIn(html);
      if (!page) return null;
      const all = kept();
      const written = [];
      const refused = [];
      for (const name of page.keys) {
        const code = problemWith(name, page.now[name], own);
        if (!code) {
          all[name] = { was: filed[name], value: withoutFiles(page.now[name]) };
          written.push(name);
        } else {
          refused.push({ key: name, code });
          if (all[name]) all[name].but = [...new Set([...(all[name].but ?? []), here])];
        }
      }
      if (page.keys.length && !keep(all)) {
        // The other pages go on showing what was kept before, and this page its own.
        const before = kept();
        const tooLarge = written.splice(0);
        for (const name of tooLarge) {
          if (before[name]) all[name] = { ...before[name], but: [...new Set([...(before[name].but ?? []), here])] };
          else delete all[name];
          refused.push({ key: name, code: "store-too-large" });
        }
        // Without room even for that, an older value would come over this page's own when it opens again.
        if (!keep(all)) {
          for (const name of tooLarge) delete all[name];
          keep(all);
        }
      }
      const current = behindOn(forHere(all), page);
      const behind = Object.keys(current).length > 0;
      return written.length || refused.length || behind ? { written, refused, ...(behind ? { current } : {}) } : null;
    },
    leave(html) {
      if (site.save(html)) settleShared(html);
    },
    forget: () => localStorage.removeItem(key),
  };
  return site;
}
