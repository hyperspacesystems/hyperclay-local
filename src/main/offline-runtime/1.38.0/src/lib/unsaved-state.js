/**
 * unsaved-state.js: "this tab holds work its saved bytes cannot show".
 *
 * The close warning compares the page's bytes with the last save. Some work is
 * not in those bytes: text a live-sync merge replaced, kept in memory until the
 * person reviews it, or an editor's model ahead of the DOM it writes into. Its
 * owner registers a synchronous check here, and the close warning fires while
 * any check says pending. Checks run fresh each time, so a forgotten state can
 * never outlive what it describes, and a save never clears one.
 */
const sources = new Map();
let nextKey = 0;

export function registerUnsavedState({ id = '', isPending, flush = null, isKept = null }) {
  const key = ++nextKey;
  sources.set(key, { id, isPending, flush, isKept });
  let disposed = false;
  return {
    changed() {
      if (disposed) return;
      document.dispatchEvent(new CustomEvent('clay:unsaved-state-changed', {
        detail: { pending: pendingIds() },
      }));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      sources.delete(key);
    },
  };
}

// A check that throws counts as pending: unknown is not clean.
function isPending(source) {
  try {
    return !!source.isPending();
  } catch (err) {
    console.error(`[clay] unsaved-state check "${source.id}" threw`, err);
    return true;
  }
}

export function pendingIds() {
  return [...sources.values()].filter(isPending).map((s) => s.id);
}

export function hasUnsavedState() {
  for (const source of sources.values()) if (isPending(source)) return true;
  return false;
}

// Unsaved work this device already keeps where the next open of the page finds it (the
// block editor's journal): leaving loses none of it. A check that throws keeps nothing.
function isKept(source) {
  try {
    return typeof source.isKept === 'function' && !!source.isKept();
  } catch (err) {
    console.error(`[clay] unsaved-state check "${source.id}" threw`, err);
    return false;
  }
}

export function hasUnkeptState() {
  for (const source of sources.values()) if (isPending(source) && !isKept(source)) return true;
  return false;
}

// Ask every pending source that can finish on its own (a checkpoint, a queued
// upload, a sheet cell still being typed) to do so, and wait. A flush can leave
// work for another source (the cell's commit is a change its room then sends),
// so a source that turns pending is asked next, and one asked alongside others
// is asked once more while it stays pending; no source is asked a third time.
// The answer is each source's latest flush. Sources without a flush (an open
// composition) stay pending; they are listed in the answer, never waited on.
export async function flushUnsaved(context = {}) {
  const asked = new Map();
  const latest = new Map();
  const again = (s) => !asked.has(s) || (asked.get(s).times === 1 && asked.get(s).withOthers);
  for (;;) {
    const flushes = [...sources.values()].filter((s) => typeof s.flush === 'function' && again(s) && isPending(s));
    if (flushes.length === 0) return { ok: [...latest.values()].every(Boolean), pending: pendingIds() };
    for (const s of flushes) asked.set(s, { times: (asked.get(s)?.times ?? 0) + 1, withOthers: flushes.length > 1 });
    const results = await Promise.all(flushes.map((s) => Promise.resolve().then(() => s.flush(context)).catch(() => ({ ok: false }))));
    flushes.forEach((s, i) => latest.set(s, results[i]?.ok !== false));
  }
}

// One beforeunload let through, for a reload a person explicitly chose (such as two
// presses in the conflict notice or Reload in the save chip). Nothing else is switched
// off: the next close still warns.
let discardPermit = false;
export function reloadAfterDiscard({ isCurrent, reload }) {
  if (!isCurrent()) return false;
  discardPermit = true;
  // Browsers fire beforeunload for a reload on their own schedule; a permit still
  // unused a second later means the navigation did not happen.
  setTimeout(() => { discardPermit = false; }, 1000)?.unref?.();
  reload();
  return true;
}

export function consumeDiscardPermit() {
  if (!discardPermit) return false;
  discardPermit = false;
  return true;
}

// For the host's Quit, from the live plugin: "room" when a room on the host keeps the
// page, "soon" while a live change waits for its checkpoint save.
let liveState = () => null;
export const setLiveState = (check) => { liveState = check; };
export const pageLiveState = () => liveState();
export const notifySavesSoon = () => globalThis.document?.dispatchEvent(new CustomEvent('clay:saves-soon'));

if (typeof window !== 'undefined') {
  window.clay = window.clay || {};
  window.clay.registerUnsavedState = registerUnsavedState;
}
