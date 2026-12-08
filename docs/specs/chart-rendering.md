# Chart rendering

## Status: accepted (2026-10-20)

## Decision

Charts are static SVG (ADR-0004) rendered from `executeQuery`
output by `src/render/chart.ts`. The contract for dense data:
**a chart never clutters** - it thins.

## Contract

- **Size and place come from the theme**: a chart figure takes its
  width, alignment and wrapping from the theme's `figureChart`
  placement (`layout`, `align`, `width`, `gap` - docs/specs/themes.md),
  the same four fields the image figure uses, so charts and pictures
  in one document agree. A chart carries no dress: it is drawn on the
  page, not placed on it. The default document keeps charts across
  the measure (100%, block, centred); Academic and Newsroom float
  them half measure and the text runs down their side.
- **Tick thinning**: at most eight x tick labels (plus the last
  point, always labeled). A 24-month series shows 7 labels, not
  24 clumped ones.
- **Y ticks on nice steps**: the step is 1, 2, 2.5 or 5 x 10^n,
  aiming at about four intervals; the grid runs from a whole step
  at or below the minimum to one at or above the maximum, and zero
  is always a tick. No quarters of an arbitrary range (0.18 / 0.05
  / -0.07).
- **Value formats**: when the value column has `format: percent`,
  ticks and value labels read as percentages (`20%`, `21.6%`),
  matching the table. A chart never shows 0.22 beside a table
  that says 22%.
- **Value labels**: a sparse series (<= 12 points) labels every
  point; a dense one labels only its maximum, minimum, and last
  point (bold) - the extremes are the story. Labels never
  collide: a label that would overlap another gives way (the last
  point wins, then the extremes). A dense minimum hangs its label
  BELOW the point; on the plot's floor, where the x ticks live, it
  sits BESIDE the point instead. A negative bar's label hangs under
  the bar; when that would hit the x tick labels, the floor drops
  one step to make room.
- **Markers**: a sparse line/area series (<= 64 points) draws a
  marker on every point; a dense one marks only the points it
  labels (high, low, latest) - a marker per point on a 512-sample
  curve is a bead necklace, and markers at the tick months (the
  rule until 2026-10-27) read as data points that matter. The
  polyline always covers every point.
- **Blanks**: a blank value is a gap, never a zero - a line breaks
  into runs (with its fill), a bar is left out, and no marker or value
  label is drawn on it; the y domain covers only the values present.
- **Dated x axes**: when every label is an ISO date, ticks read as
  the span needs - the year over three years or more, "Mar 2024"
  over one, the date itself within a year - and the last tick of a
  long axis is anchored at its end so it stays inside the chart. A
  regular tick closer than half a step to the always-labelled last
  point is dropped, so two labels never overlap.
- **Axis titles**: the y axis names the query's value column
  (with its table unit, e.g. `revenue (£k)`), the x axis names
  the category column. A chart explains itself.
- **Chart identity**: a chart figure is its BLOCK, not its source
  table - several charts may plot different queries over the same
  table (the signal demo plots four). Figures carry a positional
  `data-block-index`; `drawChart` resolves the block by that
  index, never by source alone.
- **Theme dressing**: the series color and the pie slice palette
  come from the theme's palette, or from the document's
  `chart.palette` key when set, using the set for the current mode
  (docs/specs/dark-light-mode.md). Axis ink, ticks and grid take
  the theme's ink, muted and hairline colors; pie seams and the
  donut hole take its paper. Everything passes from `drawChart` via
  `ChartStyle`; the renderers stay pure and default to light-paper
  constants. Chart text inherits the theme's text face. A pie or donut slice takes the color of its CATEGORY's position in the source table (`colorKeys`), so an edit that re-sorts the slices never swaps their colors. Each chart ROTATES through the palette
  by its position among the document's chart blocks - the second
  chart on a page never wears the first chart's color, so same-
  shaped figures stay distinguishable.
- **Line and area charts** carry a soft gradient fill hugging the
  curve (unique gradient id per chart - several charts share a
  page); area fills to the zero baseline, the line's fill is a
  whisper that hangs BELOW the curve to the plot's floor. (An
  earlier version closed the polygon at the highest point, which
  shaded ABOVE the line.)
- **Negative domains** keep the zero baseline visible; pie/donut
  reject negative values (the error contract).
- SVG classes are part of the test surface: `.x-tick`, `.v-label`,
  `.tick-y`, `.axis-title`.
- **Nothing to plot** (2026-10-28): when the query leaves no rows, or
  every value is blank, the chart says so in place of the plot -
  "Nothing to show: no rows to plot (the filter leaves none, or the
  table is empty)." or "Nothing to show: every value is blank." - a
  quiet dashed panel (`.chart-empty`), never an empty frame. It is
  not an error: the chart is right, its data is just empty (a model
  whose assumptions fall outside its data, say). The caption, legend
  position and inspector are unchanged, and it prints as it shows.

## Several series (2026-10-21)

A bar, line or area chart can draw several series, in two ways that
both run through the query (filter and sort apply):

- **Several value columns**: `select: [month, revenue, cost]` gives
  one series per value column, named after it. (Before this, only the
  LAST column was plotted; no shipped document relied on that.)
- **A split-by column**: `series: region` with `select: [month,
revenue]` gives one series per distinct region, in first-appearance
  order, for long (imported) tables. Repeated category/series pairs
  sum; a missing pair is a gap, not a zero.

`stack: true` stacks bars (positives up from zero, negatives down;
each stack labelled with its total) and areas (each band on the
series below). Without it, bars are grouped side by side and areas
overlap. Lines never stack, and break at gaps. A legend (HTML, under
the chart) names the series in palette order. With several value
columns the y axis shows only their shared unit. Pie, donut and
scatter keep their first series. The engine half is
`chartSeries()` (`src/engine/series.ts`, UI-free); the drawing is
`renderSeriesChart()`.

The chart bar has **Split by** (a column, or none) and **Stack**.

## Grouped queries (2026-11-04)

A chart can summarize instead of plotting raw rows - the reporting
case over an imported table (a month of CDRs):

- **query: group** `[day, destination]` groups rows by the columns
  IN ORDER - by a, then b - one output row per combination, in
  first-appearance order. Output columns are the group columns then
  the agg names; `select` is derived and not written for grouped
  queries.
- **query: agg** `{n: count, billed: sum(total_billed)}` aggregates
  each group: output name -> `fn` or `fn(column)`, `fn` one of
  `count`, `sum`, `avg`, `min`, `max`. `count` alone counts rows;
  with a column, its non-empty cells. Aggregates skip blanks (a
  blank is never a zero); a group with no numeric values gets a
  blank. With `group` and no `agg`, rows are counted (`count`).
- **query: limit** `10` keeps only the first N output rows (after
  sort) - top-N charts.
- `filter` applies before grouping; `sort` applies to the OUTPUT
  rows (its `by` must be an output column). Engine:
  `executeGrouped()` in `src/engine/query.ts`, UI-free and tested
  headlessly. In the chart bar these are **Group by**, **Aggregate**
  and **Limit**; with a group set, the **Columns** box is read-only
  (the output columns derive).

Example: `query: {group: [day], agg: {n: count, billed: sum(total_billed)}, sort: {by: billed, order: desc}, limit: 10}`

- calls and spend per day, best day first, at most ten.

## Heatmap (2026-11-05)

A heatmap plots a two-dimensional table: each query row is one cell.
The natural query is a grouped one over two category columns and one
aggregate - `query: {group: [hour_utc, dow_utc], agg: {posts: count}}`

- but a plain three-column `select` works too (repeated x/y pairs
  sum, like series pairs do).

- **Shape**: `select[0]` is the x axis (bottom), `select[1]` the y
  axis (left), the last selected column the cell's value. Any other
  column count is the chart's visible error ("heatmap charts plot
  three columns: x, y and the value ...").
- **Axis order**: numeric labels sort numerically (hour 0..23 lands
  in order), ISO dates chronologically, anything else in
  first-appearance order.
- **Cells**: a missing x/y combination is a GAP - paper with a
  hairline grid cell, never a zero (the blanks contract). A blank
  aggregate is a gap too. Cell value labels draw only when the cells
  are big enough (>= 24px wide, >= 14px tall) - a chart never
  clutters; dense matrices rely on color alone. Each cell carries the
  browser's own tooltip (`<title>`: "18, Mon: 7"), like scatter
  points - a heatmap has no single x to read across, so no guide
  readout.
- **Color**: the theme's heatmap ramp (the same one Vega-Lite gets in
  ADR-0022): from the accent mixed 18% into the paper (the minimum,
  so low cells never vanish on dark paper) to the accent (the
  maximum). A small gradient legend top-right names the value column
  (with its unit) and the min/max. Value formatting follows the
  column's `format` (percent cells label `21.6%`).
- **Axes**: x tick labels thin like any dense axis (at most eight
  plus the last); axis titles name both category columns
  (`select[0]` bottom, `select[1]` rotated left). The value column
  names the legend, not the y axis.
- **Identity**: `figure[data-chart-id]` carries the chart block's
  anchor id, so several charts over one dataset stay addressable.
- **Insert**: palette "Insert a heatmap chart" / **+ Insert › Heatmap
  chart** charts the dataset at the caret as a heatmap - grouped by
  its first two text columns with a row count, or a three-column
  select when it has fewer. The chart bar's **Type** segmented
  control has a heatmap icon (a 3x3 cell grid) beside the other six.

## Gantt (2026-11-30)

A Gantt chart schedules: one bar per query row, `select[0]` the task
(the y axis), `select[1]` its start and `select[2]` its end (the time
axis). The query runs like any chart's - filter, sort and limit
apply; a GROUPED query has no bars (its output rows map to no single
source row) and is the chart's visible error.

- **Shape**: `select: [task, start, end]` exactly - anything else is
  the visible error ("gantt charts plot three columns: task, start
  and end dates"). No readable start date in any row is the error
  too; the empty-state contract still covers "no rows to plot".
- **Time axis**: the domain runs from the earliest start to the
  latest end, padded 2%. Ticks sit on nice calendar boundaries -
  years over a span of three or more, months over two or more, days
  below that - at most eight, labeled as the span needs (`2026`,
  `Mar 2026`, `Mar`, `30 Nov`). A quiet dashed line marks today
  (`.gantt-today`) when it falls inside the span.
- **Bars and milestones**: a blank END is a milestone - a diamond
  at its start date (`.gantt-milestone`). A blank START skips the
  row - a gap, never a zero. An inverted span (end before start)
  draws as a sliver at its start: the dates are the data's problem.
  Task labels ride the left, truncated with the full text in the
  tooltip; every bar carries the browser's own tooltip
  ("task: 2026-01-05 → 2026-01-20 (15 days)"), and a bar wide
  enough to hold it wears its DURATION in its middle (`.gantt-dur`,
  "15d" in the paper color) - the timeframe is the story, and the
  edge that changes it is discoverable: on hover a bar's 6px edge
  zones wear a resize cursor and two handle dots (`.gantt-handle`).
- **Identity and write-back**: every bar carries
  `data-source-row` (the SOURCE table's row, from the query's
  `rowIndexes`), and the SVG root carries the drag scale
  (`data-dmin`/`data-dmax`/`data-x0`/`data-x1`). The chart is
  GRABBED when the table supports the move: dragging a bar's body
  reschedules its row, an edge extends the timeframe - the
  interactive-figures contract (docs/specs/interactive-figures.md).
  The move needs plain `date`/`datetime` start and end columns (a
  formula column does not accept a write); otherwise the bars say so
  on hover and nothing is grabbed.
- **Cross-filtering**: a bar click selects its task, like a heatmap
  cell or a pie slice; the released drag is not a selection.
- **Insert**: palette "Insert a Gantt chart" takes the dataset at
  the caret's first text column and its first two date columns
  ("A Gantt chart needs a text column and two date columns (a start
  and an end)" when there are none). The chart bar's **Type**
  segmented control gains a gantt icon beside the other seven.

## Acceptance

- Unit: `tests/engine/series.test.ts` (both series forms, gaps,
  filter/sort, `series:`/`stack:` round-trip); `chart.test.ts`
  "several series" (grouped, stacked totals on the axis, lines broken
  at gaps, stacked areas, legend).
- e2e: `tests/e2e/multi-series.spec.ts`.
- e2e: `tests/e2e/repay-or-invest.spec.ts` "a tracker can start in
  1990" (an empty chart explains itself, and draws again when data
  returns).
- Unit: `tests/render/chart.test.ts` (domain rules, nice ticks,
  percent formats, label collisions and floor placement, negative
  bar label clearance, line fill below the curve, thinning,
  sparse/dense labeling, axis titles, style colors, unique
  gradients; heatmap: cells/gaps/summed pairs, axis ordering, ramp
  ends, label fit threshold, percent labels, wrong-column error).
- Unit: `tests/engine/subreddit-meta-demo.test.ts` (the demo's
  hour x day heatmap query covers all 857 posts).
- e2e: the report example's 24-month charts assert thinned ticks,
  sparse labels, and axis titles (`tests/e2e/demo-data.spec.ts`).
- e2e: `tests/e2e/heatmap.spec.ts` (matrix, gaps, tooltips, legend,
  live re-color on a table edit, type-icon switching, the demo's
  24x7 matrix with thinned ticks, the palette's insert).
- Unit: `tests/render/chart.test.ts` gantt (bars from start/end
  dates, milestone diamonds, gaps, inverted spans as slivers, tick
  thinning and labels, the drag-scale attributes, the
  source-row passthrough, wrong-column and unreadable-date errors).
- Unit: `tests/engine/query.test.ts` `rowIndexes` (filter, sort and
  limit compose; grouped queries carry none).
- e2e: `tests/e2e/gantt.spec.ts` (bars, milestone, the palette's
  insert, drag-to-reschedule writing the table and the source,
  undo of a drag, the formula-column quiet refusal, type-icon
  switching).
- WebKitGTK: `tests/webkitgtk/gantt-native.js` (the real engine:
  a drag writes the model in the desktop webview too).
- First-contact eval: `evals/gantt-first-contact.md`.
- First-contact eval: `evals/chart-heatmap-first-contact.md`.
