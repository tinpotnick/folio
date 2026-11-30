---
name: gantt-first-contact
feature: chart-gantt
steps:
  - Open a document with a dataset of tasks and two date columns
    (insert one: a table with task, start and end columns).
  - With the caret in the dataset, open the palette (Ctrl+K), search
    "gantt", and run "Insert a Gantt chart".
  - Look at the chart: read the task names on the left, the bars
    across time, the diamond for a task with no end date, and the
    dashed line at today.
  - Hover a bar and read its tooltip.
  - Grab a bar's middle and drag it right; look at the table's start
    and end cells.
  - Press Ctrl+Z.
  - Point at a bar's right edge until the cursor turns into a resize
    arrow, then drag it right; look at the row's end date cell and at
    the bar's duration.
expected:
  - The palette inserts a Gantt chart of the dataset at the caret:
    one bar per task, spanning its start and end dates, task names
    on the left axis; the Markdown source shows the chart block with
    select: [task, start, end] and type: gantt.
  - The blank-end task draws a diamond at its start date; every
    bar's tooltip reads "task: start → end" (or "(milestone)").
  - Dragging a bar moves its row's start AND end dates together, to
    whole days; the table cells, the chart and the source all show
    the new dates with no run button or save step.
  - Ctrl+Z puts the dates back in one step.
  - The edge drag grows only the end date, leaving the start where
    it was; the bar's own duration label (and its tooltip's day
    count) grew with it.
  - A chart whose start or end comes from a formula column shows no
    grab cursor and its bars say why on hover - nothing is written.
  - Everything is findable by words a new user already knows: the
    palette finds it by "gantt", "timeline" or "schedule", and the
    Charts help topic documents the drag.
---
