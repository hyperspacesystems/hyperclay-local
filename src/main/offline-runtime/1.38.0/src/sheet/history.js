import { a1, tabTable } from "./commit.js";

const LIMIT = 200;
const TAB_ACTIONS = new Set(["insertSheet", "deleteSheet", "renameSheet", "moveSheet", "changeSheet"]);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// The tab an action names: a tab insert carries the whole tab, every other tab action its id.
const sheetOf = (action) => (typeof action?.sheet === "string" ? action.sheet : (action?.sheet?.id ?? null));
const firstTable = (root) => root.querySelector(":scope > section[item] > table[grid]");

function actionCoords(action) {
  if (!action || typeof action !== "object") return [];
  if (action.t === "batch" && Array.isArray(action.actions)) return action.actions.flatMap(actionCoords);
  if (action.t === "merge" && Array.isArray(action.from)) return [{ row: action.from[0], col: action.from[1] }];
  if (action.t === "unmerge" && action.row && action.col) return [{ row: action.row, col: action.col }];
  return [];
}

function collectCoords(events) {
  const removedRows = new Set();
  const removedCols = new Set();
  const seen = new Map();
  for (const event of events) {
    for (const id of event.rows?.removed ?? []) removedRows.add(id);
    for (const id of event.cols?.removed ?? []) removedCols.add(id);
    if (event.action?.t === "sort") continue;
    for (const { row, col } of [...(event.cells ?? []), ...actionCoords(event.action)]) {
      if (!row || !col) continue;
      seen.set(`${row}\u0000${col}`, { row, col });
    }
  }
  return [...seen.values()].filter(({ row, col }) => !removedRows.has(row) && !removedCols.has(col));
}

function sortCorners(action, maps) {
  if (!Array.isArray(action.cols)) return [];
  const byRow = (a, b) => maps.rows.get(a).r - maps.rows.get(b).r;
  const byCol = (a, b) => maps.cols.get(a).c - maps.cols.get(b).c;
  const rows = (action.rows ?? []).filter((id) => maps.rows.has(id)).sort(byRow);
  const cols = action.cols.filter((id) => maps.cols.has(id)).sort(byCol);
  if (rows.length === 0 || cols.length === 0) return [];
  return [{ row: rows[0], col: cols[0] }, { row: rows.at(-1), col: cols.at(-1) }];
}

function replayCoords(events, maps) {
  const removedRows = new Set();
  const removedCols = new Set();
  const seen = new Map();
  for (const event of events) {
    for (const id of event.rows?.removed ?? []) removedRows.add(id);
    for (const id of event.cols?.removed ?? []) removedCols.add(id);
    if (event.action?.t === "sort") {
      for (const corner of sortCorners(event.action, maps)) seen.set(`${corner.row}\u0000${corner.col}`, corner);
      continue;
    }
    for (const { row, col } of [...(event.cells ?? []), ...actionCoords(event.action)]) {
      if (!row || !col) continue;
      seen.set(`${row}\u0000${col}`, { row, col });
    }
  }
  return [...seen.values()].filter(({ row, col }) => !removedRows.has(row) && !removedCols.has(col));
}

function tableMaps(table) {
  const rows = new Map();
  const cols = new Map();
  const colIds = [];
  if (!table) return { rows, cols, colIds };
  let r = 0;
  for (const section of [table.tHead, ...table.tBodies]) {
    if (!section) continue;
    const frozen = section === table.tHead;
    for (let tr = section.firstElementChild; tr !== null; tr = tr.nextElementSibling) {
      if (tr.localName !== "tr") continue;
      const id = tr.getAttribute("data-id");
      if (id) rows.set(id, { r, tr, frozen });
      r += 1;
    }
  }
  let group = null;
  for (let node = table.firstElementChild; node !== null; node = node.nextElementSibling) {
    if (node.localName === "colgroup") {
      group = node;
      break;
    }
  }
  let c = 0;
  for (let el = group?.firstElementChild ?? null; el !== null; el = el.nextElementSibling) {
    if (el.localName !== "col") continue;
    const id = el.getAttribute("data-id");
    if (id) {
      cols.set(id, { c, el });
      colIds.push(id);
    }
    c += 1;
  }
  return { rows, cols, colIds };
}

const rowCells = (tr) => [...tr.children].filter((el) => el.localName === "td" || el.localName === "th");

// What a tab holds, cell by cell: the undo of a tab insert deletes the tab only while it still
// holds what the insert left, so a coworker's typing that live sync brought in stays.
function tabPrint(table, grid) {
  if (!table || !grid) return null;
  const maps = tableMaps(table);
  const out = [];
  for (const [row, { r }] of maps.rows) {
    for (const [col, { c }] of maps.cols) {
      const cell = grid.cell(a1(r, c));
      if (cell.content !== null || cell.fmt !== null || cell.style !== null || cell.span !== null) out.push([row, col, cell.content, cell.fmt, cell.style, cell.span]);
    }
  }
  return JSON.stringify(out);
}

// A cut and paste is one move. Its undo puts the cells back on the tab they were cut from and its
// redo on the tab they went to: the step answers that tab and the block's corners there.
function landing(inverses) {
  const move = inverses.map((inverse) => inverse?.action).find((action) => action?.t === "move");
  if (!move) return null;
  const { sheet, rows, cols } = move.to;
  return { tab: sheet, cells: [{ row: rows[0], col: cols[0] }, { row: rows.at(-1), col: cols.at(-1) }] };
}

function isBareEmptyTd(td) {
  if (!td || td.textContent !== "") return false;
  for (const attr of ["f", "v", "fmt", "style", "colspan", "rowspan", "hidden"]) {
    if (td.hasAttribute(attr)) return false;
  }
  return true;
}

function cellSnapshot(grid, r, c, row, col) {
  const cell = grid && r >= 0 && c >= 0 ? grid.cell(a1(r, c)) : null;
  return {
    row,
    col,
    after: cell ? cell.content : null,
    fmt: cell ? cell.fmt : null,
    style: cell ? cell.style : null,
    span: cell ? cell.span : null,
    covered: Boolean(cell?.covered),
  };
}

function cellMatches(grid, maps, { row, col, after, fmt, style, span, covered }) {
  const r = maps.rows.get(row)?.r ?? -1;
  const c = maps.cols.get(col)?.c ?? -1;
  if (r === -1 || c === -1) return false;
  const cell = grid.cell(a1(r, c));
  return (
    same(cell.content, after) &&
    cell.fmt === fmt &&
    same(cell.style, style) &&
    same(cell.span, span) &&
    Boolean(cell.covered) === Boolean(covered)
  );
}

function buildSortSnap(grid, maps, action) {
  const orderedRows = [...(action.rows ?? [])].sort(
    (a, b) => (maps.rows.get(a)?.r ?? -1) - (maps.rows.get(b)?.r ?? -1),
  );
  const first = maps.rows.get(orderedRows[0])?.r ?? 0;
  const places = orderedRows.map((id) => (maps.rows.get(id)?.r ?? -1) - first);
  const frozen = orderedRows.map((id) => Boolean(maps.rows.get(id)?.frozen));
  const cols = action.cols === null ? null : [...action.cols];
  const targetCols = cols ?? maps.colIds;
  const cells = [];
  const seen = new Set();
  for (const rowId of orderedRows) {
    const rowInfo = maps.rows.get(rowId);
    if (!rowInfo) continue;
    const tds = rowCells(rowInfo.tr);
    for (const colId of targetCols) {
      const c = maps.cols.get(colId)?.c ?? -1;
      if (c < 0 || !tds[c] || isBareEmptyTd(tds[c])) continue;
      seen.add(`${rowId}\u0000${colId}`);
      cells.push(cellSnapshot(grid, rowInfo.r, c, rowId, colId));
    }
  }
  return { rows: orderedRows, places, frozen, cols, cells, seen };
}

function sortStillHolds(grid, maps, snap) {
  if (snap.rows.length === 0) return true;
  const first = maps.rows.get(snap.rows[0]);
  if (!first) return false;
  for (let i = 0; i < snap.rows.length; i++) {
    const info = maps.rows.get(snap.rows[i]);
    if (!info || info.r !== first.r + snap.places[i] || info.frozen !== snap.frozen[i]) return false;
  }
  if (snap.cols !== null) {
    for (const colId of snap.cols) if (!maps.cols.has(colId)) return false;
  }
  for (const item of snap.cells) {
    if (!cellMatches(grid, maps, item)) return false;
  }
  const checkCols = snap.cols ?? maps.colIds;
  for (const rowId of snap.rows) {
    const info = maps.rows.get(rowId);
    const tds = rowCells(info.tr);
    for (const colId of checkCols) {
      if (snap.seen.has(`${rowId}\u0000${colId}`)) continue;
      const c = maps.cols.get(colId)?.c ?? -1;
      if (c < 0 || !tds[c] || isBareEmptyTd(tds[c])) continue;
      const cell = grid.cell(a1(info.r, c));
      if (
        cell.content !== null ||
        cell.fmt !== null ||
        cell.style !== null ||
        cell.span !== null ||
        Boolean(cell.covered)
      ) {
        return false;
      }
    }
  }
  return true;
}

function collectAdded(events, key) {
  const set = new Set();
  for (const event of events) {
    for (const id of event[key]?.added ?? []) set.add(id);
    for (const id of event[key]?.removed ?? []) set.delete(id);
  }
  return [...set];
}

// The sheet's own undo: one list for the workbook of the actions this interface made, each a Grid
// change event's inverse (or a group's inverses), the tab it changed and the cells it wrote. A step
// that changed several tabs (an edit that grows an array on another tab, a region change made from
// the second tab) keeps each event with the tab whose Grid sent it: its cells are checked, and its
// inverse applied, on that tab. An entry of tab actions names the tab the last one named. An undo
// applies the inverses only when every one of those cells still holds what the action wrote
// (content, fmt, style and merge state), so a peer's later edit is never undone; a tab step is
// applied through any tab's Grid, and sapjs refuses it when the tabs no longer allow it. Undo and
// redo return { ok, cells, tab, key } or { ok: false, why } with why "empty" or "changed".
export function createHistory(root, gridOf) {
  const list = { done: [], undone: [] };
  let open = null;
  let replaying = false;
  let steps = 0;

  // What one tab's events wrote there: the cells, sorts, added rows and columns and changed axis
  // formats an undo checks on that tab.
  function partOf(tab, events) {
    const table = tabTable(root, tab);
    const grid = table ? gridOf(table) : null;
    const maps = tableMaps(table);
    const coords = collectCoords(events);
    const cells = coords.map(({ row, col }) =>
      cellSnapshot(grid, maps.rows.get(row)?.r ?? -1, maps.cols.get(col)?.c ?? -1, row, col),
    );
    const nonSort = events.filter((e) => e.action?.t !== "sort");
    const axisStates = [];
    for (const [kind, changed] of [
      ["row", nonSort.flatMap((e) => e.rows?.changed ?? [])],
      ["col", nonSort.flatMap((e) => e.cols?.changed ?? [])],
    ]) {
      for (const id of new Set(changed)) {
        const el = kind === "col" ? maps.cols.get(id)?.el ?? null : maps.rows.get(id)?.tr ?? null;
        axisStates.push({ kind, id, fmt: el?.getAttribute("fmt") ?? null, style: el?.getAttribute("style") ?? null });
      }
    }
    const sorts = events
      .filter((e) => e.action?.t === "sort")
      .map((e) => buildSortSnap(grid, maps, e.action));
    return { tab, cells, sorts, rows: collectAdded(events, "rows"), cols: collectAdded(events, "cols"), axisStates };
  }

  // `items` are [{ tab, event }], each event with the tab whose Grid sent it. `from` is the tab the
  // person was on when they made the step: an undo that removes the step's own tab (an added tab)
  // shows it again.
  function buildEntry(tab, items, from = tab) {
    const events = items.map((item) => item.event);
    const byTab = new Map();
    for (const item of items) byTab.set(item.tab, [...(byTab.get(item.tab) ?? []), item.event]);
    const table = tabTable(root, tab);
    return {
      tab,
      from,
      tabs: events.some((e) => TAB_ACTIONS.has(e.action?.t)),
      key: 0,
      print: events.some((e) => e.action?.t === "insertSheet") ? tabPrint(table, table ? gridOf(table) : null) : null,
      inverses: events.map((ev) => ev.inverse),
      inverseTabs: items.map((item) => item.tab),
      parts: [...byTab].map(([partTab, partEvents]) => partOf(partTab, partEvents)),
      sortActions: events.filter((e) => e.action?.t === "sort").map((e) => e.action),
    };
  }

  function pushDone(entry, key) {
    entry.key = key;
    list.done.push(entry);
    if (list.done.length > LIMIT) list.done.shift();
    list.undone.length = 0;
  }

  const named = (tab, events) => sheetOf(events.findLast((e) => TAB_ACTIONS.has(e.action?.t))?.action) ?? tab;

  // Called with every change event of a tab's Grid that the interface caused.
  function record(tab, event) {
    if (replaying || event?.source !== "api" || !event.inverse) return;
    if (open) {
      open.items.push({ tab, event });
      return;
    }
    pushDone(buildEntry(named(tab, [event]), [{ tab, event }], tab), (steps += 1));
  }

  // `fn` gets the step's key, which its undo and redo answer with.
  function group(tab, fn) {
    if (open) return fn(open.key);
    const bucket = { tab, items: [], key: (steps += 1) };
    open = bucket;
    try {
      return fn(bucket.key);
    } finally {
      open = null;
      const events = bucket.items.map((item) => item.event);
      if (events.length > 0) pushDone(buildEntry(named(tab, events), bucket.items, tab), bucket.key);
    }
  }

  function addedHoldOnlyOurs(maps, grid, part) {
    const ours = new Map();
    for (const { row, col, after } of part.cells) {
      if (after === null) continue;
      for (const key of [`row ${row}`, `col ${col}`]) ours.set(key, (ours.get(key) ?? 0) + 1);
    }
    const { rows, cols } = grid.size;
    for (const id of part.rows) {
      const r = maps.rows.get(id)?.r ?? -1;
      let filled = 0;
      if (r !== -1) for (let c = 0; c < cols; c++) if (grid.cell(a1(r, c)).content !== null) filled += 1;
      if (filled > (ours.get(`row ${id}`) ?? 0)) return false;
    }
    for (const id of part.cols) {
      const c = maps.cols.get(id)?.c ?? -1;
      let filled = 0;
      if (c !== -1) for (let r = 0; r < rows; r++) if (grid.cell(a1(r, c)).content !== null) filled += 1;
      if (filled > (ours.get(`col ${id}`) ?? 0)) return false;
    }
    return true;
  }

  function stillHolds(part) {
    const table = tabTable(root, part.tab);
    const grid = table ? gridOf(table) : null;
    if (!grid) return false;
    const maps = tableMaps(table);
    for (const item of part.cells) {
      if (!cellMatches(grid, maps, item)) return false;
    }
    for (const snap of part.sorts) {
      if (!sortStillHolds(grid, maps, snap)) return false;
    }
    for (const { kind, id, fmt, style } of part.axisStates) {
      const el = kind === "col" ? maps.cols.get(id)?.el ?? null : maps.rows.get(id)?.tr ?? null;
      if (!el) return false;
      if ((el.getAttribute("fmt") ?? null) !== fmt || (el.getAttribute("style") ?? null) !== style) return false;
    }
    return addedHoldOnlyOurs(maps, grid, part);
  }

  function replay(from, to) {
    const entry = list[from].pop();
    if (!entry) return { ok: false, why: "empty" };
    const tab = entry.tab;
    const table = tabTable(root, tab);
    const grid = gridOf(table ?? (entry.tabs ? firstTable(root) : null));
    if (!grid || (!entry.tabs && !entry.parts.every(stillHolds))) return { ok: false, why: "changed" };
    if (entry.print !== null && tabPrint(table, grid) !== entry.print) return { ok: false, why: "changed" };
    replaying = true;
    const items = [];
    try {
      for (let i = entry.inverses.length - 1; i >= 0; i--) {
        const own = entry.inverseTabs[i];
        const curTable = tabTable(root, own) ?? firstTable(root);
        const curGrid = curTable ? gridOf(curTable) : grid;
        const event = curGrid.apply(entry.inverses[i]);
        if (event?.inverse) items.push({ tab: own, event });
      }
    } finally {
      replaying = false;
    }
    const events = items.map((item) => item.event);
    // sapjs undoes a narrow sort by writing each cell back, so its events name every cell of
    // the range; the step reports the sort's two corners instead, both ways, as a sort does.
    const sortActions = entry.sortActions ?? [];
    if (events.length > 0) {
      const next = buildEntry(tab, items, entry.from);
      next.key = entry.key;
      if (next.sortActions.length === 0 && sortActions.length > 0) {
        // The range must still read as it does now when this step replays, tied cells included.
        const now = tabTable(root, tab);
        const nowMaps = tableMaps(now);
        next.sortActions = sortActions;
        let part = next.parts.find((one) => one.tab === tab);
        if (!part) next.parts.push((part = partOf(tab, [])));
        part.sorts = sortActions.map((action) => buildSortSnap(gridOf(now), nowMaps, action));
      }
      list[to].push(next);
    }
    const landed = landing(entry.inverses);
    if (landed) return { ok: true, ...landed, from: entry.from, key: entry.key };
    const maps = tableMaps(tabTable(root, tab));
    const cells = sortActions.length > 0
      ? [...new Map(sortActions.flatMap((action) => sortCorners(action, maps)).map((c) => [`${c.row}\u0000${c.col}`, c])).values()]
      : replayCoords(events, maps);
    return { ok: true, cells, tab, from: entry.from, key: entry.key };
  }

  return {
    record,
    group,
    undo: () => replay("done", "undone"),
    redo: () => replay("undone", "done"),
    canUndo: () => list.done.length > 0,
    canRedo: () => list.undone.length > 0,
    last: () => list.done.at(-1) ?? null,
    clear() {
      list.done.length = 0;
      list.undone.length = 0;
    },
    get replaying() {
      return replaying;
    },
  };
}
