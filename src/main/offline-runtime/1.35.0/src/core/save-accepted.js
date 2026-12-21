// The hook every accepted save reports to, in a module of its own so a reader can
// listen for accepted bytes without loading the save code.
const saveAcceptedHooks = [];

/**
 * Run a callback with the bytes the host just accepted.
 *
 * Called once per accepted save, after the response, with the exact body that was
 * sent. Never called for a refused, failed or skipped save, and never in test mode,
 * where nothing reached a host.
 *
 * @param {Function} callback - Receives the accepted HTML string
 * @returns {Function} Stops calling it
 */
export function onSaveAccepted(callback) {
  saveAcceptedHooks.push(callback);
  return () => {
    const at = saveAcceptedHooks.indexOf(callback);
    if (at !== -1) saveAcceptedHooks.splice(at, 1);
  };
}

export function notifySaveAccepted(html, captureId, artifact = null, siteData = null) {
  // A copy: a hook may stop itself while they run.
  for (const hook of [...saveAcceptedHooks]) {
    try {
      const accepted = {
        captureId: captureId ?? null,
        ...(artifact ? { artifact } : {}),
        ...(siteData ? { siteData } : {}),
      };
      hook(html, accepted);
    } catch (err) {
      console.error('clayjs: onSaveAccepted hook failed:', err);
    }
  }
}

// The Save-IDs this page has sent, newest last, kept here beside the accepted
// hook for the same reason: live sync recognises its own save coming back
// without loading the save code. Bounded because it is only ever searched for a
// recent send.
const sentIds = [];
const SENT_ID_MEMORY = 8;

export function rememberSentId(saveId) {
  sentIds.push(saveId);
  if (sentIds.length > SENT_ID_MEMORY) sentIds.shift();
}

/**
 * Did this page send this id at all?
 *
 * Two readers ask it. The late-duplicate rule: a 412 naming ANY id this page sent
 * means its own earlier save is what moved the document, which is enough to adopt
 * that stamp and send again. It is never enough to conclude that a particular save
 * landed; that needs identity with that save's own id. And live sync: a published
 * save naming one of these ids is this page's own, whose bytes it already holds.
 */
export function sentByThisTab(saveId) {
  return typeof saveId === "string" && saveId !== "" && sentIds.includes(saveId);
}

export function forgetSentIds() {
  sentIds.length = 0;
}
