import { withoutEnding } from "../lib/page-name.js";

// e.g. "Hello there" → "hello-there"
// Keeps the ending of a page's file name
function slugify (text) {
  if (text == null) return '';
  const name = text.toString();
  const base = withoutEnding(name);
  const ext = name.slice(base.length).toLowerCase();

  return base.toLowerCase()
    .normalize('NFD') // separate accents from letters
    .replace(/[\u0300-\u036f]/g, '') // remove accents
    .replace(/\s+/g, '-') // replace spaces with -
    .replace(/[^\w\-]+/g, '') // remove all non-word chars
    .replace(/\-\-+/g, '-') // replace multiple - with single -
    .replace(/^-+/, '') // trim - from start of text
    .replace(/-+$/, '') // trim - from end of text
    + ext;
}

export default slugify;
