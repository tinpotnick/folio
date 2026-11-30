# Kanban boards

A kanban board is a view of a dataset: the table's rows become cards
in a lane each, and dragging a card edits the table.

Insert one with "kanban" in the palette (Ctrl+K) while the caret is
in a dataset - the first select column becomes the lanes, the first
text column the card titles. Or type the directive:

```
::: kanban {#board}
source: @tasks
lane: status
card: task
caption: "Sprint 42"
:::
```

- **lane** is a select column: its options are the lanes, in their
  declared order. A task with an empty lane cell is not on the board.
- **card** names each card. **detail: [owner, target]** (optional)
  adds muted detail lines to the card. **order** (optional, a number
  column) sorts the cards within a lane.
- Drag a card to another lane and the row's lane cell changes with
  it - one undo step puts it back. A board whose lane column is not
  a single-select column will not drag; hovering a card says why.
- Click the board to edit it in place: the source table, the lane,
  card, order and detail columns, and the caption. The source
  Markdown follows every change.

The board is a figure like any other: it prints as it shows, and
editing the table redraws it live.
