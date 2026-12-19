import { blocksFromYValue } from "./decode.js";
import { createPageDoc } from "./layout.js";
import { buildPageValue, seedClientId } from "./migrate.js";
import { docFromValue, foldCount } from "./provider.js";
import { reduceRecoverable } from "./recovery.js";

export const FOLD = Object.freeze({ minBytes: 256 * 1024, keep: 0.5, saves: 512 * 1024 });

const bytesOf = (value) => JSON.stringify(value).length;

function hasRecoverable(value) {
  const doc = docFromValue(value, { strict: true });
  try {
    return reduceRecoverable(createPageDoc(doc)).list.length > 0;
  } finally {
    doc.destroy();
  }
}

export function foldPage(value, { minBytes = FOLD.minBytes, keep = FOLD.keep, saves = FOLD.saves } = {}) {
  const before = bytesOf(value);
  if (before < minBytes) return { value: null, code: "small", before };
  if (hasRecoverable(value)) return { value: null, code: "recoverable", before };
  const blocks = blocksFromYValue(value);
  const g = foldCount(value) + 1;
  const folded = { ...buildPageValue([{ blocks }], seedClientId(blocks, `fold:${g}:`)), g };
  const after = bytesOf(folded);
  if (after > before * keep && before - after < saves) return { value: null, code: "kept", before, after };
  return { value: folded, before, after };
}
