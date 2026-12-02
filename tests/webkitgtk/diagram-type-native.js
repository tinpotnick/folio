// native-key: Escape
// The diagram's TYPE picker (spec: docs/specs/diagram-editors.md) under
// real GTK keys. The picker lives in the bar, and the bar lives in the
// host's sub-bar slot - light DOM OUTSIDE the component's shadow root -
// so the engine must prove that a change made out there reaches the
// model, redraws the picture, and that a real Escape still ends the
// context afterwards.
//
// The switch is to a SEQUENCE, not a pie: mermaid loads the less common
// diagram types lazily, and the dev server's chunk fetch fails inside
// WebKitGTK ("Importing a module script failed") though the built app
// renders them - a dev-server limitation, so the engine case stays on a
// type the dev server can deliver (see run.py's note).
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
sel.value = "sequence";
sel.dispatchEvent(new Event("input", { bubbles: true }));
sel.dispatchEvent(new Event("change", { bubbles: true }));
const text = () =>
  host.getDoc().blocks.find((b) => b.kind === "diagram")?.diagram?.text ?? "";
const retyped = await until(() => text().startsWith("sequenceDiagram"));
// The picture is redrawn from the new text, and the gestures are off
// with the reason (only flowcharts have any).
const redrawn = await until(() => {
  const svg = host.shadowRoot.querySelector(
    "figure.folio-diagram .diagram-holder svg",
  );
  return !!svg && svg.getAttribute("aria-roledescription") === "sequence";
});
const hint = slot.querySelector(".diagram-edit-hint")?.textContent ?? "";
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
    "the source on the page follows: " + source.startsWith("sequenceDiagram"),
    "the gestures are off, with the reason: " +
      (!editing && /Only flowcharts/.test(hint)),
    // A real Escape from inside the bar ends the context (the one
    // inspector contract) and the bar goes home.
    "a real Escape sends the bar home: " +
      (root2.querySelector("figure .folio-inspector .diagram-type") !== null &&
        slot.querySelector(".folio-inspector") === null),
  ].join(" | ");
};
return "set";
