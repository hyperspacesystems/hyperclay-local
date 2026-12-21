/**
 * The entry for dist/analytics.js, which Hyperclay serves at /_/analytics.js and injects into pages
 * whose owner switched analytics on in the dashboard. It must not load core/is-edit-mode.js: that
 * module takes the tab's one-time edit receipt when it loads, and a page carrying clay.js too would
 * lose it. The host never injects this for the owner or an editor, so the check here is the light
 * one: the owner cookie, a save token on the page, or an explicit edit flag.
 */
import { startAnalytics } from "./plugins/analytics/tracker.js";

function selfView() {
  try {
    if (/(?:^|;\s*)isAdminOfCurrentResource=/.test(document.cookie)) return true;
  } catch {}
  const root = document.documentElement;
  // "savetoken" is SAVE_TOKEN_ATTRS in lib/root-attrs.js, written out so this file stays small.
  return window.clayEditMode === true || root.hasAttribute("savetoken");
}

startAnalytics({ selfView });
