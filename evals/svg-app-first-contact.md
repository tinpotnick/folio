---

name: svg-app-first-contact
feature: svg-app
steps:

- Start the demo host. Switch to the Markdown view, replace the
  document with one holding an `svg` code block (a small drawing
  with one rect), and switch back to the document view.
- Click the drawing, then click the expand button in its header
  bar (hover: "Open the drawing full-screen").
- In the app, click the rectangle tool (or press R) and drag a
  rectangle on the canvas.
- Click the select tool (V), click the new rectangle, and pick a
  color for its fill in the side panel - either a theme swatch or
  the color picker with any color.
- Press N (the node tool) and click that rectangle: it becomes a path
  with four draggable corners. Drag one corner, then press Ctrl+Z twice
  (the drag, then the conversion) to get the rectangle back.
- Press Escape and confirm the document scrolled back to the
  drawing, whose picture and markup show the new rectangle and
  color.
- Select the new rectangle and press Ctrl+C, then Ctrl+V; press
  Ctrl+Z once (or the top row's undo arrow) to take the paste back.
- Hold space and drag on the canvas to pan; press 0 to fit, 1 for
  100%, then + and - once each.
- Right-click a shape: the menu opens on it. Take "Rotate 90°
  clockwise", then undo it; right-click again and press Escape (the
  menu closes, the app stays).
- Also open the app from the command palette: click the drawing,
  press Ctrl+K, type "full-screen", and press Enter.
  expected:
- The drawing opens as a full-screen app (no modal card, no dimmed
  backdrop), naming the drawing and the section it lives in, with
  a tool row, zoom controls, and a side panel.
- Dragging with the rectangle tool draws a snapped rectangle; the
  Markdown source (Markdown view) shows the new `<rect>`; one Ctrl+Z
  removes it and the app stays open where it was, at the same zoom
  (its top row's undo/redo buttons light up and back).
- The fill panel offers the theme colors AND a color picker; a
  chosen color (e.g. #ff8800) is written literally into the markup
  and shown in the page's figure.
- The node tool does something on the very first click: a shape
  without points (rect, circle, ellipse, line) is converted to the
  equivalent path and its corners appear, the status line saying so;
  undoing the conversion restores the original element.
- Ctrl+C then Ctrl+V leaves a second copy of the shape a grid step
  off, selected, in the markup; Ctrl+X removes a selection; the
  palette finds the same three steps by "copy shapes", "cut shapes"
  and "paste shapes".
- Space-drag pans without drawing; 0 fits the canvas, 1 gives 100%,
  + and - step the zoom.
- Right-clicking a shape selects it and opens a menu of cut, copy,
  paste, duplicate, delete, group/ungroup, arrange and the rotate/flip
  steps, each showing its key; on bare paper the menu offers paste,
  select all, fit and 100%. Escape closes the menu and leaves the app
  open.
- Escape (or the ✕) closes the app and returns to the drawing's
  figure in the document.
- The palette finds the command by "full-screen".
