import {
  bevelBox,
  bevelButton,
  bevelIconButton,
  bevelInput,
  bevelSurface,
  bevelText,
  protectIcon,
  setShown,
} from "../ui/bevel-controls.js";
import { FONT_MONO, FONT_SANS, TOKENS } from "../ui/bevel.js";
import { set } from "../lib/hostile-css.js";
import { resolveTheme } from "../ui/theme.js";
import { themed } from "../ui/theme-parts.js";
import { mountEditorUI } from "../ui/editor-ui.js";

const LONG_PRESS_MS = 420;
const TAB_DRAG_SLOP = 6;

const svgFill = (d) => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
// The toolbar's icons: one 24 px line set, drawn at 18 px.
const line = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
// A color tool's bar under its glyph shows the active cell's color.
const BAR = '<rect data-bar="" x="4" y="19" width="16" height="2.6" rx=".6" fill="currentColor" stroke="none"/>';
// Phosphor's paint bucket, in a box that leaves room for the color bar.
const BUCKET = "M234.53,139.07a8,8,0,0,0,3.13-13.24L122.17,10.34a8,8,0,0,0-11.31,0L70.25,51,45.65,26.34A8,8,0,0,0,34.34,37.66l24.6,24.6L15,106.17a24,24,0,0,0,0,33.94L99.89,225a24,24,0,0,0,33.94,0l78.49-78.49Zm-32.19-5.24-79.83,79.83a8,8,0,0,1-11.31,0L26.34,128.8a8,8,0,0,1,0-11.31L70.25,73.57l29.12,29.12a28,28,0,1,0,11.31-11.32L81.57,62.26l35-34.95L217.19,128l-11.72,3.9A8.09,8.09,0,0,0,202.34,133.83Zm-86.83-26.31,0,0a13.26,13.26,0,1,1-.05.06S115.51,107.53,115.51,107.52Zm123.15,56a8,8,0,0,0-13.32,0C223.57,166.23,208,190.09,208,208a24,24,0,0,0,48,0C256,190.09,240.43,166.23,238.66,163.56ZM232,216a8,8,0,0,1-8-8c0-6.8,4-16.32,8-24.08,4,7.76,8,17.34,8,24.08A8,8,0,0,1,232,216Z";

const ICONS = {
  undo: line('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  redo: line('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
  paint: line('<rect x="4" y="4" width="13" height="5" rx="1"/><path d="M17 6.5h2a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-7a1 1 0 0 0-1 1v1.5"/><rect x="9.5" y="14" width="3" height="6" rx="1"/>'),
  currency: line('<path d="M12 3.5v17"/><path d="M15.8 7.5c-.5-1.3-1.9-2-3.8-2-2.2 0-3.7 1.1-3.7 2.6 0 3.3 7.7 2.1 7.7 5.6 0 1.6-1.6 2.8-4 2.8-2 0-3.5-.8-4-2.2"/>'),
  percent: line('<path d="M18 6 6 18"/><circle cx="7.5" cy="7.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/>'),
  decLess: line('<circle cx="4.5" cy="13.5" r="1.1" fill="currentColor" stroke="none"/><rect x="8" y="4" width="7.5" height="11" rx="3.75"/><path d="M19.5 19.5H9m0 0 2.5-2.5M9 19.5l2.5 2.5"/>'),
  decMore: line('<circle cx="2.8" cy="13.5" r="1.1" fill="currentColor" stroke="none"/><rect x="5.5" y="4" width="6.5" height="11" rx="3.25"/><rect x="14" y="4" width="6.5" height="11" rx="3.25"/><path d="M8 19.5h11.5m0 0L17 17m2.5 2.5L17 22"/>'),
  bold: line('<path d="M7 5h5.8a3.5 3.5 0 0 1 0 7H7V5Zm0 7h6.8a3.5 3.5 0 0 1 0 7H7v-7Z"/>'),
  italic: line('<path d="M10 5h6M8 19h6M13.5 5l-3 14"/>'),
  strike: line('<path d="M4 12h16"/><path d="M15.6 7.5c-.6-1.4-2-2.2-3.7-2.2-2.2 0-3.7 1.1-3.7 2.6 0 1.4 1.1 2.1 3.3 2.6M8 16.3c.6 1.5 2.1 2.4 4.1 2.4 2.4 0 4-1.2 4-2.9 0-1-.5-1.8-1.6-2.3"/>'),
  textColor: line('<path d="M7.5 15.5 12 4.8l4.5 10.7M9.1 12h5.8"/>' + BAR),
  fillColor: line(`<svg x="3" y="0" width="17" height="17" viewBox="0 0 256 256"><path d="${BUCKET}" fill="currentColor" stroke="none"/></svg>${BAR}`),
  borders: line('<rect x="4.5" y="4.5" width="15" height="15"/><path d="M12 4.5v15M4.5 12h15"/>'),
  merge: line('<rect x="3.5" y="5" width="17" height="14" rx="1.2"/><path d="M6.8 12h3.7m0 0-1.9-1.9M10.5 12l-1.9 1.9M17.2 12h-3.7m0 0 1.9-1.9M13.5 12l1.9 1.9"/>'),
  alignLeft: line('<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>'),
  alignCenter: line('<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>'),
  alignRight: line('<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>'),
  wrap: line('<path d="M4 6.5h16M4 12h11.5a3 3 0 0 1 0 6H12m0 0 2-2m-2 2 2 2M4 17.5h4.5"/>'),
  rotate: line('<path d="M6 18 18 6m0 0h-4.5M18 6v4.5M6.5 12.5l1-5.5 4.5 3.3"/>'),
  filter: line('<path d="M4 5.5h16l-6.2 7v5l-3.6 1.8v-6.8L4 5.5Z"/>'),
  sort: line('<path d="M7 5v14m0 0-3-3m3 3 3-3M13.5 6.5h6.5M13.5 11h4.5M13.5 15.5h2.8"/>'),
  checkbox: line('<rect x="4.5" y="4.5" width="15" height="15" rx="2"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/>'),
  chart: line('<path d="M4 19.5h16M7.5 19.5V12M12 19.5V6M16.5 19.5v-5.5"/>'),
  search: line('<circle cx="10.5" cy="10.5" r="5.5"/><path d="m14.6 14.6 4.9 4.9"/>'),
  addRow: line('<rect x="3.5" y="12.5" width="17" height="6.5" rx="1"/><path d="M12 4.5v5.5M9.2 7.2h5.6"/>'),
  more: line('<circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none"/>'),
  close: svgFill("M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"),
  check: line('<path d="m5 12.5 4.2 4.2L19 7"/>'),
  caret: '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 3.6 5 6.4l2.8-2.8"/></svg>',
};
const ALIGN_ICONS = { left: "alignLeft", center: "alignCenter", right: "alignRight" };

// [id, label, kind, icon]: "icon" is a tool, "menu" an icon that opens a menu, "value" a menu
// that shows the active cell's value.
const GROUPS = [
  ["history", [
    ["undo", "Undo", "icon", "undo"],
    ["redo", "Redo", "icon", "redo"],
    ["paint-format", "Paint format", "icon", "paint"],
  ]],
  ["number", [
    ["number-format", "Number format", "value"],
    ["currency", "Format as currency", "icon", "currency"],
    ["percent", "Format as percent", "icon", "percent"],
    ["decimals-less", "Fewer decimal places", "icon", "decLess"],
    ["decimals-more", "More decimal places", "icon", "decMore"],
  ]],
  ["font", [
    ["font-family", "Font", "value"],
    ["font-size", "Font size", "value"],
  ]],
  ["text", [
    ["bold", "Bold", "icon", "bold"],
    ["italic", "Italic", "icon", "italic"],
    ["strikethrough", "Strikethrough", "icon", "strike"],
    ["text-color", "Text color", "menu", "textColor"],
    ["fill-color", "Fill color", "menu", "fillColor"],
  ]],
  ["cell", [
    ["borders", "Borders", "menu", "borders"],
    ["merge", "Merge cells", "icon", "merge"],
    ["align", "Align", "menu", "alignLeft"],
    ["wrap", "Text wrapping", "icon", "wrap"],
    ["rotate", "Text rotation", "menu", "rotate"],
  ]],
  ["data", [
    ["filter", "Filter", "icon", "filter"],
    ["sort", "Sort", "menu", "sort"],
    ["checkbox", "Insert checkbox", "icon", "checkbox"],
    ["chart", "Insert chart", "icon", "chart"],
    ["find", "Find and replace", "icon", "search"],
    ["insert-row", "Insert row", "icon", "addRow"],
  ]],
];

// The menu bar, as Google Sheets names it.
export const TOP_MENUS = ["File", "Edit", "View", "Insert", "Format", "Data", "Help"];

export const PHONE_MAX = 760;
export const COMPACT_MAX = 960;

// The sheet's own width picks the layout, so a sheet in a narrow column acts like one on a phone.
export function layoutFor(width) {
  if (!(width > 0)) return "wide";
  return width < PHONE_MAX ? "phone" : width < COMPACT_MAX ? "compact" : "wide";
}

const PHONE_ORDER = ["undo", "bold", "number-format", "filter", "insert-row"];
const PHONE_ONLY = new Set(["insert-row"]);
// When the bar is too narrow, tools move into More in this order: the least used first.
const FOLD_ORDER = [
  "find", "chart", "checkbox", "sort", "filter", "rotate", "wrap", "merge", "decimals-more", "decimals-less",
  "strikethrough", "paint-format", "borders", "align", "percent", "currency", "fill-color", "text-color",
  "font-family", "font-size", "italic", "redo",
];
const PHONE_LABELS = { "number-format": "$%" };
// A label that changes with the active cell keeps its button from jumping as the cell changes.
const MIN_WIDTHS = { "number-format": "84px", "font-family": "84px", "font-size": "40px" };
const QUICK_KEYS = ["=", "(", ")", ":", "+", "$"];

// Bevel controls rebuild their inline style on each state change; pinned declarations survive it.
function pinStyle(el, props) {
  if (el.pin) el.pin(props);
  else for (const [prop, value] of Object.entries(props)) set(el, prop, value);
}

function appendSvg(parent, markup, size) {
  const holder = parent.ownerDocument.createElement("span");
  holder.innerHTML = markup;
  const svg = holder.firstElementChild;
  if (svg) {
    protectIcon(svg, size);
    parent.append(svg);
  }
  return svg;
}

function makeToolButton([id, label, kind, icon], theme, onCommand) {
  const value = kind === "value";
  const btn = bevelButton("", {
    small: true,
    variant: "tool",
    onClick: (event) => onCommand(id, event),
    theme,
    parts: ["sheet.tool"],
    extra: value
      ? ["height:30px", "padding:0 6px 0 8px", "gap:4px", `font:400 12.5px/1 ${FONT_SANS}`, "white-space:nowrap", "justify-content:space-between", "flex:none"]
      : kind === "menu"
        ? ["height:30px", "padding:0 3px 0 5px", "gap:1px", "flex:none"]
        : ["width:30px", "height:30px", "padding:0", "display:inline-grid", "place-items:center", "flex:none"],
    labelExtra: ["display:inline-flex", "align-items:center", "gap:inherit", "pointer-events:none"],
  });
  const span = btn.firstChild;
  span.textContent = "";
  let textEl = null;
  let iconEl = null;
  if (value) {
    textEl = bevelText("span", ["font:inherit", "color:inherit", "max-width:112px", "overflow:hidden", "text-overflow:ellipsis"], "", { theme, role: null });
    span.append(textEl);
  } else {
    iconEl = appendSvg(span, ICONS[icon], 18);
  }
  if (kind !== "icon") {
    appendSvg(span, ICONS.caret, 10);
    btn.setAttribute("aria-haspopup", "menu");
  }
  btn.setAttribute("aria-label", label);
  btn.title = label;
  btn.setAttribute("data-command", id);
  btn.addEventListener("mousedown", (e) => e.preventDefault());
  return { btn, span, textEl, iconEl, icon, display: kind === "icon" ? "inline-grid" : "inline-flex", pressed: false };
}

export function createChrome({
  scrollBox,
  commands = {},
  onSelectTab,
  onTabMenu,
  onMoveTab,
  onHiddenTabs,
  onRenameTab,
  onRenameTabStart,
  onGoTo,
  onCancelGoTo,
  onCommit,
  onCancel,
  onMoreMenu,
  onQuickKey,
  onLayoutChange,
  onTopMenu,
} = {}) {
  const doc = scrollBox.ownerDocument ?? document;
  const win = doc.defaultView ?? window;
  const parent = scrollBox.parentElement ?? doc.body;
  const theme = resolveTheme({ live: true });
  const registry = new Map(Object.entries(commands));
  const doubles = new Map();
  const buttons = new Map();
  const buttonMeta = new Map();
  let longPressTimer = null;

  const clearLongPress = () => {
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  const topRoot = bevelBox("div", [
    "display:block",
    "width:100%",
    `color-scheme:${theme.scheme}`,
    `font:13px/1.4 ${FONT_SANS}`,
    `background:${TOKENS.ground}`,
    `color:${TOKENS.ink}`,
  ], { theme });

  // The page's own colors when it gives a theme, else Bevel's.
  const tone = (name, fallback) => (themed(theme) && theme.tokens[name]) || fallback;

  const toolbar = bevelBox("div", [
    "display:flex",
    "align-items:center",
    "flex-wrap:nowrap",
    "gap:2px",
    "min-height:40px",
    "padding:0 8px",
    "overflow:hidden",
    `background:${tone("background", TOKENS.ground)}`,
    `border-bottom:1px solid ${tone("border", TOKENS["line-2"])}`,
  ], { theme });
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", "Formatting and sheet tools");

  const groupEls = new Map();
  const toolGroup = new Map();
  const lastText = new Map();
  const runTool = (cmdId, event) => (event?.detail === 2 && doubles.has(cmdId) ? doubles.get(cmdId)() : registry.get(cmdId)?.());
  GROUPS.forEach(([name, items], gIdx) => {
    let sep = null;
    if (gIdx > 0) {
      sep = bevelBox("span", [
        "display:inline-block",
        "width:1px",
        "height:18px",
        "margin:0 5px",
        "flex:none",
        `background:${tone("border", TOKENS["line-2"])}`,
      ], { theme });
      sep.setAttribute("aria-hidden", "true");
      toolbar.append(sep);
    }
    const groupEl = bevelBox("div", ["display:inline-flex", "align-items:center", "gap:2px", "flex:none"], { theme });
    groupEl.setAttribute("data-toolbar-group", name);
    for (const spec of items) {
      const id = spec[0];
      const meta = makeToolButton(spec, theme, runTool);
      meta.btn.setDisabled(!registry.has(id));
      buttons.set(id, meta.btn);
      buttonMeta.set(id, meta);
      toolGroup.set(id, name);
      groupEl.append(meta.btn);
    }
    groupEls.set(name, { groupEl, sep });
    toolbar.append(groupEl);
  });
  lastText.set("number-format", "Automatic");
  lastText.set("font-family", "Default");
  lastText.set("font-size", "10");

  let layout = null;
  // Tools the bar had no room for; More lists them.
  let folded = new Set();
  const shownIn = (id, at = layout) => {
    if (PHONE_ONLY.has(id)) return at === "phone";
    if (at === "phone") return PHONE_ORDER.includes(id);
    return !folded.has(id);
  };
  const inMore = (id) => !PHONE_ONLY.has(id) && !shownIn(id);

  let extraMoreItems = [];
  const moreMeta = makeToolButton(["more", "More tools", "icon", "more"], theme, () => onMoreMenu?.(moreItems(), moreBtn));
  const moreBtn = moreMeta.btn;
  moreBtn.setAttribute("aria-haspopup", "menu");
  pinStyle(moreBtn, { "margin-inline-start": "auto" });
  toolbar.append(moreBtn);

  function paintMore() {
    const phoneMenus = layout === "phone" && Boolean(onTopMenu) && !editingNow;
    moreBtn.setDisabled(!phoneMenus && extraMoreItems.length === 0 && ![...buttonMeta.keys()].some((id) => inMore(id) && registry.has(id)));
  }

  function moreItems() {
    const items = [];
    for (const [, specs] of GROUPS) {
      const ids = specs.map((spec) => spec[0]).filter(inMore);
      if (ids.length === 0) continue;
      if (items.length) items.push({ type: "separator" });
      for (const id of ids) {
        items.push({
          id,
          label: buttonMeta.get(id).btn.getAttribute("aria-label"),
          disabled: !registry.has(id),
          onSelect: () => registry.get(id)?.(),
        });
      }
    }
    if (extraMoreItems.length > 0) {
      if (items.length) items.push({ type: "separator" });
      items.push(...extraMoreItems);
    }
    // A phone has no room for the menu bar, so More opens each menu.
    if (layout === "phone" && onTopMenu) {
      if (items.length) items.push({ type: "separator" });
      for (const name of TOP_MENUS) items.push({ id: `menu-${name.toLowerCase()}`, label: name, onSelect: () => onTopMenu(name, moreBtn) });
    }
    return items;
  }

  function setRoomMenu(items = []) {
    extraMoreItems = Array.isArray(items) ? items : [];
    if (layout) paintMore();
  }

  // The menu bar: File to Help. A page places it with [sheet-menubar], beside the document's
  // name; a page without one gets it as the first row of the sheet's top UI.
  const menubar = bevelBox("div", [
    "display:flex",
    "align-items:center",
    "gap:1px",
    "min-width:0",
    "flex-wrap:nowrap",
    `color-scheme:${theme.scheme}`,
    `font:13px/1.4 ${FONT_SANS}`,
    `color:${tone("text", TOKENS.ink)}`,
  ], { theme });
  menubar.setAttribute("role", "menubar");
  menubar.setAttribute("aria-label", "Sheet menus");
  menubar.setAttribute("data-sheet-menubar", "");
  let openTop = null;
  for (const name of TOP_MENUS) {
    const btn = bevelButton(name, {
      small: true,
      variant: "tool",
      onClick: () => onTopMenu?.(name, btn),
      theme,
      parts: ["sheet.menu"],
      extra: ["height:26px", "padding:0 7px", `font:400 13px/1 ${FONT_SANS}`, `color:${tone("text", TOKENS.ink)}`, "flex:none"],
    });
    btn.setAttribute("role", "menuitem");
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("data-top-menu", name);
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    // With one menu open, pointing at another name opens that one, as in any menu bar.
    btn.addEventListener("pointerenter", () => {
      if (openTop && openTop !== name) onTopMenu?.(name, btn);
    });
    menubar.append(btn);
  }
  if (!onTopMenu) setShown(menubar, false, "flex");
  const menuButton = (name) => [...menubar.children].find((btn) => btn.getAttribute("data-top-menu") === name) ?? null;
  const menuSlot = doc.querySelector?.("[sheet-menubar]") ?? null;
  const menubarRow = menuSlot
    ? null
    : bevelBox("div", ["display:flex", "align-items:center", "min-height:30px", "padding:0 4px", `background:${tone("background", TOKENS.ground)}`], { theme });
  menubarRow?.append(menubar);

  const formulaBar = bevelBox("div", [
    "display:flex",
    "align-items:center",
    "gap:0",
    "height:auto",
    "min-height:30px",
    "padding:0",
    `background:${tone("surface", TOKENS.surface)}`,
    `border-bottom:1px solid ${tone("border", TOKENS["line-2"])}`,
  ], { theme });

  const monoTheme = {
    ...theme,
    parts: {
      ...theme.parts,
      "sheet.formulaInput": { ...theme.parts?.["sheet.formulaInput"], base: { ...theme.parts?.["sheet.formulaInput"]?.base, "font-family": FONT_MONO } },
      "sheet.nameBox": { ...theme.parts?.["sheet.nameBox"], base: { ...theme.parts?.["sheet.nameBox"]?.base, "font-family": FONT_MONO } },
    },
  };

  const nameBox = bevelInput("input", {
    theme: monoTheme,
    rules: [
      "width:88px",
      "min-width:62px",
      "height:30px",
      "block-size:30px",
      "min-block-size:30px",
      "padding:0 8px",
      "text-align:center",
      "background:transparent",
      "border:0",
      `border-right:1px solid ${tone("border", TOKENS.line)}`,
      "border-radius:0",
      `font:500 12px/28px ${FONT_MONO}`,
      "font-variant-numeric:tabular-nums",
    ],
    parts: ["sheet.nameBox"],
  });
  nameBox.type = "text";
  nameBox.spellcheck = false;
  nameBox.setAttribute("autocomplete", "off");
  nameBox.setAttribute("aria-label", "Name box");
  nameBox.setAttribute("data-sheet-name-box", "");
  nameBox.title = "Name box";
  Object.defineProperty(nameBox, "textContent", {
    configurable: true,
    get() {
      return this.value;
    },
    set(next) {
      this.value = String(next ?? "");
    },
  });

  const fxActions = bevelBox("div", ["display:inline-flex", "align-items:center", "gap:2px"], { theme });
  const cancelBtn = bevelIconButton(ICONS.close, { label: "Cancel edit", onClick: () => onCancel?.(), theme });
  cancelBtn.addEventListener("mousedown", (e) => e.preventDefault());
  const commitBtn = bevelIconButton(ICONS.check, { label: "Commit edit", onClick: () => onCommit?.(), theme });
  commitBtn.addEventListener("mousedown", (e) => e.preventDefault());
  cancelBtn.setDisabled(true);
  commitBtn.setDisabled(true);
  fxActions.append(cancelBtn, commitBtn);

  const fxBadge = bevelText("span", [
    "display:inline-flex",
    "align-items:center",
    "justify-content:center",
    "flex:none",
    "width:30px",
    `font:500 12px/1 ${FONT_MONO}`,
    `color:${TOKENS.muted}`,
  ], "fx", { theme, role: "mutedText" });
  fxBadge.setAttribute("aria-hidden", "true");

  const formulaInput = bevelInput("textarea", {
    theme: monoTheme,
    rules: [
      "flex:1 1 auto",
      "min-width:0",
      "height:auto",
      "block-size:auto",
      "padding:0 8px",
      `font:400 12.5px ${FONT_MONO}`,
      "line-height:20px",
      "font-variant-numeric:tabular-nums",
      "resize:none",
      "overflow:hidden",
      "white-space:pre",
    ],
    parts: ["sheet.formulaInput"],
  });
  formulaInput.rows = 1;
  formulaInput.spellcheck = false;
  formulaInput.setAttribute("autocomplete", "off");
  formulaInput.setAttribute("aria-label", "Formula bar");

  formulaBar.append(nameBox, fxActions, fxBadge, formulaInput);

  const quickKeys = bevelBox("div", ["display:none", "flex-basis:100%", "gap:6px", "padding:6px 0 0"], { theme });
  quickKeys.setAttribute("data-sheet-quick-keys", "");
  quickKeys.setAttribute("role", "group");
  quickKeys.setAttribute("aria-label", "Formula symbols");
  for (const key of QUICK_KEYS) {
    const btn = bevelButton(key, {
      small: true,
      onClick: () => onQuickKey?.(key),
      theme,
      extra: ["flex:1 1 0", "min-width:44px", "padding:0", `font:600 15px/1 ${FONT_MONO}`],
    });
    btn.setAttribute("aria-label", `Type ${key}`);
    btn.addEventListener("pointerdown", (e) => e.preventDefault());
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    quickKeys.append(btn);
  }
  formulaBar.append(quickKeys);

  let editingNow = false;
  let keyboardInset = 0;
  const DOCK = {
    position: "fixed",
    left: "0",
    right: "0",
    "z-index": "2147482000",
    height: "auto",
    "min-height": "52px",
    padding: "6px 8px calc(6px + env(safe-area-inset-bottom))",
    "flex-wrap": "wrap",
    "border-top": `1px solid ${TOKENS["line-2"]}`,
  };
  const BAR = {
    position: "static",
    left: "auto",
    right: "auto",
    "z-index": "auto",
    // A touch screen's Bevel controls are 40 to 44 px tall, so the bar grows to hold them.
    height: "auto",
    "min-height": "30px",
    padding: "0 8px",
    "flex-wrap": "nowrap",
    "border-top": "0",
  };
  // On a phone the formula bar is the edit bar: hidden while reading, docked above the
  // keyboard while editing.
  // A phone-width sheet docks its edit bar only for a finger: a mouse user in a narrow
  // window keeps the formula bar and the name box (Go to) where they always are.
  let touchMode = Boolean(win.matchMedia?.("(pointer: coarse)")?.matches);
  const docked = () => layout === "phone" && touchMode;
  // View ▸ Show ▸ Formula bar. The phone's edit bar still shows while a cell is edited.
  let formulaWanted = true;
  function paintFormulaBar() {
    const phone = docked();
    // Enter and Escape commit and cancel on a keyboard; a finger gets the X and check buttons.
    setShown(fxActions, phone, "inline-flex");
    for (const btn of [cancelBtn, commitBtn]) pinStyle(btn, { "min-width": phone ? "44px" : "0" });
    const dock = phone && editingNow;
    for (const [prop, value] of Object.entries(dock ? DOCK : BAR)) set(formulaBar, prop, value);
    set(formulaBar, "bottom", dock ? `${keyboardInset}px` : "auto");
    setShown(formulaBar, phone ? editingNow : formulaWanted, "flex");
    setShown(quickKeys, dock, "flex");
  }
  const viewport = win.visualViewport ?? null;
  const onViewport = () => {
    const next = Math.max(0, Math.round(win.innerHeight - viewport.height - viewport.offsetTop));
    if (next === keyboardInset) return;
    keyboardInset = next;
    if (docked() && editingNow) paintFormulaBar();
  };
  viewport?.addEventListener("resize", onViewport);
  viewport?.addEventListener("scroll", onViewport);

  const noticeText = bevelText("span", ["flex:1 1 auto", `font:500 12.5px/1.4 ${FONT_SANS}`, `color:${TOKENS.ox}`], "", { theme });
  let noticeActionFn = null;
  let noticeSecondaryFn = null;
  const noticeActionBtn = bevelButton("", {
    small: true,
    variant: "primary",
    onClick: () => noticeActionFn?.(),
    theme,
  });
  noticeActionBtn.setAttribute("data-sheet-notice-action", "");
  noticeActionBtn.addEventListener("mousedown", (e) => e.preventDefault());
  setShown(noticeActionBtn, false, "inline-flex");
  const noticeSecondaryBtn = bevelButton("", {
    small: true,
    variant: "default",
    onClick: () => noticeSecondaryFn?.(),
    theme,
  });
  noticeSecondaryBtn.setAttribute("data-sheet-notice-secondary", "");
  noticeSecondaryBtn.addEventListener("mousedown", (e) => e.preventDefault());
  setShown(noticeSecondaryBtn, false, "inline-flex");
  const noticeDismiss = bevelButton("Dismiss", {
    small: true,
    variant: "quiet",
    onClick: () => hideNotice(),
    theme,
  });
  noticeDismiss.addEventListener("mousedown", (e) => e.preventDefault());
  const noticeBar = bevelSurface("div", [
    "display:none",
    "align-items:center",
    "justify-content:space-between",
    "gap:10px",
    "padding:6px 10px",
    `background:${TOKENS["ox-soft"]}`,
    `border:1px solid ${TOKENS.ox}`,
    "box-shadow:none",
  ], { theme });
  noticeBar.setAttribute("role", "alert");
  noticeBar.setAttribute("data-sheet-notice", "");
  noticeBar.hidden = true;
  noticeBar.append(noticeText, noticeSecondaryBtn, noticeActionBtn, noticeDismiss);

  const findSlot = doc.createElement("div");
  if (menubarRow) topRoot.append(menubarRow);
  topRoot.append(toolbar, formulaBar, findSlot, noticeBar);

  const bottomRoot = bevelBox("div", [
    "display:flex",
    "align-items:stretch",
    "justify-content:space-between",
    "gap:8px",
    "min-height:32px",
    "padding:0 8px",
    `color-scheme:${theme.scheme}`,
    `background:${tone("background", TOKENS.ground)}`,
    `border-top:1px solid ${tone("border", TOKENS["line-2"])}`,
    `font:12px/1.3 ${FONT_SANS}`,
    `color:${tone("text", TOKENS.ink)}`,
  ], { theme });

  const tabStrip = bevelBox("div", ["display:flex", "align-items:stretch", "gap:2px", "overflow-x:auto", "min-width:0", "flex:1 1 auto"], { theme });
  tabStrip.setAttribute("role", "tablist");
  tabStrip.setAttribute("aria-label", "Workbook sheets");

  const addTabBtn = bevelButton("+", {
    small: true,
    variant: "quiet",
    onClick: () => registry.get("add-tab")?.(),
    theme,
    extra: ["width:28px", "min-width:28px", "flex:0 0 auto", "height:28px", "padding:0"],
  });
  addTabBtn.setAttribute("aria-label", "Add sheet");
  addTabBtn.setAttribute("data-command", "add-tab");
  addTabBtn.setDisabled(!registry.has("add-tab"));
  addTabBtn.addEventListener("mousedown", (e) => e.preventDefault());
  buttons.set("add-tab", addTabBtn);

  const tabsHolder = bevelBox("div", ["position:relative", "display:inline-flex", "align-items:center", "gap:2px", "flex:0 0 auto"], { theme });
  // Shown only while some tab is hidden; it lists them, each with Show.
  const hiddenTabsBtn = bevelButton("", {
    small: true,
    variant: "quiet",
    onClick: () => onHiddenTabs?.(hiddenTabsBtn, currentHidden),
    theme,
    extra: ["flex:0 0 auto", "height:28px", "padding:0 8px", "font-size:12px", "white-space:nowrap"],
  });
  hiddenTabsBtn.setAttribute("aria-haspopup", "menu");
  hiddenTabsBtn.setAttribute("data-hidden-tabs", "");
  hiddenTabsBtn.addEventListener("mousedown", (e) => e.preventDefault());
  setShown(hiddenTabsBtn, false, "inline-flex");
  tabStrip.append(addTabBtn, tabsHolder, hiddenTabsBtn);
  const tabDropMark = bevelBox("div", ["position:absolute", "top:2px", "bottom:2px", "width:2px", "pointer-events:none", `background:${TOKENS.brass}`], { theme });
  tabDropMark.setAttribute("data-tab-drop", "");
  tabDropMark.setAttribute("aria-hidden", "true");
  setShown(tabDropMark, false);

  const roomChipSlot = bevelBox("div", ["display:none", "align-items:center"], { theme });
  roomChipSlot.setAttribute("data-sheet-room-slot", "");

  const statusText = bevelText("div", [
    "display:inline-flex",
    "align-items:center",
    `font:500 11.5px/1 ${FONT_MONO}`,
    "font-variant-numeric:tabular-nums",
    `color:${TOKENS["ink-2"]}`,
  ], "", { theme, role: "mutedText" });
  statusText.setAttribute("data-sheet-status", "");
  // A phone shows the short form the interface gives (the sum alone), so the tab names keep their room.
  let statusFull = "";
  let statusShort = "";

  const bottomRight = bevelBox("div", ["display:inline-flex", "align-items:center", "gap:8px", "flex:none"], { theme });
  bottomRight.append(roomChipSlot, statusText);
  bottomRoot.append(tabStrip, bottomRight);

  function setRoomChip(el = null) {
    roomChipSlot.textContent = "";
    if (el) roomChipSlot.append(el);
    setShown(roomChipSlot, Boolean(el), "inline-flex");
  }

  const topUI = mountEditorUI({
    name: "sheet-top",
    content: topRoot,
    parent,
    before: scrollBox,
    attributes: { "sap-ignore": "" },
  });
  const bottomUI = mountEditorUI({
    name: "sheet-bottom",
    content: bottomRoot,
    parent,
    before: scrollBox.nextSibling,
    attributes: { "sap-ignore": "" },
  });
  const menubarUI = menuSlot
    ? mountEditorUI({ name: "sheet-menubar", content: menubar, parent: menuSlot, attributes: { "sap-ignore": "" } })
    : null;

  function showNotice(message, action = null) {
    noticeText.textContent = message;
    if (action && typeof action.onAction === "function") {
      noticeActionFn = action.onAction;
      noticeActionBtn.textContent = action.label || "Fix";
      setShown(noticeActionBtn, true, "inline-flex");
    } else {
      noticeActionFn = null;
      setShown(noticeActionBtn, false, "inline-flex");
    }
    if (action?.secondary && typeof action.secondary.onAction === "function") {
      noticeSecondaryFn = action.secondary.onAction;
      noticeSecondaryBtn.textContent = action.secondary.label || "";
      setShown(noticeSecondaryBtn, true, "inline-flex");
    } else {
      noticeSecondaryFn = null;
      setShown(noticeSecondaryBtn, false, "inline-flex");
    }
    setShown(noticeBar, true, "flex");
  }

  function hideNotice(only) {
    if (only !== undefined && noticeText.textContent !== only) return;
    noticeText.textContent = "";
    noticeActionFn = null;
    noticeSecondaryFn = null;
    setShown(noticeActionBtn, false, "inline-flex");
    setShown(noticeSecondaryBtn, false, "inline-flex");
    setShown(noticeBar, false, "flex");
  }

  function setEditing(editing) {
    cancelBtn.setDisabled(!editing);
    commitBtn.setDisabled(!editing);
    editingNow = editing;
    paintFormulaBar();
    if (layout) paintMore();
  }

  function showTools() {
    const phone = layout === "phone";
    for (const [id, meta] of buttonMeta) setShown(meta.btn, shownIn(id), meta.display);
    for (const [name, { groupEl, sep }] of groupEls) {
      const any = [...toolGroup].some(([id, group]) => group === name && shownIn(id));
      setShown(groupEl, phone || any, phone ? "contents" : "inline-flex");
      if (sep) setShown(sep, !phone && any, "inline-block");
    }
    setShown(moreBtn, [...buttonMeta.keys()].some(inMore) || extraMoreItems.length > 0 || (phone && Boolean(onTopMenu)), "inline-grid");
    paintMore();
  }

  // Fold tools into More, least used first, until the bar fits on one row.
  function paintFold() {
    folded = new Set();
    showTools();
    if (layout === "phone") return;
    for (const id of FOLD_ORDER) {
      if (toolbar.scrollWidth <= toolbar.clientWidth) break;
      folded.add(id);
      showTools();
    }
  }

  function applyLayout(next, notify = true) {
    if (next === layout) {
      paintFold();
      return;
    }
    layout = next;
    const phone = layout === "phone";
    set(toolbar, "justify-content", phone ? "space-between" : "flex-start");
    set(toolbar, "min-height", phone ? "52px" : "40px");
    set(toolbar, "padding", phone ? "0 4px" : "0 8px");
    setShown(menubarRow ?? menubar, !phone && Boolean(onTopMenu), "flex");
    for (const [id, meta] of buttonMeta) {
      const order = phone && PHONE_ORDER.includes(id) ? String(PHONE_ORDER.indexOf(id)) : "0";
      // A finger needs 44 px across as well as down.
      pinStyle(meta.btn, { order, "min-width": phone ? "44px" : (MIN_WIDTHS[id] ?? "0"), height: phone ? "44px" : "30px" });
    }
    pinStyle(moreBtn, { order: phone ? "99" : "0", "min-width": phone ? "44px" : "0", height: phone ? "44px" : "30px", "margin-inline-start": phone ? "0" : "auto" });
    pinStyle(addTabBtn, { width: phone ? "44px" : "28px", "min-width": phone ? "44px" : "28px" });
    pinStyle(hiddenTabsBtn, { "min-width": phone ? "44px" : "0" });
    paintFold();
    for (const id of Object.keys(PHONE_LABELS)) paintButtonText(id);
    paintFormulaBar();
    paintStatus();
    if (notify) onLayoutChange?.(layout);
  }

  const measure = () => applyLayout(layoutFor(parent.clientWidth || win.innerWidth || 0));
  const Observer = win.ResizeObserver;
  const resizeWatch = typeof Observer === "function" ? new Observer(measure) : null;
  if (resizeWatch) resizeWatch.observe(parent);
  else win.addEventListener("resize", measure);
  applyLayout(layoutFor(parent.clientWidth || win.innerWidth || 0), false);
  // The bar's width is known once its fonts load; fold again then.
  doc.fonts?.ready?.then?.(() => layout && paintFold());

  let lastCoord = "";
  const isNameBoxActive = () => topUI.shadow?.activeElement === nameBox || doc.activeElement === nameBox;

  let nameBoxDirty = false;

  nameBox.addEventListener("input", () => {
    nameBoxDirty = true;
  });
  nameBox.addEventListener("focus", () => {
    nameBoxDirty = false;
    nameBox.select?.();
  });
  nameBox.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      onGoTo?.(nameBox.value);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      nameBox.value = lastCoord;
      onCancelGoTo?.();
    }
  });
  nameBox.addEventListener("blur", () => {
    nameBoxDirty = false;
    if (nameBox.value !== lastCoord) nameBox.value = lastCoord;
  });

  function setCoord(area) {
    lastCoord = area;
    set(nameBox, "width", `${Math.max(docked() ? 56 : 88, (area.length + 3) * 8)}px`);
    if ((!isNameBoxActive() || !nameBoxDirty) && nameBox.value !== area) nameBox.value = area;
  }

  function paintStatus() {
    const shown = layout === "phone" ? statusShort : statusFull;
    if (statusText.textContent !== shown) statusText.textContent = shown;
    if (shown !== statusFull) statusText.setAttribute("title", statusFull);
    else statusText.removeAttribute("title");
  }

  function setStatus(text, short = text) {
    statusFull = text;
    statusShort = short;
    paintStatus();
  }

  function focusNameBox() {
    nameBox.focus();
    nameBox.select?.();
  }

  function setButtonPressed(id, pressed) {
    const meta = buttonMeta.get(id);
    if (!meta) return;
    const next = Boolean(pressed);
    const val = next ? "true" : "false";
    if (meta.btn.getAttribute("aria-pressed") === val && meta.pressed === next) return;
    meta.pressed = next;
    meta.btn.setAttribute("aria-pressed", val);
    meta.btn.setOn(next);
  }

  // A color tool's bar shows the active cell's color; an empty one shows the default ink.
  function setButtonColor(id, color) {
    const bar = buttonMeta.get(id)?.iconEl?.querySelector?.("[data-bar]");
    if (!bar) return;
    const next = color || (id === "fill-color" ? "transparent" : "currentColor");
    if (bar.getAttribute("data-color") === next) return;
    bar.setAttribute("data-color", next);
    set(bar, "fill", next);
    set(bar, "stroke", next === "transparent" ? "currentColor" : "none");
    set(bar, "stroke-width", next === "transparent" ? "0.8" : "0");
  }

  // The align tool shows the active cell's alignment.
  function setAlignIcon(align) {
    const meta = buttonMeta.get("align");
    const icon = ALIGN_ICONS[align] ?? "alignLeft";
    if (!meta || meta.icon === icon) return;
    const next = appendSvg(meta.span, ICONS[icon], 18);
    meta.iconEl?.replaceWith(next);
    meta.iconEl = next;
    meta.icon = icon;
  }

  function paintButtonText(id) {
    const meta = buttonMeta.get(id);
    const text = layout === "phone" && PHONE_LABELS[id] ? PHONE_LABELS[id] : lastText.get(id);
    if (meta?.textEl && text != null && meta.textEl.textContent !== text) meta.textEl.textContent = text;
  }
  function setButtonText(id, text, ariaLabel) {
    const meta = buttonMeta.get(id);
    if (!meta) return;
    const changed = lastText.get(id) !== text;
    lastText.set(id, text);
    paintButtonText(id);
    // A longer label can push the bar past its edge, and a shorter one can make room.
    if (changed && meta.textEl && layout && layout !== "phone" && (folded.size || toolbar.scrollWidth > toolbar.clientWidth)) paintFold();
    if (ariaLabel && meta.btn.getAttribute("aria-label") !== ariaLabel) {
      meta.btn.setAttribute("aria-label", ariaLabel);
      meta.btn.title = ariaLabel;
    }
  }

  let lastTabsKey = "";
  let currentTabs = [];
  let currentHidden = [];
  let currentActiveId = "";
  let renaming = null;

  function finishRenameUI() {
    if (!renaming) return;
    renaming = null;
    lastTabsKey = "";
    renderTabs(currentTabs, currentActiveId, currentHidden);
  }

  function mountTabRename(tabId, buildInput) {
    const tab = currentTabs.find((t) => t.id === tabId);
    if (!tab) return null;
    if (renaming) {
      if (renaming.tabId === tabId) {
        renaming.input.focus();
        return renaming.input;
      }
      finishRenameUI();
    }
    const tabBtn = [...tabsHolder.children].find((el) => el.getAttribute("data-tab-id") === tabId);
    if (!tabBtn) return null;
    const built = buildInput({
      tab,
      theme,
      isCurrent: (inp) => renaming?.input === inp,
      finish: finishRenameUI,
      onRenameTab,
    });
    renaming = { tabId, input: built.input, commit: built.commit };
    tabBtn.replaceWith(built.input);
    built.input.focus();
    built.input.select?.();
    return built.input;
  }

  const tabBtnOf = (e) => e.target?.closest?.("[data-tab-id]") ?? null;
  tabsHolder.addEventListener("mousedown", (e) => {
    if (tabBtnOf(e)) e.preventDefault();
  });
  tabsHolder.addEventListener("dblclick", (e) => {
    const btn = tabBtnOf(e);
    if (!btn) return;
    e.preventDefault();
    onRenameTabStart?.(btn.getAttribute("data-tab-id"));
  });
  tabsHolder.addEventListener("keydown", (e) => {
    const btn = tabBtnOf(e);
    if (btn && (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey))) {
      e.preventDefault();
      onTabMenu?.(btn.getAttribute("data-tab-id"), btn, 0, 0);
    }
  });
  tabsHolder.addEventListener("contextmenu", (e) => {
    const btn = tabBtnOf(e);
    if (!btn) return;
    clearLongPress();
    e.preventDefault();
    e.stopPropagation();
    onTabMenu?.(btn.getAttribute("data-tab-id"), btn, e.clientX ?? 0, e.clientY ?? 0);
  });
  // A mouse drags a tab to a new place. Touch and pen keep the long press, which opens the tab
  // menu with Move left and Move right, so a finger scrolling the strip never moves a tab.
  let tabDrag = null;
  const tabBtns = () => [...tabsHolder.querySelectorAll("[data-tab-id]")];
  // The gap the pointer is over: 0 is before the first tab, n after the last.
  function tabSlotAt(x) {
    let slot = 0;
    for (const b of tabBtns()) {
      const r = b.getBoundingClientRect();
      if (x > r.left + r.width / 2) slot += 1;
    }
    return slot;
  }
  function endTabDrag() {
    tabDrag = null;
    setShown(tabDropMark, false);
  }

  tabsHolder.addEventListener("pointerdown", (e) => {
    const btn = tabBtnOf(e);
    if (!btn || (e.button !== undefined && e.button !== 0)) return;
    clearLongPress();
    const id = btn.getAttribute("data-tab-id");
    const x = e.clientX ?? 0;
    const y = e.clientY ?? 0;
    tabDrag = e.pointerType === "mouse" ? { id, pointerId: e.pointerId, x0: x, moved: false, slot: -1 } : null;
    // A mouse has right-click for the tab menu, so only touch and pen wait for a long press.
    if (e.pointerType === "mouse") return;
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      onTabMenu?.(id, btn, x, y);
    }, LONG_PRESS_MS);
  });
  tabsHolder.addEventListener("pointermove", (e) => {
    if (!tabDrag || e.pointerId !== tabDrag.pointerId) return;
    const x = e.clientX ?? 0;
    if (!tabDrag.moved) {
      if (Math.abs(x - tabDrag.x0) < TAB_DRAG_SLOP) return;
      tabDrag.moved = true;
      clearLongPress();
      tabsHolder.setPointerCapture?.(e.pointerId);
    }
    tabDrag.slot = tabSlotAt(x);
    const btns = tabBtns();
    const at = btns[tabDrag.slot];
    const last = btns[btns.length - 1];
    const left = at ? at.offsetLeft - 2 : last ? last.offsetLeft + last.offsetWidth : 0;
    if (!tabDropMark.isConnected) tabsHolder.append(tabDropMark);
    set(tabDropMark, "left", `${left}px`);
    setShown(tabDropMark, true);
  });
  tabsHolder.addEventListener("pointerup", (e) => {
    clearLongPress();
    const drag = tabDrag;
    endTabDrag();
    if (!drag?.moved || e.pointerId !== drag.pointerId) return;
    const from = currentTabs.findIndex((t) => t.id === drag.id);
    const to = drag.slot > from ? drag.slot - 1 : drag.slot;
    if (from !== -1 && to !== from) onMoveTab?.(drag.id, to - from);
  });
  for (const evt of ["pointercancel", "lostpointercapture"]) {
    tabsHolder.addEventListener(evt, () => {
      clearLongPress();
      endTabDrag();
    });
  }
  // Before a drag captures the pointer, a release off the strip never reaches it.
  const endTabDragOffStrip = (e) => {
    if (tabDrag && !e.composedPath?.().includes(tabsHolder)) endTabDrag();
  };
  win.addEventListener("pointerup", endTabDragOffStrip, true);
  win.addEventListener("pointercancel", endTabDragOffStrip, true);
  tabsHolder.addEventListener("pointerout", (e) => {
    if (!tabBtnOf(e)?.contains(e.relatedTarget)) clearLongPress();
  });

  // `tabs` are the tabs the strip shows; `hidden` the hidden ones the Hidden tabs menu lists.
  function renderTabs(tabs, activeId, hidden = []) {
    currentTabs = tabs;
    currentActiveId = activeId;
    currentHidden = hidden;
    const key = `${activeId}\u0000${tabs.map((t) => `${t.id}:${t.name}:${t.color ?? ""}`).join("\u0000")}\u0001${hidden.map((t) => `${t.id}:${t.name}`).join("\u0000")}`;
    if (key === lastTabsKey) return;
    hiddenTabsBtn.firstChild.textContent = `${hidden.length} hidden`;
    hiddenTabsBtn.setAttribute("aria-label", hidden.length === 1 ? "1 hidden tab" : `${hidden.length} hidden tabs`);
    setShown(hiddenTabsBtn, hidden.length > 0, "inline-flex");
    renaming = null;
    lastTabsKey = key;
    tabsHolder.textContent = "";
    endTabDrag();
    for (const tab of tabs) {
      const selected = tab.id === activeId;
      const btn = bevelButton(tab.name, {
        small: true,
        variant: "tool",
        onClick: () => onSelectTab?.(tab.id),
        theme,
        parts: ["sheet.tab"],
        extra: [
          "position:relative",
          "height:26px",
          "padding:0 4px 0 10px",
          "gap:4px",
          `font:400 12.5px/1 ${FONT_SANS}`,
          `color:${tone("mutedText", TOKENS.muted)}`,
          "white-space:nowrap",
        ],
        labelExtra: ["display:inline-flex", "align-items:center", "gap:inherit"],
      });
      // The open tab reads as a raised sheet: the surface, a hairline and bold ink.
      if (!selected) btn.pin({ color: tone("mutedText", TOKENS.muted) });
      if (selected) {
        btn.pin({
          background: tone("surface", TOKENS.surface),
          "border-color": tone("border", TOKENS["line-2"]),
          color: tone("text", TOKENS.ink),
          "font-weight": "600",
        });
      }
      // The caret opens the tab's menu, as in Google Sheets.
      const caret = bevelBox("span", ["display:inline-grid", "place-items:center", "width:16px", "height:18px", "border-radius:2px", "cursor:pointer"], { theme });
      caret.setAttribute("data-tab-caret", "");
      caret.setAttribute("aria-hidden", "true");
      appendSvg(caret, ICONS.caret, 10);
      caret.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!selected) onSelectTab?.(tab.id);
        onTabMenu?.(tab.id, btn, 0, 0);
      });
      btn.firstChild.append(caret);
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      btn.setAttribute("data-tab-id", tab.id);
      // The tab's color is a bar along its bottom edge, as in Google Sheets.
      if (tab.color) {
        const bar = bevelBox("span", ["position:absolute", "left:6px", "right:6px", "bottom:2px", "height:3px", "pointer-events:none", `background:${tab.color}`], { theme });
        bar.setAttribute("aria-hidden", "true");
        bar.setAttribute("data-tab-color", tab.color);
        btn.append(bar);
      }
      tabsHolder.append(btn);
    }
  }

  function registerCommand(id, fn) {
    if (typeof fn === "function") registry.set(id, fn);
    else registry.delete(id);
    buttons.get(id)?.setDisabled(!registry.has(id));
    if (layout) paintMore();
  }

  // What the second click of a double-click on a toolbar button runs (paint format kept on).
  function registerDoubleCommand(id, fn) {
    if (typeof fn === "function") doubles.set(id, fn);
    else doubles.delete(id);
  }

  return {
    theme,
    topRoot,
    topHost: topUI.host,
    bottomHost: bottomUI.host,
    topShadow: topUI.shadow,
    bottomShadow: bottomUI.shadow,
    formulaInput,
    nameBox,
    findSlot,
    noticeBar,
    tabStrip,
    statusText,
    roomChipSlot,
    setRoomChip,
    setRoomMenu,
    showNotice,
    hideNotice,
    setEditing,
    layout: () => layout,
    setLayout: (next) => applyLayout(next),
    docked,
    setTouch(next) {
      if (Boolean(next) === touchMode) return;
      touchMode = Boolean(next);
      paintFormulaBar();
    },
    setCoord,
    setStatus,
    focusNameBox,
    setButtonPressed,
    setButtonText,
    getButton: (id) => (buttons.has(id) && inMore(id) ? moreBtn : buttons.get(id)) ?? (layout !== "phone" && openTop ? menuButton(openTop) : moreBtn),
    setButtonColor,
    setAlignIcon,
    menubar,
    // The menu bar's open menu, so pointing at another name switches to it.
    topMenuOpened(name) {
      openTop = name ?? null;
      for (const btn of menubar.children) btn.setAttribute?.("aria-expanded", btn.getAttribute("data-top-menu") === openTop ? "true" : "false");
    },
    setFormulaBarShown(shown) {
      formulaWanted = Boolean(shown);
      paintFormulaBar();
    },
    isOn: (id) => Boolean(buttonMeta.get(id)?.pressed),
    can: (id) => registry.has(id),
    run: (id) => registry.get(id)?.(),
    mountTabRename,
    startRenameTab: (tabId) => onRenameTabStart?.(tabId),
    commitRename: () => renaming?.commit?.() ?? false,
    renderTabs,
    registerCommand,
    registerDoubleCommand,
    dispose() {
      clearLongPress();
      resizeWatch?.disconnect();
      win.removeEventListener("resize", measure);
      win.removeEventListener("pointerup", endTabDragOffStrip, true);
      win.removeEventListener("pointercancel", endTabDragOffStrip, true);
      viewport?.removeEventListener("resize", onViewport);
      viewport?.removeEventListener("scroll", onViewport);
      renaming = null;
      topUI.remove();
      bottomUI.remove();
      menubarUI?.remove();
    },
  };
}
