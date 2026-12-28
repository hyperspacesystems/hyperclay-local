import toast, { toastPersistent, dismissPersistent } from "./toast.js";
import themodal from "./modal.js";
import { ask, consent, tell, snippet } from "./dialogs.js";
import { saidByHost, saveFeedback, FAILURE_CLAIMED } from "../core/save-feedback.js";
import { initTheme } from "./theme.js";

// Attach the public surface explicitly (§2.3). We do NOT rely on toast.js /
// dialogs.js evaluation side effects — their window auto-exports are stripped.
initTheme();

const clay = (window.clay = window.clay || {});
clay.toast = toast;
clay.toastPersistent = toastPersistent;
clay.ask = ask;
clay.confirm = consent;   // hyperclayjs `consent` → clayjs `clay.confirm`
clay.tell = tell;
clay.snippet = snippet;
clay.modal = themodal;

// Toast globals are a carve-out because core's live-sync soft-reads exactly these
// names. Only set them when absent, honoring "already have a toast library? keep yours".
if (typeof window.toast === "undefined") window.toast = toast;
if (typeof window.toastPersistent === "undefined") window.toastPersistent = toastPersistent;

// Automatic save feedback says something only when a save does not go through: a
// failed or offline save stays up as a toast until the next save lands. Saving and
// saved stay silent unless the page asks for Saved with clay.saveToast. Keep your own
// toast lib? The events are public.
saveFeedback.toasts = true;
// clay.saveToast = true shows Saved as a toast, with the host's message. A page may set
// it before this loads (window.clay = { saveToast: true }).
saveFeedback.savedToast = !!clay.saveToast;
Object.defineProperty(clay, "saveToast", {
  get: () => saveFeedback.savedToast,
  set: (on) => { saveFeedback.savedToast = !!on; },
  enumerable: true,
  configurable: true,
});
document.addEventListener("clay:save-saved", (e) => {
  dismissPersistent("Couldn't save");
  dismissPersistent("Offline, will retry");
  if (e.detail?.msgType === "warning") toast(e.detail.msg || "Saved", "warning");
  else if (saveFeedback.savedToast) toast(e.detail?.msg || "Saved", "success");
});
// A failure the block editor claimed shows in its save chip, never in a toast. The claim
// is made while the event is still being dispatched, so it is read once every listener
// has seen it.
const unclaimed = (event, show) => queueMicrotask(() => { if (!event.detail?.[FAILURE_CLAIMED]) show(); });
document.addEventListener("clay:save-error", (e) => unclaimed(e, () => toastPersistent("Couldn't save", "error", saidByHost(e.detail))));
document.addEventListener("clay:save-offline", (e) => unclaimed(e, () => toastPersistent("Offline, will retry", "warning")));
document.addEventListener("clay:live-notice", (e) => {
  if (e.detail?.code === "save-uncertain") toastPersistent(e.detail.message, "warning");
  if (e.detail?.code === "op-too-large") toast(e.detail.message, "warning");
});

export { toast, toastPersistent, ask, consent, tell, snippet, themodal };
