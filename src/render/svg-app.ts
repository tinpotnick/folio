/**
 * The full-screen SVG drawing app's pure half (spec:
 * docs/specs/svg-app.md): the view math (fit, zoom, pan), the
 * creation defaults, and the model operations (move, paint, z-order,
 * duplicate, commit) the component's gestures call. No UI, no
 * listeners - DOMParser/Element are its only needs, so it runs
 * headlessly (tests/render/svg-app.test.ts). The serialization and
 * the shape geometry are the in-place editor's own
 * (src/render/svg-edit.ts) - the app and the in-place editor write
 * the same markup.
 */

import {
  formatSvg,
  moveShape,
  num,
  shapeBox,
  snap,
  SVG_EDITABLE,
  SVG_GRID,
  viewBoxOf,
  type Box,
} from "./svg-edit.js";
import { sanitizeSvg } from "./svg-sanitize.js";
import {
  formatPathD,
  parsePathD,
  pathBox,
  translatePath,
  type PathData,
  type PathNode,
} from "./svg-path.js";

/** The app's editable vocabulary (phases 2-3): the in-place editor's
 * five shapes PLUS path/polyline/polygon and groups - the node tool's
 * and the layers panel's business. The in-place editor's set stays as
 * it is (spec: svg-editor.md). */
export const APP_EDITABLE = new Set([
  ...SVG_EDITABLE,
  "path",
  "polyline",
  "polygon",
  "g",
]);

/** The app's view: screen px per viewBox unit, and the viewBox
 * point that sits at the viewport's top-left corner. The canvas
 * element carries the drawing's own viewBox; the host positions and
 * sizes it from this state, so the CTM stays the truth. */
export interface AppView {
  scale: number;
  ox: number;
  oy: number;
}

export const APP_MIN_SCALE = 0.02;
export const APP_MAX_SCALE = 64;

/** Fit the whole canvas into a viewport of vw x vh px, centered,
 * with a padding margin. The visible viewBox span is vw/scale wide,
 * centered on the canvas's middle. */
export function fitView(vb: Box, vw: number, vh: number, pad = 24): AppView {
  const s = Math.min(
    (vw - 2 * pad) / (vb.w || 1),
    (vh - 2 * pad) / (vb.h || 1),
  );
  const scale = Math.min(APP_MAX_SCALE, Math.max(APP_MIN_SCALE, s));
  return {
    scale,
    ox: vb.x + vb.w / 2 - vw / (2 * scale),
    oy: vb.y + vb.h / 2 - vh / (2 * scale),
  };
}

/** Zoom about a screen point (the cursor): the viewBox point under
 * it stays under it. Clamped to the app's scale range. */
export function zoomAt(
  view: AppView,
  cx: number,
  cy: number,
  factor: number,
): AppView {
  const scale = Math.min(
    APP_MAX_SCALE,
    Math.max(APP_MIN_SCALE, view.scale * factor),
  );
  const bx = view.ox + cx / view.scale;
  const by = view.oy + cy / view.scale;
  const ox = bx - cx / scale;
  const oy = by - cy / scale;
  return clampView({ scale, ox, oy });
}

/** Pan by a screen delta. */
export function panBy(view: AppView, dx: number, dy: number): AppView {
  return {
    scale: view.scale,
    ox: view.ox - dx / view.scale,
    oy: view.oy - dy / view.scale,
  };
}

/** Clamp a view's scale (the origin stays free - pan is the user's). */
export function clampView(view: AppView): AppView {
  return {
    scale: Math.min(APP_MAX_SCALE, Math.max(APP_MIN_SCALE, view.scale)),
    ox: view.ox,
    oy: view.oy,
  };
}

/** A viewBox point to viewport px. */
export function toScreen(
  view: AppView,
  p: { x: number; y: number },
): {
  x: number;
  y: number;
} {
  return { x: (p.x - view.ox) * view.scale, y: (p.y - view.oy) * view.scale };
}

/** Viewport px to a viewBox point. */
export function toView(
  view: AppView,
  cx: number,
  cy: number,
): { x: number; y: number } {
  return { x: view.ox + cx / view.scale, y: view.oy + cy / view.scale };
}

/** A marquee drag's box, normalized. */
export function marqueeBox(
  a: { x: number; y: number },
  b: { x: number; y: number },
): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}

/** Whether a box hits a shape's box (marquee select). */
export function boxesHit(a: Box, b: Box): boolean {
  return (
    a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y
  );
}

/** The theme's paint tokens, offered beside the free colour choice:
 * the in-place editor's swatches (never a literal colour there), the
 * app adds the colour input (spec: docs/specs/svg-app.md). */
export const APP_TOKENS: ReadonlyArray<readonly [string, string]> = [
  ["accent", "var(--folio-accent)"],
  ["ink", "var(--folio-ink)"],
  ["muted", "var(--folio-ink-muted)"],
  ["paper", "var(--folio-paper)"],
];

/** The tools, in the tool row's order. */
export const APP_TOOLS = [
  "select",
  "node",
  "rect",
  "circle",
  "ellipse",
  "line",
  "text",
  "pen",
  "pencil",
  "polyline",
  "polygon",
  "hand",
] as const;
export type AppTool = (typeof APP_TOOLS)[number];

/** A path element's parsed model, or null when it is unmodelled
 * (arcs, malformed) - such a path renders but the node tool leaves
 * it alone. */
/** The elements the node tool can edit: a curve's nodes, or a
 * polygon's/polyline's corner points (spec: svg-app.md, "Node tool"). */
export function isNodeEditable(el: Element): boolean {
  return (
    el.localName === "path" ||
    el.localName === "polygon" ||
    el.localName === "polyline"
  );
}

/** A polygon's or polyline's `points` as node pairs (no handles). */
function pointsOf(el: SVGElement): PathNode[] | null {
  const raw = (el.getAttribute("points") ?? "").trim();
  if (raw === "") return null;
  const nums = raw.split(/[\s,]+/).map(Number);
  if (nums.length < 4 || nums.some((v) => !Number.isFinite(v))) return null;
  const nodes: PathNode[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = nums[i];
    const y = nums[i + 1];
    if (x === undefined || y === undefined) continue;
    nodes.push({ x, y, in: null, out: null });
  }
  return nodes.length > 0 ? nodes : null;
}

export function pathDataOf(el: SVGElement): PathData | null {
  if (el.localName === "polygon" || el.localName === "polyline") {
    const nodes = pointsOf(el);
    return nodes ? { nodes, closed: el.localName === "polygon" } : null;
  }
  if (el.localName !== "path") return null;
  return parsePathD(el.getAttribute("d") ?? "");
}

/** Rewrite an element's geometry from its model: a path's `d`
 * (canonical form), or a polygon's/polyline's `points`. */
export function writePathD(el: SVGElement, p: PathData): void {
  if (el.localName === "polygon" || el.localName === "polyline") {
    el.setAttribute(
      "points",
      p.nodes.map((n) => `${num(n.x)},${num(n.y)}`).join(" "),
    );
    return;
  }
  el.setAttribute("d", formatPathD(p));
}

/** Move any editable element by (dx, dy) - shapes via the in-place
 * editor's moveShape, paths by translating every node, polylines and
 * polygons by translating their points, groups by translating their
 * editable children. */
export function appMoveEl(el: SVGElement, dx: number, dy: number): void {
  if (el.localName === "g") {
    for (const child of Array.from(el.children)) {
      if (child instanceof SVGElement && APP_EDITABLE.has(child.localName)) {
        appMoveEl(child, dx, dy);
      }
    }
    return;
  }
  if (el.localName === "path") {
    const p = pathDataOf(el);
    if (p) {
      translatePath(p, dx, dy);
      writePathD(el, p);
    }
    return;
  }
  if (el.localName === "polyline" || el.localName === "polygon") {
    const pts = (el.getAttribute("points") ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const out: string[] = [];
    for (let i = 0; i + 1 < pts.length; i += 2) {
      const x = pts[i];
      const y = pts[i + 1];
      if (x === undefined || y === undefined) continue;
      out.push(num(x + dx), num(y + dy));
    }
    el.setAttribute("points", out.join(" "));
    return;
  }
  moveShape(el, dx, dy);
}

/** Any editable element's bounding box (paths: anchors only, groups:
 * the union of their children's). */
export function appBoxEl(el: SVGElement): Box | null {
  if (el.localName === "g") {
    let box: Box | null = null;
    for (const child of Array.from(el.children)) {
      if (!(child instanceof SVGElement)) continue;
      const b = appBoxEl(child);
      if (!b) continue;
      box = box
        ? {
            x: Math.min(box.x, b.x),
            y: Math.min(box.y, b.y),
            w: Math.max(box.x + box.w, b.x + b.w) - Math.min(box.x, b.x),
            h: Math.max(box.y + box.h, b.y + b.h) - Math.min(box.y, b.y),
          }
        : b;
    }
    return box;
  }
  if (el.localName === "path") {
    const p = pathDataOf(el);
    return p ? pathBox(p) : null;
  }
  if (el.localName === "polyline" || el.localName === "polygon") {
    const pts = (el.getAttribute("points") ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (pts.length < 2) return null;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i + 1 < pts.length; i += 2) {
      const x = pts[i];
      const y = pts[i + 1];
      if (x === undefined || y === undefined) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  return shapeBox(el);
}

/**
 * Insert a default-styled shape at (cx, cy), snapped: the same
 * defaults the in-place editor's add buttons write, so a drawing
 * built in the app looks the same as one built in place.
 */
export function insertShape(
  svg: SVGSVGElement,
  kind: "rect" | "circle" | "ellipse" | "line" | "text",
  cx: number,
  cy: number,
): SVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const el = document.createElementNS(ns, kind);
  if (kind === "rect") {
    el.setAttribute("x", num(cx - 32));
    el.setAttribute("y", num(cy - 24));
    el.setAttribute("width", "64");
    el.setAttribute("height", "48");
    el.setAttribute("fill", "var(--folio-accent)");
  } else if (kind === "circle") {
    el.setAttribute("cx", num(cx));
    el.setAttribute("cy", num(cy));
    el.setAttribute("r", "24");
    el.setAttribute("fill", "var(--folio-accent)");
  } else if (kind === "ellipse") {
    el.setAttribute("cx", num(cx));
    el.setAttribute("cy", num(cy));
    el.setAttribute("rx", "32");
    el.setAttribute("ry", "20");
    el.setAttribute("fill", "var(--folio-accent)");
  } else if (kind === "line") {
    el.setAttribute("x1", num(cx - 24));
    el.setAttribute("y1", num(cy));
    el.setAttribute("x2", num(cx + 24));
    el.setAttribute("y2", num(cy));
    el.setAttribute("stroke", "var(--folio-ink)");
    el.setAttribute("stroke-width", "2");
  } else {
    el.setAttribute("x", num(cx));
    el.setAttribute("y", num(cy));
    el.setAttribute("font-size", "16");
    el.setAttribute("fill", "var(--folio-ink)");
    el.textContent = "Text";
  }
  svg.appendChild(el);
  return el;
}

/** Move every selected element (the drag and the nudge share it). */
export function moveEls(els: SVGElement[], dx: number, dy: number): void {
  for (const el of els) appMoveEl(el, dx, dy);
}

/** Paint onto the selection: a theme token, a literal colour (the
 * app's free choice), or none (the attribute goes). */
export function setPaint(
  els: SVGElement[],
  attr: "fill" | "stroke",
  value: string | null,
): void {
  for (const el of els) {
    if (value === null) el.removeAttribute(attr);
    else el.setAttribute(attr, value);
  }
}

/** Z-order, as element reorders in the markup (one undo step each). */
export function zToFront(el: Element): void {
  el.parentElement?.appendChild(el);
}
export function zToBack(el: Element): void {
  el.parentElement?.prepend(el);
}
export function zUp(el: Element): void {
  const next = el.nextElementSibling;
  el.parentElement?.insertBefore(el, next ? next.nextSibling : null);
}
export function zDown(el: Element): void {
  const prev = el.previousElementSibling;
  if (prev) el.parentElement?.insertBefore(el, prev);
}

/** Duplicate: a copy one grid step down-right, inserted after the
 * original and returned (so it becomes the selection). */
export function duplicateEl(el: SVGElement): SVGElement {
  const copy = el.cloneNode(true) as SVGElement;
  for (const n of Array.from(copy.querySelectorAll("[data-svg-edit]")))
    n.remove();
  copy.removeAttribute("data-svg-edit");
  copy.removeAttribute("data-svg-editable");
  appMoveEl(copy, SVG_GRID, SVG_GRID);
  el.parentElement?.insertBefore(copy, el.nextSibling);
  return copy;
}

/** The shapes the node tool can turn into a path on demand (spec:
 * svg-app.md, the node tool): everything with real geometry of its
 * own. A `text` keeps its own editor; a `g` is not geometry. */
export const SHAPE_TO_PATH = new Set(["rect", "circle", "ellipse", "line"]);

/** The attributes a conversion replaces: geometry, and nothing else -
 * paint, transform, class, markers and opacity all travel, so the
 * drawing does not change appearance when a shape becomes a path. */
const GEOMETRY_ATTRS = new Set([
  "x",
  "y",
  "width",
  "height",
  "rx",
  "ry",
  "cx",
  "cy",
  "r",
  "x1",
  "y1",
  "x2",
  "y2",
  "points",
  "d",
]);

/** Kappa: the cubic-Bezier stand-in for a quarter arc. Arcs stay
 * unmodelled in the node tool (spec: svg-app.md), so a circle or a
 * rounded rectangle converts to handles the tool can actually drag. */
const KAPPA = 0.5522847498;

const node = (x: number, y: number): PathNode => ({
  x,
  y,
  in: null,
  out: null,
});

/** The path a shape's own geometry says it is, or null when the shape
 * has no geometry the node tool could edit. */
export function pathDataFor(el: SVGElement): PathData | null {
  const add = (a: string): number => Number(el.getAttribute(a) ?? "0");
  switch (el.localName) {
    case "rect": {
      const x = add("x");
      const y = add("y");
      const w = add("width");
      const h = add("height");
      if (w <= 0 || h <= 0) return null;
      const rx = Math.min(Math.max(add("rx"), 0), w / 2);
      const ry = Math.min(Math.max(add("ry") || rx, 0), h / 2);
      if (rx === 0 || ry === 0) {
        return {
          nodes: [
            node(x, y),
            node(x + w, y),
            node(x + w, y + h),
            node(x, y + h),
          ],
          closed: true,
        };
      }
      const kx = rx * KAPPA;
      const ky = ry * KAPPA;
      const nodes = [
        node(x + rx, y),
        node(x + w - rx, y),
        node(x + w, y + ry),
        node(x + w, y + h - ry),
        node(x + w - rx, y + h),
        node(x + rx, y + h),
        node(x, y + h - ry),
        node(x, y + ry),
      ];
      const [, n1, n2, n3, n4, n5, n6, n7] = nodes;
      if (!n1 || !n2 || !n3 || !n4 || !n5 || !n6 || !n7) return null;
      n1.out = { x: x + w - rx + kx, y: y };
      n2.in = { x: x + w, y: y + ry - ky };
      n3.out = { x: x + w, y: y + h - ry + ky };
      n4.in = { x: x + w - rx + kx, y: y + h };
      n5.out = { x: x + rx - kx, y: y + h };
      n6.in = { x: x, y: y + h - ry + ky };
      n7.out = { x: x, y: y + ry - ky };
      const n0 = nodes[0];
      if (n0) n0.in = { x: x + rx - kx, y: y };
      return { nodes, closed: true };
    }
    case "circle":
    case "ellipse": {
      const cx = add("cx");
      const cy = add("cy");
      const rx = el.localName === "circle" ? add("r") : add("rx");
      const ry = el.localName === "circle" ? add("r") : add("ry");
      if (rx <= 0 || ry <= 0) return null;
      const kx = rx * KAPPA;
      const ky = ry * KAPPA;
      return {
        nodes: [
          {
            x: cx + rx,
            y: cy,
            in: { x: cx + rx, y: cy - ky },
            out: { x: cx + rx, y: cy + ky },
          },
          {
            x: cx,
            y: cy + ry,
            in: { x: cx + kx, y: cy + ry },
            out: { x: cx - kx, y: cy + ry },
          },
          {
            x: cx - rx,
            y: cy,
            in: { x: cx - rx, y: cy + ky },
            out: { x: cx - rx, y: cy - ky },
          },
          {
            x: cx,
            y: cy - ry,
            in: { x: cx - kx, y: cy - ry },
            out: { x: cx + kx, y: cy - ry },
          },
        ],
        closed: true,
      };
    }
    case "line": {
      const x1 = add("x1");
      const y1 = add("y1");
      const x2 = add("x2");
      const y2 = add("y2");
      if (x1 === x2 && y1 === y2) return null;
      return { nodes: [node(x1, y1), node(x2, y2)], closed: false };
    }
    default:
      return null;
  }
}

/** Turn a shape into an equivalent `<path>` in place (the node tool's
 * "edit this shape's points" gesture, as Inkscape's does): the shape
 * keeps every attribute but its geometry, so nothing about its look
 * changes. Returns the new path, or null when the shape cannot
 * convert. */
export function shapeToPath(el: SVGElement): SVGElement | null {
  const data = pathDataFor(el);
  if (!data || data.nodes.length === 0) return null;
  const path = el.ownerDocument.createElementNS(
    "http://www.w3.org/2000/svg",
    "path",
  );
  for (const attr of Array.from(el.attributes)) {
    if (GEOMETRY_ATTRS.has(attr.name)) continue;
    path.setAttribute(attr.name, attr.value);
  }
  path.setAttribute("d", formatPathD(data));
  el.replaceWith(path);
  return path;
}

/** The markup of `els` for the app's clipboard: the shapes' own nodes
 * only - never the editor's overlay children or its marks. What a copy
 * carries is what the model holds, so a paste writes the same kind of
 * markup the block already has. */
export function copyMarkup(els: readonly SVGElement[]): string[] {
  return els.map((el) => {
    const copy = el.cloneNode(true) as SVGElement;
    for (const n of Array.from(copy.querySelectorAll("[data-svg-edit]")))
      n.remove();
    copy.removeAttribute("data-svg-edit");
    copy.removeAttribute("data-svg-editable");
    return copy.outerHTML;
  });
}

/** Insert clipboard markup - the app's own copy, or an SVG snippet
 * copied from anywhere - as modelled shapes, one grid step off their
 * original place so the copy is visibly on top. The markup goes
 * through the same sanitizer as any svg block (documents render
 * offline), and anything the app does not model is dropped rather than
 * half-inserted. Returns what was inserted. */
export function pasteShapes(
  svg: SVGSVGElement,
  markup: readonly string[],
): SVGElement[] {
  const made: SVGElement[] = [];
  for (const raw of markup) {
    // A whole <svg> from elsewhere contributes its children; a bare
    // element (our own copy) is wrapped so the sanitizer sees a root.
    const whole = /<svg[\s>]/i.test(raw);
    let clean: string;
    try {
      clean = sanitizeSvg(
        whole ? raw : `<svg xmlns="http://www.w3.org/2000/svg">${raw}</svg>`,
      );
    } catch {
      continue; // Unparseable: nothing to insert, nothing to say.
    }
    const doc = new DOMParser().parseFromString(clean, "image/svg+xml");
    const root = doc.querySelector("svg");
    if (!root) continue;
    for (const node of Array.from(root.children)) {
      if (!APP_EDITABLE.has(node.localName)) continue;
      const el = svg.ownerDocument.importNode(node, true) as SVGElement;
      for (const n of Array.from(el.querySelectorAll("[data-svg-edit]")))
        n.remove();
      el.removeAttribute("data-svg-edit");
      el.removeAttribute("data-svg-editable");
      appMoveEl(el, SVG_GRID, SVG_GRID);
      svg.appendChild(el);
      made.push(el);
    }
  }
  return made;
}

/** The modelled, grabbable children of the drawing (the editor's own
 * overlay nodes and marks never are). */
export function appShapes(svg: SVGSVGElement): SVGElement[] {
  return Array.from(svg.children).filter(
    (el): el is SVGElement =>
      el instanceof SVGElement &&
      APP_EDITABLE.has(el.localName) &&
      !el.hasAttribute("data-svg-edit"),
  );
}

/**
 * The commit: the drawing's markup minus the host's own overlay
 * nodes and marks, in the canonical form - what the block's text
 * becomes. Idempotent through formatSvg.
 */
export function commitMarkup(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  // The canvas element carries host UI (its class and the inline
  // style that positions it in the viewport) - never the markup.
  if ((clone.getAttribute("class") ?? "").includes("folio-svgapp-canvas")) {
    clone.removeAttribute("class");
    clone.removeAttribute("style");
  }
  for (const n of Array.from(clone.querySelectorAll("[data-svg-edit]")))
    n.remove();
  for (const n of Array.from(clone.querySelectorAll("[data-svg-editable]")))
    n.removeAttribute("data-svg-editable");
  for (const n of Array.from(clone.querySelectorAll("[data-svg-ui]")))
    n.remove();
  return formatSvg(clone);
}

/** The canvas a Fit-canvas-style grow would produce: kept here so
 * the app and the in-place editor agree on the margin. */
export function appViewBox(svg: SVGSVGElement): Box {
  return viewBoxOf(svg);
}

/** Snap toggle's grid. */
export function appSnap(v: number): number {
  return snap(v);
}

/* --- Phase 3: groups/layers, defs, markers, gradients, booleans --- */

const NS = "http://www.w3.org/2000/svg";

/** Wrap the selected elements in a new `<g>`, inserted where the
 * first one sat (so the z-order is kept); returns the group. */
export function groupEls(els: SVGElement[]): SVGGElement | null {
  const first = els[0];
  if (!first || !first.parentElement || els.length === 0) return null;
  const parent = first.parentElement;
  const g = document.createElementNS(NS, "g");
  parent.insertBefore(g, first);
  for (const el of els) g.appendChild(el);
  return g;
}

/** Ungroup: a group's children move out where the group sat, the
 * group element goes. Returns the freed children. */
export function ungroupEl(g: SVGGElement): SVGElement[] {
  const parent = g.parentElement;
  if (!parent) return [];
  const freed: SVGElement[] = [];
  for (const child of Array.from(g.children)) {
    if (child instanceof SVGElement) {
      parent.insertBefore(child, g);
      freed.push(child);
    }
  }
  g.remove();
  return freed;
}

/** An id no element in the drawing uses yet. */
export function uniqueId(svg: SVGSVGElement, base: string): string {
  let n = 1;
  let id = `${base}-${n}`;
  while (svg.querySelector(`[id="${id}"]`) !== null) {
    n++;
    id = `${base}-${n}`;
  }
  return id;
}

/** The drawing's `<defs>`, created (first child) when missing. */
export function ensureDefs(svg: SVGSVGElement): Element {
  let defs = svg.querySelector(":scope > defs");
  if (!defs) {
    defs = document.createElementNS(NS, "defs");
    svg.prepend(defs);
  }
  return defs;
}

/** An arrowhead marker in defs (created once per id), so a line can
 * carry `marker-end="url(#id)"`. The head takes the line's own
 * stroke color (a theme var works - CSS custom properties inherit
 * into the marker). */
export function makeMarker(
  svg: SVGSVGElement,
  id: string,
  color: string,
): void {
  const defs = ensureDefs(svg);
  if (defs.querySelector(`[id="${id}"]`)) return;
  const m = document.createElementNS(NS, "marker");
  m.setAttribute("id", id);
  m.setAttribute("viewBox", "0 0 10 10");
  m.setAttribute("refX", "9");
  m.setAttribute("refY", "5");
  m.setAttribute("markerWidth", "7");
  m.setAttribute("markerHeight", "7");
  m.setAttribute("orient", "auto-start-reverse");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
  p.setAttribute("fill", color);
  m.appendChild(p);
  defs.appendChild(m);
}

/** A linear gradient in defs from c1 to c2 (created once per id), so
 * a shape can carry `fill="url(#id)"`. */
export function makeLinearGradient(
  svg: SVGSVGElement,
  id: string,
  c1: string,
  c2: string,
): void {
  const defs = ensureDefs(svg);
  if (defs.querySelector(`[id="${id}"]`)) return;
  const lg = document.createElementNS(NS, "linearGradient");
  lg.setAttribute("id", id);
  lg.setAttribute("x1", "0");
  lg.setAttribute("y1", "0");
  lg.setAttribute("x2", "1");
  lg.setAttribute("y2", "1");
  for (const [offset, color] of [
    ["0", c1],
    ["1", c2],
  ] as const) {
    const stop = document.createElementNS(NS, "stop");
    stop.setAttribute("offset", offset);
    stop.setAttribute("stop-color", color);
    lg.appendChild(stop);
  }
  defs.appendChild(lg);
}

/**
 * The non-destructive booleans (spec: svg-app.md, phase 3 - SVG has
 * no native union): INTERSECT clips the first shape with a clone of
 * the second (clipPath); SUBTRACT masks the first with a white canvas
 * minus the second (mask). The second shape is hidden, not deleted -
 * undo restores it in one step.
 */
export function intersectShapes(
  svg: SVGSVGElement,
  a: SVGElement,
  b: SVGElement,
): string {
  const id = uniqueId(svg, "folio-clip");
  const defs = ensureDefs(svg);
  const clip = document.createElementNS(NS, "clipPath");
  clip.setAttribute("id", id);
  const clone = b.cloneNode(true) as SVGElement;
  for (const n of Array.from(clone.querySelectorAll("[data-svg-edit]")))
    n.remove();
  clone.removeAttribute("data-svg-edit");
  clip.appendChild(clone);
  defs.appendChild(clip);
  a.setAttribute("clip-path", `url(#${id})`);
  b.setAttribute("display", "none");
  return id;
}

export function subtractShapes(
  svg: SVGSVGElement,
  a: SVGElement,
  b: SVGElement,
  vb: Box,
): string {
  const id = uniqueId(svg, "folio-mask");
  const defs = ensureDefs(svg);
  const mask = document.createElementNS(NS, "mask");
  mask.setAttribute("id", id);
  const canvas = document.createElementNS(NS, "rect");
  canvas.setAttribute("x", num(vb.x));
  canvas.setAttribute("y", num(vb.y));
  canvas.setAttribute("width", num(vb.w));
  canvas.setAttribute("height", num(vb.h));
  canvas.setAttribute("fill", "#ffffff");
  mask.appendChild(canvas);
  const clone = b.cloneNode(true) as SVGElement;
  for (const n of Array.from(clone.querySelectorAll("[data-svg-edit]")))
    n.remove();
  clone.removeAttribute("data-svg-edit");
  clone.setAttribute("fill", "#000000");
  if (clone.hasAttribute("stroke")) clone.setAttribute("stroke", "#000000");
  mask.appendChild(clone);
  defs.appendChild(mask);
  a.setAttribute("mask", `url(#${id})`);
  b.setAttribute("display", "none");
  return id;
}

/**
 * Rotate the selection about the centre of `box` (its union bbox), by
 * prepending to each element's own `transform` - so a shape that was
 * already turned turns again from where it stands, and the rotate is
 * one attribute write per element (one undo step, no baked geometry).
 */
export function rotateEls(els: SVGElement[], deg: number, box: Box): void {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  prependTransform(els, `rotate(${num(deg)} ${num(cx)} ${num(cy)})`);
}

/** Mirror the selection in `box`'s centre, horizontally or vertically. */
export function flipEls(els: SVGElement[], axis: "x" | "y", box: Box): void {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  // translate to the centre, mirror, translate back: scale(-1 1)
  // alone would flip about the drawing's origin and move the shape.
  const t =
    axis === "x"
      ? `translate(${num(2 * cx)} 0) scale(-1 1)`
      : `translate(0 ${num(2 * cy)}) scale(1 -1)`;
  prependTransform(els, t);
}

function prependTransform(els: SVGElement[], transform: string): void {
  for (const el of els) {
    const own = el.getAttribute("transform");
    el.setAttribute("transform", own ? `${transform} ${own}` : transform);
  }
}

/**
 * The paper, grown to hold `box` (with `pad` breathing room) when the
 * box left the viewBox - a dragged shape can never be lost off the
 * drawing's edge (spec: svg-app.md, "the paper grows"). Returns the
 * new Box, or null when the viewBox already holds the box: the caller
 * writes nothing in that case, so a drag inside the paper never
 * rewrites the canvas.
 */
export function growViewBox(vb: Box, box: Box, pad = 8): Box | null {
  const fits =
    box.x >= vb.x &&
    box.y >= vb.y &&
    box.x + box.w <= vb.x + vb.w &&
    box.y + box.h <= vb.y + vb.h;
  if (fits) return null;
  // Snap OUTWARD on every edge, or the margin could round back inside
  // the shape it is meant to protect.
  const grid = (v: number, up: boolean): number =>
    (up ? Math.ceil(v / 8) : Math.floor(v / 8)) * 8;
  const x = grid(Math.min(vb.x, box.x - pad), false);
  const y = grid(Math.min(vb.y, box.y - pad), false);
  const right = grid(Math.max(vb.x + vb.w, box.x + box.w + pad), true);
  const bottom = grid(Math.max(vb.y + vb.h, box.y + box.h + pad), true);
  return { x, y, w: right - x, h: bottom - y };
}
