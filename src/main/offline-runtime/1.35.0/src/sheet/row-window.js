import { createGeometry, filteredRows, rowOutOfSight, ROW_ESTIMATE } from "./geometry.js";
import { frozenCount, GUTTER_W, HEADER_H, lineRules, paneRules, pinState } from "./panes.js";
import { readRow, rotatedRules, rowLook, textMeasure } from "./text-spill.js";

// The row window: every <tbody> group of a sheet table stays in the document, and one
// constructable stylesheet per table hides the groups outside the viewport and gives
// their height back as the table's top and bottom margins (spike 05, PASS at 20,000
// cells). It writes nothing into the document, so a save never sees it and no mutation
// fires. `@media screen` keeps print whole. The same sheet carries the table's width,
// the sum of its <col> widths: `table-layout: fixed` ignores <col> widths on a table
// whose width is auto. The window corrects the scroll position itself when rows it
// measures move the rows on screen, so the table takes no part in the browser's scroll
// anchoring, which would move it a second time.

// The sheet the template's inline head script adopted before the table parsed. It shows
// the first three groups until the plugin's own windows take over.
export const EARLY = "__sheetEarlyWindow";

// The groups that meet the viewport, plus `overscan` on each side, and the pixels of the
// hidden groups above and below. Group numbers are 1-based, for :nth-of-type.
export function windowFor({ scrollTop, viewport, heights, overscan = 1 }) {
  if (heights.length === 0) return { first: 1, last: 0, before: 0, after: 0 };
  const starts = [];
  let total = 0;
  for (const height of heights) {
    starts.push(total);
    total += height;
  }
  const top = Math.max(0, scrollTop);
  const bottom = top + viewport;
  let firstIndex = -1;
  let lastIndex = -1;
  for (let i = 0; i < heights.length; i++) {
    const start = starts[i];
    const end = start + heights[i];
    if (end > top && start < bottom) {
      if (firstIndex === -1) firstIndex = i;
      lastIndex = i;
    }
  }
  if (firstIndex === -1) {
    firstIndex = top <= 0 ? 0 : heights.length - 1;
    lastIndex = firstIndex;
  }
  const first = Math.max(0, firstIndex - overscan);
  const last = Math.min(heights.length - 1, lastIndex + overscan);
  const before = starts[first];
  const after = total - (starts[last] + heights[last]);
  return { first: first + 1, last: last + 1, before, after };
}

export function ruleText({ first, last, before, after }, scope, width = 0, hiddenIds = [], hiddenCols = []) {
  const size = width > 0 ? `${scope}{width:${width}px}` : "";
  const rows = hiddenIds.map((id) => `${scope}>tbody>tr[data-id="${String(id).replace(/["\\]/g, "\\$&")}"]`);
  const cells = hiddenCols.map((c) => `${scope}>*>tr>:nth-child(${c + 1})`);
  const hidden = rows.length + cells.length > 0 ? `${[...rows, ...cells].join(",")}{display:none}` : "";
  return `${size}@media screen{${scope}{margin-top:${before}px;margin-bottom:${after}px;overflow-anchor:none}` +
    `${scope}>tbody:nth-of-type(-n+${first - 1}),${scope}>tbody:nth-of-type(n+${last + 1}){display:none}}${hidden}`;
}

// The places of the columns a person hid (`<col hidden>`).
const hiddenColsOf = (table) => [...table.querySelectorAll(":scope > colgroup > col")].flatMap((col, c) => (col.hidden ? [c] : []));

// Print (F16): the last body row and the last column that hold a value, a formula or a format,
// or -1 for none. Head rows count for columns only: they always print.
export function printCut(table) {
  const owns = (td) => !td.hidden && (td.textContent !== "" || td.hasAttribute("f") || td.hasAttribute("fmt") || td.hasAttribute("style"));
  let row = -1;
  let col = -1;
  const scan = (tr) => {
    let last = -1;
    [...tr.cells].forEach((td, c) => {
      if (owns(td)) last = Math.max(last, c + Math.max(1, td.colSpan || 1) - 1);
    });
    col = Math.max(col, last);
    return last !== -1;
  };
  for (const tr of table.tHead?.rows ?? []) scan(tr);
  let i = 0;
  for (const body of table.tBodies) {
    for (const tr of body.rows) {
      if (scan(tr)) row = i;
      i += 1;
    }
  }
  return { row, col };
}

// The print rules for a cut: every group up to the last row shows (the window's own hiding is
// screen only), the rows and columns past the cut are hidden, and the table is as wide as the
// columns it keeps.
export function printRules(scope, geometry, { row, col }, media = "print") {
  const parts = [];
  if (row === -1) {
    parts.push(`${scope}>tbody{display:none}`);
  } else {
    const g = geometry.groupOfRow(row);
    const [start] = geometry.groupRows(g);
    parts.push(`${scope}>tbody:nth-of-type(n+${g + 2}){display:none}`);
    parts.push(`${scope}>tbody:nth-of-type(${g + 1})>tr:nth-child(n+${row - start + 2}){display:none}`);
  }
  const keep = col + 1;
  let width = 0;
  for (let c = 0; c < keep; c++) width += geometry.colWidth(c);
  parts.push(`${scope}>colgroup>col:nth-child(n+${keep + 1}),${scope}>*>tr>:nth-child(n+${keep + 1}){display:none}`);
  parts.push(`${scope}{width:${width}px}`);
  return `@media ${media}{${parts.join("")}}`;
}

// A tab's table is named by its section's id (sapjs counts a table as a tab only when its
// parent is the section); a bare table is named alone, so it must be the page's only one.
export function scopeOf(table) {
  const section = table.parentElement;
  const id = section?.matches("section[item][data-id]") ? section.getAttribute("data-id") : null;
  if (id) return `section[data-id="${id.replace(/["\\]/g, "\\$&")}"]>table[grid]`;
  const tableId = table.getAttribute?.("id");
  return tableId ? `table[grid][id="${tableId.replace(/["\\]/g, "\\$&")}"]` : "table[grid]";
}

export function canAdopt(doc = document) {
  return "adoptedStyleSheets" in doc && typeof doc.defaultView?.CSSStyleSheet?.prototype?.replaceSync === "function";
}

const adoptSheet = (sheet) => {
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
};
const dropSheet = (sheet) => {
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== sheet);
};

// The nearest scrolling ancestor, or null for the window.
function scrollerOf(table) {
  for (let el = table.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if (overflowY === "auto" || overflowY === "scroll") return el;
  }
  return null;
}

export function createRowWindow(table, {
  sheet = new CSSStyleSheet(),
  adopt = adoptSheet,
  drop = dropSheet,
  schedule = (fn) => requestAnimationFrame(fn),
  overscan = 1,
  trim = false,
} = {}) {
  const scope = scopeOf(table);
  const scroller = scrollerOf(table);
  const target = scroller ?? window;
  const measured = new Map();
  const done = new Set();
  let geometry = createGeometry(table, { measured });
  let current = null;
  // The top margin the adopted rule gives the table right now. A refresh forgets the
  // window but not the rule, so bodyTop reads this, never the forgotten window.
  let appliedBefore = 0;
  let queued = false;
  let disposed = false;
  // Frozen panes, the grid lines of missing cells, and each shown group's spill and link
  // rules ride in the same sheet, after the window's own rule.
  const looks = new Map();
  const looked = new Set();
  let colCount = table.querySelectorAll(":scope > colgroup > col").length;
  let hiddenCols = hiddenColsOf(table);
  let pane = { rows: false, cols: false, height: 0, width: 0, top: 0, left: 0, count: 0, headHeights: [], colWidths: [] };
  let appliedExtra = "";
  let appliedText = "";
  // While the browser prints, the cut's rules ride after the screen rules.
  let printText = "";
  // A reader's window (`trim`) ends where a print does, at the last row and column that hold
  // something: the empty rows and columns a new tab starts with are room to type, not reading.
  let cut = null;
  const cutOf = () => (cut ??= printCut(table));
  function groupHeights() {
    const heights = geometry.groupHeights();
    if (!trim) return heights;
    const { row } = cutOf();
    if (row === -1) return heights.map(() => 0);
    const g = geometry.groupOfRow(row);
    const [start] = geometry.groupRows(g);
    return heights.map((height, i) => {
      if (i !== g) return i < g ? height : 0;
      let kept = 0;
      for (let r = start; r <= row; r++) kept += geometry.rowHeight(r);
      return kept;
    });
  }
  let printing = false;
  // The window a refresh forgot, until the next frame places it again.
  let placed = null;
  // Who hears that the window shows other rows: it moved by a group, read the table again, or the
  // page started or stopped printing.
  const watchers = new Set();
  const tell = () => {
    for (const fn of [...watchers]) fn();
  };

  const view = () =>
    scroller
      ? { top: scroller.scrollTop, height: scroller.clientHeight, offset: scroller.getBoundingClientRect().top }
      : { top: window.scrollY, height: window.innerHeight, offset: 0 };

  const scrollBy = (delta) => {
    if (scroller) scroller.scrollTop += delta;
    else window.scrollBy(0, delta);
  };

  // Where the first group starts, in the scroller's content, with nothing hidden: the
  // table's box moved down by the margin the rule gave it, plus the frozen head.
  function bodyTop(v) {
    return table.getBoundingClientRect().top - v.offset + v.top - appliedBefore + (table.tHead?.offsetHeight ?? 0);
  }

  // Reads the height of every row in the shown groups that were not measured since they
  // last changed. A group with no layout (jsdom, a tab that is not shown) is left for
  // later. A row above the top edge that changed height moves the scroll position by the
  // same amount, so the rows on screen stay still. Returns whether anything changed.
  function measureShown(top) {
    let changed = false;
    let shift = 0;
    for (let g = current.first - 1; g <= current.last - 1; g++) {
      if (done.has(g) || geometry.group(g).offsetHeight === 0) continue;
      done.add(g);
      const [start, end] = geometry.groupRows(g);
      for (let i = start; i < end; i++) {
        if (rowOutOfSight(geometry.row(i))) continue;
        // Rows measured before this one moved it by `shift`, and the viewport with it.
        const above = geometry.rowTop(i) + geometry.rowHeight(i) <= top + shift;
        const delta = geometry.setRowHeight(i, geometry.row(i).offsetHeight);
        if (delta === 0) continue;
        changed = true;
        if (above) shift += delta;
      }
    }
    if (shift !== 0) scrollBy(shift);
    return changed;
  }

  // The scroll area's inner edges on screen, and whether the overlay layer draws its
  // strips there (the template gives the workbook that much padding when it does).
  function port() {
    if (!scroller) return { top: 0, left: 0, height: window.innerHeight, width: window.innerWidth, strips: false };
    const box = scroller.getBoundingClientRect();
    return {
      top: box.top + scroller.clientTop,
      left: box.left + scroller.clientLeft,
      height: scroller.clientHeight,
      width: scroller.clientWidth,
      strips: Boolean(scroller.querySelector(':scope > [data-clay-ui="sheet-overlays"]')),
    };
  }

  function readPane() {
    const p = port();
    const count = frozenCount(table, colCount);
    const colWidths = Array.from({ length: count }, (_, c) => geometry.colWidth(c));
    const headHeights = [...(table.tHead?.rows ?? [])].map((tr) => (tr.hidden ? 0 : tr.offsetHeight || ROW_ESTIMATE));
    const top = p.strips ? HEADER_H : 0;
    const left = p.strips ? GUTTER_W : 0;
    pane = { ...pinState({ headHeights, colWidths, viewHeight: p.height - top, viewWidth: p.width - left }), top, left, count, headHeights, colWidths };
    return paneRules(scope, pane);
  }

  // Line positions inside the table's own box: the hidden groups above are a margin, so
  // the first shown group starts right under the head.
  function readLines(next) {
    const colRights = [];
    for (let c = 0; c < colCount; c++) if (geometry.colWidth(c) > 0) colRights.push(geometry.colLeft(c) + geometry.colWidth(c));
    const rowBottoms = [];
    let y = 0;
    for (const height of pane.headHeights) {
      y += height;
      if (height > 0) rowBottoms.push(y);
    }
    if (next.last >= next.first) {
      const start = geometry.groupRows(next.first - 1)[0];
      const end = geometry.groupRows(next.last - 1)[1];
      for (let i = start; i < end; i++) {
        const height = geometry.rowHeight(i);
        if (height > 0) rowBottoms.push(y + geometry.rowTop(i) - next.before + height);
      }
    }
    return lineRules(scope, { colRights, rowBottoms });
  }

  // Reads the cells of every shown group not read since it last changed, and forgets the
  // groups that left the window. A group with no layout is left for later. Returns whether
  // any group's rules may have changed.
  function readLooks() {
    if (!current || current.last < current.first) return false;
    let changed = false;
    for (const g of [...looks.keys()]) {
      if (g >= current.first - 1 && g <= current.last - 1) continue;
      looks.delete(g);
      looked.delete(g);
      changed = true;
    }
    let widths = null;
    let measure = null;
    for (let g = current.first - 1; g <= current.last - 1; g++) {
      if (looked.has(g) || geometry.group(g).offsetHeight === 0) continue;
      looked.add(g);
      widths ??= Array.from({ length: colCount }, (_, c) => geometry.colWidth(c));
      measure ??= textMeasure(table.ownerDocument);
      const [start, end] = geometry.groupRows(g);
      let text = "";
      for (let i = start; i < end; i++) {
        const tr = geometry.row(i);
        const id = tr.getAttribute("data-id");
        if (id && !rowOutOfSight(tr)) text += rowLook(scope, id, readRow(tr, widths, measure), pane.count);
      }
      if ((looks.get(g) ?? "") !== text) changed = true;
      looks.set(g, text);
    }
    return changed;
  }

  function paint(next, moved) {
    const extra = readPane() + readLines(next) + [...looks.values()].join("");
    if (!moved && extra === appliedExtra) return;
    appliedText = ruleText(next, scope, geometry.width, [...filteredRows(table)], hiddenCols) + rotatedRules(scope) + extra +
      (trim ? printRules(scope, geometry, cutOf(), "screen") : "");
    sheet.replaceSync(appliedText + printText);
    appliedBefore = next.before;
    appliedExtra = extra;
  }

  function update(measure = true) {
    queued = false;
    if (disposed) return;
    const v = view();
    const top = v.top - bodyTop(v);
    const next = windowFor({ scrollTop: top, viewport: v.height, heights: groupHeights(), overscan });
    const moved = !current || next.first !== current.first || next.last !== current.last ||
      next.before !== current.before || next.after !== current.after;
    const regrouped = !current || next.first !== current.first || next.last !== current.last;
    current = next;
    paint(next, moved);
    // The cells are read with the new window laid out; their rules go in a second write.
    if (readLooks()) paint(next, false);
    // Measuring can change the window once; the second pass does not measure again.
    if (measure && measureShown(top)) update(false);
    if (regrouped) tell();
  }

  // The rows the window shows, head rows first as the Grid counts them, as [first, last] spans, or
  // null while the page prints and every row shows. Between a refresh and the next frame it names
  // the groups shown before.
  function shownRows() {
    if (printing) return null;
    const head = table.tHead?.rows.length ?? 0;
    const spans = head > 0 ? [[0, head - 1]] : [];
    const at = current ?? placed;
    const last = Math.min(at?.last ?? 0, geometry.groupCount);
    if (at && at.first <= last) spans.push([head + geometry.groupRows(at.first - 1)[0], head + geometry.groupRows(last - 1)[1] - 1]);
    return spans;
  }

  const queue = () => {
    if (queued || disposed) return;
    queued = true;
    schedule(() => update());
  };

  // Rows added, removed or moved, or new groups: read the table again, keeping every
  // height measured so far.
  function refresh() {
    cut = null;
    geometry = createGeometry(table, { measured });
    colCount = table.querySelectorAll(":scope > colgroup > col").length;
    hiddenCols = hiddenColsOf(table);
    done.clear();
    looked.clear();
    placed = current ?? placed;
    current = null;
    queue();
  }

  // A Grid change event (sapjs `grid.on("change")`): structure reads the table again;
  // cell changes only mark their rows' groups to be measured again when next shown. A
  // column change or a whole new read can change any row's height (wrapping): the shown
  // groups are measured again, and the hidden ones keep their last heights, which are
  // closer than the estimate, so the rows on screen do not move.
  function follow(event) {
    const cols = event.cols;
    if (event.rescanned || event.structure || cols?.added?.length || cols?.removed?.length || cols?.changed?.length ||
      event.rows?.added?.length || event.rows?.removed?.length) return refresh();
    const ids = new Set([...(event.rows?.changed ?? []), ...(event.cells ?? []).map((cell) => cell.row)]);
    for (const id of ids) {
      const i = geometry.indexOf(id);
      if (i === -1) continue;
      if ((geometry.rowHeight(i) === 0) !== rowOutOfSight(geometry.row(i))) return refresh();
      measured.delete(id);
      done.delete(geometry.groupOfRow(i));
      looked.delete(geometry.groupOfRow(i));
    }
    if (ids.size === 0) return;
    // A cell that fills or empties can move a reader's cut, so the window is placed again.
    if (trim) {
      cut = null;
      placed = current ?? placed;
      current = null;
    }
    queue();
  }

  const onScroll = () => queue();
  const onBeforePrint = () => {
    printing = true;
    printText = printRules(scope, geometry, printCut(table));
    sheet.replaceSync(appliedText + printText);
    tell();
  };
  const onAfterPrint = () => {
    printing = false;
    printText = "";
    sheet.replaceSync(appliedText);
    tell();
  };
  target.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  window.addEventListener("beforeprint", onBeforePrint);
  window.addEventListener("afterprint", onAfterPrint);
  // The table's own box changes when its tab is shown: a hidden tab could not place or
  // measure its groups, and showing it fires no scroll.
  const resized = typeof ResizeObserver === "function" ? new ResizeObserver(onScroll) : null;
  resized?.observe(table);
  if (scroller) resized?.observe(scroller);

  adopt(sheet);
  update();
  // Text measured before a web font arrived is measured again.
  table.ownerDocument.fonts?.ready?.then(() => {
    if (disposed) return;
    looked.clear();
    queue();
  });

  return {
    table,
    get geometry() {
      return geometry;
    },
    get shown() {
      return current;
    },
    // Where the frozen cells are pinned on screen now, in client coordinates: the top of the
    // first frozen row, the left of the first frozen column, and which axes are pinned.
    // `stickTop` and `stickLeft` are their sticky offsets inside the scroll area.
    pins() {
      const p = port();
      return { rows: pane.rows, cols: pane.cols, top: p.top + pane.top, left: p.left + pane.left, stickTop: pane.top, stickLeft: pane.left, height: pane.height, width: pane.width, count: pane.count };
    },
    // Where cell (r, c) is on screen, in client coordinates, from the geometry: the rows the
    // window hides have no layout, so a box is never measured from the DOM. The table's top is
    // moved down by the margin the rule gives it, which stands for the hidden rows above.
    cellBox(r, c) {
      return this.frame()(r, c);
    },
    // cellBox for many cells in one pass: the table's box and head height are read once, so
    // placing a box per row never forces a layout per row.
    frame(box = table.getBoundingClientRect(), headHeight = table.tHead?.offsetHeight ?? 0) {
      const bodyTop = box.top - appliedBefore + headHeight;
      return (r, c) => ({ left: box.left + geometry.colLeft(c), top: bodyTop + geometry.rowTop(r), width: geometry.colWidth(c), height: geometry.rowHeight(r) });
    },
    // The row and column under a client point, or null outside the table's body.
    cellAt(x, y) {
      const box = table.getBoundingClientRect();
      const top = box.top - appliedBefore + (table.tHead?.offsetHeight ?? 0);
      if (x < box.left || x >= box.left + geometry.width || y < top || y >= top + geometry.total()) return null;
      return { r: geometry.rowAt(y - top), c: geometry.colAt(x - box.left) };
    },
    refresh,
    follow,
    shownRows,
    // Calls `fn` whenever the window shows other rows; returns what stops it.
    onShown(fn) {
      watchers.add(fn);
      return () => watchers.delete(fn);
    },
    dispose() {
      disposed = true;
      watchers.clear();
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
      resized?.disconnect();
      drop(sheet);
    },
  };
}
