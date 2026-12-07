// The Share image part of the SEO sheet (design B, approved by David on 2026-12-04, phone layout on
// 2026-12-05): the Template / Upload image / None switch over the link preview, the live card, the
// design arrows, the card photo, the typed headline and the card's HTML and CSS. It changes nothing
// in the file until the sheet's Done calls write(document).
import { S } from "./share-image-strings.js";
import {
  DESIGNS,
  handSetPointers,
  hasPhotoSlot,
  headlineOf,
  isEdited,
  joinDraft,
  managedPointers,
  photoOf,
  readCard,
  removeAll,
  sameDraft,
  setCardDisabled,
  setHeadline,
  setPhoto,
  splitDraft,
  starterDraft,
  writeCard,
} from "./share-image-edits.js";
import { createSharePreview } from "./share-image-preview.js";
import { shareExtensions, uploadPhoto, watchStatus } from "./share-image-host.js";
import { findCardTemplate, handSetImage, pageImage } from "../../share-image/resolve.js";
import { defaultStarter } from "../../share-image/starters.js";
import { captureSaveClone, serializeClone } from "../../core/snapshot.js";

export const SHARE_CSS = ".clay-seo-preview { position: relative; }\n.clay-og { max-width: 400px; }\n.clay-og-image.is-share { display: block; aspect-ratio: 1200 / 630; max-height: none; padding: 0; background: var(--bevel-sunk); }\n.clay-seo-preview-head .clay-share-status { display: inline-flex; align-items: center; gap: 5px; }\n.clay-share-status svg { width: 11px; height: 11px; }\n.clay-share-status[data-tone=\"busy\"] { color: var(--bevel-brass); }\n.clay-share-status[data-tone=\"bad\"] { color: var(--bevel-ox); }\n.clay-share-progress { position: relative; height: 3px; margin: -3px 0 0; background: var(--bevel-line); overflow: hidden; max-width: 400px; }\n.clay-share-progress::after { content: \"\"; position: absolute; top: 0; bottom: 0; left: 38%; width: 34%; background: var(--bevel-brass); }\n.clay-share-modes { display: inline-flex; }\n.clay-share-modes.is-fill { display: flex; }\n.clay-share-mode { box-sizing: border-box; height: 28px; margin: 0; padding: 0 11px; border: 2px solid; border-color: var(--bevel-edge-hi) var(--bevel-edge-lo) var(--bevel-edge-lo) var(--bevel-edge-hi); background: var(--bevel-face); color: var(--bevel-ink); font: 500 12.5px/1 var(--bevel-font-sans); white-space: nowrap; cursor: pointer; }\n.clay-share-mode + .clay-share-mode { margin-left: -2px; }\n.clay-share-mode:hover { background: color-mix(in srgb, var(--bevel-face), var(--bevel-edge-hi) 45%); }\n.clay-share-mode[aria-checked=\"true\"] { position: relative; z-index: 1; background: var(--bevel-face-in); border-color: var(--bevel-edge-in) var(--bevel-edge-in-hi) var(--bevel-edge-in-hi) var(--bevel-edge-in); }\n.clay-share-mode[aria-checked=\"true\"] span { display: inline-block; translate: 1px 1px; font-weight: 600; }\n.clay-share-mode[aria-disabled=\"true\"] { color: var(--bevel-faint); background: var(--bevel-sunk); border-color: var(--bevel-line-2); border-width: 1px; cursor: not-allowed; }\n.clay-share-mode:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 2px; }\n.clay-share-tag { margin-left: auto; font: 400 10.5px/1 var(--bevel-font-mono); color: var(--bevel-muted); }\n.clay-share-photo { display: flex; align-items: center; gap: 10px; min-height: 34px; }\n.clay-share-photo-thumb, .clay-share-photo-empty { flex: none; box-sizing: border-box; width: 56px; height: 34px; object-fit: cover; box-shadow: 0 0 0 1px var(--bevel-line-2); }\n.clay-share-photo-empty { display: inline-grid; place-items: center; background: var(--bevel-sunk); color: var(--bevel-faint); }\n.clay-share-photo-empty svg { width: 16px; height: 16px; }\n.clay-share-photo-copy { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }\n.clay-share-photo-name { font-size: 12.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.clay-share-photo-meta { font-size: 12px; line-height: 1.35; color: var(--bevel-muted); }\n.clay-share-photo-actions { display: flex; flex: none; align-items: center; gap: 6px; }\n.clay-menu-btn svg { flex: none; width: 13px; height: 13px; }\n.clay-menu-btn:has(svg) { gap: 6px; }\n.clay-menu-btn[aria-pressed=\"true\"] { background: var(--bevel-face-in); border-color: var(--bevel-edge-in) var(--bevel-edge-in-hi) var(--bevel-edge-in-hi) var(--bevel-edge-in); }\n.clay-menu-btn:disabled { color: var(--bevel-faint); cursor: not-allowed; }\n.clay-menu-btn:disabled:hover { background: var(--bevel-face); }\n.clay-share-sync { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; margin: 0; font-size: 12px; color: var(--bevel-ink-2); }\n.clay-share-alert { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 9px; max-width: 400px; box-sizing: border-box; padding: 9px 11px 10px; border: 1px solid color-mix(in srgb, var(--bevel-ox) 28%, var(--bevel-ox-soft)); background: var(--bevel-ox-soft); color: var(--bevel-ink); font-size: 12.5px; line-height: 1.4; }\n.clay-share-alert > svg { width: 16px; height: 16px; margin-top: 1px; color: var(--bevel-ox); }\n.clay-share-alert p { margin: 0; }\n.clay-share-alert-title { font-weight: 600; }\n.clay-share-alert-actions { display: flex; gap: 6px; margin-top: 8px; }\n.clay-share-unavailable { display: flex; align-items: baseline; gap: 8px; margin: 0; font-size: 12px; color: var(--bevel-ink-2); }\n.clay-share-unavailable svg { flex: none; width: 13px; height: 13px; color: var(--bevel-muted); translate: 0 2px; }\n.clay-share-col { display: flex; flex-direction: column; gap: 8px; }\n.clay-share-col .clay-seo-field { gap: 6px; }\n.clay-share-step { display: inline-grid; place-items: center; box-sizing: border-box; width: 26px; height: 30px; margin: 0; padding: 0; border: 1px solid var(--bevel-line-2); background: var(--bevel-ground); color: var(--bevel-muted); cursor: pointer; }\n.clay-share-step:hover { color: var(--bevel-ink); border-color: var(--bevel-faint); }\n.clay-share-step svg { display: block; width: 6px; height: 10px; fill: currentColor; }\n.clay-share-editor { display: flex; flex-direction: column; gap: 8px; min-width: 0; }\n.clay-share-editor-head { display: flex; align-items: center; gap: 12px; min-height: 28px; }\n.clay-share-tabs { display: flex; gap: 2px; margin-left: 4px; }\n.clay-share-tab { margin: 0 0 -1px; padding: 6px 8px 5px; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--bevel-muted); font: 500 11px/1.4 var(--bevel-font-mono); letter-spacing: .08em; text-transform: uppercase; cursor: pointer; }\n.clay-share-tab[aria-selected=\"true\"] { color: var(--bevel-ink); border-bottom-color: var(--bevel-brass); }\n.clay-share-editor-head .clay-seo-derived { margin-left: auto; }\n.clay-share-modenote { margin: -2px 0 0; }\n\n/* The design control without a picker: two arrows, the design name and its place in the list. */\n.clay-share-flip { display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: center; }\n.clay-share-flip .clay-share-step { width: 44px; height: 44px; border: 2px solid; border-color: var(--bevel-edge-hi) var(--bevel-edge-lo) var(--bevel-edge-lo) var(--bevel-edge-hi); background: var(--bevel-face); color: var(--bevel-ink); }\n.clay-share-flip .clay-share-step:hover { background: color-mix(in srgb, var(--bevel-face), var(--bevel-edge-hi) 45%); }\n.clay-share-flip .clay-share-step:active { border-color: var(--bevel-edge-lo) var(--bevel-edge-hi) var(--bevel-edge-hi) var(--bevel-edge-lo); }\n.clay-share-flip .clay-share-step:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 2px; }\n.clay-share-flip .clay-share-step svg { width: 9px; height: 15px; }\n.clay-share-flip-mid { display: flex; flex-direction: column; align-items: center; gap: 7px; min-width: 0; padding: 0 10px; }\n.clay-share-flip-name { display: flex; align-items: baseline; justify-content: center; gap: 8px; max-width: 100%; font: 600 14px/1.2 var(--bevel-font-sans); }\n.clay-share-flip-name .clay-share-tag { margin-left: 0; font-weight: 400; }\n.clay-share-marks { display: flex; gap: 4px; }\n.clay-share-marks i { display: block; width: 5px; height: 5px; background: var(--bevel-line-3); }\n.clay-share-marks i[data-on] { background: var(--bevel-brass); }\n.clay-share-edit { align-self: flex-start; }\n\n@container (max-width: 680px) {\n  .clay-share-sheet .clay-seo-bar { gap: 10px; }\n  .clay-share-sheet .clay-seo-heading { flex: 1 1 auto; min-width: 0; font-size: 17px; }\n  .clay-share-sheet .clay-seo-actions { flex: none; }\n  .clay-share-sheet .clay-menu-btn { min-height: 44px; padding: 0 12px; font-size: 14px; }\n  .clay-share-sheet .clay-menu-btn svg { width: 14px; height: 14px; }\n  .clay-share-sheet .clay-seo-grid { gap: 0; }\n  .clay-share-sheet .clay-share-col { gap: 10px; padding-bottom: 16px; }\n  .clay-share-sheet :is(.clay-seo-fields, .clay-share-editor) { padding-top: 14px; border-top: 1px solid var(--bevel-line-2); }\n  .clay-share-sheet .clay-seo-input, .clay-share-sheet textarea.clay-seo-input.is-short { min-height: 44px; }\n  .clay-share-sheet .clay-seo-more > summary { box-sizing: border-box; min-height: 44px; font-size: 14px; }\n  .clay-share-sheet :is(.clay-seo-note, .clay-share-sync, .clay-share-unavailable, .clay-share-photo-meta) { font-size: 13px; }\n  .clay-share-sheet .clay-seo-derived { display: inline-flex; align-items: center; min-height: 44px; font-size: 13.5px; }\n  .clay-share-sheet .clay-share-sync { align-items: center; gap: 0 10px; }\n  .clay-share-sheet .clay-share-unavailable svg { translate: 0 3px; }\n  .clay-share-sheet .clay-share-mode { flex: 1 1 0; min-width: max-content; height: 44px; padding: 0 6px; font-size: 13.5px; }\n  .clay-share-sheet :is(.clay-og, .clay-share-progress, .clay-share-alert) { max-width: none; }\n  .clay-share-sheet .clay-share-progress { margin-top: -11px; }\n  .clay-share-sheet .clay-share-alert { font-size: 13.5px; }\n  .clay-share-sheet .clay-share-alert-actions { flex-wrap: wrap; gap: 8px; margin-top: 10px; }\n  .clay-share-sheet .clay-share-photo { display: grid; grid-template-columns: 60px minmax(0, 1fr); align-items: center; gap: 8px 12px; }\n  .clay-share-sheet :is(.clay-share-photo-thumb, .clay-share-photo-empty) { width: 60px; height: 40px; }\n  .clay-share-sheet .clay-share-photo-name { font-size: 14px; }\n  .clay-share-sheet .clay-share-photo-actions { grid-column: 1 / -1; flex-wrap: wrap; gap: 8px 12px; }\n  .clay-share-sheet .clay-share-editor { gap: 0; }\n  .clay-share-sheet .clay-share-editor-head { justify-content: space-between; min-height: 44px; }\n  .clay-share-sheet .clay-share-editor-head .clay-seo-derived { margin-left: 0; }\n  .clay-share-sheet .clay-share-tabs { margin: 0; gap: 0; border-bottom: 1px solid var(--bevel-line-2); }\n  .clay-share-sheet .clay-share-tab { min-width: 64px; height: 44px; padding: 0 12px; font-size: 12px; }\n  .clay-share-sheet .clay-share-editor > .clay-seo-note { margin-top: 10px; }\n}\n.clay-share-label { font-size: 12.5px; font-weight: 500; color: var(--bevel-ink-2); white-space: nowrap; }\n.clay-share-frame { display: block; }\n.clay-og-image:not(.is-share) .clay-share-frame { display: none; }\n.clay-og-image.is-share > img { display: none; }\n.clay-share-code { box-sizing: border-box; width: 100%; min-height: 300px; margin: 0; padding: 8px 10px; border: 1px solid var(--bevel-line-2); background: var(--bevel-ground); color: var(--bevel-ink); font: 400 12px/1.6 var(--bevel-font-mono); tab-size: 2; resize: vertical; white-space: pre; overflow: auto; }\n.clay-share-code:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 1px; border-color: var(--bevel-brass); }\n.clay-share-sheet [hidden] { display: none !important; }\n@container (max-width: 680px) {\n  .clay-share-sheet .clay-share-col { order: -1; }\n  .clay-share-sheet .clay-share-code { min-height: 330px; font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }\n}";

const stroke = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>';
const solid = (d) => '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>';
const ICON = {
  check: stroke('m5 12 4 4L19 6'),
  upload: stroke('M8.5 18H6a4 4 0 0 1 0-8c0-3.5 2.5-6 6-6s6 2.5 6 6a4 4 0 0 1 0 8h-2.5M12 21v-9m-3 3 3-3 3 3'),
  spinner: stroke('M12 3a9 9 0 1 1-9 9'),
  info: stroke('M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7.75v.85M10.3 11.15H12v5.1M10.3 16.25h3.4'),
  code: solid('M69.12,94.15,28.5,128l40.62,33.85a8,8,0,1,1-10.24,12.29l-48-40a8,8,0,0,1,0-12.29l48-40a8,8,0,0,1,10.24,12.3Zm176,27.7-48-40a8,8,0,1,0-10.24,12.3L227.5,128l-40.62,33.85a8,8,0,1,0,10.24,12.29l48-40a8,8,0,0,0,0-12.29ZM162.73,32.48a8,8,0,0,0-10.25,4.79l-64,176a8,8,0,0,0,4.79,10.26A8.14,8.14,0,0,0,96,224a8,8,0,0,0,7.52-5.27l64-176A8,8,0,0,0,162.73,32.48Z'),
  image: solid('M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V158.75l-26.07-26.06a16,16,0,0,0-22.63,0l-20,20-44-44a16,16,0,0,0-22.62,0L40,149.37V56ZM40,172l52-52,80,80H40Zm176,28H194.63l-36-36,20-20L216,181.38V200ZM144,100a12,12,0,1,1,12,12A12,12,0,0,1,144,100Z'),
  warning: solid('M236.8,188.09,149.35,36.22h0a24.76,24.76,0,0,0-42.7,0L19.2,188.09a23.51,23.51,0,0,0,0,23.72A24.35,24.35,0,0,0,40.55,224h174.9a24.35,24.35,0,0,0,21.33-12.19A23.51,23.51,0,0,0,236.8,188.09ZM222.93,203.8a8.5,8.5,0,0,1-7.48,4.2H40.55a8.5,8.5,0,0,1-7.48-4.2,7.59,7.59,0,0,1,0-7.72L120.52,44.21a8.75,8.75,0,0,1,15,0l87.45,151.87A7.59,7.59,0,0,1,222.93,203.8ZM120,144V104a8,8,0,0,1,16,0v40a8,8,0,0,1-16,0Zm20,36a12,12,0,1,1-12-12A12,12,0,0,1,140,180Z'),
  pencil: solid('M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z'),
  prev: '<svg viewBox="0 0 6 10" aria-hidden="true" focusable="false"><rect x="4" width="2" height="2"/><rect x="2" y="2" width="2" height="2"/><rect y="4" width="2" height="2"/><rect x="2" y="6" width="2" height="2"/><rect x="4" y="8" width="2" height="2"/></svg>',
  next: '<svg viewBox="0 0 6 10" aria-hidden="true" focusable="false"><rect width="2" height="2"/><rect x="2" y="2" width="2" height="2"/><rect x="4" y="4" width="2" height="2"/><rect x="2" y="6" width="2" height="2"/><rect y="8" width="2" height="2"/></svg>',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const titleSize = (t) => { const n = Array.from(t || '').length; return n < 45 ? 'sm' : n <= 90 ? 'md' : 'lg'; };

const DRAW_DELAY = 150;

function element(tag, className, content) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (content != null) el.textContent = content;
  return el;
}

function button(className, content) {
  const el = element("button", className, content);
  el.type = "button";
  return el;
}

function withIcon(el, icon, label) {
  el.innerHTML = icon;
  el.append(element("span", null, label));
  return el;
}

const nameOf = (name) => S.names[name] || name;

// column: the sheet's link preview column; head: its header row, whose last child is the state
// label; ogCard, box and cardSize: the link preview card, its image box and the note under it;
// imageField: the Preview image field, which this section shows in Upload image mode; fields: the
// text fields column, which the editor replaces; prepare(doc): applies the sheet's unsaved head
// fields to a copy of the document; onChange(): the sheet refreshes and marks itself pending.
export function createShareSection({ column, head, ogCard, box, cardSize, imageField, fields, prepare, onChange }) {
  const card = readCard(document);
  const fallback = defaultStarter(!!pageImage(document));
  const openedMode = handSetImage(document) ? "upload" : card && card.disabled ? "none" : "share";
  const order = card && !DESIGNS.includes(card.name) ? [card.name, ...DESIGNS] : DESIGNS;
  const drafts = new Map(card ? [[card.name, card.draft]] : []);
  const fileName = (() => {
    const last = location.pathname.split("/").pop() || "";
    try {
      return decodeURIComponent(last);
    } catch {
      return last;
    }
  })();
  const site = location.host;

  let mode = openedMode;
  let name = card ? card.name : fallback;
  let picked = !!card;
  // Whether this host makes share images: null until /_/meta answers. Until then the section shows
  // the share image but writes nothing of its own.
  let available = null;
  let editing = true;
  let editor = false;
  let tab = "css";
  let status = null;
  let photoError = "";
  let photoBusy = false;
  let closed = false;
  let savedHtml = null;
  let drawTimer = 0;
  let stopStatus = null;
  let lastPlan = null;

  const draftOf = (key) => drafts.get(key) ?? starterDraft(key);
  const current = () => draftOf(name);

  // Mode switch.
  const modes = element("div", "clay-share-modes is-fill");
  modes.setAttribute("role", "radiogroup");
  modes.setAttribute("aria-label", S.modes);
  const modeButtons = new Map();
  for (const [key, label] of [["share", S.modeShare], ["upload", S.modeUpload], ["none", S.modeNone]]) {
    const el = button("clay-share-mode");
    el.setAttribute("role", "radio");
    el.dataset.mode = key;
    el.append(element("span", null, label));
    el.addEventListener("click", () => setMode(key));
    modeButtons.set(key, el);
    modes.append(el);
  }
  modes.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const keys = [...modeButtons.keys()].filter((key) => key !== "share" || available !== false);
    const next = keys[(keys.indexOf(mode) + (event.key === "ArrowRight" ? 1 : keys.length - 1)) % keys.length];
    event.preventDefault();
    setMode(next);
    modeButtons.get(next).focus();
  });
  const offNote = element("p", "clay-share-unavailable");
  offNote.innerHTML = ICON.info;
  offNote.append(element("span", null, S.noExtension));

  // Under the card.
  const progress = element("div", "clay-share-progress");
  progress.setAttribute("role", "progressbar");
  progress.setAttribute("aria-label", S.busyLabel);
  const alert = element("div", "clay-share-alert");
  alert.setAttribute("role", "alert");
  const alertTitle = element("p", "clay-share-alert-title", S.failTitle);
  const alertBody = element("p");
  const alertActions = element("div", "clay-share-alert-actions");
  const alertText = element("div");
  alertText.append(alertTitle, alertBody, alertActions);
  alert.innerHTML = ICON.warning;
  alert.append(alertText);

  const flip = element("div", "clay-share-flip");
  const previous = button("clay-share-step");
  previous.innerHTML = ICON.prev;
  previous.setAttribute("aria-label", S.previousDesign);
  const next = button("clay-share-step");
  next.innerHTML = ICON.next;
  next.setAttribute("aria-label", S.nextDesign);
  const flipMid = element("div", "clay-share-flip-mid");
  flipMid.setAttribute("aria-live", "polite");
  const flipName = element("span", "clay-share-flip-name");
  const flipLabel = element("span", "clay-share-choose-name");
  const flipTag = element("span", "clay-share-tag");
  flipName.append(flipLabel, flipTag);
  const marks = element("span", "clay-share-marks");
  marks.setAttribute("aria-hidden", "true");
  for (let i = 0; i < order.length; i++) marks.append(element("i"));
  flipMid.append(flipName, marks);
  flip.append(previous, flipMid, next);

  const sync = element("p", "clay-share-sync");
  const syncButton = button("clay-seo-derived", S.syncWithPage);
  sync.append(element("span", null, S.noteHeadlineChanged), syncButton);
  const hint = element("p", "clay-seo-note");

  const photo = element("div", "clay-share-photo");
  const photoThumb = element("img", "clay-share-photo-thumb");
  photoThumb.alt = "";
  const photoEmpty = element("span", "clay-share-photo-empty");
  photoEmpty.innerHTML = ICON.image;
  const photoCopy = element("span", "clay-share-photo-copy");
  const photoName = element("span", "clay-share-photo-name");
  const photoMeta = element("span", "clay-share-photo-meta");
  photoCopy.append(photoName, photoMeta);
  const photoActions = element("span", "clay-share-photo-actions");
  const photoUpload = withIcon(button("clay-menu-btn clay-menu-btn-small"), ICON.upload, S.photoUpload);
  const photoReplace = button("clay-menu-btn clay-menu-btn-small", S.photoReplace);
  const photoRemove = button("clay-menu-btn clay-menu-btn-small", S.photoRemove);
  const photoInput = element("input");
  photoInput.type = "file";
  photoInput.accept = "image/jpeg,image/png,image/webp";
  photoInput.hidden = true;
  photoInput.tabIndex = -1;
  photoActions.append(photoUpload, photoReplace, photoRemove, photoInput);
  photo.append(photoThumb, photoEmpty, photoCopy, photoActions);

  const modeNote = element("p", "clay-seo-note");
  const codeToggle = withIcon(button("clay-menu-btn clay-menu-btn-small clay-share-edit"), ICON.code, S.editCode);
  codeToggle.setAttribute("aria-pressed", "false");

  // The editor, in place of the text fields.
  const editorEl = element("div", "clay-share-editor");
  editorEl.hidden = true;
  const editorHead = element("div", "clay-share-editor-head");
  const resetButton = button("clay-seo-derived");
  editorHead.append(element("span", "clay-share-label", S.editorHeading), resetButton);
  const tabs = element("div", "clay-share-tabs");
  tabs.setAttribute("role", "tablist");
  const tabButtons = new Map();
  for (const [key, label] of [["html", S.tabHtml], ["css", S.tabCss]]) {
    const el = button("clay-share-tab", label);
    el.setAttribute("role", "tab");
    el.addEventListener("click", () => {
      tab = key;
      fillEditor();
    });
    tabButtons.set(key, el);
    tabs.append(el);
  }
  const code = element("textarea", "clay-share-code");
  code.spellcheck = false;
  code.setAttribute("autocapitalize", "off");
  code.setAttribute("autocomplete", "off");
  code.setAttribute("aria-label", S.editorHeading);
  editorEl.append(editorHead, tabs, code, element("p", "clay-seo-note", S.editorNote));
  fields.after(editorEl);

  column.classList.add("clay-share-col");
  head.after(modes, offNote, imageField);
  ogCard.after(progress, alert, flip, sync, hint, photo, modeNote, codeToggle);

  const preview = createSharePreview(box, { title: S.modeShare });

  function saved() {
    if (savedHtml == null) {
      try {
        savedHtml = serializeClone(captureSaveClone({ flushUndo: false, authored: false }));
      } catch {
        savedHtml = "<!DOCTYPE html>" + document.documentElement.outerHTML;
      }
    }
    return savedHtml;
  }

  // Whether Done has anything of this section's to write.
  const imageInput = () => imageField.querySelector("input");

  function changed() {
    if (mode === "upload") return !!imageInput()?.value.trim() && managedPointers(document).length > 0;
    // A host that makes no share images: None only takes a hand-set image away.
    if (mode === "none" && available === false) return handSetPointers(document).length > 0;
    if (available !== true) return false;
    if (mode === "share") {
      if (openedMode !== "share") return true;
      return picked && (!card || card.name !== name || !sameDraft(card.draft, current()));
    }
    // None keeps the file's own card, whatever design was on show.
    if (mode === "none") return openedMode !== "none" || managedPointers(document).length > 0;
    return false;
  }

  // What twitter:card should say: true for a share image, false for none, undefined to follow the
  // Preview image field.
  function largeImage() {
    if (available !== true || mode === "upload") return undefined;
    return mode === "share";
  }

  // Whether the Preview image field is in effect: in Template and None its address is not written.
  const usesImageField = () => mode === "upload";

  // Writes this section's part of Done into doc, before the head fields are applied, and returns a
  // function that takes it back (for pages without the undo plugin).
  function write(doc) {
    const steps = [];
    const remove = (metas) => {
      for (const meta of metas) {
        steps.push({ meta, parent: meta.parentNode, next: meta.nextSibling });
        meta.remove();
      }
    };
    const replaceCard = (draft, disabled) => {
      const before = findCardTemplate(doc);
      const marker = before ? before.nextSibling : null;
      const parent = before ? before.parentNode : null;
      writeCard(doc, draft, { disabled });
      steps.push({ card: findCardTemplate(doc), before, parent, marker });
    };
    const toggleCard = (disabled) => {
      const card = findCardTemplate(doc);
      steps.push({ toggled: card, was: card.hasAttribute("disabled") });
      setCardDisabled(doc, disabled);
    };
    if (changed()) {
      if (mode === "upload") {
        remove(managedPointers(doc));
      } else if (mode === "share") {
        const existing = findCardTemplate(doc);
        const same = !!card && !!existing && card.name === name && sameDraft(card.draft, current());
        if (picked && !same) replaceCard(current(), false);
        else if (existing) toggleCard(false);
        remove(handSetPointers(doc));
      } else if (available === false) {
        remove(handSetPointers(doc));
      } else {
        if (findCardTemplate(doc)) toggleCard(true);
        else replaceCard(starterDraft(fallback), true);
        remove(managedPointers(doc));
        remove(handSetPointers(doc));
      }
    }
    return () => {
      for (const step of steps.reverse()) {
        if (step.meta) step.parent.insertBefore(step.meta, step.next && step.next.parentNode === step.parent ? step.next : null);
        else if (step.toggled) step.toggled.toggleAttribute("disabled", step.was);
        else if (step.before) step.card.replaceWith(step.before);
        else step.card.remove();
      }
    };
  }

  function change() {
    render();
    draw();
    onChange();
  }

  function setMode(key) {
    if (!editing || key === mode || (key === "share" && available === false)) return;
    mode = key;
    if (mode !== "share") closeEditor();
    change();
  }

  function step(delta) {
    if (!editing) return;
    const at = order.indexOf(name);
    name = order[(at + delta + order.length) % order.length];
    picked = true;
    photoError = "";
    if (editor) fillEditor();
    change();
  }

  function setDraft(draft) {
    drafts.set(name, draft);
    picked = true;
    change();
  }

  function fillEditor() {
    const parts = splitDraft(current());
    code.value = parts[tab];
    for (const [key, el] of tabButtons) el.setAttribute("aria-selected", String(key === tab));
    resetButton.textContent = S.resetTo(nameOf(name));
    resetButton.hidden = !starterDraft(name);
  }

  function closeEditor() {
    editor = false;
    editorEl.hidden = true;
    fields.hidden = false;
    codeToggle.setAttribute("aria-pressed", "false");
  }

  function draw() {
    clearTimeout(drawTimer);
    if (closed || mode !== "share" || available === false) return;
    drawTimer = setTimeout(async () => {
      const result = await preview.update({ saved: saved(), draft: picked ? current() : null, prepare, fileName, site });
      if (!result || closed) return;
      lastPlan = result.plan;
      wireHeadline();
    }, DRAW_DELAY);
  }

  // Clicking the headline on the card makes it editable; what is typed goes into this design only.
  function wireHeadline() {
    const h1 = preview.headline();
    if (!h1 || !editing) return;
    const target = name;
    const title = lastPlan && lastPlan.fields ? lastPlan.fields.title : "";
    let original = "";
    let cancelled = false;
    h1.style.cursor = "text";
    h1.addEventListener("click", () => {
      if (!editing || h1.isContentEditable) return;
      original = h1.textContent;
      cancelled = false;
      h1.setAttribute("contenteditable", "plaintext-only");
      if (!h1.isContentEditable) h1.setAttribute("contenteditable", "true");
      h1.style.outline = "4px solid #B08A3E";
      h1.focus();
    });
    h1.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== "Escape") return;
      event.preventDefault();
      if (event.key === "Escape") {
        cancelled = true;
        h1.textContent = original;
      }
      h1.blur();
    });
    h1.addEventListener("blur", () => {
      if (!h1.isContentEditable) return;
      h1.removeAttribute("contenteditable");
      h1.style.outline = "";
      if (!editing || cancelled || target !== name) return;
      const typed = h1.textContent.replace(/\s+/g, " ").trim();
      const before = headlineOf(current());
      const value = !typed || (before == null && typed === title) ? null : typed;
      if (value === before) {
        h1.textContent = original;
        return;
      }
      setDraft(setHeadline(current(), value));
    });
  }

  function showStatus() {
    const shown = mode === "share" && available === true && !changed() ? status : null;
    const state = shown ? shown.status : "";
    const label = head.lastElementChild;
    label.className = "clay-share-status";
    label.removeAttribute("data-tone");
    if (mode === "share" && available !== false) {
      if (state === "pending") {
        label.dataset.tone = "busy";
        label.innerHTML = ICON.spinner;
        label.append(S.headBusy);
      } else if (state === "failed") {
        label.dataset.tone = "bad";
        label.innerHTML = ICON.warning;
        label.append(S.headFailed);
      } else {
        label.textContent = picked ? S.headLarge : S.headDefault;
      }
    } else if (mode === "none") {
      label.textContent = S.headSummary;
    }
    progress.hidden = state !== "pending";
    alert.hidden = state !== "failed";
    if (state === "failed") {
      const reason = shown.reason || "other";
      alertBody.textContent = (S.failReason[reason] || S.failReason.other) + " " + S.failTail;
      alertActions.replaceChildren();
      if (reason === "photo-missing" && hasPhotoSlot(current())) {
        const replace = button("clay-menu-btn clay-menu-btn-small", S.photoReplace);
        replace.disabled = !editing || photoBusy;
        replace.addEventListener("click", () => photoInput.click());
        alertActions.append(replace);
      } else if (reason === "empty-card" || reason === "render-failed" || reason === "render-timeout") {
        const open = button("clay-menu-btn clay-menu-btn-small", S.editCode);
        open.disabled = !editing;
        open.addEventListener("click", () => toggleEditor(true));
        alertActions.append(open);
      }
      alertActions.hidden = !alertActions.children.length;
    }
    return state;
  }

  function render() {
    if (closed) return;
    const share = mode === "share" && available !== false;
    for (const [key, el] of modeButtons) {
      el.setAttribute("aria-checked", String(key === mode));
      el.tabIndex = key === mode ? 0 : -1;
      if (key === "share" && available === false) el.setAttribute("aria-disabled", "true");
      else el.removeAttribute("aria-disabled");
      el.disabled = !editing && key !== mode;
    }
    offNote.hidden = available !== false;
    imageField.hidden = mode !== "upload";

    box.classList.toggle("is-share", share);
    if (share) box.hidden = false;
    if (mode === "none") box.hidden = true;
    cardSize.hidden = mode !== "upload";

    const state = showStatus();
    flip.hidden = !share;
    flipLabel.textContent = nameOf(name);
    flipTag.textContent = !picked ? S.tagDefault : isEdited(name, current()) ? S.tagEdited : "";
    flipTag.hidden = !flipTag.textContent;
    [...marks.children].forEach((mark, i) => mark.toggleAttribute("data-on", order[i] === name));
    previous.disabled = next.disabled = !editing;

    const typed = share ? headlineOf(current()) : null;
    sync.hidden = typed == null;
    syncButton.disabled = !editing;
    hint.hidden = !share || typed != null;
    if (share) hint.textContent = state === "pending" ? S.noteBusy : status && status.status === "on-export" && !changed() ? S.noteOnExport : !picked ? S.noteDefault : S.noteHeadline;

    const slot = share && hasPhotoSlot(current());
    photo.hidden = !slot;
    if (slot) {
      const src = photoOf(current());
      photoThumb.hidden = !src;
      if (src) photoThumb.src = src;
      photoEmpty.hidden = !!src;
      photoName.textContent = src ? S.photoUploaded : S.photoNone;
      photoMeta.textContent = photoError || (src ? S.photoNote : S.photoNoneNote);
      photoUpload.hidden = !!src;
      photoReplace.hidden = photoRemove.hidden = !src;
      photoUpload.disabled = photoReplace.disabled = photoRemove.disabled = !editing || photoBusy;
    }

    modeNote.hidden = mode === "share";
    modeNote.textContent = mode === "none" ? S.noteNone : card || picked ? S.noteUpload : "";
    if (!modeNote.textContent) modeNote.hidden = true;
    codeToggle.hidden = !share;
    codeToggle.disabled = !editing;
    code.readOnly = !editing;
    resetButton.disabled = !editing;
  }

  function toggleEditor(open = !editor) {
    if (open && (!editing || mode !== "share")) return;
    if (!open) {
      closeEditor();
      return;
    }
    editor = true;
    fillEditor();
    editorEl.hidden = false;
    fields.hidden = true;
    codeToggle.setAttribute("aria-pressed", "true");
    code.focus();
  }

  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  syncButton.addEventListener("click", () => setDraft(setHeadline(current(), null)));
  codeToggle.addEventListener("click", () => toggleEditor());
  code.addEventListener("input", () => {
    const parts = splitDraft(current());
    parts[tab] = code.value;
    drafts.set(name, joinDraft(current(), parts));
    picked = true;
    render();
    draw();
    onChange();
  });
  resetButton.addEventListener("click", () => {
    drafts.set(name, starterDraft(name));
    fillEditor();
    picked = true;
    change();
  });
  photoUpload.addEventListener("click", () => photoInput.click());
  photoReplace.addEventListener("click", () => photoInput.click());
  photoRemove.addEventListener("click", () => {
    photoError = "";
    setDraft(setPhoto(current(), ""));
  });
  photoInput.addEventListener("change", async () => {
    const file = photoInput.files && photoInput.files[0];
    photoInput.value = "";
    if (!file || !editing || photoBusy) return;
    const target = name;
    photoBusy = true;
    photoError = "";
    render();
    const result = await uploadPhoto(file);
    photoBusy = false;
    if (closed || !editing) return;
    if (!result.ok) {
      if (name === target) photoError = S.photoFailed[result.code] || S.photoFailed.other;
      render();
      return;
    }
    drafts.set(target, setPhoto(draftOf(target), result.url));
    picked = true;
    change();
  });

  shareExtensions().then(({ shareImage }) => {
    if (closed) return;
    available = shareImage;
    if (!available && mode === "share") {
      mode = "upload";
      closeEditor();
    }
    if (available) stopStatus = watchStatus((answer) => {
      status = answer;
      render();
    });
    render();
    draw();
    onChange();
  });

  function setEditing(on) {
    if (on === editing) return;
    editing = on;
    if (!on) closeEditor();
    render();
    draw();
  }

  function destroy() {
    closed = true;
    clearTimeout(drawTimer);
    if (stopStatus) stopStatus();
    preview.destroy();
  }

  render();
  draw();

  return {
    refresh: () => {
      render();
      draw();
    },
    changed,
    write,
    largeImage,
    usesImageField,
    setEditing,
    destroy,
  };
}
