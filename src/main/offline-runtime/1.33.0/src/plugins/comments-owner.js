/**
 * comments-owner.js — the moderation strip comments.js loads for owners and editors only.
 * It reads the page's queue with the session cookie and quietly does nothing when the host says
 * this person cannot moderate (401, 402, 403) or does not serve comments.
 */
import { request } from "./public-lane.js";
import { bevelButton, bevelInput, bevelSurface, bevelText, setShown } from "../ui/bevel-controls.js";
import { FONT_MONO, TOKENS } from "../ui/bevel.js";

export const COPY = {
  all: (n) => `All (${n})`,
  waiting: (n) => `Waiting (${n})`,
  label: "Owner moderation",
  autoClean: "Auto-publish clean",
  holdAll: "Hold all for review",
  approve: "Approve",
  hide: "Hide",
  delete: "Delete",
  replyAsAuthor: "Reply as Author",
  replyPlaceholder: (name) => `Approve and reply publicly as ${name} (Author)…`,
  approveAndReply: "Approve and reply",
  cancel: "Cancel",
  held: { link: "Held: link detected", signals: "Held: automated signals", "pre-moderate": "Held: review all", name: "Held: matches author name" },
  failed: "Could not save that change. Try again.",
};

const CREDENTIALS = { credentials: "include" };
const MODERATE = "public-comments-moderate";
const ACTION = "public-comments-moderate-action";

const text = (tag, rules, value) => bevelText(tag, ["white-space:pre-wrap", "overflow-wrap:anywhere", ...rules], value);

function segment(label, active, onClick) {
  const button = bevelButton(label, { variant: active ? "primary" : "quiet", small: true, onClick });
  button.setAttribute("aria-pressed", active ? "true" : "false");
  return button;
}

export async function attach(box, { load, render }) {
  const owner = { filter: "all", queue: [], live: false, canEdit: false, mode: "auto-clean", modeSource: "default" };
  box.ownerFilter = owner.filter;
  box.ownerLive = false;
  box.decorate = decorate;

  async function readQueue() {
    const result = await request(`${MODERATE}?thread=${encodeURIComponent(box.thread)}&status=pending`, "GET", null, CREDENTIALS);
    if (!result.ok) return false;
    Object.assign(owner, { queue: result.comments ?? [], live: result.live === true, canEdit: result.canEdit === true, mode: result.mode, modeSource: result.modeSource, you: result.you ?? null });
    return true;
  }

  async function act(body) {
    const result = await request(ACTION, "POST", body, CREDENTIALS);
    if (!result.ok) window.clay?.toast?.(result.error || COPY.failed, "error");
    else {
      box.el.dispatchEvent(new CustomEvent("clay:comment-moderated", { bubbles: true, composed: true,
        detail: { thread: box.thread, op: body.op, ids: body.ids ?? [] } }));
    }
    await readQueue();
    await load(box);
    redraw();
    return result.ok;
  }

  function queueItem(comment) {
    const item = bevelSurface("article", ["display:flex", "flex-direction:column", "gap:6px", "padding:12px 18px", "border:0", "border-radius:0", "box-shadow:none",
      `border-bottom:1px solid ${TOKENS.line}`, `background:color-mix(in srgb, ${TOKENS["brass-soft"]} 36%, ${TOKENS.surface})`]);
    const who = bevelSurface("div", ["display:flex", "flex-wrap:wrap", "align-items:center", "gap:8px", "background:transparent", "border:0", "box-shadow:none"]);
    who.append(text("strong", ["font-weight:600", "font-size:13.5px"], comment.name));
    if (comment.email) who.append(text("span", [`color:${TOKENS.muted}`, `font:12px/1.4 ${FONT_MONO}`], comment.email));
    if (comment.pendingReason) who.append(text("span", [`color:${TOKENS.brass}`, `font:500 10.5px/1.4 ${FONT_MONO}`], COPY.held[comment.pendingReason] ?? ""));
    const actions = bevelSurface("div", ["display:flex", "flex-wrap:wrap", "gap:6px", "background:transparent", "border:0", "box-shadow:none"]);
    const approve = bevelButton(COPY.approve, { variant: "primary", small: true, onClick: () => act({ op: "approve", ids: [comment.id] }) });
    approve.setDisabled(!owner.live);
    actions.append(approve,
      bevelButton(COPY.hide, { variant: "quiet", small: true, onClick: () => act({ op: "reject", ids: [comment.id] }) }),
      bevelButton(COPY.delete, { variant: "danger", small: true, onClick: () => act({ op: "delete", ids: [comment.id] }) }));
    if (owner.canEdit && owner.live && comment.parentId === null) {
      actions.append(bevelButton(COPY.replyAsAuthor, { variant: "quiet", small: true, onClick: () => openReply(item, comment) }));
    }
    item.append(who, text("p", ["font-size:13.5px", "line-height:1.55", "margin:0"], comment.body), actions);
    return item;
  }

  function openReply(item, comment, { approveParent = true } = {}) {
    if (item.querySelector("textarea")) return;
    const area = bevelInput("textarea");
    area.rows = 2;
    area.placeholder = COPY.replyPlaceholder(owner.you || "Author");
    area.style.setProperty("field-sizing", "content", "important");
    const row = bevelSurface("div", ["display:flex", "gap:6px", "justify-content:flex-end", "background:transparent", "border:0", "box-shadow:none"]);
    let busy = false;
    const send = bevelButton(approveParent ? COPY.approveAndReply : COPY.replyAsAuthor, { variant: "primary", small: true,
      onClick: async () => {
        if (busy) return;
        busy = true;
        send.setDisabled(true);
        const ok = await act({ op: "reply", parentId: comment.id, body: area.value, ...(approveParent ? { approveParent: true } : {}) });
        busy = false;
        if (!ok) { send.setDisabled(false); return; }
        area.remove();
        row.remove();
      } });
    row.append(bevelButton(COPY.cancel, { variant: "quiet", small: true, onClick: () => { area.remove(); row.remove(); } }), send);
    item.append(area, row);
    area.focus();
  }

  function decorate(item, comment) {
    const actions = bevelSurface("div", ["display:flex", "flex-wrap:wrap", "gap:6px", "justify-content:flex-end", "background:transparent", "border:0", "box-shadow:none"]);
    actions.append(
      bevelButton(COPY.hide, { variant: "quiet", small: true, onClick: () => act({ op: "reject", ids: [comment.id] }) }),
      bevelButton(COPY.delete, { variant: "danger", small: true, onClick: () => act({ op: "delete", ids: [comment.id] }) }));
    if (owner.canEdit && owner.live) {
      actions.append(bevelButton(COPY.replyAsAuthor, { variant: "quiet", small: true, onClick: () => openReply(item, comment, { approveParent: false }) }));
    }
    item.append(actions);
    return item;
  }

  function policySelect() {
    const select = bevelInput("select", { rules: [
      "appearance:none", "field-sizing:content", "width:auto", "min-inline-size:180px", "block-size:auto", "padding:6px 30px 6px 10px", "line-height:20px",
      "background-image:linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%)",
      "background-position:calc(100% - 16px) 50%, calc(100% - 12px) 50%", "background-size:4px 4px, 4px 4px", "background-repeat:no-repeat",
    ] });
    for (const [value, label] of [["auto-clean", COPY.autoClean], ["pre-moderate-all", COPY.holdAll]]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.append(option);
    }
    select.value = owner.mode;
    select.disabled = !owner.canEdit || !owner.live;
    select.addEventListener("change", () => act({ op: "mode", scope: "page", mode: select.value }));
    return select;
  }

  function policyField() {
    const field = bevelSurface("label", ["display:flex", "flex-direction:column", "gap:4px", "margin-left:auto", "padding:0", "background:transparent", "border:0", "border-radius:0", "box-shadow:none"]);
    field.append(text("span", [`color:${TOKENS.muted}`, "font-size:12px"], COPY.label), policySelect());
    return field;
  }

  function bar() {
    const strip = bevelSurface("div", ["display:flex", "flex-wrap:wrap", "align-items:flex-end", "gap:6px", "min-block-size:34px", "padding:8px 14px", "border:0", "border-radius:0", "box-shadow:none",
      `border-bottom:1px solid ${TOKENS.line}`, `background:${TOKENS.ground}`]);
    strip.append(
      segment(COPY.all(box.state.count + owner.queue.length), owner.filter === "all", () => { owner.filter = "all"; redraw(); }),
      segment(COPY.waiting(owner.queue.length), owner.filter === "waiting", () => { owner.filter = "waiting"; redraw(); }),
      policyField(),
    );
    return strip;
  }

  function redraw() {
    box.ownerFilter = owner.filter;
    box.ownerLive = owner.canEdit && owner.live;
    box.ownerBar = bevelSurface("div", ["display:block", "border:0", "box-shadow:none", "background:transparent"]);
    box.ownerBar.append(bar());
    if (owner.filter === "waiting" || owner.queue.length) for (const comment of owner.queue) box.ownerBar.append(queueItem(comment));
    setShown(box.ownerBar, true, "block");
    render(box);
  }

  if (!(await readQueue())) return;
  redraw();
}
