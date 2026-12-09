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
- **Two toolsets, one bar: gestures or rows.** A flowchart is edited
  in its picture (below). Every other type is edited as its ROWS: one
  row per statement, the type's own fields, in the bar (revised after
  the report: "can we add tools for all chart types now" - the tools a
  sequence or a pie can have are its statements, not drags, because the
  layout engine owns their geometry). The two sets are exclusive: the
  flowchart's buttons step aside for a type's rows rather than sit
  there disabled, and a flow bound to an edge table keeps the gestures
  disabled with its reason (it is the table's animation).
- **The rows editor** (spec: `src/render/diagram-rows.ts`, pure and
  headless, ADR-0005):
  - One row at a time, with a stepper (`< 2/3 >`): a pie of twenty
    slices must not become a wall of inputs, and the row's fields take
    the bar's second line whole (they were unreadable slivers packed
    beside the type picker).
  - The fields are the type's own - a pie's slice name and value, a
    sequence's from/to/message, a gantt's task/start/duration, a
    state's from/to/on, an entity relationship's left/cardinality/
    right/label, a class's from/to/label. What the row does not model
    is preserved: an arrow (`-->>`, `<|--`), a gantt task's id (another
    task chains onto it with `after a1`).
  - `+` appends a row of the type's own shape after the last one and
    steps to it; `-` deletes the row being shown. A new gantt task
    chains onto the id above it, or dates itself with the document's
    day when there is nothing above.
  - Every field commits on blur or Enter as ONE undo step: the model
    follows, the source pane under the picture follows, the picture
    redraws. Nothing here is a mode - the rows live as long as the bar.
  - What the rows do not cover (a gantt's `title`/`dateFormat`/
    `section`, a sequence's `participant`, a class's members) stays in
    the text, in place, byte-identical: the source pane is still the
    full editor, and the hint says so.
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
  - A diagram whose picture has no gestures (a sequence, a pie, a flow
    bound to an edge table) never sits behind a dead toolset: its rows
    take the bar's tools, or - for a flow - the gestures stay disabled
    with the reason. Its source is below it on the page either way.
  - The palette reaches the bar's own actions: "Add a row to the
    diagram" and "Delete the row the diagram's bar shows".
- **The full-screen diagram app** (spec: diagram-app.md): the bar's
  corner-arrows button opens the same figure window-sized - the tools
  across the top, the picture filling the canvas, the source as a
  column beside it. Everything here holds there unchanged: the app
  mounts this figure, not a second editor.
- **The bar's layout: one line, one control height** (added after the
  report: "the buttons don't align well... the tools are cramped on one
  line"). The type picker, the gesture buttons and the row steppers are
  all one control height on one baseline, and the standing hint closes
  the first line: right-aligned, it ellipsizes before any tool shrinks,
  so the tools never lose their labels to it. The rows, when a type has
  them, own the second line at the bar's full width. A morphed bar is
  slotted into the host's panel, outside the shadow root, so the panel
  carries these rules for it (index.html) - the theme's copy
  (src/render/theme.ts) covers the bar while it still sits in the
  figure, and the two are kept in step.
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

A picture-level editor for the other types (their layout is mermaid's,
so their editor is the row list); editing a diagram's own metadata
lines (a gantt's sections, a sequence's participants, a class's
members) from the bar - those are the source pane's; drag to reorder a
row (the ids and the picture follow the text, not the other way
round); per-type conversion between grammars; subgraph editing; chained edges
(`A --> B --> C` stays raw); graphviz DOT (ADR-0021 renders it; the
same interaction layer with a second grammar is the next PR).

## Acceptance

- `just lint`, `just test`, `just build` green; the pure module has
  round-trip and operation tests (tests/render/diagram-edit.test.ts).
- e2e (tests/e2e/diagram-editor.spec.ts): connect, grow-a-node,
  rename, label, delete, direction, palette entry, the sequence
  refusal, the quiet refusal, the type picker (one undo step, the
  palette's per-type inserts), the rows editor (fields, stepper, add,
  delete, one undo step; a sequence's messages and a gantt's chained
  tasks), every type rendering its own picture, the source pane on the
  page (typing redraws, Enter breaks the line, Backspace edits text),
  the bar's layout (one control height, one baseline, the rows on their
  own line), the selection halo and the drag's drop mark - AND the real WebKitGTK
  cases (tests/webkitgtk/diagram-editor-native.js for the pointer
  paths, diagram-source-native.js for real keys in the pane,
  diagram-type-native.js for the picker and a typed row field in the
  slotted bar).
- First-contact eval: evals/diagram-editor-first-contact.md.
