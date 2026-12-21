import { createShell } from "./shell.js";
import { MENU_SAFETY, SHELL_BASE, SHELL_FLOATING, MENU_SKIN, MENU_TOUCH, MENU_SURFACE } from "./shell-style.js";
import { activeLook, labelOf, looks, nameOf, paintLook } from "./looks.js";
import { followLook } from "../../ui/page-colour.js";
import { keys } from "./preferences.js";
import { attachAppearance } from "./appearance.js";

// The page's looks for a visitor: painted and readable through clay.variants, with no row to switch them.
function publishLooks() {
  const announce = () => {
    const name = activeLook() && nameOf(activeLook());
    document.dispatchEvent(new CustomEvent("clay:variant-change", { detail: { active: name, shown: name } }));
  };
  const choose = (name) => {
    if (!looks().some((style) => nameOf(style) === name)) return { ok: false, code: "unknown-variant" };
    document.documentElement.setAttribute("look", name);
    paintLook(name);
    window.clay?.save?.soon?.();
    announce();
    return { ok: true };
  };
  if (looks().length >= 2) {
    window.clay.variants = {
      list: () => looks().map((style) => ({ name: nameOf(style), label: labelOf(style), active: style === activeLook() })),
      get active() {
        return activeLook() && nameOf(activeLook());
      },
      get shown() {
        return activeLook() && nameOf(activeLook());
      },
      preview: choose,
      choose,
      keep: () => Promise.resolve({ ok: false, code: "not-editing" }),
    };
    document.addEventListener("clay:drafts-restored", () => {
      announce();
    });
  }
}

// A visitor's settings gear, not the Claygoo: a page's own clay-menu-icon still replaces it.
const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6M10 3h4l1.5 3 3.5-.5 2 4-2 2.5 2 2.5-2 4-3.5-.5-1.5 3h-4l-1.5-3-3.5.5-2-4 2-2.5-2-2.5 2-4 3.5.5Z"/></svg>';

// The page's history: a Document's own editor, else hyper-undo. Read at use time, as the owner menu does.
const historySource = () => window.clay?.blockeditor?.history ?? window.clay?.undo ?? null;

function attachUndo({ addItem, beforeOpen }) {
  let history = null;
  const draw = () => {
    const live = historySource();
    if (!live) return;
    const state = history ?? { canUndo: !!live.canUndo, canRedo: !!live.canRedo };
    addItem({
      id: "clay.undo",
      pair: [
        { id: "clay.undo.undo", label: "Undo", keys: keys("⌘Z", "Ctrl+Z"), disabled: !state.canUndo, run: () => historySource()?.undo() },
        { id: "clay.undo.redo", label: "Redo", keys: keys("⌘⇧Z", "Ctrl+Shift+Z"), disabled: !state.canRedo, run: () => historySource()?.redo() },
      ],
    });
  };
  document.addEventListener("clay:undo-change", (event) => {
    history = { canUndo: !!event.detail?.canUndo, canRedo: !!event.detail?.canRedo };
    draw();
  });
  draw();
  // The undo plugin can arrive after the menu and says nothing until the first edit, so the
  // pair is drawn again each time the menu opens.
  beforeOpen.push(draw);
}

// Hyperclay's copy page for this document, like the download: it asks a signed-out visitor to sign in.
function copyUrl(loc = window.location) {
  const path = loc.pathname.replace(/\/+$/, "") || "/";
  return `/_/copy${path === "/" ? "" : path}`;
}

// Hyperclay's trial bar, once the visitor closes it, leaves its Host action and a way back to the
// page (hyperclay server-lib/drop/trial-bar.js): `window.hyperclayBar` holds its state, set before
// this menu loads, and `hyperclay:bar` reports each change. Download copy is already in the menu.
function attachBar({ addItem, removeItem }) {
  const draw = (bar) => {
    if (bar?.kind !== "trial" || !bar.dismissed) {
      removeItem("clay.bar.host");
      removeItem("clay.bar.show");
      return;
    }
    const host = Array.isArray(bar.actions) ? bar.actions.find((action) => action?.id === "host") : null;
    if (typeof host?.href === "string") addItem({ id: "clay.bar.host", label: "Host and share online", href: host.href });
    if (typeof bar.show === "function") addItem({ id: "clay.bar.show", label: "Show draft bar", run: () => bar.show() });
  };
  document.addEventListener("hyperclay:bar", (event) => draw(event.detail));
  draw(window.hyperclayBar);
}

// A visitor's menu holds exactly New blank document (when the page has an api rules tag), Undo, Redo,
// Download copy and Make your own copy (David, Nov 11 and Nov 19), and Appearance on a page that
// offers dark mode (David, Dec 17): no theme row, no page items, no Start over. While Hyperclay's
// trial bar is closed it also holds Host and share online and Show draft bar (David, Nov 11, sheet
// hosts review), and Earlier drafts when this page has recovery copies (David, Nov 13).
export function start() {
  if (document.querySelector('clay-editor-ui[data-clay-ui="menu"]')) return;
  const shell = createShell({ sections: [["clay.new", "clay.duplicate", "clay.previous"], ["clay.undo"], null, ["clay.appearance", "blockeditor.assignees", "blockeditor.dates"]], icon: GEAR, label: "Settings" });
  const { root, embedded, skin, addItem, removeItem, open, close, note, goo, beforeOpen, attach } = shell;
  shell.mount(embedded ? [MENU_SAFETY, SHELL_BASE, skin ?? MENU_SKIN, MENU_TOUCH] : [MENU_SAFETY, SHELL_BASE, SHELL_FLOATING, MENU_SKIN, MENU_TOUCH]);
  if (!skin) followLook(root, root.querySelector(".clay-menu"), MENU_SURFACE);
  let recoveryMenu;
  beforeOpen.push(() => {
    if (typeof globalThis.indexedDB?.open !== "function" || !globalThis.IDBKeyRange) return;
    recoveryMenu ??= import("../visitor-drafts/recovery-menu.js").then(async ({ attachRecoveryMenu }) => {
      const { recoveryDrafts } = await import("../visitor-drafts.js");
      attachRecoveryMenu(shell, recoveryDrafts);
    }).catch((error) => {
      recoveryMenu = null;
      console.warn("visitor-menu: earlier drafts did not load", error);
    });
  });
  publishLooks();
  attachUndo({ addItem, beforeOpen });
  if (document.querySelector('script[type="application/json"][clay-new-document]')) {
    import("./new-document-item.js").then(({ addVisitorNewDocumentItem }) => addVisitorNewDocumentItem({ addItem, removeItem, note, goo })).catch(() => {});
  }
  addItem({ id: "clay.download", label: "Download copy", run: () => window.clay.visitorDrafts.download() });
  addItem({ id: "clay.copy", label: "Make your own copy", href: copyUrl() });
  attachBar({ addItem, removeItem });
  attachAppearance({ addItem, removeItem, write: (change) => { change(); window.clay?.save?.soon?.(); } });
  window.clay.menu = { addItem, removeItem, open, close, note, embedded, button: goo, attach };
  document.dispatchEvent(new CustomEvent("clay:menu-ready"));
}
