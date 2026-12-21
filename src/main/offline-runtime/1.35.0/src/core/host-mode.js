import { hostRoute, hostUrl } from "./host-attrs.js";

// Spec section 9, host-owned mode: ask the host that owns this page's Edit switch for the
// other mode. The host's yes is a new load in that mode, so nothing changes here on a 2xx:
// the next load is the switch. Loaded on the first switch only, so a view boot fetches
// nothing new.

const MODE_PATH = "/_/mode";
export const HOST_MODE_TIMEOUT_MS = 15000;

// A host that does not take part after all. The page then switches the way it would on a
// host that served no element.
const NOT_TAKING_PART = new Set([404, 405]);

/**
 * @param {"edit"|"view"} next - the mode asked for
 * @param {string} current - the mode this load is in
 * @returns {Promise<Object>} a setMode result, or {fallThrough: true}
 */
export async function askHostForMode(next, current) {
  const { path, credentials } = hostRoute(MODE_PATH);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HOST_MODE_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(hostUrl(path), {
      method: "POST",
      credentials,
      headers: { "Content-Type": "application/json", "Document-URL": window.location.href },
      body: JSON.stringify({ mode: next }),
      signal: controller.signal,
    });
  } catch {
    return { ok: false, mode: current, code: controller.signal.aborted ? "host-timeout" : "host-failed" };
  } finally {
    clearTimeout(timer);
  }
  if (res.ok) return { ok: true, mode: next, changed: true, reloading: true };
  // The status is the answer (spec section 3); the body only says more about it.
  let body = null;
  try {
    body = await res.json();
  } catch {}
  const code = body && typeof body.code === "string" && body.code ? body.code : null;
  if (code === "host-unsupported" || NOT_TAKING_PART.has(res.status)) return { fallThrough: true };
  const message = body && typeof body.msg === "string" && body.msg ? body.msg : null;
  return message
    ? { ok: false, mode: current, code: code || "host-refused", message }
    : { ok: false, mode: current, code: code || "host-refused" };
}

/**
 * Switches through the host that owns this frame: asks it, and after its yes waits for the
 * new load to replace this page, giving up after the deadline (spec section 9).
 *
 * @param {"edit"|"view"} next - the mode asked for
 * @param {string} current - the mode this load is in
 * @param {boolean} served - whether the host served the host-mode element
 * @param {(leaving: boolean) => void} leave - marks the page as leaving, so it writes no receipt of its own
 * @returns {Promise<Object|null>} a setMode result, or null when no host takes part
 */
export async function switchThroughHost(next, current, served, leave) {
  const answer = served ? await askHostForMode(next, current) : { fallThrough: true };
  // A Hyperclay frame whose page replaced fetch without calling through never reaches the
  // bridge's answer, but the bridge's hook still works.
  if (answer.fallThrough) return askWorkspaceShell(next, current, leave);
  if (!answer.ok) return answer;
  leave(true);
  if (await replacedWithin(HOST_MODE_TIMEOUT_MS)) return answer;
  leave(false);
  return { ok: false, mode: current, code: "host-timeout" };
}

// Edits typed while the host answered go out as the page leaves.
function replacedWithin(ms) {
  return new Promise((resolve) => {
    const onHide = () => {
      clearTimeout(timer);
      if (window.clay?.hasUnsavedChanges?.() && typeof window.clay.save?.flush === "function") window.clay.save.flush({ keepalive: true }).catch(() => {});
      resolve(true);
    };
    const timer = setTimeout(() => {
      window.removeEventListener("pagehide", onHide);
      resolve(false);
    }, ms);
    window.addEventListener("pagehide", onHide, { once: true });
  });
}

// The private hook a Hyperclay workspace bridge installed before the host-mode element
// existed. Kept for every bridge and every pinned ClayJS already deployed.
async function askWorkspaceShell(next, current, leave) {
  const host = window.clay?._requestHostMode;
  if (typeof host !== "function") return null;
  let answer;
  try {
    answer = await host(next);
  } catch {
    return { ok: false, mode: current, code: "host-failed" };
  }
  if (answer?.reason === "host-unsupported") return null;
  if (!answer?.ok) return { ok: false, mode: current, code: answer?.reason || "host-refused" };
  leave(true);
  return { ok: true, mode: next, changed: true, reloading: true };
}
