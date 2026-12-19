/* clayjs bootstrap. https://clayjs.com */
(function () {
  // Suppress every vendored bundle's window auto-export; the loader assembles
  // window.clay explicitly.
  window.__hyperclayNoAutoExport = true;

  // Merge into any window.clay a satellite already created; never replace it.
  var clay = window.clay = window.clay || {};
  // A second core tag is a no-op: the original boot's `ready` promise survives.
  // A FAILED boot resets the sentinel so a corrected tag can retry; the retry
  // resolves the ORIGINAL `ready` promise via the stashed resolver.
  if (clay.__booted) return;

  function mintReady() {
    clay.ready = new Promise(function (res, rej) {
      clay.__readyResolve = res;
      clay.__readyReject = rej;
    });
    // Nobody may be awaiting a failed boot's promise, and an unhandled rejection
    // in the console is noise on top of the error we already logged.
    clay.ready.catch(function () {});
  }

  if (!clay.ready) mintReady();

  // clay.start runs app code once the plugins are ready; a changed copy of the app's script
  // becomes its next version (src/lib/app-versions.js). The browser sets currentScript only while
  // the calling script runs, so the bootstrap reads it.
  if (!clay.start) {
    // Names this bootstrap ran itself, when no version registry took the calls.
    var ranHere = Object.create(null);
    clay.start = function (name, fn) {
      if (typeof name === "function") { fn = name; name = ""; }
      var script = document.currentScript;
      if (clay.__startCall) return clay.__startCall(name, fn, script);
      // The loader runs queued calls after the plugins and before Sap draws the page
      // (runEarlyStarts in src/lib/app-versions.js), and records each call's result. A
      // repeated name is queued too, so the registry ignores it with its edit-mode warning.
      var call = { name: name, fn: fn, script: script };
      (clay.__starts = clay.__starts || []).push(call);
      // A failed boot rejects the old promise after minting a new one, so a call
      // made before the failure waits for the corrected tag's boot instead.
      var wait = function () {
        var ready = clay.ready;
        return ready.then(function () {
          if (call.ran) {
            if (call.threw) throw call.value;
            return call.value;
          }
          var queued = clay.__starts.indexOf(call);
          if (queued !== -1) clay.__starts.splice(queued, 1);
          if (clay.__startCall) return clay.__startCall(name, fn, script);
          if (ranHere[name]) return undefined;
          ranHere[name] = true;
          return fn(clay);
        }, function (err) {
          if (clay.ready === ready) throw err;
          return wait();
        });
      };
      return wait();
    };
  }

  var script = document.currentScript;
  if (!script || !script.src) {
    console.error("clayjs: could not determine my own URL (load me with a classic <script src=...>, not type=\"module\")");
    return;
  }
  clay.__booted = true;

  var url = new URL(script.src, location.href);
  // The query and the fragment come off before the last slash is found. Leaving them
  // on split the base inside them, so clay.js?next=/a/b imported ".../clay.js?next=/a/src/loader.js"
  // and the library never booted.
  var path = url.href.split("#")[0].split("?")[0];
  var base = path.slice(0, path.lastIndexOf("/"));
  // In the npm tarball the entry scripts sit in entries/ while src/ stays beside it
  // at the package root, so a CDN that serves package paths literally (jsDelivr,
  // unpkg) would look for src/ one directory too deep and load nothing. Stepping out
  // of an "entries" segment makes those URLs resolve. clayjs.com never has the
  // segment: build.js flattens entries/ into each version prefix, so this is a no-op
  // there. The question is asked of the pathname, because asking it of the whole URL
  // matched a host merely named "entries" and sent the import to another origin.
  if (url.pathname.slice(0, url.pathname.lastIndexOf("/")).slice(-8) === "/entries") {
    base = base.slice(0, -8);
  }

  var __clayChunks = (function (M) {
  var clay = window.clay = window.clay || {};
  var dir = new URL(M.dir, base + "/").href;
  var tree = base.slice(-5) === "/dist" ? base.slice(0, -5) : base;
  var have = {};
  document.head.querySelectorAll('link[rel="modulepreload"]').forEach(function (link) { have[link.href] = true; });
  // Only an explicit ?editmode=true asks for the supplement, or the window.clayEditMode
  // global a standalone page sets before this script; the owner cookie is not an edit
  // request, because an owner who opens a document in view resolves to view.
  function __clayLikelyEdit(search) {
    var asked = new URLSearchParams(search).get("editmode");
    if (asked) return asked === "true";
    if (typeof clayEditMode !== "undefined") return Boolean(clayEditMode);
    return typeof __hyperclayEditMode !== "undefined" && Boolean(__hyperclayEditMode);
  }
  var likelyEdit = __clayLikelyEdit(window.location.search);
  // The supplement an edit page is about to import, preloaded like the manifest.
  if (likelyEdit) M.preload.push(M.edit);
  M.preload.forEach(function (file) {
    var href = dir + file;
    if (have[href]) return;
    have[href] = true;
    var link = document.createElement("link");
    link.rel = "modulepreload";
    link.href = href;
    link.setAttribute("clay", "no-save");
    document.head.appendChild(link);
  });
  if (!clay.__runtime) {
    clay.__runtime = Promise.all([
      import(dir + M.manifest),
      likelyEdit ? import(dir + M.edit).catch(function () { return null; }) : null
    ]).then(function (r) {
      var manifest = r[0].default;
      manifest.base = dir;
      var edit = r[1] ? r[1].default : null;
      var hints = null;
      // The cached hint fetch a resolved edit, draft or first entry uses. A failed one
      // clears itself for retry and never selects another release.
      function loadEditHints() {
        if (!hints) {
          hints = (edit ? Promise.resolve(edit) : import(dir + M.edit).then(function (m) { return m.default; }))
            .catch(function (err) { hints = null; throw err; });
        }
        return hints;
      }
      // A code swap (src/lib/runtime-swap.js) imports the chunks a watch build adds here.
      function load(file) { return import(dir + file); }
      return { chunks: true, dir: dir, manifest: manifest, edit: edit, loadEditHints: loadEditHints, load: load };
    }, function (err) {
      console.warn("clayjs: the bundled runtime did not load, loading the module tree instead:", err);
      return { chunks: false, tree: tree };
    });
  }
  return { tree: tree, runtime: clay.__runtime };
})({"dir":"m/","manifest":"manifest-6DD6835C.js","edit":"manifest-edit-9EB6713E.js","preload":["loader-H7A3SKK4.js","c-J37GHNXG.js","c-7SWMYKAI.js","c-UGHH4MB3.js","c-ZBB2QMZL.js","c-IJUK2GPW.js","c-LNV7GAEH.js","c-2YYDMLNZ.js","c-R4IHFRMT.js","c-MEW6OJZ2.js","c-WRBKEJD4.js","c-VHNSBD2M.js","c-46XYM55L.js","c-Y4YRFC7P.js","c-VKEDWYDF.js","c-7VRRDAPW.js","manifest-6DD6835C.js","core/draft-mode-JXNCNATF.js","c-VSIR3TYZ.js","core/is-edit-mode-XXTH7SWX.js","c-5RJGEGQ4.js","c-P7KNDG34.js","c-2NCRZVBR.js","lib/region-policy-F6KQH7UD.js"]})
  __clayChunks.runtime.then(function (R) {
  if (!R.chunks) return import(__clayChunks.tree + "/src/loader.js");
  window.clay.__chunked = true;
  return import(R.dir + R.manifest.entries["loader.js"]).then(function (m) {
    return { boot: function (b, p, resolve) { return m.boot(b, p, resolve, R.manifest, R.edit, R.loadEditHints); } };
  });
})
    .then(function (m) { return m.boot(base, url.searchParams, clay.__readyResolve); })
    .catch(function (err) {
      clay.__booted = false;
      console.error("clayjs failed to load:", err);
      // Settle the promise so `await clay.ready` fails loudly instead of hanging
      // forever with nothing to catch. Then mint a fresh one: a promise settles
      // once, so without this the corrected retry tag would call __readyResolve on
      // an already-rejected promise and every later await would keep throwing even
      // though the retry succeeded.
      var reject = clay.__readyReject;
      mintReady();
      if (reject) reject(err);
    });
})();
