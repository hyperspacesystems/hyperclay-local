// A packed address: the bytes of a file in the place of the address that named it, with that address beside them, so the
// file can be taken out again. Browsers pass over a parameter they do not know, so it works wherever an address does.
//
//   data:image/webp;from=%2F_%2Fuploads%2Fphoto.jpg;of=3f0c9a51be7d2246;base64,UklGR...
//
// "from" is the text the page had there, letter for letter ("\/" in JSON, "&amp;" in an attribute), so taking the file out
// is one replacement and the page is what it was, byte for byte.
//
// "of" is there when the bytes are not those of the file: a photo that was made smaller, a style sheet that got its fonts.
// It is the start of the SHA-256 of the file as it was, so a host tells a smaller photo from a new one.

const PACKED = /data:([\w.+-]+\/[\w.+-]+(?:;charset=[\w-]+)?);from=([\w.%-]+)(?:;of=([0-9a-f]{16}))?;base64,/g;
// The end of a run is searched for and not matched: V8 gives up on a pattern that takes a picture of 8 MB.
const NOT_BASE64 = /[^A-Za-z0-9+/=]/g;
// The hash of a style sheet that was packed with its fonts, beside the one the page gives. A browser takes either, and
// passes over what stands behind the "?".
const HASH = / sha(?:384|512)-[A-Za-z0-9+/=]{64,88}\?packed(?=["'])/g;

const encoded = (text) => encodeURIComponent(text).replace(/[!'()*~]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());

/** The text without its percent codes, or null when a percent sign in it is only a percent sign. */
export function decoded(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

/** Whether an address can stand behind the character `before` and end where it ends. One that cannot is never packed or put back. */
export function fits(before, address) {
  // Behind a tag it is a text about such an address.
  if (!before || before === ">") return false;
  if (!address || /["<>\x60\p{Cc}\p{Cs}]|\\$/u.test(address)) return false;
  return before === '"' || (before === "'" ? !address.includes("'") : !/[\s'()]/.test(address));
}

export const packed = ({ type, from, of = null, base64 }) => `data:${type};from=${encoded(from)}${of ? ";of=" + of : ""};base64,${base64}`;
export const packedHash = (hash) => ` ${hash}?packed`;

/**
 * The packed addresses of a text, the outer ones: a font inside a packed style sheet goes with the sheet.
 * @param {string} text
 * @returns {{ start: number, end: number, dataStart: number, type: string, from: string, of: string | null }[]}
 */
export function packedIn(text) {
  const found = [];
  PACKED.lastIndex = 0;
  for (let match; (match = PACKED.exec(text)); ) {
    const dataStart = PACKED.lastIndex;
    NOT_BASE64.lastIndex = dataStart;
    const end = NOT_BASE64.exec(text)?.index ?? text.length;
    PACKED.lastIndex = end;
    const from = decoded(match[2]);
    if (from !== null && fits(text[match.index - 1] ?? "", from)) found.push({ start: match.index, end, dataStart, type: match[1], from, of: match[3] ?? null });
  }
  return found;
}

/**
 * The page as it was before it was packed.
 * @param {string} text
 * @param {(piece: ReturnType<typeof packedIn>[number]) => string | null} [backFor] - what stands there again. Null leaves the piece in.
 */
export function unpack(text, backFor = ({ from }) => from) {
  if (!text.includes(";from=")) return text;
  const cuts = [];
  let stays = false;
  for (const piece of packedIn(text)) {
    const put = backFor(piece);
    if (put === null) stays = true;
    else cuts.push({ start: piece.start, end: piece.end, put });
  }
  if (!cuts.length) return text;
  if (!stays) return spliced(text, cuts).replace(HASH, "");
  // A style sheet that stays keeps its second hash, and one that goes would be refused by it.
  const hashes = [...text.matchAll(HASH)].map(({ 0: hash, index }) => ({ start: index, end: index + hash.length, put: "" }));
  const inTagOf = (hash) => cuts.some(({ start, end }) => text.lastIndexOf("<", hash.start) === text.lastIndexOf("<", start) && text.indexOf(">", hash.start) === text.indexOf(">", end));
  return spliced(text, [...cuts, ...hashes.filter(inTagOf)].sort((a, b) => a.start - b.start));
}

/** The text with other text in some places, which stand in their order. */
export function spliced(text, changes) {
  let out = "", at = 0;
  for (const { start, end, put } of changes) {
    if (start < at) continue;
    out += text.slice(at, start) + put;
    at = end;
  }
  return out + text.slice(at);
}

/** The address a packed one stands for, and any other address as it is. */
export function addressOf(address) {
  PACKED.lastIndex = 0;
  const match = address.startsWith("data:") ? PACKED.exec(address) : null;
  return (match?.index === 0 && decoded(match[2])) || address;
}
