# Diagram editors: mermaid structure editing (and DOT, later)

## Status: accepted (2026-11-30) - issue #190

## Decision

A mermaid flowchart (`graph`/`flowchart` blocks) can be edited
VISUALLY: nodes, edges, labels and direction through the picture;
the text stays the model. The layout engine keeps the GEOMETRY -
mermaid has no syntax for positions, so nothing here moves a node,
and no sidecar data is invented to fake it (the mermaid source
stays portable). This is the mirror image of the SVG drawing
editor: there, every position is the author's; here, the structure
is.

The pure half is `src/render/diagram-edit.ts` (parse/serialize,
operations - no UI, runs headlessly); the gestures live in the
component, like the SVG editor's.

## The contract

- **The text is the model.** Every gesture parses the text, mutates
  the model, and writes it back canonically: modelled statements in
  one canonical form (2-space indent, `-->|label|` pipes, the
  dotted arrow keeps mermaid's own `-. label .->` form), unmodelled
  lines byte-identical, in their original order.
- **Vocabulary (v1): flowcharts only.** Heads (`graph TD`, also
  `flowchart`), node shapes (`A`, `A[Label]`, `A(Label)`, `A{Label}`,
  `A([Label])`), arrows (`-->`, `---`, `-.->`, `==>`, longer runs
  normalise), edge labels (pipe and inline forms), direction
  TD/LR. Everything else - subgraphs, styles, quoted labels,
  reserved-word ids, chains, other diagram types - is unmodelled:
  it renders, the editor leaves it alone, and hovering it says
  "not editable in the diagram editor".
- **The bar IS the toolset - there is no Edit toggle** (revised
  after the report: "it seems odd to have an edit button - why not
  just display the toolset?"). A diagram's gestures live exactly as
  long as its bar does: reveal the bar (a click on the figure, or
  the palette's "Edit the selected diagram") and the picture is a
  canvas; dismiss it (Esc, a click outside the figure) and the
  gestures and their chrome go with it. The one inspector contract,
  with nothing extra to enter or leave.
- **Gestures** (while the bar is open):
  - Click selects a node or an edge; Delete removes it (a node's
    edges go with it). With nothing selected, Delete is a quiet
    no-op - never the document's block deletion. Delete and
    Backspace in the SOURCE pane are text editing, never the
    picture's. Esc on the picture dismisses the bar (the contract),
    which ends the gestures.
  - Drag a node onto another node: an elastic edge follows the
    cursor, `A --> B` on the drop. Onto empty canvas: a new node,
    connected - so every gesture on a node DOES something; there is
    no "failed move" feeling to apologise for.
  - Double-click a node renames its label in place; double-click an
    edge labels it (Enter commits, Esc cancels, a blur commits).
  - The bar's tools: add a node (the layout engine places it), flip
    the direction TD <-> LR. The standing hint says the vocabulary:
    drag node to node to connect; double-click renames.
  - A diagram whose picture has no gestures yet (a sequence, a pie,
    a flow bound to an edge table) keeps the toolset, disabled, and
    the hint becomes the reason - never an empty bar and never a
    button that lies about being available. Its source is below it
    on the page, so it is still fully editable.
- **The type is a control, and it names what the block is.** The bar
  leads with a type picker (Flowchart, Sequence, Class, State, Entity
  relationship, Pie chart, Gantt). The grammars do not convert - a
  sequence cannot become a pie - so switching type replaces the body
  with that type's starter and rewrites the opener, as ONE undo step;
  a half-converted body would be a parse error the reader has to clean
  up. The picture and the toolset follow immediately: a flowchart's
  gestures come back on, any other type's tools go disabled with the
  reason. Text in a grammar the picker does not name shows "As written"
  rather than claiming the first entry is what is there, and a diagram
  bound to an edge table (`flow=@edges`) has its picker disabled - its
  type is the animation's. The starters live in
  `src/render/diagram-types.ts` with the detection, headlessly
  (ADR-0005), and each type also has a palette entry ("Insert a
  Mermaid Sequence") so a block can be born as the type the author
  wants. The palette, not the Insert menu: that menu has no submenus
  and seven types would bury the rest of it.
- **Positions are the engine's.** Every commit re-renders through
  mermaid; the picture re-lays itself out. Hover titles carry the
  affordances ("double-click to rename; drag to another node to
  connect").
- **One undo step per gesture** ("connect two nodes", "add a node",
  "rename a node", "remove an edge", ...).
- **The source is on the page, not in the bar** (added after the
  first report: "the code block is in the toolbar and this feels
  inconsistent - all other code blocks keep the code on the doc").
  A diagram figure is its bar, its picture and a `pre.folio-code`
  pane under the picture holding the Mermaid text. The pane shows
  while the bar is open (the one inspector contract) and is an
  editable island inside the otherwise non-editable figure, like a
  comment's body: the toolbar holds controls, the document holds
  code. Typing syncs the model on every keystroke (the Markdown view
  follows) and redraws the picture after the same pause a drawn
  block's code edit uses. Enter is a LINE BREAK in the source, not a
  paragraph past the figure; Backspace there edits text, not the
  block (the figure is its own Backspace target). The newline is
  inserted by hand: in a `<pre>` both execCommand forms leave a
  `<br>` plus a newline, which reads back as two lines.
- **What is selected is visible, and what a drag will do is
  visible** (added after the same pass: "if you select a connector
  nothing indicates it is selected"):
  - A selected node keeps a dashed accent box around its own bbox.
  - A selected edge gets a fat accent halo UNDER its line (9 units,
    30% opacity, markers dropped) plus a crisp dashed accent line
    over it. A one-unit dashed clone exactly on a one-unit curve was
    the old mark, and it read as nothing at all.
  - A connect drag marks its source (the selection box) and the
    node it would land on (a solid 3-unit accent box,
    `data-diagram-sel="drop"`), and the picture takes the connect
    cursor (`figure.diagram-connecting`: crosshair on the canvas,
    copy over a node). Both marks are cleared on drop or Esc.
- **Chrome vs. selection.** Hover titles and a fat transparent hit
  echo over every edge (a two-unit curve cannot be clicked or
  hovered precisely; the echo carries the identity, under the nodes
  in stacking) are drawn ONCE per render - never on a selection
  change, or the echo would eat the click that started on it. The
  selection's marks are redrawn freely (`data-diagram-sel`: node,
  halo, edge, drop, ghost; chrome is `data-diagram-edit`). Neither
  ever reaches the model.
- **Edge labels** sit ON the line and steal its clicks; only
  labelled edges have one, and DOM order is not edge order, so the
  label takes the identity of the path passing nearest its centre.
- **Focus.** preventDefault on the picture's mousedown also cancels
  its focus: the editor re-focuses the figure, so the keyboard acts
  on the selection, not the document.

## What is NOT in v1

Structure gestures for sequence, class, state and the other mermaid
diagram types - they render, their type can be picked, and their text
is editable on the page, but the refusal message says they have no
gestures; per-type conversion between grammars; subgraph editing; chained edges
(`A --> B --> C` stays raw); graphviz DOT (ADR-0021 renders it; the
same interaction layer with a second grammar is the next PR).

## Acceptance

- `just lint`, `just test`, `just build` green; the pure module has
  round-trip and operation tests (tests/render/diagram-edit.test.ts).
- e2e (tests/e2e/diagram-editor.spec.ts): connect, grow-a-node,
  rename, label, delete, direction, palette entry, the sequence
  refusal, the quiet refusal, the type picker (one undo step, the
  palette's per-type inserts), the source pane on the page (typing
  redraws, Enter breaks the line, Backspace edits text), the
  selection halo and the drag's drop mark - AND the real WebKitGTK
  cases (tests/webkitgtk/diagram-editor-native.js for the pointer
  paths, diagram-source-native.js for real keys in the pane,
  diagram-type-native.js for the picker in the slotted bar).
- First-contact eval: evals/diagram-editor-first-contact.md.
