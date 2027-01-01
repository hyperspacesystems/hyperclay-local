// A zip of files as they are. Photos do not get smaller in one, so nothing is compressed, here and on the hosts that make one.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit += 1) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});
function crcOf(bytes) {
  let crc = ~0;
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

// The numbers of a header, each with its length in bytes.
function header(...fields) {
  const view = new DataView(new ArrayBuffer(fields.reduce((sum, [length]) => sum + length, 0)));
  let at = 0;
  for (const [length, value] of fields) {
    if (length === 4) view.setUint32(at, value, true);
    else view.setUint16(at, value, true);
    at += length;
  }
  return view;
}

/** @param {{ name: string, blob: Blob }[]} files @param {Date} [when] @returns {Promise<Blob>} */
export async function zipOf(files, when = new Date()) {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const day = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const parts = [], list = [];
  let at = 0;
  for (const { name, blob } of files) {
    const path = new TextEncoder().encode(name);
    const crc = crcOf(new Uint8Array(await blob.arrayBuffer()));
    // The names are UTF-8 (0x0800).
    const about = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, day], [4, crc], [4, blob.size], [4, blob.size], [2, path.length], [2, 0]];
    parts.push(header([4, 0x04034b50], ...about), path, blob);
    list.push(header([4, 0x02014b50], [2, 20], ...about, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), path);
    at += 30 + path.length + blob.size;
  }
  const length = list.reduce((sum, part) => sum + part.byteLength, 0);
  return new Blob([...parts, ...list, header([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, length], [4, at], [2, 0])], { type: "application/zip" });
}

/** The files of a zip in which nothing is compressed. @param {Blob} zip @returns {Promise<{ name: string, blob: Blob }[]>} */
export async function filesIn(zip) {
  const read = async (from, length) => new DataView(await zip.slice(from, from + length).arrayBuffer());
  const end = await read(Math.max(0, zip.size - 22), 22);
  if (end.byteLength < 22 || end.getUint32(0, true) !== 0x06054b50) throw new Error("clayjs: this is no zip");
  const list = await read(end.getUint32(16, true), end.getUint32(12, true));
  const files = [];
  for (let at = 0; at < list.byteLength; at += 46 + list.getUint16(at + 28, true) + list.getUint16(at + 30, true) + list.getUint16(at + 32, true)) {
    if (list.getUint16(at + 10, true)) throw new Error("clayjs: a file in this zip is compressed");
    const name = new TextDecoder().decode(new Uint8Array(list.buffer, at + 46, list.getUint16(at + 28, true)));
    const start = list.getUint32(at + 42, true);
    const own = await read(start, 30);
    const from = start + 30 + own.getUint16(26, true) + own.getUint16(28, true);
    files.push({ name, blob: zip.slice(from, from + list.getUint32(at + 24, true)) });
  }
  return files;
}
