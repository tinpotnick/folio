// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  formatSvg,
  growBox,
  moveShape,
  num,
  parseSvg,
  resizeShape,
  shapeBox,
  snap,
  SVG_EDITABLE,
  viewBoxOf,
} from "@folio/render/svg-edit";

const canon = (markup: string): string => {
  const svg = parseSvg(markup);
  if (!svg) throw new Error("not svg");
  return formatSvg(svg);
};

const base = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"></svg>`;

describe("formatSvg (spec: docs/specs/svg-editor.md)", () => {
  it("writes one element per line, 2-space indented, canon attribute order", () => {
    const out = canon(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120">` +
        `<rect fill="var(--folio-accent)" height="40" width="80" y="8" x="16"/>` +
        `<text y="20" x="10">Hi</text></svg>`,
    );
    expect(out).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120">\n` +
        `  <rect x="16" y="8" width="80" height="40" fill="var(--folio-accent)"/>\n` +
        `  <text x="10" y="20">Hi</text>\n` +
        `</svg>`,
    );
  });

  it("is idempotent: formatting formatted output changes nothing", () => {
    const messy =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
      `<rect   width='10'  height='20' x="1" y="2" stroke="var(--folio-ink)"/>` +
      `<circle cx="5" cy="6" r="7"/>` +
      `<g id="a"><path d="M0 0L1 1"/><ellipse rx="2" ry="3" cx="4" cy="5"/></g>` +
      `</svg>`;
    const once = canon(messy);
    expect(canon(once)).toBe(once);
  });

  it("keeps unmodelled elements verbatim, attributes in source order", () => {
    const out = canon(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">` +
        `<path id="p" data-x="1" d="M0 0L9 9" stroke="red"/><rect x="1" y="1" width="2" height="2"/></svg>`,
    );
    expect(out).toContain(
      `<path id="p" data-x="1" d="M0 0L9 9" stroke="red"/>`,
    );
  });

  it("keeps a shape's own extra attributes (an id survives every edit)", () => {
    const out = canon(
      base.replace(
        "</svg>",
        `<rect id="keep" x="1" y="2" width="3" height="4"/></svg>`,
      ),
    );
    expect(out).toContain(`<rect x="1" y="2" width="3" height="4" id="keep"/>`);
  });

  it("escapes text and attributes", () => {
    const out = canon(
      base.replace(
        "</svg>",
        `<text x="1" y="2">a &amp; b &lt;c&gt;</text><rect data-q="&quot;q&quot;"/></svg>`,
      ),
    );
    expect(out).toContain(`<text x="1" y="2">a &amp; b &lt;c&gt;</text>`);
    expect(out).toContain(`data-q="&quot;q&quot;`);
  });

  it("drops whitespace-only text between elements, keeps real content trimmed", () => {
    const out = canon(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">\n  <rect x="1" y="1" width="2" height="2"/>\n  <text x="1" y="2"> Hello </text>\n</svg>`,
    );
    expect(out).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">\n` +
        `  <rect x="1" y="1" width="2" height="2"/>\n` +
        `  <text x="1" y="2">Hello</text>\n` +
        `</svg>`,
    );
  });

  it("puts real mixed content (text plus tspan) on one line", () => {
    const out = canon(
      base.replace(
        "</svg>",
        `<text x="1" y="2">Hi <tspan font-weight="bold">you</tspan></text></svg>`,
      ),
    );
    expect(out).toContain(
      `<text x="1" y="2">Hi <tspan font-weight="bold">you</tspan></text>`,
    );
  });
});

describe("svg-edit geometry", () => {
  it("snaps to the 8-unit grid", () => {
    expect(snap(9)).toBe(8);
    expect(snap(-1)).toBe(0);
    expect(snap(12)).toBe(16);
  });

  it("formats numbers without float noise", () => {
    expect(num(8.000000000002)).toBe("8");
    expect(num(8.28)).toBe("8.28");
  });

  it("moves and resizes every modelled shape", () => {
    const svg = parseSvg(
      base.replace(
        "</svg>",
        `<rect x="8" y="8" width="16" height="16"/>` +
          `<circle cx="20" cy="20" r="8"/>` +
          `<line x1="0" y1="0" x2="8" y2="8"/>` +
          `<text x="4" y="4">t</text></svg>`,
      ),
    );
    if (!svg) throw new Error("not svg");
    const q = (tag: string): SVGElement => {
      const el = svg.querySelector(tag);
      if (!el) throw new Error(`no ${tag}`);
      return el as SVGElement;
    };
    const rect = q("rect");
    const circle = q("circle");
    const line = q("line");
    const text = q("text");
    moveShape(rect, 8, -8);
    expect(shapeBox(rect)).toEqual({ x: 16, y: 0, w: 16, h: 16 });
    moveShape(circle, -8, 0);
    expect(shapeBox(circle)).toEqual({ x: 4, y: 12, w: 16, h: 16 });
    moveShape(line, 8, 8);
    expect(shapeBox(line)).toEqual({ x: 8, y: 8, w: 8, h: 8 });
    moveShape(text, 8, 8);
    expect(shapeBox(text)).toEqual({ x: 12, y: 12, w: 0, h: 0 });
    resizeShape(rect, { x: 0, y: 0, w: 32, h: 24 });
    expect(shapeBox(rect)).toEqual({ x: 0, y: 0, w: 32, h: 24 });
    resizeShape(circle, { x: 0, y: 0, w: 16, h: 32 });
    expect(svg.querySelector("circle")?.getAttribute("r")).toBe("8");
    resizeShape(line, { x: 0, y: 0, w: 16, h: 8 });
    const l = shapeBox(line);
    expect(l).toEqual({ x: 0, y: 0, w: 16, h: 8 });
  });

  it("grows the canvas grid-aligned, never shrinks (Fit canvas)", () => {
    const cur = { x: 0, y: 0, w: 240, h: 120 };
    // A drawing inside the canvas: a no-op, to the unit.
    expect(growBox(cur, { x: 16, y: 16, w: 64, h: 48 })).toEqual(cur);
    // A shape past the right edge extends the canvas, grid-aligned.
    expect(growBox(cur, { x: 200, y: 80, w: 200, h: 90 })).toEqual({
      x: 0,
      y: 0,
      w: 400,
      h: 176,
    });
    // A shape off the top-left grows the origin out (a viewBox may
    // start negative).
    expect(growBox(cur, { x: -30, y: -10, w: 40, h: 40 })).toEqual({
      x: -32,
      y: -16,
      w: 272,
      h: 136,
    });
  });

  it("knows the viewBox, and falls back to the pixel size", () => {
    const svg = parseSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 100 50"/>`,
    );
    if (!svg) throw new Error("not svg");
    expect(viewBoxOf(svg)).toEqual({ x: 10, y: 20, w: 100, h: 50 });
    const plain = parseSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"/>`,
    );
    if (!plain) throw new Error("not svg");
    expect(viewBoxOf(plain)).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });

  it("models exactly the five v1 shapes", () => {
    expect([...SVG_EDITABLE].sort()).toEqual([
      "circle",
      "ellipse",
      "line",
      "rect",
      "text",
    ]);
  });
});
