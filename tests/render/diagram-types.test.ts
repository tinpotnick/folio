import { describe, expect, it } from "vitest";
import {
  DIAGRAM_TYPES,
  diagramType,
  diagramTypeOf,
  retypeDiagram,
} from "@folio/render/diagram-types";

describe("mermaid diagram types", () => {
  it("detects every type from its own starter", () => {
    // A starter that does not detect as its own type is a type whose
    // picker reads "As written" the moment it is inserted.
    for (const t of DIAGRAM_TYPES) {
      expect(diagramTypeOf(t.starter), t.id).toBe(t.id);
    }
  });

  it("reads the type through comments and blank lines", () => {
    expect(diagramTypeOf("\n%% a note\ngraph LR\n  A --> B")).toBe("flowchart");
    expect(diagramTypeOf("  %%{init: {}}%%\nsequenceDiagram")).toBe("sequence");
  });

  it("names types it does not know as null", () => {
    expect(diagramTypeOf("mindmap\n  root")).toBeNull();
    expect(diagramTypeOf("")).toBeNull();
    expect(diagramTypeOf("   \n\n")).toBeNull();
  });

  it("keeps a diagram's text when it is already its type", () => {
    const text = "graph TD\n  A[Start] --> B[End]";
    expect(retypeDiagram(text, "flowchart")).toBe(text);
    const pie = 'pie title X\n  "a" : 1';
    expect(retypeDiagram(pie, "pie")).toBe(pie);
  });

  it("switches type by starting that type's template, never a half conversion", () => {
    // The grammars do not convert: a sequence cannot become a pie, so
    // the body is replaced with the pie starter (one undo step).
    expect(retypeDiagram(diagramType("sequence").starter, "pie")).toBe(
      diagramType("pie").starter,
    );
    expect(diagramTypeOf(retypeDiagram("mindmap", "er"))).toBe("er");
  });

  it("labels every type and gives it a palette noun", () => {
    const ids = DIAGRAM_TYPES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of DIAGRAM_TYPES) {
      expect(t.label.trim()).not.toBe("");
      expect(t.noun.trim()).not.toBe("");
    }
  });
});
