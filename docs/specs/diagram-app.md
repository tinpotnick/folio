# The full-screen diagram app

## Status: accepted - phase 1 (the shell) implemented

## Decision

A Mermaid diagram has a second home besides the in-flow figure: a
full-screen DIAGRAM APP, opened the way a table opens its dataset
browser (dataset-browser.md) and a drawing opens the drawing app
(svg-app.md). The figure on the page stays what it is - the document's
picture, compact, with its bar and its source pane under it; the app is
the surface for working on a diagram at the size the work needs. The
same "document cites, app explores" split.

Like the other two apps it is NOT a modal and not a page: no backdrop,
no card, no desk. It owns the whole viewport, full-bleed, on the
document's paper, and never prints.

## Why (the report)

> "The tool bar is not great. The buttons don't align well... The tools
> are cramped on one line (should we do full screen editor here as
> well?)"

The bar's alignment was its own fix (diagram-editors.md, "one line, one
control height"). The crampedness is structural: a morphed bar lives in
the host's sub-bar, ~760px wide, next to a hint that has to ellipsize
and a row editor that has to fit. A diagram with a picture and a source
wants two dimensions, which a strip cannot give.

## The surface

- **Opening**: the bar's corner-arrows button (the drawing app's icon,
  in the diagram's own bar), the palette's "Open the selected diagram
  full-screen", and - for agents and tests - `openDiagramApp(index)`.
  Every user-visible action is a palette entry and an in-app-help entry
  in the same commit (AGENTS.md).
- **Layout**: an overlay in the component's shadow root, sibling of the
  article (structural sync never sees it). A chrome row on
  `--folio-surface`: the diagram's type and what it is ("Diagram -
  Flowchart"), and a ✕ close at the end. Then the diagram's own figure,
  laid out as the app: the BAR across the top (the same tools the page
  shows - type picker, gestures or rows, hint), the picture filling the
  canvas column at whatever scale the canvas allows, and the source as a
  column beside it. A status line closes the surface: the way out and
  the undo contract.
- **The picture fits the canvas**: mermaid caps its own svg with an
  inline `max-width` (right for a figure on a page); the app's canvas
  overrides it and lets the viewBox scale the picture proportionally to
  the space. Vector, so growing costs nothing, and the canvas scrolls
  rather than the page.
- **Closing**: ✕ or Esc. Esc is answered by the app itself, before any
  document-level Esc logic, and the app's own pane answers it too. On
  the way out the page's figure catches up (its picture is redrawn, its
  source pane rewritten) and the reader lands on that figure - the
  dataset browser's "way back". A document reload closes the app
  without the scroll.
- **One model, one undo step per change.** The app is not a second
  editor: it mounts the block's own figure (the same builder the page
  uses - `buildDiagramInspector`, `.diagram-holder`, the source pane),
  so the gestures, the rows, the type picker, the rename and the Delete
  all keep their contract, and every change is one undo step that lands
  in the Markdown.

## The pane: a textarea, on purpose

The page's source pane is an editable `pre` inside the figure
(diagram-editors.md). The app's pane is a `<textarea>`:

- it sits OUTSIDE the article, where the structural sync cannot reach
  it, so the app commits its own text on `input` (the model, the tools,
  the picture);
- a contenteditable inside a shadow root is exactly where the engines
  disagree - WebKitGTK has no `shadowRoot.getSelection()`, and a
  hand-rolled line break went to the end of the text - while a textarea
  has native caret, selection, IME, undo and Enter in every engine;
- its value is the text, byte for byte, which is what the model wants.

Keys typed in the pane are the pane's: the document's key handling
stands down while focus is in the app (the pane stops propagation), so
Backspace edits text and never deletes the block. Esc is the one key
that belongs to the surface, answered in three places for the three
paths it can take: the pane, the app element, and the host's own key
handler (WebKitGTK retargets keys from the shadow tree to the article -
AGENTS.md's engine matrix).

## Out of scope for phase 1 (the phases that follow)

- **Diagram themes as a choice**: diagrams already dress from the
  document's theme (`renderMermaidSvg`, mermaid's `themeVariables` from
  folio's tokens, both modes). A per-diagram theme override is a style
  key, not app furniture: it belongs to the theme schema (ADR-0002), not
  here.
- **Notes and annotations on objects**: a note is a mermaid statement
  (`note` in a state/sequence diagram), so it lands in the model like a
  row; a note on a flowchart node has no grammar yet.
- **Live-editor gestures on the picture**: connecting and renaming are
  phase 1 for flowcharts (they already are). Drag-to-connect for state
  and ER (their grammars model `A --> B` / `A ||--|| B : label`) is the
  next slice; a picture mermaid lays out cannot be dragged, so only
  modelled relations ever become gestures.
- **Edge properties** (arrow style, label) beyond the double-click
  label the flowchart already has.

## Contract (tests)

- Pure: nothing new - the app reuses `diagram-edit.ts` /
  `diagram-rows.ts` / `diagram-types.ts` as they are.
- e2e (tests/e2e/diagram-app.spec.ts): the door opens a full-bleed
  surface with the picture, the bar and the source column; the app's
  picture is the flowchart's canvas (drag connects, Delete removes);
  typing the pane redraws the picture and the page's figure catches up
  on close; a row type's rows sit on the bar's second line in the app;
  the palette opens it and Esc closes it onto the figure.
- Real engine (tests/webkitgtk/diagram-app-native.js): the door opens
  it, the body is the diagram's own figure, an input in the pane reaches
  the model without rewriting the pane under the caret, and a real
  GTK Escape closes it with the page's pane following. Native letters
  into a shadow-root textarea are NOT asserted: on the headless Broadway
  display the view's keyboard focus is a coin flip for printable keys
  (Return lands, letters vanish), and a case that depends on it is a
  flaky case - Chromium's e2e owns the typing claim.
- First-contact eval: evals/diagram-app-first-contact.md.
