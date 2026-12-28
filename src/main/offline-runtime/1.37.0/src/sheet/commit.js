// The one way a typed value reaches the workbook. The tab, row and column are found again by id
// when the person commits, because a peer's merge or a rebuild can move rows or replace the
// table while the editor is open: the value lands in the cell the person chose, or nowhere.

const childOf = (el, test) => {
  for (let node = el?.firstElementChild ?? null; node !== null; node = node.nextElementSibling) if (test(node)) return node;
  return null;
};

export function tabTable(root, tab) {
  const section = childOf(root, (el) => el.localName === "section" && el.hasAttribute("item") && el.getAttribute("data-id") === tab);
  return childOf(section, (el) => el.localName === "table" && el.hasAttribute("grid"));
}

export function rowIndex(table, id) {
  let i = 0;
  for (const section of [table.tHead, ...table.tBodies]) {
    if (!section) continue;
    for (const tr of section.rows) {
      if (tr.getAttribute("data-id") === id) return i;
      i += 1;
    }
  }
  return -1;
}

export function colIndex(table, id) {
  const group = childOf(table, (el) => el.localName === "colgroup");
  let i = 0;
  for (let col = group?.firstElementChild ?? null; col !== null; col = col.nextElementSibling) {
    if (col.localName !== "col") continue;
    if (col.getAttribute("data-id") === id) return i;
    i += 1;
  }
  return -1;
}

// The styles a cell can store, shorthands written out. The first 11 are the ones a cell pasted from
// another app brings: Google writes a font and a size on every cell, so those stay behind.
export const CELL_STYLES = [
  "font-weight",
  "font-style",
  "text-decoration",
  "color",
  "background-color",
  "text-align",
  "white-space",
  "border-top",
  "border-right",
  "border-bottom",
  "border-left",
  "font-family",
  "font-size",
  "vertical-align",
  "writing-mode",
  "text-orientation",
];
export const PASTED_STYLES = CELL_STYLES.slice(0, 11);
const BORDER_SIDES = CELL_STYLES.filter((name) => name.startsWith("border-"));
const STYLE_VALUE = /^(?:[a-zA-Z0-9#%.,+ -]|(?:rgb|rgba|hsl|hsla)\([0-9.,%+ -]*\))+$/;

// A cell's style as a value for every name in `names`, null where it has none, so writing the map
// onto a cell replaces the whole style it had.
export function styleMap(css, names = CELL_STYLES) {
  const out = Object.create(null);
  for (const name of names) out[name] = null;
  for (const part of String(css ?? "").split(";")) {
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const key = part.slice(0, colon).trim().toLowerCase();
    const value = part.slice(colon + 1).trim().replace(/\s+/g, " ");
    if (!STYLE_VALUE.test(value)) continue;
    const targets = key === "border" ? BORDER_SIDES : [key === "background" ? "background-color" : key];
    for (const name of targets) if (name in out) out[name] = value;
  }
  return out;
}

export function colName(c) {
  let name = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

export const a1 = (r, c) => `${colName(c)}${r + 1}`;

// "row 4", "rows 4 to 9", "column C", "columns C to E".
export function spanLabel(axis, first, last) {
  const [one, many, name] = axis === "rows" ? ["row", "rows", (i) => String(i + 1)] : ["column", "columns", colName];
  return first === last ? `${one} ${name(first)}` : `${many} ${name(first)} to ${name(last)}`;
}

// Today's date or the time now as a person in the file's region types it (`grid.region()`):
// "12/15/2026" or "3:07:45 PM" in the United States, "15.12.2026" or "15:07:45" in Germany. The
// grid reads it as a date or a time, as it reads typing.
export function nowText(date, time, { dateOrder, dateSep, clock }) {
  const pad = (n) => String(n).padStart(2, "0");
  if (!time) {
    const [d, m, y] = [date.getDate(), date.getMonth() + 1, date.getFullYear()];
    return dateOrder === "mdy" ? `${m}${dateSep}${d}${dateSep}${y}` : `${d}${dateSep}${m}${dateSep}${y}`;
  }
  const h = date.getHours();
  const rest = `:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  return clock === 12 ? `${h % 12 || 12}${rest} ${h < 12 ? "AM" : "PM"}` : `${h}${rest}`;
}

const FILLED = ":scope > section[item] > table[grid] td:not(:empty), :scope > section[item] > table[grid] td[f]";

// A new file takes the region its creator's browser names (design 3.12), before the first person
// write: a file with no region, no commit and no cell content yet. A browser language with no
// launch region takes the first one with the same language; one with neither, or the United
// States, writes nothing. The region is its own step, so one undo takes it back. Returns whether it
// set one.
export function claimRegion(root, grid, language) {
  const tag = window.Sap.grid.regionFor(language);
  if (tag === "en-US" || grid.region().tag !== "en-US") return false;
  if (/"(?:commit|parent)"/.test(root.querySelector(":scope > script[sheet-commit]")?.textContent ?? "")) return false;
  if (root.querySelector(FILLED) !== null) return false;
  grid.setRegion(tag);
  return true;
}

// Writes `text` into the cell { tab, row, col } as typed text (one `grid.set`, one action).
// Returns { ok: true, changed } or { ok: false, why } with why "gone" (the tab, row or column
// is no longer in the workbook) or "refused" (the Grid refused it; `error` says why). Text equal
// to the cell's own editor text changes nothing and makes no action.
export function commitCell(root, { tab, row, col }, text) {
  const table = tabTable(root, tab);
  const r = table ? rowIndex(table, row) : -1;
  const c = table ? colIndex(table, col) : -1;
  if (r === -1 || c === -1) return { ok: false, why: "gone" };
  const grid = window.Sap.grid(table);
  const ref = a1(r, c);
  if (grid.input(ref) === text) return { ok: true, changed: false };
  try {
    grid.set(ref, text);
  } catch (error) {
    if (error?.name !== "GridRefused") throw error;
    return { ok: false, why: "refused", error };
  }
  return { ok: true, changed: true };
}

// The Number format menu's entries, named by their United States codes. Four of them are presets a
// file keeps in its own region (`grid.region().codes`): Currency is euros and Date is dd.mm.yyyy in a
// German file, so the toolbar, the menu's check mark and its previews read a stored code back
// through the region.
export const NUMBER_FORMATS = [
  { id: "auto", label: "Automatic", fmt: null, group: 0 },
  { id: "text", label: "Plain text", fmt: "@", group: 0 },
  { id: "number", label: "Number", fmt: "#,##0.00", group: 1 },
  { id: "thousands", label: "Thousands", fmt: "#,##0", group: 1 },
  { id: "percent", label: "Percent", fmt: "0.00%", group: 1 },
  { id: "currency", label: "Currency", fmt: "$#,##0.00", group: 1 },
  { id: "date", label: "Date", fmt: "m/d/yyyy", group: 2 },
  { id: "long-date", label: "Long date", fmt: "mmmm d, yyyy", group: 2 },
  { id: "time", label: "Time", fmt: "h:mm AM/PM", group: 2 },
  { id: "datetime", label: "Date and time", fmt: "m/d/yyyy h:mm", group: 2 },
];

const PRESETS = { "$#,##0.00": "currency", "m/d/yyyy": "date", "m/d/yyyy h:mm": "datetime", "h:mm AM/PM": "time" };

// The code a menu entry (or a shortcut) writes in a region.
export function regionFmt(fmt, codes) {
  const key = PRESETS[fmt];
  return key && codes?.[key] ? codes[key] : fmt;
}

// The menu entry's code for a stored code: a region's preset reads as the entry it came from.
export function entryFmt(fmt, codes) {
  const norm = fmt === "" || fmt === undefined ? null : fmt;
  if (norm === null || !codes) return norm;
  for (const [us, key] of Object.entries(PRESETS)) if (codes[key] === norm) return us;
  return norm;
}

export function formatLabelOf(fmt, codes = null) {
  const us = entryFmt(fmt, codes);
  return NUMBER_FORMATS.find((entry) => entry.fmt === us)?.label ?? "Custom";
}

// The gear menu's Region row: the file's region (`grid.region()`, Google Sheets' Locale), stepped
// through the regions the engine keeps (`Sap.grid.vocabulary.regions`). The region sets how the
// file reads and shows dates, numbers and money, and which presets Currency and Date write.
export const REGION_ITEM_ID = "sheet.region";

export const REGION_NAMES = {
  "en-US": "United States",
  "en-GB": "United Kingdom",
  "en-IE": "Ireland",
  "en-CA": "Canada",
  "en-AU": "Australia",
  "en-NZ": "New Zealand",
  de: "Germany",
  fr: "France",
  es: "Spain",
  it: "Italy",
  nl: "Netherlands",
  "pt-BR": "Brazil",
};

// The region one step from `tag` in `regions`, wrapping at both ends.
export function steppedRegion(regions, tag, delta) {
  if (regions.length === 0) return tag;
  const at = Math.max(0, regions.indexOf(tag));
  return regions[(at + delta + regions.length) % regions.length];
}

export function regionItem(tag, step) {
  return {
    id: REGION_ITEM_ID,
    stepper: {
      label: "Region:",
      value: REGION_NAMES[tag] ?? tag,
      prev: () => step(-1),
      next: () => step(1),
      prevLabel: "Previous region",
      nextLabel: "Next region",
    },
  };
}
