import { bevelBox, bevelButton, setShown } from "../../ui/bevel-controls.js";
import { FONT_SANS, TOKENS } from "../../ui/bevel.js";
import { set } from "../../lib/hostile-css.js";
import { mountEditorUI } from "../../ui/editor-ui.js";
import { sheetParts, TOP_MENUS } from "./kit.js";

// The menu bar: File to Help. A page places it with [clay-menubar-slot], beside the document's
// name; a page without one gets it as the first row of the sheet's top UI.
// `alone`: with no toolbar there is no More button to hold the menus on a phone, so the bar stays
// and scrolls sideways.
export function buildMenus({ doc, theme, tone, alone, onTopMenu }) {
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
  if (alone) set(menubar, "overflow-x", "auto");
  if (!onTopMenu) setShown(menubar, false, "flex");
  const menuSlot = doc.querySelector?.("[clay-menubar-slot]") ?? null;
  const menubarRow = menuSlot
    ? null
    : bevelBox("div", ["display:flex", "align-items:center", "min-height:30px", "padding:0 4px", `background:${tone("background", TOKENS.ground)}`], { theme });
  menubarRow?.append(menubar);

  return {
    el: menubarRow,
    menubar,
    mount() {
      return menuSlot ? mountEditorUI({ name: "sheet-menubar", content: menubar, parent: menuSlot, attributes: { "sap-ignore": "" } }) : null;
    },
    setShown: (shown) => setShown(menubarRow ?? menubar, shown && Boolean(onTopMenu), "flex"),
    // The open menu's button, where its panels hang.
    openButton: () => [...menubar.children].find((btn) => openTop && btn.getAttribute("data-top-menu") === openTop) ?? null,
    opened(name) {
      openTop = name ?? null;
      for (const btn of menubar.children) btn.setAttribute?.("aria-expanded", btn.getAttribute("data-top-menu") === openTop ? "true" : "false");
    },
  };
}

sheetParts.set("menus", buildMenus);
