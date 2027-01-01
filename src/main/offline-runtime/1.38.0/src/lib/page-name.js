// The endings the file of a page can have, written once for all of ClayJS. An ending needs a
// letter before its dot: `.hyperclay` alone is the hidden folder where versions are kept.
// The same list of example names is tested in every repo (tests/fixtures/page-names.json).
const ENDING = /([^/])\.(?:html?|htmlclay|hyperclay)$/i;
const APP_FILE = /[^/]\.(?:htmlclay|hyperclay)$/i;
const FILE_IN_PATH = /^(.*?[^/]\.(?:html|htmlclay|hyperclay))(?:\/|$)/i;

// What a new app file gets. A file that has one of the two app endings keeps it.
export const NEW_ENDING = ".hyperclay";

export const isPageName = (name) => ENDING.test(name);
export const withoutEnding = (name) => String(name).replace(ENDING, "$1");
export const asAppFile = (name) => (APP_FILE.test(name) ? name : withoutEnding(name) + NEW_ENDING);

// The page's file in an address. What follows it is a route inside that page.
export const pageFileIn = (path) => FILE_IN_PATH.exec(path)?.[1] ?? null;
