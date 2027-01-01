import { bevelBox, bevelText } from "../ui/bevel-controls.js";
import modal, { SURFACE_THEME } from "../ui/modal.js";
import { resolveTheme } from "../ui/theme.js";

/** Asks which of two downloads the person wants: "first", "second", or null when they close the window. */
export function askHowToDownload({ title, text, stays, first, second }) {
  const theme = resolveTheme();
  const box = bevelBox("div", ["display:flex", "flex-direction:column", "gap:10px"], { theme, parts: ["dialog.content"] });
  for (const line of [text, stays]) if (line) box.append(bevelText("p", ["display:block", "margin:0"], line, { theme }));
  return new Promise((done) => {
    let answer = null;
    modal.title = title;
    modal.html = box;
    modal.width = "480px";
    modal[SURFACE_THEME] = theme;
    modal.closeHtml = "x";
    modal.yes = first;
    modal.no = second;
    modal.onYes(() => done("first"));
    modal.onNo(() => done(answer));
    modal.open();
    // The modal closes the same way for its second button, its corner and Escape, so the button says which one it was.
    const button = [...document.querySelectorAll("[data-clay-modal] button")].find((each) => each.textContent.trim() === second);
    button?.addEventListener("click", () => { answer = "second"; });
  });
}
