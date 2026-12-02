---
name: figure-context-first-contact
feature: sub-bar-figure-context
steps:
  - Start the demo host on the sample document. Look at the
    toolbar above the paper, then click a cell in the sample's
    table.
  - With the table's controls now in that toolbar, change the
    inspected column with the column picker, then click the
    formula row and press Escape.
  - Click the sample's chart. With the chart's controls in the
    toolbar, switch the type to line, put a filter in, press
    Enter, then change the caption.
  - Click a paragraph of prose. Click back into the chart, then
    click the toolbar's theme picker.
  - From the sample's "More examples" links open the technical
    paper. Click its diagram: with the source now in the toolbar's
    panel, rename a node in the text and press Enter. Then click
    the Edit button the panel shows, and press Escape to leave the
    structure editor; click into the panel's source text and press
    Escape again.
  - Still in the technical paper, click into its BibTeX code block:
    with the code header now in the panel, open the language picker
    and pick "Plain text", then click a paragraph of prose.
expected:
  - Clicking a table cell replaces the toolbar's formatting groups
    with that table's controls - the same ones the floating bar
    used to show, with the table's id named on the left.
  - Escape from inside the toolbar's panel returns the formatting
    groups; clicking the desk, the header, or another figure does
    the same.
  - The chart's edits apply immediately from the toolbar's panel;
    nothing on the page jumps when the panel appears.
  - While the chart's controls are up, the theme picker still
    works, and picking a theme does not end the chart context.
  - The diagram's source appears in the toolbar's panel; Enter
    redraws the picture in place. The panel's Edit button enters
    the structure editor (the picture becomes editable); Escape
    (the figure holds the focus) leaves it, and an Escape from
    inside the panel then ends the context - the formatting tools
    return.
  - The code block's header lands in the same panel: picking a
    language re-renders the block with the header (and the picker)
    still open, and the fence tag in the Markdown source follows;
    clicking the prose returns the formatting groups.
---
