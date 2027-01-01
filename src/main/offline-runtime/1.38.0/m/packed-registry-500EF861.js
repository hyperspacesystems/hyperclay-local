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
