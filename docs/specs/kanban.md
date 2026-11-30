# Kanban boards

## Status: accepted (2026-11-30) - issue #189

## Decision

A kanban board is a GRABBED view of a dataset: the table's rows as
cards, one lane per lane-column value. No charting library does this
(Vega output is inert SVG), so the board is native DOM - and a
write-back figure first (docs/specs/interactive-figures.md):
dragging a card between lanes writes its lane cell, when the table
supports the move.

## Directive

```
::: kanban {#board}
source: @tasks
lane: status
card: task
order: rank
detail: [owner, target]
caption: "Sprint 42"
:::
```

- **source**: the dataset (@id).
- **lane**: the lane column - a single-`select` column. Its OPTIONS
  are the lanes, in their declared order (they are the board's
  shape, drawn even when empty); a cell value OUTSIDE the options
  gets its own lane after them, visibly (a cell typed in Markdown
  still has its lane). A BLANK lane cell hides the card - a blank
  is a gap, never a lane.
- **card**: the card title column.
- **order** (optional): a number column - cards sort by it within a
  lane (blanks last), else by the table's row order. The board never
  invents an order the table does not carry.
- **detail** (optional): columns shown muted on the card, " · "
  separated.
- **caption**: the figure caption.

## The move

- **Lane move**: drag a card onto another lane; mouseup writes the
  target lane's OPTION into the row's lane cell - the same path as a
  picker commit (the table's chip updates, history records one
  step, every dependent redraws). Esc during the drag cancels and
  writes nothing; a drop back on the card's own lane writes nothing.
- **"The table supports the move"**: the lane column must be a
  single-`select` column (a multi-select or text column cannot take
  one lane). A board that does not support the move renders its
  cards without a grab cursor and says why on hover - a quiet
  refusal, never an error and never a silent drop
  (interactive-figures.md).
- **Discoverability**: the hovered target lane lights (`.kb-over`),
  the dragged card fades (`.kb-dragging`). Intra-lane reorder is
  view-only in v1 (an `order` column sorts the cards; dragging
  within a lane writes nothing) - a follow-up writes order values,
  the same refusal rule as the lane move.

## Rendering

- Lanes sit side by side (`.kanban-lane`, quiet hairline columns),
  each with its name and card count; cards as small paper panels
  with the accent on their left edge. The board scrolls sideways
  when the page is too narrow for the lanes.
- The board is NOT a chart: no cross-filter linking, no readout. A
  table edit redraws it like any figure over the table
  (`refreshDependents`), and it prints exactly as it shows - a
  static grid of lanes and cards, no affordances.
- The figure follows the one-inspector contract
  (figure-inspectors.md): click the board to reveal its bar -
  source table, lane, card, order and detail columns, caption -
  edits are model writes that redraw in place and sync the source.
- Insert: palette "Insert a kanban board" takes the dataset at the
  caret's first single-select column as lanes and its first text
  column as card titles ("A kanban board needs a select column for
  its lanes and a text column for its cards" when there are none).

## Acceptance

- Unit: `tests/engine/kanban.test.ts` (lanes from options first,
  unexpected lane values, blanks hidden, order sorting, detail
  values, the select-column error) and `tests/engine/doc.test.ts`
  round-trip.
- e2e: `tests/e2e/kanban.spec.ts` (lanes and cards, the palette's
  insert, drag writes the cell and the source, undo, the multi-
  select refusal, the inspector, live redraw on a table edit).
- WebKitGTK: `tests/webkitgtk/kanban-native.js` (the drag writes
  the model in the real desktop webview).
- First-contact eval: `evals/kanban-first-contact.md`.
