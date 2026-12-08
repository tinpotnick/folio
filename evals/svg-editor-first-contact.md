---
name: svg-editor-first-contact
feature: svg-editor
steps:
  - Open the palette (Ctrl+K), search "svg", and run "Insert an SVG
    drawing"; look at the drawing it inserts.
  - Click the drawing itself - no button to press first.
  - Drag the drawing's circle to another spot; look at the drawing's
    code (click it - the code shows while the header is open).
  - Press Ctrl+Z.
  - Drag the rectangle's bottom-right corner handle to make it
    bigger; check the code again.
  - With the circle selected, click an accent swatch in the header;
    check the code.
  - Click the shape button whose hover name says "text", then
    double-click the new text and change its words.
  - Select the circle again and click the header's rotate button
    (its hover name says "Rotate 90 degrees clockwise"); then drag the
    circle past the drawing's dashed edge.
  - Press Esc, then check the Markdown source view.
expected:
  - The palette inserts a drawing with a rectangle, a circle and a
    "Hello" text; no run button, no save step.
  - The click outlines the figure, focuses it, and the header shows
    the shape buttons, the fill/stroke swatches, Fit canvas and the
    rotate/flip pair - there is no Edit button and no Done state.
  - Dragging the circle moves it in the picture AND the code shows
    the circle's new cx/cy on a grid position; one Ctrl+Z puts it
    back.
  - Resizing by the corner changes the rectangle's width and height
    in the code; the picture follows.
  - The swatch writes fill="var(--folio-accent)" - a theme colour,
    never a fixed one - and the code shows it.
  - "+ Text" adds a text shape; double-clicking it edits its words
    in place, and the code shows the new string.
  - Rotating writes one transform on the circle and turns it about
    its own centre; dragging it past the edge grows the drawing's
    viewBox instead of losing the shape (nothing disappears).
  - Esc leaves the editor (the outline goes); the Markdown source
    shows the drawing's markup with every change made.
  - Everything is findable by words a new user already knows: the
    palette finds it by "edit", "drawing" or "svg", and the Diagrams
    and drawings help topic documents the editor.
---
