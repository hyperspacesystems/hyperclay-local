import toast from "../ui/toast-lazy.js";
import { state as pmState } from "../vendor/prosemirror.vendor.js";
import { mountEditorUI } from "../ui/editor-ui.js";

// The control and its panel sit in one shadow root inside the page shell, so the page's
// CSS cannot restyle them. The page's --blockeditor-* tokens still reach them, and they keep
// the page's font and colour.
const STYLES = `
:host { font: inherit !important; color: inherit !important; }
.blockeditor-recover-root { display: contents; }
.blockeditor-recover { position: fixed; right: 16px; bottom: calc(16px + var(--blockeditor-recover-lift, 0px)); z-index: 20; min-height: 36px; padding: 0 14px; font: inherit; font-size: 14px; color: var(--blockeditor-ink); background: var(--blockeditor-pop-bg); border: 1px solid var(--blockeditor-chrome-line-rest); border-radius: 999px; cursor: pointer; }
.blockeditor-recover[hidden], .blockeditor-recover-panel[hidden] { display: none; }
.blockeditor-recover-panel { position: fixed; right: 16px; bottom: calc(64px + var(--blockeditor-recover-lift, 0px)); z-index: 21; width: min(380px, calc(100vw - 32px)); max-height: 60vh; overflow-y: auto; color: var(--blockeditor-ink); background: var(--blockeditor-pop-bg); border: 1px solid var(--blockeditor-chrome-line-rest); border-radius: var(--blockeditor-chrome-radius); padding: 8px; box-sizing: border-box; }
.blockeditor-recover-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 6px 8px; font-weight: 600; }
.blockeditor-recover-note { margin: 0 6px 8px; font-size: 13px; opacity: .72; }
.blockeditor-recover-row { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; align-items: center; min-height: 44px; padding: 8px 6px; border-top: 1px solid var(--blockeditor-chrome-line-rest); }
.blockeditor-recover-row.is-target { outline: 2px solid var(--blockeditor-accent, currentColor); outline-offset: -2px; }
.blockeditor-recover-meta { grid-column: 1; font-size: 12px; opacity: .72; }
.blockeditor-recover-text { grid-column: 1; overflow-wrap: anywhere; }
.blockeditor-recover-text mark { background: var(--blockeditor-mark-bg, rgba(255, 214, 102, .45)); color: inherit; border-radius: 2px; }
.blockeditor-recover-row button, .blockeditor-recover-head button { grid-column: 2; grid-row: 1 / span 2; min-height: 36px; padding: 0 12px; font: inherit; font-size: 14px; color: inherit; background: transparent; border: 1px solid var(--blockeditor-chrome-line-rest); border-radius: var(--blockeditor-chrome-radius); cursor: pointer; }
.blockeditor-recover-row button:disabled { opacity: .5; cursor: default; }
.blockeditor-recover-actions { grid-column: 2; grid-row: 1 / span 2; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
@media (max-width: 560px) {
  .blockeditor-recover { top: 12px; bottom: auto; min-height: 44px; }
  .blockeditor-recover-panel { left: 0; right: 0; bottom: 0; width: 100%; max-height: 70vh; border-radius: var(--blockeditor-chrome-radius) var(--blockeditor-chrome-radius) 0 0; }
  .blockeditor-recover-row button, .blockeditor-recover-head button { min-height: 44px; }
}
`;

const TYPE_LABELS = { heading: "Heading", list_item: "List item", toggle: "Toggle", quote: "Quote", code_block: "Code", callout: "Callout", table: "Table", image: "Image" };
const PREVIEW_LIMIT = 280;
export const REPLACED_NOTE = "Unsaved text you typed before the page changed outside the editor is stored only in this browser.";
export const REPLACED_META = "Unsaved text";
export const DOWNLOAD_LABEL = "Download your copy";
export const DISMISS_LABEL = "Discard";
const CHIP = "[data-clay-indicator]";
const CHIP_GAP = 8;

const el = (doc, tag, className, attrs = {}) => {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};


function previewOf(doc, record) {
  const out = el(doc, "div", "blockeditor-recover-text");
  let used = 0;
  for (const block of record.blocks) {
    for (const run of block.runs) {
      if (run.kind !== "text" || used >= PREVIEW_LIMIT) continue;
      const text = run.text.slice(0, PREVIEW_LIMIT - used);
      used += text.length;
      out.append(run.displaced ? Object.assign(doc.createElement("mark"), { textContent: text }) : doc.createTextNode(text));
    }
    if (used < PREVIEW_LIMIT && block !== record.blocks[record.blocks.length - 1]) out.append(doc.createTextNode(" / "));
  }
  if (!out.textContent) out.textContent = "(no text)";
  return out;
}

function authorsOf(record) {
  const out = new Set();
  for (const block of record.blocks) for (const run of block.runs) if (run.displaced) out.add(run.author ?? null);
  return [...out];
}

function copyPreview(doc, row) {
  const out = el(doc, "div", "blockeditor-recover-text");
  out.textContent = row.blocks.map((block) => block.text.replace(/\n/g, " / ")).join(" / ").slice(0, PREVIEW_LIMIT) || "(no text)";
  return out;
}

const clock = (at) => {
  const time = new Date(at);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(time.getHours())}:${pad(time.getMinutes())}`;
};

/**
 * Put kept words back as new paragraphs, each after the block that came before it, or at
 * the end when that block is gone, in one transaction of the person's own history.
 *
 * @param {Object} view - the editor's view
 * @param {Array<{id: ?string, text: string, after: ?string}>} blocks
 * @returns {boolean} whether anything was placed
 */
export function placeWords(view, blocks) {
  const { schema } = view.state;
  const tr = view.state.tr;
  const placed = new Map();
  let last = null;
  for (const block of blocks) {
    const lines = String(block.text ?? "").split("\n").filter(Boolean);
    if (!lines.length) continue;
    let at = placed.get(block.after) ?? null;
    if (at === null && block.after) tr.doc.forEach((node, pos) => { if (at === null && node.attrs.id === block.after) at = pos + node.nodeSize; });
    if (at === null) at = block.after == null ? 0 : tr.doc.content.size;
    const nodes = lines.map((line) => schema.nodes.paragraph.create(null, schema.text(line)));
    const size = nodes.reduce((sum, node) => sum + node.nodeSize, 0);
    tr.insert(at, nodes);
    for (const [id, pos] of placed) if (pos >= at) placed.set(id, pos + size);
    if (block.id) placed.set(block.id, at + size);
    last = at + size;
  }
  if (last === null) return false;
  tr.setSelection(pmState.Selection.near(tr.doc.resolve(last - 1), -1));
  view.dispatch(tr.scrollIntoView());
  return true;
}

export function focusBlock(view, id) {
  let at = null;
  view.state.doc.forEach((node, pos) => { if (at === null && node.attrs.id === id) at = node.isTextblock ? pos + 1 : pos; });
  if (at === null) return false;
  view.dispatch(view.state.tr.setSelection(pmState.Selection.near(view.state.doc.resolve(at))).scrollIntoView());
  view.focus();
  return true;
}

export function createRecoverList({ binding, mount, view = null, ownTokens = [], onRestored = () => {}, onStale = () => {} }) {
  const doc = mount.ownerDocument;
  const own = new Set(ownTokens.filter(Boolean));
  const button = el(doc, "button", "blockeditor-recover", { type: "button", "aria-haspopup": "dialog", "aria-expanded": "false" });
  const panel = el(doc, "div", "blockeditor-recover-panel", { role: "dialog", "aria-label": "Recover changes" });
  button.hidden = true;
  panel.hidden = true;
  const content = el(doc, "div", "blockeditor-recover-root");
  content.append(button, panel);
  const ui = mountEditorUI({ name: "blockeditor-recover", content, css: [STYLES], parent: mount });

  let snapshot = { recoverable: [], notices: [] };
  let copies = null;
  let copyRows = [];
  let offCopies = null;
  let target = null;
  const total = () => snapshot.recoverable.length + copyRows.length;

  const who = (tokens) => {
    if (tokens.some((token) => own.has(token))) return tokens.length > 1 ? "You and others" : "You";
    return tokens.some((token) => token !== null) ? "Another editor" : "An earlier edit";
  };

  const close = () => {
    panel.hidden = true;
    target = null;
    button.setAttribute("aria-expanded", "false");
  };

  const restore = (record) => {
    let result;
    try {
      result = binding.restore(record.source, record.revision);
    } catch (error) {
      console.error("[clay] Restore failed:", error);
      toast("This change could not be restored.", "error");
      return { status: "failed" };
    }
    if (result.status === "restored" || result.status === "resolved") onRestored(result.id);
    else if (result.status === "stale") onStale(result);
    return result;
  };

  // One action on a kept copy at a time: its row's buttons wait while it runs, also when the
  // panel draws the row again meanwhile (a refresh that lands before the action ends).
  const acting = new Set();
  const act = (id, buttons, run) => async () => {
    if (acting.has(id)) return;
    acting.add(id);
    for (const button of buttons) button.disabled = true;
    try {
      await run();
    } catch (error) {
      console.error("[clay] Recover action failed:", error);
    } finally {
      acting.delete(id);
      for (const button of buttons) button.disabled = false;
    }
  };

  const copyRow = (row) => {
    const node = el(doc, "div", "blockeditor-recover-row", { "data-copy": String(row.id) });
    const meta = el(doc, "div", "blockeditor-recover-meta");
    meta.textContent = `${REPLACED_META} · ${clock(row.at)}`;
    const actions = el(doc, "div", "blockeditor-recover-actions");
    const buttons = [];
    const button = (label, run) => {
      const action = el(doc, "button", "", { type: "button" });
      action.textContent = label;
      buttons.push(action);
      action.disabled = acting.has(String(row.id));
      action.addEventListener("click", act(String(row.id), buttons, run));
      actions.append(action);
    };
    if (view && !view.isDestroyed && view.editable) {
      button("Restore", async () => {
        if (view.isDestroyed || !view.editable || !placeWords(view, row.blocks)) return;
        view.focus();
        await copies.dismiss(row);
      });
    }
    if (row.html) button(DOWNLOAD_LABEL, () => copies.download(row));
    button(DISMISS_LABEL, () => copies.dismiss(row));
    node.append(meta, copyPreview(doc, row), actions);
    return node;
  };

  const draw = () => {
    panel.replaceChildren();
    const head = el(doc, "div", "blockeditor-recover-head");
    head.append(doc.createTextNode("Recover changes"));
    const done = el(doc, "button", "", { type: "button" });
    done.textContent = "Close";
    done.addEventListener("click", () => { close(); button.focus(); });
    head.append(done);
    panel.append(head);
    if (snapshot.recoverable.length) {
      const note = el(doc, "p", "blockeditor-recover-note");
      note.textContent = "Text typed while its block was moved or removed. Restore puts it back as a new block.";
      panel.append(note);
    }
    for (const record of snapshot.recoverable) {
      const row = el(doc, "div", "blockeditor-recover-row", { "data-source": record.source });
      if (record.source === target) row.classList.add("is-target");
      const meta = el(doc, "div", "blockeditor-recover-meta");
      meta.textContent = `${TYPE_LABELS[record.type] ?? "Paragraph"} · ${who(authorsOf(record))}`;
      const action = el(doc, "button", "", { type: "button" });
      action.textContent = "Restore";
      action.addEventListener("click", () => restore(record));
      row.append(meta, previewOf(doc, record), action);
      panel.append(row);
    }
    if (copyRows.length) {
      const note = el(doc, "p", "blockeditor-recover-note");
      note.textContent = REPLACED_NOTE;
      panel.append(note);
      for (const row of copyRows) panel.append(copyRow(row));
    }
  };

  const open = (source = null) => {
    if (!total()) return;
    copies?.refresh();
    target = source;
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    draw();
    const rows = [...panel.querySelectorAll(".blockeditor-recover-row")];
    const focus = (rows.find((row) => row.dataset.source === source) ?? rows[0])?.querySelector("button");
    focus?.focus();
  };

  // The save chip shares this corner: while it shows, the control and its panel stand on it.
  const lift = () => {
    const chip = doc.querySelector(CHIP);
    const height = chip?.dataset.state ? Math.ceil(chip.getBoundingClientRect().height) + CHIP_GAP : 0;
    content.style.setProperty("--blockeditor-recover-lift", `${height}px`);
  };
  const chipWatch = new MutationObserver((records) => {
    if (records.some((record) => record.target.matches?.(CHIP))) lift();
  });
  chipWatch.observe(doc.body, { subtree: true, attributes: true, attributeFilter: ["data-state"] });

  const refreshView = () => {
    const count = total();
    button.hidden = count === 0;
    button.textContent = `Recover changes (${count})`;
    lift();
    if (!count) close();
    else if (!panel.hidden) draw();
  };

  const update = (next) => {
    snapshot = next;
    refreshView();
  };

  const attachCopies = (source) => {
    offCopies?.();
    copies = source;
    offCopies = source.subscribe((rows) => {
      copyRows = rows;
      refreshView();
    });
  };

  button.addEventListener("click", () => (panel.hidden ? open() : close()));
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close();
    button.focus();
  });
  const off = binding.subscribeRecovery(update);

  return {
    open,
    close,
    restore,
    attachCopies,
    get count() { return total(); },
    destroy() {
      off();
      offCopies?.();
      chipWatch.disconnect();
      ui.remove();
    },
  };
}
