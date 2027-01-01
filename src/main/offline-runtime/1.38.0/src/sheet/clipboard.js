import { colName, PASTED_STYLES, styleMap } from "./commit.js";
import { shiftFormula, transposeFormula } from "./refs.js";

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

// The two clipboard parts for an area of a Grid: tab-separated shown values, and a table whose
// cells carry their content, value, format and inline style, from which a paste rebuilds them
// (formulas moved by the distance to where they land). A cell an array fills has no content: it
// copies its value, or nothing when the copy holds the array's formula (`refill`), so the array
// fills it again where it lands.
function cellHtml(cell, extra = "", refill = false) {
  const attrs = [
    `data-content="${escapeHtml(JSON.stringify(cell.content ?? (refill ? null : cell.value) ?? null))}"`,
    `data-value="${escapeHtml(JSON.stringify(cell.value ?? null))}"`,
  ];
  if (cell.effectiveFmt !== null && cell.effectiveFmt !== undefined) {
    attrs.push(`data-fmt="${escapeHtml(cell.effectiveFmt)}"`);
  }
  if (cell.style !== null && cell.style !== undefined && cell.style !== "") {
    attrs.push(`data-style="${escapeHtml(cell.style)}"`, `style="${escapeHtml(cell.style)}"`);
  }
  return `<td ${attrs.join(" ")}${extra}>${escapeHtml(cell.text)}</td>`;
}

// `homeOf(r, c)` gives the row and column of the array formula whose results fill the cell, or null.
export function copyParts(grid, { top, left, bottom, right }, a1, { cut = false, skipRows = null, homeOf = null } = {}) {
  const rows = [];
  const kept = [];
  const refill = (r, c) => {
    const home = homeOf?.(r, c);
    return home != null && home[0] >= top && home[0] <= bottom && home[1] >= left && home[1] <= right && !skipRows?.has(home[0]);
  };
  for (let r = top; r <= bottom; r++) {
    if (skipRows?.has(r)) continue;
    kept.push(r);
    const cells = [];
    for (let c = left; c <= right; c++) cells.push(cellHtml(grid.cell(a1(r, c)), "", refill(r, c)));
    rows.push(`<tr data-sheet-row="${r - (kept[0] ?? top)}">${cells.join("")}</tr>`);
  }
  const mark = typeof cut === "string" ? ` data-sheet-cut="${escapeHtml(cut)}"` : cut ? " data-sheet-cut" : "";
  const html = `<table data-sheet-origin="${kept[0] ?? top},${left}"${mark}><tbody>${rows.join("")}</tbody></table>`;
  const text = skipRows?.size > 0
    ? kept
        .map((r) => grid.toDelimited(`${a1(r, left)}:${a1(r, right)}`, { delimiter: "\t", values: "shown" }).replace(/^""$/, ""))
        .join("\r\n")
    : grid.toDelimited(`${a1(top, left)}:${a1(bottom, right)}`, { delimiter: "\t", values: "shown" }).replace(/(^|\r\n)""$/, "$1");
  return { html, text };
}

// Several ranges copied as one block. `rows` and `cols` list the source rows and columns in
// order; each row and cell carries its offset from the first, so a paste shifts every formula
// by how far its own cell moved.
export function joinedParts(grid, rows, cols, a1, homeOf = null) {
  const lines = [];
  const [rowSet, colSet] = [new Set(rows), new Set(cols)];
  const refill = (r, c) => {
    const home = homeOf?.(r, c);
    return home != null && rowSet.has(home[0]) && colSet.has(home[1]);
  };
  const html = rows.map((r) => {
    lines.push(cols.map((c) => grid.toDelimited(`${a1(r, c)}:${a1(r, c)}`, { delimiter: "\t", values: "shown" }).replace(/^""$/, "")).join("\t"));
    const cells = cols.map((c) => cellHtml(grid.cell(a1(r, c)), ` data-sheet-col="${c - cols[0]}"`, refill(r, c)));
    return `<tr data-sheet-row="${r - rows[0]}">${cells.join("")}</tr>`;
  });
  return {
    html: `<table data-sheet-origin="${rows[0]},${cols[0]}"><tbody>${html.join("")}</tbody></table>`,
    text: lines.join("\r\n"),
  };
}

const colOffset = (td, j) => {
  const n = Number.parseInt(td?.getAttribute("data-sheet-col") ?? "", 10);
  return Number.isInteger(n) && n >= 0 ? n : j;
};

const parseJson = (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export function transposeMatrix(matrix, emptyValue = "") {
  const rowCount = matrix.length;
  const colCount = Math.max(0, ...matrix.map((row) => row.length));
  if (rowCount === 0 || colCount === 0) return [];
  return Array.from({ length: colCount }, (_, j) =>
    Array.from({ length: rowCount }, (_, i) => (j < matrix[i].length ? matrix[i][j] : emptyValue)),
  );
}

// A formula Google Sheets wrote on its clipboard (`data-sheets-formula`, relative R1C1) as A1 at the
// 0-based cell (r, c) it lands on: R[-1]C[2] is one row up and two columns right, R3C2 is $B$3, a
// bare R or C is the landing row or column, C[1]:C[1] and C[1] are the next column whole (B:B from
// A), R2:R2 and R2 are $2:$2, R2C1:C1 is $A$2:$A, and a reference off the sheet becomes #REF!. Text
// in quotes and quoted tab names are left as written. A reference A1 cannot write (a bare R or C
// alone, which may be a LET name, or a cell to a row) gives null for the whole formula.
const SIDE = String.raw`(?:\[-?\d+\]|\d+)?`;
const PART = `R${SIDE}C${SIDE}|R${SIDE}|C${SIDE}`;
const R1C1 = new RegExp(String.raw`("(?:[^"]|"")*"|'(?:[^']|'')*')|(^|[^A-Za-z0-9_.$])(${PART})(?::(${PART}))?(?![A-Za-z0-9_(])`, "g");
const R1C1_PART = /^(?:R(\[-?\d+\]|\d+)?)?(?:(C)(\[-?\d+\]|\d+)?)?$/;
export function googleFormula(f, r, c) {
  const side = (raw, here) => {
    if (raw === undefined) return { at: here, abs: false };
    if (raw.startsWith("[")) return { at: here + Number(raw.slice(1, -1)), abs: false };
    return { at: Number(raw) - 1, abs: true };
  };
  const read = (text) => {
    const [, rowRaw, hasCol, colRaw] = R1C1_PART.exec(text);
    return { row: text.startsWith("R") ? side(rowRaw, r) : null, col: hasCol ? side(colRaw, c) : null };
  };
  const colText = (col) => `${col.abs ? "$" : ""}${colName(col.at)}`;
  const rowText = (row) => `${row.abs ? "$" : ""}${row.at + 1}`;
  const one = (part) => `${part.col ? colText(part.col) : ""}${part.row ? rowText(part.row) : ""}`;
  let unread = false;
  const converted = f.replace(R1C1, (match, quoted, before, first, second) => {
    if (quoted !== undefined) return quoted;
    const from = read(first);
    const cell = Boolean(from.row && from.col);
    const to = second !== undefined ? read(second) : cell || first.length === 1 ? null : from;
    const sides = [from.row, from.col, to?.row, to?.col].filter(Boolean);
    if (sides.some((s) => s.at < 0)) return `${before}#REF!`;
    const fits = to === null ? cell : cell ? to.col : from.col ? to.col && !to.row : !to.col;
    if (!fits) {
      unread = true;
      return match;
    }
    return `${before}${one(from)}${to === null ? "" : `:${one(to)}`}`;
  });
  return unread ? null : converted;
}

// A table another app copied as full rows: each place holds its cell, or null where a merged cell
// beside or above covers it.
function cellPlaces(table) {
  const lines = [...table.rows].map(() => []);
  [...table.rows].forEach((tr, i) => {
    let j = 0;
    for (const td of tr.cells) {
      while (lines[i][j] !== undefined) j += 1;
      const tall = Math.min(td.rowSpan || lines.length, lines.length - i);
      const wide = Math.min(td.colSpan, 1000);
      for (let r = i; r < i + tall; r++) for (let c = j; c < j + wide; c++) lines[r][c] = null;
      lines[i][j] = td;
      j += wide;
    }
  });
  return lines.map((line) => Array.from(line, (td) => td ?? null));
}

// A cell's words as a page shows them, on one line.
function shownText(td) {
  if (!td) return "";
  for (const br of td.querySelectorAll("br")) br.replaceWith(" ");
  return td.textContent.replace(/\s+/g, " ").trim();
}

const inOrder = (i) => i;

// The block a paste writes at (r, c), or null when the HTML holds no single table. `at.down(i)` is
// how many rows below r the i-th line lands, when a filter hides rows between. Our own table
// gives { kind: "ours", block, origin }: items { content, fmt, style } (or { fmt, style } when
// `formatOnly`), with formulas moved by the distance from the source, or plain values when
// `valuesOnly`. A foreign table gives { kind: "foreign", block, styles } of its shown texts, with
// `laid`, each place's words, when merged cells leave places empty, plus
// `formulas` when Google Sheets wrote any: each cell's formula in A1 at the cell it lands on, or
// null (none with `valuesOnly` or `transpose`), with `sources`, Google's own R1C1 text of each, for
// one formula pasted over a larger selection, and `unread`, how many formulas it could not read
// and left as their shown values, when there are any. `transpose` swaps rows and columns and moves each
// formula by the distance from its source cell to its transposed target cell. A cut gives `cut:
// true` and its `stamp` (or null for a
// cut that emptied its cells already); `asCopy` reads a cut as a copy.
export function pasteBlock(html, at, { valuesOnly = false, transpose = false, formatOnly = false, asCopy = false } = {}) {
  if (!html) return null;
  const down = at.down ?? inOrder;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const tables = [...doc.body.querySelectorAll("table")].filter((t) => !t.parentElement.closest("table"));
  if (tables.length !== 1) return null;
  const table = tables[0];
  const rows = [...table.rows].map((tr) => [...tr.cells]);
  if (rows.length === 0) return null;
  if (rows.every((cells) => cells.length === 0)) return null;
  const offsets = [...table.rows].map((tr, i) => {
    const n = Number.parseInt(tr.getAttribute("data-sheet-row") ?? "", 10);
    return Number.isInteger(n) && n >= 0 ? n : i;
  });
  const rawOrigin = table.getAttribute("data-sheet-origin");
  if (!rawOrigin || !/^\d+,\d+$/.test(rawOrigin)) {
    const places = cellPlaces(table);
    const foreign = places.map((cells) => cells.map((td) => td?.textContent ?? ""));
    // Inline styles another app wrote on its cells (Google Sheets writes bold, colors and
    // alignment there), without the font and size it writes on every cell.
    const styled = places.map((cells) => cells.map((td) => styleMap(td?.getAttribute("style"), PASTED_STYLES)));
    const styles = styled.some((line) => line.some((map) => Object.values(map).some((value) => value !== null))) ? styled : null;
    let unread = 0;
    const sources = places.map((cells) => cells.map((td) => (td?.getAttribute("data-sheets-formula")?.startsWith("=") ? td.getAttribute("data-sheets-formula") : null)));
    const formulas = valuesOnly || transpose ? null : sources.map((line, i) => line.map((f, j) => {
      const moved = f === null ? null : googleFormula(f, at.r + down(i), at.c + j);
      if (f !== null && moved === null) unread += 1;
      return moved;
    }));
    const kept = { ...(formulas?.some((line) => line.some((f) => f !== null)) ? { formulas, sources } : {}), ...(unread > 0 ? { unread } : {}) };
    const spans = places.some((cells) => cells.includes(null));
    return { kind: "foreign", block: transpose ? transposeMatrix(foreign, "") : foreign, styles: transpose ? null : styles, ...(spans ? { laid: places.map((cells) => cells.map(shownText)) } : {}), ...kept };
  }
  const [or, oc] = rawOrigin.split(",").map(Number);
  const cut = table.hasAttribute("data-sheet-cut") && !asCopy;
  const stamp = table.getAttribute("data-sheet-cut") || null;
  const one = rows.length === 1 && rows[0].length === 1;

  const buildItem = (td, srcR, srcC, dstR, dstC) => {
    if (!td) {
      if (valuesOnly) return null;
      const emptyStyle = styleMap(null);
      return formatOnly ? { fmt: null, style: emptyStyle } : { content: null, fmt: null, style: emptyStyle };
    }
    if (valuesOnly) return parseJson(td.getAttribute("data-value"));
    const fmt = td.getAttribute("data-fmt");
    const style = styleMap(td.getAttribute("data-style"));
    if (formatOnly) return { fmt, style };
    const content = parseJson(td.getAttribute("data-content"));
    const [dr, dc] = cut ? [0, 0] : [dstR - srcR, dstC - srcC];
    const formula = !one && content !== null && typeof content === "object" && typeof content.f === "string";
    const moved = !formula
      ? content
      : transpose && !cut
        ? { f: transposeFormula(content.f, { r: srcR, c: srcC }, { r: dstR, c: dstC }) }
        : { f: shiftFormula(content.f, dr, dc) };
    return { content: moved, fmt, style };
  };

  let block;
  if (!transpose) {
    block = rows.map((cells, i) => cells.map((td, j) => buildItem(td, or + offsets[i], oc + colOffset(td, j), at.r + down(i), at.c + j)));
  } else {
    const rowCount = rows.length;
    const colCount = Math.max(0, ...rows.map((cells) => cells.length));
    block = Array.from({ length: colCount }, (_, j) =>
      Array.from({ length: rowCount }, (_, i) => buildItem(rows[i]?.[j] ?? null, or + offsets[i], oc + colOffset(rows[i]?.[j], j), at.r + down(j), at.c + i)),
    );
  }
  return { kind: "ours", block, origin: cut ? { r: at.r, c: at.c } : { r: or, c: oc }, cut, stamp };
}

// One cell's item repeated over a larger selection, as a one-cell paste fills it.
export function fillBlock(block, rows, cols) {
  if (block.length !== 1 || block[0].length !== 1 || (rows === 1 && cols === 1)) return block;
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => block[0][0]));
}

// A block repeated over a selection that is a whole number of copies of it, as Sheets pastes a
// copied row into ten selected rows. A formula in each copy moves by that copy's distance.
export function tileBlock(block, rows, cols, down = inOrder) {
  const h = block.length;
  const w = block[0]?.length ?? 0;
  if (h === 0 || w === 0 || rows % h !== 0 || cols % w !== 0 || (rows === h && cols === w)) return block;
  return Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => {
      const item = block[i % h][j % w];
      const dr = down(i) - down(i % h);
      const dc = j - (j % w);
      const f = item?.content && typeof item.content === "object" && typeof item.content.f === "string" ? item.content.f : null;
      return f === null || (dr === 0 && dc === 0) ? item : { ...item, content: { f: shiftFormula(f, dr, dc) } };
    }),
  );
}

// A one-cell formula repeated over a larger selection, moved from the source origin to each target.
export const fillFormula = (rawF, fmt, dr, dc, rows, cols, style = undefined, down = inOrder) =>
  Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => {
      const item = { content: { f: shiftFormula(rawF, dr + down(i), dc + j) }, fmt };
      if (style !== undefined) item.style = style;
      return item;
    }),
  );
