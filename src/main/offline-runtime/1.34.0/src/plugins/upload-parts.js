/**
 * upload-parts.js — the host's part lane for one file larger than one part.
 *
 * Loaded by `runUpload` only when a file is larger than one part, so a page that never
 * sends a large file never downloads this code. It shares the result shape, events and
 * access check of `postFile` through upload-task.js.
 */

import { checkRequiredAccess, emit, PARTS_PATH, result, STATUS_CODES, UPLOAD_PATH, UPLOAD_TIMEOUT_MS, verifyAccess } from "./upload-task.js";

function readBytes(file) {
  if (typeof file.arrayBuffer === "function") return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

const hex = (buffer) => [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * One request of the part lane, settled once by whichever signal comes first.
 *
 * @returns {Promise<{kind: "load", status: number, body: Object}|{kind: "abort"|"timeout"|"error"|"broken"}>}
 */
function sendRequest(method, path, body, { headers = {}, onUploadProgress, signal } = {}) {
  return new Promise((resolve) => {
    let xhr = null;
    let settled = false;
    let timeoutId = null;

    function end(value) {
      if (settled) return false;
      settled = true;
      if (timeoutId !== null) clearTimeout(timeoutId);
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve(value);
      return true;
    }

    function onAbort() {
      if (end({ kind: "abort" })) xhr?.abort();
    }

    try {
      xhr = new XMLHttpRequest();
    } catch (_) {
      return end({ kind: "broken" });
    }
    timeoutId = setTimeout(() => {
      if (end({ kind: "timeout" })) xhr.abort();
    }, UPLOAD_TIMEOUT_MS);
    if (signal) {
      if (signal.aborted) return onAbort();
      signal.addEventListener("abort", onAbort);
    }
    if (onUploadProgress) {
      xhr.upload.addEventListener("progress", (event) => {
        if (!settled && event.lengthComputable) onUploadProgress(event.loaded);
      });
    }
    xhr.addEventListener("load", () => {
      let parsed = {};
      try { parsed = JSON.parse(xhr.responseText || "{}"); } catch (_) { parsed = {}; }
      end({ kind: "load", status: xhr.status, body: parsed || {} });
    });
    xhr.addEventListener("error", () => end({ kind: "error" }));
    xhr.addEventListener("abort", () => end({ kind: "abort" }));
    try {
      xhr.open(method, new URL(path, window.location.origin).href, true);
      xhr.withCredentials = false;
      xhr.setRequestHeader("Document-URL", window.location.href);
      for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
      xhr.send(body);
    } catch (_) {
      end({ kind: "broken" });
    }
  });
}

/**
 * A file larger than one part: begin with its size and SHA-256, send each part as raw
 * bytes, then finish on the upload route by naming the upload. Progress counts the whole
 * file, and the same result shape and events as `postFile` come out of every exit.
 *
 * @param {File|Blob} file
 * @param {{partBytes: number}} parts
 * @param {Object} options - as `postFile`
 * @returns {Promise<{ok: boolean, msg: string, msgType: string, code: ?string, uploads: Array}>}
 */
export async function sendParts(file, parts, { onProgress, signal, taskId, attempt, requiredAccess } = {}) {
  const wantedAccess = Array.isArray(requiredAccess) ? requiredAccess : checkRequiredAccess(requiredAccess);
  const events = { taskId, attempt };
  const fail = (msg, msgType, code) => {
    emit("error", { msg, code, ...events });
    return result(false, msg, msgType, code);
  };
  const cancelled = () => result(false, "Upload cancelled", "skipped", "aborted");
  const unanswered = (sent) => {
    if (sent.kind === "abort") return cancelled();
    if (sent.kind === "timeout") return fail("Upload timed out", "unknown", "timeout");
    if (sent.kind === "error") return fail("Upload failed", "error", "network");
    return fail("The upload could not be sent", "error", "error");
  };
  const refused = (sent) => fail(sent.body.msg || `Upload failed (${sent.status})`, "error", sent.body.code || STATUS_CODES[sent.status] || "error");
  const answered = (sent) => sent.kind === "load" && sent.status >= 200 && sent.status < 300;
  const progress = (loaded) => {
    const detail = { loaded, total: file.size, percent: Math.round((loaded / file.size) * 100) };
    emit("progress", { ...detail, ...events });
    if (onProgress) {
      try { onProgress(detail); } catch (_) { /* a caller's drawing must not kill the upload */ }
    }
  };
  const asJson = { "Content-Type": "application/json" };

  emit("start", { name: file.name || null, size: file.size ?? null, ...events });
  let sha256;
  try {
    sha256 = hex(await crypto.subtle.digest("SHA-256", await readBytes(file)));
  } catch (_) {
    return fail("This browser could not read the file", "error", "error");
  }
  if (signal?.aborted) return cancelled();

  const begun = await sendRequest("POST", PARTS_PATH, JSON.stringify({ size: file.size, sha256 }), { headers: asJson, signal });
  if (begun.kind !== "load") return unanswered(begun);
  if (!answered(begun)) return refused(begun);
  const { uploadId, partSize, parts: count } = begun.body;
  if (typeof uploadId !== "string" || !(partSize > 0) || !(count > 0)) {
    return fail("The host did not say how to send the file", "error", "bad-response");
  }

  for (let part = 1; part <= count; part += 1) {
    const from = (part - 1) * partSize;
    const sent = await sendRequest("PUT", `${PARTS_PATH}/${uploadId}/${part}`, file.slice(from, from + partSize), {
      headers: { "Content-Type": "application/octet-stream" },
      signal,
      onUploadProgress: (loaded) => progress(from + loaded)
    });
    if (sent.kind !== "load") return unanswered(sent);
    if (!answered(sent)) return refused(sent);
  }

  const done = await sendRequest("POST", UPLOAD_PATH, JSON.stringify({ fileName: file.name || "upload", uploadId }), { headers: asJson, signal });
  if (done.kind !== "load") return unanswered(done);
  if (!answered(done)) return refused(done);
  const uploads = Array.isArray(done.body.uploads) ? done.body.uploads : [];
  if (!uploads.length || typeof uploads[0]?.url !== "string") {
    return fail("The host accepted the file but did not say where it put it", "error", "bad-response");
  }
  const value = verifyAccess(result(true, done.body.msg ?? "Uploaded", done.body.msgType || "success", done.body.code ?? null, uploads), wantedAccess);
  if (value.ok) emit("done", { uploads, ...events });
  else emit("error", { msg: value.msg, code: value.code, uploads, ...events });
  return value;
}
