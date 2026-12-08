---

name: diagram-editor-first-contact
feature: diagram-editor
steps:

- Open the palette (Ctrl+K), search "mermaid", and insert a
  diagram; look at what it inserts and how it renders.
- Click the diagram: its header appears with the toolset already
  on it. Look where the Mermaid text is: on the page, under the
  picture - not in the toolbar panel.
- Hover a node; read what it says. Drag that node onto another
  node, then look at the source pane on the page.
- Drag a node onto empty canvas; look at the source pane again.
- Double-click a node and change its words; press Enter.
- Double-click an arrow and give it a label; press Enter.
- Click a node, press Delete; look at the source.
- Click an arrow: does anything say it is selected?
- Click into the Mermaid text on the page, press End, press Enter,
  and type a new line; then press Backspace once.
- Click the header's direction button; look at the source pane.
- Find the type picker in the header and choose Sequence; look at
  the picture, at the source on the page and at the tools. Press
  Ctrl+Z once. Then search the palette for "mermaid gantt" and note
  what it inserts, and what folio's own "Gantt chart" entry offers
  instead.
- With a pie (or a sequence) in front of you, click the picture and
  find the header's rows: step with `< >`, change a slice's value,
  press Enter, then `+` a new slice and `-` it again. Watch the
  picture and the source under it as you go.
- Press Esc, then Ctrl+Z once.
- Search the palette for "edit the selected diagram" with nothing
  selected.
  expected:
- The palette inserts a flowchart starter that renders as a
  picture; its Mermaid source is a pane under the picture, in the
  document, shown with the header - the toolbar holds controls only.
- There is no Edit button to press: the bar's toolset IS the
  context, and a hint line names the gestures; no node moves -
  hovering a node says what it CAN do ("double-click to rename;
  drag to another node to connect"). Esc (or a click outside)
  dismisses the bar and the gestures with it.
- A sequence diagram's header shows the same toolset, disabled,
  with the reason in the hint - and its text on the page below it.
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
- Esc dismisses the header (and the gestures); one Ctrl+Z restores the source - each
  gesture was one undo step.
- The palette explains itself ("Click a diagram first") instead of
  doing nothing.
- A selected arrow is obvious at a glance (a wide accent halo under
  the line), not a one-pixel dashed outline.
- Dragging a node marks the node it would land on while the drag is
  live, so the drop is never a guess.
- Typing in the source adds a line where the caret is; Backspace
  deletes a character, not the diagram; the picture follows.
- The picker names the block's own type ("Flowchart"); choosing
  Sequence replaces the body with a sequence example - never a
  half-converted flowchart - the picture redraws as a sequence, and
  the tools go disabled with "Only flowcharts" in the hint. One
  Ctrl+Z brings the flowchart back.
- The palette's "Insert a Mermaid Gantt" inserts a text gantt
  diagram; "Insert a Gantt chart" is a different thing - a chart
  drawn from a dataset - and the two names keep them apart.
- A pie's header shows `1/3` and two fields (the slice's name and its
  value), not the flowchart's node tools; typing 50 and pressing
  Enter rewrites that slice in the source and redraws the picture.
  `+` adds a "New slice" row and steps to it; `-` takes it away; one
  Ctrl+Z undoes the last of those. A sequence's rows are its messages
  (the arrow is kept), a gantt's are its tasks (a new one chains
  "after a2").
