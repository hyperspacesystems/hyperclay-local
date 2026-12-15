// The time zones where the analytics tracker stays silent when the owner excludes the EU, the EEA
// and Switzerland: every Europe/* zone except Great Britain's, a missing zone, and the European
// zones outside Europe/*. Great Britain is counted because UK law lets a site count visits for its
// own statistics without consent (PECR Schedule A1, since 5 February 2026). The same zones as
// hyperclay's server-lib/analytics/regions.js, which also checks the country the zone names.
export const BLOCKED_ZONES = new Set([
  "Atlantic/Canary", "Atlantic/Madeira", "Atlantic/Azores", "Atlantic/Reykjavik",
  "Atlantic/Faroe", "Atlantic/Faeroe", "Atlantic/Jan_Mayen", "Arctic/Longyearbyen",
  "Asia/Nicosia", "Asia/Famagusta", "Indian/Reunion", "Indian/Mayotte",
  "America/Cayenne", "America/Guadeloupe", "America/Martinique", "America/Marigot",
  "WET", "CET", "MET", "EET", "Eire", "Iceland", "Portugal", "Poland",
]);

export const GREAT_BRITAIN_ZONES = new Set(["Europe/London", "Europe/Belfast", "GB", "GB-Eire"]);

export function isBlockedTimezone(zone) {
  if (!zone) return true;
  if (GREAT_BRITAIN_ZONES.has(zone)) return false;
  return zone.startsWith("Europe/") || BLOCKED_ZONES.has(zone);
}

export function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}
