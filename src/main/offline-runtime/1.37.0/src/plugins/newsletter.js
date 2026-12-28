/**
 * newsletter.js — site newsletter signups on Hyperclay.
 *
 *   <form newsletter><input type="email" name="email" required><button>Subscribe</button></form>
 *   <div newsletter></div>        (the plugin draws a small signup form inside)
 *
 * A `<form newsletter>` keeps its own markup: the plugin adds only a hidden honeypot and a status
 * line, both `clay="editor-ui"`, so neither is saved. Submitting posts `/_/subscribe` without
 * cookies, with the page's utm_* values, and answers "check your inbox" whatever the address was.
 * `newsletter-tags="a,b"` on the form or div tags every signup from it.
 *
 * Events on the form (or the div): `clay:newsletter-subscribed` with `detail.status`, and the
 * cancelable `clay:newsletter-failed` with `detail.code` and `detail.error`; prevent it to show
 * your own message. Owners and editors see a short note when signups are not live on this host.
 */
import { canEdit } from "../core/is-edit-mode.js";
import { request, takesVisitors, warmFormToken } from "./public-lane.js";
import { bevelButton, bevelInput, bevelSurface, bevelText, setShown } from "../ui/bevel-controls.js";
import { TOKENS } from "../ui/bevel.js";

export const COPY = {
  email: "Email address",
  subscribe: "Subscribe",
  subscribing: "Subscribing…",
  checkInbox: "Check your inbox to confirm your subscription.",
  invalid: "Enter a valid email address.",
  rateLimited: "Too many signups right now. Try again in a few minutes.",
  offline: "Could not reach the server. Check your connection and try again.",
  unavailable: "Signups are not available on this page right now.",
  notLive: "<form newsletter> · Signups go live when hosted on a Hyperclay Personal or Maker plan with a newsletter set up in the dashboard.",
  noVisitors: "<form newsletter> · This site does not take signups. Only people who can edit see this note.",
  whilePrivate: "<form newsletter> · Nobody can sign up here while this HTML file is private. Make it public in Share.",
  notReady: "<form newsletter> · Signups are saved now. Confirmation emails send once your sending domain is verified in Newsletters.",
};

const HONEYPOT = "contact-me-by-fax-only";
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
const HIDE = "position:absolute!important;left:-9999px!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;";
const mounted = new WeakSet();
let hint = null;

function editorUi(el) {
  el.setAttribute("clay", "editor-ui");
  el.setAttribute("contenteditable", "false");
  return el;
}

export function signupUtm(search = typeof location === "undefined" ? "" : location.search) {
  const params = new URLSearchParams(search);
  const found = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key);
    if (value) found[key] = value.slice(0, 100);
  }
  return Object.keys(found).length ? found : null;
}

function tagsOf(el) {
  return (el.getAttribute("newsletter-tags") || el.getAttribute("data-tags") || "").split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean).slice(0, 10);
}

function messageFor(result) {
  if (result.offline) return COPY.offline;
  if (result.code === "invalid") return result.error || COPY.invalid;
  if (result.code === "rate-limited") return COPY.rateLimited;
  if (result.code === "list-full") return result.error || COPY.unavailable;
  return COPY.unavailable;
}

function statusLine(host) {
  const line = editorUi(bevelText("p", ["margin:8px 0 0", "font-size:13px", `color:${TOKENS["ink-2"]}`], ""));
  line.setAttribute("role", "status");
  setShown(line, false);
  host.append(line);
  return line;
}

function honeypotFor(form) {
  const input = editorUi(document.createElement("input"));
  input.type = "text";
  input.name = HONEYPOT;
  input.tabIndex = -1;
  input.setAttribute("autocomplete", "off");
  input.setAttribute("aria-hidden", "true");
  input.setAttribute("style", HIDE);
  form.append(input);
  return input;
}

// Posts one signup and tells the page what happened. Never throws.
export async function subscribe(el, { email, name = null, honeypot = "", tags = [] }) {
  const result = await request("subscribe", "POST", {
    email, ...(name ? { name } : {}), tags: [...new Set([...tagsOf(el), ...tags])].slice(0, 10), signupUtm: signupUtm(), [HONEYPOT]: honeypot,
  });
  if (result.ok) {
    el.dispatchEvent(new CustomEvent("clay:newsletter-subscribed", { bubbles: true, composed: true, detail: { status: result.status ?? "check-inbox" } }));
  } else {
    const failed = new CustomEvent("clay:newsletter-failed", {
      bubbles: true, composed: true, cancelable: true,
      detail: { code: result.code ?? null, error: result.error ?? null, offline: result.offline === true, unsupported: result.unsupported === true },
    });
    result.shown = !el.dispatchEvent(failed);
  }
  return result;
}

function wire({ el, form, emailInput, nameInput, submit, label }) {
  const honeypot = honeypotFor(form);
  const status = statusLine(el === form ? form : el);
  let busy = false;
  emailInput.addEventListener("focus", () => warmFormToken(), { once: true });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const email = emailInput.value.trim();
    if (!email) return emailInput.focus();
    busy = true;
    submit?.setDisabled?.(true);
    submit?.setLabel?.(COPY.subscribing);
    if (submit instanceof HTMLButtonElement || submit instanceof HTMLInputElement) submit.disabled = true;
    try {
      const result = await subscribe(el, { email, name: nameInput?.value.trim() || null, honeypot: honeypot.value });
      if (result.ok) {
        emailInput.value = "";
        status.textContent = el.getAttribute("newsletter")?.trim() || result.message || COPY.checkInbox;
        setShown(status, true);
      } else if (!result.shown) {
        status.textContent = messageFor(result);
        setShown(status, true);
      }
    } finally {
      busy = false;
      submit?.setDisabled?.(false);
      submit?.setLabel?.(label);
      if (submit instanceof HTMLButtonElement || submit instanceof HTMLInputElement) submit.disabled = false;
    }
  });
}

function drawFields(host) {
  const emailInput = bevelInput("input");
  emailInput.type = "email";
  emailInput.name = "email";
  emailInput.required = true;
  emailInput.autocomplete = "email";
  emailInput.placeholder = COPY.email;
  emailInput.setAttribute("aria-label", COPY.email);
  emailInput.style.flex = "1 1 220px";
  const submit = bevelButton(COPY.subscribe, { variant: "primary" });
  submit.type = "submit";
  host.append(emailInput, submit);
  return { emailInput, submit };
}

const ROW = ["display:flex", "flex-wrap:wrap", "gap:8px", "align-items:center", "background:transparent", "border:0", "box-shadow:none"];

function drawForm(el) {
  const root = editorUi(bevelSurface("div", ["display:block", "background:transparent", "border:0", "box-shadow:none"]));
  const form = bevelSurface("form", ROW);
  const { emailInput, submit } = drawFields(form);
  root.append(form);
  el.append(root);
  return { form, emailInput, submit };
}

// An empty `<form newsletter>` keeps its own element as the form: the controls go straight
// into it, since a `<form>` cannot hold another `<form>`.
function drawIntoForm(el) {
  const box = editorUi(bevelSurface("div", ROW));
  const { emailInput, submit } = drawFields(box);
  el.append(box);
  return { emailInput, submit };
}

async function editHint(el) {
  if (!canEdit) return;
  // The dashboard shows the page in a frame that answers only the person it is for, so this question names them.
  hint ??= takesVisitors().then((open) => (open ? request("subscribe", "GET", null, { credentials: "same-origin" }) : { ok: false, code: "no-visitors" }));
  const state = await hint;
  if (state.ok && state.enabled && state.ready) return;
  const missing = { "no-visitors": COPY.noVisitors, "not-found": COPY.whilePrivate }[state.code] ?? COPY.notLive;
  const note = editorUi(bevelText("p", ["display:block", "margin:6px 0 0", "font-size:12.5px", `color:${TOKENS.muted}`],
    state.ok && state.enabled ? COPY.notReady : missing));
  note.setAttribute("data-clay-newsletter-hint", "1");
  if (el.nextElementSibling?.getAttribute?.("data-clay-newsletter-hint") === "1") el.nextElementSibling.remove();
  el.after(note);
}

function mount(el) {
  if (mounted.has(el)) return;
  mounted.add(el);
  if (el instanceof HTMLFormElement) {
    const emailInput = el.querySelector('input[type="email"], input[name="email"]');
    if (emailInput) {
      const submit = el.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
      wire({ el, form: el, emailInput, nameInput: el.querySelector('input[name="name"]'), submit, label: submit?.textContent ?? "" });
    } else {
      const { emailInput: drawn, submit } = drawIntoForm(el);
      wire({ el, form: el, emailInput: drawn, nameInput: null, submit, label: COPY.subscribe });
    }
  } else {
    const { form, emailInput, submit } = drawForm(el);
    wire({ el, form, emailInput, nameInput: null, submit, label: COPY.subscribe });
  }
  void editHint(el);
}

function scan(root = document) {
  if (root.nodeType === 1 && root.matches("[newsletter]")) mount(root);
  for (const el of root.querySelectorAll?.("[newsletter]") ?? []) mount(el);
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

// For pages that build their own signup UI: `clay.newsletter.subscribe(email, { name, tags })`.
// Events fire on the first [newsletter] element, or on <body> when there is none.
export const newsletter = {
  subscribe(emailOrOpts, opts = {}) {
    const payload = typeof emailOrOpts === "object" && emailOrOpts !== null
      ? { email: emailOrOpts.email, name: emailOrOpts.name ?? null, tags: emailOrOpts.tags ?? [] }
      : { email: emailOrOpts, name: opts.name ?? null, tags: opts.tags ?? [] };
    return subscribe(document.querySelector("[newsletter]") ?? document.body, payload);
  },
  utm: () => signupUtm(),
};
export default newsletter;
