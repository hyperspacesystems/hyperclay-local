// The time zones where the analytics tracker stays silent when the owner excludes the EU, the EEA,
// the UK and Switzerland: every Europe/* zone, a missing zone, and the European zones outside
// Europe/*. The same list as hyper/visitors/src/rules.js and hyperclay's
// server-lib/analytics/regions.js, which also checks the country the zone names.
export const BLOCKED_ZONES = new Set([
  "Atlantic/Canary", "Atlantic/Madeira", "Atlantic/Azores", "Atlantic/Reykjavik",
  "Atlantic/Faroe", "Atlantic/Faeroe", "Atlantic/Jan_Mayen", "Arctic/Longyearbyen",
  "Asia/Nicosia", "Asia/Famagusta", "Indian/Reunion", "Indian/Mayotte",
  "America/Cayenne", "America/Guadeloupe", "America/Martinique", "America/Marigot",
  "WET", "CET", "MET", "EET", "GB", "GB-Eire", "Eire", "Iceland", "Portugal", "Poland",
]);

export function isBlockedTimezone(zone) {
  return !zone || zone.startsWith("Europe/") || BLOCKED_ZONES.has(zone);
}

export function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}
