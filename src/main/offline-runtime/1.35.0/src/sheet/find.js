import { a1 } from "./commit.js";
import { keyIntent } from "./keys.js";
import { createSelection, selectCell } from "./selection.js";
import {
  bevelBox,
  bevelButton,
  bevelIconButton,
  bevelInput,
  bevelText,
  setShown,
} from "../ui/bevel-controls.js";
import { FONT_MONO, FONT_SANS, TOKENS } from "../ui/bevel.js";

const PREV_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
const NEXT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CLOSE_SVG = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg>';

const BINARY = { "=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "&": 2, "+": 3, "-": 3, "*": 4, "/": 4, "^": 5 };
const UNARY = 6;
const POSTFIX = 7;

const isFormulaCell = (cell) =>
  Boolean(cell && cell.content !== null && typeof cell.content === "object" && typeof cell.content.f === "string");

// A test of one cell's text under the find options: Match case, and Match entire cell.
export function textMatcher(query, { matchCase = false, wholeCell = false } = {}) {
  const q = String(query ?? "");
  if (!q) return () => false;
  const norm = matchCase ? (text) => String(text ?? "") : (text) => String(text ?? "").toLowerCase();
  const needle = norm(q);
  return wholeCell ? (text) => norm(text) === needle : (text) => norm(text).includes(needle);
}

// A whole-cell match holds the query once, so replacing every occurrence covers it too.
export function replaceOccurrences(source, query, replacement, { matchCase = false } = {}) {
  const q = String(query ?? "");
  const src = String(source ?? "");
  if (!q) return src;
  const repl = String(replacement ?? "");
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return src.replace(new RegExp(escaped, matchCase ? "g" : "gi"), () => repl);
}

export function isValidFormula(text, tokenize) {
  if (typeof text !== "string" || !text.startsWith("=") || text.length < 2) return false;
  if (/[\0\r]/.test(text)) return false;
  if (typeof tokenize !== "function") return true;
  const tokens = tokenize(text.slice(1));
  if (!Array.isArray(tokens) || tokens.length === 0) return false;
  if (tokens.some((t) => t.type === "invalid")) return false;

  let index = 0;
  const isCoord = (t) => t?.type === "cell" || t?.type === "col" || t?.type === "row";

  function parsePrefix() {
    const token = tokens[index++];
    if (!token) return false;
    switch (token.type) {
      case "num":
      case "str":
      case "bool":
      case "err":
        return true;
      case "cell":
      case "col":
      case "row": {
        const next = tokens[index];
        if (!next || next.type !== "punct" || next.value !== ":") return token.type === "cell";
        index += 1;
        const second = tokens[index++];
        if (!second || !isCoord(second)) return false;
        // sapjs's own rule (formula/text.js parseReference): a row pairs only with a row, and a
        // column cannot start a range that ends in a cell (A1:A is open-ended, A:A1 is not).
        if ((token.type === "row") !== (second.type === "row")) return false;
        if (token.type === "col" && second.type !== "col") return false;
        if (token.sheet && second.sheet && token.sheet !== second.sheet) return false;
        return true;
      }
      case "op":
        if (token.value !== "+" && token.value !== "-") return false;
        return parseExpr(UNARY);
      case "punct": {
        if (token.value !== "(") return false;
        if (!parseExpr(0)) return false;
        const close = tokens[index++];
        return Boolean(close && close.type === "punct" && close.value === ")");
      }
      case "name": {
        const open = tokens[index++];
        if (!open || open.type !== "punct" || open.value !== "(") return false;
        if (tokens[index]?.type === "punct" && tokens[index].value === ")") {
          index += 1;
          return true;
        }
        for (;;) {
          if (!parseExpr(0)) return false;
          const sep = tokens[index++];
          if (!sep || sep.type !== "punct") return false;
          if (sep.value === ")") return true;
          if (sep.value !== ",") return false;
        }
      }
      default:
        return false;
    }
  }

  function parseExpr(minPower) {
    if (!parsePrefix()) return false;
    for (;;) {
      const token = tokens[index];
      if (!token) break;
      if (token.type === "punct" && token.value === "%") {
        if (POSTFIX <= minPower) break;
        index += 1;
        continue;
      }
      if (token.type !== "op") break;
      const power = BINARY[token.value];
      if (power === undefined || power <= minPower) break;
      index += 1;
      if (!parseExpr(token.value === "^" ? power - 1 : power)) return false;
    }
    return true;
  }

  return parseExpr(0) && index === tokens.length;
}

export function replaceNoticeText(replaced, refused = 0, tabs = 1) {
  const cells = `Replaced ${replaced} ${replaced === 1 ? "cell" : "cells"}`;
  const head = tabs > 1 ? `${cells} on ${tabs} tabs.` : `${cells}.`;
  if (refused <= 0) return head;
  return `${head} ${refused} ${refused === 1 ? "formula" : "formulas"} would not be valid and ${refused === 1 ? "was" : "were"} left alone.`;
}

function applyCellReplacement(grid, ref, { query, replacement, searchFormulas, tokenize, matchCase = false, wholeCell = false }) {
  const cell = grid?.cell?.(ref);
  if (!cell || cell.covered) return "skipped";
  if (!query) return "skipped";
  const options = { matchCase, wholeCell };
  const hit = textMatcher(query, options);

  if (isFormulaCell(cell)) {
    if (!searchFormulas) return "skipped";
    const cur = grid.input(ref);
    if (!hit(cur)) return "skipped";
    const next = replaceOccurrences(cur, query, replacement, options);
    if (!isValidFormula(next, tokenize)) return "refused";
    try {
      grid.set(ref, next);
    } catch (error) {
      if (error?.name !== "GridRefused") throw error;
      return "refused";
    }
    return "replaced";
  }

  const cur = grid.input(ref);
  if (!hit(cur)) return "skipped";
  const next = replaceOccurrences(cur, query, replacement, options);
  if (cell.effectiveFmt !== "@" && next.startsWith("=") && next.length > 1 && !isValidFormula(next, tokenize)) {
    return "refused";
  }
  try {
    grid.set(ref, next);
  } catch (error) {
    if (error?.name !== "GridRefused") throw error;
    return "refused";
  }
  return "replaced";
}

export function replaceAllOnTab(tab, { query, replacement, searchFormulas = false, matchCase = false, wholeCell = false, history = null, runWrite = (fn) => fn(), tokenize } = {}) {
  const grid = tab?.grid;
  if (!grid || !query) return { replaced: 0, refused: 0 };
  const matches = findMatches([tab], { query, searchFormulas, matchCase, wholeCell });
  let replaced = 0;
  let refused = 0;
  const exec = () => {
    for (const match of matches) {
      const outcome = applyCellReplacement(grid, match.ref, { query, replacement, searchFormulas, matchCase, wholeCell, tokenize });
      if (outcome === "replaced") replaced += 1;
      else if (outcome === "refused") refused += 1;
    }
  };
  runWrite(() => {
    if (history?.group) history.group(tab.id, exec);
    else exec();
  });
  return { replaced, refused };
}

// Replace all over several tabs: one outer group makes it one undo entry.
export function replaceAllOnTabs(tabs, activeTab, options = {}) {
  let replaced = 0;
  let refused = 0;
  let tabsChanged = 0;
  const all = () => {
    for (const tab of tabs) {
      const result = replaceAllOnTab(tab, options);
      replaced += result.replaced;
      refused += result.refused;
      if (result.replaced > 0) tabsChanged += 1;
    }
  };
  if (options.history?.group) options.history.group(activeTab, all);
  else all();
  return { replaced, refused, tabs: tabsChanged };
}

export function findMatches(tabs, { query, searchFormulas = false, matchCase = false, wholeCell = false } = {}) {
  const raw = String(query ?? "");
  if (!raw) return [];
  const hit = textMatcher(raw, { matchCase, wholeCell });
  const matches = [];

  for (const tab of tabs) {
    const size = tab.grid ? tab.grid.size : (tab.size ?? { rows: 0, cols: 0 });
    const rows = size.rows ?? 0;
    const cols = size.cols ?? 0;
    for (let r = 0; r < rows; r++) {
      if (tab.rowHidden?.(r)) continue;
      for (let c = 0; c < cols; c++) {
        const ref = a1(r, c);
        const cell = tab.grid ? tab.grid.cell(ref) : tab.cell?.(r, c);
        if (!cell || cell.covered) continue;
        const hasFormula = isFormulaCell(cell);
        const haystack = searchFormulas && hasFormula ? cell.content.f : (cell.text ?? "");
        if (haystack && hit(haystack)) {
          matches.push({ tab: tab.id, tabName: tab.name ?? "", r, c, ref, formula: hasFormula });
        }
      }
    }
  }
  return matches;
}

function compareMatchPos(tabOrder, a, b) {
  const ta = tabOrder.get(a.tab) ?? 0;
  const tb = tabOrder.get(b.tab) ?? 0;
  if (ta !== tb) return ta - tb;
  if (a.r !== b.r) return a.r - b.r;
  return a.c - b.c;
}

export function createFindBar({
  theme,
  container,
  getTabs,
  getActivePos,
  getActiveTab,
  history = null,
  runWrite = (fn) => {
    fn();
    return true;
  },
  getTokenize = () => globalThis.window?.Sap?.grid?.tokenize,
  onSelectMatch,
  onNotice,
  onAfterReplace,
  onBeforeAction = () => true,
  onClose,
}) {
  const doc = container.ownerDocument ?? document;
  let openState = false;
  let replaceOpen = false;
  let matches = [];
  let currentIndex = -1;
  let lastBuiltKey = "";
  const stateKey = () =>
    `${input.value}\u0000${formulaCheck.checked}\u0000${caseCheck.checked}\u0000${wholeCheck.checked}\u0000${tabCheck.checked ? activeTabOf() : ""}`;
  const findOptions = () => ({
    query: input.value,
    searchFormulas: formulaCheck.checked,
    matchCase: caseCheck.checked,
    wholeCell: wholeCheck.checked,
  });
  // The tabs a search covers: every tab, or the shown one with This tab only.
  const scopeTabs = () => {
    const tabs = getTabs();
    if (!tabCheck.checked) return tabs;
    const active = activeTabOf();
    return tabs.filter((t) => t.id === active);
  };
  const activeTabOf = () => (typeof getActiveTab === "function" ? getActiveTab() : (getActivePos()?.tab ?? getTabs()[0]?.id ?? ""));

  const bar = bevelBox("div", [
    "display:none",
    "flex-direction:column",
    "gap:6px",
    "min-height:32px",
    "padding:4px 10px",
    `background:${TOKENS.surface}`,
    `border-bottom:1px solid ${TOKENS["line-2"]}`,
    `font:500 12.5px/1.3 ${FONT_SANS}`,
    `color:${TOKENS.ink}`,
  ], { theme });
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Find in sheet");
  bar.setAttribute("data-sheet-find", "");
  bar.hidden = true;

  const findRow = bevelBox("div", ["display:flex", "align-items:center", "flex-wrap:wrap", "gap:8px"], { theme });

  const inputRules = [
    "width:196px",
    "max-width:100%",
    "height:24px",
    "block-size:24px",
    "min-block-size:24px",
    "padding:0 8px",
    `font:400 12.5px/22px ${FONT_SANS}`,
  ];
  const input = bevelInput("input", { theme, rules: inputRules });
  input.type = "text";
  input.placeholder = "Find";
  input.spellcheck = false;
  input.setAttribute("autocomplete", "off");
  input.setAttribute("aria-label", "Find");
  input.setAttribute("data-find-input", "");

  // One checkbox option: a label holding a box and its plain name.
  const option = (text, attr) => {
    const label = bevelBox("label", [
      "display:inline-flex",
      "align-items:center",
      "gap:5px",
      "min-height:24px",
      "cursor:pointer",
      "user-select:none",
      `font:500 12px/1.2 ${FONT_SANS}`,
      `color:${TOKENS["ink-2"]}`,
    ], { theme });
    const box = doc.createElement("input");
    box.type = "checkbox";
    box.setAttribute(attr, "");
    box.style.cssText = `margin:0;width:13px;height:13px;accent-color:${TOKENS.brass};cursor:pointer`;
    label.append(box, bevelText("span", ["font:inherit", "color:inherit"], text, { theme, role: null }));
    return { label, box };
  };
  const { label: formulaLabel, box: formulaCheck } = option("Search formulas", "data-find-formulas");
  const { label: caseLabel, box: caseCheck } = option("Match case", "data-find-case");
  const { label: wholeLabel, box: wholeCheck } = option("Match entire cell", "data-find-whole");
  const { label: tabLabel, box: tabCheck } = option("This tab only", "data-find-tab");
  const optionsRow = bevelBox("div", ["display:flex", "align-items:center", "flex-wrap:wrap", "column-gap:14px", "row-gap:2px"], { theme });
  optionsRow.setAttribute("data-find-options", "");
  optionsRow.append(caseLabel, wholeLabel, formulaLabel, tabLabel);

  const countText = bevelText("span", [
    "min-width:56px",
    "text-align:right",
    `font:500 11.5px/1 ${FONT_MONO}`,
    "font-variant-numeric:tabular-nums",
    `color:${TOKENS.muted}`,
  ], "", { theme, role: "mutedText" });
  countText.setAttribute("data-find-count", "");

  const navGroup = bevelBox("div", ["display:inline-flex", "align-items:center", "gap:2px"], { theme });
  const prevBtn = bevelIconButton(PREV_SVG, { label: "Previous match", onClick: () => step(-1), theme });
  prevBtn.setAttribute("data-find-prev", "");
  prevBtn.addEventListener("mousedown", (e) => e.preventDefault());
  const nextBtn = bevelIconButton(NEXT_SVG, { label: "Next match", onClick: () => step(1), theme });
  nextBtn.setAttribute("data-find-next", "");
  nextBtn.addEventListener("mousedown", (e) => e.preventDefault());
  const closeBtn = bevelIconButton(CLOSE_SVG, { label: "Close find", onClick: () => close({ restoreFocus: true }), theme });
  closeBtn.setAttribute("data-find-close", "");
  closeBtn.addEventListener("mousedown", (e) => e.preventDefault());
  navGroup.append(prevBtn, nextBtn, closeBtn);
  findRow.append(input, countText, navGroup);

  const replaceRow = bevelBox("div", ["display:none", "align-items:center", "flex-wrap:wrap", "gap:8px"], { theme });
  replaceRow.setAttribute("data-find-replace-row", "");
  replaceRow.hidden = true;

  const replaceInput = bevelInput("input", { theme, rules: inputRules });
  replaceInput.type = "text";
  replaceInput.placeholder = "Replace with";
  replaceInput.spellcheck = false;
  replaceInput.setAttribute("autocomplete", "off");
  replaceInput.setAttribute("aria-label", "Replace with");
  replaceInput.setAttribute("data-replace-input", "");

  const replaceBtn = bevelButton("Replace", {
    small: true,
    onClick: () => replaceCurrent(),
    theme,
    extra: ["height:24px", "padding:0 10px", "font-size:12px"],
  });
  replaceBtn.setAttribute("data-find-replace", "");
  replaceBtn.addEventListener("mousedown", (e) => e.preventDefault());

  const replaceAllBtn = bevelButton("Replace all", {
    small: true,
    onClick: () => replaceAllInScope(),
    theme,
    extra: ["height:24px", "padding:0 10px", "font-size:12px"],
  });
  replaceAllBtn.setAttribute("data-find-replace-all", "");
  replaceAllBtn.addEventListener("mousedown", (e) => e.preventDefault());

  replaceRow.append(replaceInput, replaceBtn, replaceAllBtn);
  bar.append(findRow, optionsRow, replaceRow);
  container.append(bar);

  function syncReplaceControls() {
    if (!input.value || matches.length === 0) {
      replaceBtn.setDisabled(true);
      replaceAllBtn.setLabel("Replace all");
      replaceAllBtn.setDisabled(true);
      return;
    }
    replaceBtn.setDisabled(false);
    // A formula's result matches the search, but only the formula text can be replaced.
    const count = matches.filter((m) => formulaCheck.checked || !m.formula).length;
    replaceAllBtn.setLabel(count > 0 ? `Replace all (${count})` : "Replace all");
    replaceAllBtn.setDisabled(count === 0);
  }

  function syncControls() {
    if (!input.value) {
      countText.textContent = "";
      prevBtn.setDisabled(true);
      nextBtn.setDisabled(true);
      syncReplaceControls();
      return;
    }
    if (matches.length === 0) {
      countText.textContent = "0 of 0";
      prevBtn.setDisabled(true);
      nextBtn.setDisabled(true);
      syncReplaceControls();
      return;
    }
    countText.textContent = `${currentIndex + 1} of ${matches.length}`;
    prevBtn.setDisabled(false);
    nextBtn.setDisabled(false);
    syncReplaceControls();
  }

  function rebuild({ jump = false } = {}) {
    lastBuiltKey = stateKey();
    if (!input.value) {
      matches = [];
      currentIndex = -1;
      syncControls();
      return;
    }
    const tabs = scopeTabs();
    const tabOrder = new Map(tabs.map((t, i) => [t.id, i]));
    const prev = !jump && currentIndex >= 0 ? matches[currentIndex] : null;
    matches = findMatches(tabs, findOptions());
    if (matches.length === 0) {
      currentIndex = -1;
      syncControls();
      return;
    }
    const validPrev = prev && tabOrder.has(prev.tab) ? prev : null;
    const anchor = jump ? getActivePos() : (validPrev ?? getActivePos());
    if (anchor) {
      const exact = !jump
        ? matches.findIndex((m) => m.tab === anchor.tab && m.r === anchor.r && m.c === anchor.c)
        : -1;
      if (exact !== -1) {
        currentIndex = exact;
      } else {
        const after = matches.findIndex((m) => compareMatchPos(tabOrder, m, anchor) >= 0);
        currentIndex = after !== -1 ? after : 0;
      }
    } else {
      currentIndex = Math.max(0, Math.min(currentIndex, matches.length - 1));
    }
    syncControls();
    if (jump && currentIndex >= 0) onSelectMatch?.(matches[currentIndex]);
  }

  function step(delta) {
    if (!input.value) return;
    if (stateKey() !== lastBuiltKey || matches.length === 0) {
      rebuild({ jump: true });
      return;
    }
    currentIndex = ((currentIndex + delta) % matches.length + matches.length) % matches.length;
    syncControls();
    onSelectMatch?.(matches[currentIndex]);
  }

  function replaceCurrent() {
    if (!input.value || !onBeforeAction()) return;
    if (stateKey() !== lastBuiltKey || matches.length === 0) rebuild({ jump: true });
    if (currentIndex < 0 || currentIndex >= matches.length) return;
    const target = matches[currentIndex];
    const tabs = getTabs();
    const tabObj = tabs.find((t) => t.id === target.tab);
    if (!tabObj?.grid) return;
    // Undo is kept per tab, so the match's tab is shown before its cell changes.
    if (target.tab !== activeTabOf()) onSelectMatch?.(target);

    let outcome = "skipped";
    runWrite(() => {
      outcome = applyCellReplacement(tabObj.grid, target.ref, {
        ...findOptions(),
        replacement: replaceInput.value,
        tokenize: getTokenize?.(),
      });
    });

    if (outcome === "refused") {
      onNotice?.("1 formula would not be valid and was left alone.");
    } else if (outcome === "skipped" && target.formula && !formulaCheck.checked) {
      onNotice?.("That match is a formula's result. Turn on Search formulas to change the formula.");
    }
    onAfterReplace?.();

    const freshTabs = scopeTabs();
    const tabOrder = new Map(freshTabs.map((t, i) => [t.id, i]));
    lastBuiltKey = stateKey();
    matches = findMatches(freshTabs, findOptions());
    if (matches.length === 0) {
      currentIndex = -1;
      syncControls();
      return;
    }
    const nextIdx = matches.findIndex((m) => compareMatchPos(tabOrder, m, target) > 0);
    currentIndex = nextIdx !== -1 ? nextIdx : 0;
    syncControls();
    onSelectMatch?.(matches[currentIndex]);
  }

  let replacing = false;

  // Replace all covers the same tabs as the search: every tab, or the shown one with This tab only.
  function replaceAllInScope() {
    if (!input.value || !onBeforeAction()) return;
    const tabs = scopeTabs().filter((t) => t.grid);
    if (tabs.length === 0) return;
    // Each cell written announces a change; searching every tab again per cell made a large
    // Replace all freeze the tab, so it searches once at the end.
    replacing = true;
    let result;
    try {
      result = replaceAllOnTabs(tabs, activeTabOf(), {
        ...findOptions(),
        replacement: replaceInput.value,
        history,
        runWrite,
        tokenize: getTokenize?.(),
      });
    } finally {
      replacing = false;
    }
    const { replaced, refused, tabs: tabsChanged } = result;
    onAfterReplace?.();
    rebuild({ jump: false });
    onNotice?.(replaceNoticeText(replaced, refused, tabsChanged));
  }

  function open({ replace = false } = {}) {
    openState = true;
    replaceOpen = Boolean(replace);
    setShown(replaceRow, replaceOpen, "flex");
    setShown(bar, true, "flex");
    rebuild({ jump: false });
    input.focus();
    input.select?.();
  }

  function close({ restoreFocus = false } = {}) {
    if (!openState) return;
    openState = false;
    setShown(bar, false, "flex");
    if (restoreFocus) onClose?.();
  }

  input.addEventListener("input", () => rebuild({ jump: true }));
  for (const box of [formulaCheck, caseCheck, wholeCheck, tabCheck]) box.addEventListener("change", () => rebuild({ jump: true }));

  bar.addEventListener("keydown", (event) => {
    // Inside the bar, Ctrl+H would open the browser's history and Ctrl+F the browser's find.
    const intent = keyIntent(event, { platform: container.ownerDocument?.defaultView?.navigator?.platform ?? "" });
    if (intent?.type === "findReplace" || intent?.type === "find") {
      event.preventDefault();
      event.stopPropagation();
      open({ replace: intent.type === "findReplace" || replaceOpen });
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
      return;
    }
    if (event.key === "Enter" && event.target === input) {
      event.preventDefault();
      event.stopPropagation();
      step(event.shiftKey ? -1 : 1);
      return;
    }
    if (event.key === "Enter" && event.target === replaceInput) {
      event.preventDefault();
      event.stopPropagation();
      replaceCurrent();
    }
  });

  syncControls();

  return {
    el: bar,
    input,
    replaceInput,
    replaceRow,
    replaceBtn,
    replaceAllBtn,
    formulaCheck,
    caseCheck,
    wholeCheck,
    tabCheck,
    countText,
    get isOpen() {
      return openState;
    },
    get isReplaceOpen() {
      return openState && replaceOpen;
    },
    get matches() {
      return matches.slice();
    },
    get currentIndex() {
      return currentIndex;
    },
    open,
    close,
    step,
    replaceCurrent,
    replaceAll: replaceAllInScope,
    syncTab() {
      if (!openState) return;
      if (!replacing && stateKey() !== lastBuiltKey) rebuild({ jump: false });
      else syncReplaceControls();
    },
    refresh() {
      if (openState && !replacing) rebuild({ jump: false });
    },
    dispose() {
      openState = false;
      bar.remove();
    },
  };
}

export function createFindController(ctx) {
  let bar = null;

  function ensureBar() {
    bar ??= createFindBar({
      theme: ctx.chrome.theme,
      container: ctx.chrome.findSlot,
      getTabs: () => ctx.tabs.shown().map((t) => ({ id: t.id, name: t.name, grid: ctx.gridOf(t.table), rowHidden: ctx.viewOf(t.id).rowHidden })),
      getActiveTab: () => ctx.tabs.activeId || ctx.getSel()?.tab || "",
      getActivePos: () => {
        const info = ctx.activeCellInfo();
        const sel = ctx.getSel();
        return info
          ? { tab: info.tab, r: Math.max(0, info.r), c: Math.max(0, info.c) }
          : { tab: sel?.tab ?? "", r: 0, c: 0 };
      },
      history: ctx.history,
      runWrite: (fn) => ctx.writeGrid(fn),
      getTokenize: () => ctx.win.Sap?.grid?.tokenize,
      onBeforeAction: () => ctx.ensureReadyForAction(),
      onAfterReplace: () => {
        ctx.refreshStatus();
        ctx.syncUI({ announce: true });
      },
      onNotice: (msg) => ctx.chrome.showNotice(msg),
      onSelectMatch: (match) => {
        if (!ctx.ensureReadyForAction()) return;
        const view = ctx.viewOf(match.tab);
        if (view.rows.length === 0 || view.cols.length === 0) return;
        const sel = ctx.getSel();
        const entered = match.tab !== sel?.tab;
        if (entered) ctx.tabs.show(match.tab);
        const base = entered ? createSelection(view, match.tab) : sel;
        ctx.applyMove(selectCell(view, base, match.r, match.c, { extend: false }), { announce: true, enteredTab: entered });
      },
      onClose: () => ctx.editor.focus(),
    });
    return bar;
  }

  return {
    open: (opts) => ensureBar().open(opts),
    syncTab: () => bar?.syncTab(),
    refresh: () => bar?.refresh(),
    dispose: () => bar?.dispose(),
  };
}
