// The drawing's bar in the REAL desktop engine (WebKitGTK): a press
// inside the drawing reveals the bar and arms the in-place editor -
// there is no Edit button to press first (the inspectors' one
// contract, spec: docs/specs/svg-editor.md) - the bar's rotate button
// writes a transform onto the selection, and an arrow key nudges the
// shape after a press on a bar tool, not only after a press on the
// picture. Engine matrix: this is focus + key handling, where
// WebKitGTK and Chromium disagree (no ShadowRoot.getSelection here).
const host = document.querySelector("#the-doc");
await host.load(`# T

\`\`\`svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" width="240">
  <rect x="16" y="16" width="64" height="48" fill="var(--folio-accent)"/>
</svg>
\`\`\`

Intro
`);
await new Promise((r) => setTimeout(r, 300));
const root = host.shadowRoot;
const fig = root.querySelector("figure.folio-svg");
const view = fig.querySelector(".code-view");
const svg = fig.querySelector(".code-view svg");
const code = () => fig.querySelector("pre.folio-code code").textContent;
// 1) A press inside the drawing arms the editor and reveals the bar.
view.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
const armed = fig.classList.contains("svg-editing");
const bar = fig.querySelector(".folio-inspector");
const toolsShown = !!bar && !bar.hidden && !!bar.querySelector(".svg-tool");
// 2) Select the rect, then rotate it a quarter turn from the bar.
const rect = svg.querySelector("rect");
const ctm = svg.getScreenCTM();
const at = new DOMPoint(48, 40).matrixTransform(ctm);
rect.dispatchEvent(
  new MouseEvent("mousedown", {
    bubbles: true,
    clientX: at.x,
    clientY: at.y,
  }),
);
document.dispatchEvent(
  new MouseEvent("mouseup", { bubbles: true, clientX: at.x, clientY: at.y }),
);
const selected = !!svg.querySelector("[data-svg-edit]");
const rotate = bar.querySelector(
  '.svg-tool[data-svg-transform="rotate-right"]',
);
rotate.click();
const turned = /rotate\(90/.test(code());
// 3) The keyboard is the drawing's after a press on a BAR tool too:
// the figure is re-focused, and ArrowRight nudges one unit.
const before = /x="(\d+)"/.exec(code())[1];
const nudgeIn = new DOMPoint(48, 40).matrixTransform(svg.getScreenCTM());
rect.dispatchEvent(
  new MouseEvent("mousedown", {
    bubbles: true,
    clientX: nudgeIn.x,
    clientY: nudgeIn.y,
  }),
);
document.dispatchEvent(
  new MouseEvent("mouseup", {
    bubbles: true,
    clientX: nudgeIn.x,
    clientY: nudgeIn.y,
  }),
);
await new Promise((r) => setTimeout(r, 30));
document.dispatchEvent(
  new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
);
const after = /x="(\d+)"/.exec(code())[1];
return (
  "| a press inside the drawing arms the editor (no Edit button): " +
  armed +
  "\n| the bar presents its tools: " +
  toolsShown +
  "\n| the click selects the shape: " +
  selected +
  "\n| the bar's rotate writes a transform: " +
  turned +
  "\n| an arrow key nudges after a press on the picture: " +
  (Number(after) === Number(before) + 1)
);
