// One pointer gesture for every drag handle ClayJS draws: the Document's block grip
// and the blocks layer's grip. A mouse drags once it moves a few pixels; a touch drags
// once it holds still for a quarter second, so a scroll that starts on the handle stays
// a scroll; a press that never drags is a click. While a drag runs, the scroller under
// it scrolls near its top and bottom edges, and Escape cancels.
const SLOP = 4;
const HOLD = 250;
const HOLD_SLOP = 8;
const EDGE = 56;
const MAX_SPEED = 18;

export function scrollParent(el) {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight) return n;
  }
  return el.ownerDocument.scrollingElement;
}

// Starts the gesture a press on `handle` begins and answers its state, an object
// the caller may add its own fields to. `onStart(s)` runs when the drag begins and may
// call `s.cancel()`; `onMove(s)` runs as the pointer moves and after every autoscroll
// step; `onEnd(s)` runs once on every path, before `onDrop(s)` (a release after a drag)
// or `onClick(s)` (a release with no drag); `onCancel(s)` runs after a cancel. A touch
// whose `editable()` turns false stops, and a touch drag in progress cancels.
export function startDrag({ handle, event, scrollFrom = handle, editable = () => true, onStart, onMove, onDrop, onClick, onCancel, onEnd }) {
  const s = {
    pointer: event.pointerId, touch: event.pointerType === "touch",
    x0: event.clientX, y0: event.clientY, x: event.clientX, y: event.clientY,
    hold: 0, raf: 0, active: false, ended: false, scroller: null,
  };

  const stop = () => {
    if (s.ended) return;
    s.ended = true;
    clearTimeout(s.hold);
    cancelAnimationFrame(s.raf);
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", end);
    handle.removeEventListener("pointercancel", lost);
    handle.removeEventListener("lostpointercapture", lost);
    handle.releasePointerCapture?.(s.pointer);
    window.removeEventListener("pointerdown", other, true);
    window.removeEventListener("blur", cancel);
    window.removeEventListener("scroll", scrolled, true);
    window.removeEventListener("keydown", key, true);
    onEnd?.(s);
  };

  const cancel = () => {
    if (s.ended) return;
    stop();
    onCancel?.(s);
  };

  const frame = () => {
    if (s.ended) return;
    if (s.touch && !editable()) return cancel();
    const sc = s.scroller;
    const box = sc === sc.ownerDocument.scrollingElement ? { top: 0, bottom: window.innerHeight } : sc.getBoundingClientRect();
    let v = 0;
    if (s.y < box.top + EDGE) v = -MAX_SPEED * Math.min(1, (box.top + EDGE - s.y) / EDGE);
    else if (s.y > box.bottom - EDGE) v = MAX_SPEED * Math.min(1, (s.y - (box.bottom - EDGE)) / EDGE);
    if (v) {
      sc.scrollTop += v;
      onMove?.(s);
    }
    if (!s.ended) s.raf = requestAnimationFrame(frame);
  };

  const begin = () => {
    s.active = true;
    onStart?.(s);
    if (s.ended) return;
    s.scroller = scrollParent(scrollFrom);
    window.addEventListener("keydown", key, true);
    s.raf = requestAnimationFrame(frame);
    onMove?.(s);
  };

  // A touch keeps still for a quarter second before it drags: the press a mouse starts
  // on its first move only reaches the same place once a scroll would have begun, so
  // the hold tells the two apart.
  const held = () => {
    s.hold = 0;
    if (s.ended || s.active) return;
    if (Math.hypot(s.x - s.x0, s.y - s.y0) > HOLD_SLOP || !editable()) return stop();
    begin();
  };

  function move(e) {
    if (s.ended || e.pointerId !== s.pointer) return;
    s.x = e.clientX;
    s.y = e.clientY;
    if (s.touch && !editable()) return s.active ? cancel() : stop();
    if (s.active) return onMove?.(s);
    const reach = Math.hypot(s.x - s.x0, s.y - s.y0);
    if (s.touch) {
      if (reach > HOLD_SLOP) stop();
      return;
    }
    if (reach > SLOP) begin();
  }

  function end(e) {
    if (s.ended || e.pointerId !== s.pointer) return;
    if (!s.active) {
      stop();
      if (e.type === "pointerup") onClick?.(s);
      return;
    }
    onMove?.(s);
    if (s.ended) return;
    stop();
    onDrop?.(s);
  }

  function lost(e) {
    if (e.pointerId === s.pointer) cancel();
  }

  function other(e) {
    if (e.pointerId !== s.pointer) cancel();
  }

  function scrolled() {
    if (!s.active) stop();
  }

  function key(e) {
    if (e.key !== "Escape" || !s.active) return;
    e.preventDefault();
    e.stopPropagation();
    cancel();
  }

  Object.assign(s, { stop, cancel, end });
  handle.setPointerCapture?.(event.pointerId);
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", lost);
  handle.addEventListener("lostpointercapture", lost);
  if (s.touch) {
    s.hold = setTimeout(held, HOLD);
    window.addEventListener("pointerdown", other, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("scroll", scrolled, true);
  }
  event.preventDefault();
  return s;
}
