// native-key: Return Escape
// The source bars (equation, Mermaid, Graphviz) morph into the
// sub-bar's slot (docs/design/sub-bar-figure-context.md) under REAL
// GTK keys: a press on the figure reveals the panel, a real Return
// in the textarea applies the source (the figure redraws, the model
// writes), and a real Escape ends the context and sends the bar
// home.
const host = document.querySelector("#the-doc");
await host.load("# T\n\n::: mermaid {#d}\ngraph TD\n  A --> B\n:::\n\nIntro\n");
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms ?? 3000)) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return fn();
};
await until(() =>
  host.shadowRoot.querySelector("figure.folio-diagram .diagram-holder svg"),
);
const root = host.shadowRoot;
const fig = root.querySelector("figure.folio-diagram");
const view = fig.querySelector(".diagram-holder");
// Reveal: the bar moves into the host's slot.
view.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
const slot = document.querySelector("#figure-context");
await until(() => slot.querySelector(".insp-source-text"));
window.__barSlotted =
  slot.querySelector(".folio-inspector").closest("#figure-context") === slot;
window.__proseHidden = document.querySelector("#insert-bar").hidden;
// Edit the source and let the REAL Return apply it.
const ta = slot.querySelector(".insp-source-text");
ta.value = "graph TD\n  C --> D";
ta.focus();
window.__folioCheck = () => {
  const doc = host.getDoc();
  const diagram = doc.blocks.find((b) => b.kind === "diagram");
  const home = root.querySelector("figure.folio-diagram .folio-inspector");
  return [
    "the bar morphed into the slot: " + window.__barSlotted,
    "the prose groups stepped aside: " + window.__proseHidden,
    "the real Return applied the source: " +
      (diagram?.diagram?.text ?? "").includes("C --> D"),
    "the figure redrew: " +
      (fig.querySelector(".diagram-holder").textContent ?? "").includes("C"),
    "the bar went home after Esc: " + (home !== null),
    "the slot emptied: " + (slot.querySelector(".folio-inspector") === null),
    "the prose groups returned: " +
      !document.querySelector("#insert-bar").hidden,
  ].join(" | ");
};
return "set";
