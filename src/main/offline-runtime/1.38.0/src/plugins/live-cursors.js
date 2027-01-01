/**
 * live-cursors.js — everybody else's mouse, on the page.
 *
 * This file only waits: the code that sends and draws is fetched when somebody else is on the
 * page, and never on a host that does not pass a mouse on.
 */
import { hostSupports } from "../core/host-meta.js";
import { onStream } from "../live/stream-bridge.js";
import { presence } from "../sync/presence-store.js";

let started = null;
const start = () => (started ??= import("../sync/cursors.js").then((module) => module.cursors, () => (started = null)));

hostSupports("presence-pointers").then((supported) => {
  if (supported !== true) return;
  presence.subscribe((snapshot) => {
    if (started || snapshot.people.some((person) => !person.you)) start().then((cursors) => cursors?.roster(snapshot));
  });
  onStream({
    event: (type, data) => {
      if (type === "pointers") started?.then((cursors) => cursors?.hear(data));
    },
    close: () => started?.then((cursors) => cursors?.clear()),
  });
}, () => {});
