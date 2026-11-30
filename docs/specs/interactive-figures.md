# Interactive figures: write-back

## Status: accepted (2026-11-30)

## Decision

Some figures are GRABBED, not just read: a Gantt bar is dragged to
reschedule it, a kanban card is dragged to another lane, an SVG shape
is dragged to move it. One contract covers every such figure, so each
one adds only its own interaction - not its own rules.

## Contract

- **A drag is a MODEL WRITE, never view state.** Cross-filtering's
  selections are view-only; a write-back gesture edits the document
  through the same path as typing in a cell, and the Markdown source
  shows the change. If the figure is closed before a drag commits,
  nothing is written.
- **Undo works.** A committed drag is one undo step ("drag a Gantt
  bar" / "move a card"), grouped like a cell edit - a burst of drags
  on the same figure within the coalescing window is one step.
- **The figure stays a static render.** The SVG (or DOM) the figure
  produces is what print, PDF and every static host show - identical,
  with no handles and no affordances. Drag affordances are drawn by
  the interactive host on top of the figure, in the open document
  only. The golden tests never see them.
- **"The data supports the move" is a precondition, not an error.**
  Every write-back names the model cells it edits, and the figure
  shows handles only when those cells accept the write (a plain
  `date` column accepts a reschedule; a `formula` column does not; a
  grouped query's rows do not map back to source rows). When the
  data does not support the move, the figure renders WITHOUT handles
  and says why quietly on hover - it never takes the gesture and
  silently drops it, and never raises the error contract: the chart
  is right, its data just is not editable this way.
- **Imported data is writable.** An import is a materialized
  starting point, not a lock (ADR-0005: snapshot + metadata); a drag
  edits the snapshot like a typed cell does. Whether the data is
  still trustworthy afterwards is the author's editorial problem.
  (Follow-up candidate, not built: a per-table "untouched since
  import" signature that breaks the first time any cell edits.)
- **Snap, then commit.** A drag previews freely but commits on
  snapped values (a Gantt bar snaps to whole days; a kanban drop
  snaps to a lane). Pointerup commits, Esc during the drag cancels,
  and a canceled drag writes nothing.
- **Both engines, always.** Pointer handling diverges exactly where
  the engines disagree (shadow-root hit testing, event paths): every
  write-back feature ships a Chromium e2e case AND a native
  WebKitGTK case for its changed behavior (the engine matrix,
  AGENTS.md).
- **The one-inspector contract is untouched.** Write-back handles
  are not an inspector bar; clicking inside the figure still reveals
  the bar, and a drag must not reveal it mid-gesture (the bar's
  reveal shift is the bar-reveal scroll trap, docs/reviewers/
  ui-design.md).

## Figures under this contract

- **Gantt charts** (docs/specs/chart-rendering.md, "Gantt"): drag a
  bar's body to move it, an edge to extend it - both write the
  source table's date cells.
- **Kanban boards** (planned): drag a card between lanes - writes the
  lane cell when the lane column is a single-`select` column.
- **The SVG editor** (planned): direct manipulation of an `svg`
  block's shapes.
