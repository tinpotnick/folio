// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  appShapes,
  boxesHit,
  commitMarkup,
  duplicateEl,
  fitView,
  insertShape,
  marqueeBox,
  moveEls,
  panBy,
  setPaint,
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
