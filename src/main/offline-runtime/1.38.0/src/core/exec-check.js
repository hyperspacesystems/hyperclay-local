// The developer's warning for elem.exec.<name>() calls the code fingerprint
// cannot see. Hyperclay Desktop counts an attribute as code only when the page's code
// names it in a literal exec call (EXEC_CALL, the same rule as htmlclay's
// internal/codeset/v2.go). A name built at run time leaves that attribute out,
// so a change to it runs without the code-change question.
import { ACTIVE_ATTR, DATA_SCRIPT_TYPES, EXEC_CALL, SAP_ATTRS, sapScope, sapStart, sapWalk } from "./code-attrs.js";
import { PERMISSIONS_DOCS } from "./docs-links.js";

export const EXEC_UNSEEN = "This exec call names its attribute at run time, so Hyperclay Desktop does not count it as code or ask before a change runs. Write the attribute name in the call, as in elem.exec.save().";
const warned = new Set();

function namesIn(text, into) {
  for (const m of text.matchAll(EXEC_CALL)) into.add((m[1] ?? m[2] ?? m[3] ?? m[4]).toLowerCase());
}

// seenNames is every name a literal exec call in the page's code names: inline
// scripts first, then attributes that are code (event handlers and the like,
// and any attribute an exec call already named), until no new name appears.
function seenNames(doc) {
  const seen = new Set();
  for (const script of doc.querySelectorAll("script:not([src])")) {
    const type = (script.getAttribute("type") || "").trim().toLowerCase();
    if (!DATA_SCRIPT_TYPES.has(type)) namesIn(script.textContent, seen);
  }
  const scope = sapScope(doc);
  const attrs = [];
  for (const { el, inSap } of sapWalk(doc, scope, sapStart(scope))) {
    for (const attr of el.attributes) attrs.push({ attr, inSap });
  }
  const read = new Set();
  for (let grew = true; grew; ) {
    grew = false;
    for (const { attr, inSap } of attrs) {
      const name = attr.name.toLowerCase();
      if (read.has(attr) || !(ACTIVE_ATTR.test(name) || (inSap && SAP_ATTRS.has(name)) || seen.has(name))) continue;
      read.add(attr);
      const before = seen.size;
      namesIn(attr.value, seen);
      if (seen.size > before) grew = true;
    }
  }
  return seen;
}

// checkExecName warns once when no literal exec call in the page names the
// attribute name, and reports whether it warned.
export function checkExecName(name, doc = document) {
  const key = String(name).toLowerCase();
  if (warned.has(key) || ACTIVE_ATTR.test(key) || seenNames(doc).has(key)) return false;
  warned.add(key);
  console.warn(`elem.exec.${name}(): ${EXEC_UNSEEN} ${PERMISSIONS_DOCS}#calling-attribute-code-with-exec`);
  return true;
}
