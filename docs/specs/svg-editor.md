# The SVG drawing editor

## Status: accepted (2026-11-30)

## Decision

An SVG drawing (`svg`-tagged code block, spec: drawn-blocks.md) is
EDITABLE IN PLACE: the picture is the canvas, the code block stays
the source of truth. It is a write-back figure
(docs/specs/interactive-figures.md) whose model write is the block's
own markup: every gesture goes through the same path as typing in a
cell, and the Markdown source shows the change. The point of the
vocabulary below is that it needs NO new dependency (ADR-0007) - the
editor edits what the sanitizer already keeps.

## Entering and leaving

- **A click inside the drawing is the whole gesture** (the one
  inspector contract, docs/specs/figure-inspectors.md): the press
  reveals the bar AND arms the editor, so the shape buttons, the
  swatches, Fit canvas and rotate/flip are simply there - there is no
  Edit mode to enter first, and no Done to leave by. (The button that
  did both was the odd one out among the figures' bars; it is gone.)
  The palette's **Edit the selected drawing** opens the same state for
  the drawing at the caret, the one last clicked, or the one the bar
  has armed (or says why not, like every palette command).
- **Esc leaves** (the inspector contract), and so does a click outside
  the figure; the bar goes home into the figure. While the drawing is
  armed it owns the keys wherever the last press landed - arrows
  nudge, Delete removes, Esc leaves - except in a text field (the
  in-place text edit keeps its own keys).
- The static render is unchanged: handles, the selection outline and
  the swatch row are drawn by the host on top of the picture, never
  in the markup, and print/PDF/every static host never see them. The
  golden tests never see them either.
- **The canvas frame**: while editing, the host draws the viewBox's
  own boundary as a dashed, muted frame. The canvas is thus always
  visible and never mistaken for a shape - a near-canvas shape's
  handles are obviously not the picture's edge. A shape dragged past
  the frame is never lost: the frame (the viewBox) GROWS to hold it,
  grid-snapped with an 8-unit margin and rescaling `width` so the
  picture keeps its on-screen scale - the same growth Fit canvas
  makes, on the edge the shape reached.
- **The bar wraps.** The editor's controls (shape buttons, swatches,
  Fit canvas, rotate/flip) wrap onto further rows in the header,
  exactly like the crop bar's, so no window width pushes the page
  wider than its window. Each button sizes to its icon: the
  full-screen door no longer wears the dropdown stretch rule.

## The vocabulary

**Editable:** `rect`, `circle`, `ellipse`, `line`, `text` - the shapes
the editor can read AND write back. Everything else (paths,
gradients, `defs`, groups, `use`, images) RENDERS but is not
grabbable: a quiet hover title says "not editable in the drawing
editor" (the contract's precondition, never an error, never a silent
drop). Unmodelled elements survive every edit untouched.

## Gestures (each one undo step, coalesced like a typing burst)

- **Drag** a shape to move it. Drags preview freely and commit on
  pointerup, snapped to an 8-unit viewBox grid (snap-then-commit; a
  document without a viewBox snaps in its pixel space). Esc during a
  drag cancels and writes nothing.
- **Handles** resize: four corners for `rect`/`ellipse`, the two
  endpoints for `line`. Resizing snaps to the same grid.
- **Keyboard**: arrows nudge the selection by 1 viewBox unit (Shift
  by 8, un-snapped - the keyboard is for fine placement), Delete or
  Backspace removes it.
- **Double-click** a `text` element to edit its string in place
  (Enter commits, Esc cancels).
- **Swatches** for fill and stroke, theme tokens only - accent, ink,
  muted, paper, or none - written as `var(--folio-*)` or a removed
  attribute. Never a literal colour: Markdown is semantic, style
  lives in themes. `stroke-width` keeps the shape's own.
- **Add shapes**: the swatch row's icon buttons (`rect`, `circle`,
  `line`, `text`) insert a default-styled shape at the centre of the
  visible area, snapped, selected - so a new drawing can be built
  without ever seeing code.
- **The canvas itself is grabbable**: the frame's corners (both
  axes, the opposite corner anchored) and its side midpoints (one
  axis) resize the viewBox - snapped to the grid, one undo step
  ("resize the canvas"), Esc cancels. The handles are squares that
  keep their screen size whatever the drawing's scale (a shrunken
  drawing gets no smaller handles), and the picture's own `width`,
  when it carries one, is rescaled with it, so the drawing keeps its
  on-screen scale instead of zooming as the canvas grows.
- **Fit canvas** grows the viewBox to the smallest grid-aligned box
  holding the canvas and every shape, plus breathing room: a
  grid-snapped margin of a tenth of the drawing on every side. Grown
  only, so nothing is ever hidden and a second click is a quiet
  no-op; a drawing that fills the canvas visibly gains room on the
  first. It is the one-click recovery for a shape dragged or resized
  past the frame.

## Serialization (the canonical form)

The editor regenerates the block's markup on every commit:

- 2-space indent, one element per line, `text` content inline.
- Modelled shapes carry their geometry first, then paint, in a fixed
  attribute order; everything else keeps its own attributes in source
  order, verbatim.
- Whitespace-only text between elements is dropped (it was
  pretty-printing, never content).
- **Idempotent:** formatting formatted output changes nothing
  (canon(canon(x)) === canon(x)) - unit-tested, so a second edit
  never rewrites what the first left alone.

## Acceptance

- Insert an SVG drawing (palette), enter edit mode, add a shape: the
  markup, the Markdown source and the picture all show it; one undo
  removes it.
- Drag a rect: the markup's `x`/`y` are grid-snapped, the source
  follows, and one undo restores the position. Esc mid-drag writes
  nothing.
- Resize by handle, nudge by arrows, delete, edit text, recolour from
  the swatches: each is one undo step and reaches the source.
- A `path` renders but is not grabbable and says why on hover; after
  any edit it is byte-unchanged.
- While editing, the viewBox's boundary shows as a host-drawn dashed
  frame that never reaches the markup; at a narrow window the
  header's controls wrap instead of overflowing the page.
- Dragging a frame corner writes a grid-snapped `viewBox` (with the
  width rescaled to keep the drawing's scale); Fit canvas grows the
  viewBox over a shape that outgrew it and leaves a tenth-of-the-
  drawing margin; each is one undo step.
- The e2e case AND the real WebKitGTK case both pass (the drag path
  diverges exactly where the engines do).
