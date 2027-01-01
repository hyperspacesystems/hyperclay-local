var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/pack/form.js
var form_exports = {};
__export(form_exports, {
  addressOf: () => addressOf,
  decoded: () => decoded,
  fits: () => fits,
  packed: () => packed,
  packedHash: () => packedHash,
  packedIn: () => packedIn,
  spliced: () => spliced,
  unpack: () => unpack
});
module.exports = __toCommonJS(form_exports);
var PACKED = /data:([\w.+-]+\/[\w.+-]+(?:;charset=[\w-]+)?);from=([\w.%-]+)(?:;of=([0-9a-f]{16}))?;base64,/g;
var NOT_BASE64 = /[^A-Za-z0-9+/=]/g;
var HASH = / sha(?:384|512)-[A-Za-z0-9+/=]{64,88}\?packed(?=["'])/g;
var encoded = (text) => encodeURIComponent(text).replace(/[!'()*~]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());
function decoded(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}
function fits(before, address) {
  if (!before || before === ">") return false;
  if (!address || /["<>\x60\p{Cc}\p{Cs}]|\\$/u.test(address)) return false;
  return before === '"' || (before === "'" ? !address.includes("'") : !/[\s'()]/.test(address));
}
var packed = ({ type, from, of = null, base64 }) => `data:${type};from=${encoded(from)}${of ? ";of=" + of : ""};base64,${base64}`;
var packedHash = (hash) => ` ${hash}?packed`;
function packedIn(text) {
  const found = [];
  PACKED.lastIndex = 0;
  for (let match; match = PACKED.exec(text); ) {
    const dataStart = PACKED.lastIndex;
    NOT_BASE64.lastIndex = dataStart;
    const end = NOT_BASE64.exec(text)?.index ?? text.length;
    PACKED.lastIndex = end;
    const from = decoded(match[2]);
    if (from !== null && fits(text[match.index - 1] ?? "", from)) found.push({ start: match.index, end, dataStart, type: match[1], from, of: match[3] ?? null });
  }
  return found;
}
function unpack(text, backFor = ({ from }) => from) {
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
  const hashes = [...text.matchAll(HASH)].map(({ 0: hash, index }) => ({ start: index, end: index + hash.length, put: "" }));
  const inTagOf = (hash) => cuts.some(({ start, end }) => text.lastIndexOf("<", hash.start) === text.lastIndexOf("<", start) && text.indexOf(">", hash.start) === text.indexOf(">", end));
  return spliced(text, [...cuts, ...hashes.filter(inTagOf)].sort((a, b) => a.start - b.start));
}
function spliced(text, changes) {
  let out = "", at = 0;
  for (const { start, end, put } of changes) {
    if (start < at) continue;
    out += text.slice(at, start) + put;
    at = end;
  }
  return out + text.slice(at);
}
function addressOf(address) {
  PACKED.lastIndex = 0;
  const match = address.startsWith("data:") ? PACKED.exec(address) : null;
  return match?.index === 0 && decoded(match[2]) || address;
}
