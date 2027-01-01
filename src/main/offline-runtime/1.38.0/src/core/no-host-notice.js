import { hostMeta, hostMetaOutcome } from "./host-meta.js";
import { set, make } from "../lib/hostile-css.js";
import { documentName, downloadHtml } from "./download.js";
import { NEW_ENDING } from "../lib/page-name.js";

// An HTML file opened from disk (file://) has no host. The demo plugin keeps its edits in this
// browser, and once the person has used the page for a while this card slides in to offer
// Hyperclay Desktop, which saves every change into the file itself. The loader imports this only on a
// file: page, so a reader of a site never loads it.
const CONSOLE_LINE = "clayjs: file:// has no host, so changes to this HTML file are kept in this browser; Hyperclay Desktop saves them into the file.";
export const COPY = {
  title: "Stored in browser only, not in the file",
  body: "Install Hyperclay Desktop and every change saves into the file permanently. You can email, sync, or publish the file and other people see your changes to it.",
  primary: "Get Hyperclay Desktop",
  close: "Hide for 3 days",
  never: "Don't show again",
  footerFree: "Free for Mac, Windows, and Linux",
  footerSource: "Source code on GitHub",
  nextTitle: "Next: download your .hyperclay copy",
  nextChanged: "Install Hyperclay Desktop, then download a .hyperclay copy with your changes baked in.",
  nextUnchanged: "Install Hyperclay Desktop, then download a .hyperclay copy so every change saves into it.",
  nextButtonChanged: "Download with changes",
  nextButtonUnchanged: "Download as .hyperclay",
  after: "Double click the file in your Downloads folder to open it in Hyperclay Desktop.",
  afterPage: "A new file in your Downloads folder has your changes. Double click the file to open it.",
  earlier: "This file changed on disk, so your earlier browser edits were set aside.",
  earlierButton: "Download earlier edits",
};
const GET_URL = "https://htmlclay.com/";
const SOURCE_URL = "https://github.com/hyperspacesystems/htmlclay";
// "A few clicks, a few keystrokes across different elements" before the card comes in.
export const MIN_TARGETS = 3;
export const MIN_ACTIONS = 8;
export const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
export const STATE_KEY = "clay:offer";
const SLIDE_MS = 180;
const FOOT_TEXT = ["color:inherit", "opacity:0.72", "font:400 11.5px/1.5 system-ui, -apple-system, \"Segoe UI\", sans-serif", "letter-spacing:0"];
const EXTERNAL = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true" focusable="false"><path d="M7 17 17 7M9 7h8v8"/></svg>';
const DOWNLOAD = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true" focusable="false"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
const PICK = "[data-id],[editable],[clay-editable],[persist],[contenteditable],input,textarea,select,button,a,label,li,td";
const EDITABLE = '[autosave],[persist],[editable],[contenteditable]:not([contenteditable="false"]),script[data-rules-name],[data-blockeditor],[sheet-workbook],html[opens-in="edit"]';

let root = null;
let ui = null;
let checked = null;
// While the Block editor's save chip says where the page is kept, with its Download copy,
// the chip owns that corner: two notices there would cover each other's buttons.
let chipOwnsCorner = false;
document.addEventListener("clay:blockeditor-save-state", (event) => {
  chipOwnsCorner = event.detail?.state === "browser" || event.detail?.state === "unavailable";
  if (chipOwnsCorner && root) {
    root.remove();
    root = null;
  }
});

// A page marked view-only says it is not for editing, so it gets nothing to say about saving.
export function hasEditableParts(doc = document) {
  if (doc.documentElement.hasAttribute("viewonly")) return false;
  if (doc.querySelector(EDITABLE)) return true;
  for (const el of doc.querySelectorAll("*")) {
    for (const attr of el.attributes) if (attr.name.startsWith("editmode:")) return true;
  }
  return false;
}

function readState() {
  try { return JSON.parse(localStorage.getItem(STATE_KEY)) || {}; } catch { return {}; }
}

function writeState(state) {
  try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {}
}

// Closed for a while (it comes back after SNOOZE_MS) or turned off for good with "Don't show again".
export function offerHeld(now = Date.now()) {
  const state = readState();
  return state.never === true || (typeof state.until === "number" && state.until > now);
}

function hide(state) {
  writeState(state);
  if (!root) return;
  const gone = root;
  root = null;
  set(gone, "opacity", "0");
  set(gone, "translate", "0 10px");
  setTimeout(() => gone.remove(), reducedMotion() ? 0 : SLIDE_MS);
}

const snooze = () => hide({ until: Date.now() + SNOOZE_MS });
const never = () => hide({ never: true });
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

function box(tag, rules, theme) {
  return ui.bevelBox(tag, rules, { theme });
}

const hasEdits = () => window.clay?.demo?.hasEdits?.() === true;

function pageHtml() {
  let html = null;
  try { html = window.clay?.getHTML?.({ purpose: "export" }); } catch {}
  return typeof html === "string" ? html : "<!DOCTYPE html>\n" + document.documentElement.outerHTML;
}

function withIcon(button, svg) {
  const icon = make("span", ["display:inline-flex", "align-items:center", "flex:0 0 auto", "opacity:0.8", "cursor:inherit"]);
  icon.innerHTML = svg;
  icon.setAttribute("aria-hidden", "true");
  button.append(icon);
  return button;
}

function build({ earlier }) {
  const theme = ui.resolveTheme();
  root = ui.bevelSurface("aside", [
    "position:fixed", "right:max(16px, env(safe-area-inset-right, 0px))",
    "bottom:max(16px, env(safe-area-inset-bottom, 0px))", "z-index:2147483001",
    "display:grid", "width:372px", "max-width:calc(100vw - 24px)", "padding:0",
    "text-align:left", "color-scheme:" + ui.pageScheme(), "border-radius:0",
    "transition:opacity " + SLIDE_MS + "ms cubic-bezier(0.22, 1, 0.36, 1), translate " + SLIDE_MS + "ms cubic-bezier(0.22, 1, 0.36, 1)",
    reducedMotion() ? "translate:0 0" : "translate:0 10px", reducedMotion() ? "opacity:1" : "opacity:0",
  ], { theme, parts: ["offer.root", "notice.panel"] });
  root.setAttribute("clay", ui.RUNTIME_ONLY);
  root.setAttribute("data-clay-offer", "");
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", COPY.title);
  root.setAttribute("aria-live", "polite");

  const main = box("div", ["color:inherit", "display:grid", "gap:4px", "padding:13px 12px 14px 16px"], theme);
  const head = box("div", ["color:inherit", "display:flex", "align-items:flex-start", "justify-content:space-between", "gap:8px"], theme);
  const title = ui.bevelText("p", ["margin:0", "padding-top:2px", "font-weight:600", "font-size:14px", "line-height:1.3"], COPY.title, { theme, parts: ["offer.title"] });
  const text = ui.bevelText("p", ["margin:0", "padding-right:4px", "font-size:13px", "line-height:1.46", "opacity:0.86"], earlier ? COPY.earlier : COPY.body, { theme, parts: ["offer.text"] });
  const actions = box("div", ["color:inherit", "display:flex", "flex-wrap:wrap", "align-items:center", "gap:8px", "margin-top:10px", "padding-right:4px"], theme);

  const close = ui.bevelIconButton(ui.GLYPHS.toastClose, { label: COPY.close, theme, onClick: snooze });
  if (window.matchMedia?.("(max-width: 760px), (pointer: coarse)").matches) close.pin({ width: "44px" });
  const tools = box("div", ["display:inline-flex", "align-items:center", "flex:0 0 auto", "margin-right:-4px"], theme);
  tools.append(close);
  head.append(title, tools);

  const primary = withIcon(ui.bevelButton(COPY.primary, { variant: "primary", theme, onClick: () => {
    window.open(GET_URL, "_blank", "noopener");
    if (!earlier) next();
  } }), EXTERNAL);
  actions.append(primary);
  if (earlier) actions.append(withIcon(ui.bevelButton(COPY.earlierButton, { theme, onClick: () => window.clay?.demo?.downloadEarlier?.() }), DOWNLOAD));
  let off = null;
  if (!earlier) {
    // A plain .html file: nobody has said yet that they have Hyperclay Desktop, and a computer without it opens no .hyperclay file.
    actions.append(download(COPY.nextButtonChanged, documentName() + ".html", COPY.afterPage));
    off = ui.bevelButton(COPY.never, { theme, onClick: never });
    actions.append(off);
  }
  main.append(head, text, actions);

  function download(label, name, after, variant) {
    return withIcon(ui.bevelButton(label, { variant, theme, onClick: async () => {
      if (await downloadHtml({ html: pageHtml(), name })) text.textContent = after;
    } }), DOWNLOAD);
  }

  function next() {
    const changed = hasEdits();
    title.textContent = COPY.nextTitle;
    text.textContent = changed ? COPY.nextChanged : COPY.nextUnchanged;
    const save = download(changed ? COPY.nextButtonChanged : COPY.nextButtonUnchanged, documentName() + NEW_ENDING, COPY.after, "primary");
    actions.replaceChildren(save);
    save.focus({ preventScroll: true });
  }

  const foot = box("div", [
    "color:inherit", "display:flex", "flex-wrap:wrap", "align-items:center", "justify-content:space-between", "gap:2px 12px",
    "padding:6px 12px 7px 16px", "font-size:11px", "line-height:1.5",
    "border-top:1px solid color-mix(in srgb, currentColor 14%, transparent)",
    "background:color-mix(in srgb, currentColor 5%, transparent)",
  ], theme);
  const free = make("span", FOOT_TEXT);
  free.textContent = COPY.footerFree;
  const source = make("a", [...FOOT_TEXT, "text-decoration:underline", "text-underline-offset:2px"]);
  source.href = SOURCE_URL;
  source.target = "_blank";
  source.rel = "noopener";
  source.textContent = COPY.footerSource;
  foot.append(free, source);
  root.append(main, foot);

  document.body.appendChild(root);
  if (ui.themed(theme)) set(root, "color-scheme", theme.scheme === "light dark" ? "light" : theme.scheme);
  else ui.paintLook(root, { background: ui.TOKENS.surface });
  // The close button centers on the title's first line, whatever font and size the page gave
  // the title, so it lines up with a one-line title and with a wrapped one.
  const titleStyle = getComputedStyle(title);
  set(tools, "height", titleStyle.lineHeight);
  set(tools, "margin-top", titleStyle.paddingTop);
  // "Don't show again" sits a little apart from the card on any page: a touch of the card's own
  // text color mixed into its background shades it on a light card and lifts it on a dark one.
  const card = getComputedStyle(root);
  if (off) off.pin({ background: "color-mix(in srgb, " + card.backgroundColor + ", " + card.color + " 8%)" });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!root) return;
    set(root, "opacity", "1");
    set(root, "translate", "0 0");
  }));
}

async function loadUi() {
  const [controls, bevel, themeConfig, parts] = await Promise.all([
    import("../ui/bevel-controls.js"), import("../ui/bevel.js"), import("../ui/theme.js"), import("../ui/theme-parts.js"),
  ]);
  ui = { ...controls, ...parts, TOKENS: bevel.TOKENS, GLYPHS: bevel.GLYPHS, resolveTheme: themeConfig.resolveTheme };
}

// Counts clicks and keystrokes, and on how many different parts of the page, until the person
// has clearly used it; then it calls show once.
export function watchUse(show, doc = document) {
  const seen = new Set();
  let actions = 0;
  const note = (event) => {
    const target = event.target;
    if (!(target instanceof Element) || target.closest("[data-clay-offer]")) return;
    seen.add(target.closest(PICK) || target);
    actions += 1;
    if (seen.size >= MIN_TARGETS && actions >= MIN_ACTIONS) {
      stop();
      show();
    }
  };
  const stop = () => {
    doc.removeEventListener("pointerdown", note, true);
    doc.removeEventListener("keydown", note, true);
  };
  doc.addEventListener("pointerdown", note, true);
  doc.addEventListener("keydown", note, true);
  return stop;
}

// Asks the host once (hostMeta() is shared with the rest of the page) and, when no host
// answered, prints one console line and, where show is true, waits to offer Hyperclay Desktop. A load
// that moved older browser edits aside offers them at once, held or not: they are the
// person's work.
export function check({ show }) {
  checked ??= (async () => {
    const meta = await hostMeta();
    if (hostMetaOutcome(meta) !== "none") return false;
    console.info(CONSOLE_LINE);
    if (!show) return true;
    const earlier = window.clay?.demo?.movedAside?.() === true;
    if (earlier) {
      await loadUi();
      build({ earlier: true });
      return true;
    }
    if (offerHeld()) return true;
    // Held again by the time it would show (closed in another tab): it stays away.
    watchUse(() => loadUi().then(() => { if (!root && !chipOwnsCorner && !offerHeld()) build({ earlier: false }); }));
    return true;
  })();
  return checked;
}
