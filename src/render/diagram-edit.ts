/**
 * The diagram editor's pure half (spec: docs/specs/diagram-editors.md):
 * the mermaid flowchart grammar the editor can read AND write back.
 * The text is the model - parse it into modelled statements, edit
 * those, leave every unmodelled line byte-identical. Positions are
 * the layout engine's (mermaid lays out; the editor owns structure).
 * No UI, no listeners - the component owns the gestures; this file
 * owns what a gesture writes. Pure string work, so it runs
 * headlessly (tests/render/diagram-edit.test.ts).
 */

/** A node's box shape, as the mermaid text draws it. */
export type FlowShape = "plain" | "rect" | "round" | "diamond" | "stadium";

/** The arrows the editor models (longer `-`/`=` runs normalise). */
export type FlowArrow = "solid" | "open" | "dotted" | "thick";

/** A node as it appears in one statement (edges restate their ends). */
export interface FlowRef {
  id: string;
  shape: FlowShape;
  label: string;
}

/** An `A -->|Label| B` statement. */
export interface FlowEdge {
  from: FlowRef;
  to: FlowRef;
  arrow: FlowArrow;
  label: string;
}

export type FlowLine =
  | { kind: "node"; ref: FlowRef }
  | { kind: "edge"; edge: FlowEdge }
  | { kind: "raw"; text: string };

export interface FlowDoc {
  /** The opening `graph TD` / `flowchart LR` line, verbatim. */
  head: string;
  direction: "TD" | "TB" | "BT" | "LR" | "RL" | null;
  lines: FlowLine[];
}

/** Simple mermaid ids only: the flow-figure contract (mermaid
 * rewrites anything else, and `end` is a reserved word). */
const RESERVED = new Set(["end", "o", "x"]);

/** Labels stay plain: quotes or box characters make the statement
 * unmodelled (it renders; the editor leaves it alone). */
const LABEL = /^[^"'<>[\](){}|]+$/;

// Widest opens first: `([` is a stadium, not a `(` with `[...])`.
const SHAPES: [FlowShape, string, string][] = [
  ["stadium", "([", "])"],
  ["rect", "[", "]"],
  ["round", "(", ")"],
  ["diamond", "{", "}"],
];

const ARROWS: Record<FlowArrow, string> = {
  solid: "-->",
  open: "---",
  dotted: "-.->",
  thick: "==>",
};

/** `A[Label]` -> a ref, or null when the syntax is not modelled. */
function parseRef(s: string): FlowRef | null {
  const m = /^([A-Za-z0-9_-]+)(.*)$/.exec(s);
  if (!m) return null;
  const id = m[1] ?? "";
  const rest = (m[2] ?? "").trim();
  if (RESERVED.has(id.toLowerCase())) return null;
  if (!rest) return { id, shape: "plain", label: "" };
  for (const [shape, open, close] of SHAPES) {
    if (rest.startsWith(open) && rest.endsWith(close)) {
      const label = rest.slice(open.length, rest.length - close.length);
      if (label && LABEL.test(label)) {
        return { id, shape, label: label.trim() };
      }
      return null;
    }
  }
  return null;
}

/** A ref back to text: `A`, `A[Label]`, `A{Label}`, ... */
export function refText(ref: FlowRef): string {
  if (ref.shape === "plain" || !ref.label) return ref.id;
  const shape = SHAPES.find((s) => s[0] === ref.shape);
  if (!shape) return ref.id;
  return `${ref.id}${shape[1]}${ref.label}${shape[2]}`;
}

/** An edge back to text: `A -->|Label| B` (the dotted arrow keeps
 * mermaid's own labelled form: `A -. Label .-> B`). */
export function edgeText(e: FlowEdge): string {
  const arrow = ARROWS[e.arrow];
  if (!e.label) return `${refText(e.from)} ${arrow} ${refText(e.to)}`;
  if (e.arrow === "dotted") {
    return `${refText(e.from)} -. ${e.label} .-> ${refText(e.to)}`;
  }
  return `${refText(e.from)} ${arrow}|${e.label}| ${refText(e.to)}`;
}

/** The arrow token between two refs, either label form. */
const ARROW_RE = /-{2,}>|==+>|-\.-*>|-{3,}|==+|-\.[^|]*?\.->/;

/** Parse mermaid flowchart text; null when it is not a flowchart
 * (`sequenceDiagram` and friends are a later vocabulary). */
export function parseFlow(text: string): FlowDoc | null {
  const lines = text.split("\n");
  let head = "";
  let direction: FlowDoc["direction"] = null;
  let li = 0;
  for (; li < lines.length; li++) {
    const line = lines[li] ?? "";
    if (!line.trim()) continue;
    const h = /^(graph|flowchart)(?:\s+(TD|TB|BT|RL|LR))?\s*$/i.exec(
      line.trim(),
    );
    if (h) {
      head = line;
      direction = (h[2]?.toUpperCase() ?? null) as FlowDoc["direction"];
      li++;
      break;
    }
    return null; // Not a flowchart: nothing to edit.
  }
  if (!head) return null;
  const out: FlowLine[] = [];
  for (; li < lines.length; li++) {
    out.push(parseLine(lines[li] ?? ""));
  }
  return { head, direction, lines: out };
}

function parseLine(line: string): FlowLine {
  const t = line.trim();
  const m = ARROW_RE.exec(t);
  if (!m) {
    const ref = parseRef(t);
    return ref ? { kind: "node", ref } : { kind: "raw", text: line };
  }
  const arrow = arrowKind(m[0] ?? "");
  if (arrow) {
    const left = t.slice(0, m.index).trim();
    const right = t.slice(m.index + (m[0]?.length ?? 0)).trim();
    // The dotted inline form carries its label INSIDE the arrow
    // token (`A -. Label .-> B`); the plain arrows take the pipe
    // form after them (`A -->|Label| B`).
    const inline = /^-\.\s*(.+?)\s*\.->$/.exec(m[0] ?? "");
    if (inline) {
      const f = parseRef(left);
      const o = parseRef(right);
      const l = (inline[1] ?? "").trim();
      if (f && o && LABEL.test(l)) {
        return { kind: "edge", edge: { from: f, to: o, arrow, label: l } };
      }
      return { kind: "raw", text: line };
    }
    const from = parseRef(left);
    const pipe = /^\|\s*([^|]+)\s*\|/.exec(right);
    const label = pipe ? (pipe[1] ?? "").trim() : "";
    const rest = pipe ? right.slice(pipe[0].length).trim() : right;
    const to = parseRef(rest);
    if (from && to && (label === "" || LABEL.test(label))) {
      return { kind: "edge", edge: { from, to, arrow, label } };
    }
    // `A -- Label --> B` / `A == Label ==> B`: the label sits
    // around a plain-looking arrow, not beside it.
    const solid = /^(.*?)\s*-{2,}\s*(\S[^-]*?)\s*-{2,}>(.*)$/.exec(t);
    const thick = /^(.*?)\s*={2,}\s*(.+?)\s*={2,}>(.*)$/.exec(t);
    const tries: [RegExpExecArray | null, FlowArrow][] = [
      [solid, "solid"],
      [thick, "thick"],
    ];
    for (const [rx, kind] of tries) {
      if (!rx) continue;
      const f = parseRef((rx[1] ?? "").trim());
      const o = parseRef((rx[3] ?? "").trim());
      const l = (rx[2] ?? "").trim();
      if (f && o && LABEL.test(l)) {
        return {
          kind: "edge",
          edge: { from: f, to: o, arrow: kind, label: l },
        };
      }
    }
  }
  return { kind: "raw", text: line };
}

function arrowKind(token: string): FlowArrow | null {
  if (/^={2,}>$/.test(token)) return "thick";
  if (/^-{2,}>$/.test(token)) return "solid";
  if (/^-\.-*>$/.test(token)) return "dotted";
  if (/^-{3,}$/.test(token)) return "open";
  if (/^-\.\s.*\s\.->$/.test(token)) return "dotted";
  if (/^==+$/.test(token)) return "thick";
  return null;
}

/** The doc back to mermaid text: modelled statements canonical,
 * unmodelled lines byte-identical, in their original order. */
export function serializeFlow(doc: FlowDoc): string {
  const out: string[] = [doc.head];
  for (const line of doc.lines) {
    if (line.kind === "node") out.push(`  ${refText(line.ref)}`);
    else if (line.kind === "edge") out.push(`  ${edgeText(line.edge)}`);
    else out.push(line.text);
  }
  return out.join("\n");
}

/** A node's first modelled ref (a node that only appears in
 * unmodelled lines has none: the editor refuses it quietly). */
export function nodeOf(doc: FlowDoc, id: string): FlowRef | null {
  for (const line of doc.lines) {
    if (line.kind === "node" && line.ref.id === id) return line.ref;
    if (line.kind === "edge") {
      if (line.edge.from.id === id) return line.edge.from;
      if (line.edge.to.id === id) return line.edge.to;
    }
  }
  return null;
}

/** All modelled nodes in first-appearance order. */
export function flowNodes(doc: FlowDoc): FlowRef[] {
  const seen = new Set<string>();
  const out: FlowRef[] = [];
  for (const line of doc.lines) {
    const refs =
      line.kind === "node"
        ? [line.ref]
        : line.kind === "edge"
          ? [line.edge.from, line.edge.to]
          : [];
    for (const ref of refs) {
      if (!seen.has(ref.id)) {
        seen.add(ref.id);
        out.push(ref);
      }
    }
  }
  return out;
}

/** Every modelled ref of a node carries the same shape and label
 * (mermaid restates a node's shape at every mention; the editor
 * keeps those mentions consistent). */
export function setNode(doc: FlowDoc, id: string, next: FlowRef): void {
  for (const line of doc.lines) {
    if (line.kind === "node" && line.ref.id === id) line.ref = { ...next };
    else if (line.kind === "edge") {
      if (line.edge.from.id === id) line.edge.from = { ...next };
      if (line.edge.to.id === id) line.edge.to = { ...next };
    }
  }
}

/** An unused id for a new node: n1, n2, ... (never `end`, never an
 * id the text already mentions, even in unmodelled lines). */
export function nextNodeId(text: string): string {
  const used = new Set<string>();
  for (const m of text.matchAll(/\b([A-Za-z0-9_][A-Za-z0-9_-]*)\b/g)) {
    used.add(m[1] ?? "");
  }
  for (let k = 1; ; k++) {
    const id = `n${k}`;
    if (!used.has(id)) return id;
  }
}

/** Remove a node: its own statement and every edge touching it. */
export function removeNode(doc: FlowDoc, id: string): void {
  doc.lines = doc.lines.filter((line) => {
    if (line.kind === "node") return line.ref.id !== id;
    if (line.kind === "edge") {
      return line.edge.from.id !== id && line.edge.to.id !== id;
    }
    return true;
  });
}

/** The modelled edge between two nodes (first wins: duplicate
 * pairs are mermaid-legal, the editor edits the first). */
export function edgeOf(
  doc: FlowDoc,
  from: string,
  to: string,
): FlowEdge | null {
  for (const line of doc.lines) {
    if (
      line.kind === "edge" &&
      line.edge.from.id === from &&
      line.edge.to.id === to
    ) {
      return line.edge;
    }
  }
  return null;
}

/** Remove the modelled edge(s) between two nodes (a `A -> B` pair;
 * the reverse `B -> A` stays). */
export function removeEdge(doc: FlowDoc, from: string, to: string): void {
  doc.lines = doc.lines.filter((line) => {
    if (line.kind !== "edge") return true;
    return !(line.edge.from.id === from && line.edge.to.id === to);
  });
}

/** Append `from -> to` after the last modelled statement (raw
 * lines keep their place; the new edge joins the modelled block). */
export function addEdge(doc: FlowDoc, from: FlowRef, to: FlowRef): void {
  const edge: FlowEdge = { from, to, arrow: "solid", label: "" };
  let at = 0;
  for (let i = 0; i < doc.lines.length; i++) {
    const line = doc.lines[i];
    if (line && line.kind !== "raw") at = i + 1;
  }
  doc.lines.splice(at, 0, { kind: "edge", edge });
}

/** Flip the head's direction; a head without one gains `TD`. */
export function setDirection(doc: FlowDoc, dir: "TD" | "LR"): void {
  const keyword = /^(graph|flowchart)/i.exec(doc.head)?.[1] ?? "graph";
  doc.head = `${keyword} ${dir}`;
  doc.direction = dir;
}
