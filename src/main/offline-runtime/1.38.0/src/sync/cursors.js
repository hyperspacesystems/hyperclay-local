/**
 * cursors.js — this tab's mouse, sent, and everybody else's, drawn.
 *
 * Sent: a place on the page a few times a second (page-point.js) with the way there
 * (pointer-motion.js), only while somebody else is named on the page, only for a mouse or a pen.
 * Drawn: runtime only, in the person's color, with the name the roster gave. A person the
 * roster does not name is never drawn, whatever arrives.
 * Hidden: each reader can hide everybody's cursors for themselves, from the faces in the corner or
 * from the page menu. This browser remembers it, and nobody else is told.
 */
import { make, set, style } from '../lib/hostile-css.js';
import { personColor } from '../lib/person-face.js';
import { RUNTIME_ONLY } from '../ui/bevel-controls.js';
import { createMenu } from '../ui/bevel-menu.js';
import { FONT_SANS, TOKENS } from '../ui/bevel.js';
import { elementAt } from './editing-path.js';
import { NO_CURSORS, elementOf, isIn, placeIn, pointAt, shows } from './page-point.js';
import { Trail, motionTo, offsetAt } from './pointer-motion.js';
import { presence } from './presence-store.js';
import { presence as corner } from './presence.js';

const FACE = '#FFFCF6';
const RESET = ['all:initial', 'color-scheme:inherit', 'direction:ltr', 'unicode-bidi:isolate'];
const EACH_MS = 50;
const LEAST_MS = 250;
const MOST_MS = 1000;
const MOVING_MS = 2000;
const DIM_MS = 10_000;
const GONE_MS = 30_000;
const LOOK_MS = 100;
const STUCK_MS = 3000;
const ITEM = 'clay.cursors';
const HIDDEN_KEY = 'clay:cursors-hidden';
const BUTTON = { role: 'button', tabindex: '0', 'aria-haspopup': 'menu', 'aria-label': "Who's here" };
const REPAINT = ['input', 'click', 'keyup', 'clay:sync-applied'];
const TAG_LEFT = 13;
const TAG_TOP = 14;
const SHADE = 'rgba(40, 34, 22, .32)';
const ARROW = 'M5 5l15.5 6.3-6.7 2.7-2.5 6.8z';
const SVG = 'http://www.w3.org/2000/svg';

const now = () => performance.now();
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const remembered = () => {
  try { return localStorage.getItem(HIDDEN_KEY) === '1'; } catch { return false; }
};
const remember = (hidden) => {
  try { hidden ? localStorage.setItem(HIDDEN_KEY, '1') : localStorage.removeItem(HIDDEN_KEY); } catch {}
};
const mark = (el) => {
  el.setAttribute('clay', RUNTIME_ONLY);
  return el;
};

class Sender {
  constructor(movers) {
    this.movers = movers;
    this.trail = new Trail();
    this.at = null;
    this.sentAt = -Infinity;
    this.timer = 0;
    this.busy = false;
    this.moved = false;
    this.out = false;
    this.on = false;
    this.see = (event) => {
      if (event.pointerType === 'touch') return;
      // A part that keeps its mouse to itself keeps the way through it too, so nothing is noted there.
      if (event.target.closest?.(NO_CURSORS)) {
        this.leave();
        return;
      }
      this.at = { x: event.clientX, y: event.clientY };
      this.move();
    };
    this.move = () => {
      if (!this.at) return;
      this.trail.add(now(), this.at.x + window.scrollX, this.at.y + window.scrollY);
      this.moved = true;
      this.wait();
    };
    this.leave = () => {
      clearTimeout(this.timer);
      this.timer = 0;
      this.at = null;
      this.trail.clear();
      if (this.out) presence.sendPointer(null);
      this.out = false;
    };
    this.hide = () => {
      if (document.visibilityState === 'hidden') this.leave();
    };
  }

  follow(on) {
    if (on === this.on) return;
    this.on = on;
    const method = on ? 'addEventListener' : 'removeEventListener';
    document[method]('pointermove', this.see, { capture: true, passive: true });
    document[method]('dragover', this.see, { capture: true, passive: true });
    window[method]('scroll', this.move, { capture: true, passive: true });
    document.documentElement[method]('pointerleave', this.leave);
    document[method]('visibilitychange', this.hide);
    if (!on) this.leave();
  }

  every() {
    return Math.min(MOST_MS, Math.max(LEAST_MS, EACH_MS * (this.movers() + 1)));
  }

  wait() {
    if (this.timer || this.busy) return;
    this.timer = setTimeout(() => this.send(), Math.max(0, this.sentAt + this.every() - now()));
  }

  async send() {
    this.timer = 0;
    this.moved = false;
    const point = this.at && pointAt(this.at.x, this.at.y);
    if (!point) {
      this.leave();
      return;
    }
    const time = now();
    const { scale, ...pointer } = point;
    const trail = this.trail.take(time, this.at.x + window.scrollX, this.at.y + window.scrollY, scale);
    if (trail.length) pointer.trail = trail;
    const sent = presence.sendPointer(pointer);
    if (!sent) return;
    this.out = true;
    this.sentAt = time;
    this.busy = true;
    // A request that never answers must not keep this mouse still for everybody else.
    await Promise.race([sent, new Promise((done) => setTimeout(done, STUCK_MS))]);
    this.busy = false;
    if (this.moved) this.wait();
  }
}

class Cursors {
  constructor() {
    this.people = new Map();
    this.drawn = new Map();
    this.root = null;
    this.frame = 0;
    this.hidden = remembered();
    this.menu = null;
    this.offered = false;
    this.quiet = false;
    this.all = false;
    this.sender = new Sender(() => [...this.drawn.values()].filter((cursor) => now() - cursor.start < MOVING_MS).length);
    // Something on the page changed, so every cursor is looked at again.
    this.schedule = () => {
      if (!this.drawn.size) return;
      this.all = true;
      this.next();
    };
  }

  next() {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.paint();
    });
  }

  roster({ people }) {
    this.people = new Map(people.filter((person) => !person.you).map((person) => [person.id, person]));
    for (const [id, cursor] of this.drawn) {
      if (!this.people.has(id)) this.drop(id);
      else this.label(cursor, this.people.get(id).name);
    }
    this.follow();
    this.offer(this.people.size > 0);
    this.schedule();
  }

  // Only a tab with a session may send, so a reader's mouse is never looked at.
  follow() {
    this.sender.follow(!this.quiet && this.people.size > 0 && Boolean(presence.session?.token));
  }

  // Leaving edit mode takes the session away, so the mouse goes first, while it can still say so.
  hush(quiet) {
    this.quiet = quiet;
    this.follow();
  }

  // The switch stands where the faces are: the squares in the corner open it, and the page menu,
  // which draws the faces itself, lists it below them.
  offer(on) {
    const said = on ? this.said() : null;
    if (said === this.offered) return;
    this.offered = said;
    this.menu?.close();
    corner.dress = on ? (squares) => this.dress(squares, true) : null;
    if (corner.stack) this.dress(corner.stack, on);
    const menu = window.clay?.menu;
    if (on) menu?.addItem({ id: ITEM, label: said, run: () => this.toggle() });
    else menu?.removeItem(ITEM);
  }

  said() {
    return this.hidden ? 'Show cursors' : 'Hide cursors';
  }

  dress(squares, on) {
    for (const [name, value] of Object.entries(BUTTON)) {
      if (on) squares.setAttribute(name, value);
      else squares.removeAttribute(name);
    }
    for (const square of squares.children) set(square, 'cursor', on ? 'pointer' : 'default');
    squares.onclick = on ? () => this.open(squares) : null;
    squares.onkeydown = on
      ? (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        this.open(squares);
      }
      : null;
    squares.onfocus = on ? () => set(squares, 'outline', squares.matches(':focus-visible') ? `2px solid ${TOKENS.ink}` : 'none') : null;
    squares.onblur = () => set(squares, 'outline', 'none');
  }

  open(squares) {
    corner.hideTip();
    const wasOpen = this.menu?.isOpen;
    this.menu?.close();
    if (wasOpen) return;
    this.menu = createMenu({ container: document.body, getReturnFocus: () => corner.stack });
    this.menu.open({ anchor: squares, label: "Who's here", items: [{ id: ITEM, label: this.said(), onSelect: () => this.toggle() }] });
  }

  toggle() {
    this.hidden = !this.hidden;
    remember(this.hidden);
    if (this.root) set(this.root, 'display', this.hidden ? 'none' : 'block');
    this.mount();
    // A name that came while it was hidden has no size yet.
    if (!this.hidden) for (const cursor of this.drawn.values()) this.measure(cursor);
    this.offer(this.people.size > 0);
    this.schedule();
  }

  hear({ people }) {
    for (const { id, pointer } of Array.isArray(people) ? people : []) {
      if (!this.people.has(id)) continue;
      if (pointer) this.point(id, pointer);
      else this.drop(id);
    }
  }

  clear() {
    for (const id of this.drawn.keys()) this.drop(id);
  }

  point(id, pointer) {
    const element = elementOf(pointer.on);
    const cursor = this.drawn.get(id) ?? this.build(id);
    clearTimeout(cursor.timer);
    if (calm() && now() - cursor.start < MOST_MS) {
      cursor.timer = setTimeout(() => this.point(id, pointer), cursor.start + MOST_MS - now());
      return;
    }
    const shown = cursor.element && cursor.visible ? this.placeOf(cursor) : null;
    const end = element && placeIn(element, pointer.x, pointer.y);
    Object.assign(cursor, { element, pointer, start: now(), looked: -Infinity, landed: false, motion: motionTo((!calm() && end && pointer.trail) || [], end ?? { scale: 1 }, shown) });
    cursor.timer = setTimeout(() => {
      set(cursor.el, 'opacity', '.35');
      cursor.timer = setTimeout(() => this.drop(id), GONE_MS - DIM_MS);
    }, DIM_MS);
    set(cursor.el, 'opacity', '1');
    if (this.root.lastChild !== cursor.el) this.root.append(cursor.el);
    this.schedule();
  }

  // Where it ends, and where it is drawn on the way there.
  placeOf(cursor) {
    const end = placeIn(cursor.element, cursor.pointer.x, cursor.pointer.y);
    const off = offsetAt(cursor.motion, cursor.motion.span - (now() - cursor.start), end.scale);
    return { end, x: end.x + off.x, y: end.y + off.y };
  }

  // While somebody edits a block, its outline carries their name, so the mouse over it need not.
  named(id, { element, pointer }) {
    if (!isIn(pointer)) return false;
    const { editing } = this.people.get(id) ?? {};
    const block = typeof editing === 'string' ? elementAt(editing) : null;
    return Boolean(block?.contains(element));
  }

  // A page script or a live edit can take the layer away.
  mount() {
    if (this.root && !this.root.isConnected) document.body?.append(this.root);
  }

  // Looking up an element and what lies over it costs more than moving an arrow, so while somebody
  // moves it is done ten times a second, and for a mouse at rest when it lands or the page changed.
  paint() {
    if (!this.root || this.hidden) return;
    this.mount();
    const { all } = this;
    this.all = false;
    let moving = false;
    for (const [id, cursor] of this.drawn) {
      const going = now() - cursor.start < cursor.motion.span;
      moving ||= going;
      const look = (!going && (all || !cursor.landed)) || now() - cursor.looked > LOOK_MS;
      cursor.landed = !going;
      if (look && !cursor.element?.isConnected) cursor.element = elementOf(cursor.pointer.on);
      const place = cursor.element?.isConnected ? this.placeOf(cursor) : null;
      if (look) {
        cursor.visible = Boolean(place) && shows(cursor.element, cursor.pointer, place.end);
        cursor.named = cursor.visible && this.named(id, cursor);
        cursor.looked = now();
      }
      cursor.visible &&= Boolean(place);
      set(cursor.el, 'visibility', cursor.visible ? 'visible' : 'hidden');
      if (!cursor.visible) continue;
      set(cursor.el, 'transform', `translate(${place.x}px, ${place.y}px)`);
      set(cursor.tag, 'visibility', cursor.named ? 'hidden' : 'inherit');
      set(cursor.tag, 'left', place.x + TAG_LEFT + cursor.width > window.innerWidth ? `${-cursor.width}px` : `${TAG_LEFT}px`);
      set(cursor.tag, 'top', place.y + TAG_TOP + cursor.height > window.innerHeight ? `${-cursor.height}px` : `${TAG_TOP}px`);
    }
    if (moving) this.next();
  }

  build(id) {
    if (!this.root) {
      this.root = mark(make('div', [...RESET, 'position:fixed', 'top:0', 'left:0', 'width:0', 'height:0', 'overflow:visible', 'z-index:2147482998', 'pointer-events:none', `display:${this.hidden ? 'none' : 'block'}`]));
      this.root.setAttribute('aria-hidden', 'true');
      this.root.setAttribute('data-clay-cursors', '');
      window.addEventListener('scroll', this.schedule, { capture: true, passive: true });
      window.addEventListener('resize', this.schedule, { passive: true });
      for (const type of REPAINT) document.addEventListener(type, this.schedule);
    }
    this.mount();
    const color = personColor(id);
    const el = mark(make('div', [...RESET, 'position:absolute', 'top:0', 'left:0', 'pointer-events:none', 'visibility:hidden', `transition:opacity ${calm() ? 0 : 200}ms`]));
    // Sized and colored in the style, never by attribute: a page that sizes every svg would win over those.
    const arrow = document.createElementNS(SVG, 'svg');
    arrow.setAttribute('viewBox', '0 0 26 26');
    style(arrow, ['all:initial', 'position:absolute', 'left:-3px', 'top:-3px', 'width:22px', 'height:22px', 'overflow:visible', 'pointer-events:none', 'visibility:inherit', `filter:drop-shadow(1px 2px 1.5px ${SHADE})`]);
    for (const [fill, stroke, width] of [['none', FACE, 7.5], [color, color, 4]]) {
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', ARROW);
      style(path, [`fill:${fill}`, `stroke:${stroke}`, `stroke-width:${width}`, 'stroke-linejoin:round', 'opacity:1', 'transform:none', 'pointer-events:none', 'visibility:inherit']);
      arrow.append(path);
    }
    const tag = mark(make('span', [
      ...RESET, 'position:absolute', 'pointer-events:none', 'visibility:inherit', 'box-sizing:border-box', 'padding:1px 7px 2px', 'border-radius:4px 10px 10px', 'white-space:nowrap', 'max-width:160px', 'overflow:hidden', 'text-overflow:ellipsis',
      `font:600 12px/16px ${FONT_SANS}`, `background-color:${color}`, `color:${FACE}`, `box-shadow:0 0 0 1.5px ${FACE}, 1px 3px 3px 1px ${SHADE}`,
    ]));
    el.append(arrow, tag);
    this.root.append(el);
    const cursor = { el, tag, element: null, start: -Infinity, timer: 0, visible: false };
    this.label(cursor, this.people.get(id).name);
    this.drawn.set(id, cursor);
    return cursor;
  }

  label(cursor, name) {
    if (cursor.tag.textContent === name) return;
    cursor.tag.textContent = name;
    this.measure(cursor);
  }

  measure(cursor) {
    cursor.width = cursor.tag.offsetWidth;
    cursor.height = cursor.tag.offsetHeight;
  }

  drop(id) {
    const cursor = this.drawn.get(id);
    if (!cursor) return;
    clearTimeout(cursor.timer);
    this.drawn.delete(id);
    set(cursor.el, 'opacity', '0');
    setTimeout(() => cursor.el.remove(), 200);
  }
}

export const cursors = new Cursors();

document.addEventListener('clay:presence-quiesce', () => cursors.hush(true));
document.addEventListener('clay:presence-resume', () => cursors.hush(false));

// The page menu may be drawn after the first person came.
document.addEventListener('clay:menu-ready', () => {
  cursors.offered = false;
  cursors.offer(cursors.people.size > 0);
});
