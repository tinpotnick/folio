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
---
