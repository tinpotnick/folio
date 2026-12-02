// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  formatPathD,
  moveNode,
  parsePathD,
  pathBox,
  removeNode,
  setHandle,
  simplifyPoints,
  splitSegment,
  toggleSegment,
  translatePath,
  type PathData,
} from "@folio/render/svg-path";

const must = (d: string): PathData => {
  const p = parsePathD(d);
  if (!p) throw new Error("parse failed");
  return p;
};

describe("parse/format (spec: docs/specs/svg-app.md, phase 2)", () => {
  it("parses absolute and relative commands, normalizing H/V to L", () => {
    const p = must("M 10 10 h 20 v 10 l 5 -5 z");
    expect(p.closed).toBe(true);
    expect(p.nodes.map((n) => [n.x, n.y])).toEqual([
      [10, 10],
      [30, 10],
      [30, 20],
      [35, 15],
    ]);
    expect(formatPathD(p)).toBe("M 10 10 L 30 10 L 30 20 L 35 15 Z");
  });

  it("is idempotent: format(parse(format(p))) === format(p)", () => {
    const d = "M0 0 C10 0 20 10 30 10 S50 20 60 20 Q70 30 80 20 T100 0 Z";
    const once = formatPathD(must(d));
    const twice = formatPathD(must(once));
    expect(twice).toBe(once);
    expect(once.startsWith("M 0 0 C")).toBe(true);
    expect(once.endsWith("Z")).toBe(true);
  });

  it("converts quadratics to cubics exactly (Q 10 0 20 20)", () => {
    const p = must("M 0 0 Q 10 0 20 20");
    const b = p.nodes[1];
    if (!b || !b.in) throw new Error("no node");
    // (2/3)c + (1/3)q for the in-handle, (2/3)c + (1/3)a for the out.
    expect(b.in.x).toBeCloseTo((2 / 3) * 10 + (1 / 3) * 20);
    expect(b.in.y).toBeCloseTo((1 / 3) * 20);
    expect(formatPathD(p)).toBe("M 0 0 C 6.67 0 13.33 6.67 20 20");
  });

  it("refuses arcs and malformed data (unmodelled stays uneditable)", () => {
    expect(parsePathD("M 0 0 A 10 10 0 0 1 20 20")).toBeNull();
    expect(parsePathD("M 0 0 L nonsense")).toBeNull();
    expect(parsePathD("M 5 5")).toBeNull();
  });

  it("round-trips a hand-written path unchanged in geometry", () => {
    const d = "M 16 16 L 80 16 L 80 64 L 16 64 Z";
    expect(formatPathD(must(d))).toBe(d);
  });
});

describe("node operations", () => {
  const line = (): PathData => {
    const p = parsePathD("M 0 0 L 100 0 L 100 50");
    if (!p) throw new Error("parse failed");
    return p;
  };

  const must = (d: string): PathData => {
    const p = parsePathD(d);
    if (!p) throw new Error("parse failed");
    return p;
  };

  it("translatePath and moveNode move anchors with their handles", () => {
    const p = must("M 0 0 C 10 0 20 10 30 10");
    translatePath(p, 8, 8);
    expect(p.nodes[0]).toMatchObject({ x: 8, y: 8 });
    expect(p.nodes[1]?.in).toEqual({ x: 28, y: 18 });
    moveNode(p, 1, 2, -2);
    expect(p.nodes[1]).toMatchObject({ x: 40, y: 16 });
    expect(p.nodes[1]?.in).toEqual({ x: 30, y: 16 });
    setHandle(p, 0, "out", { x: 1, y: 2 });
    expect(p.nodes[0]?.out).toEqual({ x: 1, y: 2 });
  });

  it("splitSegment on a line inserts the point at t; on a cubic it keeps the shape", () => {
    const l = line();
    const idx = splitSegment(l, 0, 0.5);
    expect(idx).toBe(1);
    expect(l.nodes[1]).toMatchObject({ x: 50, y: 0 });
    expect(formatPathD(l)).toBe("M 0 0 L 50 0 L 100 0 L 100 50");

    const c = must("M 0 0 C 0 100 100 100 100 0");
    splitSegment(c, 0, 0.5);
    // The midpoint of that symmetric cubic is (50, 75).
    expect(c.nodes[1]?.x).toBeCloseTo(50);
    expect(c.nodes[1]?.y).toBeCloseTo(75);
  });

  it("removeNode joins the gap with a straight segment", () => {
    const p = must("M 0 0 C 10 0 20 10 30 10 L 40 0");
    removeNode(p, 1);
    expect(p.nodes.length).toBe(2);
    expect(p.nodes[0]?.out).toBeNull();
    expect(formatPathD(p)).toBe("M 0 0 L 40 0");
  });

  it("toggleSegment turns a line into a curve and back", () => {
    const p = line();
    toggleSegment(p, 0);
    expect(formatPathD(p)).toContain("C");
    toggleSegment(p, 0);
    expect(formatPathD(p)).toBe("M 0 0 L 100 0 L 100 50");
  });

  it("pathBox is the anchor bounding box; simplifyPoints keeps tol spacing and the end", () => {
    const p = line();
    expect(pathBox(p)).toEqual({ x: 0, y: 0, w: 100, h: 50 });
    const pts = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 5, y: 0 },
      { x: 9, y: 0 },
      { x: 10, y: 0 },
    ];
    expect(simplifyPoints(pts, 5)).toEqual([
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
    ]);
  });
});
