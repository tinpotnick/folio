/**
 * Chart query execution over typed tables (ADR-0004).
 * A chart is a query; this module computes it headlessly.
 */
import jexl, { type Expression } from "jexl";
import type { Cell, Chart, Table } from "./index.js";
import { CONSTANTS, KEYWORDS, TRANSFORMS, unaryMinus } from "./recalc.js";

/** A filter parsed once per text, not once per row. */
const filterCache = new Map<string, Expression>();
function filterExpression(expr: string): Expression {
  let compiled = filterCache.get(expr);
  if (!compiled) {
    compiled = jexl.compile(unaryMinus(expr));
    if (filterCache.size > 500) filterCache.clear();
    filterCache.set(expr, compiled);
  }
  return compiled;
}

export interface QueryResult {
  columns: string[];
  rows: Cell[][];
  /**
   * Interactive figures (spec: docs/specs/interactive-figures.md):
   * the SOURCE row index behind each output row, so a write-back
   * gesture maps a mark to the row it edits - filter, sort and
   * limit included. Absent when output rows do not map to single
   * source rows (grouped queries) or for callers that do not need
   * it.
   */
  rowIndexes?: number[];
}

function columnIndex(table: Table, name: string): number {
  const idx = table.columns.findIndex((c) => c.name === name);
  if (idx < 0) throw new Error(`Unknown column: '${name}' (table ${table.id})`);
  return idx;
}

function compare(a: Cell, b: Cell): number {
  const na = numericValue(a);
  const nb = numericValue(b);
  if (na !== null && nb !== null) return na - nb;
  if (na !== null) return -1;
  if (nb !== null) return 1;
  if (a === "" && b === "") return 0;
  if (a === "") return 1;
  if (b === "") return -1;
  return String(a).localeCompare(String(b));
}

function numericValue(c: Cell): number | null {
  if (typeof c === "number") return c;
  if (
    typeof c === "string" &&
    c.trim() !== "" &&
    /^-?[0-9]+(\.[0-9]+)?$/.test(c.trim())
  ) {
    return parseFloat(c.trim());
  }
  return null;
}

/**
 * The row indexes a Jexl filter keeps, in model order. Indexes -
 * not rows - so callers (the chart pipeline, the dataset browser)
 * can map kept rows back to their model positions.
 */
export function filterIndexes(table: Table, expr: string): number[] {
  // A typo'd column must be a visible error, not a silently empty
  // result (Jexl resolves unknown names to undefined).
  const stripped = expr.replace(/'[^']*'|"[^"]*"/g, "");
  const known = new Set(table.columns.map((c) => c.name));
  for (const m of stripped.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) {
    const name = m[0];
    if (KEYWORDS.has(name) || TRANSFORMS.has(name) || name in CONSTANTS) {
      continue;
    }
    if (!known.has(name)) {
      throw new Error(
        `Filter error: unknown column '${name}' (table ${table.id})`,
      );
    }
  }
  const out: number[] = [];
  table.rows.forEach((r, i) => {
    // Constants first, so a column of the same name shadows them.
    const ctx: Record<string, unknown> = { ...CONSTANTS };
    table.columns.forEach((c, ci) => {
      const v = r[ci];
      ctx[c.name] = v === undefined ? Number.NaN : v;
    });
    const keep = filterExpression(expr).evalSync(ctx);
    if (
      keep === true ||
      (typeof keep === "number" && keep !== 0 && Number.isFinite(keep))
    ) {
      out.push(i);
    }
  });
  return out;
}

/**
 * Row indexes sorted by one column - a view sort, never a model
 * write. Numbers first-class, empties last, text collated.
 */
export function sortIndexes(
  table: Table,
  by: string,
  order: "asc" | "desc",
): number[] {
  const idx = columnIndex(table, by);
  const sign = order === "desc" ? -1 : 1;
  return table.rows
    .map((_, i) => i)
    .sort((x, y) => {
      const a = table.rows[x]?.[idx] ?? "";
      const b = table.rows[y]?.[idx] ?? "";
      const aEmpty = a === "";
      const bEmpty = b === "";
      if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
      if (aEmpty && bEmpty) return 0;
      return sign * compare(a, b);
    });
}

/**
 * A table's rows reordered by one column - the MODEL sort behind the
 * table context menu's Sort ascending/descending (spec:
 * docs/specs/table-context-menu.md), unlike sortIndexes' view sort.
 * Same comparison (numbers first-class, empties last, text collated);
 * pass the recalculated table as `values` to sort a formula column by
 * what it computes. Returns new row arrays; the table is not mutated.
 */
export function sortedRows(
  table: Table,
  by: string,
  order: "asc" | "desc",
  values?: Table,
): Cell[][] {
  const src = values ?? table;
  return sortIndexes(src, by, order).map((i) => table.rows[i]?.slice() ?? []);
}

const AGG_FNS = ["count", "sum", "avg", "min", "max"] as const;
type AggFn = (typeof AGG_FNS)[number];

interface AggSpec {
  out: string;
  fn: AggFn;
  colIdx: number | null;
}

/** Parse one agg spec: "count" or "fn(column)". */
function parseAgg(out: string, spec: string, table: Table): AggSpec {
  const m = /^([A-Za-z]+)(?:\(([^)]*)\))?$/.exec(spec.trim());
  const fn = m?.[1]?.toLowerCase() ?? "";
  if (!m || !(AGG_FNS as readonly string[]).includes(fn)) {
    throw new Error(
      `Unknown aggregate '${spec}' for '${out}' (use ${AGG_FNS.join(", ")})`,
    );
  }
  const col = m[2]?.trim();
  return {
    out,
    fn: fn as AggFn,
    colIdx: col ? columnIndex(table, col) : null,
  };
}

/** One aggregate over the group's rows. Blanks are skipped, never
 * zeros; a group with no numeric values gets a blank, not a 0. */
function aggregate(spec: AggSpec, rows: number[], table: Table): Cell {
  if (spec.fn === "count") {
    if (spec.colIdx === null) return rows.length;
    return rows.filter((i) => {
      const v = table.rows[i]?.[spec.colIdx ?? -1];
      return v !== "" && v !== undefined && v !== null;
    }).length;
  }
  const vals = rows
    .map((i) => numericValue(table.rows[i]?.[spec.colIdx ?? -1] ?? ""))
    .filter((v): v is number => v !== null);
  if (vals.length === 0) return "";
  const sum = vals.reduce((x, y) => x + y, 0);
  if (spec.fn === "sum") return sum;
  if (spec.fn === "avg") return sum / vals.length;
  if (spec.fn === "min") return Math.min(...vals);
  return Math.max(...vals);
}

/**
 * A grouped query: one output row per combination of the group
 * columns (by a, then b), in first-appearance order, each carrying
 * the aggregates. Sort then applies to the OUTPUT rows; limit keeps
 * the first N of them.
 */
function executeGrouped(
  table: Table,
  query: Chart["query"],
  indexes: number[],
): QueryResult {
  const group = query.group ?? [];
  const gIdx = group.map((name) => columnIndex(table, name));
  const aggs = Object.entries(query.agg ?? { count: "count" }).map(
    ([out, spec]) => parseAgg(out, spec, table),
  );
  const groups = new Map<string, { key: Cell[]; rows: number[] }>();
  for (const i of indexes) {
    const key = gIdx.map((gi) => table.rows[i]?.[gi] ?? "");
    const k = JSON.stringify(key);
    let g = groups.get(k);
    if (!g) {
      g = { key, rows: [] };
      groups.set(k, g);
    }
    g.rows.push(i);
  }
  const columns = [...group, ...aggs.map((a) => a.out)];
  let rows: Cell[][] = [...groups.values()].map((g) => [
    ...g.key,
    ...aggs.map((a) => aggregate(a, g.rows, table)),
  ]);
  if (query.sort) {
    const si = columns.indexOf(query.sort.by);
    if (si < 0) {
      throw new Error(
        `Unknown column: '${query.sort.by}' (grouped output has: ${columns.join(", ")})`,
      );
    }
    const sign = query.sort.order === "desc" ? -1 : 1;
    rows = rows
      .map((r, i) => ({ r, i }))
      .sort((x, y) => sign * compare(x.r[si] ?? "", y.r[si] ?? "") || x.i - y.i)
      .map((x) => x.r);
  }
  if (query.limit !== undefined) rows = rows.slice(0, Math.max(0, query.limit));
  return { columns, rows };
}

export function executeQuery(table: Table, chart: Chart): QueryResult {
  const { query } = chart;

  // The pipeline works on MODEL ROW INDEXES so filter and sort
  // compose (sorting must not resurrect filtered-out rows - the
  // bug the old row-swap had).
  let indexes = table.rows.map((_, i) => i);
  if (query.filter) {
    if (typeof query.filter === "string") {
      // A Jexl expression filter: the same language as table
      // formulas, evaluated per row against the recalced table
      // (any column, text included: "q2 > 400 and region != 'South'").
      indexes = filterIndexes(table, query.filter);
    } else {
      const { column, op, value } = query.filter;
      const idx = columnIndex(table, column);
      indexes = indexes.filter((i) => {
        const cell = table.rows[i]?.[idx];
        if (cell === undefined) return false;
        switch (op) {
          case "eq":
            return cell === value;
          case "gt":
            return compare(cell, value) > 0;
          case "lt":
            return compare(cell, value) < 0;
          default:
            throw new Error(`Unknown filter op: '${op}'`);
        }
      });
    }
  }
  if (query.group?.length) {
    // Grouped query: filter applies, then group/aggregate; sort and
    // limit act on the output rows (executeGrouped).
    return executeGrouped(table, query, indexes);
  }
  if (query.sort) {
    const keep = new Set(indexes);
    indexes = sortIndexes(table, query.sort.by, query.sort.order).filter((i) =>
      keep.has(i),
    );
  }
  for (const name of query.select) columnIndex(table, name);
  const selected = query.select.map((name) => columnIndex(table, name));
  let rows = indexes.map((i) => table.rows[i] ?? []) as Cell[][];
  if (query.limit !== undefined) {
    rows = rows.slice(0, Math.max(0, query.limit));
  }
  const kept = indexes.slice(0, rows.length);
  return {
    columns: query.select,
    rows: rows.map((r) => selected.map((i) => r[i] ?? "")),
    rowIndexes: kept,
  };
}
