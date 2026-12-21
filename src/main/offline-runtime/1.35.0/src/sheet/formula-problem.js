// The error card: what a formula's error means in one sentence, and at most one fix. Loaded the
// first time the selection lands on a formula error.

const PLAIN = {
  "#DIV/0!": "This formula divides by zero or by an empty cell.",
  "#NAME?": "This formula uses a function or name Sheet does not know.",
  "#N/A": "A lookup in this formula found no match.",
  "#VALUE!": "A value is the wrong kind, like text where a number goes.",
  "#REF!": "This formula refers to a cell that is gone.",
  "#NUM!": "This formula gives a number that is out of range.",
  "#ERROR!": "Sheet could not read this formula.",
};

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// `result` is the engine's result for the cell, `where(point)` names a { row, col } cell in A1 form,
// `clear` counts the cells holding something in a blocked array's area, `filled` says whether
// the cell it names holds another array's result, and `grow` ({ rows, cols }) is the most rows or
// columns the card adds, the most an array adds by itself.
// Returns { text, action } with action null or { kind: "clear" | "rows" | "cols", label, count },
// or null when the result is no error.
export function problemOf(result, { where = () => "", clear = 0, filled = false, grow = { rows: Infinity, cols: Infinity } } = {}) {
  if (result === null || typeof result !== "object" || typeof result.error !== "string") return null;
  if (result.reason === "spill-blocked") {
    const at = where(result.at);
    if (clear > 0) return { text: `Cells the results need already hold something, such as ${at}.`, action: { kind: "clear", label: `Clear ${count(clear, "cell", "cells")}` } };
    return { text: filled ? `Another formula already fills cells the results need, such as ${at}.` : `Cells the results need are merged, such as ${at}.`, action: null };
  }
  if (result.reason === "spill-edge") {
    const rows = result.rows > 0;
    const n = rows ? result.rows : result.cols;
    const what = rows ? count(n, "row", "rows") : count(n, "column", "columns");
    if (n > (rows ? grow.rows : grow.cols)) return { text: `The results need ${what} more than this tab has, more than Sheet adds at once.`, action: null };
    return { text: `The results need ${what} more than this tab has.`, action: { kind: rows ? "rows" : "cols", label: `Add ${what}`, count: n } };
  }
  if (result.reason === "circular") return { text: "This formula depends on its own result, directly or through other cells.", action: null };
  if (result.reason === "array-size") return { text: "The results would fill more than 200,000 cells.", action: null };
  if (result.reason === "workbook-size") return { text: "This file's formulas make too many results, so this formula stopped.", action: null };
  const text = PLAIN[result.error];
  return text === undefined ? null : { text, action: null };
}
