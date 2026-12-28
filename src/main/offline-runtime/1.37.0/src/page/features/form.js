import { FormView } from "../form-view.js";

const FORM_CSS = `
:where(article[data-blockeditor], .blockeditor-editor) form[data-type="form"] { box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; max-width: var(--blockeditor-measure); padding: 16px; border: 1px solid var(--blockeditor-rule); border-radius: 8px; background: var(--blockeditor-callout-bg); color: var(--blockeditor-ink); font-family: var(--blockeditor-font); font-size: 15px; line-height: 1.45; }
:where(article[data-blockeditor], .blockeditor-editor) .blockeditor-form-title { margin: 0; font-family: var(--blockeditor-font-heading); font-size: 1.05em; font-weight: 600; line-height: 1.3; color: var(--blockeditor-ink-strong); }
:where(article[data-blockeditor], .blockeditor-editor) .blockeditor-form-field { display: flex; flex-direction: column; gap: 4px; }
:where(article[data-blockeditor], .blockeditor-editor) .blockeditor-form-label { font-size: 13px; font-weight: 500; color: var(--blockeditor-ink); }
:where(article[data-blockeditor], .blockeditor-editor) .blockeditor-form-field input, :where(article[data-blockeditor], .blockeditor-editor) .blockeditor-form-field textarea { box-sizing: border-box; width: 100%; min-width: 0; height: 34px; padding: 0 10px; border: 1px solid var(--blockeditor-rule); border-radius: 4px; background: var(--blockeditor-pop-bg); color: var(--blockeditor-ink); font: inherit; font-size: 14px; }
:where(article[data-blockeditor], .blockeditor-editor) .blockeditor-form-field textarea { height: auto; min-height: 76px; padding: 8px 10px; resize: vertical; }
:where(article[data-blockeditor], .blockeditor-editor) .blockeditor-form-actions { display: flex; }
:where(article[data-blockeditor], .blockeditor-editor) .blockeditor-form-submit { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; height: 36px; padding: 0 16px; border: 0; border-radius: 6px; background: var(--blockeditor-accent); color: var(--blockeditor-bg); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
:where(article[data-blockeditor], .blockeditor-editor) .blockeditor-form-submit:hover { filter: brightness(1.06); }
.blockeditor-form-controls { display: flex; flex-direction: column; gap: 10px; min-width: 0; font-family: var(--blockeditor-font); font-size: 13px; color: var(--blockeditor-pop-ink); }
.blockeditor-form-presets { display: flex; flex-wrap: wrap; gap: 6px; }
.blockeditor-form-preset { box-sizing: border-box; height: 28px; padding: 0 10px; border: 1px solid var(--blockeditor-pop-line); border-radius: var(--blockeditor-chrome-radius); background: none; color: var(--blockeditor-pop-ink); font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; }
.blockeditor-form-preset:hover { background: var(--blockeditor-pop-hover); }
.blockeditor-form-preset[aria-pressed="true"] { border-color: var(--blockeditor-chrome-line-moved); background: var(--blockeditor-pop-hover); font-weight: 600; }
.blockeditor-form-title-input, .blockeditor-form-label-input, .blockeditor-form-submit-input, .blockeditor-form-thanks-input, .blockeditor-form-kind { box-sizing: border-box; min-width: 0; height: 32px; padding: 0 8px; border: 1px solid var(--blockeditor-pop-line); border-radius: var(--blockeditor-chrome-radius); background-color: var(--blockeditor-pop-bg); color: var(--blockeditor-pop-ink); font: inherit; font-size: 13px; }
.blockeditor-form-title-input { font-weight: 600; }
.blockeditor-form-title-input::placeholder, .blockeditor-form-label-input::placeholder, .blockeditor-form-submit-input::placeholder, .blockeditor-form-thanks-input::placeholder { color: var(--blockeditor-ink-faint); }
.blockeditor-form-kind { flex: 0 1 112px; appearance: none; -webkit-appearance: none; padding-inline-end: 28px; background-image: conic-gradient(from -45deg at 50% 100%, currentColor 90deg, transparent 0); background-repeat: no-repeat; background-position: right 10px center; background-origin: border-box; background-size: 10px 5px; cursor: pointer; }
.blockeditor-form-rows { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.blockeditor-form-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.blockeditor-form-label-input { flex: 1 1 140px; }
.blockeditor-form-required { display: inline-flex; align-items: center; gap: 4px; color: var(--blockeditor-pop-muted); font-size: 12.5px; white-space: nowrap; cursor: pointer; }
.blockeditor-form-required input { margin: 0; accent-color: var(--blockeditor-accent); }
.blockeditor-form-field-action { display: inline-grid; place-items: center; flex: none; box-sizing: border-box; width: 28px; height: 28px; padding: 0; border: 1px solid var(--blockeditor-pop-line); border-radius: var(--blockeditor-chrome-radius); background: none; color: var(--blockeditor-pop-muted); cursor: pointer; }
.blockeditor-form-field-action:hover { background: var(--blockeditor-pop-hover); color: var(--blockeditor-pop-ink); }
.blockeditor-form-field-action:disabled { opacity: 0.4; cursor: default; background: none; }
.blockeditor-form-field-remove:hover { color: var(--blockeditor-danger); }
.blockeditor-form-field-action svg, .blockeditor-form-add svg { flex: none; width: 14px; height: 14px; }
.blockeditor-form-add { display: inline-flex; align-items: center; gap: 6px; align-self: flex-start; box-sizing: border-box; height: 30px; padding: 0 10px 0 8px; border: 1px solid var(--blockeditor-pop-line); border-radius: var(--blockeditor-chrome-radius); background: none; color: var(--blockeditor-ink-soft); font: inherit; font-size: 12.5px; cursor: pointer; }
.blockeditor-form-add:hover { background: var(--blockeditor-pop-hover); color: var(--blockeditor-pop-ink); }
.blockeditor-form-foot { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
.blockeditor-form-submit-input, .blockeditor-form-thanks-input { flex: 1 1 160px; }
.blockeditor-form :is(button, select, input, textarea):focus-visible { outline: 2px solid var(--blockeditor-accent); outline-offset: 2px; }
@media (max-width: 560px) {
  .blockeditor-form-title-input, .blockeditor-form-label-input, .blockeditor-form-submit-input, .blockeditor-form-thanks-input, .blockeditor-form-kind { height: 44px; font-size: 16px; }
  .blockeditor-form-preset, .blockeditor-form-add, .blockeditor-form-field-action { height: 44px; }
  .blockeditor-form-field-action { width: 44px; }
}
`;

export function createFeature({ undo = null, redo = null } = {}) {
  import("../../plugins/message.js").catch(() => {});
  return {
    id: "form",
    nodeViews: { form: (node, view, getPos) => new FormView(node, view, getPos, { undo, redo }) },
    css: FORM_CSS,
    dispose() {},
  };
}
