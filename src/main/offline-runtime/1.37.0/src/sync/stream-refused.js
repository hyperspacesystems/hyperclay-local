import { hostMeta, hostMetaMoved, hostMetaOutcome } from "../core/host-meta.js";
import { saveFeedback, FAILURE_CLAIMED } from "../core/save-feedback.js";

const NO_ACCESS = new Set([401, 403, 404, 410]);
const FIRST_WAIT = 2000;
const LONGEST_WAIT = 60000;

export const reloader = { reload: () => window.location.reload() };

// The wait before each stream's next try, forgotten once it opens.
const waits = new WeakMap();

/**
 * The host closed this tab's stream and refused to open it again, and the browser hides why, so
 * ask once more and read the status. A person who may no longer edit (a link that was turned off,
 * somebody removed or made a viewer) cannot save from here, and typing must not look saved. A page
 * that got another address (its owner made an edit link) is loaded again there, unless this tab
 * holds something unsaved. Any other answer is a host that is restarting or busy: the stream opens
 * again after a wait that doubles until it does.
 *
 * @param {SyncStream} stream
 * @param {Object} options
 * @param {string} options.lane - "live" for a tab that edits, "saved" for a reader
 * @param {() => boolean} options.stands - false once the stream closed or opened by another way
 */
export async function onStreamRefused(stream, { lane, stands }) {
  const ask = new AbortController();
  const status = await fetch(stream.url, { cache: "no-store", signal: ask.signal }).then((response) => response.status, () => 0);
  ask.abort();
  if (NO_ACCESS.has(status)) {
    if (lane !== "live") return;
    const meta = await hostMeta({ fresh: true });
    if (!maySave(meta)) {
      if (!stands()) return;
      if (hostMetaMoved(meta) && window.clay?.hasUnsavedChanges?.() === false) reloader.reload();
      else reportBlocked();
      return;
    }
  }
  if (!stands()) return;
  if (!waits.has(stream)) stream.addEventListener("open", () => waits.set(stream, FIRST_WAIT));
  const wait = waits.get(stream) ?? FIRST_WAIT;
  waits.set(stream, Math.min(wait * 2, LONGEST_WAIT));
  setTimeout(() => { if (stands()) stream.reopen(); }, wait);
}

// A host can refuse the stream and still take the saves (Hyperclay does, once a newer window of
// the same file replaced this one), so the host's own word on saving decides. A host that failed
// to answer, or that wants a sign-in first, has not said no.
const maySave = (meta) => ["failed", "signed-out"].includes(hostMetaOutcome(meta)) || meta.document?.writable === true;

// The save chip says it, on a page that loaded the indicator plugin and on one that did not. The
// Block editor claims it, because its download leaves out what only its own store needs.
function reportBlocked() {
  const action = { label: "Download", onClick: () => import("../core/conflict-download.js").then((m) => m.downloadStored()) };
  const detail = { msg: "", msgType: "forbidden", code: "revoked", action, timestamp: Date.now() };
  document.dispatchEvent(new CustomEvent("clay:save-blocked", { detail }));
  if (!saveFeedback.chip && !detail[FAILURE_CLAIMED]) import("../plugins/indicator-chip.js").then((m) => m.show("blocked", detail), () => {});
}
