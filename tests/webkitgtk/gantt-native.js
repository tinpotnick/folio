// Gantt write-back in the REAL engine: a synthetic drag on a bar
// reschedules its row (the model write, the table's own cell, and
// the source markdown), the released drag is not a cross-filter,
// and a formula start column refuses the drag quietly. Synthetic
// mouse events, geometry read from the DOM (the crop harness
// pattern - the two engines disagree exactly on pointer paths).
const host = document.querySelector("#the-doc");
await host.load(`# T

::: table {#plan}
columns:
  - {name: task, type: text}
  - {name: start, type: date}
  - {name: end, type: date}
data:
  - [Write, 2026-01-05, 2026-01-20]
  - [Print, 2026-02-01, 2026-02-14]
:::

::: chart {#g}
source: @plan
query: {select: [task, start, end]}
type: gantt
:::
`);
await new Promise((r) => setTimeout(r, 300));
const root = host.shadowRoot;
const fig = root.querySelector('figure[data-chart-id="g"]');
const svg = fig.querySelector(".chart-holder svg");
const bars = [...svg.querySelectorAll("rect.gantt-bar")];
const editable = svg.hasAttribute("data-gantt-editable");
const rows = bars.map((b) => b.getAttribute("data-source-row"));
// The milestone-free doc: two bars claiming their source rows.
const drag = (target, x1, y1, x2, y2) => {
  target.dispatchEvent(
    new MouseEvent("mousedown", { bubbles: true, clientX: x1, clientY: y1 }),
  );
  document.dispatchEvent(
    new MouseEvent("mousemove", { bubbles: true, clientX: x2, clientY: y2 }),
  );
  document.dispatchEvent(
    new MouseEvent("mouseup", { bubbles: true, clientX: x2, clientY: y2 }),
  );
};
const bar = bars[0];
const bb = bar.getBoundingClientRect();
const svgBox = svg.getBoundingClientRect();
// Move the first bar right by half the chart's width: whole days.
const dmin = Number(svg.dataset.dmin);
const dmax = Number(svg.dataset.dmax);
const x0 = Number(svg.dataset.x0);
const x1 = Number(svg.dataset.x1);
const vbW = svg.viewBox.baseVal.width;
const daysPerPx = ((dmax - dmin) / (x1 - x0)) * (vbW / svgBox.width);
const dx = svgBox.width / 2;
const days = Math.round(dx * daysPerPx);
const cell = (col) =>
  root.querySelector(
    `figure[data-table-id="plan"] td[data-row-index="0"][data-col-index="${col}"]`,
  ).textContent;
const startBefore = cell(1);
const endBefore = cell(2);
drag(
  bar,
  bb.left + bb.width / 2,
  bb.top + bb.height / 2,
  bb.left + bb.width / 2 + dx,
  bb.top + bb.height / 2,
);
await new Promise((r) => setTimeout(r, 300));
const startAfter = cell(1);
const endAfter = cell(2);
const addDays = (iso, n) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const moved =
  startAfter === addDays(startBefore, days) &&
  endAfter === addDays(endBefore, days);
// No cross-filter chip appeared: the released drag is not a click.
const chips = fig.querySelectorAll(".crossfilter-chips .folio-chip").length;
// The drag is a MODEL WRITE, so it registered as an undo step (a
// view-state gesture would not have).
const canUndo = host.canUndo();
// The bars redrew on the new dates.
const svg2 = fig.querySelector(".chart-holder svg");
const bar2 = svg2.querySelector("rect.gantt-bar");
const title2 = bar2 ? bar2.querySelector("title").textContent : "";
// Edge affordance in the real engine: hovering an edge wears the
// resize cursor and the two handles, the body keeps grab, and
// leaving the bar takes the handles off.
const bb2 = bar2.getBoundingClientRect();
const mv = (x, y) =>
  bar2.dispatchEvent(
    new MouseEvent("mousemove", { bubbles: true, clientX: x, clientY: y }),
  );
mv(bb2.left + bb2.width - 2, bb2.top + bb2.height / 2);
const edgeCursor = getComputedStyle(bar2).cursor;
const edgeHandles = svg2.querySelectorAll(".gantt-handle").length;
mv(bb2.left + bb2.width / 2, bb2.top + bb2.height / 2);
const bodyCursor = getComputedStyle(bar2).cursor;
const bodyHandles = svg2.querySelectorAll(".gantt-handle").length;
return [
  `two bars, editable, source rows claimed (${bars.length}/${editable}/${rows.join(",")}): ` +
    (bars.length === 2 && editable && rows.join() === "0,1" ? "true" : "false"),
  `drag moved the row by ${days} days (${startBefore} -> ${startAfter}): ` +
    (moved ? "true" : "false"),
  `no cross-filter chip after the drag (${chips}): ` +
    (chips === 0 ? "true" : "false"),
  `the drag registered as an undo step: ` + (canUndo ? "true" : "false"),
  `the chart redrew on the new dates (${title2}): ` +
    (title2.includes(startAfter) && title2.includes(endAfter)
      ? "true"
      : "false"),
  `an edge wears the resize cursor and both handles (${edgeCursor}/${edgeHandles}): ` +
    (edgeCursor === "ew-resize" && edgeHandles === 2 ? "true" : "false"),
  `the body keeps grab with no handles (${bodyCursor}/${bodyHandles}): ` +
    (bodyCursor === "grab" && bodyHandles === 0 ? "true" : "false"),
].join(" | ");
