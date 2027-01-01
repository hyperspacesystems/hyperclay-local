// The page's handle for clay.use("agent"): tells the agent session linked to this HTML
// file that the person pressed Send. The host decides which session and what the message
// says; the page names only the action. Hyperclay Desktop delivers at once. hyperclay.com asks for
// a passkey first, holds the Send until the person's computer takes it, and answers a
// status resource this handle follows until the agent has it.

import { lastSeenEtag } from "./etag.js";

const ALLOWED_ACTIONS = new Set(["answers", "review", "feedback", "done", "send"]);
const SAVE_FLUSH_TIMEOUT_MS = 10000;
// A browser that refuses a passkey prompt for want of a recent press answers at once,
// without showing anything. Anything slower had a prompt the person closed.
const NO_PROMPT_MS = 300;
const POLL_FAST_MS = 3000;
const POLL_SLOW_MS = 15000;
const POLL_FAST_FOR_MS = 60000;
const RETRY_POST_MS = 1000;

export const COPY = {
  aborted: "Stopped waiting for delivery. It may still arrive.",
  caller_untrusted: "Hyperclay Desktop treats this HTML file as a download. Open it in Hyperclay Desktop on your computer to confirm it is yours.",
  conflict: "This HTML file changed elsewhere. Reload the page and press Send again.",
  delivery_failed: "Could not deliver to your agent session. Press Send again.",
  email_unconfirmed: "Your Hyperclay email address is not confirmed yet. Confirm it, then press Send again.",
  delivery_uncertain: "Hyperclay Desktop could not confirm your agent received this. Check the agent session before pressing Send again.",
  expired: "Hyperclay Desktop did not pick this up within 7 days. Open Hyperclay Desktop and press Send again.",
  folder_downloads: "This folder has a downloaded HTML file not confirmed as yours. Confirm it in Hyperclay Desktop or move it on your computer.",
  folder_off: "Send from hyperclay.com is off for this folder. Switch it on in Hyperclay Desktop Settings, Folders on your computer.",
  file_changed: "This HTML file changed after you pressed Send. Press Send again.",
  gesture_needed: "Press Confirm to continue with your passkey.",
  invalid_request: "Something went wrong on this page. Reload it and press Send again.",
  io_error: "Hyperclay Desktop could not read this HTML file or its own records on your computer. Check Hyperclay Desktop and press Send again.",
  host_gone: "Connection lost. Check your internet connection or Hyperclay Desktop, then press Send again.",
  not_bound: "This HTML file is no longer linked to an agent session. Ask your agent on your computer to link it again.",
  not_live: "The linked agent session ended and cannot be resumed. Start a new session on your computer.",
  not_owner: "Only the account that owns this HTML file can send from it. Sign in to that account to send.",
  not_linked: "This HTML file is not linked to an agent session in Hyperclay Desktop.",
  passkey_cancelled: "Passkey not confirmed, so nothing was sent. Press Send again when ready.",
  passkey_mismatch: "Hyperclay Desktop could not match your passkey confirmation to this send, so nothing was delivered. Press Send again. If this keeps happening, check your account's passkeys.",
  passkey_required: "Add a passkey to your Hyperclay account to send from here.",
  passkey_unavailable: "This browser could not use a passkey here. Reload the page and press Send again.",
  rate_limited: "Too many sends in a row. Wait a moment and press Send again.",
  reload_needed: "Reload this page to use a passkey, then press Send again.",
  refused: "Hyperclay Desktop could not deliver this to your agent session.",
  relay_failed: "Your agent session did not take the message. Check the session on your computer, then press Send again.",
  request_reused: "Something went wrong on this page. Reload it and press Send again.",
  resume_failed: "Hyperclay Desktop could not reopen the agent session. Reopen it on your computer, then press Send again.",
  sessions_disabled: "Agent sessions are off in Hyperclay Desktop. Turn on Let HTML files send to agent sessions in AI Editing on your computer.",
  shared_folder: "Hyperclay Desktop treats this as a shared folder. Turn off asking before new code runs in Settings, Folders on your computer.",
  status_unavailable: "Lost track of delivery status. Your send may still arrive, so check your agent session.",
  verify_failed: "Could not confirm your passkey. Press Send again.",
};

export class AgentError extends Error {
  constructor(code, message, details = {}) {
    super(message || COPY.refused);
    this.name = "AgentError";
    this.code = code || "delivery_failed";
    Object.assign(this, details);
  }
}

// Flush pending edits to disk before notifying the live agent session so the
// agent never reads stale pre-edit bytes when collecting answers.
async function flushForAgent() {
  try {
    const { flushSave } = await import("./flush-save.js");
    await flushSave({ timeoutMs: SAVE_FLUSH_TIMEOUT_MS, allowUndefined: true, errorPrefix: "Could not save this HTML file" });
  } catch (err) {
    throw new AgentError("not_saved", err?.message || "Could not save this HTML file before sending.");
  }
}

// One id per press, kept across the passkey step and a retried post, so the host can
// tell a retry from a second Send. getRandomValues works outside secure contexts too.
function newRequestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function fromBase64url(text) {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer;
}

function toBase64url(buffer) {
  const binary = Array.from(new Uint8Array(buffer), (b) => String.fromCharCode(b)).join("");
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function requestOptions(json) {
  if (typeof PublicKeyCredential === "undefined" || typeof navigator.credentials?.get !== "function") return null;
  if (!json || typeof json.challenge !== "string") return null;
  try {
    if (typeof PublicKeyCredential.parseRequestOptionsFromJSON === "function") {
      return PublicKeyCredential.parseRequestOptionsFromJSON(json);
    }
    return {
      ...json,
      challenge: fromBase64url(json.challenge),
      allowCredentials: (json.allowCredentials || []).map((entry) => ({ ...entry, id: fromBase64url(entry.id) })),
    };
  } catch {
    return null;
  }
}

function credentialJSON(credential) {
  if (typeof credential.toJSON === "function") return credential.toJSON();
  const { response } = credential;
  return {
    id: credential.id,
    rawId: toBase64url(credential.rawId),
    type: credential.type,
    ...(credential.authenticatorAttachment ? { authenticatorAttachment: credential.authenticatorAttachment } : {}),
    response: {
      clientDataJSON: toBase64url(response.clientDataJSON),
      authenticatorData: toBase64url(response.authenticatorData),
      signature: toBase64url(response.signature),
      ...(response.userHandle ? { userHandle: toBase64url(response.userHandle) } : {}),
    },
    clientExtensionResults: credential.getClientExtensionResults?.() ?? {},
  };
}

// A frame loaded before this file was offered keeps the grant it was loaded with: the
// workspace reloads a frame when a permission is taken away, never when one is added,
// and the browser then refuses the prompt at once. Safari and Firefox have no API to ask.
function passkeysRefused() {
  const policy = document.permissionsPolicy ?? document.featurePolicy;
  return policy?.allowsFeature?.("publickey-credentials-get") === false;
}

function sameOrigin(value) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value, location.href);
    return url.origin === location.origin ? url.href : null;
  } catch {
    return null;
  }
}

function sleep(ms, signal) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { signal?.removeEventListener("abort", stop); resolve(); }, ms);
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    signal?.addEventListener("abort", stop, { once: true });
  });
}

function shown(signal) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  if (!document.hidden) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const seen = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", seen);
      signal?.removeEventListener("abort", stop);
      resolve();
    };
    const stop = () => { document.removeEventListener("visibilitychange", seen); reject(signal.reason); };
    document.addEventListener("visibilitychange", seen);
    signal?.addEventListener("abort", stop, { once: true });
  });
}

export function pageAgent(action) {
  const post = action?.post;
  const label = typeof action?.label === "string" && action.label ? action.label : "Agent";

  const tell = (send, update) => {
    if (!send.onStatus) return;
    try {
      send.onStatus(Object.freeze(update));
    } catch (err) {
      console.error("clay agent: onStatus threw", err);
    }
  };

  const aborted = (send) => new AgentError("aborted", COPY.aborted, send.receipt ? { receipt: send.receipt } : {});

  const refusal = (res, reply, send) => {
    const code = reply?.code || "delivery_failed";
    const details = {};
    const setupHref = typeof reply?.setupHref === "string" && /^https?:/.test(reply.setupHref) ? reply.setupHref : null;
    if (setupHref) details.setupHref = setupHref;
    const retryAfter = Number(res?.headers?.get?.("Retry-After"));
    if (retryAfter > 0) details.retryAfter = retryAfter;
    const receipt = typeof reply?.receipt === "string" ? reply.receipt : send.receipt;
    if (receipt) details.receipt = receipt;
    const fallback = reply?.status === "refused" ? COPY.refused : COPY.delivery_failed;
    return new AgentError(code, reply?.message || COPY[code] || fallback, details);
  };

  const delivered = (reply) => Object.freeze({
    ok: true,
    via: typeof reply.via === "string" ? reply.via : "message",
    target: typeof reply.target === "string" && reply.target ? reply.target : label,
    busy: Boolean(reply.busy),
  });

  const postSend = async (send, verify) => {
    const headers = { "Content-Type": "application/json", "Document-URL": location.href };
    if (send.etag) headers["If-Match"] = send.etag;
    const body = { v: 1, mode: "notify", action: send.kind, requestId: send.requestId, ...(verify ? { verify } : {}) };
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(post, { method: "POST", credentials: "same-origin", headers, body: JSON.stringify(body) });
        return { res, reply: await res.json().catch(() => null) };
      } catch {
        // Only the post carrying a passkey answer is worth a second try: the host answers a
        // retry of an accepted Send with its receipt, and the press it carries is spent.
        if (!verify || attempt > 0) throw new AgentError("host_gone", COPY.host_gone);
        await sleep(RETRY_POST_MS);
      }
    }
  };

  const watch = async (send, accepted) => {
    send.receipt = typeof accepted.receipt === "string" ? accepted.receipt : null;
    if (send.signal?.aborted) throw aborted(send);
    const href = sameOrigin(accepted.statusHref);
    if (!href) throw new AgentError("status_unavailable", COPY.status_unavailable, send.receipt ? { receipt: send.receipt } : {});
    const started = Date.now();
    let reason;
    const waiting = (view) => {
      const next = typeof view.reason === "string" ? view.reason : null;
      if (next === reason) return;
      reason = next;
      tell(send, { status: "waiting", reason, expiresAt: typeof view.expiresAt === "string" ? view.expiresAt : null });
    };
    waiting(accepted);
    for (;;) {
      try {
        await sleep(Date.now() - started < POLL_FAST_FOR_MS ? POLL_FAST_MS : POLL_SLOW_MS, send.signal);
        await shown(send.signal);
      } catch {
        throw aborted(send);
      }
      let res;
      let view;
      try {
        res = await fetch(href, { credentials: "same-origin", cache: "no-store" });
        view = await res.json().catch(() => null);
      } catch {
        continue;
      }
      if (send.signal?.aborted) throw aborted(send);
      if (res.status === 404) throw new AgentError("status_unavailable", COPY.status_unavailable, { receipt: send.receipt });
      if (!view || typeof view !== "object") continue;
      if (view.status === "delivered") return delivered({ via: "remote" });
      if (view.status === "refused") {
        const code = typeof view.code === "string" && view.code ? view.code : "refused";
        throw new AgentError(code, COPY[code] || COPY.refused, { receipt: send.receipt });
      }
      if (view.status === "waiting") waiting(view);
    }
  };

  const settle = async (send, { res, reply }) => {
    if (reply?.ok) return reply.status === "waiting" ? watch(send, reply) : delivered(reply);
    if (reply?.code === "verify") {
      if (send.verified) throw refusal(res, { code: "verify_failed" }, send);
      return confirm(send, reply.verify);
    }
    throw refusal(res, reply, send);
  };

  const answer = async (send, id, pending, started, fresh) => {
    let credential;
    try {
      credential = await pending;
    } catch (err) {
      if (send.signal?.aborted) throw aborted(send);
      if (err?.name === "AbortError") throw new AgentError("passkey_cancelled", COPY.passkey_cancelled);
      if (err?.name === "NotAllowedError" && Date.now() - started >= NO_PROMPT_MS) {
        throw new AgentError("passkey_cancelled", COPY.passkey_cancelled);
      }
      if (err?.name === "NotAllowedError" && fresh) {
        throw new AgentError("gesture_needed", COPY.gesture_needed, { resume: () => ask(send, id, false) });
      }
      throw new AgentError("passkey_unavailable", COPY.passkey_unavailable);
    }
    if (!credential) throw new AgentError("passkey_cancelled", COPY.passkey_cancelled);
    send.verified = true;
    return settle(send, await postSend(send, { id, credential: credentialJSON(credential) }));
  };

  // The prompt starts before anything is awaited, so a call made from a click handler
  // still carries that press when a browser asks for one.
  const ask = (send, id, fresh) => {
    const started = Date.now();
    let pending;
    try {
      pending = navigator.credentials.get({ publicKey: send.options, ...(send.signal ? { signal: send.signal } : {}) });
    } catch (err) {
      pending = Promise.reject(err);
    }
    return answer(send, id, pending, started, fresh);
  };

  const confirm = async (send, verify) => {
    send.options = requestOptions(verify?.publicKey);
    if (!send.options || typeof verify?.id !== "string") {
      throw new AgentError("passkey_unavailable", COPY.passkey_unavailable);
    }
    if (passkeysRefused()) throw new AgentError("reload_needed", COPY.reload_needed);
    if (send.signal?.aborted) throw aborted(send);
    tell(send, { status: "verifying" });
    return ask(send, verify.id, true);
  };

  const notify = async (opts = {}) => {
    const kind = opts && typeof opts.action === "string" ? opts.action : "answers";
    if (!ALLOWED_ACTIONS.has(kind)) {
      throw new TypeError(`clay agent: unsupported action "${kind}"`);
    }
    const send = {
      kind,
      requestId: newRequestId(),
      onStatus: typeof opts?.onStatus === "function" ? opts.onStatus : null,
      signal: opts?.signal ?? null,
      receipt: null,
      verified: false,
    };
    if (send.signal?.aborted) throw aborted(send);
    await flushForAgent();
    if (send.signal?.aborted) throw aborted(send);
    send.etag = lastSeenEtag();
    return settle(send, await postSend(send));
  };

  return Object.freeze({
    available: true,
    bound: true,
    label,
    notify,
  });
}
