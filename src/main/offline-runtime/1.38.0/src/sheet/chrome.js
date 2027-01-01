import { bevelBox, bevelButton, bevelSurface, bevelText, setShown } from "../ui/bevel-controls.js";
import { FONT_SANS, TOKENS } from "../ui/bevel.js";
import { set } from "../lib/hostile-css.js";
import { resolveTheme } from "../ui/theme.js";
import { themed } from "../ui/theme-parts.js";
import { mountEditorUI } from "../ui/editor-ui.js";
import { sheetParts, TOP_MENUS } from "./parts/kit.js";

export const PHONE_MAX = 760;
export const COMPACT_MAX = 960;

// The sheet's own width picks the layout, so a sheet in a narrow column acts like one on a phone.
export function layoutFor(width) {
  if (!(width > 0)) return "wide";
  return width < PHONE_MAX ? "phone" : width < COMPACT_MAX ? "compact" : "wide";
}

// The frame around the grid. The menus, toolbar, formula bar, tabs and status line are plugins of
// their own (parts/), and any of them can be missing. The frame keeps what the others share: the
// command list, which tools are on, the layout, the notices and the live room's chip.
// `activeAnchor` gives the active cell, where a panel hangs when the page has no button for it.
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
  activeAnchor,
} = {}) {
  const doc = scrollBox.ownerDocument ?? document;
  const win = doc.defaultView ?? window;
  const parent = scrollBox.parentElement ?? doc.body;
  const theme = resolveTheme({ live: true });
  const registry = new Map(Object.entries(commands));
  const doubles = new Map();
  const pressed = new Set();
  let layout = null;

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

  const can = (id) => registry.has(id);
  const run = (id) => registry.get(id)?.();
  const build = (name, kit) => sheetParts.get(name)?.({ doc, win, theme, tone, can, run, ...kit }) ?? null;
  const toolbar = build("toolbar", {
    topMenus: onTopMenu && sheetParts.has("menus") ? TOP_MENUS : [],
    onTopMenu,
    onMoreMenu,
    // The second click of a double-click can have its own command (paint format kept on).
    runTool: (id, event) => (event?.detail === 2 && doubles.has(id) ? doubles.get(id)() : run(id)),
  });
  const menus = build("menus", { alone: !toolbar, onTopMenu });
  const formulaBar = build("formulaBar", { activeElement: () => topUI.shadow?.activeElement, onGoTo, onCancelGoTo, onCommit, onCancel, onQuickKey });
  const tabs = build("tabs", { onSelectTab, onTabMenu, onMoveTab, onHiddenTabs, onRenameTab, onRenameTabStart });
  const status = build("status");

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
  topRoot.append(...[menus?.el, toolbar?.el, formulaBar?.el, findSlot, noticeBar].filter(Boolean));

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

  const roomChipSlot = bevelBox("div", ["display:none", "align-items:center"], { theme });
  roomChipSlot.setAttribute("data-sheet-room-slot", "");

  const bottomRight = bevelBox("div", ["display:inline-flex", "align-items:center", "gap:8px", "flex:none"], { theme });
  bottomRight.append(roomChipSlot);
  if (status) bottomRight.append(status.el);
  if (tabs) bottomRoot.append(tabs.el);
  else set(bottomRight, "margin-inline-start", "auto");
  bottomRoot.append(bottomRight);
  const paintBottom = () => setShown(bottomRoot, Boolean(tabs || status || roomChipSlot.firstChild), "flex");
  paintBottom();

  function setRoomChip(el = null) {
    roomChipSlot.textContent = "";
    if (el) roomChipSlot.append(el);
    setShown(roomChipSlot, Boolean(el), "inline-flex");
    paintBottom();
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
  const menubarUI = menus?.mount() ?? null;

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

  function applyLayout(next, notify = true) {
    if (next === layout) {
      toolbar?.fold();
      return;
    }
    layout = next;
    // A phone has no room for both, so its More button opens the menus.
    menus?.setShown(layout !== "phone" || !toolbar);
    for (const part of [tabs, toolbar, formulaBar, status]) part?.setLayout(layout);
    if (notify) onLayoutChange?.(layout);
  }

  const measure = () => applyLayout(layoutFor(parent.clientWidth || win.innerWidth || 0));
  const Observer = win.ResizeObserver;
  const resizeWatch = typeof Observer === "function" ? new Observer(measure) : null;
  if (resizeWatch) resizeWatch.observe(parent);
  else win.addEventListener("resize", measure);
  applyLayout(layoutFor(parent.clientWidth || win.innerWidth || 0), false);
  // The bar's width is known once its fonts load; fold again then.
  doc.fonts?.ready?.then?.(() => layout && toolbar?.fold());

  function registerCommand(id, fn) {
    if (typeof fn === "function") registry.set(id, fn);
    else registry.delete(id);
    toolbar?.commandChanged(id);
    tabs?.commandChanged(id);
  }

  // What the second click of a double-click on a toolbar button runs (paint format kept on).
  function registerDoubleCommand(id, fn) {
    if (typeof fn === "function") doubles.set(id, fn);
    else doubles.delete(id);
  }

  return {
    theme,
    has: (part) => ({ menus, toolbar, formulaBar, tabs, status })[part] != null,
    topRoot,
    topHost: topUI.host,
    bottomHost: bottomUI.host,
    topShadow: topUI.shadow,
    bottomShadow: bottomUI.shadow,
    // The editor writes every edit to both of its fields. With no formula bar the second one is
    // never on the page.
    formulaInput: formulaBar?.input ?? doc.createElement("textarea"),
    nameBox: formulaBar?.nameBox ?? null,
    findSlot,
    noticeBar,
    tabStrip: tabs?.el ?? null,
    statusText: status?.el ?? null,
    roomChipSlot,
    setRoomChip,
    setRoomMenu: (items) => toolbar?.setRoomMenu(items),
    showNotice,
    hideNotice,
    setEditing(editing) {
      formulaBar?.setEditing(editing);
      toolbar?.setEditing(editing);
    },
    layout: () => layout,
    setLayout: (next) => applyLayout(next),
    docked: () => formulaBar?.docked() ?? false,
    setTouch: (next) => formulaBar?.setTouch(next),
    setCoord: (area) => formulaBar?.setCoord(area),
    setStatus: (text, short) => status?.set(text, short),
    focusNameBox: () => formulaBar?.focusNameBox(),
    setButtonPressed(id, on) {
      if (on) pressed.add(id);
      else pressed.delete(id);
      toolbar?.setPressed(id, Boolean(on));
    },
    setButtonText: (id, text, label) => toolbar?.setText(id, text, label),
    setButtonColor: (id, color) => toolbar?.setColor(id, color),
    setAlignIcon: (align) => toolbar?.setAlign(align),
    getButton: (id) =>
      toolbar?.button(id) ??
      (layout !== "phone" || !toolbar ? menus?.openButton() : null) ??
      toolbar?.more ??
      activeAnchor?.() ??
      topRoot,
    menubar: menus?.menubar ?? null,
    // The menu bar's open menu, so pointing at another name or pressing Left/Right switches to it.
    topMenuOpened: (name) => menus?.opened(name),
    stepTopMenu: (delta) => menus?.step(delta),
    setFormulaBarShown: (shown) => formulaBar?.setWanted(shown),
    isOn: (id) => pressed.has(id),
    can,
    run,
    mountTabRename: (tabId, buildInput) => tabs?.mountRename(tabId, buildInput) ?? null,
    startRenameTab: (tabId) => onRenameTabStart?.(tabId),
    commitRename: () => tabs?.commitRename() ?? false,
    renderTabs: (shown, activeId, hidden) => tabs?.render(shown, activeId, hidden),
    registerCommand,
    registerDoubleCommand,
    dispose() {
      resizeWatch?.disconnect();
      win.removeEventListener("resize", measure);
      tabs?.dispose();
      formulaBar?.dispose();
      topUI.remove();
      bottomUI.remove();
      menubarUI?.remove();
    },
  };
}
