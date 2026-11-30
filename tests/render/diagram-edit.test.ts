import { describe, expect, it } from "vitest";
import {
  addEdge,
  edgeOf,
  edgeText,
  flowNodes,
  nextNodeId,
  nodeOf,
  parseFlow,
  removeEdge,
  removeNode,
  serializeFlow,
  setDirection,
  setNode,
} from "@folio/render/diagram-edit";

const FLOW = `graph TD
  A[Start] --> B{Choice}
  B -->|yes| C[End one]
  A -.-> D
  C ---|open| D
  style A fill:#f9f
  E([Stadium])`;

describe("diagram-edit parse", () => {
  it("parses a flowchart: shapes, arrows, labels, raw lines", () => {
    const doc = parseFlow(FLOW);
    expect(doc).not.toBeNull();
    const lines = doc?.lines ?? [];
    expect(lines).toHaveLength(6);
    expect(lines[0]).toEqual({
      kind: "edge",
      edge: {
        from: { id: "A", shape: "rect", label: "Start" },
        to: { id: "B", shape: "diamond", label: "Choice" },
        arrow: "solid",
        label: "",
      },
    });
    expect(lines[1]).toMatchObject({
      kind: "edge",
      edge: { arrow: "solid", label: "yes" },
    });
    expect(lines[2]).toMatchObject({ kind: "edge", edge: { arrow: "dotted" } });
    expect(lines[3]).toMatchObject({
      kind: "edge",
      edge: { arrow: "open", label: "open" },
    });
    // Unmodelled: untouched.
    expect(lines[4]).toEqual({ kind: "raw", text: "  style A fill:#f9f" });
    expect(lines[5]).toEqual({
      kind: "node",
      ref: { id: "E", shape: "stadium", label: "Stadium" },
    });
    expect(doc?.direction).toBe("TD");
  });

  it("accepts flowchart heads, both label forms, longer arrows", () => {
    const doc = parseFlow(
      [
        "flowchart LR",
        "  A -- text --> B",
        "  A -. dotted text .-> C",
        "  B ===> C",
        "  A ---- D",
        "  A ==>|thick label| E",
      ].join("\n"),
    );
    const edges = (doc?.lines ?? []).map((l) =>
      l.kind === "edge" ? l.edge : null,
    );
    expect(doc?.direction).toBe("LR");
    expect(edges[0]).toMatchObject({ arrow: "solid", label: "text" });
    expect(edges[1]).toMatchObject({ arrow: "dotted", label: "dotted text" });
    expect(edges[2]).toMatchObject({ arrow: "thick", label: "" });
    expect(edges[3]).toMatchObject({ arrow: "open", label: "" });
    expect(edges[4]).toMatchObject({ arrow: "thick", label: "thick label" });
  });

  it("refuses non-flowcharts and unmodelled syntax", () => {
    expect(parseFlow("sequenceDiagram\n  A->>B: hi")).toBeNull();
    expect(parseFlow("A --> B")).toBeNull();
    // Quoted labels and reserved words are not modelled.
    const doc = parseFlow(
      'graph TD\n  A["weird [x]"] --> B\n  end[Stop]\n  Q([("Quoted")])',
    );
    const lines = doc?.lines ?? [];
    expect(lines[0]?.kind).toBe("raw");
    expect(lines[1]?.kind).toBe("raw");
    expect(lines[2]?.kind).toBe("raw");
    expect(
      nodeOf(doc ?? { head: "", direction: null, lines: [] }, "A"),
    ).toBeNull();
    // Empty body lines round-trip as raw (the text is byte-kept).
    const blank = parseFlow("graph TD\n  A --> B\n\n");
    expect(blank?.lines[2]).toEqual({ kind: "raw", text: "" });
    expect(serializeFlow(blank as never).endsWith("\n\n")).toBe(true);
  });

  it("round-trips: unmodelled bytes identical, modelled canonical", () => {
    const doc = parseFlow(FLOW);
    expect(doc).not.toBeNull();
    const back = serializeFlow(doc as never);
    const lines = back.split("\n");
    expect(lines[0]).toBe("graph TD");
    expect(lines[1]).toBe("  A[Start] --> B{Choice}");
    expect(lines[2]).toBe("  B -->|yes| C[End one]");
    expect(lines[3]).toBe("  A -.-> D");
    expect(lines[4]).toBe("  C ---|open| D");
    expect(lines[5]).toBe("  style A fill:#f9f");
    expect(lines[6]).toBe("  E([Stadium])");
    // Canonical form is a fixed point.
    expect(serializeFlow(parseFlow(back) as never)).toBe(back);
  });
});

describe("diagram-edit operations", () => {
  const docOf = () =>
    parseFlow(FLOW) as never as ReturnType<typeof parseFlow> & object;

  it("finds nodes and lists them in first-appearance order", () => {
    const doc = docOf();
    expect(nodeOf(doc, "A")).toEqual({
      id: "A",
      shape: "rect",
      label: "Start",
    });
    expect(flowNodes(doc).map((n) => n.id)).toEqual(["A", "B", "C", "D", "E"]);
  });

  it("renaming a node rewrites every restated ref", () => {
    const doc = docOf();
    setNode(doc, "B", { id: "B", shape: "diamond", label: "Pick" });
    const out = serializeFlow(doc);
    expect(out).toContain("A[Start] --> B{Pick}");
    // B restates itself on the yes edge: the rename follows it.
    expect(out).toContain("B{Pick} -->|yes| C[End one]");
  });

  it("removing a node cascades its edges, keeps raw lines", () => {
    const doc = docOf();
    removeNode(doc, "A");
    const out = serializeFlow(doc);
    expect(out).not.toContain("A[Start]");
    expect(out).not.toContain("A -.-> D");
    expect(out).toContain("B -->|yes| C[End one]");
    expect(out).toContain("style A fill:#f9f");
  });

  it("labels and finds edges by endpoint pair; removal is one-way", () => {
    const doc = docOf();
    const e = edgeOf(doc, "A", "B");
    expect(e?.arrow).toBe("solid");
    expect(edgeOf(doc, "C", "D")?.label).toBe("open");
    expect(edgeOf(doc, "D", "C")).toBeNull();
    if (e) {
      expect(edgeText({ ...e, label: "go" })).toBe(
        "A[Start] -->|go| B{Choice}",
      );
    }
    removeEdge(doc, "A", "D");
    expect(serializeFlow(doc)).not.toContain("A -.-> D");
    expect(serializeFlow(doc)).toContain("A[Start] --> B{Choice}");
  });

  it("new edges join the modelled block; ids never collide", () => {
    const doc = docOf();
    addEdge(
      doc,
      { id: "E", shape: "stadium", label: "Stadium" },
      {
        id: "A",
        shape: "rect",
        label: "Start",
      },
    );
    const out = serializeFlow(doc);
    expect(out.split("\n")).toContain("  E([Stadium]) --> A[Start]");
    expect(nextNodeId("graph TD\n  n1[x]\n  n2[y]")).toBe("n3");
    expect(nextNodeId("graph TD\n  style n1 fill:#f9f")).toBe("n2");
  });

  it("flipping direction rewrites the head, keeping the keyword", () => {
    const doc = parseFlow("flowchart TD\n  A --> B");
    setDirection(doc as never, "LR");
    expect(doc?.head).toBe("flowchart LR");
    const bare = parseFlow("graph\n  A --> B");
    setDirection(bare as never, "TD");
    expect(bare?.head).toBe("graph TD");
  });
});
