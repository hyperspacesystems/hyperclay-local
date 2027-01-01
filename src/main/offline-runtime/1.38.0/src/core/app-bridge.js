// The page side of a Hyperclay Desktop app window's bridge. Only the top-level page of
// an app window has the `clay` message handler; in a tab, an iframe, or any
// other browser every app power stays null. The launcher and the host check
// everything again: nothing here is a security boundary.

import { ServiceError } from "./page-services.js";
import { PERMISSIONS_DOCS } from "./docs-links.js";

const MAX_IN_FLIGHT = 8;
const BRIDGED = new Set(["app", "ai", "files", "full-access", "notifications", "clipboard", "shortcuts", "menu-bar", "always-on-top"]);

let nextId = 0;
let inFlight = 0;
const queue = [];
const streams = new Map();
const revokeHandlers = new Set();
// Launcher signals that belong to no call: menu and menu bar clicks,
// notification clicks, and shortcut presses (by the id register returned).
const signalHandlers = { menu: new Set(), "menu-bar": new Set(), notification: new Set() };
const shortcutHandlers = new Map();
// appRuns are the commands this window started that still run, by call id. They
// end with the page load that started them, so the page can keep the list.
const appRuns = new Map();

function onSignal(name, handler, label) {
  if (typeof handler !== "function") throw new TypeError(`Pass a callback function to ${label}.`);
  listen();
  signalHandlers[name].add(handler);
  return () => signalHandlers[name].delete(handler);
}

function runHandler(handler, ...values) {
  try {
    handler(...values);
  } catch (error) {
    console.error(error);
  }
}

let listening = false;

export class AppError extends Error {
  constructor(code, message, url) {
    super(message || code);
    this.name = "AppError";
    this.code = code;
    if (url) this.url = url;
  }
}

// REFUSED_FALLBACK is the console sentence for a refusal that came without one
// (an older Hyperclay Desktop).
export const REFUSED_FALLBACK = "This feature is not available to this page right now. The link that follows explains the refusal code.";
const noted = new Set();

// REFUSAL_SECTIONS are the refusal codes the permissions page has a heading
// for. Any other code (an older or newer host, or a service error) links to the
// page's one section on why a call was refused.
const REFUSAL_SECTIONS = new Set([
  "not_declared", "never", "dismissed", "permission_denied", "code_changed", "unpinned_script",
  "no_root", "revoked", "stopped", "busy", "rate_limited", "no_engine", "bad_json", "too_large",
  "invalid", "unavailable", "io_error", "host_gone", "shared_folder", "caller_untrusted",
  "caller_denied", "folder_downloads", "service_not_installed", "unknown_op", "invalid_args",
]);

// noteRefused tells the developer, once per feature and reason, why
// clay.use(name) resolved null: the host's code and sentence, the script it
// named, and the docs section for that code. The page itself sees only null.
export function noteRefused(name, error) {
  const code = typeof error?.code === "string" && error.code ? error.code : "io_error";
  const key = `${name} ${code}`;
  if (noted.has(key)) return;
  noted.add(key);
  const message = error?.message && error.message !== code ? error.message : REFUSED_FALLBACK;
  const url = error?.url ? ` ${error.url}` : "";
  const section = REFUSAL_SECTIONS.has(code) ? code.replaceAll("_", "-") : "why-a-call-was-refused";
  console.warn(`clay.use("${name}") is null (${code}): ${message}${url} ${PERMISSIONS_DOCS}#${section}`);
}

export function inAppWindow() {
  try {
    return window === window.top && typeof window.webkit?.messageHandlers?.clay?.postMessage === "function";
  } catch {
    return false;
  }
}

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener("clayapp", (event) => {
    const detail = event.detail;
    if (!detail || typeof detail !== "object") return;
    if (detail.kind === "event") {
      const whole = detail.name === "progress" || detail.name === "started";
      const data = whole || typeof detail.data === "string" ? detail.data : "";
      const id = String(detail.id);
      streams.get(id)?.(detail.name, data, id);
    } else if (detail.kind === "revoke" && Array.isArray(detail.powers)) {
      for (const handler of [...revokeHandlers]) runHandler(handler, detail.powers.slice());
    } else if (detail.kind === "signal" && typeof detail.id === "string") {
      if (detail.name === "shortcut") {
        const handler = shortcutHandlers.get(detail.id);
        if (handler) runHandler(handler);
      } else if (detail.name === "notification") {
        for (const handler of [...signalHandlers.notification]) runHandler(handler, detail.id === "" ? undefined : detail.id);
      } else if (signalHandlers[detail.name]) {
        for (const handler of [...signalHandlers[detail.name]]) runHandler(handler, detail.id);
      }
    }
  });
}

function post(message) {
  return Promise.resolve().then(() => window.webkit.messageHandlers.clay.postMessage(message));
}

// call sends one bridge call. More than eight at once wait in a queue, so a
// page never meets the launcher's own limit.
export function call(power, method, args = {}, { signal, onEvent } = {}) {
  listen();
  return new Promise((resolve, reject) => {
    if (signal && typeof signal.addEventListener !== "function") {
      reject(new TypeError("signal must be an AbortSignal"));
      return;
    }
    if (signal?.aborted) {
      reject(new AppError("stopped"));
      return;
    }
    const run = () => {
      const id = String(++nextId);
      inFlight++;
      if (onEvent) streams.set(id, onEvent);
      const abort = () => {
        post({ cancel: id }).catch(() => {});
      };
      signal?.addEventListener("abort", abort, { once: true });
      post({ id, power, method, args })
        .then(
          (reply) => {
            if (reply && reply.ok === true) resolve(reply.value);
            else reject(new AppError(reply?.code || "io_error", reply?.message, reply?.url));
          },
          () => reject(new AppError("host_gone")),
        )
        .finally(() => {
          inFlight--;
          streams.delete(id);
          signal?.removeEventListener("abort", abort);
          queue.shift()?.();
        });
    };
    if (inFlight < MAX_IN_FLIGHT) {
      run();
      return;
    }
    queue.push(run);
    signal?.addEventListener(
      "abort",
      () => {
        const at = queue.indexOf(run);
        if (at >= 0) {
          queue.splice(at, 1);
          reject(new AppError("stopped"));
        }
      },
      { once: true },
    );
  });
}

// appFeature is clay.use(name) for an app power: null unless this is an app
// window and the host says the power is there for this app.
export async function appFeature(name) {
  if (!BRIDGED.has(name) || !inAppWindow()) return null;
  let info;
  try {
    info = await call(name, "use");
  } catch (error) {
    noteRefused(name, error);
    return null;
  }
  switch (name) {
    case "app": return makeApp(info);
    case "ai": return makeAI();
    case "files": return makeFiles();
    case "full-access": return makeFullAccess(info);
    case "notifications": return makeNotifications();
    case "clipboard": return makeClipboard();
    case "shortcuts": return makeShortcuts();
    case "menu-bar": return makeMenuBar();
    case "always-on-top": return makeAlwaysOnTop();
  }
  return null;
}

// appServiceFeature is clay.use("service:<slug>") in an app window: null unless
// the app declared the service and Hyperclay Desktop can describe it.
export async function appServiceFeature(slug) {
  if (!inAppWindow()) return null;
  let info;
  try {
    info = await call(`service:${slug}`, "describe");
  } catch (error) {
    noteRefused(`service:${slug}`, error);
    return null;
  }
  if (!info || typeof info.name !== "string" || !Array.isArray(info.ops)) return null;
  const ops = Object.freeze(info.ops.map(String));
  return Object.freeze({
    name: info.name,
    summary: typeof info.summary === "string" ? info.summary : "",
    ops,
    call(op, args = {}, opts = {}) {
      if (typeof op !== "string" || !op) return Promise.reject(new TypeError("Pass an op name to service.call."));
      if (args != null && (typeof args !== "object" || Array.isArray(args))) return Promise.reject(new TypeError("Service args must be an object."));
      const payload = { op, args: args ?? {} };
      if (Number.isFinite(opts?.timeoutMs) && opts.timeoutMs > 0) payload.timeoutMs = Math.floor(opts.timeoutMs);
      const onEvent = typeof opts?.onProgress === "function"
        ? (name, data) => { if (name === "progress") opts.onProgress(data); }
        : undefined;
      return call(`service:${info.name}`, "invoke", payload, { signal: opts?.signal, onEvent })
        .catch((err) => {
          if (err instanceof ServiceError) throw err;
          const code =
            err?.code === "stopped" ? "cancelled"
            : err?.code === "host_gone" ? "host_stopped"
            : (err?.code || "service_failed");
          throw new ServiceError(code, err?.message);
        });
    },
  });
}

const done = () => undefined;

function makeApp(info) {
  const document = Object.freeze({
    id: "document",
    name: String(info?.document?.name ?? ""),
    readText: () => call("app", "readDocument"),
  });
  return Object.freeze({
    platform: info?.platform ?? "macos",
    document,
    setTitle: (title) => call("app", "setTitle", { title: String(title) }).then(done),
    getBounds: () => call("app", "getBounds"),
    setBounds: (b = {}) => {
      const args = {};
      for (const key of ["x", "y", "width", "height"]) if (b[key] != null) args[key] = Number(b[key]);
      return call("app", "setBounds", args).then(done);
    },
    setBadge: (text) => call("app", "setBadge", { text: text == null ? null : String(text) }).then(done),
    setMenu: (sections) => {
      if (sections == null) return call("app", "setMenu", { sections: null }).then(done);
      if (!Array.isArray(sections)) return Promise.reject(new TypeError("Pass app.setMenu an array of sections, each { label, items }, or null to remove the menu."));
      return call("app", "setMenu", { sections: sections.map(menuSection) }).then(done);
    },
    onMenu: (handler) => onSignal("menu", handler, "app.onMenu"),
    onRevoke: (handler) => {
      if (typeof handler !== "function") throw new TypeError("Pass a callback function to app.onRevoke.");
      listen();
      revokeHandlers.add(handler);
      return () => revokeHandlers.delete(handler);
    },
    focus: () => call("app", "focus").then(done),
  });
}

function menuItem(item) {
  const out = { id: String(item?.id ?? ""), label: String(item?.label ?? "") };
  if (item?.accelerator != null) out.accelerator = String(item.accelerator);
  if (item?.enabled != null) out.enabled = Boolean(item.enabled);
  if (item?.checked != null) out.checked = Boolean(item.checked);
  return out;
}

function menuSection(section) {
  const items = Array.isArray(section?.items) ? section.items.map(menuItem) : [];
  return { label: String(section?.label ?? ""), items };
}

function makeNotifications() {
  return Object.freeze({
    show: (o = {}) => {
      const args = { title: String(o.title ?? "") };
      if (o.body != null) args.body = String(o.body);
      if (o.tag != null) args.tag = String(o.tag);
      return call("notifications", "show", args).then(done);
    },
    onClick: (handler) => onSignal("notification", handler, "notifications.onClick"),
  });
}

function makeClipboard() {
  return Object.freeze({
    writeText: (text) => call("clipboard", "writeText", { text: String(text) }).then(done),
    readText: () => call("clipboard", "readText").then((text) => (typeof text === "string" ? text : "")),
  });
}

function makeShortcuts() {
  return Object.freeze({
    async register(accelerator, onPress) {
      if (typeof onPress !== "function") throw new TypeError("Pass shortcuts.register a callback function as its second argument.");
      listen();
      const answer = await call("shortcuts", "register", { accelerator: String(accelerator) });
      const id = String(answer?.id ?? "");
      shortcutHandlers.set(id, onPress);
      return () => {
        shortcutHandlers.delete(id);
        return call("shortcuts", "unregister", { id }).then(done);
      };
    },
    unregisterAll: () => {
      shortcutHandlers.clear();
      return call("shortcuts", "unregisterAll").then(done);
    },
  });
}

function makeMenuBar() {
  return Object.freeze({
    set: (o = {}) => {
      const args = {};
      if (o.title != null) args.title = String(o.title);
      if (o.tooltip != null) args.tooltip = String(o.tooltip);
      if (o.menu != null) {
        if (!Array.isArray(o.menu)) return Promise.reject(new TypeError("Pass menuBar.set a menu array of items, each { id, label }."));
        args.menu = o.menu.map(menuItem);
      }
      if (o.keepRunning != null) args.keepRunning = Boolean(o.keepRunning);
      return call("menu-bar", "set", args).then(done);
    },
    remove: () => call("menu-bar", "remove").then(done),
    onSelect: (handler) => onSignal("menu-bar", handler, "menuBar.onSelect"),
  });
}

function makeAlwaysOnTop() {
  return Object.freeze({
    set: (on) => call("always-on-top", "set", { on: Boolean(on) }).then(done),
  });
}

function isAbsoluteAppPath(value) {
  return typeof value === "string" && (value.startsWith("/") || /^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\"));
}

// readArg turns ai.ask's read option into its wire shape: one folder handle,
// up to 20 file handles (the app's own file is the id "document"), or an
// absolute path, which only an app with full access may pass.
function readArg(read) {
  if (typeof read === "string") {
    if (!isAbsoluteAppPath(read)) throw new TypeError("Pass read an absolute path, a folder or file handle, or an array of file handles.");
    return { path: read };
  }
  const list = Array.isArray(read) ? read : [read];
  if (!Array.isArray(read) && read?.kind === "directory") return { folder: String(read.id) };
  if (list.length === 0 || list.some((h) => !h || typeof h.id !== "string" || h.kind === "directory")) {
    throw new TypeError("Pass read one folder handle, or file handles and app.document in an array.");
  }
  return { files: list.map((h) => h.id) };
}

function makeAI() {
  return Object.freeze({
    ask(prompt, o = {}) {
      const args = { prompt: String(prompt) };
      if (o.system != null) args.system = String(o.system);
      if (o.json) args.json = true;
      if (o.read != null) {
        try {
          args.read = readArg(o.read);
        } catch (error) {
          return Promise.reject(error);
        }
      }
      const onText = typeof o.onText === "function" ? o.onText : null;
      return call("ai", "ask", args, { signal: o.signal, onEvent: onText && ((name, data) => name === "text" && onText(data)) });
    },
    available: () => call("ai", "available"),
  });
}

// RUN_OUTPUT_KEPT is how much of each stream a run keeps for its result: the
// host keeps the first 4 MiB of each in its reply.
export const RUN_OUTPUT_KEPT = 4 * 1024 * 1024;

// runCallArgs checks run's arguments and builds the call's args, for the app
// window's bridge and a tab's page commands alike.
export function runCallArgs(command, args, o) {
  if (typeof command !== "string" || command === "") throw new TypeError("Pass the command to run as a string.");
  if (!Array.isArray(args)) throw new TypeError("Pass the arguments as an array of strings.");
  const callArgs = { command, args: args.map(String) };
  if (o.cwd != null) callArgs.cwd = String(o.cwd);
  if (o.env != null) callArgs.env = Object.fromEntries(Object.entries(o.env).map(([k, v]) => [k, String(v)]));
  if (o.stdin != null) callArgs.stdin = String(o.stdin);
  if (o.timeoutMs != null) callArgs.timeoutMs = Math.max(0, Math.floor(Number(o.timeoutMs) || 0));
  return callArgs;
}

// keepOutput appends data to kept up to RUN_OUTPUT_KEPT, so a long-running
// watcher does not grow the page's memory forever.
export function keepOutput(kept, data) {
  return kept.length < RUN_OUTPUT_KEPT ? kept + data.slice(0, RUN_OUTPUT_KEPT - kept.length) : kept;
}

// RUN_TAIL is how much of each stream's newest output running() shows, as the
// host keeps for a run in a tab.
const RUN_TAIL = 64 * 1024;

// outputListener is a page's onStdout and onStderr, for a run and for wait.
export function outputListener(o) {
  return {
    onStdout: typeof o.onStdout === "function" ? o.onStdout : null,
    onStderr: typeof o.onStderr === "function" ? o.onStderr : null,
  };
}

// fileCalls are full access's file methods over send(method, args), for the app
// window's bridge and a tab's page commands alike.
export function fileCalls(send) {
  const op = (method, path, extra) => {
    if (!isAbsoluteAppPath(path)) throw new TypeError("Pass an absolute path, such as /Users/name/notes/today.md or C:\\Users\\name\\notes\\today.md.");
    return send(method, { path, ...extra });
  };
  return {
    readText: (p) => op("readText", p),
    readBytes: (p) => op("readBytes", p).then(fromBase64),
    writeText: (p, text) => op("writeText", p, { text: String(text) }).then(done),
    writeBytes: (p, bytes) => op("writeBytes", p, { bytes: toBase64(bytes) }).then(done),
    list: (p) => op("list", p),
    stat: (p) => op("stat", p),
    mkdir: (p) => op("mkdir", p).then(done),
    remove: (p) => op("remove", p).then(done),
  };
}

function appRun(run, r) {
  const stop = () => post({ cancel: run }).then(done, done);
  return Object.freeze({
    run,
    command: r.command,
    started: r.started,
    pid: r.pid,
    stdout: r.tail.stdout,
    stderr: r.tail.stderr,
    stop,
    wait(o = {}) {
      const listener = outputListener(o);
      r.listeners.add(listener);
      if (o.signal?.aborted) stop();
      else o.signal?.addEventListener("abort", stop, { once: true });
      return r.done.finally(() => {
        r.listeners.delete(listener);
        o.signal?.removeEventListener("abort", stop);
      });
    },
  });
}

function makeFullAccess(info) {
  // A Hyperclay Desktop that says running names each command as it starts.
  const names = info?.running === true;
  return Object.freeze({
    run(command, args = [], o = {}) {
      let callArgs;
      try {
        callArgs = runCallArgs(command, args, o);
      } catch (error) {
        return Promise.reject(error);
      }
      const listener = outputListener(o);
      if (names || listener.onStdout || listener.onStderr) callArgs.stream = true;
      // The copy kept for a host-gone result is capped like the host's reply,
      // so a long-running watcher does not grow the page's memory forever.
      const kept = { stdout: "", stderr: "" };
      const r = { tail: { stdout: "", stderr: "" }, listeners: new Set([listener]) };
      let started = "";
      const onEvent = (name, data, id) => {
        if (name === "started") {
          started = id;
          appRuns.set(id, Object.assign(r, { command: String(data?.command ?? ""), started: String(data?.started ?? ""), pid: Number(data?.pid) || 0 }));
          return;
        }
        if (name !== "stdout" && name !== "stderr") return;
        kept[name] = keepOutput(kept[name], data);
        r.tail[name] = (r.tail[name] + data).slice(-RUN_TAIL);
        for (const l of [...r.listeners]) {
          const hear = name === "stdout" ? l.onStdout : l.onStderr;
          if (hear) runHandler(hear, data);
        }
      };
      r.done = call("full-access", "run", callArgs, { signal: o.signal, onEvent })
        .catch((error) => {
          if (error?.code === "host_gone") return { exitCode: null, ...kept, end: "host-gone" };
          throw error;
        })
        .finally(() => appRuns.delete(started));
      return r.done;
    },
    running() {
      if (!names) return Promise.reject(new AppError("unavailable", "This version of HTML Clay cannot list the commands running in an app window. Update HTML Clay."));
      return Promise.resolve([...appRuns].map(([id, r]) => appRun(id, r)));
    },
    ...fileCalls((method, args) => call("full-access", method, args)),
  });
}

function only(o, keys) {
  const out = {};
  for (const key of keys) if (o?.[key] != null) out[key] = o[key];
  return out;
}

function makeFiles() {
  const wrap = (h) => (h && typeof h === "object" ? (h.kind === "directory" ? folderHandle(h) : fileHandle(h)) : null);
  return Object.freeze({
    chooseFolder: (o) => call("files", "chooseFolder", only(o, ["title", "keep"])).then(wrap),
    chooseFile: (o) => call("files", "chooseFile", only(o, ["title", "extensions", "keep"])).then(wrap),
    saveFile: (o) => call("files", "saveFile", only(o, ["suggestedName"])).then(wrap),
    kept: () => call("files", "kept").then((list) => (Array.isArray(list) ? list.map(wrap).filter(Boolean) : [])),
  });
}

function fileHandle(h) {
  const op = (method, extra) => call("files", method, { handle: h.id, ...extra });
  return Object.freeze({
    id: h.id,
    name: h.name,
    kind: "file",
    readText: () => op("readText"),
    readBytes: () => op("readBytes").then(fromBase64),
    writeText: (text) => op("writeText", { text: String(text) }).then(done),
    writeBytes: (bytes) => op("writeBytes", { bytes: toBase64(bytes) }).then(done),
  });
}

function folderHandle(h) {
  const op = (method, rel, extra) => call("files", method, { handle: h.id, path: rel == null ? "" : String(rel), ...extra });
  return Object.freeze({
    id: h.id,
    name: h.name,
    kind: "directory",
    readText: (rel) => op("readText", rel),
    readBytes: (rel) => op("readBytes", rel).then(fromBase64),
    writeText: (rel, text) => op("writeText", rel, { text: String(text) }).then(done),
    writeBytes: (rel, bytes) => op("writeBytes", rel, { bytes: toBase64(bytes) }).then(done),
    list: (rel) => op("list", rel),
    stat: (rel) => op("stat", rel),
    mkdir: (rel) => op("mkdir", rel).then(done),
    remove: (rel) => op("remove", rel).then(done),
  });
}

function toBase64(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let text = "";
  for (let i = 0; i < view.length; i += 0x8000) text += String.fromCharCode(...view.subarray(i, i + 0x8000));
  return btoa(text);
}

function fromBase64(text) {
  const raw = atob(String(text ?? ""));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
