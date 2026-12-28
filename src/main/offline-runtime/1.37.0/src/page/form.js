// The form block's model and insert command, loaded only when a form is first needed.
import { state } from "../vendor/prosemirror.vendor.js";
import { schema } from "./schema.js";
import { isKey, keyBetween, newId } from "./model.js";
import { outline } from "./blocks.js";
import { asStep } from "./blocksel.js";
import { normalizeFields, normalizeForm, FORM_KINDS, FORM_THANKS, FORM_TITLE_PLACEHOLDER } from "./projection.js";

export { normalizeFields, normalizeForm, FORM_KINDS, FORM_THANKS, FORM_TITLE_PLACEHOLDER };

const { TextSelection } = state;
const N = schema.nodes;

export const FORM_KIND_LABELS = Object.freeze({ text: "Text", email: "Email", date: "Date", textarea: "Long text" });
export const FORM_BOOKING_SUBMIT = "Request booking";
export const FORM_BOOKING_THANKS = "Thanks, your booking request was sent.";

export const CONTACT_FIELDS = Object.freeze([
  Object.freeze({ id: "f-name", name: "name", label: "Name", kind: "text", required: true, placeholder: "" }),
  Object.freeze({ id: "f-email", name: "email", label: "Email", kind: "email", required: true, placeholder: "" }),
  Object.freeze({ id: "f-message", name: "message", label: "Message", kind: "textarea", required: true, placeholder: "" }),
]);

export const BOOKING_FIELDS = Object.freeze([
  Object.freeze({ id: "f-name", name: "name", label: "Name", kind: "text", required: true, placeholder: "" }),
  Object.freeze({ id: "f-email", name: "email", label: "Email", kind: "email", required: true, placeholder: "" }),
  Object.freeze({ id: "f-date", name: "date", label: "Preferred date", kind: "date", required: true, placeholder: "" }),
  Object.freeze({ id: "f-details", name: "details", label: "Details", kind: "textarea", required: false, placeholder: "" }),
]);

export const FORM_PRESETS = Object.freeze({
  contact: Object.freeze({ label: "Contact", title: "", submitLabel: FORM_TITLE_PLACEHOLDER, thanks: FORM_THANKS, fields: CONTACT_FIELDS }),
  booking: Object.freeze({ label: "Booking request", title: "", submitLabel: FORM_BOOKING_SUBMIT, thanks: FORM_BOOKING_THANKS, fields: BOOKING_FIELDS }),
});

export function presetForm(name) {
  const preset = FORM_PRESETS[name] ?? FORM_PRESETS.contact;
  return {
    title: preset.title,
    fields: normalizeFields(preset.fields.map((field) => ({ ...field }))),
    submitLabel: preset.submitLabel,
    thanks: preset.thanks,
  };
}

const RESERVED_FIELD_NAMES = new Set(["formtoken", "formsignals", "site", "contact_me_by_fax_only"]);

export function fieldNameFor(fields, base = "field") {
  const used = new Set((Array.isArray(fields) ? fields : []).map((field) => field?.name));
  let n = 1;
  while (used.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

export function slugFieldName(fields, label = "", kind = "text", skipIndex = -1) {
  const list = Array.isArray(fields) ? fields : [];
  const used = new Set(list.filter((_, i) => i !== skipIndex).map((field) => field?.name));
  if (kind === "email" && !used.has("email")) return "email";
  let base = String(label ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || "field";
  if (RESERVED_FIELD_NAMES.has(base.replace(/_/g, "")) || RESERVED_FIELD_NAMES.has(base)) base = `field_${base}`;
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

export function fieldIdFor(fields, base = "f") {
  const used = new Set((Array.isArray(fields) ? fields : []).map((field) => field?.id));
  let n = 1;
  while (used.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

export const makeForm = (preset = "contact") => N.form.create({ id: newId(), ...presetForm(preset) });

const keyAfter = (pos, next) => (isKey(pos) && (next === null || (isKey(next) && pos < next)) ? keyBetween(pos, next) : null);
const indexOfId = (doc, id) => {
  let found = -1;
  doc.forEach((n, _, i) => { if (n.attrs.id === id) found = i; });
  return found;
};
const stale = { ok: false, code: "stale-target" };

// A form takes the place of an empty line, otherwise it goes after the line's whole
// subtree at the line's own level, with an empty paragraph below it holding the caret.
export function insertFormNode(st, dispatch, form = makeForm(), remove = null, index = null) {
  const tr = st.tr;
  if (remove) tr.delete(remove.from, remove.to);
  index ??= tr.doc.resolve(tr.mapping.map(st.selection.head)).index(0);
  const ents = outline(tr.doc);
  const line = tr.doc.child(index);
  const empty = line.isTextblock && line.content.size === 0;
  const last = empty ? index : ents[index].subEnd;
  const from = empty ? ents[index].at : ents[last].end;
  const next = ents[last + 1]?.node.attrs.pos ?? null;
  const parent = line.attrs.parent ?? null;
  const pos = empty ? line.attrs.pos : keyAfter(ents[last].node.attrs.pos, next);
  const placed = N.form.create({ ...form.attrs, ...(empty ? { id: line.attrs.id } : {}), pos, parent });
  const after = N.paragraph.create({ id: newId(), pos: keyAfter(pos, next), parent });
  tr.replaceWith(from, empty ? ents[index].end : from, [placed, after]);
  tr.setSelection(TextSelection.create(tr.doc, from + placed.nodeSize + 1));
  if (dispatch) dispatch(asStep(tr).scrollIntoView());
  return true;
}

// A form is a block only a newer page format reads, so its first write asks the format
// gate; the block and typed query captured before loading are checked again after it answers.
export function formFromSlash(view, target = null, remove = null) {
  const spec = typeof target === "number"
    ? { id: view.state.doc.maybeChild(target)?.attrs.id ?? null, del: remove && { ...remove, text: view.state.doc.textBetween(remove.from, remove.to) } }
    : (target ?? { id: null, del: null });
  const now = view.state;
  const at = spec.id === null ? -1 : indexOfId(now.doc, spec.id);
  if (at < 0 || (spec.del && (spec.del.to > now.doc.content.size || now.doc.textBetween(spec.del.from, spec.del.to) !== spec.del.text))) return stale;
  insertFormNode(now, (step) => view.dispatch(step), makeForm(), spec.del, at);
  view.focus();
  return { ok: true };
}
