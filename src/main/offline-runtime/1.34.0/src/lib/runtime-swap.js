// ClayJS's own code changed under an open tab: a watch build (scripts/watch.mjs) rewrote
// the folder clay.js loaded from. This compares the release the tab booted with the one on
// disk now and answers what the tab should do:
// - "stale": shared code this page runs changed, and only a reload brings it in;
// - "swap": only a swappable plugin's own files changed (`swap` in manifest.json);
// - null: nothing this page runs or can still load changed.
// The build records each file's owner (`own`) and its code without chunk names (`code`)
// in manifest.json, and a watch build keeps the records of earlier builds' files, so the
// files this tab booted with can still be looked up. A swap then hands the page from the
// copy it runs to the new one through an app version slot (lib/app-versions.js).
const OWNER = "clay:blockeditor";
const PAGE = "plugins/page.js";
const VIEW = "plugins/page-view.js";
const IMPORTING = Symbol.for("clay.swap.importing");
const CURRENT = Symbol.for("clay.blockeditor.current");
// The loader's mode switch handle (core/edit-mode.js), set only on a page that switches
// mode in place.
const liveSwitch = () => globalThis[Symbol.for("clay.liveSwitch")] ?? null;
// The file names this tab runs: the ones it booted with until a swap lands.
let running = null;
// Every file a swap runs is a chunk in the folder this tab booted from, imported by the
// chunked bootstrap's own `load` (scripts/build-chunks.mjs), so no module here computes
// an import. Only a page booted from chunks gets this far: check() answers "stale" for
// any other, the standalone bundle included.
let load = null;

/**
 * The logical paths a page runs or can still switch to, from its plugin names
 * (clay.plugins, clay.editPlugins) and the manifest: roots to compare, the swappable
 * groups it touches (a group counts whole, so an edit boot also covers its reader half),
 * and the plugin paths it never loads (optional), which the loader's thunks would reach.
 */
export function pagePlan(next, plugins, editPlugins) {
  const pathsOf = (list) => (list ?? []).flatMap((name) => next.plugins?.[name] ?? []);
  const running = [...new Set(pathsOf(plugins))];
  const planned = [...new Set([...running, ...pathsOf(editPlugins)])];
  const swapRoots = Object.values(next.swap ?? {}).filter((paths) => paths.some((path) => planned.includes(path))).flat();
  const roots = ["loader.js", ...(next.core ?? []), ...planned];
  const optional = Object.values(next.plugins ?? {}).flat().filter((path) => !roots.includes(path) && !swapRoots.includes(path));
  return { running, roots, swapRoots, optional };
}

/**
 * booted: logical path to file name, as this tab booted. next: the manifest.json on disk.
 * roots: the logical paths this tab ran or can switch to. swapRoots: the swappable plugin
 * paths among them. optional: plugin paths it never loads, skipped among the loader's
 * imports.
 */
export function verdict({ booted, next, roots, swapRoots = [], optional = [] }) {
  const files = next?.files ?? {};
  const from = [...new Set([...roots, ...swapRoots])];
  const walk = (names) => {
    const loader = names["loader.js"];
    const skip = new Set(optional.map((path) => names[path]).filter(Boolean));
    const seen = new Set();
    const stack = [];
    for (const root of from) {
      if (!names[root]) return null;
      stack.push(names[root]);
    }
    while (stack.length) {
      const file = stack.pop();
      if (seen.has(file)) continue;
      const record = files[file];
      if (!record) return null;
      seen.add(file);
      stack.push(...(record.imports ?? []));
      // The loader can import every plugin, and this tab runs only the ones in roots.
      stack.push(...(record.dynamicImports ?? []).filter((dep) => file !== loader || !skip.has(dep)));
    }
    return seen;
  };
  const before = walk(booted ?? {});
  const after = walk(next?.entries ?? {});
  if (!before || !after) return { kind: "stale" };
  const shared = (set) => [...set].filter((file) => !files[file].own).map((file) => files[file].code ?? file).sort().join("\n");
  if (shared(before) !== shared(after)) return { kind: "stale" };
  const fresh = [...after].filter((file) => !before.has(file) && files[file].own);
  return fresh.length ? { kind: "swap", owner: files[fresh[0]].own, fresh } : { kind: null };
}

// The names of the scripts this page loaded by their own tag straight from the folder at
// pathname `dir`: clay.js and the satellites (entries/*.js) beside it.
function scriptsIn(dir) {
  return [...document.querySelectorAll("script[src]")].flatMap((script) => {
    try {
      const path = new URL(script.getAttribute("src"), document.baseURI).pathname;
      return path.startsWith(dir) && !path.slice(dir.length).includes("/") ? [path.slice(dir.length)] : [];
    } catch {
      return [];
    }
  });
}

// The satellites this page loaded. The manifest sits in <folder>/m/ and the satellites in
// <folder>/.
function satelliteRoots(satellites = {}, base) {
  const loaded = new Set(scriptsIn(new URL("..", base).pathname));
  return Object.entries(satellites).filter(([name]) => loaded.has(name)).map(([, target]) => target);
}

/** What this tab should do about the ClayJS files that just changed on disk. */
export async function check() {
  // The chunked bootstrap keeps the release this tab booted. A dev host serving the module
  // tree can say where it answers for its source; any other module tree gets a reload.
  const booted = await window.clay?.__runtime;
  if (booted?.source) return fromSource(booted);
  if (!booted?.chunks) return { kind: "stale" };
  let next;
  try {
    const response = await fetch(new URL("manifest.json", booted.dir), { cache: "no-store" });
    if (!response.ok) return { kind: "stale" };
    next = await response.json();
  } catch {
    return { kind: "stale" };
  }
  const edit = running ? null : booted.edit ?? (await booted.loadEditHints?.().catch(() => null)) ?? null;
  const names = running ?? { ...booted.manifest.entries, ...edit?.entries };
  const plan = pagePlan(next, window.clay.plugins, window.clay.editPlugins);
  const roots = [...plan.roots, ...satelliteRoots(next.satellites, booted.dir)];
  const swapRoots = plan.swapRoots.filter((path) => names[path]);
  return { ...verdict({ booted: names, next, roots, swapRoots, optional: plan.optional }), names, next, load: booted.load };
}

// The stamp of the last answer a source host gave this tab: what changed after it is news.
let seen = null;

// A dev host serving ClayJS's source (scripts/source-swap.mjs) stamps the Block editor's
// own modules and answers in the shape the built manifest gives the swap.
async function fromSource(booted) {
  const url = new URL(booted.source, location.href);
  url.searchParams.set("since", String(seen ?? booted.stamp ?? 0));
  url.searchParams.set("plugins", (window.clay.plugins ?? []).join(","));
  url.searchParams.set("editPlugins", (window.clay.editPlugins ?? []).join(","));
  url.searchParams.set("satellites", scriptsIn(new URL(".", url).pathname).join(","));
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) return { kind: "stale" };
  const answer = await response.json();
  // This tab runs shared code older than the source until it reloads, so every later
  // change is asked about from before that one, and answers stale too.
  if (answer.kind === "stale") return { kind: "stale" };
  seen = answer.stamp;
  if (answer.kind !== "swap") return { kind: answer.kind ?? null };
  return { kind: "swap", names: running ?? answer.booted, next: answer.next, fresh: answer.fresh, load: booted.load };
}

// file-change.js already waited for each path to go quiet; this joins the paths of one build.
const DEBOUNCE_MS = 100;
let timer = null;

/** file-change.js hands over every notice for ClayJS's own code: one check per burst. */
export function noticed(path, emit) {
  clearTimeout(timer);
  timer = setTimeout(() => changed(path, emit), DEBOUNCE_MS);
}

// A page running changed shared code reloads to get it; a page running the Block editor
// swaps it in place.
async function changed(path, emit) {
  const outcome = await check().catch((err) => {
    console.warn("clayjs: could not compare ClayJS's files with the ones this page runs:", err);
    return { kind: "stale" };
  });
  if (outcome.kind === "stale") return emit({ path, kind: "stale" });
  if (outcome.kind !== "swap") return;
  try {
    await swapIn(outcome);
  } catch (err) {
    console.error("clayjs: the Block editor's new code could not load, so this page keeps the code it runs:", err);
    emit({ path, kind: "stale" });
  }
}

const reading = () => window.clay?.isEditMode !== true;
const article = () => document.querySelector("article[data-blockeditor]");
const openDetails = () => [...(article()?.querySelectorAll("details") ?? [])].map((el) => el.open);

function reopenDetails(states) {
  const all = [...(article()?.querySelectorAll("details") ?? [])];
  if (states?.length === all.length) all.forEach((el, i) => { el.open = states[i]; });
}

// The loader's entry for one half names this copy, so the next mode switch loads and
// starts it. A page that never switches mode in place has no handle and loads nothing
// later.
function point(path, file, mod = null) {
  const handle = liveSwitch();
  if (!handle) return;
  handle.modules[path] = () => load(file);
  if (mod) handle.loaded[path] = mod;
  else delete handle.loaded[path];
}

/**
 * Each half of the Block editor is a slot of its own (lib/app-versions.js), so a change
 * to one half leaves the other running. `adopted`: the copy already runs, so only what
 * stopping it must undo is registered; keepOld runs the old copy again as a plain start.
 * - The editor half (plugins/page.js) takes the page's saves, its edit session and
 *   clay.blockeditor, which keeps answering for the copy that runs now.
 * - The reader half (plugins/page-view.js) paints the article in view, from the file the
 *   last copy painted, with the same <details> open.
 */
function editorVersion(mod, name) {
  return (app, adopted = false) => {
    if (!adopted) {
      point(PAGE, name, mod);
      running[PAGE] = name;
      globalThis[CURRENT] = mod.page;
      mod.copy.start().catch((err) => console.error("clayjs: the Block editor's code could not take over saving:", err));
      if (liveSwitch() || !reading()) app.editSession(null, { participant: mod.modeParticipant() });
    }
    app.cleanup(() => mod.copy.retire());
  };
}

function readerVersion(mod, name) {
  return (app, adopted = false) => {
    if (!adopted) {
      point(VIEW, name, mod);
      running[VIEW] = name;
      if (reading()) {
        mod.start({ sync: app.memory.follows ?? false, represented: app.memory.represented ?? null });
        reopenDetails(app.memory.details);
      }
    }
    app.cleanup(() => {
      if (!reading()) return;
      // A reader that has not taken a file yet holds a receipt with no bytes, which the next
      // one could not paint: it starts from the served article instead.
      const represented = mod.represented();
      app.memory.represented = typeof represented?.bytes === "string" && represented.bytes ? represented : null;
      // The next reader follows the lane this one follows: the page's plugin list still names
      // sync after an exit stopped its lane.
      app.memory.follows = mod.follows();
      app.memory.details = openDetails();
      mod.stop();
    });
  };
}

// The new files a half reaches that this tab never ran.
function freshFrom(next, roots, fresh) {
  const seen = new Set();
  const stack = roots.map((path) => next.entries[path]);
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file) || !next.files[file]?.own) continue;
    seen.add(file);
    stack.push(...(next.files[file].imports ?? []), ...(next.files[file].dynamicImports ?? []));
  }
  return fresh.filter((file) => seen.has(file));
}

async function swapIn({ names, next, fresh, load: chunk }) {
  load = chunk;
  const handle = liveSwitch();
  running ??= { ...names };
  // A change anywhere below a half renames its entry file, whose name carries the hashes
  // of everything it imports.
  const changed = [PAGE, VIEW].filter((path) => next.entries[path] && next.entries[path] !== names[path]);
  // The running copy of each changed half: the loader's module, which the browser also
  // hands back for the same file.
  const held = async (path) => {
    if (handle) return handle.loaded[path] ?? null;
    const runs = path === PAGE ? !!window.clay.blockeditor : reading();
    return runs && names[path] ? load(names[path]) : null;
  };
  // Mode switches wait from here: an entry still loading the old copy finishes first, so its
  // copy is the one swapped, and none loads a file while the new ones import.
  const pick = async () => {
    const halves = [];
    for (const path of changed) {
      const old = await held(path);
      // A half this tab never loaded starts as the new copy whenever the page needs it.
      if (!old) {
        point(path, next.entries[path]);
        running[path] = next.entries[path];
      } else halves.push({ path, old });
    }
    if (!halves.length) return halves;
    // Every new file the swapped halves reach runs now, before the old copies stop, with
    // the flag that keeps a copy inert until its slot starts it, so a file that fails to
    // load leaves the old copy running.
    globalThis[IMPORTING] = OWNER;
    try {
      for (const file of freshFrom(next, halves.map(({ path }) => path), fresh)) await load(file);
    } finally {
      delete globalThis[IMPORTING];
    }
    return halves;
  };
  const halves = handle || !reading() ? await (await import("../core/mode-lifecycle.js")).holdTransitions(pick) : await pick();
  if (!halves.length) return;
  const { adoptRuntime, startRuntime } = await import("./app-versions.js");
  for (const { path, old } of halves) {
    const name = next.entries[path];
    const mod = await load(name);
    if (path === PAGE) {
      adoptRuntime(OWNER, editorVersion(old, names[PAGE]), [old.modeParticipant()]);
      await startRuntime(OWNER, editorVersion(mod, name));
    } else {
      adoptRuntime(`${OWNER}-view`, readerVersion(old, names[VIEW]));
      await startRuntime(`${OWNER}-view`, readerVersion(mod, name));
    }
  }
}
