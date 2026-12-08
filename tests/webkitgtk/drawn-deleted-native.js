// A figure is deleted in the PAGE before it is deleted in the model:
// Backspace past the end of the block above it makes the engine remove
// the element, and WebKitGTK reports no input event for that - so the
// model would stay a step behind the page, and everything that reads it
// (the Markdown view, a save, the draft) would still show the drawing
// (report: "I add svg, I delete it, I go to markdown - it is still
// there, and back in the editor it has reappeared"; a later attempt left
// an empty ```svg fence behind). The key that deletes is what tells the
// component to adopt the page instead.
//
// No document is loaded here: the host's own start-up (the first-run
// guide is fetched, a draft is read from storage) can replace a loaded
// document under the case. Whatever document is on the page, inserting
// a drawing and deleting it out of the page must behave.
const host = document.querySelector("#the-doc");
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms ?? 4000)) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return fn();
};
const root = () => host.shadowRoot;
const fences = () => (host.getMarkdown() ?? "").split("```svg").length - 1;
const figures = (cls) => root().querySelectorAll("figure." + cls).length;
const art = () => root().querySelector("article");
// A real key: down, the engine's edit, up. The harness cannot make
// WebKitGTK delete a figure element itself (it will not take a synthetic
// selection as an editing caret), so the edit in between is made here.
const keyEdit = (key, edit) => {
  art().dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, composed: true }),
  );
  edit();
  art().dispatchEvent(
    new KeyboardEvent("keyup", { key, bubbles: true, composed: true }),
  );
};

await until(() => root().querySelector("article > *"));

// 1. The drawing disappears from the PAGE (the engine's own delete).
const before = fences();
host.insertSvg();
await until(() => root().querySelector("figure.folio-svg"));
const inserted = fences();
keyEdit("Backspace", () => root().querySelector("figure.folio-svg")?.remove());
const afterDelete = fences();
const mdAfterDelete = host.getMarkdown() ?? "";
// ...and the next block must not draw it back.
host.insertGraphviz();
await until(() => root().querySelector("figure.folio-dot"));
const backOnPage = figures("folio-svg");
const stillDeleted = fences(); // the diagram added a ```dot, not a svg fence

// 2. The same, one Backspace at a time THROUGH the figure: the picture
// and the code body go, the figure element stays. A figure with no body
// is no longer a code block - leaving it would put an empty fence in the
// source and draw "not valid SVG".
const before2 = fences();
host.insertSvg();
await until(() => root().querySelector("figure.folio-svg"));
const inserted2 = fences();
keyEdit("Backspace", () => {
  const fig = root().querySelector("figure.folio-svg");
  fig?.querySelector(".code-view")?.remove();
  fig?.querySelector("pre.folio-code")?.remove();
});
const afterShell = fences();

return [
  "",
  "the insert made a drawing: " + (inserted === before + 1 ? "true" : "false"),
  "deleting it out of the page drops it from the source: " +
    (afterDelete === before ? "true" : "false"),
  "the source view has no fence for it: " +
    (mdAfterDelete.split("```svg").length - 1 === before ? "true" : "false"),
  "the next insert does not draw it back: " +
    (backOnPage === 0 ? "true" : "false"),
  "nor put it back in the source: " +
    (stillDeleted === before ? "true" : "false"),
  "a figure deleted into leaves no fence: " +
    (inserted2 === before2 + 1 && afterShell === before2 ? "true" : "false"),
].join(" | ");
