---
theme: ledger
---

# Sprint plan: folio's own next week

*A plan is a table: tasks with a **status chip** (a select column -
click a cell for the dropdown), start and target dates with a
**calendar picker** (click a cell), and effort with a **totals
row**. The charts below share the table, so click a status bar in
one and the others filter to it (the chip above each chart clears).
The **timeline is grabbed**: drag a Gantt bar to reschedule its
task - the table's dates move with it - and a task with no target
date is a milestone. The **board is grabbed too**: drag a card to
another lane and its status follows.*

::: table {#plan}
caption: "Sprint 42 plan"
columns:
  - {name: task, type: text}
  - {name: status, type: select, options: [todo, doing, done]}
  - {name: owner, type: select, options: [Nick, Sam, Ada]}
  - {name: start, type: date, align: right}
  - {name: target, type: date, align: right}
  - {name: effort, type: number, unit: "d", align: right}
data:
  - ["Chip rendering", doing, Nick, 2026-11-10, 2026-11-11, 2]
  - ["Cross-filtering", todo, Ada, 2026-11-11, "", 3]
  - ["Date pickers", todo, Sam, 2026-11-11, 2026-11-12, 1]
  - ["Motion figures", done, Nick, 2026-11-09, 2026-11-10, 2]
totals:
  - {col: effort, expr: "self.col.effort | sum()"}
:::

::: chart {#timeline}
source: @plan
query: {select: [task, start, target]}
type: gantt
caption: "The sprint on a timeline - drag a bar to reschedule its task"
:::

::: kanban {#board}
source: @plan
lane: status
card: task
detail: [owner, target]
caption: "Sprint 42 - drag a card to move it along"
:::

::: chart {#by-status}
source: @plan
query: {group: [status], agg: {tasks: count, effort: sum(effort)}, sort: {by: status, order: asc}}
type: bar
caption: "Tasks and effort by status - click a bar to filter the others"
:::

::: chart {#by-owner}
source: @plan
query: {group: [owner], agg: {effort: sum(effort)}, sort: {by: effort, order: desc}}
type: bar
caption: "Effort by owner"
:::
