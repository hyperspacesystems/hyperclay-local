import { bevelBox, bevelButton, setShown } from "./bevel-controls.js";
import { FONT_SANS, TOKENS } from "./bevel.js";
import { set } from "../lib/hostile-css.js";
import { mountEditorUI } from "./editor-ui.js";
import { resolveTheme } from "./theme.js";
import { themed } from "./theme-parts.js";

function normalizeEntries(menus) {
  const out = [];
  for (const item of menus ?? []) {
    if (!item) continue;
    if (typeof item === "string") {
      out.push({ id: item, label: item, disabled: false });
    } else if (typeof item === "object" && item.label) {
      const label = String(item.label);
      const id = item.id != null && String(item.id) !== "" ? String(item.id) : label;
      out.push({ id, label, disabled: Boolean(item.disabled) });
    }
  }
  return out;
}

// A top application menu bar (File, Edit, View...) built on Bevel controls.
// Mounts into [clay-menubar-slot] when the page has one, or builds a full-width
// bar row when fallbackRow is true. Shared by plugins=menubar and Sheet's menus part.
export function createMenubar({
  doc = document,
  menus = [],
  theme = resolveTheme({ live: true }),
  tone = (name, fallback) => (themed(theme) && theme.tokens[name]) || fallback,
  label = "Menu bar",
  scrollable = false,
  partName = null,
  barAttr = null,
  uiName = "menubar",
  fallbackRow = true,
  onOpenMenu = null,
} = {}) {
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
  menubar.setAttribute("aria-label", label);
  menubar.setAttribute("data-clay-menubar", "");
  if (barAttr) menubar.setAttribute(barAttr, "");
  if (scrollable) set(menubar, "overflow-x", "auto");

  let openTop = null;
  let entries = [];
  let shownFlag = true;

  function enabledEntries() {
    return entries.filter((entry) => !entry.disabled);
  }

  function syncTabStops(preferredId = null) {
    const enabled = enabledEntries();
    if (!enabled.length) return;
    const activeId = preferredId && enabled.some((entry) => entry.id === preferredId)
      ? preferredId
      : enabled[0].id;
    for (const entry of entries) {
      entry.btn.tabIndex = !entry.disabled && entry.id === activeId ? 0 : -1;
    }
  }

  function focusEntry(entry, { open = false } = {}) {
    if (!entry) return false;
    syncTabStops(entry.id);
    entry.btn.focus();
    if (open && onOpenMenu) onOpenMenu(entry.id, entry.btn, { focusFirst: true });
    return true;
  }

  function step(delta, { fromId = openTop, open = Boolean(openTop) } = {}) {
    const enabled = enabledEntries();
    if (!enabled.length) return false;
    const idx = enabled.findIndex((entry) => entry.id === fromId);
    const base = idx === -1 ? 0 : idx;
    const next = enabled[((base + delta) % enabled.length + enabled.length) % enabled.length];
    return focusEntry(next, { open });
  }

  menubar.addEventListener("keydown", (event) => {
    const enabled = enabledEntries();
    if (!enabled.length) return;
    const target = event.target?.closest?.("[data-top-menu]");
    const currentId = target?.getAttribute("data-top-menu") ?? openTop ?? enabled[0].id;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      step(1, { fromId: currentId, open: Boolean(openTop) });
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      event.stopPropagation();
      step(-1, { fromId: currentId, open: Boolean(openTop) });
    } else if (event.key === "Home") {
      event.preventDefault();
      event.stopPropagation();
      focusEntry(enabled[0], { open: Boolean(openTop) });
    } else if (event.key === "End") {
      event.preventDefault();
      event.stopPropagation();
      focusEntry(enabled[enabled.length - 1], { open: Boolean(openTop) });
    } else if (event.key === "ArrowDown" && target) {
      const entry = entries.find((item) => item.id === currentId);
      if (entry && !entry.disabled && onOpenMenu) {
        event.preventDefault();
        event.stopPropagation();
        onOpenMenu(entry.id, entry.btn, { focusFirst: true });
      }
    }
  });

  const menuSlot = doc.querySelector?.("[clay-menubar-slot]") ?? null;
  const menubarRow = !menuSlot && fallbackRow
    ? bevelBox("div", ["display:flex", "align-items:center", "min-height:30px", "padding:0 4px", `background:${tone("background", TOKENS.ground)}`], { theme })
    : null;
  menubarRow?.append(menubar);

  function applyVisibility() {
    const visible = shownFlag && Boolean(onOpenMenu) && entries.length > 0;
    setShown(menubarRow ?? menubar, visible, "flex");
  }

  function setMenus(nextMenus) {
    const normalized = normalizeEntries(nextMenus);
    menubar.textContent = "";
    entries = [];
    for (const item of normalized) {
      const btn = bevelButton(item.label, {
        small: true,
        variant: "tool",
        onClick: () => onOpenMenu?.(item.id, btn, { focusFirst: false }),
        theme,
        parts: partName ? [partName] : [],
        extra: ["height:26px", "padding:0 7px", `font:400 13px/1 ${FONT_SANS}`, `color:${tone("text", TOKENS.ink)}`, "flex:none"],
      });
      btn.setAttribute("role", "menuitem");
      btn.setAttribute("aria-haspopup", "menu");
      btn.setAttribute("aria-expanded", openTop === item.id ? "true" : "false");
      btn.setAttribute("data-top-menu", item.id);
      if (item.disabled) btn.setDisabled(true);
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("pointerenter", () => {
        if (openTop && openTop !== item.id && !item.disabled) onOpenMenu?.(item.id, btn, { focusFirst: false });
      });
      entries.push({ ...item, btn });
      menubar.append(btn);
    }
    if (openTop && !entries.some((entry) => entry.id === openTop && !entry.disabled)) openTop = null;
    syncTabStops(openTop);
    applyVisibility();
  }

  setMenus(menus);

  let mounted = null;

  return {
    el: menubarRow,
    menubar,
    slot: menuSlot,
    embedded: Boolean(menuSlot),
    mount({ parent = null, before = null } = {}) {
      if (mounted) return mounted;
      if (menuSlot) {
        mounted = mountEditorUI({ name: uiName, content: menubar, parent: menuSlot, attributes: { "sap-ignore": "" } });
      } else if (parent) {
        mounted = mountEditorUI({ name: uiName, content: menubarRow ?? menubar, parent, before, attributes: { "sap-ignore": "" } });
      }
      return mounted;
    },
    setMenus,
    setLabel(nextLabel) {
      if (nextLabel) menubar.setAttribute("aria-label", String(nextLabel));
    },
    setShown(shown) {
      shownFlag = Boolean(shown);
      applyVisibility();
    },
    buttonOf: (id) => entries.find((entry) => entry.id === id || entry.label === id)?.btn ?? null,
    openButton: () => entries.find((entry) => openTop && entry.id === openTop)?.btn ?? null,
    opened(name) {
      openTop = name ?? null;
      if (openTop) syncTabStops(openTop);
      for (const entry of entries) {
        entry.btn.setAttribute("aria-expanded", entry.id === openTop ? "true" : "false");
      }
    },
    step,
    dispose() {
      openTop = null;
      mounted?.remove();
      mounted = null;
    },
  };
}
