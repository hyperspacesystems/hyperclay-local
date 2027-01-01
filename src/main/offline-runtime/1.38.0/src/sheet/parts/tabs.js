import { bevelBox, bevelButton, setShown } from "../../ui/bevel-controls.js";
import { FONT_SANS, TOKENS } from "../../ui/bevel.js";
import { set } from "../../lib/hostile-css.js";
import { appendSvg, CARET, pinStyle, sheetParts } from "./kit.js";

const LONG_PRESS_MS = 420;
const TAB_DRAG_SLOP = 6;

export function buildTabs({ win, theme, tone, can, run, onSelectTab, onTabMenu, onMoveTab, onHiddenTabs, onRenameTab, onRenameTabStart }) {
  let longPressTimer = null;

  const clearLongPress = () => {
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  const tabStrip = bevelBox("div", ["display:flex", "align-items:stretch", "gap:2px", "overflow-x:auto", "min-width:0", "flex:1 1 auto"], { theme });
  tabStrip.setAttribute("role", "tablist");
  tabStrip.setAttribute("aria-label", "Workbook sheets");

  const addTabBtn = bevelButton("+", {
    small: true,
    variant: "quiet",
    onClick: () => run("add-tab"),
    theme,
    extra: ["width:28px", "min-width:28px", "flex:0 0 auto", "height:28px", "padding:0"],
  });
  addTabBtn.setAttribute("aria-label", "Add sheet");
  addTabBtn.setAttribute("data-command", "add-tab");
  addTabBtn.setDisabled(!can("add-tab"));
  addTabBtn.addEventListener("mousedown", (e) => e.preventDefault());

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
      appendSvg(caret, CARET, 10);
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

  return {
    el: tabStrip,
    addButton: addTabBtn,
    render: renderTabs,
    mountRename: mountTabRename,
    commitRename: () => renaming?.commit?.() ?? false,
    commandChanged(id) {
      if (id === "add-tab") addTabBtn.setDisabled(!can(id));
    },
    setLayout(layout) {
      const phone = layout === "phone";
      pinStyle(addTabBtn, { width: phone ? "44px" : "28px", "min-width": phone ? "44px" : "28px" });
      pinStyle(hiddenTabsBtn, { "min-width": phone ? "44px" : "0" });
    },
    dispose() {
      clearLongPress();
      win.removeEventListener("pointerup", endTabDragOffStrip, true);
      win.removeEventListener("pointercancel", endTabDragOffStrip, true);
      renaming = null;
    },
  };
}

sheetParts.set("tabs", buildTabs);
