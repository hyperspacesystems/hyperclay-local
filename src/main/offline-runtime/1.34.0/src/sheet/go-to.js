import { colIndexFromLetters } from "./refs.js";
import { ownerOf } from "./selection.js";

function splitSheetPrefix(text) {
  if (text.startsWith("'")) {
    let i = 1;
    let sheet = "";
    while (i < text.length) {
      if (text[i] === "'") {
        if (text[i + 1] === "'") {
          sheet += "'";
          i += 2;
          continue;
        }
        if (text[i + 1] !== "!") return null;
        return { sheet, coord: text.slice(i + 2) };
      }
      sheet += text[i];
      i += 1;
    }
    return null;
  }
  const bang = text.indexOf("!");
  if (bang === -1) return { sheet: null, coord: text };
  const sheet = text.slice(0, bang).trim();
  if (!sheet || sheet.includes("'")) return null;
  return { sheet, coord: text.slice(bang + 1) };
}

// The place a name box entry names: a cell, a range, whole columns or whole rows, on the active tab
// or on a tab named before "!" (quoted when its name needs it). Rows and columns are 0-based; null
// for text that names no place.
export function parseGoToRef(raw, tabs = [], activeTab = "") {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return null;
  const parts = splitSheetPrefix(trimmed);
  if (!parts || !parts.coord) return null;

  let tab = activeTab;
  if (parts.sheet !== null) {
    const want = parts.sheet.toLowerCase();
    const found = tabs.find((t) => (t.name ?? "").toLowerCase() === want);
    if (!found) return null;
    tab = found.id;
  }

  const coord = parts.coord.trim();
  let m = /^\$?([A-Za-z]{1,3})\$?([1-9]\d*)$/.exec(coord);
  if (m) {
    const c = colIndexFromLetters(m[1]);
    const r = Number(m[2]) - 1;
    if (c < 0 || !Number.isSafeInteger(r)) return null;
    return { tab, r0: r, c0: c, r1: r, c1: c, whole: null };
  }

  m = /^\$?([A-Za-z]{1,3})\$?([1-9]\d*):\$?([A-Za-z]{1,3})\$?([1-9]\d*)$/.exec(coord);
  if (m) {
    const ca = colIndexFromLetters(m[1]);
    const cb = colIndexFromLetters(m[3]);
    const ra = Number(m[2]) - 1;
    const rb = Number(m[4]) - 1;
    if (ca < 0 || cb < 0 || !Number.isSafeInteger(ra) || !Number.isSafeInteger(rb)) return null;
    return {
      tab,
      r0: Math.min(ra, rb),
      c0: Math.min(ca, cb),
      r1: Math.max(ra, rb),
      c1: Math.max(ca, cb),
      whole: null,
    };
  }

  m = /^\$?([A-Za-z]{1,3}):\$?([A-Za-z]{1,3})$/.exec(coord);
  if (m) {
    const ca = colIndexFromLetters(m[1]);
    const cb = colIndexFromLetters(m[2]);
    if (ca < 0 || cb < 0) return null;
    return { tab, r0: 0, c0: Math.min(ca, cb), r1: null, c1: Math.max(ca, cb), whole: "cols" };
  }

  m = /^\$?([1-9]\d*):\$?([1-9]\d*)$/.exec(coord);
  if (m) {
    const ra = Number(m[1]) - 1;
    const rb = Number(m[2]) - 1;
    if (!Number.isSafeInteger(ra) || !Number.isSafeInteger(rb)) return null;
    return { tab, r0: Math.min(ra, rb), c0: 0, r1: Math.max(ra, rb), c1: null, whole: "rows" };
  }

  return null;
}

// The name box's jump: selects the place `raw` names and gives the keys back to the cell editor at
// once, so what a person types right after Enter lands in that place. A place past the tab's last
// row or column grows the tab to hold it, in its own undo step, up to the rows and columns one step
// may add (`ctx.growLimit`). `ctx` is the interface's shared context.
export function goTo(ctx, raw) {
  const trimmed = String(raw ?? "").trim();
  const sel = ctx.getSel();
  const parsed = parseGoToRef(trimmed, ctx.tabs.list(), sel?.tab ?? ctx.tabs.activeId);
  if (!parsed) {
    ctx.chrome.showNotice(`Could not find "${trimmed}".`);
    return;
  }
  const hiddenName = ctx.hiddenTabName(parsed.tab);
  if (hiddenName !== null) {
    ctx.chrome.showNotice(`"${hiddenName}" is hidden. Show it from the hidden tabs list first.`);
    return;
  }
  let view = ctx.viewOf(parsed.tab);
  if (view.rows.length === 0 || view.cols.length === 0) return;
  const moreRows = parsed.whole === "cols" ? 0 : Math.max(0, parsed.r1 + 1 - view.rows.length);
  const moreCols = parsed.whole === "rows" ? 0 : Math.max(0, parsed.c1 + 1 - view.cols.length);
  if (moreRows > ctx.growLimit.rows || moreCols > ctx.growLimit.cols) {
    ctx.chrome.showNotice(`"${trimmed}" is too far past the end. The sheet adds up to ${ctx.growLimit.rows.toLocaleString("en-US")} rows and ${ctx.growLimit.cols} columns at a time.`);
    return;
  }
  ctx.chrome.hideNotice();
  const entered = parsed.tab !== sel?.tab;
  if (entered) ctx.tabs.show(parsed.tab);
  if (moreRows + moreCols > 0) {
    if (!ctx.growTab(parsed.tab, moreRows, moreCols)) return;
    view = ctx.viewOf(parsed.tab);
  }
  const lastR = view.rows.length - 1;
  const lastC = view.cols.length - 1;
  const r0 = parsed.r0;
  const c0 = parsed.c0;
  const r1 = parsed.whole === "cols" ? lastR : parsed.r1;
  const c1 = parsed.whole === "rows" ? lastC : parsed.c1;
  const anchor = parsed.whole === null ? ownerOf(view, r0, c0) : { r: r0, c: c0 };
  const nextSel = {
    tab: parsed.tab,
    anchor: { row: view.rows[anchor.r], col: view.cols[anchor.c] },
    focus: { row: view.rows[r1], col: view.cols[c1] },
  };
  if (parsed.whole !== null) nextSel.whole = parsed.whole;
  ctx.applyMove(nextSel, { announce: true, enteredTab: entered });
  ctx.editor.focus();
}
