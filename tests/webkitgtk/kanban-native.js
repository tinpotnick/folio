// Kanban write-back in the REAL engine: a synthetic card drag
// between lanes writes the row's lane cell (the model, the table's
// own chip cell, one undo step), a drop on the card's own lane
// writes nothing, and a multi-select lane column refuses the move
// quietly. Synthetic mouse events, geometry read from the DOM (the
// crop/gantt harness pattern - the two engines disagree exactly on
// pointer paths).
const host = document.querySelector("#the-doc");
await host.load(`# T

::: table {#tasks}
columns:
  - {name: task, type: text}
  - {name: status, type: select, options: [todo, doing, done]}
  - {name: owner, type: select, options: [Nick, Sam]}
data:
  - [Write, doing, Nick]
  - [Print, todo, Sam]
:::

::: kanban {#board}
source: @tasks
lane: status
card: task
:::
`);
await new Promise((r) => setTimeout(r, 300));
const root = host.shadowRoot;
const fig = root.querySelector('figure[data-kanban-id="board"]');
const holder = fig.querySelector(".kanban-holder");
const editable = holder.hasAttribute("data-kanban-editable");
const lanes = [...holder.querySelectorAll(".kanban-lane")].map(
  (l) => l.dataset.lane,
);
const cell = () =>
  root.querySelector(
    'figure[data-table-id="tasks"] td[data-row-index="0"][data-col-index="1"]',
  ).textContent;
const before = cell();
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
const card = holder.querySelector('.kanban-card[data-row="0"]');
const to = holder.querySelector('.kanban-lane[data-lane="done"]');
const cb = card.getBoundingClientRect();
const tb = to.getBoundingClientRect();
drag(
  card,
  cb.left + cb.width / 2,
  cb.top + cb.height / 2,
  tb.left + tb.width / 2,
  tb.top + tb.height / 2,
);
await new Promise((r) => setTimeout(r, 200));
// The board REDREW on the model write: every element reference from
// before the drag is now detached - re-query from the live holder.
const after = cell();
const doneLane = holder.querySelector('.kanban-lane[data-lane="done"]');
const movedInLane =
  doneLane.querySelector('.kanban-card[data-row="0"]') !== null;
// A drop on the card's own lane writes nothing: release it over
// the lane it already sits in.
const doing = holder.querySelector('.kanban-lane[data-lane="doing"]');
const card2 = doneLane.querySelector('.kanban-card[data-row="0"]');
const cb2 = card2.getBoundingClientRect();
const db = doneLane.getBoundingClientRect();
drag(
  card2,
  cb2.left + cb2.width / 2,
  cb2.top + cb2.height / 2,
  db.left + db.width / 2,
  db.top + 30,
);
await new Promise((r) => setTimeout(r, 200));
const afterBack = cell();
// The move registered as an undo step (a model write, not view
// state); the drop on its own lane did not add another.
const canUndo = host.canUndo();
await host.load(`# T

::: table {#tasks}
columns:
  - {name: task, type: text}
  - {name: status, type: select, options: [a, b], multi: true}
data:
  - [Write, a]
  - [Print, b]
:::

::: kanban {#locked}
source: @tasks
lane: status
card: task
:::
`);
await new Promise((r) => setTimeout(r, 300));
const fig2 = root.querySelector('figure[data-kanban-id="locked"]');
const holder2 = fig2.querySelector(".kanban-holder");
const refused = !holder2.hasAttribute("data-kanban-editable");
const hint = holder2.querySelector(".kanban-card").title;
const card3 = holder2.querySelector(".kanban-card");
const to3 = holder2.querySelectorAll(".kanban-lane")[1];
const cb3 = card3.getBoundingClientRect();
const tb3 = to3.getBoundingClientRect();
const before3 = root.querySelector(
  'figure[data-table-id="tasks"] td[data-row-index="0"][data-col-index="1"]',
).textContent;
drag(
  card3,
  cb3.left + cb3.width / 2,
  cb3.top + cb3.height / 2,
  tb3.left + tb3.width / 2,
  tb3.top + tb3.height / 2,
);
await new Promise((r) => setTimeout(r, 200));
const after3 = root.querySelector(
  'figure[data-table-id="tasks"] td[data-row-index="0"][data-col-index="1"]',
).textContent;
return [
  `three lanes, editable (${lanes.join(",")}/${editable}): ` +
    (lanes.join() === "todo,doing,done" && editable ? "true" : "false"),
  `drag wrote the lane cell (${before} -> ${after}): ` +
    (after === "done" && movedInLane ? "true" : "false"),
  `a drop on the own lane wrote nothing (${afterBack}): ` +
    (afterBack === "done" ? "true" : "false"),
  `the move registered as an undo step: ` + (canUndo ? "true" : "false"),
  `a multi-select lane column refuses the move (${refused}): ` +
    (refused && hint.includes("not draggable") ? "true" : "false"),
  `the refused drag wrote nothing (${before3} -> ${after3}): ` +
    (before3 === after3 ? "true" : "false"),
].join(" | ");
