import {
  bevelBox,
  bevelButton,
  bevelText,
} from "../ui/bevel-controls.js";
import { bevelDialog, dismissOf } from "../ui/bevel-dialog.js";
import { FONT_MONO, FONT_SANS, TOKENS } from "../ui/bevel.js";
import { mountEditorUI } from "../ui/editor-ui.js";
import { resolveTheme } from "../ui/theme.js";

// The menu moved to src/ui/bevel-menu.js, where the blocks layer shares it.
export { SWATCHES, createMenu } from "../ui/bevel-menu.js";

export function mountSheetDialog(doc, shell, { title, confirmLabel, confirmVariant = "primary", onConfirm, onCancel, getReturnFocus, container = null }) {
  shell.root.setAttribute("sap-ignore", "");
  shell.heading.textContent = title;
  shell.panel.setAttribute("aria-label", title);

  const buttonOpts = { theme: shell.theme, parts: ["dialog.button"], labelParts: ["dialog.buttonLabel"] };
  const cancelBtn = bevelButton("Cancel", { ...buttonOpts, onClick: () => settle(false) });
  const confirmBtn = bevelButton(confirmLabel, { variant: confirmVariant, ...buttonOpts });
  confirmBtn.type = "submit";
  shell.footer.append(cancelBtn, confirmBtn);

  let done = false;
  let pressedBackdrop = false;

  const focusables = () =>
    [...shell.panel.querySelectorAll('input:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex="0"]')].filter(
      (el) => !el.hidden && el.getAttribute("aria-disabled") !== "true",
    );

  function onKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      settle(false);
      return;
    }
    if (event.key === "Tab") {
      const nodes = focusables();
      if (!nodes.length) return;
      event.stopPropagation();
      const active = shell.panel.getRootNode()?.activeElement ?? doc.activeElement;
      const idx = nodes.indexOf(active);
      if (idx === -1) {
        event.preventDefault();
        nodes[0].focus();
      } else if (event.shiftKey && idx === 0) {
        event.preventDefault();
        nodes[nodes.length - 1].focus();
      } else if (!event.shiftKey && idx === nodes.length - 1) {
        event.preventDefault();
        nodes[0].focus();
      }
    }
  }

  let detach = null;
  function finish() {
    if (done) return false;
    done = true;
    doc.removeEventListener("keydown", onKeyDown, true);
    detach?.();
    detach = null;
    return true;
  }

  function settle(confirmed) {
    if (!finish()) return;
    getReturnFocus?.()?.focus?.();
    if (confirmed) onConfirm?.();
    else onCancel?.();
  }

  shell.close?.addEventListener("click", () => settle(false));
  shell.panel.addEventListener("submit", (event) => {
    event.preventDefault();
    settle(true);
  });
  shell.overlay.addEventListener("mousedown", (event) => {
    pressedBackdrop = event.target === shell.overlay;
  });
  shell.overlay.addEventListener("click", (event) => {
    if (pressedBackdrop && event.target === shell.overlay) settle(false);
    pressedBackdrop = false;
  });
  doc.addEventListener("keydown", onKeyDown, true);
  dismissOf.set(shell.root, () => settle(false));

  shell.root.setAttribute("aria-hidden", "false");
  if (container) {
    container.append(shell.root);
    detach = () => shell.root.remove();
  } else {
    const mounted = mountEditorUI({
      name: "sheet-dialog",
      content: shell.root,
      parent: doc.body,
      attributes: { "sap-ignore": "" },
    });
    detach = () => mounted.remove();
  }

  return { shell, confirmBtn, cancelBtn, close: () => settle(false) };
}

export function openMergeKeepDialog({ doc = document, theme = resolveTheme({ live: true }), items, totalCount, onConfirm, onCancel, getReturnFocus, container = null }) {
  const shell = bevelDialog({ zIndex: "2147483001", width: "420px", closable: true, titled: true, theme });
  const stack = bevelBox("div", ["display:flex", "flex-direction:column", "gap:10px"], { theme });
  const intro = bevelText("div", [
    `font:400 13.5px/1.45 ${FONT_SANS}`,
    `color:${TOKENS["ink-2"]}`,
  ], "Multiple cells contain values. Choose which value to keep in the merged cell:", { theme });
  stack.append(intro);

  const list = bevelBox("div", ["display:flex", "flex-direction:column", "gap:6px"], { theme });
  list.setAttribute("role", "radiogroup");
  const choices = [];
  let picked = 0;
  let handle = null;
  const paintChoice = (idx) => {
    picked = idx;
    choices.forEach((btn, i) => btn.setAttribute("aria-checked", i === idx ? "true" : "false"));
  };
  items.slice(0, 5).forEach((entry, idx) => {
    const row = bevelButton("", {
      small: true,
      variant: "quiet",
      theme,
      onClick: () => paintChoice(idx),
      extra: [
        "display:flex",
        "align-items:center",
        "gap:8px",
        "width:100%",
        "height:auto",
        "min-height:32px",
        "padding:6px 10px",
        "justify-content:flex-start",
        `background:${TOKENS.sunk}`,
        `border:1px solid ${TOKENS["line-2"]}`,
        `font:500 13px/1.35 ${FONT_SANS}`,
        `color:${TOKENS.ink}`,
      ],
      labelExtra: [
        "display:flex",
        "align-items:center",
        "gap:8px",
        "width:100%",
        "justify-content:flex-start",
      ],
    });
    row.setAttribute("role", "radio");
    row.setAttribute("aria-checked", idx === 0 ? "true" : "false");
    row.setAttribute("aria-label", `${entry.ref}, ${entry.text}`);
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        paintChoice(idx);
        handle?.confirmBtn.click();
      } else if (event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        paintChoice(idx);
      } else if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault();
        event.stopPropagation();
        choices[(idx + 1) % choices.length]?.focus();
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault();
        event.stopPropagation();
        choices[(idx - 1 + choices.length) % choices.length]?.focus();
      }
    });
    const refBadge = bevelText("span", [
      `font:600 11.5px/1 ${FONT_MONO}`,
      "font-variant-numeric:tabular-nums",
      `color:${TOKENS.muted}`,
    ], entry.ref, { theme, role: "mutedText" });
    const valText = bevelText("span", [
      `font:500 13px/1.35 ${FONT_SANS}`,
      `color:${TOKENS.ink}`,
      "overflow:hidden",
      "text-overflow:ellipsis",
      "white-space:nowrap",
    ], entry.text, { theme });
    row.firstChild.append(refBadge, valText);
    choices.push(row);
    list.append(row);
  });
  stack.append(list);

  const extra = totalCount - Math.min(5, items.length);
  if (extra > 0) {
    const more = bevelText("div", [
      `font:400 12.5px/1.4 ${FONT_SANS}`,
      `color:${TOKENS.muted}`,
    ], `and ${extra} more`, { theme, role: "mutedText" });
    more.setAttribute("data-merge-more", "");
    stack.append(more);
  }
  shell.body.append(stack);

  handle = mountSheetDialog(doc, shell, {
    title: "Merge cells",
    confirmLabel: "Merge",
    confirmVariant: "primary",
    onConfirm: () => onConfirm?.(items[picked]),
    onCancel,
    getReturnFocus,
    container,
  });
  (choices[0] ?? handle.confirmBtn).focus();
  return handle;
}

export function openDeleteTabDialog({ doc = document, theme = resolveTheme({ live: true }), tabName, onConfirm, onCancel, getReturnFocus, container = null }) {
  const shell = bevelDialog({ zIndex: "2147483001", width: "400px", closable: true, titled: true, theme });
  const msg = bevelText("div", [
    `font:400 13.5px/1.5 ${FONT_SANS}`,
    `color:${TOKENS["ink-2"]}`,
  ], `Delete "${tabName}" from this workbook?`, { theme });
  shell.body.append(msg);

  const handle = mountSheetDialog(doc, shell, {
    title: `Delete "${tabName}"?`,
    confirmLabel: "Delete",
    confirmVariant: "danger",
    onConfirm,
    onCancel,
    getReturnFocus,
    container,
  });
  handle.confirmBtn.focus();
  return handle;
}
