// Where the person is in the editor, carried across a code swap (plugins/page.js): the
// caret as a block id and a text offset in that block, the top block on screen and its
// distance from the top of the window, and whether the editor had focus.
import { state } from "../vendor/prosemirror.vendor.js";

const { TextSelection } = state;

function pointOf(doc, pos) {
  const $pos = doc.resolve(pos);
  if ($pos.depth < 1) return null;
  return { id: $pos.node(1).attrs.id ?? null, offset: pos - $pos.start(1) };
}

function positionOf(doc, point) {
  if (!point?.id) return null;
  let found = null;
  doc.forEach((node, pos) => {
    if (found === null && node.attrs.id === point.id) found = Math.min(pos + 1 + point.offset, pos + node.nodeSize - 1);
  });
  return found;
}

const blockElements = (view) => [...view.dom.children].filter((el) => el.dataset?.id);

export function placeOf(view) {
  const { doc, selection } = view.state;
  const top = blockElements(view).find((el) => el.getBoundingClientRect().bottom > 0);
  return {
    anchor: pointOf(doc, selection.anchor),
    head: pointOf(doc, selection.head),
    focused: view.hasFocus(),
    top: top ? { id: top.dataset.id, offset: top.getBoundingClientRect().top } : null,
  };
}

export function returnToPlace(view, place) {
  const { doc } = view.state;
  const head = positionOf(doc, place.head);
  if (head !== null) {
    const anchor = positionOf(doc, place.anchor) ?? head;
    try {
      view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(anchor), doc.resolve(head))).setMeta("addToHistory", false));
    } catch {}
  }
  const top = place.top && blockElements(view).find((el) => el.dataset.id === place.top.id);
  if (top) view.dom.ownerDocument.defaultView?.scrollBy(0, top.getBoundingClientRect().top - place.top.offset);
  if (place.focused) view.focus();
}
