import { ROW_ESTIMATE, tableMetrics } from "./geometry.js";
import { GUTTER_W, HEADER_H } from "./panes.js";
import { colName, spanLabel } from "./commit.js";
import { FONT_MONO, FONT_SANS, TOKENS } from "../ui/bevel.js";
import { resolveTheme } from "../ui/theme.js";
import { mountEditorUI } from "../ui/editor-ui.js";

const GRIP_PX = 6;
const DRAG_PX = 4;
const MIN_COL_W = 8;
const MIN_ROW_H = 12;

const REF_COLORS = [
  { border: TOKENS.brass, fill: TOKENS["brass-soft"] },
  { border: TOKENS.teal, fill: TOKENS["teal-soft"] },
  { border: "light-dark(#6E4076, #C388CE)", fill: "light-dark(#F1E8F3, #2B1E33)" },
  { border: "light-dark(#9A4E1C, #D8844F)", fill: "light-dark(#F6E6DA, #2E1F16)" },
];

// The letters, the row numbers and the corner are pinned by the browser (position: sticky),
// as the frozen rows are, so a fast scroll never carries them away before the next draw.
// The layer spans the table, which is as far as they can travel; each strip starts where
// the table puts it and sticks at the scroll area's edge. Frozen columns' letters and frozen
// rows' numbers sit in a strip inside, pinned where the frozen cells are.
//
// Marks on cells (the selection, references, the cut, coworkers) are drawn the same way, in
// four panes laid over the table as its frozen cells are: the frozen rows' pane, the frozen
// columns', their corner, and the rest. A frozen pane sticks at its frozen cells' own offsets,
// so a mark on a frozen cell never trails it. The layer itself starts no stacking context, so
// the panes share the frozen cells' (z-index 2 to 4, from panes.js): the rest's pane (1) sits
// under them and a mark that scrolls beneath them is hidden by the cells, with no cut redrawn
// per frame. Everything else rides in the top layer (8), above the cells, as before.
const OVERLAY_CSS = `
.sheet-overlays {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  pointer-events: none;
  overflow: visible;
  font-family: ${FONT_MONO};
  font-variant-numeric: tabular-nums;
  color-scheme: inherit;
  --sheet-sunk: var(--sunk, var(--clay-ui-background, var(--sheet-fb-sunk, ${TOKENS.sunk})));
  --sheet-surface: var(--surface, var(--clay-ui-surface, var(--sheet-fb-surface, ${TOKENS.surface})));
  --sheet-muted: var(--muted, var(--clay-ui-muted-text, var(--sheet-fb-muted, ${TOKENS.muted})));
  --sheet-line-2: var(--line-2, var(--clay-ui-border, var(--sheet-fb-line-2, ${TOKENS["line-2"]})));
  --sheet-sel: var(--sel, var(--clay-ui-accent, var(--sheet-fb-sel, light-dark(#1D5B79, #5CA8CC))));
  --sheet-sel-fill: var(--sel-fill, light-dark(#E5F0F6, #182B3A));
  --sheet-sel-head: var(--sel-head, var(--sel-fill, light-dark(#D8E8F1, #1E3548)));
  --sheet-sel-line: var(--sel-line, light-dark(#ADCBE0, #2D4F6C));
  --sheet-brass: var(--brass, ${TOKENS.brass});
}
.sheet-overlays, .sheet-overlays * {
  box-sizing: border-box;
}
.sheet-overlays > *, .sheet-top-layer > * {
  grid-area: 1 / 1;
}
.sheet-top-layer {
  position: relative;
  z-index: 8;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  pointer-events: none;
}
.sheet-pane {
  position: relative;
  pointer-events: none;
  z-index: 1;
}
.sheet-pane[hidden] {
  display: none;
}
.sheet-pane[data-pane="left"] {
  position: sticky;
  justify-self: start;
  z-index: 2;
}
.sheet-pane[data-pane="top"] {
  position: sticky;
  align-self: start;
  z-index: 3;
}
.sheet-pane[data-pane="corner"] {
  position: sticky;
  align-self: start;
  justify-self: start;
  z-index: 4;
}
.sheet-marks {
  display: contents;
}
.sheet-cols-band, .sheet-rows-band, .sheet-frozen-band {
  position: relative;
  pointer-events: none;
}
.sheet-overlays[data-pin] :is(.sheet-cols-band, .sheet-rows-band, .sheet-frozen-band, .sheet-corner) {
  position: sticky;
}
.sheet-cols-band {
  top: 0;
  align-self: start;
  height: ${HEADER_H}px;
  z-index: 6;
}
.sheet-rows-band {
  left: 0;
  justify-self: start;
  width: ${GUTTER_W}px;
  z-index: 6;
}
.sheet-frozen-band {
  z-index: 7;
}
.sheet-frozen-band[hidden] {
  display: none;
}
.sheet-cols-band > .sheet-frozen-band {
  height: ${HEADER_H}px;
}
.sheet-rows-band > .sheet-frozen-band {
  width: ${GUTTER_W}px;
}
.sheet-overlays[data-pin] .sheet-cols-band > .sheet-frozen-band {
  left: ${GUTTER_W}px;
}
.sheet-overlays[data-pin] .sheet-rows-band > .sheet-frozen-band {
  top: ${HEADER_H}px;
}
.sheet-corner, .sheet-col-hdr, .sheet-row-hdr {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--sheet-sunk);
  color: var(--sheet-muted);
  font-family: ${FONT_MONO};
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  user-select: none;
  cursor: pointer;
  pointer-events: auto;
  border-right: 1px solid var(--sheet-line-2);
  border-bottom: 1px solid var(--sheet-line-2);
  z-index: 6;
}
.sheet-corner {
  position: relative;
  top: 0;
  left: 0;
  align-self: start;
  justify-self: start;
  width: ${GUTTER_W}px;
  height: ${HEADER_H}px;
  z-index: 7;
}
.sheet-corner[hidden], .sheet-col-hdr[hidden], .sheet-row-hdr[hidden] {
  display: none;
}
.sheet-col-hdr[data-active="true"], .sheet-row-hdr[data-active="true"] {
  background: var(--sheet-sel-head);
  color: var(--sheet-sel);
  font-weight: 600;
}
.sheet-row-hdr[data-active-next="true"] {
  border-bottom-color: var(--sheet-sel-line);
}
.sheet-col-grip {
  position: absolute;
  top: 0;
  right: 0;
  width: ${GRIP_PX}px;
  height: 100%;
  cursor: col-resize;
}
.sheet-row-grip {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: ${GRIP_PX}px;
  cursor: row-resize;
}
.sheet-resize-guide {
  position: absolute;
  pointer-events: none;
  background: var(--sheet-sel);
  z-index: 7;
}
.sheet-sel-fill {
  position: absolute;
  pointer-events: none;
  background: color-mix(in srgb, var(--sheet-sel-fill) 20%, transparent);
  border: 2px solid var(--sheet-sel);
  z-index: 2;
}
.sheet-active-ring {
  position: absolute;
  pointer-events: none;
  border: 2px solid var(--sheet-sel);
  z-index: 4;
}
.sheet-active-ring[data-editing="true"] {
  border-color: var(--sheet-brass);
  box-shadow: 0 2px 8px color-mix(in srgb, ${TOKENS.ink} 14%, transparent);
}
.sheet-ref-box {
  position: absolute;
  pointer-events: none;
  border: 2px dashed var(--ref-border);
  background: color-mix(in srgb, var(--ref-fill) 32%, transparent);
  z-index: 3;
}
.sheet-conflict-box {
  position: absolute;
  pointer-events: none;
  background: color-mix(in srgb, ${TOKENS["ox-soft"]} 65%, transparent);
  z-index: 2;
}
.sheet-fill-handle {
  position: absolute;
  width: 7px;
  height: 7px;
  background: var(--sheet-sel);
  border: 1px solid var(--sheet-surface);
  cursor: crosshair;
  pointer-events: auto;
  z-index: 5;
}
.sheet-touch-handle {
  position: absolute;
  pointer-events: auto;
  touch-action: none;
  z-index: 6;
}
.sheet-touch-handle::after {
  content: "";
  position: absolute;
  left: 16px;
  top: 16px;
  width: 12px;
  height: 12px;
  box-sizing: border-box;
  border-radius: 50%;
  background: var(--sheet-sel);
  border: 2px solid var(--sheet-surface);
}
.sheet-fill-preview,
.sheet-cut-mark {
  position: absolute;
  pointer-events: none;
  border: 1.5px dashed var(--sheet-sel);
  z-index: 5;
}
.sheet-chart-ring {
  position: absolute;
  pointer-events: none;
  border: 2px solid var(--sheet-sel);
  z-index: 8;
}
.sheet-chart-handle {
  position: absolute;
  width: 9px;
  height: 9px;
  background: var(--sheet-sel);
  border: 1.5px solid var(--sheet-surface);
  cursor: nwse-resize;
  pointer-events: auto;
  z-index: 9;
}
.sheet-link-chip {
  position: relative;
  align-self: start;
  justify-self: start;
  z-index: 7;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  background: var(--sheet-surface);
  color: ${TOKENS.ink};
  border: 1px solid ${TOKENS["line-3"]};
  font: 500 12px/1.3 ${FONT_SANS};
  pointer-events: auto;
  white-space: nowrap;
  box-shadow: 3px 3px 0 color-mix(in srgb, ${TOKENS.ink} 10%, transparent);
}
.sheet-link-chip[hidden] {
  display: none;
}
.sheet-link-chip span {
  font: 400 11.5px/1.2 ${FONT_MONO};
  color: ${TOKENS["ink-2"]};
}
.sheet-link-chip a {
  font: 600 12px/1.2 ${FONT_SANS};
  color: ${TOKENS.teal};
  text-decoration: underline;
  cursor: pointer;
}
.sheet-editor-slot {
  position: relative;
  align-self: start;
  justify-self: start;
  z-index: 6;
  pointer-events: none;
}
.sheet-filter-btn {
  position: absolute;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid var(--sheet-line, #C5CCD8);
  background: var(--sheet-surface);
  color: var(--sheet-sel);
  pointer-events: auto;
  cursor: pointer;
  z-index: 7;
}
.sheet-unhide-btn {
  position: absolute;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid var(--sheet-line-2);
  border-radius: 2px;
  background: var(--sheet-surface);
  color: var(--sheet-muted);
  pointer-events: auto;
  cursor: pointer;
  z-index: 7;
}
.sheet-unhide-btn:hover, .sheet-unhide-btn:focus-visible {
  color: var(--sheet-sel);
  border-color: var(--sheet-sel);
}
.sheet-filter-btn[data-active="true"] {
  background: var(--sheet-sel);
  color: var(--sheet-surface);
}
@media (pointer: coarse) {
  .sheet-filter-btn { width: 28px; height: 28px; }
}
.sheet-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
`;

// A box that scrolled under the frozen rows or columns is cut where they start
// (`box.clip`, from tableMetrics), so nothing is drawn on top of a frozen cell.
export function placeBox(el, origin, box) {
  el.style.left = `${box.left - origin.left}px`;
  el.style.top = `${box.top - origin.top}px`;
  el.style.width = `${box.width}px`;
  el.style.height = `${box.height}px`;
  const cut = box.clip && (box.clip.left > 0 || box.clip.top > 0) ? `inset(${box.clip.top}px 0 0 ${box.clip.left}px)` : "";
  if ((el.style.clipPath ?? "") !== cut) el.style.clipPath = cut;
}

const PANES = ["body", "left", "top", "corner"];
const AT_ORIGIN = { left: 0, top: 0 };
const holdsRows = (pane) => pane === "top" || pane === "corner";
const holdsCols = (pane) => pane === "left" || pane === "corner";

// The pane that draws cell (r, c).
export function paneOf(metrics, r, c) {
  const row = metrics.pinRows && r < metrics.headRows;
  const col = c < metrics.pinCols;
  return row ? (col ? "corner" : "top") : col ? "left" : "body";
}

// A span's box inside a pane, from where its cells sit with nothing pinned: a frozen pane
// starts where the table does on its frozen axis, the rest's where the layer does.
export function spanIn(metrics, origin, pane, [r0, c0, r1, c1]) {
  const a = metrics.scrolledBox(r0, c0);
  const b = metrics.scrolledBox(r1, c1);
  const left = holdsCols(pane) ? metrics.origin.left : origin.left;
  const top = holdsRows(pane) ? metrics.origin.top : origin.top;
  return { left: a.left - left, top: a.top - top, width: Math.max(0, b.left + b.width - a.left), height: Math.max(0, b.top + b.height - a.top) };
}

// A span cut at the frozen edges: one piece per pane it reaches, each with the span's own
// edges it draws (a piece is open along the frozen edge it was cut at).
export function piecesOf(metrics, origin, [r0, c0, r1, c1]) {
  const split = (a, b, at) => [a < at ? [a, Math.min(b, at - 1)] : null, b >= at ? [Math.max(a, at), b] : null].filter(Boolean);
  const pieces = [];
  for (const [top, bottom] of split(r0, r1, metrics.pinRows ? metrics.headRows : 0)) {
    for (const [left, right] of split(c0, c1, metrics.pinCols)) {
      const pane = paneOf(metrics, top, left);
      pieces.push({ pane, box: spanIn(metrics, origin, pane, [top, left, bottom, right]), edges: { top: top === r0, right: right === c1, bottom: bottom === r1, left: left === c0 } });
    }
  }
  return pieces;
}

function setEdges(el, edges) {
  for (const side of ["top", "right", "bottom", "left"]) {
    const prop = `border-${side}-width`;
    const value = edges[side] ? "" : "0px";
    if (el.style.getPropertyValue(prop) !== value) el.style.setProperty(prop, value);
  }
}

// Places an item of the top layer over a pane's box (`at`: the table's top left in the layer).
// Over a frozen pane it sticks where the frozen cells do, so it moves no DOM node: the edit
// box keeps its focus.
function pinTo(el, metrics, pane, box, at) {
  const rows = holdsRows(pane);
  const cols = holdsCols(pane);
  el.style.marginLeft = `${(cols ? at.left : 0) + box.left}px`;
  el.style.marginTop = `${(rows ? at.top : 0) + box.top}px`;
  if (box.width !== undefined) {
    el.style.width = `${box.width}px`;
    el.style.height = `${box.height}px`;
  }
  el.style.position = rows || cols ? "sticky" : "";
  el.style.top = rows ? `${metrics.stick.top + box.top}px` : "";
  el.style.left = cols ? `${metrics.stick.left + box.left}px` : "";
}

export function createOverlays(
  workbook,
  {
    onSelectCol,
    onSelectRow,
    onSelectAll,
    onResizeCol,
    onResizeRow,
    onFitCol,
    onColMenu,
    onRowMenu,
    onFillHandleDown,
    onFillHandleDblClick,
    onTouchHandleDown,
    onFilterButton,
    onChartResizeDown,
    onUnhide,
    onMoveCols,
    onMoveRows,
  } = {},
) {
  const doc = workbook.ownerDocument ?? document;
  const winObj = doc.defaultView ?? window;
  const theme = resolveTheme({ live: true });
  const root = doc.createElement("div");
  root.className = "sheet-overlays";
  const pageScheme = winObj.getComputedStyle?.(doc.documentElement)?.colorScheme;
  if (!pageScheme || pageScheme === "normal") root.style.colorScheme = theme.scheme;
  if (theme.tokens?.accent) root.style.setProperty("--sheet-fb-sel", theme.tokens.accent);
  if (theme.tokens?.surface) root.style.setProperty("--sheet-fb-surface", theme.tokens.surface);
  if (theme.tokens?.background) root.style.setProperty("--sheet-fb-sunk", theme.tokens.background);
  if (theme.tokens?.border) root.style.setProperty("--sheet-fb-line-2", theme.tokens.border);
  if (theme.tokens?.mutedText) root.style.setProperty("--sheet-fb-muted", theme.tokens.mutedText);

  let lastState = { table: null, win: null, view: null };
  let resizing = null;
  let dragging = null;
  let pointer = "mouse";

  const corner = doc.createElement("div");
  corner.className = "sheet-corner";
  corner.setAttribute("role", "presentation");
  corner.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    onSelectAll?.();
  });

  function gripOf(e, gripAttr, hdrAttr, horiz) {
    const grip = e.target?.closest?.(`[${gripAttr}]`);
    if (grip) return Number(grip.getAttribute(gripAttr));
    const hdr = e.target?.closest?.(`[${hdrAttr}]`);
    const pos = horiz ? e.clientX : e.clientY;
    if (!hdr || !lastState.table || typeof pos !== "number") return null;
    const idx = Number(hdr.getAttribute(hdrAttr));
    const b = api.cellBox(lastState.table, lastState.win, horiz ? 0 : idx, horiz ? idx : 0);
    const size = b ? (horiz ? b.width : b.height) : 0;
    const end = b ? (horiz ? b.left : b.top) + size : 0;
    return size > GRIP_PX && pos >= end - GRIP_PX && pos <= end + 2 ? idx : null;
  }

  function paintGuide() {
    if (!resizing || !lastState.table) return;
    const origin = root.getBoundingClientRect();
    const metrics = tableMetrics(lastState.table, lastState.win);
    const first = metrics.cellBox(0, 0);
    resizeGuide.hidden = false;
    placeBox(
      resizeGuide,
      origin,
      resizing.axis === "col"
        ? {
            left: resizing.baseStart + resizing.nextSize,
            top: first.top - HEADER_H,
            width: 2,
            height: HEADER_H + Math.max(metrics.totalHeight, HEADER_H),
          }
        : {
            left: first.left - GUTTER_W,
            top: resizing.baseStart + resizing.nextSize,
            width: GUTTER_W + Math.max(metrics.width, GUTTER_W),
            height: 2,
          },
    );
  }

  function startResize(axis, index, pos) {
    const b = lastState.table ? api.cellBox(lastState.table, lastState.win, axis === "col" ? 0 : index, axis === "col" ? index : 0) : null;
    const startSize = axis === "col" ? (b?.width || 100) : (b?.height || ROW_ESTIMATE);
    resizing = {
      axis,
      index,
      startPos: pos ?? 0,
      startSize,
      baseStart: (axis === "col" ? b?.left : b?.top) ?? 0,
      nextSize: startSize,
      moved: false,
    };
    paintGuide();
  }

  const notePointer = (e) => {
    pointer = e.pointerType || "mouse";
  };

  // A mouse press on a header inside a selection of whole columns or rows may start a move. Touch
  // and pen presses select, as before: a touch moves rows and columns from the header menu.
  function startDrag(axis, index, e) {
    const { box, whole, editing } = lastState;
    const drop = axis === "col" ? onMoveCols : onMoveRows;
    if (!drop || editing || e.shiftKey || pointer !== "mouse" || !box || whole !== (axis === "col" ? "cols" : "rows")) return false;
    const [first, last] = axis === "col" ? [box.left, box.right] : [box.top, box.bottom];
    if (index < first || index > last) return false;
    dragging = { axis, index, first, last, start: axis === "col" ? (e.clientX ?? 0) : (e.clientY ?? 0), moved: false, before: null };
    return true;
  }

  // Past a few pixels the press is a drag: the block lands before the header under the pointer, or
  // after it when the pointer is past its middle.
  function dragOver(axis, e) {
    if (!dragging || dragging.axis !== axis || !lastState.table) return;
    const col = axis === "col";
    const pos = col ? (e.clientX ?? 0) : (e.clientY ?? 0);
    if (!dragging.moved && Math.abs(pos - dragging.start) < DRAG_PX) return;
    dragging.moved = true;
    const hdr = e.target?.closest?.(`[data-${axis}]`);
    if (hdr) {
      const idx = Number(hdr.getAttribute(`data-${axis}`));
      const b = tableMetrics(lastState.table, lastState.win).cellBox(col ? 0 : idx, col ? idx : 0);
      dragging.before = pos < (col ? b.left + b.width / 2 : b.top + b.height / 2) ? idx : idx + 1;
    }
    paintDrop();
  }

  // The drop line: at the start of the row or column the block lands before, or past the last one.
  function paintDrop() {
    if (!dragging || dragging.before === null || !lastState.table) return;
    const origin = root.getBoundingClientRect();
    const metrics = tableMetrics(lastState.table, lastState.win);
    const first = metrics.cellBox(0, 0);
    const col = dragging.axis === "col";
    const count = col ? lastState.view.cols.length : lastState.view.rows.length;
    const at = Math.min(dragging.before, count - 1);
    const b = col ? metrics.cellBox(0, at) : metrics.cellBox(at, 0);
    const past = dragging.before === count;
    resizeGuide.hidden = false;
    placeBox(
      resizeGuide,
      origin,
      col
        ? { left: b.left + (past ? b.width : 0) - 1, top: first.top - HEADER_H, width: 2, height: HEADER_H + Math.max(metrics.totalHeight, HEADER_H) }
        : { left: first.left - GUTTER_W, top: b.top + (past ? b.height : 0) - 1, width: GUTTER_W + Math.max(metrics.width, GUTTER_W), height: 2 },
    );
  }

  // A drag drops the block; a press that did not move selects that header alone.
  function endDrag() {
    const done = dragging;
    dragging = null;
    resizeGuide.hidden = true;
    const col = done.axis === "col";
    if (!done.moved) return (col ? onSelectCol : onSelectRow)?.(done.index, false);
    if (done.before !== null) (col ? onMoveCols : onMoveRows)(done.first, done.last, done.before);
  }

  const colsLayer = doc.createElement("div");
  colsLayer.className = "sheet-cols-band";
  const frozenCols = doc.createElement("div");
  frozenCols.className = "sheet-frozen-band";
  colsLayer.append(frozenCols);
  const colHdrs = [];
  colsLayer.addEventListener("mousedown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const gripCol = gripOf(e, "data-col-resize", "data-col", true);
    if (gripCol !== null) {
      e.preventDefault();
      e.stopPropagation();
      startResize("col", gripCol, e.clientX);
      return;
    }
    const hdr = e.target?.closest?.("[data-col]");
    if (!hdr) return;
    e.preventDefault();
    if (startDrag("col", Number(hdr.getAttribute("data-col")), e)) return;
    onSelectCol?.(Number(hdr.getAttribute("data-col")), e.shiftKey);
  });
  colsLayer.addEventListener("pointerdown", notePointer);
  colsLayer.addEventListener("mousemove", (e) => dragOver("col", e));
  colsLayer.addEventListener("dblclick", (e) => {
    const gripCol = gripOf(e, "data-col-resize", "data-col", true);
    if (gripCol === null) return;
    e.preventDefault();
    e.stopPropagation();
    onFitCol?.(gripCol);
  });
  colsLayer.addEventListener("contextmenu", (e) => {
    const hdr = e.target?.closest?.("[data-col]");
    if (!hdr) return;
    e.preventDefault();
    e.stopPropagation();
    onColMenu?.(Number(hdr.getAttribute("data-col")), hdr, e.clientX ?? 0, e.clientY ?? 0);
  });

  const rowsLayer = doc.createElement("div");
  rowsLayer.className = "sheet-rows-band";
  const frozenRows = doc.createElement("div");
  frozenRows.className = "sheet-frozen-band";
  rowsLayer.append(frozenRows);
  const rowHdrs = [];
  rowsLayer.addEventListener("mousedown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const gripRow = gripOf(e, "data-row-resize", "data-row", false);
    if (gripRow !== null) {
      e.preventDefault();
      e.stopPropagation();
      startResize("row", gripRow, e.clientY);
      return;
    }
    const hdr = e.target?.closest?.("[data-row]");
    if (!hdr) return;
    e.preventDefault();
    if (startDrag("row", Number(hdr.getAttribute("data-row")), e)) return;
    onSelectRow?.(Number(hdr.getAttribute("data-row")), e.shiftKey);
  });
  rowsLayer.addEventListener("pointerdown", notePointer);
  rowsLayer.addEventListener("mousemove", (e) => dragOver("row", e));
  rowsLayer.addEventListener("contextmenu", (e) => {
    const hdr = e.target?.closest?.("[data-row]");
    if (!hdr) return;
    e.preventDefault();
    e.stopPropagation();
    onRowMenu?.(Number(hdr.getAttribute("data-row")), hdr, e.clientX ?? 0, e.clientY ?? 0);
  });

  function onWinMouseMove(e) {
    if (!resizing) return;
    resizing.moved = true;
    const floor = resizing.axis === "col" ? MIN_COL_W : MIN_ROW_H;
    const pos = resizing.axis === "col" ? (e.clientX ?? 0) : (e.clientY ?? 0);
    resizing.nextSize = Math.max(floor, Math.round(resizing.startSize + (pos - resizing.startPos)));
    paintGuide();
  }

  function onWinMouseUp() {
    if (dragging) return endDrag();
    if (!resizing) return;
    const done = resizing;
    resizing = null;
    resizeGuide.hidden = true;
    if (!done.moved) return;
    if (done.axis === "col") onResizeCol?.(done.index, done.nextSize);
    else onResizeRow?.(done.index, done.nextSize);
  }

  winObj.addEventListener("mousemove", onWinMouseMove);
  winObj.addEventListener("mouseup", onWinMouseUp);

  // Unhide arrows sit in the strips beside the letters and numbers they belong to.
  const unhideBtns = [];
  root.addEventListener("mousedown", (e) => {
    if (!e.target?.closest?.("[data-unhide]")) return;
    e.preventDefault();
    e.stopPropagation();
  });
  root.addEventListener("click", (e) => {
    const btn = e.target?.closest?.("[data-unhide]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    onUnhide?.(btn.getAttribute("data-unhide"), Number(btn.getAttribute("data-first")), Number(btn.getAttribute("data-last")));
  });

  const panes = {};
  for (const name of PANES) {
    panes[name] = doc.createElement("div");
    panes[name].className = "sheet-pane";
    panes[name].setAttribute("data-pane", name);
  }
  // The last render's measures, which every mark is placed from.
  let current = null;

  function layersIn(first) {
    const layers = {};
    for (const name of PANES) {
      layers[name] = doc.createElement("div");
      layers[name].className = "sheet-marks";
      if (first) panes[name].prepend(layers[name]);
      else panes[name].append(layers[name]);
    }
    return layers;
  }

  // A kind of mark, drawn over spans of cells: each span is a piece per pane it reaches.
  function markSet(className, { tag = "div", init = null, first = false } = {}) {
    const layers = layersIn(first);
    return {
      draw(entries) {
        const counts = Object.fromEntries(PANES.map((name) => [name, 0]));
        if (current) {
          for (const { span, apply } of entries) {
            for (const piece of piecesOf(current.metrics, current.origin, span)) {
              const layer = layers[piece.pane];
              let el = layer.children[counts[piece.pane]++];
              if (!el) {
                el = doc.createElement(tag);
                el.className = className;
                init?.(el);
                layer.append(el);
              }
              placeBox(el, AT_ORIGIN, piece.box);
              setEdges(el, piece.edges);
              apply?.(el, piece);
            }
          }
        }
        for (const name of PANES) while (layers[name].children.length > counts[name]) layers[name].lastElementChild.remove();
      },
      elements: () => PANES.flatMap((name) => [...layers[name].children]),
    };
  }

  const conflictMarks = markSet("sheet-conflict-box", { init: (el) => el.setAttribute("data-sheet-conflict", "") });
  const refMarks = markSet("sheet-ref-box");
  const filterMarks = markSet("sheet-filter-btn", {
    tag: "button",
    init(el) {
      el.type = "button";
      el.innerHTML =
        '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 5h18l-7 8v6l-4 2v-8Z"/></svg>';
      el.addEventListener("mousedown", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      el.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        onFilterButton?.(Number(el.getAttribute("data-filter-col")), el);
      });
    },
  });
  const moreMarks = markSet("sheet-sel-fill", { init: (el) => el.setAttribute("data-more", "") });
  const selMarks = markSet("sheet-sel-fill");
  const ringMarks = markSet("sheet-active-ring");
  const previewMarks = markSet("sheet-fill-preview", { init: (el) => el.setAttribute("data-fill-preview", "") });
  const cutMarks = markSet("sheet-cut-mark", { init: (el) => el.setAttribute("data-cut-mark", "") });
  const handleLayers = layersIn(false);
  const moveTo = (el, pane) => {
    if (el.parentElement !== handleLayers[pane]) handleLayers[pane].append(el);
  };

  const resizeGuide = doc.createElement("div");
  resizeGuide.className = "sheet-resize-guide";
  resizeGuide.hidden = true;

  const fillHandle = doc.createElement("div");
  fillHandle.className = "sheet-fill-handle";
  fillHandle.setAttribute("data-fill-handle", "");
  fillHandle.hidden = true;
  fillHandle.addEventListener("mousedown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onFillHandleDown?.(e);
  });
  fillHandle.addEventListener("dblclick", (e) => {
    e.preventDefault();
    e.stopPropagation();
    onFillHandleDblClick?.(e);
  });

  function makeTouchHandle(corner) {
    const el = doc.createElement("div");
    el.className = "sheet-touch-handle";
    el.setAttribute("data-touch-handle", corner);
    el.hidden = true;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture?.(e.pointerId);
      onTouchHandleDown?.(corner, e);
    });
    return el;
  }
  const startHandle = makeTouchHandle("start");
  const endHandle = makeTouchHandle("end");

  const chartRing = doc.createElement("div");
  chartRing.className = "sheet-chart-ring";
  chartRing.setAttribute("data-chart-ring", "");
  chartRing.hidden = true;

  const chartHandle = doc.createElement("div");
  chartHandle.className = "sheet-chart-handle";
  chartHandle.setAttribute("data-chart-handle", "");
  chartHandle.hidden = true;
  chartHandle.addEventListener("mousedown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onChartResizeDown?.(e);
  });

  const linkChip = doc.createElement("div");
  linkChip.className = "sheet-link-chip";
  linkChip.setAttribute("data-sheet-link-chip", "");
  linkChip.hidden = true;
  const linkUrlText = doc.createElement("span");
  linkUrlText.setAttribute("data-link-url", "");
  const linkOpen = doc.createElement("a");
  linkOpen.textContent = "Open";
  linkOpen.target = "_blank";
  linkOpen.rel = "noopener noreferrer";
  linkOpen.setAttribute("data-link-open", "");
  linkChip.append(linkUrlText, linkOpen);

  const editorSlot = doc.createElement("div");
  editorSlot.className = "sheet-editor-slot";

  const live = doc.createElement("div");
  live.className = "sheet-sr-only";
  live.setAttribute("aria-live", "polite");
  live.setAttribute("aria-atomic", "true");

  moveTo(fillHandle, "body");
  moveTo(startHandle, "body");
  moveTo(endHandle, "body");
  const topLayer = doc.createElement("div");
  topLayer.className = "sheet-top-layer";
  topLayer.append(corner, colsLayer, rowsLayer, chartRing, chartHandle, resizeGuide, linkChip, editorSlot, live);
  root.append(...PANES.map((name) => panes[name]), topLayer);

  const ui = mountEditorUI({
    name: "sheet-overlays",
    content: root,
    css: [OVERLAY_CSS],
    parent: workbook.parentElement ?? doc.body,
    before: workbook.nextSibling,
    attributes: { "sap-ignore": "" },
  });

  function setHeaderContent(el, label, gripClass, gripAttr, index) {
    let labelEl = el.firstElementChild;
    let gripEl = labelEl?.nextElementSibling ?? null;
    if (!labelEl || !gripEl) {
      el.textContent = "";
      labelEl = doc.createElement("span");
      gripEl = doc.createElement("div");
      gripEl.className = gripClass;
      el.append(labelEl, gripEl);
    }
    if (labelEl.textContent !== label) labelEl.textContent = label;
    gripEl.setAttribute(gripAttr, String(index));
  }

  // A run of indexes hidden by hand that holds `i`, walking out from it.
  const runAround = (i, count, hidden) => {
    let first = i;
    let last = i;
    while (first > 0 && hidden(first - 1)) first -= 1;
    while (last + 1 < count && hidden(last + 1)) last += 1;
    return { first, last };
  };

  const ARROWS = {
    rows: '<svg viewBox="0 0 10 10" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 4l3-3 3 3M2 6l3 3 3-3"/></svg>',
    cols: '<svg viewBox="0 0 10 10" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 2L1 5l3 3M6 2l3 3-3 3"/></svg>',
  };

  function drawUnhideArrows(table, metrics, visRows, origin) {
    const size = winObj.matchMedia?.("(pointer: coarse)")?.matches ? 24 : 14;
    const marks = [];
    const cols = table.querySelectorAll(":scope > colgroup > col");
    const colHidden = (c) => Boolean(cols[c]?.hidden);
    for (let c = 0; c < cols.length; c++) {
      if (!colHidden(c)) continue;
      const run = runAround(c, cols.length, colHidden);
      c = run.last;
      const after = run.last + 1 < cols.length;
      if (!after && run.first === 0) continue;
      const edge = after ? run.last + 1 : run.first - 1;
      if (metrics.cellBox(0, edge).clip.left > 0) continue;
      const cb = metrics.scrolledBox(0, edge);
      const frozen = edge < metrics.pinCols;
      const x = after ? cb.left : cb.left + cb.width;
      const strip = frozen ? frozenCols : colsLayer;
      const from = { left: frozen ? metrics.origin.left : origin.left, top: 0 };
      marks.push({ axis: "cols", run, strip, from, box: { left: x - size / 2, top: (HEADER_H - size) / 2, width: size, height: size } });
    }
    const rows = table.rows;
    const rowHidden = (r) => Boolean(rows[r]?.hidden);
    const shown = new Set(visRows);
    let past = -1;
    for (const r of visRows) {
      if (r <= past || !rowHidden(r)) continue;
      const run = runAround(r, rows.length, rowHidden);
      past = run.last;
      const after = run.last + 1 < rows.length;
      const line = after ? run.last + 1 : run.first - 1;
      if (line < 0 || !shown.has(line)) continue;
      if (metrics.cellBox(line, 0).clip.top > 0) continue;
      const rb = metrics.scrolledBox(line, 0);
      const frozen = metrics.pinRows && line < metrics.headRows;
      const y = after ? rb.top : rb.top + rb.height;
      const strip = frozen ? frozenRows : rowsLayer;
      const from = { left: 0, top: frozen ? metrics.origin.top : origin.top };
      marks.push({ axis: "rows", run, strip, from, box: { left: GUTTER_W - size - 2, top: y - size / 2, width: size, height: size } });
    }
    while (unhideBtns.length > marks.length) unhideBtns.pop().remove();
    marks.forEach(({ axis, run, strip, from, box }, idx) => {
      let el = unhideBtns[idx];
      if (!el) {
        el = unhideBtns[idx] = doc.createElement("button");
        el.type = "button";
        el.className = "sheet-unhide-btn";
      }
      if (el.parentElement !== strip) strip.append(el);
      if (el.getAttribute("data-unhide") !== axis) el.innerHTML = ARROWS[axis];
      const label = `Unhide ${spanLabel(axis, run.first, run.last)}`;
      el.setAttribute("data-unhide", axis);
      el.setAttribute("data-first", String(run.first));
      el.setAttribute("data-last", String(run.last));
      el.setAttribute("aria-label", label);
      el.title = label;
      placeBox(el, from, box);
    });
  }

  function render({
    table,
    win,
    view,
    box,
    whole = null,
    editing = false,
    refs = [],
    conflicts = [],
    shownTab = "",
    fillPreviewBox = null,
    cutSpan = null,
    linkUrl = null,
    touch = false,
    filterButtons = [],
    chartBox = null,
    pin = null,
    more = [],
  }) {
    lastState = { table, win, view, box, whole, editing };
    if (!table || !view || view.rows.length === 0 || view.cols.length === 0) {
      for (const el of colHdrs.splice(0)) el.remove();
      for (const el of rowHdrs.splice(0)) el.remove();
      for (const el of unhideBtns.splice(0)) el.remove();
      current = null;
      for (const set of [conflictMarks, refMarks, filterMarks, moreMarks, selMarks, ringMarks, previewMarks, cutMarks]) set.draw([]);
      fillHandle.hidden = true;
      startHandle.hidden = true;
      endHandle.hidden = true;
      chartRing.hidden = true;
      chartHandle.hidden = true;
      linkChip.hidden = true;
      corner.hidden = true;
      return;
    }

    const origin = root.getBoundingClientRect();
    const metrics = tableMetrics(table, win);
    current = { metrics, origin };
    const selBoxes = box ? [box, ...more] : [];
    // Column letters stay at the top of the scroll area and row numbers at its left, as in
    // Sheets; a sheet the page itself scrolls has no scroll area, and they scroll with it.
    root.toggleAttribute("data-pin", Boolean(pin));

    // The layer spans the table, in the scroll area's own coordinates (origin is its top left).
    const tableTop = metrics.origin.top - origin.top;
    const tableLeft = metrics.origin.left - origin.left;
    root.style.width = `${Math.max(0, tableLeft + metrics.width)}px`;
    root.style.height = `${Math.max(0, tableTop + metrics.totalHeight)}px`;
    colsLayer.style.marginTop = `${tableTop - HEADER_H}px`;
    rowsLayer.style.marginLeft = `${tableLeft - GUTTER_W}px`;
    corner.hidden = false;
    corner.style.marginTop = colsLayer.style.marginTop;
    corner.style.marginLeft = rowsLayer.style.marginLeft;

    const pinCols = metrics.pinCols;
    const pinWidth = pinCols > 0 ? metrics.scrolledBox(0, pinCols - 1).left + metrics.scrolledBox(0, pinCols - 1).width - metrics.origin.left : 0;
    frozenCols.hidden = pinCols === 0;
    if (pinCols > 0) {
      frozenCols.style.marginLeft = `${tableLeft}px`;
      frozenCols.style.width = `${pinWidth}px`;
    }
    panes.top.hidden = !metrics.pinRows;
    panes.left.hidden = pinCols === 0;
    panes.corner.hidden = !metrics.pinRows || pinCols === 0;
    for (const name of ["top", "corner"]) {
      Object.assign(panes[name].style, { marginTop: `${tableTop}px`, height: `${metrics.headHeight}px`, top: `${metrics.stick.top}px` });
    }
    for (const name of ["left", "corner"]) {
      Object.assign(panes[name].style, { marginLeft: `${tableLeft}px`, width: `${pinWidth}px`, left: `${metrics.stick.left}px` });
    }
    const at = { top: tableTop, left: tableLeft };
    while (colHdrs.length > view.cols.length) colHdrs.pop().remove();
    for (let c = 0; c < view.cols.length; c++) {
      let el = colHdrs[c];
      if (!el) {
        el = colHdrs[c] = doc.createElement("div");
        el.className = "sheet-col-hdr";
      }
      const frozen = c < pinCols;
      const strip = frozen ? frozenCols : colsLayer;
      if (el.parentElement !== strip) strip.append(el);
      const cb = metrics.scrolledBox(0, c);
      el.hidden = cb.width === 0;
      el.setAttribute("data-col", String(c));
      el.setAttribute("data-active", selBoxes.some((b) => c >= b.left && c <= b.right) ? "true" : "false");
      setHeaderContent(el, colName(c), "sheet-col-grip", "data-col-resize", c);
      placeBox(el, { left: frozen ? metrics.origin.left : origin.left, top: 0 }, { left: cb.left, top: 0, width: cb.width, height: HEADER_H });
    }

    const pinRows = metrics.pinRows;
    frozenRows.hidden = !pinRows;
    if (pinRows) {
      frozenRows.style.marginTop = `${tableTop}px`;
      frozenRows.style.height = `${metrics.headHeight}px`;
    }
    const visRows = metrics.visibleRows(view.rows.length);
    while (rowHdrs.length > visRows.length) rowHdrs.pop().remove();
    visRows.forEach((r, idx) => {
      let el = rowHdrs[idx];
      if (!el) {
        el = rowHdrs[idx] = doc.createElement("div");
        el.className = "sheet-row-hdr";
      }
      const frozen = pinRows && r < metrics.headRows;
      const strip = frozen ? frozenRows : rowsLayer;
      if (el.parentElement !== strip) strip.append(el);
      const rb = metrics.scrolledBox(r, 0);
      el.hidden = rb.height === 0;
      el.setAttribute("data-row", String(r));
      const rowBox = selBoxes.find((b) => r >= b.top && r <= b.bottom);
      el.setAttribute("data-active", rowBox ? "true" : "false");
      el.setAttribute("data-active-next", rowBox && r < rowBox.bottom ? "true" : "false");
      setHeaderContent(el, String(r + 1), "sheet-row-grip", "data-row-resize", r);
      placeBox(el, { left: 0, top: frozen ? metrics.origin.top : origin.top }, { left: 0, top: rb.top, width: GUTTER_W, height: rb.height });
    });

    drawUnhideArrows(table, metrics, visRows, origin);

    const clampSpan = (r0, c0, r1, c1) => {
      const row = (r) => Math.max(0, Math.min(view.rows.length - 1, r));
      const col = (c) => Math.max(0, Math.min(view.cols.length - 1, c));
      return [row(r0), col(c0), row(r1), col(c1)];
    };
    conflictMarks.draw(
      conflicts.filter((item) => item.tab === shownTab).map((item) => ({ span: clampSpan(item.r0 ?? 0, item.c0 ?? 0, item.r1 ?? item.r0 ?? 0, item.c1 ?? item.c0 ?? 0) })),
    );

    refMarks.draw(
      refs
        .filter((ref) => ref.tab === shownTab)
        .map((ref) => {
          const palette = REF_COLORS[ref.colorIndex % REF_COLORS.length];
          return {
            span: clampSpan(ref.area.r0 ?? 0, ref.area.c0 ?? 0, ref.area.r1 ?? view.rows.length - 1, ref.area.c1 ?? view.cols.length - 1),
            apply(el) {
              el.style.setProperty("--ref-border", palette.border);
              el.style.setProperty("--ref-fill", palette.fill);
            },
          };
        }),
    );

    const buttonSize = winObj.matchMedia?.("(pointer: coarse)")?.matches ? 28 : 18;
    filterMarks.draw(
      filterButtons
        .filter((item) => {
          const cell = metrics.scrolledBox(item.r, item.c);
          return cell.width > 0 && cell.height > 0;
        })
        .map((item) => ({
          span: [item.r, item.c, item.r, item.c],
          apply(el, { box: cell }) {
            el.setAttribute("data-filter-col", String(item.c));
            el.setAttribute("aria-label", `Filter column ${colName(item.c)}`);
            el.setAttribute("data-active", item.active ? "true" : "false");
            placeBox(el, AT_ORIGIN, {
              left: cell.left + cell.width - buttonSize - 3,
              top: cell.top + (cell.height - buttonSize) / 2,
              width: buttonSize,
              height: buttonSize,
            });
          },
        })),
    );

    const hasChart = Boolean(chartBox && chartBox.width > 0 && chartBox.height > 0);
    chartRing.hidden = !hasChart;
    chartHandle.hidden = !hasChart;
    if (hasChart) {
      placeBox(chartRing, origin, chartBox);
      placeBox(chartHandle, origin, {
        left: chartBox.left + chartBox.width - 5,
        top: chartBox.top + chartBox.height - 5,
        width: 9,
        height: 9,
      });
    }

    cutMarks.draw(cutSpan ? [{ span: [cutSpan.top, cutSpan.left, cutSpan.bottom, cutSpan.right] }] : []);

    // The earlier ranges of a ⌘-click selection: a fill each, with no active cell.
    const shownMore = box ? more : [];
    moreMarks.draw(shownMore.map((item) => ({ span: [item.top, item.left, item.bottom, item.right] })));

    const hideSelection = () => {
      selMarks.draw([]);
      ringMarks.draw([]);
      previewMarks.draw([]);
      fillHandle.hidden = true;
      startHandle.hidden = true;
      endHandle.hidden = true;
      linkChip.hidden = true;
    };
    if (!box) {
      hideSelection();
      pinTo(editorSlot, metrics, "body", { left: 0, top: 0, width: 1, height: 1 }, at);
      editorSlot.style.opacity = "0";
      editorSlot.style.pointerEvents = "none";
      return;
    }
    editorSlot.style.opacity = "";
    editorSlot.style.pointerEvents = "";

    const activeSpan = [box.active.r, box.active.c, box.active.r + box.active.rows - 1, box.active.c + box.active.cols - 1];
    const wholeSpan = [box.top, box.left, box.bottom, box.right];
    const multi = activeSpan.some((n, i) => n !== wholeSpan[i]);
    const editPane = paneOf(metrics, box.active.r, box.active.c);
    const editBox = spanIn(metrics, origin, editPane, activeSpan);
    pinTo(editorSlot, metrics, editPane, editBox, at);
    if (hasChart) return hideSelection();

    selMarks.draw(multi || shownMore.length > 0 ? [{ span: wholeSpan }] : []);
    ringMarks.draw([{ span: activeSpan, apply: (el) => el.setAttribute("data-editing", editing ? "true" : "false") }]);

    // The fill handle sits on the selection's last cell, in that cell's pane, so frozen cells
    // cover it with the cell when it scrolls under them.
    const pieces = piecesOf(metrics, origin, wholeSpan);
    const first = pieces.find((p) => p.edges.top && p.edges.left);
    const last = pieces.find((p) => p.edges.bottom && p.edges.right);
    const sized = pieces.some((p) => p.box.width > 0 && p.box.height > 0);
    const showHandle = !editing && shownMore.length === 0 && whole !== "rows" && whole !== "cols" && sized;
    fillHandle.hidden = !showHandle || touch;
    startHandle.hidden = !showHandle || !touch;
    endHandle.hidden = !showHandle || !touch;
    const lastRight = last.box.left + last.box.width;
    const lastBottom = last.box.top + last.box.height;
    if (showHandle && !touch) {
      moveTo(fillHandle, last.pane);
      placeBox(fillHandle, AT_ORIGIN, { left: lastRight - 4, top: lastBottom - 4, width: 7, height: 7 });
    }
    if (showHandle && touch) {
      moveTo(startHandle, first.pane);
      moveTo(endHandle, last.pane);
      placeBox(startHandle, AT_ORIGIN, { left: first.box.left - 22, top: first.box.top - 22, width: 44, height: 44 });
      placeBox(endHandle, AT_ORIGIN, { left: lastRight - 22, top: lastBottom - 22, width: 44, height: 44 });
    }

    previewMarks.draw(fillPreviewBox ? [{ span: [fillPreviewBox.top, fillPreviewBox.left, fillPreviewBox.bottom, fillPreviewBox.right] }] : []);

    if (!editing && linkUrl) {
      const shownUrl = linkUrl.length > 60 ? `${linkUrl.slice(0, 59)}…` : linkUrl;
      if (linkUrlText.textContent !== shownUrl) linkUrlText.textContent = shownUrl;
      if (linkOpen.getAttribute("href") !== linkUrl) linkOpen.setAttribute("href", linkUrl);
      linkChip.hidden = false;
      // The chip stays inside the scroll box, so its Open button is never past the window's edge.
      const activeBox = metrics.spanBox(...activeSpan);
      const view = ui.host.parentElement?.getBoundingClientRect();
      const left = view && view.width > 0 ? Math.max(view.left + 8, Math.min(activeBox.left, view.right - linkChip.offsetWidth - 8)) : activeBox.left;
      pinTo(linkChip, metrics, editPane, { left: editBox.left + left - activeBox.left, top: editBox.top + editBox.height + 4 }, at);
    } else {
      linkChip.hidden = true;
    }
  }

  // Marks another module draws over cells (coworkers' cursors), in the same panes.
  function marks(className, options) {
    const set = markSet(className, options);
    return { draw: set.draw, elements: set.elements };
  }

  const api = {
    host: ui.host,
    shadow: ui.shadow,
    root,
    editorSlot,
    resizeGuide,
    fillHandle,
    chartRing,
    chartHandle,
    linkChip,
    live,
    render,
    marks,
    announce(text) {
      if (live.textContent !== text) live.textContent = text;
    },
    cellAtPoint: (table, win, x, y) => (table ? tableMetrics(table, win).cellAt(x, y) : null),
    cellBox: (table, win, r, c) => (table ? tableMetrics(table, win).cellBox(r, c) : null),
    visibleRows: (table, win, total) => (table ? tableMetrics(table, win).visibleRows(total) : []),
    dispose() {
      resizing = null;
      winObj.removeEventListener("mousemove", onWinMouseMove);
      winObj.removeEventListener("mouseup", onWinMouseUp);
      ui.remove();
    },
  };
  return api;
}
