# Diagrams and drawings

- Diagrams are Mermaid blocks: `::: mermaid {#id}` ... `:::` with
  the diagram source in between. They render as pictures; click one
  and its **source appears on the page, under the picture**, with
  the diagram's tools in the header - type in the source and the
  picture redraws, like any other code block, so you rarely need
  the Markdown view. Click a diagram to select it (it gets an
  outline) and press Backspace or Delete to remove it. A chart's or
  an equation's header carries its own controls (source, type,
  filter, caption, or the LaTeX), editable in place.
- A mermaid **flowchart** can also be edited right in the picture:
  the header's tools are already there - no Edit button to press.
  **Drag a node onto another node** to connect them (drop on empty
  space to grow a new, connected node), **double-click** a node or
  an edge to rename or label it, **Delete** removes the selection,
  and the tools add a node or flip the direction (TD <-> LR). The
  layout engine keeps the geometry - nothing moves a node, the
  picture re-lays itself out as you edit. **Esc** (or a click
  outside) dismisses the header and the tools with it; every change
  is one undo step.
- Every other kind - a sequence, a pie, a gantt, a class, a state, an
  entity relationship - is edited as **rows**: the header shows one of
  its statements at a time, with `< 2/3 >` to step through them, its
  own fields (a pie slice's name and value, a sequence's from/to and
  message, a gantt task's start and duration), **+** to add a row and
  **-** to delete the one on screen. Each change is one undo step and
  the picture follows. What the rows don't cover - a gantt's sections,
  a sequence's participants - is in the source under the picture,
  still the full editor.
  The header's **type picker** says what the block IS; choosing
  another type starts that type's own example (the grammars do not
  convert, so nothing half-converted is left behind) as one undo
  step. Search "mermaid sequence", "mermaid pie chart", "mermaid
  gantt" with Ctrl+K to insert a block born as that type - folio's
  own Gantt and pie charts are drawn from datasets instead.
- **The full-screen diagram app**: the header's expand button (corner
  arrows - the drawing app's icon), or search "open the selected
  diagram full-screen", opens the diagram in a window-sized editor:
  the same tools across the top, the picture filling the canvas at
  whatever size the window allows, and the Mermaid source as a column
  beside it, where typing redraws the picture. Every edit there is one
  undo step and lands in the document; **Esc** closes it and takes you
  back to the diagram on the page.
- Some code blocks draw a picture instead of showing code. The
  drawing is the figure; click it to see and edit its source (it
  redraws as you type).
- **Show** in a drawing's header chooses what the page shows: the
  **drawing** (its code when you click it), the **code**, or **both** -
  the picture with its code under it, for a document that teaches the
  code. Printing follows the choice. Search "show code" with Ctrl+K to
  reach it.
- **Graphviz**: a block tagged `dot` draws a graph laid out by
  [Graphviz](https://graphviz.org). List the nodes and edges
  (`a -> b`); Graphviz places them. Search "graphviz" in the palette
  to insert one. The theme sets its fonts and colours unless the
  graph sets its own.
- **Vega-Lite**: a block tagged `vega-lite` holds a
  [Vega-Lite](https://vega.github.io/vega-lite/) chart spec (JSON) for
  heatmaps, layered charts and small multiples. Write
  `"data": {"name": "@my-dataset"}` to chart a folio dataset; the chart
  follows the table as you edit it. Data from URLs is not allowed:
  documents work offline. Search "vega" in the palette to insert one.
- **SVG**: a block tagged `svg` is a hand-written drawing, shown as
  it is. Use `currentColor` (the page's ink) or the theme's colours,
  such as `var(--folio-accent)`, and it follows the theme and dark
  mode. Scripts and anything loaded from the internet are removed.
  Search "svg" in the palette to insert one.
- **Editing an SVG drawing in place**: click the drawing - that is
  the whole gesture (or search "edit the selected drawing"). Its
  tools appear in its header, the way a table's do, with no Edit
  button to press first. The picture becomes the canvas: drag a shape
  to move it, drag a corner to resize, arrows nudge (Shift by more),
  Delete removes, and double-click a text to change its words. Drags and
  resizes snap to a grid. The shape buttons (a rectangle, a circle,
  a line, a T - hover for their names) add shapes, and the swatches paint with the theme's
  colours only - never fixed ones. Everything you do writes the
  drawing's markup (one undo step per gesture), so the Markdown
  source always shows what you moved. The dashed frame is the
  drawing's own edge - the canvas: drag its corner squares to make
  the canvas bigger or smaller, drag a side's square to grow it in
  one direction only, and **Fit canvas** grows it until every shape
  shows with breathing room. Drag a shape past the frame and the
  frame grows to hold it, so nothing can be dragged off the paper and
  lost. **Rotate** (a quarter turn either way) and **flip**
  (horizontally or vertically) turn the selected shape about its own
  centre. **Esc** leaves the editor. Shapes the editor does not
  model (paths, gradients) stay as they are and say so on hover.
- **The full-screen drawing app**: the drawing's header's expand
  button (or search "open the selected drawing full-screen") opens
  the drawing in a full-screen drawing app, the way a table opens
  its dataset browser. There you get the tool row (select, node,
  rectangle, circle, ellipse, line, text, pen, pencil, polyline,
  polygon, pan - keys V N R C E L T B P Y O H), zoom (wheel, fit,
  100%), a grid-snap toggle, raise/lower and front/back ordering,
  and a side panel for fill and stroke with the theme's colours
  **and a colour picker for any colour you choose**, a linear
  gradient between two chosen colours, an arrowhead marker, and the
  rotate/flip pair (also in the drawing's own header). **Ctrl+G**
  groups the selection into an SVG `<g>` and the status line says so;
  Ctrl+Shift+G ungroups; with two shapes selected, Intersect and
  Subtract combine them. (SVG has no layers - only groups - so the
  app has no layers panel: it listed every group as a layer, which
  is not a thing to promise.) Drag to draw a
  shape, the pen (B) clicks path nodes and drags curve handles
  (Enter ends), the node tool (N) edits any shape's points: click a
  **path**, **polygon** or **polyline** (a path inside a group is fine,
  since the tool reaches in) and drag its points and curve handles;
  double-click an edge to split it. A rectangle, circle, ellipse or
  line has no points of its own, so the node tool first turns it into
  the same path - Inkscape's own gesture, one undo step, and the shape
  looks identical - then its corners are yours to drag. Drag shapes
  to move them, marquee to select several, arrows nudge, Delete
  removes,
  Ctrl+D duplicates. **Ctrl+C** copies the selected shapes and
  **Ctrl+V** pastes them - one grid step off and selected - while
  **Ctrl+X** cuts; SVG copied from another document pastes in too,
  and a copy goes onto the system clipboard as text, so shapes can be
  pasted elsewhere. **Ctrl+Z** and **Ctrl+Shift+Z** - or the two arrow
  buttons in the top row, which light when there is a step to take -
  step the drawing back and forward without leaving the app: it stays
  open where you were, at the same zoom. Hold **space** and drag to
  pan whatever tool is active (the middle button pans too), and the
  zoom keys are **+** and **-** (a step at a time), **0** (fit) and
  **1** (100%). Right-click a shape for its menu - cut, copy, paste,
  duplicate, delete, group and ungroup, the four arrange steps, rotate
  and flip - or right-click bare paper for paste, select all, fit and
  100%; the right-click picks the shape under it first, so the menu
  always acts on what you pointed at, and **Esc** closes the menu
  alone. Every gesture writes the drawing's markup - one undo step -
  so the Markdown source and the page's figure follow what you drew.
  **Esc** or the ✕ returns you to the drawing in the document.
- **Sheet music**: a block tagged `abc` is a tune in
  [ABC notation](https://abcnotation.com), engraved as a score. Click
  it and press **Play** to hear it, through folio's own simple
  synthesizer (nothing is downloaded). Search "sheet music" in the
  palette to insert one.
- The *Drawings from text* example shows each kind.
