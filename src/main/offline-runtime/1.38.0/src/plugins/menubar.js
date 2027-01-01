// The menubar plugin: a top application menu bar (File, Edit, View...) mounted in
// [clay-menubar-slot], or at the top of document.body when the page has no slot.
// Everything it draws lives inside clay="editor-ui", so nothing enters saved HTML,
// live-sync frames, dirty checks, undo history, or print output.
import { mode as startMode } from "../core/is-edit-mode.js";
import { createMenubar } from "../ui/bevel-menubar.js";
import { resolveTheme } from "../ui/theme.js";
import { themed } from "../ui/theme-parts.js";

const currentMode = () =>
  window.clay && typeof window.clay.mode === "string" ? window.clay.mode : startMode;

const isEditingMode = () => {
  const m = currentMode();
  return m === "edit" || m === "draft";
};

function trimSeparators(items) {
  const out = [];
  for (const item of items) {
    if (item.type === "separator") {
      if (out.length === 0 || out[out.length - 1].type === "separator") continue;
    }
    out.push(item);
  }
  if (out.length && out[out.length - 1].type === "separator") out.pop();
  return out;
}

function resolveItems(source, ctx, editing) {
  const raw = typeof source === "function" ? source(ctx) : source;
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    if (item.editOnly && !editing) continue;
    if (item.type === "separator") {
      out.push({ type: "separator" });
      continue;
    }
    if (item.type === "swatches") {
      const fn = item.run ?? item.onSelect;
      out.push({
        type: "swatches",
        label: item.label,
        colors: item.colors,
        current: typeof item.current === "function" ? item.current() : item.current,
        onSelect: fn ? (hex) => fn(hex, ctx) : undefined,
      });
      continue;
    }
    const hasSub = Array.isArray(item.items) || typeof item.items === "function";
    const subItems = hasSub ? resolveItems(item.items, ctx, editing) : null;
    const fn = item.run ?? item.onSelect;
    const disabled = typeof item.disabled === "function" ? Boolean(item.disabled()) : Boolean(item.disabled);
    const checked = typeof item.checked === "function" ? Boolean(item.checked()) : item.checked;
    out.push({
      id: item.id,
      label: item.label ?? "",
      detail: item.keys ?? item.detail,
      disabled: hasSub && subItems.length === 0 ? true : disabled,
      ...(typeof checked === "boolean" ? { checked } : {}),
      danger: Boolean(item.danger),
      font: item.font,
      ...(hasSub ? { items: subItems } : {}),
      onSelect: fn ? () => fn({ ...ctx, id: item.id ?? item.label ?? "" }) : undefined,
    });
  }
  return trimSeparators(out);
}

function idOf(menu) {
  if (!menu || typeof menu !== "object") return "";
  if (menu.id != null && String(menu.id) !== "") return String(menu.id);
  return menu.label != null ? String(menu.label) : "";
}

function createMenubarController(doc = document) {
  let definitions = [];
  let barLabel = "Menu bar";
  let barEditOnly = false;
  let bar = null;
  let ui = null;
  let dropdown = null;
  let menuModulePromise = null;
  let activeMenuId = null;
  let openedFrom = null;
  let openSeq = 0;

  const slotEditOnly = () =>
    doc.querySelector?.("[clay-menubar-slot]")?.getAttribute("clay-menubar-slot")?.trim() === "edit";

  function visibleMenus() {
    const editing = isEditingMode();
    if ((barEditOnly || slotEditOnly()) && !editing) return [];
    return definitions.filter((menu) => menu && menu.label && !(menu.editOnly && !editing));
  }

  function loadMenuModule() {
    menuModulePromise ??= import("../ui/bevel-menu.js");
    return menuModulePromise;
  }

  function close() {
    openSeq += 1;
    activeMenuId = null;
    dropdown?.close({ restoreFocus: false });
    bar?.opened(null);
  }

  async function handleOpen(id, anchor, { focusFirst = false } = {}) {
    const menus = visibleMenus();
    const def = menus.find((entry) => idOf(entry) === id);
    if (!def) return false;
    const isDisabled = typeof def.disabled === "function" ? Boolean(def.disabled()) : Boolean(def.disabled);
    if (isDisabled) return false;

    if (dropdown?.isOpen && activeMenuId === id) {
      close();
      anchor?.focus?.();
      return false;
    }

    const seq = ++openSeq;
    const { createMenu } = await loadMenuModule();
    if (seq !== openSeq || !ui) return false;

    const editing = isEditingMode();
    const ctx = { anchor, menu: id };
    const items = resolveItems(def.items, ctx, editing);
    if (!items.length) {
      close();
      return false;
    }

    dropdown ??= createMenu({
      container: ui.shadow,
      theme: resolveTheme({ live: true }),
      getReturnFocus: () => bar?.buttonOf(openedFrom.id) ?? openedFrom.anchor ?? null,
    });
    openedFrom = { id, anchor };

    activeMenuId = id;
    const opened = dropdown.open({
      anchor,
      label: String(def.label),
      items,
      focusFirst,
      onStep: (delta) => bar?.step(delta, { fromId: id, open: true }),
      onClose: () => {
        if (activeMenuId === id) {
          activeMenuId = null;
          bar?.opened(null);
        }
      },
    });
    bar?.opened(opened ? id : null);
    if (!opened) activeMenuId = null;
    return Boolean(opened);
  }

  function ensureMounted() {
    if (bar && ui?.host?.isConnected) return;
    if (bar) {
      bar.dispose();
      bar = null;
      ui = null;
      dropdown = null;
    }
    for (const stale of doc.querySelectorAll?.('clay-editor-ui[data-clay-ui="menubar"]') ?? []) {
      stale.remove();
    }
    const theme = resolveTheme({ live: true });
    const tone = (name, fallback) => (themed(theme) && theme.tokens[name]) || fallback;
    bar = createMenubar({
      doc,
      menus: [],
      theme,
      tone,
      label: barLabel,
      scrollable: true,
      uiName: "menubar",
      onOpenMenu: (id, btn, opts) => {
        handleOpen(id, btn, opts);
      },
    });
    ui = bar.mount({ parent: doc.body, before: doc.body?.firstChild ?? null });
  }

  function refresh() {
    close();
    const shown = visibleMenus();
    if (!definitions.length) {
      dropdown?.dispose();
      dropdown = null;
      bar?.dispose();
      bar = null;
      ui = null;
      return;
    }
    ensureMounted();
    bar.setLabel(barLabel);
    bar.setMenus(
      shown.map((entry) => ({
        id: idOf(entry),
        label: String(entry.label),
        disabled: typeof entry.disabled === "function" ? Boolean(entry.disabled()) : Boolean(entry.disabled),
      })),
    );
    bar.setShown(shown.length > 0);
  }

  function set(menus = [], options = {}) {
    if (!Array.isArray(menus)) throw new TypeError("clay.menubar.set: pass an array of menus");
    if (options && typeof options === "object") {
      if (options.label != null) barLabel = String(options.label);
      if ("editOnly" in options) barEditOnly = Boolean(options.editOnly);
    }
    definitions = menus.filter((m) => m && typeof m === "object" && m.label).map((m) => ({ ...m }));
    refresh();
    return api;
  }

  function addMenu(menu, { before = null } = {}) {
    if (!menu || typeof menu !== "object" || !menu.label) {
      throw new TypeError("clay.menubar.addMenu: pass a menu object with a label");
    }
    const id = idOf(menu);
    const copy = { ...menu };
    const existing = definitions.findIndex((entry) => idOf(entry) === id);
    if (existing !== -1) {
      definitions[existing] = copy;
    } else if (before != null) {
      const target = definitions.findIndex((entry) => idOf(entry) === before || entry.label === before);
      if (target === -1) definitions.push(copy);
      else definitions.splice(target, 0, copy);
    } else {
      definitions.push(copy);
    }
    refresh();
    return api;
  }

  function removeMenu(id) {
    const key = String(id ?? "");
    const next = definitions.filter((entry) => idOf(entry) !== key && entry.label !== key);
    if (next.length !== definitions.length) {
      definitions = next;
      refresh();
    }
    return api;
  }

  function clear() {
    definitions = [];
    barEditOnly = false;
    refresh();
    return api;
  }

  async function open(id) {
    const key = String(id ?? "");
    const target = visibleMenus().find((entry) => idOf(entry) === key || entry.label === key);
    if (!target || !bar) return false;
    const menuId = idOf(target);
    const btn = bar.buttonOf(menuId);
    if (!btn) return false;
    return handleOpen(menuId, btn, { focusFirst: true });
  }

  doc.addEventListener("clay:modechange", () => {
    if (definitions.length) refresh();
  });
  doc.addEventListener("clay:sync-applied", () => {
    if (definitions.length && !ui?.host?.isConnected) refresh();
  });

  const api = {
    set,
    addMenu,
    removeMenu,
    open,
    close,
    clear,
    get embedded() {
      return bar ? bar.embedded : Boolean(doc.querySelector?.("[clay-menubar-slot]"));
    },
  };

  return api;
}

export const menubar = createMenubarController();
export default menubar;
