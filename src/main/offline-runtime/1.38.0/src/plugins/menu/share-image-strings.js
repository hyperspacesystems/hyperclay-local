// Every string the Share image part of the SEO sheet shows, by name. This is draft copy: Carbon
// writes the final words in one pass once the project's copy is known, so each entry keeps the
// limit it must fit (from the design's measured widths) beside it.
export const S = {
  // Mode switch. The accessible name of the switch, max 16 characters.
  modes: "Preview image",
  // Max 14 characters each. "Template" is David's pick (2026-12-05).
  modeShare: "Template",
  modeUpload: "Upload image",
  modeNone: "None",

  // Design names, max 12 characters when shown with a tag.
  names: {
    "split-folio": "Split Folio",
    scoreboard: "Scoreboard",
    "index-card": "Index Card",
    specimen: "Specimen",
    "leaf-frame": "Leaf Frame",
    "dot-ribbon": "Dot Ribbon",
    bookplate: "Bookplate",
  },
  // Tags beside the design name, max 8 characters, mono.
  tagDefault: "Default",
  tagEdited: "Edited",
  previousDesign: "Previous design",
  nextDesign: "Next design",

  // Preview header, max 28 characters, mono.
  headDefault: "Default design",
  headLarge: "Large image card \u00b7 1.91:1",
  headSummary: "Summary card",
  headBusy: "Making image\u2026",
  headFailed: "Image failed",

  // Notes under the preview, max 65 characters (one line).
  noteDefault: "Links show this default design until you pick one.",
  noteHeadline: "Click the headline to change it.",
  // Max 50 characters: it shares a line with the Sync with page button (max 16).
  noteHeadlineChanged: "Headline changed for the share image only.",
  syncWithPage: "Sync with page",
  noteBusy: "Links keep the last image until the new one is ready.",
  busyLabel: "Making the share image",
  noteOnExport: "The image is made when this file is exported.",
  // Max 100 characters.
  noteUpload: "Your own image is used instead of the share image. The design is kept if you switch back.",
  noteNone: "Shared links show the title and description with no image.",
  // Max 90 characters.
  noExtension: "This host can't make share images. Hyperclay and Hyperclay Desktop can.",

  // The card photo, for a design with an image slot. Note max 60 characters.
  photoNote: "Only used in the share image, never added to the page.",
  photoNone: "No photo",
  photoNoneNote: "The page's own image is used. Without one the card shows text only.",
  photoUpload: "Upload photo",
  photoReplace: "Replace",
  photoRemove: "Remove",
  photoUploaded: "Card photo",
  photoFailed: {
    "too-large": "The photo is larger than 10 MB.",
    "unsupported-type": "The photo must be a JPEG, PNG or WebP image.",
    other: "The photo could not be uploaded. Try again.",
  },

  // The card's HTML and CSS editor.
  editCode: "Edit HTML and CSS",
  editorHeading: "Card HTML and CSS",
  tabHtml: "HTML",
  tabCss: "CSS",
  resetTo: (name) => `Reset to ${name}`,
  // Max 120 characters.
  editorNote: "Changes show in the preview as you type. The title and description fields come back when you close the editor.",

  // A render that failed. Title max 50 characters, reason max 90.
  failTitle: "The share image could not be made.",
  failTail: "Links keep showing the last image that worked.",
  failReason: {
    "render-timeout": "The image took too long to make.",
    "render-failed": "Something in the card stopped the image from being made.",
    "too-large": "The image came out too large to store.",
    "photo-missing": "The card photo is missing or is not an image.",
    "empty-card": "The card's HTML and CSS made an empty card.",
    "image-deleted": "The share image was deleted from this file's uploads.",
    other: "The host could not make it.",
  },
};
