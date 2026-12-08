// native-key: y z BackSpace
// A diagram's SOURCE is on the page, under its picture - not in the
// bar (spec: docs/specs/diagram-editors.md). It is an editable island
// inside a non-editable figure, which is exactly where the engines
// disagree: real keys must reach the pane, the model must follow, the
// picture must redraw, and Backspace there must delete TEXT rather than
// the block (the figure is also a Backspace target that removes it).
const host = document.querySelector("#the-doc");
await host.load("# T\n\n::: mermaid {#d}\ngraph TD\n  A --> B\n:::\n\nIntro\n");
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms ?? 4000)) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return fn();
};
const root = host.shadowRoot;
await until(() =>
  host.shadowRoot.querySelector("figure.folio-diagram .diagram-holder svg"),
);
const fig = root.querySelector("figure.folio-diagram");
const pane = fig.querySelector("pre.diagram-source");
const hiddenBefore = getComputedStyle(pane).display === "none";
// A press on the figure reveals the bar - and the source with it.
fig
  .querySelector(".diagram-holder")
  .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
const shownAfter = await until(() => getComputedStyle(pane).display !== "none");
// Focus the island and let the real keys land in it (a synthetic
// selection inside the shadow root is what WebKitGTK cannot hold - see
// caretPoint's fallback - so the caret's exact offset is Chromium's
// business; what the engine must prove here is that the keys reach the
// island at all, and that Backspace edits its text).
pane.focus();
window.__folioCheck = () => {
  const doc = host.getDoc();
  const diagram = doc.blocks.find((b) => b.kind === "diagram");
  const text = diagram?.diagram?.text ?? "";
  return [
    "the source is hidden until the figure is pressed: " + hiddenBefore,
    "the press puts the source on the page: " + shownAfter,
    "real keys reached the pane: " + text.startsWith("y"),
    "the model is the pane, byte for byte: " +
      (text === (pane.textContent ?? "")),
    // A real Backspace with the pane focused must not read as "the
    // figure is selected" (that deletes the block). Where the caret
    // lands on focus is the engine's own business - Chromium's e2e
    // proves the deleted character.
    "a real Backspace leaves the diagram in place: " +
      (root.querySelectorAll("figure.folio-diagram").length === 1 &&
        text.includes("graph TD")),
  ].join(" | ");
};
return "set";
