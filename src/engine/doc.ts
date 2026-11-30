/**
 * Document parse/serialize (ADR-0005, invariant #2: round-trip
 * identity). One deep module hides the entire textual format:
 * frontmatter, prose, headings, table and chart directive blocks.
 * serializeDoc(parseDoc(text)) === text for any canonical doc.
 */
import type {
  Audio,
  Cell,
  Chart,
  Flashcards,
  Image,
  Kanban,
  Motion,
  Table,
  TableAlign,
} from "./index.js";

export interface Frontmatter {
  theme?: string;
  /** A `#` comment line in the YAML header (the first one), preserved
   *  verbatim so it round-trips - new documents carry a pointer to
   *  the app. */
  comment?: string;
  style: [string, string][];
}

export type DocBlock =
  | { kind: "heading"; level: number; text: string }
  | { kind: "prose"; text: string }
  | ({ kind: "list" } & ListBody)
  | {
      kind: "code";
      lang?: string;
      /** The fence's info string after the language, kept verbatim
       * (e.g. `params=@dims row=2` on a jscad block). */
      info?: string;
      text: string;
    }
  | { kind: "math"; text: string }
  | { kind: "table"; table: Table }
  | { kind: "chart"; chart: Chart }
  | { kind: "kanban"; kanban: Kanban }
  | { kind: "motion"; motion: Motion }
  | {
      kind: "diagram";
      diagram: { id: string; text: string; flow?: string };
    }
  | { kind: "image"; image: Image }
  | { kind: "audio"; audio: Audio }
  /** A flashcard deck (spec: docs/specs/flashcards.md): a `:::
   *  flashcards {#id}` block with a `title:` and one `card:` line per
   *  card - `card: "front" | "back" | @sound-ref-or-data-uri`. */
  | { kind: "flashcards"; flashcards: Flashcards }
  /** Footnote definitions (spec: docs/specs/footnotes.md), GitHub's
   * syntax: `[^label]: text`, continuation lines indented. Consecutive
   * definitions are one block so they round-trip without blank lines. */
  | { kind: "footnotes"; notes: Footnote[] }
  /** A table of contents (spec: docs/specs/contents.md): the marker
   * line as written, `[[_TOC_]]` (GitLab, Azure DevOps) or `[TOC]`. */
  | { kind: "toc"; marker: string }
  /** A review comment (spec: docs/specs/comments.md): a `::: comment`
   * block anchored to another block by id + quote. */
  | { kind: "comment"; comment: Comment }
  /** A print page section (spec: docs/specs/print.md, "Page
   * sections"): `::: page {#sec-2}` with header:/footer:/numbers:/
   * size:/orientation: keys and no body. Starts a new printed page
   * and sets the page furniture/geometry from that point onwards. */
  | { kind: "page"; page: PageSection };

/** Every block kind is classified exactly once, as "text" or "figure"
 * (spec: docs/specs/block-schema.md). The Record is keyed by the kind
 * union, so adding a kind to DocBlock without classifying it here is
 * a compile error - the component cannot forget a new block type.
 * "text" blocks are edited inline; "figure" blocks render as
 * contenteditable=false elements, so the caret can only sit at their
 * edges (Enter there must open a paragraph after them, and clicking
 * below a trailing one must offer the same). */
const BLOCK_CLASS: Record<DocBlock["kind"], "text" | "figure"> = {
  heading: "text",
  prose: "text",
  list: "text",
  code: "text",
  math: "figure",
  table: "figure",
  chart: "figure",
  kanban: "figure",
  motion: "figure",
  diagram: "figure",
  image: "figure",
  audio: "figure",
  flashcards: "figure",
  footnotes: "figure",
  toc: "figure",
  comment: "figure",
  page: "figure",
};

export type BlockClass = "text" | "figure";

/** The text block kinds (editable inline) and the figure kinds. */
export type TextBlock = Extract<
  DocBlock,
  { kind: "heading" | "prose" | "list" | "code" }
>;
export type FigureBlock = Exclude<DocBlock, TextBlock>;

/** The one classification of a block: "text" (editable inline) or
 * "figure" (non-editable; the caret lives at its edges). */
export function blockClass(b: DocBlock): BlockClass {
  return BLOCK_CLASS[b.kind];
}

/** True for blocks that render as contenteditable=false figures or
 * asides - the caret can never sit inside them. */
export function isFigureBlock(
  b: DocBlock | undefined | null,
): b is FigureBlock {
  return !!b && BLOCK_CLASS[b.kind] === "figure";
}

export interface Footnote {
  label: string;
  /** Inline Markdown; a newline per continuation line. */
  text: string;
}

/** A list's items (spec: docs/specs/lists.md): bulleted or
 * numbered, each item inline Markdown with an optional sub-list. */
export interface ListBody {
  ordered: boolean;
  start?: number;
  items: ListItem[];
}

export interface ListItem {
  text: string;
  children?: ListBody;
}

/** A print page section (spec: docs/specs/print.md, "Page sections"):
 * a `::: page {#sec-2}` block. Every key is optional; omitted keys
 * carry forward from the previous section (doc-level style defaults
 * before the first block). */
export interface PageSection {
  id: string;
  /** Running header text from this section on (top left). */
  header?: string;
  /** Running footer text from this section on (bottom left). */
  footer?: string;
  /** "off" | "on" - page numbering from this section on. */
  numbers?: string;
  /** A page.size value: a4 | a5 | letter | 16:9 | 4:3. */
  size?: string;
  /** "portrait" | "landscape". */
  orientation?: string;
}

/** A review comment (spec: docs/specs/comments.md). */
export interface Comment {
  id: string;
  /** Id of the block commented on; absent = document-level comment. */
  anchor?: string;
  /** Quoted text inside the anchor block (single line), used for the
   * highlight and for re-anchoring after edits elsewhere. */
  quote?: string;
  author?: string;
  /** ISO date the comment was written. */
  created?: string;
  resolved?: boolean;
  /** Id of the comment this replies to (threads are flat blocks). */
  replyTo?: string;
  /** The comment body; free text, may span lines. */
  text: string;
}

export interface Doc {
  frontmatter: Frontmatter;
  blocks: DocBlock[];
}

const DIRECTIVE_RE =
  /^::: (table|chart|kanban|image|audio|flashcards|value|motion|comment|page) \{#([^}]+)\}(?:[ \t]+(.*))?$/;
const MERMAID_RE = /^::: mermaid \{#([^}]+)\}(?:[ \t]+(.*))?$/;

export class ParseError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(`${message} (line ${line})`);
  }
}

export function parseDoc(text: string): Doc {
  const lines = text.split("\n");
  const doc: Doc = { frontmatter: { style: [] }, blocks: [] };
  let i = 0;
  let simpleCount = 0;

  if (lines[0] === "---") {
    i = parseFrontmatter(lines, 1, doc);
  }
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (line.trim() === "") {
      let blanks = 0;
      while (i < lines.length && (lines[i] ?? "").trim() === "") {
        blanks++;
        i++;
      }
      // Between content, a run of k blank lines encodes floor(k/2)
      // empty paragraphs: the serializer joins blocks with a blank
      // line, so n empty blocks emit 2n blank lines. Leading and
      // trailing runs are plain separators (they cannot round-trip).
      // A hand-typed odd run canonicalizes down on the next
      // serialization.
      if (i < lines.length && doc.blocks.length > 0) {
        const empties = Math.floor(blanks / 2);
        for (let e = 0; e < empties; e++) {
          doc.blocks.push({ kind: "prose", text: "" });
        }
      }
      continue;
    }
    const mm = MERMAID_RE.exec(line.trim());
    if (mm) {
      const end = findDirectiveEnd(lines, i + 1);
      // Optional opener attributes: `flow=@edges` binds an edge table,
      // turning the diagram into an animated flow figure (spec:
      // docs/specs/flow-geometry.md).
      let flow: string | undefined;
      for (const attr of (mm[2] ?? "").trim().split(/\s+/)) {
        if (!attr) continue;
        const fm = /^flow=@?([\w-]+)$/.exec(attr);
        if (fm) flow = fm[1];
        else throw new ParseError(`Unknown mermaid attribute: '${attr}'`, 0);
      }
      doc.blocks.push({
        kind: "diagram",
        diagram: {
          id: mm[1] ?? "",
          ...(flow !== undefined ? { flow } : {}),
          text: lines
            .slice(i + 1, end)
            .join("\n")
            .trim(),
        },
      });
      i = end + 1;
      continue;
    }
    // A standard Markdown image on its own line - the hand-typed AND
    // the canonical form for a basic image (like a simple pipe
    // table): it round-trips as-is, no id. The directive form appears
    // only once the block needs more than src+alt (a caption, an
    // anchor id) - the inspector upgrades to it then.
    const img = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line.trim());
    if (img) {
      doc.blocks.push({
        kind: "image",
        image: {
          src: img[2] ?? "",
          ...(img[1] ? { alt: img[1] } : {}),
        },
      });
      i++;
      continue;
    }
    const m = DIRECTIVE_RE.exec(line);
    if (m) {
      const id = m[2] ?? "";
      const attrs = (m[3] ?? "").trim();
      if (attrs && m[1] !== "chart") {
        throw new ParseError(
          `Unknown ${m[1]} attribute: '${attrs.split(/\s+/)[0] ?? ""}'`,
          0,
        );
      }
      // A comment's body is free text, not key: value entries, so it
      // gets its own reader (header keys first, one blank separator,
      // then the body verbatim until the closing :::).
      if (m[1] === "comment") {
        const r = parseCommentDirective(lines, i, id);
        doc.blocks.push(r.block);
        i = r.endLine + 1;
        continue;
      }
      // A page section is header keys only, no body (spec:
      // docs/specs/print.md, "Page sections").
      if (m[1] === "page") {
        const body = readDirectiveBody(lines, i, id);
        doc.blocks.push(parsePageDirective(body, id));
        i = body.endLine + 1;
        continue;
      }
      const body = readDirectiveBody(lines, i, id);
      if (m[1] === "table") doc.blocks.push(parseTableDirective(body, id));
      else if (m[1] === "value") doc.blocks.push(parseValueDirective(body, id));
      else if (m[1] === "chart")
        doc.blocks.push(parseChartDirective(body, id, attrs));
      else if (m[1] === "kanban")
        doc.blocks.push(parseKanbanDirective(body, id));
      else if (m[1] === "motion")
        doc.blocks.push(parseMotionDirective(body, id));
      else if (m[1] === "audio") doc.blocks.push(parseAudioDirective(body, id));
      else if (m[1] === "flashcards")
        doc.blocks.push(parseFlashcardsDirective(body, id));
      else doc.blocks.push(parseImageDirective(body, id));
      i = body.endLine + 1;
      continue;
    }
    // The info string may carry more than the language (GitHub's
    // ```js title="x", folio's ```jscad params=@dims). Matching only a
    // bare language sent such fences to the paragraph collector, which
    // stops at a ``` line WITHOUT consuming it - the parser looped
    // forever on any fence with attributes.
    const fence = /^`{3,}(\S*)(?:[ \t]+(.*))?$/.exec(line.trim());
    if (fence) {
      const end = findFenceEnd(lines, i + 1);
      doc.blocks.push({
        kind: "code",
        ...(fence[1] ? { lang: fence[1] } : {}),
        ...(fence[2]?.trim() ? { info: fence[2].trim() } : {}),
        text: lines.slice(i + 1, end).join("\n"),
      });
      i = end + 1;
      continue;
    }
    if (line.trim() === "$$") {
      const end = findMathEnd(lines, i + 1);
      doc.blocks.push({
        kind: "math",
        text: lines.slice(i + 1, end).join("\n"),
      });
      i = end + 1;
      continue;
    }
    // `#` alone (or `# `) is an EMPTY heading, as in CommonMark - a
    // new document's untitled title.
    const heading = /^(#{1,6})(?:[ \t]+(.*))?$/.exec(line);
    if (heading) {
      doc.blocks.push({
        kind: "heading",
        level: (heading[1] ?? "#").length,
        text: (heading[2] ?? "").trimEnd(),
      });
      i++;
      continue;
    }
    if (isPipeTableStart(lines, i)) {
      simpleCount += 1;
      const t = parsePipeTable(lines, i, `table-${String(simpleCount)}`);
      doc.blocks.push(t.block);
      i = t.end;
      continue;
    }
    if (TOC_RE.test(line.trim())) {
      doc.blocks.push({ kind: "toc", marker: line.trim() });
      i++;
      continue;
    }
    if (FOOTNOTE_DEF_RE.test(line)) {
      const notes: Footnote[] = [];
      while (i < lines.length) {
        const m = FOOTNOTE_DEF_RE.exec(lines[i] ?? "");
        if (!m) break;
        let text = m[2] ?? "";
        i++;
        // Continuation lines: indented by 4 spaces or a tab (GFM).
        while (i < lines.length && /^( {4}|\t)\S/.test(lines[i] ?? "")) {
          text += "\n" + (lines[i] ?? "").replace(/^( {4}|\t)/, "");
          i++;
        }
        notes.push({ label: m[1] ?? "", text });
      }
      doc.blocks.push({ kind: "footnotes", notes });
      continue;
    }
    if (LIST_ITEM_RE.test(line)) {
      const list = parseList(lines, i);
      doc.blocks.push(list.block);
      i = list.end;
      continue;
    }
    const proseEnd = collectProse(lines, i);
    doc.blocks.push({
      kind: "prose",
      text: lines.slice(i, proseEnd).join("\n").trimEnd(),
    });
    i = proseEnd;
  }
  return doc;
}

function parseFrontmatter(lines: string[], start: number, doc: Doc): number {
  let i = start;
  for (; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line === "---") return i + 1;
    const kv = /^(\w[\w-]*): (.*)$/.exec(line);
    if (kv) {
      if (kv[1] === "style") continue;
      if (kv[1] === "theme" && kv[2] !== undefined) {
        doc.frontmatter.theme = kv[2];
      }
      continue;
    }
    // A YAML comment line: kept (the first one) so it round-trips.
    if (line.startsWith("#") && doc.frontmatter.comment === undefined) {
      doc.frontmatter.comment = line.replace(/^#\s?/, "");
      continue;
    }
    const style = /^ {2}([\w.]+): (.*)$/.exec(line);
    if (style && (style[2] ?? "").length > 0) {
      doc.frontmatter.style.push([style[1] ?? "", unquote(style[2] ?? "")]);
    }
  }
  throw new ParseError("Unterminated frontmatter", start);
}

interface DirectiveBody {
  entries: [string, string][];
  endLine: number;
}

function readDirectiveBody(
  lines: string[],
  start: number,
  id: string,
): DirectiveBody {
  const entries: [string, string][] = [];
  let i = start + 1;
  for (; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line === ":::") return { entries, endLine: i };
    if (line.trim() === "") continue;
    const kv = /^([\w]+):(?: ?(.*))$/.exec(line);
    if (kv) entries.push([kv[1] ?? "", kv[2] ?? ""]);
    else if (/^ {2}/.test(line) || /^ {4}/.test(line)) {
      entries.push(["_item", line.trim()]);
    } else throw new ParseError(`Bad directive line: '${line}'`, i + 1);
  }
  throw new ParseError(`Unterminated directive '{#${id}}'`, start + 1);
}

/** A table's `show:` - a whole number of rows, or `all`. */
function parseShow(raw: string, id: string): number | "all" {
  const v = raw.trim();
  if (v === "all") return "all";
  if (/^[1-9]\d*$/.test(v)) return Number(v);
  throw new ParseError(
    `table '${id}': show must be a number of rows or 'all', not '${v}'`,
    0,
  );
}

function parseTableDirective(body: DirectiveBody, id: string): DocBlock {
  const table: Table = { id, columns: [], rows: [] };
  let section: "none" | "columns" | "data" | "totals" = "none";
  const dataRaw: string[] = [];
  const totalsRaw: string[] = [];
  for (const [k, raw] of body.entries) {
    if (k === "_item") {
      if (section === "columns") table.columns.push(parseColumn(raw));
      else if (section === "data") dataRaw.push(raw);
      else if (section === "totals") totalsRaw.push(raw);
      else
        throw new ParseError(`List item outside section in table '${id}'`, 0);
      continue;
    }
    if (k === "caption") table.caption = unquote(raw);
    else if (k === "import") table.import = unquote(raw);
    else if (k === "retrieved") table.retrieved = unquote(raw);
    else if (k === "cite") table.cite = unquote(raw);
    else if (k === "licence") table.licence = unquote(raw);
    else if (k === "show") table.show = parseShow(unquote(raw), id);
    else if (k === "computed") table.computed = unquote(raw);
    else if (k === "columns") section = "columns";
    else if (k === "data") section = "data";
    else if (k === "totals") section = "totals";
    else throw new ParseError(`Unknown table key: '${k}'`, 0);
  }
  // Rows parse after the columns are known: cell reading is
  // column-typed (a TEXT column's "01632960123" stays text).
  table.rows = dataRaw.map((raw) => parseRow(raw, table.columns));
  if (totalsRaw.length > 0) {
    table.totals = totalsRaw.map((raw) => {
      const inner = raw.replace(/^- \{|\}$/g, "");
      const m: Record<string, string> = {};
      for (const part of splitMapEntries(inner)) {
        const idx = part.indexOf(":");
        if (idx < 0) throw new ParseError(`Bad totals entry: '${part}'`, 0);
        m[part.slice(0, idx).trim()] = unquote(part.slice(idx + 1).trim());
      }
      const col = m["col"];
      const expr = m["expr"];
      if (col === undefined || expr === undefined) {
        throw new ParseError(
          `Totals entry in table '${id}' needs col and expr`,
          0,
        );
      }
      if (!table.columns.some((c) => c.name === col)) {
        throw new ParseError(
          `Totals entry in table '${id}' names unknown column '${col}'`,
          0,
        );
      }
      return { col, expr };
    });
  }
  return { kind: "table", table };
}

/**
 * A single named value (ADR-0030): `::: value {#slope}` with
 * `computed:` and `value:`. Held as a one-cell table so every path
 * that resolves `@id` finds it; `value: true` marks what it is.
 */
function parseValueDirective(body: DirectiveBody, id: string): DocBlock {
  const table: Table = { id, value: true, columns: [], rows: [] };
  for (const [k, raw] of body.entries) {
    if (k === "computed") table.computed = unquote(raw);
    else if (k === "value") {
      const v = cell(raw.trim());
      const type =
        typeof v === "number"
          ? "number"
          : /^\d{4}-\d{2}-\d{2}$/.test(v)
            ? "date"
            : "text";
      table.columns = [{ name: "value", type }];
      table.rows = [[v]];
    } else throw new ParseError(`Unknown value key: '${k}'`, 0);
  }
  if (table.rows.length === 0) {
    throw new ParseError(`value '${id}' has no value:`, 0);
  }
  return { kind: "table", table };
}

const COMMENT_KEY_RE =
  /^(anchor|quote|author|created|resolved|in-reply-to):[ \t]?(.*)$/;

/**
 * A review comment (spec: docs/specs/comments.md):
 * `::: comment {#c-1}` with known `key: value` header lines first,
 * then one optional blank line as separator, then the free-text body
 * verbatim until the closing `:::`. The serializer always emits the
 * separator blank when the body is non-empty, so a body whose first
 * line looks like a header key still round-trips as body.
 */
function parseCommentDirective(
  lines: string[],
  start: number,
  id: string,
): { block: DocBlock; endLine: number } {
  const end = findDirectiveEnd(lines, start + 1);
  const comment: Comment = { id, text: "" };
  let i = start + 1;
  for (; i < end; i++) {
    const kv = COMMENT_KEY_RE.exec(lines[i] ?? "");
    if (!kv) break;
    const key = kv[1] ?? "";
    const raw = kv[2] ?? "";
    if (key === "anchor") comment.anchor = raw.replace(/^@/, "");
    else if (key === "quote")
      comment.quote = unquoteEscape(raw).replace(/\n/g, " ");
    else if (key === "author") comment.author = unquoteEscape(raw);
    else if (key === "created") comment.created = unquote(raw);
    else if (key === "resolved") comment.resolved = raw.trim() === "true";
    else if (key === "in-reply-to") comment.replyTo = raw.replace(/^@/, "");
  }
  if (i < end && (lines[i] ?? "").trim() === "") i++;
  comment.text = lines.slice(i, end).join("\n");
  return { block: { kind: "comment", comment }, endLine: end };
}

/**
 * A print page section (spec: docs/specs/print.md, "Page sections"):
 * `::: page {#sec-2}` with known `key: value` header lines and NO
 * body - any free-text or indented line is a parse error, and the
 * serializer emits the closing `:::` directly after the last key.
 */
function parsePageDirective(body: DirectiveBody, id: string): DocBlock {
  const page: PageSection = { id };
  for (const [k, raw] of body.entries) {
    switch (k) {
      case "header":
        page.header = unquoteEscape(raw);
        break;
      case "footer":
        page.footer = unquoteEscape(raw);
        break;
      case "numbers":
        page.numbers = unquote(raw);
        break;
      case "size":
        page.size = unquote(raw);
        break;
      case "orientation":
        page.orientation = unquote(raw);
        break;
      default:
        throw new ParseError(
          `Unknown page key: '${k}' (a ::: page block has header keys only, no body)`,
          0,
        );
    }
  }
  return { kind: "page", page };
}

function parseColumn(raw: string): Table["columns"][number] {
  const inner = raw.replace(/^- \{|\}$/g, "");
  const col: Record<string, string> = {};
  for (const part of splitMapEntries(inner)) {
    const idx = part.indexOf(":");
    if (idx < 0) throw new ParseError(`Bad column entry: '${part}'`, 0);
    col[part.slice(0, idx).trim()] = unquote(part.slice(idx + 1).trim());
  }
  const type = (col["type"] ?? "text") as Table["columns"][number]["type"];
  // Select columns (spec: docs/specs/select-columns.md): options is
  // required for select, forbidden otherwise; multi only on select.
  let options: string[] | undefined;
  if (col["options"] !== undefined) {
    if (type !== "select") {
      throw new ParseError(
        `Column '${col["name"] ?? ""}': options requires type: select`,
        0,
      );
    }
    options = col["options"]
      .replace(/^\[|\]$/g, "")
      .split(",")
      .map((s) => unquote(s.trim()))
      .filter((s) => s !== "");
    if (options.length === 0) {
      throw new ParseError(
        `Column '${col["name"] ?? ""}': options list is empty`,
        0,
      );
    }
  }
  if (type === "select" && options === undefined) {
    throw new ParseError(
      `Column '${col["name"] ?? ""}': type: select needs options: [...]`,
      0,
    );
  }
  const multi = col["multi"] === "true";
  if (multi && type !== "select") {
    throw new ParseError(
      `Column '${col["name"] ?? ""}': multi requires type: select`,
      0,
    );
  }
  return {
    name: col["name"] ?? "",
    type,
    ...(col["unit"] !== undefined ? { unit: col["unit"] } : {}),
    ...(col["format"] !== undefined
      ? { format: col["format"] as "percent" | "currency" }
      : {}),
    ...(col["expr"] !== undefined ? { expr: col["expr"] } : {}),
    ...(col["width"] !== undefined
      ? { width: parseInt(col["width"], 10) }
      : {}),
    ...(col["align"] !== undefined
      ? { align: col["align"] as "left" | "right" }
      : {}),
    ...(options !== undefined ? { options } : {}),
    ...(multi ? { multi: true } : {}),
    ...(col["hidden"] === "true" ? { hidden: true } : {}),
  };
}

function splitMapEntries(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  let depth = 0;
  for (const ch of s) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && (ch === "[" || ch === "{")) depth++;
    if (!quoted && (ch === "]" || ch === "}")) depth--;
    if (ch === "," && !quoted && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

function parseRow(raw: string, columns?: Table["columns"]): Cell[] {
  const inner = raw.replace(/^- \[|\]$/g, "");
  const out: Cell[] = [];
  let cur = "";
  let quoted = false;
  for (const ch of inner) {
    if (ch === '"') quoted = !quoted;
    if (ch === "," && !quoted) {
      out.push(cellAt(cur.trim(), columns?.[out.length]));
      cur = "";
    } else cur += ch;
  }
  out.push(cellAt(cur.trim(), columns?.[out.length]));
  return out;
}

/**
 * A TEXT or DATE column's cell always reads as text: a leading-zero
 * number ("01632960123", a CDR caller id) is text, not 1632960123 -
 * only NUMBER (and other non-text) columns coerce bare numerals.
 */
function cellAt(s: string, col?: Table["columns"][number]): Cell {
  if (
    col &&
    (col.type === "text" ||
      col.type === "date" ||
      col.type === "datetime" ||
      col.type === "select")
  )
    return unquote(s);
  return cell(s);
}

function cell(s: string): Cell {
  if (/^-?[0-9]+(\.[0-9]+)?$/.test(s)) return parseFloat(s);
  return unquote(s);
}

function parseChartDirective(
  body: DirectiveBody,
  id: string,
  attrs = "",
): DocBlock {
  const values: Record<string, string> = {};
  for (const [k, v] of body.entries) values[k] = v;
  if (!values["source"] || !values["query"] || !values["type"]) {
    throw new ParseError("Chart directive missing source/query/type", 0);
  }
  const chart: Chart = {
    id,
    source: values["source"].replace(/^@/, ""),
    query: parseQuery(values["query"]),
    type: values["type"] as Chart["type"],
    ...(values["series"] !== undefined ? { series: values["series"] } : {}),
    ...(values["stack"] === "true" ? { stack: true } : {}),
    ...(/^crossfilter\s*[:=]\s*off$/.test(attrs) ||
    values["crossfilter"] === "off"
      ? { crossfilter: false }
      : {}),
    ...(values["caption"] !== undefined
      ? { caption: unquote(values["caption"]) }
      : {}),
  };
  return { kind: "chart", chart };
}

const KANBAN_KEYS = new Set([
  "source",
  "lane",
  "card",
  "order",
  "detail",
  "caption",
]);

/** A `::: kanban {#id}` block (spec: docs/specs/kanban.md): the
 * dataset's rows as cards, one lane per lane-column value. */
function parseKanbanDirective(body: DirectiveBody, id: string): DocBlock {
  const values: Record<string, string> = {};
  for (const [k, v] of body.entries) {
    if (!KANBAN_KEYS.has(k)) {
      throw new ParseError(`Unknown kanban key: '${k}'`, 0);
    }
    values[k] = v;
  }
  if (!values["source"] || !values["lane"] || !values["card"]) {
    throw new ParseError("Kanban directive missing source/lane/card", 0);
  }
  const detail = /^\[(.*)\]$/
    .exec(values["detail"] ?? "")
    ?.slice(1, 2)
    .flatMap((s) => s.split(","))
    .map((s) => s.trim())
    .filter((s) => s !== "");
  const kanban: Kanban = {
    id,
    source: values["source"].replace(/^@/, ""),
    lane: values["lane"],
    card: values["card"],
    ...(values["order"] !== undefined ? { order: values["order"] } : {}),
    ...(detail?.length ? { detail } : {}),
    ...(values["caption"] !== undefined
      ? { caption: unquote(values["caption"]) }
      : {}),
  };
  return { kind: "kanban", kanban };
}

const MOTION_KEYS = new Set([
  "type",
  "source",
  "time",
  "id",
  "x",
  "y",
  "from",
  "to",
  "qty",
  "speed",
  "seed",
  "agents",
  "frames",
  "width",
  "height",
  "display",
  "print",
  "caption",
]);
/** A motion figure (spec: docs/specs/motion-figures.md):
 * `::: motion {#flock}` with type/source/column-mapping/sim/rendition
 * keys. Unknown keys are a parse error, like the image directive. */
function parseMotionDirective(body: DirectiveBody, id: string): DocBlock {
  const values: Record<string, string> = {};
  for (const [k, v] of body.entries) {
    if (!MOTION_KEYS.has(k)) {
      throw new ParseError(`Unknown motion key: '${k}'`, 0);
    }
    values[k] = v;
  }
  if (values["type"] !== "swarm" && values["type"] !== "flow") {
    throw new ParseError("Motion directive needs type: swarm or flow", 0);
  }

  const num = (k: string): number | undefined =>
    values[k] === undefined ? undefined : Number(values[k]);
  const seed = num("seed");
  const agents = num("agents");
  const frames = num("frames");
  const width = num("width");
  const height = num("height");
  const motion: Motion = {
    id,
    type: values["type"] as Motion["type"],
    ...(values["source"] !== undefined
      ? { source: values["source"].replace(/^@/, "") }
      : {}),
    ...(values["time"] !== undefined ? { time: values["time"] } : {}),
    ...(values["id"] !== undefined ? { idCol: values["id"] } : {}),
    ...(values["x"] !== undefined ? { xCol: values["x"] } : {}),
    ...(values["y"] !== undefined ? { yCol: values["y"] } : {}),
    ...(values["from"] !== undefined ? { fromCol: values["from"] } : {}),
    ...(values["to"] !== undefined ? { toCol: values["to"] } : {}),
    ...(values["qty"] !== undefined ? { qtyCol: values["qty"] } : {}),
    ...(values["speed"] !== undefined ? { speedCol: values["speed"] } : {}),
    ...(seed !== undefined ? { seed } : {}),
    ...(agents !== undefined ? { agents } : {}),
    ...(frames !== undefined ? { frames } : {}),
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(values["display"] !== undefined ? { display: values["display"] } : {}),
    ...(values["print"] !== undefined ? { print: values["print"] } : {}),
    ...(values["caption"] !== undefined
      ? { caption: unquote(values["caption"]) }
      : {}),
  };
  return { kind: "motion", motion };
}

function parseImageDirective(body: DirectiveBody, id: string): DocBlock {
  const values: Record<string, string> = {};
  for (const [k, v] of body.entries) {
    if (k !== "src" && k !== "alt" && k !== "caption") {
      throw new ParseError(`Unknown image key: '${k}'`, 0);
    }
    values[k] = v;
  }
  if (!values["src"]) {
    throw new ParseError("Image directive missing src", 0);
  }
  const image: Image = { id, src: values["src"] };
  if (values["alt"] !== undefined) image.alt = unquote(values["alt"]);
  if (values["caption"] !== undefined) {
    image.caption = unquote(values["caption"]);
  }
  return { kind: "image", image };
}

function parseAudioDirective(body: DirectiveBody, id: string): DocBlock {
  const values: Record<string, string> = {};
  for (const [k, v] of body.entries) {
    if (k !== "src" && k !== "alt" && k !== "caption") {
      throw new ParseError(`Unknown audio key: '${k}'`, 0);
    }
    values[k] = v;
  }
  if (!values["src"]) {
    throw new ParseError("Audio directive missing src", 0);
  }
  const audio: Audio = { id, src: values["src"] };
  if (values["alt"] !== undefined) audio.alt = unquote(values["alt"]);
  if (values["caption"] !== undefined) {
    audio.caption = unquote(values["caption"]);
  }
  return { kind: "audio", audio };
}

/** Split a `card:` value on top-level `|` separators - a `|` inside a
 * quoted field does not split. Fields: front, back?, sound? */
function splitCardFields(raw: string): string[] {
  const fields: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i] ?? "";
    if (quoted && ch === "\\" && i + 1 < raw.length) {
      cur += ch + (raw[i + 1] ?? "");
      i++;
      continue;
    }
    if (ch === '"') quoted = !quoted;
    if (ch === "|" && !quoted) {
      fields.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  fields.push(cur.trim());
  return fields;
}

function parseFlashcardsDirective(body: DirectiveBody, id: string): DocBlock {
  const flashcards: Flashcards = { id, cards: [] };
  for (const [k, raw] of body.entries) {
    if (k === "title") {
      flashcards.title = unquoteEscape(raw);
      continue;
    }
    if (k !== "card") {
      throw new ParseError(`Unknown flashcards key: '${k}'`, 0);
    }
    const fields = splitCardFields(raw);
    const front = unquoteEscape(fields[0] ?? "");
    if (!front) {
      throw new ParseError(`Flashcard in '${id}' has an empty front`, 0);
    }
    const card: Flashcards["cards"][number] = { front };
    // Field COUNT decides presence (not emptiness), so both
    // `card: "a"` and `card: "a" | ""` round-trip byte-identically.
    if (fields.length > 1) card.back = unquoteEscape(fields[1] ?? "");
    // Sound is raw: an @audio-id reference or a data URI (no spaces,
    // no quotes), like an audio block's src.
    const sound = fields[2] ?? "";
    if (fields.length > 2 && sound) card.sound = sound;
    flashcards.cards.push(card);
  }
  return { kind: "flashcards", flashcards };
}

function parseQuery(raw: string): Chart["query"] {
  const map = parseInlineMap(raw);
  const query: Chart["query"] = { select: [] };
  if (map["group"]) {
    // Grouped query: output columns derive - group keys, then agg
    // names - so `select` is not written for these (spec:
    // docs/specs/chart-rendering.md, "Grouped queries").
    query.group = map["group"]
      .replace(/^\[|\]$/g, "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s !== "");
    if (map["agg"]) {
      const agg: Record<string, string> = {};
      for (const [k, v] of Object.entries(parseInlineMap(map["agg"]))) {
        agg[k] = v;
      }
      query.agg = agg;
    }
    query.select = [...(query.group ?? []), ...Object.keys(query.agg ?? {})];
  } else {
    query.select = (map["select"] ?? "")
      .replace(/^\[|\]$/g, "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s !== "");
  }
  if (map["sort"]) {
    const s = parseInlineMap(map["sort"]);
    query.sort = {
      by: s["by"] ?? "",
      order: (s["order"] as "asc" | "desc") ?? "asc",
    };
  }
  if (map["filter"]) {
    const raw = map["filter"];
    if (raw.startsWith('"') || raw.startsWith("'")) {
      // A Jexl expression filter: the whole value is one string.
      query.filter = unquoteEscape(raw);
    } else {
      const f = parseInlineMap(raw);
      query.filter = {
        column: f["column"] ?? "",
        op: f["op"] ?? "",
        value: cell(f["value"] ?? ""),
      };
    }
  }
  if (map["limit"] !== undefined) {
    const n = Number(map["limit"]);
    if (!Number.isInteger(n) || n < 0) {
      throw new ParseError(`Bad query limit: '${map["limit"]}'`, 0);
    }
    query.limit = n;
  }
  return query;
}

function parseInlineMap(raw: string): Record<string, string> {
  const inner = raw.replace(/^\{|\}$/g, "");
  const out: Record<string, string> = {};
  for (const part of splitMapEntries(inner)) {
    const idx = part.indexOf(":");
    if (idx < 0) throw new ParseError(`Bad inline map entry: '${part}'`, 0);
    out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

/* --- Simple tables: GitHub pipe tables (spec: docs/specs/
 * simple-tables.md) --- */

const DELIM_CELL_RE = /^:?-+:?$/;

/** Split a pipe row into its cells: outer pipes dropped, `\|` is a
 * literal pipe, each cell trimmed. */
function pipeCells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  for (let k = 0; k < s.length; k++) {
    const ch = s[k] ?? "";
    if (ch === "\\" && s[k + 1] === "|") {
      cur += "|";
      k++;
    } else if (ch === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

/** A table starts at a block start: a `|` row followed by a
 * delimiter row (`| --- | :-: |`) - conservative, like lists. */
function isPipeTableStart(lines: string[], i: number): boolean {
  const head = lines[i] ?? "";
  const delim = lines[i + 1] ?? "";
  if (!head.trim().startsWith("|") || !delim.includes("-")) return false;
  const cells = pipeCells(delim);
  return (
    cells.length === pipeCells(head).length &&
    cells.every((c) => DELIM_CELL_RE.test(c))
  );
}

function parsePipeTable(
  lines: string[],
  start: number,
  id: string,
): { block: DocBlock; end: number } {
  const header = pipeCells(lines[start] ?? "");
  const align = pipeCells(lines[start + 1] ?? "").map((c): TableAlign => {
    const l = c.startsWith(":");
    const r = c.endsWith(":");
    return l && r ? "center" : r ? "right" : l ? "left" : "none";
  });
  const rows: Cell[][] = [];
  let i = start + 2;
  while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
    const cells = pipeCells(lines[i] ?? "");
    // GFM: short rows pad, excess cells are dropped.
    rows.push(header.map((_, c) => cells[c] ?? ""));
    i++;
  }
  const table: Table = {
    id,
    columns: header.map((name) => ({ name, type: "text" })),
    rows,
    simple: { align },
  };
  if (table.simple) {
    table.simple.raw = lines.slice(start, i).join("\n");
    table.simple.sig = pipeSignature(table);
  }
  return { block: { kind: "table", table }, end: i };
}

/** What a pipe table SAYS (names, alignments, cells), not how it is
 * spaced - unchanged content keeps its author's layout. */
function pipeSignature(table: Table): string {
  return JSON.stringify([
    table.columns.map((c) => c.name),
    table.simple?.align ?? [],
    table.rows.map((r) => r.map(String)),
  ]);
}

/**
 * A simple table in the canonical layout - Prettier's: every column
 * padded to its widest cell (at least 3), content placed by its
 * alignment, the delimiter row's dashes filling the width.
 */
function serializePipeTable(table: Table): string {
  const raw = table.simple?.raw;
  if (raw !== undefined && table.simple?.sig === pipeSignature(table)) {
    return raw;
  }
  const align = table.simple?.align ?? [];
  const esc = (v: Cell): string => String(v).replaceAll("|", "\\|");
  const header = table.columns.map((c) => esc(c.name));
  const body = table.rows.map((r) =>
    table.columns.map((_, c) => esc(r[c] ?? "")),
  );
  const widths = header.map((h, c) =>
    Math.max(3, [...h].length, ...body.map((r) => [...(r[c] ?? "")].length)),
  );
  const place = (text: string, c: number): string => {
    const w = widths[c] ?? 3;
    const gap = w - [...text].length;
    const a = align[c] ?? "none";
    if (a === "right") return " ".repeat(gap) + text;
    if (a === "center") {
      const left = Math.floor(gap / 2);
      return " ".repeat(left) + text + " ".repeat(gap - left);
    }
    return text + " ".repeat(gap);
  };
  const row = (cells: string[]): string =>
    `| ${cells.map((t, c) => place(t, c)).join(" | ")} |`;
  const delim = widths.map((w, c) => {
    const a = align[c] ?? "none";
    if (a === "center") return ":" + "-".repeat(w - 2) + ":";
    if (a === "right") return "-".repeat(w - 1) + ":";
    if (a === "left") return ":" + "-".repeat(w - 1);
    return "-".repeat(w);
  });
  return [row(header), `| ${delim.join(" | ")} |`, ...body.map(row)].join("\n");
}

/** A list item (spec: docs/specs/lists.md), after its indent: a
 * bullet (`- `, `* `, `+ `, or a bare marker for an empty item) or a
 * number (`N. `, `N) `). */
const LIST_ITEM_RE = /^(?:([-*+])|(\d{1,9})[.)])(?: (.*))?$/;

/** A table-of-contents marker line: `[[_TOC_]]` or `[TOC]`. */
export const TOC_RE = /^(\[\[_TOC_\]\]|\[TOC\])$/;

/** A footnote definition line: `[^label]: text` (GitHub, Pandoc). */
export const FOOTNOTE_DEF_RE = /^\[\^([^\]\s]+)\]:[ \t]?(.*)$/;

/** Leading spaces (a tab counts as four). */
function indentOf(line: string): number {
  let n = 0;
  for (const ch of line) {
    if (ch === " ") n += 1;
    else if (ch === "\t") n += 4;
    else break;
  }
  return n;
}

/**
 * A list starting at `start` (an unindented item), nested by indent:
 * an item indented deeper than its list's markers starts (or
 * continues) the previous item's sub-list; a continuation line joins
 * the deepest open item whose content column it reaches. A blank
 * line, or an unindented non-item, ends the list; so does an
 * unindented item of the other kind (a new list).
 */
function parseList(
  lines: string[],
  start: number,
): { block: Extract<DocBlock, { kind: "list" }>; end: number } {
  const first = LIST_ITEM_RE.exec(lines[start] ?? "");
  const root: ListBody = { ordered: first?.[2] !== undefined, items: [] };
  if (root.ordered && Number(first?.[2]) !== 1) root.start = Number(first?.[2]);
  // Open lists, outermost first: marker column, and the content
  // column of the list's last item.
  const stack: { body: ListBody; col: number; content: number }[] = [
    { body: root, col: 0, content: 0 },
  ];
  let i = start;
  for (; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line.trim() === "") break;
    const indent = indentOf(line);
    const m = LIST_ITEM_RE.exec(line.trimStart());
    if (m) {
      const ordered = m[2] !== undefined;
      if (indent === 0 && ordered !== root.ordered) break;
      let top = stack[stack.length - 1];
      if (top && indent > top.col && top.body.items.length > 0) {
        // Deeper: the previous item's sub-list.
        const parent = top.body.items[top.body.items.length - 1];
        if (parent) {
          if (!parent.children) {
            parent.children = { ordered, items: [] };
            if (ordered && Number(m[2]) !== 1)
              parent.children.start = Number(m[2]);
          }
          top = { body: parent.children, col: indent, content: 0 };
          stack.push(top);
        }
      } else {
        while (
          stack.length > 1 &&
          indent < (stack[stack.length - 1]?.col ?? 0)
        ) {
          stack.pop();
        }
        top = stack[stack.length - 1];
      }
      if (!top) break;
      top.body.items.push({ text: m[3] ?? "" });
      top.content = indent + (m[1] ?? `${m[2] ?? ""}.`).length + 1;
      continue;
    }
    if (indent === 0) break;
    // A continuation line: the deepest open item it reaches.
    const owner =
      [...stack].reverse().find((f) => indent >= f.content) ?? stack[0];
    const item = owner?.body.items[owner.body.items.length - 1];
    if (!item) break;
    item.text += "\n" + line.trimStart();
  }
  return { block: { kind: "list", ...root }, end: i };
}

function serializeListBody(body: ListBody, pad: string): string[] {
  const first = body.start ?? 1;
  return body.items.flatMap((item, n) => {
    const marker = body.ordered ? `${String(first + n)}.` : "-";
    const [head = "", ...rest] = item.text.split("\n");
    const inner = pad + " ".repeat(marker.length + 1);
    return [
      head === "" ? pad + marker : `${pad}${marker} ${head}`,
      ...rest.map((r) => inner + r),
      ...(item.children ? serializeListBody(item.children, inner) : []),
    ];
  });
}

function serializeList(block: Extract<DocBlock, { kind: "list" }>): string {
  return serializeListBody(block, "").join("\n");
}

function collectProse(lines: string[], start: number): number {
  // The first line is prose whatever it starts with: nothing else
  // claimed it (`#hashtag`, `####### seven`), and stopping on it
  // looped the parser forever.
  let i = start + 1;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (
      line.trim() === "" ||
      DIRECTIVE_RE.test(line) ||
      /^!\[[^\]]*\]\([^)]+\)$/.test(line.trim()) ||
      line.startsWith("#") ||
      FOOTNOTE_DEF_RE.test(line) ||
      TOC_RE.test(line.trim()) ||
      line.trim() === "$$" ||
      /^`{3,}/.test(line.trim())
    ) {
      break;
    }
    i++;
  }
  return i;
}

function findDirectiveEnd(lines: string[], start: number): number {
  for (let i = start; i < lines.length; i++) {
    if ((lines[i] ?? "").trim() === ":::") return i;
  }
  throw new ParseError("Unterminated diagram block", start);
}

function findFenceEnd(lines: string[], start: number): number {
  for (let i = start; i < lines.length; i++) {
    if (/^`{3,}$/.test((lines[i] ?? "").trim())) return i;
  }
  throw new ParseError("Unterminated code block", start);
}

function findMathEnd(lines: string[], start: number): number {
  for (let i = start; i < lines.length; i++) {
    if ((lines[i] ?? "").trim() === "$$") return i;
  }
  throw new ParseError("Unterminated math block", start);
}

function unquote(s: string): string {
  if (s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1);
  return s;
}

/** Unquote a string value keeping escaped double quotes (""). */
function unquoteEscape(s: string): string {
  const q = s.slice(0, 1);
  const inner =
    (q === '"' || q === "'") && s.length > 1 && s.endsWith(q)
      ? s.slice(1, -1)
      : s;
  return inner.replace(/\\"/g, '"');
}

/** Quote a Jexl expression for the source (double quotes, escaped). */
function quoteExpr(s: string): string {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function quoteStyleValue(v: string): string {
  if (/^[0-9.]+(pt|px|em|rem|%)$/.test(v)) return v;
  return `"${v}"`;
}

/** The canonical file form: parse, then serialize. Idempotent for
 *  folio-written files; hand-written oddities (blank-line runs and
 *  the like) normalize down. Throws ParseError on invalid Markdown. */
export function canonicalMarkdown(text: string): string {
  return serializeDoc(parseDoc(text));
}

export function serializeDoc(doc: Doc): string {
  const parts: string[] = [];
  const fmLines: string[] = [];
  if (doc.frontmatter.comment !== undefined) {
    fmLines.push(`# ${doc.frontmatter.comment}`);
  }
  if (doc.frontmatter.theme !== undefined) {
    fmLines.push(`theme: ${doc.frontmatter.theme}`);
  }
  if (doc.frontmatter.style.length > 0) {
    fmLines.push("style:");
    for (const [k, v] of doc.frontmatter.style) {
      fmLines.push(`  ${k}: ${quoteStyleValue(v)}`);
    }
  }
  if (fmLines.length > 0) {
    parts.push(`---\n${fmLines.join("\n")}\n---`);
  }
  for (const block of doc.blocks) parts.push(serializeBlock(block));
  return parts.join("\n\n") + "\n";
}

function serializeBlock(block: DocBlock): string {
  switch (block.kind) {
    case "heading":
      return `${"#".repeat(block.level)} ${block.text}`;
    case "prose":
      return block.text;
    case "list":
      return serializeList(block);
    case "toc":
      return block.marker;
    case "footnotes":
      return block.notes
        .map((n) => `[^${n.label}]: ${n.text.split("\n").join("\n    ")}`)
        .join("\n");
    case "code":
      return (
        "```" +
        (block.lang ?? "") +
        (block.info ? ` ${block.info}` : "") +
        "\n" +
        block.text +
        "\n```"
      );
    case "math":
      return "$$\n" + block.text + "\n$$";
    case "table":
      if (block.table.value) return serializeValue(block.table);
      return block.table.simple
        ? serializePipeTable(block.table)
        : serializeTable(block.table);
    case "chart":
      return serializeChart(block.chart);
    case "kanban":
      return serializeKanban(block.kanban);
    case "motion":
      return serializeMotion(block.motion);
    case "diagram":
      return `::: mermaid {#${block.diagram.id}}${block.diagram.flow !== undefined ? ` flow=@${block.diagram.flow}` : ""}\n${block.diagram.text}\n:::`;
    case "image":
      return serializeImage(block.image);
    case "audio":
      return serializeAudio(block.audio);
    case "flashcards":
      return serializeFlashcards(block.flashcards);
    case "comment":
      return serializeComment(block.comment);
    case "page":
      return serializePage(block.page);
  }
}

function serializePage(p: PageSection): string {
  const lines = [`::: page {#${p.id}}`];
  if (p.header !== undefined)
    lines.push(
      `header: "${p.header.replace(/"/g, '\\"').replace(/\n/g, " ")}"`,
    );
  if (p.footer !== undefined)
    lines.push(
      `footer: "${p.footer.replace(/"/g, '\\"').replace(/\n/g, " ")}"`,
    );
  if (p.numbers !== undefined) lines.push(`numbers: ${p.numbers}`);
  if (p.size !== undefined) lines.push(`size: ${p.size}`);
  if (p.orientation !== undefined) lines.push(`orientation: ${p.orientation}`);
  lines.push(":::");
  return lines.join("\n");
}

function serializeComment(c: Comment): string {
  const lines = [`::: comment {#${c.id}}`];
  if (c.anchor !== undefined) lines.push(`anchor: @${c.anchor}`);
  if (c.quote !== undefined) {
    lines.push(`quote: "${c.quote.replace(/"/g, '\\"').replace(/\n/g, " ")}"`);
  }
  if (c.author !== undefined) lines.push(`author: ${c.author}`);
  if (c.created !== undefined) lines.push(`created: ${c.created}`);
  if (c.resolved) lines.push("resolved: true");
  if (c.replyTo !== undefined) lines.push(`in-reply-to: @${c.replyTo}`);
  if (c.text !== "") {
    // The separator blank is emitted only when the body's first line
    // could be mistaken for a header key or is itself blank - so the
    // canonical form stays tight and still round-trips (the parser
    // skips at most one blank after the header keys).
    const first = c.text.split("\n", 1)[0] ?? "";
    if (first.trim() === "" || COMMENT_KEY_RE.test(first)) lines.push("");
    lines.push(...c.text.split("\n"));
  }
  lines.push(":::");
  return lines.join("\n");
}

function serializeMotion(m: Motion): string {
  const lines = [`::: motion {#${m.id ?? "motion"}}`];
  lines.push(`type: ${m.type}`);
  if (m.source !== undefined) lines.push(`source: @${m.source}`);
  if (m.time !== undefined) lines.push(`time: ${m.time}`);
  if (m.idCol !== undefined) lines.push(`id: ${m.idCol}`);
  if (m.xCol !== undefined) lines.push(`x: ${m.xCol}`);
  if (m.yCol !== undefined) lines.push(`y: ${m.yCol}`);
  if (m.fromCol !== undefined) lines.push(`from: ${m.fromCol}`);
  if (m.toCol !== undefined) lines.push(`to: ${m.toCol}`);
  if (m.qtyCol !== undefined) lines.push(`qty: ${m.qtyCol}`);
  if (m.speedCol !== undefined) lines.push(`speed: ${m.speedCol}`);
  if (m.seed !== undefined) lines.push(`seed: ${String(m.seed)}`);
  if (m.agents !== undefined) lines.push(`agents: ${String(m.agents)}`);
  if (m.frames !== undefined) lines.push(`frames: ${String(m.frames)}`);
  if (m.width !== undefined) lines.push(`width: ${String(m.width)}`);
  if (m.height !== undefined) lines.push(`height: ${String(m.height)}`);
  if (m.display !== undefined) lines.push(`display: ${m.display}`);
  if (m.print !== undefined) lines.push(`print: ${m.print}`);
  if (m.caption !== undefined) lines.push(`caption: "${m.caption}"`);
  lines.push(":::");
  return lines.join("\n");
}

function serializeImage(image: Image): string {
  // A basic image (src + alt only) stays standard Markdown - the same
  // rule as simple pipe tables. The directive form is emitted once the
  // block carries a caption or an anchor id (captionless directives
  // keep their id, so they round-trip too).
  if (image.id === undefined && image.caption === undefined) {
    return `![${image.alt ?? ""}](${image.src})`;
  }
  const lines = [`::: image {#${image.id ?? "image"}}`];
  // src stays raw (unquoted): data URIs and URLs carry no spaces.
  lines.push(`src: ${image.src}`);
  if (image.alt !== undefined) lines.push(`alt: "${image.alt}"`);
  if (image.caption !== undefined) {
    lines.push(`caption: "${image.caption}"`);
  }
  lines.push(":::");
  return lines.join("\n");
}

function serializeAudio(audio: Audio): string {
  const lines = [`::: audio {#${audio.id}}`];
  // src stays raw (unquoted): data URIs and URLs carry no spaces.
  lines.push(`src: ${audio.src}`);
  if (audio.alt !== undefined) lines.push(`alt: "${audio.alt}"`);
  if (audio.caption !== undefined) {
    lines.push(`caption: "${audio.caption}"`);
  }
  lines.push(":::");
  return lines.join("\n");
}

function quoteCardField(s: string): string {
  return `"${s.replace(/"/g, '\\"')}"`;
}

function serializeFlashcards(deck: Flashcards): string {
  const lines = [`::: flashcards {#${deck.id}}`];
  if (deck.title !== undefined) {
    lines.push(`title: "${deck.title.replace(/"/g, '\\"')}"`);
  }
  for (const card of deck.cards) {
    const parts = [quoteCardField(card.front)];
    // Back is emitted iff present in the model, so `card: "a"` and
    // `card: "a" | ""` each round-trip byte-identically.
    if (card.back !== undefined) parts.push(quoteCardField(card.back));
    if (card.sound !== undefined) parts.push(card.sound);
    lines.push(`card: ${parts.join(" | ")}`);
  }
  lines.push(":::");
  return lines.join("\n");
}

function serializeValue(table: Table): string {
  const lines = [`::: value {#${table.id}}`];
  if (table.computed !== undefined) lines.push(`computed: ${table.computed}`);
  lines.push(`value: ${formatCell(table.rows[0]?.[0] ?? "")}`);
  lines.push(":::");
  return lines.join("\n");
}

function serializeTable(table: Table): string {
  const lines = [`::: table {#${table.id}}`];
  if (table.caption !== undefined) {
    lines.push(`caption: "${table.caption}"`);
  }
  if (table.import !== undefined) {
    lines.push(`import: "${table.import}"`);
  }
  if (table.retrieved !== undefined) {
    lines.push(`retrieved: ${table.retrieved}`);
  }
  if (table.cite !== undefined) lines.push(`cite: ${table.cite}`);
  if (table.licence !== undefined) {
    lines.push(`licence: "${table.licence}"`);
  }
  if (table.show !== undefined) lines.push(`show: ${String(table.show)}`);
  if (table.computed !== undefined) lines.push(`computed: ${table.computed}`);
  lines.push("columns:");
  for (const col of table.columns) {
    const entries = [`name: ${col.name}`, `type: ${col.type}`];
    if (col.unit !== undefined) entries.push(`unit: "${col.unit}"`);
    if (col.align !== undefined) entries.push(`align: ${col.align}`);
    if (col.width !== undefined) entries.push(`width: ${col.width}`);
    if (col.expr !== undefined) entries.push(`expr: "${col.expr}"`);
    if (col.format !== undefined) entries.push(`format: ${col.format}`);
    if (col.options !== undefined) {
      entries.push(
        `options: [${col.options.map((o) => (o.includes(",") || o.includes(" ") ? `"${o}"` : o)).join(", ")}]`,
      );
    }
    if (col.multi) entries.push("multi: true");
    if (col.hidden) entries.push("hidden: true");
    lines.push(`  - {${entries.join(", ")}}`);
  }
  lines.push("data:");
  for (const row of table.rows) {
    lines.push(`  - [${row.map(formatCell).join(", ")}]`);
  }
  if (table.totals !== undefined) {
    lines.push("totals:");
    for (const t of table.totals) {
      lines.push(`  - {col: ${t.col}, expr: "${t.expr}"}`);
    }
  }
  lines.push(":::");
  return lines.join("\n");
}

function serializeKanban(k: Kanban): string {
  const lines = [
    `::: kanban {#${k.id ?? `kanban-${k.source}`}}`,
    `source: @${k.source}`,
    `lane: ${k.lane}`,
    `card: ${k.card}`,
  ];
  if (k.order !== undefined) lines.push(`order: ${k.order}`);
  if (k.detail?.length) lines.push(`detail: [${k.detail.join(", ")}]`);
  if (k.caption !== undefined) lines.push(`caption: "${k.caption}"`);
  lines.push(":::");
  return lines.join("\n");
}

function serializeChart(chart: Chart): string {
  const lines = [
    `::: chart {#${chart.id ?? `chart-${chart.source}`}}${chart.crossfilter === false ? " crossfilter: off" : ""}`,
  ];
  lines.push(`source: @${chart.source}`);
  const q: string[] = [];
  if (chart.query.group?.length) {
    q.push(`group: [${chart.query.group.join(", ")}]`);
    if (chart.query.agg) {
      q.push(
        `agg: {${Object.entries(chart.query.agg)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ")}}`,
      );
    }
  } else {
    q.push(`select: [${chart.query.select.join(", ")}]`);
  }
  if (chart.query.filter) {
    const f = chart.query.filter;
    q.push(
      typeof f === "string"
        ? `filter: ${quoteExpr(f)}`
        : `filter: {column: ${f.column}, op: ${f.op}, value: ${f.value}}`,
    );
  }
  if (chart.query.sort) {
    q.push(
      `sort: {by: ${chart.query.sort.by}, order: ${chart.query.sort.order}}`,
    );
  }
  if (chart.query.limit !== undefined)
    q.push(`limit: ${String(chart.query.limit)}`);
  lines.push(`query: {${q.join(", ")}}`);
  lines.push(`type: ${chart.type}`);
  if (chart.series !== undefined) lines.push(`series: ${chart.series}`);
  if (chart.stack) lines.push("stack: true");
  if (chart.caption !== undefined) lines.push(`caption: "${chart.caption}"`);
  lines.push(":::");
  return lines.join("\n");
}

function formatCell(c: Cell): string {
  if (typeof c === "number") return String(c);
  if (/^[A-Za-z0-9£$%-]+$/.test(c)) return c;
  // ISO dates/datetimes (date and datetime columns) stay bare.
  if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(c)) return c;
  return `"${c}"`;
}
