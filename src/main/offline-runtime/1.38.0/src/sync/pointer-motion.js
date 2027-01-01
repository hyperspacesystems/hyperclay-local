/**
 * pointer-motion.js — the path of a mouse, sent a few times a second and drawn in full.
 *
 * A message says where the mouse is and how it came there: `trail` lists where it was, as
 * [ms before now, x px from now's place, y px from it], oldest first, starting where the last
 * message ended. The other side plays that stretch over the time it took. Whatever it was off
 * by when a message arrives, a late answer or a page laid out in another width, is spread over
 * the stretch, so the drawn mouse never jumps and always ends on the element it is on.
 */

export const SAMPLE_MS = 50;
export const MAX_STEPS = 24;
const MAX_SPAN_MS = 2000;
const REST_MS = 100;

export class Trail {
  constructor() {
    this.steps = [];
  }

  /** One place of the mouse, in page pixels. */
  add(at, x, y) {
    const last = this.steps.at(-1);
    if (last && at - last.at < SAMPLE_MS) return;
    // A rest is not played back in full, so a mouse that sets off again is not drawn late.
    const rest = last ? at - last.at - REST_MS : 0;
    if (rest > 0) for (const step of this.steps) step.at += rest;
    this.steps.push({ at, x, y });
    if (this.steps.length > MAX_STEPS) this.steps.shift();
  }

  /** The steps that lead to x, y, which starts the next trail. */
  take(at, x, y, scale = 1) {
    const steps = this.steps.map((step) => [Math.round(at - step.at), Math.round((step.x - x) / scale), Math.round((step.y - y) / scale)]).filter(([ms]) => ms > 0 && ms <= MAX_SPAN_MS);
    this.steps = [{ at, x, y }];
    return steps;
  }

  /** The mouse left: the next message starts where it comes back. */
  clear() {
    this.steps = [];
  }
}

/** Start playing: `shown` is where the mouse is drawn now, or null, and `end` where the message puts it. */
export function motionTo(trail, end, shown) {
  const [span, x, y] = trail[0] ?? [0, 0, 0];
  const off = shown && span ? [shown.x - end.x - x * end.scale, shown.y - end.y - y * end.scale] : [0, 0];
  return { trail, span, off };
}

/** How far from its end the mouse is drawn `left` ms before it gets there. */
export function offsetAt({ trail, span, off }, left, scale) {
  if (left <= 0) return { x: 0, y: 0 };
  const next = trail.findIndex(([ms]) => ms <= left);
  const from = trail[next < 0 ? trail.length - 1 : Math.max(next - 1, 0)];
  const to = next < 0 ? [0, 0, 0] : trail[next];
  const done = from[0] === to[0] ? 1 : (from[0] - left) / (from[0] - to[0]);
  const share = left / span;
  return {
    x: (from[1] + (to[1] - from[1]) * done) * scale + off[0] * share,
    y: (from[2] + (to[2] - from[2]) * done) * scale + off[1] * share,
  };
}
