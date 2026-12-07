// A SELECTION survives the mark pass in the REAL desktop engine
// (WebKitGTK). The pass unwraps and rewraps the words under it, so a
// selection is saved as block text offsets and put back the same way
// the caret is - it used to collapse into the old caret, and the next
// format-bar click then answered "Select some text first". The engine
// matters here: there is no ShadowRoot.getSelection on WebKitGTK, so
// caretPoint() reads the selection through the document's composed
// ranges (start AND end) - a branch a Chromium-only change never
// exercises. Standing order: selection-sensitive changes are verified
// in both engines - see AGENTS.md.
const host = document.querySelector("#the-doc");
await host.load("# T\n\nI recieve letters often.\n");
const root = host.shadowRoot;
const p = root.querySelector("article p");
const sel = document.getSelection();
const text = p.firstChild;
// Select "recieve" (0..7) BEFORE the mark pass runs.
sel.setBaseAndExtent(text, 0, text, 7);
// Wait for the lazy dictionary load + the debounced pass.
let marked = null;
for (let i = 0; i < 40 && !marked; i++) {
  await new Promise((r) => setTimeout(r, 250));
  marked = root.querySelector(".folio-misspelled");
}
// The pass landed: the selection still covers the same characters.
// Measured as block text offsets, the invariant the rewrap keeps
// (the nodes it points at are replaced, and on WebKitGTK a range
// through them does not stringify - see proofing-native.js).
const block = (node) => {
  const el = node && (node.nodeType === 1 ? node : node.parentElement);
  return el ? el.closest("[data-block-index]") : null;
};
const blockOffset = (node, offset) => {
  const b = block(node);
  if (!b) return -1;
  const r = document.createRange();
  r.selectNodeContents(b);
  try {
    r.setEnd(node, offset);
  } catch {
    return -2;
  }
  return r.toString().length;
};
const rg = sel.getComposedRanges({ shadowRoots: [root] })[0];
const start = rg ? blockOffset(rg.startContainer, rg.startOffset) : -1;
const end = rg ? blockOffset(rg.endContainer, rg.endOffset) : -1;
return (
  "| misspelled word marked in WebKitGTK: " +
  !!(marked && marked.textContent === "recieve") +
  "\n| selection kept its word across the mark pass: " +
  (start === 0 && end === 7)
);
