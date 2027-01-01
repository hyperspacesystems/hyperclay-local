export const CORE_WAVES = {
  always: [
    "lib/mutation.js",     // first: everything hangs off the hub; cms/sync need it in view mode too
    // Second: records what the served file wrote for the attributes edit mode rewrites,
    // and the authored contents of [freeze] regions, while the page is still in view.
    // Read-only, and the one thing a view to edit to view cycle has to hand back.
    "core/preserve-authored.js",
    "core/edit-mode.js",   // both modes — matches today: 'edit-mode' is NOT in EDIT_MODE_ONLY
                           // (hyperclay.js:251-273 lists 'edit-mode-helpers', not 'edit-mode');
                           // toggleEditMode must exist in view mode, it's the way IN
    "core/mode-key.js",    // the way into edit for a document with no toggle of its own
    // always, deliberately: it speaks only when the host is too old to save to, which
    // is exactly the case where edit mode is off, so the editOnly wave would never
    // reach it. It draws nothing on any other page.
    "core/stale-host-notice.js",
    "core/page-data.js",
  ],
  editOnly: [
    "core/snapshot.js",
    // Before save.js: it takes the boot baseline as it evaluates, and a snapshot
    // transform registered after that made an untouched page read as unsaved.
    "core/persist.js", "core/admin-attrs.js",
    "core/save-core.js", "core/save.js",
    "core/conflict-notice.js",
    // The recovery facade: a queue and a status, no storage of its own. It imports
    // the IndexedDB store and the identity only when an adapter registers, which is
    // why neither is in a plan's static graph.
    "core/recovery.js",
    "core/unsaved-warning.js", "core/autosave.js",
    "attrs/save-freeze.js", "attrs/onaftersave.js", "attrs/refetch-on-save.js", "attrs/add-from.js",
    "lib/cache-bust.js",
  ],
};

export const PLUGIN_PATHS = {
  richclay:  { path: "plugins/richclay.js",        editOnly: true,  default: true },
  indicator: { path: "plugins/indicator.js",       editOnly: true,  default: false },
  sync:      { path: "sync/live-sync.js",          editOnly: false, default: false },
  // A live JSON tag as an in-memory object (clay.live). Not editOnly: a reader's
  // tab still shows the game, and its writes stay in that tab.
  live:      { path: "plugins/live.js",           editOnly: false, default: false },
  // The ordered live room's client (clay.liveRoom). Only an editing tab joins a room;
  // a reader follows the saved file.
  "live-room": { path: "live-room/client.js",      editOnly: true,  default: false },
  blockeditor: { path: "plugins/page.js",          editOnly: true,  default: false },
  // The reader half of `blockeditor`, added by resolveModules for a Document in view mode
  // and never named in a URL: the reader's article follows each saved file.
  "blockeditor-view": { path: "plugins/page-view.js", editOnly: false, default: false, internal: true },
  sortable:  { path: "plugins/sortable.js",        editOnly: true,  default: false },
  undo:      { path: "plugins/undo.js",            editOnly: true,  default: false },
  // editable="blocks": edit a finished page block by block. A page with a blocks
  // container gets it (resolveModules, hasBlocks); exclude=blocks turns it off.
  blocks:    { path: "plugins/blocks.js",          editOnly: true,  default: false },
  unsent:    { path: "plugins/unsent.js",          editOnly: true,  default: false },
  cms:       { path: "plugins/cms.js",             editOnly: false, default: false },
  quickcrop: { path: "plugins/quickcrop.js",       editOnly: false, default: false },
  // editOnly, because a file picker only ever appears in edit mode: the cms
  // injects its own editing toggle there and clayjs's edit-mode signal is a
  // superset of the cms's, so the plugin is present exactly when it can be used.
  upload:    { path: "plugins/upload.js",          editOnly: true,  default: false },
  // Who is editing and who wrote what. Not editOnly: a reader still sees names.
  people:    { path: "plugins/people.js",          editOnly: false, default: false },
  // An Edit switch and claygoo in the top right, for anyone who can edit. Not
  // editOnly: an owner who opens a document in view needs the switch that gets
  // them into edit, and the group draws nothing for a reader who cannot edit.
  menu:      { path: "plugins/menu.js",            editOnly: false, default: false },
  // editOnly: false, because a reader sees everybody's cursor and sends none.
  "live-cursors": { path: "plugins/live-cursors.js", editOnly: false, default: false },
  // A top application menu bar (File, Edit, View...) mounted in [clay-menubar-slot].
  // Not editOnly: viewer tools can offer View or Export menus too, while editOnly
  // flags or clay-menubar-slot="edit" hide editing menus in view mode.
  menubar:   { path: "plugins/menubar.js",         editOnly: false, default: false },
  wire:      { path: "plugins/wire.js",            editOnly: false, default: false },
  // A visitor's contact form to the document's owner. Not editOnly: visitors are
  // who send messages.
  message:   { path: "plugins/message.js",         editOnly: false, default: false },
  // A like button on any element, counted by the host. Not editOnly: visitors are
  // who like.
  like:      { path: "plugins/like.js",            editOnly: false, default: false },
  comments:  { path: "plugins/comments.js",        editOnly: false, default: false },
  newsletter: { path: "plugins/newsletter.js",     editOnly: false, default: false },
  apps:       { path: "plugins/apps.js",           editOnly: false, default: false },
  analytics: { path: "plugins/analytics.js",      editOnly: false, default: false },
  // Edit mode only: the AI comment box is an editing gesture. Opt in with
  // `plugins=ai-edit`; it stays dormant on any host that does not list a ready
  // `ai-edit` helper.
  "ai-edit": { path: "plugins/ai-edit.js",         editOnly: true,  default: false },
  // clay.instructions and clay.ai. Not editOnly: a reader sends requests too, and a
  // visitor in draft mode copies the prompt (the wire is dropped there, so ask refuses).
  ai:        { path: "plugins/ai.js",              editOnly: false, default: false },
  // clay.programs: runs the programs a page carries, through the host. Not editOnly:
  // a reader runs them too. In draft mode the wire is dropped, so run refuses.
  programs:  { path: "plugins/programs.js",        editOnly: false, default: false },
  demo:      { path: "plugins/demo.js",            editOnly: false, default: false },
  // Saves the file's own bytes back instead of a fresh serialization of the DOM.
  // editOnly because a page that cannot save has nothing to preserve. On by default
  // because the fallback rate it is judged on can only be collected from real pages,
  // and a plugin nobody enables produces no number to judge. It costs a 48 KB parser
  // and one extra request at boot, both in edit mode only, and every save it cannot
  // verify is sent as the ordinary full serialization, so the floor is the behaviour
  // it replaces. `exclude=source` turns it off.
  source:    { path: "plugins/source.js",          editOnly: true,  default: true },
  // Only draft mode loads the draft store and its UI. Everyone else, readers and the
  // owner editing the original, gets the owner module: the chip when it applies and
  // the inert `clay.visitorDrafts`, without the drafts UI's 24 KB.
  "visitor-drafts": { path: "plugins/visitor-drafts.js", ownerPath: "plugins/visitor-drafts-owner.js", editOnly: false, default: false },
  // `draft: true` loads it only in a visitor's draft. The key is short on purpose: every
  // reader downloads this file, and the reader's Brotli ceiling counts it.
  "visitor-menu": { path: "plugins/visitor-menu.js", editOnly: true, draft: true },
  // An editor textarea outside the saved records, bound to one record's text
  // element. Edit mode only: the page that asks for it is the page whose owner
  // writes in it.
  "bind-text": { path: "plugins/bind-text.js",       editOnly: true,  default: false },
  // The sapjs core. Loaded for any page with a [sap] root at boot (resolveModules'
  // hasSap), in view mode too: a reader's tab paints the same totals.
  derive:    { path: "plugins/derive.js",          editOnly: false, default: false },
  // The spreadsheet editor. Edit only: a reader gets its reader half, sheet-view. A
  // visitor's draft keeps it, since a sheet's edits are records like any other.
  sheet:     { path: "sheet/sheet.js",            editOnly: true,  default: false },
  // The pieces of the sheet's interface, each brought by `sheet` and each left out with
  // `exclude=`, so a small tool can keep the grid and draw its own controls.
  "sheet-menus":       { path: "sheet/parts/menus.js",       editOnly: true, default: false },
  "sheet-toolbar":     { path: "sheet/parts/toolbar.js",     editOnly: true, default: false },
  "sheet-formula-bar": { path: "sheet/parts/formula-bar.js", editOnly: true, default: false },
  "sheet-tabs":        { path: "sheet/parts/tabs.js",        editOnly: true, default: false },
  "sheet-status":      { path: "sheet/parts/status.js",      editOnly: true, default: false },
  // The reader half of `sheet`, added by resolveModules in view mode, never named in a URL.
  "sheet-view": { path: "sheet/sheet-view.js",    editOnly: false, default: false, internal: true },
  // The update check a starter template copy gets from its own hyper-source meta.
  upgrade:   { path: "plugins/upgrade.js",         editOnly: false, default: false },
};

// One literal import per module the loader can ask for, so a bundler can see the
// whole graph. The loader used to build each specifier at runtime
// (`import(base + "/src/" + path)`), which no bundler can follow, and that alone
// stood between clayjs and the single-file build. A relative specifier resolves
// against this file, so on clayjs.com the URLs fetched are exactly the ones the
// computed form produced. The thunks keep every import lazy: nothing evaluates
// until the loader asks, in the loader's order, which is load-bearing.
// tests/unit/loader-modules.test.js proves every path in CORE_WAVES and
// PLUGIN_PATHS has an entry here and that each entry imports the file it names.
export const MODULES = {
  "core/is-edit-mode.js":       () => import("./core/is-edit-mode.js"),
  "core/draft-mode.js": () => import("./core/draft-mode.js"),
  "lib/region-policy.js":       () => import("./lib/region-policy.js"),
  "lib/mutation.js":            () => import("./lib/mutation.js"),
  "core/edit-mode.js":          () => import("./core/edit-mode.js"),
  "core/mode-key.js":           () => import("./core/mode-key.js"),
  "core/stale-host-notice.js":  () => import("./core/stale-host-notice.js"),
  "core/page-data.js":          () => import("./core/page-data.js"),
  "core/preserve-authored.js":  () => import("./core/preserve-authored.js"),
  "core/snapshot.js":           () => import("./core/snapshot.js"),
  "core/save-core.js":          () => import("./core/save-core.js"),
  "core/save.js":               () => import("./core/save.js"),
  "core/site-edits.js":         () => import("./core/site-edits.js"),
  "core/conflict-notice.js":     () => import("./core/conflict-notice.js"),
  "core/recovery.js":           () => import("./core/recovery.js"),
  "core/unsaved-warning.js":    () => import("./core/unsaved-warning.js"),
  "core/persist.js":            () => import("./core/persist.js"),
  "core/admin-attrs.js":        () => import("./core/admin-attrs.js"),
  "core/autosave.js":           () => import("./core/autosave.js"),
  "attrs/save-freeze.js":       () => import("./attrs/save-freeze.js"),
  "attrs/onaftersave.js":       () => import("./attrs/onaftersave.js"),
  "attrs/refetch-on-save.js":   () => import("./attrs/refetch-on-save.js"),
  "attrs/add-from.js":          () => import("./attrs/add-from.js"),
  "lib/cache-bust.js":          () => import("./lib/cache-bust.js"),
  "plugins/richclay.js":        () => import("./plugins/richclay.js"),
  "plugins/blocks.js":          () => import("./plugins/blocks.js"),
  "plugins/indicator.js":       () => import("./plugins/indicator.js"),
  "sync/live-sync.js":          () => import("./sync/live-sync.js"),
  "plugins/live.js":            () => import("./plugins/live.js"),
  "plugins/page.js":            () => import("./plugins/page.js"),
  "plugins/page-view.js":       () => import("./plugins/page-view.js"),
  "plugins/sortable.js":        () => import("./plugins/sortable.js"),
  "plugins/undo.js":            () => import("./plugins/undo.js"),
  "plugins/unsent.js":          () => import("./plugins/unsent.js"),
  "plugins/cms.js":             () => import("./plugins/cms.js"),
  "plugins/quickcrop.js":       () => import("./plugins/quickcrop.js"),
  "plugins/upload.js":          () => import("./plugins/upload.js"),
  "plugins/people.js":          () => import("./plugins/people.js"),
  "plugins/menu.js":            () => import("./plugins/menu.js"),
  "plugins/menubar.js":         () => import("./plugins/menubar.js"),
  "plugins/wire.js":            () => import("./plugins/wire.js"),
  "plugins/message.js":         () => import("./plugins/message.js"),
  "plugins/like.js":            () => import("./plugins/like.js"),
  "plugins/comments.js":        () => import("./plugins/comments.js"),
  "plugins/newsletter.js":      () => import("./plugins/newsletter.js"),
  "plugins/apps.js":            () => import("./plugins/apps.js"),
  "plugins/analytics.js":       () => import("./plugins/analytics.js"),
  "plugins/ai-edit.js":         () => import("./plugins/ai-edit.js"),
  "plugins/ai.js":              () => import("./plugins/ai.js"),
  "plugins/programs.js":        () => import("./plugins/programs.js"),
  "plugins/demo.js":            () => import("./plugins/demo.js"),
  "plugins/visitor-drafts.js": () => import("./plugins/visitor-drafts.js"),
  "plugins/visitor-drafts-owner.js": () => import("./plugins/visitor-drafts-owner.js"),
  "plugins/visitor-menu.js":    () => import("./plugins/visitor-menu.js"),
  "plugins/bind-text.js":       () => import("./plugins/bind-text.js"),
  "plugins/source.js":          () => import("./plugins/source.js"),
  "plugins/derive.js":          () => import("./plugins/derive.js"),
  "sheet/sheet.js":             () => import("./sheet/sheet.js"),
  "sheet/sheet-view.js":        () => import("./sheet/sheet-view.js"),
  "sheet/parts/menus.js":      () => import("./sheet/parts/menus.js"),
  "sheet/parts/toolbar.js":    () => import("./sheet/parts/toolbar.js"),
  "sheet/parts/formula-bar.js":() => import("./sheet/parts/formula-bar.js"),
  "sheet/parts/tabs.js":       () => import("./sheet/parts/tabs.js"),
  "sheet/parts/status.js":     () => import("./sheet/parts/status.js"),
  "plugins/upgrade.js":         () => import("./plugins/upgrade.js"),
  "plugins/live-cursors.js":    () => import("./plugins/live-cursors.js"),
  "live-room/client.js":        () => import("./live-room/client.js"),
};

// `source` is last on purpose: its install captures a save clone, so it wants every
// plugin that registers a document transform to have registered it first.
// The sheet's parts before the sheet, which draws the ones it finds.
// The sheet after derive: its windows follow the Grid that derive's grid plugin makes.
const PLUGIN_ORDER = ["visitor-drafts", "demo", "visitor-menu", "richclay", "indicator", "sortable", "undo", "blocks", "unsent", "quickcrop", "upload", "people", "menu", "menubar", "upgrade", "cms", "blockeditor-view", "sync", "live", "live-room", "live-cursors", "blockeditor", "message", "like", "comments", "newsletter", "apps", "analytics", "wire", "ai-edit", "ai", "programs", "derive", "sheet-view", "sheet-menus", "sheet-toolbar", "sheet-formula-bar", "sheet-tabs", "sheet-status", "sheet", "bind-text", "source"];

// A plugin that cannot do its whole job alone. hypercms reads the cropper through
// a capability lookup (`clay.quickcrop`) and silently uploads the raw file when it
// finds nothing, so `plugins=cms` has to bring quickcrop with it or image crop is
// dead with no error and no log. quickcrop loads BEFORE cms in the order above,
// because the loader attaches each plugin's member as it lands and cms reads what
// earlier plugins attached during its own evaluation.
// `upload` rides the same reasoning one step further. Without it the cms has no
// uploader to look up, so it embeds every picked image in the document as a data:
// URL: a two megabyte photo costs 2.7 MB of base64 on that save, on every future
// save, and in every stored version. With it the cms asks the host first and
// embeds only when the host does not store files, which is still the right answer
// on a plain file server.
//
// This is the only line in the capability that changes how an already-published
// page behaves, which is why it shipped alone, one release after the plugin it
// enables. Reverting it is reverting this line.
// ai-edit reads `clay.wire.helpers()` and sends through `clay.wire.send`, so a page
// that asks for it has to have the wire. The wire loads first in the order above.
// It does not bring undo: hyper-undo takes Cmd+Z for the whole window, text fields
// included, which a page that never asked for it should not get by default.
// A page's peers reach it through live sync's stream (live/stream-bridge.js), so
// a Document without sync saves whole files and never sees another tab type. Its
// image and file blocks send through `clay.upload`: without the plugin every drop
// ends in "File uploads are not available", while with it a host that stores no
// files answers `unsupported` and the editor offers to embed the file instead.
// A Document's settings are rows in the page menu, opened from its toolbar's gear, so it
// brings the menu too.
// The menu is how a person opens the CMS: hypercms adds no button of its own. It loads
// in view too, because that is where a person starts, and it shows itself only to
// someone who can edit. A page with its own control uses exclude=menu.
// A blocks page makes, splits and joins blocks, and Cmd+Z has to walk those steps
// with the typing: the one case that brings undo, because the page asked for a
// document editor. Its grip and its keys move blocks through clay.sortable.move, so
// it brings sortable too, and its images crop through clay.quickcrop and store through
// clay.upload, so it brings both.
export const IMPLIES = { blocks: ["undo", "sortable", "upload", "quickcrop"], cms: ["quickcrop", "upload", "menu"], "live-cursors": ["sync"], "ai-edit": ["wire"], ai: ["wire"], programs: ["wire"], blockeditor: ["live", "sync", "upload", "wire", "ai-edit", "menu"], sheet: ["sync", "live-room", "sheet-menus", "sheet-toolbar", "sheet-formula-bar", "sheet-tabs", "sheet-status"] };

// A Document's editor owns its article's rich text, so richclay (for [editable]) has
// nothing to do there; plugins=blockeditor,richclay still loads it.
const DISPLACES = { blockeditor: ["richclay"] };

// An editor whose readers need a half of their own: a page in view mode that asks for
// the editor loads the reader half instead (the editor is edit only).
export const READER_HALF = { blockeditor: "blockeditor-view", sheet: "sheet-view" };

// No first paint or keystroke waits for these. source keeps the file's bytes outside
// the edited parts stable; a save before it installs is the ordinary full serialization.
// upgrade only asks the host for a newer version once `clay.ready` resolves.
// The editor half of `blockeditor` owns AI editing, so only a page that asked for it can wait
// for the wire and the composer; everywhere else they are ordinary plugins.
const LATE = new Set(["source", "sortable", "menu", "upgrade", "live-cursors"]);
const LATE_WITH_PAGE = new Set(["wire", "ai-edit"]);

function parseCsv(params, key, enabled, apply) {
  const raw = params.get(key);
  if (!raw) return;
  for (const token of raw.split(",")) {
    const name = token.trim();
    if (!name) continue;
    if (!PLUGIN_PATHS[name] || PLUGIN_PATHS[name].internal) {
      console.warn(`clayjs: unknown plugin "${name}"`);
      continue;
    }
    apply(enabled, name);
  }
}

// Each of these talks to the host or writes outside the visitor's own record, so a
// page that keeps its edits in this browser cannot carry them. A page document keeps
// page and live: the editor runs on a store this browser keeps.
const DRAFT_DROPS = ["sync", "live-cursors", "live", "live-room", "blockeditor", "upload", "quickcrop", "cms", "people", "menu", "upgrade", "wire", "ai-edit", "demo", "source"];

// The one core module a document asks for by what it declares: shared site values are
// tracked only on a page whose rules tag names them, and only where a save reaches the
// host (a visitor's draft is saved into this browser). It goes after the save modules,
// which it registers with. No other document ever fetches it.
export const SITE_EDITS = "core/site-edits.js";

// [refetch-on-save] swaps its element for a fresh GET of the same URL after every
// save, which on a visitor's own draft is a request to the host. The conflict notice
// answers a host's 412, which a save into this browser never returns.
const DRAFT_DROPS_CORE = ["attrs/refetch-on-save.js", "core/conflict-notice.js"];

// Only that host's copies auto-add the update check; another source names it.
const TEMPLATE_SOURCE_PREFIX = "https://hyperclay.com/templates/";

export function resolveModules(params, isEditMode, { isDraftMode = false, hasSap = false, hasBlocks = false, hasVariants = false, hasSite = false, hasMessage = false, canEdit = false, templateSource = null, fromDisk = false } = {}) {
  const core = [...CORE_WAVES.always];
  if (isEditMode) core.push(...CORE_WAVES.editOnly);
  if (isEditMode && !isDraftMode && hasSite) core.splice(core.indexOf("core/save.js") + 1, 0, SITE_EDITS);

  const explicit = new Set();
  parseCsv(params, "plugins", explicit, (set, name) => set.add(name));
  const excluded = new Set();
  parseCsv(params, "exclude", excluded, (set, name) => set.add(name));

  const enabled = new Set(explicit);
  for (const [name, spec] of Object.entries(PLUGIN_PATHS)) {
    if (spec.default) enabled.add(name);
  }
  if (hasSap) enabled.add("derive");
  if (hasBlocks) enabled.add("blocks");
  if (hasMessage) enabled.add("message");
  // Two or more looks need the dock's variant pill, and only someone who can edit sees it.
  if (hasVariants && (isEditMode || canEdit)) enabled.add("menu");
  for (const [owner, reader] of Object.entries(READER_HALF)) {
    if (!isEditMode && !isDraftMode && enabled.has(owner)) enabled.add(reader);
  }
  // A plugin this mode does not load brings nothing with it, whether a default put
  // it in the set or the tag named it. A page that wants what an edit-only plugin
  // implies in view mode names that plugin too. `blockeditor` is the case that matters
  // most: a reader loads its reader half and no generic sync, live data service or
  // upload, so `plugins=blockeditor` in view mode resolves to blockeditor-view alone and the
  // saved transport blockeditor-view owns is the only stream.
  for (const name of [...enabled]) {
    if (excluded.has(name)) continue;
    if (PLUGIN_PATHS[name].editOnly && !isEditMode) continue;
    for (const implied of IMPLIES[name] || []) enabled.add(implied);
  }
  // ai-edit cannot run without the wire, so excluding the wire excludes it too. After
  // the implications, or a page that implies ai-edit would re-add it without a wire.
  if (excluded.has("wire")) enabled.delete("ai-edit");
  for (const name of excluded) enabled.delete(name);
  if (isDraftMode) {
    // A page document keeps its editor and the store under it: a visitor edits the real
    // page, and the save pipeline's draft transport is its only host.
    const keepsPage = enabled.has("blockeditor");
    for (const name of DRAFT_DROPS) if (!(keepsPage && (name === "blockeditor" || name === "live"))) enabled.delete(name);
    for (const path of DRAFT_DROPS_CORE) {
      const at = core.indexOf(path);
      if (at > -1) core.splice(at, 1);
    }
    enabled.add("visitor-drafts");
  }

  // A copy of a starter template upgrades with no authored tag, so copies shipped
  // between the metas and this plugin upgrade too.
  if (!isDraftMode && canEdit && !excluded.has("upgrade") && templateSource &&
      templateSource.startsWith(TEMPLATE_SOURCE_PREFIX)) {
    enabled.add("upgrade");
  }

  // A file opened from disk has no host to save into, so its edits stay in this browser,
  // and live sync, which only talks to a host, stays off even when the tag names it.
  if (fromDisk && !isDraftMode) {
    if (!excluded.has("demo")) enabled.add("demo");
    enabled.delete("sync");
  }

  for (const [owner, names] of Object.entries(DISPLACES)) {
    if (enabled.has(owner)) for (const name of names) if (!explicit.has(name)) enabled.delete(name);
  }
  // Blocks are edited with richclay's editor; without it there is nothing to mount.
  if (!enabled.has("richclay")) enabled.delete("blocks");

  const plugins = [];
  const late = [];
  for (const name of PLUGIN_ORDER) {
    if (!enabled.has(name)) continue;
    const spec = PLUGIN_PATHS[name];
    if ((spec.editOnly && !isEditMode) || (spec.draft && !isDraftMode)) continue;
    const lateHere = LATE.has(name) || (LATE_WITH_PAGE.has(name) && enabled.has("blockeditor") && !(name === "wire" && (enabled.has("ai") || enabled.has("programs"))));
    (lateHere ? late : plugins).push(spec.ownerPath && !isDraftMode ? spec.ownerPath : spec.path);
  }
  return { core, plugins, late };
}
