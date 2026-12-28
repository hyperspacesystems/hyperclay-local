// Hiding rows and columns by hand (F5). A hidden row or column keeps its cells and its place: the
// file marks its <tr> or <col> `hidden` through `changeRows` and `changeCols`, one undo entry per
// step. A row a filter hid is this viewer's view and is never touched here, so Unhide shows only
// what a person hid, and clearing a filter leaves a row hidden by hand hidden.

import { spanLabel, tabTable } from "./commit.js";
import { selectCell, selectionBox } from "./selection.js";

const AXES = {
  rows: { t: "changeRows", one: "row" },
  cols: { t: "changeCols", one: "column" },
};

// Whether the row or column at an index was hidden by hand (not by a filter).
export function hiddenByHand(table, axis) {
  if (!table) return () => false;
  if (axis === "rows") return (i) => Boolean(table.rows[i]?.hidden);
  const cols = table.querySelectorAll(":scope > colgroup > col");
  return (i) => Boolean(cols[i]?.hidden);
}

export function createHiding({ workbook, getSel, viewOf, runFormat, applySelection, ensureReadyForAction, chrome }) {
  const write = (tab, axis, ids, hidden) =>
    runFormat((grid) => grid.dispatch({ v: 1, t: AXES[axis].t, sheet: tab, [axis]: ids.map((id) => ({ id, hidden })) }));

  // Hides what a person can see in a span (a row a filter hid stays the filter's) and moves the
  // selection to the first row or column shown after it (before it when nothing is left after
  // it). A tab always keeps one row and one column showing.
  function hideSpan(axis, first, last) {
    if (!ensureReadyForAction()) return;
    const sel = getSel();
    if (!sel) return;
    const view = viewOf(sel.tab);
    const ids = view[axis];
    const isHidden = axis === "rows" ? view.rowHidden : view.colHidden;
    if (!ids.some((_, i) => (i < first || i > last) && !isHidden(i))) {
      chrome.showNotice(`Keep at least one ${AXES[axis].one} showing.`);
      return;
    }
    const shown = ids.filter((_, i) => i >= first && i <= last && !isHidden(i));
    if (shown.length === 0) return;
    const row = view.rows.indexOf(sel.anchor.row);
    const col = view.cols.indexOf(sel.anchor.col);
    if (!write(sel.tab, axis, shown, true)) return;
    const after = viewOf(sel.tab);
    applySelection(axis === "rows" ? selectCell(after, getSel(), last + 1, col) : selectCell(after, getSel(), row, last + 1));
  }

  // Shows every row or column in a span that a person hid; returns whether there was one.
  function unhideSpan(axis, first, last) {
    if (!ensureReadyForAction()) return false;
    const sel = getSel();
    if (!sel) return false;
    const byHand = hiddenByHand(tabTable(workbook, sel.tab), axis);
    const ids = viewOf(sel.tab)[axis].filter((_, i) => i >= first && i <= last && byHand(i));
    return ids.length > 0 && write(sel.tab, axis, ids, false);
  }

  const selectedSpan = (axis) => {
    const sel = getSel();
    const box = sel ? selectionBox(viewOf(sel.tab), sel) : null;
    if (!box) return null;
    return axis === "rows" ? [box.top, box.bottom] : [box.left, box.right];
  };

  // ⌘⌥9 and ⌘⌥0 hide the selection's rows or columns; ⌘⇧9 and ⌘⇧0 show the hidden ones inside it.
  function hide(axis) {
    const span = selectedSpan(axis);
    if (span) hideSpan(axis, span[0], span[1]);
  }

  function unhide(axis) {
    const span = selectedSpan(axis);
    if (span) unhideSpan(axis, span[0], span[1]);
  }

  // A header menu's items for a span: Hide, and Unhide when the span holds rows a person hid.
  function menuItems(axis, { first, last }) {
    const sel = getSel();
    const byHand = hiddenByHand(sel ? tabTable(workbook, sel.tab) : null, axis);
    let from = -1;
    let to = -1;
    for (let i = first; i <= last; i++) {
      if (!byHand(i)) continue;
      if (from === -1) from = i;
      to = i;
    }
    const items = [{ id: `hide-${axis}`, label: `Hide ${spanLabel(axis, first, last)}`, onSelect: () => hideSpan(axis, first, last) }];
    if (from !== -1) items.push({ id: `unhide-${axis}`, label: `Unhide ${spanLabel(axis, from, to)}`, onSelect: () => unhideSpan(axis, from, to) });
    return items;
  }

  return { hide, unhide, unhideSpan, menuItems };
}
