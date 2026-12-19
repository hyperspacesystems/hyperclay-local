import * as Y from "../../vendor/yjs.vendor.js";
import { REMOTE } from "../model.js";

export const LOCAL = "blockeditor-local";
export const NET = "blockeditor-net";
export const SEED = "blockeditor-seed";
export const REMOTE_META = REMOTE;
export const HISTORY_META = Symbol("blockeditor-history");
export const PAGE_ROOTS = Object.freeze(["flow", "attrs", "gone", "boardFields", "tableFields", "origins"]);

// What this code remembers about a Yjs document and cannot read back from it: its undo steps
// and the notices the person closed (bridge.js), the move carry's memory (moves.js), the page
// history's link to those steps (../history-intent.js) and what the file is still owed
// (binding.js). It lives on the document, so the copy of this code that binds the document after a code swap
// (plugins/page.js) finds it there. Yjs's own objects are the same in every copy. A part this
// code shapes itself states a shape number, and a copy that reads another number starts that
// part empty.
const KEPT = Symbol.for("clay.blockeditor.kept");
export const keptWith = (ydoc) => (ydoc[KEPT] ??= {});

const SKIP = new Set(["id", "pos"]);
const KEYS = new WeakMap();
export const attrKeys = (type) => {
  let keys = KEYS.get(type);
  if (!keys) KEYS.set(type, keys = Object.freeze([...Object.keys(type.spec.attrs || {}).filter((k) => !SKIP.has(k)), ...(type.name === "table" ? ["rows"] : [])]));
  return keys;
};
export const defaultOf = (type, k) => type.name === "table" && k === "rows" ? {} : type.spec.attrs[k].default;
export const sameJson = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
export const idKey = (id) => `${id.client}.${id.clock}`;
export const parseKey = (k) => { const i = k.indexOf("."); return { client: +k.slice(0, i), clock: +k.slice(i + 1) }; };
export const isHigh = (u) => u >= 0xd800 && u <= 0xdbff;
export const isLow = (u) => u >= 0xdc00 && u <= 0xdfff;

let opCounter = 0;
export const mintOp = (pd) => (pd.ops ? `${pd.ops.prefix}.${(pd.ops.n++).toString(36)}` : `${pd.ydoc.clientID.toString(36)}-${(opCounter++).toString(36)}`);
export function countOps(pd) {
  pd.ops = { prefix: `${pd.ydoc.clientID.toString(36)}-${Y.getState(pd.ydoc.store, pd.ydoc.clientID).toString(36)}`, n: 0 };
  return pd;
}
let idCounter = 0;
export const mintId = (pd) => `b${pd.ydoc.clientID.toString(36)}${(idCounter++).toString(36)}`;

// Yjs starts a text delete at its nearest search marker as if no format were open there, so a
// delete that ends at a format's closing item can drop that item and spread the format past it.
// With the markers off, the delete walks from the start and reads every format on the way.
export function deleteFlow(pd, at, length) {
  const markers = pd.flow._searchMarker;
  pd.flow._searchMarker = null;
  try { pd.flow.delete(at, length); }
  finally { if (markers) { markers.length = 0; pd.flow._searchMarker = markers; } }
}

export function createPageDoc(ydoc = new Y.Doc()) {
  return { ydoc, flow: ydoc.getText("flow"), attrs: ydoc.getMap("attrs"), gone: ydoc.getMap("gone"), boardFields: ydoc.getMap("boardFields"), tableFields: ydoc.getMap("tableFields"), origins: ydoc.getMap("origins") };
}
