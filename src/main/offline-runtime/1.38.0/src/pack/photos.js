// Makes the photos of a page smaller, all of them by the same step, and only as far as the page needs to fit.
import { PACKED_MAX, sizeOf } from "./pack.js";

// The longest side in pixels, and the quality. The last side still fills the screen of a laptop. Its second quality is for
// Safari, whose JPEGs are a quarter larger than the WebPs of the other browsers.
export const STEPS = [[3200, 0.86], [2560, 0.84], [2048, 0.8], [1600, 0.78], [1440, 0.7], [1440, 0.6]];

const draw = (width, height) => {
  if (typeof OffscreenCanvas === "function") return new OffscreenCanvas(width, height);
  return Object.assign(document.createElement("canvas"), { width, height });
};
const encode = (canvas, type, quality) => (canvas.convertToBlob ? canvas.convertToBlob({ type, quality }) : new Promise((done) => canvas.toBlob(done, type, quality)));

function seesThrough(context, { width, height }) {
  const { data } = context.getImageData(0, 0, width, height);
  for (let at = 3; at < data.length; at += 4) if (data[at] < 255) return true;
  return false;
}

/** A photo with its longest side at most "side", or null when that saves nothing. */
export async function smallerPhoto(blob, [side, quality]) {
  const image = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    const canvas = draw(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let made = await encode(canvas, "image/webp", quality);
    // Safari writes no WebP and gives a PNG.
    if (made?.type !== "image/webp") made = blob.type !== "image/jpeg" && seesThrough(context, canvas) ? made : await encode(canvas, "image/jpeg", quality);
    return made && made.size < blob.size ? { blob: made, type: made.type } : null;
  } finally {
    image.close();
  }
}

/**
 * How a page fits into one file: "whole" with every photo as it is, "smaller" with smaller ones, or "too-large".
 * @returns {Promise<{ state: "whole"|"smaller"|"too-large", smaller: Map, bytes: number }>}
 */
export async function fit(gathered, { max = PACKED_MAX, lighten = smallerPhoto } = {}) {
  let smaller = new Map();
  let bytes = sizeOf(gathered);
  if (bytes <= max) return { state: "whole", smaller, bytes };
  const { photos, places } = gathered;
  const weight = (size) => (size * 4) / 3;
  const inPhotos = photos.reduce((sum, photo) => sum + weight(photo.blob.size) * places.filter(({ file }) => file === photo).length, 0);
  const rest = bytes - inPhotos;
  if (photos.length && rest < max) {
    const largest = photos.reduce((a, b) => (b.blob.size > a.blob.size ? b : a));
    for (const step of STEPS) {
      // The largest photo says how far a step gets, so the steps that do not get far enough take no time.
      const tried = await lighten(largest.blob, step).catch(() => null);
      if (step !== STEPS.at(-1) && rest + inPhotos * ((tried ?? largest).blob.size / largest.blob.size) > max * 1.25) continue;
      smaller = new Map();
      for (const photo of photos) {
        const made = photo === largest ? tried : await lighten(photo.blob, step).catch(() => null);
        if (made) smaller.set(photo, made);
      }
      bytes = sizeOf(gathered, smaller);
      if (bytes <= max) return { state: "smaller", smaller, bytes, side: step[0] };
    }
  }
  return { state: "too-large", smaller: new Map(), bytes };
}
