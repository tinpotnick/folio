/**
 * The rows of a diagram's text (spec: docs/specs/diagram-editors.md).
 *
 * Only flowcharts have structure GESTURES - mermaid keeps their
 * geometry, so the picture can be a canvas. Every other type is a list
 * of statements whose positions the layout engine owns, so their editor
 * is the list itself: one row per statement, its own fields, edited in
 * the bar while the picture stays the preview (/the source below it the
 * detail). A statement the row model does not cover stays in the text,
 * byte-identical, in its place - never reformatted, never dropped.
 *
 * Pure and headless (ADR-0005): parse and format are string functions,
 * so the bar can be tested without a browser.
 */

import type { DiagramTypeId } from "./diagram-types.js";

export type RowField = {
  key: string;
  /** The input's label - what this field IS, in the reader's words. */
  label: string;
  kind?: "text" | "number";
  /** Common values, offered as a datalist (a free-text field still). */
  options?: string[];
  /** The input's width in ch. */
  width?: number;
};

export type RowSpec = {
  /** One row, and many - "slice" / "slices". */
  one: string;
  many: string;
  fields: RowField[];
  /** What a new row starts as. */
  blank: Record<string, string>;
};

export type DiagramRow = {
  /** The line this row's statement is on (0-based, in the whole text). */
  line: number;
  /** The row's fields, plus what the formatter preserves (arrows, ids). */
  values: Record<string, string>;
};

/** A capture group's text (an absent group is empty, never undefined). */
const g = (m: RegExpExecArray, i: number): string => m[i] ?? "";

type RowKind = RowSpec & {
  parse: (line: string) => Record<string, string> | null;
  format: (values: Record<string, string>) => string;
};

const ER_CARDS = [
  "||--o{",
  "||--|{",
  "|o--o{",
  "}o--||",
  "}o--|{",
  "||--||",
  "}o--o{",
];

const KINDS: Record<DiagramTypeId, RowKind | null> = {
  flowchart: null,
  sequence: {
    one: "message",
    many: "messages",
    fields: [
      { key: "from", label: "from", width: 9 },
      { key: "to", label: "to", width: 9 },
      { key: "text", label: "message", width: 18 },
    ],
    blank: { from: "Alice", to: "Bob", text: "Hello", arrow: "->>" },
    parse: (line) => {
      const m =
        /^\s*([\w.*-]+)\s*(-->>|->>|-->|->|--x|-x|--\)|-\))\s*([\w.*-]+)\s*(?::\s*(.*))?$/.exec(
          line,
        );
      if (!m) return null;
      return { from: g(m, 1), arrow: g(m, 2), to: g(m, 3), text: g(m, 4) };
    },
    format: (v) =>
      `  ${v.from}${v.arrow ?? "->>"}${v.to}${v.text ? `: ${v.text}` : ""}`,
  },
  class: {
    one: "relation",
    many: "relations",
    fields: [
      { key: "left", label: "from", width: 10 },
      { key: "right", label: "to", width: 10 },
      { key: "label", label: "label", width: 12 },
    ],
    blank: { left: "A", right: "B", label: "", arrow: "-->" },
    parse: (line) => {
      const m =
        /^\s*([\w-]+)\s*(<\|--|--\|>|\*--|--\*|o--|--o|\.\.>|<\.\.|-->|--|\.\.)\s*([\w-]+)\s*(?::\s*(.*))?$/.exec(
          line,
        );
      if (!m) return null;
      return { left: g(m, 1), arrow: g(m, 2), right: g(m, 3), label: g(m, 4) };
    },
    format: (v) =>
      `  ${v.left} ${v.arrow ?? "-->"} ${v.right}${v.label ? ` : ${v.label}` : ""}`,
  },
  state: {
    one: "transition",
    many: "transitions",
    fields: [
      { key: "from", label: "from", width: 10 },
      { key: "to", label: "to", width: 10 },
      { key: "label", label: "on", width: 12 },
    ],
    blank: { from: "[*]", to: "Draft", label: "" },
    parse: (line) => {
      const m =
        /^\s*(\[\*\]|[\w-]+)\s*-->\s*(\[\*\]|[\w-]+)\s*(?::\s*(.*))?$/.exec(
          line,
        );
      if (!m) return null;
      return { from: g(m, 1), to: g(m, 2), label: g(m, 3) };
    },
    format: (v) => `  ${v.from} --> ${v.to}${v.label ? `: ${v.label}` : ""}`,
  },
  er: {
    one: "relation",
    many: "relations",
    fields: [
      { key: "left", label: "left entity", width: 11 },
      {
        key: "card",
        label: "cardinality",
        width: 9,
        options: ER_CARDS,
      },
      { key: "right", label: "right entity", width: 11 },
      { key: "label", label: "label", width: 10 },
    ],
    blank: { left: "A", card: "||--o{", right: "B", label: "has" },
    parse: (line) => {
      const m = /^\s*([\w-]+)\s+([|}{o-]{2,})\s+([\w-]+)\s*:\s*(.+)$/.exec(
        line,
      );
      if (!m) return null;
      return {
        left: g(m, 1),
        card: g(m, 2),
        right: g(m, 3),
        label: g(m, 4).trim(),
      };
    },
    format: (v) =>
      `  ${v.left} ${v.card ?? "||--o{"} ${v.right} : ${v.label ?? ""}`.trimEnd(),
  },
  pie: {
    one: "slice",
    many: "slices",
    fields: [
      { key: "label", label: "slice name", width: 14 },
      { key: "value", label: "value", kind: "number", width: 7 },
    ],
    blank: { label: "New slice", value: "10" },
    parse: (line) => {
      const m = /^\s*(?:"([^"]*)"|([^":]+?))\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(
        line,
      );
      if (!m) return null;
      return { label: (g(m, 1) || g(m, 2)).trim(), value: g(m, 3) };
    },
    format: (v) => `  "${v.label ?? ""}" : ${v.value || "0"}`,
  },
  gantt: {
    one: "task",
    many: "tasks",
    fields: [
      { key: "name", label: "task", width: 14 },
      { key: "start", label: "start", width: 12 },
      { key: "dur", label: "duration", width: 6 },
    ],
    blank: { name: "New task", start: "", dur: "5d" },
    parse: (line) => {
      // `Task :id, start, 5d` or `Task :start, 5d`. The id is kept so a
      // task others chain onto ("after a1") stays addressable.
      const m = /^\s*([^:\n]+?)\s*:\s*(.+)$/.exec(line);
      if (!m) return null;
      const parts = g(m, 2)
        .split(",")
        .map((p) => p.trim());
      const name = g(m, 1);
      if (parts.length === 3) {
        return {
          name,
          id: parts[0] ?? "",
          start: parts[1] ?? "",
          dur: parts[2] ?? "",
        };
      }
      if (parts.length === 2) {
        return { name, id: "", start: parts[0] ?? "", dur: parts[1] ?? "" };
      }
      return null;
    },
    format: (v) =>
      `  ${v.name} :${v.id ? `${v.id}, ` : ""}${v.start}, ${v.dur || "1d"}`,
  },
};

/** The rows this type is edited as, or null when it has gestures. */
export function rowSpec(type: DiagramTypeId): RowSpec | null {
  const kind = KINDS[type];
  if (!kind) return null;
  return {
    one: kind.one,
    many: kind.many,
    fields: kind.fields,
    blank: kind.blank,
  };
}

/** The rows of a diagram's text: one per statement the model covers,
 * in text order. Everything else stays out of the list. */
export function diagramRows(text: string, type: DiagramTypeId): DiagramRow[] {
  const kind = KINDS[type];
  if (!kind) return [];
  const rows: DiagramRow[] = [];
  text.split("\n").forEach((line, i) => {
    const values = kind.parse(line);
    if (values) rows.push({ line: i, values });
  });
  return rows;
}

/** One field of one row, as a new text: the rest of the block is left
 * byte-identical (only this line's indent is carried over). */
export function setRowField(
  text: string,
  type: DiagramTypeId,
  line: number,
  key: string,
  value: string,
): string {
  const kind = KINDS[type];
  if (!kind) return text;
  const lines = text.split("\n");
  const at = lines[line];
  if (at === undefined) return text;
  const values = kind.parse(at);
  if (!values) return text;
  const indent = /^\s*/.exec(at)?.[0] ?? "";
  lines[line] = indent + kind.format({ ...values, [key]: value }).trimStart();
  return lines.join("\n");
}

/**
 * A new row of this type, after the last row (or at the end of the
 * block when there is none). `today` dates a gantt task that has no
 * task before it to chain onto; the bar passes the document's date.
 */
export function addRow(
  text: string,
  type: DiagramTypeId,
  today = "",
): { text: string; line: number } {
  const kind = KINDS[type];
  if (!kind) return { text, line: -1 };
  const rows = diagramRows(text, type);
  const values = { ...kind.blank };
  const last = rows[rows.length - 1];
  if (type === "gantt") {
    // Chain onto the row above: the ids are what the grammar chains by.
    if (last?.values.id) values.start = `after ${last.values.id}`;
    else if (!values.start) values.start = today || "2026-01-05";
    if (!last?.values.id) values.id = `t${rows.length + 1}`;
  }
  const lines = text.split("\n");
  // Keep any trailing blank line where it is: the block's own edge.
  let at = last ? last.line + 1 : lines.length;
  while (at > 0 && (lines[at - 1] ?? "").trim() === "" && at === lines.length) {
    at -= 1;
  }
  const rendered = kind.format(values);
  lines.splice(at, 0, rendered);
  return { text: lines.join("\n"), line: at };
}

/** Drop one row's statement; nothing else in the text moves. */
export function removeRow(
  text: string,
  type: DiagramTypeId,
  line: number,
): string {
  const kind = KINDS[type];
  if (!kind) return text;
  const lines = text.split("\n");
  const at = lines[line];
  if (at === undefined || !kind.parse(at)) return text;
  lines.splice(line, 1);
  return lines.join("\n");
}
