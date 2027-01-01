import { bevelBox, bevelButton, bevelText, setShown } from "../../ui/bevel-controls.js";
import { FONT_SANS, TOKENS } from "../../ui/bevel.js";
import { set } from "../../lib/hostile-css.js";
import { appendSvg, CARET, line, pinStyle, sheetParts } from "./kit.js";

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
    appendSvg(span, CARET, 10);
    btn.setAttribute("aria-haspopup", "menu");
  }
  btn.setAttribute("aria-label", label);
  btn.title = label;
  btn.setAttribute("data-command", id);
  btn.addEventListener("mousedown", (e) => e.preventDefault());
  return { btn, span, textEl, iconEl, icon, display: kind === "icon" ? "inline-grid" : "inline-flex", pressed: false };
}

// `can` and `run` reach the sheet's command list, which stays with the chrome because the menus use
// it too. `topMenus` are the menus More lists on a phone: none on a page with no menu bar.
export function buildToolbar({ theme, tone, can, run, runTool, topMenus, onTopMenu, onMoreMenu }) {
  const buttons = new Map();
  const buttonMeta = new Map();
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
      meta.btn.setDisabled(!can(id));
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
  let editing = false;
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
    const phoneMenus = layout === "phone" && topMenus.length > 0 && !editing;
    moreBtn.setDisabled(!phoneMenus && extraMoreItems.length === 0 && ![...buttonMeta.keys()].some((id) => inMore(id) && can(id)));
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
          disabled: !can(id),
          onSelect: () => run(id),
        });
      }
    }
    if (extraMoreItems.length > 0) {
      if (items.length) items.push({ type: "separator" });
      items.push(...extraMoreItems);
    }
    // A phone has no room for the menu bar, so More opens each menu.
    if (layout === "phone" && topMenus.length > 0) {
      if (items.length) items.push({ type: "separator" });
      for (const name of topMenus) items.push({ id: `menu-${name.toLowerCase()}`, label: name, onSelect: () => onTopMenu(name, moreBtn) });
    }
    return items;
  }

  function setRoomMenu(items = []) {
    extraMoreItems = Array.isArray(items) ? items : [];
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
    setShown(moreBtn, [...buttonMeta.keys()].some(inMore) || extraMoreItems.length > 0 || (phone && topMenus.length > 0), "inline-grid");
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

  function setLayout(next) {
    layout = next;
    const phone = layout === "phone";
    set(toolbar, "justify-content", phone ? "space-between" : "flex-start");
    set(toolbar, "min-height", phone ? "52px" : "40px");
    set(toolbar, "padding", phone ? "0 4px" : "0 8px");
    for (const [id, meta] of buttonMeta) {
      const order = phone && PHONE_ORDER.includes(id) ? String(PHONE_ORDER.indexOf(id)) : "0";
      // A finger needs 44 px across as well as down.
      pinStyle(meta.btn, { order, "min-width": phone ? "44px" : (MIN_WIDTHS[id] ?? "0"), height: phone ? "44px" : "30px" });
    }
    pinStyle(moreBtn, { order: phone ? "99" : "0", "min-width": phone ? "44px" : "0", height: phone ? "44px" : "30px", "margin-inline-start": phone ? "0" : "auto" });
    paintFold();
    for (const id of Object.keys(PHONE_LABELS)) paintButtonText(id);
  }

  function setPressed(id, next) {
    const meta = buttonMeta.get(id);
    const val = next ? "true" : "false";
    if (!meta || meta.btn.getAttribute("aria-pressed") === val) return;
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

  return {
    el: toolbar,
    // Where a tool's menu or panel hangs: its button, or More when the button is folded away.
    button: (id) => (buttons.has(id) && inMore(id) ? moreBtn : (buttons.get(id) ?? null)),
    more: moreBtn,
    setLayout,
    fold: paintFold,
    setEditing(next) {
      editing = next;
      if (layout) paintMore();
    },
    commandChanged(id) {
      buttons.get(id)?.setDisabled(!can(id));
      if (layout) paintMore();
    },
    setRoomMenu,
    setPressed,
    setText: setButtonText,
    setColor: setButtonColor,
    setAlign: setAlignIcon,
  };
}

sheetParts.set("toolbar", buildToolbar);
