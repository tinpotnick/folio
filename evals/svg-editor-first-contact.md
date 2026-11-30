---
name: svg-editor-first-contact
feature: svg-editor
steps:
  - Open the palette (Ctrl+K), search "svg", and run "Insert an SVG
    drawing"; look at the drawing it inserts.
  - Click the drawing, then the "Edit" button in its header.
  - Drag the drawing's circle to another spot; look at the drawing's
    code (click it - the code shows while the header is open).
  - Press Ctrl+Z.
  - Drag the rectangle's bottom-right corner handle to make it
    bigger; check the code again.
  - With the circle selected, click an accent swatch in the header;
    check the code.
  - Click the shape button whose hover name says "text", then
    double-click the new text and change its words.
  - Press Esc, then check the Markdown source view.
expected:
  - The palette inserts a drawing with a rectangle, a circle and a
    "Hello" text; no run button, no save step.
  - "Edit" outlines the figure and focuses it, and the button says
    "Done"; the code and the swatch/shape controls show in the header.
  - Dragging the circle moves it in the picture AND the code shows
    the circle's new cx/cy on a grid position; one Ctrl+Z puts it
    back.
  - Resizing by the corner changes the rectangle's width and height
    in the code; the picture follows.
  - The swatch writes fill="var(--folio-accent)" - a theme colour,
    never a fixed one - and the code shows it.
  - "+ Text" adds a text shape; double-clicking it edits its words
    in place, and the code shows the new string.
  - Esc leaves the editor (the outline goes); the Markdown source
    shows the drawing's markup with every change made.
  - Everything is findable by words a new user already knows: the
    palette finds it by "edit", "drawing" or "svg", and the Diagrams
    and drawings help topic documents the editor.
---
