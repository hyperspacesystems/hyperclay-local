// ⌘K: a small "Insert link" form that stores =HYPERLINK("url","label") in the active cell.
// Loaded the first time a person presses ⌘K.
import { bevelBox, bevelInput, bevelText } from "../ui/bevel-controls.js";
import { bevelDialog } from "../ui/bevel-dialog.js";
import { FONT_SANS, TOKENS } from "../ui/bevel.js";
import { a1 } from "./commit.js";
import { mountSheetDialog } from "./menu.js";
import { selectionBox } from "./selection.js";

const quote = (text) => `"${String(text).replace(/"/g, '""')}"`;

// The formula ⌘K stores, in the neutral form a file keeps in every region. An address with no scheme
// gets https://, as the link look opens a www. address. Null when the address is not a web or email
// link, the only kinds that open.
export function hyperlinkFormula(url, label = "") {
  const raw = String(url ?? "").trim();
  if (!raw) return null;
  const full = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  if (!/^(https?:\/\/[^\s/]|mailto:\S)/i.test(full)) return null;
  const text = String(label ?? "").trim();
  return text ? `=HYPERLINK(${quote(full)},${quote(text)})` : `=HYPERLINK(${quote(full)})`;
}

function field(theme, title, value, attr) {
  const wrap = bevelText(
    "label",
    ["display:flex", "flex-direction:column", "gap:6px", `font:500 12.5px/1.35 ${FONT_SANS}`, `color:${TOKENS["ink-2"]}`],
    undefined,
    { theme },
  );
  wrap.append(bevelText("span", ["font:inherit", "color:inherit"], title, { theme, role: null }));
  const input = bevelInput("input", { theme, rules: [`font:400 13px/1.4 ${FONT_SANS}`] });
  input.value = value;
  input.spellcheck = false;
  input.setAttribute("autocomplete", "off");
  input.setAttribute(attr, "");
  wrap.append(input);
  return { wrap, input };
}

// `url` and `label` fill the form from the active cell: its link, and its shown text.
export function openInsertLinkDialog(ctx, { url = "", label = "" } = {}) {
  const sel = ctx.getSel();
  if (!sel) return null;
  const theme = ctx.chrome.theme;
  const shell = bevelDialog({ zIndex: "2147483001", width: "380px", closable: true, titled: true, theme });
  const stack = bevelBox("div", ["display:flex", "flex-direction:column", "gap:10px"], { theme });
  const text = field(theme, "Text", label, "data-link-text");
  const link = field(theme, "Link", url, "data-link-url");
  link.input.inputMode = "url";
  link.input.placeholder = "example.com";
  const message = bevelText("p", ["margin:0", "min-height:16px", `font:400 12px/1.35 ${FONT_SANS}`, `color:${TOKENS.ox}`], "", { theme });
  message.setAttribute("data-link-message", "");
  message.setAttribute("aria-live", "polite");
  stack.append(text.wrap, link.wrap, message);
  shell.body.append(stack);

  shell.panel.addEventListener(
    "submit",
    (event) => {
      if (hyperlinkFormula(link.input.value, text.input.value)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      message.textContent = "Type a web address or an email link.";
      link.input.focus();
    },
    true,
  );
  link.input.addEventListener("input", () => {
    message.textContent = "";
  });

  const handle = mountSheetDialog(ctx.doc, shell, {
    title: "Insert link",
    confirmLabel: "Apply",
    onConfirm: () => {
      ctx.clearDialog();
      const formula = hyperlinkFormula(link.input.value, text.input.value);
      ctx.runFormat((grid, view) => {
        const box = selectionBox(view, sel);
        if (box) grid.setRange(a1(box.active.r, box.active.c), [[{ content: { f: formula } }]]);
      });
    },
    onCancel: () => ctx.clearDialog(),
    getReturnFocus: () => ctx.editor.textarea,
    container: ctx.chrome.topRoot,
  });
  (url ? text.input : link.input).focus();
  return ctx.showDialog(sel.tab, handle);
}
