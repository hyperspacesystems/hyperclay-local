// The form block's edit view: the form the visitor will see stays inert here (its
// submit is always stopped) and the controls beside it rewrite the node's attributes
// through one setNodeMarkup transaction each, so undo and live sync carry them.
import { history } from "../vendor/prosemirror.vendor.js";
import { FORM_KINDS, FORM_KIND_LABELS, FORM_THANKS, FORM_TITLE_PLACEHOLDER, normalizeFields, presetForm, fieldIdFor, slugFieldName } from "./form.js";

const isTextEntry = (target) => (target?.tagName === "INPUT" && target.type !== "checkbox") || target?.tagName === "TEXTAREA";
const structureKey = (fields) => fields.map((f) => `${f.id}:${f.kind}`).join("|");

const svg = (body) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const ICONS = {
  up: svg('<path d="M8 12.75v-9.5M4.25 7 8 3.25 11.75 7"/>'),
  down: svg('<path d="M8 3.25v9.5M4.25 9 8 12.75 11.75 9"/>'),
  close: svg('<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>'),
  plus: svg('<path d="M8 3.25v9.5M3.25 8h9.5"/>'),
};

const el = (doc, tag, cls, attrs = {}, text) => {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    node.setAttribute(name, value === true ? "" : String(value));
  }
  if (text !== undefined) node.textContent = text;
  return node;
};

const rawAttrs = (attrs) => ({
  title: typeof attrs.title === "string" ? attrs.title : "",
  fields: normalizeFields(attrs.fields),
  submitLabel: typeof attrs.submitLabel === "string" ? attrs.submitLabel : FORM_TITLE_PLACEHOLDER,
  thanks: typeof attrs.thanks === "string" ? attrs.thanks : FORM_THANKS,
});

export class FormView {
  constructor(node, view, getPos, { undo = null, redo = null } = {}) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;
    this.undo = undo;
    this.redo = redo;
    this.focusAfter = null;
    this.renderedKey = null;
    const doc = view.dom.ownerDocument;
    this.dom = el(doc, "form", "blockeditor-form", { "data-type": "form", contenteditable: "false" });
    this.dom.dataset.id = node.attrs.id ?? "";
    this.dom.addEventListener("submit", (event) => event.preventDefault());
    this.dom.addEventListener("click", (event) => this.click(event));
    this.dom.addEventListener("input", (event) => this.input(event));
    this.dom.addEventListener("change", (event) => this.change(event));
    this.dom.addEventListener("keydown", (event) => this.keydown(event));
    this.render();
  }

  keydown(event) {
    const key = event.key?.toLowerCase?.() ?? "";
    if ((event.metaKey || event.ctrlKey) && (key === "z" || key === "y") && !isTextEntry(event.target)) {
      event.preventDefault();
      if (key === "y" || event.shiftKey) {
        if (this.redo) this.redo();
        else history.redoNoScroll(this.view.state, this.view.dispatch);
      } else if (this.undo) {
        this.undo();
      } else {
        history.undoNoScroll(this.view.state, this.view.dispatch);
      }
    }
  }

  patch(attrs, { close = false } = {}) {
    if (!this.view.editable) return;
    const pos = this.getPos?.();
    if (typeof pos !== "number") return;
    const next = { ...this.node.attrs, ...attrs };
    let tr = this.view.state.tr;
    if (close) tr = history.closeHistory(tr);
    tr = tr.setNodeMarkup(pos, null, next);
    if (close) tr = history.closeHistory(tr);
    this.view.dispatch(tr);
  }

  patchField(index, attrs, options) {
    const fields = rawAttrs(this.node.attrs).fields.map((field, i) => (i === index ? { ...field, ...attrs } : field));
    this.patch({ fields }, options);
  }

  click(event) {
    const preset = event.target.closest?.("[data-preset]");
    if (preset) {
      const applied = presetForm(preset.dataset.preset);
      this.patch({ fields: applied.fields, submitLabel: applied.submitLabel, thanks: applied.thanks }, { close: true });
      return;
    }
    const button = event.target.closest?.("[data-action]");
    if (!button) return;
    const fields = rawAttrs(this.node.attrs).fields;
    const index = Number(button.dataset.index);
    const action = button.dataset.action;
    if (action === "add") {
      const label = "New field";
      const field = { id: fieldIdFor(fields, "f"), name: slugFieldName(fields, label, "text"), label, kind: "text", required: false, placeholder: "" };
      this.focusAfter = `label:${fields.length}`;
      this.patch({ fields: [...fields, field] }, { close: true });
      return;
    }
    if (!Number.isInteger(index) || index < 0 || index >= fields.length) return;
    if (action === "remove") {
      this.focusAfter = fields.length > 1 ? `remove:${Math.min(index, fields.length - 2)}` : "add";
      this.patch({ fields: fields.filter((_, i) => i !== index) }, { close: true });
      return;
    }
    const to = action === "up" ? index - 1 : action === "down" ? index + 1 : -1;
    if (to < 0 || to >= fields.length) return;
    const next = fields.slice();
    [next[index], next[to]] = [next[to], next[index]];
    this.focusAfter = `${action}:${to}`;
    this.patch({ fields: next }, { close: true });
  }

  input(event) {
    const target = event.target;
    if (!target.matches?.("input, textarea")) return;
    if (target.dataset.formPart === "title") this.patch({ title: target.value });
    else if (target.dataset.formPart === "submit") this.patch({ submitLabel: target.value });
    else if (target.dataset.formPart === "thanks") this.patch({ thanks: target.value });
    else if (target.dataset.formPart === "label") {
      const index = Number(target.dataset.index);
      const fields = rawAttrs(this.node.attrs).fields;
      if (!Number.isInteger(index) || index < 0 || index >= fields.length) return;
      this.patchField(index, { label: target.value, name: slugFieldName(fields, target.value, fields[index].kind, index) });
    }
  }

  change(event) {
    const target = event.target;
    const index = Number(target.dataset?.index);
    if (!Number.isInteger(index)) return;
    const fields = rawAttrs(this.node.attrs).fields;
    if (index < 0 || index >= fields.length) return;
    if (target.dataset.formPart === "kind" && FORM_KINDS.includes(target.value)) {
      this.patchField(index, { kind: target.value, name: slugFieldName(fields, fields[index].label, target.value, index) }, { close: true });
    } else if (target.dataset.formPart === "required") {
      this.patchField(index, { required: target.checked }, { close: true });
    }
  }

  update(node) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    const attrs = rawAttrs(this.node.attrs);
    const key = structureKey(attrs.fields);
    if (!this.focusAfter && this.renderedKey === key && this.dom.firstChild) {
      this.syncValues(attrs);
    } else {
      this.render();
    }
    return true;
  }

  syncValues(attrs) {
    const doc = this.dom.ownerDocument;
    const active = doc.activeElement;
    this.dom.dataset.id = this.node.attrs.id ?? "";
    for (const [name, preset] of Object.entries({ contact: presetForm("contact"), booking: presetForm("booking") })) {
      const same = attrs.fields.length === preset.fields.length && attrs.fields.every((f, i) => f.id === preset.fields[i].id && f.kind === preset.fields[i].kind);
      const button = this.dom.querySelector(`[data-preset="${name}"]`);
      if (button) button.setAttribute("aria-pressed", same ? "true" : "false");
    }
    const setVal = (selector, value) => {
      const node = this.dom.querySelector(selector);
      if (node && node !== active && node.value !== value) node.value = value;
    };
    setVal('[data-form-part="title"]', attrs.title);
    setVal('[data-form-part="submit"]', attrs.submitLabel);
    setVal('[data-form-part="thanks"]', attrs.thanks);
    attrs.fields.forEach((field, index) => {
      setVal(`[data-form-part="label"][data-index="${index}"]`, field.label);
      const kind = this.dom.querySelector(`[data-form-part="kind"][data-index="${index}"]`);
      if (kind && kind !== active && kind.value !== field.kind) kind.value = field.kind;
      const req = this.dom.querySelector(`[data-form-part="required"][data-index="${index}"]`);
      if (req && req.checked !== field.required) req.checked = field.required;
    });
  }

  render() {
    const doc = this.dom.ownerDocument;
    const active = doc.activeElement;
    const held = active && this.dom.contains(active) ? active.dataset?.focus ?? null : null;
    const range = held && typeof active.selectionStart === "number" ? [active.selectionStart, active.selectionEnd] : null;
    const attrs = rawAttrs(this.node.attrs);
    this.renderedKey = structureKey(attrs.fields);
    this.dom.dataset.id = this.node.attrs.id ?? "";
    const part = (name, index) => (index === undefined ? name : `${name}:${index}`);

    const controls = el(doc, "div", "blockeditor-form-controls");
    const presets = el(doc, "div", "blockeditor-form-presets", { role: "group", "aria-label": "Form preset" });
    for (const [name, preset] of Object.entries({ contact: presetForm("contact"), booking: presetForm("booking") })) {
      const same = attrs.fields.length === preset.fields.length && attrs.fields.every((f, i) => f.id === preset.fields[i].id && f.kind === preset.fields[i].kind);
      presets.append(el(doc, "button", "blockeditor-form-preset", {
        type: "button", "data-preset": name, "aria-pressed": same ? "true" : "false", "data-focus": `preset:${name}`,
      }, name === "contact" ? "Contact" : "Booking request"));
    }
    controls.append(presets);

    const title = el(doc, "input", "blockeditor-form-title-input", {
      type: "text", "data-form-part": "title", "data-focus": part("title"), "aria-label": "Form title",
      placeholder: "Form title (optional)", value: attrs.title,
    });
    title.value = attrs.title;
    controls.append(title);

    const rows = el(doc, "div", "blockeditor-form-rows");
    attrs.fields.forEach((field, index) => {
      const row = el(doc, "div", "blockeditor-form-row", { "data-index": index });
      const label = el(doc, "input", "blockeditor-form-label-input", {
        type: "text", "data-form-part": "label", "data-index": index, "data-focus": part("label", index),
        "aria-label": `Field ${index + 1} label`, placeholder: "Field label",
      });
      label.value = field.label;
      const kind = el(doc, "select", "blockeditor-form-kind", {
        "data-form-part": "kind", "data-index": index, "data-focus": part("kind", index), "aria-label": `Field ${index + 1} type`,
      });
      for (const name of FORM_KINDS) {
        const option = el(doc, "option", null, { value: name }, FORM_KIND_LABELS[name]);
        option.value = name;
        kind.append(option);
      }
      kind.value = field.kind;
      const requiredLabel = el(doc, "label", "blockeditor-form-required");
      const required = el(doc, "input", null, {
        type: "checkbox", "data-form-part": "required", "data-index": index, "data-focus": part("required", index),
      });
      required.checked = field.required;
      requiredLabel.append(required, doc.createTextNode(" Required"));
      const up = el(doc, "button", "blockeditor-form-field-action", {
        type: "button", "data-action": "up", "data-index": index, "data-focus": part("up", index),
        "aria-label": `Move field ${index + 1} up`, title: "Move up", disabled: index === 0,
      });
      up.innerHTML = ICONS.up;
      const down = el(doc, "button", "blockeditor-form-field-action", {
        type: "button", "data-action": "down", "data-index": index, "data-focus": part("down", index),
        "aria-label": `Move field ${index + 1} down`, title: "Move down", disabled: index === attrs.fields.length - 1,
      });
      down.innerHTML = ICONS.down;
      const remove = el(doc, "button", "blockeditor-form-field-action blockeditor-form-field-remove", {
        type: "button", "data-action": "remove", "data-index": index, "data-focus": part("remove", index),
        "aria-label": `Remove field ${index + 1}`, title: "Remove field",
      });
      remove.innerHTML = ICONS.close;
      row.append(label, kind, requiredLabel, up, down, remove);
      rows.append(row);
    });
    controls.append(rows);

    const add = el(doc, "button", "blockeditor-form-add", { type: "button", "data-action": "add", "data-focus": "add" });
    add.innerHTML = ICONS.plus;
    add.append(doc.createTextNode(" Add field"));
    controls.append(add);

    const foot = el(doc, "div", "blockeditor-form-foot");
    const submit = el(doc, "input", "blockeditor-form-submit-input", {
      type: "text", "data-form-part": "submit", "data-focus": part("submit"),
      "aria-label": "Submit button label", placeholder: FORM_TITLE_PLACEHOLDER,
    });
    submit.value = attrs.submitLabel;
    const thanks = el(doc, "input", "blockeditor-form-thanks-input", {
      type: "text", "data-form-part": "thanks", "data-focus": part("thanks"),
      "aria-label": "Thank-you message", placeholder: FORM_THANKS,
    });
    thanks.value = attrs.thanks;
    foot.append(submit, thanks);
    controls.append(foot);

    this.dom.replaceChildren(controls);

    const restore = this.focusAfter ?? held;
    this.focusAfter = null;
    if (restore) {
      const target = [...this.dom.querySelectorAll("[data-focus]")].find((node) => node.dataset.focus === restore && !node.disabled);
      if (target) {
        target.focus();
        if (range) target.setSelectionRange?.(...range);
      }
    }
  }

  stopEvent() { return true; }
  ignoreMutation() { return true; }
  destroy() {}
}

export const FORM_VIEW = (node, view, getPos) => new FormView(node, view, getPos);
