---
name: drawn-blocks-first-contact
feature: drawn code blocks (docs/specs/drawn-blocks.md)
steps:
  - From the welcome page, open "Drawings from text".
  - Add a node to the first graph.
  - Insert your own Graphviz diagram in a document without reading
    docs, then break it on purpose.
  - In "Drawings from text", change a number in the visits table.
  - Delete one of the drawings (Delete after the paragraph above it,
    or Backspace with the caret below it), then open the Markdown
    view and come back.
expected:
  - The graphs render as themed figures in light and dark mode; no
    code shows until a figure is clicked.
  - Clicking reveals the DOT source; editing it redraws the graph.
  - Searching the palette for "graph", "graphviz" or "diagram" finds
    Insert a Graphviz diagram; a broken graph shows "Diagram error:
    ..." in place of the picture.
  - The Vega-Lite heatmap and bar chart follow the table edit.
  - The deleted drawing is gone from the page AND from the Markdown
    view, and coming back does not draw it again; no raw SVG/DOT
    markup is left in the text, and a caret can be placed below a
    drawing that ends the document.
---
