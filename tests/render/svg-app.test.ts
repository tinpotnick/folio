// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  appBoxEl,
  appShapes,
  appMoveEl,
  boxesHit,
  commitMarkup,
  copyMarkup,
  duplicateEl,
  fitView,
  groupEls,
  insertShape,
  flipEls,
  growViewBox,
  intersectShapes,
  isNodeEditable,
  makeLinearGradient,
  makeMarker,
  marqueeBox,
  moveEls,
  panBy,
  pasteShapes,
  pathDataFor,
  shapeToPath,
  pathDataOf,
  rotateEls,
  setPaint,
  subtractShapes,
  ungroupEl,
  uniqueId,
  writePathD,
  zoomAt,
  zDown,
  zToBack,
  zToFront,
  zUp,
} from "@folio/render/svg-app";
import { parseSvg, shapeBox, viewBoxOf } from "@folio/render/svg-edit";

const base = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120">
  <rect x="16" y="16" width="64" height="48" fill="var(--folio-accent)"/>
  <circle cx="160" cy="60" r="24"/>
  <path d="M200 20 L 230 40" stroke="currentColor"/>
</svg>`;

const load = (markup = base): SVGSVGElement => {
  const svg = parseSvg(markup);
  if (!svg) throw new Error("not svg");
  return svg;
};

const first = (svg: SVGSVGElement): SVGElement => {
  const el = appShapes(svg)[0];
  if (!el) throw new Error("no shape");
  return el;
};

describe("view math (spec: docs/specs/svg-app.md)", () => {
  const vb = { x: 0, y: 0, w: 240, h: 120 };

  it("fitView centers the canvas in the viewport with padding", () => {
    const v = fitView(vb, 500, 300, 20);
    // scale limited by width: (500-40)/240 = 1.9167
    expect(v.scale).toBeCloseTo((500 - 40) / 240);
    // canvas center (120, 60) maps to viewport center (250, 150)
    expect(120 - v.ox).toBeCloseTo(250 / v.scale);
    expect(60 - v.oy).toBeCloseTo(150 / v.scale);
  });

  it("zoomAt keeps the point under the cursor fixed and clamps", () => {
    const v0 = { scale: 1, ox: 0, oy: 0 };
    const v1 = zoomAt(v0, 100, 50, 2);
    expect(v1.scale).toBe(2);
    // the viewBox point under (100, 50) is unchanged
    expect(v1.ox + 100 / v1.scale).toBeCloseTo(100);
    expect(v1.oy + 50 / v1.scale).toBeCloseTo(50);
    const v2 = zoomAt(v1, 0, 0, 1e9);
    expect(v2.scale).toBeLessThanOrEqual(64);
  });

  it("panBy moves the origin opposite the screen delta", () => {
    const v = panBy({ scale: 2, ox: 10, oy: 20 }, 40, -10);
    expect(v.ox).toBeCloseTo(10 - 40 / 2);
    expect(v.oy).toBeCloseTo(20 - -10 / 2);
  });
});

describe("marquee (spec: docs/specs/svg-app.md)", () => {
  it("normalizes the drag box and hits overlapping shape boxes", () => {
    const box = marqueeBox({ x: 100, y: 80 }, { x: 20, y: 10 });
    expect(box).toEqual({ x: 20, y: 10, w: 80, h: 70 });
    expect(boxesHit(box, { x: 16, y: 16, w: 64, h: 48 })).toBe(true);
    expect(boxesHit(box, { x: 200, y: 90, w: 20, h: 20 })).toBe(false);
  });
});

describe("creation and model ops", () => {
  it("insertShape writes the same defaults as the in-place editor, snapped by the caller", () => {
    const svg = load();
    const el = insertShape(svg, "rect", 120, 60);
    expect(el.getAttribute("x")).toBe("88");
    expect(el.getAttribute("y")).toBe("36");
    expect(el.getAttribute("fill")).toBe("var(--folio-accent)");
    const t = insertShape(svg, "text", 120, 60);
    expect(t.textContent).toBe("Text");
    // The app models paths too (phase 2): rect, circle, path + the
    // two inserted = 5 grabbable elements.
    expect(appShapes(svg).length).toBe(5);
  });

  it("moveEls and setPaint touch every selected shape", () => {
    const svg = load();
    const shapes = appShapes(svg);
    const rect = first(svg);
    moveEls(shapes, 8, -8);
    expect(rect.getAttribute("x")).toBe("24");
    expect(rect.getAttribute("y")).toBe("8");
    setPaint(shapes, "fill", "#ff0000");
    expect(rect.getAttribute("fill")).toBe("#ff0000");
    setPaint(shapes, "stroke", null);
    expect(rect.hasAttribute("stroke")).toBe(false);
  });

  it("z-order ops reorder the markup", () => {
    const svg = load();
    const rect = first(svg);
    zToFront(rect);
    expect(svg.lastElementChild).toBe(rect);
    zToBack(rect);
    expect(svg.firstElementChild).toBe(rect);
    zUp(rect); // [circle, rect, path]
    expect(svg.children[1]).toBe(rect);
    zDown(rect);
    expect(svg.firstElementChild).toBe(rect);
  });

  it("duplicateEl copies one grid step away, after the original", () => {
    const svg = load();
    const rect = first(svg);
    const copy = duplicateEl(rect);
    expect(copy.getAttribute("x")).toBe("24");
    expect(copy.getAttribute("y")).toBe("24");
    expect(rect.nextElementSibling).toBe(copy);
  });

  it("commitMarkup strips the host overlay and stays canonical/idempotent", () => {
    const svg = load();
    const frame = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "rect",
    );
    frame.setAttribute("data-svg-edit", "1");
    frame.setAttribute("data-svg-ui", "1");
    svg.appendChild(frame);
    const out = commitMarkup(svg);
    expect(out).not.toContain("data-svg-edit");
    expect(out).not.toContain("data-svg-ui");
    expect(out).toContain('<rect x="16" y="16" width="64" height="48"');
    const again = commitMarkup(load(out));
    expect(again).toBe(out);
  });

  it("commitMarkup strips the app canvas's host class/style from the root", () => {
    const svg = load();
    svg.setAttribute("class", "folio-svgapp-canvas");
    svg.setAttribute("style", "left: 24px; top: 76px; width: 999px;");
    const out = commitMarkup(svg);
    expect(out).not.toContain("folio-svgapp-canvas");
    expect(out).not.toContain("style=");
    expect(out).toContain('viewBox="0 0 240 120"');
  });

  it("viewBoxOf feeds the app's frame", () => {
    expect(viewBoxOf(load())).toEqual({ x: 0, y: 0, w: 240, h: 120 });
    expect(shapeBox(first(load()))).toEqual({
      x: 16,
      y: 16,
      w: 64,
      h: 48,
    });
  });
});

describe("phase 3: groups, layers, defs, booleans", () => {
  it("groupEls wraps the selection in a <g> at its z position; ungroupEl frees it", () => {
    const svg = load();
    const shapes = appShapes(svg);
    const a = first(svg);
    const b = shapes[1];
    if (!b) throw new Error("no second shape");
    const g = groupEls([a, b]);
    expect(g).not.toBeNull();
    expect(svg.children[0]).toBe(g);
    expect(g?.childElementCount).toBe(2);
    const freed = ungroupEl(g as SVGGElement);
    expect(freed.length).toBe(2);
    expect(svg.querySelector("g")).toBeNull();
    expect(appShapes(svg).length).toBe(3);
  });

  it("groups move and box as a unit", () => {
    const svg = load();
    const a = first(svg);
    const b = appShapes(svg)[1];
    if (!b) throw new Error("no second shape");
    const g = groupEls([a, b]) as SVGGElement;
    appMoveEl(g, 8, 8);
    expect(a.getAttribute("x")).toBe("24");
    expect(appBoxEl(g)).toEqual({ x: 24, y: 24, w: 168, h: 68 });
  });

  it("rotate turns the selection about its own centre", () => {
    const svg = load();
    const el = first(svg);
    const box = appBoxEl(el) as { x: number; y: number; w: number; h: number };
    rotateEls([el], 90, box);
    // One transform, written on the element: the markup stays the
    // model (no baked geometry), and a second turn composes.
    expect(el.getAttribute("transform")).toBe("rotate(90 48 40)");
    rotateEls([el], -90, box);
    expect(el.getAttribute("transform")).toBe(
      "rotate(-90 48 40) rotate(90 48 40)",
    );
  });

  it("flip mirrors about the box centre, not the drawing origin", () => {
    const svg = load();
    const el = first(svg);
    const box = appBoxEl(el) as { x: number; y: number; w: number; h: number };
    flipEls([el], "x", box);
    expect(el.getAttribute("transform")).toBe("translate(96 0) scale(-1 1)");
    flipEls([el], "y", box);
    expect(el.getAttribute("transform")).toBe(
      "translate(0 80) scale(1 -1) translate(96 0) scale(-1 1)",
    );
  });

  it("the node tool reads and writes paths AND polygons' points", () => {
    const svg = load();
    const poly = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "polygon",
    );
    poly.setAttribute("points", "10,10 50,10 50,40");
    svg.appendChild(poly);
    expect(isNodeEditable(poly)).toBe(true);
    expect(isNodeEditable(svg.querySelector("rect") as Element)).toBe(false);
    const p = pathDataOf(poly);
    expect(p?.closed).toBe(true);
    expect(p?.nodes.map((n) => [n.x, n.y])).toEqual([
      [10, 10],
      [50, 10],
      [50, 40],
    ]);
    // A drag writes `points`, never a `d` the markup never had.
    if (!p) throw new Error("no nodes");
    const first = p.nodes[0];
    if (!first) throw new Error("no first node");
    first.x = 18;
    first.y = 18;
    writePathD(poly, p);
    expect(poly.getAttribute("points")).toBe("18,18 50,10 50,40");
    expect(poly.hasAttribute("d")).toBe(false);
    // A polyline is the same model, open.
    const line = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "polyline",
    );
    line.setAttribute("points", "0,0 8,8");
    svg.appendChild(line);
    expect(pathDataOf(line)?.closed).toBe(false);
    expect(isNodeEditable(line)).toBe(true);
  });

  it("malformed points are not a model (the tool leaves them alone)", () => {
    const svg = load();
    const poly = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "polygon",
    );
    poly.setAttribute("points", "10");
    svg.appendChild(poly);
    expect(pathDataOf(poly)).toBeNull();
    poly.setAttribute("points", "x,1 2,3");
    expect(pathDataOf(poly)).toBeNull();
  });

  it("the paper grows only when a box leaves the viewBox", () => {
    const vb = { x: 0, y: 0, w: 240, h: 120 };
    expect(growViewBox(vb, { x: 20, y: 20, w: 40, h: 40 })).toBeNull();
    const grown = growViewBox(vb, { x: 200, y: 20, w: 80, h: 40 });
    // Eighth-unit snapped, with the pad: right edge 280 + 8 = 288.
    expect(grown).toEqual({ x: 0, y: 0, w: 288, h: 120 });
    const up = growViewBox(vb, { x: -20, y: -20, w: 40, h: 40 });
    expect(up).toEqual({ x: -32, y: -32, w: 272, h: 152 });
  });

  it("markers and gradients land in defs and survive a commit", () => {
    const svg = load();
    makeMarker(svg, "folio-arrow-ink", "var(--folio-ink)");
    makeLinearGradient(svg, "folio-grad-1", "#ff0000", "#ffffff");
    makeMarker(svg, "folio-arrow-ink", "var(--folio-ink)"); // once only
    const defs = svg.querySelector("defs");
    expect(defs?.querySelectorAll("marker").length).toBe(1);
    expect(defs?.querySelectorAll("linearGradient stop").length).toBe(2);
    const out = commitMarkup(svg);
    expect(out).toContain('marker id="folio-arrow-ink"'.replace("marker ", ""));
    expect(out).toContain('id="folio-grad-1"');
    expect(uniqueId(svg, "folio-grad")).toBe("folio-grad-2");
  });

  it("intersect clips the first with a clone of the second; subtract masks", () => {
    const svg = load();
    const a = first(svg);
    const b = appShapes(svg)[1];
    if (!b) throw new Error("no second shape");
    intersectShapes(svg, a, b);
    expect(a.getAttribute("clip-path")).toMatch(/^url\(#folio-clip-1\)$/);
    expect(b.getAttribute("display")).toBe("none");
    const out = commitMarkup(svg);
    expect(out).toContain("clipPath");
    expect(out).not.toContain("data-svg-edit");
    const svg2 = load();
    const c = first(svg2);
    const d = appShapes(svg2)[1];
    if (!d) throw new Error("no second shape");
    subtractShapes(svg2, c, d, viewBoxOf(svg2));
    expect(c.getAttribute("mask")).toMatch(/^url\(#folio-mask-1\)$/);
    expect(commitMarkup(svg2)).toContain("<mask");
  });
});

describe("the app's clipboard (spec: svg-app.md, history and clipboard)", () => {
  it("copyMarkup carries the shape, never the editor's marks", () => {
    const svg = load();
    const a = first(svg);
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    mark.setAttribute("data-svg-edit", "handle");
    a.appendChild(mark);
    a.setAttribute("data-svg-editable", "");
    const out = copyMarkup([a]);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("<rect");
    expect(out[0]).toContain('x="16"');
    expect(out[0]).not.toContain("data-svg-edit");
    expect(out[0]).not.toContain("data-svg-editable");
  });

  it("pasteShapes inserts a copy a grid step off, and returns it", () => {
    const svg = load();
    const before = appShapes(svg).length;
    const made = pasteShapes(svg, copyMarkup([first(svg)]));
    expect(made).toHaveLength(1);
    expect(appShapes(svg).length).toBe(before + 1);
    const box = shapeBox(made[0] as SVGElement);
    expect(box).toEqual({ x: 24, y: 24, w: 64, h: 48 });
    expect(svg.lastElementChild).toBe(made[0]);
    expect(commitMarkup(svg)).toContain('<rect x="24" y="24"');
  });

  it("pastes a whole <svg> snippet's shapes, and drops what it cannot draw", () => {
    const svg = load();
    const before = appShapes(svg).length;
    const made = pasteShapes(svg, [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">' +
        '<circle cx="4" cy="4" r="3"/><defs><linearGradient id="g1"/></defs>' +
        '<script>alert(1)</script><image href="https://example.com/x.png"/>' +
        "</svg>",
    ]);
    expect(made).toHaveLength(1);
    expect(made[0]?.localName).toBe("circle");
    expect(appShapes(svg).length).toBe(before + 1);
    expect(commitMarkup(svg)).not.toContain("script");
    expect(commitMarkup(svg)).not.toContain("example.com");
  });

  it("an unparseable clipboard is a no-op, not a thrown gesture", () => {
    const svg = load();
    const before = appShapes(svg).length;
    expect(pasteShapes(svg, ["not markup at all <<<"])).toEqual([]);
    expect(appShapes(svg).length).toBe(before);
  });
});

describe("the node tool's shape-to-path conversion (spec: svg-app.md)", () => {
  it("a plain rect is four corners, closed", () => {
    const svg = load();
    const rect = appShapes(svg)[0] as SVGElement;
    const p = pathDataFor(rect);
    expect(p?.closed).toBe(true);
    expect(p?.nodes.map((n) => [n.x, n.y])).toEqual([
      [16, 16],
      [80, 16],
      [80, 64],
      [16, 64],
    ]);
    expect(p?.nodes.every((n) => n.in === null && n.out === null)).toBe(true);
  });

  it("a rounded rect keeps its corners as curve handles", () => {
    const svg = load(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60">' +
        '<rect x="10" y="10" width="80" height="40" rx="8"/></svg>',
    );
    const p = pathDataFor(appShapes(svg)[0] as SVGElement);
    expect(p?.closed).toBe(true);
    // Two nodes per rounded corner, each with the arm it needs.
    expect(p?.nodes.length).toBe(8);
    const kappa = 0.5522847498;
    expect(p?.nodes[0]?.x).toBe(18);
    expect(p?.nodes[0]?.in?.x).toBeCloseTo(18 - 8 * kappa, 6);
    // The top-right corner's arm reaches out of its node, toward the arc.
    expect(p?.nodes[1]?.out?.x).toBeCloseTo(82 + 8 * kappa, 6);
  });

  it("a circle is four nodes with handles, a line is two plain ones", () => {
    const svg = load(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60">' +
        '<circle cx="50" cy="30" r="20"/>' +
        '<line x1="2" y1="4" x2="30" y2="40"/></svg>',
    );
    const [circle, line] = appShapes(svg);
    const cp = pathDataFor(circle as SVGElement);
    expect(cp?.nodes.length).toBe(4);
    expect(cp?.closed).toBe(true);
    expect(cp?.nodes[0]).toEqual({
      x: 70,
      y: 30,
      in: { x: 70, y: 30 - 20 * 0.5522847498 },
      out: { x: 70, y: 30 + 20 * 0.5522847498 },
    });
    expect(pathDataFor(line as SVGElement)).toEqual({
      nodes: [
        { x: 2, y: 4, in: null, out: null },
        { x: 30, y: 40, in: null, out: null },
      ],
      closed: false,
    });
  });

  it("shapeToPath keeps the paint and drops the geometry", () => {
    const svg = load(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60">' +
        '<rect x="10" y="10" width="40" height="20" fill="#ff8800" ' +
        'stroke="currentColor" stroke-width="2" opacity="0.5" ' +
        'transform="rotate(10)" marker-end="url(#m)"/></svg>',
    );
    const rect = appShapes(svg)[0] as SVGElement;
    const path = shapeToPath(rect);
    expect(path).not.toBeNull();
    expect(svg.children[0]).toBe(path);
    expect(svg.querySelector("rect")).toBeNull();
    expect(path?.getAttribute("fill")).toBe("#ff8800");
    expect(path?.getAttribute("stroke")).toBe("currentColor");
    expect(path?.getAttribute("stroke-width")).toBe("2");
    expect(path?.getAttribute("opacity")).toBe("0.5");
    expect(path?.getAttribute("transform")).toBe("rotate(10)");
    expect(path?.getAttribute("marker-end")).toBe("url(#m)");
    expect(path?.hasAttribute("x")).toBe(false);
    expect(path?.getAttribute("d")).toMatch(
      /^M 10 10 L 50 10 L 50 30 L 10 30 Z$/,
    );
    // The generated path is already the canonical form the editor writes.
    expect(commitMarkup(svg)).toContain(
      'd="M 10 10 L 50 10 L 50 30 L 10 30 Z"',
    );
  });

  it("text and groups do not convert", () => {
    const svg = load(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60">' +
        '<text x="4" y="20" font-size="12">Hi</text>' +
        '<rect x="10" y="30" width="40" height="20"/></svg>',
    );
    const text = svg.querySelector("text") as SVGElement;
    expect(pathDataFor(text)).toBeNull();
    expect(shapeToPath(text)).toBeNull();
    expect(svg.querySelector("text")).not.toBeNull();
    const g = groupEls([svg.querySelector("rect") as SVGElement]);
    expect(pathDataFor(g as SVGElement)).toBeNull();
  });
});
