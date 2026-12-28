import { bevelBox, bevelButton, bevelIconButton, bevelInput, bevelText, setShown } from "../../ui/bevel-controls.js";
import { FONT_MONO, TOKENS } from "../../ui/bevel.js";
import { set } from "../../lib/hostile-css.js";
import { line, pinStyle, sheetParts, svgFill } from "./kit.js";

const CLOSE = svgFill("M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z");
const CHECK = line('<path d="m5 12.5 4.2 4.2L19 7"/>');
const QUICK_KEYS = ["=", "(", ")", ":", "+", "$"];

export function buildFormulaBar({ doc, win, theme, tone, activeElement, onGoTo, onCancelGoTo, onCommit, onCancel, onQuickKey }) {
  const formulaBar = bevelBox("div", [
    "display:flex",
    "align-items:center",
    "gap:0",
    "height:auto",
    "min-height:30px",
    "padding:0",
    `background:${tone("surface", TOKENS.surface)}`,
    `border-bottom:1px solid ${tone("border", TOKENS["line-2"])}`,
  ], { theme });

  const monoTheme = {
    ...theme,
    parts: {
      ...theme.parts,
      "sheet.formulaInput": { ...theme.parts?.["sheet.formulaInput"], base: { ...theme.parts?.["sheet.formulaInput"]?.base, "font-family": FONT_MONO } },
      "sheet.nameBox": { ...theme.parts?.["sheet.nameBox"], base: { ...theme.parts?.["sheet.nameBox"]?.base, "font-family": FONT_MONO } },
    },
  };

  const nameBox = bevelInput("input", {
    theme: monoTheme,
    rules: [
      "width:88px",
      "min-width:62px",
      "height:30px",
      "block-size:30px",
      "min-block-size:30px",
      "padding:0 8px",
      "text-align:center",
      "background:transparent",
      "border:0",
      `border-right:1px solid ${tone("border", TOKENS.line)}`,
      "border-radius:0",
      `font:500 12px/28px ${FONT_MONO}`,
      "font-variant-numeric:tabular-nums",
    ],
    parts: ["sheet.nameBox"],
  });
  nameBox.type = "text";
  nameBox.spellcheck = false;
  nameBox.setAttribute("autocomplete", "off");
  nameBox.setAttribute("aria-label", "Name box");
  nameBox.setAttribute("data-sheet-name-box", "");
  nameBox.title = "Name box";
  Object.defineProperty(nameBox, "textContent", {
    configurable: true,
    get() {
      return this.value;
    },
    set(next) {
      this.value = String(next ?? "");
    },
  });

  const fxActions = bevelBox("div", ["display:inline-flex", "align-items:center", "gap:2px"], { theme });
  const cancelBtn = bevelIconButton(CLOSE, { label: "Cancel edit", onClick: () => onCancel?.(), theme });
  cancelBtn.addEventListener("mousedown", (e) => e.preventDefault());
  const commitBtn = bevelIconButton(CHECK, { label: "Commit edit", onClick: () => onCommit?.(), theme });
  commitBtn.addEventListener("mousedown", (e) => e.preventDefault());
  cancelBtn.setDisabled(true);
  commitBtn.setDisabled(true);
  fxActions.append(cancelBtn, commitBtn);

  const fxBadge = bevelText("span", [
    "display:inline-flex",
    "align-items:center",
    "justify-content:center",
    "flex:none",
    "width:30px",
    `font:500 12px/1 ${FONT_MONO}`,
    `color:${TOKENS.muted}`,
  ], "fx", { theme, role: "mutedText" });
  fxBadge.setAttribute("aria-hidden", "true");

  const formulaInput = bevelInput("textarea", {
    theme: monoTheme,
    rules: [
      "flex:1 1 auto",
      "min-width:0",
      "height:auto",
      "block-size:auto",
      "padding:0 8px",
      `font:400 12.5px ${FONT_MONO}`,
      "line-height:20px",
      "font-variant-numeric:tabular-nums",
      "resize:none",
      "overflow:hidden",
      "white-space:pre",
    ],
    parts: ["sheet.formulaInput"],
  });
  formulaInput.rows = 1;
  formulaInput.spellcheck = false;
  formulaInput.setAttribute("autocomplete", "off");
  formulaInput.setAttribute("aria-label", "Formula bar");

  formulaBar.append(nameBox, fxActions, fxBadge, formulaInput);

  const quickKeys = bevelBox("div", ["display:none", "flex-basis:100%", "gap:6px", "padding:6px 0 0"], { theme });
  quickKeys.setAttribute("data-sheet-quick-keys", "");
  quickKeys.setAttribute("role", "group");
  quickKeys.setAttribute("aria-label", "Formula symbols");
  for (const key of QUICK_KEYS) {
    const btn = bevelButton(key, {
      small: true,
      onClick: () => onQuickKey?.(key),
      theme,
      extra: ["flex:1 1 0", "min-width:44px", "padding:0", `font:600 15px/1 ${FONT_MONO}`],
    });
    btn.setAttribute("aria-label", `Type ${key}`);
    btn.addEventListener("pointerdown", (e) => e.preventDefault());
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    quickKeys.append(btn);
  }
  formulaBar.append(quickKeys);

  let layout = null;
  let editingNow = false;
  let keyboardInset = 0;
  const DOCK = {
    position: "fixed",
    left: "0",
    right: "0",
    "z-index": "2147482000",
    height: "auto",
    "min-height": "52px",
    padding: "6px 8px calc(6px + env(safe-area-inset-bottom))",
    "flex-wrap": "wrap",
    "border-top": `1px solid ${TOKENS["line-2"]}`,
  };
  const BAR = {
    position: "static",
    left: "auto",
    right: "auto",
    "z-index": "auto",
    // A touch screen's Bevel controls are 40 to 44 px tall, so the bar grows to hold them.
    height: "auto",
    "min-height": "30px",
    padding: "0 8px",
    "flex-wrap": "nowrap",
    "border-top": "0",
  };
  // On a phone the formula bar is the edit bar: hidden while reading, docked above the
  // keyboard while editing.
  // A phone-width sheet docks its edit bar only for a finger: a mouse user in a narrow
  // window keeps the formula bar and the name box (Go to) where they always are.
  let touchMode = Boolean(win.matchMedia?.("(pointer: coarse)")?.matches);
  const docked = () => layout === "phone" && touchMode;
  // View ▸ Show ▸ Formula bar. The phone's edit bar still shows while a cell is edited.
  let formulaWanted = true;
  function paintFormulaBar() {
    const phone = docked();
    // Enter and Escape commit and cancel on a keyboard; a finger gets the X and check buttons.
    setShown(fxActions, phone, "inline-flex");
    for (const btn of [cancelBtn, commitBtn]) pinStyle(btn, { "min-width": phone ? "44px" : "0" });
    const dock = phone && editingNow;
    for (const [prop, value] of Object.entries(dock ? DOCK : BAR)) set(formulaBar, prop, value);
    set(formulaBar, "bottom", dock ? `${keyboardInset}px` : "auto");
    setShown(formulaBar, phone ? editingNow : formulaWanted, "flex");
    setShown(quickKeys, dock, "flex");
  }
  const viewport = win.visualViewport ?? null;
  const onViewport = () => {
    const next = Math.max(0, Math.round(win.innerHeight - viewport.height - viewport.offsetTop));
    if (next === keyboardInset) return;
    keyboardInset = next;
    if (docked() && editingNow) paintFormulaBar();
  };
  viewport?.addEventListener("resize", onViewport);
  viewport?.addEventListener("scroll", onViewport);

  let lastCoord = "";
  const isNameBoxActive = () => activeElement() === nameBox || doc.activeElement === nameBox;

  let nameBoxDirty = false;

  nameBox.addEventListener("input", () => {
    nameBoxDirty = true;
  });
  nameBox.addEventListener("focus", () => {
    nameBoxDirty = false;
    nameBox.select?.();
  });
  nameBox.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      onGoTo?.(nameBox.value);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      nameBox.value = lastCoord;
      onCancelGoTo?.();
    }
  });
  nameBox.addEventListener("blur", () => {
    nameBoxDirty = false;
    if (nameBox.value !== lastCoord) nameBox.value = lastCoord;
  });

  function setCoord(area) {
    lastCoord = area;
    set(nameBox, "width", `${Math.max(docked() ? 56 : 88, (area.length + 3) * 8)}px`);
    if ((!isNameBoxActive() || !nameBoxDirty) && nameBox.value !== area) nameBox.value = area;
  }

  function focusNameBox() {
    nameBox.focus();
    nameBox.select?.();
  }

  return {
    el: formulaBar,
    input: formulaInput,
    nameBox,
    docked,
    setCoord,
    focusNameBox,
    setLayout(next) {
      layout = next;
      paintFormulaBar();
    },
    setTouch(next) {
      if (Boolean(next) === touchMode) return;
      touchMode = Boolean(next);
      paintFormulaBar();
    },
    setEditing(next) {
      cancelBtn.setDisabled(!next);
      commitBtn.setDisabled(!next);
      editingNow = next;
      paintFormulaBar();
    },
    setWanted(next) {
      formulaWanted = Boolean(next);
      paintFormulaBar();
    },
    dispose() {
      viewport?.removeEventListener("resize", onViewport);
      viewport?.removeEventListener("scroll", onViewport);
    },
  };
}

sheetParts.set("formulaBar", buildFormulaBar);
