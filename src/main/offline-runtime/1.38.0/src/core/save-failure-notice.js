import { hostMeta, hostMetaOutcome } from "./host-meta.js";
import { isDraftMode } from "./is-edit-mode.js";
import { saidByHost, saveFeedback } from "./save-feedback.js";
import toast, { toastPersistent, dismissPersistent, preload } from "../ui/toast-lazy.js";

// A failed save is never silent. core/save.js fetches this file two seconds
// after boot, or at the person's first input, and hands it every failed save no listener claimed. A page with the indicator chip, clay-ui or its own
// notices (`clay.saveFeedback = "own"`) already reports failures, so nothing is added
// there. Everywhere else the toast stack shows what clay-ui would have shown. Core keeps
// calling in for every later save, so a failure the block editor claims stays its own,
// and the next save that lands takes the toast down. The toast stack is the block
// editor's too, so its dismissals reach these toasts.
const TOASTS = {
  error: ["Couldn't save", "error"],
  offline: ["Offline, will retry", "warning"],
};

let shown = false;

const unheard = () => !(saveFeedback.chip || saveFeedback.toasts || window.clay?.saveFeedback === "own");

// core/save.js calls this while there is a network, so the chip or the toast can still show
// offline.
export function warm() {
  if (saveFeedback.chip) import("../plugins/indicator-chip.js").catch(() => {});
  else if (unheard()) preload();
}

// A save that was led to a sign-in on another address ends like a lost connection, because no page may read where it went.
// The host's own answer about this page, asked for without following it, shows whether that is what happened.
export async function whyLost(err) {
  if (err.name !== "TypeError" || !navigator.onLine || isDraftMode || hostMetaOutcome(await hostMeta({ fresh: true })) !== "signed-out") throw err;
  throw Object.assign(new Error("Your session has ended. Sign in again to save your changes."), { code: "signed-out", status: 401 });
}

export function reportFailure(state, detail) {
  if (!TOASTS[state] || !unheard()) return;
  shown = true;
  // One failure notice at a time: a connection that comes and goes swaps them.
  for (const [other, [message]] of Object.entries(TOASTS)) if (other !== state) dismissPersistent(message);
  toastPersistent(...TOASTS[state], saidByHost(detail));
}

export function clearFailures() {
  if (!shown) return;
  shown = false;
  for (const [message] of Object.values(TOASTS)) dismissPersistent(message);
}

function reportExplicitSaved({ alreadyToasted = false } = {}) {
  if (isDraftMode || window.clay?.saveFeedback === "own") return;
  if (saveFeedback.chip) {
    if (!alreadyToasted) import("../plugins/indicator-chip.js").then((m) => m.show("saved"), () => {});
    return;
  }
  if (alreadyToasted && saveFeedback.toasts && saveFeedback.savedToast) return;
  // A page opened from disk keeps its changes in this browser, and "Saved" alone would say that they are in the file.
  (window.clay?.toast ?? toast)(window.clay?.demo ? "Saved in your browser" : "Saved", "success");
}

export async function saved(result, ok, wait, busy) {
  if (isDraftMode) return;
  const ready = () => ok() && document.documentElement.getAttribute("savestatus") === "saved";
  if (result?.ok && result.msgType !== "warning") {
    reportExplicitSaved({ alreadyToasted: true });
    return;
  }
  if (result?.msgType === "skipped" && result.msg === "Save already in progress") {
    try {
      await wait(Date.now() + 15000);
      if (busy()) await wait(Date.now() + 15000);
    } catch {
      return;
    }
    if (ready()) reportExplicitSaved();
    return;
  }
  if (result?.msgType === "skipped" && result.msg === "No changes to save" && ready()) {
    reportExplicitSaved();
  }
}
