// The full-screen drawing app in the REAL engine (spec:
// docs/specs/svg-app.md): opening the app from the figure bar, a
// synthetic pointer drag draws a rect and writes the markup (the
// model write and the source), and Esc closes the app. Synthetic
// pointer events, geometry read from the DOM - the two engines
// disagree exactly on pointer paths, so the drag is proven here
// too, not only in Chromium.
const host = document.querySelector("#the-doc");
await host.load(`# T

\`\`\`svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" width="240">
  <rect x="16" y="16" width="64" height="48" fill="var(--folio-accent)"/>
</svg>
\`\`\`
`);
await new Promise((r) => setTimeout(r, 300));
const root = host.shadowRoot;
const fig = root.querySelector("figure.folio-svg");
fig
  .querySelector(".code-view")
  .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
const appBtn = root.querySelector(".svg-app-btn");
appBtn.click();
await new Promise((r) => setTimeout(r, 200));
const overlay = root.querySelector(".folio-svgapp-overlay");
const opened = overlay && !overlay.hidden;
const canvas = overlay
  ? overlay.querySelector("svg.folio-svgapp-canvas")
  : null;
const canvasOk = !!canvas;
// The rect tool, then a drag from viewBox (48,40) to (144,104).
const tool = overlay ? overlay.querySelector('[data-app-tool="rect"]') : null;
tool.click();
const ctm = canvas.getScreenCTM();
const screenAt = (x, y) => {
  const p = new DOMPoint(x, y).matrixTransform(ctm);
  return { x: p.x, y: p.y };
};
const from = screenAt(48, 40);
const to = screenAt(144, 104);
const pe = (type, p) =>
  new PointerEvent(type, {
    bubbles: true,
    clientX: p.x,
    clientY: p.y,
    button: 0,
  });
canvas.dispatchEvent(pe("pointerdown", from));
document.dispatchEvent(pe("pointermove", to));
document.dispatchEvent(pe("pointerup", to));
await new Promise((r) => setTimeout(r, 200));
const code = fig.querySelector("pre.folio-code code").textContent;
const drew =
  code.includes('<rect x="48" y="40" width="96" height="64"') &&
  !code.includes("data-svg-edit");
const canUndo = host.canUndo();
// A chosen (literal) color lands in the markup: select the rect,
// then set the fill color input.
const selTool = overlay.querySelector('[data-app-tool="select"]');
selTool.click();
const rectScreen = screenAt(80, 64);
canvas.dispatchEvent(pe("pointerdown", rectScreen));
document.dispatchEvent(pe("pointerup", rectScreen));
await new Promise((r) => setTimeout(r, 100));
const color = overlay.querySelector(".folio-svgapp-fill-color");
color.value = "#ff8800";
color.dispatchEvent(new Event("change", { bubbles: true }));
await new Promise((r) => setTimeout(r, 200));
const recolored =
  code.includes('fill="#ff8800"') ||
  fig
    .querySelector("pre.folio-code code")
    .textContent.includes('fill="#ff8800"');
// The pen tool: two clicks draw a straight path, Enter finishes.
const penTool = overlay.querySelector('[data-app-tool="pen"]');
penTool.click();
const p1 = screenAt(40, 80);
const p2 = screenAt(120, 80);
canvas.dispatchEvent(pe("pointerdown", p1));
document.dispatchEvent(pe("pointerup", p1));
canvas.dispatchEvent(pe("pointerdown", p2));
document.dispatchEvent(pe("pointerup", p2));
overlay.dispatchEvent(
  new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
);
await new Promise((r) => setTimeout(r, 200));
const penCode = fig.querySelector("pre.folio-code code").textContent;
const penned = penCode.includes('d="M 40 80 L 120 80"');
// The node tool (spec: svg-app.md): on a path it shows the path's
// anchors, which the user drags - the engine's pointer path again.
overlay.dispatchEvent(
  new KeyboardEvent("keydown", { key: "n", bubbles: true }),
);
const onLine = screenAt(80, 80);
canvas.dispatchEvent(pe("pointerdown", onLine));
document.dispatchEvent(pe("pointerup", onLine));
await new Promise((r) => setTimeout(r, 150));
const anchors = canvas.querySelectorAll("[data-svg-node]").length;
const statusText = overlay.querySelector(".folio-svgapp-status").textContent;
const nodeOk = anchors === 2 && /Node tool/.test(statusText);
// Undo inside the app (spec: svg-app.md): a keyboard step reverts the
// last gesture, re-renders the article, and the app comes BACK with its
// view - it used to close under the user, which read as "undo does
// nothing".
const key = (o) =>
  new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...o });
const live = () => root.querySelector(".folio-svgapp-overlay");
// A history step re-renders the article, so the figure is looked up
// again each time - the old node is detached and would answer stale.
const penInMarkup = () =>
  root
    .querySelector("figure.folio-svg pre.folio-code code")
    .textContent.includes('d="M 40 80');
live().dispatchEvent(key({ key: "z", ctrlKey: true }));
await new Promise((r) => setTimeout(r, 250));
const afterUndo = live();
const undoKeptApp = !!afterUndo && !afterUndo.hidden;
const undoReverted = !penInMarkup();
const redoArmable =
  !!afterUndo && !afterUndo.querySelector(".folio-svgapp-redo").disabled;
live().dispatchEvent(key({ key: "z", ctrlKey: true, shiftKey: true }));
await new Promise((r) => setTimeout(r, 250));
const afterRedo = live();
const redoKeptApp = !!afterRedo && !afterRedo.hidden;
const redoRestored = penInMarkup();
const zoomHeld = /%/.test(
  afterRedo?.querySelector(".folio-svgapp-zoomval").textContent ?? "",
);
const overlayLive = afterRedo;
// Esc closes the app.
overlayLive.dispatchEvent(
  new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
);
await new Promise((r) => setTimeout(r, 100));
const closed = overlayLive.hidden;
return [
  `the figure bar opened the app (${opened}): ` + (opened ? "true" : "false"),
  `the app canvas rendered the drawing (${canvasOk}): ` +
    (canvasOk ? "true" : "false"),
  `a drag drew a rect, snapped, written to the markup (${code.slice(0, 60)}...): ` +
    (drew ? "true" : "false"),
  `the gesture registered as an undo step: ` + (canUndo ? "true" : "false"),
  `a chosen literal color reached the markup: ` +
    (recolored ? "true" : "false"),
  `the pen drew a canonical path (${penCode.includes("M 40 80") ? "yes" : "no"}): ` +
    (penned ? "true" : "false"),
  `the node tool showed the path's anchors (${anchors}) and says what it needs: ` +
    (nodeOk ? "true" : "false"),
  `Ctrl+Z reverted the last gesture and left the app open with its zoom (${undoKeptApp}/${undoReverted}): ` +
    (undoKeptApp && undoReverted ? "true" : "false"),
  `the redo button armed: ` + (redoArmable ? "true" : "false"),
  `Ctrl+Shift+Z put it back, app still open (${redoKeptApp}/${redoRestored}): ` +
    (redoKeptApp && redoRestored ? "true" : "false"),
  `the zoom read out after the step: ` + (zoomHeld ? "true" : "false"),
  `Esc closed the app: ` + (closed ? "true" : "false"),
].join(" | ");
