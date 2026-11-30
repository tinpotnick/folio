import { describe, expect, it } from "vitest";
import { kanbanLanes } from "@folio/engine/kanban";
import { parseDoc, serializeDoc } from "@folio/engine/doc";
import type { Kanban, Table } from "@folio/engine/index";

const table: Table = {
  id: "tasks",
  columns: [
    { name: "task", type: "text" },
    { name: "status", type: "select", options: ["todo", "doing", "done"] },
    { name: "owner", type: "select", options: ["Nick", "Sam"] },
    { name: "rank", type: "number" },
  ],
  rows: [
    ["Write", "doing", "Nick", 2],
    ["Print", "todo", "Sam", 1],
    ["Ship", "done", "Nick", 3],
    ["Void", "", "Sam", 1],
    ["Odd", "blocked", "Nick", 1],
  ],
};

const board: Kanban = {
  id: "b",
  source: "tasks",
  lane: "status",
  card: "task",
  detail: ["owner"],
};

describe("kanbanLanes", () => {
  it("lanes follow the options' declared order, empty ones included", () => {
    const lanes = kanbanLanes(table, board);
    expect(lanes.map((l) => l.name)).toEqual([
      "todo",
      "doing",
      "done",
      "blocked",
    ]);
    // The card counts: todo 1, doing 1, done 1, and the unexpected
    // lane value carries its card after the options.
    expect(lanes.map((l) => l.cards.length)).toEqual([1, 1, 1, 1]);
  });

  it("a blank lane hides the card - a gap, never a lane", () => {
    const lanes = kanbanLanes(table, board);
    const names = lanes.flatMap((l) => l.cards.map((c) => c.title));
    expect(names).toEqual(["Print", "Write", "Ship", "Odd"]);
  });

  it("cards carry their source row and their detail values", () => {
    const lanes = kanbanLanes(table, board);
    const doing = lanes.find((l) => l.name === "doing");
    expect(doing?.cards[0]).toEqual({
      row: 0,
      title: "Write",
      order: null,
      detail: ["Nick"],
    });
  });

  it("an order column sorts the cards within a lane, blanks last", () => {
    const many: Table = {
      ...table,
      rows: [
        ["a", "todo", "Nick", 2],
        ["b", "todo", "Sam", 1],
        ["c", "todo", "Nick", ""],
        ["d", "todo", "Sam", 3],
      ],
    };
    const lanes = kanbanLanes(many, { ...board, order: "rank" });
    expect(lanes[0]?.cards.map((c) => c.title)).toEqual(["b", "a", "d", "c"]);
    expect(lanes[0]?.cards.map((c) => c.order)).toEqual([1, 2, 3, null]);
  });

  it("a non-select lane column is the board's visible error", () => {
    expect(() => kanbanLanes(table, { ...board, lane: "task" })).toThrowError(
      /select column/,
    );
    expect(() => kanbanLanes(table, { ...board, card: "nope" })).toThrowError(
      /unknown column/,
    );
  });
});

describe("kanban round-trip", () => {
  const md = `# T

::: kanban {#board}
source: @tasks
lane: status
card: task
order: rank
detail: [owner, target]
caption: "Sprint 42"
:::
`;
  it("parses and serializes byte-identically", () => {
    const doc = parseDoc(md);
    const kb = doc.blocks[1];
    expect(kb?.kind).toBe("kanban");
    if (kb?.kind !== "kanban") return;
    expect(kb.kanban).toEqual({
      id: "board",
      source: "tasks",
      lane: "status",
      card: "task",
      order: "rank",
      detail: ["owner", "target"],
      caption: "Sprint 42",
    });
    expect(serializeDoc(doc)).toBe(md);
  });

  it("unknown keys and missing keys are parse errors", () => {
    expect(() => parseDoc("::: kanban {#b}\nnope: x\n:::\n")).toThrow();
    expect(() => parseDoc("::: kanban {#b}\nsource: @t\n:::\n")).toThrow();
  });
});
