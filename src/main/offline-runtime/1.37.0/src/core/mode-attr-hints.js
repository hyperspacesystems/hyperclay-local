// A mode attribute that does nothing fails without a word, so the page only looks broken. Edit mode
// loads this file a moment after the page is ready (admin-attrs.js), and it names each one in the
// console once, with what to write instead.
const DOCS = "https://clayjs.com/docs/guide/edit-mode/#mode-attributes-one-file-for-editors-and-viewers";
const DEAD = `//@*[starts-with(name(), "editmode:") or starts-with(name(), "viewmode:")]
  [not(contains(" editmode:contenteditable editmode:resource viewmode:disabled viewmode:readonly ", concat(" ", name(), " ")))]
  [not(name() = "editmode:onclick" and (../@onclick or ../@inert-onclick))]`;

const hintFor = (name) => (name === "editmode:onclick"
  ? "clayjs: in edit mode, editmode:onclick turns on the code in inert-onclick, and this element has none. Write <button editmode:onclick inert-onclick=\"yourCode()\">."
  : `clayjs: ClayJS has no "${name}" attribute, so it does nothing. To show an element only while editing, use show-when:editmode="true". Valid editmode: and viewmode: attributes are editmode:contenteditable, editmode:onclick, editmode:resource, viewmode:disabled, and viewmode:readonly.`);

export function warnAboutDeadModeAttributes() {
  const found = document.evaluate(DEAD, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
  const named = new Set();
  for (let i = 0; i < found.snapshotLength; i += 1) {
    const { name, ownerElement } = found.snapshotItem(i);
    if (named.has(name)) continue;
    named.add(name);
    console.warn(`${hintFor(name)} ${DOCS}`, ownerElement);
  }
}

warnAboutDeadModeAttributes();
