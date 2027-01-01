// The tab side of page commands (page scripts P2): clay.use("full-access") in a
// browser tab of a page Hyperclay Desktop serves. Calls are short POSTs; the output of
// every run of the page arrives on one event stream per tab, so a page with
// many commands never uses up the browser's connections. Hyperclay Desktop checks
// everything again: nothing here is a security boundary.

import { AppError, fileCalls, keepOutput, outputListener, runCallArgs } from "./app-bridge.js";

// SLOTS bound how many calls a tab has open at once. A run may wait minutes
// for the person's answer, and Hyperclay Desktop asks one question per page at a time,
// so runs go one by one, and so do file calls, which may wait for the same
// answer; the browser allows six connections per address, and the event stream
// and live sync hold two.
const SLOTS = { run: 1, file: 1, other: 2 };
// RECONNECT_WAITS are the pauses before each try to reopen the event stream.
// When every try fails, Hyperclay Desktop is gone and running runs end as host-gone.
const RECONNECT_WAITS = [250, 1000, 2000, 4000, 8000];
// HELLO_WAIT is how long a fresh stream may take to say hello.
const HELLO_WAIT = 10000;

const made = new Map();

// pageCommands is the tab's commands object for the host's commands action,
// one per address so every caller shares one event stream.
export function pageCommands(post) {
  let commands = made.get(post);
  if (!commands) {
    commands = makePageCommands(post);
    made.set(post, commands);
  }
  return commands;
}

function newRunId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hostGone(w) {
  return { exitCode: null, stdout: w.stdout, stderr: w.stderr, end: "host-gone" };
}

function makePageCommands(post) {
  const eventsURL = post.replace("/_/page-call/", "/_/page-events/");
  const headers = () => ({ "Content-Type": "application/json", "Document-URL": location.href });

  const slots = Object.fromEntries(Object.keys(SLOTS).map((kind) => [kind, { open: 0, waiting: [] }]));
  async function call(method, args = {}, kind = "other") {
    const slot = slots[kind];
    if (slot.open >= SLOTS[kind]) await new Promise((go) => slot.waiting.push(go));
    slot.open++;
    try {
      let res;
      try {
        res = await fetch(post, { method: "POST", credentials: "same-origin", headers: headers(), body: JSON.stringify({ method, args }) });
      } catch {
        throw new AppError("host_gone");
      }
      const reply = await res.json().catch(() => null);
      if (reply?.ok === true) return reply.value;
      throw new AppError(reply?.code || "io_error", reply?.message);
    } finally {
      slot.open--;
      slot.waiting.shift()?.();
    }
  }

  // watched holds the runs this tab waits on, by run id. A run is started once
  // Hyperclay Desktop answered its run call (or running() listed it); before that the
  // host does not know it, so a reconnect must not ask for its result.
  const watched = new Map();

  function watch(id) {
    let w = watched.get(id);
    if (!w) {
      w = { stdout: "", stderr: "", listeners: new Set(), started: false, missed: false };
      w.done = new Promise((resolve, reject) => {
        w.resolve = (value) => {
          watched.delete(id);
          resolve(value);
        };
        w.reject = (error) => {
          watched.delete(id);
          reject(error);
        };
      });
      watched.set(id, w);
    }
    return w;
  }

  // settle asks the host for a started run's full result and ends the run's
  // promise. A host that no longer knows the run (it restarted) ends it as
  // host-gone; a run still going keeps waiting for its exit line.
  function settle(id, w) {
    return call("result", { run: id }).then(
      (value) => w.resolve(value),
      (error) => {
        if (error?.code !== "running") w.resolve(hostGone(w));
      },
    );
  }

  function dispatch(e) {
    const w = watched.get(String(e.run));
    if (!w) return;
    if (e.type === "stdout" || e.type === "stderr") {
      const data = typeof e.data === "string" ? e.data : "";
      w[e.type] = keepOutput(w[e.type], data);
      for (const l of [...w.listeners]) {
        try {
          (e.type === "stdout" ? l.onStdout : l.onStderr)?.(data);
        } catch (error) {
          console.error(error);
        }
      }
    } else if (e.type === "exit") {
      // A command that never started is answered by its run call, not here.
      if (e.code) return;
      const fallback = { exitCode: e.exitCode ?? null, stdout: w.stdout, stderr: w.stderr, end: String(e.end || "stopped") };
      call("result", { run: String(e.run) }).then(w.resolve, (error) => {
        if (error?.code === "host_gone") w.resolve(fallback);
        else w.reject(error);
      });
    }
  }

  // listening resolves once the host said hello on a fresh stream. After any
  // drop, the first hello asks for the result of every started run, since
  // output and exits sent while the stream was closed are gone.
  let listening = null;
  let failures = 0;
  let dropped = false;

  function listen() {
    if (listening) return listening;
    listening = new Promise((ready, fail) => {
      let said = false;
      const stop = new AbortController();
      const late = setTimeout(() => {
        if (!said) stop.abort();
      }, HELLO_WAIT);
      (async () => {
        const res = await fetch(eventsURL, { credentials: "same-origin", headers: { "Document-URL": location.href }, signal: stop.signal });
        if (!res.ok || !res.body) throw new Error("refused");
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) return;
          buf += decoder.decode(value, { stream: true });
          let nl;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl);
            buf = buf.slice(nl + 1);
            let e;
            try {
              e = JSON.parse(line);
            } catch {
              continue;
            }
            if (e?.type === "hello") {
              said = true;
              clearTimeout(late);
              failures = 0;
              ready();
              if (dropped) {
                dropped = false;
                for (const [id, w] of [...watched]) {
                  if (w.started) settle(id, w);
                  else w.missed = true;
                }
              }
            } else if (e?.type === "lagged") {
              reader.cancel().catch(() => {});
              return;
            } else if (e && typeof e === "object") {
              dispatch(e);
            }
          }
        }
      })()
        .catch(() => {})
        .finally(() => {
          clearTimeout(late);
          listening = null;
          dropped = true;
          if (!said) {
            failures++;
            fail(new AppError("host_gone"));
          }
          reconnect();
        });
    });
    return listening;
  }

  // reconnect reopens the stream while this tab waits on runs. When Hyperclay Desktop
  // stays unreachable, every run ends as host-gone.
  function reconnect() {
    if (watched.size === 0) return;
    if (failures > RECONNECT_WAITS.length) {
      failures = 0;
      for (const w of [...watched.values()]) w.resolve(hostGone(w));
      return;
    }
    setTimeout(() => {
      if (watched.size > 0 && !listening) listen().catch(() => {});
    }, RECONNECT_WAITS[Math.min(failures, RECONNECT_WAITS.length - 1)]);
  }

  function onAbort(id, signal, done) {
    if (!signal) return;
    const abort = () => call("kill", { run: id }).catch(() => {});
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    done.finally(() => signal.removeEventListener("abort", abort)).catch(() => {});
  }

  // follow attaches a page's callbacks to a run and returns its result.
  function follow(id, o) {
    const w = watch(id);
    const listener = outputListener(o);
    w.listeners.add(listener);
    return w.done.finally(() => w.listeners.delete(listener));
  }

  return Object.freeze({
    use: () => call("use"),
    files: fileCalls((method, args) => call(method, args, "file")),
    run(command, args = [], o = {}) {
      let callArgs;
      try {
        callArgs = runCallArgs(command, args, o);
      } catch (error) {
        return Promise.reject(error);
      }
      if (o.signal?.aborted) return Promise.reject(new AppError("stopped"));
      const id = newRunId();
      const w = watch(id);
      const done = follow(id, o);
      listen()
        .then(() => call("run", { id, ...callArgs }, "run"))
        .then(
          () => {
            w.started = true;
            if (w.missed) settle(id, w);
            onAbort(id, o.signal, done);
          },
          (error) => {
            if (error?.code === "host_gone") w.resolve(hostGone(w));
            else w.reject(error);
          },
        );
      return done;
    },
    async running() {
      await listen();
      const list = await call("running");
      return (Array.isArray(list) ? list : []).map((r) => {
        const id = String(r.run);
        return Object.freeze({
          run: id,
          command: String(r.command ?? ""),
          started: String(r.started ?? ""),
          pid: Number(r.pid) || 0,
          stdout: String(r.stdout ?? ""),
          stderr: String(r.stderr ?? ""),
          stop: () => call("kill", { run: id }).then(() => undefined),
          wait(o = {}) {
            const w = watch(id);
            const done = follow(id, o);
            w.started = true;
            onAbort(id, o.signal, done);
            listen().then(() => settle(id, w), () => w.resolve(hostGone(w)));
            return done;
          },
        });
      });
    },
  });
}

// Tests only.
export function resetPageCommands() {
  made.clear();
}
