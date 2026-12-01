// native-key: Escape
// The sub-bar's figure context (docs/design/sub-bar-figure-context.md)
// under REAL GTK keys: the table's bar morphs into the host's sub-bar
// slot, a press on the slot is part of the figure (the hit-area rule,
// the one place the light DOM sits outside the component's shadow
// tree), and a real Escape from inside the bar ends the context and
// sends the bar home.
const host = document.querySelector("#the-doc");
await host.load(
  "# T\n\n::: table {#t}\ncolumns:\n  - {name: region, type: text}\n  - {name: b, type: number}\ndata:\n  - [one, 1]\n  - [two, 2]\n:::\n",
);
await new Promise((r) => setTimeout(r, 400));
const root = host.shadowRoot;
const tick = () => new Promise((r) => setTimeout(r, 200));

// 1) A cell press reveals the context: the bar lives in the slot.
const cell = root.querySelector('td[data-row-index="0"][data-col-index="0"]');
const cr = cell.getBoundingClientRect();
cell.dispatchEvent(
  new MouseEvent("mousedown", {
    bubbles: true,
    cancelable: true,
    clientX: cr.left + 4,
    clientY: cr.top + 4,
    button: 0,
  }),
);
cell.dispatchEvent(
  new MouseEvent("mouseup", {
    bubbles: true,
    cancelable: true,
    clientX: cr.left + 4,
    clientY: cr.top + 4,
    button: 0,
  }),
);
cell.dispatchEvent(
  new MouseEvent("click", {
    bubbles: true,
    cancelable: true,
    clientX: cr.left + 4,
    clientY: cr.top + 4,
    button: 0,
  }),
);
await tick();
const slot = document.querySelector("#figure-context");
const bar1 = slot.querySelector(".folio-inspector");
window.__slotBarAtReveal = !!bar1 && bar1.closest("#figure-context") === slot;
window.__proseHidden = document.querySelector("#insert-bar").hidden;
window.__figureKeptClass = root
  .querySelector("figure[data-table-id]")
  .classList.contains("insp-slotted");

// 2) A press inside the slot is NOT outside the figure: the context
// survives, and the focus lands in the panel (the real Esc goes there).
const cap = slot.querySelector(".insp-caption");
cap.focus();
window.__capFocused = document.activeElement === cap;

window.__folioCheck = () => {
  const root2 = host.shadowRoot;
  const home = root2.querySelector("figure .folio-inspector");
  return [
    "morph moved the bar to the slot: " + window.__slotBarAtReveal,
    "prose groups stepped aside: " + window.__proseHidden,
    "the figure keeps its inspected class: " + window.__figureKeptClass,
    "the panel takes focus: " + window.__capFocused,
    // After Esc the bar is back in its figure, hidden (the one
    // contract: hide on dismissal) - home, not in the slot.
    "the bar went home after Esc: " + (home !== null),
    "the slot emptied: " + (slot.querySelector(".folio-inspector") === null),
    "prose groups returned: " + !document.querySelector("#insert-bar").hidden,
  ].join(" | ");
};
return "set";
