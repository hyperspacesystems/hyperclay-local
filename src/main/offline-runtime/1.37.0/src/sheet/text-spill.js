// Text spill and the link look, as rules for the row window's stylesheet. A text cell
// wider than its column shows over the empty cells beside it, and a cell that holds one
// web address looks like a link. Nothing is written to a cell.

const esc = (id) => String(id).replace(/["\\]/g, "\\$&");
const rowOf = (scope, rowId) => `${scope}>tbody>tr[data-id="${esc(rowId)}"]`;

const WEB = /^(?:https?:\/\/\S+|mailto:\S+|www\.[^.\s]+\.\S+)$/i;
// The address a cell's text opens, or null: http, https, mailto, and www. as https.
export function linkOf(text) {
  const str = typeof text === "string" ? text.trim() : "";
  if (!WEB.test(str)) return null;
  const url = /^www\./i.test(str) ? `https://${str}` : str;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "mailto:") return parsed.pathname.trim() ? url : null;
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname ? url : null;
  } catch {
    return null;
  }
}
export const isLinkFormula = (formula) => /^=\s*HYPERLINK\s*\(/i.test(formula ?? "");

// How many pixels of a cell's text do not fit in it. A Range measures the text itself: a
// spilling cell's scrollWidth also counts its own backdrop, so it would never shrink back.
export function textMeasure(doc = document) {
  const range = doc.createRange();
  let pad = null;
  return (td) => {
    if (typeof range.getBoundingClientRect !== "function") return 0;
    if (pad === null) {
      const style = doc.defaultView.getComputedStyle(td);
      pad = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    }
    range.selectNodeContents(td);
    return Math.max(0, Math.ceil(range.getBoundingClientRect().width + pad - td.clientWidth));
  };
}

// What a row's cells are, read from the DOM: a missing trailing cell is an empty one.
// `over` is how many pixels of a cell's text do not fit, read only where text may spill.
export function readRow(tr, widths, measure = () => 0) {
  const cells = [];
  for (let c = 0; c < widths.length; c++) {
    const td = tr.cells[c];
    if (!td) {
      cells.push({ filled: false, covered: false, merged: false, width: widths[c], spills: false, link: false, over: 0, align: "" });
      continue;
    }
    const text = td.textContent;
    const formula = td.getAttribute("f");
    const filled = text !== "" || formula !== null;
    const merged = td.colSpan > 1 || td.rowSpan > 1;
    const plain = filled && !td.hasAttribute("n") && !td.hasAttribute("t");
    const wraps = td.style.whiteSpace !== "nowrap" && /wrap|normal/.test(td.style.whiteSpace);
    // Rotated text runs down the cell, so it never spills sideways.
    const rotated = /(?:^|;)\s*writing-mode\s*:/i.test(td.getAttribute("style") ?? "");
    const spills = plain && !merged && !td.hidden && !wraps && !rotated;
    cells.push({
      filled,
      covered: td.hidden,
      merged,
      width: widths[c],
      spills,
      link: plain && !td.hidden && (linkOf(text) !== null || isLinkFormula(formula)),
      over: spills ? measure(td) : 0,
      align: td.style.textAlign,
    });
  }
  return cells;
}

const open = (cell) => Boolean(cell) && !cell.filled && !cell.covered && !cell.merged && cell.width > 0;

// Which cells spill, how far each way in pixels, and never into or out of the frozen
// columns: a frozen cell is opaque, so text under it would be cut in the middle.
export function spillPlan(cells, frozen = 0) {
  const plan = [];
  cells.forEach((cell, c) => {
    if (c < frozen || !cell.spills || !(cell.over > 0)) return;
    const side = cell.align === "right" ? "left" : cell.align === "center" ? "both" : "right";
    const need = side === "both" ? cell.over / 2 : cell.over;
    const run = (step) => {
      let px = 0;
      for (let k = c + step; k >= frozen && k < cells.length && px < need && open(cells[k]); k += step) px += cells[k].width;
      return px;
    };
    const right = side === "left" ? 0 : run(1);
    const left = side === "right" ? 0 : run(-1);
    if (right > 0 || left > 0) plan.push({ c, left, right });
  });
  return plan;
}

// The spilling cell shows its overflow, cut where the empty run ends, above the cells it
// runs over, with a backdrop beside its own box that hides their lines up to the last one.
// The backdrop leaves the cell's own box clear, so its own fill still shows.
const BACKDROP = "linear-gradient(var(--surface,Canvas),var(--surface,Canvas))";
export function spillRules(scope, rowId, plan) {
  const row = rowOf(scope, rowId);
  return plan.map(({ c, left, right }) => {
    const cell = `${row}>td:nth-child(${c + 1})`;
    return `${cell}{overflow:visible;text-overflow:clip;position:relative;z-index:1;clip-path:inset(0 ${-right}px 0 ${-left}px)}` +
      `${cell}::before{content:"";position:absolute;z-index:-1;top:0;bottom:0;left:${-left}px;right:${-right}px;background:${BACKDROP} left/${left}px 100% no-repeat,${BACKDROP} right/${right}px 100% no-repeat}`;
  }).join("");
}

// Text that does not fit starts at the cell's left edge whatever its alignment, so a right
// aligned or centered cell that spills is moved back by the pixels that do not fit.
export function alignRules(scope, rowId, cells, plan) {
  const row = rowOf(scope, rowId);
  return plan.map(({ c }) => {
    const { align, over } = cells[c];
    const back = align === "right" ? over : align === "center" ? over / 2 : 0;
    return back > 0 ? `${row}>td:nth-child(${c + 1}){text-indent:${-back}px}` : "";
  }).join("");
}

export function linkRules(scope, rowId, cols, color = "LinkText") {
  if (cols.length === 0) return "";
  const row = rowOf(scope, rowId);
  return `${cols.map((c) => `${row}>td:nth-child(${c + 1})`).join(",")}{color:${color};text-decoration:underline}`;
}

// Rotated text runs along a cell's height, and the template's 26px cell height is the length it
// may take in that writing mode: Chromium cuts the text and Safari draws it over the rows around
// it. A rotated cell's height is the length its text needs, which grows its row as Google Sheets
// does, or the height someone gave its row, and its text never draws outside its box.
export function rotatedRules(scope) {
  const rotated = `td[style*="writing-mode"]`;
  return `${scope}>tbody>tr>${rotated}{height:auto;padding-top:4px;padding-bottom:4px;text-overflow:clip;clip-path:inset(0)}` +
    `${scope}>tbody>tr[style*="height"]>${rotated}{height:inherit;padding-top:0;padding-bottom:0}`;
}

// Every rule one body row needs, from its cells.
export function rowLook(scope, rowId, cells, frozen = 0) {
  const links = cells.map((cell, c) => (cell.link ? c : -1)).filter((c) => c !== -1);
  const plan = spillPlan(cells, frozen);
  return spillRules(scope, rowId, plan) + alignRules(scope, rowId, cells, plan) + linkRules(scope, rowId, links);
}
