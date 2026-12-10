/**
 * tracker.js — Hyperclay's first-party site analytics, shared by the `analytics` plugin
 * (?plugins=analytics) and the standalone dist/analytics.js the host injects.
 *
 * Nothing is sent until the visitor's first trusted pointerdown, keydown, touchstart or wheel, and
 * then only if GET /_/analytics-config says this page collects. No cookies, no storage (except the
 * visitor's own #clay-analytics-off choice), no text from the page. Skipped entirely for the owner
 * or an editor, automated browsers, Global Privacy Control, and European time zones when the owner
 * excludes them. Two beacons per ordinary pageview: the pageview at the first interaction, and one
 * leave beacon with scroll depth, engaged time, sections reached, Web Vitals and anything batched.
 * Goals go at once, so a click that leaves the page still counts.
 */
import { onCLS, onINP, onLCP } from "../../vendor/web-vitals.vendor.js";
import { browserTimezone, isBlockedTimezone } from "./regions.js";

const FIRST_TOUCH = ["pointerdown", "keydown", "touchstart", "wheel"];
// hyper/visitors/src/rules.js AUTOMATION_UA, unchanged.
const AUTOMATION_UA = /headless|(?<!cu)bot\b|crawl|spider|slurp|lighthouse|pagespeed|ptst|gtmetrix|pingdom|uptime|phantom|puppeteer|playwright|selenium|python-requests|curl\/|wget\//i;
const OFF_KEY = "clay-analytics-off";
const BATCH_MS = 10000;
const MAX_ERRORS = 5;
const RAGE_CLICKS = 3;
const RAGE_MS = 1000;
const RAGE_PX = 30;
const DEAD_MS = 1000;
const CLICKABLE = 'a, button, [role="button"], input[type="submit"], [data-clay-goal]';
const INSTANCE = "__clayAnalytics";
const KEPT_PARAMS = /^(utm_[a-z]+|ref)$/;

// hyper/visitors/src/rules.js cleanLocation, unchanged: a fragment and any non-UTM parameter
// (a token, an email) never reaches the URL we send, so it never reaches a server log either.
export function cleanLocation(href) {
  try {
    const url = new URL(href);
    for (const key of [...url.searchParams.keys()]) {
      if (!KEPT_PARAMS.test(key)) url.searchParams.delete(key);
    }
    url.hash = "";
    return url.toString();
  } catch {
    return "";
  }
}

function storage(win) {
  try { return win.localStorage; } catch { return null; }
}

// #clay-analytics-off keeps this browser out on this site until #clay-analytics-on.
export function optedOut(win = window) {
  const local = storage(win);
  try {
    if (win.location.hash === "#clay-analytics-off") local?.setItem(OFF_KEY, "1");
    if (win.location.hash === "#clay-analytics-on") local?.removeItem(OFF_KEY);
    return local?.getItem(OFF_KEY) === "1";
  } catch {
    return false;
  }
}

export function skipReason({ selfView, webdriver, userAgent, gpc, optedOut: off }) {
  if (selfView) return "self";
  if (webdriver || AUTOMATION_UA.test(userAgent || "")) return "automation";
  if (gpc) return "gpc";
  if (off) return "opted-out";
  return "";
}

const kebab = (key) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

// The goal a click or submit reached: the nearest [data-clay-goal] on the event's path, with its
// other data-clay-* values as props (data-clay-where="hero" becomes { where: "hero" }).
export function goalFrom(event) {
  let nodes = [];
  try { nodes = event.composedPath?.() ?? []; } catch { nodes = []; }
  if (!nodes.length && event.target) nodes = [event.target];
  for (const node of nodes) {
    const target = node?.closest?.("[data-clay-goal]");
    if (!target) continue;
    const props = {};
    for (const [key, value] of Object.entries(target.dataset)) {
      if (key === "clayGoal" || !key.startsWith("clay") || key.length === 4) continue;
      props[kebab(key.slice(4, 5).toLowerCase() + key.slice(5))] = value;
    }
    return { name: target.dataset.clayGoal, props };
  }
  return null;
}

// A structural selector for a rage or dead click: tag, id, up to two classes, and the goal
// attribute. Never the element's text.
export function selectorOf(element) {
  if (!element?.tagName) return "";
  let out = element.tagName.toLowerCase();
  if (element.id) out += `#${element.id}`;
  const classes = [...(element.classList ?? [])].slice(0, 2);
  if (classes.length) out += `.${classes.join(".")}`;
  if (element.hasAttribute?.("data-clay-goal")) out += "[data-clay-goal]";
  return out.slice(0, 64);
}

function pageviewId(win) {
  const bytes = new Uint8Array(8);
  win.crypto?.getRandomValues?.(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function defaultSend(win) {
  return (url, body) => {
    try {
      if (win.navigator.sendBeacon?.(url, body)) return;
    } catch {}
    win.fetch?.(url, { method: "POST", body, keepalive: true, credentials: "omit" }).catch(() => {});
  };
}

function defaultConfig(win) {
  return () => win.fetch("/_/analytics-config", {
    credentials: "omit", cache: "no-store", headers: { "Document-URL": cleanLocation(win.location.href) },
  }).then((res) => (res.ok ? res.json() : null)).catch(() => null);
}

function defaultVitals(report) {
  const forward = (metric) => report(metric.name, metric.value);
  try {
    onLCP(forward);
    onINP(forward);
    onCLS(forward);
  } catch {}
}

const INERT = Object.freeze({ track: () => false, active: () => false, reason: "" });

export function createTracker({
  win = window,
  doc = document,
  selfView = () => false,
  send = defaultSend(win),
  config = defaultConfig(win),
  vitals = defaultVitals,
  now = () => Date.now(),
  trusted = (event) => event.isTrusted === true,
} = {}) {
  const reason = skipReason({
    selfView: selfView(),
    webdriver: win.navigator.webdriver === true,
    userAgent: win.navigator.userAgent,
    gpc: win.navigator.globalPrivacyControl === true,
    optedOut: optedOut(win),
  });
  if (reason) return { ...INERT, reason };

  const pv = pageviewId(win);
  const tz = browserTimezone();
  let state = "waiting";
  let queued = [];
  let timer = null;
  let left = false;
  let lastSentScroll = -1;
  let lastSentEngaged = -1;
  let visibleSince = doc.visibilityState === "visible" ? now() : null;
  let engaged = 0;
  let scrollMax = 0;
  let scrolled = false;
  let errors = 0;
  const sections = new Set();
  const sentSections = new Set();
  const finalVitals = new Map();
  const seenErrors = new Set();
  const clicks = [];
  const cleanups = [];
  let lastRage = -Infinity;

  const listen = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    cleanups.push(() => target.removeEventListener(type, handler, options));
  };

  const post = (events) => {
    if (!events.length) return;
    send(`/_/collect?document-url=${encodeURIComponent(cleanLocation(win.location.href))}`, JSON.stringify({ tz, pv, events }));
  };

  const currentEngaged = () => Math.round(engaged + (visibleSince !== null ? now() - visibleSince : 0));
  const currentScroll = () => Math.round(scrollMax * 100) / 100;

  const pushUnsentSections = () => {
    for (const name of sections) {
      if (!sentSections.has(name)) {
        sentSections.add(name);
        queued.push({ t: "section", name });
      }
    }
  };

  const flush = () => {
    if (timer) { win.clearTimeout(timer); timer = null; }
    if (state !== "active") return;
    const events = queued;
    queued = [];
    post(events);
  };

  const later = (event) => {
    if (state === "off") return;
    queued.push(event);
    if (state === "active" && !timer) timer = win.setTimeout(flush, BATCH_MS);
  };

  const now_ = (event) => {
    if (state === "off") return;
    // A goal flushes what a funnel needs first: the sections reached and the scroll/engaged
    // snapshot go before the goal, so the server sees pageview, scroll, section, goal in order.
    if (event.t === "goal") {
      if (scrolled && scrollMax > 0) {
        const scroll = currentScroll();
        const eng = currentEngaged();
        queued.push({ t: "leave", scroll, engaged: eng });
        lastSentScroll = scroll;
        lastSentEngaged = eng;
      }
      pushUnsentSections();
    }
    queued.push(event);
    if (state === "active") flush();
  };

  const stop = () => {
    state = "off";
    queued = [];
    for (const cleanup of cleanups.splice(0)) cleanup();
  };

  const leave = () => {
    if (state !== "active") return;
    if (visibleSince !== null) { engaged += now() - visibleSince; visibleSince = null; }
    const scroll = currentScroll();
    const eng = Math.round(engaged);
    if (!left || scroll > lastSentScroll || eng > lastSentEngaged) {
      queued.push({ t: "leave", scroll, engaged: eng });
    }
    left = true;
    lastSentScroll = scroll;
    lastSentEngaged = eng;
    pushUnsentSections();
    for (const [name, value] of finalVitals) queued.push({ t: "vital", name, value });
    finalVitals.clear();
    flush();
  };

  const begin = async () => {
    if (state !== "waiting") return;
    state = "checking";
    const answer = await config();
    if (state !== "checking") return;
    if (!answer?.ok || !answer.active || (answer.excludeEu && isBlockedTimezone(tz))) return stop();
    state = "active";
    queued.unshift({ t: "pageview", ref: doc.referrer || "" });
    flush();
  };

  const firstTouch = (event) => {
    if (!trusted(event)) return;
    for (const type of FIRST_TOUCH) win.removeEventListener(type, firstTouch, true);
    void begin();
  };
  for (const type of FIRST_TOUCH) listen(win, type, firstTouch, { capture: true, passive: true });

  listen(doc, "click", (event) => {
    if (!trusted(event)) return;
    const goal = goalFrom(event);
    if (goal?.name) now_({ t: "goal", name: goal.name, props: goal.props });
    const at = now();
    clicks.push({ at, x: event.clientX, y: event.clientY });
    while (clicks.length && at - clicks[0].at > RAGE_MS) clicks.shift();
    const near = clicks.filter((c) => Math.abs(c.x - event.clientX) <= RAGE_PX && Math.abs(c.y - event.clientY) <= RAGE_PX);
    if (near.length >= RAGE_CLICKS) {
      clicks.length = 0;
      lastRage = at;
      later({ t: "rage", selector: selectorOf(event.target) });
      return;
    }
    const target = event.target?.closest?.(CLICKABLE);
    const inert = target && !(target.matches("a[href]") && !/^(#|javascript:)/i.test(target.getAttribute("href") || ""));
    if (!inert) return;
    let changed = false;
    const watcher = typeof win.MutationObserver === "function" ? new win.MutationObserver(() => { changed = true; }) : null;
    watcher?.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
    const onSelect = () => { changed = true; };
    doc.addEventListener("selectionchange", onSelect);
    const startUrl = win.location.href;
    win.setTimeout(() => {
      watcher?.disconnect();
      doc.removeEventListener("selectionchange", onSelect);
      if (!changed && lastRage < at && win.location.href === startUrl && state !== "off" && doc.visibilityState === "visible") later({ t: "dead", selector: selectorOf(target) });
    }, DEAD_MS);
  }, true);

  listen(doc, "submit", (event) => {
    if (!trusted(event)) return;
    const goal = goalFrom(event);
    if (goal?.name) now_({ t: "goal", name: goal.name, props: goal.props });
  }, true);

  listen(doc, "clay:comment-posted", () => now_({ t: "goal", name: "comment-submitted", props: {} }));
  listen(doc, "clay:newsletter-subscribed", () => now_({ t: "goal", name: "newsletter-signup-submitted", props: {} }));

  const onError = (message, source, line) => {
    const cleanMsg = String(message || "").replace(/"[^"]*"|'[^']*'/g, '"\u2026"').slice(0, 200);
    const key = `${cleanMsg}|${source}|${line}`;
    if (!cleanMsg || errors >= MAX_ERRORS || seenErrors.has(key)) return;
    seenErrors.add(key);
    errors += 1;
    later({ t: "error", message: cleanMsg, source: source || "", line: line || 0 });
  };
  listen(win, "error", (event) => onError(event.message, event.filename, event.lineno));
  listen(win, "unhandledrejection", (event) => onError(event.reason?.message ?? String(event.reason ?? ""), "", 0));

  const measure = () => {
    const root = doc.documentElement;
    const height = Math.max(root.scrollHeight, 1);
    scrollMax = Math.max(scrollMax, Math.min(1, ((win.scrollY || 0) + (win.innerHeight || 0)) / height));
  };
  listen(win, "scroll", () => { scrolled = true; measure(); }, { passive: true });

  listen(doc, "visibilitychange", () => {
    if (doc.visibilityState === "visible") { visibleSince = now(); return; }
    leave();
  });
  listen(win, "pagehide", leave);

  const watchSections = () => {
    if (typeof win.IntersectionObserver !== "function") return;
    const observer = new win.IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        const name = el.getAttribute("data-clay-section") || el.id;
        if (name) sections.add(name);
        observer.unobserve(el);
      }
    }, { rootMargin: "-50% 0px -50% 0px" });
    for (const el of doc.querySelectorAll("[data-clay-section], [data-clay-sections] > section[id]")) observer.observe(el);
    cleanups.push(() => observer.disconnect());
  };
  if (doc.readyState === "loading") listen(doc, "DOMContentLoaded", () => { measure(); watchSections(); });
  else { measure(); watchSections(); }

  vitals((name, value) => {
    if (state === "off") return;
    if (left) {
      if (state === "active") post([{ t: "vital", name, value }]);
      return;
    }
    finalVitals.set(name, value);
  });

  return {
    reason: "",
    active: () => state === "active",
    // clay.analytics.track(name, props): a custom goal. False when this page never sends anything.
    track(name, props = {}) {
      if (state === "off" || typeof name !== "string" || !name) return false;
      now_({ t: "goal", name, props: props && typeof props === "object" ? props : {} });
      return true;
    },
  };
}

// One tracker per page, whichever tag starts it first: the plugin and the injected standalone
// script share it, so a page loading both counts every visit once.
export function startAnalytics(options) {
  const win = options?.win ?? window;
  if (win[INSTANCE]) return win[INSTANCE];
  const instance = createTracker(options);
  try {
    Object.defineProperty(win, INSTANCE, { value: instance, configurable: true });
  } catch {}
  return instance;
}
