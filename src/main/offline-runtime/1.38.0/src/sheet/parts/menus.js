import { createMenubar } from "../../ui/bevel-menubar.js";
import { sheetParts, TOP_MENUS } from "./kit.js";

// Sheet's menu bar: File to Help, built on the shared Bevel menu bar. A page places it with
// [clay-menubar-slot], beside the file's title; without a slot it sits as the first row above the toolbar.
// `alone`: with no toolbar there is no More button to hold the menus on a phone, so the bar stays
// and scrolls sideways.
export function buildMenus({ doc, theme, tone, alone, onTopMenu }) {
  return createMenubar({
    doc,
    menus: TOP_MENUS,
    theme,
    tone,
    label: "Sheet menus",
    scrollable: Boolean(alone),
    partName: "sheet.menu",
    barAttr: "data-sheet-menubar",
    uiName: "sheet-menubar",
    onOpenMenu: onTopMenu ? (name, btn) => onTopMenu(name, btn) : null,
  });
}

sheetParts.set("menus", buildMenus);
