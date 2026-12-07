import { hostActions, hostSupports } from "./host-meta.js";

const HOST_FEATURES = new Set(["wire", "ai-edit", "data", "live-room", "open"]);
const APP_POWERS = new Set(["app", "ai", "notifications", "clipboard", "shortcuts", "menu-bar", "always-on-top", "files", "full-access"]);
const warned = new Set();

export async function use(name) {
  if (typeof name !== "string") return null;
  if (APP_POWERS.has(name)) {
    try {
      const bridge = await import("./app-bridge.js");
      if (name === "full-access" && !bridge.inAppWindow()) return (await tabCommands()) ?? null;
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
  }
  return null;
}

// tabCommands is full access in a browser tab: running commands only, when the
// host offers them for this page and the person did not say never.
async function tabCommands() {
  const action = (await hostActions()).commands;
  if (!action?.post) return null;
  const commands = (await import("./page-commands.js")).pageCommands(action.post);
  try {
    await commands.use();
  } catch {
    return null;
  }
  return Object.freeze({ run: commands.run, running: commands.running });
}
