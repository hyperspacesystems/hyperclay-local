import { a1, colName, entryFmt, formatLabelOf, NUMBER_FORMATS, regionFmt, spanLabel, tabTable } from "./commit.js";
export { formatLabelOf, NUMBER_FORMATS };
import { SWATCHES, createMenu, mountSheetDialog, openDeleteTabDialog, openMergeKeepDialog } from "./menu.js";
export { createMenu };
import {
  axisSpan,
  commandArea,
  createSelection,
  ownerOf,
  selectColsAt,
  selectionArea,
  selectionBox,
  selectRowsAt,
} from "./selection.js";
import { buildRangeSortAction, buildSheetSortAction, rangeAnchorCutAtRight } from "./sort.js";
import { createHiding } from "./hiding.js";
import { createMoving } from "./moving.js";
import { bevelBox, bevelInput, bevelText } from "../ui/bevel-controls.js";
import { bevelDialog } from "../ui/bevel-dialog.js";
import { FONT_MONO, FONT_SANS, TOKENS } from "../ui/bevel.js";
import { resolveTheme } from "../ui/theme.js";

export const BORDER_COLOR = "#5F6368";
export const borderLine = (px, color) => `${px}px solid ${color}`;
export const BORDER_LINE = borderLine(1, BORDER_COLOR);

export const BORDER_WEIGHTS = [
  { id: "border-thin", label: "Thin line", px: 1 },
  { id: "border-medium", label: "Medium line", px: 2 },
  { id: "border-thick", label: "Thick line", px: 3 },
];

// Custom colors picked lately, newest first, kept in this browser and never in the file.
const RECENT_KEY = "clay-sheet-recent-colors";
const RECENT_MAX = 10;
const PALETTE = new Set(SWATCHES.map((swatch) => swatch.hex.toLowerCase()));

// "#abc", "abc", "#AABBCC" and "aabbcc" in, "#aabbcc" out; anything else is null.
export function normalHex(raw) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(raw ?? "").trim());
  if (!m) return null;
  const hex = m[1].toLowerCase();
  return `#${hex.length === 3 ? [...hex].map((ch) => ch + ch).join("") : hex}`;
}

export function recentColors(win) {
  try {
    const list = JSON.parse(win.localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((hex) => normalHex(hex) === hex).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

// The palette is always one click away, so only a color outside it joins the Recent row.
export function rememberColor(win, raw) {
  const hex = normalHex(raw);
  if (!hex || PALETTE.has(hex)) return;
  try {
    win.localStorage.setItem(RECENT_KEY, JSON.stringify([hex, ...recentColors(win).filter((old) => old !== hex)].slice(0, RECENT_MAX)));
  } catch {
    // Storage can be off (a private window, a sandboxed frame); the color still applies.
  }
}


export const BORDER_PRESETS = [
  { id: "all", label: "All", preset: "all" },
  { id: "outer", label: "Outer", preset: "outer" },
  { id: "inner", label: "Inner", preset: "inner" },
  { id: "top", label: "Top", preset: "top" },
  { id: "bottom", label: "Bottom", preset: "bottom" },
  { id: "left", label: "Left", preset: "left" },
  { id: "right", label: "Right", preset: "right" },
  { id: "none", label: "None", preset: "none" },
];

export const ALIGN_OPTIONS = [
  { id: "left", label: "Left", align: "left" },
  { id: "center", label: "Center", align: "center" },
  { id: "right", label: "Right", align: "right" },
];

export const VERTICAL_OPTIONS = [
  { id: "top", label: "Top", valign: "top" },
  { id: "middle", label: "Middle", valign: "middle" },
  { id: "bottom", label: "Bottom", valign: "bottom" },
];

// Google Sheets' font size list, kept inside the engine's 6 to 96 points.
export const FONT_SIZES = [6, 7, 8, 9, 10, 11, 12, 14, 18, 24, 36];
// A cell with no size shows the size Google Sheets starts at.
export const DEFAULT_FONT_SIZE = 10;

// The three presets the engine keeps (`Sap.grid.vocabulary.rotations`), and None.
export const ROTATION_OPTIONS = [
  { id: "rotate-none", label: "None", key: null },
  { id: "rotate-up", label: "Rotate up", key: "up" },
  { id: "rotate-down", label: "Rotate down", key: "down" },
  { id: "rotate-stacked", label: "Stack vertically", key: "stacked" },
];

export const CLEAR_STYLE = {
  "font-weight": null,
  "font-style": null,
  "text-decoration": null,
  color: null,
  background: null,
  "background-color": null,
  "text-align": null,
  "white-space": null,
  "font-size": null,
  "vertical-align": null,
  "font-family": null,
  "writing-mode": null,
  "text-orientation": null,
};


export const UNKNOWN_FORMAT_MESSAGE = "That code isn't a number format the sheet knows.";
export const FORMATS_FAILED_MESSAGE = "Number formats couldn't load. Check your connection and try again.";
export const LOADING_FORMATS_MESSAGE = "Loading formats...";

// `region` is the file's (`grid.region()`): the check mark and each preview read its codes and marks.
export function numberFormatMenuItems({ activeValue, activeFmt, formatValue, region = null, shownOf = null, onPick, onCustom }) {
  const norm = entryFmt(activeFmt, region?.codes);
  const marks = region && typeof shownOf === "function" ? shownOf(region) : undefined;
  const out = [];
  let prevGroup = 0;
  for (const entry of NUMBER_FORMATS) {
    if (entry.group !== prevGroup) {
      out.push({ type: "separator" });
      prevGroup = entry.group;
    }
    const detail = activeValue === null || activeValue === undefined || typeof formatValue !== "function"
      ? ""
      : (formatValue(activeValue, regionFmt(entry.fmt, region?.codes), marks) ?? "");
    out.push({
      id: entry.id,
      label: entry.label,
      detail,
      checked: norm === entry.fmt,
      onSelect: () => onPick(entry.fmt),
    });
  }
  out.push(
    { type: "separator" },
    {
      id: "custom-format",
      label: "Custom format...",
      onSelect: () => onCustom?.(),
    },
  );
  return out;
}

export function openCustomFormatDialog({
  doc = document,
  win = doc.defaultView ?? window,
  theme = resolveTheme({ live: true }),
  container = null,
  initialFmt = "",
  activeValue = null,
  getReturnFocus,
  onConfirm,
  onCancel,
} = {}) {
  const shell = bevelDialog({ zIndex: "2147483001", width: "420px", closable: true, titled: true, theme });
  const stack = bevelBox("div", ["display:flex", "flex-direction:column", "gap:10px"], { theme });

  const fieldLabel = bevelText(
    "label",
    ["display:flex", "flex-direction:column", "gap:6px", `font:500 12.5px/1.35 ${FONT_SANS}`, `color:${TOKENS["ink-2"]}`],
    undefined,
    { theme },
  );
  fieldLabel.append(bevelText("span", ["font:inherit", "color:inherit"], "Format code", { theme, role: null }));

  const monoTheme = {
    ...theme,
    parts: {
      ...theme.parts,
      "sheet.customFmt": { ...theme.parts?.["sheet.customFmt"], base: { ...theme.parts?.["sheet.customFmt"]?.base, "font-family": FONT_MONO } },
    },
  };
  const input = bevelInput("input", {
    theme: monoTheme,
    rules: [`font:400 13px/1.4 ${FONT_MONO}`],
    parts: ["sheet.customFmt"],
  });
  input.value = initialFmt ?? "";
  input.spellcheck = false;
  input.setAttribute("autocomplete", "off");
  input.setAttribute("aria-label", "Format code");
  input.setAttribute("data-custom-format-input", "");
  fieldLabel.append(input);

  const sampleRow = bevelBox(
    "div",
    [
      "display:flex",
      "align-items:baseline",
      "justify-content:space-between",
      "gap:10px",
      "min-height:32px",
      "padding:6px 10px",
      `background:${TOKENS.sunk}`,
      `border:1px solid ${TOKENS["line-2"]}`,
    ],
    { theme },
  );
  const sampleTitle = bevelText("span", [`font:500 12px/1.3 ${FONT_SANS}`, `color:${TOKENS.muted}`], "Sample", {
    theme,
    role: "mutedText",
  });
  const sampleValue = bevelText(
    "span",
    [`font:500 12.5px/1.35 ${FONT_MONO}`, "font-variant-numeric:tabular-nums", `color:${TOKENS.ink}`],
    "",
    { theme },
  );
  sampleValue.setAttribute("data-custom-format-sample", "");
  sampleRow.append(sampleTitle, sampleValue);

  stack.append(fieldLabel, sampleRow);
  shell.body.append(stack);

  let closed = false;
  let canApply = true;
  let formatsSettled = false;
  let formatsFailed = false;
  let loadingPromise = null;
  let handle = null;

  function ensureFormatsPlugin() {
    if (loadingPromise) return;
    const load = win?.Sap?.plugins?.load;
    if (typeof load !== "function") {
      formatsSettled = true;
      return;
    }
    loadingPromise = Promise.resolve(load.call(win.Sap.plugins, "grid-formats"))
      .then(
        () => {
          formatsSettled = true;
        },
        () => {
          formatsSettled = true;
          formatsFailed = true;
        },
      )
      .finally(() => {
        if (!closed) syncSample();
      });
  }

  function syncSample() {
    const raw = input.value;
    if (raw.length > 255) {
      canApply = false;
      handle?.confirmBtn.setDisabled(true);
      sampleValue.textContent = UNKNOWN_FORMAT_MESSAGE;
      return;
    }
    const fmt = raw === "" ? null : raw;
    const sapGrid = win?.Sap?.grid;
    const kind = fmt === null ? "auto" : (typeof sapGrid?.fmtKind === "function" ? sapGrid.fmtKind(fmt) : "unknown");
    if (kind === "unknown") {
      const installed = Boolean(win?.Sap?.plugins?.has?.("grid-formats"));
      if (!installed && !formatsSettled && typeof win?.Sap?.plugins?.load === "function") {
        canApply = false;
        handle?.confirmBtn.setDisabled(true);
        sampleValue.textContent = LOADING_FORMATS_MESSAGE;
        ensureFormatsPlugin();
        return;
      }
      canApply = false;
      handle?.confirmBtn.setDisabled(true);
      sampleValue.textContent = formatsFailed && !installed ? FORMATS_FAILED_MESSAGE : UNKNOWN_FORMAT_MESSAGE;
      return;
    }
    canApply = true;
    handle?.confirmBtn.setDisabled(false);
    if (activeValue === null || activeValue === undefined) {
      sampleValue.textContent = "";
      return;
    }
    const shown =
      typeof sapGrid?.formatValue === "function"
        ? (sapGrid.formatValue(activeValue, fmt) ?? sapGrid.formatValue(activeValue, null) ?? String(activeValue))
        : String(activeValue);
    sampleValue.textContent = shown;
  }

  shell.panel.addEventListener(
    "submit",
    (event) => {
      if (!canApply) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
  input.addEventListener("input", syncSample);

  handle = mountSheetDialog(doc, shell, {
    title: "Custom number format",
    confirmLabel: "Apply",
    confirmVariant: "primary",
    onConfirm: () => {
      closed = true;
      onConfirm?.(input.value === "" ? null : input.value);
    },
    onCancel: () => {
      closed = true;
      onCancel?.();
    },
    getReturnFocus,
    container,
  });

  syncSample();
  input.focus();
  input.select?.();
  return handle;
}

// The palette, then the Recent row when it has colors, then Custom.
function colorRows({ current, recent = [], onPick, onCustom, label, customId }) {
  const rows = [{ type: "swatches", label, colors: SWATCHES, current, onSelect: (hex) => onPick(hex) }];
  if (recent.length > 0) {
    rows.push({ type: "separator" }, { type: "swatches", label: "Recent colors", colors: recent.map((hex) => ({ hex, label: hex })), current, onSelect: (hex) => onPick(hex) });
  }
  rows.push({ type: "separator" }, { id: customId, label: "Custom...", onSelect: () => onCustom?.() });
  return rows;
}

export function colorMenuItems({ current, recent = [], onPick, onCustom }) {
  return [
    ...colorRows({ current, recent, onPick, onCustom, customId: "custom-color" }),
    { id: "reset", label: "Reset", onSelect: () => onPick(null) },
  ];
}

// The presets apply the line chosen below them: a weight, and a color from the same rows as the
// text and fill menus.
export function borderMenuItems({ onPick, weight = 1, color = BORDER_COLOR, recent = [], onWeight, onColor, onCustomColor }) {
  const presets = BORDER_PRESETS.map((entry, idx) =>
    idx === BORDER_PRESETS.length - 1
      ? [{ type: "separator" }, { id: entry.id, label: entry.label, onSelect: () => onPick(entry.preset) }]
      : [{ id: entry.id, label: entry.label, onSelect: () => onPick(entry.preset) }],
  ).flat();
  const weights = BORDER_WEIGHTS.map((entry) => ({ id: entry.id, label: entry.label, checked: weight === entry.px, onSelect: () => onWeight?.(entry.px) }));
  return [
    ...presets,
    { type: "separator" },
    ...weights,
    { type: "separator" },
    ...colorRows({ current: color, recent, onPick: (hex) => onColor?.(hex), onCustom: onCustomColor, label: "Border color", customId: "border-custom-color" }),
    { id: "border-default-color", label: "Default color", checked: color === BORDER_COLOR, onSelect: () => onColor?.(BORDER_COLOR) },
  ];
}

export function openCustomColorDialog({
  doc = document,
  theme = resolveTheme({ live: true }),
  container = null,
  title = "Custom color",
  initial = null,
  getReturnFocus,
  onConfirm,
  onCancel,
} = {}) {
  const shell = bevelDialog({ zIndex: "2147483001", width: "320px", closable: true, titled: true, theme });
  const row = bevelBox("div", ["display:flex", "align-items:center", "gap:10px"], { theme });
  const start = normalHex(initial) ?? "#1d5b79";

  const picker = bevelInput("input", { theme, rules: ["width:44px", "min-width:44px", "height:32px", "padding:2px", "cursor:pointer"] });
  picker.type = "color";
  picker.value = start;
  picker.setAttribute("aria-label", "Pick a color");
  picker.setAttribute("data-custom-color-picker", "");

  const field = bevelInput("input", { theme, rules: [`font:400 13px/1.4 ${FONT_MONO}`, "flex:1 1 auto", "min-width:0"] });
  field.value = start;
  field.spellcheck = false;
  field.setAttribute("autocomplete", "off");
  field.setAttribute("aria-label", "Hex color");
  field.setAttribute("data-custom-color-hex", "");
  row.append(picker, field);

  const hint = bevelText("p", ["margin:0", `font:500 12px/1.35 ${FONT_SANS}`, `color:${TOKENS.muted}`], "Type # and six digits, like #4a90e2.", { theme, role: "mutedText" });
  hint.hidden = true;
  const stack = bevelBox("div", ["display:flex", "flex-direction:column", "gap:8px"], { theme });
  stack.append(row, hint);
  shell.body.append(stack);

  let handle = null;
  const sync = () => {
    const hex = normalHex(field.value);
    hint.hidden = hex !== null;
    handle?.confirmBtn.setDisabled(hex === null);
    if (hex !== null && picker.value !== hex) picker.value = hex;
  };
  picker.addEventListener("input", () => {
    field.value = picker.value;
    sync();
  });
  field.addEventListener("input", sync);
  shell.panel.addEventListener(
    "submit",
    (event) => {
      if (normalHex(field.value) === null) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  handle = mountSheetDialog(doc, shell, {
    title,
    confirmLabel: "Apply",
    confirmVariant: "primary",
    onConfirm: () => onConfirm?.(normalHex(field.value)),
    onCancel: () => onCancel?.(),
    getReturnFocus,
    container,
  });
  sync();
  field.focus();
  field.select?.();
  return handle;
}

export function alignMenuItems({ current, vertical = null, onPick, onPickVertical }) {
  return [
    ...ALIGN_OPTIONS.map((entry) => ({
      id: entry.id,
      label: entry.label,
      checked: current === entry.align,
      onSelect: () => onPick(entry.align),
    })),
    { type: "separator" },
    ...VERTICAL_OPTIONS.map((entry) => ({
      id: entry.id,
      label: entry.label,
      checked: (vertical ?? "middle") === entry.valign,
      onSelect: () => onPickVertical?.(entry.valign),
    })),
  ];
}

export function fontSizeMenuItems({ current, range = [6, 96], onPick }) {
  return FONT_SIZES.filter((pt) => pt >= range[0] && pt <= range[1]).map((pt) => ({
    id: `font-size-${pt}`,
    label: String(pt),
    checked: (current ?? DEFAULT_FONT_SIZE) === pt,
    onSelect: () => onPick(pt),
  }));
}

// Each font's name is shown in that font.
export function fontFamilyMenuItems({ current, fonts = [], onPick }) {
  return [
    { id: "font-default", label: "Default", checked: !current, onSelect: () => onPick(null) },
    { type: "separator" },
    ...fonts.map((name) => ({ id: `font-${name}`, label: name, font: name, checked: current === name, onSelect: () => onPick(name) })),
  ];
}

export function rotationMenuItems({ current, onPick }) {
  return ROTATION_OPTIONS.map((entry) => ({ id: entry.id, label: entry.label, checked: current === entry.key, onSelect: () => onPick(entry.key) }));
}

// Which rotation preset a cell's style is, or null.
export function rotationOf(style, rotations = {}) {
  const mode = style["writing-mode"]?.toLowerCase() ?? null;
  const orient = style["text-orientation"]?.toLowerCase() ?? null;
  if (!mode) return null;
  for (const [key, preset] of Object.entries(rotations)) {
    if (preset["writing-mode"] === mode && (preset["text-orientation"] ?? null) === orient) return key;
  }
  return null;
}

export function parseStyleMap(css) {
  const map = Object.create(null);
  if (typeof css !== "string" || !css) return map;
  for (const part of css.split(";")) {
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const key = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    if (key && val) map[key] = val;
  }
  return map;
}

export function cellStyleState(cell) {
  const style = parseStyleMap(cell?.style);
  const fw = (style["font-weight"] ?? "").toLowerCase();
  const fs = (style["font-style"] ?? "").toLowerCase();
  const td = (style["text-decoration"] ?? "").toLowerCase();
  const ws = (style["white-space"] ?? "").toLowerCase();
  return {
    bold: fw === "bold" || fw === "bolder" || (/^\d+$/.test(fw) && Number(fw) >= 700),
    italic: fs === "italic" || fs === "oblique",
    underline: /\bunderline\b/.test(td),
    strikethrough: /\bline-through\b/.test(td),
    wrap: ws === "pre-wrap",
    align: style["text-align"]?.toLowerCase() ?? null,
    verticalAlign: style["vertical-align"]?.toLowerCase() ?? null,
    fontSize: /^\d+pt$/i.test(style["font-size"] ?? "") ? Number.parseInt(style["font-size"], 10) : null,
    fontFamily: style["font-family"] ?? null,
    style,
    color: style.color?.toLowerCase() ?? null,
    fillColor: (style["background-color"] ?? style.background)?.toLowerCase() ?? null,
    effectiveFmt: cell?.effectiveFmt ?? null,
  };
}

function decorationValue(underline, strikethrough) {
  if (underline && strikethrough) return "underline line-through";
  if (underline) return "underline";
  if (strikethrough) return "line-through";
  return null;
}

// Coalesces (r, c) coordinates carrying the same key into maximal A1 rectangles.
function coalesceRectangles(points) {
  const byRow = new Map();
  for (const { r, c } of points) {
    let list = byRow.get(r);
    if (!list) byRow.set(r, (list = []));
    list.push(c);
  }
  const rows = [...byRow.keys()].sort((a, b) => a - b);
  const open = new Map();
  const rects = [];
  let prevRow = -2;
  for (const r of rows) {
    if (r !== prevRow + 1) {
      for (const rect of open.values()) rects.push(rect);
      open.clear();
    }
    prevRow = r;
    const cols = byRow.get(r).sort((a, b) => a - b);
    const runs = [];
    for (const c of cols) {
      const last = runs[runs.length - 1];
      if (last && last.c1 + 1 === c) last.c1 = c;
      else runs.push({ c0: c, c1: c });
    }
    const nextOpen = new Map();
    for (const run of runs) {
      const key = `${run.c0},${run.c1}`;
      const existing = open.get(key);
      if (existing) {
        existing.r1 = r;
        nextOpen.set(key, existing);
        open.delete(key);
      } else {
        nextOpen.set(key, { r0: r, c0: run.c0, r1: r, c1: run.c1 });
      }
    }
    for (const rect of open.values()) rects.push(rect);
    open.clear();
    for (const [k, v] of nextOpen) open.set(k, v);
  }
  for (const rect of open.values()) rects.push(rect);
  return rects.map(({ r0, c0, r1, c1 }) =>
    r0 === r1 && c0 === c1 ? a1(r0, c0) : `${a1(r0, c0)}:${a1(r1, c1)}`,
  );
}

// The style of the selection's active cell, which decides whether a toggle turns a style on or off.
export function styleToggleState(grid, view, sel) {
  const box = selectionBox(view, sel);
  return box ? cellStyleState(grid.cell(a1(box.active.r, box.active.c))) : null;
}

// With several ranges, the caller reads `active` once before any range is written, so ranges
// that overlap do not toggle the shared cells back.
export function applyStyleToggle(grid, view, sel, history, kind, active = styleToggleState(grid, view, sel)) {
  const box = selectionBox(view, sel);
  if (!box || !active) return;
  const area = commandArea(view, sel);

  if (kind === "bold") {
    grid.format(area, { style: { "font-weight": active.bold ? null : "bold" } });
    return;
  }
  if (kind === "italic") {
    grid.format(area, { style: { "font-style": active.italic ? null : "italic" } });
    return;
  }
  if (kind === "wrap") {
    grid.format(area, { style: { "white-space": active.wrap ? null : "pre-wrap" } });
    return;
  }
  if (kind !== "underline" && kind !== "strikethrough") return;

  const wantVal = kind === "underline" ? !active.underline : !active.strikethrough;
  const buckets = new Map();
  for (let r = box.top; r <= box.bottom; r++) {
    for (let c = box.left; c <= box.right; c++) {
      const cell = grid.cell(a1(r, c));
      if (cell?.covered) continue;
      const st = cellStyleState(cell);
      const next = kind === "underline"
        ? decorationValue(wantVal, st.strikethrough)
        : decorationValue(st.underline, wantVal);
      const key = next ?? "__null__";
      let list = buckets.get(key);
      if (!list) buckets.set(key, (list = { value: next, points: [] }));
      list.points.push({ r, c });
    }
  }
  if (buckets.size === 0) return;
  if (buckets.size === 1) {
    const [{ value }] = buckets.values();
    grid.format(area, { style: { "text-decoration": value } });
    return;
  }
  history.group(sel.tab, () => {
    for (const { value, points } of buckets.values()) {
      for (const rectArea of coalesceRectangles(points)) {
        grid.format(rectArea, { style: { "text-decoration": value } });
      }
    }
  });
}

export function applyAlign(grid, view, sel, align) {
  grid.format(commandArea(view, sel), { style: { "text-align": align } });
}

// Font size, vertical place, font and rotation: style keys the engine keeps (`null` removes one).
export function applyCellStyle(grid, view, sel, style) {
  grid.format(commandArea(view, sel), { style });
}

// A rotation preset's declarations, every key named so a change of preset leaves nothing behind.
export function rotationStyle(key, rotations = {}) {
  const preset = (key && rotations[key]) || {};
  return { "writing-mode": preset["writing-mode"] ?? null, "text-orientation": preset["text-orientation"] ?? null };
}

export function applyTextColor(grid, view, sel, hexOrNull) {
  grid.format(commandArea(view, sel), { style: { color: hexOrNull } });
}

export function applyFillColor(grid, view, sel, hexOrNull) {
  grid.format(commandArea(view, sel), { style: { "background-color": hexOrNull } });
}

// A preset in the file's region: Currency is euros and Date is dd.mm.yyyy in a German file. A code a
// person wrote (`preset: false`) is applied as written.
export function applyNumberFormat(grid, view, sel, fmt, { preset = true } = {}) {
  const code = preset ? regionFmt(fmt, grid.region().codes) : fmt;
  grid.format(commandArea(view, sel), { fmt: code });
}

export function applyBorder(grid, view, sel, preset, line = BORDER_LINE) {
  const border = preset === "none" ? { preset: "none" } : { preset, line };
  grid.format(commandArea(view, sel), { border });
}

// The style properties paint format writes: every one the engine keeps, with each border side on
// its own, because an action names sides and never the border shorthand.
const PAINT_PROPERTIES = [...Object.keys(CLEAR_STYLE), "border-top", "border-right", "border-bottom", "border-left"];

// Paint format: the area takes the source cell's whole style and number format, so a property the
// source lacks is removed.
export function applyPaintFormat(grid, view, sel, { style, fmt }) {
  const changes = Object.fromEntries(PAINT_PROPERTIES.map((property) => [property, null]));
  for (const [property, value] of Object.entries(parseStyleMap(style))) {
    if (property === "border") for (const side of PAINT_PROPERTIES.slice(-4)) changes[side] = value;
    else if (property in changes) changes[property] = value;
  }
  grid.format(commandArea(view, sel), { fmt, style: changes });
}

export function applyClearFormatting(grid, view, sel, history) {
  const area = commandArea(view, sel);
  history.group(sel.tab, () => {
    grid.format(area, { fmt: null, style: CLEAR_STYLE, border: { preset: "none" } });
  });
}

// `seen` holds the cells earlier ranges already changed, so overlapping ranges change them once.
export function applyDecimals(grid, view, sel, history, delta, adjustDecimals, seen = null) {
  if (typeof adjustDecimals !== "function") return;
  const box = selectionBox(view, sel);
  if (!box) return;

  const buckets = new Map();
  let totalUncovered = 0;
  for (let r = box.top; r <= box.bottom; r++) {
    for (let c = box.left; c <= box.right; c++) {
      const cell = grid.cell(a1(r, c));
      if (!cell || cell.covered) continue;
      totalUncovered += 1;
      if (seen) {
        const key = a1(r, c);
        if (seen.has(key)) continue;
        seen.add(key);
      }
      const cur = cell.effectiveFmt ?? null;
      const next = adjustDecimals(cur, delta, cell.value) ?? null;
      if (next === cur) continue;
      let list = buckets.get(next);
      if (!list) buckets.set(next, (list = []));
      list.push({ r, c });
    }
  }
  if (buckets.size === 0) return;

  if (buckets.size === 1) {
    const [[nextFmt, points]] = buckets.entries();
    const colHasFmt = grid.cell(a1(box.top, box.left))?.effectiveFmt !== null;
    if (points.length === totalUncovered && (sel?.whole !== "cols" || colHasFmt)) {
      grid.format(commandArea(view, sel), { fmt: nextFmt });
      return;
    }
  }

  history.group(sel.tab, () => {
    for (const [nextFmt, points] of buckets) {
      for (const rectArea of coalesceRectangles(points)) {
        grid.format(rectArea, { fmt: nextFmt });
      }
    }
  });
}

export function inspectMerge(grid, view, sel, { scan = true } = {}) {
  const box = selectionBox(view, sel);
  if (!box || !grid) return { canAct: false, isSingleMerge: false, area: "A1", box: null, filled: [] };
  const cellCount = (box.bottom - box.top + 1) * (box.right - box.left + 1);
  if (cellCount < 2) return { canAct: false, isSingleMerge: false, area: selectionArea(view, sel), box, filled: [] };

  const tl = ownerOf(view, box.top, box.left);
  const isSingleMerge =
    tl.r === box.top &&
    tl.c === box.left &&
    tl.rows === box.bottom - box.top + 1 &&
    tl.cols === box.right - box.left + 1;
  const area = selectionArea(view, sel);
  if (isSingleMerge) return { canAct: true, isSingleMerge: true, area, box, filled: [] };
  if (!scan) return { canAct: true, isSingleMerge: false, area, box, filled: [] };

  const filled = [];
  for (let r = box.top; r <= box.bottom; r++) {
    for (let c = box.left; c <= box.right; c++) {
      const ref = a1(r, c);
      const cell = grid.cell(ref);
      if (!cell || cell.covered) continue;
      if (cell.content !== null && cell.content !== "") {
        filled.push({ r, c, ref, text: cell.text, content: cell.content, fmt: cell.effectiveFmt ?? null });
      }
    }
  }
  return { canAct: true, isSingleMerge: false, area, box, filled };
}

export function mergeKeepingChoice(grid, box, area, chosen, history, tab) {
  history.group(tab, () => {
    grid.merge(area);
    if (chosen.r !== box.top || chosen.c !== box.left) {
      grid.setRange(a1(box.top, box.left), [[{ content: chosen.content, fmt: chosen.fmt ?? null }]], { detect: false });
    }
  });
}

export function runMergeCommand({ grid, view, sel, history, runWrite, promptKeep }) {
  const state = inspectMerge(grid, view, sel);
  if (!state.canAct) return false;
  if (state.isSingleMerge) {
    return runWrite(() => grid.unmerge(a1(state.box.top, state.box.left)));
  }
  if (state.filled.length === 0) return runWrite(() => grid.merge(state.area));
  if (state.filled.length === 1) {
    const [only] = state.filled;
    return runWrite(() => mergeKeepingChoice(grid, state.box, state.area, only, history, sel.tab));
  }
  promptKeep(state.filled, (chosen) => {
    runWrite(() => mergeKeepingChoice(grid, state.box, state.area, chosen, history, sel.tab));
  });
  return true;
}

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const VALID_KEY = /^[0-9A-Za-z]*[1-9A-Za-z]$/;
const MAX_COUNT = 9999999;

export const isKey = (key) => typeof key === "string" && VALID_KEY.test(key);

function midpoint(a, b) {
  if (b !== null) {
    let n = 0;
    while ((a[n] || "0") === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const da = a ? DIGITS.indexOf(a[0]) : 0;
  const db = b !== null ? DIGITS.indexOf(b[0]) : DIGITS.length;
  if (db - da > 1) return DIGITS[Math.round((da + db) / 2)];
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return DIGITS[da] + midpoint(a.slice(1), null);
}

export function keyBetween(a = null, b = null) {
  const low = a && isKey(a) ? a : null;
  const high = b && isKey(b) && (!low || low < b) ? b : null;
  return midpoint(low ?? "", high);
}

export function keysBetween(a, b, n) {
  if (n <= 0) return [];
  if (n === 1) return [keyBetween(a, b)];
  const mid = keyBetween(a, b);
  const half = Math.floor(n / 2);
  return [...keysBetween(a, mid, half), mid, ...keysBetween(mid, b, n - half - 1)];
}

export function nextSheetName(tabs) {
  const taken = new Set(tabs.map((t) => t.name.toLowerCase()));
  for (let n = 1; ; n++) {
    const candidate = `Sheet ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

export function nextCopyName(baseName, tabs) {
  const taken = new Set(tabs.map((t) => t.name.toLowerCase()));
  const first = `Copy of ${baseName}`;
  if (!taken.has(first.toLowerCase())) return first;
  for (let n = 2; ; n++) {
    const candidate = `Copy of ${baseName} ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

export function mintTabId(tabs, newId) {
  const taken = new Set(tabs.map((t) => t.id));
  for (let tries = 0; tries < 100; tries++) {
    const id = typeof newId === "function" ? newId("s") : `s${Date.now().toString(36)}${tries}`;
    if (id && !taken.has(id)) return id;
  }
  return `s${Date.now().toString(36)}`;
}

const cleanText = (text) => String(text ?? "").replace(/\r\n?/g, "\n").replace(/\0/g, "");

function parseCount(raw, min) {
  if (raw === null || !/^[0-9]{1,7}$/.test(raw.trim())) return undefined;
  const n = Number(raw.trim());
  return n >= min && n <= MAX_COUNT ? n : undefined;
}

function readDomCell(td) {
  const cell = { text: cleanText(td.textContent) };
  let bare = true;
  const set = (key, value) => {
    if (value === undefined || value === null || value === false) return;
    cell[key] = value;
    bare = false;
  };
  set("n", td.hasAttribute("n"));
  set("t", td.hasAttribute("t"));
  for (const key of ["f", "v", "fmt"]) {
    const val = td.getAttribute(key);
    set(key, val === null ? undefined : cleanText(val));
  }
  set("colspan", parseCount(td.getAttribute("colspan"), 2));
  set("rowspan", parseCount(td.getAttribute("rowspan"), 2));
  if (td.hasAttribute("hidden")) {
    set("hidden", true);
    cell.text = "";
  }
  const style = td.getAttribute("style");
  set("style", style === null ? undefined : cleanText(style));
  return bare && cell.text === "" ? null : cell;
}

function readDomRow(tr, frozen) {
  const row = {
    id: cleanText(tr.getAttribute("data-id") ?? ""),
    pos: cleanText(tr.getAttribute("data-pos") ?? ""),
  };
  if (frozen) row.frozen = true;
  if (tr.hasAttribute("hidden")) row.hidden = true;
  const style = tr.getAttribute("style");
  if (style !== null) row.style = cleanText(style);
  row.cells = [...tr.children]
    .filter((el) => el.localName === "td" || el.localName === "th")
    .map(readDomCell);
  return row;
}

function readDomCol(colEl) {
  const col = {
    id: cleanText(colEl.getAttribute("data-id") ?? ""),
    pos: cleanText(colEl.getAttribute("data-pos") ?? ""),
  };
  const fmt = colEl.getAttribute("fmt");
  if (fmt !== null) col.fmt = cleanText(fmt);
  if (colEl.hasAttribute("hidden")) col.hidden = true;
  const width = /width:\s*([0-9]{1,7})px/.exec(colEl.getAttribute("style") ?? "");
  if (width) col.width = Number(width[1]);
  return col;
}

// The size a new tab starts at: room to type around its data, as in Google Sheets.
export const NEW_TAB = { rows: 120, cols: 26 };

export function emptyTableHtml(tabId, sapGrid, { colsCount = NEW_TAB.cols, rowsCount = NEW_TAB.rows } = {}) {
  const taken = new Set();
  const mint = (prefix) => {
    for (let i = 0; i < 100; i++) {
      const id = sapGrid.newId(prefix);
      if (!taken.has(id)) {
        taken.add(id);
        return id;
      }
    }
    return `${prefix}${taken.size + 1}`;
  };
  const cols = keysBetween(null, null, colsCount).map((pos) => ({ id: mint("c"), pos }));
  const rows = keysBetween(null, null, rowsCount).map((pos) => ({ id: mint("r"), pos, cells: [] }));
  return sapGrid.createSheetWriter().table(tabId, { cols, rows });
}

export function duplicateTableHtml(tabId, table, sapGrid) {
  const sheet = { cols: [], rows: [] };
  const freezeCols = parseCount(table.getAttribute("freeze-cols"), 1);
  if (freezeCols !== undefined) sheet.freezeCols = freezeCols;
  if (table.hasAttribute("stale")) sheet.stale = true;
  const frozen = [];
  const data = [];
  for (const part of table.children) {
    const name = part.localName;
    if (name === "colgroup") {
      for (const col of part.children) if (col.localName === "col") sheet.cols.push(readDomCol(col));
    } else if (name === "col") {
      sheet.cols.push(readDomCol(part));
    } else if (name === "thead" || name === "tbody" || name === "tfoot") {
      const into = name === "thead" ? frozen : data;
      for (const tr of part.children) if (tr.localName === "tr") into.push(readDomRow(tr, name === "thead"));
    } else if (name === "tr") {
      data.push(readDomRow(part, false));
    }
  }
  sheet.rows = [...frozen, ...data];
  const source = sapGrid(table);
  if (source) sheet.rules = source.rules();
  return sapGrid.createSheetWriter().table(tabId, sheet);
}

export const FREEZE_MERGE_MESSAGE = "Merged cells can't cross the frozen columns. Unmerge them first, or freeze at another column.";
export const MERGE_FREEZE_MESSAGE = "Merged cells can't cross the frozen columns. Merge on one side of the line, or unfreeze columns first.";

// Whether a merged cell runs across the line after the first `cols` columns.
export function mergeCrossesCol(view, cols) {
  if (cols <= 0 || cols >= view.cols.length) return false;
  for (let r = 0; r < view.rows.length; r++) if (ownerOf(view, r, cols).c < cols) return true;
  return false;
}

export function frozenOf(table) {
  const rows = table?.tHead?.rows.length ?? 0;
  const rawCols = Number.parseInt(table?.getAttribute("freeze-cols") ?? "", 10);
  const cols = Number.isInteger(rawCols) && rawCols > 0 ? rawCols : 0;
  return { rows, cols };
}

export function appendBlankTab({ tabs, sapGrid, gridOf, runTabStep, customName = null, rowsCount = NEW_TAB.rows, colsCount = NEW_TAB.cols }) {
  const list = tabs.list();
  const grid = gridOf(list[0]?.table);
  if (!grid || typeof sapGrid?.createSheetWriter !== "function") return null;
  let maxPos = null;
  for (const t of list) {
    if (isKey(t.pos) && (maxPos === null || maxPos < t.pos)) maxPos = t.pos;
  }
  const pos = keyBetween(maxPos, null);
  const id = mintTabId(list, sapGrid.newId);
  const name = customName ?? nextSheetName(list);
  const html = emptyTableHtml(id, sapGrid, { colsCount, rowsCount });
  if (!runTabStep(() => grid.dispatch({ v: 1, t: "insertSheet", sheet: { id, name, pos, html } }))) return null;
  return { id, name };
}

export function createCommandActions({
  doc,
  win,
  workbook,
  chrome,
  overlays,
  editor,
  tabs,
  history,
  menu,
  getSel,
  viewOf,
  gridOf,
  windowOf,
  activeCellInfo,
  ensureReadyForAction,
  runFormat,
  runArea,
  oneRange,
  writeGrid,
  runTabStep,
  syncUI,
  refreshStatus = () => {},
  applySelection,
  applyMove,
  getFilter,
  subscribeGrids,
  restart,
  showDialog,
  clearDialog,
  onFillShortcut,
  onPasteSpecial,
  onClipboard,
  onShortcuts,
  onDropdown,
  onConditionalFormat,
  onInsertChart,
  onEditChart,
  onDeleteChart,
  isMac = () => false,
  measureText: customMeasure = null,
}) {
  let canvasCtx = null;
  let canvasTried = false;
  const measure = customMeasure ?? ((text, font) => {
    if (!canvasTried) {
      canvasTried = true;
      try {
        canvasCtx = doc.createElement("canvas").getContext?.("2d") ?? null;
      } catch {
        canvasCtx = null;
      }
    }
    if (!canvasCtx || typeof canvasCtx.measureText !== "function") return text.length * 8;
    if (font) canvasCtx.font = font;
    return canvasCtx.measureText(text).width;
  });

  function fitColumnWidth(table, rw, view, c) {
    if (!table || !view || c < 0 || c >= view.cols.length) return null;
    const cs = win.getComputedStyle(table);
    const font = cs.font || `${cs.fontWeight || "400"} ${cs.fontSize || "13px"} ${cs.fontFamily || "sans-serif"}`.trim();
    const visRows = overlays.visibleRows(table, rw, view.rows.length);
    const trs = [...(table.tHead ? [...table.tHead.rows] : []), ...[...table.tBodies].flatMap((group) => [...group.rows])];
    const cellAt = (r, col) => {
      const tr = trs[r];
      if (!tr) return null;
      let at = 0;
      for (const td of tr.children) {
        if (td.localName !== "td" && td.localName !== "th") continue;
        const span = parseCount(td.getAttribute("colspan"), 2) ?? 1;
        if (col >= at && col < at + span) return td;
        at += span;
      }
      return null;
    };
    let maxNeed = 0;
    let found = false;
    for (const r of visRows) {
      if (view.rowHidden?.(r)) continue;
      const cell = view.cell(r, c);
      if (!cell || cell.covered || (cell.span?.cols ?? 1) > 1 || !cell.text) continue;
      found = true;
      const td = cellAt(r, c);
      let cellFont = font;
      let extra = 18;
      if (td) {
        const tcs = win.getComputedStyle(td);
        cellFont = tcs.font || `${tcs.fontStyle || "normal"} ${tcs.fontWeight || "400"} ${tcs.fontSize || "13px"} ${tcs.fontFamily || "sans-serif"}`.trim();
        extra = (parseFloat(tcs.paddingLeft) || 0) + (parseFloat(tcs.paddingRight) || 0) + (parseFloat(tcs.borderLeftWidth) || 0) + (parseFloat(tcs.borderRightWidth) || 0);
      }
      for (const line of cell.text.split("\n")) maxNeed = Math.max(maxNeed, (measure(line, cellFont) || 0) + extra);
    }
    return found ? Math.min(600, Math.max(8, Math.ceil(maxNeed + 2))) : null;
  }
  function insertRowsAt(insertIndex, count, likeRow, wholeRows) {
    const sel = getSel();
    if (!sel) return;
    const prevView = viewOf(sel.tab);
    const prevBox = selectionBox(prevView, sel);
    if (!prevBox) return;
    if (!runFormat((grid) => grid.insertRows(insertIndex + 1, count, { like: likeRow }))) return;
    const nextView = viewOf(sel.tab);
    if (nextView.rows.length === 0 || nextView.cols.length === 0) return;
    const top = Math.min(insertIndex, nextView.rows.length - 1);
    const bottom = Math.min(insertIndex + count - 1, nextView.rows.length - 1);
    const nextSel = wholeRows
      ? {
          tab: sel.tab,
          anchor: { row: nextView.rows[top], col: nextView.cols[0] },
          focus: { row: nextView.rows[bottom], col: nextView.cols[nextView.cols.length - 1] },
          whole: "rows",
        }
      : (() => {
          const own = ownerOf(nextView, top, Math.min(prevBox.left, nextView.cols.length - 1));
          return {
            tab: sel.tab,
            anchor: { row: nextView.rows[own.r], col: nextView.cols[own.c] },
            focus: { row: nextView.rows[bottom], col: nextView.cols[Math.min(prevBox.right, nextView.cols.length - 1)] },
          };
        })();
    if (wholeRows) applySelection(nextSel);
    else applyMove(nextSel);
  }

  function insertColsAt(insertIndex, count, likeCol, wholeCols) {
    const sel = getSel();
    if (!sel) return;
    const prevView = viewOf(sel.tab);
    const prevBox = selectionBox(prevView, sel);
    if (!prevBox) return;
    if (!runFormat((grid) => grid.insertCols(colName(insertIndex), count, { like: likeCol }))) return;
    const nextView = viewOf(sel.tab);
    if (nextView.rows.length === 0 || nextView.cols.length === 0) return;
    const left = Math.min(insertIndex, nextView.cols.length - 1);
    const right = Math.min(insertIndex + count - 1, nextView.cols.length - 1);
    const nextSel = wholeCols
      ? {
          tab: sel.tab,
          anchor: { row: nextView.rows[0], col: nextView.cols[left] },
          focus: { row: nextView.rows[nextView.rows.length - 1], col: nextView.cols[right] },
          whole: "cols",
        }
      : (() => {
          const own = ownerOf(nextView, Math.min(prevBox.top, nextView.rows.length - 1), left);
          return {
            tab: sel.tab,
            anchor: { row: nextView.rows[own.r], col: nextView.cols[own.c] },
            focus: { row: nextView.rows[Math.min(prevBox.bottom, nextView.rows.length - 1)], col: nextView.cols[right] },
          };
        })();
    if (wholeCols) applySelection(nextSel);
    else applyMove(nextSel);
  }

  const deleteRowsAt = (top, bottom) => runFormat((grid) => grid.deleteRows(`${top + 1}:${bottom + 1}`));
  const deleteColsAt = (left, right) => runFormat((grid) => grid.deleteCols(`${colName(left)}:${colName(right)}`));
  const hiding = createHiding({ workbook, getSel, viewOf, runFormat, applySelection, ensureReadyForAction, chrome });
  const moving = createMoving({ getSel, viewOf, runFormat, ensureReadyForAction, chrome, getFilter });

  function sortSheetByCol(tabId, col, direction) {
    if (editor.editing && editor.canPick()) return editor.focus();
    if (!ensureReadyForAction()) return;
    const table = tabTable(workbook, tabId);
    const grid = gridOf(table);
    if (!grid) return;
    const view = viewOf(tabId);
    const frozen = frozenOf(table);
    const action = buildSheetSortAction(grid, view, {
      sheet: tabId,
      col,
      frozenRows: frozen.rows,
      direction,
    });
    if (!action) return;
    if (!writeGrid(() => grid.dispatch(action))) return;
    refreshStatus();
    syncUI({ announce: true });
    editor.focus();
  }

  function sortSelectedRange(tabId, direction) {
    if (editor.editing && editor.canPick()) return editor.focus();
    if (!ensureReadyForAction() || !oneRange()) return;
    const curSel = getSel();
    if (!curSel || curSel.tab !== tabId) return;
    const table = tabTable(workbook, tabId);
    const grid = gridOf(table);
    if (!grid) return;
    const view = viewOf(tabId);
    const box = selectionBox(view, curSel);
    if (!box) return;
    const anchorCol = view.cols.indexOf(curSel.anchor?.col ?? "");
    const col = curSel.whole === "cols" && anchorCol >= box.left && anchorCol <= box.right
      ? anchorCol
      : box.active.c;
    const frozenRows = frozenOf(table).rows;
    const sortBox = curSel.whole === "cols" ? { ...box, top: Math.max(box.top, frozenRows) } : box;
    const action = buildRangeSortAction(grid, view, { sheet: tabId, box: sortBox, col, direction });
    if (!action) return;
    const prevWhole = curSel.whole ?? null;
    const ar = view.rows.indexOf(curSel.anchor?.row ?? "");
    const ac = view.cols.indexOf(curSel.anchor?.col ?? "");
    const fr = view.rows.indexOf(curSel.focus?.row ?? "");
    const fc = view.cols.indexOf(curSel.focus?.col ?? "");
    const ok = writeGrid(() => {
      if (sortBox.top < frozenRows) {
        throw Object.assign(new Error("Sort can't move a frozen row. Select rows below the frozen ones."), {
          name: "GridRefused",
          code: "bad_action",
        });
      }
      if (action.cols !== null && rangeAnchorCutAtRight(view, sortBox)) {
        throw Object.assign(new Error("Sort can't move part of a merged cell."), {
          name: "GridRefused",
          code: "merge_cut",
        });
      }
      grid.dispatch(action);
    });
    if (!ok) return;
    if (!prevWhole && ar >= 0 && ac >= 0 && fr >= 0 && fc >= 0) {
      const nextView = viewOf(tabId);
      if (nextView.rows.length > 0 && nextView.cols.length > 0) {
        const ownA = ownerOf(
          nextView,
          Math.min(ar, nextView.rows.length - 1),
          Math.min(ac, nextView.cols.length - 1),
        );
        applySelection({
          tab: tabId,
          anchor: { row: nextView.rows[ownA.r], col: nextView.cols[ownA.c] },
          focus: {
            row: nextView.rows[Math.min(fr, nextView.rows.length - 1)],
            col: nextView.cols[Math.min(fc, nextView.cols.length - 1)],
          },
        });
        editor.focus();
        return;
      }
    }
    refreshStatus();
    syncUI({ announce: true });
    editor.focus();
  }

  function openRowHeaderMenu(r, anchor, x, y) {
    if (editor.editing && editor.canPick()) return editor.focus();
    if (!ensureReadyForAction() || !getSel()) return;
    const sel = getSel();
    const view = viewOf(sel.tab);
    const curSpan = axisSpan(view, sel);
    if (curSpan?.axis !== "rows" || r < curSpan.first || r > curSpan.last) {
      applySelection(selectRowsAt(view, sel, r));
    }
    const span = axisSpan(viewOf(getSel().tab), getSel());
    if (!span) return;
    const count = span.last - span.first + 1;
    const frozen = frozenOf(tabTable(workbook, getSel().tab));
    menu.open({
      anchor: x === null ? anchor : null,
      x: x ?? 0,
      y: y ?? 0,
      label: `Row ${r + 1} options`,
      items: [
        { id: "insert-above", label: `Insert ${count} above`, onSelect: () => insertRowsAt(span.first, count, span.first + 1, true) },
        { id: "insert-below", label: `Insert ${count} below`, onSelect: () => insertRowsAt(span.last + 1, count, span.last + 1, true) },
        { id: "delete-rows", label: `Delete ${spanLabel("rows", span.first, span.last)}`, onSelect: () => deleteRowsAt(span.first, span.last) },
        ...moving.menuItems("rows", span),
        ...hiding.menuItems("rows", span),
        { type: "separator" },
        { id: "freeze-rows", label: `Freeze up to row ${r + 1}`, onSelect: () => runFormat((g) => g.freeze({ rows: r + 1, cols: frozen.cols })) },
        { id: "unfreeze-rows", label: "Unfreeze rows", disabled: frozen.rows === 0, onSelect: () => runFormat((g) => g.freeze({ rows: 0, cols: frozen.cols })) },
      ],
    });
  }

  function openColHeaderMenu(c, anchor, x, y) {
    if (editor.editing && editor.canPick()) return editor.focus();
    if (!ensureReadyForAction() || !getSel()) return;
    const sel = getSel();
    const view = viewOf(sel.tab);
    const curSpan = axisSpan(view, sel);
    if (curSpan?.axis !== "cols" || c < curSpan.first || c > curSpan.last) {
      applySelection(selectColsAt(view, sel, c));
    }
    const curSel = getSel();
    const tabId = curSel.tab;
    const curView = viewOf(tabId);
    const span = axisSpan(curView, curSel);
    if (!span) return;
    const count = span.last - span.first + 1;
    const frozen = frozenOf(tabTable(workbook, tabId));
    const letter = colName(c);
    const canSortSheet = curView.rows.length - frozen.rows >= 2;
    menu.open({
      anchor: x === null ? anchor : null,
      x: x ?? 0,
      y: y ?? 0,
      label: `Column ${letter} options`,
      items: [
        { id: "insert-left", label: `Insert ${count} left`, onSelect: () => insertColsAt(span.first, count, colName(span.first), true) },
        { id: "insert-right", label: `Insert ${count} right`, onSelect: () => insertColsAt(span.last + 1, count, colName(span.last), true) },
        { id: "delete-cols", label: `Delete ${spanLabel("cols", span.first, span.last)}`, onSelect: () => deleteColsAt(span.first, span.last) },
        ...moving.menuItems("cols", span),
        ...hiding.menuItems("cols", span),
        { type: "separator" },
        { id: "sort-sheet-asc", label: "Sort sheet A to Z", disabled: !canSortSheet, onSelect: () => sortSheetByCol(tabId, c, "asc") },
        { id: "sort-sheet-desc", label: "Sort sheet Z to A", disabled: !canSortSheet, onSelect: () => sortSheetByCol(tabId, c, "desc") },
        { type: "separator" },
        { id: "freeze-cols", label: `Freeze up to column ${letter}`, onSelect: () => (mergeCrossesCol(curView, c + 1) ? chrome.showNotice(FREEZE_MERGE_MESSAGE) : runFormat((g) => g.freeze({ rows: frozen.rows, cols: c + 1 }))) },
        { id: "unfreeze-cols", label: "Unfreeze columns", disabled: frozen.cols === 0, onSelect: () => runFormat((g) => g.freeze({ rows: frozen.rows, cols: 0 })) },
      ],
    });
  }

  // Fill down and fill right copy the box's top row or left column, merged cells included,
  // so each needs the box to reach past that source.
  function fillReach(view, box) {
    let sourceBottom = box ? box.top : 0;
    let sourceRight = box ? box.left : 0;
    if (box) {
      for (let col = box.left; col <= box.right; col++) {
        const own = ownerOf(view, box.top, col);
        sourceBottom = Math.max(sourceBottom, own.r + own.rows - 1);
      }
      for (let row = box.top; row <= box.bottom; row++) {
        const own = ownerOf(view, row, box.left);
        sourceRight = Math.max(sourceRight, own.c + own.cols - 1);
      }
    }
    return { canFillDown: Boolean(box && box.bottom > sourceBottom), canFillRight: Boolean(box && box.right > sourceRight) };
  }

  function openCellContextMenu(r, c, x, y, { touch = false } = {}) {
    const sel = getSel();
    if (!sel) return;
    const tabId = sel.tab;
    const view = viewOf(tabId);
    const box = selectionBox(view, sel);
    const { canFillDown, canFillRight } = fillReach(view, box);
    const canSortRange = Boolean(box && box.bottom - box.top + 1 >= 2);
    const mac = Boolean(isMac?.());
    menu.open({
      x,
      y,
      label: "Cell options",
      items: [
        { id: "cut", label: "Cut", ...(touch ? {} : { detail: mac ? "⌘X" : "Ctrl+X" }), onSelect: () => onClipboard?.("cut", { touch }) },
        { id: "copy", label: "Copy", ...(touch ? {} : { detail: mac ? "⌘C" : "Ctrl+C" }), onSelect: () => onClipboard?.("copy", { touch }) },
        { id: "paste", label: "Paste", ...(touch ? {} : { detail: mac ? "⌘V" : "Ctrl+V" }), onSelect: () => onClipboard?.("paste", { touch }) },
        { type: "separator" },
        {
          id: "paste-special",
          label: "Paste special",
          items: [
            {
              id: "paste-values",
              label: "Values only",
              detail: mac ? "⌘⇧V" : "Ctrl+Shift+V",
              onSelect: () => onPasteSpecial?.("values"),
            },
            { id: "paste-format", label: "Format only", onSelect: () => onPasteSpecial?.("format") },
            { id: "paste-transpose", label: "Transposed", onSelect: () => onPasteSpecial?.("transpose") },
          ],
        },
        { type: "separator" },
        { id: "fill-down", label: "Fill down", disabled: !canFillDown, onSelect: () => onFillShortcut?.("down") },
        { id: "fill-right", label: "Fill right", disabled: !canFillRight, onSelect: () => onFillShortcut?.("right") },
        { type: "separator" },
        { id: "sort-range-asc", label: "Sort range A to Z", disabled: !canSortRange, onSelect: () => sortSelectedRange(tabId, "asc") },
        { id: "sort-range-desc", label: "Sort range Z to A", disabled: !canSortRange, onSelect: () => sortSelectedRange(tabId, "desc") },
        { type: "separator" },
        { id: "insert-row-above", label: "Insert row above", onSelect: () => insertRowsAt(r, 1, r + 1, false) },
        { id: "insert-col-left", label: "Insert column left", onSelect: () => insertColsAt(c, 1, colName(c), false) },
        { type: "separator" },
        { id: "delete-row", label: "Delete row", onSelect: () => deleteRowsAt(r, r) },
        { id: "delete-col", label: "Delete column", onSelect: () => deleteColsAt(c, c) },
        ...(gridOf(tabTable(workbook, tabId))
          ? [
              { type: "separator" },
              { id: "dropdown", label: "Dropdown…", disabled: editor.editing || !box, onSelect: () => onDropdown?.() },
              { id: "conditional-format", label: "Conditional formatting…", disabled: editor.editing, onSelect: () => onConditionalFormat?.() },
              { id: "chart", label: "Insert chart", disabled: editor.editing || !box, onSelect: () => onInsertChart?.() },
            ]
          : []),
        { type: "separator" },
        {
          id: "shortcuts",
          label: "Keyboard shortcuts",
          detail: mac ? "⌘/" : "Ctrl+/",
          onSelect: () => onShortcuts?.(),
        },
      ],
    });
  }

  function openChartContextMenu(ruleId, x, y) {
    if (!ensureReadyForAction()) return;
    menu.open({
      x: x ?? 0,
      y: y ?? 0,
      label: "Chart options",
      items: [
        { id: "edit-chart", label: "Edit chart…", onSelect: () => onEditChart?.(ruleId) },
        { id: "delete-chart", label: "Delete chart", danger: true, onSelect: () => onDeleteChart?.(ruleId) },
      ],
    });
  }

  function handleAddTab() {
    if (!ensureReadyForAction()) return;
    const added = appendBlankTab({ tabs, sapGrid: win.Sap?.grid, gridOf, runTabStep });
    if (!added) return;
    subscribeGrids();
    const view = viewOf(added.id);
    tabs.show(added.id);
    applySelection(createSelection(view, added.id), { announce: true, enteredTab: true });
    editor.focus();
  }

  function handleDuplicateTab(tabId) {
    if (!ensureReadyForAction()) return;
    const list = tabs.list();
    const idx = list.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const srcTab = list[idx];
    const sapGrid = win.Sap?.grid;
    const grid = gridOf(srcTab.table);
    if (!grid || typeof sapGrid?.createSheetWriter !== "function") return;
    const low = isKey(srcTab.pos) ? srcTab.pos : null;
    let end = idx + 1;
    while (end < list.length && (!isKey(list[end].pos) || (low !== null && list[end].pos <= low))) end += 1;
    const high = end < list.length && isKey(list[end].pos) ? list[end].pos : null;
    const keys = keysBetween(low, high, 1 + (end - (idx + 1)));
    const newId = mintTabId(list, sapGrid.newId);
    const name = nextCopyName(srcTab.name, list);
    const html = duplicateTableHtml(newId, srcTab.table, sapGrid);
    const ok = runTabStep(() => {
      for (let k = idx + 1; k < end; k++) {
        grid.dispatch({ v: 1, t: "moveSheet", sheet: list[k].id, pos: keys[1 + (k - (idx + 1))] });
      }
      grid.dispatch({ v: 1, t: "insertSheet", sheet: { id: newId, name, pos: keys[0], html } });
    });
    if (!ok) return;
    subscribeGrids();
    const view = viewOf(newId);
    tabs.show(newId);
    applySelection(createSelection(view, newId), { announce: true, enteredTab: true });
    editor.focus();
  }

  // `delta` counts shown tabs, as the strip and the menu show them: a move skips hidden tabs.
  function handleMoveTab(tabId, delta) {
    if (!ensureReadyForAction()) return;
    const list = tabs.list();
    const idx = list.findIndex((t) => t.id === tabId);
    const strip = tabs.shown();
    const target = strip[strip.findIndex((t) => t.id === tabId) + delta];
    if (idx === -1 || !strip.some((t) => t.id === tabId) || !target || target.id === tabId) return;
    const targetIdx = list.findIndex((t) => t.id === target.id);
    const grid = gridOf(list[idx].table);
    if (!grid) return;
    const others = list.filter((_, i) => i !== idx);
    const low = targetIdx > 0 && isKey(others[targetIdx - 1].pos) ? others[targetIdx - 1].pos : null;
    let end = targetIdx;
    while (end < others.length && (!isKey(others[end].pos) || (low !== null && others[end].pos <= low))) end += 1;
    const high = end < others.length && isKey(others[end].pos) ? others[end].pos : null;
    const keys = keysBetween(low, high, 1 + (end - targetIdx));
    const ok = runTabStep(() => {
      for (let k = targetIdx; k < end; k++) {
        grid.dispatch({ v: 1, t: "moveSheet", sheet: others[k].id, pos: keys[1 + (k - targetIdx)] });
      }
      grid.dispatch({ v: 1, t: "moveSheet", sheet: tabId, pos: keys[0] });
    });
    if (!ok) return;
    syncUI();
    editor.focus();
  }

  function handleDeleteTab(tabId) {
    if (!ensureReadyForAction()) return;
    const tab = tabs.list().find((t) => t.id === tabId);
    if (!tab) return;
    showDialog(tabId, openDeleteTabDialog({
      doc,
      theme: chrome.theme,
      container: chrome.topRoot,
      tabName: tab.name,
      getReturnFocus: () => editor.textarea,
      onConfirm: () => {
        clearDialog();
        const freshTab = tabs.list().find((t) => t.id === tabId);
        const grid = gridOf(freshTab?.table ?? tabs.list()[0]?.table);
        if (!grid) return;
        if (!runTabStep(() => grid.dispatch({ v: 1, t: "deleteSheet", sheet: tabId }))) return;
        restart();
      },
      onCancel: () => {
        clearDialog();
      },
    }));
  }

  // A tab's color or hidden mark, one undo step; `{ color: null }` clears the color.
  function handleTabLook(tabId, look) {
    if (!ensureReadyForAction()) return;
    const tab = tabs.list().find((t) => t.id === tabId);
    const grid = gridOf(tab?.table);
    if (!grid) return;
    if (!runTabStep(() => grid.dispatch({ v: 1, t: "changeSheet", sheet: tabId, ...look }))) return;
    if (look.hidden === false) {
      tabs.show(tabId);
      applySelection(createSelection(viewOf(tabId), tabId), { announce: true, enteredTab: true });
    } else syncUI();
    editor.focus();
  }

  function pickTabColor(tabId, raw) {
    const hex = normalHex(raw);
    if (!hex) return;
    rememberColor(win, hex);
    handleTabLook(tabId, { color: hex });
  }

  function openTabContextMenu(tabId, btn, x, y) {
    if (!ensureReadyForAction()) return;
    const tab = tabs.list().find((t) => t.id === tabId);
    const strip = tabs.shown();
    const idx = strip.findIndex((t) => t.id === tabId);
    if (!tab) return;
    const rect = btn?.getBoundingClientRect?.();
    const menuX = x || rect?.left || 0;
    const menuY = y || (rect ? rect.top - 4 : 0);
    menu.open({
      x: menuX,
      y: menuY,
      label: `Sheet ${tab.name} options`,
      items: [
        { id: "rename-tab", label: "Rename", onSelect: () => startTabRename(tabId) },
        { id: "duplicate-tab", label: "Duplicate", onSelect: () => handleDuplicateTab(tabId) },
        { type: "separator" },
        { id: "move-tab-left", label: "Move left", disabled: idx <= 0, onSelect: () => handleMoveTab(tabId, -1) },
        { id: "move-tab-right", label: "Move right", disabled: idx === -1 || idx >= strip.length - 1, onSelect: () => handleMoveTab(tabId, 1) },
        { type: "separator" },
        ...colorRows({
          current: tab.color,
          recent: recentColors(win),
          onPick: (hex) => pickTabColor(tabId, hex),
          onCustom: () => openCustomColor("Custom tab color", tab.color, (hex) => pickTabColor(tabId, hex)),
          label: "Tab color",
          customId: "tab-custom-color",
        }),
        { id: "tab-color-reset", label: "Reset color", disabled: !tab.color, onSelect: () => handleTabLook(tabId, { color: null }) },
        { type: "separator" },
        tab.hidden
          ? { id: "show-tab", label: "Show", onSelect: () => handleTabLook(tabId, { hidden: false }) }
          : { id: "hide-tab", label: "Hide", disabled: strip.length <= 1, onSelect: () => handleTabLook(tabId, { hidden: true }) },
        { id: "delete-tab", label: "Delete", danger: true, onSelect: () => handleDeleteTab(tabId) },
      ],
    });
  }

  // The tab strip's Hidden tabs button: each hidden tab, with Show.
  function openHiddenTabsMenu(btn, hidden) {
    if (!ensureReadyForAction() || hidden.length === 0) return;
    menu.open({
      anchor: btn,
      label: "Hidden tabs",
      items: hidden.map((tab) => ({ id: "show-hidden-tab", label: `Show ${tab.name}`, onSelect: () => handleTabLook(tab.id, { hidden: false }) })),
    });
  }

  function openCustomNumberFormat() {
    if (!ensureReadyForAction()) return;
    const sel = getSel();
    if (!sel) return;
    const info = activeCellInfo();
    showDialog(
      sel.tab,
      openCustomFormatDialog({
        doc,
        win,
        theme: chrome.theme,
        container: chrome.topRoot,
        initialFmt: info?.effectiveFmt ?? "",
        activeValue: info?.cell?.value ?? null,
        getReturnFocus: () => editor.textarea,
        onConfirm: (fmt) => {
          clearDialog();
          runArea((g, v, range) => applyNumberFormat(g, v, range, fmt, { preset: false }));
        },
        onCancel: () => {
          clearDialog();
        },
      }),
    );
  }

  // The toolbar's Sort: the selected range (two rows or more), or the whole sheet by the active
  // cell's column.
  function openSortMenu() {
    const sel = getSel();
    if (!sel) return;
    const tabId = sel.tab;
    const view = viewOf(tabId);
    const box = selectionBox(view, sel);
    const c = view.cols.indexOf(sel.anchor.col);
    if (!box || c === -1) return;
    const letter = colName(c);
    const frozen = frozenOf(tabTable(workbook, tabId));
    const canSortSheet = view.rows.length - frozen.rows >= 2;
    const canSortRange = box.bottom - box.top + 1 >= 2;
    menu.open({
      anchor: chrome.getButton("sort"),
      label: "Sort",
      items: [
        { id: "sort-range-asc", label: "Sort range A to Z", disabled: !canSortRange, onSelect: () => sortSelectedRange(tabId, "asc") },
        { id: "sort-range-desc", label: "Sort range Z to A", disabled: !canSortRange, onSelect: () => sortSelectedRange(tabId, "desc") },
        { type: "separator" },
        { id: "sort-sheet-asc", label: `Sort sheet by column ${letter}, A to Z`, disabled: !canSortSheet, onSelect: () => sortSheetByCol(tabId, c, "asc") },
        { id: "sort-sheet-desc", label: `Sort sheet by column ${letter}, Z to A`, disabled: !canSortSheet, onSelect: () => sortSheetByCol(tabId, c, "desc") },
      ],
    });
  }

  function numberFormatItems() {
    const info = activeCellInfo();
    return numberFormatMenuItems({
      activeValue: info?.cell?.value ?? null,
      activeFmt: info?.effectiveFmt ?? null,
      formatValue: win.Sap?.grid?.formatValue,
      region: gridOf(tabTable(workbook, getSel()?.tab))?.region?.() ?? null,
      shownOf: win.Sap?.grid?.shownOf,
      onPick: (fmt) => runArea((g, v, range) => applyNumberFormat(g, v, range, fmt)),
      onCustom: openCustomNumberFormat,
    });
  }

  function openNumberFormatMenu() {
    menu.open({ anchor: chrome.getButton("number-format"), label: "Number format", items: numberFormatItems() });
  }

  function openCustomColor(title, current, onPick) {
    if (!ensureReadyForAction()) return;
    const sel = getSel();
    if (!sel) return;
    showDialog(
      sel.tab,
      openCustomColorDialog({
        doc,
        theme: chrome.theme,
        container: chrome.topRoot,
        title,
        initial: current,
        getReturnFocus: () => editor.textarea,
        onConfirm: (hex) => {
          clearDialog();
          onPick(hex);
        },
        onCancel: () => {
          clearDialog();
        },
      }),
    );
  }

  function openColorMenu(kind) {
    const info = activeCellInfo();
    const st = cellStyleState(info?.cell);
    const isText = kind === "text";
    const current = isText ? st.color : st.fillColor;
    const pick = (hex) => {
      rememberColor(win, hex);
      runArea((g, v, range) => (isText ? applyTextColor(g, v, range, hex) : applyFillColor(g, v, range, hex)));
    };
    menu.open({
      anchor: chrome.getButton(isText ? "text-color" : "fill-color"),
      label: isText ? "Text color" : "Fill color",
      items: colorMenuItems({
        current,
        recent: recentColors(win),
        onPick: pick,
        onCustom: () => openCustomColor(isText ? "Custom text color" : "Custom fill color", current, pick),
      }),
    });
  }

  // The border line this person picked last; it lasts until the page reloads, as in Google Sheets.
  let borderPick = { px: 1, color: BORDER_COLOR };

  // A weight or a color reopens the menu, so the next pick is the preset that uses them.
  function pickBorderLine(next) {
    borderPick = { ...borderPick, ...next };
    if (next.color) rememberColor(win, next.color);
    openBordersMenu();
  }

  function openBordersMenu() {
    menu.open({
      anchor: chrome.getButton("borders"),
      label: "Borders",
      focusFirst: true,
      items: borderMenuItems({
        weight: borderPick.px,
        color: borderPick.color,
        recent: recentColors(win),
        onPick: (preset) => runArea((g, v, range) => applyBorder(g, v, range, preset, borderLine(borderPick.px, borderPick.color))),
        onWeight: (px) => pickBorderLine({ px }),
        onColor: (color) => pickBorderLine({ color }),
        onCustomColor: () => openCustomColor("Custom border color", borderPick.color, (color) => pickBorderLine({ color })),
      }),
    });
  }

  function alignItems() {
    const st = cellStyleState(activeCellInfo()?.cell);
    return alignMenuItems({
      current: st.align,
      vertical: st.verticalAlign,
      onPick: (align) => runArea((g, v, range) => applyAlign(g, v, range, align)),
      onPickVertical: (valign) => runArea((g, v, range) => applyCellStyle(g, v, range, { "vertical-align": valign })),
    });
  }

  function openAlignMenu() {
    menu.open({ anchor: chrome.getButton("align"), label: "Align", items: alignItems() });
  }

  const vocabulary = () => win.Sap?.grid?.vocabulary ?? {};

  function fontSizeItems() {
    const st = cellStyleState(activeCellInfo()?.cell);
    return fontSizeMenuItems({
      current: st.fontSize,
      range: vocabulary().fontPoints,
      onPick: (pt) => runArea((g, v, range) => applyCellStyle(g, v, range, { "font-size": `${pt}pt` })),
    });
  }

  function openFontSizeMenu() {
    menu.open({ anchor: chrome.getButton("font-size"), label: "Font size", items: fontSizeItems() });
  }

  function openFontFamilyMenu() {
    const st = cellStyleState(activeCellInfo()?.cell);
    menu.open({
      anchor: chrome.getButton("font-family"),
      label: "Font",
      items: fontFamilyMenuItems({
        current: st.fontFamily,
        fonts: vocabulary().fonts,
        onPick: (name) => runArea((g, v, range) => applyCellStyle(g, v, range, { "font-family": name })),
      }),
    });
  }

  function rotationItems() {
    const st = cellStyleState(activeCellInfo()?.cell);
    const rotations = vocabulary().rotations;
    return rotationMenuItems({
      current: rotationOf(st.style, rotations),
      onPick: (key) => runArea((g, v, range) => applyCellStyle(g, v, range, rotationStyle(key, rotations))),
    });
  }

  function openRotateMenu() {
    menu.open({ anchor: chrome.getButton("rotate"), label: "Text rotation", items: rotationItems() });
  }

  function triggerMerge() {
    const sel = getSel();
    if (editor.editing || !sel || !oneRange()) return;
    const table = tabTable(workbook, sel.tab);
    const grid = gridOf(table);
    if (!grid) return;
    const view = viewOf(sel.tab);
    const frozenCols = frozenOf(table).cols;
    const box = selectionBox(view, sel);
    if (frozenCols > 0 && box && box.left < frozenCols && box.right >= frozenCols && !inspectMerge(grid, view, sel).isSingleMerge) {
      chrome.showNotice(MERGE_FREEZE_MESSAGE);
      return;
    }
    runMergeCommand({
      grid,
      view,
      sel,
      history,
      runWrite: (fn) => {
        const ok = writeGrid(fn);
        if (ok) syncUI({ announce: true });
        return ok;
      },
      promptKeep: (filled, onChoose) => {
        showDialog(sel.tab, openMergeKeepDialog({
          doc,
          theme: chrome.theme,
          container: chrome.topRoot,
          items: filled,
          totalCount: filled.length,
          getReturnFocus: () => editor.textarea,
          onConfirm: (chosen) => {
            clearDialog();
            onChoose(chosen);
          },
          onCancel: () => {
            clearDialog();
          },
        }));
      },
    });
  }

  function handleInsertAxisShortcut() {
    const sel = getSel();
    if (!sel || !oneRange()) return;
    const view = viewOf(sel.tab);
    const span = axisSpan(view, sel);
    if (span?.axis === "cols") {
      insertColsAt(span.first, span.last - span.first + 1, colName(span.first), true);
      return;
    }
    if (span?.axis === "rows") {
      insertRowsAt(span.first, span.last - span.first + 1, span.first + 1, true);
      return;
    }
    const box = selectionBox(view, sel);
    if (box) insertRowsAt(box.top, 1, box.top + 1, false);
  }

  function handleDeleteAxisShortcut() {
    const sel = getSel();
    if (!sel || !oneRange()) return;
    const span = axisSpan(viewOf(sel.tab), sel);
    if (span?.axis === "rows") deleteRowsAt(span.first, span.last);
    else if (span?.axis === "cols") deleteColsAt(span.first, span.last);
  }

  function handleContextMenuShortcut() {
    const sel = getSel();
    if (!sel) return;
    const view = viewOf(sel.tab);
    const span = axisSpan(view, sel);
    if (span?.axis === "rows") {
      const hdr = overlays.shadow.querySelector(`[data-row="${span.first}"]`);
      openRowHeaderMenu(span.first, hdr, null, null);
      return;
    }
    if (span?.axis === "cols") {
      const hdr = overlays.shadow.querySelector(`[data-col="${span.first}"]`);
      openColHeaderMenu(span.first, hdr, null, null);
      return;
    }
    const box = selectionBox(view, sel);
    if (!box) return;
    const table = tabTable(workbook, sel.tab);
    const cb = overlays.cellBox(table, windowOf(table), box.active.r, box.active.c);
    openCellContextMenu(box.active.r, box.active.c, cb?.left ?? 0, (cb?.top ?? 0) + (cb?.height ?? 0));
  }

  function handleResizeCol(c, px) {
    if (editor.editing && editor.canPick()) return editor.focus();
    if (!ensureReadyForAction() || !getSel()) return;
    const sel = getSel();
    const span = axisSpan(viewOf(sel.tab), sel);
    const multi = span?.axis === "cols" && c >= span.first && c <= span.last;
    const area = multi ? `${colName(span.first)}:${colName(span.last)}` : `${colName(c)}:${colName(c)}`;
    runFormat((grid) => grid.setColWidth(area, Math.max(8, Math.round(px))));
    editor.focus();
  }

  function handleResizeRow(r, px) {
    if (editor.editing && editor.canPick()) return editor.focus();
    if (!ensureReadyForAction() || !getSel()) return;
    const sel = getSel();
    const span = axisSpan(viewOf(sel.tab), sel);
    const multi = span?.axis === "rows" && r >= span.first && r <= span.last;
    const first = multi ? span.first : r;
    const last = multi ? span.last : r;
    runFormat((grid) => grid.setRowHeight(`${first + 1}:${last + 1}`, Math.max(12, Math.round(px))));
    editor.focus();
  }

  function handleFitCol(c) {
    if (editor.editing && editor.canPick()) return editor.focus();
    if (!ensureReadyForAction() || !getSel()) return;
    const sel = getSel();
    const table = tabTable(workbook, sel.tab);
    const view = viewOf(sel.tab);
    const span = axisSpan(view, sel);
    const rw = windowOf(table);
    const cols = span?.axis === "cols" && c >= span.first && c <= span.last
      ? Array.from({ length: span.last - span.first + 1 }, (_, i) => span.first + i)
      : [c];
    runFormat((grid) => {
      if (cols.length === 1) {
        const px = fitColumnWidth(table, rw, view, cols[0]);
        if (px !== null) grid.setColWidth(`${colName(cols[0])}:${colName(cols[0])}`, px);
        return;
      }
      history.group(sel.tab, () => {
        for (const col of cols) {
          const px = fitColumnWidth(table, rw, view, col);
          if (px !== null) grid.setColWidth(`${colName(col)}:${colName(col)}`, px);
        }
      });
    });
    editor.focus();
  }

  function startTabRename(tabId) {
    return chrome.mountTabRename(tabId, ({ tab, theme, isCurrent, finish }) => {
      const input = bevelInput("input", {
        theme,
        rules: [
          "display:inline-block",
          "width:116px",
          "height:26px",
          "block-size:26px",
          "min-block-size:26px",
          "padding:0 8px",
          `font:500 12px/24px ${FONT_SANS}`,
        ],
      });
      input.value = tab.name;
      input.setAttribute("aria-label", "Rename sheet");
      input.setAttribute("data-tab-rename", tabId);
      let settled = false;
      const commit = () => {
        if (settled || !isCurrent(input)) return false;
        settled = true;
        if (handleRenameTab(tabId, input.value) === false) {
          settled = false;
          input.focus();
          return false;
        }
        finish();
        return true;
      };
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          commit();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          settled = true;
          finish();
          handleRenameTab(tabId, null);
        }
      });
      input.addEventListener("blur", commit);
      return { input, commit };
    });
  }

  function handleRenameTab(tabId, nextName) {
    if (nextName === null) {
      chrome.hideNotice();
      editor.focus();
      return true;
    }
    const tab = tabs.list().find((t) => t.id === tabId);
    if (!tab) return true;
    if (nextName === tab.name) {
      chrome.hideNotice();
      editor.focus();
      return true;
    }
    const grid = gridOf(tab.table);
    if (!grid) return true;
    const ok = runTabStep(() => grid.dispatch({ v: 1, t: "renameSheet", sheet: tabId, name: nextName }));
    if (!ok) return false;
    syncUI();
    editor.focus();
    return true;
  }

  // The menu bar's menus: Sheet's own commands, placed where Google Sheets puts them, so a
  // person who knows Sheets finds each one. Toolbar commands run through the toolbar's own
  // handlers (chrome.run), so a menu item and its button can never disagree.
  function topMenuItems(name, { fileItems = [], view: shown = {}, onToggleView, onLink, onPrint } = {}) {
    const mac = Boolean(isMac?.());
    const keys = (onMac, other) => ({ detail: mac ? onMac : other });
    const sep = { type: "separator" };
    const tool = (id, label, more = {}) => ({ id, label, disabled: !chrome.can(id), onSelect: () => chrome.run(id), ...more });
    const sel = getSel();
    const tabId = sel?.tab ?? null;
    const view = tabId ? viewOf(tabId) : null;
    const box = view && sel ? selectionBox(view, sel) : null;
    const table = tabId ? tabTable(workbook, tabId) : null;
    const canEdit = Boolean(box && gridOf(table)) && !editor.editing;
    const top = box?.top ?? 0;
    const bottom = box?.bottom ?? 0;
    const left = box?.left ?? 0;
    const right = box?.right ?? 0;
    const rows = bottom - top + 1;
    const cols = right - left + 1;
    const frozen = table ? frozenOf(table) : { rows: 0, cols: 0 };
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
    switch (name) {
      case "File":
        return [...fileItems, ...(fileItems.length ? [sep] : []), { id: "print", label: "Print", ...keys("⌘P", "Ctrl+P"), onSelect: () => onPrint?.() }];
      case "Edit": {
        const { canFillDown, canFillRight } = fillReach(view, box);
        return [
          tool("undo", "Undo", keys("⌘Z", "Ctrl+Z")),
          tool("redo", "Redo", keys("⌘⇧Z", "Ctrl+Y")),
          sep,
          { id: "cut", label: "Cut", disabled: !canEdit, ...keys("⌘X", "Ctrl+X"), onSelect: () => onClipboard?.("cut", {}) },
          { id: "copy", label: "Copy", disabled: !box, ...keys("⌘C", "Ctrl+C"), onSelect: () => onClipboard?.("copy", {}) },
          { id: "paste", label: "Paste", disabled: !canEdit, ...keys("⌘V", "Ctrl+V"), onSelect: () => onClipboard?.("paste", {}) },
          {
            id: "paste-special",
            label: "Paste special",
            disabled: !canEdit,
            items: [
              { id: "paste-values", label: "Values only", ...keys("⌘⇧V", "Ctrl+Shift+V"), onSelect: () => onPasteSpecial?.("values") },
              { id: "paste-format", label: "Format only", onSelect: () => onPasteSpecial?.("format") },
              { id: "paste-transpose", label: "Transposed", onSelect: () => onPasteSpecial?.("transpose") },
            ],
          },
          sep,
          { id: "fill-down", label: "Fill down", disabled: !canEdit || !canFillDown, ...keys("⌘D", "Ctrl+D"), onSelect: () => onFillShortcut?.("down") },
          { id: "fill-right", label: "Fill right", disabled: !canEdit || !canFillRight, ...keys("⌘R", "Ctrl+R"), onSelect: () => onFillShortcut?.("right") },
          sep,
          {
            id: "delete",
            label: "Delete",
            disabled: !canEdit,
            items: [
              { id: "delete-rows", label: capital(spanLabel("rows", top, bottom)), onSelect: () => deleteRowsAt(top, bottom) },
              { id: "delete-cols", label: capital(spanLabel("cols", left, right)), onSelect: () => deleteColsAt(left, right) },
            ],
          },
          sep,
          tool("find", "Find and replace", keys("⌘⇧H", "Ctrl+H")),
        ];
      }
      case "View": {
        const freezeRows = (n) => runFormat((g) => g.freeze({ rows: n, cols: frozen.cols }));
        const freezeCols = (n) => (mergeCrossesCol(view, n) ? chrome.showNotice(FREEZE_MERGE_MESSAGE) : runFormat((g) => g.freeze({ rows: frozen.rows, cols: n })));
        const upToRow = bottom + 1;
        const upToCol = right + 1;
        return [
          {
            id: "show",
            label: "Show",
            items: [
              { id: "show-formula-bar", label: "Formula bar", checked: shown.formulaBar !== false, onSelect: () => onToggleView?.("formulaBar") },
              { id: "show-gridlines", label: "Gridlines", checked: shown.gridlines !== false, onSelect: () => onToggleView?.("gridlines") },
            ],
          },
          {
            id: "freeze",
            label: "Freeze",
            disabled: !canEdit,
            items: [
              { id: "freeze-rows-0", label: "No rows", checked: frozen.rows === 0, onSelect: () => freezeRows(0) },
              { id: "freeze-rows-1", label: "1 row", checked: frozen.rows === 1, onSelect: () => freezeRows(1) },
              { id: "freeze-rows-2", label: "2 rows", checked: frozen.rows === 2, onSelect: () => freezeRows(2) },
              ...(upToRow > 2 ? [{ id: "freeze-rows-sel", label: `Up to row ${upToRow}`, checked: frozen.rows === upToRow, onSelect: () => freezeRows(upToRow) }] : []),
              sep,
              { id: "freeze-cols-0", label: "No columns", checked: frozen.cols === 0, onSelect: () => freezeCols(0) },
              { id: "freeze-cols-1", label: "1 column", checked: frozen.cols === 1, onSelect: () => freezeCols(1) },
              { id: "freeze-cols-2", label: "2 columns", checked: frozen.cols === 2, onSelect: () => freezeCols(2) },
              ...(upToCol > 2 ? [{ id: "freeze-cols-sel", label: `Up to column ${colName(right)}`, checked: frozen.cols === upToCol, onSelect: () => freezeCols(upToCol) }] : []),
            ],
          },
        ];
      }
      case "Insert":
        return [
          {
            id: "insert-rows",
            label: "Rows",
            disabled: !canEdit,
            items: [
              { id: "insert-rows-above", label: `Insert ${plural(rows, "row")} above`, onSelect: () => insertRowsAt(top, rows, top + 1, false) },
              { id: "insert-rows-below", label: `Insert ${plural(rows, "row")} below`, onSelect: () => insertRowsAt(bottom + 1, rows, bottom + 1, false) },
            ],
          },
          {
            id: "insert-cols",
            label: "Columns",
            disabled: !canEdit,
            items: [
              { id: "insert-cols-left", label: `Insert ${plural(cols, "column")} left`, onSelect: () => insertColsAt(left, cols, colName(left), false) },
              { id: "insert-cols-right", label: `Insert ${plural(cols, "column")} right`, onSelect: () => insertColsAt(right + 1, cols, colName(right), false) },
            ],
          },
          tool("add-tab", "Sheet"),
          sep,
          tool("chart", "Chart"),
          { id: "link", label: "Link", disabled: !canEdit, ...keys("⌘K", "Ctrl+K"), onSelect: () => onLink?.() },
          sep,
          tool("checkbox", "Checkbox"),
          tool("dropdown", "Dropdown"),
        ];
      case "Format": {
        const wrapped = chrome.isOn("wrap");
        return [
          { id: "format-number", label: "Number", disabled: !canEdit, items: numberFormatItems() },
          {
            id: "format-text",
            label: "Text",
            disabled: !canEdit,
            items: [
              tool("bold", "Bold", { checked: chrome.isOn("bold"), ...keys("⌘B", "Ctrl+B") }),
              tool("italic", "Italic", { checked: chrome.isOn("italic"), ...keys("⌘I", "Ctrl+I") }),
              tool("strikethrough", "Strikethrough", { checked: chrome.isOn("strikethrough"), ...keys("⌘⇧X", "Alt+Shift+5") }),
            ],
          },
          { id: "format-align", label: "Alignment", disabled: !canEdit, items: alignItems() },
          {
            id: "format-wrap",
            label: "Wrapping",
            disabled: !canEdit,
            items: [
              { id: "wrap-overflow", label: "Overflow", checked: !wrapped, onSelect: () => wrapped && chrome.run("wrap") },
              { id: "wrap-wrap", label: "Wrap", checked: wrapped, onSelect: () => !wrapped && chrome.run("wrap") },
            ],
          },
          { id: "format-rotation", label: "Rotation", disabled: !canEdit, items: rotationItems() },
          { id: "format-font-size", label: "Font size", disabled: !canEdit, items: fontSizeItems() },
          tool("merge", chrome.isOn("merge") ? "Unmerge cells" : "Merge cells"),
          sep,
          tool("conditional-format", "Conditional formatting"),
          sep,
          {
            id: "clear-format",
            label: "Clear formatting",
            disabled: !canEdit,
            ...keys("⌘\\", "Ctrl+\\"),
            onSelect: () => runArea((g, v, range) => applyClearFormatting(g, v, range, history)),
          },
        ];
      }
      case "Data": {
        const c = view && sel ? view.cols.indexOf(sel.anchor.col) : -1;
        const canSortSheet = Boolean(view) && c !== -1 && view.rows.length - frozen.rows >= 2 && canEdit;
        const canSortRange = canEdit && rows >= 2;
        const letter = c === -1 ? "" : colName(c);
        return [
          {
            id: "sort-sheet",
            label: "Sort sheet",
            disabled: !canSortSheet,
            items: [
              { id: "sort-sheet-asc", label: `Sort sheet by column ${letter}, A to Z`, onSelect: () => sortSheetByCol(tabId, c, "asc") },
              { id: "sort-sheet-desc", label: `Sort sheet by column ${letter}, Z to A`, onSelect: () => sortSheetByCol(tabId, c, "desc") },
            ],
          },
          {
            id: "sort-range",
            label: "Sort range",
            disabled: !canSortRange,
            items: [
              { id: "sort-range-asc", label: "Sort range A to Z", onSelect: () => sortSelectedRange(tabId, "asc") },
              { id: "sort-range-desc", label: "Sort range Z to A", onSelect: () => sortSelectedRange(tabId, "desc") },
            ],
          },
          sep,
          tool("filter", chrome.isOn("filter") ? "Remove filter" : "Create a filter"),
        ];
      }
      case "Help":
        return [{ id: "shortcuts", label: "Keyboard shortcuts", ...keys("⌘/", "Ctrl+/"), onSelect: () => onShortcuts?.() }];
      default:
        return [];
    }
  }

  function runToolbarCommand(id) {
    const sel = getSel();
    const seen = new Set();
    let state;
    switch (id) {
      case "number-format":
        openNumberFormatMenu();
        break;
      case "currency":
        runArea((g, v, range) => applyNumberFormat(g, v, range, "$#,##0.00"));
        break;
      case "percent":
        runArea((g, v, range) => applyNumberFormat(g, v, range, "0.00%"));
        break;
      case "decimals-less":
        runArea((g, v, range) => applyDecimals(g, v, range, history, -1, win.Sap?.grid?.adjustDecimals, seen));
        break;
      case "decimals-more":
        runArea((g, v, range) => applyDecimals(g, v, range, history, 1, win.Sap?.grid?.adjustDecimals, seen));
        break;
      case "bold":
      case "italic":
      case "strikethrough":
      case "wrap":
        runArea((g, v, range) => applyStyleToggle(g, v, range, history, id, (state ??= styleToggleState(g, v, sel))));
        break;
      case "text-color":
        openColorMenu("text");
        break;
      case "fill-color":
        openColorMenu("fill");
        break;
      case "borders":
        openBordersMenu();
        break;
      case "merge":
        triggerMerge();
        break;
      case "align":
        openAlignMenu();
        break;
      case "font-size":
        openFontSizeMenu();
        break;
      case "font-family":
        openFontFamilyMenu();
        break;
      case "rotate":
        openRotateMenu();
        break;
      case "add-tab":
        handleAddTab();
        break;
      case "insert-row": {
        const view = viewOf(sel.tab);
        const span = axisSpan(view, sel);
        if (span?.axis === "rows") insertRowsAt(span.last + 1, span.last - span.first + 1, span.last + 1, true);
        else {
          const box = selectionBox(view, sel);
          if (box) insertRowsAt(box.bottom + 1, 1, box.bottom + 1, false);
        }
        break;
      }
    }
  }

  return {
    openRowHeaderMenu,
    openColHeaderMenu,
    openCellContextMenu,
    openChartContextMenu,
    handleAddTab,
    handleMoveTab,
    openTabContextMenu,
    openHiddenTabsMenu,
    openNumberFormatMenu,
    openSortMenu,
    openColorMenu,
    openBordersMenu,
    openAlignMenu,
    triggerMerge,
    handleResizeCol,
    handleResizeRow,
    handleFitCol,
    startTabRename,
    handleRenameTab,
    runToolbarCommand,
    topMenuItems,
    handleInsertAxisShortcut,
    handleDeleteAxisShortcut,
    handleContextMenuShortcut,
    hide: hiding.hide,
    unhide: hiding.unhide,
    unhideSpan: hiding.unhideSpan,
    moveSpan: moving.moveSpan,
  };
}
