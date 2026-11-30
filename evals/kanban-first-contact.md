---
name: kanban-first-contact
feature: kanban
steps:
  - Open a document with a dataset that has a select column (a
    status, say) and a text column (a task name).
  - With the caret in the dataset, open the palette (Ctrl+K), search
    "kanban", and run "Insert a kanban board".
  - Look at the board: lanes named after the select column's
    options, one card per row with its task name.
  - Drag a card from one lane to another; look at the table's
    status cell for that row.
  - Press Ctrl+Z.
  - Click the board; in its bar, change the Detail columns to
    include the owner column; look at the card.
  - Edit a status cell in the table itself (the chip dropdown); look
    at the board.
expected:
  - The palette inserts a board of the dataset at the caret: one
    lane per option in the select column's declared order (empty
    options still show), one card per row whose status is set; a
    row with an empty status is not on the board; the Markdown
    source shows the kanban block with source, lane and card.
  - Dragging a card to another lane moves it on the board AND the
    table's status chip for that row changes to the target lane's
    option; the source shows the new value - no run button, no
    save step.
  - Ctrl+Z puts the card back in one step.
  - The board's bar edits it in place: Detail adds a muted line to
    each card; the source follows.
  - Editing the table's status cell moves the card on the board
    live.
  - Everything is findable by words a new user already knows: the
    palette finds it by "kanban", "board" or "status", and the
    Kanban boards help topic documents the drag.
---
