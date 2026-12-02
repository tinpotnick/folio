import { describe, expect, it } from "vitest";
import { DIAGRAM_TYPES, diagramType } from "@folio/render/diagram-types";
import {
  addRow,
  diagramRows,
  removeRow,
  rowSpec,
  setRowField,
} from "@folio/render/diagram-rows";

/** A row type's starter, as the block holds it. */
function starter(id: (typeof DIAGRAM_TYPES)[number]["id"]): string {
  return diagramType(id).starter;
}

describe("diagram rows", () => {
  it("gives every type but the flowchart a row editor", () => {
    for (const t of DIAGRAM_TYPES) {
      if (t.id === "flowchart") expect(rowSpec(t.id)).toBeNull();
      else expect(rowSpec(t.id), t.id).not.toBeNull();
    }
  });

  it("reads each type's own starter as rows", () => {
    expect(diagramRows(starter("pie"), "pie")).toHaveLength(3);
    expect(diagramRows(starter("sequence"), "sequence")).toHaveLength(2);
    expect(diagramRows(starter("er"), "er")).toHaveLength(2);
    expect(diagramRows(starter("state"), "state")).toHaveLength(3);
    expect(diagramRows(starter("gantt"), "gantt")).toHaveLength(2);
    expect(diagramRows(starter("class"), "class")).toHaveLength(1);
  });

  it("keeps what it does not model byte-identically", () => {
    const pie = 'pie title Split\n  "Alpha" : 40\n  "Beta" : 35';
    expect(setRowField(pie, "pie", 1, "value", "45")).toBe(
      'pie title Split\n  "Alpha" : 45\n  "Beta" : 35',
    );
    // A gantt's metadata lines (title, dateFormat, section) are not
    // rows: they stay, in place, through an edit.
    const gantt = starter("gantt");
    const edited = setRowField(gantt, "gantt", 5, "dur", "9d");
    expect(edited).toContain("  title Plan");
    expect(edited).toContain("  dateFormat YYYY-MM-DD");
    expect(edited).toContain("  section Build");
    expect(edited.match(/8d/g)).toBeNull();
    expect(edited).toContain("9d");
  });

  it("edits one field and leaves the row's arrow and id alone", () => {
    const seq = "sequenceDiagram\n  A-->>B: Hi";
    const out = setRowField(seq, "sequence", 1, "text", "Bye");
    expect(out).toBe("sequenceDiagram\n  A-->>B: Bye");
    // A gantt id is why another task can chain onto it: it survives.
    const gantt =
      "gantt\n  Design :a1, 2026-01-05, 5d\n  Build :a2, after a1, 8d";
    expect(setRowField(gantt, "gantt", 1, "name", "Designed")).toContain(
      "Designed :a1, 2026-01-05, 5d",
    );
    // An indented statement keeps its own indent.
    expect(setRowField('pie\n    "a" : 1', "pie", 1, "value", "2")).toBe(
      'pie\n    "a" : 2',
    );
  });

  it("adds a row of the type's own shape, after the last one", () => {
    const pie = addRow('pie title X\n  "a" : 1', "pie");
    expect(pie.text.split("\n")).toHaveLength(3);
    expect(pie.text.endsWith('"New slice" : 10')).toBe(true);
    expect(pie.line).toBe(2);
    // A gantt task chains onto the id above it, so the new bar is
    // placed rather than floating at an unsaid date.
    const gantt = addRow(starter("gantt"), "gantt", "2026-02-01");
    expect(gantt.text).toContain("after a2");
    // With nothing to chain onto, the document's own date is used.
    const first = addRow(
      "gantt\n  dateFormat YYYY-MM-DD",
      "gantt",
      "2026-02-01",
    );
    expect(first.text).toContain("2026-02-01");
  });

  it("removes exactly one row, and only rows", () => {
    const pie = 'pie title X\n  "a" : 1\n  "b" : 2\n  "c" : 3';
    const out = removeRow(pie, "pie", 2);
    expect(out).toBe('pie title X\n  "a" : 1\n  "c" : 3');
    // Not a row: nothing to remove.
    expect(removeRow(pie, "pie", 0)).toBe(pie);
    expect(removeRow(pie, "pie", 99)).toBe(pie);
  });

  it("round-trips every starter through parse and format", () => {
    // A row the editor cannot re-emit verbatim would drift on the first
    // edit: every starter must be stable under "change nothing".
    let n = 0;
    for (const t of DIAGRAM_TYPES) {
      if (t.id === "flowchart") continue;
      const rows = diagramRows(starter(t.id), t.id);
      expect(rows.length, t.id).toBeGreaterThan(0);
      for (const row of rows) {
        const key = Object.keys(row.values).find((k) => k !== "id");
        if (!key) continue;
        const same = setRowField(
          starter(t.id),
          t.id,
          row.line,
          key,
          row.values[key] ?? "",
        );
        expect(same, `${t.id} line ${row.line}`).toBe(starter(t.id));
        n += 1;
      }
    }
    expect(n).toBeGreaterThan(5);
  });
});
