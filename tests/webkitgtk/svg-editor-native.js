// The SVG drawing editor in the REAL engine (spec: docs/specs/
// svg-editor.md): entering the editor, a synthetic drag moves a
// shape and writes the markup (the model write and the source),
// Esc during a drag cancels and writes nothing, an unmodelled
// shape refuses quietly, and the nudge is one undo step.
// Synthetic mouse events, geometry read from the DOM - the two
// engines disagree exactly on pointer paths, so the drag is proven
// here too, not only in Chromium.
const host = document.querySelector("#the-doc");
await host.load(`# T

\`\`\`svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" width="240">
  <rect x="16" y="16" width="64" height="48" fill="var(--folio-accent)"/>
  <path d="M180 20 L 220 60" stroke="currentColor"/>
</svg>
\`\`\`
`);
await new Promise((r) => setTimeout(r, 300));
const root = host.shadowRoot;
const fig = root.querySelector("figure.folio-svg");
const view = fig.querySelector(".code-view");
// A press inside the drawing arms the editor: the bar's tools ARE the
// drawing's tools, with no Edit button to press first (the figure
// inspectors' one contract - spec: docs/specs/svg-editor.md).
view.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
const editing = fig.classList.contains("svg-editing");
const svg = fig.querySelector(".code-view svg");
const rect = svg.querySelector("rect:not([data-svg-edit])");
const grabbable = rect.hasAttribute("data-svg-editable");
const path = svg.querySelector("path");
const pathTitle = path.querySelector("title")
  ? path.querySelector("title").textContent
  : "";
// The canvas frame: the viewBox's own boundary, host-drawn.
const frame = svg.querySelector(".svg-vb-frame");
const frameOk = frame
  ? frame.getAttribute("width") === "240" &&
    frame.getAttribute("height") === "120"
  : false;
// A viewBox point's screen position, through the CTM (the truth in
// both engines).
const screenAt = (x, y) => {
  const ctm = svg.getScreenCTM();
  const p = new DOMPoint(x, y).matrixTransform(ctm);
  return { x: p.x, y: p.y };
};
const codeOf = () => fig.querySelector("pre.folio-code code").textContent;
const before = codeOf();
// Drag the rect by +96, +24 viewBox units: snapped to the grid.
const from = screenAt(48, 40);
const to = screenAt(144, 64);
rect.dispatchEvent(
  new MouseEvent("mousedown", {
    bubbles: true,
    clientX: from.x,
    clientY: from.y,
  }),
);
document.dispatchEvent(
  new MouseEvent("mousemove", {
    bubbles: true,
    clientX: to.x,
    clientY: to.y,
  }),
);
document.dispatchEvent(
  new MouseEvent("mouseup", { bubbles: true, clientX: to.x, clientY: to.y }),
);
await new Promise((r) => setTimeout(r, 200));
const after = codeOf();
const moved =
  after.includes('<rect x="112" y="40"') && !after.includes("data-svg-edit");
const canUndo = host.canUndo();
// An Esc during a drag cancels: nothing written. The drag starts
// from the rect's NEW middle (it moved above).
const rect2 = svg.querySelector("rect:not([data-svg-edit])");
const from2 = screenAt(144, 64);
const to2 = screenAt(176, 64);
rect2.dispatchEvent(
  new MouseEvent("mousedown", {
    bubbles: true,
    clientX: from2.x,
    clientY: from2.y,
  }),
);
document.dispatchEvent(
  new MouseEvent("mousemove", {
    bubbles: true,
    clientX: to2.x,
    clientY: to2.y,
  }),
);
document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
document.dispatchEvent(
  new MouseEvent("mouseup", { bubbles: true, clientX: to2.x, clientY: to2.y }),
);
await new Promise((r) => setTimeout(r, 200));
const afterEsc = codeOf();
const escCanceled = afterEsc === after && stillEditing();
function stillEditing() {
  return fig.classList.contains("svg-editing");
}
// The keyboard nudge: one un-snapped unit, and it writes.
fig.dispatchEvent(
  new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
);
await new Promise((r) => setTimeout(r, 200));
const afterNudge = codeOf();
const nudged = afterNudge.includes('<rect x="113"');
// A frame corner drag RESIZES THE CANVAS: the viewBox (and the
// width, keeping the scale) follow, grid-snapped. The fourth
// frame handle is the bottom-right corner.
const corner = [...svg.querySelectorAll("[data-svg-frame]")][3];
const cb = corner.getBoundingClientRect();
const ctm2 = svg.getScreenCTM();
const far = new DOMPoint(320, 160).matrixTransform(ctm2);
corner.dispatchEvent(
  new MouseEvent("mousedown", {
    bubbles: true,
    clientX: cb.left + cb.width / 2,
    clientY: cb.top + cb.height / 2,
  }),
);
document.dispatchEvent(
  new MouseEvent("mousemove", {
    bubbles: true,
    clientX: far.x,
    clientY: far.y,
  }),
);
document.dispatchEvent(
  new MouseEvent("mouseup", { bubbles: true, clientX: far.x, clientY: far.y }),
);
await new Promise((r) => setTimeout(r, 200));
const afterCanvas = codeOf();
const canvasResized =
  afterCanvas.includes('viewBox="0 0 320 160"') &&
  afterCanvas.includes('width="320"');
return [
  `the Edit button entered the editor (${editing}): ` +
    (editing ? "true" : "false"),
  `the rect is grabbable, the path refuses quietly (${grabbable}): ` +
    (grabbable && pathTitle === "not editable in the drawing editor"
      ? "true"
      : "false"),
  `the canvas frame shows the viewBox (${frameOk}): ` +
    (frameOk ? "true" : "false"),
  `the drag wrote the markup, snapped, without the handles (${before.slice(
    0,
    20,
  )}...): ` + (moved ? "true" : "false"),
  `the drag registered as an undo step: ` + (canUndo ? "true" : "false"),
  `Esc during a drag wrote nothing and kept the editor: ` +
    (escCanceled ? "true" : "false"),
  `an arrow nudge wrote one unit (${afterNudge.includes("x=") ? "x" : "?"}): ` +
    (nudged ? "true" : "false"),
  `a frame corner drag resized the canvas: ` +
    (canvasResized ? "true" : "false"),
].join(" | ");
