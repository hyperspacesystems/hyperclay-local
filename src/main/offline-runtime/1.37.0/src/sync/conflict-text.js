// A text loss names the spot where two edits met. The merge also took every change the
// other edit made beside that spot, and an agent that rewrites a whole note shares a word
// or two with it, so the spot can be a small part of what the person lost. When the text
// block outside the spots differs from what this tab had, the loss is the whole block.

/** Why Revert to mine leaves a loss alone, as its row says it. */
export const BLOCKED = "This spot changed again. Review the latest edit or download your copy.";
export const CANNOT = "This cannot be put back from here. Use Copy or Download my copy, then put it where you want it.";

const BREAK = "\u001E";
const ATOM = "\uFFFC";

// The text block around a side's spot, up to the block breaks on both sides of it.
export function blockOf({ text, start, end }) {
  const to = text.indexOf(BREAK, end);
  return { start: start ? text.lastIndexOf(BREAK, start - 1) + 1 : 0, end: to < 0 ? text.length : to };
}

const same = (a, b) => a.replaceAll("\u00A0", " ") === b.replaceAll("\u00A0", " ");
const breaks = (text) => text.split(BREAK).length;

// The words one side has outside the spots, whichever blocks they stand in.
function wordsOutside(spots, side) {
  const { text } = spots[0][side];
  let out = "";
  let from = 0;
  for (const spot of spots) {
    out += text.slice(from, spot[side].start);
    from = Math.max(from, spot[side].end);
  }
  return (out + text.slice(from)).replace(/[\u001E\s]/g, "");
}

// The spots the same merge recorded in the same text, this one included, in order.
function spotsOf(record, ledger) {
  const t = record.recovery.text;
  const ids = ledger?.recoveryOf?.(record.id)?.ids ?? [];
  const found = [...ids].filter((id) => id !== record.id).map((id) => ledger.get(id)?.recovery?.text)
    .filter((o) => o?.local && o.local.text === t.local.text && o.merged.text === t.merged.text);
  return [t, ...found].sort((a, b) => a.merged.start - b.merged.start || a.merged.end - b.merged.end);
}

/**
 * The block a text loss takes with it, as spans of the two texts, or null when the loss is
 * its own spot and nothing else. `fits` is false when the other edit also split or joined
 * blocks: which of today's blocks held the text is not known then.
 *
 * @param {Object} record - a ledger record with recovery.text
 * @param {?Object} ledger - clay.conflicts
 * @returns {?{local: {start: number, end: number}, merged: {start: number, end: number}, fits: boolean}}
 */
export function lostBlock(record, ledger) {
  const { local, merged } = record.recovery?.text ?? {};
  if (!local || !merged) return null;
  if ((local.text.slice(local.start, local.end) + merged.text.slice(merged.start, merged.end)).includes(BREAK)) return null;
  const mine = blockOf(local);
  const now = blockOf(merged);
  const all = spotsOf(record, ledger);
  const spots = all.filter((o) => o.merged.start >= now.start && o.merged.end <= now.end);
  const end = { local: { start: mine.end }, merged: { start: now.end } };
  let from = mine.start;
  let at = now.start;
  let changed = false;
  for (const spot of [...spots, end]) {
    changed ||= !same(local.text.slice(from, spot.local.start), merged.text.slice(at, spot.merged.start));
    from = spot.local.end;
    at = spot.merged.end;
  }
  if (!changed) return null;
  const fits = breaks(local.text.slice(0, mine.start)) === breaks(merged.text.slice(0, now.start)) &&
    breaks(local.text.slice(mine.end)) === breaks(merged.text.slice(now.end));
  // Blocks that were only split or joined still hold every word: the spot is the whole loss.
  if (!fits && wordsOutside(all, "local") === wordsOutside(all, "merged")) return null;
  return { local: mine, merged: now, fits };
}

/** All the text this tab had in the block a loss stands in, to copy, or "" when it held none. */
export function wholeText(local) {
  if (typeof local?.text !== "string") return "";
  const { start, end } = blockOf(local);
  return local.text.slice(start, end).replace(/[\uFFFC\u001E]/g, "\n").trim();
}

/**
 * What a row shows for a loss that took its whole text block: both blocks in full, or null.
 *
 * @returns {?{yours: string, now: string, fits: boolean}}
 */
export function lostBlockTexts(record, ledger) {
  const block = lostBlock(record, ledger);
  if (!block) return null;
  const { local, merged } = record.recovery.text;
  const read = (side, { start, end }) => side.text.slice(start, end).replaceAll(ATOM, "\n").trim();
  return { yours: read(local, block.local), now: read(merged, block.merged), fits: block.fits };
}
