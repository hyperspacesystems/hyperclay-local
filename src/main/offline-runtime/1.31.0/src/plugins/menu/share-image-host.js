// What the Share image section asks the host: whether it makes share images, the status of this
// file's image, and storing a card photo. Every call names the file with Document-URL, as a save
// does, and never throws.
import { hostMeta } from "../../core/host-meta.js";
import { saveToken } from "../../core/host-attrs.js";

const PATH = "/_/share-image";

function shareUrl(sub) {
  const token = saveToken();
  return new URL(PATH + (sub ? `/${sub}` : "") + (token ? `/${token}` : ""), window.location.origin).href;
}

// The save lane's request options: a token in the path stands in for the cookie, and a redirect is
// never followed with the document's name attached.
const lane = () => ({ credentials: saveToken() ? "omit" : "same-origin", redirect: "manual" });

export async function shareExtensions() {
  let meta = null;
  try {
    meta = await hostMeta();
  } catch {
    meta = null;
  }
  const list = meta && Array.isArray(meta.extensions) ? meta.extensions : [];
  return { shareImage: list.includes("share-image"), upload: list.includes("upload") };
}

// { status: "ready" | "pending" | "failed" | "none" | "hand-set" | "on-export", image, reason }, or null.
export async function readStatus({ signal } = {}) {
  try {
    const res = await fetch(shareUrl(""), { ...lane(), cache: "no-store", headers: { Accept: "application/json", "Document-URL": window.location.href }, signal });
    if (!res.ok) return null;
    const body = await res.json();
    return body && typeof body.status === "string" ? body : null;
  } catch {
    return null;
  }
}

// Reads the status now, and again every 2 s while it is pending, for at most 30 s. Returns stop().
export function watchStatus(onStatus, { every = 2000, limit = 30000 } = {}) {
  const stop = new AbortController();
  const started = Date.now();
  let timer = 0;
  const tick = async () => {
    const status = await readStatus({ signal: stop.signal });
    if (stop.signal.aborted) return;
    onStatus(status);
    if (status && status.status === "pending" && Date.now() - started + every <= limit) timer = setTimeout(tick, every);
  };
  tick();
  return () => {
    stop.abort();
    clearTimeout(timer);
  };
}

// { ok: true, url } or { ok: false, code }.
export async function uploadPhoto(file) {
  const body = new FormData();
  body.append("file", file);
  try {
    const res = await fetch(shareUrl("photo"), { ...lane(), method: "POST", headers: { "Document-URL": window.location.href }, body });
    const json = await res.json().catch(() => null);
    if (res.ok && json && json.ok && typeof json.url === "string") return { ok: true, url: json.url };
    return { ok: false, code: (json && json.code) || "error" };
  } catch {
    return { ok: false, code: "network" };
  }
}
