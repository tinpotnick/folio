/**
 * Mermaid diagram types (spec: docs/specs/diagrams-mermaid.md,
 * docs/specs/diagram-editors.md): the closed list folio inserts and
 * can switch between, each with the starter its type is known by.
 *
 * Pure - no DOM, no mermaid import: detection and the starter text are
 * all the toolbar and the palette need, and they run headlessly
 * (ADR-0005). Only `flowchart` has structure gestures (the visual
 * editor's vocabulary); the rest render and are edited as text, so a
 * type is a starting point, never a promise of an editor.
 */

export type DiagramTypeId =
  "flowchart" | "sequence" | "class" | "state" | "er" | "pie" | "gantt";

export type DiagramType = {
  id: DiagramTypeId;
  /** The label in the toolbar's picker. */
  label: string;
  /** The name the palette's insert entries use ("a sequence diagram"). */
  noun: string;
  /** The keyword that opens a block of this type (its first line). */
  detect: RegExp;
  /** What an empty block of this type starts as - valid mermaid. */
  starter: string;
};

export const DIAGRAM_TYPES: DiagramType[] = [
  {
    id: "flowchart",
    label: "Flowchart",
    noun: "flowchart",
    detect: /^\s*(?:graph|flowchart)\b/,
    starter: "graph TD\n  A --> B",
  },
  {
    id: "sequence",
    label: "Sequence",
    noun: "sequence diagram",
    detect: /^\s*sequenceDiagram\b/,
    starter:
      "sequenceDiagram\n  participant A as Alice\n  participant B as Bob\n  A->>B: Hello\n  B-->>A: Hi",
  },
  {
    id: "class",
    label: "Class",
    noun: "class diagram",
    detect: /^\s*classDiagram\b/,
    starter:
      "classDiagram\n  class Order {\n    +int id\n    +total()\n  }\n  Order --> Customer",
  },
  {
    id: "state",
    label: "State",
    noun: "state diagram",
    detect: /^\s*stateDiagram\b/,
    starter:
      "stateDiagram-v2\n  [*] --> Draft\n  Draft --> Review: submit\n  Review --> [*]",
  },
  {
    id: "er",
    label: "Entity relationship",
    noun: "entity relationship diagram",
    detect: /^\s*erDiagram\b/,
    starter:
      "erDiagram\n  CUSTOMER ||--o{ ORDER : places\n  ORDER ||--|{ LINE : contains",
  },
  {
    id: "pie",
    label: "Pie chart",
    noun: "pie chart",
    detect: /^\s*pie\b/,
    starter: 'pie title Split\n  "Alpha" : 40\n  "Beta" : 35\n  "Gamma" : 25',
  },
  {
    id: "gantt",
    label: "Gantt",
    noun: "gantt chart",
    detect: /^\s*gantt\b/,
    starter:
      "gantt\n  title Plan\n  dateFormat YYYY-MM-DD\n  section Build\n  Design :a1, 2026-01-05, 5d\n  Build :a2, after a1, 8d",
  },
];

export function diagramType(id: DiagramTypeId): DiagramType {
  const t = DIAGRAM_TYPES.find((d) => d.id === id);
  if (!t) throw new Error(`unknown diagram type: ${id}`);
  return t;
}

/**
 * The type of a diagram's text, or null when the opener is not one of
 * them (a directive carrying something else renders as mermaid's own
 * fallback, and the toolbar has no picker value to show then).
 * Comments (`%%`) and blank lines before the opener are skipped.
 */
export function diagramTypeOf(text: string): DiagramTypeId | null {
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("%%")) continue;
    for (const t of DIAGRAM_TYPES) {
      if (t.detect.test(trimmed)) return t.id;
    }
    return null;
  }
  return null;
}

/**
 * The text of a diagram retyped to `next`: the same text when it
 * already is that type; otherwise that type's starter - the grammars
 * do not convert, and a half-converted block would be a parse error
 * the reader has to clean up. The caller makes it ONE undo step.
 */
export function retypeDiagram(text: string, next: DiagramTypeId): string {
  if (diagramTypeOf(text) === next) return text;
  return diagramType(next).starter;
}
