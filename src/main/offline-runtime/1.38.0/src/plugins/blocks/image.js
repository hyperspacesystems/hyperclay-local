// Images on a blocks page. A press on an image selects its unit and opens a popover
// under it: Replace, Duplicate and Delete, then the image's Description (its alt
// text) and Link. Replace, a file dropped on an image and a file dropped or pasted
// between rows all go through store(): cropped to the shape the page gives the image,
// then uploaded through clay.upload.
import { FONT_SANS, TOKENS } from "../../ui/bevel.js";
import { bevelBox, bevelButton, bevelInput, bevelSurface, bevelText } from "../../ui/bevel-controls.js";
import { say } from "../../ui/toast-lazy.js";
import { isPageName } from "../../lib/page-name.js";
import { imageParts } from "./rules.js";

// The types the cropper writes back as they came. Any other picture (an animated GIF,
// an SVG) uploads as it is, because a crop would flatten it.
const CROPS = new Set(["image/jpeg", "image/png", "image/webp"]);
// The pictures every browser shows. A HEIC photo from an iPhone, a TIFF or a PSD shows
// in Safari at most, so it never becomes an image's address.
const SHOWN = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif", "image/svg+xml"];

export const canStore = () => typeof window.clay?.upload === "function";

// The first image among dropped or pasted files.
export const imageFile = (data) => [...(data?.files ?? [])].find((file) => file.type.startsWith("image/")) ?? null;

// The shape a new picture keeps: the width and height the page gives the image, else
// the picture's own when `natural`. Null when neither is known. A new row copies only
// the attributes, so with none its picture keeps its own shape.
export function aspectOf(img, natural = true) {
  const width = Number(img.getAttribute("width"));
  const height = Number(img.getAttribute("height"));
  if (width > 0 && height > 0) return width / height;
  return natural && img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : null;
}

// A link typed as a site ("example.com/pricing") goes to that site, not to a page of
// that name beside this one. A file name ("about.html") stays a page beside it.
const SITE = /^(?:[a-z0-9-]+\.)+([a-z]{2,})(?::\d+)?(?:[/?#]|$)/i;
const FILE = /^(?:php|aspx?|pdf|png|jpe?g|gif|svg|webp|avif|txt|md|css|js|json|xml|zip)$/i;
export function linkHref(value) {
  const site = SITE.exec(value);
  return site && !FILE.test(site[1]) && !isPageName(`page.${site[1]}`) ? `https://${value}` : value;
}

// Crops `file` to `aspect` when there is one, then uploads it. Answers the stored
// file's address, or null when the person cancels the crop or the upload fails, after
// a toast that says why.
export async function store(file, aspect) {
  const clay = window.clay;
  if (!SHOWN.includes(file.type)) {
    say("Most browsers can't show this kind of image. Save it as a JPEG or PNG, then try again.", "error");
    return null;
  }
  let picked = file;
  if (aspect && CROPS.has(file.type) && typeof clay.quickcrop === "function") {
    let crop;
    try {
      crop = await clay.quickcrop(file, { aspect, maxWidth: 2048, maxHeight: 2048 });
    } catch {
      say("This image couldn't be cropped. Try another file.", "error");
      return null;
    }
    if (!crop) return null;
    picked = new File([crop.blob], file.name || "image", { type: crop.blob.type });
  }
  const result = await clay.upload(picked);
  if (result.ok) return result.uploads[0].url;
  say(result.msg, "error");
  return null;
}

// The popover, drawn in the overlay's pane. `actions` runs what its controls ask:
// replace(img, file), describe(img, text), link(img, href), duplicate(), remove() and
// close().
export function createImagePanel(overlay, actions) {
  const { theme } = overlay;
  const doc = overlay.layer.ownerDocument;
  const coarse = doc.defaultView.matchMedia?.("(pointer: coarse)").matches === true;
  const size = coarse ? 44 : 28;
  const busy = new WeakSet();
  let img = null;
  let picking = null;

  const surface = bevelSurface("div", [
    "display:block", "width:min(320px, calc(100vw - 8px))", "border-radius:0",
    `box-shadow:6px 6px 0 color-mix(in srgb, ${TOKENS.ink} 10%, transparent)`,
  ], { theme });
  surface.setAttribute("role", "group");
  surface.setAttribute("aria-label", "Image");

  const button = (label, variant, onClick, extra = []) =>
    bevelButton(label, { variant, small: true, theme, onClick, extra: [`block-size:${size}px`, `min-block-size:${size}px`, ...extra] });
  const picker = doc.createElement("input");
  picker.type = "file";
  picker.accept = SHOWN.join(",");
  picker.hidden = true;
  const replace = button("Replace", "default", () => {
    picking = img;
    picker.click();
  });
  const duplicate = button("Duplicate", "quiet", () => actions.duplicate());
  const remove = button("Delete", "quiet", () => actions.remove(), [`color:${TOKENS.ox}`]);
  const buttons = bevelBox("div", ["display:flex", "gap:4px", "padding:6px"], { theme });
  buttons.append(replace, duplicate, remove, picker);

  // A label holds its field, so the whole row is the field's target under a finger.
  const field = (label, read, write) => {
    const row = bevelText("label", [
      "display:flex", "align-items:center", "gap:8px", "padding:6px",
      `border-top:1px solid ${TOKENS["line-2"]}`, `font:500 12.5px/1.25 ${FONT_SANS}`,
    ], null, { theme });
    const name = bevelText("span", ["flex:none", "width:76px", `color:${TOKENS.muted}`], label, { theme });
    const input = bevelInput("input", { theme, rules: ["flex:1 1 auto", "min-width:0", "width:auto"] });
    input.autocomplete = "off";
    row.append(name, input);
    return { row, input, read, write };
  };
  const fields = [
    field("Description", (at) => at.getAttribute("alt") ?? "", (at, text) => actions.describe(at, text)),
    field("Link", (at) => imageParts(at).link?.getAttribute("href") ?? "", (at, href) => actions.link(at, linkHref(href))),
  ];
  fields[1].input.type = "url";
  fields[1].input.placeholder = "https://";
  fields[1].input.spellcheck = false;
  surface.append(buttons, ...fields.map((entry) => entry.row));
  overlay.pane.append(surface);

  // A field's value lands when it differs from the image's: on Enter, on leaving the
  // field and when the popover closes. Escape puts the image's own values back first.
  const commit = (entry, at = img) => {
    const value = entry.input.value.trim();
    if (!at?.isConnected || value === entry.read(at).trim()) return;
    entry.write(at, value);
    if (at === img) entry.input.value = entry.read(at);
  };
  for (const entry of fields) {
    entry.input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      commit(entry);
    });
    entry.input.addEventListener("blur", () => commit(entry));
  }
  surface.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    fill();
    actions.close();
  });
  picker.addEventListener("change", () => {
    const file = picker.files?.[0];
    picker.value = "";
    if (file && picking?.isConnected) actions.replace(picking, file);
  });

  // The fields read the image: when the popover moves to it, and after an undo or
  // redo. A link that holds more than the image (a card that is one link) is the
  // card's, so the field shows it and cannot change it.
  function fill() {
    if (!img) return;
    for (const entry of fields) entry.input.value = entry.read(img);
    const { link, own } = imageParts(img);
    fields[1].input.disabled = Boolean(link) && !own;
  }

  // Replace reads "Uploading…" while a new picture for the image is on its way. Only
  // the button changes, so words typed in a field meanwhile stay.
  function status() {
    if (!img) return;
    const uploading = busy.has(img);
    replace.setLabel(uploading ? "Uploading…" : "Replace");
    replace.setDisabled(uploading || !canStore());
  }

  function refresh() {
    fill();
    status();
  }

  return {
    // The popover under `next`, or hidden for null. `whole` says whether the image's
    // unit can be duplicated and deleted. Values typed for the image it leaves land.
    show(next, whole) {
      duplicate.setDisabled(!whole);
      remove.setDisabled(!whole);
      if (next === img) return;
      const previous = img;
      img = next;
      if (previous) for (const entry of fields) commit(entry, previous);
      refresh();
      overlay.show("pane", img);
    },
    refresh,
    busy(at, on) {
      if (on) busy.add(at);
      else busy.delete(at);
      if (at === img) status();
    },
    focus: () => replace.focus(),
  };
}
