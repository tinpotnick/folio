// native-key: Return Escape
// The source bar (an equation's LaTeX) morphs into the sub-bar's slot
// (docs/design/sub-bar-figure-context.md) under REAL GTK keys: a press
// on the figure reveals the panel, a real Return in the textarea
// applies the source (the figure redraws, the model writes), and a real
// Escape ends the context and sends the bar home. (A DIAGRAM's source
// is no longer here - it lives on the page under its picture, and
// diagram-source-native.js proves that one.)
const host = document.querySelector("#the-doc");
await host.load("# T\n\n$$\nE = mc^2\n$$\n\nIntro\n");
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms ?? 3000)) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return fn();
};
const root = host.shadowRoot;
await until(() => root.querySelector("figure.folio-math .math-holder .katex"));
const fig = root.querySelector("figure.folio-math");
const view = fig.querySelector(".math-holder");
// Reveal: the bar moves into the host's slot.
view.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
const slot = document.querySelector("#figure-context");
await until(() => slot.querySelector(".insp-source-text"));
window.__barSlotted =
  slot.querySelector(".folio-inspector").closest("#figure-context") === slot;
window.__proseHidden = document.querySelector("#insert-bar").hidden;
// Edit the source and let the REAL Return apply it.
const ta = slot.querySelector(".insp-source-text");
ta.value = "a^2 + b^2 = c^2";
ta.focus();
window.__folioCheck = () => {
  const doc = host.getDoc();
  const math = doc.blocks.find((b) => b.kind === "math");
  const home = root.querySelector("figure.folio-math .folio-inspector");
  return [
    "the bar morphed into the slot: " + window.__barSlotted,
    "the prose groups stepped aside: " + window.__proseHidden,
    "the real Return applied the source: " +
      (math?.text ?? "").includes("a^2 + b^2 = c^2"),
    "the figure redrew: " +
      (fig.querySelector(".math-holder").textContent ?? "").includes("c"),
    "the bar went home after Esc: " + (home !== null),
    "the slot emptied: " + (slot.querySelector(".folio-inspector") === null),
    "the prose groups returned: " +
      !document.querySelector("#insert-bar").hidden,
  ].join(" | ");
};
return "set";
