// Which save feedback is on the page, so the indicator chip and the automatic toasts
// never report the same save twice: the chip owns saving and saved, the toasts own a
// save that failed or went offline. Each side sets its own flag when it loads; both
// read them only when an event arrives, so load order does not matter. savedToast is
// the page's `clay.saveToast` switch: Saved goes to a toast instead of the chip.
export const saveFeedback = { chip: false, toasts: false, savedToast: false };

// What the host said about a save it refused, for the person who made it: its own sentence, and the way back in when it
// wants a sign-in. Nothing for a failure that nobody explained.
export function saidByHost(detail) {
  const { status, code, msg } = detail ?? {};
  if (!code || !msg || !(status >= 400 && status < 500)) return { detail: "", actions: [] };
  const signIn = { label: "Sign in", onClick: () => window.open(location.href, "_blank", "noopener") };
  return { detail: msg, actions: status === 401 ? [signIn] : [] };
}

// Set on a failed save's event detail by a listener that put its own notice up (the block
// editor's retry and blocked notices), so the chip and the fallback toast stay out of it.
// core/save.js writes the same key without importing this file, which the edit boot does
// not otherwise fetch.
export const FAILURE_CLAIMED = Symbol.for("clay.saveFailureClaimed");
