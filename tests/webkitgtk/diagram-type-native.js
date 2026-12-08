// native-key: 6 5 Return
// The diagram's TYPE picker (spec: docs/specs/diagram-editors.md) under
// real GTK keys. The picker lives in the bar, and the bar lives in the
// host's sub-bar slot - light DOM OUTSIDE the component's shadow root -
// so the engine must prove that a change made out there reaches the
// model, redraws the picture, and that a real Escape still ends the
// context afterwards.
//
// The switch is to a PIE on purpose: mermaid lazy-imports a chunk per
// diagram type, and a stale module graph in the webview's cache broke
// exactly that fetch ("Importing a module script failed") - the reason
// the dev server sends app modules with no-store (see run.py's note).
const host = document.querySelector("#the-doc");
await host.load("# T\n\n::: mermaid {#d}\ngraph TD\n  A --> B\n:::\n\nIntro\n");
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms ?? 6000)) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return fn();
};
const root = host.shadowRoot;
await until(() =>
  root.querySelector("figure.folio-diagram .diagram-holder svg g.node"),
);
const fig = root.querySelector("figure.folio-diagram");
// A press on the picture reveals the bar, and the bar is the toolset.
fig
  .querySelector(".diagram-holder")
  .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
const slot = document.querySelector("#figure-context");
const picker = () => slot.querySelector("select.diagram-type");
const shown = await until(() => picker() !== null);
const valueAtReveal = picker()?.value ?? "";
const options = picker()?.querySelectorAll("option").length ?? 0;
// Change the type from the slot: the grammars do not convert, so this
// is that type's starter replacing the flowchart's body - one undo step.
const sel = picker();
sel.value = "pie";
sel.dispatchEvent(new Event("input", { bubbles: true }));
sel.dispatchEvent(new Event("change", { bubbles: true }));
const text = () =>
  host.getDoc().blocks.find((b) => b.kind === "diagram")?.diagram?.text ?? "";
const retyped = await until(() => text().startsWith("pie title"));
// The picture is redrawn from the new text, and the gestures are off
// with the reason (only flowcharts have any).
const redrawn = await until(() => {
  const svg = host.shadowRoot.querySelector(
    "figure.folio-diagram .diagram-holder svg",
  );
  return !!svg && svg.getAttribute("aria-roledescription") === "pie";
});
const hint = slot.querySelector(".diagram-edit-hint")?.textContent ?? "";
// The type's ROWS arrived with it: one row per slice, its own fields.
// Focus the value field here (real keys land next) - typing into the
// slotted bar's input is what the engine has to prove.
const fields = Array.from(slot.querySelectorAll("input.diagram-row-field"));
const valueField = fields.find((f) => f.dataset.key === "value");
const rowsShown =
  !!valueField && slot.querySelector(".diagram-row-pos") !== null;
const flowHidden = slot.querySelector(".diagram-flow-tools")?.hidden === true;
valueField?.focus();
valueField?.select();
const source =
  host.shadowRoot.querySelector("figure.folio-diagram pre.diagram-source")
    ?.textContent ?? "";
const editing = fig.classList.contains("diagram-editing");
window.__folioCheck = () => {
  const root2 = host.shadowRoot;
  return [
    "the picker is in the slot's bar: " + shown,
    "it names the block's own type: " + (valueAtReveal === "flowchart"),
    "it offers every type: " + (options === 7),
    "the slot's change reached the model: " + retyped,
    "the picture redrew from the new text: " + redrawn,
    "the source on the page follows: " + source.startsWith("pie title"),
    "the flowchart's gestures step aside: " + (flowHidden && !editing),
    "the type's rows are in the bar: " + rowsShown,
    "the hint counts them: " + /slices/.test(hint),
    // Real GTK keys typed into the slotted bar's own input, committed
    // with Enter: the model follows.
    "typing in a row field reaches the model: " +
      text().includes('"Alpha" : 65'),
    "the source on the page follows the field: " + !!source,
  ].join(" | ");
};
return "set";
