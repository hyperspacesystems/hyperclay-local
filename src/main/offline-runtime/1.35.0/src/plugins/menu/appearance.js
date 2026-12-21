// Appearance: Light, Dark or System, for a page whose head offers both colour schemes with
// <meta name="color-scheme" content="light dark">. Its stylesheets colour themselves with
// light-dark(), which follows the root's color-scheme. Light and Dark are data-theme on the
// page root, saved with the file like the look, so the file opens in that scheme; System is
// no attribute, and the page follows the computer. A page without the tag keeps the one
// look it was made with.
const CHOICES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

// The scheme a data-theme value asks for. A page may say the same in its own stylesheet, so
// it opens in that scheme before any script runs; this copy stays in the tab.
const SCHEME = ':root[data-theme="light"] { color-scheme: light; } :root[data-theme="dark"] { color-scheme: dark; }';

export function offersAppearance(doc = document) {
  const content = doc.querySelector('meta[name="color-scheme"]')?.getAttribute("content") ?? "";
  return /\blight\b/.test(content) && /\bdark\b/.test(content);
}

export function appearance(doc = document) {
  const value = doc.documentElement.getAttribute("data-theme");
  return value === "light" || value === "dark" ? value : "system";
}

// `write(change)` makes the change the way this menu saves the page: an undo entry and a
// save for an editor, a draft save for a visitor.
export function attachAppearance({ addItem, removeItem, write }) {
  let rule = null;

  function draw() {
    if (!offersAppearance()) {
      removeItem("clay.appearance");
      return;
    }
    if (!rule?.isConnected) {
      rule = document.createElement("style");
      rule.setAttribute("clay", "editor-ui");
      rule.textContent = SCHEME;
      document.head.append(rule);
    }
    addItem({ id: "clay.appearance", label: "Appearance", choice: { value: appearance(), options: CHOICES, choose } });
  }

  function choose(value) {
    if (!CHOICES.some((choice) => choice.value === value) || value === appearance()) return;
    write(() => {
      if (value === "system") document.documentElement.removeAttribute("data-theme");
      else document.documentElement.setAttribute("data-theme", value);
    });
    draw();
  }

  // A peer's choice, a merge, an undo or a visitor's restored draft can move the attribute.
  document.addEventListener("clay:sync-applied", draw);
  document.addEventListener("clay:undo-change", draw);
  document.addEventListener("clay:drafts-restored", draw);
  draw();
}
