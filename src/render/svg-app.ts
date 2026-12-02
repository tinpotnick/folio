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
  snap,
  SVG_EDITABLE,
  SVG_GRID,
  viewBoxOf,
  type Box,
} from "./svg-edit.js";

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

/** The modelled shapes, in the app's creation-tool order. */
export const APP_TOOLS = [
  "select",
  "rect",
  "circle",
  "ellipse",
  "line",
  "text",
  "hand",
] as const;
export type AppTool = (typeof APP_TOOLS)[number];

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

/** Move every selected shape (the drag and the nudge share it). */
export function moveEls(els: SVGElement[], dx: number, dy: number): void {
  for (const el of els) moveShape(el, dx, dy);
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
  moveShape(copy, SVG_GRID, SVG_GRID);
  el.parentElement?.insertBefore(copy, el.nextSibling);
  return copy;
}

/** The modelled, grabbable children of the drawing (the editor's own
 * overlay nodes and marks never are). */
export function appShapes(svg: SVGSVGElement): SVGElement[] {
  return Array.from(svg.children).filter(
    (el): el is SVGElement =>
      el instanceof SVGElement &&
      SVG_EDITABLE.has(el.localName) &&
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
