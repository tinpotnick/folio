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
- Press Escape and confirm the document scrolled back to the
  drawing, whose picture and markup show the new rectangle and
  color.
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
- Escape (or the ✕) closes the app and returns to the drawing's
  figure in the document.
- The palette finds the command by "full-screen".
