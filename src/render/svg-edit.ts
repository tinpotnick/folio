/**
 * The SVG drawing editor's pure half (spec: docs/specs/svg-editor.md):
 * the canonical markup a commit writes, the grid gestures snap to,
 * and the geometry of the shapes the editor can read AND write back.
 * No UI, no listeners - the component owns the gestures; this file
 * owns what a gesture writes. DOMParser/Element are its only needs,
 * so it runs headlessly (tests/render/svg-edit.test.ts).
 */

/** The shapes the editor models. Everything else renders untouched. */
export const SVG_EDITABLE = new Set([
  "rect",
  "circle",
  "ellipse",
  "line",
  "text",
]);

/** The grid drags, resizes and inserts snap to (viewBox units). */
export const SVG_GRID = 8;

export function snap(v: number): number {
  return Math.round(v / SVG_GRID) * SVG_GRID || 0;
}

/** Numbers without float noise: `12`, `12.5`, never `12.00000001`. */
export function num(v: number): string {
  const r = Math.round(v * 100) / 100;
  return String(Number.isInteger(r) ? r : r);
}

/**
 * Modelled shapes carry geometry first, then paint, in this order;
 * any other attribute rides after, in its source order (so a
 * hand-written `id` or `class` survives every edit untouched).
 */
const CANON_ATTR: Record<string, readonly string[]> = {
  rect: [
    "x",
    "y",
    "width",
    "height",
    "rx",
    "ry",
    "fill",
    "stroke",
    "stroke-width",
  ],
  circle: ["cx", "cy", "r", "fill", "stroke", "stroke-width"],
  ellipse: ["cx", "cy", "rx", "ry", "fill", "stroke", "stroke-width"],
  line: ["x1", "y1", "x2", "y2", "stroke", "stroke-width"],
  text: ["x", "y", "font-size", "text-anchor", "fill", "stroke"],
};

const escAttr = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const escText = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** `<tag a="1" b="2">`; modelled tags in canonical order. */
function openTag(el: Element): string {
  const attrs = Array.from(el.attributes);
  const canon = CANON_ATTR[el.localName];
  if (canon) {
    // Canon attributes first, in canon order; the rest keep their
    // source order (equal ranks - Array.prototype.sort is stable).
    const rank = (name: string): number => {
      const i = canon.indexOf(name);
      return i === -1 ? canon.length : i;
    };
    attrs.sort((a, b) => rank(a.name) - rank(b.name));
  }
  return `<${el.localName}${attrs
    .map((a) => ` ${a.name}="${escAttr(a.value)}"`)
    .join("")}>`;
}

const isWs = (s: string): boolean => s.trim() === "";

/**
 * The block's markup, regenerated on every commit: 2-space indent,
 * one element per line, `text` content inline, whitespace-only text
 * between elements dropped (it was pretty-printing, never content).
 * Idempotent: formatting formatted output changes nothing.
 */
function serialize(el: Element, depth: number, inline: boolean): string {
  const pad = inline ? "" : "  ".repeat(depth);
  const nl = inline ? "" : "\n";
  const kids = Array.from(el.children);
  const text = Array.from(el.childNodes)
    .filter((n): n is Text => n.nodeType === 3)
    .map((n) => n.data)
    .join("");
  if (kids.length === 0) {
    return isWs(text)
      ? `${pad}${openTag(el).replace(/>$/, "/>")}`
      : `${pad}${openTag(el)}${escText(text.trim())}</${el.localName}>`;
  }
  if (isWs(text)) {
    // Element children only: one per line (the parent's own inline
    // flag - set for real mixed content - still applies).
    const body = kids.map((k) => serialize(k, depth + 1, inline)).join(nl);
    return `${pad}${openTag(el)}${nl}${body}${nl}${pad}</${el.localName}>`;
  }
  // Real mixed content (text AND elements, e.g. a `text` with
  // `tspan`s): one line, childNodes in order, text verbatim.
  const parts: string[] = [];
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === 3) parts.push(escText((n as Text).data));
    else if (n.nodeType === 1)
      parts.push(serialize(n as Element, depth + 1, true));
  }
  return `${pad}${openTag(el)}${parts.join("")}</${el.localName}>`;
}

/** Canonical markup for a drawing's `<svg>` (the block's whole text). */
export function formatSvg(svg: SVGSVGElement): string {
  return serialize(svg, 0, false);
}

/** Parse markup for the tests; null when it is not one `<svg>`. */
export function parseSvg(markup: string): SVGSVGElement | null {
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  const svg = doc.querySelector("svg");
  return doc.querySelector("parsererror") ? null : svg;
}

/** A shape's box, from its own attributes (no font metrics: a text
 * box is its anchor point - texts move, they do not resize). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const attr = (el: Element, name: string): number =>
  Number(el.getAttribute(name) ?? "0");

export function shapeBox(el: SVGElement): Box | null {
  switch (el.localName) {
    case "rect":
      return {
        x: attr(el, "x"),
        y: attr(el, "y"),
        w: attr(el, "width"),
        h: attr(el, "height"),
      };
    case "circle":
      return {
        x: attr(el, "cx") - attr(el, "r"),
        y: attr(el, "cy") - attr(el, "r"),
        w: attr(el, "r") * 2,
        h: attr(el, "r") * 2,
      };
    case "ellipse":
      return {
        x: attr(el, "cx") - attr(el, "rx"),
        y: attr(el, "cy") - attr(el, "ry"),
        w: attr(el, "rx") * 2,
        h: attr(el, "ry") * 2,
      };
    case "line":
      return {
        x: Math.min(attr(el, "x1"), attr(el, "x2")),
        y: Math.min(attr(el, "y1"), attr(el, "y2")),
        w: Math.abs(attr(el, "x2") - attr(el, "x1")),
        h: Math.abs(attr(el, "y2") - attr(el, "y1")),
      };
    case "text":
      return { x: attr(el, "x"), y: attr(el, "y"), w: 0, h: 0 };
    default:
      return null;
  }
}

const set = (el: Element, name: string, v: number): void =>
  el.setAttribute(name, num(v));

/** Move a modelled shape by (dx, dy) viewBox units. */
export function moveShape(el: SVGElement, dx: number, dy: number): void {
  switch (el.localName) {
    case "rect":
      set(el, "x", attr(el, "x") + dx);
      set(el, "y", attr(el, "y") + dy);
      return;
    case "circle":
      set(el, "cx", attr(el, "cx") + dx);
      set(el, "cy", attr(el, "cy") + dy);
      return;
    case "ellipse":
      set(el, "cx", attr(el, "cx") + dx);
      set(el, "cy", attr(el, "cy") + dy);
      return;
    case "line":
      set(el, "x1", attr(el, "x1") + dx);
      set(el, "y1", attr(el, "y1") + dy);
      set(el, "x2", attr(el, "x2") + dx);
      set(el, "y2", attr(el, "y2") + dy);
      return;
    case "text":
      set(el, "x", attr(el, "x") + dx);
      set(el, "y", attr(el, "y") + dy);
      return;
  }
}

/**
 * Resize a modelled shape to a box (its `stroke` and `fill` are not
 * the geometry's business). A degenerate line box keeps its
 * direction; a rect never goes negative - the box is normalized.
 */
export function resizeShape(el: SVGElement, box: Box): void {
  const w = Math.abs(box.w);
  const h = Math.abs(box.h);
  switch (el.localName) {
    case "rect":
      set(el, "x", box.x);
      set(el, "y", box.y);
      set(el, "width", w);
      set(el, "height", h);
      return;
    case "circle":
      set(el, "cx", box.x + w / 2);
      set(el, "cy", box.y + h / 2);
      set(el, "r", Math.min(w, h) / 2);
      return;
    case "ellipse":
      set(el, "cx", box.x + w / 2);
      set(el, "cy", box.y + h / 2);
      set(el, "rx", w / 2);
      set(el, "ry", h / 2);
      return;
    case "line": {
      // The box's corners in the line's own direction.
      const tl = { x: box.x, y: box.y };
      const br = { x: box.x + w, y: box.y + h };
      const first = attr(el, "x1") <= attr(el, "x2") ? tl : br;
      const second = first === tl ? br : tl;
      set(el, "x1", first.x);
      set(el, "y1", first.y);
      set(el, "x2", second.x);
      set(el, "y2", second.y);
      return;
    }
  }
}

/** The viewBox as a box, or the pixel size when there is none. */
export function viewBoxOf(svg: SVGSVGElement): Box {
  const vb = svg.getAttribute("viewBox");
  const p = vb
    ? vb
        .trim()
        .split(/[\s,]+/)
        .map(Number)
    : null;
  const [vx, vy, vw, vh] = p ?? [];
  if (
    p !== null &&
    vx !== undefined &&
    vy !== undefined &&
    vw !== undefined &&
    vh !== undefined &&
    [vx, vy, vw, vh].every((n) => Number.isFinite(n))
  ) {
    return { x: vx, y: vy, w: vw, h: vh };
  }
  const w = svg.viewBox.baseVal.width || svg.width.baseVal.value || 640;
  const h = svg.viewBox.baseVal.height || svg.height.baseVal.value || 480;
  return { x: 0, y: 0, w, h };
}

/**
 * The smallest grid-aligned box holding both, grown only: the Fit
 * canvas command's canvas. A shape beyond the frame extends it; a
 * drawing already inside it changes nothing (nothing is ever
 * hidden, nothing is ever shrunk). The grid alignment outward is
 * the margin.
 */
export function growBox(current: Box, target: Box): Box {
  const left = Math.floor(Math.min(current.x, target.x) / SVG_GRID) * SVG_GRID;
  const top = Math.floor(Math.min(current.y, target.y) / SVG_GRID) * SVG_GRID;
  const right =
    Math.ceil(Math.max(current.x + current.w, target.x + target.w) / SVG_GRID) *
    SVG_GRID;
  const bottom =
    Math.ceil(Math.max(current.y + current.h, target.y + target.h) / SVG_GRID) *
    SVG_GRID;
  return { x: left, y: top, w: right - left, h: bottom - top };
}
