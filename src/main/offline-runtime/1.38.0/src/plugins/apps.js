/**
 * apps.js — a creator's apps on sale, on a page of her own domain.
 *
 *   <div apps></div>
 *
 * The plugin asks the page's own host (`GET /_/app/list`) which apps are on sale and draws them inside: picture, name,
 * price and "Try it", which opens the page of the app, where it is tried and bought. Under them stands a small form for
 * somebody who bought one before: it posts the email address to `/_/app/links`, and the host mails the links. The host
 * sends every word, so they are the same on her page and in her letters.
 *
 * All of it is `clay="editor-ui"`, so nothing is saved into the file. Whoever can edit the page sees a short note when the
 * host has no list (the page is open somewhere else than on her domain) or when nothing is on sale.
 */
import { canEdit } from "../core/is-edit-mode.js";
import { request } from "./public-lane.js";
import { bevelBox, bevelButton, bevelInput, bevelSurface, bevelText, restyleBox, setShown } from "../ui/bevel-controls.js";
import { FONT_SANS, MEDIA, RULES, TOKENS } from "../ui/bevel.js";

export const COPY = {
  elsewhere: "<div apps>: Your apps on sale appear here when this page is opened on your own domain. Only people who can edit see this note.",
  none: "<div apps>: You have no apps on sale right now. Only people who can edit see this note.",
};

const mounted = new WeakSet();
const list = () => request("app/list");

function editorUi(el) {
  el.setAttribute("clay", "editor-ui");
  el.setAttribute("contenteditable", "false");
  return el;
}

const note = (text) => editorUi(bevelText("p", ["display:block", "margin:6px 0 0", `font:12.5px/1.5 ${FONT_SANS}`, `color:${TOKENS.muted}`], text));

function linkButton(label, href, name) {
  const link = bevelBox("a");
  link.href = href;
  link.textContent = label;
  link.setAttribute("aria-label", name);
  const paint = (more = []) => restyleBox(link, [...RULES.button, `font:500 14px/1.45 ${FONT_SANS}`, "padding:4px 12px", "text-decoration:none", ...(matchMedia("(pointer: coarse)").matches ? MEDIA.coarseButton : []), ...more]);
  paint();
  link.addEventListener("pointerenter", () => paint(RULES.buttonHover));
  link.addEventListener("pointerleave", () => paint());
  link.addEventListener("focus", () => paint(RULES.focus));
  link.addEventListener("blur", () => paint());
  return link;
}

function row({ name, price, href, picture }, words, first) {
  const item = bevelBox("li", ["display:flex", "flex-wrap:wrap", "align-items:center", "gap:12px 16px", "padding:14px 16px", ...(first ? [] : [`border-top:1px solid ${TOKENS.line}`])]);
  if (picture) {
    const image = bevelBox("img", ["display:block", "flex:0 0 144px", "width:144px", "aspect-ratio:16/9", "object-fit:cover", "object-position:top", "overflow:hidden", `border:1px solid ${TOKENS.line}`, "border-radius:2px"]);
    image.alt = "";
    image.loading = "lazy";
    image.src = picture;
    item.append(image);
  }
  item.append(
    bevelText("strong", ["flex:1 1 160px", "min-width:0", "font-size:16px", "font-weight:600", "overflow-wrap:anywhere", "text-wrap:balance"], name),
    bevelText("span", ["font-size:15px", "font-variant-numeric:tabular-nums"], price),
    linkButton(words.try, href, words.tryNamed.replace("{name}", () => name)),
  );
  return item;
}

function linksForm(words, separated) {
  const form = bevelBox("form", ["display:flex", "flex-wrap:wrap", "align-items:center", "gap:8px", "padding:14px 16px", ...(separated ? [`border-top:1px solid ${TOKENS.line}`] : [])]);
  const intro = bevelBox("div", ["flex:1 1 100%"]);
  intro.append(bevelText("strong", ["display:block", "font-weight:600"], words.title), bevelText("span", ["display:block", `color:${TOKENS["ink-2"]}`, "text-wrap:pretty"], words.text));
  const email = bevelInput("input");
  email.type = "email";
  email.name = "email";
  email.required = true;
  email.autocomplete = "email";
  email.placeholder = words.email;
  email.setAttribute("aria-label", words.email);
  email.style.flex = "1 1 200px";
  const send = bevelButton(words.send);
  send.type = "submit";
  const status = bevelText("p", ["flex:1 1 100%", "margin:0", `color:${TOKENS["ink-2"]}`], "");
  status.setAttribute("role", "status");
  setShown(status, false);
  form.append(intro, email, send, status);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (send.isDisabled()) return;
    send.setDisabled(true);
    // Each token is good for one try, and a page can stay open longer than a token lasts.
    const { token } = await list();
    const sent = await fetch("/_/app/links", { method: "POST", body: new URLSearchParams({ email: email.value.trim(), formToken: token ?? "" }) }).then((res) => res.ok, () => false);
    status.textContent = sent ? words.sent : words.failed;
    setShown(status, true);
    if (sent) email.value = "";
    send.setDisabled(false);
  });
  return form;
}

async function mount(el) {
  if (mounted.has(el)) return;
  mounted.add(el);
  const { ok, apps, words } = await list();
  if (!ok) {
    if (canEdit) el.append(note(COPY.elsewhere));
    return;
  }
  const root = editorUi(bevelSurface("div", ["display:block", "overflow:hidden", "box-shadow:none", "border-radius:4px"]));
  if (apps.length) {
    const rows = bevelBox("ul", ["display:block", "margin:0", "padding:0", "list-style:none"]);
    rows.append(...apps.map((app, at) => row(app, words, at === 0)));
    root.append(rows);
  }
  root.append(linksForm(words, apps.length > 0));
  el.append(root);
  if (canEdit && !apps.length) el.append(note(COPY.none));
}

function scan(root) {
  if (root.nodeType === 1 && root.matches("[apps]")) void mount(root);
  for (const el of root.querySelectorAll("[apps]")) void mount(el);
}

if (typeof document !== "undefined") {
  const start = () => {
    scan(document);
    new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1) scan(node);
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
}
