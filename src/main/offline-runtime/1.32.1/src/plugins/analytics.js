/**
 * analytics.js — first-party site analytics on Hyperclay: `?plugins=analytics`.
 *
 *   <section id="s-pay" data-clay-section="pay-progression">…</section>
 *   <a href="/checklist.html" data-clay-goal="checklist-open" data-clay-where="hero">Open</a>
 *   clay.analytics.track("calculator-run", { plan: "pro" })
 *
 * Counts a visit only after a real interaction, and only when the page's owner has analytics on.
 * Never for the owner or an editor of the page, whether it is open for editing or not. The tracker
 * itself is ./analytics/tracker.js, shared with the standalone dist/analytics.js the host injects.
 */
import { canEdit, isOwner } from "../core/is-edit-mode.js";
import { startAnalytics } from "./analytics/tracker.js";

const instance = typeof window === "undefined" ? null : startAnalytics({ selfView: () => canEdit || isOwner });

export const analytics = {
  track: (name, props) => instance?.track(name, props) ?? false,
  active: () => instance?.active() ?? false,
};
export default analytics;
