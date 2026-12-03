# Diagrams and drawings

- Diagrams are Mermaid blocks: `::: mermaid {#id}` ... `:::` with
  the diagram source in between. They render as figures; edit the
  source in the Markdown view and switch back to re-render. Click a
  diagram to select it (it gets an outline) and press Backspace or
  Delete to remove it. Clicking a diagram, chart, or equation also
  opens its **inspector bar** - the Mermaid source, the chart's
  source/type/filter/sort/caption, or the LaTeX - editable in
  place, so you rarely need to drop to the Markdown view.
- A mermaid **flowchart** can also be edited right in the picture:
  the header's **Edit** button (or the palette's "edit the selected
  diagram") opens the structure editor. **Drag a node onto another
  node** to connect them (drop on empty space to grow a new,
  connected node), **double-click** a node or an edge to rename or
  label it, **Delete** removes the selection, and the tools add a
  node or flip the direction (TD <-> LR). The layout engine keeps
  the geometry - nothing moves a node, the picture re-lays itself
  out as you edit. **Esc** leaves; every change is one undo step.
  Other diagram kinds (sequences, styles) stay as text and say so
  on hover.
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
- **Editing an SVG drawing in place**: click the drawing, then
  its header's **Edit** button (or search "edit the selected
  drawing"); the button says **Done** while you are in it. The picture becomes the canvas: drag a shape to move
  it, drag a corner to resize, arrows nudge (Shift by more), Delete
  removes, and double-click a text to change its words. Drags and
  resizes snap to a grid. The shape buttons (a rectangle, a circle,
  a line, a T - hover for their names) add shapes, and the swatches paint with the theme's
  colours only - never fixed ones. Everything you do writes the
  drawing's markup (one undo step per gesture), so the Markdown
  source always shows what you moved. The dashed frame is the
  drawing's own edge - the canvas: drag its corner squares to make
  the canvas bigger or smaller, drag a side's square to grow it in
  one direction only, and **Fit canvas** grows it until every shape
  shows with breathing room (a shape that outgrew the frame is one
  click from coming back). **Esc** leaves the editor. Shapes the
  editor does not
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
  gradient between two chosen colours, an arrowhead marker, and a
  layers list (Ctrl+G groups the selection into a layer; each layer
  can be shown/hidden and locked; with two shapes selected, Intersect
  and Subtract combine them). Drag to draw a
  shape, the pen (B) clicks path nodes and drags curve handles
  (Enter ends), the node tool (N) drags a path's points and
  handles, double-click an edge to split it; drag shapes to move
  them, marquee to select several, arrows nudge, Delete removes,
  Ctrl+D duplicates. Every gesture writes the drawing's markup - one
  undo step - so the Markdown source and the page's figure follow
  what you drew. **Esc** or the ✕ returns you to the drawing in the
  document.
- **Sheet music**: a block tagged `abc` is a tune in
  [ABC notation](https://abcnotation.com), engraved as a score. Click
  it and press **Play** to hear it, through folio's own simple
  synthesizer (nothing is downloaded). Search "sheet music" in the
  palette to insert one.
- The *Drawings from text* example shows each kind.
