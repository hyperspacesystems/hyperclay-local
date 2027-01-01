// Runs in a downloaded page, at the head of its first ClayJS script. The release has it as a text (scripts/build-chunks.mjs)
// and runtime.js puts it into the page with the chunks that the page can ask for: gzip in base64, and each chunk as its code
// in pieces with the name of a chunk it imports between two of them. A page opened from disk imports no file and no data
// address, so a chunk becomes a blob when it is asked for, after the chunks it imports.
(function (packed) {
  var clay = window.clay = window.clay || {};
  var P = clay.__packed = clay.__packed || {};
  if (P.filled) return;
  P.filled = true;
  var urls = {};
  function urlOf(files, name) {
    if (urls[name]) return urls[name];
    var parts = files[name];
    if (!parts) throw new Error("clayjs: " + name + " is not in this file");
    files[name] = null;
    urls[name] = URL.createObjectURL(new Blob(parts.map(function (part, i) { return i % 2 ? urlOf(files, part) : part; }), { type: "text/javascript" }));
    return urls[name];
  }
  var bytes = Uint8Array.from(atob(packed), function (char) { return char.charCodeAt(0); });
  var files = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
  P.load = function (name) { return files.then(function (all) { return import(urlOf(all, name)); }); };
  if (P.open) P.open(P.load);
})
