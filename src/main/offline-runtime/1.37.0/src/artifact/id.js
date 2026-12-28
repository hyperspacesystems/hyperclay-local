/** Twenty letters and digits: an id that no two people make. */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (byte) => (byte % 36).toString(36)).join("");
