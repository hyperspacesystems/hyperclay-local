// Frozen rows and columns, and the grid lines of cells a row does not have, as rules for
// the row window's stylesheet. Frozen rows are the <thead> rows and frozen columns the
// first `freeze-cols` cells of every row: real cells, pinned with position: sticky.

// The letter strip's height and the number strip's width, which the overlay layer draws
// at the top and left of the scroll area. A pinned cell sticks just inside them.
export const GUTTER_W = 42;
export const HEADER_H = 24;

export function frozenCount(table, colCount) {
  const n = Number.parseInt(table.getAttribute?.("freeze-cols") ?? "", 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, colCount) : 0;
}

// An axis whose frozen size is over half the scroll area is not pinned on that screen.
// A scroll area with no size yet (a hidden tab) pins.
export function pinState({ headHeights = [], colWidths = [], viewHeight = 0, viewWidth = 0 }) {
  const height = headHeights.reduce((a, b) => a + b, 0);
  const width = colWidths.reduce((a, b) => a + b, 0);
  return {
    rows: height > 0 && (viewHeight <= 0 || height <= viewHeight / 2),
    cols: width > 0 && (viewWidth <= 0 || width <= viewWidth / 2),
    height,
    width,
  };
}

// Stacking: spilling text 1, frozen columns 2, frozen rows 3, the corner 4.
export function paneRules(scope, { top = 0, left = 0, headHeights = [], colWidths = [], rows = false, cols = false }) {
  const out = [];
  const n = colWidths.length;
  if (headHeights.length > 0) {
    out.push(`${scope}>thead>tr>td{position:${rows ? "sticky" : "static"};top:auto;z-index:3}`);
    let y = top;
    headHeights.forEach((height, i) => {
      if (rows) out.push(`${scope}>thead>tr:nth-child(${i + 1})>td{top:${y}px}`);
      y += height;
    });
  }
  if (n > 0) {
    if (cols) {
      out.push(`${scope}>*>tr>td:nth-child(-n+${n}){position:sticky;z-index:2}`);
      let x = left;
      colWidths.forEach((width, i) => {
        out.push(`${scope}>*>tr>td:nth-child(${i + 1}){left:${x}px}`);
        x += width;
      });
      out.push(`${scope}>thead>tr>td:nth-child(-n+${n}){z-index:4}`);
      out.push(`:where(${scope}>tbody>tr>td:nth-child(-n+${n})){background-color:var(--surface,Canvas)}`);
    }
    let last = n;
    while (last > 1 && colWidths[last - 1] === 0) last--;
    out.push(`${scope}>*>tr>td:nth-child(${last}){box-shadow:inset -2px 0 0 var(--line-3,GrayText)}`);
  }
  return out.length ? `@media screen{${out.join("")}}` : "";
}

// With separate borders a cell draws its own lines, and a row's missing trailing cells
// draw none (the writer drops trailing empty cells). The table's background draws the
// grid for the shown rows instead: one 1 px layer per column edge and per row edge,
// measured from the table's own box. A cell's border sits on the same pixel.
export function lineRules(scope, { colRights = [], rowBottoms = [] }) {
  const layers = [
    ...colRights.map((x) => ({ pos: `${x - 1}px 0`, size: "1px 100%" })),
    ...rowBottoms.map((y) => ({ pos: `0 ${y - 1}px`, size: "100% 1px" })),
  ];
  if (layers.length === 0) return "";
  const line = "linear-gradient(var(--line,GrayText),var(--line,GrayText))";
  return `@media screen{${scope}{background-image:${layers.map(() => line).join(",")};` +
    `background-position:${layers.map((l) => l.pos).join(",")};background-size:${layers.map((l) => l.size).join(",")};background-repeat:no-repeat}}`;
}
