import { commitCell } from "./commit.js";
import { canInsertRef, cycleRefAtCaret, formatPickedRef, formulaRefs } from "./refs.js";
import { ownerOf, visibleIndex } from "./selection.js";
import { centredLine } from "./editor-size.js";
import { bevelInput, restyleBox } from "../ui/bevel-controls.js";
import { FONT_SANS, TOKENS } from "../ui/bevel.js";
import { resolveTheme } from "../ui/theme.js";

const GONE_MESSAGE = "That cell was removed. Copy your text, then press Escape.";

const READY_RULES = [
  "width:100%",
  "height:100%",
  "min-width:1px",
  "min-height:1px",
  "padding:0",
  "margin:0",
  "border:0",
  "outline:none",
  "resize:none",
  "overflow:hidden",
  "background:transparent",
  "color:transparent",
  "caret-color:transparent",
  "opacity:0",
  "pointer-events:none",
];

const EDIT_RULES = [
  "width:100%",
  "min-width:100px",
  "min-height:100%",
  "padding:2px 6px",
  "margin:0",
  `background:${TOKENS.surface}`,
  `color:${TOKENS.ink}`,
  "border:2px solid",
  `border-color:${TOKENS.brass}`,
  "outline:none",
  "resize:none",
  `font:400 13px/1.35 ${FONT_SANS}`,
  "opacity:1",
  "pointer-events:auto",
];

function setCaret(field, pos) {
  try {
    field.setSelectionRange(pos, pos);
  } catch {}
}

// A formula missing closing parentheses gets them on commit, as in Sheets: =SUM(A1:A3 is
// =SUM(A1:A3). Parentheses inside "text" or a 'tab name' do not count.
export function closeParens(text) {
  if (typeof text !== "string" || !text.startsWith("=")) return text;
  let depth = 0;
  let quote = null;
  for (const ch of text) {
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
  }
  return depth > 0 && quote === null ? text + ")".repeat(depth) : text;
}

export function createEditor({
  workbook,
  editorSlot,
  formulaInput,
  getActiveCell,
  getView,
  getTabs,
  getShownTab,
  showTab,
  onStateChange,
  onCaretChange,
  onNotice,
  refuseValue,
  normalizeValue,
  onClearNotice,
  getCellFont,
  getRegion,
  onStepPast,
}) {
  const theme = resolveTheme({ live: true });
  // The edited cell's font, last in the editor's part, so a page theme's font does not replace it.
  const pagePart = theme.parts?.["sheet.editor"]?.base ?? {};
  const cellFont = { ...pagePart };
  const editorTheme = { ...theme, parts: { ...theme.parts, "sheet.editor": { ...theme.parts?.["sheet.editor"], base: cellFont } } };
  const liveRules = [...READY_RULES];
  const textarea = bevelInput("textarea", { theme: editorTheme, rules: liveRules, parts: ["sheet.editor"] });
  textarea.rows = 1;
  textarea.spellcheck = false;
  textarea.setAttribute("autocomplete", "off");
  textarea.setAttribute("inputmode", "none");
  editorSlot.append(textarea);

  let editing = false;
  let composing = false;
  let target = null;
  let quick = false;
  let buffer = "";
  let activeField = textarea;
  let pickState = null;
  let syncing = false;

  // The open edit's own undo history. The browser's undo for the box forgets everything when
  // the sheet sets its text (a picked reference, F4, ⌥Enter) and knows nothing of the cell's
  // value before a typed edit, so ⌘Z here steps through these states instead. The first is
  // the text the edit opened with; a run of typing or deleting within a second is one step.
  // `key` says what a later change may merge into a state; null merges nothing.
  const MERGE_MS = 1000;
  let states = [];
  let at = 0;
  let quickOpen = false;

  function remember(key = null) {
    if (!editing) return;
    const top = states[at];
    if (top && top.text === buffer) return;
    const now = Date.now();
    const state = { text: buffer, caret: caretOf(activeField), key, time: now };
    states.length = at + 1;
    if (top && key !== null && top.key === key && now - top.time < MERGE_MS) states[at] = state;
    else at = states.push(state) - 1;
  }

  const inputKey = (event) => {
    const type = event?.inputType ?? "";
    if (type === "insertText" || type === "insertCompositionText") return "type";
    if (type.startsWith("delete")) return type;
    return null;
  };

  function restore(state) {
    pickState = null;
    syncFields(state.text, state.caret);
    activeField.focus();
    onStateChange?.();
  }

  // Back one step; at the edit's first state the edit is cancelled, so the cell shows what it
  // held before. An edit that changed nothing hands ⌘Z on to the sheet's own undo.
  function undo() {
    if (!editing) return false;
    if (at > 0) {
      at -= 1;
      restore(states[at]);
      return true;
    }
    const unchanged = !quickOpen && buffer === states[0]?.text;
    cancel();
    if (unchanged) onStepPast?.("undo");
    return true;
  }

  function redo() {
    if (!editing) return false;
    if (at < states.length - 1) {
      at += 1;
      restore(states[at]);
      return true;
    }
    if (states.length === 1 && !quickOpen && buffer === states[0].text) {
      cancel();
      onStepPast?.("redo");
    }
    return true;
  }

  // Editing writes in the cell's own font, size, weight and style, so the text keeps its shape.
  function applyTextareaLook() {
    const font = editing ? Object.entries(getCellFont?.(target) ?? {}).filter(([, value]) => value) : [];
    for (const prop of Object.keys(cellFont)) delete cellFont[prop];
    Object.assign(cellFont, pagePart, Object.fromEntries(font));
    const next = editing ? [...EDIT_RULES, ...font.map(([prop, value]) => `${prop}:${value}`)] : READY_RULES;
    liveRules.splice(0, liveRules.length, ...next);
    restyleBox(textarea, next);
    if (!editing) return;
    liveRules.push(...centredLine(textarea, editorSlot.getBoundingClientRect().height));
    restyleBox(textarea, liveRules);
  }

  function syncFields(nextText, caret = null) {
    syncing = true;
    try {
      buffer = nextText;
      if (textarea.value !== nextText) textarea.value = nextText;
      if (formulaInput.value !== nextText) formulaInput.value = nextText;
      if (caret !== null) {
        if (!(composing && activeField === textarea)) setCaret(textarea, caret);
        if (!(composing && activeField === formulaInput)) setCaret(formulaInput, caret);
      }
    } finally {
      syncing = false;
    }
  }

  function currentRefs() {
    if (!editing || !buffer.startsWith("=") || isTextCell()) return [];
    return formulaRefs(buffer, { activeTab: target?.tab ?? null, tabs: getTabs() });
  }

  function isTextCell() {
    const active = getActiveCell(target);
    return active?.effectiveFmt === "@";
  }

  function caretOf(field = activeField) {
    return typeof field?.selectionStart === "number" ? field.selectionStart : buffer.length;
  }

  function beginEdit(initialText, focusField = textarea, caret = initialText.length, { quick: typed = false } = {}) {
    const active = getActiveCell();
    if (!active) return;
    onClearNotice?.();
    editing = true;
    quick = typed;
    textarea.setAttribute("inputmode", "text");
    target = { tab: active.tab, row: active.row, col: active.col };
    pickState = null;
    activeField = focusField;
    applyTextareaLook();
    syncFields(initialText, caret);
    // An edit opened by typing starts from the typed text, and more typing joins it, so one ⌘Z
    // gives the cell back its old value.
    quickOpen = typed;
    states = [{ text: initialText, caret, key: typed ? "type" : null, time: Date.now() }];
    at = 0;
    onStateChange?.();
  }

  function finishEdit() {
    const homeTab = target?.tab ?? null;
    editing = false;
    quick = false;
    textarea.setAttribute("inputmode", "none");
    target = null;
    pickState = null;
    buffer = "";
    states = [];
    at = 0;
    quickOpen = false;
    applyTextareaLook();
    syncing = true;
    try {
      textarea.value = "";
    } finally {
      syncing = false;
    }
    if (homeTab && getShownTab() !== homeTab && getTabs().some((t) => t.id === homeTab)) showTab(homeTab);
    onClearNotice?.();
  }

  function refreshReady() {
    if (editing) return;
    const active = getActiveCell();
    syncing = true;
    try {
      textarea.value = "";
      formulaInput.value = active ? active.input : "";
    } finally {
      syncing = false;
    }
  }

  function openWithInput(focusField = textarea) {
    const active = getActiveCell();
    if (!active) return;
    const text = active.input;
    beginEdit(text, focusField, text.length);
    focusField.focus();
  }

  function canPick({ keyboard = false } = {}) {
    if (!editing || !buffer.startsWith("=") || isTextCell()) return false;
    if (pickState) return true;
    const start = caretOf(activeField);
    const end = typeof activeField.selectionEnd === "number" ? activeField.selectionEnd : start;
    return (!keyboard || start === end) && canInsertRef(buffer, start, end, { region: getRegion?.() ?? null });
  }

  // Ends an IME composition before a pointer action that may commit, so the field holds the
  // composed text rather than half of it.
  function settle() {
    if (!composing) return;
    const field = activeField;
    field.blur();
    field.focus();
  }

  function applyPick({ tab, tabName, anchor, focus }) {
    const view = getView(tab);
    if (!view || view.rows.length === 0 || view.cols.length === 0) return false;
    const clampR = (r) => Math.max(0, Math.min(view.rows.length - 1, r));
    const clampC = (c) => Math.max(0, Math.min(view.cols.length - 1, c));
    const a = { r: clampR(anchor.r), c: clampC(anchor.c) };
    const f = { r: clampR(focus.r), c: clampC(focus.c) };
    const formatted = formatPickedRef({
      tab,
      homeTab: target.tab,
      tabName,
      anchor: a,
      focus: f,
    });
    const start = pickState ? pickState.start : caretOf(activeField);
    const end = pickState
      ? pickState.end
      : typeof activeField.selectionEnd === "number"
        ? activeField.selectionEnd
        : start;
    const nextText = buffer.slice(0, start) + formatted + buffer.slice(end);
    const nextEnd = start + formatted.length;
    pickState = { start, end: nextEnd, tab, anchor: a, focus: f };
    syncFields(nextText, nextEnd);
    activeField.focus();
    remember(`pick:${start}`);
    onStateChange?.();
    return true;
  }

  function pickCell({ tab, tabName, r, c, extend = false }) {
    if (!canPick()) return false;
    const view = getView(tab);
    if (!view) return false;
    const own = ownerOf(view, r, c);
    if (extend && pickState && pickState.tab === tab) {
      return applyPick({ tab, tabName, anchor: pickState.anchor, focus: { r, c } });
    }
    return applyPick({ tab, tabName, anchor: { r: own.r, c: own.c }, focus: { r: own.r, c: own.c } });
  }

  function pickMove({ dr = 0, dc = 0, extend = false }) {
    if (!canPick()) return false;
    const tab = pickState ? pickState.tab : getShownTab();
    const tabInfo = getTabs().find((t) => t.id === tab);
    const view = getView(tab);
    if (!view || view.rows.length === 0 || view.cols.length === 0) return false;
    const tabName = tabInfo?.name ?? "";

    const step = (cur) => {
      const r = dr > 0 ? cur.r + cur.rows - 1 + dr : cur.r + dr;
      const c = dc > 0 ? cur.c + cur.cols - 1 + dc : cur.c + dc;
      return ownerOf(
        view,
        visibleIndex(view.rows.length, r, dr, view.rowHidden),
        visibleIndex(view.cols.length, c, dc, view.colHidden),
      );
    };

    if (!pickState) {
      const origin = tab === target.tab ? getActiveCell(target) : null;
      const baseR = origin && origin.r >= 0 ? origin.r : 0;
      const baseC = origin && origin.c >= 0 ? origin.c : 0;
      const own = step(ownerOf(view, baseR, baseC));
      return applyPick({ tab, tabName, anchor: { r: own.r, c: own.c }, focus: { r: own.r, c: own.c } });
    }

    if (!extend) {
      const own = step(ownerOf(view, pickState.focus.r, pickState.focus.c));
      return applyPick({ tab, tabName, anchor: { r: own.r, c: own.c }, focus: { r: own.r, c: own.c } });
    }
    return applyPick({
      tab,
      tabName,
      anchor: pickState.anchor,
      focus: {
        r: visibleIndex(view.rows.length, pickState.focus.r + dr, dr, view.rowHidden),
        c: visibleIndex(view.cols.length, pickState.focus.c + dc, dc, view.colHidden),
      },
    });
  }

  function insertText(text) {
    if (!editing) return;
    const field = activeField;
    const start = caretOf(field);
    const end = typeof field.selectionEnd === "number" ? field.selectionEnd : start;
    field.value = field.value.slice(0, start) + text + field.value.slice(end);
    field.focus();
    setCaret(field, start + text.length);
    field.dispatchEvent(new field.ownerDocument.defaultView.Event("input", { bubbles: true }));
  }

  function insertNewline() {
    if (!editing) return;
    const start = caretOf(activeField);
    const end = typeof activeField.selectionEnd === "number" ? activeField.selectionEnd : start;
    const nextText = `${buffer.slice(0, start)}\n${buffer.slice(end)}`;
    pickState = null;
    syncFields(nextText, start + 1);
    remember();
    onStateChange?.();
  }

  function cycleRef() {
    if (!editing || !buffer.startsWith("=") || isTextCell()) return false;
    const cycled = cycleRefAtCaret(buffer, caretOf(activeField));
    if (!cycled) return false;
    if (pickState && pickState.start === cycled.start) {
      pickState = { ...pickState, end: cycled.end };
    }
    syncFields(cycled.text, cycled.caret);
    remember();
    onStateChange?.();
    return true;
  }

  function replaceRange(start, end, replacement) {
    if (!editing) return false;
    const s = Math.max(0, Math.min(buffer.length, start));
    const e = Math.max(s, Math.min(buffer.length, end));
    const nextText = buffer.slice(0, s) + replacement + buffer.slice(e);
    const nextCaret = s + replacement.length;
    pickState = null;
    syncFields(nextText, nextCaret);
    activeField.focus();
    remember();
    onStateChange?.();
    return true;
  }

  function commit() {
    if (!editing || !target) return { ok: true, changed: false };
    // The page may refuse a value before it reaches the Grid (a closed dropdown's list).
    const typed = closeParens(buffer);
    const text = normalizeValue?.(target, typed) ?? typed;
    const refusal = refuseValue?.(target, text);
    const result = refusal
      ? { ok: false, why: "refused", error: Object.assign(new Error(refusal), { name: "GridRefused", code: "refused_by_page" }) }
      : commitCell(workbook, target, text);
    if (!result.ok) {
      if (result.why === "gone") onNotice?.(GONE_MESSAGE);
      else onNotice?.(result.error?.message || "That value could not be saved in this cell.");
      activeField.focus();
      return result;
    }
    finishEdit();
    onStateChange?.();
    return result;
  }

  function commitWith(runner) {
    if (!editing || !target) return { ok: true, changed: false };
    const typed = closeParens(buffer);
    const text = normalizeValue?.(target, typed) ?? typed;
    const refusal = refuseValue?.(target, text);
    const result = refusal
      ? { ok: false, why: "refused", error: Object.assign(new Error(refusal), { name: "GridRefused", code: "refused_by_page" }) }
      : runner({ target, text, isText: isTextCell() });
    if (!result.ok) {
      if (result.why === "gone") onNotice?.(GONE_MESSAGE);
      else onNotice?.(result.error?.message || "That value could not be saved in this cell.");
      activeField.focus();
      return result;
    }
    finishEdit();
    refreshReady();
    onStateChange?.();
    return result;
  }

  function cancel() {
    if (!editing) return;
    finishEdit();
    refreshReady();
    onStateChange?.();
    textarea.focus();
  }

  textarea.addEventListener("focus", () => {
    activeField = textarea;
    if (editing && buffer.startsWith("=")) onCaretChange?.();
  });
  formulaInput.addEventListener("focus", () => {
    activeField = formulaInput;
    if (!editing) {
      const active = getActiveCell();
      if (active) beginEdit(active.input, formulaInput, caretOf(formulaInput));
    } else if (buffer.startsWith("=")) {
      onCaretChange?.();
    }
  });

  for (const field of [textarea, formulaInput]) {
    field.addEventListener("compositionstart", () => {
      composing = true;
      if (!editing) beginEdit("", field, 0, { quick: field === textarea });
    });
    field.addEventListener("compositionend", () => {
      composing = false;
    });
    field.addEventListener("click", () => {
      quick = false;
      if (pickState && caretOf(field) !== pickState.end) pickState = null;
      if (editing && buffer.startsWith("=")) onCaretChange?.();
    });
    field.addEventListener("keyup", (event) => {
      if (!editing || !buffer.startsWith("=")) return;
      if (/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(event.key)) {
        onCaretChange?.();
      }
    });
  }

  textarea.addEventListener("input", (event) => {
    if (syncing) return;
    activeField = textarea;
    pickState = null;
    if (!editing) {
      beginEdit(textarea.value, textarea, textarea.value.length, { quick: true });
      return;
    }
    syncFields(textarea.value);
    remember(inputKey(event));
    onStateChange?.();
  });

  formulaInput.addEventListener("input", (event) => {
    if (syncing) return;
    activeField = formulaInput;
    pickState = null;
    if (!editing) {
      beginEdit(formulaInput.value, formulaInput, caretOf(formulaInput));
      return;
    }
    syncFields(formulaInput.value);
    remember(inputKey(event));
    onStateChange?.();
  });

  // The browser's own Undo and Redo (its Edit menu, the box's right-click menu) take the same
  // steps as ⌘Z.
  for (const field of [textarea, formulaInput]) {
    field.addEventListener("beforeinput", (event) => {
      if (event.inputType !== "historyUndo" && event.inputType !== "historyRedo") return;
      event.preventDefault();
      if (event.inputType === "historyUndo") undo();
      else redo();
    });
  }

  applyTextareaLook();

  return {
    textarea,
    formulaInput,
    get editing() {
      return editing;
    },
    get quick() {
      return editing && quick;
    },
    get composing() {
      return composing;
    },
    get buffer() {
      return buffer;
    },
    get target() {
      return target;
    },
    get activeField() {
      return activeField;
    },
    get caret() {
      return caretOf(activeField);
    },
    isTextCell,
    refs: currentRefs,
    canPick,
    settle,
    openWithInput,
    // Open the active cell with `text` typed in, as if a person typed it (⌘; and ⌘⇧;).
    startWith(text) {
      beginEdit(text, textarea, text.length, { quick: true });
      textarea.focus();
    },
    pickCell,
    pickMove,
    insertText,
    insertNewline,
    cycleRef,
    replaceRange,
    commit,
    commitWith,
    cancel,
    undo,
    redo,
    get canRedo() {
      return editing && at < states.length - 1;
    },
    // The next change starts a step of its own, and later typing does not join it (an
    // autocomplete suggestion is one step).
    breakStep() {
      if (states[at]) states[at].key = null;
    },
    refreshReady,
    // A coworker's move or range sort carried the open editor's cell elsewhere: the editor goes
    // with it and keeps its text and caret.
    retarget(next) {
      if (!editing || !target) return;
      target = { tab: next.tab, row: next.row, col: next.col };
      onStateChange?.();
    },
    setAriaLabel(label) {
      if (textarea.getAttribute("aria-label") !== label) textarea.setAttribute("aria-label", label);
    },
    focus(opts) {
      textarea.focus(opts);
    },
  };
}
