import CLAYGOO from "./claygoo.svg.js";
import { mountEditorUI } from "../../ui/editor-ui.js";

const SKIN_VERSION = "1";
const EDGE_GAP = 8;
const DISMISS_TEXT = "Dismiss";
const ARROW_PREV = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><path d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"/></svg>';
const ARROW_NEXT = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><path d="M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z"/></svg>';
const FILES_ICON = '<svg xmlns="http://www.w3.org/2000/svg" class="clay-menu-nested-icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false"><path d="M213.66,66.34l-40-40A8,8,0,0,0,168,24H88A16,16,0,0,0,72,40V56H56A16,16,0,0,0,40,72V216a16,16,0,0,0,16,16H168a16,16,0,0,0,16-16V200h16a16,16,0,0,0,16-16V72A8,8,0,0,0,213.66,66.34ZM168,216H56V72h76.69L168,107.31v84.53c0,.06,0,.11,0,.16s0,.1,0,.16V216Zm32-32H184V104a8,8,0,0,0-2.34-5.66l-40-40A8,8,0,0,0,136,56H88V40h76.69L200,75.31Zm-56-32a8,8,0,0,1-8,8H88a8,8,0,0,1,0-16h48A8,8,0,0,1,144,152Zm0,32a8,8,0,0,1-8,8H88a8,8,0,0,1,0-16h48A8,8,0,0,1,144,184Z"/></svg>';
export const TRACK = '<span class="clay-menu-track" aria-hidden="true"><span class="clay-menu-thumb"></span></span>';
const NOTE_MS = 6000;
let choiceCount = 0;

// The first [clay-menu-slot] on the page holds the menu. With none, it floats in a corner.
function findSlot() {
  const slots = document.querySelectorAll("[clay-menu-slot]");
  if (slots.length > 1) console.warn("[clay] This page has more than one clay-menu-slot. The menu uses the first.");
  return slots[0] || null;
}

// A skin the page wrote, in <style clay-menu-skin="1" media="not all">. The media keeps it
// off the page itself. An unknown version means the default skin.
export function pageSkin() {
  const style = document.querySelector("style[clay-menu-skin]");
  if (!style) return null;
  if (style.getAttribute("clay-menu-skin") !== SKIN_VERSION) {
    console.warn(`[clay] This runtime reads clay-menu-skin="${SKIN_VERSION}". The menu keeps its default look.`);
    return null;
  }
  return style.textContent;
}

// `icon` and `label` draw the button (the Claygoo by default); a slot's own icon and label still win.
export function createShell({ capsuleStart = "", sections = [null], icon = CLAYGOO, label = "Clay menu" } = {}) {
  const slotted = new Set(sections.flat().filter(Boolean));
  const slot = findSlot();
  const embedded = Boolean(slot);
  const skin = embedded ? pageSkin() : null;

  const root = document.createElement("div");
  root.className = "clay-menu-dock";
  root.setAttribute("clay", "editor-ui");
  root.setAttribute("part", "dock");
  if (embedded) root.dataset.embedded = "";
  root.dataset.corner = "top-right";
  root.innerHTML =
    `<div class="clay-menu" part="capsule" clay="editor-ui">` +
    capsuleStart +
    `<button type="button" class="clay-menu-goo" part="button" aria-haspopup="menu" aria-expanded="false" aria-label="${label}">${icon}</button>` +
    `</div>` +
    `<div class="clay-menu-list" part="list" role="menu" aria-label="${label}" hidden></div>` +
    `<div class="clay-menu-note" part="note" role="status" hidden></div>`;

  const capsule = root.querySelector(".clay-menu");
  const goo = root.querySelector(".clay-menu-goo");
  const list = root.querySelector(".clay-menu-list");
  const noteEl = root.querySelector(".clay-menu-note");
  const items = new Map();
  const beforeOpen = [];
  // The button that opens the list: the menu's own, or one the page hands over with attach(),
  // with the bar that button sits in.
  let opener = goo;
  let edge = null;

  if (embedded) {
    const icon = slot.querySelector("template[clay-menu-icon]");
    if (icon) goo.replaceChildren(icon.content.cloneNode(true));
    const name = slot.getAttribute("clay-menu-label");
    if (name) {
      goo.setAttribute("aria-label", name);
      goo.title = name;
      list.setAttribute("aria-label", name);
    }
  }

  // Embedded, the list opens in the top layer, so a header's overflow cannot clip it.
  let topLayer = embedded && typeof list.showPopover === "function";
  if (topLayer) list.setAttribute("popover", "manual");

  // The list's right edge sits on its button's, 8px below it, and it flips above when the
  // window has no room below. An attached button's bar sets the gap instead, so the list
  // clears the whole toolbar; a hidden button (a phone's toolbar folds the gear away)
  // leaves the bar to place it.
  function placeList() {
    const own = opener.getBoundingClientRect();
    const bar = edge ? edge.getBoundingClientRect() : own;
    const anchor = own.width ? own : bar;
    const { offsetWidth: width, offsetHeight: height } = list;
    const left = Math.max(EDGE_GAP, Math.min(anchor.right - width, window.innerWidth - width - EDGE_GAP));
    const below = bar.bottom + EDGE_GAP;
    const top = below + height > window.innerHeight - EDGE_GAP ? Math.max(EDGE_GAP, bar.top - height - EDGE_GAP) : below;
    list.style.left = `${Math.round(left)}px`;
    list.style.top = `${Math.round(top)}px`;
  }

  // Focus inside the shadow root: document.activeElement only ever names the host.
  const focusedEl = () => root.getRootNode().activeElement || null;
  const isOpen = () => !list.hidden;

  function setExpanded(open) {
    list.hidden = !open;
    opener.setAttribute("aria-expanded", open ? "true" : "false");
    if (!topLayer) return;
    if (open) {
      list.showPopover();
      placeList();
    } else if (list.matches(":popover-open")) {
      list.hidePopover();
    }
  }

  const buttons = () => [...list.querySelectorAll('[role^="menuitem"]:not([aria-disabled="true"])')];

  function focusItem(index) {
    const all = buttons();
    if (!all.length) return;
    all[(index + all.length) % all.length].focus();
  }

  function close() {
    if (!isOpen()) return;
    setExpanded(false);
  }

  function open() {
    if (isOpen()) return;
    for (const fn of beforeOpen) fn();
    render();
    setExpanded(true);
  }

  function itemButton(item) {
    const link = item.href && !item.disabled;
    const button = document.createElement(link ? "a" : "button");
    if (link) {
      button.href = item.href;
      button.target = "_blank";
      button.rel = "noopener";
    } else {
      button.type = "button";
    }
    const parts = ["item"];
    if (item.quiet) parts.push("quiet");
    if (item.nested) parts.push("nested");
    button.setAttribute("role", "menuitem");
    button.setAttribute("part", parts.join(" "));
    if (item.nested) button.classList.add("clay-menu-nested");
    button.dataset.menuId = item.id;
    if (item.badge && item.id === "upgrade") {
      const label = document.createElement("span");
      label.className = "clay-menu-upgrade";
      label.textContent = item.label;
      button.append(label);
    } else if (item.nested) {
      button.insertAdjacentHTML("beforeend", FILES_ICON);
      const label = document.createElement("span");
      label.textContent = item.label;
      button.append(label);
    } else {
      button.textContent = item.label;
    }
    if (item.keys) {
      const kbd = document.createElement("kbd");
      kbd.textContent = item.keys;
      button.append(kbd);
    }
    if (item.toggle) {
      button.setAttribute("role", "menuitemcheckbox");
      button.setAttribute("aria-checked", item.checked ? "true" : "false");
      button.classList.add("clay-menu-toggle");
      button.insertAdjacentHTML("beforeend", TRACK);
    }
    if (item.disabled) button.setAttribute("aria-disabled", "true");
    button.addEventListener("click", () => {
      if (item.disabled) return;
      if (!item.toggle && !item.keepOpen) close();
      if (item.run) item.run({ anchor: opener });
    });
    return button;
  }

  function itemNode(item) {
    if (item.text) {
      const line = document.createElement("p");
      line.className = "clay-menu-version";
      line.setAttribute("part", "text");
      line.dataset.menuId = item.id;
      line.textContent = item.label;
      return line;
    }
    if (item.pair) {
      const pair = document.createElement("div");
      pair.className = "clay-menu-pair";
      pair.dataset.menuId = item.id;
      for (const part of item.pair) pair.append(itemButton(part));
      return pair;
    }
    if (item.stepper) return stepperRow(item);
    if (item.choice) return choiceRow(item);
    if (item.dismiss) return dismissibleRow(item);
    return itemButton(item);
  }

  // A label over a row of options with one chosen, such as Light, Dark and System. The menu
  // stays open so each option can be tried, and an option reads its callback from the stored
  // item when pressed, as the stepper's arrows do.
  function choiceRow(item) {
    const row = document.createElement("div");
    row.className = "clay-menu-choice";
    row.setAttribute("part", "choice");
    row.setAttribute("role", "group");
    row.dataset.menuId = item.id;
    const name = document.createElement("span");
    name.className = "clay-menu-choice-label";
    name.setAttribute("part", "choice-label");
    name.id = `clay-menu-choice-${++choiceCount}`;
    name.textContent = item.label;
    row.setAttribute("aria-labelledby", name.id);
    const options = document.createElement("div");
    options.className = "clay-menu-choices";
    options.setAttribute("part", "choices");
    for (const option of item.choice.options) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitemradio");
      button.setAttribute("part", "choice-option");
      button.setAttribute("aria-checked", option.value === item.choice.value ? "true" : "false");
      button.dataset.menuId = `${item.id}.${option.value}`;
      button.dataset.value = option.value;
      button.textContent = option.label;
      button.addEventListener("click", () => pick(item.id, option.value));
      options.append(button);
    }
    row.append(name, options);
    return row;
  }

  function pick(id, value) {
    const item = items.get(id);
    if (!item?.choice || item.choice.value === value) return;
    item.choice.value = value;
    const row = [...list.querySelectorAll(".clay-menu-choice")].find((node) => node.dataset.menuId === id);
    for (const button of row ? row.querySelectorAll('[role="menuitemradio"]') : []) button.setAttribute("aria-checked", button.dataset.value === value ? "true" : "false");
    item.choice.choose?.(value);
  }

  // The item, then a small Dismiss right after its last word. An x at the row's end read as the
  // close for the whole menu. The item's own dismiss label stays as the button's title.
  function dismissibleRow(item) {
    const row = document.createElement("div");
    row.className = "clay-menu-row";
    row.dataset.menuId = item.id;
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.setAttribute("role", "menuitem");
    dismiss.setAttribute("part", "dismiss");
    dismiss.dataset.menuId = `${item.id}.dismiss`;
    dismiss.title = item.dismiss.label;
    const text = document.createElement("span");
    text.setAttribute("part", "dismiss-label");
    text.textContent = DISMISS_TEXT;
    dismiss.append(text);
    dismiss.addEventListener("click", async () => {
      dismiss.disabled = true;
      let result;
      try {
        result = await item.dismiss.run?.();
      } catch (error) {
        console.warn("[clay] A menu item could not be removed.", error);
        dismiss.disabled = false;
        note("That didn't work. Try again.");
        return;
      }
      if (result === false) {
        dismiss.disabled = false;
        return;
      }
      removeItem(item.id);
    });
    row.append(itemButton(item), dismiss);
    return row;
  }

  function stepperRow(item) {
    const { label, value, prevLabel, nextLabel } = item.stepper;
    const row = document.createElement("div");
    row.className = "clay-menu-stepper";
    row.setAttribute("part", "stepper");
    row.dataset.menuId = item.id;
    const text = document.createElement("span");
    text.className = "clay-menu-stepper-label";
    text.textContent = label;
    const shown = document.createElement("span");
    shown.className = "clay-menu-stepper-value";
    shown.setAttribute("aria-live", "polite");
    shown.textContent = value;
    const step = (suffix, icon, name) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.setAttribute("part", "step");
      button.setAttribute("aria-label", name);
      button.dataset.menuId = `${item.id}.${suffix}`;
      button.innerHTML = icon;
      button.addEventListener("click", () => items.get(item.id)?.stepper?.[suffix]?.());
      return button;
    };
    row.append(text, step("prev", ARROW_PREV, prevLabel), shown, step("next", ARROW_NEXT, nextLabel));
    return row;
  }

  function matchesFilter(id, tokens) {
    const short = id.replace(/^(?:clay|dom)\./, "");
    return tokens.has(id) || tokens.has(short) || (id === "dom.appreciation" && tokens.has("thanks")) || (id === "clay.previous" && (tokens.has("new") || tokens.has("duplicate")));
  }

  function itemAllowed(id) {
    const allowRaw = (slot?.getAttribute("clay-menu-allow") ?? document.documentElement?.getAttribute("clay-menu-allow") ?? "").trim();
    if (allowRaw) {
      const allow = new Set(allowRaw.split(/[\s,]+/).filter(Boolean));
      return matchesFilter(id, allow);
    }
    const denyRaw = (slot?.getAttribute("clay-menu-deny") ?? document.documentElement?.getAttribute("clay-menu-deny") ?? "").trim();
    if (denyRaw) {
      const deny = new Set(denyRaw.split(/[\s,]+/).filter(Boolean));
      return !matchesFilter(id, deny);
    }
    return true;
  }

  function grouped() {
    const visible = (list) => list.filter((item) => item && itemAllowed(item.id));
    const inSection = (name) => visible([...items.values()].filter((item) => item.section === name));
    const extra = [...items.keys()].filter((id) => !slotted.has(id) && !items.get(id).section);
    const fixed = sections.map((ids) => visible((ids || extra).map((id) => items.get(id))));
    const startIdx = fixed.length > 2 ? 1 : 0;
    fixed[startIdx] = [...(fixed[startIdx] || []), ...inSection("start")];
    return [...fixed, inSection("end")].filter((group) => group.length);
  }

  function render() {
    const now = focusedEl();
    const focused = now && list.contains(now) ? now.dataset.menuId : null;
    list.textContent = "";
    grouped().forEach((group, index) => {
      if (index) {
        const sep = document.createElement("div");
        sep.className = "clay-menu-sep";
        sep.setAttribute("role", "separator");
        sep.setAttribute("part", "separator");
        list.append(sep);
      }
      for (const item of group) list.append(itemNode(item));
    });
    const dot = goo.querySelector(".clay-menu-dot");
    const wanted = [...items.values()].some((item) => item.badge);
    if (wanted && !dot) {
      const mark = document.createElement("span");
      mark.className = "clay-menu-dot";
      mark.setAttribute("aria-hidden", "true");
      goo.append(mark);
    } else if (!wanted && dot) {
      dot.remove();
    }
    if (focused) {
      const again = buttons().find((button) => button.dataset.menuId === focused);
      if (again) again.focus();
      else focusItem(0);
    }
  }

  const clean = ({ id, label, run, badge, keys, disabled, href, keepOpen }) => ({
    id,
    href: typeof href === "string" ? href : "",
    label: String(label ?? ""),
    run: typeof run === "function" ? run : null,
    badge: Boolean(badge),
    keys: keys ? String(keys) : "",
    disabled: Boolean(disabled),
    keepOpen: Boolean(keepOpen),
  });

  function addItem({ id, label, run, badge, keys, disabled, text, pair, href, section, quiet, nested, dismiss, toggle, checked, keepOpen, stepper, choice } = {}) {
    if (!id) return null;
    const item = clean({ id, label, run, badge, keys, disabled, href, keepOpen });
    if (section === "start" || section === "end") item.section = section;
    if (quiet) item.quiet = true;
    if (nested) item.nested = true;
    if (stepper) {
      item.stepper = {
        label: String(stepper.label ?? ""),
        value: String(stepper.value ?? ""),
        prev: typeof stepper.prev === "function" ? stepper.prev : null,
        next: typeof stepper.next === "function" ? stepper.next : null,
        prevLabel: String(stepper.prevLabel || "Previous"),
        nextLabel: String(stepper.nextLabel || "Next"),
      };
      const shown = [...list.querySelectorAll(".clay-menu-stepper")].find((row) => row.dataset.menuId === id)?.querySelector(".clay-menu-stepper-value");
      // Only the value changed: update it in place, so focus stays on the arrow. The
      // buttons read their callbacks from the stored item when pressed.
      const before = items.get(id);
      const same = before?.stepper && ["label", "prevLabel", "nextLabel"].every((key) => before.stepper[key] === item.stepper[key]) && before.section === item.section && before.quiet === item.quiet;
      if (same && shown) {
        items.set(id, item);
        shown.textContent = item.stepper.value;
        return id;
      }
    }
    if (choice) {
      const options = (Array.isArray(choice.options) ? choice.options : []).map((option) => ({ value: String(option?.value ?? ""), label: String(option?.label ?? option?.value ?? "") }));
      item.choice = { value: String(choice.value ?? ""), options, choose: typeof choice.choose === "function" ? choice.choose : null };
    }
    if (text) item.text = true;
    if (Array.isArray(pair)) item.pair = pair.map(clean);
    if (toggle) {
      item.toggle = true;
      item.checked = Boolean(checked);
    }
    if (dismiss) item.dismiss = { label: String(dismiss.label || "Dismiss"), run: typeof dismiss.run === "function" ? dismiss.run : null };
    items.set(id, item);
    render();
    return id;
  }

  function removeItem(id) {
    if (items.delete(id)) render();
  }

  function note(text) {
    if (!text) return;
    // An attached menu has no dock on screen to hang the note from, so it is a toast.
    if (opener !== goo) {
      import("../../ui/toast-lazy.js").then((m) => m.default(text)).catch(() => {});
      return;
    }
    noteEl.textContent = text;
    noteEl.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      noteEl.hidden = true;
      noteEl.textContent = "";
    }, NOTE_MS);
  }

  let noteTimer = 0;

  goo.addEventListener("click", () => {
    if (isOpen()) close();
    else open();
  });

  document.addEventListener("click", (event) => {
    const path = event.composedPath();
    if (isOpen() && !path.includes(root) && !path.includes(opener)) close();
  });

  // A page's own button can open the menu in place of the menu's: a toolbar's gear, say. The
  // menu's button goes away, the list hangs from the page's button and keeps its gap from
  // `below`, the bar that button sits in, and attach(null) brings the menu's button back.
  function onOpenerClick(event) {
    if (isOpen()) close();
    else {
      open();
      if (event.detail === 0) focusItem(0);
    }
  }

  function attach(button, { below = null } = {}) {
    close();
    if (opener !== goo) {
      opener.removeEventListener("click", onOpenerClick);
      opener.setAttribute("aria-expanded", "false");
    }
    opener = button || goo;
    edge = button ? below : null;
    capsule.hidden = opener !== goo;
    if (opener === goo) return;
    if (!topLayer && typeof list.showPopover === "function") {
      list.setAttribute("popover", "manual");
      topLayer = true;
    }
    follow();
    opener.setAttribute("aria-haspopup", "menu");
    opener.setAttribute("aria-expanded", "false");
    opener.addEventListener("click", onOpenerClick);
  }

  let following = false;
  function follow() {
    if (following) return;
    following = true;
    window.addEventListener("resize", close);
    window.addEventListener("scroll", () => { if (topLayer && isOpen()) placeList(); }, { capture: true, passive: true });
  }

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!isOpen()) return;
      event.preventDefault();
      close();
      opener.focus();
      return;
    }
    if (event.target === goo && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      if (isOpen()) close();
      else {
        open();
        focusItem(0);
      }
      return;
    }
    if (!isOpen()) return;
    if (event.key === "Enter" && list.contains(event.target)) {
      event.preventDefault();
      event.target.click();
      return;
    }
    const now = focusedEl();
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && now?.getAttribute("role") === "menuitemradio") {
      const peers = [...now.parentElement.querySelectorAll('[role="menuitemradio"]')];
      event.preventDefault();
      peers[(peers.indexOf(now) + (event.key === "ArrowRight" ? 1 : -1) + peers.length) % peers.length].focus();
      return;
    }
    const all = buttons();
    if (!all.length) return;
    const at = all.indexOf(now);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusItem(at < 0 ? 0 : at + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusItem(at < 0 ? all.length - 1 : at - 1);
    }
  });

  function mount(css) {
    const ui = mountEditorUI({ name: "menu", content: root, css, parent: slot || document.body, attributes: { "clay-mode-toggle": "" } });
    if (embedded) follow();
    return ui;
  }

  return { root, goo, list, slot, embedded, skin, items, addItem, removeItem, render, open, close, isOpen, note, beforeOpen, focusedEl, mount, attach, opener: () => opener };
}
