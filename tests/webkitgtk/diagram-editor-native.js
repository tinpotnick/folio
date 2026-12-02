// The diagram structure editor in the REAL engine (spec:
// docs/specs/diagram-editors.md): entering the editor, a synthetic
// drag connects two nodes and writes the mermaid text, Esc during a
// drag writes nothing, Delete removes a node with its edges, and the
// drag is one undo step. Synthetic mouse events, geometry read from
// the DOM - the two engines disagree exactly on pointer paths, so
// the drag is proven here too, not only in Chromium.
const host = document.querySelector("#the-doc");
await host.load(`# T

::: mermaid {#flow1}
graph TD
  A[Start] --> B{Choice}
  B -->|yes| C[End one]
  A -.-> D
:::

Intro
`);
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
// The bar morphs into the sub-bar's slot on reveal
// (docs/design/sub-bar-figure-context.md): the panel holds the Edit
// button; the SOURCE lives on the page under the picture.
view.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
const slot = document.querySelector("#figure-context");
await until(() => slot.querySelector(".diagram-edit-btn"));
const btn = slot.querySelector(".diagram-edit-btn");
btn.click();
const editing = fig.classList.contains("diagram-editing");
// The picture re-renders and the chrome (the fat hit echo) follows.
await until(() =>
  fig.querySelector(
    '.diagram-holder svg path[data-id="L_A_D_0"][data-diagram-edit="hit"]',
  ),
);
const svg = fig.querySelector(".diagram-holder svg");
const nodeGroup = (id) => svg.querySelector(`g.node[id*="-flowchart-${id}-"]`);
const textOf = () => fig.querySelector("pre.diagram-source").textContent ?? "";
const center = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
const before = textOf();
// Drag C onto D: an elastic edge becomes C --> D in the text.
const c = center(nodeGroup("C"));
const d = center(nodeGroup("D"));
nodeGroup("C").dispatchEvent(
  new MouseEvent("mousedown", { bubbles: true, clientX: c.x, clientY: c.y }),
);
document.dispatchEvent(
  new MouseEvent("mousemove", { bubbles: true, clientX: d.x, clientY: d.y }),
);
document.dispatchEvent(
  new MouseEvent("mouseup", { bubbles: true, clientX: d.x, clientY: d.y }),
);
const connected = until(() => textOf().includes("C[End one] --> D"));
const canUndo = host.canUndo();
// The commit re-renders: wait for the fresh picture's chrome.
await until(
  () =>
    fig.querySelectorAll('.diagram-holder svg [data-diagram-edit="hit"]')
      .length,
);
// Esc during a drag cancels: nothing written (a second C --> D would
// be legal mermaid, so a stray write would show).
const textAfterConnect = textOf();
const cFresh = fig.querySelector(
  '.diagram-holder svg g.node[id*="-flowchart-C-"]',
);
const c2 = center(cFresh);
cFresh.dispatchEvent(
  new MouseEvent("mousedown", { bubbles: true, clientX: c2.x, clientY: c2.y }),
);
document.dispatchEvent(
  new MouseEvent("mousemove", { bubbles: true, clientX: d.x, clientY: d.y }),
);
document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
document.dispatchEvent(
  new MouseEvent("mouseup", { bubbles: true, clientX: d.x, clientY: d.y }),
);
const stillEditing = fig.classList.contains("diagram-editing");
const escCanceled = textOf() === textAfterConnect && stillEditing;
// Delete removes the selected node and its edges (D takes A -.-> D
// and the fresh C --> D with it).
const dNode = fig.querySelector(
  '.diagram-holder svg g.node[id*="-flowchart-D-"]',
);
const d2 = center(dNode);
dNode.dispatchEvent(
  new MouseEvent("mousedown", { bubbles: true, clientX: d2.x, clientY: d2.y }),
);
fig.dispatchEvent(
  new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
);
const dGone = until(() => !textOf().includes("-.-> D"));
return [
  `the Edit button entered the editor (${editing}): ` +
    (editing ? "true" : "false"),
  `the drag connected C to D in the text (${before.slice(0, 8)}...): ` +
    ((await connected) ? "true" : "false"),
  `the connection is an undo step: ` + (canUndo ? "true" : "false"),
  `Esc during a drag wrote nothing and kept the editor: ` +
    (escCanceled ? "true" : "false"),
  `Delete removed the node with its edges: ` +
    ((await dGone) ? "true" : "false"),
].join(" | ");
