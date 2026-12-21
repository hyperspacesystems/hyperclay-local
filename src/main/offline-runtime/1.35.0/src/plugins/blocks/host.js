// What the blocks layer borrows from the modules that own it: richclay's editor and
// saved form, add-from's data-id maker, and sortable's move with its admission hook.
// Each comes through import(), never a static import. The loader runs all three on a
// blocks page, and a static import would move each into a chunk shared with this
// plugin: one more request on every page that loads them and has no blocks.
export const host = {};

let borrowed = null;

export const borrow = () => (borrowed ??= Promise.all([import("../richclay.js"), import("../../attrs/add-from.js"), import("../sortable.js")]).then(([richclay, addFrom, sortable]) => {
  host.RichClay = richclay.RichClay;
  host.fieldForm = richclay.fieldForm;
  host.newId = addFrom.newId;
  host.move = sortable.move;
  host.admitMoves = sortable.admitMoves;
}));
