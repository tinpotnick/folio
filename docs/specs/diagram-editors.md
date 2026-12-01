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
- **Gestures** (the bar's Edit button, or the palette's "Edit the
  selected diagram"; Esc leaves; a click outside the figure leaves):
  - Click selects a node or an edge; Delete removes it (a node's
    edges go with it). With nothing selected, Delete is a quiet
    no-op - never the document's block deletion.
  - Drag a node onto another node: an elastic edge follows the
    cursor, `A --> B` on the drop. Onto empty canvas: a new node,
    connected - so every gesture on a node DOES something; there is
    no "failed move" feeling to apologise for.
  - Double-click a node renames its label in place; double-click an
    edge labels it (Enter commits, Esc cancels, a blur commits).
  - The bar's tools: add a node (the layout engine places it), flip
    the direction TD <-> LR. The standing hint says the vocabulary:
    drag node to node to connect; double-click renames.
- **Positions are the engine's.** Every commit re-renders through
  mermaid; the picture re-lays itself out. Hover titles carry the
  affordances ("double-click to rename; drag to another node to
  connect").
- **One undo step per gesture** ("connect two nodes", "add a node",
  "rename a node", "remove an edge", ...).
- **Chrome vs. selection.** Hover titles and a fat transparent hit
  echo over every edge (a two-unit curve cannot be clicked or
  hovered precisely; the echo carries the identity, under the nodes
  in stacking) are drawn ONCE per render - never on a selection
  change, or the echo would eat the click that started on it. The
  selection's outline is redrawn freely (`data-diagram-sel`;
  chrome is `data-diagram-edit`). Neither ever reaches the model.
- **Edge labels** sit ON the line and steal its clicks; only
  labelled edges have one, and DOM order is not edge order, so the
  label takes the identity of the path passing nearest its centre.
- **Focus.** preventDefault on the picture's mousedown also cancels
  its focus: the editor re-focuses the figure, so the keyboard acts
  on the selection, not the document.

## What is NOT in v1

Sequence, class, state and the other mermaid diagram types (the
refusal message says so); subgraph editing; chained edges
(`A --> B --> C` stays raw); graphviz DOT (ADR-0021 renders it; the
same interaction layer with a second grammar is the next PR).

## Acceptance

- `just lint`, `just test`, `just build` green; the pure module has
  round-trip and operation tests (tests/render/diagram-edit.test.ts).
- e2e (tests/e2e/diagram-editor.spec.ts): connect, grow-a-node,
  rename, label, delete, direction, palette entry, the sequence
  refusal, the quiet refusal - AND the real WebKitGTK case
  (tests/webkitgtk/diagram-editor-native.js) for the pointer paths.
- First-contact eval: evals/diagram-editor-first-contact.md.
