// The three things any page may ask Hyperclay Desktop to do with a path, with no
// question: show it in the file manager, open a folder, open a document in its
// default app. The page gets nothing back; a refused request rejects with the
// host's sentence.

export class OpenError extends Error {
  constructor(message) {
    super(message || "Hyperclay Desktop refused the request.");
    this.name = "OpenError";
  }
}

export function pageOpen(post) {
  const ask = async (action, path) => {
    if (typeof path !== "string" || path === "") {
      throw new TypeError("clay open: path must be a non-empty string");
    }
    let reply = null;
    try {
      const res = await fetch(post, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "Document-URL": location.href },
        body: JSON.stringify({ action, path }),
      });
      reply = await res.json().catch(() => null);
    } catch {
      throw new OpenError("Hyperclay Desktop is not running.");
    }
    if (!reply?.ok) throw new OpenError(reply?.message);
  };
  return Object.freeze({
    reveal: (path) => ask("reveal", path),
    folder: (path) => ask("folder", path),
    document: (path) => ask("document", path),
  });
}
