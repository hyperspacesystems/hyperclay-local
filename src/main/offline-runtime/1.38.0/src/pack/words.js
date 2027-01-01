// Every text a person reads when a page is downloaded.
const count = (n, one, many) => (n === 1 ? one : `${n.toLocaleString("en-US")} ${many}`);
const size = (bytes) => `${Math.max(1, Math.round(bytes / 1024 / 1024))} MB`;

export const WORDS = {
  working: (name) => `Putting what this page shows into ${name}…`,
  // A zip, and a page whose files stay on the web, are not the page as one file.
  done: (name, entries, whole) => `Downloaded ${name}${entries ? ` with ${count(entries, "1 saved entry", "saved entries")}` : whole ? " as one file" : ""}.`,
  stays: (n) => count(n, "1 file stays on the web and needs internet to show.", "files stay on the web and need internet to show."),
  online: "This file needs internet to work, so download again to get one that works without it.",
  stopped: "You closed the window before the download started.",
  smallerTitle: "Full-size photos are too large for one file",
  smaller: ({ photos, bytes, side }) => `Fit ${count(photos, "the photo", "photos")} into one HTML file at ${side} pixels wide, about ${size(bytes)} in total, or download a zip for full size. The page on the web does not change.`,
  smallerFile: "Download one HTML file",
  smallerZip: "Download zip at full size",
  largeTitle: "This page is too large for one HTML file",
  large: "The zip holds the page and full-size photos. Unzip it before opening, or photos are missing. A single HTML file leaves its photos on the web.",
  largeZip: "Download zip with photos",
  largeFile: "HTML file (needs internet)",
};
