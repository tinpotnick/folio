# Charts

A chart is a **query over a table**, written in the Markdown source.
The figure renders from the table's current data — edit the table
and the chart updates on the next render. The directive looks like
this:

```
::: chart {#growth-chart}
source: @regional-data
query: {select: [region, growth], sort: {by: growth, order: desc}}
type: bar
caption: "Quarter-on-quarter growth by region"
:::
```

- The quickest way to a chart: click a dataset and press **Chart
  it** on its bar, or search "chart" in the palette (the chart goes
  where your cursor is). You get a bar chart of its first text and
  first number column, split by another text column when the labels
  repeat, which you can then change on the chart's own bar, or in
  the source below.
- **source** points at a table by its anchor id (`@regional-data`).
- **query** has three parts, all optional except `select`.
- **query: select** `[column, column]` names the columns to plot.
  The first selected column labels the bars; the last is the value.
- **query: filter** `"q2 > 350 && region != 'South'"` is a **Jexl
  expression** over the table's columns (the same language as table
  formulas; text columns included). The legacy form
  `filter: {column: q2, op: gt, value: 0}` (operators `eq`, `gt`,
  `lt`) still works.
- **query: sort** `{by: growth, order: desc}` sorts by a column,
  `asc` or `desc`.
- **query: group** `[day, destination]` summarizes instead of
  plotting raw rows: group by the columns in order (by a, then b),
  one row per combination. **query: agg** `{n: count, billed:
  sum(total_billed)}` aggregates each group - `count`, `sum`,
  `avg`, `min`, `max`, with or without a column. **query: limit**
  `10` keeps the first N rows after sorting (top-N charts). In the
  chart's bar these are **Group by**, **Aggregate** and **Limit**;
  with a group set, the plotted columns are the group keys plus the
  aggregates. Example: calls and spend per day, best first -
  `query: {group: [day], agg: {n: count, billed: sum(total_billed)}, sort: {by: billed, order: desc}, limit: 10}`.
- **type** is `bar`, `line`, `area`, `pie`, `donut`,
  `scatter`, `heatmap`, or `gantt`. Bar/line/area plot the first selected
  column as the category label and the last as the value; pie and
  donut slice by the value (non-negative data only — a negative
  shows as the chart's error text); scatter plots the first
  selected column as x and the last as y, both numeric. In the
  chart's bar, **Type** is a row of icons, one per type — click one
  and the chart redraws in place and the source follows.
- **heatmap** plots a matrix: the first selected column is the
  bottom axis, the second the left axis, the last the cell's value
  (its color). Group by two columns and aggregate —
  `query: {group: [hour_utc, dow_utc], agg: {posts: count}}` — or
  select any three columns (repeated pairs sum). A missing
  combination is a gap, never a zero; cells show their value when
  they are big enough, and every cell has a hover tooltip. Colors
  run from a faint tint to the theme's accent, with a small legend
  naming the value column. **+ Insert › Heatmap chart** (or
  "heatmap" in the palette) inserts one of the dataset at the
  caret, grouped by its first two text columns.
- **gantt** schedules: the first selected column names each task,
  the next two are its start and end dates — one bar per row on a
  time axis, a diamond for a task with no end date (a milestone),
  and a dashed line at today. A bar names its duration in its
  middle when it fits. Drag a bar to reschedule it: grab
  its middle to move it, an edge (the resize cursor says where)
  to extend the timeframe — the table's start and end cells change
  with it, and Undo reverts the drag. (A bar
  will not drag when its dates come from a formula column.) "Gantt"
  in the palette inserts one of the dataset at the caret.
- **caption** is the figure caption.

**Several series**: select more than one value column
(`select: [month, revenue, cost]`) for grouped bars or several lines,
or split one value by a column with `series: region` (one line or
bar per region). Add `stack: true` for stacked bars or stacked
areas. In the
chart's bar these are **Split by** and **Stack**. A legend appears
under the chart.

Charts label values the way the table does: a `format: percent`
column reads `21.6%` on the chart too. Chart colors come from the
theme, and so do a chart's size and place: the same width and spot
as the pictures, wrapped by the text in Academic and Newsroom. To pick a palette yourself, set
`chart.palette` in the style header: `muted`, `corporate`, `ink`,
`warm`, `sepia`, `vivid`, `news`, `jewel`, `mono`, or `swiss`. Each
has a matching set for dark mode.

- Charts are not widgets — they are queries over a table. Edit the
  table and the figure updates on the next render. There is no run
  button anywhere in folio, and no execution state.
- **A chart says "Nothing to show"** when its query leaves no rows (a
  filter that matches nothing, an empty table) or every value is
  blank. Check the filter in its inspector bar, or the table it reads -
  in a model, an assumption outside its data often blanks every row.
- **Cross-filtering** (spec: cross-filtering.md): charts that share a
  `source:` are linked. Click a bar, pie slice or heatmap cell to
  filter every chart over that table to it; click again to clear. A
  chip above each chart shows the active filter (`status = done ×`);
  click × to clear one, Esc to clear all. Filters are view-only -
  never written to the document, and print always shows the unfiltered
  data. Opt a chart out with `crossfilter: off` on its opener.
