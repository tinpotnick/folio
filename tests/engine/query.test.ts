import { describe, expect, it } from "vitest";
import {
  executeQuery,
  filterIndexes,
  sortIndexes,
  sortedRows,
} from "@folio/engine/query";
import { recalcTable } from "@folio/engine/recalc";
import type { Chart, Table } from "@folio/engine";

const table: Table = {
  id: "regional-data",
  columns: [
    { name: "region", type: "text" },
    { name: "q2", type: "number" },
    { name: "q3", type: "number" },
  ],
  rows: [
    ["North", 412, 501],
    ["South", 388, 394],
    ["Midlands", 301, 355],
  ],
};

function chart(query: Chart["query"]): Chart {
  return { source: "regional-data", query, type: "bar" };
}

describe("executeQuery", () => {
  it("selects and sorts desc by numeric column", () => {
    const out = executeQuery(
      table,
      chart({
        select: ["region", "q3"],
        sort: { by: "q3", order: "desc" },
      }),
    );
    expect(out.columns).toEqual(["region", "q3"]);
    expect(out.rows).toEqual(
      [
        ["North", 501],
        ["Midlands", 355],
        ["South", 394],
      ].sort((a, b) => (b[1] as number) - (a[1] as number)),
    );
  });

  it("filters with gt", () => {
    const out = executeQuery(
      table,
      chart({
        select: ["region"],
        filter: { column: "q2", op: "gt", value: 350 },
      }),
    );
    expect(out.rows.map((r) => r[0])).toEqual(["North", "South"]);
  });

  it("sorts numerically with empty cells last in asc order", () => {
    const t: Table = {
      id: "t",
      columns: [
        { name: "region", type: "text" },
        { name: "v", type: "number" },
      ],
      rows: [
        ["b", 2],
        ["empty", ""],
        ["a", 10],
      ],
    };
    const asc = executeQuery(
      t,
      chart({
        select: ["region"],
        sort: { by: "v", order: "asc" },
      }),
    );
    expect(asc.rows.map((r) => r[0])).toEqual(["b", "a", "empty"]);
    const desc = executeQuery(
      t,
      chart({
        select: ["region"],
        sort: { by: "v", order: "desc" },
      }),
    );
    expect(desc.rows.map((r) => r[0])).toEqual(["a", "b", "empty"]);
  });

  it("throws on unknown select column", () => {
    expect(() => executeQuery(table, chart({ select: ["nope"] }))).toThrow(
      /Unknown column/,
    );
  });

  it("filters with a Jexl expression (and + text comparison)", () => {
    const out = executeQuery(
      table,
      chart({
        select: ["region", "q3"],
        filter: "q2 > 300 && region != 'South'",
      }),
    );
    expect(out.rows.map((r) => r[0])).toEqual(["North", "Midlands"]);
  });

  it("the legacy {column, op, value} filter still works", () => {
    const out = executeQuery(
      table,
      chart({
        select: ["region", "q3"],
        filter: { column: "q2", op: "gt", value: 400 },
      }),
    );
    expect(out.rows.map((r) => r[0])).toEqual(["North"]);
  });

  it("an expression filter with an unknown column is a visible error", () => {
    expect(() =>
      executeQuery(table, chart({ select: ["region"], filter: "missing > 1" })),
    ).toThrow(/Filter error: unknown column 'missing'/);
  });

  it("throws on unknown filter column", () => {
    expect(() =>
      executeQuery(
        table,
        chart({
          select: ["region"],
          filter: { column: "nope", op: "eq", value: 1 },
        }),
      ),
    ).toThrow(/Unknown column/);
  });
});

describe("grouped queries (spec: docs/specs/chart-rendering.md, 'Grouped queries')", () => {
  // A long CDR-like table: day, destination, billed.
  const calls: Table = {
    id: "calls",
    columns: [
      { name: "day", type: "date" },
      { name: "dest", type: "text" },
      { name: "billed", type: "number" },
      { name: "answered", type: "number" },
    ],
    rows: [
      ["2026-03-01", "999", 1.5, 1],
      ["2026-03-01", "999", 2.5, 0],
      ["2026-03-01", "+44207", 0.75, 1],
      ["2026-03-02", "999", 4, 1],
      ["2026-03-02", "+44207", "", 0], // blank billed: skipped, not zero
    ],
  };

  it("groups by one column and counts rows by default", () => {
    const out = executeQuery(
      calls,
      chart({ select: ["day", "count"], group: ["day"] }),
    );
    expect(out.columns).toEqual(["day", "count"]);
    expect(out.rows).toEqual([
      ["2026-03-01", 3],
      ["2026-03-02", 2],
    ]);
  });

  it("groups by a, then b - one row per combination, first-appearance order", () => {
    const out = executeQuery(
      calls,
      chart({
        select: ["day", "dest", "n", "billed"],
        group: ["day", "dest"],
        agg: { n: "count", billed: "sum(billed)" },
      }),
    );
    expect(out.columns).toEqual(["day", "dest", "n", "billed"]);
    expect(out.rows).toEqual([
      ["2026-03-01", "999", 2, 4],
      ["2026-03-01", "+44207", 1, 0.75],
      ["2026-03-02", "999", 1, 4],
      ["2026-03-02", "+44207", 1, ""], // blank billed -> blank, not 0
    ]);
  });

  it("aggregates sum, avg, min, max over numeric values only", () => {
    const out = executeQuery(
      calls,
      chart({
        select: ["dest", "total", "mean", "lo", "hi"],
        group: ["dest"],
        agg: {
          total: "sum(billed)",
          mean: "avg(billed)",
          lo: "min(billed)",
          hi: "max(billed)",
        },
      }),
    );
    expect(out.rows).toEqual([
      ["999", 8, 8 / 3, 1.5, 4],
      ["+44207", 0.75, 0.75, 0.75, 0.75],
    ]);
  });

  it("answer rate = avg of a 0/1 column, filtered and sorted desc with a limit", () => {
    const out = executeQuery(
      calls,
      chart({
        select: ["day", "rate"],
        group: ["day"],
        agg: { rate: "avg(answered)" },
        filter: "billed != '' || answered == 0", // keeps all 5 rows here
        sort: { by: "rate", order: "desc" },
        limit: 1,
      }),
    );
    // day1: (1+0+1)/3 = 2/3 beats day2's 1/2.
    expect(out.rows).toEqual([["2026-03-01", 2 / 3]]);
  });

  it("limit alone caps plain query rows", () => {
    const out = executeQuery(
      calls,
      chart({ select: ["day", "billed"], limit: 2 }),
    );
    expect(out.rows).toHaveLength(2);
  });

  it("rejects an unknown aggregate and an unknown group column", () => {
    expect(() =>
      executeQuery(
        calls,
        chart({
          select: ["day", "x"],
          group: ["day"],
          agg: { x: "median(billed)" },
        }),
      ),
    ).toThrow(/Unknown aggregate/);
    expect(() =>
      executeQuery(calls, chart({ select: ["nope"], group: ["nope"] })),
    ).toThrow(/Unknown column/);
  });
});

describe("filterIndexes / sortIndexes (dataset browser primitives)", () => {
  const table: Table = {
    id: "t",
    columns: [
      { name: "region", type: "text" },
      { name: "v", type: "number" },
    ],
    rows: [
      ["North", 10],
      ["South", 40],
      ["North", 20],
    ],
  };

  it("filterIndexes returns MODEL row indexes, not rows", () => {
    expect(filterIndexes(table, "region == 'North'")).toEqual([0, 2]);
    expect(filterIndexes(table, "v > 15")).toEqual([1, 2]);
  });

  it("filterIndexes throws on an unknown column", () => {
    expect(() => filterIndexes(table, "nope > 1")).toThrow(/unknown column/);
  });

  it("chart filters see the math constants (a column shadows them)", () => {
    // tau*3 is about 18.85 - rows 1 and 2 clear the bar.
    expect(filterIndexes(table, "v > tau * 3")).toEqual([1, 2]);
    expect(filterIndexes(table, "v > 5")).toEqual([0, 1, 2]);
    const withE: Table = {
      id: "t2",
      columns: [
        { name: "e", type: "number" },
        { name: "v", type: "number" },
      ],
      rows: [
        [100, 1],
        [1, 2],
      ],
    };
    // The COLUMN e (100, 1) shadows Euler's number.
    expect(filterIndexes(withE, "e > 50")).toEqual([0]);
  });

  it("sortIndexes sorts indexes without touching the model", () => {
    expect(sortIndexes(table, "v", "desc")).toEqual([1, 2, 0]);
    expect(sortIndexes(table, "v", "asc")).toEqual([0, 2, 1]);
    expect(table.rows[0]).toEqual(["North", 10]);
  });
});

describe("sortedRows (the context menu's model sort, spec: docs/specs/table-context-menu.md)", () => {
  const table: Table = {
    id: "t",
    columns: [
      { name: "region", type: "text" },
      { name: "v", type: "number" },
    ],
    rows: [
      ["North", 10],
      ["South", 40],
      ["Midlands", 20],
      ["East", ""],
    ],
  };

  it("reorders rows, blanks last, without mutating the table", () => {
    const asc = sortedRows(table, "v", "asc");
    expect(asc.map((r) => r[0])).toEqual([
      "North",
      "Midlands",
      "South",
      "East",
    ]);
    const desc = sortedRows(table, "v", "desc");
    expect(desc.map((r) => r[0])).toEqual([
      "South",
      "Midlands",
      "North",
      "East",
    ]);
    expect(table.rows[0]).toEqual(["North", 10]);
  });

  it("sorts text columns collated, and sorts by computed values when given the recalculated table", () => {
    const t: Table = {
      id: "t2",
      columns: [
        { name: "name", type: "text" },
        { name: "base", type: "number" },
        { name: "double", type: "formula", expr: "base * 2" },
      ],
      rows: [
        ["pear", 3, ""],
        ["apple", 10, ""],
        ["fig", 1, ""],
      ],
    };
    expect(sortedRows(t, "name", "asc").map((r) => r[0])).toEqual([
      "apple",
      "fig",
      "pear",
    ]);
    // Raw formula cells are empty - sorting by them needs the
    // recalculated table (what the component passes).
    const recalced = recalcTable(t);
    expect(sortedRows(t, "double", "desc", recalced).map((r) => r[0])).toEqual([
      "apple",
      "pear",
      "fig",
    ]);
  });
});

it("filter and sort compose: sorting never resurrects filtered rows", () => {
  const out = executeQuery(
    {
      id: "t",
      columns: [
        { name: "region", type: "text" },
        { name: "q2", type: "number" },
        { name: "growth", type: "number" },
      ],
      rows: [
        ["North", 412, 0.21],
        ["South", 388, 0.015],
        ["Midlands", 301, 0.179],
      ],
    },
    {
      id: "c",
      source: "t",
      query: {
        select: ["region", "growth"],
        filter: "q2 > 400",
        sort: { by: "growth", order: "desc" },
      },
      type: "bar",
    },
  );
  expect(out.rows).toEqual([["North", 0.21]]);
});

describe("rowIndexes (interactive figures)", () => {
  it("carries the source row per output row through filter, sort and limit", () => {
    const out = executeQuery(
      table,
      chart({
        select: ["region", "q3"],
        filter: { column: "q2", op: "gt", value: 300 },
        sort: { by: "q3", order: "desc" },
        limit: 2,
      }),
    );
    // Source rows 0 (North) and 1 (South) survive the filter; the
    // desc sort keeps their order here. A write-back maps mark ->
    // row through these (docs/specs/interactive-figures.md).
    expect(out.rowIndexes).toEqual([0, 1]);
    expect(out.rows.map((r) => r[0])).toEqual(["North", "South"]);
  });

  it("reorders with the sort, so a mark still finds its row", () => {
    const out = executeQuery(
      table,
      chart({
        select: ["region", "q3"],
        sort: { by: "q3", order: "asc" },
      }),
    );
    expect(out.rows.map((r) => r[0])).toEqual(["Midlands", "South", "North"]);
    expect(out.rowIndexes).toEqual([2, 1, 0]);
  });

  it("a grouped query carries none (output rows map to no single row)", () => {
    const out = executeQuery(
      table,
      chart({
        group: ["region"],
        agg: { n: "count" },
        select: ["region", "n"],
      }),
    );
    expect(out.rowIndexes).toBeUndefined();
  });
});
