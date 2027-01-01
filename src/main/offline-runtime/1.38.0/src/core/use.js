import { hostActions, hostMeta, hostMetaOutcome, hostSupports } from "./host-meta.js";

const HOST_FEATURES = new Set(["wire", "ai-edit", "data", "live-room", "open", "agent"]);
const APP_POWERS = new Set(["app", "ai", "notifications", "clipboard", "shortcuts", "menu-bar", "always-on-top", "files", "full-access"]);
const warned = new Set();

export async function use(name) {
  if (typeof name !== "string") return null;
  if (name.startsWith("service:")) {
    return (await serviceFeature(name.slice("service:".length))) ?? null;
  }
  if (APP_POWERS.has(name)) {
    try {
      const bridge = await import("./app-bridge.js");
      if (name === "full-access" && !bridge.inAppWindow()) return (await tabCommands(bridge)) ?? null;
      return (await bridge.appFeature(name)) ?? null;
    } catch {
      return null;
    }
  }
  if (!HOST_FEATURES.has(name)) {
    if (!warned.has(name)) {
      warned.add(name);
      console.warn(`clay.use: no feature named "${name}"`);
    }
    return null;
  }
  try {
    return (await feature(name)) ?? null;
  } catch {
    return null;
  }
}

async function feature(name) {
  const clay = window.clay || {};
  switch (name) {
    case "wire":
      if (!(await hostSupports("wire"))) return null;
      return clay.wire ?? (await import("../plugins/wire.js")).wire;
    case "ai-edit":
      return clay.aiEdit ?? null;
    case "data": {
      if (!(await hostSupports("data-read"))) return null;
      const data = { read: clay.readData };
      if (await hostSupports("data-write")) data.write = clay.writeData;
      return Object.freeze(data);
    }
    case "live-room":
      if (!(await hostSupports("ordered-room"))) return null;
      return clay.liveRoom ?? (await import("../live-room/client.js")).liveRoom;
    case "open": {
      const action = (await hostActions()).open;
      if (!action?.post) return null;
      return (await import("./page-open.js")).pageOpen(action.post);
    }
    case "agent": {
      let action = (await hostActions()).agent;
      if (!action?.post && hostMetaOutcome(await hostMeta()) === "ok") {
        await hostMeta({ fresh: true });
        action = (await hostActions()).agent;
      }
      if (!action?.post) return null;
      return (await import("./page-agent.js")).pageAgent(action);
    }
  }
  return null;
}

// serviceFeature is one installed headless service: over the launcher bridge in
// an app window, over the page action in a browser tab, null everywhere else.
async function serviceFeature(slug) {
  if (!/^[a-z][a-z0-9-]{1,30}[a-z0-9]$/.test(slug)) return null;
  try {
    const bridge = await import("./app-bridge.js");
    if (bridge.inAppWindow()) return (await bridge.appServiceFeature(slug)) ?? null;
    const action = (await hostActions()).services;
    if (!action?.post) return null;
    return (await import("./page-services.js")).pageService(action.post, slug, bridge.noteRefused);
  } catch {
    return null;
  }
}

// tabCommands is full access in a browser tab, when the host offers it for this
// page and the person did not say never. On a Hyperclay Desktop that gives a tab
// commands only, each file method rejects with "unavailable".
async function tabCommands(bridge) {
  const action = (await hostActions()).commands;
  if (!action?.post) return null;
  const commands = (await import("./page-commands.js")).pageCommands(action.post);
  let has;
  try {
    has = await commands.use();
  } catch (error) {
    bridge.noteRefused("full-access", error);
    return null;
  }
  const files = has?.files === true ? commands.files : bridge.fileCalls(async () => {
    throw new bridge.AppError("unavailable", "This HTML Clay gives browser tabs commands only. Update HTML Clay to use files from a tab.");
  });
  return Object.freeze({ run: commands.run, running: commands.running, ...files });
}
