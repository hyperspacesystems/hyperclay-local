/**
 * public-lane.js — the shared client for Hyperclay's public visitor lanes (`/_/public-comments`,
 * `/_/subscribe`, `/_/collect`). Not a plugin a page names: the comments, newsletter and analytics
 * plugins import it.
 *
 *   const result = await request("public-comments?thread=main");           // GET, no token
 *   const sent = await request("public-comments", "POST", { body, name });  // token + signals
 *
 * Every write carries a one-use token from `GET /_/form-token`, fetched only when first needed and
 * refetched after 90 minutes (the host accepts two hours), plus `formSignals`: how many trusted
 * clicks, keys, pointers, touches, inputs and changes the visitor made, and `navigator.webdriver`.
 * Every JSON answer from the host carries the next token, so a page that keeps talking fetches
 * `/_/form-token` once. A refusal with `code: "form-token"` (the host restarted, or the token was
 * spent) is retried once with the fresh token, and the visitor never knows.
 *
 * `request` never rejects. It answers `{ ok: true, status, ...data }`, or `{ ok: false, status,
 * code, error }`, with `unsupported: true` when the host has no such lane (Hyperclay Desktop and Hyperclay
 * Local answer an HTML page or a plain 404), and `offline: true` when the network failed.
 */

import { hostMeta } from "../core/host-meta.js";

const TOKEN_PATH = "/_/form-token";
// The host accepts a token for two hours; refetch well before that.
const TOKEN_MAX_AGE_MS = 90 * 60 * 1000;
const TRUSTED_EVENTS = ["click", "keydown", "pointerdown", "touchstart", "input", "change"];
const trusted = Object.fromEntries(TRUSTED_EVENTS.map((type) => [type, 0]));

if (typeof document !== "undefined") {
  for (const type of TRUSTED_EVENTS) {
    document.addEventListener(type, (event) => {
      if (event.isTrusted) trusted[type]++;
    }, { capture: true, passive: true });
  }
}

export function collectFormSignals() {
  const webdriver = typeof navigator !== "undefined" && navigator.webdriver === true;
  return { webdriver, trusted: { ...trusted } };
}

export function createPublicLane({
  fetch: fetchImpl = (...args) => globalThis.fetch(...args),
  now = () => Date.now(),
  documentUrl = () => globalThis.location?.href ?? "",
} = {}) {
  let token = null;
  let tokenAt = 0;
  let tokenRequest = null;

  const keep = (value) => {
    if (typeof value === "string" && value) {
      token = value;
      tokenAt = now();
    }
  };

  const fetchFreshToken = () => Promise.resolve()
    .then(() => fetchImpl(TOKEN_PATH, { credentials: "omit", cache: "no-store" }))
    .then((res) => (res.ok ? res.json() : null))
    .then((body) => (typeof body?.token === "string" && body.token ? body.token : null))
    .catch(() => null);

  function warm() {
    if (token && now() - tokenAt <= TOKEN_MAX_AGE_MS) return Promise.resolve();
    if (!tokenRequest) {
      const pending = fetchFreshToken().then((value) => {
        if (tokenRequest === pending) {
          keep(value);
          tokenRequest = null;
        }
        return value;
      });
      tokenRequest = pending;
    }
    return tokenRequest.then(() => {});
  }

  async function takeToken() {
    if (token && now() - tokenAt <= TOKEN_MAX_AGE_MS) {
      const taken = token;
      token = null;
      return taken;
    }
    if (tokenRequest) {
      const pending = tokenRequest;
      tokenRequest = null;
      return pending;
    }
    return fetchFreshToken();
  }

  async function send(action, method, body, credentials) {
    const signed = method !== "GET";
    const payload = signed
      ? { ...(body || {}), formToken: await takeToken(), formSignals: collectFormSignals() }
      : null;
    let res;
    try {
      res = await fetchImpl(`/_/${action}`, {
        method,
        credentials,
        cache: "no-store",
        headers: { "Content-Type": "application/json", "Document-URL": documentUrl() },
        body: payload ? JSON.stringify(payload) : undefined,
      });
    } catch {
      return { ok: false, offline: true, status: 0, code: "offline", error: null };
    }
    if (res.status === 204) return { ok: true, status: 204 };
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== "object") {
      const unsupported = res.ok || res.status === 404 || res.status === 405;
      return { ok: false, unsupported, status: res.status, code: unsupported ? "unsupported" : "unavailable", error: null };
    }
    keep(data.formToken);
    if (res.ok) return { status: res.status, ...data, ok: true };
    if (method === "GET" && res.status === 404 && !data.code) {
      return { ok: false, unsupported: true, status: res.status, code: "unsupported", error: data.error || data.msg || null };
    }
    return { ok: false, status: res.status, code: data.code || "unavailable", error: data.error || data.msg || null };
  }

  async function request(action, method = "GET", body = null, { credentials = "omit" } = {}) {
    const result = await send(action, method, body, credentials);
    if (method !== "GET" && result.code === "form-token") return send(action, method, body, credentials);
    return result;
  }

  return { request, warm };
}

// False when the host said that it keeps nothing from visitors, as on a company's own installation. Nobody has to ask it then.
export const takesVisitors = async () => (await hostMeta()).document?.visitors !== false;

const lane = createPublicLane();
export const request = lane.request;
export const warmFormToken = lane.warm;
