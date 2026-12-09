---

name: diagram-app-first-contact
feature: diagram-app
steps:

- Insert a diagram (palette: "mermaid flowchart"), click it so its
  header shows, and look along the header for something that opens
  the picture somewhere bigger.
- Press that button. Look at what the window becomes: what is where,
  and how you would leave.
- Resize the window narrower and wider; look at the picture and at
  the source column.
- Find the Mermaid text and type a new line at its end; press Enter
  once in the middle of a line.
- Click a node, press Delete. Then Ctrl+Z.
- Drag one node onto another.
- Press Esc. Look where you end up in the document.
- Open it again with the palette: search "diagram full-screen".
- Do the same for a Gantt diagram and for a pie: where are the
  tools, and where is the source?
- Try to find the same surface by searching the in-app help (F1)
  for "diagram".
  expected:
- The header's corner-arrows button (the same icon the drawing app
  uses) opens the diagram full-screen; the palette's "Open the
  selected diagram full-screen" is the same door, and the in-app help
  names it too.
- The whole window is the diagram: a chrome row names it ("Diagram -
  Flowchart") with a ✕ at the end, the header with the tools sits
  under it, the picture fills the canvas at whatever size the canvas
  allows, and the Mermaid source is a column of its own beside the
  picture - no scrolling inside a narrow strip any more.
- The picture scales with the window (it is vector, so nothing
  blurs) and the source column keeps its own width; nothing overflows
  the window.
- Typing in the source column redraws the picture as you go; Enter is
  a line break in the text, never a new paragraph in the document;
  Backspace edits a character, never the block.
- Clicking a node and pressing Delete removes it from the picture and
  from the text; one Ctrl+Z brings it back.
- Dragging a node onto another node draws an edge and writes it into
  the text.
- Esc closes the app and lands on the diagram's figure in the
  document, which now shows what you did - one model, two surfaces.
- A gantt or a pie open the same way with their own rows in the
  header, on a line of their own under the type picker, and their
  source in the same column.
