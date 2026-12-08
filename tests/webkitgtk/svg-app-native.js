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
// The drawing's bar morphs into the host's sub-bar slot when it is
// revealed (docs/design/sub-bar-figure-context.md), so the door is in
// the light DOM's #figure-context, not the shadow tree.
const appBtn =
  document.querySelector("#figure-context .svg-app-btn") ??
  root.querySelector(".svg-app-btn");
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
// The node tool on a shape without points: a rect becomes a path of
// its own, with four draggable corners (one undo gives the rect back).
const onRect = screenAt(100, 70);
canvas.dispatchEvent(pe("pointerdown", onRect));
document.dispatchEvent(pe("pointerup", onRect));
await new Promise((r) => setTimeout(r, 200));
const live0 = root.querySelector(".folio-svgapp-overlay");
const afterConvert = fig.querySelector("pre.folio-code code").textContent;
const rectBecamePath = afterConvert.includes(
  'd="M 48 40 L 144 40 L 144 104 L 48 104 Z"',
);
const rectAnchors = live0.querySelectorAll("[data-svg-node]").length;
// (`key` is defined further down; this step runs before it exists.)
live0.dispatchEvent(
  new KeyboardEvent("keydown", {
    key: "z",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  }),
);
await new Promise((r) => setTimeout(r, 250));
const rectBack = root
  .querySelector("figure.folio-svg pre.folio-code code")
  .textContent.includes('<rect x="48" y="40"');
// Undo inside the app (spec: svg-app.md): a keyboard step reverts the
// last gesture, re-renders the article, and the app comes BACK with its
// view - it used to close under the user, which read as "undo does
// nothing".
const key = (o) =>
  new KeyboardEvent(o.type ?? "keydown", {
    bubbles: true,
    cancelable: true,
    ...o,
  });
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
// The clipboard and the view keys (spec: history and clipboard, the
// view), in the real engine - synthetic keys on the overlay, which is
// the app's own keydown path.
const liveNow = () => root.querySelector(".folio-svgapp-overlay");
const statusNow = () =>
  liveNow().querySelector(".folio-svgapp-status").textContent;
const rects = () => (markupNow().match(/<rect/g) ?? []).length;
const markupNow = () =>
  root.querySelector("figure.folio-svg pre.folio-code code").textContent;
liveNow().querySelector('[data-app-tool="select"]').click();
const canvasNow = () => liveNow().querySelector("svg.folio-svgapp-canvas");
const ctmNow = canvasNow().getScreenCTM();
const atNow = (x, y) => {
  const q = new DOMPoint(x, y).matrixTransform(ctmNow);
  return { x: q.x, y: q.y };
};
const pick = atNow(80, 64);
canvasNow().dispatchEvent(pe("pointerdown", pick));
document.dispatchEvent(pe("pointerup", pick));
await new Promise((r) => setTimeout(r, 150));
const beforeCopy = rects();
liveNow().dispatchEvent(key({ key: "c", ctrlKey: true }));
await new Promise((r) => setTimeout(r, 150));
const copied = /Copied 1 shape/.test(statusNow());
liveNow().dispatchEvent(key({ key: "v", ctrlKey: true }));
await new Promise((r) => setTimeout(r, 250));
const pasted = rects() === beforeCopy + 1;
liveNow().dispatchEvent(key({ key: "z", ctrlKey: true }));
await new Promise((r) => setTimeout(r, 250));
const pasteUndone = rects() === beforeCopy;
// Space held + a drag pans: the canvas moves, the drawing does not.
const leftBefore = canvasNow().style.left;
liveNow().dispatchEvent(key({ key: " " }));
const panFrom = atNow(120, 60);
canvasNow().dispatchEvent(pe("pointerdown", panFrom));
document.dispatchEvent(
  pe("pointermove", { x: panFrom.x + 60, y: panFrom.y + 30 }),
);
document.dispatchEvent(
  pe("pointerup", { x: panFrom.x + 60, y: panFrom.y + 30 }),
);
liveNow().dispatchEvent(key({ key: " ", type: "keyup" }));
await new Promise((r) => setTimeout(r, 150));
const panOk = canvasNow().style.left !== leftBefore && rects() === beforeCopy;
// The zoom keys: 100%, then a step out.
const zoomNow = () =>
  liveNow().querySelector(".folio-svgapp-zoomval").textContent;
liveNow().dispatchEvent(key({ key: "1" }));
await new Promise((r) => setTimeout(r, 100));
const zoom100 = zoomNow() === "100%";
liveNow().dispatchEvent(key({ key: "-" }));
await new Promise((r) => setTimeout(r, 100));
const zoomStep = zoomNow() !== "100%";
// The right-click menu (spec: svg-app.md, "The menu"), in the real
// engine: a contextmenu on a shape gives the shape's rows, Esc closes
// the MENU and leaves the app open.
const ctmMenu = canvasNow().getScreenCTM();
const onShape = new DOMPoint(40, 40).matrixTransform(ctmMenu);
canvasNow().dispatchEvent(
  new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
    clientX: onShape.x,
    clientY: onShape.y,
  }),
);
await new Promise((r) => setTimeout(r, 200));
const menuEl = liveNow().querySelector(".folio-app-menu");
const menuOpen = !!menuEl && !menuEl.hidden;
const menuLabels = menuEl
  ? Array.from(menuEl.querySelectorAll(".mi-label")).map((n) => n.textContent)
  : [];
const menuHasRows =
  menuLabels.includes("Delete") &&
  menuLabels.includes("Group") &&
  menuLabels.includes("Paste");
liveNow().dispatchEvent(key({ key: "Escape" }));
await new Promise((r) => setTimeout(r, 150));
const menuClosed = !liveNow().querySelector(".folio-app-menu");
const appStillOpen = !liveNow().hidden;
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
  `the node tool turned a rect into a path with ${rectAnchors} corners, and undo gave the rect back (${rectBecamePath}/${rectBack}): ` +
    (rectBecamePath && rectAnchors >= 4 && rectBack ? "true" : "false"),
  `Ctrl+Z reverted the last gesture and left the app open with its zoom (${undoKeptApp}/${undoReverted}): ` +
    (undoKeptApp && undoReverted ? "true" : "false"),
  `the redo button armed: ` + (redoArmable ? "true" : "false"),
  `Ctrl+Shift+Z put it back, app still open (${redoKeptApp}/${redoRestored}): ` +
    (redoKeptApp && redoRestored ? "true" : "false"),
  `the zoom read out after the step: ` + (zoomHeld ? "true" : "false"),
  `Ctrl+C copied the selected shape, Ctrl+V pasted one, one undo removed it (${copied}/${pasted}/${pasteUndone}): ` +
    (copied && pasted && pasteUndone ? "true" : "false"),
  `space-drag panned and drew nothing (${leftBefore} -> ${canvasNow().style.left}): ` +
    (panOk ? "true" : "false"),
  `the zoom keys: 100% then a step out (${zoom100}/${zoomStep}): ` +
    (zoom100 && zoomStep ? "true" : "false"),
  `right-click opened the drawing menu with the shape rows (${menuLabels.length} rows): ` +
    (menuOpen && menuHasRows ? "true" : "false"),
  `Esc closed the menu and left the app open (${menuClosed}/${appStillOpen}): ` +
    (menuClosed && appStillOpen ? "true" : "false"),
  `Esc closed the app: ` + (closed ? "true" : "false"),
].join(" | ");
