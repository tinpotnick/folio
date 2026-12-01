---

name: diagram-editor-first-contact
feature: diagram-editor
steps:

- Open the palette (Ctrl+K), search "mermaid", and insert a
  diagram; look at what it inserts and how it renders.
- Click the diagram, then the "Edit" button in its header.
- Hover a node; read what it says. Drag that node onto another
  node, then look at the header's Mermaid source.
- Drag a node onto empty canvas; look at the source again.
- Double-click a node and change its words; press Enter.
- Double-click an arrow and give it a label; press Enter.
- Click a node, press Delete; look at the source.
- Click the header's direction button; look at the source.
- Press Esc, then Ctrl+Z once.
- Search the palette for "edit the selected diagram" with nothing
  selected.
  expected:
- The palette inserts a flowchart starter that renders as a
  picture; its header shows the Mermaid source.
- "Edit" turns the button to "Done", the picture becomes editable,
  and a hint line names the gestures; no node moves - hovering a
  node says what it CAN do ("double-click to rename; drag to
  another node to connect").
- Dragging node to node adds the arrow to the source on the drop;
  the picture re-lays itself out around the new edge.
- Dropping on empty space adds a NEW node, connected, in the
  source; the layout engine places it.
- The rename input opens over the node; Enter writes the new label
  into the source (every mention of the node follows).
- The label input opens on the arrow; Enter writes a labelled
  arrow in the source.
- Delete removes the node AND its arrows from the source; the
  editor stays open.
- The direction flips (graph TD becomes graph LR) in the source and
  the picture; the button says the new direction.
- Esc leaves the editor; one Ctrl+Z restores the source - each
  gesture was one undo step.
- The palette explains itself ("Click a diagram first") instead of
  doing nothing.
