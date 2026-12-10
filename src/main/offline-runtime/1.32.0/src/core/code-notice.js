import { set, make } from "../lib/hostile-css.js";

// What a person sees when the page's code changed and ClayJS could not switch to it in
// place (lib/app-versions.js, sync/file-change.js). Nothing shows when a switch works.
// It is fetched on first need: most pages never show it. A page that draws its own
// message cancels clay:app-change or clay:file-change, and this module is never asked.
//
// A tab nobody is looking at does not wait to be seen. When code cannot switch, it
// reloads while still hidden, after two quiet seconds, only when it holds nothing
// unsaved, and at most once every 30 seconds per page. A failed update is the
// exception: a reload would run the code that just failed, so the tab keeps the
// previous code and shows the notice when it is next seen.

export const COPY = {
  failed: {
    title: "A code update hit an error",
    body: "This page kept the previous code running. Reload runs the new code and may fail again.",
  },
  nothing: {
    title: "Reload to start this page again",
    body: "The new code hit an error, and the previous code could not restart either.",
  },
  stale: {
    title: "This page's code changed",
    body: "This code cannot update while the page is open. Reload to use the new code.",
  },
  file: {
    title: "A file this page uses changed",
    body: "Changes to separate style or code files need a reload to take effect.",
  },
  blocked: {
    title: "Cannot reload with unsaved changes",
    body: "Your edits could not be saved yet. Resolve the conflict or finish saving first, then reload.",
  },
};

const RANK = { file: 1, stale: 2, failed: 3, nothing: 4 };
const RELOADS_HIDDEN = new Set(["file", "stale", "nothing"]);
const GAP_KEY = "clay:code-reload:";

export const timing = { quietMs: 2000, gapMs: 30000 };
// Tests replace reload: jsdom cannot navigate.
export const reloader = { reload: () => location.reload() };

let ui = null;
let uiLoading = null;
let root = null;
let current = null; // { kind, name, error }
let blocked = null; // { error }: Reload was refused, shown over current until dismissed
let quiet = 0;

/** lib/app-versions.js hands every clay:app-change outcome here once this module is loaded. */
export function onAppChange(detail) {
  if (detail.kind === "kept") return raise({ kind: "failed", name: detail.name, error: detail.error });
  if (detail.kind === "failed") return raise({ kind: "nothing", name: detail.name, error: detail.error });
  if (detail.kind === "stale") return raise({ kind: "stale", name: detail.name });
  if (detail.kind === "swapped" && current?.name === detail.name && RANK[current.kind] >= RANK.failed) hide();
  return drawn;
}

/** sync/file-change.js hands its outcomes here. */
export function onFileChange(detail) {
  if (detail.kind === "stale") return raise({ kind: "file" });
  return drawn;
}

let drawn = Promise.resolve();

function raise(next) {
  if (!current || RANK[next.kind] >= RANK[current.kind]) current = next;
  blocked = null;
  if (document.hidden && RELOADS_HIDDEN.has(current.kind)) reloadWhenQuiet();
  drawn = draw();
  return drawn;
}

async function draw() {
  ui ||= await (uiLoading ||= loadUi());
  if (current) render();
}

async function loadUi() {
  const [controls, bevel, themeConfig, parts] = await Promise.all([
    import("../ui/bevel-controls.js"), import("../ui/bevel.js"), import("../ui/theme.js"), import("../ui/theme-parts.js"),
  ]);
  return { ...controls, ...parts, TOKENS: bevel.TOKENS, FONT_MONO: bevel.FONT_MONO, resolveTheme: themeConfig.resolveTheme };
}

// A phone keyboard shrinks the visual viewport but leaves fixed elements pinned to the
// layout viewport: lift the bar above it, as the other notices do.
function place() {
  if (!root) return;
  const vv = window.visualViewport;
  const lift = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  set(root, "bottom", `calc(${16 + lift}px + env(safe-area-inset-bottom,0px))`);
}

function hide() {
  current = null;
  blocked = null;
  clearTimeout(quiet);
  if (root) set(root, "display", "none");
  window.visualViewport?.removeEventListener("resize", place);
  window.visualViewport?.removeEventListener("scroll", place);
}

function dismiss() {
  if (!blocked) return hide();
  blocked = null;
  render();
}

function runtime(el) {
  el.setAttribute("clay", ui.RUNTIME_ONLY);
  return el;
}

function words(theme, copy, error) {
  const column = runtime(make("span", ["all:initial", "color-scheme:inherit", "display:flex", "flex-direction:column", "gap:2px", "min-width:0", "max-width:52ch"]));
  column.append(
    ui.bevelText("span", ["font-weight:600"], copy.title, { theme, parts: ["notice.text", "codeNotice.title"] }),
    ui.bevelText("span", [], copy.body, { theme, parts: ["notice.text", "codeNotice.body"] }),
  );
  if (error?.message) {
    column.append(ui.bevelText("span", [`font-family:${ui.FONT_MONO}`, "font-size:12px", "white-space:pre-wrap", "overflow-wrap:anywhere"], error.message, { theme, parts: ["notice.text", "codeNotice.error"] }));
  }
  return column;
}

function buttons(theme, kind) {
  const out = [];
  if (kind !== "blocked") {
    out.push(ui.bevelButton("Reload", {
      small: true, variant: kind === "nothing" ? "primary" : "default", onClick: reloadNow, theme,
      parts: ["notice.button", "codeNotice.reload"], labelParts: ["notice.buttonLabel"],
    }));
  }
  const close = ui.bevelButton("Dismiss", {
    small: true, variant: "quiet", onClick: dismiss, theme,
    parts: ["notice.button", "codeNotice.dismiss"], labelParts: ["notice.buttonLabel"],
  });
  close.setAttribute("aria-label", "Dismiss this message");
  out.push(close);
  return out;
}

function render() {
  const theme = ui.resolveTheme();
  if (!root?.isConnected) {
    root = ui.bevelSurface("div", [
      "position:fixed", "left:50%", "transform:translateX(-50%)",
      "z-index:2147483001", "display:flex", "align-items:center", "gap:10px 12px",
      "width:max-content", "max-width:calc(100vw - 24px)", "flex-wrap:wrap",
      "padding:8px 8px 8px 14px", "text-align:left", `color-scheme:${ui.pageScheme()}`,
    ], { theme, parts: ["notice.root", "notice.panel", "codeNotice.root", "codeNotice.panel"] });
    runtime(root).setAttribute("data-clay-code-notice", "");
    document.body.appendChild(root);
  }
  const view = blocked ? { kind: "blocked", error: blocked.error } : current;
  root.setAttribute("data-kind", view.kind);
  root.setAttribute("role", RANK[view.kind] >= RANK.failed || view.kind === "blocked" ? "alert" : "status");
  const dot = runtime(make("span", ["all:initial", "display:inline-block", "flex:none", "width:8px", "height:8px", "border-radius:50%", `background:${view.kind === "file" || view.kind === "stale" ? ui.TOKENS.brass : ui.TOKENS.ox}`]));
  root.replaceChildren(dot, words(theme, COPY[view.kind], view.error), ...buttons(theme, view.kind));
  set(root, "display", "flex");
  place();
  if (ui.themed(theme)) set(root, "color-scheme", theme.scheme === "light dark" ? "light" : theme.scheme);
  else ui.paintLook(root, { background: ui.TOKENS.surface });
  window.visualViewport?.addEventListener("resize", place);
  window.visualViewport?.addEventListener("scroll", place);
}

// Reload saves first. When the save cannot finish (a conflict, a held save, work a save
// cannot write), the reload is refused and the bar says why, so no edit is thrown away.
async function reloadNow() {
  const clay = window.clay;
  if (clay?.hasUnsavedChanges?.()) {
    try {
      if (typeof clay.save?.flush !== "function") throw new Error("");
      await clay.save.flush();
    } catch (err) {
      blocked = { error: err?.message ? { message: err.message } : null };
      render();
      return;
    }
  }
  reloader.reload();
}

function claimGap() {
  const key = GAP_KEY + location.pathname;
  try {
    const last = Number(sessionStorage.getItem(key)) || 0;
    if (Date.now() - last < timing.gapMs) return false;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    // No session storage (a sandboxed frame): reload anyway; the host's own debounce
    // and the quiet wait are the only limits left.
  }
  return true;
}

function reloadWhenQuiet() {
  clearTimeout(quiet);
  quiet = setTimeout(() => {
    if (!document.hidden || !current || !RELOADS_HIDDEN.has(current.kind)) return;
    if (window.clay?.hasUnsavedChanges?.()) return;
    if (claimGap()) reloader.reload();
  }, timing.quietMs);
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) clearTimeout(quiet);
});

/** For tests: forget the bar and its state. */
export function resetCodeNotice() {
  hide();
  root?.remove();
  root = null;
}
