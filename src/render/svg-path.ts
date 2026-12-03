/**
 * Path geometry for the drawing app's pen/pencil/node tools (spec:
 * docs/specs/svg-app.md, phase 2): parse a path's `d` into nodes
 * with bezier handles, normalize it to a canonical absolute form,
 * and the node-level operations (move node/handle, split, remove,
 * line<->curve). Pure half - no UI, runs headlessly
 * (tests/render/svg-path.test.ts).
 *
 * Modelled commands: M L H V C S Q T Z (H/V normalize to L, S/T to C
 * with the reflected control). An arc (A) is NOT modelled: the path
 * parses to null and stays uneditable - it renders untouched, like
 * every unmodelled element.
 */

import { num } from "./svg-edit.js";

export interface Pt {
  x: number;
  y: number;
}

export interface PathNode {
  x: number;
  y: number;
  /** Handle INTO this node (the previous segment's second control). */
  in: Pt | null;
  /** Handle OUT of this node (this segment's first control). */
  out: Pt | null;
}

export interface PathData {
  nodes: PathNode[];
  closed: boolean;
}

const isCmd = (c: string): boolean => /[MmLlHhVvCcSsQqTtAaZz]/.test(c);

/** Tokenize `d` into commands and numbers. */
function tokens(d: string): Array<string | number> {
  const out: Array<string | number> = [];
  const re =
    /([MmLlHhVvCcSsQqTtAaZz])|(-?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)/g;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = re.exec(d)) !== null) {
    const between = d.slice(last, m.index);
    if (between.trim() !== "" && !/^[\s,]+$/.test(between))
      throw new Error(`bad path data near "${between}"`);
    last = re.lastIndex;
    out.push(m[1] !== undefined ? m[1] : Number(m[2]));
  }
  if (d.slice(last).trim() !== "" && !/^[\s,]+$/.test(d.slice(last)))
    throw new Error("trailing path data");
  return out;
}

/**
 * Parse `d` into the node model, normalized to absolute
 * coordinates. Returns null when the data is malformed or uses an
 * unmodelled command (arcs) - the caller leaves such paths alone.
 */
export function parsePathD(d: string): PathData | null {
  let toks: Array<string | number>;
  try {
    toks = tokens(d);
  } catch {
    return null;
  }
  const nodes: PathNode[] = [];
  let closed = false;
  let cur: Pt = { x: 0, y: 0 };
  let start: Pt = { x: 0, y: 0 };
  let prevC2: Pt | null = null; // previous cubic's 2nd control (for S)
  let prevQuad: Pt | null = null; // previous quadratic control (for T)
  let i = 0;
  const node = (x: number, y: number): PathNode => ({
    x,
    y,
    in: null,
    out: null,
  });
  const take = (): number => {
    const t = toks[i++];
    if (typeof t !== "number" || !Number.isFinite(t))
      throw new Error("expected number");
    return t;
  };
  try {
    while (i < toks.length) {
      const c = toks[i++];
      if (typeof c !== "string" || !isCmd(c))
        throw new Error("expected command");
      const rel = c === c.toLowerCase();
      const up = c.toUpperCase();
      const P = (x: number, y: number): Pt =>
        rel ? { x: cur.x + x, y: cur.y + y } : { x, y };
      switch (up) {
        case "M": {
          const p = P(take(), take());
          cur = p;
          start = p;
          nodes.push(node(p.x, p.y));
          prevC2 = null;
          prevQuad = null;
          // Implicit lineto pairs follow an M.
          while (i < toks.length && typeof toks[i] === "number") {
            const q = P(take(), take());
            cur = q;
            nodes.push(node(q.x, q.y));
          }
          break;
        }
        case "L": {
          while (i < toks.length && typeof toks[i] === "number") {
            const q = P(take(), take());
            cur = q;
            nodes.push(node(q.x, q.y));
          }
          prevC2 = null;
          prevQuad = null;
          break;
        }
        case "H": {
          while (i < toks.length && typeof toks[i] === "number") {
            cur = { x: rel ? cur.x + take() : take(), y: cur.y };
            nodes.push(node(cur.x, cur.y));
          }
          prevC2 = null;
          prevQuad = null;
          break;
        }
        case "V": {
          while (i < toks.length && typeof toks[i] === "number") {
            cur = { x: cur.x, y: rel ? cur.y + take() : take() };
            nodes.push(node(cur.x, cur.y));
          }
          prevC2 = null;
          prevQuad = null;
          break;
        }
        case "C": {
          while (i < toks.length && typeof toks[i] === "number") {
            const c1 = P(take(), take());
            const c2 = P(take(), take());
            const q = P(take(), take());
            const n = node(q.x, q.y);
            n.in = c2;
            const last = nodes[nodes.length - 1];
            if (last) last.out = c1;
            nodes.push(n);
            cur = q;
            prevC2 = c2;
            prevQuad = null;
          }
          break;
        }
        case "S": {
          while (i < toks.length && typeof toks[i] === "number") {
            const last = nodes[nodes.length - 1];
            const a = last ?? { x: cur.x, y: cur.y };
            // S reflects the previous CUBIC's second control (the
            // previous node's `in`), or the anchor itself.
            const c1 =
              prevC2 !== null
                ? { x: 2 * a.x - prevC2.x, y: 2 * a.y - prevC2.y }
                : { x: a.x, y: a.y };
            const c2 = P(take(), take());
            const q = P(take(), take());
            const n = node(q.x, q.y);
            n.in = c2;
            if (last) last.out = c1;
            nodes.push(n);
            cur = q;
            prevC2 = c2;
            prevQuad = null;
          }
          break;
        }
        case "Q": {
          while (i < toks.length && typeof toks[i] === "number") {
            const c1 = P(take(), take());
            const q = P(take(), take());
            // A quadratic becomes a cubic: c2' = (2/3)c1 + (1/3)q etc.
            const last = nodes[nodes.length - 1];
            const a = last ?? { x: cur.x, y: cur.y };
            const n = node(q.x, q.y);
            n.in = {
              x: (2 / 3) * c1.x + (1 / 3) * q.x,
              y: (2 / 3) * c1.y + (1 / 3) * q.y,
            };
            if (last)
              last.out = {
                x: (2 / 3) * c1.x + (1 / 3) * a.x,
                y: (2 / 3) * c1.y + (1 / 3) * a.y,
              };
            nodes.push(n);
            cur = q;
            prevC2 = null;
            prevQuad = c1;
          }
          break;
        }
        case "T": {
          while (i < toks.length && typeof toks[i] === "number") {
            const last = nodes[nodes.length - 1];
            const a = last ?? { x: cur.x, y: cur.y };
            const qc: Pt =
              prevQuad !== null
                ? { x: 2 * a.x - prevQuad.x, y: 2 * a.y - prevQuad.y }
                : { x: a.x, y: a.y };
            const q = P(take(), take());
            const n = node(q.x, q.y);
            n.in = {
              x: (2 / 3) * qc.x + (1 / 3) * q.x,
              y: (2 / 3) * qc.y + (1 / 3) * q.y,
            };
            if (last)
              last.out = {
                x: (2 / 3) * qc.x + (1 / 3) * a.x,
                y: (2 / 3) * qc.y + (1 / 3) * a.y,
              };
            nodes.push(n);
            cur = q;
            prevC2 = null;
            prevQuad = qc;
          }
          break;
        }
        case "Z": {
          closed = true;
          cur = start;
          prevC2 = null;
          prevQuad = null;
          break;
        }
        default:
          return null; // A (arc) and anything else: unmodelled.
      }
    }
  } catch {
    return null;
  }
  if (nodes.length < 2) return null;
  return { nodes, closed };
}

/** The canonical absolute `d`: M, then L or C per segment, Z when
 * closed. Numbers via num() - no float noise. Idempotent:
 * parse(format(p)) deep-equals p. */
export function formatPathD(p: PathData): string {
  const parts: string[] = [];
  const first = p.nodes[0];
  if (!first) return "";
  parts.push(`M ${num(first.x)} ${num(first.y)}`);
  const n = p.nodes.length;
  // Segments between consecutive nodes; a closed path's wrap back to
  // the start is the Z itself (so a hand-written "... L x y Z" round-
  // trips unchanged).
  const segs = n - 1;
  for (let s = 0; s < segs; s++) {
    const a = p.nodes[s];
    const b = p.nodes[(s + 1) % n];
    if (!a || !b) continue;
    if (a.out || b.in) {
      const c1 = a.out ?? { x: a.x, y: a.y };
      const c2 = b.in ?? { x: b.x, y: b.y };
      parts.push(
        `C ${num(c1.x)} ${num(c1.y)} ${num(c2.x)} ${num(c2.y)} ${num(b.x)} ${num(b.y)}`,
      );
    } else {
      parts.push(`L ${num(b.x)} ${num(b.y)}`);
    }
  }
  if (p.closed) parts.push("Z");
  return parts.join(" ");
}

/** Translate every node and handle. */
export function translatePath(p: PathData, dx: number, dy: number): void {
  for (const n of p.nodes) {
    n.x += dx;
    n.y += dy;
    if (n.in) {
      n.in.x += dx;
      n.in.y += dy;
    }
    if (n.out) {
      n.out.x += dx;
      n.out.y += dy;
    }
  }
}

/** Move node i's anchor (its handles follow). */
export function moveNode(p: PathData, i: number, dx: number, dy: number): void {
  const n = p.nodes[i];
  if (!n) return;
  n.x += dx;
  n.y += dy;
  if (n.in) {
    n.in.x += dx;
    n.in.y += dy;
  }
  if (n.out) {
    n.out.x += dx;
    n.out.y += dy;
  }
}

/** Set node i's handle ("in" or "out") to an absolute point. */
export function setHandle(
  p: PathData,
  i: number,
  which: "in" | "out",
  pt: Pt,
): void {
  const n = p.nodes[i];
  if (!n) return;
  n[which] = { x: pt.x, y: pt.y };
}

const lerp = (a: Pt, b: Pt, t: number): Pt => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/**
 * Split segment `seg` (from node seg to node seg+1) at t, inserting a
 * new node between them. A line splits at the point; a cubic splits
 * by de Casteljau, keeping the curve's shape exactly.
 */
export function splitSegment(p: PathData, seg: number, t: number): number {
  const n = p.nodes.length;
  const count = p.closed ? n : n - 1;
  if (seg < 0 || seg >= count) return -1;
  const a = p.nodes[seg];
  const b = p.nodes[(seg + 1) % n];
  if (!a || !b) return -1;
  let mid: PathNode;
  if (a.out || b.in) {
    const c1 = a.out ?? { x: a.x, y: a.y };
    const c2 = b.in ?? { x: b.x, y: b.y };
    const q1 = lerp(a, c1, t);
    const q2 = lerp(c1, c2, t);
    const q3 = lerp(c2, b, t);
    const r1 = lerp(q1, q2, t);
    const r2 = lerp(q2, q3, t);
    const m = lerp(r1, r2, t);
    mid = { x: m.x, y: m.y, in: r2, out: r1 };
    a.out = q1;
    b.in = q3;
  } else {
    mid = { x: lerp(a, b, t).x, y: lerp(a, b, t).y, in: null, out: null };
  }
  p.nodes.splice(seg + 1, 0, mid);
  return seg + 1;
}

/** Remove node i; the gap becomes a straight segment (handles on the
 * joined ends are dropped). Closed paths with 3+ nodes stay closed. */
export function removeNode(p: PathData, i: number): void {
  if (p.nodes.length <= 2) return;
  const n = p.nodes[i];
  if (!n) return;
  p.nodes.splice(i, 1);
  const prev = p.nodes[(i - 1 + p.nodes.length) % p.nodes.length];
  const next = p.nodes[i % p.nodes.length];
  if (prev) prev.out = null;
  if (next) next.in = null;
  if (p.closed && p.nodes.length < 3) p.closed = false;
}

/** Toggle segment `seg` between line and curve: a line gains
 * symmetric handles at thirds; a curve drops them. */
export function toggleSegment(p: PathData, seg: number): void {
  const n = p.nodes.length;
  const count = p.closed ? n : n - 1;
  if (seg < 0 || seg >= count) return;
  const a = p.nodes[seg];
  const b = p.nodes[(seg + 1) % n];
  if (!a || !b) return;
  if (a.out || b.in) {
    a.out = null;
    b.in = null;
  } else {
    a.out = {
      x: a.x + (b.x - a.x) / 3,
      y: a.y + (b.y - a.y) / 3,
    };
    b.in = {
      x: a.x + (2 * (b.x - a.x)) / 3,
      y: a.y + (2 * (b.y - a.y)) / 3,
    };
  }
}

/** A path's anchor bounding box (handles excluded - the box is for
 * marquee hit-testing). */
export function pathBox(p: PathData): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const n of p.nodes) {
    x0 = Math.min(x0, n.x);
    y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x);
    y1 = Math.max(y1, n.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Pencil: reduce a freehand point run to a polyline, keeping points
 * at least `tol` apart (and always the last). */
export function simplifyPoints(pts: Pt[], tol: number): Pt[] {
  if (pts.length <= 2) return pts.slice();
  const out: Pt[] = [pts[0] as Pt];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i] as Pt;
    const last = out[out.length - 1] as Pt;
    if (Math.hypot(p.x - last.x, p.y - last.y) >= tol) out.push(p);
  }
  out.push(pts[pts.length - 1] as Pt);
  return out;
}
