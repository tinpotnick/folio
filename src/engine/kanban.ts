/**
 * Kanban grouping (spec: docs/specs/kanban.md): pure computation,
 * zero UI - the lanes a board draws from a table. The interactive
 * host maps a card back to its source row through `row`, so a drag
 * is a model write (docs/specs/interactive-figures.md).
 */
import type { Kanban, Table } from "./index.js";

/** One lane's card: the source row it edits, its title, its sort
 * order, and its muted detail values. */
export interface KanbanCard {
  /** The SOURCE table row this card edits (write-back). */
  row: number;
  title: string;
  /** The order column's value, or null without one. */
  order: number | null;
  /** The detail columns' display values, in declared order. */
  detail: string[];
}

export interface KanbanLane {
  name: string;
  cards: KanbanCard[];
}

/**
 * The lanes of a board over `table`: one per lane-column value. The
 * lane column's OPTIONS come first, in their declared order - they
 * are the board's shape - then any value outside the options, in
 * first-appearance order (a cell typed in Markdown that is not an
 * option still has its lane, visibly). A BLANK lane hides the
 * card: a blank is a gap, never a lane.
 *
 * Cards within a lane sort by the order column (blank last), else
 * by the table's row order - the board never invents an order the
 * table does not carry.
 */
export function kanbanLanes(table: Table, kanban: Kanban): KanbanLane[] {
  const ci = (name: string): number =>
    table.columns.findIndex((c) => c.name === name);
  const laneCi = ci(kanban.lane);
  const cardCi = ci(kanban.card);
  const orderCi = kanban.order !== undefined ? ci(kanban.order) : -1;
  const detailCi = (kanban.detail ?? []).map(ci);
  if (laneCi < 0 || cardCi < 0 || detailCi.some((c) => c < 0)) {
    const missing = [kanban.lane, kanban.card, ...(kanban.detail ?? [])]
      .filter((n) => ci(n) < 0)
      .join(", ");
    throw new Error(`kanban: unknown column(s) '${missing}'`);
  }
  if (kanban.order !== undefined && orderCi < 0) {
    throw new Error(`kanban: unknown order column '${kanban.order}'`);
  }
  const laneCol = table.columns[laneCi];
  if (laneCol?.type !== "select") {
    throw new Error(
      `kanban: the lane column '${kanban.lane}' must be a select column`,
    );
  }
  // The lanes: the options first, then unexpected values.
  const names = [...(laneCol.options ?? [])];
  const byName = new Map<string, KanbanLane>(
    names.map((name) => [name, { name, cards: [] }]),
  );
  table.rows.forEach((row, r) => {
    const lane = String(row[laneCi] ?? "").trim();
    if (lane === "") return; // A blank lane is no lane at all.
    if (!byName.has(lane)) {
      byName.set(lane, { name: lane, cards: [] });
      names.push(lane);
    }
    const orderRaw = orderCi >= 0 ? row[orderCi] : undefined;
    const order =
      orderCi >= 0 && orderRaw !== "" && orderRaw !== null
        ? Number(orderRaw)
        : null;
    (byName.get(lane) as KanbanLane).cards.push({
      row: r,
      title: String(row[cardCi] ?? ""),
      order: order !== null && Number.isFinite(order) ? order : null,
      detail: detailCi.map((c) => String(row[c] ?? "")),
    });
  });
  const lanes = names
    .map((name) => byName.get(name) as KanbanLane)
    .filter(
      (l) => l.cards.length > 0 || (laneCol.options ?? []).includes(l.name),
    );
  for (const l of lanes) {
    if (orderCi >= 0) {
      l.cards.sort((a, b) => {
        if (a.order !== null && b.order !== null) return a.order - b.order;
        if (a.order !== null) return -1;
        if (b.order !== null) return 1;
        return a.row - b.row;
      });
    }
  }
  return lanes;
}
