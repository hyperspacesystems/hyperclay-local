// The live share card in the SEO sheet. The card is measured and drawn the way the host renders
// it, never in the live page: the HTML a save would write (with the sheet's draft card in place) is
// loaded into a hidden same-origin frame with scripts blocked and a light color scheme, measured
// there, and the card is mounted in a second frame that holds only the page's fonts, then scaled
// to the preview box.
import { createShareRender, CARD_WIDTH, CARD_HEIGHT } from "../../share-image/render-page.js";
import { resolveShareCard, findCardTemplate, starterTemplates } from "../../share-image/resolve.js";
import { STARTER_HTML } from "../../share-image/starters.js";
import { handSetPointers, parseDraft, removeAll } from "./share-image-edits.js";

// Scripts, embedded pages, plugins and media stay off in both frames: an embedded page would run its
// own scripts with the editor as its top window, and media could play from a hidden frame.
// The page's address without its query or hash, which can carry an editing token.
const pageBase = () => window.location.origin + window.location.pathname;

const NO_SCRIPTS = "<meta http-equiv=\"Content-Security-Policy\" content=\"script-src 'none'; frame-src 'none'; child-src 'none'; object-src 'none'; media-src 'none'\">";
const FRAME = `position:absolute;left:0;top:0;width:${CARD_WIDTH}px;height:${CARD_HEIGHT}px;border:0;margin:0;padding:0;color-scheme:light;`;

const parseDocument = (html) => new DOMParser().parseFromString(html, "text/html");
const starterTemplate = starterTemplates(parseDocument, STARTER_HTML);
const attr = (value) => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");

// The saved HTML with the sheet's unsaved head fields applied (prepare), the draft as its card (null
// keeps the file's own card or the default), hand-set image tags dropped because the preview shows
// the share image, relative addresses resolved against the page, and no scripts.
export function previewHtml(saved, draft, prepare = null) {
  const doc = parseDocument(saved);
  if (prepare) prepare(doc);
  removeAll(handSetPointers(doc));
  for (const refresh of doc.querySelectorAll('meta[http-equiv="refresh" i]')) refresh.remove();
  if (draft != null) {
    const fresh = parseDraft(draft);
    if (fresh) {
      const node = doc.importNode(fresh, true);
      node.removeAttribute("disabled");
      const current = findCardTemplate(doc);
      if (current) current.replaceWith(node);
      else doc.head.append(node);
    }
  }
  if (!doc.querySelector("base[href]")) {
    const base = doc.createElement("base");
    base.setAttribute("href", pageBase());
    doc.head.prepend(base);
  }
  lightOnly(doc);
  doc.head.insertAdjacentHTML("afterbegin", NO_SCRIPTS);
  return "<!DOCTYPE html>" + doc.documentElement.outerHTML;
}

// The host renders the card with a light colour preference, and a frame cannot be told its
// preference, so the copy's own dark rules are turned off and its root colour scheme pinned to
// light. A dark rule in a linked style sheet still follows the browser.
const DARK_QUERY = /prefers-color-scheme\s*:\s*dark/gi;
const LIGHT_QUERY = /prefers-color-scheme\s*:\s*light/gi;
const toLight = (text) => text.replace(DARK_QUERY, "prefers-color-scheme: none").replace(LIGHT_QUERY, "min-width: 0px");

function lightOnly(doc) {
  for (const style of doc.querySelectorAll("style")) style.textContent = toLight(style.textContent);
  for (const el of doc.querySelectorAll("[media]")) el.setAttribute("media", toLight(el.getAttribute("media")));
  const pin = doc.createElement("style");
  pin.textContent = ":root{color-scheme:light only !important}";
  doc.head.append(pin);
}

function load(frame, html) {
  return new Promise((resolve) => {
    frame.addEventListener("load", () => resolve(frame.contentDocument), { once: true });
    frame.srcdoc = html;
  });
}

export function createSharePreview(box, { title = "" } = {}) {
  const measureFrame = document.createElement("iframe");
  measureFrame.setAttribute("aria-hidden", "true");
  measureFrame.tabIndex = -1;
  measureFrame.style.cssText = FRAME + "position:fixed;left:-20000px;visibility:hidden;pointer-events:none;";
  const cardFrame = document.createElement("iframe");
  cardFrame.className = "clay-share-frame";
  if (title) cardFrame.title = title;
  cardFrame.style.cssText = FRAME + "transform-origin:0 0;";
  box.append(cardFrame, measureFrame);

  const scale = () => {
    const width = box.clientWidth;
    if (width) cardFrame.style.transform = `scale(${width / CARD_WIDTH})`;
  };
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(scale) : null;
  if (observer) observer.observe(box);
  scale();

  let run = 0;
  let host = null;

  // Draws the card for this saved HTML and draft. Resolves { plan, host }, or null when a later call
  // replaced it before it finished.
  async function update({ saved, draft = null, prepare = null, fileName = "", site = "" }) {
    const mine = ++run;
    const doc = await load(measureFrame, previewHtml(saved, draft, prepare));
    if (mine !== run) return null;
    const plan = resolveShareCard(doc, { fileName, site, starterTemplate });
    if (plan.mode !== "card" && plan.mode !== "default") return { plan, host: null };
    const template = plan.mode === "card" ? findCardTemplate(doc) : starterTemplate(plan.starter);
    if (!template) return { plan, host: null };
    const render = createShareRender(doc);
    const { look, rootVars } = await render.measure();
    const inherit = plan.inherit ? render.collectPageCss() : "";
    const fonts = render.fontFaceCss().replace(/<\/style/gi, "<\\/style");
    if (mine !== run) return null;
    const root = doc.documentElement;
    const lang = root.getAttribute("lang");
    const dir = root.getAttribute("dir");
    const htmlAttrs = (lang ? ` lang="${attr(lang)}"` : "") + (dir ? ` dir="${attr(dir)}"` : "");
    const cardDoc = await load(cardFrame, `<!DOCTYPE html><html${htmlAttrs}><head>${NO_SCRIPTS}<base href="${attr(pageBase())}"><style>:root{color-scheme:light only}</style><style>html,body{margin:0;overflow:hidden;background:transparent}</style><style>${fonts}</style></head><body></body></html>`);
    if (mine !== run) return null;
    // A link or form in a card must not take the frame, or the editor, somewhere else.
    if (!cardDoc.__clayGuarded) {
      cardDoc.__clayGuarded = true;
      cardDoc.addEventListener("click", (event) => { if (event.target.closest && event.target.closest("a[href], area[href]")) event.preventDefault(); }, true);
      cardDoc.addEventListener("submit", (event) => event.preventDefault(), true);
    }
    host = createShareRender(cardDoc).mount({ templateInner: template.innerHTML, plan, look, rootVars, inherit });
    scale();
    return { plan, host };
  }

  // The headline element of the card on screen, for typing over it.
  function headline() {
    return host && host.shadowRoot ? host.shadowRoot.querySelector("h1") : null;
  }

  function destroy() {
    run++;
    if (observer) observer.disconnect();
    measureFrame.remove();
    cardFrame.remove();
    host = null;
  }

  return { update, headline, destroy };
}
