import { siblingSpan, captureSpan, resolveSpan } from "./blocks.js";
import { outlineOf } from "./outline-cache.js";
import { selectBlocks, asStep, currentSpan } from "./blocksel.js";
import { gapTargets, summaryTarget, pickTarget, moveSpanTo } from "./drop.js";
import { announce } from "./announce.js";
import { startDrag } from "../ui/drag-gesture.js";

export { scrollParent } from "../ui/drag-gesture.js";

// Attributes a copy of the page's blocks must not repeat: ids, and what makes it editable.
const STRIP = ["id", "contenteditable", "data-focus", "draggable"];

// The blocks a pointer can land on, in vertical order: one list per outline, so
// every frame of a drag searches it instead of walking the document.
const visibles = new WeakMap();

function visibleOf(ents, view) {
  let list = visibles.get(ents);
  if (!list) {
    list = [];
    for (const e of ents) {
      if (e.hidden) continue;
      const dom = view.nodeDOM(e.at);
      if (dom?.getBoundingClientRect) list.push({ i: e.i, dom });
    }
    visibles.set(ents, list);
  }
  return list;
}

// The first visible entry whose vertical midpoint is below y, or -1 when the
// pointer is past every block.
function firstBelow(list, y) {
  let lo = 0, hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const r = list[mid].dom.getBoundingClientRect();
    if (y < r.top + r.height / 2) hi = mid;
    else lo = mid + 1;
  }
  return lo < list.length ? lo : -1;
}

export class BlockDrag {
  constructor(view, grip, { index, onClick }) {
    this.view = view;
    this.grip = grip;
    this.index = index;
    this.onClick = onClick;
    this.shell = view.dom.parentElement;
    this.line = document.createElement("div");
    this.line.className = "blockeditor-drop";
    this.line.hidden = true;
    this.line.setAttribute("aria-hidden", "true");
    this.shell.append(this.line);
    this.state = null;
    grip.addEventListener("pointerdown", (e) => this.start(e));
  }

  start(event) {
    if (event.button !== 0 || this.state) return;
    const st = this.view.state, ents = outlineOf(st.doc), sel = st.selection;
    const index = Math.min(this.index(), ents.length - 1);
    const cur = sel.empty ? null : currentSpan(st, ents);
    const { lo, hi } = cur && index >= cur.lo && index <= ents[cur.hi].subEnd ? cur : siblingSpan(ents, index, index);
    const s = startDrag({
      handle: this.grip,
      event,
      scrollFrom: this.view.dom,
      editable: () => this.view.editable,
      onStart: () => this.begin(),
      onMove: () => this.track(),
      onDrop: (done) => this.drop(done),
      onClick: (done) => this.click(done),
      onCancel: () => announce(this.view, "Move cancelled"),
      onEnd: (done) => this.finish(done),
    });
    this.state = Object.assign(s, { index, span: captureSpan(ents, lo, hi), gap: undefined, targets: [], target: null });
  }

  end(event) {
    this.state?.end(event);
  }

  begin() {
    const s = this.state;
    const st = this.view.state, ents = outlineOf(st.doc);
    const span = resolveSpan(ents, s.span);
    if (!span) return s.cancel();
    this.view.dispatch(st.tr.setSelection(selectBlocks(st.doc, span.lo, span.hi)));
    this.shell.classList.add("is-dragging");
    const probe = this.shell.appendChild(document.createElement("div"));
    probe.style.cssText = "position:absolute;visibility:hidden;width:var(--blockeditor-indent)";
    this.indentPx = probe.getBoundingClientRect().width || 27;
    probe.remove();
    this.lift(st, ents, span);
  }

  // A copy of the dragged blocks follows the pointer while the page holds still, so
  // the blocks feel picked up and the drop line alone says where they will land.
  lift(st, ents, { lo, hi }) {
    const s = this.state;
    const doms = [];
    for (let k = lo; k <= ents[hi].subEnd; k++) {
      const dom = this.view.nodeDOM(ents[k].at);
      if (dom?.nodeType === 1) doms.push(dom);
    }
    if (!doms.length) return;
    const first = doms[0].getBoundingClientRect();
    const ghost = this.view.dom.ownerDocument.createElement("div");
    ghost.className = "blockeditor-editor blockeditor-drag-ghost";
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("inert", "");
    for (const dom of doms) {
      const copy = dom.cloneNode(true);
      for (const node of [copy, ...copy.querySelectorAll("*")]) for (const name of STRIP) node.removeAttribute(name);
      ghost.append(copy);
    }
    ghost.style.width = `${first.width}px`;
    s.dx = s.x0 - first.left;
    s.dy = s.y0 - first.top;
    s.ghost = ghost;
    this.shell.append(ghost);
  }

  track() {
    const s = this.state, view = this.view, st = view.state;
    if (!s) return;
    if (s.ghost) s.ghost.style.transform = `translate(${s.x - s.dx}px, ${s.y - s.dy}px)`;
    const ents = outlineOf(st.doc), span = resolveSpan(ents, s.span);
    if (!span) return s.cancel();
    const { lo, hi } = span;
    const visible = visibleOf(ents, view);
    const k = firstBelow(visible, s.y);
    let next = -1, line = null, over = null;
    const stop = k < 0 ? visible.length : k + 1;
    for (let j = Math.max(0, stop - 2); j < stop; j++) {
      const r = visible[j].dom.getBoundingClientRect();
      if (s.y >= r.top + r.height / 4 && s.y <= r.bottom - r.height / 4) over = { i: visible[j].i, bottom: r.bottom };
      line = r.bottom + 2;
    }
    if (k >= 0) { next = visible[k].i; line = visible[k].dom.getBoundingClientRect().top - 2; }
    const inside = lo < 0 ? null : over && summaryTarget(st, ents, lo, hi, over.i);
    const key = inside ? `summary:${over.i}` : next;
    if (key !== s.gap || st.doc !== s.doc) {
      s.gap = key;
      s.doc = st.doc;
      s.targets = lo < 0 ? [] : inside ? [inside] : gapTargets(st, ents, lo, hi, next);
    }
    if (inside) line = over.bottom + 2;
    const edLeft = view.dom.getBoundingClientRect().left;
    s.target = pickTarget(s.targets, (s.x - edLeft) / this.indentPx);
    const shellBox = this.shell.getBoundingClientRect();
    if (!s.target || line === null) {
      this.line.hidden = true;
      this.shell.dataset.drop = "none";
      return;
    }
    this.shell.dataset.drop = "ok";
    this.line.hidden = false;
    this.line.style.setProperty("--blockeditor-drop-y", `${line - shellBox.top}px`);
    this.line.style.setProperty("--blockeditor-drop-x", `${edLeft - shellBox.left + s.target.depth * this.indentPx}px`);
    this.line.style.setProperty("--blockeditor-drop-w", `${view.dom.getBoundingClientRect().right - edLeft - s.target.depth * this.indentPx}px`);
  }

  click(s) {
    const span = resolveSpan(outlineOf(this.view.state.doc), s.span);
    if (span) this.onClick(span.lo);
  }

  drop(s) {
    const target = s.target;
    const st = this.view.state, ents = outlineOf(st.doc);
    const span = resolveSpan(ents, s.span);
    if (!target || !span) return;
    const { lo, hi } = span;
    const same = !target.open && (target.at === ents[lo].at || target.at === ents[hi].end) && target.parent === (ents[lo].node.attrs.parent ?? null)
      && (ents[lo].node.type.name !== "list_item" || target.indent === ents[lo].node.attrs.indent);
    if (same) return;
    this.view.dispatch(asStep(moveSpanTo(st, ents, lo, hi, target)).scrollIntoView());
    if (this.view.state.doc === st.doc) return announce(this.view, "Move cancelled");
    const n = hi - lo + 1;
    announce(this.view, `Moved ${n} ${n === 1 ? "block" : "blocks"}`);
    this.view.focus();
  }

  finish(s) {
    this.state = null;
    s.ghost?.remove();
    this.shell.classList.remove("is-dragging");
    delete this.shell.dataset.drop;
    this.line.hidden = true;
  }

  destroy() {
    this.state?.stop();
    this.line.remove();
  }
}
