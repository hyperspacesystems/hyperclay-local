// Column autocomplete: while a person types text, offer the one value from the same
// column's unbroken block around the cell that starts with what they typed.

export const AUTOCOMPLETE_ROWS = 2000;

// The text values above and below (r, c), nearest first, up to the first empty cell each
// way. Numbers and formulas are walked over and not offered.
export function columnValues(view, r, c, cap = AUTOCOMPLETE_ROWS) {
  const values = [];
  const seen = new Set();
  const take = (rr) => {
    const cell = view.cell(rr, c);
    if (!cell || cell.covered || cell.text === "") return false;
    if (typeof cell.content === "string" && !seen.has(cell.text)) {
      seen.add(cell.text);
      values.push(cell.text);
    }
    return true;
  };
  for (let rr = r - 1, n = 0; rr >= 0 && n < cap && take(rr); rr--, n++);
  for (let rr = r + 1, n = 0; rr < view.rows.length && n < cap && take(rr); rr++, n++);
  return values;
}

// The rest of the one value that continues `typed`, or "": nothing for blank text, a
// formula or a number, and nothing when two different values continue it.
export function suggest(typed, values) {
  if (typed.trim() === "" || typed.startsWith("=") || !Number.isNaN(Number(typed))) return "";
  const low = typed.toLowerCase();
  let found = null;
  for (const value of values) {
    const lowValue = value.toLowerCase();
    // A value typed in full is kept: a longer value it starts is not offered over it.
    if (lowValue === low) return "";
    if (value.length <= typed.length || !lowValue.startsWith(low)) continue;
    if (found !== null && found !== value) return "";
    found = value;
  }
  return found === null ? "" : found.slice(typed.length);
}
