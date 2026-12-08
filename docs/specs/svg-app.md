# The full-screen SVG drawing app

## Status: accepted (2026-12-02) - phase 1 implemented on vibe/svg-app-spec-9f1b93

## Decision

An SVG drawing (`svg`-tagged code block, spec: drawn-blocks.md) has a
second home besides the in-flow figure: a full-screen DRAWING APP,
opened the way a table opens its dataset browser
(docs/specs/dataset-browser.md). The in-flow figure stays a compact
view with the in-place editor (docs/specs/svg-editor.md); the app is
the dedicated surface for full-scale drawing work - the same
"document cites, app explores" split as tables. Like the dataset
browser it is NOT a modal and not a page: no backdrop, no card, no
desk - it owns the whole viewport, full-bleed, on the document's
paper. And like every write-back figure
(docs/specs/interactive-figures.md) the block's markup stays the
source of truth: every gesture is a model write that lands in the
Markdown, one undo step per gesture (docs/specs/undo-redo.md).

The tool set targets a competent vector drawing app (Inkscape-class).
SVG is vector, so the mapping is close; the two places it is NOT
close are called out below: path editing is real work, and boolean
operations have no native SVG answer.

No new dependency (ADR-0007): the app edits what the sanitizer
already keeps (src/render/svg-sanitize.ts), using DOMParser/Element
and plain geometry - the same pure-half/gesture split as the in-place
editor. The pure half lives in `src/render/svg-app.ts` (parse,
serialize, path geometry, transforms - no UI, runs headlessly,
tests/render/svg-app.test.ts); the gestures and the overlay live in
the component, next to `openDataset`.

## The surface (mirrors dataset-browser.md exactly)

- **Opening**: the figure bar's button (svg blocks), the palette's
  "Open the selected drawing full-screen", and the inspector - the
  same three doors the dataset browser has. Every user-visible action
  is also a command-palette entry and an in-app-help entry in the
  same commit (AGENTS.md definition of done).
- **Layout**: an overlay in the component's shadow root, sibling of
  the article (so structural sync never sees it). Full-bleed on
  `--folio-paper`; chrome rows on `--folio-surface`. Left: tool
  column (creation + editing tools, one active at a time). Top:
  toolbar rows (drawing name and its section, zoom controls and
  percentage, snap toggle, undo/redo, a ✕ close as window chrome).
  Right: context panel (fill & stroke, transform, text) that changes
  with the tool and the selection. Bottom: status line (element
  count, selection info, cursor position in viewBox units). The
  center is the canvas: the drawing, host-drawn selection outlines,
  handles and guides on top - never in the markup. The canvas frame
  is the viewBox boundary, drawn dashed and muted as in the in-place
  editor. Bars wrap at narrow widths, never overflowing the window.
- **Closing**: ✕ or Esc closes and scrolls the document back to the
  drawing's figure (the dataset browser's "way back"); a document
  reload closes without the scroll. The surface never prints (hidden
  in `@media print`).
- **The in-flow figure is unchanged**: the static render, the golden
  tests, print/PDF never see the app's affordances. Re-entering the
  in-place editor and the app share one model, so edits in either are
  visible in the other.

## The view (view state only - never written to the model)

- Pan: hand tool, space-drag (space held pans whatever tool is
  active), middle-drag. Zoom: wheel about the cursor, the head row's
  - / + / fit / 100% buttons, and their keys - `-` and `+` step by
  1.25 about the viewport's centre, `0` fits, `1` is 100%. Not built
  yet, though earlier drafts named them: a zoom box,
  zoom-to-selection, rulers, and a toggleable grid overlay with smart
  guides (the snap toggle governs snapping only - the canvas frame
  itself is the grid's only visible form).
- Canvas frame: resizable by its corners/side-midpoints exactly as
  in the in-place editor (grid-snapped viewBox write, `width`
  rescaled to keep on-screen scale); Fit canvas grows the viewBox
  over outgrown content with a tenth-of-the-drawing margin. **The
  paper grows** (decided 2026-12-07): a drag or a nudge that would
  take a shape past the viewBox expands the viewBox to hold it, in
  the same undo step as the move, so nothing can be dragged off the
  page and lost. (The alternative - clipping, and a Fit canvas click
  to recover - was the bug report: "I moved an object off the paper
  and it is gone".)

## The tools

One active tool at a time, keyboard-first, icons in the toolbar's
language (aria-hidden SVG with names on hover, as in the in-place
editor).

**Selection**

- Selector: click selects (topmost), marquee (rubber-band drag with
  nothing under the cursor) multi-selects; Shift toggles in/out of
  the selection. Drag moves the selection; arrows nudge 1 unit
  (Shift 8), Delete/Backspace removes, Ctrl+D duplicates, Ctrl+A
  selects all. Drags preview freely and commit on pointerup,
  grid-snapped; Esc mid-drag cancels and writes nothing.
- Node tool: edits `path` (and `polygon`/`polyline`) points - shows
  nodes and bezier control handles, drags them, adds/deletes/splits
  nodes, converts line↔curve segments. This is the Inkscape-defining
  tool and the biggest pure-half chunk.
  - A polygon's or polyline's corner points ARE nodes: they read from
    and write back to `points` (never a `d` the markup does not have),
    and a drag restores that attribute between frames, so the preview
    cannot compound (2026-12-08 fix: a polygon's points ran away).
  - **The tool reaches into groups**: a group is one shape to the
    selector, but its paths are what the node tool edits, and a click
    inside a group used to select the group and show no points at all -
    which is why the tool "did nothing" on the sample drawing, where
    every shape sits in a `<g>`. The click picks the topmost
    path/polygon/polyline under the pointer, at any depth.
  - **It edits any shape you draw, giving it a path first**: a rect,
    circle, ellipse or line has its own geometry, not nodes, so a click
    with the node tool converts it to the equivalent `<path>` and shows
    its points - Inkscape's own gesture. One undo step, and the
    conversion keeps every attribute but the geometry (fill, stroke,
    transform, markers), so the drawing does not change appearance.
    Curves stay editable: a rounded rect's corners and a circle's four
    quarters convert to cubic handles, because arcs are unmodelled.
    The status line says what happened ("The rect is a path now - drag
    its points (Ctrl+Z puts the rect back)"), and choosing the tool
    says what it will do. A `text` keeps its own editor and a `g` is
    not geometry, so those two answer why instead of converting.
    (2026-12-08 report, twice: "Node (N) still doesn't appear to do
    anything" - the tool refused every rect, which is what a first
    drawing is made of, so the refusal was the whole experience.)

**Creation** (each inserts at the center of the visible area,
snapped, selected, with default styling)

- Rect, ellipse, line (drag-to-draw) - the in-place editor's shapes.
- Polyline and polygon (click per vertex, Enter/double-click/Esc to
  finish), bezier pen (click-click for corners, drag for curve
  handles), freehand pencil (drag, simplified to a `path`), text.
- Star/polygon and spiral: nice-to-have, later phase.

**Arrange and transform**

- Z-order: raise/lower one step, to front/back - reorders elements in
  the markup (one undo step).
- Group/ungroup into `<g>` (carrying a `transform`), lock/unlock.
- Rotate/scale/flip via the `transform` attribute: the side panel's
  **Transform** group rotates the selection a quarter turn either way
  and flips it horizontally or vertically, about the selection's own
  centre - the same four buttons the figure's bar carries (one
  implementation, both homes), prepending to each element's existing
  `transform`, so the markup stays the model and one click is one
  undo step. A numeric transform panel (precise x, y, width, height,
  rotation) is a later phase.

**Fill & stroke panel** (applies to the selection)

- Fill and stroke color with opacity, stroke width, dash pattern,
  line cap/join, markers (arrowheads via `marker` in `defs`).
- **Color policy (decided 2026-12-02)**: the in-place editor writes
  theme tokens only (`var(--folio-*)`), per ADR-0002's
  semantic-Markdown rule. The app offers BOTH: the theme token
  swatches AND a free color picker (`<input type="color">`), and a
  chosen literal color (e.g. `#ff8800`) is written verbatim - user
  choice of colors is a hard requirement of the app. The in-place
  editor's swatch row stays token-only. Recorded here as the
  explicit amendment to svg-editor.md's swatch rule.
- Gradients/patterns in `defs` render untouched today; editing
  gradient stops is a later phase.

**Text panel** - font family (the bundled open fonts, ADR-0017),
size, weight, style, anchor, alignment; double-click a `text` edits
its string in place (Enter commits, Esc cancels), as in the in-place
editor.

**Layers** - SVG has no layers, only groups; a layers panel would be
a projection over named `<g>` elements (`id`/`aria-label`). The
phase-3 panel that shipped listed EVERY top-level `<g>` as a "Layer
N" - including the styling groups of a hand-written drawing - so the
feature read as something SVG does not have, and Ctrl+G appeared to
"make a layer" (2026-12-07 report). **The panel is removed** until
layers have a model of their own (an explicit `+ New layer` that wraps
the selection in a marked top-level group, and plain groups that stay
groups). Grouping stays and says what it did in the status line
("Grouped 2 shapes"), which is what makes it discoverable in the
panel's absence. Visibility and lock go with the panel; they return
with it.

**Path operations** - SVG has no native booleans. Non-destructive
first: union/intersection/difference via `clipPath`/`mask` (both
survive the sanitizer). True computational booleans are deferred -
they would need a geometry dependency, which ADR-0007 rejects.

**History and clipboard** - undo/redo per docs/specs/undo-redo.md,
coalesced like a typing burst; cut/copy/paste of elements inside the
app. Paste of external SVG markup goes through the same sanitizer as
any svg block.

**Undo/redo inside the app** - Ctrl+Z and Ctrl+Shift+Z (Ctrl+Y) step
the drawing back and forward while the app is open, and the top row
carries the same pair as buttons, disabled when there is nothing to
take (the host's toolbar pair is behind the overlay). The step's
re-render must not end the app: the app re-opens on its block with
its view (scale, pan) intact, so the drawing stays where the user was
looking - a step that closes the app reads as "undo does nothing". A
selection whose element the step removed is dropped; the rest of the
selection survives. With no steps of its own, the app's undo reaches
the document's history, because it is the host's history.

**The app's clipboard is shapes, not text** - Ctrl+C copies the
selection's markup with nothing of the editor's own in it (no
`data-svg-*`, no handles), Ctrl+X copies then removes in one step,
Ctrl+V pastes the copy one grid step off its old place and selects
it, as one undo step. The three steps are also palette commands
("Copy/Cut the selected shapes (drawing app)", "Paste shapes into the
drawing (drawing app)"), so they are findable by words as well as by
key. A paste also takes SVG text from the system clipboard (best
effort: the browser may withhold the permission) through the same
sanitizer as any svg block - what the sanitizer would not keep is not
inserted, and elements the app does not model are dropped rather than
half-inserted. The copied markup goes onto the system clipboard as
text on a copy, so shapes can be pasted into another document.

**Every key the help names works** - V N R C E L T B P Y O H (tools),
Esc (cancel a draft, then close), Enter (finish a pen/polyline
draft), Delete/Backspace, arrows (Shift = one grid step), Ctrl+A,
Ctrl+D, Ctrl+G/Ctrl+Shift+G, Ctrl+Z/Ctrl+Shift+Z/Ctrl+Y, Ctrl+C/X/V,
`+`/`-`/`0`/`1`, and space for the pan. tests/e2e/svg-app.spec.ts
walks the whole map in one case (2026-12-08: Ctrl+C did nothing - the
app had no clipboard at all).

## The menu (right-click)

Right-clicking the canvas opens the drawing's own menu, the same
`.folio-menu` the document's right-click uses (docs/specs/
context-menu.md) - inside the app the app's menu wins over the
document's, because the paper is the canvas while it is open. It acts
on **what the pointer is on**: a right-click on a shape outside the
selection selects that shape first, so "Delete" can never mean
"whatever was selected a moment ago".

- On a shape or a selection: Cut / Copy / Paste / Duplicate, Delete,
  Group / Ungroup, arrange (bring to front, raise one step, lower one
  step, send to back), rotate 90° either way and flip horizontally or
  vertically - then the canvas rows.
- On bare paper: Paste, Select all, Fit canvas, Zoom to 100% (the
  clipboard and the view are the only things a right-click there can
  mean).
- Every row that has a key shows it; a row that cannot run is disabled
  and its title says why ("Select two or more shapes to group"), so a
  greyed row is never a mystery.
- Each row is the same implementation as its key and its button - the
  menu is a second door to one action, never a second action.
- It closes on Escape (which closes the menu and NOT the app - the
  menu is the most transient thing on screen), on a press on the
  canvas, on a press outside, and when the app closes.

## Vocabulary and serialization

- **Editable** grows from the in-place set `{rect, circle, ellipse,
line, text}` to add `path`, `polyline`, `polygon`, `g` (and `text`
  with `tspan`). Everything else (gradients, `defs`, `use`, images,
  unmodelled markup) RENDERS but is not grabbable: a quiet hover title
  says "not editable in the drawing app" - never an error, never a
  silent drop. Unmodelled elements survive every edit untouched,
  byte-identical.
- **Serialization** is the in-place editor's canonical form, extended:
  2-space indent, one element per line, `text` inline, modelled
  elements with geometry first then paint in a fixed attribute
  order, everything else in source order; whitespace-only text
  dropped; idempotent (canon(canon(x)) === canon(x), unit-tested).
  Path `d` is normalized (absolute commands, numbers without float
  noise via the existing `num()`), idempotently.
- **Sanitizer invariant**: the app may only ever WRITE markup that
  `sanitizeSvg` keeps - no scripts, no handlers, no `foreignObject`,
  no external references.

## Phasing

1. **Surface + view + selection + creation (rect/circle/ellipse/line/
   text) + arrange (z-order) + fill/stroke panel with theme tokens
   AND the free color picker** - IMPLEMENTED (phase 1): overlay,
   pan/zoom/fit, marquee, drag-move/resize, nudge/delete/duplicate,
   palette + help entries.
2. **Path editing** - IMPLEMENTED (phase 2): pen (click nodes, drag
   curve handles), pencil (freehand, simplified), polyline/polygon,
   and the node tool (drag anchors/handles, double-click an edge to
   split, Esc cancels); path `d` parses to a node model and writes
   back in canonical absolute form (M/L/C/Z; H/V/S/Q/T normalize;
   arcs stay unmodelled and uneditable). Pure half:
   `src/render/svg-path.ts`.
3. **Layers (groups), gradients, markers, clip-path booleans** -
   IMPLEMENTED (phase 3): Ctrl+G/Ctrl+Shift+G group/ungroup; the
   ~~layers panel lists top-level `<g>` elements~~ (REMOVED 2026-12-07,
   see "Layers" above: a group is not a layer); the fill panel adds a
   linear gradient between two chosen colors (defs);
   the stroke panel adds an arrowhead marker (defs); with two shapes
   selected, Intersect (clipPath) and Subtract (mask) apply
   non-destructively - the second shape is hidden, not deleted, so
   one undo restores it. True boolean UNION has no native SVG answer
   and stays deferred (as with real booleans).

## The bar's tools (the in-flow figure)

The drawing's own bar presents its tools the way every inspector does
(docs/specs/figure-inspectors.md, and the diagram bar before it): a
press inside the drawing reveals the bar and arms the in-place editor,
so the shape buttons, the fill/stroke swatches, Fit canvas and the
rotate/flip pair are simply present - no Edit button, no Done. The
buttons size to their icons; the full-screen door no longer wears the
bar's dropdown-stretch rule (2026-12-07: "the full screen button is
very wide").

## Acceptance

- Open an SVG drawing full-screen from the figure bar, the palette
  and the inspector; ✕ and Esc both close onto the drawing's figure
  in the document; a reload closes quietly; nothing prints.
- Draw a rect by drag: markup, Markdown source and the in-flow
  figure all show it; one undo removes it; Esc mid-drag writes
  nothing. The same for ellipse, line, text.
- Marquee-select two shapes, move them together, raise one to front:
  each is one undo step reaching the source; unmodelled elements
  (e.g. a hand-written `path` before phase 2) are byte-unchanged.
- Phase 2: draw a bezier curve with the pen, edit its handles with
  the node tool, convert a segment line↔curve: the `d` is normalized
  and idempotent, every gesture one undo step.
- With the node tool, click a rect, circle, ellipse or line: it becomes
  the equivalent path (its paint, transform and markers unchanged),
  its corners are draggable, and one undo gives the shape back.
- Recolor a shape with a literal color from the fill panel; the
  in-place editor still offers tokens only.
- Right-click a shape: the menu selects it and offers Cut/Copy/Paste/
  Duplicate, Delete, Group/Ungroup, the four arrange steps and the
  four transforms; on bare paper it offers Paste, Select all, Fit
  canvas and Zoom to 100%. Escape closes the menu and leaves the app
  open; a press on the canvas closes it without acting.
- Copy a shape (Ctrl+C), paste it (Ctrl+V): a second copy one grid
  step off, selected, in the markup; Ctrl+X removes the selection in
  the same step; one undo puts each back. An SVG snippet pasted in
  from elsewhere contributes only what the sanitizer keeps.
- Zoom/pan never touch the markup; the viewBox frame resize and Fit
  canvas write grid-snapped viewBoxes as in the in-place editor, and a
  drag that leaves the viewBox grows it instead of losing the shape.
- Rotate/flip a selection from the panel or the bar: the markup gains
  one `transform`, the picture turns about the selection's centre, and
  one undo takes it back.
- The e2e case AND the real WebKitGTK case both pass (the drag and
  node-handle paths diverge exactly where the engines do - AGENTS.md
  engine matrix).
- First-contact eval: an agent playing a new user opens a drawing
  full-screen and draws a shape using only visible affordances.
