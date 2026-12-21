// The phone bar: under a finger, while a block is typed in or a unit is selected, a
// row of buttons across the bottom of the view, on top of the keyboard. A phone leaves
// no margin for the grip beside the block being typed in, so the bar holds what the
// grip's menu holds for the current unit: Move up, Move down, Duplicate and Delete.
// A phone has no Cmd+Z, so the bar's first button is Undo. Done stops typing.
import { TOKENS } from "../../ui/bevel.js";
import { bevelButton, bevelSurface, protectIcon } from "../../ui/bevel-controls.js";

// Phosphor's arrow-counter-clockwise, arrow-up, arrow-down, copy and trash.
const icon = (path) => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;
const ICONS = {
  undo: icon("M224,128a96,96,0,0,1-94.71,96H128A95.38,95.38,0,0,1,62.1,197.8a8,8,0,0,1,11-11.63A80,80,0,1,0,71.43,71.39a3.07,3.07,0,0,1-.26.25L44.59,96H72a8,8,0,0,1,0,16H24a8,8,0,0,1-8-8V56a8,8,0,0,1,16,0V85.8L60.25,60A96,96,0,0,1,224,128Z"),
  up: icon("M205.66,117.66a8,8,0,0,1-11.32,0L136,59.31V216a8,8,0,0,1-16,0V59.31L61.66,117.66a8,8,0,0,1-11.32-11.32l72-72a8,8,0,0,1,11.32,0l72,72A8,8,0,0,1,205.66,117.66Z"),
  down: icon("M205.66,149.66l-72,72a8,8,0,0,1-11.32,0l-72-72a8,8,0,0,1,11.32-11.32L120,196.69V40a8,8,0,0,1,16,0V196.69l58.34-58.35a8,8,0,0,1,11.32,11.32Z"),
  duplicate: icon("M216,32H88a8,8,0,0,0-8,8V80H40a8,8,0,0,0-8,8V216a8,8,0,0,0,8,8H168a8,8,0,0,0,8-8V176h40a8,8,0,0,0,8-8V40A8,8,0,0,0,216,32ZM160,208H48V96H160Zm48-48H176V88a8,8,0,0,0-8-8H96V48H208Z"),
  remove: icon("M216,48H176V40a24,24,0,0,0-24-24H104A24,24,0,0,0,80,40v8H40a8,8,0,0,0,0,16h8V208a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V64h8a8,8,0,0,0,0-16ZM96,40a8,8,0,0,1,8-8h48a8,8,0,0,1,8,8v8H96Zm96,168H64V64H192ZM112,104v64a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm48,0v64a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Z"),
};

// The bar, drawn in the overlay's bar slot. `actions` runs what its buttons ask:
// undo(), move(back), duplicate(), remove() and done().
export function createPhoneBar(overlay, actions) {
  const { theme } = overlay;
  const surface = bevelSurface("div", [
    "display:flex", "align-items:center", "gap:2px", "padding:0 4px",
    "border-width:1px 0 0", "border-radius:0", "box-shadow:none",
  ], { theme });
  surface.setAttribute("role", "toolbar");
  surface.setAttribute("aria-label", "Block actions");
  const tap = (name, label, onClick, extra = []) => {
    const button = bevelButton("", {
      variant: "quiet",
      theme,
      onClick,
      extra: ["inline-size:44px", "block-size:44px", "min-block-size:44px", "padding:0", "display:inline-grid", "place-items:center", ...extra],
      labelExtra: ["display:inline-grid", "width:20px", "height:20px", "pointer-events:none"],
    });
    button.firstChild.innerHTML = ICONS[name];
    protectIcon(button.firstChild.firstElementChild, 20);
    button.setAttribute("aria-label", label);
    return button;
  };
  const undo = tap("undo", "Undo", () => actions.undo());
  const up = tap("up", "Move up", () => actions.move(true), ["margin-left:8px"]);
  const down = tap("down", "Move down", () => actions.move(false));
  const duplicate = tap("duplicate", "Duplicate", () => actions.duplicate());
  const remove = tap("remove", "Delete", () => actions.remove(), ["margin-left:8px", `color:${TOKENS.ox}`]);
  const done = bevelButton("Done", { theme, onClick: () => actions.done(), extra: ["margin-left:auto", "block-size:44px", "min-block-size:44px"] });
  surface.append(undo, up, down, duplicate, remove, done);
  overlay.bar.append(surface);
  undo.setDisabled(true);

  return {
    // The bar for `state`, or hidden for null. `state.anchor` is the block or unit it
    // serves, `state.unit` the unit its buttons act on (null in a cell), and
    // `state.back` and `state.on` whether that unit can move up and down.
    show(state) {
      if (state) {
        up.setDisabled(!state.back);
        down.setDisabled(!state.on);
        duplicate.setDisabled(!state.unit);
        remove.setDisabled(!state.unit);
      }
      overlay.show("bar", state?.anchor ?? null);
    },
    // Undo is on while the page's history has a step to take back.
    history(canUndo) {
      undo.setDisabled(!canUndo);
    },
  };
}
