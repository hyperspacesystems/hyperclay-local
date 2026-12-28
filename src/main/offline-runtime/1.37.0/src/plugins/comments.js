/**
 * comments.js — public comments under any `<div comments>`, kept by the host.
 *
 *   <div comments></div>          the page's own discussion
 *   <div comments="faq"></div>    a named one (lowercase letters, digits, - and _)
 *
 * The host reads the `comments` attributes in the saved file, so a discussion starts working once
 * the page is saved with it. Everything drawn here lives in one `clay="editor-ui"` box that is
 * never saved. Comment text is set with textContent and shown with `white-space: pre-wrap`, so a
 * comment can never add markup to the page.
 *
 * A visitor's name and email are remembered in localStorage (`clay-comments-author`); a comment
 * that waits for review is remembered for this tab in sessionStorage, so the visitor sees it marked
 * "(you)" after a reload. People who can edit the page, or its owner viewing it, also get the
 * moderation strip from comments-owner.js, which readers never download.
 *
 * `clay.comments.refresh()` reads every discussion again. Hosts without comments (a file opened
 * from disk, HTML Clay) answer without them and the boxes stay empty for readers.
 */
import { canEdit, isDraftMode, isOwner } from "../core/is-edit-mode.js";
import { request, takesVisitors, warmFormToken } from "./public-lane.js";
import { bevelButton, bevelInput, bevelSurface, bevelText, setShown } from "../ui/bevel-controls.js";
import { FONT_MONO, TOKENS } from "../ui/bevel.js";

export const COPY = {
  heading: "Discussion",
  count: (n) => (n === 1 ? "1 comment" : `${n} comments`),
  formHeading: "Leave a comment",
  name: "Name",
  email: "Email (optional, private to site owner)",
  body: "Comment",
  footer: "Plain text · Links wait for owner review",
  post: "Post comment",
  posting: "Posting…",
  reply: "Reply",
  replyTo: (name) => `Reply to ${name}…`,
  postReply: "Post reply",
  cancel: "Cancel",
  more: "Show more comments",
  author: "Author",
  you: "(you)",
  justNow: "Just now",
  pending: "Your comment is waiting for owner review before it appears publicly.",
  paused: "New comments are paused on this page.",
  offline: "Could not reach the server. Check your connection and try again.",
  failed: "Could not post your comment. Try again.",
  editNote: "<div comments> · Public comments appear when hosted on a Hyperclay Personal or Maker plan.",
  noVisitors: "<div comments> · This site does not take comments from visitors. Only people who can edit see this note.",
  saveFirst: "Save this HTML file to turn on comments here.",
};

const NOTES = { "unknown-thread": COPY.saveFirst, "no-visitors": COPY.noVisitors };
const AUTHOR_KEY = "clay-comments-author";
const VISITOR_KEY = "clay-like-visitor";
const THREAD_KEY = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const boxes = new Map();
let visitorId = null;

function readStore(store, key) {
  try { return window[store].getItem(key); } catch { return null; }
}

function writeStore(store, key, value) {
  try { window[store].setItem(key, value); } catch {}
}

function newId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function visitor() {
  if (visitorId) return visitorId;
  const stored = readStore("localStorage", VISITOR_KEY);
  visitorId = stored && /^[A-Za-z0-9-]{16,64}$/.test(stored) ? stored : newId();
  if (visitorId !== stored) writeStore("localStorage", VISITOR_KEY, visitorId);
  return visitorId;
}

export function threadKeyOf(value) {
  const key = String(value ?? "").trim().toLowerCase();
  if (key === "") return "";
  return THREAD_KEY.test(key) ? key : null;
}

function rememberedAuthor() {
  try {
    const value = JSON.parse(readStore("localStorage", AUTHOR_KEY) || "{}");
    return { name: typeof value.name === "string" ? value.name : "", email: typeof value.email === "string" ? value.email : "" };
  } catch { return { name: "", email: "" }; }
}

const pendingKey = (thread) => `clay-comments-pending:${location.pathname}:${thread}`;

function readPending(thread) {
  try {
    const list = JSON.parse(readStore("sessionStorage", pendingKey(thread)) || "[]");
    return Array.isArray(list) ? list.filter((item) => item && typeof item.body === "string") : [];
  } catch { return []; }
}

function writePending(thread, list) {
  writeStore("sessionStorage", pendingKey(thread), JSON.stringify(list.slice(-20)));
}

const text = (tag, rules, value) => bevelText(tag, ["white-space:pre-wrap", "overflow-wrap:anywhere", ...rules], value);

function commentItem(comment, { reply = false, mine = false, pending = false, onReply = null, extraReplies = [] } = {}) {
  const item = bevelSurface("article", [
    "display:flex", "flex-direction:column", "gap:6px", "background:transparent", "border:0", "border-radius:0", "box-shadow:none",
    ...(reply
      ? ["margin:8px 0 0 24px", "padding:10px 0 0 0", `border-top:1px solid ${TOKENS.line}`]
      : ["padding:14px 18px", `border-bottom:1px solid ${TOKENS.line}`]),
  ]);
  item.dataset.commentId = comment.id ?? "";
  const who = bevelSurface("div", ["display:flex", "align-items:center", "gap:8px", "background:transparent", "border:0", "box-shadow:none"]);
  who.append(text("strong", ["font-weight:600", "font-size:13.5px"], comment.name));
  if (comment.author === "owner") {
    who.append(text("span", [`color:${TOKENS.brass}`, `font:500 10.5px/1.4 ${FONT_MONO}`, "text-transform:uppercase", "letter-spacing:.04em"], COPY.author));
  }
  if (mine) who.append(text("span", [`color:${TOKENS.muted}`, "font-size:12px"], COPY.you));
  const when = pending ? COPY.justNow : new Date(comment.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" });
  who.append(text("span", [`color:${TOKENS.faint}`, "font-size:12px", "margin-left:auto"], when));
  item.append(who, text("p", ["font-size:13.5px", "line-height:1.55", "margin:0"], comment.body));
  if (pending) item.append(text("p", [`color:${TOKENS.muted}`, "font-size:12px", "margin:0"], COPY.pending));
  for (const child of comment.replies ?? []) item.append(commentItem(child, { reply: true }));
  for (const child of extraReplies) item.append(child);
  if (onReply) {
    const button = bevelButton(COPY.reply, { variant: "quiet", small: true, onClick: () => onReply(item, comment) });
    button.dataset.commentsReply = "";
    item.append(button);
  }
  return item;
}

function field(label, tag = "input") {
  const wrap = bevelSurface("label", ["display:flex", "flex-direction:column", "gap:4px", "background:transparent", "border:0", "box-shadow:none", "font-size:12.5px"]);
  const input = bevelInput(tag);
  if (tag === "textarea") {
    input.rows = 3;
    input.style.setProperty("field-sizing", "content", "important");
    input.style.setProperty("min-block-size", "72px", "important");
  }
  wrap.append(text("span", [`color:${TOKENS["ink-2"]}`], label), input);
  return { wrap, input };
}

function composer(box, { parent = null, onDone = null } = {}) {
  const form = bevelSurface("form", ["display:flex", "flex-direction:column", "gap:10px", "padding:14px 18px", "background:transparent", "border:0", "box-shadow:none"]);
  form.noValidate = true;
  const author = rememberedAuthor();
  const name = field(COPY.name);
  const email = field(COPY.email);
  const body = field(parent ? COPY.replyTo(parent.name) : COPY.body, "textarea");
  name.input.value = author.name;
  email.input.value = author.email;
  name.input.maxLength = 80;
  email.input.type = "email";
  email.input.maxLength = 320;
  if (!parent && box.placeholder) body.input.placeholder = box.placeholder;
  const status = text("p", [`color:${TOKENS.ox}`, "font-size:12.5px", "margin:0"], "");
  status.setAttribute("role", "status");
  setShown(status, false);
  const foot = bevelSurface("div", ["display:flex", "align-items:center", "gap:8px", "background:transparent", "border:0", "box-shadow:none"]);
  const submit = bevelButton(parent ? COPY.postReply : COPY.post, { variant: "primary", small: true });
  submit.type = "submit";
  foot.append(text("span", [`color:${TOKENS.muted}`, "font-size:12px", "margin-right:auto"], COPY.footer));
  if (onDone) foot.append(bevelButton(COPY.cancel, { variant: "quiet", small: true, onClick: () => onDone(false) }));
  foot.append(submit);
  if (!parent) form.append(text("h3", ["font-size:15px", "font-weight:600", "margin:0"], COPY.formHeading));
  const honeypot = document.createElement("input");
  honeypot.type = "text";
  honeypot.name = "contact-me-by-fax-only";
  honeypot.tabIndex = -1;
  honeypot.setAttribute("autocomplete", "off");
  honeypot.setAttribute("aria-hidden", "true");
  honeypot.setAttribute("style", "position:absolute!important;left:-9999px!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;");
  form.append(name.wrap, email.wrap, body.wrap, honeypot, status, foot);
  let clientId = newId();
  name.input.addEventListener("focus", () => warmFormToken(), { once: true });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submit.setDisabled(true);
    submit.setLabel(COPY.posting);
    setShown(status, false);
    const input = { name: name.input.value.trim(), email: email.input.value.trim(), body: body.input.value };
    writeStore("localStorage", AUTHOR_KEY, JSON.stringify({ name: input.name, email: input.email }));
    const result = await post(box, { ...input, parentId: parent?.id ?? null, clientId, honeypot: honeypot.value });
    submit.setDisabled(false);
    submit.setLabel(parent ? COPY.postReply : COPY.post);
    if (!result.ok) {
      status.textContent = result.offline ? COPY.offline : result.error || COPY.failed;
      setShown(status, true);
      return;
    }
    clientId = newId();
    body.input.value = "";
    onDone?.(true);
  });
  return form;
}

async function post(box, input) {
  const { honeypot = "", ...fields } = input;
  const result = await request("public-comments", "POST", { ...fields, thread: box.thread, visitor: visitor(), "contact-me-by-fax-only": honeypot });
  if (!result.ok) {
    box.el.dispatchEvent(new CustomEvent("clay:comment-failed", {
      bubbles: true, composed: true, cancelable: true,
      detail: { thread: box.thread, code: result.code ?? null, error: result.error ?? null },
    }));
    return result;
  }
  // public-lane.js preserves the host's own `status` field, so every held row comes back
  // `pending`, with `comment.pending` set.
  const status = result.status === "pending" || result.comment?.pending === true ? "pending" : "published";
  if (status === "pending") {
    const list = readPending(box.thread);
    list.push({ id: result.comment?.id ?? null, parentId: input.parentId ?? null, name: input.name, body: input.body, author: "visitor" });
    writePending(box.thread, list);
  }
  await load(box);
  box.el.dispatchEvent(new CustomEvent("clay:comment-posted", { bubbles: true, composed: true, detail: { thread: box.thread, status } }));
  box.root.dispatchEvent(new CustomEvent("clay:comment", { bubbles: true, detail: { thread: box.thread, status } }));
  return result;
}

function render(box) {
  const { root, state } = box;
  root.replaceChildren();
  if (box.headless) {
    setShown(root, false, "block");
    return;
  }
  if (state.supported === false || state.code === "unknown-thread" || (!state.enabled && state.comments.length === 0)) {
    if (canEdit) root.append(text("p", [`color:${TOKENS.muted}`, "font-size:12.5px", "display:block", "padding:10px 14px", "margin:0"],
      NOTES[state.code] ?? COPY.editNote));
    setShown(root, canEdit, "block");
    return;
  }
  setShown(root, true, "block");
  const head = bevelSurface("header", ["display:flex", "align-items:baseline", "gap:10px", "padding:14px 18px 12px", "background:transparent", "border:0",
    `border-bottom:1px solid ${TOKENS.line}`, "box-shadow:none"]);
  if (box.heading) head.append(text("h2", ["font:600 20px/1.2 Georgia,'Times New Roman',serif", "margin:0"], box.heading));
  head.append(text("span", [`color:${TOKENS.muted}`, "font-size:12.5px"], COPY.count(state.count)));
  root.append(head);
  if (box.ownerBar) root.append(box.ownerBar);
  if (box.ownerFilter === "waiting") return;
  const list = bevelSurface("div", ["display:block", "background:transparent", "border:0", "box-shadow:none"]);
  const seen = new Set();
  for (const comment of state.comments) {
    seen.add(comment.id);
    for (const reply of comment.replies) seen.add(reply.id);
  }
  const pending = readPending(box.thread).filter((item) => !item.id || !seen.has(item.id));
  writePending(box.thread, pending);
  const top = new Set(state.comments.map((comment) => comment.id));
  const nested = new Map();
  const loose = [];
  for (const item of pending) {
    if (top.has(item.parentId)) {
      if (!nested.has(item.parentId)) nested.set(item.parentId, []);
      nested.get(item.parentId).push(commentItem(item, { reply: true, mine: true, pending: true }));
    } else loose.push(commentItem(item, { mine: true, pending: true }));
  }
  const onReply = state.enabled && !box.ownerLive ? (item, comment) => {
    if (item.querySelector("form")) return;
    const form = composer(box, { parent: comment, onDone: () => form.remove() });
    item.append(form);
  } : null;
  const ordered = box.order === "newest" ? [...state.comments].reverse() : state.comments;
  for (const comment of ordered) {
    const item = commentItem(comment, { onReply, extraReplies: nested.get(comment.id) ?? [] });
    list.append(box.decorate ? box.decorate(item, comment) ?? item : item);
  }
  for (const item of loose) list.append(item);
  root.append(list);
  if (state.next) {
    root.append(bevelButton(COPY.more, { variant: "quiet", small: true, onClick: () => load(box, { more: true }) }));
  }
  if (state.enabled) root.append(composer(box));
  else if (state.comments.length) root.append(text("p", [`color:${TOKENS.muted}`, "font-size:12.5px", "padding:10px 18px", "margin:0"], COPY.paused));
}

export async function load(box, { more = false } = {}) {
  if (canEdit && !(await takesVisitors())) {
    box.state = { ...box.state, supported: false, code: "no-visitors" };
    render(box);
    return box.state;
  }
  const after = more && box.state.next ? `&after=${encodeURIComponent(box.state.next)}` : "";
  // The dashboard shows an editor the page in a frame that answers only the person it is for.
  const result = await request(`public-comments?thread=${encodeURIComponent(box.thread)}${after}`, "GET", null, { credentials: canEdit ? "same-origin" : "omit" });
  if (result.unsupported) box.state.supported = false;
  else if (result.ok) {
    box.state = {
      supported: true, code: null, enabled: result.enabled === true, count: result.count ?? 0, next: result.next ?? null,
      comments: more ? [...box.state.comments, ...(result.comments ?? [])] : (result.comments ?? []),
    };
  } else box.state = { ...box.state, code: result.code ?? null };
  render(box);
  if (result.ok) {
    box.el.dispatchEvent(new CustomEvent("clay:comments-loaded", { bubbles: true, composed: true,
      detail: { thread: box.thread, count: box.state.count, comments: box.state.comments } }));
  }
  return box.state;
}

function mount(el) {
  if (boxes.has(el)) return;
  const thread = threadKeyOf(el.getAttribute("comments"));
  if (thread === null) return;
  const root = bevelSurface("section", [`border:1px solid ${TOKENS["line-2"]}`, "border-radius:0", "box-shadow:none", `background:${TOKENS.surface}`, "display:none"]);
  root.setAttribute("clay", "editor-ui");
  root.setAttribute("contenteditable", "false");
  root.setAttribute("aria-label", COPY.heading);
  el.append(root);
  const heading = el.getAttribute("data-heading");
  const box = { el, root, thread, state: { supported: null, code: null, enabled: false, count: 0, next: null, comments: [] },
    ownerBar: null, decorate: null, ownerFilter: "all", ownerLive: false,
    headless: el.getAttribute("comments-render") === "none",
    heading: heading === null ? COPY.heading : heading,
    placeholder: el.getAttribute("data-placeholder") || "",
    order: el.getAttribute("comments-order") === "newest" ? "newest" : "oldest" };
  boxes.set(el, box);
  load(box).then(() => {
    if ((canEdit || isOwner) && !isDraftMode && box.state.supported) {
      import("./comments-owner.js").then((owner) => owner.attach(box, { load, render })).catch(() => {});
    }
  });
}

export function refresh() {
  return Promise.all([...boxes.values()].map((box) => load(box)));
}

function scan(root = document) {
  if (root.nodeType === 1 && root.matches("[comments]")) mount(root);
  for (const el of root.querySelectorAll?.("[comments]") ?? []) mount(el);
}

if (typeof document !== "undefined") {
  const start = () => {
    scan();
    new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1) scan(node);
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
}

function boxFor(thread = "") {
  const key = threadKeyOf(thread);
  if (key === null) return null;
  for (const box of boxes.values()) if (box.thread === key) return box;
  return null;
}

const attempt = async (run) => {
  try { return await run(); } catch { return null; }
};

export const comments = {
  refresh,
  load: (thread = "") => attempt(() => {
    const box = boxFor(thread);
    return box ? load(box) : null;
  }),
  more: (thread = "") => attempt(() => {
    const box = boxFor(thread);
    return box ? load(box, { more: true }) : null;
  }),
  post: ({ thread = "", parentId = null, name = "", email = "", body = "" } = {}) => attempt(() => {
    const box = boxFor(thread);
    return box ? post(box, { parentId, name, email, body, clientId: newId() }) : null;
  }),
  count: (thread = "") => boxFor(thread)?.state.count ?? 0,
};
export default comments;
