/**
 * presence.js — where coworkers are in this sheet.
 *
 * This tab publishes its cursor as a grid target (`{kind:"grid", v:1, tab, anchor, head,
 * edit?}`, ids only, never what is typed) through the one presence store live sync already
 * connected, and draws every coworker's cursor on the shown tab: an outline and a tint in
 * their colour, at most the eight that moved last, and a name flag for 2 seconds after a move
 * and while the pointer is over the cursor. At phone width a cursor is an outline only and a
 * tap shows the name. A tab where coworkers are shows a dot in each one's colour, up to three.
 * The marks live in the overlays' shadow root and the dots in the tab strip's, so no name
 * ever reaches the workbook, a save or a snapshot.
 *
 * Gated on the host: one that does not announce `grid-awareness-v1` gets nothing published
 * and nothing drawn, because its relay would refuse the target on every move.
 */

import { hostMeta } from "../core/host-meta.js";
import { personColor } from "../lib/person-face.js";
import { presence as presenceStore } from "../sync/presence-store.js";
import { PRESENCE_VERSION } from "../sync/presence-target.js";

export const MAX_SHOWN = 8;
export const NAME_MS = 2000;
const MAX_DOTS = 3;

const CSS = `
.sheet-presence-box {
  position: absolute;
  pointer-events: none;
  border: 2px solid var(--sheet-presence-color);
  background: color-mix(in srgb, var(--sheet-presence-color) 8%, transparent);
  z-index: 1;
}
.sheet-presence-box[data-editing="true"] {
  background: color-mix(in srgb, var(--sheet-presence-color) 18%, transparent);
}
.sheet-presence-box[data-phone="true"] {
  background: none;
}
.sheet-presence-name {
  display: none;
  position: absolute;
  left: -2px;
  bottom: 100%;
  max-width: 160px;
  padding: 0 4px;
  border-radius: 2px 2px 2px 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font: 500 11px/16px system-ui, sans-serif;
  color: #F6F7F9;
  background: var(--sheet-presence-color);
}
.sheet-presence-box[data-named="true"] > .sheet-presence-name {
  display: block;
}
`;

export function gridTargetOf(selection, editing = false) {
  if (!selection?.tab || !selection.anchor?.row || !selection.anchor?.col || !selection.focus?.row || !selection.focus?.col) return null;
  const target = {
    kind: "grid",
    v: PRESENCE_VERSION,
    tab: selection.tab,
    anchor: [selection.anchor.row, selection.anchor.col],
    head: [selection.focus.row, selection.focus.col],
  };
  if (editing) target.edit = true;
  return target;
}

export function peerCursors(snapshot, tab = null) {
  const cursors = [];
  for (const person of snapshot?.people ?? []) {
    const name = typeof person.name === "string" && person.name.trim() ? person.name.trim() : "Someone";
    for (const session of person.sessions ?? []) {
      const target = session.editing;
      if (session.you || !target || target.kind !== "grid" || target.v !== PRESENCE_VERSION || (tab !== null && target.tab !== tab)) continue;
      cursors.push({ id: session.id, person: person.id, name, color: personColor(person.you ? session.id : person.id), target });
    }
  }
  return cursors;
}

const inside = (box, x, y) => x >= box.left && x < box.left + box.width && y >= box.top && y < box.top + box.height;

const keyOf = (target) => (target ? `${target.tab}|${target.anchor}|${target.head}|${target.edit ? 1 : 0}` : "");

export function createGridPresence({ ui, first, store = presenceStore, max = MAX_SHOWN, win = window, clock = () => Date.now() }) {
  let marks = null;
  let marksOf = null;
  let sent = null;
  let disposed = false;
  const moved = new Map();
  let drawn = [];
  let pointer = null;
  let hovered = null;
  let tapped = null;
  let timer = 0;
  const instance = () => {
    const workbook = first();
    return workbook ? ui.of(workbook) : null;
  };

  // A cursor is drawn in the overlays' panes, under this person's own marks: a cursor across
  // the frozen edge is a piece per pane, and only its top left piece carries the name.
  function marksIn(overlays) {
    if (marksOf === overlays) return marks;
    marks?.draw([]);
    if (!overlays.shadow.querySelector("style[data-sheet-presence]")) {
      const style = overlays.root.ownerDocument.createElement("style");
      style.setAttribute("data-sheet-presence", "");
      style.textContent = CSS;
      overlays.shadow.prepend(style);
    }
    marks = overlays.marks("sheet-presence-box", {
      first: true,
      init(el) {
        el.setAttribute("aria-hidden", "true");
        const name = el.ownerDocument.createElement("span");
        name.className = "sheet-presence-name";
        el.append(name);
      },
    });
    marksOf = overlays;
    return marks;
  }

  function publish(inst) {
    const target = gridTargetOf(inst.selection, inst.editor?.editing === true);
    const key = keyOf(target);
    if (key === sent) return;
    sent = key;
    store.setTarget(target);
  }

  function track(cursors) {
    const now = clock();
    const seen = new Set();
    for (const cursor of cursors) {
      seen.add(cursor.id);
      const key = keyOf(cursor.target);
      if (moved.get(cursor.id)?.key !== key) moved.set(cursor.id, { key, at: now });
    }
    for (const id of [...moved.keys()]) if (!seen.has(id)) moved.delete(id);
  }

  const lastMove = (cursor) => moved.get(cursor.id)?.at ?? 0;

  function paintDots(inst, cursors) {
    const strip = inst.chrome?.tabStrip;
    if (!strip) return;
    const byTab = new Map();
    for (const cursor of [...cursors].sort((a, b) => lastMove(b) - lastMove(a))) {
      const list = byTab.get(cursor.target.tab) ?? [];
      if (list.length < MAX_DOTS && !list.some((one) => one.person === cursor.person)) list.push(cursor);
      byTab.set(cursor.target.tab, list);
    }
    for (const btn of strip.querySelectorAll("[data-tab-id]")) {
      const colors = (byTab.get(btn.getAttribute("data-tab-id")) ?? []).map((cursor) => cursor.color);
      let dots = btn.querySelector(":scope > [data-presence-dots]");
      if (colors.length === 0) {
        dots?.remove();
        continue;
      }
      if (!dots) {
        dots = btn.ownerDocument.createElement("span");
        dots.setAttribute("data-presence-dots", "");
        dots.setAttribute("aria-hidden", "true");
        dots.style.cssText = "display:inline-flex;gap:2px;margin-left:6px;vertical-align:middle;pointer-events:none";
        btn.append(dots);
      }
      if (dots.getAttribute("data-colors") === colors.join(" ")) continue;
      dots.setAttribute("data-colors", colors.join(" "));
      dots.replaceChildren(
        ...colors.map((color) => {
          const dot = btn.ownerDocument.createElement("span");
          dot.style.cssText = "width:6px;height:6px;border-radius:50%";
          dot.style.background = color;
          return dot;
        }),
      );
    }
  }

  // A flag shows for 2 seconds after its coworker moves, and while the pointer is over the cursor.
  // At phone width it shows only for 2 seconds after a tap on the cursor.
  function paintNames(inst = instance()) {
    if (disposed || !marks || !inst) return;
    const now = clock();
    const phone = inst.chrome?.layout?.() === "phone";
    hovered = !phone && pointer ? (drawn.find(({ box }) => inside(box, pointer.x, pointer.y))?.id ?? null) : null;
    let wake = Infinity;
    const named = new Set();
    for (const { id } of drawn) {
      const since = phone ? (tapped?.id === id ? now - tapped.at : Infinity) : now - (moved.get(id)?.at ?? -Infinity);
      if (since < NAME_MS) wake = Math.min(wake, NAME_MS - since);
      if (since < NAME_MS || id === hovered) named.add(id);
    }
    for (const mark of marks.elements()) {
      const flag = mark.hasAttribute("data-flag") && named.has(mark.getAttribute("data-cursor")) ? "true" : "false";
      if (mark.getAttribute("data-named") !== flag) mark.setAttribute("data-named", flag);
      if (mark.getAttribute("data-phone") !== String(phone)) mark.setAttribute("data-phone", String(phone));
    }
    win.clearTimeout(timer);
    timer = wake === Infinity ? 0 : win.setTimeout(() => paintNames(), wake);
  }

  function draw(inst) {
    const into = marksIn(inst.overlays);
    const tab = inst.tabs.activeId;
    const cursors = peerCursors(store.getSnapshot());
    track(cursors);
    paintDots(inst, cursors);
    const placed = cursors
      .filter((cursor) => cursor.target.tab === tab)
      .map((cursor) => ({ cursor, span: inst.cellsSpan(tab, cursor.target.anchor, cursor.target.head) }))
      .filter(({ span }) => span)
      .sort((a, b) => lastMove(b.cursor) - lastMove(a.cursor))
      .slice(0, max);
    into.draw(
      placed.map(({ cursor, span }) => ({
        span: [span.top, span.left, span.bottom, span.right],
        apply(mark, piece) {
          mark.style.setProperty("--sheet-presence-color", cursor.color);
          mark.setAttribute("data-editing", cursor.target.edit ? "true" : "false");
          mark.setAttribute("data-cursor", cursor.id);
          mark.toggleAttribute("data-flag", piece.edges.top && piece.edges.left);
          if (mark.firstChild.textContent !== cursor.name) mark.firstChild.textContent = cursor.name;
        },
      })),
    );
    drawn = placed.map(({ cursor }) => ({ id: cursor.id, box: inst.cellsBox(tab, cursor.target.anchor, cursor.target.head) }));
    paintNames(inst);
  }

  function sync() {
    if (disposed) return;
    const inst = instance();
    if (!inst) return;
    publish(inst);
    draw(inst);
  }

  const offSync = ui.onSync((workbook) => {
    if (workbook === first()) sync();
  });
  const offStore = store.subscribe(() => {
    if (disposed) return;
    const inst = instance();
    if (inst) draw(inst);
  });
  const onHide = () => {
    sent = keyOf(null);
    store.setTarget(null);
  };
  const onPointerMove = (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    pointer = { x: e.clientX, y: e.clientY };
    const over = drawn.find(({ box }) => inside(box, pointer.x, pointer.y))?.id ?? null;
    if (over !== hovered) paintNames();
  };
  const onPointerDown = (e) => {
    const hit = drawn.find(({ box }) => inside(box, e.clientX, e.clientY));
    if (!hit) return;
    tapped = { id: hit.id, at: clock() };
    paintNames();
  };
  win.addEventListener("pagehide", onHide);
  win.addEventListener("pointermove", onPointerMove, { passive: true });
  win.addEventListener("pointerdown", onPointerDown, true);
  sync();

  return {
    sync,
    dispose() {
      if (disposed) return;
      disposed = true;
      offSync();
      offStore();
      win.removeEventListener("pagehide", onHide);
      win.removeEventListener("pointermove", onPointerMove);
      win.removeEventListener("pointerdown", onPointerDown, true);
      win.clearTimeout(timer);
      for (const dots of instance()?.chrome?.tabStrip?.querySelectorAll("[data-presence-dots]") ?? []) dots.remove();
      marks?.draw([]);
      marks = null;
      marksOf = null;
      store.setTarget(null);
      store.releaseTarget();
    },
  };
}

export async function startGridPresence({ ui, first, store = presenceStore, meta = null, max = MAX_SHOWN, win = window, clock } = {}) {
  if (!ui || typeof first !== "function") return null;
  const answer = meta ?? (await hostMeta());
  const extensions = Array.isArray(answer?.extensions) ? answer.extensions : [];
  if (!extensions.includes("grid-awareness-v1")) return null;
  return createGridPresence({ ui, first, store, max, win, ...(clock ? { clock } : {}) });
}
