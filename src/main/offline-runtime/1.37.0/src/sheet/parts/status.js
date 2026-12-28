import { bevelText } from "../../ui/bevel-controls.js";
import { FONT_MONO, TOKENS } from "../../ui/bevel.js";
import { sheetParts } from "./kit.js";

export function buildStatus({ theme }) {
  let layout = null;
  const statusText = bevelText("div", [
    "display:inline-flex",
    "align-items:center",
    `font:500 11.5px/1 ${FONT_MONO}`,
    "font-variant-numeric:tabular-nums",
    `color:${TOKENS["ink-2"]}`,
  ], "", { theme, role: "mutedText" });
  statusText.setAttribute("data-sheet-status", "");
  // A phone shows the short form the interface gives (the sum alone), so the tab names keep their room.
  let statusFull = "";
  let statusShort = "";

  function paintStatus() {
    const shown = layout === "phone" ? statusShort : statusFull;
    if (statusText.textContent !== shown) statusText.textContent = shown;
    if (shown !== statusFull) statusText.setAttribute("title", statusFull);
    else statusText.removeAttribute("title");
  }

  function setStatus(text, short = text) {
    statusFull = text;
    statusShort = short;
    paintStatus();
  }

  return {
    el: statusText,
    set: setStatus,
    setLayout(next) {
      layout = next;
      paintStatus();
    },
  };
}

sheetParts.set("status", buildStatus);
