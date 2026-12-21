// Moving rows and columns (M10), as Sheets' Edit > Move: a header menu moves the selected rows up
// or down, or the selected columns left or right, past the next row or column a person can see,
// and dragging selected headers drops them where the line shows. A move is one `changeRows` or
// `changeCols` step that gives the records new order keys, so their cells, formulas, merges, rules,
// sizes and hidden marks go with them, and undo is one step. A move that would split a merge or a
// filter is refused with a notice.

import { colName, spanLabel } from "./commit.js";

export const MOVE_MERGE_MESSAGE = "This move would split merged cells. Unmerge them first.";
export const MOVE_FILTER_MESSAGE = "This move would split the filter. Move the whole filter range, or turn the filter off first.";

const AXES = {
  rows: { words: ["up", "down"], area: (first, last) => `${first + 1}:${last + 1}`, at: (i) => i + 1, move: "moveRows" },
  cols: { words: ["left", "right"], area: (first, last) => `${colName(first)}:${colName(last)}`, at: colName, move: "moveCols" },
};

// The ids in their order after the block [first, last] lands before index `before`.
function movedOrder(ids, first, last, before) {
  const block = ids.slice(first, last + 1);
  const rest = [...ids.slice(0, first), ...ids.slice(last + 1)];
  const at = before > last ? before - block.length : before;
  return [...rest.slice(0, at), ...block, ...rest.slice(at)];
}

// Whether a move leaves a filter's columns apart, or takes its header row, or the last row of a
// filter that ends above the sheet's end, away from the rest of its rows.
export function splitsFilter(view, axis, first, last, before, spec) {
  if (!spec) return false;
  if (axis === "cols") {
    const order = movedOrder(view.cols, first, last, before);
    const at = spec.cols.map((id) => order.indexOf(id)).filter((i) => i !== -1).sort((a, b) => a - b);
    return at.length > 0 && at[at.length - 1] - at[0] !== at.length - 1;
  }
  const top = view.rows.indexOf(spec.header);
  const bottom = spec.bottom === undefined ? view.rows.length - 1 : view.rows.indexOf(spec.bottom);
  if (top === -1 || bottom === -1) return false;
  const ends = spec.bottom === undefined ? [top] : [top, bottom];
  return ends.some((i) => i >= first && i <= last) && !(first <= top && last >= bottom);
}

// The index a block lands before when it steps past the next row or column a person can see, one
// way (`dir` -1 or 1); null at the edge.
function stepTarget(view, axis, first, last, dir) {
  const hidden = axis === "rows" ? view.rowHidden : view.colHidden;
  const count = view[axis].length;
  let i = dir < 0 ? first - 1 : last + 1;
  while (i >= 0 && i < count && hidden(i)) i += dir;
  if (i < 0 || i >= count) return null;
  return dir < 0 ? i : i + 1;
}

export function createMoving({ getSel, viewOf, runFormat, ensureReadyForAction, chrome, getFilter = () => null }) {
  // Moves rows or columns [first, last] to land before index `before`. The selection names the
  // moved records by id, so it goes with them.
  function moveSpan(axis, first, last, before) {
    if (before === null || (before >= first && before <= last + 1)) return false;
    if (!ensureReadyForAction()) return false;
    const sel = getSel();
    if (!sel) return false;
    if (splitsFilter(viewOf(sel.tab), axis, first, last, before, getFilter(sel.tab))) {
      chrome.showNotice(MOVE_FILTER_MESSAGE);
      return false;
    }
    const { area, at, move } = AXES[axis];
    return runFormat((grid) => {
      try {
        grid[move](area(first, last), at(before));
      } catch (error) {
        if (error?.code === "merge_cut") error.message = MOVE_MERGE_MESSAGE;
        throw error;
      }
    });
  }

  // A header menu's items for a span: Move up and Move down, or Move left and Move right, each
  // off at the edge.
  function menuItems(axis, { first, last }) {
    const sel = getSel();
    const view = sel ? viewOf(sel.tab) : null;
    const what = spanLabel(axis, first, last);
    return AXES[axis].words.map((word, i) => {
      const before = view ? stepTarget(view, axis, first, last, i === 0 ? -1 : 1) : null;
      return { id: `move-${axis}-${word}`, label: `Move ${what} ${word}`, disabled: before === null, onSelect: () => moveSpan(axis, first, last, before) };
    });
  }

  return { moveSpan, menuItems };
}
