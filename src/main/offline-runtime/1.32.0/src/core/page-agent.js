// Native live-session notification handle for clay.use("agent").
// Advertised only when HTML Clay holds a verified session binding for this
// HTML file. Exposes no session list, UUID, or path; the host resolves the
// target strictly from the page token and its own binding store.

const ALLOWED_ACTIONS = new Set(["answers", "review", "feedback", "done", "send"]);
const SAVE_FLUSH_TIMEOUT_MS = 10000;

export class AgentError extends Error {
  constructor(code, message) {
    super(message || "HTML Clay could not message the agent session.");
    this.name = "AgentError";
    this.code = code || "delivery_failed";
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

export function pageAgent(action) {
  const post = action?.post;
  const label = typeof action?.label === "string" && action.label ? action.label : "Agent";

  const notify = async (opts = {}) => {
    const kind = opts && typeof opts.action === "string" ? opts.action : "answers";
    if (!ALLOWED_ACTIONS.has(kind)) {
      throw new TypeError(`clay agent: unsupported action "${kind}"`);
    }
    await flushForAgent();
    let reply = null;
    try {
      const res = await fetch(post, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "Document-URL": location.href },
        body: JSON.stringify({ mode: "notify", action: kind }),
      });
      reply = await res.json().catch(() => null);
    } catch {
      throw new AgentError("host_gone", "HTML Clay is not running.");
    }
    if (!reply?.ok) {
      throw new AgentError(reply?.code || "delivery_failed", reply?.message);
    }
    return Object.freeze({
      ok: true,
      via: typeof reply.via === "string" ? reply.via : "message",
      target: typeof reply.target === "string" && reply.target ? reply.target : label,
      busy: Boolean(reply.busy),
    });
  };

  return Object.freeze({
    available: true,
    bound: true,
    label,
    notify,
  });
}
