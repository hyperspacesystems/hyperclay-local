import { hostMeta } from "./host-meta.js";

// The plugins the host offers an edit session beyond the page's own list: when it lists an
// ai-edit helper, the comment-to-edit tool and the wire it talks over. A page that excludes
// ai-edit or the wire keeps its choice.
export async function offeredPlugins(params) {
  const excluded = (params.get("exclude") || "").split(",").map((name) => name.trim());
  if (excluded.includes("ai-edit") || excluded.includes("wire")) return [];
  const meta = await hostMeta();
  const helpers = meta.document?.helpers;
  const listed = meta.extensions.includes("wire") && Array.isArray(helpers) &&
    helpers.some((helper) => helper?.name === "ai-edit" && (helper.state === "ready" || helper.state === "unavailable"));
  return listed ? ["wire", "ai-edit"] : [];
}

// What the loader runs once the host answered and boot's own late plugins are in. The offer
// joins a live switch's edit plan, so a later entry loads it and an exit adopts and ends it,
// and editPlugins names it for the menu. While this tab is still editing (live), the names
// join clay.plugins too, and the paths it returns are the ones the loader loads now.
export async function offer(params) {
  const names = await offeredPlugins(params);
  return (editing, live) => {
    const clay = window.clay;
    // The loader's own paths, named here so this chunk does not pull in the loader's tables.
    const path = (name) => `plugins/${name}.js`;
    if (editing) for (const name of names) if (![...editing.plugins, ...editing.late].includes(path(name))) editing.late.push(path(name));
    const add = (list) => Object.freeze([...(list ?? []), ...names.filter((name) => !list?.includes(name))]);
    if (names.length) clay.editPlugins = add(clay.editPlugins);
    if (!live || !names.length) return [];
    clay.plugins = add(clay.plugins);
    return names.filter((name) => !(name === "wire" ? clay.wire : clay.aiEdit)).map(path);
  };
}
