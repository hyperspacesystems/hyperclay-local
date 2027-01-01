import { call, inAppWindow } from "../core/app-bridge.js";
import { failure } from "./shared.js";

const BUSY_MS = 1000;
// The codes pages have words for. Any other one tells a page only that no answer came.
const CODES = {
  never: "not_granted",
  dismissed: "not_granted",
  revoked: "not_granted",
  permission_denied: "not_granted",
  no_engine: "session_expired",
  rate_limited: "rate_limited",
  too_large: "prompt_too_large",
  bad_json: "invalid_json",
  stopped: "cancelled",
};

async function ask(prompt, options) {
  const { system, json = false, onText, signal } = options ?? {};
  if (typeof prompt !== "string") throw failure("invalid_argument", "Claude can only be asked with text here");
  let text = "";
  const args = { prompt, json, ...(typeof system === "string" && { system }) };
  const onEvent = onText && ((name, piece) => { if (name === "text") onText({ text: (text += piece) }); });
  for (;;) {
    try {
      return await call("ai", "ask", args, { signal, onEvent });
    } catch (error) {
      if (error.code !== "busy") throw failure(CODES[error.code] ?? "unavailable", error.message);
    }
    // Hyperclay Desktop answers one question of an app at a time, and pages send a few at once.
    await new Promise((resolve) => setTimeout(resolve, BUSY_MS));
  }
}

/** `claude.use("sample")`: the person's own Claude, in an app window of Hyperclay Desktop. null where nobody can answer. */
export async function sampleHere() {
  if (!inAppWindow() || !(await call("ai", "available").catch(() => null))?.ready) return null;
  const sample = async (prompt, options) => ({ text: (await ask(prompt, options)).text });
  sample.json = async (prompt, options) => (await ask(prompt, { ...options, json: true })).value;
  return sample;
}

/** `window.claude.complete`, the older way to ask. */
export const complete = async (prompt) => (await ask(prompt)).text;
