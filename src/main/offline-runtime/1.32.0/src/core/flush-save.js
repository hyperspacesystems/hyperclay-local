import { isEditMode } from "./is-edit-mode.js";

function waitOnce(eventName, timeout) {
  return new Promise((resolve) => {
    let done = false;
    const settle = () => {
      if (done) return;
      done = true;
      document.removeEventListener(eventName, settle);
      resolve();
    };
    document.addEventListener(eventName, settle);
    setTimeout(settle, timeout);
  });
}

/**
 * Put what the user is looking at on disk before an agent or live session reads
 * the file, or throw so the caller can show an error instead of sending stale bytes.
 *
 * `skipped` covers both "nothing to save" (clean page) and "save already in
 * progress". Only the second needs a wait + retry; the first succeeds cleanly.
 */
export async function flushSave({ timeoutMs = 5000, allowUndefined = false, errorPrefix = "could not save this page" } = {}) {
  if (!isEditMode) return;
  const clay = window.clay;
  if (!clay || typeof clay.save !== "function") return;

  // Lazy imports keep this safe for view-mode modules (`wire.js`, `page-agent.js`)
  // that must not drag the save lane into read-only pages.
  const { isSaveInProgress } = await import("./save-core.js");
  const { savesHeld, saveHoldReason } = await import("./save.js");
  if (savesHeld()) throw new Error(saveHoldReason());
  const deadline = Date.now() + timeoutMs;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (isSaveInProgress()) {
      await waitOnce("clay:save-saved", Math.max(0, deadline - Date.now()));
    }
    const result = await clay.save();
    if ((allowUndefined && result === undefined) || result?.ok) return;
    if (result?.msgType === "skipped" && !isSaveInProgress()) return;
    if (result?.msgType === "error" || result?.msgType === "unknown") {
      throw new Error(`${errorPrefix} first: ${result.msg || result.msgType}`);
    }
    if (result && result.ok === false && result.msgType !== "skipped") {
      throw new Error(`${errorPrefix} first: ${result.msg || "save failed"}`);
    }
    if (Date.now() >= deadline) break;
  }
  throw new Error(`${errorPrefix} before sending`);
}
