// richclay places its floating bar by the edges of the view and by the field. The Clay menu floats in a corner of the
// same view and lies above everything, so a bar that would end up under it takes the nearest free place instead: below
// the field, or beside the menu when the field leaves no room there.
const FIELD_GAP = 16;
const EDGE = 8;

const meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function clearOfMenu({ root, editor }) {
  const { button, embedded } = window.clay?.menu ?? {};
  const menu = embedded ? null : button?.closest(".clay-menu")?.getBoundingClientRect();
  const { left, right, top, bottom } = root.getBoundingClientRect();
  if (!menu || !meets({ left, right, top, bottom }, menu)) return;
  const height = bottom - top;
  const last = (window.visualViewport?.height ?? window.innerHeight) - EDGE - height;
  const free = (y) => y >= EDGE && y <= last && !meets({ left, right, top: y, bottom: y + height }, menu);
  const y = [editor.element.getBoundingClientRect().bottom + FIELD_GAP, menu.bottom + EDGE, menu.top - EDGE - height].find(free);
  if (y !== undefined) root.style.setProperty("transform", `translate(${Math.round(left)}px, ${Math.round(y)}px)`, "important");
}

const kept = new WeakSet();

export function keepClearOfMenu(float) {
  if (!float || kept.has(float)) return;
  kept.add(float);
  const place = float.reposition;
  float.reposition = () => {
    place.call(float);
    if (!float.hidden) clearOfMenu(float);
  };
  float.reposition();
}
