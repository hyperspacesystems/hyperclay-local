// What a refused mode change tells the person who asked. A request that was joined,
// superseded or dropped because the page moved on says nothing.
const TEXT = {
  "permission-denied": "You don't have permission to edit this document.",
  "save-failed": "Couldn't save, so this page stays in edit mode.",
  "host-timeout": "The site didn't answer, so this page stays as it was.",
};
const QUIET = new Set(["busy", "cancelled"]);
// A host that refused the switch without saying why. A host that did say shows its own words.
const REFUSED_BY_HOST = new Set(["forbidden", "unauthorized", "host-refused"]);
const HOST_REFUSED = "Couldn't switch modes because the site didn't allow it.";

export function modeRefusalText(result) {
  if (!result || result.ok !== false || QUIET.has(result.code)) return null;
  return TEXT[result.code] || result.message || (REFUSED_BY_HOST.has(result.code) ? HOST_REFUSED : "Couldn't switch modes.");
}
