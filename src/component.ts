/**
 * <folio-doc>: the embeddable document component (ADR-0006).
 * One contenteditable surface for the whole document (seamless
 * WYSIWYG); the model is synced from the DOM, never the reverse
 * during typing. Full re-render happens only on structural ops.
 * Row/column operations live in a context menu, not on the page.
 */
import type { Comment, Footnote } from "./engine/doc.js";
import { headingSlug } from "./engine/outline.js";
import {
  isFigureBlock,
  parseDoc,
  serializeDoc,
  type Doc,
  type DocBlock,
  type ListBody,
} from "@folio/engine/doc";
import { outlineOf, type OutlineEntry } from "@folio/engine/outline";
import {
  recalcTable,
  recalcTotals,
  type RecalcMemo,
  type TablePool,
} from "@folio/engine/recalc";
import type {
  Audio,
  Cell,
  Chart,
  Column,
  Flashcard,
  Flashcards,
  Image,
  Kanban,
  Motion,
  Table,
} from "@folio/engine/index.js";
import { cardHash, dueCount, grade as srsGrade, type SrsGrade } from "./srs.js";
import { expectedFor, isValidCellValue } from "@folio/engine/cellvalidate";
import {
  executeQuery,
  filterIndexes,
  sortIndexes,
  sortedRows,
} from "@folio/engine/query";
import type { StrudelRepl } from "@strudel/web";
import {
  STRUDEL_SIZE,
  installStrudel,
  loadStrudel,
  strudelIfLoaded,
  strudelInstalled,
} from "./audio/strudel-addon.js";
import { CODE_LANGUAGES, paintCode, tokenizeCode } from "./render/code.js";
import {
  computeOutputs,
  datasetRows,
  formatComputeInfo,
  inputName,
  parseComputeInfo,
  type ComputeBinding,
  type ComputeExport,
  type ComputeInputs,
  type ComputeResult,
} from "./compute/evaluate.js";
import { DRUM_KIT, drumKitUrls } from "./audio/drum-kit.js";
import { onlineSampleSources } from "./audio/online-samples.js";
import { notesFromAbc, playNotes, type Playback } from "./audio/tone-synth.js";
import {
  pageWidthScale,
  presetTheme,
  themeFromDoc,
  themeCss,
  type Mode,
  type PageSize,
} from "./render/theme.js";
import { furnitureFor } from "./render/page-furniture.js";
import { registerFonts } from "./render/fonts.js";
import { formatComputed } from "./render/number.js";
import { meshToSvg, VIEWS, type MeshPolygon } from "./render/mesh-svg.js";
import { meshToStl } from "./render/stl.js";
import { sanitizeSvg } from "./render/svg-sanitize.js";
import { bindVegaData, vegaDataRefs } from "./render/vega-data.js";
import {
  mixHex,
  renderAreaChart,
  renderBarChart,
  renderGanttChart,
  renderHeatmap,
  renderLineChart,
  renderPieChart,
  renderScatterChart,
  renderSeriesChart,
  type ChartStyle,
  type Readout,
} from "./render/chart.js";
import { chartSeries } from "@folio/engine/series";
import {
  filmstripSvg,
  flowmapSvg,
  frameSvg,
  motionData,
  playerSvg,
  renditionsOf,
  trailsSvg,
  type Rendition,
} from "./render/motion.js";
import {
  mermaidViewBox,
  nodeCentersFromMermaidSvg,
} from "./render/mermaid-layout.js";
import {
  inlineMarkdownToHtml,
  htmlToInlineMarkdown,
  type InlineOptions,
} from "./render/inline.js";
import { parseBibtex, type Bibliography } from "./engine/bibtex.js";
import { kanbanLanes } from "./engine/kanban.js";
import {
  formatSvg,
  growBox,
  moveShape,
  num,
  resizeShape,
  shapeBox,
  snap,
  SVG_EDITABLE,
  SVG_GRID,
  viewBoxOf,
  type Box,
} from "./render/svg-edit.js";
import {
  appShapes,
  APP_TOKENS,
  APP_TOOLS,
  appBoxEl,
  boxesHit,
  commitMarkup,
  copyMarkup,
  duplicateEl,
  fitView,
  flipEls,
  growViewBox,
  groupEls,
  insertShape,
  intersectShapes,
  isNodeEditable,
  makeLinearGradient,
  makeMarker,
  marqueeBox,
  moveEls,
  panBy,
  pasteShapes,
  pathDataOf,
  rotateEls,
  setPaint,
  shapeToPath,
  subtractShapes,
  ungroupEl,
  uniqueId,
  writePathD,
  zoomAt,
  zDown,
  zToBack,
  zToFront,
  zUp,
  type AppTool,
  type AppView,
  SHAPE_TO_PATH,
} from "./render/svg-app.js";
import {
  moveNode,
  setHandle,
  simplifyPoints,
  splitSegment,
  type PathData,
  type Pt,
} from "./render/svg-path.js";
import {
  addEdge,
  edgeOf,
  flowNodes,
  nextNodeId,
  nodeOf,
  parseFlow,
  removeEdge,
  removeNode,
  serializeFlow,
  setDirection,
  setNode,
  type FlowDoc,
} from "./render/diagram-edit.js";
import {
  DIAGRAM_TYPES,
  diagramType,
  diagramTypeOf,
  retypeDiagram,
  type DiagramTypeId,
} from "./render/diagram-types.js";
import {
  addRow as addDiagramRow,
  diagramRows,
  removeRow as removeDiagramRow,
  rowSpec,
  setRowField,
  type RowSpec,
} from "./render/diagram-rows.js";
import { dayNumber, isoOf, toIso } from "./engine/dates.js";
import { encodeCanvasImage, shrinkImageFile } from "./image-shrink.js";
import {
  WORD_RE,
  addCustomWord,
  isMisspelled,
  spellNow,
  spellReady,
  suggestions,
  type SpellChecker,
} from "./spell/check.js";
import {
  grammarEnabled,
  lintText,
  setGrammarEnabled,
  type GrammarHit,
} from "./spell/grammar.js";
import {
  citedKeys,
  formatBibliography,
  formatCitation,
  parseCitation,
  runsText,
  type Cluster,
  type Formatted,
  type Run,
} from "./engine/citations.js";

type CodeBlock = Extract<DocBlock, { kind: "code" }>;

/**
 * A diagram error, as the reader sees it. A failed module load reads as
 * an engine fault but is a stale file: the dev server (or an updated
 * desktop build) had already replaced the chunks the webview asks for,
 * so the cure is to reload, and the message names it
 * (spec: docs/specs/diagrams-mermaid.md).
 */
function diagramErrorText(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const stale =
    /module script failed|dynamically imported module|star export entries/i.test(
      msg,
    );
  return stale ? `${msg} - reload the window to finish the update` : msg;
}

/** A strudel block's playing highlight (spec: strudel-blocks.md). */
interface StrudelPlaying {
  figure: HTMLElement;
  code: HTMLElement;
  /** The source the atom spans were painted for. */
  source: string;
  /** Atom spans by "start:end" source range. */
  marks: Map<string, HTMLElement>;
  lit: Set<HTMLElement>;
  raf: number | null;
}

/**
 * WebKitGTK (the Linux desktop webview) reports an AudioContext
 * destination's maxChannelCount as 0 and rejects EVERY channelCount
 * assignment against that limit. Strudel sizes its output with
 * destination.channelCount = maxChannelCount, which then throws on
 * every note - a running clock, no sound. Patch the PROTOTYPE, not
 * the instance: WebKit may collect the destination's JS wrapper and
 * hand out a fresh one, dropping instance properties (a long tune
 * lost the fix mid-play). Both overrides only act where the engine
 * itself reports 0: maxChannelCount then reports the channel count
 * the destination actually has, and a refused assignment keeps it.
 */
let zeroChannelPatched = false;
function patchZeroChannelDestinations(): void {
  if (zeroChannelPatched) return;
  zeroChannelPatched = true;
  const proto = AudioDestinationNode.prototype;
  const max = Object.getOwnPropertyDescriptor(proto, "maxChannelCount");
  const cc =
    Object.getOwnPropertyDescriptor(proto, "channelCount") ??
    Object.getOwnPropertyDescriptor(AudioNode.prototype, "channelCount");
  const readMax = max?.get;
  const readCount = cc?.get;
  const writeCount = cc?.set;
  if (!readMax || !readCount || !writeCount) return;
  Object.defineProperty(proto, "maxChannelCount", {
    configurable: true,
    enumerable: true,
    get(this: AudioDestinationNode): number {
      const n = readMax.call(this) as number;
      return n >= 1 ? n : Math.max(readCount.call(this) as number, 2);
    },
  });
  Object.defineProperty(proto, "channelCount", {
    configurable: true,
    enumerable: true,
    get(this: AudioDestinationNode): number {
      return readCount.call(this) as number;
    },
    set(this: AudioDestinationNode, v: number) {
      try {
        writeCount.call(this, v);
      } catch (e) {
        // Only the zero-limit quirk is absorbed; real errors stand.
        if ((readMax.call(this) as number) >= 1) throw e;
      }
    },
  });
}

const PLAY_LABEL = "▶ Play";
const PLAYING_LABEL = "▶ Playing…";
const UPDATE_LABEL = "▶ Update";

/**
 * A structural deep clone for undo snapshots: objects and arrays
 * are rebuilt node by node, but STRINGS are shared (immutable in
 * JS) - a document full of audio data URIs snapshots for the cost
 * of its block structure, never its media bytes.
 */
function cloneBlocks(blocks: DocBlock[]): DocBlock[] {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v !== null && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>)) {
        out[k] = walk((v as Record<string, unknown>)[k]);
      }
      return out;
    }
    return v;
  };
  return blocks.map((b) => walk(b) as DocBlock);
}

/** A plain number as people type it in a table (1,234.50, -3, .5). */
const NUMERIC_RE = /^-?(?:\d{1,3}(?:,\d{3})+|\d*)(?:\.\d+)?$/;

/**
 * Embedded files (images, audio) over this are refused: a folio
 * document is one file (docs/specs/images.md), so an 8 MB ceiling
 * keeps it sane. The host's file pickers use the same limit.
 */
export const MAX_EMBED_BYTES = 8 * 1024 * 1024;

/** The image file on a clipboard, if any (screenshot, copied picture). */
function imageFileFromClipboard(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind === "file" && item.type.startsWith("image/")) {
      const f = item.getAsFile();
      if (f) return f;
    }
  }
  for (const f of Array.from(data.files ?? [])) {
    if (f.type.startsWith("image/")) return f;
  }
  return null;
}

/**
 * Tab, however the engine names it: WebKitGTK reports Shift+Tab (GTK's
 * ISO_Left_Tab) as key "Unidentified" - only `code` says "Tab" - so a
 * key-only check made Shift+Tab dead in the desktop app.
 */
function isTabKey(ev: KeyboardEvent): boolean {
  return ev.key === "Tab" || ev.code === "Tab";
}

/** A list body as nested <ul>/<ol> (spec: docs/specs/lists.md). */
function renderListBody(body: ListBody, opts: InlineOptions = {}): HTMLElement {
  const el = document.createElement(body.ordered ? "ol" : "ul");
  if (body.ordered && body.start !== undefined) {
    (el as HTMLOListElement).start = body.start;
  }
  for (const item of body.items.length > 0 ? body.items : [{ text: "" }]) {
    const li = document.createElement("li");
    li.innerHTML = inlineMarkdownToHtml(item.text, opts);
    if (item.children) li.appendChild(renderListBody(item.children, opts));
    el.appendChild(li);
  }
  return el;
}

/**
 * Read a <ul>/<ol> back into the model: each <li>'s own text (its
 * nested lists excluded) and its sub-list. A list placed DIRECTLY in
 * a list (some engines' native indent) belongs to the item before it.
 */
function readListBody(el: Element): ListBody {
  const body: ListBody = { ordered: el.tagName === "OL", items: [] };
  const start = (el as HTMLOListElement).start;
  if (body.ordered && start !== 1) body.start = start;
  for (const child of Array.from(el.children)) {
    if (child.tagName === "LI") {
      const own = child.cloneNode(true) as Element;
      for (const sub of Array.from(own.children)) {
        if (sub.tagName === "UL" || sub.tagName === "OL") sub.remove();
      }
      const sub = Array.from(child.children).find(
        (c) => c.tagName === "UL" || c.tagName === "OL",
      );
      body.items.push({
        text: htmlToInlineMarkdown(own.innerHTML).replace(/\n+$/, ""),
        ...(sub ? { children: readListBody(sub) } : {}),
      });
    } else if (child.tagName === "UL" || child.tagName === "OL") {
      const prev = body.items[body.items.length - 1];
      if (prev) prev.children = readListBody(child);
    }
  }
  return body;
}

/** Turn a <ul> into an <ol> (or back), keeping its items. */
function swapListTag(list: HTMLElement, tag: "UL" | "OL"): HTMLElement {
  const next = document.createElement(tag.toLowerCase());
  next.append(...Array.from(list.childNodes));
  list.replaceWith(next);
  return next;
}

/** Every item's text, depth first (a list unlisted into paragraphs). */
function flattenList(body: ListBody): string[] {
  return body.items.flatMap((i) => [
    i.text,
    ...(i.children ? flattenList(i.children) : []),
  ]);
}

/**
 * Code languages whose block is DRAWN (spec: docs/specs/
 * drawn-blocks.md): the figure is the picture, the code shows on
 * click. Value: the picture's accessible name.
 */
/* The audio player's icons (docs/mockups/audio-player/): plain
 * aria-hidden svg so they never enter figure svg[role] locators. */
const AP_ICON_PLAY =
  '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M5 3.2v9.6L13 8z" fill="currentColor"/></svg>';
const AP_ICON_PAUSE =
  '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><rect x="4" y="3" width="3.2" height="10" rx="1" fill="currentColor"/><rect x="8.8" y="3" width="3.2" height="10" rx="1" fill="currentColor"/></svg>';
const AP_ICON_VOLUME =
  '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M2.5 6v4h2.4L8 12.6V3.4L4.9 6H2.5z" fill="currentColor"/><path d="M10.3 5.6a3.4 3.4 0 010 4.8M12 3.8a5.8 5.8 0 010 8.4" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>';
const AP_ICON_DOWNLOAD =
  '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M8 2.5v7M5.2 6.8L8 9.6l2.8-2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.8 10.8v1.7a1 1 0 001 1h8.4a1 1 0 001-1v-1.7" stroke-linecap="round"/></svg>';

const DRAWN_LANGS: Record<string, string> = {
  jscad: "3D model",
  dot: "Graphviz diagram",
  graphviz: "Graphviz diagram",
  "vega-lite": "Vega-Lite chart",
  svg: "SVG drawing",
  abc: "Sheet music",
  // A compute block is drawn ONLY when its fence info binds data
  // (ADR-0030): plain ```python is inert code, exactly as on
  // GitHub, and never enters this list by tag alone.
  python: "Computed table",
  bibtex: "References",
  biblatex: "References",
};

/** A table figure's rendered cells by "row:col", found once (a windowed
 * table shows only some rows: one query per cell was thousands of
 * misses). */
function cellsOf(fig: Element | null | undefined): Map<string, Element> {
  return new Map(
    Array.from(
      fig?.querySelectorAll<HTMLElement>(
        "td[data-row-index][data-col-index]",
      ) ?? [],
    ).map((td) => [
      `${td.dataset.rowIndex ?? ""}:${td.dataset.colIndex ?? ""}`,
      td,
    ]),
  );
}

/** "Personal use only" - on a table or chart whose data's terms do not
 * allow sharing (docs/specs/data-import.md). */
function personalMark(after: boolean): HTMLElement {
  const mark = document.createElement("span");
  mark.className = "folio-personal";
  mark.textContent = `${after ? " · " : ""}Personal use only - not for sharing`;
  mark.title =
    "Imported under terms that do not allow sharing this data, or figures derived from it";
  return mark;
}

/** A readout's x label: an ISO date reads as a date ("31 Oct 2001"). */
function readoutLabel(raw: string): string {
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(raw);
  if (!m) return raw;
  const month = `${months[Number(m[2]) - 1] ?? ""} ${m[1] ?? ""}`;
  return m[3] ? `${String(Number(m[3]))} ${month}` : month;
}

/**
 * A readout value: in its column's format (money, %), with its unit -
 * £ $ € before, % and words after - and otherwise at most two decimal
 * places (four significant figures below one), grouped.
 */
function readoutValue(
  v: number,
  format: "percent" | "currency" | undefined,
  unit: string | undefined,
): string {
  if (format === "percent") return formatComputed(v, format);
  const text =
    format === "currency" || Math.abs(v) >= 1 || v === 0
      ? v.toLocaleString("en-GB", {
          minimumFractionDigits: format === "currency" ? 2 : 0,
          maximumFractionDigits: 2,
        })
      : Number(v.toPrecision(4)).toString();
  const u = (unit ?? "").trim();
  if (!u) return text;
  // A currency symbol goes first, its scale after: "£500k", "-£1.2m".
  const cur = /^([£$€¥])(.*)$/.exec(u);
  if (cur) {
    const abs = v < 0 ? text.slice(1) : text;
    return `${v < 0 ? "-" : ""}${cur[1] ?? ""}${abs}${cur[2] ?? ""}`;
  }
  if (u === "%") return `${text}%`;
  return `${text} ${u}`;
}

/** A bibliography block (docs/specs/citations.md). */
/** Edits to a table (context menu, palette): shape, clipboard,
 * cell contents, sorting, visibility (spec:
 * docs/specs/table-context-menu.md). */
export type TableAction =
  | "row-above"
  | "row-below"
  | "column-left"
  | "column-right"
  | "delete-row"
  | "delete-column"
  | "clear-cell"
  | "sort-asc"
  | "sort-desc"
  | "hide-column"
  | "cut-cell"
  | "copy-cell"
  | "paste-cell"
  | "open-dataset";

function isBibLang(lang: string | undefined): boolean {
  return lang === "bibtex" || lang === "biblatex";
}

/** The bibliography's starting entry: a real one, to show the shape. */
const BIBTEX_STARTER = `% An example entry. Paste your own BibTeX here - it replaces this.
@article{knuth1984,
  author  = {Knuth, Donald E.},
  title   = {Literate Programming},
  journal = {The Computer Journal},
  volume  = {27},
  number  = {2},
  pages   = {97--111},
  year    = {1984},
  doi     = {10.1093/comjnl/27.2.97}
}`;

function isDrawnLang(lang: string | undefined): boolean {
  // Compute is drawn by BINDING, not by tag (ADR-0030): a plain
  // ```python fence is inert code like GitHub's.
  if (lang === "python") return false;
  return lang !== undefined && lang in DRAWN_LANGS;
}

/** What a drawn block shows (spec: docs/specs/drawn-blocks.md,
 * "Show"): its fence info's `show=code` or `show=both`; else the
 * drawing alone, the code on click. */
type DrawnShow = "drawing" | "code" | "both";
function drawnShow(info: string | undefined): DrawnShow {
  const v = /(?:^|\s)show=(\w+)/.exec(info ?? "")?.[1];
  return v === "code" || v === "both" ? v : "drawing";
}

const ABC_STARTER = `X:1
T:A small tune
M:4/4
L:1/8
Q:1/4=110
K:G
GABc d2 B2 | c2 A2 B4 | ABcd e2 c2 | B2 G2 G4 |]`;

const SVG_STARTER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" width="240">
  <rect x="16" y="24" width="88" height="72" rx="8"
        fill="none" stroke="currentColor" stroke-width="2"/>
  <circle cx="60" cy="60" r="24" fill="var(--folio-accent)"/>
  <text x="120" y="66" font-size="18" fill="currentColor">Hello</text>
</svg>`;

const VEGA_STARTER = `{
  "data": { "values": [
    { "item": "A", "value": 28 },
    { "item": "B", "value": 55 },
    { "item": "C", "value": 43 }
  ] },
  "mark": "bar",
  "encoding": {
    "x": { "field": "item", "type": "nominal" },
    "y": { "field": "value", "type": "quantitative" }
  }
}`;

const GRAPHVIZ_STARTER = `digraph {
  rankdir=LR
  draft -> review -> publish
  review -> draft [label="changes"]
}`;

/** A JSCAD script that runs longer than this is stopped (ADR-0020). */
const JSCAD_TIMEOUT_MS = 5000;

const JSCAD_STARTER = `const { cuboid, cylinder } = require('@jscad/modeling').primitives
const { subtract } = require('@jscad/modeling').booleans

const main = () => subtract(
  cuboid({ size: [40, 30, 10] }),
  cylinder({ radius: 8, height: 12, segments: 48 })
)

module.exports = { main }`;

/**
 * The caret's position as a count of characters from the start of
 * `root` (a <br> counts as one, a newline): survives rebuilding the
 * text as a single node.
 */
function textOffsetIn(root: Node, node: Node, offset: number): number {
  let count = 0;
  const target =
    node.nodeType === Node.TEXT_NODE ? node : (node.childNodes[offset] ?? null);
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n === target) {
      return n.nodeType === Node.TEXT_NODE ? count + offset : count;
    }
    if (n.nodeType === Node.TEXT_NODE) count += (n.textContent ?? "").length;
    else if ((n as Element).tagName === "BR") count += 1;
  }
  return count;
}

/** The element that scrolls `el` (the page, or a scrolling host). */
function scrollContainerOf(el: Element): Element {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === "auto" || oy === "scroll") && n.scrollHeight > n.clientHeight) {
      return n;
    }
  }
  return document.scrollingElement ?? document.documentElement;
}

function escapeHtml(s: string): string {
  return s.replace(
    /[<>&"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c] ?? c,
  );
}

/** A 16x16 stroke icon, the toolbar's icon language (index.html
 * menus): `inner` is the svg's content - paths, rects, circles. */
/** A unique id for a bar's datalist (documents can hold many bars). */
let barIdSeq = 0;
function barId(el: Element): string {
  const set = el as Element & { __barId?: string };
  set.__barId ??= `folio-bar-${(barIdSeq += 1)}`;
  return set.__barId;
}

function iconSvg(inner: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = inner;
  return svg;
}

/** caretPositionFromPoint throws on non-finite coordinates (synthetic
 * events); swallow that and report "no caret". */
function safeCaretPosition(
  fn: (x: number, y: number) => { offsetNode: Node; offset: number } | null,
  doc: Document,
  x: number,
  y: number,
): { offsetNode: Node; offset: number } | null {
  try {
    return fn.call(doc, x, y);
  } catch {
    return null;
  }
}

/** One row of a right-click menu: a label, its icon, the key that does
 * the same thing, and why it cannot run (a disabled row's title says
 * so, so a greyed item is never a mystery). */
interface MenuItem {
  label: string;
  icon: string;
  kbd?: string | undefined;
  disabled?: string | undefined;
  run: () => void;
}

/** Icons for the table context menu (spec:
 * docs/specs/table-context-menu.md), 16x16 stroke. */
const MENU_ICONS = {
  cut: '<circle cx="4" cy="4.5" r="1.8"/><circle cx="4" cy="11.5" r="1.8"/><path d="M5.6 5.8L13.5 13M5.6 10.2L13.5 3" stroke-linecap="round"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3.5h-7a1 1 0 0 0-1 1v7" stroke-linecap="round"/>',
  paste:
    '<rect x="3.5" y="4" width="9" height="10" rx="1.5"/><path d="M6 4V2.8a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8V4M5.8 8h4.4M5.8 11h4.4" stroke-linecap="round"/>',
  "select-all":
    '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" stroke-dasharray="2 1.6"/><path d="M5.5 5.5h5v5h-5z" stroke-linecap="round"/>',
  comment:
    '<path d="M2.5 3.5h11v7h-6.2L4 13v-2.5H2.5z" stroke-linejoin="round"/>',
  "row-above":
    '<rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M1.5 7h13"/><path d="M8 5.6V9.4M6.4 7.2L8 5.6l1.6 1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  "row-below":
    '<rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M1.5 7h13"/><path d="M8 10.4V6.6M6.4 8.8L8 10.4l1.6-1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  "column-left":
    '<rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M7 3v10"/><path d="M5.6 8h3.8M7.2 6.4L5.6 8l1.6 1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  "column-right":
    '<rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M7 3v10"/><path d="M10.4 8H6.6M8.8 6.4L10.4 8 8.8 9.6" stroke-linecap="round" stroke-linejoin="round"/>',
  "delete-row":
    '<rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M1.5 7h13"/><path d="M9.6 9.4l2.8 2.8M12.4 9.4l-2.8 2.8" stroke-linecap="round"/>',
  "delete-column":
    '<rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M7 3v10"/><path d="M9.6 6.2l2.8 2.8M12.4 6.2l-2.8 2.8" stroke-linecap="round"/>',
  "clear-cell":
    '<path d="M9.8 12.5H14" stroke-linecap="round"/><path d="M10 12.5L4.6 7.1a1.4 1.4 0 0 1 2-2l5.4 5.4-4 2z" stroke-linejoin="round"/>',
  "sort-asc":
    '<path d="M4 13V3M4 3L2.2 5M4 3l1.8 2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 5.5h5M7.5 8.5h5M7.5 11.5h5" stroke-linecap="round"/>',
  "sort-desc":
    '<path d="M4 3v10M4 13l-1.8-2M4 13l1.8-2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 5.5h5M7.5 8.5h5M7.5 11.5h5" stroke-linecap="round"/>',
  "hide-column":
    '<path d="M2.2 8S4.6 4.2 8 4.2c.9 0 1.8.25 2.5.65M13.8 8s-2.4 3.8-5.8 3.8c-.9 0-1.8-.25-2.5-.65" stroke-linecap="round"/><path d="M3.2 12.8L12.8 3.2" stroke-linecap="round"/><circle cx="8" cy="8" r="1.7"/>',
  "open-dataset":
    '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M1.5 6.5h13M6.5 6.5v7M10.5 6.5v7" stroke-linecap="round"/>',
} as const;

/** The drawing app's context menu icons (spec: docs/specs/svg-app.md,
 * "The menu"), the document menu's language: 16x16, stroke. Order,
 * group and transform reuse the app's own tool icons so the menu, the
 * head row and the bar all draw a thing the same way. */
const APP_MENU_ICONS = {
  delete:
    '<path d="M3.5 4.5h9M6 4.5V3h4v1.5M4.8 4.5l.6 8.2a1 1 0 0 0 1 .8h3.2a1 1 0 0 0 1-.8l.6-8.2" stroke-linecap="round" stroke-linejoin="round"/>',
  duplicate:
    '<rect x="2.5" y="2.5" width="8" height="8" rx="1.2"/><rect x="5.5" y="5.5" width="8" height="8" rx="1.2"/>',
  group:
    '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" stroke-dasharray="2.4 1.8"/><rect x="5" y="5" width="4" height="4" rx=".8"/><rect x="9.5" y="9.5" width="2.5" height="2.5" rx=".6"/>',
  ungroup:
    '<rect x="2.5" y="2.5" width="5" height="5" rx="1"/><rect x="8.5" y="8.5" width="5" height="5" rx="1"/><path d="M8.5 5.5L12 2M12 2h-2.4M12 2v2.4M7.5 10.5L4 14M4 14h2.4M4 14v-2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  "to-front": '<path d="M8 2v8M5 5l3-3 3 3"/><path d="M4 13.5h8"/>',
  forward: '<path d="M8 3v9M5 6l3-3 3 3"/>',
  backward: '<path d="M8 13V4M5 10l3 3 3-3"/>',
  "to-back": '<path d="M8 14V6M5 11l3 3 3-3"/><path d="M4 2.5h8"/>',
  "rotate-left":
    '<path d="M3 8a5 5 0 1 1 1.8 3.9" stroke-linecap="round"/><path d="M3 3.5V8h4.5" stroke-linecap="round" stroke-linejoin="round"/>',
  "rotate-right":
    '<path d="M13 8a5 5 0 1 0-1.8 3.9" stroke-linecap="round"/><path d="M13 3.5V8H8.5" stroke-linecap="round" stroke-linejoin="round"/>',
  "flip-x":
    '<path d="M8 1.5v13" stroke-dasharray="2 2"/><path d="M5.5 4L2 8l3.5 4z"/><path d="M10.5 4L14 8l-3.5 4z" fill="none"/>',
  "flip-y":
    '<path d="M1.5 8h13" stroke-dasharray="2 2"/><path d="M4 5.5L8 2l4 3.5z"/><path d="M4 10.5L8 14l4-3.5z" fill="none"/>',
  fit: '<path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" stroke-linecap="round"/>',
  "zoom-100":
    '<circle cx="7" cy="7" r="4.3"/><path d="M10.4 10.4L14 14" stroke-linecap="round"/>',
} as const;

/** Icons for the chart bar's segmented type picker (spec:
 * docs/specs/figure-inspectors.md), 16x16. */
const CHART_TYPE_ICONS = {
  bar: '<path d="M2.5 13.5h11" stroke-linecap="round"/><path d="M4.5 13V8M8 13V4M11.5 13V6.5" stroke-linecap="round"/>',
  line: '<path d="M2.5 12.5L6 8l3 2.5L13.5 4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="13.5" cy="4" r="1.1" fill="currentColor" stroke="none"/>',
  area: '<path d="M2.5 12.5L6 8l3 2.5L13.5 4v9.5h-11z" fill="currentColor" fill-opacity="0.3" stroke-linejoin="round"/><path d="M2.5 12.5L6 8l3 2.5L13.5 4" stroke-linecap="round" stroke-linejoin="round"/>',
  pie: '<circle cx="8" cy="8" r="5.5"/><path d="M8 8V2.5M8 8l4.8 2.6" stroke-linecap="round"/>',
  donut: '<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2.2"/>',
  scatter:
    '<circle cx="4" cy="11.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="7" cy="6.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="10" cy="9.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="12.8" cy="4" r="1.3" fill="currentColor" stroke="none"/>',
  gantt:
    '<path d="M1.5 14h13" stroke-linecap="round"/><rect x="3.5" y="2.5" width="6" height="3" rx="1" fill="currentColor" stroke="none"/><rect x="6.5" y="7" width="6.5" height="3" rx="1" fill="currentColor" fill-opacity="0.55" stroke="none"/><path d="M4.5 12.2l1.3 1.3-1.3 1.3-1.3-1.3z" fill="currentColor" stroke="none"/>',
  heatmap:
    '<rect x="1.5" y="1.5" width="4" height="4" rx="0.6" fill="currentColor" fill-opacity="0.2" stroke="none"/><rect x="6" y="1.5" width="4" height="4" rx="0.6" fill="currentColor" fill-opacity="0.45" stroke="none"/><rect x="10.5" y="1.5" width="4" height="4" rx="0.6" fill="currentColor" fill-opacity="0.7" stroke="none"/><rect x="1.5" y="6" width="4" height="4" rx="0.6" fill="currentColor" fill-opacity="0.35" stroke="none"/><rect x="6" y="6" width="4" height="4" rx="0.6" fill="currentColor" fill-opacity="0.6" stroke="none"/><rect x="10.5" y="6" width="4" height="4" rx="0.6" fill="currentColor" fill-opacity="0.85" stroke="none"/><rect x="1.5" y="10.5" width="4" height="4" rx="0.6" fill="currentColor" fill-opacity="0.5" stroke="none"/><rect x="6" y="10.5" width="4" height="4" rx="0.6" fill="currentColor" fill-opacity="0.75" stroke="none"/><rect x="10.5" y="10.5" width="4" height="4" rx="0.6" fill="currentColor" stroke="none"/>',
} as const;

/** A figure-bar control with a visible label (its accessible name). */
function labelled(text: string, control: HTMLElement): HTMLElement {
  const label = document.createElement("label");
  label.className = "insp-field";
  const span = document.createElement("span");
  span.className = "insp-label";
  span.textContent = text;
  label.append(span, control);
  return label;
}

/** Blocks whose text is inline Markdown: formats and links apply. */
const INLINE_BLOCKS = new Set(["P", "UL", "OL"]);

/** The hard cap on a compute block's `budget=` (seconds x 1000): a
 * sim may run longer than the 10 s default, never unbounded. */
const COMPUTE_BUDGET_MAX_MS = 120_000;
/** Undo grouping: same-label changes within this window are one step. */
const COALESCE_MS = 600;
/** Two changes this close are one user action, whatever their labels. */
const ACTION_MS = 100;
/** The undo stack's ceiling. */
const HISTORY_MAX = 100;

/** The smallest a table's type shrinks to fit its page. */
const TABLE_FIT_MIN = 0.75;

/**
 * Fit a table to its page (spec: docs/specs/table-layout.md): a table
 * wider than the column shrinks its type (and, in em, its padding)
 * until it fits - down to 75%; past that it scrolls sideways. Wide
 * tables with tracked caps or eight columns overflowed in most themes,
 * and a printout clipped them. Re-fits whenever the page or the table
 * changes size.
 */
function fitTable(scroller: HTMLElement, table: HTMLElement): void {
  let fitting = false;
  const fit = (): void => {
    if (fitting || !scroller.isConnected) return;
    fitting = true;
    table.style.fontSize = "";
    const avail = scroller.clientWidth;
    let k = 1;
    // Two passes: padding and borders do not scale exactly with type.
    for (let i = 0; i < 3 && avail > 0 && table.scrollWidth > avail + 1; i++) {
      k = Math.max(TABLE_FIT_MIN, (k * avail) / table.scrollWidth);
      table.style.fontSize = `${k.toFixed(3)}em`;
      if (k === TABLE_FIT_MIN) break;
    }
    table.dataset.fit = k < 1 ? k.toFixed(2) : "";
    fitting = false;
  };
  // Typing in a cell resizes its table on every letter, and each fit
  // forces layout twice: fit once the size has settled.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ro = new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => requestAnimationFrame(fit), 120);
  });
  ro.observe(scroller);
  ro.observe(table);
}

/** Dataset browser geometry: row height and header height (px),
 * and the row-number gutter's grid track. */
const DS_ROW_H = 32;
const DS_HEAD_H = 36;
const DS_GUTTER = "44px";

export class FolioDoc extends HTMLElement {
  static get observedAttributes(): string[] {
    return ["src", "mode", "slides", "slides-notes", "spellcheck"];
  }

  private doc: Doc | null = null;
  private listeners: ((doc: Doc) => void)[] = [];
  /** The comment block last clicked (spec: docs/specs/comments.md) -
   * the target of the palette's Resolve/Delete comment commands. */
  private activeCommentId: string | null = null;
  /** Study mode is a SESSION flag, never stored in the document (like
   *  the slideshow's play flag): while set, the deck figure renders the
   *  study UI instead of the edit rows (docs/specs/flashcards.md). */
  private studying: {
    deckId: string;
    mode: "flip" | "match" | "choice";
    order: number[];
    orderR: number[];
    pos: number;
    flipped: boolean;
    matched: Set<number>;
    selL: number | null;
    selR: number | null;
    badR: number | null;
    choiceOpts: number[] | null;
    choicePicked: number | null;
  } | null = null;
  /** An in-progress per-card recording (the row's mic button). */
  private cardRec: {
    deckId: string;
    cardIdx: number;
    stream: MediaStream;
    rec: MediaRecorder;
    chunks: Blob[];
    startedAt: number;
    tick: number | undefined;
    btn: HTMLButtonElement;
  } | null = null;
  /** A non-collapsed selection stashed when a modal opened (opening
   *  the palette clears the shadow selection) - the quote source for
   *  Add a comment run from the palette. */
  private stashedSelection: { anchorIdx: number | null; quote: string } | null =
    null;
  private menu: HTMLElement | null = null;
  private lastCell: HTMLTableCellElement | null = null;
  /** The row Tab/Enter just grew a table by: kept once anything is
   * typed in it, removed if it is left blank (spec: docs/specs/
   * table-keyboard.md, "Navigation"). */
  private newRow: {
    block: Extract<Doc["blocks"][number], { kind: "table" }>;
    row: Cell[];
  } | null = null;
  private lastHeaderName: HTMLElement | null = null;
  /** The dataset browser sheet (a singleton in the shadow root). */
  private dsBrowser: HTMLElement | null = null;
  /** The block the open browser was opened from (the way back). */
  private dsBlockIndex = -1;
  private dsState: {
    filter: string;
    sortBy: string | null;
    sortDir: "asc" | "desc";
    /** The selected cell, as a DISPLAY row (post filter/sort) + column. */
    selected: { display: number; col: number } | null;
  } = { filter: "", sortBy: null, sortDir: "asc", selected: null };
  /** The full-screen drawing app's overlay (a singleton in the
   * shadow root, spec: docs/specs/svg-app.md). */
  private svgApp: HTMLElement | null = null;
  /** The full-screen DIAGRAM app's overlay (a singleton in the shadow
   * root, spec: docs/specs/diagram-app.md). */
  private diagramApp: HTMLElement | null = null;
  /** The block index the open diagram app shows (the way back), or -1. */
  private diagramAppIndex = -1;
  /** The block the open app was opened from (the way back). */
  private svgAppIndex = -1;
  /** The app's live state while its overlay is open. */
  private app: {
    tool: AppTool;
    sel: SVGElement[];
    view: AppView;
    snapOn: boolean;
  } | null = null;
  /** The app's own clipboard: the copied shapes' markup, so a paste
   * keeps exactly what a copy held (the system clipboard gets the same
   * text, best effort, for pasting outside folio). */
  private appClip: string[] = [];
  /** Space is held: a drag pans, whatever the tool (spec: the view). */
  private appSpace = false;
  /** A pen/pencil/polyline/polygon gesture's draft element, or null. */
  private appDraft: {
    kind: "pen" | "pencil" | "polyline" | "polygon";
    el: SVGElement;
    p: PathData | null;
    pts: Pt[];
  } | null = null;
  private lastBlock: HTMLElement | null = null;
  /** The SOURCE pane the last press landed in (a diagram's code on the
   * page). WebKitGTK targets the article with keydown, so a key cannot
   * ask its own target whether it belongs to the pane. */
  private lastSource: HTMLElement | null = null;
  /** When set, print CSS shows only this section (desktop PDF export
   * prints section by section; spec: docs/specs/print.md). */
  private printSection: number | null = null;
  /** The block the caret was last seen in (typed atoms hydrate on leaving it). */
  private caretBlock: HTMLElement | null = null;
  /**
   * The last mouse-drag text selection, built from the two caret
   * points (document.caretRangeFromPoint pierces the shadow tree
   * in every engine). WebKitGTK exposes no selection API that
   * pierces the shadow root, so without this the inline format
   * buttons could not resolve any selection there at all.
   */
  private dragRange: Range | null = null;
  private dragStart: { x: number; y: number } | null = null;
  /** True between a mousedown and its mouseup: a focus landing in
   * that window came from the mouse press, not from Tab - the
   * audio figure's bar must not reveal on it (it would shift the
   * player mid-press and swallow the click). */
  private pressing = false;
  /** Online sample sources the user allowed this session (ADR-0019). */
  private allowedSampleSources = new Set<string>();
  /** The live strudel REPL, once initStrudel has resolved. */
  private repl: StrudelRepl | null = null;
  /**
   * The AudioContext created SYNCHRONOUSLY in the play click
   * (ADR-0014): WebKit's autoplay policy only lets a context run
   * when it is created and resumed inside the user gesture. The
   * strudel import is a heavy async boundary - a context created
   * after it stays suspended and play does nothing (the bug this
   * field exists to prevent).
   */
  private strudelCtx: AudioContext | null = null;
  /** The one strudel REPL's setup, started by the first play. */
  private strudelInit: Promise<StrudelRepl> | null = null;
  /** Receives the REPL's evaluation error for the play in flight. */
  private strudelEvalError: ((e: unknown) => void) | null = null;
  /** The playing highlight, while a strudel block plays. */
  private strudelPlaying: StrudelPlaying | null = null;
  /** The text each code figure's syntax colors were painted for. */
  private painted = new WeakMap<HTMLElement, string>();
  /**
   * Undo/redo (spec: docs/specs/undo-redo.md): snapshots of the
   * block list, taken at the `emitChange` chokepoint. Strings are
   * shared (immutable), so data URIs never get copied per
   * snapshot; consecutive same-label changes within the coalesce
   * window merge into one step (a typing burst is one undo).
   */
  private undoStack: DocBlock[][] = [];
  private redoStack: DocBlock[][] = [];
  /** The blocks as of the last change - the NEXT group's pre-state. */
  private committed: DocBlock[] | null = null;
  private activeLabel: string | null = null;
  private lastChangeAt = 0;
  /** Restores re-render and re-emit; they must not become history. */
  private restoring = false;

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.handleKeydown = this.handleKeydown.bind(this);
    this.handleInput = this.handleInput.bind(this);
    this.handleCellBlur = this.handleCellBlur.bind(this);
    this.handleContextMenu = this.handleContextMenu.bind(this);
  }

  /**
   * The caret's block, tracked on EVERY selection change: commands
   * that move focus out of the document (the palette) still act on
   * the block the caret was in - not the last block clicked.
   */
  private trackCaret = (): void => {
    let n: Node | null = this.caretPoint()?.node ?? null;
    while (n !== null && !(n instanceof HTMLElement)) n = n.parentNode;
    const block =
      n instanceof HTMLElement
        ? (n.closest(
            "article.folio-doc > [data-block-index]",
          ) as HTMLElement | null)
        : null;
    if (block) this.lastBlock = block;
    // The caret left a cell that was typed in: recalculate now.
    if (
      this.pendingCell &&
      (!(n instanceof HTMLElement) || n.closest("td") !== this.pendingCell.td)
    ) {
      this.flushPendingRecalc();
    }
    // (Its own record: a mousedown moves lastBlock before this runs.)
    const left = this.caretBlock;
    if (block) this.caretBlock = block;
    if (left && block && left !== block) this.hydrateInline(left);
    const li = n instanceof HTMLElement ? n.closest("li") : null;
    this.lastLi = li && block?.contains(li) ? li : block ? null : this.lastLi;
  };

  /**
   * A paragraph the caret just left: citations, cross-references and
   * footnote numbers TYPED in it (`[@knuth1984, p. 99]`) become their
   * atoms now, not on the next reload. The source is unchanged - the
   * atoms convert back to exactly the typed text.
   */
  private hydrateInline(el: HTMLElement): void {
    if (!el.isConnected || el.tagName !== "P" || !this.doc) return;
    const block = this.doc.blocks[Number(el.dataset.blockIndex ?? -1)];
    if (block?.kind !== "prose") return;
    const atoms = "span.folio-cite, a.folio-xref, sup.folio-fnref";
    const html = inlineMarkdownToHtml(block.text, this.inlineOpts());
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    if (
      tpl.content.querySelectorAll(atoms).length <=
      el.querySelectorAll(atoms).length
    ) {
      return;
    }
    el.innerHTML = html;
    const host = el.closest("article.folio-doc");
    if (host) this.renderCrossRefs(host);
  }

  /** The list item the caret is (or was last) in. */
  private lastLi: HTMLElement | null = null;

  /** The host's figure-context slot: a place in the host's sub-bar
   *  (docs/design/sub-bar-figure-context.md). When set, a revealed
   *  inspector bar marked data-inspector-mode="morph" MOVES there
   *  instead of appearing in flow above its figure - the sub-bar
   *  morphs into that figure's controls. Null (a bare component
   *  host): bars appear in flow, as before. */
  private slotValue: HTMLElement | null = null;
  /** The bar currently living in the slot, and the figure it works
   *  on (its way home, and the hit-area the slot counts as). */
  private slotted: {
    bar: HTMLElement;
    owner: HTMLElement;
    home: { parent: HTMLElement; next: ChildNode | null };
  } | null = null;

  set inspectorSlot(slot: HTMLElement | null) {
    if (slot === this.slotValue) return;
    this.unslotInspector();
    this.slotValue = slot;
    if (slot) {
      // A slotted bar's own Esc sets [hidden] in the LIGHT DOM -
      // the shadow-root observer cannot see it. Observe the slot
      // too: the same observer handles both roots.
      this.barObserver.observe(slot, {
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden"],
        attributeOldValue: true,
      });
    }
  }

  get inspectorSlot(): HTMLElement | null {
    return this.slotValue;
  }

  /** Move a revealed bar into the host's slot. */
  private slotInspector(bar: HTMLElement): void {
    const slot = this.slotValue;
    if (!slot) return;
    const owner = bar.closest<HTMLElement>("figure");
    if (!owner) return; // no figure: stay in flow
    if (this.slotted?.bar === bar) return;
    this.unslotInspector();
    const home = {
      parent: bar.parentElement as HTMLElement,
      next: bar.nextElementSibling,
    };
    this.slotted = { bar, owner, home };
    // The figure keeps its "inspected" look with the bar gone: the
    // :has() highlight's morph twin (theme.ts).
    owner.classList.add("insp-slotted");
    // The move is a remove+insert, which blurs the bar's focused
    // control (a palette reveal focuses before the observer moves
    // the bar). Hand focus back so the context keeps it.
    const active = this.shadowRoot?.activeElement;
    const refocus =
      active instanceof HTMLElement && bar.contains(active) ? active : null;
    slot.replaceChildren(bar);
    // `code`: the bar belongs to a code block - the EDITING context.
    // The host keeps its prose groups up for it (clicking into code
    // to type is everyday editing, not a figure inspection), and
    // knows which shape this context has.
    this.dispatchEvent(
      new CustomEvent("folio-context", {
        detail: {
          active: true,
          code: owner.classList.contains("folio-codeblock"),
        },
        bubbles: true,
      }),
    );
    // After the event: the host shows its panel on folio-context, and
    // focus inside a hidden panel is a no-op - hand focus back once
    // the panel can take it.
    refocus?.focus();
  }

  /** Send the slotted bar home (or drop it if its figure re-rendered)
   *  and tell the host the context is over. */
  private unslotInspector(): void {
    const s = this.slotted;
    if (!s) return;
    this.slotted = null;
    s.owner.classList.remove("insp-slotted");
    s.bar.hidden = true;
    if (s.home.parent.isConnected) {
      // The anchor may have moved or gone while the bar was away
      // (the figure's own DOM changes: crop stages, editor
      // overlays); a stale anchor makes insertBefore throw. Home is
      // the parent, wherever inside it the bar lands.
      const anchor =
        s.home.next && s.home.next.parentElement === s.home.parent
          ? s.home.next
          : null;
      s.home.parent.insertBefore(s.bar, anchor);
    } else if (!s.bar.isConnected && s.owner.isConnected)
      s.owner.appendChild(s.bar);
    if (this.slotValue) this.slotValue.replaceChildren();
    this.dispatchEvent(
      new CustomEvent("folio-context", {
        detail: { active: false },
        bubbles: true,
      }),
    );
  }

  /** A figure's inspector bar: in flow, or in the host slot when the
   *  morph moved it (showInspector repopulates either address). */
  private barOf(figure: HTMLElement): HTMLElement | null {
    const inFlow = figure.querySelector<HTMLElement>(".folio-inspector");
    if (inFlow) return inFlow;
    if (this.slotted?.owner === figure) return this.slotted.bar;
    return null;
  }

  /**
   * True when a pointer press landed inside the figure OR its
   * morphed bar - the hit-area rule: while a context is open, the
   * slot is part of its figure. The canvas editors (diagram, svg)
   * and the crop use this for their own outside-press enders.
   */
  private pressInside(figure: HTMLElement, path: EventTarget[]): boolean {
    if (path.includes(figure)) return true;
    // The full-screen app's figure lives in the app: its chrome and its
    // source pane are part of it (spec: docs/specs/diagram-app.md).
    const app = this.diagramApp;
    if (app && !app.hidden && app.contains(figure) && path.includes(app)) {
      return true;
    }
    const slot = this.slotValue;
    return !!slot && this.slotted?.owner === figure && path.includes(slot);
  }

  /** End the morphed context when its figure is the one being
   *  replaced (its bar's home dies with the figure; a fresh bar is
   *  revealed on the fresh figure by the caller). */
  private unslotIfOwner(figure: HTMLElement | null | undefined): void {
    if (figure && this.slotted?.owner === figure) this.unslotInspector();
  }

  /**
   * Hide every open inspector bar except the one in `keep` (the
   * figure the click landed in, if any).
   */
  private dismissInspectors(keep: HTMLElement | null): void {
    // A slotted bar belongs to its figure's context: it goes home
    // when another figure (or nothing) becomes the context.
    if (this.slotted && this.slotted.owner !== keep) {
      const owner = this.slotted.owner;
      this.unslotInspector();
      // Leaving a code block repaints its syntax colors - the
      // in-flow loop below cannot see a bar that just went home.
      if (owner.classList.contains("folio-codeblock")) {
        void this.highlightCode(owner);
      }
    }
    for (const bar of Array.from(
      this.shadowRoot?.querySelectorAll<HTMLElement>(
        ".folio-inspector:not([hidden])",
      ) ?? [],
    )) {
      const owner = bar.closest("figure");
      if (owner === keep) continue;
      bar.hidden = true;
      // Leaving a code block: repaint its syntax colors for the
      // edited text (never while the caret is inside).
      if (owner?.classList.contains("folio-codeblock")) {
        void this.highlightCode(owner as HTMLElement);
      }
    }
    // Same contract for the audio player's speed popover: any press
    // outside its figure closes it.
    for (const pop of Array.from(
      this.shadowRoot?.querySelectorAll<HTMLElement>(
        ".ap-speed-pop:not([hidden])",
      ) ?? [],
    )) {
      if (pop.closest("figure") === keep) continue;
      pop.hidden = true;
    }
  }

  /** A press that lands on nothing INSIDE the shadow tree - the
   * desk around the page (the host element itself), the host's own
   * UI - is "outside" every figure: all bars hide. The one
   * exception is the host slot: while the morph is on, the slot IS
   * the active figure's controls (docs/design/
   * sub-bar-figure-context.md), not the host UI. */
  private outsidePress = (ev: Event): void => {
    if (this.slotted && this.slotValue?.contains(ev.target as Node | null)) {
      return;
    }
    const inside = ev
      .composedPath()
      .some((n) => n instanceof Node && n.getRootNode() === this.shadowRoot);
    if (!inside) this.dismissInspectors(null);
  };

  /**
   * Revealing a figure's bar (table, chart, code header ...) pushes
   * the figure down by the bar's height - the table jumped ~50px under
   * the pointer. Scroll by the same height, so what was clicked stays
   * put. Hiding is not compensated: the click went elsewhere, and that
   * spot must not move.
   */
  /** The figure a bar belongs to - wherever the bar lives (in flow,
   * or morphed into the host's slot). */
  private figureOfBar(bar: HTMLElement): HTMLElement | null {
    if (this.slotted?.bar === bar) return this.slotted.owner;
    return bar.closest<HTMLElement>("figure");
  }

  /** A figure's bar went away: whatever that bar turned on ends. */
  private barHidden(figure: HTMLElement | null): void {
    if (figure && this.diagramEdit === figure) this.exitDiagramEdit();
  }

  private barObserver = new MutationObserver((records) => {
    for (const r of records) {
      const bar = r.target as HTMLElement;
      if (!bar.classList.contains("folio-inspector")) continue;
      // [hidden] ADDED in the light-DOM slot: the bar dismissed
      // itself (Esc). The shadow-root reveal path never gets here
      // (oldValue is null only for additions).
      if (r.oldValue === null) {
        if (this.slotted?.bar === bar && bar.hidden) this.unslotInspector();
        // The context a bar opened ends with the bar: a diagram's
        // structure gestures live exactly as long as its tools do.
        this.barHidden(this.figureOfBar(bar));
        continue;
      }
      if (bar.hidden) continue;
      // A diagram's tools are its context: revealed with the bar, no
      // mode of its own (the Edit toggle was the odd one out).
      const shown = this.figureOfBar(bar);
      if (shown?.classList.contains("folio-diagram")) {
        this.enterDiagramEdit(shown);
      }
      // Revealed: with a host slot, the morph's bars MOVE there -
      // nothing appears in flow, so nothing needs scroll
      // compensation. Bars not marked morph stay in flow (their
      // phases come later).
      if (this.slotValue && bar.dataset.inspectorMode === "morph") {
        this.slotInspector(bar);
        continue;
      }
      const style = getComputedStyle(bar);
      if (style.position === "sticky" && bar.getBoundingClientRect().top <= 0) {
        continue;
      }
      const shift =
        bar.getBoundingClientRect().height +
        parseFloat(style.marginTop || "0") +
        parseFloat(style.marginBottom || "0");
      scrollContainerOf(this).scrollBy({ top: shift, behavior: "instant" });
    }
  });

  private clearPressing = (): void => {
    this.pressing = false;
  };

  disconnectedCallback(): void {
    this.barObserver.disconnect();
    for (const ro of this.audioObservers) ro.disconnect();
    this.audioObservers = [];
    document.removeEventListener("selectionchange", this.trackCaret);
    document.removeEventListener("mousedown", this.outsidePress, true);
    document.removeEventListener("mouseup", this.clearPressing, true);
  }

  connectedCallback(): void {
    document.addEventListener("selectionchange", this.trackCaret);
    if (this.shadowRoot) {
      this.barObserver.observe(this.shadowRoot, {
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden"],
        attributeOldValue: true,
      });
    }
    // Native Enter (e.g. leaving a list) makes <p>, not <div>: the
    // DOM matches what a render would build.
    document.execCommand("defaultParagraphSeparator", false, "p");
    document.addEventListener("mousedown", this.outsidePress, true);
    document.addEventListener("mouseup", this.clearPressing, true);
    // The themes' typefaces ship with the component (ADR-0017);
    // @font-face only works on the host document, not in a shadow
    // root.
    registerFonts(this.ownerDocument);
    this.load(this.getAttribute("src") ?? "");
  }

  attributeChangedCallback(name: string, old: string, value: string): void {
    if (name === "src" && old !== value && this.shadowRoot?.childNodes.length) {
      this.load(value);
    }
    if (name === "mode" && old !== value) this.restyle();
    if (name === "slides" && old !== value) {
      // The host sets `slides` on the COMPONENT to mean "playing"; the
      // slide CSS keys off it on the ARTICLE, so reflect it there and
      // wrap/unwrap the slides to match.
      const article =
        this.shadowRoot?.querySelector<HTMLElement>("article.folio-doc");
      if (article) {
        if (value === null) article.removeAttribute("slides");
        else article.setAttribute("slides", value);
        this.wrapSlides(article);
        this.refreshSlideState();
      }
      this.restyle();
    }
    if (name === "slides-notes" && old !== value) {
      // Notes visibility is host-owned (attribute on the component)
      // but the CSS keys off a class on the ARTICLE - reflect it.
      const article = this.shadowRoot?.querySelector("article.folio-doc");
      if (article) article.classList.toggle("slides-notes", value !== null);
    }
    if (name === "spellcheck" && old !== value) {
      // Bundled spell checker on/off (spec:
      // docs/specs/spellcheck-grammar.md) - just re-mark.
      this.scheduleMarks();
    }
  }

  /**
   * Load a document. History semantics (spec: undo-redo.md): a
   * DIFFERENT document (open, example, followed link) starts the
   * history fresh; the same bytes (a view round-trip) keep it;
   * `keepHistory` turns a model-level change made outside the
   * article (settings apply, markdown-view edits) into ONE undo
   * step instead of a reset.
   */
  async load(src: string, opts?: { keepHistory?: boolean }): Promise<void> {
    // A new document is a new set of figures: the morphed context of
    // the previous one is over.
    this.unslotInspector();
    if (!src.trim()) {
      this.renderEmpty();
      return;
    }
    try {
      let text: string;
      if (src.includes("\n")) {
        text = src;
      } else {
        const res = await fetch(src);
        if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
        text = await res.text();
      }
      const parsed = parseDoc(text);
      const same =
        this.doc !== null && serializeDoc(this.doc) === serializeDoc(parsed);
      this.doc = parsed;
      // A new document invalidates any open dataset browser.
      this.closeDataset();
      if (same) {
        this.render();
      } else if (opts?.keepHistory) {
        this.render();
        this.noteHistory("load");
      } else {
        this.clearHistory();
        this.render();
      }
    } catch (e) {
      this.renderError(e instanceof Error ? e.message : String(e));
    }
  }

  getDoc(): Doc | null {
    return this.doc;
  }

  getOutline(): OutlineEntry[] {
    return this.doc ? outlineOf(this.doc) : [];
  }

  /**
   * The plain text of the section a heading opens (up to the next
   * heading of the same or a higher level) - for searching the help
   * by what it SAYS, not only its titles.
   */
  sectionText(blockIndex: number): string {
    const blocks = this.doc?.blocks ?? [];
    const head = blocks[blockIndex];
    if (head?.kind !== "heading") return "";
    const parts: string[] = [];
    for (let i = blockIndex + 1; i < blocks.length; i++) {
      const b = blocks[i];
      if (!b) break;
      if (b.kind === "heading" && b.level <= head.level) break;
      if (b.kind === "prose" || b.kind === "heading") parts.push(b.text);
      if (b.kind === "list") parts.push(...flattenList(b));
    }
    return parts
      .join(" ")
      .replace(/[`*_[\]()]/g, " ")
      .replace(/\s+/g, " ");
  }

  revealBlock(blockIndex: number): void {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const el = host?.children[blockIndex] as HTMLElement | undefined;
    if (!host || !el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    this.holdReveal(host, el);
    // The caret follows, to the start of the block (like Word's
    // navigation pane): typing continues there, and the toolbar shows
    // the block it is in. No focus ring - the heading is the
    // destination, not a control.
    (host as HTMLElement).focus({ preventScroll: true });
    if (host.getAttribute("contenteditable") === "true") {
      this.setCaret(el, 0);
    } else {
      el.setAttribute("tabindex", "-1");
      el.classList.add("folio-revealed");
      el.focus({ preventScroll: true });
    }
  }

  private revealHold: (() => void) | undefined;

  /**
   * Keep a revealed block in place while the page settles: figures
   * above it (charts, diagrams, drawings) finish drawing AFTER the
   * jump starts, grow, and pushed the heading hundreds of pixels down.
   * Each resize re-aims the jump; the reader's own scrolling, a key,
   * a click or two seconds end the hold.
   */
  private holdReveal(host: Element, el: HTMLElement): void {
    this.revealHold?.();
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false; // the initial observation is not a change
        return;
      }
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const events = ["wheel", "touchstart", "keydown", "pointerdown"];
    const stop = (): void => {
      ro.disconnect();
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, stop, true);
      if (this.revealHold === stop) this.revealHold = undefined;
    };
    const timer = window.setTimeout(stop, 2000);
    for (const e of events)
      window.addEventListener(e, stop, { capture: true, passive: true });
    ro.observe(host);
    this.revealHold = stop;
  }

  /** The last block whose top is inside the window. */
  lastBlockInView(): number {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (!host) return -1;
    let last = -1;
    for (let i = 0; i < host.children.length; i++) {
      const r = host.children[i]?.getBoundingClientRect();
      if (r && r.top < window.innerHeight) last = i;
    }
    return last;
  }

  /** Put the caret at the start of the document (a new document's title). */
  focusStart(): void {
    this.focusBlockStart(0);
  }

  /** The first block showing below `viewTop` (a host's sticky bar). */
  firstVisibleBlockIndex(viewTop = 0): number {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (!host) return -1;
    const top = Math.max(this.getBoundingClientRect().top, viewTop);
    for (let i = 0; i < host.children.length; i++) {
      const el = host.children[i] as HTMLElement;
      const r = el.getBoundingClientRect();
      if (r.bottom > top + 8) return i;
    }
    return host.children.length - 1;
  }

  getMarkdown(): string | null {
    return this.doc ? serializeDoc(this.doc) : null;
  }

  /** Pause every playing media element (audio/video figures). Leaving
   *  the document view for the source view must not leave a clip
   *  running - or its media pipeline spinning down slowly. */
  pauseMedia(): void {
    const media = this.shadowRoot?.querySelectorAll<
      HTMLAudioElement | HTMLVideoElement
    >("audio, video");
    if (!media) return;
    for (const m of Array.from(media)) {
      if (!m.paused) m.pause();
    }
  }

  onChange(fn: (doc: Doc) => void): void {
    this.listeners.push(fn);
  }

  private emitChange(label = "edit"): void {
    if (!this.doc) return;
    // Captions and references renumber with every change (a figure
    // redrawn by its inspector loses its number otherwise).
    const xhost = this.shadowRoot?.querySelector("article.folio-doc");
    if (xhost) this.renderCrossRefs(xhost);
    this.noteHistory(label);
    for (const fn of this.listeners) fn(this.doc);
  }

  /**
   * Record a change against the undo history. Changes group into
   * undo steps: the same label within COALESCE_MS (a typing
   * burst) or anything within ACTION_MS (the several emits of
   * one user action - a keystroke commits a cell AND syncs the
   * article) merges; a new group pushes the last committed state
   * as that step's pre-image and clears redo.
   */
  private noteHistory(label: string): void {
    if (!this.doc || this.restoring) return;
    const now = Date.now();
    const same =
      (label === this.activeLabel && now - this.lastChangeAt < COALESCE_MS) ||
      now - this.lastChangeAt < ACTION_MS;
    if (this.committed === null) {
      this.committed = cloneBlocks(this.doc.blocks);
      this.activeLabel = label;
      this.lastChangeAt = now;
      this.dispatchHistory();
      return;
    }
    if (!same) {
      this.undoStack.push(this.committed);
      if (this.undoStack.length > HISTORY_MAX) this.undoStack.shift();
      this.redoStack = [];
      this.activeLabel = label;
    }
    this.committed = cloneBlocks(this.doc.blocks);
    this.lastChangeAt = now;
    this.dispatchHistory();
  }

  private clearHistory(): void {
    this.undoStack = [];
    this.redoStack = [];
    this.activeLabel = null;
    this.lastChangeAt = 0;
    this.committed = this.doc ? cloneBlocks(this.doc.blocks) : null;
    this.dispatchHistory();
  }

  /** The host mirrors canUndo/canRedo onto its toolbar buttons. */
  private dispatchHistory(): void {
    this.dispatchEvent(
      new CustomEvent("folio-history", {
        detail: { canUndo: this.canUndo(), canRedo: this.canRedo() },
        bubbles: true,
        composed: true,
      }),
    );
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /**
   * What the open editing surfaces were, so a history step can put them
   * back. `render()` replaces every figure, so it ends the drawing app
   * and the in-place editor - and an undo that CLOSED the app read as
   * "undo does nothing" (2026-12-08 report), because the history step
   * landed and then the surface vanished from under it.
   */
  private historySurfaces(): {
    appBlock: number;
    appView: AppView | null;
    appSel: number[];
    editBlock: number;
  } {
    const svg = this.appSvg();
    const appSel = this.app
      ? this.app.sel
          .map((el) => (svg ? Array.from(svg.children).indexOf(el) : -1))
          .filter((i) => i >= 0)
      : [];
    return {
      appBlock: this.svgAppIndex,
      appView: this.app ? { ...this.app.view } : null,
      appSel,
      editBlock: this.svgEdit
        ? Number(this.svgEdit.dataset.blockIndex ?? -1)
        : -1,
    };
  }

  /** Re-open what `historySurfaces()` recorded: the app on its block,
   * with its view and (the same slots of) its selection, or the
   * in-place editor on its figure. The elements are new nodes after a
   * re-render, so the selection is restored by position in the
   * drawing's own child list - the model says what those positions
   * now hold. */
  private restoreSurfaces(snap: {
    appBlock: number;
    appView: AppView | null;
    appSel: number[];
    editBlock: number;
  }): boolean {
    if (snap.appBlock >= 0) {
      const block = this.doc?.blocks[snap.appBlock];
      if (block?.kind === "code" && block.lang === "svg") {
        this.openSvgApp(snap.appBlock);
        const st = this.app;
        const svg = this.appSvg();
        if (st && snap.appView) st.view = { ...snap.appView };
        this.appApplyView();
        if (st && svg) {
          st.sel = snap.appSel
            .map((i) => svg.children[i])
            .filter((el): el is SVGElement => el instanceof SVGElement);
        }
        this.appDrawSel();
        this.appStatus();
        this.appSyncHistory();
        this.svgApp?.focus();
        return true;
      }
    }
    if (snap.editBlock >= 0) {
      const figure = this.shadowRoot?.querySelector<HTMLElement>(
        `article.folio-doc > figure.folio-svg[data-block-index="${String(snap.editBlock)}"]`,
      );
      if (figure && !this.enterSvgEdit(figure)) return true;
    }
    return false;
  }

  /**
   * Step back to the pre-image of the current change group. The
   * restore re-renders and re-emits, but never re-enters history.
   */
  undo(): boolean {
    if (!this.doc || this.undoStack.length === 0) return false;
    const surfaces = this.historySurfaces();
    const caretIdx = this.blockIndexAtCaret();
    const snapshot = this.undoStack.pop() as DocBlock[];
    this.redoStack.push(cloneBlocks(this.doc.blocks));
    this.doc = { ...this.doc, blocks: cloneBlocks(snapshot) };
    this.committed = cloneBlocks(this.doc.blocks);
    this.activeLabel = null;
    this.lastChangeAt = 0;
    this.restoring = true;
    try {
      this.closeDataset();
      this.render();
      this.emitChange();
    } finally {
      this.restoring = false;
    }
    // The restore's render replaced the article; without this
    // a follow-up keystroke (a second Ctrl+Z) goes nowhere. An open
    // drawing app or in-place editor takes it back instead.
    if (!this.restoreSurfaces(surfaces)) {
      const last = (this.doc?.blocks.length ?? 1) - 1;
      this.focusBlockStart(Math.max(0, Math.min(caretIdx, last)), true);
    }
    this.dispatchHistory();
    return true;
  }

  /** Step forward again, mirroring undo(). */
  redo(): boolean {
    if (!this.doc || this.redoStack.length === 0) return false;
    const surfaces = this.historySurfaces();
    const caretIdx = this.blockIndexAtCaret();
    const snapshot = this.redoStack.pop() as DocBlock[];
    this.undoStack.push(cloneBlocks(this.doc.blocks));
    this.doc = { ...this.doc, blocks: cloneBlocks(snapshot) };
    this.committed = cloneBlocks(this.doc.blocks);
    this.activeLabel = null;
    this.lastChangeAt = 0;
    this.restoring = true;
    try {
      this.closeDataset();
      this.render();
      this.emitChange();
    } finally {
      this.restoring = false;
    }
    // The restore's render replaced the article; without this
    // a follow-up keystroke (a second Ctrl+Z) goes nowhere. An open
    // drawing app or in-place editor takes it back instead.
    if (!this.restoreSurfaces(surfaces)) {
      const last = (this.doc?.blocks.length ?? 1) - 1;
      this.focusBlockStart(Math.max(0, Math.min(caretIdx, last)), true);
    }
    this.dispatchHistory();
    return true;
  }

  private renderEmpty(): void {
    const root = this.shadowRoot;
    if (root) {
      root.innerHTML =
        "<style>:host{display:block;font-family:system-ui;padding:1em;color:#57606a}</style><p>No document loaded — set the <code>src</code> attribute to a Markdown file path or inline document text.</p>";
    }
  }

  private renderError(message: string): void {
    const root = this.shadowRoot;
    if (root) {
      root.innerHTML =
        "<style>:host{display:block;font-family:system-ui;padding:1em;color:#862e2e}</style><p>Could not load document: " +
        message.replace(
          /[<>&]/g,
          (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c] ?? c,
        ) +
        "</p>";
    }
  }

  private render(): void {
    if (!this.doc || !this.shadowRoot) return;
    // A full render replaces every figure: the SVG editor's and the
    // diagram editor's sessions (click-outside listeners included)
    // end with their figures.
    if (this.svgEdit) {
      this.svgOutside?.();
      this.svgOutside = null;
      this.svgEdit = null;
      this.svgSelEl = null;
    }
    if (this.diagramEdit) {
      this.diagramOutside?.();
      this.diagramOutside = null;
      this.diagramEdit = null;
      this.diagramSel = null;
    }
    // A full render replaces every figure: the drawing app's overlay
    // closes too (without the return-to-figure scroll, like the
    // dataset browser's).
    if (this.svgApp) {
      this.svgApp.hidden = true;
      this.svgAppIndex = -1;
      this.app = null;
    }
    // A full render ends the morphed context outright: the slotted
    // bar's home figure dies with the old DOM (its fresh bar starts
    // hidden in flow, like every figure's).
    this.unslotInspector();
    this.forgetRecalc();
    // A full render replaces every figure: drop the old observer's
    // targets with the DOM.
    this.figureObserver?.disconnect();
    this.figureObserver = null;
    for (const ro of this.audioObservers) ro.disconnect();
    this.audioObservers = [];
    // A full render replaces every figure: music stops with it
    // (only once the library was ever loaded - never import it
    // for a document that plays nothing).
    if (this.repl !== null) void this.stopStrudel();
    this.stopAbc();
    const theme = themeFromDoc(this.doc);
    const root = this.shadowRoot;
    root.innerHTML = "";
    const style = document.createElement("style");
    style.id = "folio-theme";
    style.textContent = themeCss(theme, this.mode(), this.paperWidthScale());
    root.appendChild(style);

    const host = document.createElement("article");
    host.className = "folio-doc";
    host.setAttribute("contenteditable", "true");
    // The bundled spell checker owns the marks (spec:
    // docs/specs/spellcheck-grammar.md): native spellcheck stays off
    // on the article so squiggles never double up.
    host.spellcheck = false;
    host.addEventListener("keydown", this.handleKeydown);
    // Clicking a link FOLLOWS it - never places the caret for
    // editing. The host hears the composed event and opens the
    // target (document links load in place; external URLs open in
    // a new tab). Editing lives on the toolbar's link button.
    host.addEventListener("click", (ev) => {
      if (this.handleFootnoteClick(ev)) return;
      // Clicking the empty space below a TRAILING non-editable figure
      // (image, chart, ...) must offer a place to type below it: append
      // an empty paragraph and put the caret there. (When the last
      // block is editable text the browser already lands the caret at
      // its end - leave that alone.)
      if (
        ev.target === host &&
        this.doc &&
        this.isInertBlock(this.doc.blocks[this.doc.blocks.length - 1])
      ) {
        const lastEl = host.lastElementChild as HTMLElement | null;
        const rect = lastEl?.getBoundingClientRect();
        if (rect && ev.clientY > rect.bottom) {
          ev.preventDefault();
          this.appendParagraphAtEnd();
          return;
        }
      }
      const cite = (ev.target as Element).closest?.(
        "span.folio-cite",
      ) as HTMLElement | null;
      if (cite) {
        ev.preventDefault();
        const key = parseCitation(cite.dataset.cite ?? "")?.items.find((i) =>
          this.citeFormat?.byKey.has(i.key),
        )?.key;
        const li =
          key &&
          this.shadowRoot?.querySelector<HTMLElement>(
            `ol.folio-refs li[data-key="${CSS.escape(key)}"]`,
          );
        if (li) {
          li.scrollIntoView({ behavior: "smooth", block: "center" });
          li.classList.remove("folio-xref-target");
          void li.offsetWidth;
          li.classList.add("folio-xref-target");
        }
        return;
      }
      const tocLink = (ev.target as Element).closest?.(
        "a.folio-toc-link",
      ) as HTMLElement | null;
      if (tocLink) {
        ev.preventDefault();
        this.revealBlock(Number(tocLink.dataset.target));
        return;
      }
      const xref = (ev.target as Element).closest?.(
        "a.folio-xref",
      ) as HTMLElement | null;
      if (xref) {
        ev.preventDefault();
        const host = this.shadowRoot?.querySelector("article.folio-doc");
        const t =
          host && this.crossRefTargets(host).get(xref.dataset.ref ?? "");
        if (t) {
          t.el.scrollIntoView({ behavior: "smooth", block: "center" });
          // Pick out where the reference landed, as footnotes do.
          t.el.classList.remove("folio-xref-target");
          void (t.el as HTMLElement).offsetWidth;
          t.el.classList.add("folio-xref-target");
        }
        return;
      }
      const a = (ev.target as Element).closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (!a) return;
      ev.preventDefault();
      this.dispatchEvent(
        new CustomEvent("folio-link", {
          detail: { href: a.getAttribute("href") ?? "" },
          bubbles: true,
          composed: true,
        }),
      );
    });
    host.addEventListener(
      "mousedown",
      (ev: MouseEvent) => {
        this.dragStart = { x: ev.clientX, y: ev.clientY };
        this.pressing = true;
        const el = this.shadowRoot?.elementFromPoint(ev.clientX, ev.clientY);
        this.leaveNewRow(el ?? null);
        const block = el?.closest("[data-block-index]") as HTMLElement | null;
        if (block) this.lastBlock = block;
        this.lastSource =
          el?.closest<HTMLElement>("figure.folio-diagram pre.folio-code") ??
          null;
        // One inspector contract for every figure (spec: docs/
        // specs/figure-inspectors.md): bars reveal on a click
        // inside their figure and hide on any click outside it -
        // the table inspector's behavior. No close buttons: they
        // were an inconsistent second way to dismiss.
        this.dismissInspectors(
          (el?.closest("figure") as HTMLElement | null) ?? null,
        );
      },
      true,
    );
    host.addEventListener(
      "mouseup",
      (ev: MouseEvent) => {
        this.pressing = false;
        const start = this.dragStart;
        this.dragStart = null;
        if (!start) return;
        if (ev.detail >= 2) {
          // Double/triple click: the browser selected a word (or
          // line) natively; no drag ran, so mirror the word.
          this.dragRange = this.wordRangeAt(ev.clientX, ev.clientY);
          return;
        }
        this.dragRange = this.rangeBetweenPoints(
          start.x,
          start.y,
          ev.clientX,
          ev.clientY,
        );
      },
      true,
    );
    host.addEventListener("input", this.handleInput);
    // Keys that DELETE structures - Backspace past the end of the block
    // above a figure removes the figure element, Delete on a selected
    // one - are not followed by an input event in every engine:
    // WebKitGTK, the desktop app's engine, fires none for the whole
    // element. Without this the model keeps the deleted block, and
    // everything that reads the model (the Markdown view, a save, the
    // draft) shows a drawing the reader has deleted, which the next
    // render draws back (report: "I add svg, I delete it, I go to
    // markdown - it is still there, and back in the editor it has
    // reappeared"). Only the article's own keys: an inspector's inputs
    // edit their own fields (and handleInput ignores them the same way).
    host.addEventListener("keyup", (ev: KeyboardEvent) => {
      if (ev.key !== "Backspace" && ev.key !== "Delete") return;
      if (
        ev.target instanceof Element &&
        ev.target.closest(".folio-inspector, .folio-fc-body, .folio-fc-study")
      ) {
        return;
      }
      this.adoptPageEdits();
    });
    host.addEventListener("contextmenu", this.handleContextMenu);
    // Pasting into the document inserts PLAIN TEXT only (AGENTS.md
    // #1: no inline styling ever travels into a document). The
    // browser's default paste inserts the clipboard's HTML with all
    // its style attributes; intercept and insert the text/plain
    // flavor at the caret instead (execCommand keeps the undo stack).
    host.addEventListener("paste", (ev) => {
      if (ev.defaultPrevented) return; // e.g. the BibTeX figure's own handler
      const target = ev.target as Element | null;
      // Inspector inputs (options, caption, ...) paste natively.
      if (target?.closest?.(".folio-inspector")) return;
      ev.preventDefault();
      const text = ev.clipboardData?.getData("text/plain") ?? "";
      if (text === "") {
        // Nothing plain to insert - maybe an image (screenshot,
        // copied picture): embed it as a data-URI image block at the
        // caret, the same path as the insert button (images.md).
        const file = imageFileFromClipboard(ev.clipboardData);
        if (file) {
          void (async () => {
            // Downscale big photos on the way in: their base64 is one
            // huge source line and laying it out is what made the
            // Markdown view feel locked up (images.md).
            const { file: small, resized } = await shrinkImageFile(file);
            if (small.size > MAX_EMBED_BYTES) {
              this.status(
                "Image too large (over 8 MB) - the document stays one file",
              );
              return;
            }
            const reader = new FileReader();
            reader.onload = (): void => {
              if (typeof reader.result !== "string") return;
              // The file name is a better first alt than nothing.
              const alt = file.name
                .replace(/\.[^.]+$/, "")
                .replace(/[-_]+/g, " ")
                .trim();
              this.insertImage(reader.result, alt === "" ? undefined : alt);
              this.status(
                resized ? "Image pasted (resized to fit)" : "Image pasted",
              );
            };
            reader.readAsDataURL(small);
          })();
          return;
        }
        // An image copied from a WEB PAGE arrives as HTML
        // (<img src="...">) or a uri-list, not as file data. Embed it
        // as an image block with that src: data URIs embed directly;
        // remote URLs render opportunistically with the alt as
        // fallback (docs/specs/images.md - never a render dependency).
        const html = ev.clipboardData?.getData("text/html") ?? "";
        const imgTag = /<img[^>]*>/i.exec(html)?.[0] ?? "";
        const src =
          /src=["']([^"']+)["']/i.exec(imgTag)?.[1] ??
          (ev.clipboardData?.getData("text/uri-list") ?? "")
            .split("\n")
            .map((l) => l.trim())
            .find((l) => l !== "" && !l.startsWith("#")) ??
          "";
        if (src !== "" && /^(data:image\/|https?:\/\/)/i.test(src)) {
          const alt = /alt=["']([^"']*)["']/i.exec(imgTag)?.[1]?.trim();
          this.insertImage(src, alt ? alt : "Pasted image");
          this.status("Image pasted");
        }
        return;
      }
      if (document.execCommand("insertText", false, text)) return;
      // Fallback: insert at the selection range directly (execCommand
      // unsupported), then sync like the input event would have.
      const root = this.shadowRoot as
        (ShadowRoot & { getSelection?: () => Selection | null }) | null;
      const sel = root?.getSelection?.() ?? window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      this.syncFromDom();
      this.emitChange();
    });

    this.doc.blocks.forEach((block, idx) => {
      host.appendChild(this.renderBlock(block, idx));
    });
    this.renderNotes(host, true);
    root.appendChild(host);
    this.renderCrossRefs(host);
    this.renderCommentMarks(host);
    this.wrapSlides(host);
    this.refreshSlideState();
    this.assignSectionClasses(host);
    // Per-section named pages for print (spec: docs/specs/print.md,
    // "Page sections") - dynamic because the section count varies.
    const printSections = document.createElement("style");
    printSections.id = "folio-print-sections";
    printSections.textContent = this.printSectionsCss();
    root.appendChild(printSections);
    this.scheduleMarks();
  }

  /** Section index per block (spec: docs/specs/print.md, "Page
   * sections"): 0 before the first `::: page` block; each such block
   * starts the next section, itself included. */
  private sectionIndexes(): number[] {
    const out: number[] = [];
    let sec = 0;
    for (const b of this.doc?.blocks ?? []) {
      if (b.kind === "page") sec += 1;
      out.push(sec);
    }
    return out;
  }

  /** Tag every block element with its section class (folio-sec-N) -
   * slide wrappers get the union of their children's - so print CSS
   * can name pages per section and the desktop export can print one
   * section at a time. */
  private assignSectionClasses(host: HTMLElement): void {
    const secs = this.sectionIndexes();
    for (const el of Array.from(
      host.querySelectorAll<HTMLElement>("[data-block-index]"),
    )) {
      el.classList.add(
        `folio-sec-${String(secs[Number(el.dataset.blockIndex ?? -1)] ?? 0)}`,
      );
    }
    for (const w of Array.from(
      host.querySelectorAll<HTMLElement>(":scope > .folio-slide"),
    )) {
      for (const el of Array.from(
        w.querySelectorAll<HTMLElement>("[data-block-index]"),
      )) {
        w.classList.add(
          `folio-sec-${String(secs[Number(el.dataset.blockIndex ?? -1)] ?? 0)}`,
        );
      }
    }
  }

  /** The print-only rules that depend on the section count: named
   * pages per section (section 0 keeps the base `@page`), and - when
   * a single section is being printed for the desktop export - the
   * hide-the-others filter. */
  private printSectionsCss(): string {
    const secs = this.sectionIndexes();
    const max = secs.reduce((a, b) => Math.max(a, b), 0);
    const lines: string[] = ["@media print {"];
    for (let n = 1; n <= max; n++) {
      lines.push(`.folio-sec-${String(n)} { page: folio-sec-${String(n)}; }`);
    }
    if (this.printSection !== null) {
      for (let n = 0; n <= max; n++) {
        if (n !== this.printSection) {
          lines.push(`.folio-sec-${String(n)} { display: none !important; }`);
        }
      }
      const want = `folio-sec-${String(this.printSection)}`;
      lines.push(
        `article.folio-doc[data-print-section] > .folio-slide { display: none !important; }`,
      );
      lines.push(
        `article.folio-doc[data-print-section] > .folio-slide:has(.${want}) { display: block !important; }`,
      );
    }
    lines.push("}");
    return lines.join("\n");
  }

  /** Print only section `n` (null = the whole document) - the desktop
   * PDF export prints each section separately so its furniture can be
   * stamped at absolute page offsets (spec: docs/specs/print.md).
   * Called from the host via window.__folioPrintSection. */
  setPrintSection(n: number | null): void {
    this.printSection = n;
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (host) {
      if (n === null) host.removeAttribute("data-print-section");
      else host.setAttribute("data-print-section", String(n));
    }
    const st = this.shadowRoot?.querySelector<HTMLStyleElement>(
      "#folio-print-sections",
    );
    if (st) st.textContent = this.printSectionsCss();
  }

  /** Insert a `::: page` section block after the caret's block (spec:
   * docs/specs/print.md, "Page sections") - the palette's "Insert
   * page section". The block starts empty; its header:/footer:/
   * size:/orientation: lines are edited in the Markdown view. */
  insertPageSection(): string | null {
    if (!this.doc) return "No document";
    this.adoptPageEdits();
    const at = this.blockIndexAtCaret();
    const idx = at >= 0 ? at + 1 : this.doc.blocks.length;
    const used = new Set(
      this.doc.blocks
        .filter((b) => b.kind === "page")
        .map((b) => (b.kind === "page" ? b.page.id : "")),
    );
    let n = 1;
    while (used.has(`sec-${String(n)}`)) n += 1;
    this.doc.blocks.splice(idx, 0, {
      kind: "page",
      page: { id: `sec-${String(n)}` },
    });
    this.render();
    this.emitChange("insert");
    return null;
  }

  /**
   * Slide rendering (docs/specs/slides.md): H1 is the document title
   * (never a slide), each H2 opens a slide. While `slides` is set the
   * H1 and its preamble stay outside the wrappers as the deck's
   * front matter; each H2 and its body are wrapped in a presentational
   * .folio-slide div so the CSS can page them. The wrappers are
   * display: contents in document view and syncFromDom reads through
   * them, so the model is untouched either way.
   */
  private wrapSlides(host: HTMLElement): void {
    const unwrap = (): void => {
      for (const w of Array.from(
        host.querySelectorAll(":scope > .folio-slide"),
      )) {
        while (w.firstChild) host.insertBefore(w.firstChild, w);
        w.remove();
      }
    };
    // Wrappers exist ONLY while slide rendering is on: in document
    // view the article's children are exactly the blocks, so every
    // positional reader (caret tracking, revealBlock, e2e selectors)
    // stays aligned.
    if (!this.slides) {
      unwrap();
      return;
    }
    // Idempotent: if every H2 already opens a wrapper (and no wrapper
    // holds an H1), the DOM is correctly wrapped - re-wrapping would
    // re-parent the caret's element on every keystroke.
    const kids = Array.from(host.children).filter(
      (c) => !(c as HTMLElement).classList.contains("folio-notes"),
    );
    const alreadyWrapped = kids.every((c) => {
      const el = c as HTMLElement;
      if (el.classList.contains("folio-slide"))
        return (
          el.firstElementChild?.tagName === "H2" &&
          el.querySelector("h1") === null
        );
      return el.tagName !== "H2";
    });
    if (alreadyWrapped) return;
    unwrap();
    let wrap: HTMLElement | null = null;
    for (const child of Array.from(host.children)) {
      const el = child as HTMLElement;
      if (el.classList.contains("folio-notes")) continue;
      if (el.tagName === "H2") {
        wrap = document.createElement("div");
        wrap.className = "folio-slide";
        host.insertBefore(wrap, el);
        wrap.appendChild(el);
        continue;
      }
      if (wrap && el.tagName !== "H1") wrap.appendChild(el);
      else if (el.tagName === "H1") wrap = null;
    }
  }

  private renderBlock(block: Doc["blocks"][number], idx: number): HTMLElement {
    switch (block.kind) {
      case "heading": {
        const el = document.createElement(
          `h${String(Math.min(block.level, 6))}`,
        );
        el.dataset.blockIndex = String(idx);
        el.textContent = block.text;
        return el;
      }
      case "prose": {
        // A paragraph starting with ">" is a blockquote (CommonMark):
        // rendered as <blockquote>, and on a slide's tail it is the
        // speaker note (docs/specs/slides.md). The model keeps the
        // ">" prefix, so the source round-trips unchanged.
        const quote = /^>\s?/.exec(block.text);
        const el = document.createElement(quote ? "blockquote" : "p");
        el.dataset.blockIndex = String(idx);
        el.innerHTML = inlineMarkdownToHtml(
          quote ? block.text.replace(/^>\s?/, "") : block.text,
          this.inlineOpts(),
        );
        return el;
      }
      case "list": {
        // Spec: docs/specs/lists.md. Items are inline Markdown, like
        // a paragraph; editing inside is native (Enter adds an item).
        const el = renderListBody(block, this.inlineOpts());
        el.dataset.blockIndex = String(idx);
        return el;
      }
      case "code": {
        return this.renderCode(block, idx);
      }
      case "table": {
        if (block.table.computed !== undefined || block.table.value) {
          // A compute block's stored output (ADR-0030): data, not a
          // figure - charts and tables show it; the block's status line
          // opens it. A placeholder keeps the block indexes aligned - a
          // FIGURE, so the DOM -> model sync keeps the block (a div was
          // read back as an empty paragraph, losing the output on the
          // first keystroke).
          const held = document.createElement("figure");
          held.className = "folio-computed";
          held.hidden = true;
          held.contentEditable = "false";
          held.dataset.blockIndex = String(idx);
          held.dataset.computedId = block.table.id;
          return held;
        }
        return this.renderTable(block, idx);
      }
      case "diagram": {
        const figure = document.createElement("figure");
        figure.className = "folio-diagram";
        figure.dataset.blockIndex = String(idx);
        figure.dataset.diagramId = block.diagram.id;
        // A re-render replaces the figure: stop the old flow's playback.
        const old = this.shadowRoot?.querySelector<HTMLElement>(
          `figure.folio-diagram[data-block-index="${String(idx)}"]`,
        );
        if (old) this.motionStop(old);
        // Diagrams are generated output, not editable prose, but
        // they are selectable (tabindex) so Backspace/Delete on a
        // selected diagram removes the block.
        figure.contentEditable = "false";
        figure.tabIndex = -1;
        figure.title = "Diagram - Backspace or Delete removes it";
        figure.appendChild(this.buildDiagramInspector(figure));
        const holder = document.createElement("div");
        holder.className = "diagram-holder";
        holder.textContent = block.diagram.text;
        // A press on the PICTURE selects the diagram (Backspace or
        // Delete removes it) - the source pane under it is where the
        // caret goes to type. Without this the browser put the caret in
        // that pane, and Backspace edited the code instead of removing
        // the block.
        holder.addEventListener("mousedown", (ev) => {
          ev.preventDefault();
          const root = this.shadowRoot as
            (ShadowRoot & { getSelection?: () => Selection | null }) | null;
          root?.getSelection?.()?.removeAllRanges();
          document.getSelection()?.removeAllRanges();
          // preventScroll: a focus that scrolls would move the picture
          // out from under the double-click that is still arriving.
          figure.focus({ preventScroll: true });
        });
        figure.appendChild(holder);
        // The SOURCE is on the page, under its picture - like every
        // other code block - not in the bar. It shows with the bar
        // (the one inspector contract: click the figure to reveal) and
        // is an editable island, so typing redraws the picture
        // (spec: docs/specs/diagram-editors.md).
        const pre = document.createElement("pre");
        pre.className = "folio-code diagram-source";
        pre.contentEditable = "true";
        pre.title = "The diagram's mermaid source - type to change the picture";
        // Focus is the reliable signal in both engines (WebKitGTK's
        // keydown targets the article, so a key cannot ask its own
        // target whether it belongs to the pane).
        pre.addEventListener("focusin", () => {
          this.lastSource = pre;
        });
        pre.addEventListener("focusout", () => {
          if (this.lastSource === pre) this.lastSource = null;
        });
        const code = document.createElement("code");
        code.textContent = block.diagram.text;
        pre.appendChild(code);
        figure.appendChild(pre);
        this.lazyFigure(figure);
        return figure;
      }
      case "math": {
        const figure = document.createElement("figure");
        figure.className = "folio-math";
        figure.dataset.blockIndex = String(idx);
        figure.contentEditable = "false";
        figure.appendChild(this.buildMathInspector(figure, idx));
        const holder = document.createElement("div");
        holder.className = "math-holder";
        figure.appendChild(holder);
        this.lazyFigure(figure);
        return figure;
      }
      case "image": {
        return this.renderImage(block, idx);
      }
      case "audio": {
        return this.renderAudio(block, idx);
      }
      case "flashcards": {
        return this.renderFlashcards(block, idx);
      }
      case "motion": {
        return this.renderMotion(block, idx);
      }
      case "kanban": {
        return this.renderKanban(block, idx);
      }
      case "chart": {
        const figure = document.createElement("figure");
        figure.dataset.blockIndex = String(idx);
        figure.dataset.chartSource = block.chart.source;
        if (block.chart.id) figure.dataset.chartId = block.chart.id;
        // Generated output: the SVG and caption never swallow
        // typed text; the inspector inputs are their own region.
        figure.contentEditable = "false";
        figure.appendChild(this.buildChartInspector(figure, block));
        // Cross-filter chips (spec: docs/specs/cross-filtering.md):
        // the active filters for this chart's source, one chip each.
        const chips = document.createElement("div");
        chips.className = "crossfilter-chips";
        figure.appendChild(chips);
        // Capture phase: a mark click selects and must NOT also open
        // the inspector (plain figure clicks still do).
        figure.addEventListener(
          "click",
          (ev) => {
            const mark = (ev.target as Element).closest?.("[data-cat]");
            if (!mark) return;
            // A Gantt drag's release lands as a click on the bar it
            // moved (docs/specs/interactive-figures.md): it is a
            // reschedule, not a category selection.
            const h = (ev.target as Element).closest?.(".chart-holder");
            if (h?.hasAttribute?.("data-gantt-dragged")) {
              h.removeAttribute("data-gantt-dragged");
              return;
            }
            this.toggleCrossFilter(
              block,
              String(mark.getAttribute("data-cat") ?? ""),
            );
            ev.preventDefault();
            ev.stopPropagation();
          },
          true,
        );
        const holder = document.createElement("div");
        holder.className = "chart-holder";
        // A chart whose values can be read is reachable by Tab before it
        // has drawn (lazy figures draw near the viewport): focusing it
        // draws it, and the readout follows (attachReadout).
        if (["bar", "line", "area"].includes(block.chart.type)) {
          holder.dataset.readable = "1";
          holder.tabIndex = 0;
        }
        figure.appendChild(holder);
        if (block.chart.caption) {
          const cap = document.createElement("figcaption");
          cap.textContent = block.chart.caption;
          figure.appendChild(cap);
        }
        // Figures drawn from personal-use data carry its terms too.
        const from = this.doc?.blocks.find(
          (b) => b.kind === "table" && b.table.id === block.chart.source,
        );
        if (from?.kind === "table" && from.table.licence === "personal-use") {
          const note = document.createElement("div");
          note.className = "folio-table-source";
          note.contentEditable = "false";
          note.appendChild(personalMark(false));
          figure.appendChild(note);
        }
        this.lazyFigure(figure);
        return figure;
      }
      case "comment": {
        // A review comment (spec: docs/specs/comments.md): an aside,
        // never editable prose - but its body is its own editable
        // island so the comment text can be typed in place.
        const c = block.comment;
        const aside = document.createElement("aside");
        aside.className = "folio-comment" + (c.resolved ? " resolved" : "");
        aside.contentEditable = "false";
        aside.dataset.blockIndex = String(idx);
        aside.dataset.commentId = c.id;
        aside.addEventListener("click", () => {
          this.activeCommentId = c.id;
        });
        const head = document.createElement("div");
        head.className = "folio-comment-head";
        // The author name is a button: clicking it opens the host's
        // author dialog (spec: docs/specs/comments.md, "Setting the
        // author") - a native way to set the name, no Markdown needed.
        const who = document.createElement("button");
        who.type = "button";
        who.className = "folio-comment-author";
        who.textContent = c.author ?? "";
        who.title = "Change the name on new comments";
        who.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (this.onEditAuthor) this.onEditAuthor(c.author);
          else this.status("Comments are not wired up in this host");
        });
        head.appendChild(who);
        if (c.created) {
          const when = document.createElement("span");
          when.className = "folio-comment-date";
          when.textContent = c.created;
          head.appendChild(when);
        }
        if (c.resolved) {
          const badge = document.createElement("span");
          badge.className = "folio-comment-badge";
          badge.textContent = "resolved";
          head.appendChild(badge);
        }
        const resolveBtn = document.createElement("button");
        resolveBtn.type = "button";
        resolveBtn.className = "folio-comment-resolve";
        resolveBtn.textContent = c.resolved ? "Reopen" : "Resolve";
        resolveBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.setCommentResolved(c.id, !c.resolved);
        });
        head.appendChild(resolveBtn);
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "folio-comment-delete";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.deleteComment(c.id);
        });
        head.appendChild(delBtn);
        aside.appendChild(head);
        if (c.quote) {
          const q = document.createElement("div");
          q.className = "folio-comment-quote";
          q.textContent = c.quote;
          aside.appendChild(q);
        }
        const body = document.createElement("div");
        body.className = "folio-comment-body";
        body.contentEditable = "true";
        body.dataset.placeholder = "Type the comment…";
        body.innerHTML = inlineMarkdownToHtml(c.text, this.inlineOpts());
        aside.appendChild(body);
        return aside;
      }
      case "toc": {
        // Filled in by renderContents (it needs the whole document).
        const nav = document.createElement("nav");
        nav.className = "folio-toc";
        nav.contentEditable = "false";
        nav.setAttribute("aria-label", "Contents");
        nav.dataset.blockIndex = String(idx);
        return nav;
      }
      case "page": {
        // A print page section (spec: docs/specs/print.md, "Page
        // sections"): an invisible placeholder on screen; in print a
        // zero-height forced page break that starts the section.
        // Classified "figure", so Enter/ArrowDown/click-below all
        // behave (block-schema.md).
        const mark = document.createElement("div");
        mark.className = "folio-pagemark";
        mark.contentEditable = "false";
        mark.dataset.blockIndex = String(idx);
        mark.dataset.pageId = block.page.id;
        return mark;
      }
      case "footnotes": {
        // The definitions stay where the author wrote them in the
        // file; on the page they are gathered into the Notes section
        // at the end (renderNotes), so here the block is a hidden
        // placeholder that keeps the block indexes 1:1.
        const el = document.createElement("aside");
        el.className = "folio-fndefs";
        el.hidden = true;
        el.contentEditable = "false";
        el.dataset.blockIndex = String(idx);
        return el;
      }
      default: {
        const el = document.createElement("p");
        el.dataset.blockIndex = String(idx);
        return el;
      }
    }
  }

  /**
   * Insert a footnote at the caret (spec: docs/specs/footnotes.md): a
   * numbered reference in the text and an empty note at the end, with
   * the caret in the note. Returns why it could not, or null.
   */
  insertFootnote(): string | null {
    if (!this.doc) return "No document";
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const at = this.caretPoint();
    const el =
      at && (at.node instanceof Element ? at.node : at.node.parentElement);
    const block = el?.closest?.("article.folio-doc > p, article.folio-doc li");
    if (!host || !at || !block || el?.closest(".folio-notes")) {
      return "Put the cursor in a paragraph or list item first";
    }
    // The next free label: 1, 2, 3...
    const used = new Set<string>(this.footnoteOrder(host));
    for (const b of this.doc.blocks) {
      if (b.kind === "footnotes") for (const n of b.notes) used.add(n.label);
    }
    let n = 1;
    while (used.has(String(n))) n += 1;
    const label = String(n);
    const tpl = document.createElement("template");
    tpl.innerHTML = inlineMarkdownToHtml(`[^${label}]`);
    const sup = tpl.content.firstChild;
    if (!sup) return "Could not insert the footnote";
    this.plainSpaceBefore(at);
    const range = document.createRange();
    range.setStart(at.node, at.offset);
    range.collapse(true);
    range.insertNode(sup);
    this.syncFromDom();
    // The definition joins a footnote block at the very end, or starts
    // one there - where GitHub-style documents keep their notes.
    const last = this.doc.blocks[this.doc.blocks.length - 1];
    if (last?.kind === "footnotes") last.notes.push({ label, text: "" });
    else
      this.doc.blocks.push({ kind: "footnotes", notes: [{ label, text: "" }] });
    this.render();
    this.emitChange("insert");
    const text = this.shadowRoot?.querySelector<HTMLElement>(
      `section.folio-notes li[data-fn="${CSS.escape(label)}"] .fn-text`,
    );
    if (text) {
      text.scrollIntoView({ behavior: "smooth", block: "center" });
      text.focus();
      this.setCaret(text, 0);
    }
    return null;
  }

  /**
   * The current selection as a Range inside the shadow root, or null.
   * WebKitGTK has no ShadowRoot.getSelection, so fall back to composed
   * ranges - the same rule as caretPoint (docs/specs/comments.md uses
   * this for the quote).
   */
  private selectionRange(): Range | null {
    const root = this.shadowRoot as
      (ShadowRoot & { getSelection?: () => Selection | null }) | null;
    if (!root) return null;
    if (typeof root.getSelection === "function") {
      const sel = root.getSelection();
      return sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    }
    const ds = document.getSelection() as
      | (Selection & { getComposedRanges?: (...a: unknown[]) => StaticRange[] })
      | null;
    if (!ds?.getComposedRanges) return null;
    let ranges: StaticRange[] = [];
    try {
      ranges = ds.getComposedRanges({ shadowRoots: [root] });
    } catch {
      try {
        ranges = ds.getComposedRanges(root);
      } catch {
        return null;
      }
    }
    const r = ranges[0];
    if (!r || !root.contains(r.startContainer)) return null;
    const range = document.createRange();
    range.setStart(r.startContainer, r.startOffset);
    range.setEnd(r.endContainer, r.endOffset);
    return range;
  }

  /** The block index a DOM node belongs to, or null. */
  private blockIndexOf(node: Node | null): number | null {
    const el = node instanceof Element ? node : node?.parentElement;
    const holder = el?.closest?.("[data-block-index]");
    if (!holder) return null;
    const idx = Number((holder as HTMLElement).dataset.blockIndex);
    return Number.isInteger(idx) ? idx : null;
  }

  /** The anchor id of a block: its directive id, or a heading's slug. */
  private anchorOfBlock(block: Doc["blocks"][number]): string | undefined {
    switch (block.kind) {
      case "table":
        return block.table.id;
      case "chart":
        return block.chart.id;
      case "diagram":
        return block.diagram.id;
      case "image":
        return block.image.id;
      case "audio":
        return block.audio.id;
      case "flashcards":
        return block.flashcards.id;
      case "motion":
        return block.motion.id;
      case "heading":
        return headingSlug(block.text);
      default:
        return undefined;
    }
  }

  private nextCommentId(): string {
    let n = 0;
    for (const b of this.doc?.blocks ?? []) {
      if (b.kind === "comment") {
        const m = /^c-(\d+)$/.exec(b.comment.id);
        if (m) n = Math.max(n, Number(m[1] ?? 0));
      }
    }
    return `c-${String(n + 1)}`;
  }

  /**
   * Add a comment at the caret/selection (spec: docs/specs/comments.md):
   * a selection becomes the quote and anchors to its block; no
   * selection anchors to the current block with an empty quote. The
   * comment block lands right after the anchor block (document-level
   * comments at the end). Returns why it could not, or null.
   */
  /** Stash the current selection (call before opening a modal: that
   *  clears the shadow selection). Collapsed clears any stash. */
  stashSelection(): void {
    const range = this.selectionRange();
    if (!range || range.collapsed) {
      this.stashedSelection = null;
      return;
    }
    this.stashedSelection = {
      anchorIdx: this.blockIndexOf(range.commonAncestorContainer),
      quote: range.toString().replace(/\s+/g, " ").trim().slice(0, 200),
    };
  }

  insertComment(author: string): string | null {
    if (!this.doc) return "No document";
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (!host) return "No document";
    const range = this.selectionRange();
    const node =
      range?.commonAncestorContainer ??
      this.caretPoint()?.node ??
      this.savedCaret?.node ??
      null;
    let idx = this.blockIndexOf(node);
    let quote: string | undefined;
    if (range && !range.collapsed) {
      const q = range.toString().replace(/\s+/g, " ").trim().slice(0, 200);
      if (q !== "") quote = q;
    } else if (this.stashedSelection) {
      // Run from the palette: the selection was stashed at open.
      if (this.stashedSelection.anchorIdx !== null)
        idx = this.stashedSelection.anchorIdx;
      if (this.stashedSelection.quote !== "")
        quote = this.stashedSelection.quote;
      this.stashedSelection = null;
    }
    if (idx === null) return "Put the cursor in the document first";
    const at = idx;
    const block = this.doc.blocks[at];
    if (!block) {
      return "Put the cursor in the document first";
    }
    // Prose and lists have no id of their own: they anchor to the
    // nearest preceding heading's slug, and the highlight searches
    // that whole section (renderCommentMarks).
    let anchor = this.anchorOfBlock(block);
    if (anchor === undefined) {
      for (let j = at; j >= 0; j--) {
        const b = this.doc.blocks[j];
        if (b?.kind === "heading") {
          anchor = headingSlug(b.text);
          break;
        }
      }
    }
    const comment: Comment = {
      id: this.nextCommentId(),
      ...(anchor !== undefined ? { anchor } : {}),
      ...(quote !== undefined ? { quote } : {}),
      author,
      created: new Date().toISOString().slice(0, 10),
      text: "",
    };
    this.doc.blocks.splice(at + 1, 0, { kind: "comment", comment });
    this.activeCommentId = comment.id;
    this.render();
    this.emitChange("insert");
    const body = this.shadowRoot?.querySelector<HTMLElement>(
      `aside.folio-comment[data-comment-id="${CSS.escape(comment.id)}"] .folio-comment-body`,
    );
    if (body) this.setCaret(body, 0);
    return null;
  }

  /** Resolve or reopen a comment block (spec: docs/specs/comments.md). */
  setCommentResolved(id: string, resolved: boolean): string | null {
    if (!this.doc) return "No document";
    const b = this.doc.blocks.find(
      (b) => b.kind === "comment" && b.comment.id === id,
    );
    if (!b || b.kind !== "comment") return "No such comment";
    if (resolved) b.comment.resolved = true;
    else delete b.comment.resolved;
    this.render();
    this.emitChange("comment");
    return null;
  }

  /** Delete a comment block (spec: docs/specs/comments.md). */
  deleteComment(id: string): string | null {
    if (!this.doc) return "No document";
    const at = this.doc.blocks.findIndex(
      (b) => b.kind === "comment" && b.comment.id === id,
    );
    if (at < 0) return "No such comment";
    this.doc.blocks.splice(at, 1);
    if (this.activeCommentId === id) this.activeCommentId = null;
    this.render();
    this.emitChange("comment");
    return null;
  }

  /** Rename the author on every comment written under `from` (spec:
   *  docs/specs/comments.md, "Setting the author"): saving a new author
   *  name also updates the existing comments stamped with the old one,
   *  as one undoable change. Returns how many were renamed. */
  renameCommentAuthor(from: string, to: string): number {
    if (!this.doc) return 0;
    let n = 0;
    for (const b of this.doc.blocks) {
      if (b.kind === "comment" && (b.comment.author ?? "") === from) {
        b.comment.author = to;
        n += 1;
      }
    }
    if (n > 0) {
      this.render();
      this.emitChange("comment");
    }
    return n;
  }

  /** The comment the palette's Resolve/Delete comment commands act on. */
  get activeComment(): string | null {
    return this.activeCommentId;
  }

  /**
   * Highlight each comment's quote inside its anchor block (spec:
   * docs/specs/comments.md). Best effort: the quote is marked when it
   * sits in a single text node; the comment's own quote chip always
   * shows it. Runs on full renders only, never under the caret.
   */
  private renderCommentMarks(host: Element): void {
    if (!this.doc) return;
    for (const block of this.doc.blocks) {
      if (block.kind !== "comment") continue;
      const c = block.comment;
      if (!c.anchor || !c.quote) continue;
      const aIdx = this.doc.blocks.findIndex(
        (b) => this.anchorOfBlock(b) === c.anchor,
      );
      if (aIdx < 0) continue;
      const els = Array.from(
        host.querySelectorAll<HTMLElement>(":scope > [data-block-index]"),
      );
      const startEl = els.find((e) => e.dataset.blockIndex === String(aIdx));
      if (!startEl) continue;
      // A heading anchor covers its whole section (up to the next
      // heading); a directive anchor covers only its own figure.
      let scope: HTMLElement[] = [startEl];
      if (this.doc.blocks[aIdx]?.kind === "heading") {
        const from = els.indexOf(startEl);
        const rest = els.slice(from + 1);
        const stop = rest.find((e) => /^H[1-6]$/.test(e.tagName));
        scope = stop ? els.slice(from, els.indexOf(stop)) : els.slice(from);
      }
      const quote = c.quote.replace(/\s+/g, " ").trim();
      if (!quote) continue;
      let marked = false;
      for (const el of scope) {
        if (marked) break;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode() as Text | null;
        while (node) {
          const raw = node.data ?? "";
          const data = raw.replace(/\u00a0/g, " ");
          const at = data.indexOf(quote);
          // Apply only when normalization changed nothing, so offsets
          // map 1:1 onto the original text node.
          if (at >= 0 && data === raw) {
            const mark = document.createElement("mark");
            mark.className = "folio-comment-mark";
            mark.dataset.commentId = c.id;
            const range = document.createRange();
            range.setStart(node, at);
            range.setEnd(node, at + quote.length);
            range.surroundContents(mark);
            mark.addEventListener("click", () => {
              this.activeCommentId = c.id;
              this.shadowRoot
                ?.querySelector(
                  `aside.folio-comment[data-comment-id="${CSS.escape(c.id)}"]`,
                )
                ?.scrollIntoView({ behavior: "smooth", block: "center" });
            });
            marked = true;
            break;
          }
          node = walker.nextNode() as Text | null;
        }
      }
    }
  }

  /**
   * Cross-reference targets (spec: docs/specs/cross-references.md):
   * every captioned table and figure is numbered in reading order -
   * "Table 2", "Figure 3" - and so is any uncaptioned one a reference
   * names. Headings are targets by their GitHub-style slug.
   */
  private crossRefTargets(
    host: Element,
  ): Map<string, { label: string; el: Element }> {
    const targets = new Map<string, { label: string; el: Element }>();
    if (!this.doc) return targets;
    const referenced = new Set(
      Array.from(host.querySelectorAll<HTMLElement>("a.folio-xref")).map(
        (a) => a.dataset.ref ?? "",
      ),
    );
    let tables = 0;
    let figures = 0;
    const slugs = new Map<string, number>();
    for (const el of Array.from(host.children)) {
      const idx = Number((el as HTMLElement).dataset.blockIndex ?? -1);
      const block = this.doc.blocks[idx];
      if (!block) continue;
      if (block.kind === "heading") {
        let slug = headingSlug(block.text);
        const seen = slugs.get(slug) ?? 0;
        slugs.set(slug, seen + 1);
        if (seen > 0) slug = `${slug}-${String(seen)}`;
        targets.set(`sec:${slug}`, { label: block.text, el });
        continue;
      }
      let kind: "tbl" | "fig" | null = null;
      let id: string | undefined;
      let caption: string | undefined;
      if (block.kind === "table" && !block.table.simple) {
        kind = "tbl";
        id = block.table.id;
        caption = block.table.caption;
      } else if (block.kind === "chart") {
        kind = "fig";
        id = block.chart.id;
        caption = block.chart.caption;
      } else if (block.kind === "motion") {
        kind = "fig";
        id = block.motion.id;
        caption = block.motion.caption;
      } else if (block.kind === "image") {
        kind = "fig";
        id = block.image.id;
        caption = block.image.caption;
      } else if (block.kind === "diagram") {
        kind = "fig";
        id = block.diagram.id;
      }
      if (!kind) continue;
      const named = id !== undefined && referenced.has(`${kind}:${id}`);
      const cap = el.querySelector<HTMLElement>(":scope > figcaption");
      const fig = el as HTMLElement;
      if (!caption && !named) {
        if (cap) delete cap.dataset.label;
        delete fig.dataset.xlabel;
        continue;
      }
      const label =
        kind === "tbl"
          ? `Table ${String(++tables)}`
          : `Figure ${String(++figures)}`;
      if (cap) {
        if (caption) cap.dataset.label = label;
        else delete cap.dataset.label;
      }
      // Referenced but uncaptioned: the number still shows, on its own
      // where a caption would be, so "see Table 2" has a Table 2.
      if (caption && cap) delete fig.dataset.xlabel;
      else fig.dataset.xlabel = label;
      if (id !== undefined) targets.set(`${kind}:${id}`, { label, el });
    }
    return targets;
  }

  /**
   * Fill every table of contents (spec: docs/specs/contents.md): the
   * document's headings, nested by level, each a link that jumps there.
   * A lone H1 is the title, so it is left out; three levels deep.
   */
  private renderContents(host: Element): void {
    if (!this.doc) return;
    const navs = Array.from(
      host.querySelectorAll<HTMLElement>(":scope > nav.folio-toc"),
    );
    if (navs.length === 0) return;
    const heads = this.doc.blocks
      .map((b, i) => ({ b, i }))
      .filter((x) => x.b.kind === "heading") as {
      b: Extract<DocBlock, { kind: "heading" }>;
      i: number;
    }[];
    const h1s = heads.filter((h) => h.b.level === 1).length;
    // A lone H1 is the document's title (also the deck's, when slide
    // rendering is on - H2s are the slides), so it is left out.
    const top = h1s === 1 ? 2 : 1;
    const shown = heads.filter((h) => h.b.level >= top && h.b.level < top + 3);
    const signature = shown
      .map((h) => `${String(h.i)}:${String(h.b.level)}:${h.b.text}`)
      .join("\n");
    for (const nav of navs) {
      if (nav.dataset.signature === signature) continue;
      nav.dataset.signature = signature;
      nav.textContent = "";
      const title = document.createElement("p");
      title.className = "folio-toc-title";
      title.textContent = "Contents";
      nav.appendChild(title);
      if (shown.length === 0) {
        const empty = document.createElement("p");
        empty.className = "folio-toc-empty";
        empty.textContent = "Headings will be listed here.";
        nav.appendChild(empty);
        continue;
      }
      // Nested lists: a deeper heading opens a list inside the last item.
      const root = document.createElement("ol");
      const stack: { level: number; list: HTMLOListElement }[] = [
        { level: top, list: root },
      ];
      for (const h of shown) {
        let current = stack[stack.length - 1];
        while (current && h.b.level < current.level && stack.length > 1) {
          stack.pop();
          current = stack[stack.length - 1];
        }
        if (current && h.b.level > current.level) {
          const parentItem = current.list.lastElementChild ?? current.list;
          const sub = document.createElement("ol");
          parentItem.appendChild(sub);
          stack.push({ level: h.b.level, list: sub });
          current = stack[stack.length - 1];
        }
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.className = "folio-toc-link";
        a.tabIndex = 0;
        a.dataset.target = String(h.i);
        a.textContent = h.b.text;
        li.appendChild(a);
        current?.list.appendChild(li);
      }
      nav.appendChild(root);
    }
  }

  /** Insert a table of contents after the caret's block (or in place
   * of an empty line). */
  insertContents(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const { at, replace } = this.insertionPoint(this.blockIndexAtCaret());
    this.doc.blocks.splice(at, replace, { kind: "toc", marker: "[[_TOC_]]" });
    this.render();
    this.emitChange("insert");
    this.shadowRoot
      ?.querySelector(`article.folio-doc > [data-block-index="${String(at)}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /**
   * Add a speaker note to the caret's slide (spec:
   * docs/specs/slides.md): in slide rendering a slide's note is its
   * TRAILING blockquote, so the note goes to the end of the slide
   * rather than at the caret - the same blockquote mid-slide reads as
   * a pull-quote. A slide that already ends in one has its note
   * already: the caret goes into it instead of stacking a second.
   * Returns why it could not, or null.
   */
  insertSpeakerNotes(): string | null {
    if (!this.doc) return "No document";
    this.adoptPageEdits();
    const blocks = this.doc.blocks;
    const idx = Math.min(this.blockIndexAtCaret(), blocks.length - 1);
    // The slide opens at the nearest H2 above the caret; an H1 above it
    // instead means the caret is in the deck's front matter.
    let start = -1;
    for (let i = idx; i >= 0; i -= 1) {
      const b = blocks[i];
      if (b?.kind !== "heading") continue;
      if (b.level === 2) {
        start = i;
        break;
      }
      if (b.level === 1) break;
    }
    if (start < 0)
      return "Put the cursor on a slide first - a slide starts at a level-2 heading";
    // A slide ends where the next H1 or H2 opens its own section.
    let end = blocks.length;
    for (let i = start + 1; i < blocks.length; i += 1) {
      const b = blocks[i];
      if (b?.kind === "heading" && b.level <= 2) {
        end = i;
        break;
      }
    }
    const tail = blocks[end - 1];
    if (end - 1 > start && tail?.kind === "prose" && /^>\s?/.test(tail.text)) {
      this.caretIntoBlock(end - 1, true);
      return null;
    }
    blocks.splice(end, 0, { kind: "prose", text: ">" });
    this.render();
    this.emitChange("insert");
    this.caretIntoBlock(end, false);
    return null;
  }

  /** The block element for model index `idx`. Slide wrappers exist only
   * while a deck plays (and are presentational), so read through them. */
  private blockElementAt(idx: number): HTMLElement | null {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (!host) return null;
    for (const child of Array.from(host.children)) {
      const el = child as HTMLElement;
      const blocks = el.classList.contains("folio-slide")
        ? Array.from(el.children)
        : [el];
      for (const b of blocks) {
        if ((b as HTMLElement).dataset.blockIndex === String(idx))
          return b as HTMLElement;
      }
    }
    return null;
  }

  /** Focus block `idx` with the caret at its start, or at its end. */
  private caretIntoBlock(idx: number, atEnd: boolean): void {
    const el = this.blockElementAt(idx);
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    (host as HTMLElement | null)?.focus({ preventScroll: true });
    let node: Node = el;
    if (atEnd) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t; t = walker.nextNode()) node = t;
    }
    if (!atEnd) this.setCaret(el, 0);
    else
      this.setCaret(
        node,
        node === el ? el.childNodes.length : (node.textContent ?? "").length,
      );
    this.trackCaret();
  }

  /** Number the captions and fill in every cross-reference. */
  private renderCrossRefs(host: Element): void {
    this.renderContents(host);
    this.renderCitations(host);
    const targets = this.crossRefTargets(host);
    for (const a of Array.from(
      host.querySelectorAll<HTMLElement>("a.folio-xref"),
    )) {
      const ref = a.dataset.ref ?? "";
      const t = targets.get(ref);
      const kind = ref.split(":")[0];
      const noun =
        kind === "tbl" ? "table" : kind === "fig" ? "figure" : "section";
      a.textContent = t ? t.label : `${noun} ?`;
      a.classList.toggle("folio-xref-missing", !t);
      a.title = t
        ? `Go to ${t.label}`
        : `No ${noun} with the id "${ref.slice(ref.indexOf(":") + 1)}"`;
    }
  }

  /** Every target a reference can name, for the "Cross-reference" picker. */
  crossRefChoices(): { ref: string; label: string; caption: string }[] {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (!host || !this.doc) return [];
    const out: { ref: string; label: string; caption: string }[] = [];
    // A lone H1 is the document's title - nothing to refer to.
    const h1s = this.doc.blocks.filter(
      (b) => b.kind === "heading" && b.level === 1,
    );
    const title = h1s.length === 1 ? h1s[0] : undefined;
    for (const [ref, t] of this.crossRefTargets(host)) {
      if (ref.startsWith("sec:")) {
        const idx = Number((t.el as HTMLElement).dataset.blockIndex ?? -1);
        if (!t.label.trim() || this.doc.blocks[idx] === title) continue;
      }
      const cap =
        t.el.querySelector(":scope > figcaption")?.textContent?.trim() ?? "";
      out.push({
        ref,
        label: t.label,
        caption: ref.startsWith("sec:") ? "" : cap,
      });
    }
    return out;
  }

  /** Insert `@kind:id` at the caret. Returns why it could not, or null. */
  insertCrossRef(ref: string): string | null {
    return this.insertInlineAtom(`@${ref}`, "a.folio-xref", "reference");
  }

  /**
   * Insert an inline atom (a cross-reference, a citation) written as
   * `markdown` at the caret. Returns why it could not, or null.
   */
  private insertInlineAtom(
    markdown: string,
    selector: string,
    what: string,
  ): string | null {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    let at = this.caretPoint();
    const el =
      at && (at.node instanceof Element ? at.node : at.node.parentElement);
    if (
      !host ||
      !at ||
      !el?.closest?.("article.folio-doc > p, article.folio-doc li")
    ) {
      return "Put the cursor in a paragraph or list item first";
    }
    const tpl = document.createElement("template");
    tpl.innerHTML = inlineMarkdownToHtml(
      ` ${markdown}`,
      this.inlineOpts(),
    ).trimStart();
    const node = tpl.content.querySelector(selector);
    if (!node) return `Could not insert the ${what}`;
    this.plainSpaceBefore(at);
    // A reference needs a space (or opening punctuation) before it:
    // `Compare@tbl:b` would not read as one when the file is reopened.
    if (at.node.nodeType === Node.TEXT_NODE && at.offset > 0) {
      const prev = (at.node as Text).data[at.offset - 1] ?? "";
      if (/[^\s([{"'“‘]/.test(prev)) {
        (at.node as Text).insertData(at.offset, " ");
        at = { ...at, offset: at.offset + 1 };
      }
    }
    const range = document.createRange();
    range.setStart(at.node, at.offset);
    range.collapse(true);
    range.insertNode(node);
    range.setStartAfter(node);
    // ...and a space after it when a word follows: `[@a]compute`.
    const next = node.nextSibling;
    if (
      next?.nodeType === Node.TEXT_NODE &&
      /^[\p{L}\p{N}]/u.test((next as Text).data)
    ) {
      (next as Text).insertData(0, " ");
    }
    this.syncFromDom();
    this.renderCrossRefs(host);
    this.emitChange("insert");
    this.setCaret(
      node.parentNode ?? host,
      Array.from(node.parentNode?.childNodes ?? []).indexOf(node as ChildNode) +
        1,
    );
    return null;
  }

  /* --- Citations (spec: docs/specs/citations.md, ADR-0028) --- */

  private bibCache: {
    text: string;
    bib: Bibliography;
    keys: ReadonlySet<string>;
  } | null = null;

  /** The document's bibliography: every ```bibtex block, the first
   * definition of a key winning. Cached on the blocks' text. */
  private bibliography(): { bib: Bibliography; keys: ReadonlySet<string> } {
    const blocks = (this.doc?.blocks ?? []).filter(
      (b): b is CodeBlock => b.kind === "code" && isBibLang(b.lang),
    );
    const text = blocks.map((b) => b.text).join("\n\u0000\n");
    if (this.bibCache?.text !== text) {
      const entries: Bibliography["entries"] = [];
      const errors: string[] = [];
      const seen = new Set<string>();
      for (const b of blocks) {
        const one = parseBibtex(b.text);
        errors.push(...one.errors);
        for (const e of one.entries) {
          if (seen.has(e.key)) continue;
          seen.add(e.key);
          entries.push(e);
        }
      }
      this.bibCache = { text, bib: { entries, errors }, keys: seen };
    }
    return this.bibCache;
  }

  /** Inline conversion knows the bibliography's keys (a bare @key). */
  private inlineOpts(): InlineOptions {
    return { citeKeys: this.bibliography().keys };
  }

  private citeFormat: Formatted | null = null;

  /**
   * Fill every citation ("(Knuth, 1984)" / "[2]") in reading order -
   * footnotes included - and redraw the reference lists to match.
   */
  private renderCitations(host: Element): void {
    if (!this.doc) return;
    const style = themeFromDoc(this.doc).citationStyle;
    const { bib } = this.bibliography();
    const atoms = Array.from(
      host.querySelectorAll<HTMLElement>("span.folio-cite"),
    ).map((a) => ({ a, c: parseCitation(a.dataset.cite ?? "") }));
    const clusters = atoms
      .map((x) => x.c)
      .filter((c): c is Cluster => c !== null);
    const f = formatBibliography(bib.entries, citedKeys(clusters), style);
    this.citeFormat = f;
    const runsByKey = new Map(f.entries.map((e) => [e.entry.key, e.runs]));
    for (const { a, c } of atoms) {
      if (!c) continue;
      const r = formatCitation(c, f, style);
      a.textContent = r.text;
      a.classList.toggle("folio-cite-missing", r.missing.length > 0);
      a.title = r.missing.length
        ? `No reference with the key ${r.missing.map((k) => `"${k}"`).join(", ")} - add it to the bibliography`
        : c.items.map((i) => runsText(runsByKey.get(i.key) ?? [])).join("\n");
    }
    for (const fig of Array.from(
      host.querySelectorAll<HTMLElement>("figure.folio-drawn"),
    )) {
      if (isBibLang(fig.dataset.lang)) this.drawReferences(fig, f, style);
    }
  }

  /** Formatted runs as DOM: italics, and links that open outside. */
  private runsToDom(runs: Run[], into: HTMLElement): void {
    for (const r of runs) {
      if (r.link) {
        const a = document.createElement("a");
        a.href = r.link;
        a.textContent = r.text;
        into.appendChild(a);
      } else if (r.em) {
        const i = document.createElement("i");
        i.textContent = r.text;
        into.appendChild(i);
      } else {
        into.appendChild(document.createTextNode(r.text));
      }
    }
  }

  /**
   * A bibliography block's picture: the cited entries it defines,
   * formatted; on screen only, the entries not cited yet and anything
   * the BibTeX reader could not read.
   */
  private drawReferences(
    figure: HTMLElement,
    f: Formatted,
    style: string,
  ): void {
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    const view = figure.querySelector<HTMLElement>(".code-view");
    if (!code || !view) return;
    const own = parseBibtex(this.codeText(code));
    const sig = JSON.stringify([
      style,
      own,
      f.entries.map((e) => [e.entry.key, e.label, runsText(e.runs)]),
    ]);
    if (view.dataset.sig === sig) return;
    view.dataset.sig = sig;
    view.textContent = "";
    view.classList.remove("drawn-error");
    // The list is the content now, not an image of it.
    view.removeAttribute("role");
    view.removeAttribute("aria-label");
    const mine = new Set(own.entries.map((e) => e.key));
    const listed = f.entries.filter((e) => mine.has(e.entry.key));
    const ol = document.createElement("ol");
    ol.className = `folio-refs folio-refs-${style}`;
    const fill = (
      list: HTMLOListElement,
      items: Formatted["entries"],
    ): void => {
      for (const e of items) {
        const li = document.createElement("li");
        li.dataset.key = e.entry.key;
        if (e.label) {
          const lab = document.createElement("span");
          lab.className = "ref-label";
          lab.textContent = e.label;
          li.appendChild(lab);
        }
        const text = document.createElement("span");
        text.className = "ref-text";
        this.runsToDom(e.runs, text);
        li.appendChild(text);
        list.appendChild(li);
      }
    };
    fill(ol, listed);
    if (listed.length) view.appendChild(ol);
    const cited = new Set(f.entries.map((e) => e.entry.key));
    const waiting = own.entries.filter((e) => !cited.has(e.key));
    if (!own.entries.length && !own.errors.length) {
      const p = document.createElement("p");
      p.className = "folio-refs-note";
      p.textContent =
        "No references yet - click here and paste BibTeX (Google Scholar, Zotero and journals all export it).";
      view.appendChild(p);
    } else if (waiting.length) {
      // On screen only: what is ready to cite, formatted, so a paste
      // can be checked before anything cites it.
      const p = document.createElement("p");
      p.className = "folio-refs-note";
      p.textContent = listed.length
        ? "Not cited yet (not printed):"
        : "Nothing cited yet - Insert › Citation to cite these (not printed until cited):";
      view.appendChild(p);
      const rest = document.createElement("ol");
      rest.className = "folio-refs folio-refs-author-date folio-refs-uncited";
      fill(
        rest,
        formatBibliography(
          waiting,
          waiting.map((e) => e.key),
          "author-date",
        ).entries,
      );
      view.appendChild(rest);
    }
    for (const err of own.errors) {
      const p = document.createElement("p");
      p.className = "folio-refs-error";
      p.textContent = `BibTeX: ${err}`;
      view.appendChild(p);
    }
  }

  /**
   * A bibliography's header says where BibTeX comes from; a click on
   * the list puts the caret at the end of the source, ready for a
   * paste; and a paste into the untouched example entry replaces it.
   */
  private attachBibliographyEditing(
    figure: HTMLElement,
    bar: HTMLElement,
  ): void {
    const hint = document.createElement("span");
    hint.className = "insp-hint";
    hint.textContent =
      "Paste BibTeX from Google Scholar (Cite › BibTeX), Zotero or a journal";
    bar.append(hint);
    const code = (): HTMLElement | null =>
      figure.querySelector<HTMLElement>("pre.folio-code > code");
    figure.addEventListener("click", (ev) => {
      const t = ev.target as Element;
      if (t.closest("pre.folio-code, .folio-inspector, a")) return;
      const c = code();
      if (c) this.setCaret(c, c.childNodes.length);
    });
    figure.addEventListener("paste", (ev) => {
      const idx = Number(figure.dataset.blockIndex ?? -1);
      const block = this.doc?.blocks[idx];
      const text = ev.clipboardData?.getData("text/plain") ?? "";
      if (
        block?.kind !== "code" ||
        block.text !== BIBTEX_STARTER ||
        !text.includes("@")
      ) {
        return;
      }
      ev.preventDefault();
      block.text = text.trim();
      this.render();
      this.emitChange("insert");
      this.shadowRoot
        ?.querySelector(`[data-block-index="${String(idx)}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
  }

  /** Every reference a citation can name, for the "Cite" picker. */
  citationChoices(): { key: string; label: string; title: string }[] {
    return this.bibliography().bib.entries.map((e) => {
      const who = e.authors[0]?.family ?? e.editors[0]?.family ?? "";
      return {
        key: e.key,
        label: [who, e.fields.year].filter(Boolean).join(" ") || e.key,
        title: e.fields.title ?? "",
      };
    });
  }

  /**
   * Insert `[@key]` at the caret - or, right after another bracketed
   * citation, add to it: `[@a; @b]` reads "(A, 2001; B, 2002)", where
   * two would read "(A, 2001)(B, 2002)". Returns why it could not, or
   * null.
   */
  insertCitation(key: string, locator = ""): string | null {
    const item = `@${key}${locator ? `, ${locator}` : ""}`;
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const at = this.caretPoint();
    let prev: Node | null = null;
    if (at) {
      if (at.node.nodeType === Node.TEXT_NODE) {
        const before = (at.node as Text).data.slice(0, at.offset);
        if (!before.trim()) prev = at.node.previousSibling;
      } else {
        prev = at.node.childNodes[at.offset - 1] ?? null;
      }
    }
    const cite =
      prev instanceof HTMLElement &&
      prev.matches("span.folio-cite:not(.folio-cite-narrative)")
        ? prev
        : null;
    const source = cite?.dataset.cite ?? "";
    if (host && cite && source.endsWith("]")) {
      cite.dataset.cite = `${source.slice(0, -1)}; ${item}]`;
      this.syncFromDom();
      this.renderCrossRefs(host);
      this.emitChange("insert");
      const parent = cite.parentNode ?? host;
      this.setCaret(
        parent,
        Array.from(parent.childNodes).indexOf(cite as ChildNode) + 1,
      );
      return null;
    }
    return this.insertInlineAtom(`[${item}]`, "span.folio-cite", "citation");
  }

  /**
   * Insert a bibliography: a "References" heading and a ```bibtex block
   * with one real entry to show the shape, at the end of the document
   * (before the footnotes). With one already there, go to it instead.
   */
  insertBibliography(): string | null {
    if (!this.doc) return null;
    const existing = this.doc.blocks.findIndex(
      (b) => b.kind === "code" && isBibLang(b.lang),
    );
    if (existing >= 0) {
      this.shadowRoot
        ?.querySelector(`[data-block-index="${String(existing)}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return "This document already has a bibliography - add entries to it";
    }
    const blocks = this.doc.blocks;
    let at = blocks.length;
    while (at > 0 && blocks[at - 1]?.kind === "footnotes") at--;
    blocks.splice(
      at,
      0,
      { kind: "heading", level: 2, text: "References" },
      { kind: "code", lang: "bibtex", text: BIBTEX_STARTER },
    );
    this.render();
    this.emitChange("insert");
    this.shadowRoot
      ?.querySelector(`[data-block-index="${String(at + 1)}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    return null;
  }

  /**
   * Before inserting an inline atom (a footnote or cross-reference) at
   * a caret: a space typed just before it is a no-break space (the
   * browser keeps a trailing space visible that way, and turns it back
   * only when a LETTER follows) - it must not reach the file.
   */
  private plainSpaceBefore(at: { node: Node; offset: number }): void {
    if (at.node.nodeType !== Node.TEXT_NODE || at.offset === 0) return;
    const t = at.node as Text;
    if (t.data[at.offset - 1] === "\u00a0")
      t.replaceData(at.offset - 1, 1, " ");
  }

  /** The labels referenced in the page, in reading order, each once. */
  private footnoteOrder(host: Element): string[] {
    const seen: string[] = [];
    for (const sup of Array.from(
      host.querySelectorAll<HTMLElement>("sup.folio-fnref"),
    )) {
      const label = sup.dataset.fn ?? "";
      if (label && !seen.includes(label)) seen.push(label);
    }
    return seen;
  }

  private notesSignature = "";

  /**
   * Number the footnote references in reading order and build the
   * Notes section at the end of the page (spec: docs/specs/footnotes.md):
   * one entry per note, in the order first referred to, then any note
   * nothing refers to. A note's text edits in place and writes back to
   * its definition. Rebuilt only when the references change.
   */
  private renderNotes(host: Element, force = false): void {
    if (!this.doc) return;
    const notes = new Map<string, Footnote>();
    for (const b of this.doc.blocks) {
      if (b.kind === "footnotes")
        for (const n of b.notes) notes.set(n.label, n);
    }
    const order = this.footnoteOrder(host);
    for (const label of notes.keys())
      if (!order.includes(label)) order.push(label);
    const number = new Map(order.map((l, i) => [l, i + 1]));
    // The numbers in the text, always (cheap, and refs come and go).
    for (const sup of Array.from(
      host.querySelectorAll<HTMLElement>("sup.folio-fnref"),
    )) {
      const a = sup.querySelector("a");
      const n = number.get(sup.dataset.fn ?? "");
      if (a) a.textContent = n === undefined ? "?" : String(n);
      sup.title = notes.get(sup.dataset.fn ?? "")?.text ?? "No note yet";
    }
    const signature =
      order.join("\u0000") + "|" + [...notes.keys()].join("\u0000");
    const existing = host.querySelector(":scope > section.folio-notes");
    if (!force && existing && signature === this.notesSignature) return;
    this.notesSignature = signature;
    existing?.remove();
    if (order.length === 0) return;
    const section = document.createElement("section");
    section.className = "folio-notes";
    section.contentEditable = "false";
    section.setAttribute("role", "doc-endnotes");
    const title = document.createElement("p");
    title.className = "folio-notes-title";
    title.textContent = "Notes";
    const ol = document.createElement("ol");
    for (const label of order) {
      const li = document.createElement("li");
      li.dataset.fn = label;
      const text = document.createElement("span");
      text.className = "fn-text";
      const note = notes.get(label);
      if (note) {
        text.contentEditable = "true";
        text.innerHTML = inlineMarkdownToHtml(
          note.text.replace(/\n/g, " "),
          this.inlineOpts(),
        );
        text.addEventListener("input", (ev) => {
          // Handled here, whole: the article's input handling re-reads
          // the page and restores ITS caret, which threw note typing
          // into another note.
          ev.stopPropagation();
          note.text = htmlToInlineMarkdown(text.innerHTML).replace(/\n+$/, "");
          const ref = host.querySelector<HTMLElement>(
            `sup.folio-fnref[data-fn="${CSS.escape(label)}"]`,
          );
          if (ref) ref.title = note.text;
          this.emitChange("type");
        });
      } else {
        text.classList.add("fn-missing");
        text.textContent = `No note for [^${label}] yet - add one in the Markdown view.`;
      }
      const back = document.createElement("a");
      back.className = "fn-back";
      back.setAttribute("role", "doc-backlink");
      back.tabIndex = 0;
      back.title = "Back to the text";
      back.textContent = "↩";
      // A no-break space: the ↩ never wraps onto a line of its own.
      li.append(text, "\u00a0", back);
      ol.appendChild(li);
    }
    section.append(title, ol);
    // A note is its own small editor: the article's keyboard handling
    // (block navigation, Enter splitting paragraphs, list keys) must
    // not act on it. Enter does nothing - a note is one paragraph.
    section.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") ev.preventDefault();
      // Home / End within the note's own text: the line ends in the
      // non-editable ↩, and the browser's End jumped past it into the
      // NEXT note.
      if ((ev.key === "End" || ev.key === "Home") && !ev.shiftKey) {
        const text = (ev.target as Element).closest?.(".fn-text");
        if (text) {
          ev.preventDefault();
          if (ev.key === "Home") {
            this.setCaret(text, 0);
          } else {
            const w = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
            let last: Node = text;
            for (let t = w.nextNode(); t; t = w.nextNode()) last = t;
            this.setCaret(
              last,
              last === text
                ? text.childNodes.length
                : (last.textContent ?? "").length,
            );
          }
        }
      }
    });
    section.addEventListener("beforeinput", (ev) => ev.stopPropagation());
    host.appendChild(section);
  }

  /**
   * Jump between a reference and its note (no href: these are not
   * links to follow). Each jump moves the CARET too - to the end of the
   * note, or just after the reference - so typing carries on there; the
   * note jumped to is highlighted for a moment.
   */
  private handleFootnoteClick(ev: MouseEvent): boolean {
    const t = ev.target as Element;
    const host =
      this.shadowRoot?.querySelector<HTMLElement>("article.folio-doc");
    if (!host) return false;
    const ref = t.closest?.("sup.folio-fnref") as HTMLElement | null;
    if (ref) {
      ev.preventDefault();
      const li = host.querySelector<HTMLElement>(
        `section.folio-notes li[data-fn="${CSS.escape(ref.dataset.fn ?? "")}"]`,
      );
      if (!li) return true;
      li.scrollIntoView({ behavior: "smooth", block: "center" });
      li.classList.remove("folio-fn-target");
      void li.offsetWidth; // restart the highlight
      li.classList.add("folio-fn-target");
      const text = li.querySelector<HTMLElement>(
        ".fn-text[contenteditable='true']",
      );
      if (text) {
        text.focus({ preventScroll: true });
        const w = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
        let last: Node = text;
        for (let n = w.nextNode(); n; n = w.nextNode()) last = n;
        this.setCaret(
          last,
          last === text
            ? text.childNodes.length
            : (last.textContent ?? "").length,
        );
      }
      return true;
    }
    const back = t.closest?.("a.fn-back");
    if (back) {
      ev.preventDefault();
      const label =
        (back.closest("li") as HTMLElement | null)?.dataset.fn ?? "";
      const sup = host.querySelector<HTMLElement>(
        `sup.folio-fnref[data-fn="${CSS.escape(label)}"]`,
      );
      if (!sup?.parentNode) return true;
      sup.scrollIntoView({ behavior: "smooth", block: "center" });
      host.focus({ preventScroll: true });
      const parent = sup.parentNode;
      this.setCaret(parent, Array.from(parent.childNodes).indexOf(sup) + 1);
      this.trackCaret();
      return true;
    }
    return false;
  }

  /**
   * A fenced code block (spec: docs/specs/code-blocks.md): a figure
   * holding the code header - an inspector bar with the language
   * picker plus per-language controls (strudel's player, spec:
   * docs/specs/strudel-blocks.md) - and the code body. Unlike the
   * generated figures, the body edits in place like prose, and is
   * syntax-highlighted for supported languages (presentation only;
   * the model reads the body's text back).
   */
  private renderCode(block: CodeBlock, idx: number): HTMLElement {
    const strudel = block.lang === "strudel";
    const jscad = block.lang === "jscad";
    // A compute block is drawn when its fence info binds data -
    // the tag alone never signals execution (ADR-0030).
    const compute =
      block.lang === "python" && parseComputeInfo(block.info) !== null;
    const drawn = isDrawnLang(block.lang);
    const figure = document.createElement("figure");
    figure.className = strudel
      ? "folio-codeblock folio-strudel"
      : compute
        ? "folio-codeblock folio-python folio-compute"
        : drawn
          ? `folio-codeblock folio-drawn folio-${block.lang ?? ""} show-${drawnShow(block.info)}`
          : "folio-codeblock";
    figure.dataset.blockIndex = String(idx);
    if (block.lang !== undefined) figure.dataset.lang = block.lang;
    // The fence info beyond the language rides on the figure, so the
    // DOM -> model sync keeps it (it was dropped on every keystroke).
    if (block.info !== undefined) figure.dataset.info = block.info;
    figure.appendChild(this.buildCodeInspector(figure, block));
    if (drawn) {
      // The DRAWING is the figure (spec: docs/specs/drawn-blocks.md);
      // its code shows only while the header is open.
      const view = document.createElement("div");
      view.className = jscad ? "code-view jscad-view" : "code-view";
      view.contentEditable = "false";
      view.setAttribute("role", "img");
      view.setAttribute(
        "aria-label",
        DRAWN_LANGS[block.lang ?? ""] ?? "drawing",
      );
      view.textContent = "Drawing…";
      if (jscad) this.attachJscadRotate(figure, view);
      figure.appendChild(view);
    }
    const pre = document.createElement("pre");
    pre.className = strudel ? "folio-code strudel-source" : "folio-code";
    if (block.lang !== undefined) pre.dataset.lang = block.lang;
    const code = document.createElement("code");
    code.textContent = block.text;
    pre.appendChild(code);
    figure.appendChild(pre);
    void this.highlightCode(figure);
    if (drawn) this.lazyFigure(figure);
    if (compute) {
      // The block is its code (ADR-0030); one line under it says what
      // the script published, or what went wrong.
      const status = document.createElement("div");
      status.className = "compute-status";
      status.contentEditable = "false";
      status.setAttribute("role", "status");
      status.textContent = "Computing…";
      figure.appendChild(status);
      void this.drawCompute(figure);
    }
    return figure;
  }

  /**
   * A drawn block's Show picker (spec: docs/specs/drawn-blocks.md,
   * "Show"): the drawing (its code on click), the code, or both -
   * written to the fence as `show=`, the drawing never written.
   */
  private buildShowPicker(figure: HTMLElement): HTMLSelectElement {
    const sel = document.createElement("select");
    sel.className = "insp-select code-show";
    sel.title = "What the page shows: the drawing, its code, or both";
    sel.setAttribute("aria-label", "Show");
    for (const [value, label] of [
      ["drawing", "Show: drawing"],
      ["code", "Show: code"],
      ["both", "Show: both"],
    ]) {
      const o = document.createElement("option");
      o.value = value ?? "";
      o.textContent = label ?? "";
      sel.appendChild(o);
    }
    sel.value = drawnShow(figure.dataset.info);
    sel.addEventListener("change", () => {
      const v = sel.value as DrawnShow;
      this.setFenceInfo(figure, "show", v === "drawing" ? null : v);
      figure.classList.remove("show-drawing", "show-code", "show-both");
      figure.classList.add(`show-${v}`);
    });
    return sel;
  }

  /**
   * The palette's "Show code or drawing (or both)": open
   * the header of the drawn block last used and focus its Show picker.
   */
  focusDrawnShow(): string | null {
    const at = this.caretPoint()?.node ?? null;
    const el = at instanceof Element ? at : (at?.parentElement ?? null);
    const figure =
      el?.closest<HTMLElement>("figure.folio-drawn") ??
      (this.lastBlock?.matches("figure.folio-drawn") ? this.lastBlock : null);
    if (!figure?.isConnected) {
      return "Click a drawing first (a 3D model, a Graphviz graph, a chart spec, an SVG, sheet music)";
    }
    const bar = this.barOf(figure);
    if (bar) bar.hidden = false;
    (this.barOf(figure) ?? figure)
      .querySelector<HTMLSelectElement>(".code-show")
      ?.focus();
    return null;
  }

  /** Draw a drawn-language figure from its code (by language). */
  private drawDrawn(figure: HTMLElement): Promise<void> {
    const lang = figure.dataset.lang ?? "";
    if (lang === "jscad") return this.drawJscad(figure);
    if (lang === "dot" || lang === "graphviz") return this.drawGraphviz(figure);
    if (lang === "vega-lite") return this.drawVegaLite(figure);
    if (lang === "svg") return this.drawSvg(figure);
    if (lang === "abc") return this.drawAbc(figure);
    if (isBibLang(lang)) {
      // The model follows the code body on input; the lists follow it.
      const host = figure.closest("article.folio-doc");
      if (host) this.renderCitations(host);
    }
    return Promise.resolve();
  }

  /** Show a drawn figure's error as its content. */
  private drawnError(view: HTMLElement, what: string, e: unknown): void {
    view.textContent = `${what} error: ${e instanceof Error ? e.message : String(e)}`;
    view.classList.add("drawn-error");
  }

  /* --- ABC music (spec: docs/specs/drawn-blocks.md, ADR-0023) --- */

  /** The one music context, made inside a Play click (autoplay). */
  private abcCtx: AudioContext | null = null;
  private abcPlaying: {
    figure: HTMLElement;
    playback: Playback;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;

  /**
   * Engrave ABC notation as a score (abcjs, bundled, lazy) in the
   * theme's ink and fonts. abcjs's own warnings (an unknown symbol, a
   * bar too long) show under the score.
   */
  private async drawAbc(figure: HTMLElement): Promise<void> {
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    const view = figure.querySelector<HTMLElement>(".code-view");
    if (!code || !view || !this.doc) return;
    try {
      const abcjs = (await import("abcjs")).default;
      const theme = themeFromDoc(this.doc);
      const c = theme.colors[this.mode()];
      const font = /^"([^"]+)"/.exec(theme.bodyFont)?.[1] ?? "serif";
      view.textContent = "";
      view.classList.remove("drawn-error");
      const score = document.createElement("div");
      score.className = "abc-score";
      view.appendChild(score);
      const tunes = abcjs.renderAbc(score, this.codeText(code), {
        responsive: "resize",
        add_classes: true,
        foregroundColor: c.ink,
        paddingtop: 4,
        paddingbottom: 4,
        paddingleft: 0,
        paddingright: 0,
        format: {
          titlefont: `"${font}" 17`,
          subtitlefont: `"${font}" 13`,
          composerfont: `"${font}" 12`,
          tempofont: `"${font}" 11`,
          gchordfont: `"${font}" 12`,
          annotationfont: `"${font}" 12`,
          vocalfont: `"${font}" 12`,
          wordsfont: `"${font}" 12`,
        },
      });
      const tune = tunes[0];
      const warnings = (tune?.warnings ?? []).map((w) =>
        String(w).replace(/<[^>]+>/g, ""),
      );
      if (!tune || tune.lines.length === 0) {
        throw new Error(
          warnings[0] ?? "no music found - an ABC tune starts with X: and K:",
        );
      }
      if (warnings.length > 0) {
        const warn = document.createElement("div");
        warn.className = "abc-warnings";
        warn.textContent = `Music warning: ${warnings.join("; ")}`;
        view.appendChild(warn);
      }
    } catch (e) {
      this.drawnError(view, "Music", e);
    }
  }

  /** Play / Stop in a score's header: folio's offline synth. */
  private buildAbcControls(figure: HTMLElement): HTMLElement[] {
    const play = document.createElement("button");
    play.type = "button";
    play.className = "insp-select abc-play";
    play.textContent = PLAY_LABEL;
    const stop = document.createElement("button");
    stop.type = "button";
    stop.className = "insp-select abc-stop";
    stop.textContent = "■ Stop";
    stop.disabled = true;
    play.addEventListener("click", () => {
      // The context is created and resumed INSIDE the click: WebKit's
      // autoplay policy only lets a gesture start audio.
      if (this.abcCtx === null) {
        try {
          this.abcCtx = new AudioContext();
        } catch {
          return;
        }
      }
      void this.abcCtx.resume();
      const ctx = this.abcCtx;
      const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
      if (!code) return;
      void import("abcjs").then(({ default: abcjs }) => {
        this.stopAbc();
        const tune = abcjs.parseOnly(this.codeText(code))[0];
        if (!tune) return;
        const audio = tune.setUpAudio({}) as {
          tempo: number;
          tracks: Parameters<typeof notesFromAbc>[0];
        };
        const playback = playNotes(
          ctx,
          notesFromAbc(audio.tracks, audio.tempo),
        );
        play.textContent = PLAYING_LABEL;
        stop.disabled = false;
        figure.dataset.playing = "true";
        const timer = setTimeout(
          () => this.stopAbc(),
          playback.length * 1000 + 200,
        );
        this.abcPlaying = { figure, playback, timer };
      });
    });
    stop.addEventListener("click", () => this.stopAbc());
    return [play, stop];
  }

  private stopAbc(): void {
    const p = this.abcPlaying;
    if (!p) return;
    clearTimeout(p.timer);
    p.playback.stop();
    delete p.figure.dataset.playing;
    const root = this.barOf(p.figure) ?? p.figure;
    const btn = root.querySelector<HTMLElement>(".abc-play");
    if (btn) btn.textContent = PLAY_LABEL;
    const stopBtn = root.querySelector<HTMLButtonElement>(".abc-stop");
    if (stopBtn) stopBtn.disabled = true;
    this.abcPlaying = null;
  }

  /** Insert a starter tune after the caret's block. */
  insertAbc(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const { at, replace } = this.insertionPoint(this.blockIndexAtCaret());
    this.doc.blocks.splice(at, replace, {
      kind: "code",
      lang: "abc",
      text: ABC_STARTER,
    });
    this.render();
    this.emitChange();
  }

  /* --- SVG (spec: docs/specs/drawn-blocks.md) --- */

  /**
   * A hand-written SVG drawing, sanitized (no scripts, no handlers,
   * nothing loaded from outside). It inherits the page's ink as
   * `currentColor` and may use the theme's variables
   * (`var(--folio-accent)` ...), so it follows the theme and the mode.
   */
  private drawSvg(figure: HTMLElement): Promise<void> {
    // While the drawing editor holds the picture (spec:
    // docs/specs/svg-editor.md), a redraw would pull the canvas out
    // from under the gesture in flight; the picture is current
    // (every edit commits through it) and redraws on exit.
    if (figure.classList.contains("svg-editing")) {
      return Promise.resolve();
    }
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    const view = figure.querySelector<HTMLElement>(".code-view");
    if (!code || !view) return Promise.resolve();
    try {
      view.innerHTML = sanitizeSvg(this.codeText(code));
      view.classList.remove("drawn-error");
    } catch (e) {
      this.drawnError(view, "Drawing", e);
    }
    return Promise.resolve();
  }

  /** Insert a starter SVG drawing after the caret's block. */
  insertSvg(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const { at, replace } = this.insertionPoint(this.blockIndexAtCaret());
    this.doc.blocks.splice(at, replace, {
      kind: "code",
      lang: "svg",
      text: SVG_STARTER,
    });
    this.render();
    this.emitChange();
  }

  /* --- Vega-Lite (spec: docs/specs/drawn-blocks.md, ADR-0022) --- */

  /**
   * Draw a Vega-Lite JSON spec, headless, to SVG. `"data": {"name":
   * "@dataset"}` reads the live dataset; URL data is refused and the
   * loader can fetch nothing (offline). The theme is Vega-Lite's
   * default config, which the spec's own config overrides.
   */
  private async drawVegaLite(figure: HTMLElement): Promise<void> {
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    const view = figure.querySelector<HTMLElement>(".code-view");
    if (!code || !view || !this.doc) return;
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(this.codeText(code));
      } catch (e) {
        throw new Error(
          `the spec is not valid JSON (${e instanceof Error ? e.message : String(e)})`,
        );
      }
      const spec = bindVegaData(parsed, (id) => this.datasetRows(id)) as Record<
        string,
        unknown
      >;
      const [vega, vl] = await Promise.all([
        import("vega"),
        import("vega-lite"),
      ]);
      const theme = themeFromDoc(this.doc);
      const mode = this.mode();
      const c = theme.colors[mode];
      const font = /^"([^"]+)"/.exec(theme.bodyFont)?.[1] ?? "sans-serif";
      const width = Math.max(
        200,
        Math.min(620, (view.clientWidth || 640) - 90),
      );
      const config = {
        background: null,
        font,
        view: { stroke: null, continuousWidth: width, continuousHeight: 240 },
        // Type at the size of folio's own charts (Vega's 8-10px is
        // too small beside them).
        title: { color: c.heading, fontWeight: 600, fontSize: 14 },
        axis: {
          labelColor: c.muted,
          titleColor: c.ink,
          gridColor: c.hairline,
          domainColor: c.rule,
          tickColor: c.rule,
          titleFontWeight: 500,
          labelFontSize: 11,
          titleFontSize: 12,
        },
        // Horizontal x labels (Vega rotates discrete ones by default).
        axisX: { labelAngle: 0 },
        legend: {
          labelColor: c.ink,
          titleColor: c.ink,
          labelFontSize: 11,
          titleFontSize: 12,
        },
        header: {
          labelColor: c.ink,
          titleColor: c.ink,
          labelFontSize: 12,
          titleFontSize: 12,
        },
        range: {
          category: theme.palette[mode],
          // Sequential scales run from the page's tint to its accent.
          // ...from a VISIBLE start: on dark paper the plain tint is the
          // paper itself, and low values vanished.
          heatmap: [mixHex(c.paper, c.accent, 0.18), c.accent],
          ramp: [mixHex(c.paper, c.accent, 0.18), c.accent],
        },
        mark: { color: theme.palette[mode][0] },
        // Rules and text default to black - invisible on dark paper.
        rule: { color: c.ink },
        text: { color: c.ink, fontSize: 12 },
        ...(spec["config"] as Record<string, unknown> | undefined),
      };
      // A single chart (or layer) with no width of its own fills the
      // page: discrete axes otherwise use a narrow fixed step.
      if (
        spec["width"] === undefined &&
        ("mark" in spec || "layer" in spec) &&
        !("facet" in spec) &&
        !("repeat" in spec)
      ) {
        spec["width"] = width;
      }
      const compiled = vl.compile(spec as never, {
        config: config as never,
      }).spec;
      const refuse = (): Promise<never> =>
        Promise.reject(
          new Error("folio documents render offline - nothing is loaded"),
        );
      const runtime = new vega.View(vega.parse(compiled), {
        renderer: "none",
        loader: {
          load: refuse,
          sanitize: refuse,
          http: refuse,
          file: refuse,
        } as never,
      });
      const svg = await runtime.toSVG();
      runtime.finalize();
      view.innerHTML = sanitizeSvg(svg);
      view.classList.remove("drawn-error");
    } catch (e) {
      this.drawnError(view, "Chart", e);
    }
  }

  /** A dataset's recalculated rows as objects (column -> value). */
  private datasetRows(id: string): Record<string, unknown>[] | undefined {
    const t = this.doc?.blocks.find(
      (b) => b.kind === "table" && !b.table.simple && b.table.id === id,
    );
    if (t?.kind !== "table") return undefined;
    const recalced = recalcTable(t.table, this.tablePool(), this.memo());
    return recalced.rows.map((r) =>
      Object.fromEntries(t.table.columns.map((col, i) => [col.name, r[i]])),
    );
  }

  /** Insert a starter Vega-Lite chart after the caret's block. */
  insertVegaLite(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const { at, replace } = this.insertionPoint(this.blockIndexAtCaret());
    this.doc.blocks.splice(at, replace, {
      kind: "code",
      lang: "vega-lite",
      text: VEGA_STARTER,
    });
    this.render();
    this.emitChange();
  }

  /* --- Graphviz (spec: docs/specs/drawn-blocks.md) --- */

  private vizReady: Promise<{
    renderString(src: string, opts: Record<string, unknown>): string;
  }> | null = null;

  /**
   * Lay out and draw DOT with Graphviz (WebAssembly, bundled, lazily
   * loaded). The theme supplies DEFAULT attributes - fonts, ink,
   * node fill, edge colour - which a graph's own attributes override.
   * The SVG is sanitized: DOT's URL/href attributes become links.
   */
  private async drawGraphviz(figure: HTMLElement): Promise<void> {
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    const view = figure.querySelector<HTMLElement>(".code-view");
    if (!code || !view || !this.doc) return;
    try {
      const { instance } = await import("@viz-js/viz");
      this.vizReady ??= instance();
      const viz = await this.vizReady;
      const theme = themeFromDoc(this.doc);
      const c = theme.colors[this.mode()];
      const font = /^"([^"]+)"/.exec(theme.bodyFont)?.[1] ?? "sans-serif";
      const raw = viz.renderString(this.codeText(code), {
        format: "svg",
        graphAttributes: {
          bgcolor: "transparent",
          fontname: font,
          fontcolor: c.ink,
          color: c.rule,
          pad: "0.15",
        },
        nodeAttributes: {
          fontname: font,
          fontcolor: c.ink,
          color: c.accent,
          fillcolor: c.tint,
          style: "filled",
          penwidth: "1.2",
          // Graphviz measures text with its own metrics, not the
          // theme's face: a little more room keeps labels off the edge.
          margin: "0.16,0.07",
        },
        edgeAttributes: {
          fontname: font,
          fontcolor: c.muted,
          color: c.muted,
          arrowsize: "0.7",
        },
      });
      // Natural size (Graphviz's own), shrunk only when wider than the
      // page (CSS max-width) - small graphs must not blow up.
      view.innerHTML = sanitizeSvg(raw);
      view.classList.remove("drawn-error");
    } catch (e) {
      this.drawnError(view, "Diagram", e);
    }
  }

  /* --- JSCAD models (spec: docs/specs/jscad-blocks.md, ADR-0020) --- */

  /** The one sandbox worker, created on the first model. */
  private jscadWorker: Worker | null = null;
  private jscadSeq = 0;
  private jscadPending = new Map<
    number,
    {
      resolve: (p: MeshPolygon[]) => void;
      reject: (e: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  /** Each model figure's last faces, re-projected on view changes. */
  private jscadMesh = new WeakMap<HTMLElement, MeshPolygon[]>();
  private jscadRedraw: ReturnType<typeof setTimeout> | null = null;

  /** Evaluate a script in the sandbox: faces, or why not. */
  private runJscad(
    source: string,
    params: Record<string, unknown> = {},
  ): Promise<MeshPolygon[]> {
    if (!this.jscadWorker) {
      const w = new Worker(new URL("./jscad/worker.ts", import.meta.url), {
        type: "module",
      });
      w.addEventListener(
        "message",
        (
          ev: MessageEvent<{
            id: number;
            polygons?: MeshPolygon[];
            error?: string;
          }>,
        ) => {
          const job = this.jscadPending.get(ev.data.id);
          if (!job) return;
          this.jscadPending.delete(ev.data.id);
          clearTimeout(job.timer);
          if (ev.data.error !== undefined) job.reject(new Error(ev.data.error));
          else job.resolve(ev.data.polygons ?? []);
        },
      );
      this.jscadWorker = w;
    }
    const worker = this.jscadWorker;
    const id = ++this.jscadSeq;
    return new Promise((resolve, reject) => {
      // A script that never finishes (an endless loop) is stopped:
      // the worker is replaced, and every waiting model says why.
      const timer = setTimeout(() => {
        worker.terminate();
        if (this.jscadWorker === worker) this.jscadWorker = null;
        for (const [k, job] of this.jscadPending) {
          clearTimeout(job.timer);
          job.reject(
            new Error(
              "the model took longer than 5 seconds and was stopped - check for an endless loop",
            ),
          );
          this.jscadPending.delete(k);
        }
      }, JSCAD_TIMEOUT_MS);
      this.jscadPending.set(id, { resolve, reject, timer });
      worker.postMessage({ id, source, params });
    });
  }

  /** Build (or rebuild) a model figure from its code. */
  private async drawJscad(figure: HTMLElement): Promise<void> {
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    const view = figure.querySelector<HTMLElement>(".jscad-view");
    if (!code || !view) return;
    // While the script runs (up to 5 s), the old drawing dims.
    view.classList.add("jscad-building");
    view.title = "Building the model…";
    try {
      const mesh = await this.runJscad(
        this.codeText(code),
        this.jscadRowValues(figure),
      );
      this.jscadMesh.set(figure, mesh);
      this.paintJscad(figure);
    } catch (e) {
      this.jscadMesh.delete(figure);
      view.textContent = `Model error: ${e instanceof Error ? e.message : String(e)}`;
      view.classList.add("jscad-error");
    } finally {
      view.classList.remove("jscad-building");
      view.title = "";
    }
  }

  /**
   * The model's data binding, from its fence info: `params=@table`
   * (a dataset) and `row=N` (1-based; default 1).
   */
  private jscadParams(
    figure: HTMLElement,
  ): { table: string; row: number } | null {
    const block = this.doc?.blocks[Number(figure.dataset.blockIndex ?? -1)];
    if (block?.kind !== "code") return null;
    const info = block.info ?? "";
    const table = /(?:^|\s)params=@([\w-]+)/.exec(info)?.[1];
    if (!table) return null;
    const row = Number(/(?:^|\s)row=(\d+)/.exec(info)?.[1] ?? "1");
    return { table, row: Math.max(1, row) };
  }

  /** The bound row's values by column name - they override the
   * script's parameter defaults (spec: jscad-blocks.md, "Data"). */
  private jscadRowValues(figure: HTMLElement): Record<string, unknown> {
    const bind = this.jscadParams(figure);
    if (!bind) return {};
    const t = this.doc?.blocks.find(
      (b) => b.kind === "table" && !b.table.simple && b.table.id === bind.table,
    );
    if (t?.kind !== "table") {
      throw new Error(`no dataset @${bind.table} - params= names a dataset`);
    }
    const recalced = recalcTable(t.table, this.tablePool(), this.memo());
    const row = recalced.rows[bind.row - 1];
    if (!row) {
      throw new Error(
        `@${bind.table} has no row ${String(bind.row)} (it has ${String(recalced.rows.length)})`,
      );
    }
    const values: Record<string, unknown> = {};
    t.table.columns.forEach((c, i) => (values[c.name] = row[i]));
    return values;
  }

  /**
   * A 3D model bound to this table shows the row being edited (spec:
   * docs/specs/jscad-blocks.md, "Follows the row"): click into row 3
   * and the model draws row 3 - and is saved so, the row picker
   * following. Only a table's ONLY model follows: two or more models
   * on one table show chosen rows side by side, a comparison a click
   * must not collapse. A blank row (a new one) is not followed.
   */
  private modelFollowsRow(
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    r: number,
  ): void {
    const row = block.table.rows[r];
    if (!row || this.isBlankRow(block, row)) return;
    const models = Array.from(
      this.shadowRoot?.querySelectorAll<HTMLElement>("figure.folio-jscad") ??
        [],
    ).filter((f) => this.jscadParams(f)?.table === block.table.id);
    const model = models.length === 1 ? models[0] : undefined;
    if (!model || this.jscadParams(model)?.row === r + 1) return;
    this.setFenceInfo(model, "row", r === 0 ? null : String(r + 1));
    const rowSel = model.querySelector<HTMLSelectElement>(".jscad-row");
    if (rowSel) rowSel.value = String(r + 1);
  }

  /** Rewrite one `key=value` of a model's fence info (or drop it). */
  private setFenceInfo(
    figure: HTMLElement,
    key: string,
    value: string | null,
  ): void {
    const block = this.doc?.blocks[Number(figure.dataset.blockIndex ?? -1)];
    if (block?.kind !== "code") return;
    const tokens = (block.info ?? "")
      .split(/\s+/)
      .filter((t) => t !== "" && !t.startsWith(`${key}=`));
    if (value !== null) tokens.push(`${key}=${value}`);
    // Keep params= before row= - the canonical order.
    tokens.sort((a, b) =>
      a.startsWith("params=") ? -1 : b.startsWith("params=") ? 1 : 0,
    );
    if (tokens.length > 0) block.info = tokens.join(" ");
    else delete block.info;
    if (block.info !== undefined) figure.dataset.info = block.info;
    else delete figure.dataset.info;
    this.emitChange();
    // A model's data binding changes the model; `show=` only what shows.
    if (key === "params" || key === "row") void this.drawJscad(figure);
  }

  /** Typing in a drawing's code redraws it once the typing pauses. */
  private scheduleJscadRedraw(): void {
    const at = this.caretPoint()?.node ?? null;
    const el = at instanceof Element ? at : (at?.parentElement ?? null);
    // A compute block is code, not a drawing (ADR-0030), but its edits
    // run it again the same way. A diagram's source is on the page
    // too, so typing in it redraws the picture the same way.
    const figure = el?.closest<HTMLElement>(
      "figure.folio-drawn, figure.folio-compute, figure.folio-diagram",
    );
    if (!figure) return;
    if (this.jscadRedraw) clearTimeout(this.jscadRedraw);
    this.jscadRedraw = setTimeout(() => {
      this.jscadRedraw = null;
      void (figure.classList.contains("folio-compute")
        ? this.drawCompute(figure)
        : figure.classList.contains("folio-diagram")
          ? this.drawDiagram(figure)
          : this.drawDrawn(figure));
    }, 600);
  }

  /** Project the cached faces for the figure's current view. */
  private paintJscad(figure: HTMLElement): void {
    const view = figure.querySelector<HTMLElement>(".jscad-view");
    const mesh = this.jscadMesh.get(figure);
    if (!view || !mesh || !this.doc) return;
    const theme = themeFromDoc(this.doc);
    const angle = {
      yaw: Number(figure.dataset.yaw ?? VIEWS["iso"]?.yaw ?? -35),
      pitch: Number(figure.dataset.pitch ?? VIEWS["iso"]?.pitch ?? 28),
    };
    // The theme's first series colour - lifted toward the paper on a
    // light page, where deep palette colours shade too dark to read.
    const series = theme.palette[this.mode()][0] ?? "#5a7bb5";
    const fill =
      this.mode() === "light"
        ? mixHex(series, theme.colors.light.paper, 0.35)
        : series;
    try {
      view.innerHTML = meshToSvg(mesh, angle, { fill });
      view.classList.remove("jscad-error");
    } catch (e) {
      view.textContent = `Model error: ${e instanceof Error ? e.message : String(e)}`;
      view.classList.add("jscad-error");
    }
  }

  /** Drag the model to turn it (presentation only - not saved). */
  private attachJscadRotate(figure: HTMLElement, view: HTMLElement): void {
    let from: { x: number; y: number; yaw: number; pitch: number } | null =
      null;
    let frame = 0;
    view.addEventListener("pointerdown", (ev) => {
      if (!this.jscadMesh.has(figure)) return;
      from = {
        x: ev.clientX,
        y: ev.clientY,
        yaw: Number(figure.dataset.yaw ?? VIEWS["iso"]?.yaw ?? -35),
        pitch: Number(figure.dataset.pitch ?? VIEWS["iso"]?.pitch ?? 28),
      };
      view.setPointerCapture(ev.pointerId);
    });
    view.addEventListener("pointermove", (ev) => {
      if (!from) return;
      const start = from;
      figure.dataset.yaw = String(start.yaw - (ev.clientX - start.x) * 0.5);
      figure.dataset.pitch = String(
        Math.max(-90, Math.min(90, start.pitch + (ev.clientY - start.y) * 0.5)),
      );
      const picker = figure.querySelector<HTMLSelectElement>(
        "select.jscad-view-pick",
      );
      if (picker) picker.value = "";
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => this.paintJscad(figure));
    });
    const end = (): void => {
      from = null;
    };
    view.addEventListener("pointerup", end);
    view.addEventListener("pointercancel", end);
  }

  /** The view picker in a model's header. */
  private buildJscadControls(figure: HTMLElement): HTMLElement[] {
    const pick = document.createElement("select");
    pick.className = "insp-select jscad-view-pick";
    pick.title = "View - or drag the model to turn it";
    pick.setAttribute("aria-label", "Model view");
    const free = document.createElement("option");
    free.value = "";
    free.textContent = "Turned";
    free.hidden = true;
    pick.appendChild(free);
    for (const [id, label] of [
      ["iso", "Isometric"],
      ["front", "Front"],
      ["right", "Right"],
      ["top", "Top"],
    ] as const) {
      const o = document.createElement("option");
      o.value = id;
      o.textContent = label;
      pick.appendChild(o);
    }
    pick.value = "iso";
    pick.addEventListener("change", () => {
      const v = VIEWS[pick.value];
      if (!v) return;
      figure.dataset.yaw = String(v.yaw);
      figure.dataset.pitch = String(v.pitch);
      this.paintJscad(figure);
    });
    // Data: a dataset row feeds the parameters (params=@t row=N).
    const dataSel = document.createElement("select");
    dataSel.className = "insp-select jscad-data";
    dataSel.title = "Parameters from a dataset row";
    dataSel.setAttribute("aria-label", "Parameters from dataset");
    const rowSel = document.createElement("select");
    rowSel.className = "insp-select jscad-row";
    rowSel.title = "Which row of the dataset";
    rowSel.setAttribute("aria-label", "Dataset row");
    const fill = (): void => {
      const bind = this.jscadParams(figure);
      dataSel.textContent = "";
      const none = document.createElement("option");
      none.value = "";
      none.textContent = "No data";
      dataSel.appendChild(none);
      for (const b of this.doc?.blocks ?? []) {
        if (b.kind !== "table" || b.table.simple) continue;
        const o = document.createElement("option");
        o.value = b.table.id;
        o.textContent = `@${b.table.id}`;
        dataSel.appendChild(o);
      }
      dataSel.value = bind?.table ?? "";
      rowSel.textContent = "";
      const t = this.doc?.blocks.find(
        (b) => b.kind === "table" && b.table.id === bind?.table,
      );
      rowSel.hidden = t?.kind !== "table";
      if (t?.kind === "table") {
        t.table.rows.forEach((r, n) => {
          const o = document.createElement("option");
          o.value = String(n + 1);
          o.textContent = `Row ${String(n + 1)}: ${String(r[0] ?? "")}`;
          rowSel.appendChild(o);
        });
        rowSel.value = String(bind?.row ?? 1);
      }
    };
    fill();
    figure.addEventListener("mousedown", fill);
    dataSel.addEventListener("change", () => {
      this.setFenceInfo(
        figure,
        "params",
        dataSel.value ? `@${dataSel.value}` : null,
      );
      if (!dataSel.value) this.setFenceInfo(figure, "row", null);
      fill();
    });
    rowSel.addEventListener("change", () => {
      this.setFenceInfo(
        figure,
        "row",
        rowSel.value === "1" ? null : rowSel.value,
      );
    });
    // Export STL: the drawn faces, as a file to 3D-print or open in CAD.
    const exportBtn = document.createElement("button");
    exportBtn.type = "button";
    exportBtn.className = "insp-select jscad-export";
    exportBtn.textContent = "Export STL";
    exportBtn.title = "Save the model as an STL file (3D printing, CAD)";
    exportBtn.addEventListener("click", () => {
      const mesh = this.jscadMesh.get(figure);
      if (!mesh) return;
      // Models are numbered among the document's models: model-1 ...
      const all = Array.from(
        this.shadowRoot?.querySelectorAll("figure.folio-jscad") ?? [],
      );
      const n = all.indexOf(figure) + 1;
      const bind = this.jscadParams(figure);
      // Named for what it is: the bound row's label ("small"), else
      // its number among the document's models.
      const rowLabel = bind
        ? String(
            (() => {
              const t = this.doc?.blocks.find(
                (b) => b.kind === "table" && b.table.id === bind.table,
              );
              return t?.kind === "table"
                ? (t.table.rows[bind.row - 1]?.[0] ?? bind.row)
                : bind.row;
            })(),
          )
            .trim()
            .replace(/[^\w.-]+/g, "-")
        : "";
      const name = bind
        ? `${bind.table}-${rowLabel || `row${String(bind.row)}`}`
        : `model-${String(n)}`;
      this.dispatchEvent(
        new CustomEvent("folio-export", {
          detail: {
            filename: `${name}.stl`,
            mime: "model/stl",
            text: meshToStl(mesh, name),
          },
          bubbles: true,
          composed: true,
        }),
      );
    });
    return [pick, dataSel, rowSel, exportBtn];
  }

  /* --- Compute blocks (spec: docs/specs/compute-blocks.md,
     ADR-0030) --- */

  private computeWorker: Worker | null = null;
  private computeSeq = 0;
  private computePending = new Map<
    number,
    {
      resolve: (v: ComputeResult) => void;
      reject: (e: Error) => void;
      source: string;
      inputs: ComputeInputs;
      out: string[];
      /** This block's run budget in ms (`budget=N` on the fence),
       * clamped to COMPUTE_BUDGET_MAX_MS; default 10 s. */
      budgetMs?: number;
      timer?: ReturnType<typeof setTimeout>;
    }
  >();
  /** The variables each block's last run could publish (the
   * header's tick-boxes). */
  private computeFound = new WeakMap<HTMLElement, string[]>();

  /** Evaluate a script in the sandbox: its returned tables, or why
   * not. The JSCAD lifecycle: one worker, per-job timeout, and a
   * script that runs too long replaces the worker so every waiting
   * figure says why. */
  private runCompute(
    source: string,
    inputs: ComputeInputs,
    out: string[],
    budgetMs?: number,
  ): Promise<ComputeResult> {
    const id = ++this.computeSeq;
    return new Promise((resolve, reject) => {
      this.computePending.set(id, {
        resolve,
        reject,
        source,
        inputs,
        out,
        ...(budgetMs !== undefined ? { budgetMs } : {}),
      });
      this.postCompute(id);
    });
  }

  /** The sandbox worker, made on first use. */
  private computeSandbox(): Worker {
    if (this.computeWorker) return this.computeWorker;
    const w = new Worker(new URL("./compute/worker.ts", import.meta.url), {
      type: "module",
    });
    w.addEventListener(
      "message",
      (
        ev: MessageEvent<{
          id: number;
          started?: boolean;
          outputs?: Record<string, ComputeExport>;
          found?: string[];
          error?: string;
        }>,
      ) => {
        const job = this.computePending.get(ev.data.id);
        if (!job) return;
        if (ev.data.started) {
          // The limit runs while the script runs - not while it waits
          // its turn (the worker runs one job at a time) or while the
          // runtime loads. A block's `budget=N` raises it, still
          // finite and capped, so a stuck job always fails alone.
          const limit = Math.min(job.budgetMs ?? 10_000, COMPUTE_BUDGET_MAX_MS);
          job.timer = setTimeout(() => this.stopCompute(w, ev.data.id), limit);
          return;
        }
        clearTimeout(job.timer);
        this.computePending.delete(ev.data.id);
        if (ev.data.error !== undefined) job.reject(new Error(ev.data.error));
        else
          job.resolve({
            outputs: ev.data.outputs ?? {},
            found: ev.data.found ?? [],
          });
      },
    );
    this.computeWorker = w;
    return w;
  }

  private postCompute(id: number): void {
    const job = this.computePending.get(id);
    if (!job) return;
    this.computeSandbox().postMessage({
      id,
      source: job.source,
      inputs: job.inputs,
      out: job.out,
      // Base-relative, so the root, a subfolder (GitHub Pages,
      // /folio/) and the desktop app share one bundled runtime.
      indexURL: new URL("pyodide/", document.baseURI).href,
    });
  }

  /** Job `id` ran past its limit: replace the worker; that job says
   * why, and the jobs queued behind it go to the new worker. (The
   * timer was armed for every job when SENT and never cleared, so it
   * killed the worker 10 s after each one - whatever was running then
   * died, and Python reloaded.) */
  private stopCompute(worker: Worker, id: number): void {
    worker.terminate();
    if (this.computeWorker === worker) this.computeWorker = null;
    const job = this.computePending.get(id);
    this.computePending.delete(id);
    job?.reject(
      new Error(
        "the script took longer than 10 seconds and was stopped - check for an endless loop",
      ),
    );
    for (const k of [...this.computePending.keys()]) this.postCompute(k);
  }

  /** The compute binding of a code figure, from its fence info. */
  private computeBinding(figure: HTMLElement): ComputeBinding | null {
    const block = this.doc?.blocks[Number(figure.dataset.blockIndex ?? -1)];
    if (block?.kind !== "code") return null;
    return parseComputeInfo(block.info);
  }

  /** The bound datasets (recalculated), by input name: rows as dicts,
   * and the column names in order. A block may not read what it
   * publishes. */
  private computeInputs(binding: ComputeBinding): ComputeInputs {
    const inputs: ComputeInputs = {};
    for (const id of binding.data) {
      if (binding.out.includes(id)) {
        throw new Error(
          `@${id} is this block's own output - it cannot also be its input`,
        );
      }
      const block = this.doc?.blocks.find(
        (b) => b.kind === "table" && !b.table.simple && b.table.id === id,
      );
      if (block?.kind !== "table")
        throw new Error(`no dataset @${id} - data= names a dataset`);
      if (block.table.value) {
        // A single value arrives as itself (a number, text or date).
        inputs[inputName(id)] = { value: block.table.rows[0]?.[0] ?? "" };
        continue;
      }
      const t = recalcTable(block.table, this.tablePool(), this.memo());
      inputs[inputName(id)] = {
        rows: datasetRows(t),
        columns: t.columns.map((c) => c.name),
      };
    }
    return inputs;
  }

  /**
   * Run a compute block (ADR-0030): its `out=` variables become the
   * document's datasets and values - stored right after the block, the
   * snapshot charts and formulas read - and its status line says what
   * it published, or what went wrong.
   */
  private async drawCompute(figure: HTMLElement): Promise<void> {
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    const status = figure.querySelector<HTMLElement>(".compute-status");
    if (!code || !status) return;
    const binding = this.computeBinding(figure);
    if (!binding) return;
    status.classList.add("computing");
    try {
      const inputs = this.computeInputs(binding);
      const result = await this.runCompute(
        this.codeText(code),
        inputs,
        binding.out,
        binding.budget !== undefined ? binding.budget * 1000 : undefined,
      );
      this.computeFound.set(figure, result.found);
      const tables = computeOutputs(binding, result.outputs);
      const changed = this.storeComputed(figure, tables);
      this.showComputeStatus(status, tables);
      for (const id of changed) {
        this.rippleFormulas(id);
        this.refreshDependents(id);
      }
    } catch (e) {
      status.classList.add("compute-error");
      status.textContent = `Compute error: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      status.classList.remove("computing");
    }
  }

  /** "→ @fit (14 rows) · @slope = 8.6" - each dataset opens in the
   * dataset browser. */
  private showComputeStatus(status: HTMLElement, tables: Table[]): void {
    status.classList.remove("compute-error");
    status.replaceChildren(document.createTextNode("→ "));
    tables.forEach((t, n) => {
      if (n > 0) status.append(" · ");
      if (t.value) {
        const v = t.rows[0]?.[0] ?? "";
        status.append(
          `@${t.id} = ${typeof v === "number" ? formatComputed(v) : String(v)}`,
        );
        return;
      }
      const open = document.createElement("button");
      open.type = "button";
      open.className = "compute-open";
      open.textContent = `@${t.id}`;
      open.title = `Open @${t.id} in the dataset browser`;
      // The press must not reach the figure: it opens the code header,
      // which pushes this line down before the button is released - and
      // the click never lands.
      open.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      open.addEventListener("click", () => this.openDataset(t.id));
      status.append(
        open,
        ` (${t.rows.length.toLocaleString()} row${t.rows.length === 1 ? "" : "s"})`,
      );
    });
  }

  /**
   * Store a block's outputs as the computed blocks right after it (the
   * snapshot, ADR-0005): the run of `computed: python` blocks that
   * follows a compute block is its own. Unchanged outputs are left as
   * they are; an id another block already uses is an error. Returns
   * the ids whose data changed.
   */
  private storeComputed(figure: HTMLElement, tables: Table[]): string[] {
    const blocks = this.doc?.blocks;
    if (!blocks) return [];
    const at = Number(figure.dataset.blockIndex ?? -1);
    if (blocks[at]?.kind !== "code") return [];
    let end = at + 1;
    while (end < blocks.length) {
      const b = blocks[end];
      if (b?.kind !== "table" || b.table.computed === undefined) break;
      end++;
    }
    const mine = blocks.slice(at + 1, end);
    for (const t of tables) {
      const clash = blocks.find(
        (b, k) =>
          (k <= at || k >= end) &&
          ((b.kind === "table" && b.table.id === t.id) ||
            (b.kind === "chart" && b.chart.id === t.id)),
      );
      if (clash) {
        throw new Error(
          `out= names ${t.id}, but @${t.id} is already used in this document - choose another name`,
        );
      }
    }
    const fresh = tables.map((table) => ({ kind: "table" as const, table }));
    const same = (a: Table, b: Table): boolean =>
      JSON.stringify([a.value, a.columns, a.rows]) ===
      JSON.stringify([b.value, b.columns, b.rows]);
    const changed = tables
      .filter((t) => {
        const old = mine.find((b) => b.kind === "table" && b.table.id === t.id);
        return !(old?.kind === "table" && same(old.table, t));
      })
      .map((t) => t.id);
    const removed = mine
      .filter(
        (b) => b.kind === "table" && !tables.some((t) => t.id === b.table.id),
      )
      .map((b) => (b.kind === "table" ? b.table.id : ""));
    if (changed.length === 0 && removed.length === 0) return [];
    blocks.splice(at + 1, mine.length, ...fresh);
    this.forgetRecalc();
    if (fresh.length !== mine.length) {
      // Block indexes after this one moved: render again (outputs
      // added or removed only when out= changes, not while typing).
      this.render();
    }
    this.emitDerived();
    return [...changed, ...removed];
  }

  /**
   * A change that follows from another (a compute block's outputs
   * after its code or data changed): the document is saved with it,
   * but it is not an undo step of its own - undoing the edit runs the
   * block again.
   */
  private emitDerived(): void {
    if (!this.doc) return;
    if (this.committed !== null) this.committed = cloneBlocks(this.doc.blocks);
    for (const fn of this.listeners) fn(this.doc);
  }

  /** Insert a starter compute block after the caret's block: a
   * plain total of the nearest dataset (or a hello example when the
   * document has none yet). */
  insertCompute(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const idx = this.blockIndexAtCaret();
    const { at, replace } = this.insertionPoint(idx);
    const nearest = this.doc.blocks.find(
      (b) => b.kind === "table" && !b.table.simple,
    );
    let info: string;
    let text: string;
    if (nearest?.kind === "table" && /^[A-Za-z_]\w*$/.test(nearest.table.id)) {
      const id = nearest.table.id;
      info = formatComputeInfo({ data: [id], out: [`${id}_rows`] });
      text = `# @${id} arrives as \`${id}\`: a list of rows (dicts by column name).\n# ${id}.col("name") is one column; ${id}.columns names them all.\n# Variables named in out= (tick them in the header) become @names\n# that charts, tables and formulas can use.\n${id}_rows = len(${id})`;
    } else {
      info = formatComputeInfo({ data: [], out: ["greeting"] });
      text = `# Pick a dataset in the header to read it here. Variables named\n# in out= (tick them in the header) become @names the document uses.\ngreeting = "hello"`;
    }
    this.doc.blocks.splice(at, replace, {
      kind: "code",
      lang: "python",
      ...(info ? { info } : {}),
      text,
    });
    this.render();
    this.emitChange();
  }

  /**
   * Where an inserted block goes: after the caret's block - or IN
   * PLACE of it when it is an empty paragraph (the line the user made
   * for it), so no stray empty line is left behind.
   */
  private insertionPoint(idx: number): { at: number; replace: number } {
    const blocks = this.doc?.blocks ?? [];
    const here = blocks[idx];
    if (here?.kind === "prose" && here.text.trim() === "") {
      return { at: idx, replace: 1 };
    }
    return { at: idx >= 0 ? idx + 1 : blocks.length, replace: 0 };
  }

  /** Insert a starter Graphviz diagram after the caret's block. */
  insertGraphviz(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const { at, replace } = this.insertionPoint(this.blockIndexAtCaret());
    this.doc.blocks.splice(at, replace, {
      kind: "code",
      lang: "dot",
      text: GRAPHVIZ_STARTER,
    });
    this.render();
    this.emitChange();
  }

  /** Insert a starter 3D model after the caret's block. */
  insertJscad(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const idx = this.blockIndexAtCaret();
    const { at, replace } = this.insertionPoint(idx);
    this.doc.blocks.splice(at, replace, {
      kind: "code",
      lang: "jscad",
      text: JSCAD_STARTER,
    });
    this.render();
    this.emitChange();
  }

  /**
   * A code body is plain text: `<pre><code>text</code></pre>` with
   * only the highlighter's spans inside. Native editing breaks that -
   * typing into an EMPTY block lands in the <pre> beside the empty
   * <code> (and was silently lost), and select-all + retype leaves
   * the engine's <font>/style markup. Rebuild it as plain text, caret
   * at the same text position. Returns the body's text.
   */
  private normalizeCodeBody(pre: HTMLElement): string {
    const code = pre.querySelector(":scope > code");
    const clean =
      code !== null &&
      pre.childNodes.length === 1 &&
      code.querySelector("font, [style], div, p, b, i, u, strong, em") === null;
    if (clean)
      return code.isConnected
        ? (code as HTMLElement).innerText
        : (code.textContent ?? "");
    const text = (
      pre.isConnected ? pre.innerText : (pre.textContent ?? "")
    ).replace(/\n$/, "");
    const at = this.caretPoint();
    const offset =
      at && pre.contains(at.node)
        ? textOffsetIn(pre, at.node, at.offset)
        : null;
    const fresh = document.createElement("code");
    fresh.textContent = text;
    pre.replaceChildren(fresh);
    const figure = pre.closest<HTMLElement>("figure");
    if (figure) this.painted.delete(figure);
    if (offset !== null && fresh.firstChild) {
      this.setCaret(fresh.firstChild, Math.min(offset, text.length));
    } else if (offset !== null) {
      this.setCaret(fresh, 0);
    }
    return text;
  }

  /** The code body's current text (rendered line breaks included). */
  private codeText(code: HTMLElement): string {
    return code.isConnected ? code.innerText : (code.textContent ?? "");
  }

  /**
   * (Re)paint a code figure's syntax colors. Skipped when the text
   * already painted is current, when the body was edited while the
   * grammar loaded, or while strudel playback owns the paint.
   * Repainting moves no caret only because it runs on render and
   * when the user leaves the block (the header hides).
   */
  private async highlightCode(figure: HTMLElement): Promise<void> {
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    if (!code) return;
    const text = this.codeText(code);
    if (this.painted.get(figure) === text) return;
    const tokens = await tokenizeCode(text, figure.dataset.lang);
    if (tokens === null) return;
    if (code.isConnected && this.codeText(code) !== text) return;
    if (this.strudelPlaying?.figure === figure) return;
    paintCode(code, text, tokens);
    this.painted.set(figure, text);
  }

  /**
   * The code header (spec: docs/specs/code-blocks.md): one bar for
   * every language - the language picker - plus the controls that
   * language adds (strudel: play / stop / error line). It follows
   * the ONE inspector contract (docs/specs/figure-inspectors.md):
   * reveal on a click inside the figure, hide on a click outside,
   * Esc dismisses early, no close button.
   */
  /**
   * Compute controls (spec: compute-blocks.md, "Header"): the data
   * picker ("No data" or a dataset - binding one is what makes the
   * block compute) and the out names it publishes. Writes the fence
   * info `data= out=`, the canonical order.
   */
  private buildComputeControls(figure: HTMLElement): HTMLElement[] {
    const dataSel = document.createElement("select");
    dataSel.className = "insp-select compute-data";
    dataSel.title = "The dataset this script reads (binding one makes it run)";
    dataSel.setAttribute("aria-label", "Input dataset");
    // Publish: one tick-box per variable the last run could publish,
    // plus any out= name it did not find - ticking writes out=.
    const publish = document.createElement("span");
    publish.className = "compute-publish";
    publish.setAttribute("role", "group");
    publish.setAttribute("aria-label", "Publish variables");
    const fill = (): void => {
      const binding = this.computeBinding(figure);
      dataSel.textContent = "";
      const none = document.createElement("option");
      none.value = "";
      none.textContent = "No data";
      dataSel.appendChild(none);
      for (const b of this.doc?.blocks ?? []) {
        if (b.kind !== "table" || b.table.simple) continue;
        if (binding?.out.includes(b.table.id)) continue;
        const o = document.createElement("option");
        o.value = b.table.id;
        o.textContent = `@${b.table.id}`;
        dataSel.appendChild(o);
      }
      dataSel.value = binding?.data[0] ?? "";
      publish.replaceChildren();
      const out = binding?.out ?? [];
      const names = [
        ...out,
        ...(this.computeFound.get(figure) ?? []).filter(
          (n) => !out.includes(n),
        ),
      ];
      publish.hidden = binding === null;
      if (names.length === 0) {
        const hint = document.createElement("span");
        hint.className = "compute-publish-hint";
        hint.textContent = "Publish: set a variable in the script";
        publish.appendChild(hint);
        return;
      }
      const label = document.createElement("span");
      label.className = "compute-publish-label";
      label.textContent = "Publish:";
      publish.appendChild(label);
      for (const name of names) {
        const lab = document.createElement("label");
        lab.className = "compute-var";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = out.includes(name);
        box.addEventListener("change", () => {
          const b = this.computeBinding(figure) ?? { data: [], out: [] };
          const next = box.checked
            ? [...b.out.filter((n) => n !== name), name]
            : b.out.filter((n) => n !== name);
          this.setComputeInfo(figure, { data: b.data, out: next });
        });
        lab.append(box, ` ${name}`);
        publish.appendChild(lab);
      }
    };
    fill();
    figure.addEventListener("mousedown", fill);
    dataSel.addEventListener("change", () => {
      const binding = this.computeBinding(figure) ?? { data: [], out: [] };
      const data = dataSel.value
        ? [dataSel.value, ...binding.data.slice(1)]
        : binding.data.slice(1);
      this.setComputeInfo(figure, { data, out: binding.out });
    });
    return [dataSel, publish];
  }

  private setComputeInfo(figure: HTMLElement, binding: ComputeBinding): void {
    const idx = Number(figure.dataset.blockIndex ?? -1);
    const block = this.doc?.blocks[idx];
    if (block?.kind !== "code") return;
    const info = formatComputeInfo(binding);
    if (info !== "") block.info = info;
    else delete block.info;
    // Binding data is what turns inert python code into a compute
    // FIGURE (and unbinding turns it back): the block must re-render,
    // the drawn/inert shapes differ (the JSCAD redraw cannot - an
    // inert block has no .code-view to draw into).
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const old = host?.children[idx] as HTMLElement | undefined;
    this.emitChange();
    if (!old || !host) return;
    const fresh = this.renderBlock(block, idx);
    // The re-rendered figure's context: the morph ends with the old
    // figure (its bar's home dies with it), the fresh bar re-reveals.
    this.unslotIfOwner(old);
    old.replaceWith(fresh);
    const bar = fresh.querySelector<HTMLElement>(".folio-inspector");
    if (bar) bar.hidden = false;
  }

  private buildCodeInspector(
    figure: HTMLElement,
    block: CodeBlock,
  ): HTMLElement {
    const bar = this.figureBar();
    bar.classList.add("code-inspector");
    // The bar is one of the sub-bar's morph modes
    // (docs/design/sub-bar-figure-context.md): with a host slot it
    // moves there on reveal - the panel holds its controls.
    bar.dataset.inspectorMode = "morph";
    const picker = document.createElement("select");
    picker.className = "code-lang";
    picker.title = "Code language";
    picker.setAttribute("aria-label", "Code language");
    const options: Array<[string, string]> = [
      ["", "Plain text"],
      ...CODE_LANGUAGES.map((l): [string, string] => [l.id, l.label]),
    ];
    // An unlisted fence tag stays selectable as itself, so opening
    // the header never rewrites a language it does not know.
    if (
      block.lang !== undefined &&
      !CODE_LANGUAGES.some((l) => l.id === block.lang)
    ) {
      options.push([block.lang, block.lang]);
    }
    for (const [value, label] of options) {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      picker.appendChild(opt);
    }
    picker.value = block.lang ?? "";
    picker.addEventListener("change", () => {
      this.setCodeLanguage(
        Number(figure.dataset.blockIndex ?? -1),
        picker.value,
      );
    });
    bar.appendChild(picker);
    if (block.lang === "strudel") {
      bar.append(...this.buildStrudelControls(figure));
    }
    if (block.lang === "jscad") {
      bar.append(...this.buildJscadControls(figure));
    }
    if (block.lang === "abc") {
      bar.append(...this.buildAbcControls(figure));
    }
    if (isDrawnLang(block.lang)) bar.appendChild(this.buildShowPicker(figure));
    if (block.lang === "svg") bar.append(...this.buildSvgEditControls(figure));
    if (block.lang === "python") {
      bar.append(...this.buildComputeControls(figure));
    }
    if (isBibLang(block.lang)) this.attachBibliographyEditing(figure, bar);
    figure.addEventListener("mousedown", () => {
      bar.hidden = false;
    });
    return bar;
  }

  /**
   * Change a code block's language from its header: a model write
   * that re-renders the one figure in place (the header stays open
   * on the picker) and reaches the fence tag in the source.
   */
  setCodeLanguage(idx: number, lang: string): void {
    const block = this.doc?.blocks[idx];
    if (!block || block.kind !== "code") return;
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const old = host?.children[idx] as HTMLElement | undefined;
    if (this.strudelPlaying && this.strudelPlaying.figure === old) {
      void this.stopStrudel();
    }
    if (lang === "") delete block.lang;
    else block.lang = lang;
    const fresh = this.renderBlock(block, idx);
    this.unslotIfOwner(old);
    if (old) old.replaceWith(fresh);
    const bar = fresh.querySelector<HTMLElement>(".folio-inspector");
    if (bar) bar.hidden = false;
    fresh.querySelector<HTMLElement>("select.code-lang")?.focus();
    this.emitChange();
  }

  /**
   * Backspace in an EMPTY code body removes the block (its header
   * would otherwise strand an empty figure); the caret moves to the
   * end of the previous block. True when a block was removed.
   */
  private removeEmptyCodeBlock(): boolean {
    if (!this.doc) return false;
    const idx = this.blockIndexAtCaret();
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const figure = host?.children[idx] as HTMLElement | undefined;
    if (!figure?.classList.contains("folio-codeblock")) return false;
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    if (!code || (code.textContent ?? "") !== "") return false;
    this.doc.blocks.splice(idx, 1);
    this.render();
    this.emitChange("delete");
    if (idx > 0) this.focusBlockStart(idx - 1, true);
    return true;
  }

  /**
   * Reveal the caret's code header with the language picker
   * focused - the palette's "Change the code block language".
   * False when the caret is not in a code block.
   */
  focusCodeLanguage(): boolean {
    const idx = this.blockIndexAtCaret();
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const figure = host?.children[idx] as HTMLElement | undefined;
    if (!figure?.classList.contains("folio-codeblock")) return false;
    for (const other of Array.from(
      host?.querySelectorAll<HTMLElement>(".folio-inspector") ?? [],
    )) {
      if (other.closest("figure") !== figure) other.hidden = true;
    }
    const bar = this.barOf(figure);
    if (bar) bar.hidden = false;
    // The bar may be in the host slot: ask it, not the figure.
    (this.barOf(figure) ?? figure)
      .querySelector<HTMLElement>("select.code-lang")
      ?.focus();
    return true;
  }

  /**
   * The strudel player controls of the code header: play / stop and
   * the error line. The library is loaded lazily on the first play
   * (ADR-0014) - bundled, never fetched; the click is the autoplay
   * gesture. Play while playing re-evaluates the (edited) source.
   */
  private buildStrudelControls(figure: HTMLElement): HTMLElement[] {
    const err = document.createElement("span");
    err.className = "insp-error strudel-error";
    err.hidden = true;
    const play = document.createElement("button");
    play.type = "button";
    play.className = "insp-select strudel-play";
    play.textContent = PLAY_LABEL;
    const stop = document.createElement("button");
    stop.type = "button";
    stop.className = "insp-select strudel-stop";
    stop.textContent = "■ Stop";
    // Online sample banks need consent (ADR-0019): a pattern's own
    // samples('github:...') would download from the internet.
    const consent = document.createElement("span");
    consent.className = "strudel-consent";
    consent.setAttribute("role", "alert");
    consent.hidden = true;
    const consentText = document.createElement("span");
    const allow = document.createElement("button");
    allow.type = "button";
    allow.className = "insp-select consent-allow";
    allow.textContent = "Download and play";
    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "insp-select consent-skip";
    skip.textContent = "Play without them";
    consent.append(consentText, allow, skip);
    // The player itself is an add-on (ADR-0026): Strudel is AGPL and
    // folio's builds do not contain it. The first Play asks, once.
    const addon = document.createElement("span");
    addon.className = "strudel-addon";
    addon.setAttribute("role", "alert");
    addon.hidden = true;
    const addonText = document.createElement("span");
    addonText.textContent =
      `Playing Strudel patterns needs the Strudel player, a free add-on ` +
      `(AGPL-3.0, ${STRUDEL_SIZE}). folio downloads it once from the ` +
      `internet and keeps it, so it plays offline after that.`;
    const install = document.createElement("button");
    install.type = "button";
    install.className = "insp-select addon-install";
    install.textContent = "Install and play";
    const later = document.createElement("button");
    later.type = "button";
    later.className = "insp-select addon-later";
    later.textContent = "Not now";
    addon.append(addonText, install, later);
    let addonFor: { src: string; offline: boolean } | null = null;

    const source = (): string | null => {
      const code = figure.querySelector<HTMLElement>(
        "pre.strudel-source > code",
      );
      return code ? this.codeText(code) : null;
    };
    const start = (src: string, offline: boolean): void => {
      consent.hidden = true;
      err.hidden = true;
      // Unlock audio SYNCHRONOUSLY, inside the gesture, BEFORE
      // the async import - the load must never eat the activation
      // window (the play-does-nothing bug on WebKitGTK).
      this.ensureStrudelAudio();
      play.textContent = PLAYING_LABEL;
      void strudelInstalled().then((ok) => {
        if (ok) {
          void this.playStrudel(figure, src, err, play, { offline });
          return;
        }
        play.textContent = PLAY_LABEL;
        addonFor = { src, offline };
        addon.hidden = false;
      });
    };
    install.addEventListener("click", () => {
      if (!addonFor) return;
      const { src, offline } = addonFor;
      // Unlock audio inside THIS click, before the download.
      this.ensureStrudelAudio();
      install.disabled = later.disabled = true;
      const was = addonText.textContent;
      addonText.textContent = "Downloading the Strudel player…";
      void installStrudel()
        .then(() => {
          addon.hidden = true;
          play.textContent = PLAYING_LABEL;
          return this.playStrudel(figure, src, err, play, { offline });
        })
        .catch((e: unknown) => {
          addon.hidden = true;
          err.textContent = `Could not install: ${e instanceof Error ? e.message : String(e)}`;
          err.hidden = false;
        })
        .finally(() => {
          install.disabled = later.disabled = false;
          addonText.textContent = was;
        });
    });
    later.addEventListener("click", () => {
      addon.hidden = true;
      addonFor = null;
    });
    play.addEventListener("click", () => {
      const src = source();
      if (src === null) return;
      const pending = onlineSampleSources(src).filter(
        (s) => !this.allowedSampleSources.has(s),
      );
      if (pending.length === 0) {
        start(src, false);
        return;
      }
      consentText.textContent =
        `This pattern downloads sounds from the internet (${pending.join(", ")}). ` +
        "It needs a connection and contacts an outside server; the rest of " +
        "folio stays offline.";
      err.hidden = true;
      consent.hidden = false;
    });
    allow.addEventListener("click", () => {
      const src = source();
      if (src === null) return;
      for (const s of onlineSampleSources(src))
        this.allowedSampleSources.add(s);
      start(src, false);
    });
    skip.addEventListener("click", () => {
      const src = source();
      if (src !== null) start(src, true);
    });
    stop.addEventListener("click", () => {
      err.hidden = true;
      consent.hidden = true;
      addon.hidden = true;
      void this.stopStrudel();
    });
    return [play, stop, err, consent, addon];
  }

  /**
   * Create (once) and resume the AudioContext inside the click's
   * user-gesture window. Falls back to strudel's own context when
   * the engine has no audio.
   */
  private ensureStrudelAudio(): void {
    if (this.strudelCtx === null) {
      try {
        const Ctor =
          window.AudioContext ??
          (
            window as unknown as {
              webkitAudioContext?: typeof AudioContext;
            }
          ).webkitAudioContext;
        if (Ctor) this.strudelCtx = new Ctor();
      } catch {
        this.strudelCtx = null;
      }
      const dest = this.strudelCtx?.destination;
      if (dest && dest.maxChannelCount < 1) patchZeroChannelDestinations();
    }
    if (this.strudelCtx !== null) void this.strudelCtx.resume();
  }

  /**
   * Start (or re-evaluate) strudel playback for one block's source.
   * The library is dynamically imported on first use only (the
   * Mermaid/KaTeX pattern, ADR-0010/0011) and initialised ONCE - a
   * second REPL would keep the first one's pattern playing past
   * Stop. Evaluation errors surface as content in the header's
   * error line, never a broken render.
   */
  private async playStrudel(
    figure: HTMLElement,
    source: string,
    err: HTMLElement,
    play: HTMLElement,
    opts: { offline?: boolean } = {},
  ): Promise<void> {
    try {
      const strudel = await loadStrudel();
      this.strudelInit ??= strudel
        .initStrudel({
          // The pre-unlocked context: created and resumed in the
          // click, so the clock starts even on strict engines.
          audioContext: this.strudelCtx ?? undefined,
          // The REPL logs evaluation errors instead of rejecting;
          // route them to the block being played.
          onEvalError: (e) => this.strudelEvalError?.(e),
          // folio's bundled CC0 drum kit (ADR-0016): registered
          // under the standard names and PRELOADED - strudel loads
          // samples lazily and skips a hit whose buffer arrives
          // late, so a cold kit would drop the first beats. A
          // sample that fails to load stays silent, never fatal.
          prebake: async () => {
            // Load the AudioWorklet effects NOW. initStrudel defers
            // them to the NEXT mousedown on the page, but folio
            // initialises inside the Play click - so shape, crush,
            // coarse... failed on every note until another click
            // (strudel.cc's "Amensister" played silent).
            await strudel.initAudio();
            await strudel.samples(DRUM_KIT);
            const ctx = strudel.getAudioContext();
            await Promise.all(
              drumKitUrls().map((url) =>
                strudel.loadBuffer(url, ctx).catch(() => null),
              ),
            );
          },
        })
        .catch((e: unknown) => {
          this.strudelInit = null;
          throw e;
        });
      const repl = await this.strudelInit;
      this.repl = repl;
      const status: { error: unknown } = { error: null };
      this.strudelEvalError = (e) => {
        status.error = e ?? new Error("the pattern did not evaluate");
      };
      // A pattern's own samples(...) calls (ADR-0019). "Play without
      // them": no-ops - nothing is downloaded and those sounds stay
      // silent. Allowed: a download that FAILS (offline, server
      // down) is reported, never fatal - the rest still plays.
      const g = globalThis as { samples?: unknown };
      const realSamples = g.samples;
      if (typeof realSamples === "function") {
        const real = realSamples as (...a: unknown[]) => Promise<unknown>;
        g.samples = opts.offline
          ? (): Promise<void> => Promise.resolve()
          : (...args: unknown[]): Promise<unknown> =>
              Promise.resolve()
                .then(() => real(...args))
                .catch((e: unknown) => {
                  if (err.isConnected) {
                    err.textContent =
                      "Couldn't download the online sounds (" +
                      (e instanceof Error ? e.message : String(e)) +
                      ") - playing the rest. Check the connection.";
                    err.hidden = false;
                  }
                });
      }
      try {
        await strudel.evaluate(source);
      } finally {
        this.strudelEvalError = null;
        g.samples = realSamples;
      }
      if (status.error !== null) throw status.error;
      this.watchStrudelLog(err);
      await this.startStrudelLights(figure, source, repl);
      // Audio watchdog: if folio's context never starts running
      // (an engine that cannot open an audio device), say so
      // instead of leaving a silent "Playing..." label up.
      const audible = await this.waitStrudelAudio(2000);
      if (!audible) {
        await this.stopStrudel();
        if (err.isConnected) {
          err.textContent =
            "Audio device unavailable - no sound output. Check the " +
            "system's audio output and press Play again.";
          err.hidden = false;
        }
      }
    } catch (e) {
      if (play.isConnected) play.textContent = PLAY_LABEL;
      if (err.isConnected) {
        err.textContent = `Strudel error: ${
          e instanceof Error ? e.message : String(e)
        }`;
        err.hidden = false;
      }
    }
  }

  /**
   * The playing highlight (spec: docs/specs/strudel-blocks.md):
   * the strudel REPL's own technique. The evaluator reports every
   * mini-notation atom's source range up front (miniLocations), so
   * the body is painted once with an addressable span per atom;
   * then every animation frame queries the playing pattern at the
   * scheduler's current cycle and lights the atoms of every hap
   * sounding NOW - all of each hap's source locations, for the
   * hap's whole duration. Lit atoms fade out via CSS when released.
   */
  private async startStrudelLights(
    figure: HTMLElement,
    source: string,
    repl: StrudelRepl,
  ): Promise<void> {
    this.stopStrudelLights();
    const code = figure.querySelector<HTMLElement>("pre.strudel-source > code");
    if (!code) return;
    const tokens = (await tokenizeCode(source, "strudel")) ?? [];
    if (!code.isConnected || this.codeText(code) !== source) return;
    this.stopStrudelLights();
    const marks = paintCode(code, source, tokens, repl.state.miniLocations);
    this.painted.set(figure, source);
    const state: StrudelPlaying = {
      figure,
      code,
      source,
      marks,
      lit: new Set(),
      raf: null,
    };
    this.strudelPlaying = state;
    const tick = (): void => {
      if (this.strudelPlaying !== state) return;
      if (!code.isConnected) {
        this.strudelPlaying = null;
        return;
      }
      const on = new Set<HTMLElement>();
      try {
        const t = repl.scheduler.now();
        const haps = repl.state.pattern?.queryArc(t, t + 1 / 240) ?? [];
        for (const hap of haps) {
          const whole = hap.whole;
          if (!whole || Number(whole.begin) > t || Number(whole.end) <= t) {
            continue;
          }
          for (const loc of hap.context?.locations ?? []) {
            const el = marks.get(`${loc.start}:${loc.end}`);
            if (el) on.add(el);
          }
        }
      } catch {
        // A query error leaves the lights as they were.
      }
      for (const el of state.lit) {
        if (!on.has(el)) el.classList.remove("strudel-on");
      }
      for (const el of on) {
        if (!state.lit.has(el)) el.classList.add("strudel-on");
      }
      state.lit = on;
      state.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  /**
   * Stop the playing highlight: lights out, the atom spans give
   * way to plain syntax colors, and the block's Play button reads
   * Play again. Audio is untouched (stopStrudel hushes).
   */
  private stopStrudelLights(): void {
    const state = this.strudelPlaying;
    if (!state) return;
    this.strudelPlaying = null;
    if (state.raf !== null) cancelAnimationFrame(state.raf);
    for (const el of state.lit) el.classList.remove("strudel-on");
    const play = (
      this.barOf(state.figure) ?? state.figure
    ).querySelector<HTMLElement>(".strudel-play");
    if (play) play.textContent = PLAY_LABEL;
    this.painted.delete(state.figure);
    void this.highlightCode(state.figure);
  }

  /**
   * The playing block's source was edited: the atom ranges no
   * longer match the text, so the lights stop (the audio plays on)
   * and Play offers to apply the edit.
   */
  private freezeStrudelLights(): void {
    const state = this.strudelPlaying;
    if (!state || !state.code.isConnected) return;
    if (this.codeText(state.code) === state.source) return;
    this.strudelPlaying = null;
    if (state.raf !== null) cancelAnimationFrame(state.raf);
    for (const el of state.lit) el.classList.remove("strudel-on");
    const play = (
      this.barOf(state.figure) ?? state.figure
    ).querySelector<HTMLElement>(".strudel-play");
    if (play) play.textContent = UPDATE_LABEL;
  }

  /**
   * Whether folio's AudioContext reached "running" within the
   * window. False means the engine could not start audio output
   * (its context stayed suspended or "interrupted"); the play can
   * at best be visual and the user must be told.
   */
  private async waitStrudelAudio(timeoutMs: number): Promise<boolean> {
    const ctx = this.strudelCtx;
    if (ctx === null) return true; // strudel's own context
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (ctx.state === "running") return true;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return ctx.state === "running";
  }

  /**
   * Stop all strudel playback. Hush is safe to call whether or
   * not the library ever loaded.
   */
  /**
   * Errors that happen DURING playback (a bad scale name, a sound
   * that will not load) never reject anything: strudel logs them per
   * note and plays on. They reach the playing block's header here -
   * otherwise the only symptom is silence.
   */
  private strudelLogListener: ((ev: Event) => void) | null = null;

  private watchStrudelLog(err: HTMLElement): void {
    this.unwatchStrudelLog();
    this.strudelLogListener = (ev: Event) => {
      const message = (ev as CustomEvent<{ message?: unknown }>).detail
        ?.message;
      if (typeof message !== "string") return;
      const m = /^\[([\w.-]+)\] error: (.*)$/s.exec(message);
      if (!m || !err.isConnected) return;
      err.textContent = `Some sounds failed: ${m[2] ?? ""}`;
      err.hidden = false;
    };
    document.addEventListener("strudel.log", this.strudelLogListener);
  }

  private unwatchStrudelLog(): void {
    if (this.strudelLogListener) {
      document.removeEventListener("strudel.log", this.strudelLogListener);
      this.strudelLogListener = null;
    }
  }

  private async stopStrudel(): Promise<void> {
    this.unwatchStrudelLog();
    this.stopStrudelLights();
    for (const play of Array.from(
      this.shadowRoot?.querySelectorAll<HTMLElement>(".strudel-play") ?? [],
    )) {
      play.textContent = PLAY_LABEL;
    }
    // Only a player that is running has anything to hush.
    const strudel = await strudelIfLoaded()?.catch(() => null);
    if (strudel) strudel.hush();
  }

  /**
   * Insert a starter strudel block after the caret's block (the
   * toolbar's music button).
   */
  insertStrudel(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const idx = this.blockIndexAtCaret();
    const { at, replace } = this.insertionPoint(idx);
    this.doc.blocks.splice(at, replace, {
      kind: "code",
      lang: "strudel",
      text: 'note("c a f e")',
    });
    this.render();
    this.emitChange();
  }

  /**
   * The document's tables by id, for cross-table formula
   * references (budget.r3.q2): a table's formulas may read any
   * other table of the same document.
   */
  /** Recalculation results shared within one task (a render, a
   * refresh): a model several tables and charts read is computed once.
   * Dropped at the end of the task, and on every edit. */
  private recalcMemo: RecalcMemo | null = null;

  private memo(): RecalcMemo {
    if (!this.recalcMemo) {
      this.recalcMemo = new WeakMap();
      queueMicrotask(() => {
        this.recalcMemo = null;
      });
    }
    return this.recalcMemo;
  }

  /** A table changed: no result computed before it may be reused. */
  private forgetRecalc(): void {
    this.recalcMemo = null;
  }

  private tablePool(): TablePool {
    const blocks = this.doc?.blocks ?? [];
    return (id: string): Table | undefined => {
      for (const b of blocks) {
        if (b.kind === "table" && b.table.id === id) return b.table;
      }
      return undefined;
    };
  }

  /**
   * Recalculate, keeping a broken formula to its own column: the
   * failing formula is blanked and the table recalculated again, so the
   * rest of the table - and its inspector - stay usable. Its cells read
   * "#ERR"; `errors` maps the column to the message. An error from
   * another table (or one that names no column) blanks every formula.
   */
  private recalcTolerant(table: Table): {
    recalced: Table;
    errors: Map<string, string>;
  } {
    const errors = new Map<string, string>();
    let attempt = table;
    for (let i = 0; i <= table.columns.length; i++) {
      try {
        const recalced = recalcTable(attempt, this.tablePool(), this.memo());
        if (!errors.size) return { recalced, errors };
        const bad = new Set(
          table.columns.flatMap((c, ci) => (errors.has(c.name) ? [ci] : [])),
        );
        return {
          recalced: {
            ...recalced,
            rows: recalced.rows.map((row) =>
              row.map((v, ci) => (bad.has(ci) ? "#ERR" : v)),
            ),
          },
          errors,
        };
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        const m = /^Formula '([^']+)' in table '([^']+)'/.exec(message);
        const col = m && m[2] === table.id ? m[1] : undefined;
        const blank = (keep: (name: string) => boolean): Table => ({
          ...attempt,
          columns: attempt.columns.map((c) =>
            c.type === "formula" && !keep(c.name) ? { ...c, expr: "''" } : c,
          ),
        });
        if (col !== undefined && !errors.has(col)) {
          errors.set(col, message);
          attempt = blank((name) => name !== col);
          continue;
        }
        // Not one of this table's own columns: blank every formula.
        for (const c of table.columns) {
          if (c.type === "formula" && !errors.has(c.name)) {
            errors.set(c.name, message);
          }
        }
        attempt = blank(() => false);
      }
    }
    return { recalced: { ...table, rows: table.rows }, errors };
  }

  private renderTable(
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    idx: number,
  ): HTMLElement {
    const figure = document.createElement("figure");
    figure.dataset.blockIndex = String(idx);
    figure.dataset.tableId = block.table.id;
    // Simple table (a GitHub pipe table) or dataset (`::: table`):
    // spec docs/specs/simple-tables.md.
    figure.dataset.tableKind = block.table.simple ? "table" : "dataset";
    const inspector = this.buildInspector(figure, block);
    figure.appendChild(inspector);
    // A broken formula (a rename that orphaned a reference, bad
    // Jexl) must not take the whole render down: the error shows in
    // place, and the inspector stays up so it can be fixed from the
    // document view.
    const { recalced, errors } = this.recalcTolerant(block.table);
    const shown = new Set<string>();
    for (const [colName, message] of errors) {
      if (shown.has(message)) continue;
      shown.add(message);
      const err = document.createElement("div");
      err.className = "folio-table-error";
      err.textContent = `Table error: ${message}`;
      const ci = block.table.columns.findIndex((c) => c.name === colName);
      if (ci >= 0) {
        err.title = "Click to fix this column's formula";
        // The bar must be reachable from the error itself.
        err.addEventListener("click", () =>
          this.showInspector(figure, block, ci),
        );
      }
      figure.appendChild(err);
    }
    const table = document.createElement("table");
    table.className = "folio-table";
    // Only data cells edit (they set contenteditable themselves):
    // the header, rows, and caption are generated output - typing
    // into them silently diverged from the model (the header was
    // editable by inheritance from the article).
    table.contentEditable = "false";
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    block.table.columns.forEach((col, ci) => {
      // A hidden column is not drawn - but its model index stays on
      // the cells that are, so editing, the inspector and formulas
      // still map to the right column (spec: table-inspector.md).
      if (col.hidden) return;
      const th = document.createElement("th");
      th.dataset.colIndex = String(ci);
      // Only the NAME is editable in place - the unit is a separate
      // read-only annotation. The in-place rename is the document-
      // view counterpart of editing the column name in the YAML.
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = col.name;
      name.contentEditable = "true";
      name.tabIndex = -1;
      // While the name is the edit target the th is all name: the
      // unit hides and the span fills the cell, so the rename
      // feels like editing any other cell instead of a sliver of
      // text bolted next to a read-only annotation.
      name.addEventListener("focus", () => th.classList.add("editing"));
      name.addEventListener("blur", () => {
        th.classList.remove("editing");
        this.commitHeaderRename(name, figure, block, ci);
      });
      th.appendChild(name);
      if (col.unit !== undefined) {
        th.title = col.unit;
        // Units are data, not decoration: the reader should see
        // "q2 (£k)" without hovering anything.
        const unit = document.createElement("span");
        unit.className = "unit";
        unit.textContent = ` (${col.unit})`;
        th.appendChild(unit);
      }
      if (col.type === "number" || col.type === "formula") {
        th.classList.add("num");
      }
      const simpleAlign = this.simpleAlign(block.table, ci);
      if (simpleAlign === "right") th.classList.add("num");
      if (simpleAlign === "center") th.classList.add("align-center");
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    // The viewport: a table longer than the theme's window shows
    // its head rows in flow. The model holds every row - charts,
    // formulas, and queries always see the full dataset - and the
    // status line opens the dataset browser for full-scale work.
    const rowsWindow = this.tableRowsWindow(block.table);
    const totalRows = recalced.rows.length;
    const shownRows = Math.min(totalRows, rowsWindow);
    recalced.rows.slice(0, shownRows).forEach((row, r) => {
      const tr = document.createElement("tr");
      tr.dataset.rowIndex = String(r);
      block.table.columns.forEach((col, c) => {
        if (col.hidden) return;
        const td = document.createElement("td");
        td.dataset.rowIndex = String(r);
        td.dataset.colIndex = String(c);
        const v = row[c];
        if (col.type === "formula") {
          td.classList.add("folio-formula");
          td.contentEditable = "false";
          td.textContent = formatComputed(v, col.format);
          if (typeof v === "number") td.classList.add("num");
          if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
            td.classList.add("date");
          }
        } else if (col.type === "select") {
          // Select chips (spec: select-columns.md): rendered content,
          // dropdown opens on click - not free text.
          td.classList.add("folio-control-cell");
          this.renderControlCell(td, col, v);
          td.contentEditable = "false";
          td.tabIndex = -1;
          td.addEventListener("click", () => {
            if (!td.isConnected) return;
            this.openCellControl(td, block, col);
          });
        } else {
          if (col.type === "number") {
            td.classList.add("num");
          }
          const simpleAlign = this.simpleAlign(block.table, c);
          if (simpleAlign === "right") td.classList.add("num");
          if (simpleAlign === "center") td.classList.add("align-center");
          td.textContent = String(v ?? "");
          if (col.type === "date" || col.type === "datetime") {
            // Dates stay text-editable (type the ISO value); the
            // calendar icon in the cell opens the picker (spec:
            // date-column-controls.md).
            td.classList.add("date");
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "folio-date-btn";
            btn.title =
              col.type === "datetime" ? "Pick a date and time" : "Pick a date";
            btn.innerHTML =
              '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="3.5" width="12" height="10.5" rx="2"/><path d="M2 6.5h12M5.5 2v3M10.5 2v3"/></svg>';
            // Open on MOUSEDOWN, not click: the click's mousedown
            // reveals the inspector bar, the table shifts, and the
            // click then lands off the small icon. preventDefault
            // keeps the article from stealing focus.
            btn.addEventListener("mousedown", (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (td.isConnected) this.openCellControl(td, block, col);
            });
            // Keyboard activation (Enter/Space on the button fires
            // click without a mousedown-open): open only if the
            // mousedown path did not already open it.
            btn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (td.isConnected && this.activeCellPop?.td !== td)
                this.openCellControl(td, block, col);
            });
            td.appendChild(btn);
          }
          // Nested editable, focusable leaf: the cell (not the
          // article) holds focus while it is edited, so blur-based
          // commits and Tab/Enter navigation are real. Without
          // tabindex the browser keeps focus on the article, cell
          // edits never commit, and Tab escapes to the host page
          // toolbar.
          td.contentEditable = "true";
          td.tabIndex = -1;
        }
        td.addEventListener("blur", this.handleCellBlur, true);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    // Totals row (spec: docs/specs/table-totals.md): a derived footer
    // computed from the recalculated rows - never part of the data,
    // so charts, formulas and queries do not see it.
    if (block.table.totals?.length) {
      let totals = new Map<number, Cell>();
      try {
        totals = recalcTotals(recalced, this.tablePool(), this.memo());
      } catch (e) {
        const err = document.createElement("div");
        err.className = "folio-table-error";
        err.textContent = `Totals error: ${e instanceof Error ? e.message : String(e)}`;
        figure.appendChild(err);
      }
      const tfoot = document.createElement("tfoot");
      const tr = document.createElement("tr");
      tr.className = "folio-totals";
      let labelPending = true;
      block.table.columns.forEach((col, ci) => {
        if (col.hidden) return;
        const td = document.createElement("td");
        td.dataset.colIndex = String(ci);
        const tv = totals.get(ci);
        if (tv !== undefined) {
          td.classList.add("folio-total");
          td.textContent = formatComputed(tv, col.format);
          if (typeof tv === "number") td.classList.add("num");
        } else if (labelPending) {
          td.classList.add("folio-total-label");
          td.textContent = "Total";
        }
        labelPending = false;
        tr.appendChild(td);
      });
      tfoot.appendChild(tr);
      table.appendChild(tfoot);
    }
    // Browsers hand click focus to the article (the outer editing
    // host), so cell commits and Tab/Enter navigation would never see
    // a focused cell. Focus the clicked data cell ourselves: record
    // on mousedown, focus on mouseup, and restore the caret at the
    // click position (unless the mouse was dragged, which means the
    // user was selecting text - leave the selection alone).
    table.addEventListener("focusin", (ev) => {
      const cell = (ev.target as HTMLElement).closest(
        "td[data-row-index]",
      ) as HTMLTableCellElement | null;
      if (cell) this.lastCell = cell;
      this.leaveNewRow(ev.target as HTMLElement);
      if (cell) this.modelFollowsRow(block, Number(cell.dataset.rowIndex));
      const nameSpan = (ev.target as HTMLElement).closest(
        "thead th .name",
      ) as HTMLElement | null;
      if (nameSpan) this.lastHeaderName = nameSpan;
    });
    let cellClick: {
      cell: HTMLTableCellElement;
      x: number;
      y: number;
    } | null = null;
    table.addEventListener("mousedown", (ev) => {
      const cell = (ev.target as HTMLElement).closest(
        "td[data-row-index]",
      ) as HTMLTableCellElement | null;
      if (!cell) {
        // Clicking a column heading opens that column in the
        // inspector (its unit is a separate field there - the
        // heading itself is never edited in place).
        const th = (ev.target as HTMLElement).closest(
          "th[data-col-index]",
        ) as HTMLElement | null;
        if (th) {
          // The name is a nested editable: focus it on MOUSEDOWN,
          // before the inspector bar reveals and shifts the table
          // under the pointer (a mouseup-based focus lands on the
          // bar, never the table). The whole th is the name's
          // target - except the unit span, which opens the column
          // in the inspector and nothing more.
          const onUnit =
            (ev.target as HTMLElement).closest("thead th .unit") !== null;
          if (!onUnit) {
            // Cancel the native default: clicking a non-editable
            // region of the article hands focus to the article
            // (the editing host) AFTER our focus(), undoing it.
            ev.preventDefault();
            const nameSpan = th.querySelector(
              "span.name",
            ) as HTMLElement | null;
            if (nameSpan) {
              nameSpan.focus();
              // Caret at the click position - including past the end
              // of the name (the th is wider than its text) and on
              // engines whose caretRangeFromPoint does not pierce the
              // shadow root.
              const at = this.caretNearPoint(nameSpan, ev.clientX, ev.clientY);
              if (at) this.setCaret(at.node, at.offset);
            }
          }
          this.showInspector(figure, block, Number(th.dataset.colIndex));
        }
        return;
      }
      // Any cell click focuses its column in the inspector bar -
      // formula cells especially: they are read-only in the table
      // but their expression is the bar's whole point.
      this.showInspector(figure, block, Number(cell.dataset.colIndex));
      if (cell.contentEditable === "true") {
        cellClick = { cell, x: ev.clientX, y: ev.clientY };
      }
    });
    table.addEventListener("mouseup", (ev) => {
      const pending = cellClick;
      cellClick = null;
      if (pending) {
        const dragged =
          Math.hypot(ev.clientX - pending.x, ev.clientY - pending.y) > 3;
        pending.cell.focus();
        if (!dragged) {
          // Caret at the click position on every engine (WebKitGTK's
          // caretRangeFromPoint does not pierce the shadow root).
          const at = this.caretNearPoint(pending.cell, pending.x, pending.y);
          if (at) this.setCaret(at.node, at.offset);
        }
      }
    });
    // A table wider than the page scrolls sideways INSIDE it -
    // never past the paper's edge.
    const scroller = document.createElement("div");
    scroller.className = "folio-table-scroll";
    scroller.appendChild(table);
    figure.appendChild(scroller);
    fitTable(scroller, table);
    if (shownRows < totalRows) {
      const more = document.createElement("div");
      more.className = "folio-table-more";
      more.contentEditable = "false";
      more.textContent = `${totalRows.toLocaleString()} rows × ${block.table.columns.length} columns — showing first ${shownRows}`;
      const open = document.createElement("button");
      open.className = "ds-open";
      open.type = "button";
      open.textContent = "Open dataset";
      open.addEventListener("mousedown", (ev) => {
        // The document must not steal focus before the overlay
        // opens (the insert-group buttons' rule).
        ev.preventDefault();
        ev.stopPropagation();
      });
      open.addEventListener("click", () => {
        this.openDataset(block.table.id);
      });
      more.appendChild(open);
      figure.appendChild(more);
    }
    if (block.table.caption) {
      const cap = document.createElement("figcaption");
      cap.contentEditable = "false";
      cap.textContent = block.table.caption;
      figure.appendChild(cap);
    }
    // Imported data names its source - a citation, so it reads in the
    // document's style and its reference is listed - and says when
    // its terms do not allow sharing, on screen and on paper.
    const personal = block.table.licence === "personal-use";
    if (block.table.cite || personal) {
      const src = document.createElement("div");
      src.className = "folio-table-source";
      src.contentEditable = "false";
      src.innerHTML = block.table.cite
        ? `Source: ${inlineMarkdownToHtml(`@${block.table.cite}`, this.inlineOpts())}`
        : "";
      if (personal) src.appendChild(personalMark(Boolean(block.table.cite)));
      figure.appendChild(src);
    }
    return figure;
  }

  /**
   * The table inspector (spec: docs/specs/table-inspector.md):
   * an Excel-style bar at the top of a table figure. Clicking a
   * cell shows the clicked column's properties - type, unit,
   * format, and for formula columns the expression (the ƒx field
   * Excel users look for) - all editable in place. Edits write to
   * the model and re-render the table; the document stays the
   * source of truth exactly as if the YAML was edited by hand.
   */
  private buildInspector(
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
  ): HTMLElement {
    const bar = document.createElement("div");
    bar.className = "folio-inspector";
    // The table bar is one of the sub-bar's morph modes
    // (docs/design/sub-bar-figure-context.md): with a host slot it
    // moves there on reveal instead of appearing in flow.
    bar.dataset.inspectorMode = "morph";
    // A real editable region inside the contenteditable article
    // would swallow keystrokes; inputs here must own them.
    bar.contentEditable = "false";
    bar.hidden = true;
    // The shared inspector contract: Esc inside the bar dismisses
    // early; a click outside the figure dismisses otherwise.
    bar.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        bar.hidden = true;
      }
    });

    const colSel = document.createElement("select");
    colSel.className = "insp-col";
    colSel.title = "Column";
    colSel.setAttribute("aria-label", "Column");
    colSel.addEventListener("change", () => {
      this.showInspector(figure, block, Math.max(colSel.selectedIndex, 0));
    });

    // Visible: render-time only - a hidden column stays in the data
    // (formulas, charts, filters, the dataset browser all see it).
    const visLbl = document.createElement("label");
    visLbl.className = "insp-vis";
    const visBox = document.createElement("input");
    visBox.type = "checkbox";
    visBox.className = "insp-visible";
    visBox.title =
      "Show this column in the table - a hidden column stays in the data: formulas, charts and the dataset browser still see it";
    visBox.setAttribute("aria-label", "Column visible in the table");
    visBox.addEventListener("change", () => {
      const c = Math.max(colSel.selectedIndex, 0);
      this.patchColumn(figure, block, c, {
        hidden: visBox.checked ? undefined : true,
      });
    });
    visLbl.append(visBox, " visible");

    // The bar says WHICH kind of table this is, and offers the way to
    // the other kind (spec: docs/specs/simple-tables.md).
    const kind = document.createElement("span");
    kind.className = "insp-kind";
    const convert = document.createElement("button");
    convert.type = "button";
    convert.className = "insp-convert";
    convert.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    if (block.table.simple) {
      kind.textContent = "Table";
      kind.title =
        "A simple table: a standard Markdown pipe table, readable on GitHub";
      convert.textContent = "Make it a dataset";
      convert.title =
        "Give it an id, typed columns, units, formulas and a caption - and let charts use it. Saved as a ::: table block.";
      convert.addEventListener("click", () => this.tableToDataset(block));
      bar.append(kind, colSel, convert);
      return bar;
    }
    kind.textContent = `Dataset · ${block.table.id}`;
    kind.title = `@${block.table.id} - a dataset: typed columns, units, formulas and a caption; charts and other tables refer to it by id`;
    const blocker = this.simpleBlocker(block.table);
    convert.textContent = "Convert to table";
    convert.classList.toggle("blocked", blocker !== null);
    convert.title =
      blocker ??
      "Save it as a standard Markdown pipe table (nothing is lost: it has no formulas, units, caption or references)";
    // A blocked conversion SAYS why, visibly, on press - a disabled
    // button with a hover-only reason is invisible on touch.
    const note = document.createElement("span");
    note.className = "insp-note";
    note.setAttribute("role", "status");
    note.hidden = true;
    convert.addEventListener("click", () => {
      const why = this.simpleBlocker(block.table);
      if (why === null) {
        this.tableToSimple(block);
        return;
      }
      note.textContent = `Can't convert: ${why}`;
      note.hidden = false;
    });
    const chartBtn = document.createElement("button");
    chartBtn.type = "button";
    chartBtn.className = "insp-chart";
    chartBtn.appendChild(iconSvg(CHART_TYPE_ICONS.bar));
    const chartLbl = document.createElement("span");
    chartLbl.textContent = "Chart it";
    chartBtn.appendChild(chartLbl);
    chartBtn.title = "Insert a chart of this dataset below it";
    chartBtn.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    chartBtn.addEventListener("click", () => {
      this.chartTable(block.table.id);
    });

    const typeSel = document.createElement("select");
    typeSel.className = "insp-type";
    typeSel.title = "Column type";
    for (const t of [
      "text",
      "number",
      "date",
      "datetime",
      "select",
      "formula",
    ]) {
      const o = document.createElement("option");
      o.value = t;
      o.textContent = t;
      typeSel.appendChild(o);
    }
    typeSel.addEventListener("change", () => {
      const type = typeSel.value as Table["columns"][number]["type"];
      const c = Math.max(colSel.selectedIndex, 0);
      // Dates are kept ISO: what reads as a date is rewritten so.
      if (type === "date") {
        for (const row of block.table.rows) {
          const iso = toIso(String(row[c] ?? ""));
          if (iso) row[c] = iso;
        }
      }
      const patch: Record<string, unknown> = { type };
      // A formula column with an empty expression breaks recalc;
      // a fresh formula starts at a constant 0.
      if (type === "formula" && !block.table.columns[c]?.expr) {
        patch.expr = "0";
      }
      // A fresh select column needs options (spec: select-columns.md).
      if (type === "select" && !block.table.columns[c]?.options) {
        patch.options = ["new"];
      }
      this.patchColumn(figure, block, c, patch);
    });

    // Select-column extras (options list + multi), shown in the column
    // group only while the type is select.
    const optWrap = document.createElement("span");
    optWrap.className = "insp-select-opts";
    const optInp = document.createElement("input");
    optInp.className = "insp-options";
    optInp.type = "text";
    optInp.placeholder = "options: a, b, c";
    optInp.title = "Comma-separated option list";
    optInp.addEventListener("change", () => {
      const c = Math.max(colSel.selectedIndex, 0);
      const options = optInp.value
        .split(",")
        .map((x) => x.trim())
        .filter((x) => x !== "");
      this.patchColumn(figure, block, c, {
        options: options.length ? options : undefined,
      });
    });
    optWrap.appendChild(optInp);
    const multiLabel = document.createElement("label");
    multiLabel.className = "insp-multi";
    const multiCb = document.createElement("input");
    multiCb.type = "checkbox";
    multiCb.addEventListener("change", () => {
      const c = Math.max(colSel.selectedIndex, 0);
      this.patchColumn(figure, block, c, {
        multi: multiCb.checked || undefined,
      });
    });
    multiLabel.appendChild(multiCb);
    multiLabel.appendChild(document.createTextNode(" multi"));
    optWrap.appendChild(multiLabel);

    const unitInp = document.createElement("input");
    unitInp.className = "insp-unit";
    unitInp.type = "text";
    unitInp.placeholder = "unit";
    unitInp.title = "Unit, shown in the column header";
    const unitPatch = (): void => {
      const c = Math.max(colSel.selectedIndex, 0);
      const v = unitInp.value.trim();
      this.patchColumn(figure, block, c, v ? { unit: v } : { unit: undefined });
    };
    unitInp.addEventListener("change", unitPatch);
    unitInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        unitPatch();
      }
    });

    const fmtSel = document.createElement("select");
    fmtSel.className = "insp-format";
    fmtSel.title = "Value format";
    const fmtNone = document.createElement("option");
    fmtNone.value = "default";
    fmtNone.textContent = "plain";
    fmtSel.appendChild(fmtNone);
    const fmtPct = document.createElement("option");
    fmtPct.value = "percent";
    fmtPct.textContent = "percent";
    fmtSel.appendChild(fmtPct);
    const fmtMoney = document.createElement("option");
    fmtMoney.value = "currency";
    fmtMoney.textContent = "money (1,234.56)";
    fmtSel.appendChild(fmtMoney);
    fmtSel.addEventListener("change", () => {
      const c = Math.max(colSel.selectedIndex, 0);
      this.patchColumn(figure, block, c, {
        format:
          fmtSel.value === "percent" || fmtSel.value === "currency"
            ? fmtSel.value
            : undefined,
      });
    });

    // The formula bar: a full-width row under the controls, with a
    // textarea big enough to edit a long expression (Excel's formula
    // bar, in the bar). Enter applies; Shift+Enter is a newline.
    const fxRow = document.createElement("div");
    fxRow.className = "insp-fx-row";
    const fx = document.createElement("span");
    fx.className = "insp-fx";
    fx.textContent = "ƒx";
    const exprInp = document.createElement("textarea");
    exprInp.className = "insp-expr";
    exprInp.rows = 2;
    exprInp.placeholder = "formula (Jexl)";
    exprInp.title =
      "The column's Jexl expression - Enter applies, Shift+Enter for a new line";
    exprInp.setAttribute("aria-label", "Formula (Jexl)");
    const exprPatch = (): void => {
      const c = Math.max(colSel.selectedIndex, 0);
      const v = exprInp.value.trim();
      this.patchColumn(figure, block, c, { expr: v === "" ? "0" : v });
    };
    exprInp.addEventListener("change", exprPatch);
    exprInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        exprPatch();
      }
    });
    fxRow.append(fx, exprInp);

    const capInp = document.createElement("input");
    capInp.className = "insp-caption";
    capInp.type = "text";
    capInp.placeholder = "caption";
    capInp.title = "Table caption (empty removes it)";
    const capPatch = (): void => {
      const v = capInp.value.trim();
      if (v) block.table.caption = v;
      else delete block.table.caption;
      const cap = figure.querySelector("figcaption");
      if (v && cap) cap.textContent = v;
      else if (v && !cap) {
        const el = document.createElement("figcaption");
        el.contentEditable = "false";
        el.textContent = v;
        figure.appendChild(el);
      } else if (!v && cap) {
        cap.remove();
      }
      this.emitChange();
    };
    capInp.addEventListener("change", capPatch);
    capInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        capPatch();
      }
    });

    // The way into the full-window sheet: a labelled button (a bare
    // glyph said nothing), same action as the context menu's top item.
    const dsBtn = document.createElement("button");
    dsBtn.className = "insp-dataset";
    dsBtn.type = "button";
    dsBtn.title =
      "Open the dataset browser: the whole table in a full-window spreadsheet view (all rows)";
    dsBtn.appendChild(iconSvg(MENU_ICONS["open-dataset"]));
    const dsLabel = document.createElement("span");
    dsLabel.textContent = "Open dataset";
    dsBtn.appendChild(dsLabel);
    dsBtn.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    dsBtn.addEventListener("click", () => {
      this.openDataset(block.table.id);
    });

    // How many rows show in the page - the data itself is never cut
    // (spec: docs/specs/dataset-browser.md, "Rows shown").
    const rowsSel = document.createElement("select");
    rowsSel.className = "insp-rows";
    rowsSel.setAttribute("aria-label", "Rows shown");
    const dflt = this.tableRowsWindow();
    rowsSel.title = `Rows shown in the page (charts and formulas use them all); default: ${String(dflt)}`;
    const counts = [5, 10, 25, 50, 100];
    if (
      typeof block.table.show === "number" &&
      !counts.includes(block.table.show)
    ) {
      counts.push(block.table.show);
      counts.sort((a, b) => a - b);
    }
    for (const [value, label] of [
      ["default", "Rows: default"],
      ...counts.map((n) => [String(n), `Rows: ${String(n)}`]),
      ["all", "Rows: all"],
    ]) {
      const o = document.createElement("option");
      o.value = value ?? "";
      o.textContent = label ?? "";
      rowsSel.appendChild(o);
    }
    rowsSel.value =
      block.table.show === undefined ? "default" : String(block.table.show);
    rowsSel.addEventListener("change", () => {
      const v = rowsSel.value;
      if (v === "default") delete block.table.show;
      else block.table.show = v === "all" ? "all" : Number(v);
      const c = Math.max(colSel.selectedIndex, 0);
      const host = figure.parentElement;
      this.refreshTableBlock(figure, block);
      const fresh = host?.querySelector<HTMLElement>(
        `figure[data-table-id="${block.table.id}"]`,
      );
      if (fresh) this.showInspector(fresh, block, c);
      this.emitChange();
    });
    // The column picker and all the column's formatting options sit
    // together in one toolbar-style group box - the box is the
    // "column editor" (spec: docs/specs/table-inspector.md,
    // "Spreadsheet-style bar layout"): the picker at its left edge
    // (the name box), everything inside applies to the picked column.
    const fmtGroup = document.createElement("div");
    fmtGroup.className = "insp-group";
    fmtGroup.setAttribute("role", "group");
    fmtGroup.append(colSel, visLbl, typeSel, unitInp, fmtSel, optWrap);
    // The bar is scoped rows, not a flat wrap (spec:
    // docs/specs/table-inspector.md, "Spreadsheet-style bar
    // layout"): row 1 is table-level controls in a fixed order -
    // id, Open dataset, Convert, Rows, Chart it; then the caption on
    // its own full-width line; then the column editor (the group box)
    // and its ƒx row, contiguous, sharing the accent left edge,
    // nearest the table.
    const tableRow = document.createElement("div");
    tableRow.className = "insp-table-row";
    // Rows + Chart it wrap as ONE unit (never "Chart it" alone on a
    // second line); the kind label truncates, so row 1 fits a page.
    const pair = document.createElement("div");
    pair.className = "insp-pair";
    pair.append(rowsSel, chartBtn);
    tableRow.append(kind, dsBtn, convert, pair, note);
    const capRow = document.createElement("div");
    capRow.className = "insp-cap-row";
    capRow.appendChild(capInp);
    bar.append(tableRow, capRow, fmtGroup, fxRow);
    return bar;
  }

  /**
   * A simple table's display alignment for column `c`: the
   * delimiter row's marker, or - unmarked - right when every
   * non-empty cell is a number (ADR-0002: alignment derives from the
   * data). Datasets return null (their column type decides).
   */
  private simpleAlign(
    table: Table,
    c: number,
  ): "left" | "right" | "center" | null {
    if (!table.simple) return null;
    const a = table.simple.align[c] ?? "none";
    if (a !== "none") return a;
    const cells = table.rows
      .map((r) => String(r[c] ?? "").trim())
      .filter((v) => v !== "");
    return cells.length > 0 && cells.every((v) => NUMERIC_RE.test(v))
      ? "right"
      : null;
  }

  /** Why a dataset cannot become a simple table without losing
   * something - or null when it can. */
  private simpleBlocker(table: Table): string | null {
    const names = (pred: (c: Table["columns"][number]) => boolean): string =>
      table.columns
        .filter(pred)
        .map((c) => c.name)
        .join(", ");
    const formulas = names((c) => c.type === "formula");
    if (formulas) {
      return `${formulas} ${formulas.includes(",") ? "are formulas" : "is a formula"}, and formulas need a dataset`;
    }
    const typed = names((c) => c.type !== "text" && c.type !== "number");
    if (typed) return `${typed} has a type only a dataset can hold`;
    const units = names((c) => c.unit !== undefined || c.format !== undefined);
    if (units) return `${units} has a unit or format, which needs a dataset`;
    if (table.caption !== undefined) return "its caption needs a dataset";
    if (table.import !== undefined) return "imported data stays a dataset";
    const charts = (this.doc?.blocks ?? []).filter(
      (b) => b.kind === "chart" && b.chart.source === table.id,
    ).length;
    const formulaRefs = (this.doc?.blocks ?? []).some(
      (b) =>
        b.kind === "table" &&
        b.table.columns.some((c) => c.expr?.includes(`@${table.id}`)),
    );
    if (charts > 0 || formulaRefs) {
      const what = [
        charts > 0 ? `${String(charts)} chart${charts > 1 ? "s" : ""}` : "",
        formulaRefs ? "formulas in other tables" : "",
      ]
        .filter(Boolean)
        .join(" and ");
      return `${what} use${charts === 1 && !formulaRefs ? "s" : ""} this dataset`;
    }
    return null;
  }

  /** Simple table -> dataset: a real id, number columns typed. */
  private tableToDataset(
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
  ): void {
    const t = block.table;
    const ids = new Set(
      (this.doc?.blocks ?? []).flatMap((b) =>
        b.kind === "table" && !b.table.simple ? [b.table.id] : [],
      ),
    );
    let n = 1;
    while (ids.has(`table-${String(n)}`)) n++;
    t.id = `table-${String(n)}`;
    t.columns.forEach((col, c) => {
      const cells = t.rows.map((r) => String(r[c] ?? "").trim());
      const numeric =
        cells.some((v) => v !== "") &&
        cells.every((v) => v === "" || NUMERIC_RE.test(v));
      col.type = numeric ? "number" : "text";
      if (numeric) {
        for (const r of t.rows) {
          const v = String(r[c] ?? "").trim();
          r[c] = v === "" ? "" : Number(v.replaceAll(",", ""));
        }
      }
    });
    delete t.simple;
    this.render();
    this.emitChange();
    const numbers = t.columns
      .filter((c) => c.type === "number")
      .map((c) => c.name);
    this.status(
      `Now a dataset (${t.id})` +
        (numbers.length > 0
          ? ` - ${numbers.join(", ")} ${numbers.length > 1 ? "are now number columns" : "is now a number column"}`
          : ""),
    );
  }

  /** A short message for the host's status line. */
  private status(message: string): void {
    this.dispatchEvent(
      new CustomEvent("folio-status", {
        detail: { message },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /**
   * Insert a chart of dataset `tableId` right below it: the first
   * text column as categories, the first number/formula column as
   * values, a bar chart (spec: docs/specs/simple-tables.md, "Charts").
   * Returns why it could not, or null on success.
   */
  chartTable(
    tableId: string,
    placeAt?: number,
    heatmap = false,
  ): string | null {
    if (!this.doc) return "No document";
    const tableAt = this.doc.blocks.findIndex(
      (b) => b.kind === "table" && !b.table.simple && b.table.id === tableId,
    );
    const block = this.doc.blocks[tableAt];
    if (block?.kind !== "table") return "Charts are drawn from a dataset";
    // Below the dataset (Chart it), or where the caret is (palette).
    const at = placeAt !== undefined ? placeAt - 1 : tableAt;
    const cols = block.table.columns;
    const value = cols.find((c) => c.type === "number" || c.type === "formula");
    if (!value) return "A chart needs a number or formula column";
    // A heatmap plots x, y and a value: group by the first two text
    // columns and count rows (the reporting shape); with fewer than
    // two text columns, select three columns and let repeated pairs
    // sum in the renderer.
    if (heatmap) {
      const texts = cols.filter((c) => c.type === "text");
      const a = texts[0];
      const b = texts[1];
      if (a && b) {
        this.spliceChartBlock(
          at,
          tableId,
          {
            query: {
              group: [a.name, b.name],
              agg: { n: "count" },
              select: [a.name, b.name, "n"],
            },
            type: "heatmap",
          },
          placeAt !== undefined,
        );
        return null;
      }
      if (cols.length >= 3) {
        this.spliceChartBlock(
          at,
          tableId,
          {
            query: { select: cols.slice(0, 3).map((c) => c.name) },
            type: "heatmap",
          },
          placeAt !== undefined,
        );
        return null;
      }
      return "A heatmap needs three columns: x, y and a value";
    }
    // A time series (a date column) is a line over time, every number
    // column a line of its own.
    const dated = cols.find((c) => c.type === "date");
    const label =
      dated ?? cols.find((c) => c !== value && c.type === "text") ?? cols[0];
    // A LONG table repeats its labels (Mon, Mon, Mon ...): a first
    // chart that plots every row reads as nonsense. When another text
    // column tells the repeats apart, split by it (one series each).
    const li = label ? cols.indexOf(label) : -1;
    const labels =
      li < 0 ? [] : block.table.rows.map((r) => String(r[li] ?? ""));
    const repeats = new Set(labels).size < labels.length;
    const splitBy = repeats
      ? cols.find((c) => c !== label && c !== value && c.type === "text")
      : undefined;
    this.spliceChartBlock(
      at,
      tableId,
      {
        query: {
          select: dated
            ? [
                dated.name,
                ...cols
                  .filter((c) => c.type === "number" || c.type === "formula")
                  .slice(0, 6)
                  .map((c) => c.name),
              ]
            : [label?.name ?? value.name, value.name],
        },
        type: dated ? "line" : "bar",
        ...(splitBy && !dated ? { series: splitBy.name } : {}),
      },
      placeAt !== undefined,
    );
    return null;
  }

  /** Splice a chart block in after block `at`, dress it with a unique
   * id and the table's caption, render; when placed at the caret
   * (palette), carry the caret on below the chart. */
  private spliceChartBlock(
    at: number,
    tableId: string,
    chart: {
      query: Chart["query"];
      type: Chart["type"];
      series?: string;
    },
    carryCaret: boolean,
  ): void {
    if (!this.doc) return;
    const tableBlock = this.doc.blocks.find(
      (b) => b.kind === "table" && b.table.id === tableId,
    );
    const ids = new Set(
      this.doc.blocks.flatMap((b) =>
        b.kind === "chart" && b.chart.id ? [b.chart.id] : [],
      ),
    );
    let id = `${tableId}-chart`;
    for (let n = 2; ids.has(id); n++) id = `${tableId}-chart-${String(n)}`;
    this.doc.blocks.splice(at + 1, 0, {
      kind: "chart",
      chart: {
        id,
        source: tableId,
        ...chart,
        ...(tableBlock?.kind === "table" && tableBlock.table.caption
          ? { caption: tableBlock.table.caption }
          : {}),
      },
    });
    this.render();
    this.emitChange();
    this.shadowRoot
      ?.querySelector<HTMLElement>(
        `article.folio-doc > [data-block-index="${String(at + 1)}"]`,
      )
      ?.scrollIntoView({ block: "center" });
    // The caret carries on below the chart, so typing is not lost.
    if (carryCaret && this.doc.blocks[at + 2]) {
      this.focusBlockStart(at + 2);
    }
  }

  /**
   * The palette's "Insert a chart": chart the dataset at the caret,
   * else the nearest dataset above it. Returns why it could not.
   */
  insertChart(): string | null {
    if (!this.doc) return "No document";
    this.adoptPageEdits();
    const at = this.datasetAtCaret();
    if (!at) {
      return 'Charts are drawn from a dataset - insert one, or click a table\'s "Make it a dataset"';
    }
    // The chart goes where the caret is, not under its dataset.
    return this.chartTable(
      at.id,
      at.placeAt !== undefined ? this.insertionPoint(at.placeAt).at : undefined,
    );
  }

  /**
   * The palette's "Insert a heatmap chart": like insertChart, but the
   * new chart is a heatmap - grouped by the dataset's first two text
   * columns with a row count (spec: docs/specs/chart-rendering.md,
   * "Heatmap"). Returns why it could not.
   */
  insertHeatmap(): string | null {
    if (!this.doc) return "No document";
    this.adoptPageEdits();
    const at = this.datasetAtCaret();
    if (!at) {
      return 'A heatmap is drawn from a dataset - insert one, or click a table\'s "Make it a dataset"';
    }
    return this.chartTable(
      at.id,
      at.placeAt !== undefined ? this.insertionPoint(at.placeAt).at : undefined,
      true,
    );
  }

  /**
   * The palette's "Insert a Gantt chart" (spec: docs/specs/
   * chart-rendering.md, "Gantt"): the first text column names the
   * tasks, the first two date columns span them. Returns why not.
   */
  insertGantt(): string | null {
    if (!this.doc) return "No document";
    this.adoptPageEdits();
    const at = this.datasetAtCaret();
    if (!at) {
      return 'A Gantt chart is drawn from a dataset - insert one, or click a table\'s "Make it a dataset"';
    }
    const tableAt = this.doc.blocks.findIndex(
      (b) => b.kind === "table" && !b.table.simple && b.table.id === at.id,
    );
    const block = this.doc.blocks[tableAt];
    if (block?.kind !== "table") return "A Gantt chart is drawn from a dataset";
    const task = block.table.columns.find((c) => c.type === "text");
    const dates = block.table.columns.filter((c) => c.type === "date");
    const start = dates[0];
    const end = dates[1];
    if (!task || !start || !end) {
      return "A Gantt chart needs a text column and two date columns (a start and an end)";
    }
    // The chart goes where the caret is, not under its dataset (the
    // palette insert contract the other chart types follow).
    const place =
      at.placeAt !== undefined
        ? this.insertionPoint(at.placeAt).at - 1
        : tableAt;
    this.spliceChartBlock(
      place,
      at.id,
      {
        query: { select: [task.name, start.name, end.name] },
        type: "gantt",
      },
      at.placeAt !== undefined,
    );
    return null;
  }

  /**
   * The palette's "Insert a kanban board" (spec: docs/specs/
   * kanban.md): the dataset's first select column becomes the lanes,
   * its first text column the card titles. Returns why not.
   */
  insertKanban(): string | null {
    if (!this.doc) return "No document";
    this.adoptPageEdits();
    const at = this.datasetAtCaret();
    if (!at) {
      return 'A kanban board is drawn from a dataset - insert one, or click a table\'s "Make it a dataset"';
    }
    const tableAt = this.doc.blocks.findIndex(
      (b) => b.kind === "table" && !b.table.simple && b.table.id === at.id,
    );
    const block = this.doc.blocks[tableAt];
    if (block?.kind !== "table") {
      return "A kanban board is drawn from a dataset";
    }
    const lane = block.table.columns.find(
      (c) => c.type === "select" && c.multi !== true,
    );
    const card = block.table.columns.find((c) => c.type === "text");
    if (!lane || !card) {
      return "A kanban board needs a select column for its lanes and a text column for its cards";
    }
    const order = block.table.columns.find(
      (c) => c.type === "number" && c !== card,
    );
    this.spliceKanbanBlock(
      at.placeAt !== undefined
        ? this.insertionPoint(at.placeAt).at - 1
        : tableAt,
      at.id,
      {
        lane: lane.name,
        card: card.name,
        ...(order ? { order: order.name } : {}),
      },
      at.placeAt !== undefined,
    );
    return null;
  }

  /** A kanban block spliced after `at`, with the next free id. */
  private spliceKanbanBlock(
    at: number,
    tableId: string,
    kanban: Omit<Kanban, "id" | "source">,
    carryCaret: boolean,
  ): void {
    if (!this.doc) return;
    const ids = new Set(
      this.doc.blocks.flatMap((b) =>
        b.kind === "kanban" && b.kanban.id ? [b.kanban.id] : [],
      ),
    );
    let id = `${tableId}-board`;
    for (let n = 2; ids.has(id); n++) id = `${tableId}-board-${String(n)}`;
    this.doc.blocks.splice(at + 1, 0, {
      kind: "kanban",
      kanban: { id, source: tableId, ...kanban },
    });
    this.render();
    this.emitChange();
    this.shadowRoot
      ?.querySelector<HTMLElement>(
        `article.folio-doc > [data-block-index="${String(at + 1)}"]`,
      )
      ?.scrollIntoView({ block: "center" });
    // The caret carries on below the board, so typing is not lost.
    if (carryCaret && this.doc.blocks[at + 2]) {
      this.focusBlockStart(at + 2);
    }
  }

  /** The dataset at the caret, else the nearest above (else below):
   * {id, placeAt} - or null when there is none. */
  private datasetAtCaret(): {
    id: string;
    placeAt?: number | undefined;
  } | null {
    if (!this.doc) return null;
    const at = this.blockIndexAtCaret();
    const isDataset = (i: number): boolean => {
      const b = this.doc?.blocks[i];
      return b?.kind === "table" && !b.table.simple;
    };
    // The nearest dataset above the caret; else the nearest below (a
    // fresh import sits just under it); else none.
    let found = -1;
    for (let i = at >= 0 ? at : this.doc.blocks.length - 1; i >= 0; i--) {
      if (isDataset(i)) {
        found = i;
        break;
      }
    }
    if (found < 0) {
      for (let i = Math.max(at, 0); i < this.doc.blocks.length; i++) {
        if (isDataset(i)) {
          found = i;
          break;
        }
      }
    }
    const b = this.doc.blocks[found];
    if (b?.kind === "table") {
      return { id: b.table.id, placeAt: at >= 0 ? at : undefined };
    }
    return null;
  }

  /**
   * The palette's "Insert a swarm figure" / "Insert a flow figure":
   * a motion block after the caret's block. Swarm runs the built-in
   * seeded sim (no data needed); flow needs an edge-list dataset at
   * the caret (the nearest above/below). Returns why it could not.
   */
  insertMotion(type: "swarm" | "flow"): string | null {
    if (!this.doc) return "No document";
    this.adoptPageEdits();
    const at = this.blockIndexAtCaret();
    const placeAt = at >= 0 ? this.insertionPoint(at).at : undefined;
    const motion: Motion = {
      id: `${type}-${String(this.doc.blocks.length)}`,
      type,
    };
    if (type === "flow") {
      const ds = this.datasetAtCaret();
      if (!ds) {
        return "A flow figure reads an edge-list dataset (from, to, qty, speed) - make one first";
      }
      motion.source = ds.id;
    }
    const atIdx =
      placeAt !== undefined ? placeAt - 1 : this.doc.blocks.length - 1;
    this.doc.blocks.splice(atIdx + 1, 0, { kind: "motion", motion });
    this.render();
    this.emitChange();
    return null;
  }

  /** Dataset -> simple table, only when nothing would be lost. */
  private tableToSimple(
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
  ): void {
    const t = block.table;
    if (this.simpleBlocker(t) !== null) return;
    t.simple = {
      align: t.columns.map((c) => (c.type === "number" ? "right" : "none")),
    };
    t.rows = t.rows.map((r) => t.columns.map((_, c) => String(r[c] ?? "")));
    for (const c of t.columns) {
      c.type = "text";
      delete c.width;
      delete c.align;
    }
    this.render();
    this.emitChange();
    this.status("Now a simple Markdown table");
  }

  /**
   * A figure inspector bar: shown by clicking its figure, hidden
   * by clicking elsewhere (the shared .folio-inspector hide logic
   * in the article's mousedown). All figure inspectors follow the
   * table inspector contract - edits are model writes that reach
   * the Markdown source; the figure re-renders in place.
   */
  private figureBar(): HTMLElement {
    const bar = document.createElement("div");
    // Same contract as the table inspector (spec: docs/specs/
    // figure-inspectors.md): reveal on a click inside the figure,
    // hide on any click outside it. Esc inside the bar dismisses
    // early - no close button, there is nothing else to click.
    bar.className = "folio-inspector figure-inspector";
    bar.contentEditable = "false";
    bar.hidden = true;
    bar.addEventListener("mousedown", (ev) => {
      // Clicks on the bar must not hide it (the figure check in
      // the article handler covers this, but keep the bar's own
      // clicks from reaching figure-level handlers).
      ev.stopPropagation();
    });
    bar.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        bar.hidden = true;
      }
    });
    return bar;
  }

  /**
   * The chart inspector (spec: docs/specs/figure-inspectors.md):
   * source table, type, selected columns, Jexl filter, sort, and
   * caption - the whole chart directive editable in the document
   * view. Apply redraws the chart in place.
   */
  private buildChartInspector(
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "chart" }>,
  ): HTMLElement {
    const bar = this.figureBar();
    // The chart bar is one of the sub-bar's morph modes
    // (docs/design/sub-bar-figure-context.md): with a host slot it
    // moves there on reveal instead of appearing in flow.
    bar.dataset.inspectorMode = "morph";
    // The type picker is a segmented icon control, in the toolbar's
    // visual language (spec: docs/specs/figure-inspectors.md).
    const typeSeg = document.createElement("div");
    typeSeg.className = "insp-seg insp-type";
    typeSeg.setAttribute("role", "group");
    typeSeg.setAttribute("aria-label", "Chart type");
    typeSeg.title = "Chart type";
    const typeBtns: Record<string, HTMLButtonElement> = {};
    for (const t of [
      "bar",
      "line",
      "area",
      "pie",
      "donut",
      "scatter",
      "heatmap",
      "gantt",
    ] as const) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "insp-type-btn";
      b.dataset.type = t;
      b.title = t;
      b.setAttribute("aria-label", t);
      b.setAttribute("aria-pressed", "false");
      b.appendChild(iconSvg(CHART_TYPE_ICONS[t]));
      b.addEventListener("mousedown", (ev) => ev.preventDefault());
      b.addEventListener("click", () => {
        for (const [name, btn] of Object.entries(typeBtns)) {
          btn.setAttribute("aria-pressed", String(name === t));
        }
        patch();
      });
      typeBtns[t] = b;
      typeSeg.appendChild(b);
    }
    const currentType = (): Chart["type"] =>
      (typeSeg.querySelector<HTMLButtonElement>("button[aria-pressed='true']")
        ?.dataset.type ?? "bar") as Chart["type"];
    const patch = (): void => {
      const chart = block.chart;
      chart.source = srcSel.value;
      chart.type = currentType();
      const groupCols = groupInp.value
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s !== "");
      if (groupCols.length) {
        // Grouped query: output columns derive (group keys, then agg
        // names); the Columns box is read-only in this mode.
        chart.query.group = groupCols;
        const agg: Record<string, string> = {};
        for (const part of aggInp.value.split(",")) {
          const eq = part.indexOf("=");
          if (eq > 0) agg[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
        }
        if (Object.keys(agg).length) chart.query.agg = agg;
        else delete chart.query.agg;
        chart.query.select = [...groupCols, ...Object.keys(agg)];
      } else {
        delete chart.query.group;
        delete chart.query.agg;
        chart.query.select = selInp.value
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s !== "");
      }
      if (filterInp.value.trim() === "") delete chart.query.filter;
      else chart.query.filter = filterInp.value.trim();
      const by = sortInp.value.trim();
      if (by === "") delete chart.query.sort;
      else
        chart.query.sort = {
          by,
          order: orderSel.value === "desc" ? "desc" : "asc",
        };
      const lim = limitInp.value.trim();
      if (lim === "") delete chart.query.limit;
      else if (/^\d+$/.test(lim)) chart.query.limit = Number(lim);
      if (capInp.value.trim() === "") delete chart.caption;
      else chart.caption = capInp.value.trim();
      if (splitSel.value === "") delete chart.series;
      else chart.series = splitSel.value;
      if (stackBox.checked) chart.stack = true;
      else delete chart.stack;
      figure.dataset.chartSource = chart.source;
      const cap = figure.querySelector("figcaption");
      if (cap) cap.textContent = chart.caption ?? "";
      this.drawChart(figure);
      this.emitChange();
    };

    const srcSel = document.createElement("select");
    srcSel.className = "insp-source";
    srcSel.title = "Source table";
    for (const b of this.doc?.blocks ?? []) {
      // Only DATASETS feed charts (simple tables have no id to name).
      if (b.kind !== "table" || b.table.simple) continue;
      const o = document.createElement("option");
      o.value = b.table.id;
      o.textContent = `@${b.table.id}`;
      srcSel.appendChild(o);
    }
    srcSel.addEventListener("change", patch);

    const selInp = document.createElement("input");
    selInp.className = "insp-select";
    selInp.type = "text";
    selInp.placeholder = "select: col, col";
    const selPatch = (): void => patch();
    selInp.addEventListener("change", selPatch);
    selInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        selPatch();
      }
    });

    const filterInp = document.createElement("input");
    filterInp.className = "insp-filter";
    filterInp.type = "text";
    filterInp.placeholder = "filter: Jexl expression";
    const filterPatch = (): void => patch();
    filterInp.addEventListener("change", filterPatch);
    filterInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        filterPatch();
      }
    });

    const sortInp = document.createElement("input");
    sortInp.className = "insp-sort";
    sortInp.type = "text";
    sortInp.placeholder = "sort by";
    const sortPatch = (): void => patch();
    sortInp.addEventListener("change", sortPatch);
    sortInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        sortPatch();
      }
    });

    // Grouped queries: group by a, then b; aggregate the rest; cap the
    // output rows (spec: docs/specs/chart-rendering.md, "Grouped
    // queries").
    const groupInp = document.createElement("input");
    groupInp.className = "insp-group";
    groupInp.type = "text";
    groupInp.placeholder = "group: day, destination";
    groupInp.title =
      "Group rows by these columns, in order (a, then b) - one output row per combination";
    groupInp.addEventListener("change", () => patch());
    groupInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        patch();
      }
    });

    const aggInp = document.createElement("input");
    aggInp.className = "insp-agg";
    aggInp.type = "text";
    aggInp.placeholder = "agg: n=count, billed=sum(total_billed)";
    aggInp.title =
      "Aggregates for a grouped query: name=fn or name=fn(column); fn is count, sum, avg, min, max";
    aggInp.addEventListener("change", () => patch());
    aggInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        patch();
      }
    });

    const limitInp = document.createElement("input");
    limitInp.className = "insp-limit";
    limitInp.type = "text";
    limitInp.placeholder = "limit: 10";
    limitInp.title = "Keep only the first N output rows (after sort)";
    limitInp.addEventListener("change", () => patch());
    limitInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        patch();
      }
    });

    // Several series: split by a column, and stack (bar/area).
    const splitSel = document.createElement("select");
    splitSel.className = "insp-series";
    const fillSplit = (): void => {
      splitSel.textContent = "";
      const none = document.createElement("option");
      none.value = "";
      none.textContent = "(none)";
      splitSel.appendChild(none);
      const table = this.doc?.blocks.find(
        (b) => b.kind === "table" && b.table.id === block.chart.source,
      );
      if (table?.kind === "table") {
        for (const c of table.table.columns) {
          const o = document.createElement("option");
          o.value = c.name;
          o.textContent = c.name;
          splitSel.appendChild(o);
        }
      }
    };
    splitSel.addEventListener("change", () => patch());
    const stackBox = document.createElement("input");
    stackBox.type = "checkbox";
    stackBox.className = "insp-stack";
    stackBox.addEventListener("change", () => patch());

    const orderSel = document.createElement("select");
    orderSel.className = "insp-order";
    for (const t of ["asc", "desc"] as const) {
      const o = document.createElement("option");
      o.value = t;
      o.textContent = t;
      orderSel.appendChild(o);
    }
    orderSel.addEventListener("change", patch);

    const capInp = document.createElement("input");
    capInp.className = "insp-caption";
    capInp.type = "text";
    capInp.placeholder = "caption";
    const capPatch = (): void => patch();
    capInp.addEventListener("change", capPatch);
    capInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        capPatch();
      }
    });

    const show = (): void => {
      srcSel.value = block.chart.source;
      for (const [name, btn] of Object.entries(typeBtns)) {
        btn.setAttribute("aria-pressed", String(name === block.chart.type));
      }
      selInp.value = block.chart.query.select.join(", ");
      // In a grouped query the columns are derived (group keys + agg
      // names), so the box is read-only there.
      selInp.disabled = Boolean(block.chart.query.group?.length);
      selInp.title = selInp.disabled
        ? "Grouped query: the columns are the group keys plus the aggregates"
        : "Columns";
      groupInp.value = (block.chart.query.group ?? []).join(", ");
      aggInp.value = Object.entries(block.chart.query.agg ?? {})
        .map(([k, v]) => `${k}=${v}`)
        .join(", ");
      limitInp.value =
        block.chart.query.limit !== undefined
          ? String(block.chart.query.limit)
          : "";
      filterInp.value =
        typeof block.chart.query.filter === "string"
          ? block.chart.query.filter
          : "";
      sortInp.value = block.chart.query.sort?.by ?? "";
      orderSel.value = block.chart.query.sort?.order ?? "asc";
      capInp.value = block.chart.caption ?? "";
      fillSplit();
      splitSel.value = block.chart.series ?? "";
      stackBox.checked = block.chart.stack === true;
      bar.hidden = false;
    };
    figure.addEventListener("mousedown", () => show());

    // Every field is LABELLED: placeholders vanish once filled, and a
    // row of bare boxes says nothing (first-contact feedback).
    bar.classList.add("labelled-bar");
    bar.append(
      labelled("Data", srcSel),
      labelled("Type", typeSeg),
      labelled("Columns", selInp),
      labelled("Group by", groupInp),
      labelled("Aggregate", aggInp),
      labelled("Limit", limitInp),
      labelled("Filter", filterInp),
      labelled("Sort by", sortInp),
      labelled("Order", orderSel),
      labelled("Split by", splitSel),
      labelled("Stack", stackBox),
      labelled("Caption", capInp),
    );
    return bar;
  }

  /**
   * The math/diagram inspector: a textarea with the block's
   * source (LaTeX / Mermaid) - the whole point of the bar is not
   * dropping to the Markdown view to edit generated figures.
   */
  /**
   * A math block's bar: the LaTeX source and nothing else. (A
   * DIAGRAM's bar carries only its structure editor's controls - its
   * source lives on the page, under the picture, like every other
   * code block.)
   */
  private buildMathInspector(figure: HTMLElement, idx: number): HTMLElement {
    const bar = this.figureBar();
    // The source bar is one of the sub-bar's morph modes
    // (docs/design/sub-bar-figure-context.md): with a host slot it
    // moves there on reveal - the panel holds the textarea, no
    // drawer needed.
    bar.dataset.inspectorMode = "morph";
    const ta = document.createElement("textarea");
    ta.className = "insp-source-text";
    ta.rows = 3;
    ta.placeholder = "LaTeX source";
    ta.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        apply();
      }
    });
    ta.addEventListener("change", () => apply());

    const apply = (): void => {
      const block = this.doc?.blocks[idx];
      if (!block || block.kind !== "math") return;
      block.text = ta.value;
      void this.drawMath(figure);
      this.emitChange();
    };

    const show = (): void => {
      const block = this.doc?.blocks[idx];
      if (block?.kind === "math") ta.value = block.text;
      bar.hidden = false;
    };
    figure.addEventListener("mousedown", () => show());

    bar.appendChild(ta);
    return bar;
  }

  /** A diagram's bar: the structure editor's controls only. The bar
   * shows the diagram's source with it (CSS), so a click on the figure
   * puts the mermaid text on the page - the toolbar never holds it. */
  private buildDiagramInspector(figure: HTMLElement): HTMLElement {
    const bar = this.figureBar();
    bar.dataset.inspectorMode = "morph";
    for (const el of this.buildDiagramEditControls(figure)) {
      bar.appendChild(el);
    }
    figure.addEventListener("mousedown", () => {
      bar.hidden = false;
    });
    return bar;
  }

  /** Populate and reveal the inspector for one column. */
  private showInspector(
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    c: number,
  ): void {
    // The bar may live in the host slot (the morph) - repopulate it
    // wherever it is.
    const bar = this.barOf(figure);
    const col = block.table.columns[c];
    if (!bar || !col) return;
    const colSel = bar.querySelector<HTMLSelectElement>(".insp-col");
    if (colSel) {
      colSel.textContent = "";
      block.table.columns.forEach((cc, i) => {
        const o = document.createElement("option");
        o.value = String(i);
        o.textContent = cc.name + (cc.hidden ? " (hidden)" : "");
        colSel.appendChild(o);
      });
      colSel.selectedIndex = c;
    }
    const visBox = bar.querySelector<HTMLInputElement>(".insp-visible");
    if (visBox) visBox.checked = !col.hidden;
    const typeSel = bar.querySelector<HTMLSelectElement>(".insp-type");
    if (typeSel) typeSel.value = col.type;
    const optWrap = bar.querySelector<HTMLElement>(".insp-select-opts");
    if (optWrap) optWrap.style.display = col.type === "select" ? "" : "none";
    const optInp = bar.querySelector<HTMLInputElement>(".insp-options");
    if (optInp) optInp.value = (col.options ?? []).join(", ");
    const multiCb = bar.querySelector<HTMLInputElement>(".insp-multi input");
    if (multiCb) multiCb.checked = col.multi === true;
    const unitInp = bar.querySelector<HTMLInputElement>(".insp-unit");
    if (unitInp) unitInp.value = col.unit ?? "";
    const fmtSel = bar.querySelector<HTMLSelectElement>(".insp-format");
    if (fmtSel) fmtSel.value = col.format ?? "default";
    // The inspected column lights up in the table itself (CSS:
    // figure[data-insp-col] + a visible bar) - the bar says WHICH
    // column the controls configure by highlighting it.
    figure.dataset.inspCol = String(c);
    // The group box and the ƒx row name their column in the tooltip
    // and for screen readers - no visible text plastered on the bar.
    const fmtGroup = bar.querySelector<HTMLElement>(".insp-group");
    if (fmtGroup) {
      fmtGroup.title = `Formatting for column '${col.name}'`;
      fmtGroup.setAttribute(
        "aria-label",
        `Formatting for column '${col.name}'`,
      );
    }
    const exprInp = bar.querySelector<HTMLTextAreaElement>(".insp-expr");
    const fxRow = bar.querySelector<HTMLElement>(".insp-fx-row");
    if (fxRow) {
      fxRow.title = `The expression for column '${col.name}' (Jexl)`;
      fxRow.setAttribute("aria-label", `Expression for column '${col.name}'`);
    }
    if (exprInp) {
      // The formula row is ALWAYS there (a spreadsheet's formula bar
      // never disappears); it enables when the column is a formula,
      // and its placeholder says how to make it one.
      const isFx = col.type === "formula";
      exprInp.value = isFx ? (col.expr ?? "") : "";
      exprInp.disabled = !isFx;
      exprInp.placeholder = isFx
        ? "formula (Jexl)"
        : "set the type to formula to give this column an expression";
    }
    const capInp = bar.querySelector<HTMLInputElement>(".insp-caption");
    if (capInp) capInp.value = block.table.caption ?? "";
    bar.hidden = false;
  }

  /** Apply a column patch: model write, table re-render, re-show. */
  private patchColumn(
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    c: number,
    patch: {
      type?: Table["columns"][number]["type"];
      unit?: string | undefined;
      format?: "percent" | "currency" | undefined;
      expr?: string;
      hidden?: boolean | undefined;
      options?: string[] | undefined;
      multi?: boolean | undefined;
    },
  ): void {
    const col = block.table.columns[c];
    if (!col) return;
    // An undefined value removes the key so the default applies.
    if ("type" in patch) col.type = patch.type ?? col.type;
    if ("options" in patch) {
      if (patch.options) col.options = patch.options;
      else delete col.options;
    }
    if ("multi" in patch) {
      if (patch.multi) col.multi = true;
      else delete col.multi;
    }
    if ("unit" in patch) {
      if (patch.unit) col.unit = patch.unit;
      else delete col.unit;
    }
    if ("format" in patch) {
      if (patch.format) col.format = patch.format;
      else delete col.format;
    }
    if ("expr" in patch) col.expr = patch.expr;
    if ("hidden" in patch) {
      if (patch.hidden) col.hidden = true;
      else delete col.hidden;
    }
    const host = figure.parentElement;
    this.refreshTableBlock(figure, block);
    if (host) {
      const fresh = host.querySelector(
        `figure[data-table-id="${block.table.id}"]`,
      ) as HTMLElement | null;
      if (fresh) this.showInspector(fresh, block, c);
    }
    this.emitChange();
  }

  /**
   * An image block (spec: docs/specs/images.md): generated output
   * like every figure - the img and caption are never editable in
   * place; the inspector owns alt, caption, and file replacement.
   */
  private renderImage(
    block: Extract<Doc["blocks"][number], { kind: "image" }>,
    idx: number,
  ): HTMLElement {
    const figure = document.createElement("figure");
    figure.className = "folio-image";
    figure.dataset.blockIndex = String(idx);
    if (block.image.id !== undefined) figure.dataset.imageId = block.image.id;
    // Selectable (tabindex) so Backspace/Delete on a selected
    // image removes the block - the diagram affordance.
    figure.contentEditable = "false";
    figure.tabIndex = -1;
    figure.title = "Image - Backspace or Delete removes it";
    figure.appendChild(this.buildImageInspector(figure, block));
    const img = document.createElement("img");
    img.src = block.image.src;
    img.alt = block.image.alt ?? "";
    figure.appendChild(img);
    if (block.image.caption) {
      const cap = document.createElement("figcaption");
      cap.textContent = block.image.caption;
      figure.appendChild(cap);
    }
    return figure;
  }

  /**
   * The image inspector: alt text, caption, and a replace-file
   * control - the whole image directive editable from the document
   * view, on the uniform bar contract.
   */
  private buildImageInspector(
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "image" }>,
  ): HTMLElement {
    const bar = this.figureBar();
    // The bar is one of the sub-bar's morph modes
    // (docs/design/sub-bar-figure-context.md): with a host slot it
    // moves there on reveal - the panel holds its controls.
    bar.dataset.inspectorMode = "morph";
    const image = block.image;

    const altInp = document.createElement("input");
    altInp.className = "insp-alt";
    altInp.type = "text";
    altInp.placeholder = "alt text";
    altInp.title = "Alt text - what the image shows (empty removes it)";
    const altPatch = (): void => {
      const v = altInp.value.trim();
      if (v) image.alt = v;
      else delete image.alt;
      const img = figure.querySelector("img");
      if (img) img.alt = v;
      this.emitChange();
    };
    altInp.addEventListener("change", altPatch);
    altInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        altInp.blur();
      }
    });

    const capInp = document.createElement("input");
    capInp.className = "insp-caption";
    capInp.type = "text";
    capInp.placeholder = "caption";
    capInp.title = "Figure caption (empty removes it)";
    const capPatch = (): void => {
      const v = capInp.value.trim();
      if (v) {
        image.caption = v;
        // A caption needs the directive form: upgrade the standard
        // `![alt](src)` image by giving it an anchor id (one-way, like
        // a simple table becoming a dataset).
        if (image.id === undefined) image.id = this.nextImageId();
      } else delete image.caption;
      const cap = figure.querySelector("figcaption");
      if (v && cap) cap.textContent = v;
      else if (v && !cap) {
        const el = document.createElement("figcaption");
        el.textContent = v;
        figure.appendChild(el);
      } else if (!v && cap) {
        cap.remove();
      }
      this.emitChange();
    };
    capInp.addEventListener("change", capPatch);
    capInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        capInp.blur();
      }
    });

    const fileInp = document.createElement("input");
    fileInp.className = "insp-file";
    fileInp.type = "file";
    fileInp.accept = "image/*";
    fileInp.title = "Replace the image file";
    fileInp.addEventListener("change", () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      void (async () => {
        const { file: small } = await shrinkImageFile(f);
        const reader = new FileReader();
        reader.onload = (): void => {
          if (typeof reader.result !== "string") return;
          image.src = reader.result;
          const img = figure.querySelector("img");
          if (img) img.src = image.src;
          this.emitChange();
        };
        reader.readAsDataURL(small);
      })();
      fileInp.value = "";
    });

    // An external src offers an explicit "Download and embed" (the
    // ADR-0019 consent pattern - never automatic): one fetch, now, on
    // this click; the image then inlines as a data URI.
    let embedBtn: HTMLButtonElement | null = null;
    if (/^https?:\/\//i.test(image.src)) {
      embedBtn = document.createElement("button");
      embedBtn.type = "button";
      embedBtn.className = "insp-embed";
      embedBtn.textContent = "Download and embed";
      embedBtn.title =
        "Fetch this external image now and inline it as a data URI (contacts the server once; the document then needs no network)";
      embedBtn.addEventListener("click", () => {
        if (!embedBtn) return;
        embedBtn.disabled = true;
        void this.embedExternalImage(block).then((msg) => {
          if (msg) this.status(msg);
        });
      });
    }

    const show = (): void => {
      altInp.value = image.alt ?? "";
      capInp.value = image.caption ?? "";
      bar.hidden = false;
    };
    figure.addEventListener("mousedown", () => show());
    if (embedBtn) bar.append(altInp, capInp, fileInp, embedBtn);
    else bar.append(altInp, capInp, fileInp);

    const cropBtn = document.createElement("button");
    cropBtn.type = "button";
    cropBtn.className = "insp-crop";
    cropBtn.textContent = "Crop / zoom";
    cropBtn.title =
      "Select a region of the image to crop (drag on the image; corner handles resize, the centre handle moves; hold at an edge to scroll past the view; zoom to place it precisely)";
    cropBtn.addEventListener("click", () => {
      this.startCropMode(figure, block, bar);
    });
    bar.appendChild(cropBtn);
    return bar;
  }

  /** Crop mode on an image figure (spec: docs/specs/images.md): the
   * img moves into a scrollable stage, a drag on the overlay selects
   * a region (stored as fractions of the natural image, so the zoom
   * slider never corrupts it), Apply re-encodes the region as the new
   * src. Cancel restores the original view. */
  private startCropMode(
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "image" }>,
    bar: HTMLElement,
  ): void {
    if (figure.querySelector(".folio-crop-stage")) return; // already cropping
    const img = figure.querySelector("img");
    if (!img) return;
    const next = img.nextSibling;
    const stage = document.createElement("div");
    stage.className = "folio-crop-stage";
    const ov = document.createElement("div");
    ov.className = "folio-crop-overlay";
    const rect = document.createElement("div");
    rect.className = "folio-crop-rect";
    rect.style.display = "none";
    // Grabable handles: corners resize, the centre moves the selection.
    const handles: HTMLElement[] = [];
    for (const c of ["nw", "ne", "sw", "se", "move"]) {
      const h = document.createElement("div");
      h.className = `folio-crop-handle folio-crop-h-${c}`;
      h.dataset.handle = c;
      rect.appendChild(h);
      handles.push(h);
    }
    ov.appendChild(rect);
    stage.appendChild(ov);
    figure.insertBefore(stage, next);
    stage.appendChild(img); // moves the img into the stage
    figure.classList.add("cropping");
    bar.classList.add("cropping"); // let the crop controls wrap in the bar
    img.style.maxWidth = "none";
    // left-align the img in the stage (the doc CSS centres it), so the
    // overlay covers exactly the image and there is no dead margin
    img.style.margin = "0";

    let sel: { x0: number; y0: number; x1: number; y1: number } | null = null;
    let baseW = 0;
    let mode: "draw" | "move" | "resize" | null = null;
    let corner = "";
    let grabDX = 0;
    let grabDY = 0;
    let lastX = 0;
    let lastY = 0;
    let tickId = 0;

    const frac = (ev: {
      clientX: number;
      clientY: number;
    }): {
      x: number;
      y: number;
    } => {
      const ir = img.getBoundingClientRect();
      return {
        x: Math.min(1, Math.max(0, (ev.clientX - ir.left) / ir.width)),
        y: Math.min(1, Math.max(0, (ev.clientY - ir.top) / ir.height)),
      };
    };
    const draw = (): void => {
      // the overlay sits exactly over the img (which may be offset
      // inside the stage), so hit-testing and the rect line up
      ov.style.left = `${String(img.offsetLeft)}px`;
      ov.style.top = `${String(img.offsetTop)}px`;
      ov.style.width = `${String(img.offsetWidth)}px`;
      ov.style.height = `${String(img.offsetHeight)}px`;
      if (!sel) {
        rect.style.display = "none";
        return;
      }
      const ir = img.getBoundingClientRect();
      rect.style.display = "block";
      rect.style.left = `${String(sel.x0 * ir.width)}px`;
      rect.style.top = `${String(sel.y0 * ir.height)}px`;
      rect.style.width = `${String((sel.x1 - sel.x0) * ir.width)}px`;
      rect.style.height = `${String((sel.y1 - sel.y0) * ir.height)}px`;
    };
    // mouse events (not pointer*): synthetic dispatch in tests and in
    // the WebKitGTK harness only needs MouseEvent
    const applyPointer = (clientX: number, clientY: number): void => {
      if (!mode || !sel) return;
      const f = frac({ clientX, clientY });
      if (mode === "draw") {
        sel = {
          x0: Math.min(sel.x0, f.x),
          y0: Math.min(sel.y0, f.y),
          x1: Math.max(sel.x1, f.x),
          y1: Math.max(sel.y1, f.y),
        };
      } else if (mode === "move") {
        const w = sel.x1 - sel.x0;
        const h = sel.y1 - sel.y0;
        const x0 = Math.min(1 - w, Math.max(0, f.x - grabDX));
        const y0 = Math.min(1 - h, Math.max(0, f.y - grabDY));
        sel = { x0, y0, x1: x0 + w, y1: y0 + h };
      } else {
        // resize: the corner opposite the grabbed one stays anchored
        const ax = corner.includes("w") ? sel.x1 : sel.x0;
        const ay = corner.startsWith("n") ? sel.y1 : sel.y0;
        let x0 = Math.min(ax, f.x);
        let x1 = Math.max(ax, f.x);
        let y0 = Math.min(ay, f.y);
        let y1 = Math.max(ay, f.y);
        if (x1 - x0 < 0.01) {
          if (corner.includes("w")) x0 = x1 - 0.01;
          else x1 = x0 + 0.01;
        }
        if (y1 - y0 < 0.01) {
          if (corner.startsWith("n")) y0 = y1 - 0.01;
          else y1 = y0 + 0.01;
        }
        sel = {
          x0: Math.max(0, x0),
          y0: Math.max(0, y0),
          x1: Math.min(1, x1),
          y1: Math.min(1, y1),
        };
      }
      draw();
    };
    // While a drag is held at (or beyond) an edge of the stage's
    // VISIBLE box, scroll the stage so the selection can extend past
    // what is on screen; scrolling shifts the image under a
    // stationary pointer, so re-apply the pointer each tick.
    // (setInterval, not rAF: the WebKitGTK harness produces no frames
    // for synthetic events, and the interval drives the scroll there.)
    const EDGE = 28;
    const STEP = 18;
    const tick = (): void => {
      if (!mode) return;
      const sr = stage.getBoundingClientRect();
      if (lastX < sr.left + EDGE) stage.scrollLeft -= STEP;
      else if (lastX > sr.right - EDGE) stage.scrollLeft += STEP;
      if (lastY < sr.top + EDGE) stage.scrollTop -= STEP;
      else if (lastY > sr.bottom - EDGE) stage.scrollTop += STEP;
      applyPointer(lastX, lastY);
    };
    const onMove = (ev: MouseEvent): void => {
      lastX = ev.clientX;
      lastY = ev.clientY;
      applyPointer(ev.clientX, ev.clientY);
    };
    const end = (): void => {
      mode = null;
      clearInterval(tickId);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", end);
    };
    const beginDrag = (
      ev: MouseEvent,
      m: "draw" | "move" | "resize",
      c: string,
    ): void => {
      ev.preventDefault();
      lastX = ev.clientX;
      lastY = ev.clientY;
      mode = m;
      corner = c;
      if (sel) {
        const f = frac(ev);
        grabDX = f.x - sel.x0;
        grabDY = f.y - sel.y0;
      }
      if (m === "draw" && sel === null) {
        const f = frac(ev);
        sel = { x0: f.x, y0: f.y, x1: f.x, y1: f.y };
      }
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", end);
      tickId = window.setInterval(tick, 50);
      draw();
    };
    ov.addEventListener("mousedown", (ev) => {
      const f = frac(ev);
      if (
        sel &&
        f.x >= sel.x0 &&
        f.x <= sel.x1 &&
        f.y >= sel.y0 &&
        f.y <= sel.y1
      ) {
        beginDrag(ev, "move", "");
      } else {
        sel = null;
        beginDrag(ev, "draw", "");
      }
    });
    // corner handles resize the selection, the centre handle moves it
    for (const h of handles) {
      h.addEventListener("mousedown", (ev) => {
        ev.stopPropagation(); // the overlay must not start a draw
        if (!sel) return;
        const kind = h.dataset.handle ?? "";
        beginDrag(ev, kind === "move" ? "move" : "resize", kind);
      });
    }

    // crop controls live in the inspector bar (outside the stage, so
    // they never scroll away): zoom slider + Apply + Cancel
    const zoomInp = document.createElement("input");
    zoomInp.type = "range";
    zoomInp.min = "1";
    zoomInp.max = "4";
    zoomInp.step = "0.1";
    zoomInp.value = "1";
    zoomInp.className = "insp-zoom";
    zoomInp.title = "Zoom the image (to place the crop precisely)";
    zoomInp.addEventListener("input", () => {
      if (!baseW) baseW = img.getBoundingClientRect().width;
      img.style.width = `${String(baseW * Number(zoomInp.value))}px`;
      draw();
    });
    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.className = "insp-apply";
    applyBtn.textContent = "Apply crop";
    applyBtn.addEventListener("click", () => {
      void this.applyCrop(block, sel).then((ok) => {
        if (ok) this.status("Image cropped");
      });
    });
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "insp-cancel";
    cancelBtn.textContent = "Cancel";
    const exit = (): void => {
      stage.remove();
      img.style.maxWidth = "";
      img.style.width = "";
      img.style.margin = "";
      figure.classList.remove("cropping");
      bar.classList.remove("cropping");
      figure.insertBefore(img, next);
      zoomInp.remove();
      applyBtn.remove();
      cancelBtn.remove();
    };
    cancelBtn.addEventListener("click", exit);
    bar.append(zoomInp, applyBtn, cancelBtn);
    draw();
  }

  /** Re-encode the selected region of an image block as its new src.
   * Returns false when nothing was selected or encoding failed. */
  private async applyCrop(
    block: Extract<Doc["blocks"][number], { kind: "image" }>,
    sel: { x0: number; y0: number; x1: number; y1: number } | null,
  ): Promise<boolean> {
    if (!sel || sel.x1 - sel.x0 < 0.01 || sel.y1 - sel.y0 < 0.01) {
      this.status("Drag on the image to select a region first");
      return false;
    }
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const figure = host?.querySelector<HTMLElement>(
      `figure.folio-image[data-block-index="${String(
        this.doc?.blocks.indexOf(block) ?? -1,
      )}"]`,
    );
    const img = figure?.querySelector("img");
    if (!img) return false;
    try {
      const bmp = await createImageBitmap(img);
      try {
        const sx = Math.floor(sel.x0 * bmp.width);
        const sy = Math.floor(sel.y0 * bmp.height);
        const sw = Math.max(1, Math.floor((sel.x1 - sel.x0) * bmp.width));
        const sh = Math.max(1, Math.floor((sel.y1 - sel.y0) * bmp.height));
        const canvas = document.createElement("canvas");
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext("2d");
        if (!ctx) return false;
        ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, sw, sh);
        const { blob } = await encodeCanvasImage(canvas);
        if (blob.size > MAX_EMBED_BYTES) {
          this.status("Cropped image too large (over 8 MB) - not applied");
          return false;
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = (): void => resolve(String(r.result));
          r.onerror = (): void => reject(new Error("read failed"));
          r.readAsDataURL(blob);
        });
        block.image.src = dataUrl;
        this.render();
        this.emitChange();
        return true;
      } finally {
        bmp.close();
      }
    } catch {
      this.status("Could not crop this image");
      return false;
    }
  }

  /** Palette entry point: start crop mode on the last clicked/caret
   * image figure. Returns a status message or null when no image. */
  cropSelectedImage(): string | null {
    const el = this.lastBlock;
    const idx = el ? Number(el.dataset.blockIndex ?? -1) : -1;
    const block = idx >= 0 ? this.doc?.blocks[idx] : undefined;
    if (
      !block ||
      block.kind !== "image" ||
      !el?.matches("figure.folio-image")
    ) {
      return null;
    }
    const bar = el.querySelector<HTMLElement>(".folio-inspector");
    if (!bar) return null;
    bar.hidden = false;
    this.startCropMode(el, block, bar);
    return "Crop mode - drag on the image, then Apply crop";
  }

  /**
   * Insert a ready-made table block after the caret's block (or at
   * the end without a caret). The host uses this for imports: the
   * parsed data is already a model table - the import SNAPSHOT
   * (ADR-0005) - with its provenance in table.import.
   */
  insertImportedTable(table: Table, reference?: string): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const idx = this.blockIndexAtCaret();
    const at = idx >= 0 ? idx + 1 : this.doc.blocks.length;
    this.doc.blocks.splice(at, 0, { kind: "table", table });
    if (reference) this.addReference(reference);
    this.render();
    this.emitChange("insert");
    // The caret moves past the new table: the next import, chart or
    // paragraph follows it, in reading order.
    if (at + 1 < this.doc.blocks.length) this.focusBlockStart(at + 1);
    else this.focusBlockStart(at, true);
  }

  /**
   * Replace a table's data in place (spec: docs/specs/data-import.md,
   * "Refresh from a file"): the caller has already merged the new
   * columns/rows/provenance into the table - the block keeps its place
   * and identity, so charts and formulas over it recalculate.
   */
  replaceTableData(id: string, next: Table): boolean {
    if (!this.doc) return false;
    const block = this.doc.blocks.find(
      (b) => b.kind === "table" && b.table.id === id,
    );
    if (!block || block.kind !== "table") return false;
    block.table = next;
    this.render();
    this.emitChange("refresh");
    return true;
  }

  /** Datasets imported for personal use only (export and print
   * remind the user before the document leaves their hands). */
  personalUseTables(): string[] {
    return (this.doc?.blocks ?? []).flatMap((b) =>
      b.kind === "table" && b.table.licence === "personal-use"
        ? [b.table.caption ?? b.table.id]
        : [],
    );
  }

  /** Every key the bibliography defines (an import's new key must be
   * new). */
  referenceKeys(): ReadonlySet<string> {
    return this.bibliography().keys;
  }

  /**
   * Add a BibTeX entry to the document's bibliography - the first
   * ```bibtex block - or start one ("References", at the end, before
   * the footnotes). The caller renders.
   */
  private addReference(bibtex: string): void {
    if (!this.doc) return;
    const blocks = this.doc.blocks;
    const bib = blocks.find(
      (b): b is CodeBlock => b.kind === "code" && isBibLang(b.lang),
    );
    if (bib) {
      // The untouched example entry gives way to a real one.
      bib.text =
        bib.text === BIBTEX_STARTER
          ? bibtex
          : `${bib.text.trimEnd()}\n\n${bibtex}`;
      return;
    }
    let at = blocks.length;
    while (at > 0 && blocks[at - 1]?.kind === "footnotes") at--;
    blocks.splice(
      at,
      0,
      { kind: "heading", level: 2, text: "References" },
      { kind: "code", lang: "bibtex", text: bibtex },
    );
  }

  /**
   * Embedded audio: the media sibling of the image figure. folio's
   * OWN player (buildAudioPlayer, attached lazily via attachAudio)
   * drives a hidden <audio> engine - the src is a data URI (offline)
   * or an external URL (rendered opportunistically); media, not
   * execution, so the document stays a document. Same bar contract
   * as the image inspector: alt, caption, replace file.
   */
  private renderAudio(
    block: Extract<Doc["blocks"][number], { kind: "audio" }>,
    idx: number,
  ): HTMLElement {
    const figure = document.createElement("figure");
    figure.className = "folio-audio";
    figure.dataset.blockIndex = String(idx);
    figure.dataset.audioId = block.audio.id;
    // Selectable (tabindex) so Backspace/Delete on a selected
    // audio figure removes the block - the figure affordance.
    figure.contentEditable = "false";
    figure.tabIndex = -1;
    figure.title = "Audio - Backspace or Delete removes it";
    figure.appendChild(this.buildAudioInspector(figure, block));
    // The ALT TEXT strip is the figure's clickable identity - click
    // it (or the player) to reveal the inspector, like a code
    // block's header. It also names the sound in print.
    const label = document.createElement("div");
    label.className = "folio-audio-label";
    label.textContent = block.audio.alt || "audio clip";
    figure.appendChild(label);
    // The player attaches LAZILY (lazyFigure below): a document
    // carrying hundreds of clips must not create hundreds of media
    // widgets up front - on WebKitGTK that is seconds of render and of
    // view switching. The label strip is the figure's identity until
    // then; nearing the viewport (or any pointer/focus) attaches it.
    const pending = document.createElement("div");
    pending.className = "folio-audio-pending";
    pending.innerHTML = `${FolioDoc.FC_ICONS.play}<span>audio clip - loads when scrolled into view</span>`;
    figure.appendChild(pending);
    if (block.audio.caption) {
      const cap = document.createElement("figcaption");
      cap.textContent = block.audio.caption;
      figure.appendChild(cap);
    }
    this.lazyFigure(figure);
    return figure;
  }

  /** Attach a lazy audio figure's player (drawFigureNow's audio
   * case): swap the placeholder for folio's own player card over the
   * hidden <audio> engine. */
  private attachAudio(figure: HTMLElement): void {
    if (figure.querySelector(".folio-audio-player")) return;
    const idx = Number(figure.dataset.blockIndex ?? -1);
    const block = this.doc?.blocks[idx];
    if (!block || block.kind !== "audio") return;
    figure
      .querySelector(".folio-audio-pending")
      ?.replaceWith(this.buildAudioPlayer(block));
  }

  /** The audio inspector: alt text, caption, and a replace-file
   * control - the whole audio directive editable from the
   * document view, on the uniform bar contract. */
  private buildAudioInspector(
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "audio" }>,
  ): HTMLElement {
    const bar = this.figureBar();
    // The bar is one of the sub-bar's morph modes
    // (docs/design/sub-bar-figure-context.md): with a host slot it
    // moves there on reveal - the panel holds its controls.
    bar.dataset.inspectorMode = "morph";
    const clip = block.audio;

    const altInp = document.createElement("input");
    altInp.className = "insp-alt";
    altInp.type = "text";
    altInp.placeholder = "alt text";
    altInp.title = "Alt text - what the sound is (empty removes it)";
    const altPatch = (): void => {
      const v = altInp.value.trim();
      if (v) clip.alt = v;
      else delete clip.alt;
      const audio = figure.querySelector("audio");
      if (audio) audio.title = v;
      const label = figure.querySelector(".folio-audio-label");
      if (label) label.textContent = v || "audio clip";
      this.emitChange();
    };
    altInp.addEventListener("change", altPatch);
    altInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        altInp.blur();
      }
    });

    const capInp = document.createElement("input");
    capInp.className = "insp-caption";
    capInp.type = "text";
    capInp.placeholder = "caption";
    capInp.title = "Figure caption (empty removes it)";
    const capPatch = (): void => {
      const v = capInp.value.trim();
      if (v) clip.caption = v;
      else delete clip.caption;
      const cap = figure.querySelector("figcaption");
      if (v && cap) cap.textContent = v;
      else if (v && !cap) {
        const el = document.createElement("figcaption");
        el.textContent = v;
        figure.appendChild(el);
      } else if (!v && cap) {
        cap.remove();
      }
      this.emitChange();
    };
    capInp.addEventListener("change", capPatch);
    capInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        capInp.blur();
      }
    });

    const fileInp = document.createElement("input");
    fileInp.className = "insp-file";
    fileInp.type = "file";
    fileInp.accept = "audio/*";
    fileInp.title = "Replace the audio file";
    fileInp.addEventListener("change", () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = (): void => {
        if (typeof reader.result !== "string") return;
        clip.src = reader.result;
        const audio = figure.querySelector("audio");
        if (audio) audio.src = clip.src;
        this.emitChange();
      };
      reader.readAsDataURL(f);
      fileInp.value = "";
    });

    const show = (): void => {
      altInp.value = clip.alt ?? "";
      capInp.value = clip.caption ?? "";
      bar.hidden = false;
    };
    // Reveal on CLICK (the figure contract), not mousedown: the
    // player's own controls need the click to land - revealing on
    // mousedown or on the mouse-driven focusin would shift the
    // figure mid-press and swallow the click. Tabbing into the
    // player (keyboard focus) reveals the bar the same way.
    figure.addEventListener("click", () => show());
    figure.addEventListener("focusin", () => {
      if (!this.pressing) show();
    });
    bar.append(altInp, capInp, fileInp);
    return bar;
  }

  /* --- Flashcard decks (spec: docs/specs/flashcards.md) --- */

  private static readonly FC_ICONS = {
    cards:
      '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="1.5" y="3" width="9" height="11" rx="1.5"/><path d="M5 1.8h8.5a1 1 0 0 1 1 1V12"/></svg>',
    play: '<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M3 1.5v9l7-4.5z"/></svg>',
    mic: '<svg width="13" height="13" viewBox="0 0 12 12" fill="currentColor"><rect x="4" y="1" width="4" height="6" rx="2"/><path d="M2 5.5a4 4 0 0 0 8 0H8.6a2.6 2.6 0 0 1-5.2 0z"/><rect x="5.4" y="9.4" width="1.2" height="1.6"/></svg>',
    x: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>',
    plus: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M6 2v8M2 6h8"/></svg>',
    check:
      '<svg class="fc-check" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7.5l3.2 3L12 3.5"/></svg>',
    wave: (n: number): string =>
      `<span class="fc-wave">${Array.from({ length: 12 }, (_, i) => {
        const h =
          [6, 12, 16, 9, 14, 7, 11, 13, 8, 15, 10, 6][(i + n) % 12] ?? 8;
        return `<i style="height:${String(h)}px"></i>`;
      }).join("")}</span>`,
  };

  /** The deck figure: label strip (title + due badge), the uniform
   *  inspector bar, the editable card rows - and, while this deck is
   *  being studied, the study UI (a session flag, never in the file). */
  private renderFlashcards(
    block: Extract<Doc["blocks"][number], { kind: "flashcards" }>,
    idx: number,
  ): HTMLElement {
    const deck = block.flashcards;
    const figure = document.createElement("figure");
    figure.className = "folio-flashcards";
    figure.dataset.blockIndex = String(idx);
    figure.dataset.flashcardsId = deck.id;
    figure.contentEditable = "false";
    figure.tabIndex = -1;
    figure.title = "Flashcard deck - Backspace or Delete removes it";
    figure.appendChild(this.buildFlashcardsInspector(figure, block));
    figure.appendChild(this.buildFlashcardsLabel(deck));
    const body = document.createElement("div");
    body.className = "folio-fc-body";
    deck.cards.forEach((card, i) => {
      body.appendChild(this.buildCardRow(deck, i, card));
    });
    const add = document.createElement("button");
    add.type = "button";
    add.className = "folio-fc-add";
    add.innerHTML = `${FolioDoc.FC_ICONS.plus}<span>Add card</span>`;
    add.title = "Add a card to this deck";
    add.addEventListener("click", () => {
      deck.cards.push({ front: "New card", back: "" });
      this.render();
      this.emitChange("insert");
      const fig = this.shadowRoot?.querySelector<HTMLElement>(
        `figure.folio-flashcards[data-flashcards-id="${CSS.escape(deck.id)}"]`,
      );
      const inp = fig?.querySelector<HTMLInputElement>(
        `.folio-fc-row[data-card="${String(deck.cards.length - 1)}"] input`,
      );
      if (inp) {
        inp.focus();
        inp.select();
      }
    });
    body.appendChild(add);
    figure.appendChild(body);
    if (this.studying?.deckId === deck.id) {
      figure.setAttribute("studying", "");
      figure.appendChild(this.buildStudy(deck));
    }
    const bar = figure.querySelector<HTMLElement>(":scope > .folio-inspector");
    const label = figure.querySelector<HTMLElement>(":scope > .folio-fc-label");
    const show = (ev?: Event): void => {
      // While studying, the session view owns the figure's clicks: only
      // the label strip reveals the bar (it carries Stop studying) -
      // a click on a study button must not push the card out of view
      // by revealing the bar mid-study (spec: docs/specs/flashcards.md).
      if (this.studying?.deckId === deck.id) {
        const t = ev?.target;
        if (!(t instanceof Node && label?.contains(t))) return;
      }
      if (bar) bar.hidden = false;
    };
    figure.addEventListener("mousedown", show);
    figure.addEventListener("focusin", show);
    // While studying, keys route at the figure (capture) so a focused
    // button inside the study UI (or the label) still drives the study
    // view; inspector inputs keep their own keystrokes.
    figure.addEventListener(
      "keydown",
      (ev) => {
        if (!this.studying || this.studying.deckId !== deck.id) return;
        if (
          ev.target instanceof Element &&
          ev.target.closest(".folio-inspector")
        )
          return;
        this.studyKeydown(ev, deck);
      },
      true,
    );
    return figure;
  }

  /** The label strip above the deck: icon, title, card count, and the
   *  due badge computed from local SRS state (never stored in the
   *  document). Same role as the audio figure's label strip - the
   *  figure's clickable identity. */
  private buildFlashcardsLabel(deck: Flashcards): HTMLElement {
    const label = document.createElement("div");
    label.className = "folio-fc-label";
    label.innerHTML = FolioDoc.FC_ICONS.cards;
    const title = document.createElement("span");
    title.className = "fc-title";
    title.textContent = deck.title || "flashcards";
    label.appendChild(title);
    const count = document.createElement("span");
    count.textContent = `· ${String(deck.cards.length)} card${
      deck.cards.length === 1 ? "" : "s"
    }`;
    label.appendChild(count);
    if (this.doc) {
      const due = dueCount(
        this.doc,
        deck.id,
        deck.cards.map((c) => cardHash(c.front, c.back, c.sound)),
      );
      const badge = document.createElement("span");
      badge.className = "fc-badge" + (due === 0 ? " due-zero" : "");
      badge.textContent = due > 0 ? `${String(due)} due` : "all done";
      label.appendChild(badge);
    }
    return label;
  }

  /** One editable card row: front and back inputs (model writes on
   *  change), a play/record button, and delete. */
  private buildCardRow(
    deck: Flashcards,
    i: number,
    card: Flashcard,
  ): HTMLElement {
    const row = document.createElement("div");
    row.className = "folio-fc-row";
    row.dataset.card = String(i);

    const front = document.createElement("input");
    front.className = "fc-front";
    front.value = card.front;
    front.placeholder = "front";
    front.setAttribute("aria-label", `card ${String(i + 1)} front`);
    const commitFront = (): void => {
      if (front.value.trim() === "") {
        // An empty front is not a valid card (the parser rejects it),
        // so clearing it removes the card.
        deck.cards.splice(i, 1);
        this.render();
        this.emitChange("delete");
        return;
      }
      card.front = front.value;
      this.emitChange();
    };
    front.addEventListener("change", commitFront);
    front.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        front.blur();
      }
    });

    const divider = document.createElement("span");
    divider.className = "fc-divider";
    divider.textContent = "→";

    const back = document.createElement("input");
    back.className = "fc-back";
    back.value = card.back ?? "";
    back.placeholder = "back";
    back.setAttribute("aria-label", `card ${String(i + 1)} back`);
    back.addEventListener("change", () => {
      const v = back.value;
      if (v === "") delete card.back;
      else card.back = v;
      this.emitChange();
    });
    back.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        back.blur();
      }
    });

    const snd = document.createElement("button");
    snd.type = "button";
    snd.className = "fc-icon-btn" + (card.sound ? " has-audio" : "");
    snd.innerHTML = card.sound ? FolioDoc.FC_ICONS.play : FolioDoc.FC_ICONS.mic;
    snd.title = card.sound
      ? "Play the card's recording (Alt-click to re-record)"
      : "Record a sound straight onto this card";
    snd.setAttribute(
      "aria-label",
      card.sound
        ? `play card ${String(i + 1)} recording`
        : `record card ${String(i + 1)}`,
    );
    snd.addEventListener("click", (ev) => {
      if (this.cardRec?.deckId === deck.id && this.cardRec.cardIdx === i) {
        this.stopCardRecording();
        return;
      }
      if (ev.altKey && card.sound) {
        delete card.sound;
        void this.toggleCardRecording(deck, i, snd);
        return;
      }
      if (card.sound) this.playCardSound(card);
      else void this.toggleCardRecording(deck, i, snd);
    });

    const del = document.createElement("button");
    del.type = "button";
    del.className = "fc-icon-btn";
    del.innerHTML = FolioDoc.FC_ICONS.x;
    del.title = "Delete this card";
    del.setAttribute("aria-label", `delete card ${String(i + 1)}`);
    del.addEventListener("click", () => {
      deck.cards.splice(i, 1);
      this.render();
      this.emitChange("delete");
    });

    row.append(front, divider, back, snd, del);
    return row;
  }

  /** The deck inspector (the uniform figure-bar contract): deck title
   *  and the Study toggle. */
  private buildFlashcardsInspector(
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "flashcards" }>,
  ): HTMLElement {
    const bar = this.figureBar();
    // The bar is one of the sub-bar's morph modes
    // (docs/design/sub-bar-figure-context.md): with a host slot it
    // moves there on reveal - the panel holds its controls.
    bar.dataset.inspectorMode = "morph";
    const deck = block.flashcards;
    const titleInp = document.createElement("input");
    titleInp.className = "insp-fc-title";
    titleInp.type = "text";
    titleInp.placeholder = "deck title";
    titleInp.title = "Deck title (empty removes it)";
    titleInp.value = deck.title ?? "";
    titleInp.addEventListener("change", () => {
      const v = titleInp.value.trim();
      if (v) deck.title = v;
      else delete deck.title;
      const label = figure.querySelector(".fc-title");
      if (label) label.textContent = v || "flashcards";
      this.emitChange();
    });
    titleInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        titleInp.blur();
      }
    });
    const studyBtn = document.createElement("button");
    studyBtn.type = "button";
    studyBtn.textContent =
      this.studying?.deckId === deck.id ? "Stop studying" : "Study deck";
    studyBtn.title =
      "Study this deck (flip, match, or multiple choice) - a session view; the file never changes";
    studyBtn.addEventListener("click", () => {
      if (this.studying?.deckId === deck.id) this.stopStudy();
      else this.startStudy(deck.id);
    });
    bar.append(titleInp, studyBtn);
    return bar;
  }

  /** Insert a deck after the caret's block (the toolbar's flashcards
   *  button / the palette's "Insert flashcards"). */
  insertFlashcards(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const idx = this.blockIndexAtCaret();
    const at = idx >= 0 ? idx + 1 : this.doc.blocks.length;
    let n = 0;
    for (const b of this.doc.blocks) {
      if (b.kind === "flashcards") n += 1;
    }
    const deck: Flashcards = {
      id: `deck-${String(n + 1)}`,
      title: "Flashcards",
      cards: [{ front: "Question", back: "Answer" }],
    };
    this.doc.blocks.splice(at, 0, { kind: "flashcards", flashcards: deck });
    this.render();
    this.emitChange("insert");
  }

  /** A card's sound: an `@audio-id` reference resolves to that audio
   *  block's src (record once, reference from many cards); anything
   *  else is used raw (a data URI recorded onto the card). */
  private resolveCardSound(card: Flashcard): string | null {
    if (!card.sound) return null;
    if (card.sound.startsWith("@")) {
      const id = card.sound.slice(1);
      const b = this.doc?.blocks.find(
        (x) => x.kind === "audio" && x.audio.id === id,
      );
      return b?.kind === "audio" ? b.audio.src : null;
    }
    return card.sound;
  }

  private playCardSound(card: Flashcard): void {
    const src = this.resolveCardSound(card);
    if (!src) {
      this.status("This card has no recording");
      return;
    }
    const el = new globalThis.Audio(src);
    el.play().catch(() => this.status("Could not play the recording"));
  }

  /** Per-card recording: the same getUserMedia + MediaRecorder path as
   *  the toolbar's record button (browser APIs, ADR-0007), landing as
   *  a data URI on the card itself. One recording at a time; the
   *  button toggles, and three minutes auto-stops (the 8 MB ceiling
   *  holds). */
  private async toggleCardRecording(
    deck: Flashcards,
    i: number,
    btn: HTMLButtonElement,
  ): Promise<void> {
    if (this.cardRec) {
      this.stopCardRecording();
      return;
    }
    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      this.status("Recording is not supported in this browser");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.status("Microphone unavailable or permission denied");
      return;
    }
    const mime = MediaRecorder.isTypeSupported("audio/webm")
      ? "audio/webm"
      : "";
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      this.status("Recording could not start");
      return;
    }
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    rec.ondataavailable = (ev: BlobEvent): void => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    const tick = window.setInterval((): void => {
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      this.status(
        `Recording ${String(Math.floor(secs / 60))}:${String(secs % 60).padStart(2, "0")} - click the button again to finish`,
      );
      if (Date.now() - startedAt >= 3 * 60 * 1000) this.stopCardRecording();
    }, 500);
    rec.onstop = (): void => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      btn.classList.remove("recording");
      this.cardRec = null;
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      if (blob.size === 0) {
        this.status("Nothing recorded");
        return;
      }
      if (blob.size > MAX_EMBED_BYTES) {
        this.status(
          "Recording too long (over 8 MB) - the document stays one file",
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = (): void => {
        if (typeof reader.result !== "string") return;
        const c = deck.cards[i];
        if (c) c.sound = reader.result;
        this.render();
        this.emitChange();
        this.status("Recording added to the card");
      };
      reader.readAsDataURL(blob);
    };
    rec.start(250);
    this.cardRec = {
      deckId: deck.id,
      cardIdx: i,
      stream,
      rec,
      chunks,
      startedAt,
      tick,
      btn,
    };
    btn.classList.add("recording");
  }

  private stopCardRecording(): void {
    const r = this.cardRec;
    if (!r) return;
    if (r.tick !== undefined) clearInterval(r.tick);
    r.btn.classList.remove("recording");
    this.cardRec = null;
    if (r.rec.state !== "inactive") r.rec.stop();
    else r.stream.getTracks().forEach((t) => t.stop());
  }

  /* --- Study mode: a session flag, never in the file --- */

  private startStudy(deckId: string): void {
    if (!this.doc) return;
    const b = this.doc.blocks.find(
      (x) => x.kind === "flashcards" && x.flashcards.id === deckId,
    );
    if (!b || b.kind !== "flashcards") return;
    const n = b.flashcards.cards.length;
    this.studying = {
      deckId,
      // An audio-first deck (every card has a sound) opens straight into
      // Match - the Duolingo flow: press a clip, then its word.
      mode:
        n > 0 && b.flashcards.cards.every((c) => c.sound) ? "match" : "flip",
      order: this.shuffled(n),
      orderR: this.shuffled(n),
      pos: 0,
      flipped: false,
      matched: new Set(),
      selL: null,
      selR: null,
      badR: null,
      choiceOpts: null,
      choicePicked: null,
    };
    this.render();
    this.focusStudy();
  }

  private stopStudy(): void {
    this.studying = null;
    this.render();
  }

  private focusStudy(): void {
    this.shadowRoot
      ?.querySelector<HTMLElement>(
        "figure.folio-flashcards[studying] .folio-fc-study",
      )
      ?.focus();
  }

  /** Re-render ONLY the study UI inside its figure. A full render would
   *  tear down every figure in the document - audio elements included -
   *  on every Space, which is slow on WebKitGTK; the study view is a
   *  session overlay, so swapping its node in place is enough (the card
   *  rows underneath stay put and keep printing). */
  private renderStudy(): void {
    const st = this.studying;
    if (!st || !this.doc) return;
    const deckBlock = this.doc.blocks.find(
      (b) => b.kind === "flashcards" && b.flashcards.id === st.deckId,
    );
    if (deckBlock?.kind !== "flashcards") return;
    const fig = this.shadowRoot?.querySelector<HTMLElement>(
      "figure.folio-flashcards[studying]",
    );
    const old = fig?.querySelector(":scope > .folio-fc-study");
    if (!fig || !old) {
      this.render();
      return;
    }
    this.unslotIfOwner(old as HTMLElement);
    old.replaceWith(this.buildStudy(deckBlock.flashcards));
    // Grades change the due badge on the label strip - refresh it too.
    const badge = fig.querySelector(".fc-badge");
    if (badge) {
      const due = dueCount(
        this.doc,
        deckBlock.flashcards.id,
        deckBlock.flashcards.cards.map((c) =>
          cardHash(c.front, c.back, c.sound),
        ),
      );
      badge.textContent = due > 0 ? `${String(due)} due` : "all done";
      badge.classList.toggle("due-zero", due === 0);
    }
    this.focusStudy();
  }

  private shuffled(n: number): number[] {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i] ?? 0;
      a[i] = a[j] ?? 0;
      a[j] = t;
    }
    return a;
  }

  private buildStudy(deck: Flashcards): HTMLElement {
    const st = this.studying;
    const root = document.createElement("div");
    root.className = "folio-fc-study";
    root.tabIndex = 0;
    if (st) {
      root.addEventListener("keydown", (ev) => this.studyKeydown(ev, deck));
      // Buttons in the study UI must not steal focus on click - the
      // study root owns the keys (Space flips). preventDefault on
      // mousedown keeps focus in place while the click still fires.
      root.addEventListener("mousedown", (ev) => {
        if (ev.target instanceof Element && ev.target.closest("button")) {
          ev.preventDefault();
        }
      });
    }
    const head = document.createElement("div");
    head.className = "folio-fc-head";
    const modes = document.createElement("span");
    modes.className = "fc-mode";
    const modeLabels: ["flip" | "match" | "choice", string][] = [
      ["flip", "Flip"],
      ["match", "Match"],
      ["choice", "Choice"],
    ];
    for (const [m, label] of modeLabels) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fc-mode-btn" + (st?.mode === m ? " on" : "");
      b.textContent = label;
      b.addEventListener("click", () => {
        if (!this.studying) return;
        this.studying.mode = m;
        this.studying.pos = 0;
        this.studying.flipped = false;
        this.studying.matched = new Set();
        this.studying.selL = null;
        this.studying.selR = null;
        this.studying.badR = null;
        this.studying.choiceOpts = null;
        this.studying.choicePicked = null;
        this.studying.order = this.shuffled(deck.cards.length);
        this.studying.orderR = this.shuffled(deck.cards.length);
        this.renderStudy();
      });
      modes.appendChild(b);
    }
    head.appendChild(modes);
    const prog = document.createElement("div");
    prog.className = "fc-progress";
    const fill = document.createElement("i");
    const pct = st
      ? st.mode === "match"
        ? st.matched.size / Math.max(1, deck.cards.length)
        : Math.min(st.pos, deck.cards.length) / Math.max(1, deck.cards.length)
      : 0;
    fill.style.width = `${String(Math.round(pct * 100))}%`;
    prog.appendChild(fill);
    head.appendChild(prog);
    const count = document.createElement("span");
    count.textContent =
      st?.mode === "match"
        ? `${String(st.matched.size)} of ${String(deck.cards.length)} matched`
        : st && st.pos >= deck.cards.length
          ? "done"
          : `Card ${String((st?.pos ?? 0) + 1)} of ${String(deck.cards.length)}`;
    head.appendChild(count);
    const shuffleBtn = document.createElement("button");
    shuffleBtn.type = "button";
    shuffleBtn.className = "fc-mode-btn";
    shuffleBtn.textContent = "Shuffle";
    shuffleBtn.title = "Shuffle the study order";
    shuffleBtn.addEventListener("click", () => {
      if (!this.studying) return;
      this.studying.order = this.shuffled(deck.cards.length);
      this.studying.orderR = this.shuffled(deck.cards.length);
      this.studying.pos = 0;
      this.studying.flipped = false;
      this.studying.matched = new Set();
      this.studying.selL = null;
      this.studying.selR = null;
      this.studying.badR = null;
      this.studying.choiceOpts = null;
      this.studying.choicePicked = null;
      this.renderStudy();
    });
    head.appendChild(shuffleBtn);
    root.appendChild(head);

    if (st?.mode === "flip") root.appendChild(this.buildStudyFlip(deck, st));
    else if (st?.mode === "match")
      root.appendChild(this.buildStudyMatch(deck, st));
    else if (st?.mode === "choice")
      root.appendChild(this.buildStudyChoice(deck, st));

    const foot = document.createElement("div");
    foot.className = "folio-fc-foot";
    foot.innerHTML =
      st?.mode === "flip"
        ? "<kbd>Space</kbd> flip/next · <kbd>←</kbd><kbd>→</kbd> cards · <kbd>1</kbd>–<kbd>4</kbd> grade · <kbd>Esc</kbd> exit"
        : st?.mode === "match"
          ? "press a prompt, then its word · <kbd>Esc</kbd> exit"
          : "<kbd>1</kbd>–<kbd>4</kbd> answer · <kbd>Space</kbd> next · <kbd>Esc</kbd> exit";
    root.appendChild(foot);
    return root;
  }

  private buildStudyFlip(
    deck: Flashcards,
    st: NonNullable<typeof this.studying>,
  ): HTMLElement {
    const wrap = document.createElement("div");
    if (st.pos >= deck.cards.length) {
      const done = document.createElement("div");
      done.className = "folio-fc-card";
      const w = document.createElement("div");
      w.className = "folio-fc-word folio-fc-done";
      w.textContent = "Deck complete";
      done.appendChild(w);
      const sub = document.createElement("div");
      sub.className = "fc-sub";
      sub.textContent = `${String(deck.cards.length)} cards studied - Esc to exit`;
      done.appendChild(sub);
      wrap.appendChild(done);
      return wrap;
    }
    const card = deck.cards[st.order[st.pos] ?? 0];
    if (!card) return wrap;
    const c = document.createElement("div");
    c.className = "folio-fc-card";
    if (!st.flipped) {
      const w = document.createElement("div");
      w.className = "folio-fc-word";
      w.textContent = card.front;
      c.appendChild(w);
      if (card.sound) c.appendChild(this.buildPlayButton(card));
      const sub = document.createElement("div");
      sub.className = "fc-sub";
      sub.textContent = "Space to flip";
      c.appendChild(sub);
    } else {
      const top = document.createElement("div");
      top.className = "fc-front-row";
      const w = document.createElement("div");
      w.className = "folio-fc-word folio-fc-word-small";
      w.textContent = card.front;
      top.appendChild(w);
      if (card.sound) {
        const pb = this.buildPlayButton(card);
        pb.classList.add("small");
        top.appendChild(pb);
      }
      c.appendChild(top);
      const div = document.createElement("div");
      div.className = "fc-divider";
      c.appendChild(div);
      const back = document.createElement("div");
      back.className = "folio-fc-back";
      back.textContent = card.back ?? "";
      c.appendChild(back);
      if (!card.back) {
        const sub = document.createElement("div");
        sub.className = "fc-sub";
        sub.textContent = "(no back on this card)";
        c.appendChild(sub);
      }
      const srs = document.createElement("div");
      srs.className = "fc-srs";
      const grades: [SrsGrade, string, string, string][] = [
        ["again", "Again", "<1m", "again"],
        ["hard", "Hard", "10m", ""],
        ["good", "Good", "1d", "good"],
        ["easy", "Easy", "4d", ""],
      ];
      for (const [g, label, sub, cls] of grades) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = cls;
        b.innerHTML = `${label}<small>${sub}</small>`;
        b.addEventListener("click", () => this.gradeCurrent(deck, g));
        srs.appendChild(b);
      }
      c.appendChild(srs);
    }
    wrap.appendChild(c);
    return wrap;
  }

  private buildPlayButton(card: Flashcard): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "fc-play";
    b.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 12 12" fill="currentColor"><path d="M3 1.5v9l7-4.5z"/></svg>';
    b.setAttribute("aria-label", "play pronunciation");
    b.addEventListener("click", () => this.playCardSound(card));
    return b;
  }

  private buildStudyMatch(
    deck: Flashcards,
    st: NonNullable<typeof this.studying>,
  ): HTMLElement {
    const grid = document.createElement("div");
    grid.className = "folio-fc-match";
    const left = document.createElement("div");
    left.className = "folio-fc-col";
    const lh = document.createElement("span");
    lh.className = "fc-col-label";
    lh.textContent = "Listen";
    left.appendChild(lh);
    st.order.forEach((cardIdx, k) => {
      const card = deck.cards[cardIdx];
      if (!card) return;
      const t = document.createElement("button");
      t.type = "button";
      t.className = "folio-fc-tile";
      if (st.matched.has(cardIdx)) {
        t.classList.add("ok");
        t.innerHTML = `${FolioDoc.FC_ICONS.play}${FolioDoc.FC_ICONS.check}`;
        t.disabled = true;
      } else if (st.selL === k) {
        t.classList.add("sel");
      }
      if (card.sound) {
        if (!st.matched.has(cardIdx)) {
          t.innerHTML = `${FolioDoc.FC_ICONS.play}${FolioDoc.FC_ICONS.wave(k)}`;
        }
        t.addEventListener("click", () => {
          if (!this.studying || st.matched.has(cardIdx)) return;
          this.studying.selL = k;
          this.studying.selR = null;
          this.studying.badR = null;
          this.playCardSound(card);
          this.renderStudy();
        });
      } else {
        const w = document.createElement("span");
        w.textContent = card.back ?? card.front;
        if (!st.matched.has(cardIdx)) t.appendChild(w);
        t.addEventListener("click", () => {
          if (!this.studying || st.matched.has(cardIdx)) return;
          this.studying.selL = k;
          this.studying.selR = null;
          this.studying.badR = null;
          this.renderStudy();
        });
      }
      left.appendChild(t);
    });
    const right = document.createElement("div");
    right.className = "folio-fc-col";
    const rh = document.createElement("span");
    rh.className = "fc-col-label";
    rh.textContent = "Match";
    right.appendChild(rh);
    st.orderR.forEach((cardIdx, k) => {
      const card = deck.cards[cardIdx];
      if (!card) return;
      const t = document.createElement("button");
      t.type = "button";
      t.className = "folio-fc-tile";
      const w = document.createElement("span");
      w.className = "fc-word";
      w.textContent = card.front;
      t.appendChild(w);
      if (st.matched.has(cardIdx)) {
        t.classList.add("ok");
        t.insertAdjacentHTML("beforeend", FolioDoc.FC_ICONS.check);
        t.disabled = true;
      } else if (st.selR === k) {
        t.classList.add("sel");
      }
      if (st.badR === k) t.classList.add("bad");
      t.addEventListener("click", () => {
        if (!this.studying || st.matched.has(cardIdx)) return;
        if (st.selL === null) {
          this.studying.selR = k;
          this.renderStudy();

          return;
        }
        const li = st.order[st.selL] ?? -1;
        if (li === cardIdx) {
          st.matched.add(cardIdx);
          st.selL = null;
          st.selR = null;
          st.badR = null;
          if (this.doc) {
            srsGrade(
              this.doc,
              deck.id,
              cardHash(card.front, card.back, card.sound),
              "good",
            );
          }
          this.renderStudy();
        } else {
          st.selR = k;
          st.badR = k;
          this.renderStudy();

          window.setTimeout(() => {
            if (this.studying) {
              this.studying.selR = null;
              this.studying.badR = null;
              this.renderStudy();
            }
          }, 400);
        }
      });
      right.appendChild(t);
    });
    grid.append(left, right);
    const wrap = document.createElement("div");
    if (st.matched.size >= deck.cards.length && deck.cards.length > 0) {
      const done = document.createElement("div");
      done.className = "fc-sub";
      done.style.textAlign = "center";
      done.style.marginTop = "14px";
      done.textContent =
        "All pairs matched - Esc to exit, or Shuffle to go again";
      wrap.append(done);
    }
    wrap.appendChild(grid);
    return wrap;
  }

  private buildStudyChoice(
    deck: Flashcards,
    st: NonNullable<typeof this.studying>,
  ): HTMLElement {
    const wrap = document.createElement("div");
    if (st.pos >= deck.cards.length) {
      const done = document.createElement("div");
      done.className = "folio-fc-card";
      const w = document.createElement("div");
      w.className = "folio-fc-word folio-fc-done";
      w.textContent = "Deck complete";
      done.appendChild(w);
      wrap.appendChild(done);
      return wrap;
    }
    const cardIdx = st.order[st.pos] ?? 0;
    const card = deck.cards[cardIdx];
    if (!card) return wrap;
    if (!st.choiceOpts) {
      const others = deck.cards
        .map((_, i) => i)
        .filter((i) => i !== cardIdx && (deck.cards[i]?.back ?? "") !== "");
      const distractors = this.shuffled(others.length)
        .slice(0, 3)
        .map((i) => others[i] ?? 0);
      st.choiceOpts = this.shuffled([cardIdx, ...distractors].length).map(
        (k) => [cardIdx, ...distractors][k] ?? cardIdx,
      );
    }
    const prompt = document.createElement("div");
    prompt.className = "folio-fc-prompt";
    if (card.sound) prompt.appendChild(this.buildPlayButton(card));
    const q = document.createElement("div");
    const w = document.createElement("span");
    w.className = "folio-fc-word";
    w.textContent = card.front;
    q.append("Choose the meaning of ", w);
    prompt.appendChild(q);
    wrap.appendChild(prompt);
    const opts = document.createElement("div");
    opts.className = "folio-fc-opts";
    st.choiceOpts.forEach((optIdx, k) => {
      const opt = deck.cards[optIdx];
      if (!opt) return;
      const t = document.createElement("button");
      t.type = "button";
      t.className = "folio-fc-tile";
      const label = document.createElement("span");
      label.textContent = opt.back ?? opt.front;
      const key = document.createElement("span");
      key.className = "fc-key";
      key.textContent = String(k + 1);
      t.append(label, key);
      if (st.choicePicked !== null) {
        if (optIdx === cardIdx) {
          t.classList.add("ok");
          t.insertAdjacentHTML("beforeend", FolioDoc.FC_ICONS.check);
        } else if (st.choicePicked === k) {
          t.classList.add("bad");
        }
        t.disabled = true;
      }
      t.addEventListener("click", () => this.pickChoice(deck, k));
      opts.appendChild(t);
    });
    wrap.appendChild(opts);
    return wrap;
  }

  private pickChoice(deck: Flashcards, k: number): void {
    const st = this.studying;
    if (
      !st ||
      st.mode !== "choice" ||
      !st.choiceOpts ||
      st.choicePicked !== null
    )
      return;
    const cardIdx = st.order[st.pos] ?? 0;
    st.choicePicked = k;
    if (this.doc) {
      const card = deck.cards[cardIdx];
      const opt = deck.cards[st.choiceOpts[k] ?? cardIdx];
      if (card && opt) {
        srsGrade(
          this.doc,
          deck.id,
          cardHash(card.front, card.back, card.sound),
          st.choiceOpts[k] === cardIdx ? "good" : "again",
        );
      }
    }
    this.renderStudy();
  }

  private gradeCurrent(deck: Flashcards, g: SrsGrade): void {
    const st = this.studying;
    if (!st || !this.doc) return;
    const card = deck.cards[st.order[st.pos] ?? 0];
    if (card) {
      srsGrade(
        this.doc,
        deck.id,
        cardHash(card.front, card.back, card.sound),
        g,
      );
    }
    st.pos = Math.min(st.pos + 1, deck.cards.length);
    st.flipped = false;
    st.choiceOpts = null;
    st.choicePicked = null;
    this.renderStudy();
  }

  /** Study-mode keys live on the study root (the figure is
   *  contentEditable=false, so this is the only key path while
   *  studying). Esc exits; Backspace never deletes the deck. */
  private studyKeydown(ev: KeyboardEvent, deck: Flashcards): void {
    const st = this.studying;
    if (!st) return;
    const k = ev.key;
    if (k === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      this.stopStudy();
      return;
    }
    if (k === "Backspace" || k === "Delete") {
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    const step = (d: number): void => {
      st.pos = Math.max(0, Math.min(st.pos + d, deck.cards.length));
      st.flipped = false;
      st.choiceOpts = null;
      st.choicePicked = null;
      this.renderStudy();
    };
    if (st.mode === "flip") {
      if (k === " " || k === "Enter") {
        ev.preventDefault();
        ev.stopPropagation();
        if (!st.flipped) {
          st.flipped = true;
          this.renderStudy();
        } else {
          step(1);
        }
        return;
      }
      if (k === "ArrowRight") {
        ev.preventDefault();
        ev.stopPropagation();
        step(1);
        return;
      }
      if (k === "ArrowLeft") {
        ev.preventDefault();
        ev.stopPropagation();
        step(-1);
        return;
      }
      if (st.flipped && ["1", "2", "3", "4"].includes(k)) {
        ev.preventDefault();
        ev.stopPropagation();
        this.gradeCurrent(
          deck,
          ["again", "hard", "good", "easy"][Number(k) - 1] as SrsGrade,
        );
      }
      return;
    }
    if (st.mode === "choice") {
      if (["1", "2", "3", "4"].includes(k)) {
        ev.preventDefault();
        ev.stopPropagation();
        this.pickChoice(deck, Number(k) - 1);
        return;
      }
      if (k === " " || k === "Enter") {
        ev.preventDefault();
        ev.stopPropagation();
        step(1);
      }
    }
  }

  /**
   * folio's own audio player (mock-ups: docs/mockups/audio-player/):
   * a theme-styled card over a hidden <audio> element - the platform
   * element stays the playback engine (no dependency, ADR-0007),
   * the chrome is ours. Play/pause disc, waveform seek (peaks from
   * decodeAudioData on data URIs; a plain progress track when the
   * peaks are unavailable, e.g. an external URL), current/total
   * time, a playback-speed chip, and a hover row with volume and
   * download. The card picks a density tier (card/strip/chip) from
   * its container width, so the same component serves narrow
   * containers later (table cells).
   */
  private buildAudioPlayer(
    block: Extract<Doc["blocks"][number], { kind: "audio" }>,
  ): HTMLElement {
    const clip = block.audio;
    const wrap = document.createElement("div");
    wrap.className = "folio-audio-player";
    wrap.dataset.density = "card";
    wrap.contentEditable = "false";

    const audio = document.createElement("audio");
    audio.className = "folio-audio-engine";
    // A data: URI is already in memory - preloading its "metadata"
    // only keeps a media pipeline open (slow view switches on
    // WebKitGTK, where the load never settles). Play loads it on
    // demand; the waveform peaks come from fetching the bytes, not
    // from the media element.
    audio.preload = clip.src.startsWith("data:") ? "none" : "metadata";
    audio.src = clip.src;
    audio.title = clip.alt ?? "";
    wrap.appendChild(audio);

    const main = document.createElement("div");
    main.className = "ap-main";

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "ap-play";
    playBtn.setAttribute("aria-label", "Play");
    playBtn.title = "Play";
    playBtn.innerHTML = AP_ICON_PLAY;

    const BARS = 140;
    const BAR_W = 3;
    const GAP = 2;
    const WAVE_H = 40;
    const wave = document.createElement("div");
    wave.className = "ap-wave";
    wave.tabIndex = 0;
    wave.setAttribute("role", "slider");
    wave.setAttribute("aria-label", "Seek");
    wave.setAttribute("aria-valuemin", "0");
    wave.setAttribute("aria-valuemax", "100");
    wave.setAttribute("aria-valuenow", "0");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "ap-wave-svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("viewBox", `0 0 ${BARS * (BAR_W + GAP)} ${WAVE_H}`);
    const bars: SVGRectElement[] = [];
    for (let i = 0; i < BARS; i++) {
      const r = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "rect",
      ) as SVGRectElement;
      r.setAttribute("x", String(i * (BAR_W + GAP)));
      r.setAttribute("y", String((WAVE_H - 4) / 2));
      r.setAttribute("width", String(BAR_W));
      r.setAttribute("height", "4");
      r.setAttribute("rx", "1.5");
      r.classList.add("ap-bar");
      svg.appendChild(r);
      bars.push(r);
    }
    const head = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "rect",
    ) as SVGRectElement;
    head.setAttribute("x", "0");
    head.setAttribute("y", "0");
    head.setAttribute("width", "2");
    head.setAttribute("height", String(WAVE_H));
    head.classList.add("ap-head");
    svg.appendChild(head);
    wave.appendChild(svg);
    const track = document.createElement("div");
    track.className = "ap-track";
    const trackFill = document.createElement("div");
    trackFill.className = "ap-track-fill";
    track.appendChild(trackFill);
    wave.appendChild(track);

    const time = document.createElement("div");
    time.className = "ap-time";
    const cur = document.createElement("span");
    cur.className = "ap-cur";
    cur.textContent = "0:00";
    const sep = document.createElement("span");
    sep.className = "ap-sep";
    sep.textContent = " / ";
    const tot = document.createElement("span");
    tot.className = "ap-total";
    tot.textContent = "--:--";
    time.append(cur, sep, tot);

    const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
    const speedBtn = document.createElement("button");
    speedBtn.type = "button";
    speedBtn.className = "ap-speed";
    speedBtn.textContent = "1×";
    speedBtn.title = "Playback speed";
    speedBtn.setAttribute("aria-haspopup", "menu");
    speedBtn.setAttribute("aria-expanded", "false");
    const pop = document.createElement("div");
    pop.className = "ap-speed-pop";
    pop.setAttribute("role", "menu");
    pop.setAttribute("aria-label", "Playback speed");
    pop.hidden = true;
    for (const s of SPEEDS) {
      const opt = document.createElement("button");
      opt.type = "button";
      opt.className = "ap-speed-opt";
      opt.setAttribute("role", "menuitemradio");
      opt.textContent = `${s}×`;
      opt.setAttribute("aria-checked", s === 1 ? "true" : "false");
      opt.addEventListener("click", () => {
        audio.playbackRate = s;
        speedBtn.textContent = `${s}×`;
        for (const o of Array.from(pop.querySelectorAll(".ap-speed-opt"))) {
          o.setAttribute("aria-checked", String(o === opt));
        }
        pop.hidden = true;
        speedBtn.setAttribute("aria-expanded", "false");
        speedBtn.focus();
      });
      pop.appendChild(opt);
    }
    speedBtn.addEventListener("click", () => {
      pop.hidden = !pop.hidden;
      speedBtn.setAttribute("aria-expanded", String(!pop.hidden));
      if (!pop.hidden) {
        pop
          .querySelector<HTMLButtonElement>(
            ".ap-speed-opt[aria-checked='true']",
          )
          ?.focus();
      }
    });
    pop.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        pop.hidden = true;
        speedBtn.setAttribute("aria-expanded", "false");
        speedBtn.focus();
      }
    });

    const more = document.createElement("div");
    more.className = "ap-more";
    const volBtn = document.createElement("button");
    volBtn.type = "button";
    volBtn.className = "ap-vol-btn";
    volBtn.title = "Mute";
    volBtn.setAttribute("aria-label", "Mute");
    volBtn.innerHTML = AP_ICON_VOLUME;
    const vol = document.createElement("input");
    vol.type = "range";
    vol.className = "ap-vol";
    vol.min = "0";
    vol.max = "1";
    vol.step = "0.05";
    vol.value = "1";
    vol.setAttribute("aria-label", "Volume");
    vol.addEventListener("input", () => {
      audio.volume = Number(vol.value);
      audio.muted = false;
      volBtn.title = "Mute";
      volBtn.setAttribute("aria-label", "Mute");
    });
    volBtn.addEventListener("click", () => {
      audio.muted = !audio.muted;
      volBtn.title = audio.muted ? "Unmute" : "Mute";
      volBtn.setAttribute("aria-label", audio.muted ? "Unmute" : "Mute");
      volBtn.classList.toggle("muted", audio.muted);
    });
    const dl = document.createElement("button");
    dl.type = "button";
    dl.className = "ap-dl";
    dl.title = "Download the audio file";
    dl.setAttribute("aria-label", "Download the audio file");
    dl.innerHTML = AP_ICON_DOWNLOAD;
    dl.addEventListener("click", () => {
      void this.downloadAudioClip(clip);
    });
    more.append(volBtn, vol, dl);

    main.append(playBtn, wave, time, speedBtn);
    wrap.append(main, pop, more);

    const fmt = (s: number): string => {
      if (!isFinite(s) || s < 0) return "--:--";
      const m = Math.floor(s / 60);
      return `${String(m)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    };
    const paint = (): void => {
      const d = audio.duration;
      const f = isFinite(d) && d > 0 ? audio.currentTime / d : 0;
      cur.textContent = fmt(audio.currentTime);
      wave.setAttribute("aria-valuenow", String(Math.round(f * 100)));
      const n = Math.round(f * BARS);
      bars.forEach((r, i) => r.classList.toggle("on", i < n));
      head.setAttribute("x", String(Math.max(0, n * (BAR_W + GAP) - 1)));
      trackFill.style.width = `${String(f * 100)}%`;
    };
    audio.addEventListener("loadedmetadata", () => {
      tot.textContent = fmt(audio.duration);
      paint();
    });
    audio.addEventListener("timeupdate", paint);
    audio.addEventListener("seeked", paint);
    audio.addEventListener("durationchange", () => {
      tot.textContent = fmt(audio.duration);
    });
    const setPlaying = (playing: boolean): void => {
      playBtn.innerHTML = playing ? AP_ICON_PAUSE : AP_ICON_PLAY;
      playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
      playBtn.title = playing ? "Pause" : "Play";
    };
    audio.addEventListener("play", () => setPlaying(true));
    audio.addEventListener("pause", () => setPlaying(false));
    audio.addEventListener("ended", () => {
      setPlaying(false);
      paint();
    });
    playBtn.addEventListener("click", () => {
      if (audio.paused) void audio.play().catch(() => undefined);
      else audio.pause();
    });

    let seeking = false;
    const seekTo = (ev: PointerEvent): void => {
      const r = wave.getBoundingClientRect();
      if (r.width <= 0) return;
      const f = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
      if (isFinite(audio.duration)) audio.currentTime = f * audio.duration;
      paint();
    };
    wave.addEventListener("pointerdown", (ev) => {
      seeking = true;
      wave.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      seekTo(ev);
    });
    wave.addEventListener("pointermove", (ev) => {
      if (seeking) seekTo(ev);
    });
    const endSeek = (ev: PointerEvent): void => {
      seeking = false;
      if (wave.hasPointerCapture(ev.pointerId))
        wave.releasePointerCapture(ev.pointerId);
    };
    wave.addEventListener("pointerup", endSeek);
    wave.addEventListener("pointercancel", endSeek);
    wave.addEventListener("keydown", (ev) => {
      if (!isFinite(audio.duration)) return;
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        ev.preventDefault();
        ev.stopPropagation();
        const d = ev.key === "ArrowRight" ? 5 : -5;
        audio.currentTime = Math.min(
          audio.duration,
          Math.max(0, audio.currentTime + d),
        );
        paint();
      } else if (ev.key === " " || ev.key === "Enter") {
        ev.preventDefault();
        ev.stopPropagation();
        playBtn.click();
      }
    });

    // Waveform peaks: decode the data URI (offline); an external URL
    // is fetched opportunistically - when that fails (CORS, offline)
    // the player falls back to the plain progress track.
    void this.audioPeaks(clip.src).then((peaks) => {
      if (!wrap.isConnected) return;
      if (!peaks) {
        wrap.dataset.peaks = "none";
        return;
      }
      bars.forEach((r, i) => {
        const p = peaks[Math.floor((i / BARS) * peaks.length)] ?? 0.2;
        const h = 3 + (WAVE_H - 6) * p;
        r.setAttribute("y", String((WAVE_H - h) / 2));
        r.setAttribute("height", String(h));
      });
    });

    // Density tier from the container width (card/strip/chip) - the
    // same player serves narrow containers (e.g. table cells).
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const w = e.contentRect.width;
        wrap.dataset.density = w < 240 ? "chip" : w < 480 ? "strip" : "card";
      }
    });
    ro.observe(wrap);
    this.audioObservers.push(ro);

    return wrap;
  }

  /** RMS peaks (0..1, normalized) of an audio src, or null when the
   * bytes cannot be decoded (external URL, unsupported codec). */
  /** Bytes of a data: URI decoded straight from base64 - no
   * fetch(): WebKitGTK's fetch of data: URLs is unreliable, and the
   * bytes are already in memory. Null when the URI is malformed. */
  private dataUriBytes(src: string): ArrayBuffer | null {
    const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(src);
    if (!m) return null;
    try {
      if (m[2]) {
        const bin = atob(m[3] ?? "");
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out.buffer;
      }
      return new TextEncoder().encode(decodeURIComponent(m[3] ?? "")).buffer;
    } catch {
      return null;
    }
  }

  private async audioPeaks(src: string): Promise<number[] | null> {
    try {
      const buf = src.startsWith("data:")
        ? this.dataUriBytes(src)
        : await (await fetch(src)).arrayBuffer();
      if (!buf) return null;
      const AC =
        window.OfflineAudioContext ??
        (
          window as unknown as {
            webkitOfflineAudioContext?: typeof OfflineAudioContext;
          }
        ).webkitOfflineAudioContext;
      if (!AC) return null;
      const ctx = new AC(1, 1, 44100);
      // decodeAudioData: promise form where supported, legacy
      // callback form otherwise (older WebKitGTK) - accept both.
      const decode = ctx.decodeAudioData.bind(ctx) as unknown as (
        b: ArrayBuffer,
        ok?: (b: AudioBuffer) => void,
        err?: (e: unknown) => void,
      ) => Promise<AudioBuffer> | undefined;
      const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
        const p = decode(buf, resolve, reject);
        if (p) p.then(resolve, reject);
      });
      const ch = decoded.getChannelData(0);
      const N = 480;
      const step = Math.max(1, Math.floor(ch.length / N));
      const peaks: number[] = [];
      let max = 0.0001;
      for (let i = 0; i < N && i * step < ch.length; i++) {
        let sum = 0;
        const end = Math.min(ch.length, (i + 1) * step);
        for (let j = i * step; j < end; j++) sum += Math.abs(ch[j] ?? 0);
        const p = sum / Math.max(1, end - i * step);
        peaks.push(p);
        if (p > max) max = p;
      }
      return peaks.map((p) => 0.15 + 0.85 * (p / max));
    } catch {
      return null;
    }
  }

  /** Download the embedded file (data URI -> blob download; URL ->
   * follow with the download attribute). */
  private async downloadAudioClip(clip: Audio): Promise<void> {
    const name =
      (clip.alt || clip.id)
        .replace(/[^\w\- ]+/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .toLowerCase() || clip.id;
    try {
      const a = document.createElement("a");
      if (clip.src.startsWith("data:")) {
        const bytes = this.dataUriBytes(clip.src);
        if (!bytes) return;
        const mime =
          /^data:([^;,]*)/.exec(clip.src)?.[1] ?? "application/octet-stream";
        const blob = new Blob([bytes], { type: mime });
        a.href = URL.createObjectURL(blob);
        const ext = (mime.split("/")[1] ?? "audio").split(";")[0];
        a.download = `${name}.${ext === "mpeg" ? "mp3" : ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } else {
        a.href = clip.src;
        a.download = name;
        a.target = "_blank";
        a.rel = "noopener";
        a.click();
      }
    } catch {
      // A failed export is silent at the media layer; the document
      // itself is untouched.
    }
  }

  /** The palette's "Play / pause the selected audio clip": toggles
   * the player of the last-clicked audio figure. Null when no audio
   * figure was clicked. */
  playSelectedAudio(): string | null {
    const el = this.lastBlock;
    const idx = el ? Number(el.dataset.blockIndex ?? -1) : -1;
    const block = idx >= 0 ? this.doc?.blocks[idx] : undefined;
    if (
      !block ||
      block.kind !== "audio" ||
      !el?.matches("figure.folio-audio")
    ) {
      return null;
    }
    const play = el.querySelector<HTMLButtonElement>(".ap-play");
    if (!play) return null;
    play.click();
    const audio = el.querySelector<HTMLAudioElement>("audio");
    return audio?.paused ? "Playing" : "Paused";
  }

  /**
   * Insert an image block after the caret's block (the toolbar's
   * image button in document view). src is a data URI from the
   * host's file picker, or any URL. Ids count per document, like
   * the parser's hand-typed form.
   */
  insertImage(src: string, alt?: string): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const idx = this.blockIndexAtCaret();
    const at = idx >= 0 ? idx + 1 : this.doc.blocks.length;
    // A basic image is standard Markdown `![alt](src)` - no id, no
    // directive (spec: docs/specs/images.md). The directive form
    // appears only when a caption/anchor is added (see the inspector).
    const image: Image = {
      src,
      ...(alt ? { alt } : {}),
    };
    this.doc.blocks.splice(at, 0, { kind: "image", image });
    this.render();
    this.emitChange("insert");
  }

  /** The next free numeric image id (for the directive upgrade when a
   * caption is added to a standard-form image): max existing numeric
   * id + 1, so basic inserts (which carry no id) don't shift it. */
  private nextImageId(): string {
    let max = 0;
    for (const b of this.doc?.blocks ?? []) {
      if (b.kind === "image" && b.image.id !== undefined) {
        const m = /^image-(\d+)$/.exec(b.image.id);
        if (m) max = Math.max(max, Number(m[1]));
      }
    }
    return `image-${String(max + 1)}`;
  }

  /** "Download and embed" an external image (the ADR-0019 consent
   * pattern): the fetch happens only on this explicit action, never
   * automatically. Targets `atBlock` (the inspector's figure) or the
   * last caret/clicked block. Returns a status message, or null when
   * there is no external image to embed. */
  async embedExternalImage(
    atBlock?: Doc["blocks"][number],
  ): Promise<string | null> {
    let block = atBlock;
    if (!block) {
      const el = this.lastBlock;
      const idx = el ? Number(el.dataset.blockIndex ?? -1) : -1;
      block = idx >= 0 ? this.doc?.blocks[idx] : undefined;
    }
    if (!block || block.kind !== "image") return null;
    const src = block.image.src;
    if (!/^https?:\/\//i.test(src)) return null;
    try {
      const res = await fetch(src);
      if (!res.ok) return `Could not download (HTTP ${String(res.status)})`;
      const blob = await res.blob();
      let file = new File([blob], "embedded-image", {
        type: blob.type || "image/png",
      });
      const { file: small, resized } = await shrinkImageFile(file);
      if (small.size <= MAX_EMBED_BYTES) file = small;
      if (file.size > MAX_EMBED_BYTES) {
        return "Image too large (over 8 MB) - not embedded";
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = (): void => resolve(String(r.result));
        r.onerror = (): void => reject(new Error("read failed"));
        r.readAsDataURL(file);
      });
      block.image.src = dataUrl;
      this.render();
      this.emitChange();
      return resized
        ? "Image downloaded and embedded (resized to fit)"
        : "Image downloaded and embedded";
    } catch {
      return "Could not download (offline, or the server refused)";
    }
  }

  /**
   * Insert an audio block after the caret's block (the toolbar's
   * audio button in document view). src is a data URI from the
   * host's file picker, or any URL. Ids count per document.
   */
  insertAudio(src: string, alt?: string): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const idx = this.blockIndexAtCaret();
    const at = idx >= 0 ? idx + 1 : this.doc.blocks.length;
    let n = 0;
    for (const b of this.doc.blocks) {
      if (b.kind === "audio") n += 1;
    }
    const clip: Audio = {
      id: `audio-${n + 1}`,
      src,
      ...(alt ? { alt } : {}),
    };
    this.doc.blocks.splice(at, 0, { kind: "audio", audio: clip });
    this.render();
    this.emitChange("insert");
  }

  /** How many rows a table shows in flow: its own `show:`, else the
   * document's table.rows.show (default 50). */
  private tableRowsWindow(table?: Table): number {
    if (table?.show === "all") return Infinity;
    if (typeof table?.show === "number") return table.show;
    if (!this.doc) return 50;
    return themeFromDoc(this.doc).tableRowsShow;
  }

  /**
   * The dataset browser (spec: docs/specs/dataset-browser.md): a
   * dedicated, viewport-owning surface for a table of any size.
   * The in-flow figure shows a head window; this full-screen sheet
   * is where the full dataset is browsed - continuous virtualized
   * scrolling, a Jexl filter (the charts' language), click-header
   * sorting, and cell editing. It is a model projection like every
   * inspector: edits are model writes; the browser never becomes
   * a source of truth. "Back to document" or Esc closes it and
   * returns to the table's figure.
   */
  openDataset(tableId: string): void {
    if (!this.doc) return;
    const index = this.doc.blocks.findIndex(
      (b) => b.kind === "table" && b.table.id === tableId,
    );
    const block = index >= 0 ? this.doc.blocks[index] : undefined;
    if (!block || block.kind !== "table") return;
    this.dsBlockIndex = index;
    let overlay = this.dsBrowser;
    if (overlay === null || this.shadowRoot?.contains(overlay) !== true) {
      overlay = this.buildDatasetBrowser();
      this.dsBrowser = overlay;
      this.shadowRoot?.appendChild(overlay);
    }
    overlay.dataset.tableId = tableId;
    this.dsState = { filter: "", sortBy: null, sortDir: "asc", selected: null };
    const filter = overlay.querySelector<HTMLInputElement>(".folio-ds-filter");
    if (filter) filter.value = "";
    overlay.hidden = false;
    this.refreshDatasetBrowser();
    filter?.focus();
  }

  private closeDataset(returnToDocument = false): void {
    if (!this.dsBrowser) return;
    this.dsBrowser.hidden = true;
    if (!returnToDocument) return;
    // The way back: the sheet closes onto the table's own figure in
    // the document, so the reader lands where they came from.
    const index = this.dsBlockIndex;
    this.dsBlockIndex = -1;
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const el =
      index >= 0
        ? (host?.children[index] as HTMLElement | undefined)
        : undefined;
    if (!host || !el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    this.holdReveal(host, el);
    if (host.getAttribute("contenteditable") === "true")
      (host as HTMLElement).focus({ preventScroll: true });
  }

  private buildDatasetBrowser(): HTMLElement {
    const overlay = document.createElement("div");
    overlay.className = "folio-ds-overlay";
    overlay.hidden = true;
    overlay.contentEditable = "false";
    overlay.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        this.closeDataset(true);
      }
    });

    // A full-bleed spreadsheet surface on the document's paper (spec:
    // docs/specs/dataset-browser.md): a toolbar (dataset name and its
    // section, the Jexl filter, the row count, a window-chrome close),
    // a formula bar that shows the selected cell's raw value - or its
    // formula for computed columns - then the grid with a row-number
    // gutter. No card, no desk, no backdrop.
    const panel = document.createElement("div");
    panel.className = "folio-ds-panel";

    const head = document.createElement("div");
    head.className = "folio-ds-head";
    const idWrap = document.createElement("div");
    idWrap.className = "folio-ds-id";
    const title = document.createElement("span");
    title.className = "folio-ds-title";
    const where = document.createElement("span");
    where.className = "folio-ds-where";
    idWrap.append(title, where);
    const filter = document.createElement("input");
    filter.className = "folio-ds-filter";
    filter.type = "text";
    filter.placeholder = 'filter (Jexl), e.g. v > 100 && region != "South"';
    filter.setAttribute("aria-label", "Filter rows (Jexl)");
    filter.addEventListener("input", () => {
      this.dsState.filter = filter.value.trim();
      this.refreshDatasetBrowser();
    });
    const count = document.createElement("span");
    count.className = "folio-ds-count";
    const done = document.createElement("button");
    done.className = "folio-ds-done";
    done.type = "button";
    done.textContent = "✕";
    done.title =
      "Close the dataset and return to its table in the document (Esc)";
    done.setAttribute("aria-label", "Back to document");
    done.addEventListener("click", () => this.closeDataset(true));
    head.append(idWrap, filter, count, done);

    // The formula bar: name box (cell ref), ƒx, and the selected
    // cell's content - the formula itself for computed columns.
    const fbar = document.createElement("div");
    fbar.className = "folio-ds-fbar";
    const ref = document.createElement("span");
    ref.className = "folio-ds-ref";
    const fx = document.createElement("span");
    fx.className = "folio-ds-fx";
    fx.textContent = "ƒx";
    const fxContent = document.createElement("span");
    fxContent.className = "folio-ds-fxcontent";
    fbar.append(ref, fx, fxContent);

    const grid = document.createElement("div");
    grid.className = "folio-ds-grid";
    // Focusable so Esc keeps working after a cell editor closes
    // (removing the focused input would strand focus on the body).
    grid.tabIndex = -1;
    const canvas = document.createElement("div");
    canvas.className = "folio-ds-canvas";
    grid.appendChild(canvas);
    grid.addEventListener("scroll", () => {
      this.renderDatasetRows();
    });
    // Spreadsheet keys: arrows move the selection (kept in view),
    // Enter opens the editor on the selected editable cell.
    grid.addEventListener("keydown", (ev) => {
      // The cell editor owns its keys (Enter commits, Escape reverts);
      // those events arrive here already handled.
      if (ev.defaultPrevented) return;
      if (this.dsBrowser?.querySelector(".folio-ds-edit") !== null) return;
      const block = this.doc?.blocks.find(
        (b) =>
          b.kind === "table" && b.table.id === this.dsBrowser?.dataset.tableId,
      );
      if (!block || block.kind !== "table") return;
      const { indexes } = this.datasetDisplayIndexes();
      if (indexes.length === 0) return;
      const sel = this.dsState.selected ?? { display: 0, col: 0 };
      let display = sel.display;
      let col = sel.col;
      switch (ev.key) {
        case "ArrowDown":
          display = Math.min(indexes.length - 1, display + 1);
          break;
        case "ArrowUp":
          display = Math.max(0, display - 1);
          break;
        case "ArrowRight":
          col = Math.min(block.table.columns.length - 1, col + 1);
          break;
        case "ArrowLeft":
          col = Math.max(0, col - 1);
          break;
        case "Enter": {
          ev.preventDefault();
          const modelRow = indexes[display];
          const rowEl = canvas.querySelector<HTMLElement>(
            `.folio-ds-row[data-display="${String(display)}"]`,
          );
          // +1: the gutter cell is the row's first child.
          const cellEl = rowEl?.children[col + 1] as HTMLElement | undefined;
          if (
            modelRow !== undefined &&
            rowEl &&
            cellEl &&
            !cellEl.classList.contains("computed")
          ) {
            const cdef = block.table.columns[col];
            // Select cells open their dropdown on Enter, like a click.
            if (cdef?.type === "select")
              this.openDatasetCellControl(display, col, block);
            else
              this.openDatasetCellEditor(rowEl, cellEl, modelRow, col, block);
          }
          return;
        }
        default:
          return;
      }
      ev.preventDefault();
      this.dsState.selected = { display, col };
      const top = DS_HEAD_H + display * DS_ROW_H;
      if (top < grid.scrollTop + DS_HEAD_H)
        grid.scrollTop = Math.max(0, top - DS_HEAD_H);
      else if (top + DS_ROW_H > grid.scrollTop + grid.clientHeight)
        grid.scrollTop = top + DS_ROW_H - grid.clientHeight;
      this.renderDatasetRows();
    });

    panel.append(head, fbar, grid);
    overlay.appendChild(panel);
    return overlay;
  }

  /** The model row indexes currently displayed (filter, then sort). */
  private datasetDisplayIndexes(): {
    indexes: number[];
    error: string | null;
  } {
    const overlay = this.dsBrowser;
    const tableId = overlay?.dataset.tableId;
    const block = this.doc?.blocks.find(
      (b) => b.kind === "table" && b.table.id === tableId,
    );
    if (!block || block.kind !== "table") {
      return { indexes: [], error: "table not found" };
    }
    let recalced: Table;
    try {
      recalced = recalcTable(block.table, this.tablePool(), this.memo());
    } catch (e) {
      return {
        indexes: [],
        error: `Table error: ${e instanceof Error ? e.message : String(e)}`,
      };
    }
    let indexes: number[];
    try {
      indexes =
        this.dsState.filter === ""
          ? recalced.rows.map((_, i) => i)
          : filterIndexes(recalced, this.dsState.filter);
    } catch (e) {
      return {
        indexes: [],
        error: e instanceof Error ? e.message : String(e),
      };
    }
    if (this.dsState.sortBy !== null) {
      // Sort the FILTERED subset: sort all rows, keep only the
      // filtered indexes, in the sorted order.
      const keep = new Set(indexes);
      const by = this.dsState.sortBy;
      const dir = this.dsState.sortDir;
      indexes = sortIndexes(recalced, by, dir).filter((i) => keep.has(i));
    }
    return { indexes, error: null };
  }

  /** Recompute the display and redraw the visible window. */
  private refreshDatasetBrowser(): void {
    const overlay = this.dsBrowser;
    if (!overlay || overlay.hidden) return;
    const tableId = overlay.dataset.tableId;
    const block = this.doc?.blocks.find(
      (b) => b.kind === "table" && b.table.id === tableId,
    );
    if (!block || block.kind !== "table") return;
    const title = overlay.querySelector<HTMLElement>(".folio-ds-title");
    if (title) title.textContent = `@${block.table.id}`;
    // Name the section the dataset lives in: in a full-screen sheet
    // the document around it is not visible, so the header carries
    // that context.
    const where = overlay.querySelector<HTMLElement>(".folio-ds-where");
    if (where) {
      let label = "";
      const idx =
        this.doc?.blocks.findIndex(
          (b) => b.kind === "table" && b.table.id === tableId,
        ) ?? -1;
      for (let i = idx - 1; i >= 0; i--) {
        const b = this.doc?.blocks[i];
        if (b?.kind === "heading") {
          label = `in “${b.text}”`;
          break;
        }
      }
      where.textContent = label;
    }
    const { indexes, error } = this.datasetDisplayIndexes();
    const count = overlay.querySelector<HTMLElement>(".folio-ds-count");
    if (count) {
      const filtered =
        this.dsState.filter === ""
          ? ""
          : ` of ${block.table.rows.length.toLocaleString()} · filtered`;
      const sorted =
        this.dsState.sortBy === null
          ? ""
          : ` · sorted by ${this.dsState.sortBy} ${this.dsState.sortDir}`;
      count.textContent =
        error === null
          ? `${indexes.length.toLocaleString()} rows${filtered}${sorted}`
          : error;
    }
    // A filter/sort change can push the selection out of range.
    if (
      this.dsState.selected &&
      this.dsState.selected.display >= indexes.length
    )
      this.dsState.selected = null;
    const grid = overlay.querySelector<HTMLElement>(".folio-ds-grid");
    const canvas = overlay.querySelector<HTMLElement>(".folio-ds-canvas");
    if (!grid || !canvas) return;
    canvas.style.height = `${indexes.length * DS_ROW_H + DS_HEAD_H}px`;
    this.renderDatasetHeader();
    this.renderDatasetRows();
  }

  /** The formula bar: the selected cell's ref, and its content -
   *  the raw value, or the formula itself for computed columns. */
  private updateDatasetFormulaBar(): void {
    const overlay = this.dsBrowser;
    if (!overlay || overlay.hidden) return;
    const ref = overlay.querySelector<HTMLElement>(".folio-ds-ref");
    const content = overlay.querySelector<HTMLElement>(".folio-ds-fxcontent");
    if (!ref || !content) return;
    const block = this.doc?.blocks.find(
      (b) => b.kind === "table" && b.table.id === overlay.dataset.tableId,
    );
    const sel = this.dsState.selected;
    if (!block || block.kind !== "table" || !sel) {
      ref.textContent = "";
      content.textContent = "";
      return;
    }
    const col = block.table.columns[sel.col];
    if (!col) {
      ref.textContent = "";
      content.textContent = "";
      return;
    }
    ref.textContent = `${col.name}${String(sel.display + 1)}`;
    if (col.type === "formula") {
      content.textContent = col.expr ?? "";
    } else {
      const { indexes } = this.datasetDisplayIndexes();
      const modelRow = indexes[sel.display];
      content.textContent = String(
        modelRow !== undefined
          ? (block.table.rows[modelRow]?.[sel.col] ?? "")
          : "",
      );
    }
  }

  private renderDatasetHeader(): void {
    const overlay = this.dsBrowser;
    const tableId = overlay?.dataset.tableId;
    const block = this.doc?.blocks.find(
      (b) => b.kind === "table" && b.table.id === tableId,
    );
    const canvas = overlay?.querySelector<HTMLElement>(".folio-ds-canvas");
    if (!overlay || !canvas || !block || block.kind !== "table") return;
    let header = canvas.querySelector<HTMLElement>(".folio-ds-header");
    if (header === null) {
      header = document.createElement("div");
      header.className = "folio-ds-header";
      canvas.appendChild(header);
    }
    header.textContent = "";
    const tracks = `${DS_GUTTER} repeat(${
      block.table.columns.length
    }, minmax(110px, 1fr))`;
    header.style.gridTemplateColumns = tracks;
    // The header's painted box must span the full scroll width:
    // without a min-width it ends at the grid's visible width and
    // the scrolled-right area shows through (transparent cells).
    header.style.minWidth = `calc(${DS_GUTTER} + ${String(block.table.columns.length)} * 110px)`;
    const gutterHead = document.createElement("div");
    gutterHead.className = "folio-ds-gutterhead";
    header.appendChild(gutterHead);
    block.table.columns.forEach((col) => {
      const cell = document.createElement("div");
      cell.className = "folio-ds-hcell";
      cell.textContent = col.name;
      if (this.dsState.sortBy === col.name) {
        cell.classList.add("sorted");
        cell.textContent =
          this.dsState.sortDir === "asc" ? `${col.name} ▲` : `${col.name} ▼`;
      }
      cell.title = `Sort by ${col.name} (asc, then desc, then unsorted)`;
      cell.addEventListener("click", () => {
        if (this.dsState.sortBy === col.name) {
          if (this.dsState.sortDir === "asc") this.dsState.sortDir = "desc";
          else this.dsState.sortBy = null; // third click clears the view sort
        } else {
          this.dsState.sortBy = col.name;
          this.dsState.sortDir = "asc";
        }
        this.refreshDatasetBrowser();
      });
      header.appendChild(cell);
    });
  }

  /** Draw the visible slice of the (filtered, sorted) row window. */
  private renderDatasetRows(): void {
    const overlay = this.dsBrowser;
    if (!overlay || overlay.hidden) return;
    const tableId = overlay.dataset.tableId;
    const block = this.doc?.blocks.find(
      (b) => b.kind === "table" && b.table.id === tableId,
    );
    const grid = overlay.querySelector<HTMLElement>(".folio-ds-grid");
    const canvas = overlay.querySelector<HTMLElement>(".folio-ds-canvas");
    if (!grid || !canvas || !block || block.kind !== "table") return;
    let recalced: Table;
    try {
      recalced = recalcTable(block.table, this.tablePool(), this.memo());
    } catch {
      return; // the head already shows the guarded error line
    }
    const { indexes } = this.datasetDisplayIndexes();
    // Re-drawing the window drops the cells a control pop is anchored
    // to; close it first (scrolling closes an open dropdown).
    this.closeCellControl();
    const first = Math.max(0, Math.floor(grid.scrollTop / DS_ROW_H) - 2);
    const count = Math.ceil(grid.clientHeight / DS_ROW_H) + 4;
    const slice = indexes.slice(first, first + count);
    for (const el of Array.from(
      canvas.querySelectorAll<HTMLElement>(".folio-ds-row"),
    )) {
      el.remove();
    }
    slice.forEach((modelRow, displayPos) => {
      const display = first + displayPos;
      const row = document.createElement("div");
      row.className = "folio-ds-row";
      row.style.top = `${DS_HEAD_H + display * DS_ROW_H}px`;
      row.style.gridTemplateColumns = `${DS_GUTTER} repeat(${
        block.table.columns.length
      }, minmax(110px, 1fr))`;
      row.style.minWidth = `calc(${DS_GUTTER} + ${String(block.table.columns.length)} * 110px)`;
      row.dataset.modelRow = String(modelRow);
      row.dataset.display = String(display);
      const gutter = document.createElement("div");
      gutter.className = "folio-ds-gutter";
      gutter.textContent = String(display + 1);
      row.appendChild(gutter);
      block.table.columns.forEach((col, c) => {
        const cell = document.createElement("div");
        cell.className = "folio-ds-cell";
        cell.dataset.col = String(c);
        // The shared cell-control helpers read rowIndex/colIndex.
        cell.dataset.rowIndex = String(modelRow);
        cell.dataset.colIndex = String(c);
        if (
          this.dsState.selected !== null &&
          this.dsState.selected.display === display &&
          this.dsState.selected.col === c
        )
          cell.classList.add("selected");
        const v = recalced.rows[modelRow]?.[c];
        cell.addEventListener("click", () => {
          const active =
            canvas.querySelector<HTMLInputElement>(".folio-ds-edit");
          if (active !== null) return; // one editor at a time
          if (col.type === "select") {
            // Chips open their dropdown on click - not free text
            // (spec: select-columns.md, same as in the document).
            this.openDatasetCellControl(display, c, block);
            return;
          }
          this.dsState.selected = { display, col: c };
          if (col.type === "formula") {
            // Computed cells are read-only: selecting one shows its
            // formula in the formula bar. Focus the grid so the
            // arrow keys move the selection.
            this.renderDatasetRows();
            grid.focus({ preventScroll: true });
          } else {
            this.updateDatasetFormulaBar();
            this.openDatasetCellEditor(row, cell, modelRow, c, block);
          }
        });
        if (col.type === "formula") {
          cell.classList.add("computed");
          cell.textContent = formatComputed(v, col.format);
          if (typeof v === "number") cell.classList.add("num");
        } else if (col.type === "select") {
          // Select chips in the sheet too (spec: select-columns.md).
          cell.classList.add("folio-control-cell");
          this.renderControlCell(cell, col, v);
        } else {
          if (typeof v === "number") cell.classList.add("num");
          cell.textContent = String(v ?? "");
          if (col.type === "date" || col.type === "datetime") {
            // The calendar icon opens the picker (spec:
            // date-column-controls.md); the cell body stays
            // text-editable - type the ISO value - as in the document.
            cell.classList.add("date");
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "folio-date-btn";
            btn.title =
              col.type === "datetime" ? "Pick a date and time" : "Pick a date";
            btn.innerHTML =
              '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="3.5" width="12" height="10.5" rx="2"/><path d="M2 6.5h12M5.5 2v3M10.5 2v3"/></svg>';
            // Open on mousedown (see the document table's date-btn):
            // a click can land off the icon after layout shifts.
            btn.addEventListener("mousedown", (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (cell.isConnected)
                this.openDatasetCellControl(display, c, block);
            });
            btn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (cell.isConnected && this.activeCellPop?.td !== cell)
                this.openDatasetCellControl(display, c, block);
            });
            cell.appendChild(btn);
          }
        }
        row.appendChild(cell);
      });
      canvas.appendChild(row);
    });
    this.updateDatasetFormulaBar();
  }

  /**
   * Open the in-cell control (select dropdown, multi check-list, or
   * date/datetime picker) on a dataset browser cell: re-draw the
   * window so the selection ring shows, then pop the control on the
   * freshly drawn cell.
   */
  private openDatasetCellControl(
    display: number,
    col: number,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
  ): void {
    const cdef = block.table.columns[col];
    if (!cdef) return;
    this.dsState.selected = { display, col };
    this.renderDatasetRows(); // also refreshes the formula bar
    // Focus the grid BEFORE opening the control: the control's own
    // select/input takes focus itself (and may open its native list).
    this.dsBrowser
      ?.querySelector<HTMLElement>(".folio-ds-grid")
      ?.focus({ preventScroll: true });
    const canvas =
      this.dsBrowser?.querySelector<HTMLElement>(".folio-ds-canvas");
    const rowEl = canvas?.querySelector<HTMLElement>(
      `.folio-ds-row[data-display="${String(display)}"]`,
    );
    // +1: the gutter cell is the row's first child.
    const cellEl = rowEl?.children[col + 1] as HTMLElement | undefined;
    if (cellEl) this.openCellControl(cellEl, block, cdef);
  }

  /**
   * Edit one cell in the browser: an input over the cell, commit on
   * Enter/blur (a model write rippling through formulas, the
   * in-flow figure, and charts), Escape reverts.
   */
  private openDatasetCellEditor(
    row: HTMLElement,
    cell: HTMLElement,
    modelRow: number,
    c: number,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
  ): void {
    const input = document.createElement("input");
    input.className = "folio-ds-edit";
    input.type = "text";
    input.value = String(block.table.rows[modelRow]?.[c] ?? "");
    cell.textContent = "";
    cell.appendChild(input);
    input.focus();
    const commit = (): void => {
      const text = input.value.trim();
      // Only NUMBER columns coerce; text keeps exactly what was typed
      // ("0.90" must not become 0.9 - a simple table is text).
      const value: Cell =
        block.table.columns[c]?.type === "number" &&
        /^-?[0-9]+(\.[0-9]+)?$/.test(text)
          ? parseFloat(text)
          : text;
      const target = block.table.rows[modelRow];
      if (target && target[c] !== value) {
        target[c] = value;
        const host = this.shadowRoot?.querySelector("article.folio-doc");
        const figure = host?.querySelector(
          `figure[data-table-id="${block.table.id}"]`,
        ) as HTMLElement | null;
        // The in-flow figure's edited cell must not go stale: the
        // browser's edit is not its DOM, so refresh the rendered
        // cell (if it is inside the head window) like a blur commit
        // would have.
        const td = figure?.querySelector(
          `td[data-row-index="${String(modelRow)}"][data-col-index="${String(c)}"]`,
        );
        if (td) td.textContent = String(value);
        try {
          this.updateRowCalculations(figure, block);
        } catch {
          if (figure) this.refreshTableBlock(figure, block);
        }
        this.emitChange();
      }
      this.refreshDatasetBrowser();
      const grid = this.dsBrowser?.querySelector<HTMLElement>(".folio-ds-grid");
      grid?.focus();
    };
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        commit();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        this.refreshDatasetBrowser();
      } else if (isTabKey(ev)) {
        ev.preventDefault();
        commit();
        const cells = Array.from(
          row.querySelectorAll<HTMLElement>(".folio-ds-cell"),
        );
        const next = cells
          .slice(c + 1)
          .find((el) => !el.classList.contains("computed"));
        if (next) (next as HTMLElement).click();
      }
    });
    input.addEventListener("blur", commit);
  }

  /**
   * The rendition (spec: docs/specs/dark-light-mode.md): the host's
   * ambient mode, `<folio-doc mode="dark">`. Anything else is light
   * - an unstyled host gets the light rendition.
   */
  private mode(): Mode {
    return this.getAttribute("mode") === "dark" ? "dark" : "light";
  }

  /** Whether slide rendering is on (the host sets `slides`). */
  get slides(): boolean {
    return this.hasAttribute("slides");
  }

  /** Native spell check on the document view (spec:
   * docs/specs/spellcheck-grammar.md): on unless the host sets
   * `spellcheck="false"` on the component. */
  get spellcheck(): boolean {
    return this.getAttribute("spellcheck") !== "false";
  }

  /**
   * Slide mode bookkeeping (docs/specs/slides.md), called after every
   * render and structural sync: mark sparse slides (a lone H1, or an
   * H1 with a single body block, center via CSS) and report overflow
   * to the host as the `slides="overflow"` attribute value. The DOM is
   * never windowed - every slide stays in the article.
   */
  private refreshSlideState(): void {
    const host =
      this.shadowRoot?.querySelector<HTMLElement>("article.folio-doc");
    if (!host) return;
    let overflow = false;
    // Slides are .folio-slide wrappers (H2 + body); the H1 and its
    // preamble sit outside them as the deck's front matter.
    const slides = Array.from(
      host.querySelectorAll<HTMLElement>(":scope > .folio-slide"),
    );
    for (const slide of slides) {
      slide.classList.toggle("slides-solo", this.soloSlide(slide));
      if (this.slides && slide.scrollHeight > slide.clientHeight + 1)
        overflow = true;
    }
    // The host owns the `slides` attribute (presence = playing); the
    // component only annotates it ("overflow") while playing, and
    // never adds it on its own.
    if (this.hasAttribute("slides"))
      this.setAttribute("slides", overflow ? "overflow" : "");
    if (host) {
      host.classList.toggle("slides-scrim", this.hasImageBackground());
      // Re-apply after every render: the host attributes are the
      // source of truth, the article classes are derived.
      host.classList.toggle("slides-notes", this.hasAttribute("slides-notes"));
    }
  }

  /** A slide with a lone sentence, a lone quote, or an empty body centers. */
  private soloSlide(slide: HTMLElement): boolean {
    const body = Array.from(slide.children).filter(
      (c) => !(c as HTMLElement).classList.contains("folio-notes"),
    );
    if (body.length === 1) {
      const el = body[0] as HTMLElement;
      return el.tagName === "P" || el.tagName === "BLOCKQUOTE";
    }
    return body.length === 0;
  }

  /** True when any slide pairs an image figure with other content. */
  private hasImageBackground(): boolean {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (!host) return false;
    for (const slide of Array.from(
      host.querySelectorAll(":scope > .folio-slide"),
    )) {
      const kids = Array.from(slide.children);
      const images = kids.filter(
        (c) =>
          c.tagName === "FIGURE" && (c as HTMLElement).querySelector("img"),
      );
      if (images.length > 0 && kids.length > 1) return true;
    }
    return false;
  }

  /**
   * How wide the sheet is, as a multiple of the theme's `measure`: the
   * document's page SHAPE - `page.orientation` turned against the
   * paper's own aspect, `page.size` naming the paper (theme.ts,
   * pageWidthScale; spec: docs/specs/document-settings.md). 1 for
   * every document in its paper's natural orientation.
   */
  private paperWidthScale(): number {
    const paper = furnitureFor(this.doc);
    return pageWidthScale(paper.page_size as PageSize, paper.orientation);
  }

  /**
   * Re-dress for a mode change WITHOUT a re-render: swap the theme
   * stylesheet and re-paint the figures that bake colors in (charts,
   * diagrams). The article, the caret, and any open inspector stay
   * exactly where they were.
   */
  private restyle(): void {
    const root = this.shadowRoot;
    if (!this.doc || !root) return;
    const style = root.querySelector("style#folio-theme");
    if (style)
      style.textContent = themeCss(
        themeFromDoc(this.doc),
        this.mode(),
        this.paperWidthScale(),
      );
    this.refreshSlideState();
    const hostEl = root.querySelector("article.folio-doc");
    if (hostEl) this.renderContents(hostEl);
    // Mode change re-dresses only figures already drawn; pending
    // (lazy, off-screen) figures stay pending and draw when scrolled to.
    for (const fig of Array.from(
      root.querySelectorAll<HTMLElement>("[data-chart-source]"),
    )) {
      if (!fig.hasAttribute("data-pending")) this.drawChart(fig);
    }
    const pending: Promise<unknown>[] = [];
    for (const fig of Array.from(
      root.querySelectorAll<HTMLElement>("[data-diagram-id]"),
    )) {
      if (!fig.hasAttribute("data-pending"))
        pending.push(this.drawDiagram(fig));
    }
    // Drawings take the mode's palette too (models only re-project).
    for (const fig of Array.from(
      root.querySelectorAll<HTMLElement>("figure.folio-drawn"),
    )) {
      if (fig.hasAttribute("data-pending")) continue;
      if (fig.dataset.lang === "jscad") this.paintJscad(fig);
      else pending.push(this.drawDrawn(fig));
    }
    this.restyled = Promise.allSettled(pending).then(() => undefined);
  }

  private restyled: Promise<void> = Promise.resolve();

  /** Resolves once the last mode change has redrawn every figure (an
   * export waits on it before printing). */
  drawn(): Promise<void> {
    return this.restyled;
  }

  private figureObserver: IntersectionObserver | null = null;
  /** Per-player ResizeObservers (density tiers); dropped on render. */
  private audioObservers: ResizeObserver[] = [];

  /** Draw a generated figure only when it nears the viewport (spec:
   * docs/specs/section-windowing.md, option 2 - lazy figures). The
   * figure stays in the DOM (editing model untouched); only the
   * expensive draw is deferred. */
  private lazyFigure(figure: HTMLElement): void {
    if (typeof IntersectionObserver === "undefined") {
      void Promise.resolve(this.drawFigureNow(figure)).catch(() => undefined);
      return;
    }
    figure.setAttribute("data-pending", "figure");
    // Reaching for a figure draws it at once - pointing at it, pressing
    // it, focusing into it - not only scrolling near it: a chart's
    // readout, its keyboard reading and its inspector need it drawn.
    for (const type of ["pointerenter", "mousedown", "focusin"]) {
      figure.addEventListener(type, () => void this.drawPending(figure));
    }
    if (!this.figureObserver) {
      this.figureObserver = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting)
              void this.drawPending(e.target as HTMLElement);
          }
        },
        { rootMargin: "800px 0px" },
      );
    }
    this.figureObserver.observe(figure);
  }

  /** Draw a figure that is still waiting (lazy), once; a drawn one is
   * left alone. */
  private drawPending(figure: HTMLElement): Promise<void> {
    if (!figure.hasAttribute("data-pending")) return Promise.resolve();
    this.figureObserver?.unobserve(figure);
    figure.removeAttribute("data-pending");
    return Promise.resolve(this.drawFigureNow(figure)).catch(() => undefined);
  }

  /** Draw one figure now, dispatched by its kind. */
  private drawFigureNow(figure: HTMLElement): void | Promise<void> {
    if (figure.hasAttribute("data-chart-source")) return this.drawChart(figure);
    if (figure.hasAttribute("data-diagram-id")) return this.drawDiagram(figure);
    if (figure.classList.contains("folio-math")) return this.drawMath(figure);
    if (figure.classList.contains("folio-audio")) {
      this.attachAudio(figure);
      return;
    }
    // A drawn block builds its picture (a 3D model too: paintJscad only
    // repaints a model already built - none was, and every model stayed
    // "Drawing…").
    if (figure.classList.contains("folio-drawn")) return this.drawDrawn(figure);
  }

  /** Draw every still-pending figure (print/export must not catch one
   * blank) and settle `restyled` so `drawn()` covers them. */
  async drawAllFigures(): Promise<void> {
    const pending = Array.from(
      this.shadowRoot?.querySelectorAll<HTMLElement>("figure[data-pending]") ??
        [],
    );
    const jobs = pending.map((fig) => this.drawPending(fig));
    this.restyled = Promise.all(jobs).then(() => undefined);
    await this.restyled;
  }

  /** Active cross-filter selections: source table id -> category
   * column -> selected values (spec: docs/specs/cross-filtering.md).
   * View-only state - never written to the document. */
  private crossFilters = new Map<string, Map<string, Set<string>>>();

  /** The category column a chart's marks filter on: the first group
   * column, else the first selected column. */
  private categoryColumn(chart: Chart): string | undefined {
    return chart.query.group?.[0] ?? chart.query.select[0];
  }

  /** The chart with the active cross-filters for its source ANDed into
   * its query filter (OR within a column, AND across columns). */
  private crossFilteredChart(chart: Chart): Chart {
    if (chart.crossfilter === false) return chart;
    const cols = this.crossFilters.get(chart.source);
    if (!cols || cols.size === 0) return chart;
    const parts: string[] = [];
    for (const [col, vals] of cols) {
      if (vals.size === 0) continue;
      const ors = [...vals]
        .map((v) => `${col} == ${JSON.stringify(v)}`)
        .join(" || ");
      parts.push(`(${ors})`);
    }
    if (parts.length === 0) return chart;
    const cross = parts.join(" && ");
    const own = chart.query.filter;
    let ownStr: string | undefined;
    if (typeof own === "string") ownStr = own;
    else if (own) {
      const v =
        typeof own.value === "string"
          ? JSON.stringify(own.value)
          : String(own.value);
      ownStr = `${own.column} ${own.op === "eq" ? "==" : own.op} ${v}`;
    }
    const filter = ownStr ? `(${ownStr}) && ${cross}` : cross;
    return { ...chart, query: { ...chart.query, filter } };
  }

  /** Toggle a category selection in one chart; redraw every linked
   * chart over the same source. */
  private toggleCrossFilter(
    block: Extract<Doc["blocks"][number], { kind: "chart" }>,
    value: string,
  ): void {
    const chart = block.chart;
    if (chart.crossfilter === false) return;
    const col = this.categoryColumn(chart);
    if (!col) return;
    let cols = this.crossFilters.get(chart.source);
    if (!cols) {
      cols = new Map();
      this.crossFilters.set(chart.source, cols);
    }
    let vals = cols.get(col);
    if (!vals) {
      vals = new Set();
      cols.set(col, vals);
    }
    if (vals.has(value)) vals.delete(value);
    else vals.add(value);
    if (vals.size === 0) cols.delete(col);
    if (cols.size === 0) this.crossFilters.delete(chart.source);
    this.redrawLinkedCharts(chart.source);
  }

  /** Redraw all charts over a source table (filters changed). */
  private redrawLinkedCharts(sourceId: string): void {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    for (const cf of Array.from(
      host?.querySelectorAll<HTMLElement>(
        `figure[data-chart-source="${sourceId}"]`,
      ) ?? [],
    )) {
      this.drawChart(cf);
    }
  }

  /** The chip row above a linked chart: one chip per active filter. */
  private renderCrossFilterChips(figure: HTMLElement, chart: Chart): void {
    const box = figure.querySelector<HTMLElement>(".crossfilter-chips");
    if (!box) return;
    box.textContent = "";
    const cols = this.crossFilters.get(chart.source);
    const active =
      chart.crossfilter !== false && cols !== undefined && cols.size > 0;
    box.hidden = !active;
    if (!active || !cols) return;
    for (const [col, vals] of cols) {
      for (const v of vals) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "xf-chip";
        chip.textContent = `${col} = ${v} `;
        const x = document.createElement("span");
        x.className = "xf-x";
        x.textContent = "×";
        chip.appendChild(x);
        chip.title = "Clear this filter";
        chip.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const set = this.crossFilters.get(chart.source)?.get(col);
          if (set) {
            set.delete(v);
            if (set.size === 0)
              this.crossFilters.get(chart.source)?.delete(col);
            if (this.crossFilters.get(chart.source)?.size === 0) {
              this.crossFilters.delete(chart.source);
            }
          }
          this.redrawLinkedCharts(chart.source);
        });
        box.appendChild(chip);
      }
    }
  }

  private drawChart(figure: HTMLElement): void {
    if (!this.doc) return;
    // A chart figure is its BLOCK, not its source: several charts
    // can (and do) plot different queries over the same table -
    // resolving by source here rendered the FIRST chart's query in
    // every figure over that table. The block index, stamped
    // positionally by the renderer, is the figure's identity.
    const idx = Number(figure.dataset.blockIndex ?? "-1");
    const byIndex = this.doc.blocks[idx];
    const source = figure.dataset.chartSource;
    const block =
      byIndex !== undefined && byIndex.kind === "chart"
        ? byIndex
        : this.doc.blocks.find(
            (b) => b.kind === "chart" && b.chart.source === source,
          );
    if (!block || block.kind !== "chart") return;
    const holder = figure.querySelector<HTMLElement>(".chart-holder");
    if (!holder) return;
    try {
      const tableBlock = this.doc.blocks.find(
        (b) => b.kind === "table" && b.table.id === block.chart.source,
      );
      if (tableBlock?.kind !== "table") {
        throw new Error(`chart source table '${block.chart.source}' not found`);
      }
      if (tableBlock.table.value) {
        throw new Error(
          `@${block.chart.source} is a single value - a chart needs a dataset`,
        );
      }
      const sourceTable: Table = recalcTable(
        tableBlock.table,
        this.tablePool(),
        this.memo(),
      );
      const tableBlock2 = { table: sourceTable };
      // Cross-filtering (spec: cross-filtering.md): active selections
      // on this source become an extra query filter (ANDed with the
      // block's own). View-only - never written to the document.
      const chart = this.crossFilteredChart(block.chart);
      const result = executeQuery(sourceTable, chart);
      this.renderCrossFilterChips(figure, block.chart);
      // Nothing to plot - every row filtered out, or every value blank
      // (a model outside its data): say so, not an empty frame. A
      // gantt plots DATES, not numbers: all-blank starts are the
      // empty state, but an unreadable one (a number where a date
      // belongs) falls through to the renderer's error contract
      // (docs/specs/chart-rendering.md, "Gantt").
      const plottable = result.rows.some((r) =>
        block.chart.type === "gantt"
          ? toIso(r[1] ?? "") !== null ||
            (r[1] !== "" && r[1] !== null && r[1] !== undefined)
          : r
              .slice(1)
              .some(
                (v) => v !== "" && v !== null && Number.isFinite(Number(v)),
              ),
      );
      if (!plottable) {
        holder.textContent = "";
        const empty = document.createElement("p");
        empty.className = "chart-empty";
        empty.textContent = result.rows.length
          ? "Nothing to show: every value is blank."
          : "Nothing to show: no rows to plot (the filter leaves none, or the table is empty).";
        holder.appendChild(empty);
        return;
      }
      // The chart dresses from the theme: the series color comes
      // from the palette, and the axis titles name the query's
      // columns (with the value column's unit) - a chart that
      // explains itself.
      const theme = themeFromDoc(this.doc);
      // Charts dress in order: the second chart on a page should
      // not wear the first chart's color. Rotation is by the
      // chart's position among the document's chart blocks, so a
      // chart keeps its color through re-renders.
      const ordinal = this.doc.blocks
        .filter((b) => b.kind === "chart")
        .indexOf(block);
      // Each theme palette is hand-tuned for both renditions (the
      // dark set is lighter, never neon); the axes take the theme's
      // own ink so a chart sits in its page.
      const mode = this.mode();
      const palette = theme.palette[mode];
      const ink = theme.colors[mode];
      const seriesColor = palette[ordinal % palette.length] ?? "#3d5a98";
      const select = block.chart.query.select;
      const valueCol = select[select.length - 1] ?? "";
      const valueColumn = tableBlock2.table.columns.find(
        (c) => c.name === valueCol,
      );
      const unit = valueColumn?.unit ?? undefined;
      // A series' values read in their column's own format (money, %).
      // A series' values read in their column's own terms: its format
      // (money, %) and its unit (£ before, % and the rest after).
      const formatOf = (name: string): ((v: number) => string) => {
        const col =
          tableBlock2.table.columns.find((c) => c.name === name) ?? valueColumn;
        return (v: number): string => readoutValue(v, col?.format, col?.unit);
      };
      const style: ChartStyle = {
        seriesName: valueCol,
        color: seriesColor,
        colors: palette,
        text: ink.ink,
        textMuted: ink.muted,
        grid: ink.hairline,
        paper: ink.paper,
        accent: ink.accent,
        valueFormat: valueColumn?.format,
        // Slices keep their category's color through re-sorts.
        colorKeys: (() => {
          const ci = tableBlock2.table.columns.findIndex(
            (c) => c.name === select[0],
          );
          return ci < 0
            ? undefined
            : [...new Set(sourceTable.rows.map((r) => String(r[ci] ?? "")))];
        })(),
        xTitle: block.chart.type === "gantt" ? undefined : select[0],
        // A heatmap's left axis is its second selected column; the
        // value column names the color legend instead (seriesName).
        // A gantt's left axis is its TASK column (select[0]); the
        // time axis reads itself.
        yTitle:
          block.chart.type === "gantt"
            ? (select[0] ?? undefined)
            : block.chart.type === "heatmap"
              ? (select[1] ?? undefined)
              : valueCol === ""
                ? undefined
                : `${valueCol}${unit ? ` (${unit})` : ""}`,
      };
      if (block.chart.type === "heatmap") {
        style.seriesName =
          valueCol === ""
            ? undefined
            : `${valueCol}${unit ? ` (${unit})` : ""}`;
      }
      // Several series (spec: chart-rendering.md "Several series"):
      // more than one value column, or a split-by column, on a bar,
      // line or area chart. Pie/donut/scatter keep the first series.
      const t = block.chart.type;
      if (
        (block.chart.series !== undefined || select.length > 2) &&
        (t === "bar" || t === "line" || t === "area")
      ) {
        const data = chartSeries(sourceTable, chart);
        const multi = renderSeriesChart(data, t, block.chart.stack === true, {
          ...style,
          // Several value columns share no single name: the axis says
          // what the series are measured in, if they agree.
          yTitle:
            block.chart.series !== undefined
              ? style.yTitle
              : unit
                ? `(${unit})`
                : undefined,
        });
        holder.innerHTML =
          multi.svg +
          `<div class="chart-legend">${multi.legend
            .map(
              (l) =>
                `<span class="legend-item"><i style="background:${l.color}"></i>${escapeHtml(l.name)}</span>`,
            )
            .join("")}</div>`;
        if (multi.readout) {
          this.attachReadout(holder, multi.readout, formatOf);
        }
        return;
      }
      const rendered =
        block.chart.type === "line"
          ? renderLineChart(result, style)
          : block.chart.type === "area"
            ? renderAreaChart(result, style)
            : block.chart.type === "scatter"
              ? renderScatterChart(result, style)
              : block.chart.type === "gantt"
                ? renderGanttChart(result, style)
                : block.chart.type === "heatmap"
                  ? renderHeatmap(result, style)
                  : block.chart.type === "pie"
                    ? renderPieChart(result, false, style)
                    : block.chart.type === "donut"
                      ? renderPieChart(result, true, style)
                      : renderBarChart(result, style);
      holder.innerHTML = rendered.svg;
      if (rendered.readout)
        this.attachReadout(holder, rendered.readout, formatOf);
      // A gantt the table supports the move on is GRABBED: dragging
      // a bar reschedules the row (docs/specs/interactive-figures.md).
      if (block.chart.type === "gantt") {
        this.attachGanttDrag(holder, block, tableBlock, result);
      }
    } catch (e) {
      holder.textContent = `Chart error: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  /* --- Gantt write-back (spec: docs/specs/interactive-figures.md) --- */

  /**
   * A Gantt chart the table supports the move on is GRABBED: drag a
   * bar's body to reschedule its row, an edge to extend the
   * timeframe. The drag is a MODEL WRITE - the source row's start
   * and end date cells - committed on mouseup, snapped to whole
   * days; Esc cancels and writes nothing. The move needs the
   * source table's own rows (a grouped query's output rows map to
   * no single row) and plain `date`/`datetime` start and end
   * columns - a formula column does not accept a write. Otherwise
   * the chart renders without a grab cursor and says why on hover
   * - a quiet refusal, never an error and never a silent drop.
   */
  private attachGanttDrag(
    holder: HTMLElement,
    chartBlock: Extract<DocBlock, { kind: "chart" }>,
    tableBlock: Extract<DocBlock, { kind: "table" }>,
    result: ReturnType<typeof executeQuery>,
  ): void {
    const svg = holder.querySelector<SVGSVGElement>("svg");
    if (!svg) return;
    const select = chartBlock.chart.query.select;
    const startCi = tableBlock.table.columns.findIndex(
      (c) => c.name === select[1],
    );
    const endCi = tableBlock.table.columns.findIndex(
      (c) => c.name === select[2],
    );
    const startCol = tableBlock.table.columns[startCi];
    const endCol = tableBlock.table.columns[endCi];
    const dateType = (c: Column | undefined): boolean =>
      c?.type === "date" || c?.type === "datetime";
    const grouped = Boolean(chartBlock.chart.query.group?.length);
    const editable =
      !grouped &&
      result.rowIndexes !== undefined &&
      result.rowIndexes.length === result.rows.length &&
      dateType(startCol) &&
      dateType(endCol);
    if (!editable) {
      const why =
        grouped || result.rowIndexes === undefined
          ? "a grouped query's bars do not map back to table rows"
          : "the start and end columns must be date columns";
      for (const bar of Array.from(
        svg.querySelectorAll<HTMLElement>(".gantt-bar"),
      )) {
        const title = bar.querySelector("title");
        if (title)
          title.textContent = `${title.textContent ?? ""} (not draggable: ${why})`;
      }
      return;
    }
    svg.dataset.ganttEditable = "1";
    // The drag scale, stamped by the renderer on the svg root: day
    // numbers at the plot's left and right.
    const dMin = Number(svg.dataset.dmin ?? "0");
    const dMax = Number(svg.dataset.dmax ?? "1");
    const x0 = Number(svg.dataset.x0 ?? "0");
    const x1 = Number(svg.dataset.x1 ?? "1");
    const daysPerX = (dMax - dMin) / (x1 - x0 || 1);
    const xOf = (day: number): number =>
      x0 + ((day - dMin) / (dMax - dMin || 1)) * (x1 - x0);
    const vbW = svg.viewBox.baseVal.width || 640;
    const isoOfDay = (day: number): string => {
      const d = new Date(day * 86_400_000);
      return (
        isoOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) ?? ""
      );
    };

    interface GanttDrag {
      bar: SVGElement;
      row: number;
      mode: "move" | "start" | "end";
      startDay: number;
      endDay: number | null;
      rect: SVGRectElement | null;
      clientX0: number;
      scale: number;
      moved: boolean;
      /** The previewed day numbers (what a commit writes). */
      s: number;
      e: number | null;
    }
    let drag: GanttDrag | null = null;

    // The edges extend the duration, but nothing said so: on hover a
    // bar's edges wear a resize cursor and two handle dots (the
    // body keeps the grab cursor). The drag previews mutates the
    // bar, so the handles come off at gesture start.
    let hoverBar: SVGRectElement | null = null;
    let hoverHandles: SVGCircleElement[] = [];
    const clearHover = (): void => {
      for (const h of hoverHandles) h.remove();
      hoverHandles = [];
      if (hoverBar) hoverBar.style.cursor = "";
      hoverBar = null;
    };
    svg.addEventListener("mousemove", (ev) => {
      if (drag) return;
      const bar = (ev.target as Element | null)?.closest?.(
        ".gantt-bar",
      ) as SVGRectElement | null;
      if (!bar || !(bar instanceof SVGRectElement)) {
        clearHover();
        return;
      }
      const r = svg.getBoundingClientRect();
      const vx = ((ev.clientX - r.left) * vbW) / (r.width || 1);
      const bx = bar.x.baseVal.value;
      const bw = bar.width.baseVal.value;
      const atEdge = vx - bx <= 6 || vx - (bx + bw) >= -6;
      bar.style.cursor = atEdge ? "ew-resize" : "";
      if (!atEdge) {
        clearHover();
        return;
      }
      if (hoverBar !== bar) {
        clearHover();
        hoverBar = bar;
        const cy = bar.y.baseVal.value + bar.height.baseVal.value / 2;
        for (const x of [bx, bx + bw]) {
          const c = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "circle",
          );
          c.setAttribute("class", "gantt-handle");
          c.setAttribute("cx", x.toFixed(1));
          c.setAttribute("cy", cy.toFixed(1));
          c.setAttribute("r", "3");
          svg.appendChild(c);
          hoverHandles.push(c);
        }
      }
    });
    svg.addEventListener("mouseleave", clearHover);

    svg.addEventListener("mousedown", (ev) => {
      if (drag || ev.button !== 0) return;
      clearHover();
      // A previous drag's release may have left its not-a-selection
      // flag: a fresh gesture starts clean.
      delete holder.dataset.ganttDragged;
      const bar = (ev.target as Element | null)?.closest?.(
        ".gantt-bar",
      ) as SVGElement | null;
      if (!bar) return;
      const row = Number(bar.getAttribute("data-source-row") ?? "-1");
      if (row < 0 || !tableBlock.table.rows[row]) return;
      const startIso = toIso(tableBlock.table.rows[row]?.[startCi] ?? "");
      const endIso = toIso(tableBlock.table.rows[row]?.[endCi] ?? "");
      if (!startIso) return;
      const startDay = dayNumber(startIso) ?? 0;
      const endDay = endIso ? (dayNumber(endIso) ?? null) : null;
      const rect = bar instanceof SVGRectElement ? bar : null;
      const r = svg.getBoundingClientRect();
      const vx = ((ev.clientX - r.left) * vbW) / (r.width || 1);
      const bx = rect ? rect.x.baseVal.value : xOf(startDay) - 5;
      const bw = rect ? rect.width.baseVal.value : 10;
      // The 6px hot zones at the bar's edges extend the timeframe;
      // the body moves it. A milestone (a path) only moves.
      const mode: GanttDrag["mode"] = rect
        ? vx - bx <= 6
          ? "start"
          : vx - (bx + bw) >= -6
            ? "end"
            : "move"
        : "move";
      const d: GanttDrag = {
        bar,
        row,
        mode,
        startDay,
        endDay,
        rect,
        clientX0: ev.clientX,
        scale: vbW / (r.width || 1),
        moved: false,
        s: startDay,
        e: endDay,
      };
      drag = d;
      ev.preventDefault();
      ev.stopPropagation();

      const preview = (clientX: number): void => {
        const days = Math.round((clientX - d.clientX0) * d.scale * daysPerX);
        if (days === 0) return;
        d.moved = true;
        if (d.mode === "move") {
          d.s = d.startDay + days;
          d.e = d.endDay === null ? null : d.endDay + days;
        } else if (d.mode === "start") {
          d.s = Math.min(d.startDay + days, d.endDay ?? d.startDay);
        } else {
          d.e = Math.max((d.endDay ?? d.startDay) + days, d.s);
        }
        if (d.rect) {
          const xa = xOf(d.s);
          const xb = d.e === null ? xa + 2 : Math.max(xOf(d.e), xa + 2);
          d.rect.x.baseVal.value = xa;
          d.rect.width.baseVal.value = xb - xa;
        } else {
          d.bar.setAttribute(
            "transform",
            `translate(${(xOf(d.s) - xOf(d.startDay)).toFixed(1)} 0)`,
          );
        }
      };
      const finish = (commit: boolean): void => {
        drag = null;
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        document.removeEventListener("keydown", onKey, true);
        if (!d.moved) return; // A click, not a drag: the usual flow.
        // The released drag lands as a click on its bar - a
        // reschedule, not a cross-filter selection.
        holder.dataset.ganttDragged = "1";
        const figure = holder.closest("figure");
        if (!commit || !figure) {
          if (figure) this.drawChart(figure); // Canceled: put the bar back.
          return;
        }
        // Commit: model writes through the same path as a picker
        // commit - the source row's date cells, the table figure's
        // own cells refreshed, history, then every dependent
        // (including this chart) redraws.
        const modelRow = tableBlock.table.rows[d.row];
        if (!modelRow) return;
        const newStart = isoOfDay(d.s);
        if (!newStart) return;
        modelRow[startCi] = newStart;
        if (d.e !== null) modelRow[endCi] = isoOfDay(d.e);
        const tableFigure =
          this.shadowRoot?.querySelector<HTMLElement>(
            `figure[data-table-id="${tableBlock.table.id}"]`,
          ) ?? null;
        for (const [ci, value] of [
          [startCi, newStart],
          [endCi, d.e === null ? undefined : isoOfDay(d.e)],
        ] as const) {
          if (value === undefined) continue;
          const td = tableFigure?.querySelector<HTMLElement>(
            `td[data-row-index="${String(d.row)}"][data-col-index="${String(ci)}"]`,
          );
          const col = tableBlock.table.columns[ci];
          if (td && col) this.renderControlCell(td, col, value);
        }
        this.updateRowCalculations(tableFigure, tableBlock);
        this.emitChange("drag a Gantt bar");
        this.refreshDependents(tableBlock.table.id);
      };
      const onMove = (ev2: MouseEvent): void => {
        if (!drag) return;
        preview(ev2.clientX);
      };
      const onUp = (): void => {
        finish(true);
      };
      const onKey = (ev2: KeyboardEvent): void => {
        if (ev2.key === "Escape") {
          ev2.preventDefault();
          ev2.stopPropagation();
          finish(false);
        }
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
      document.addEventListener("keydown", onKey, true);
    });
  }

  /* --- Kanban boards (spec: docs/specs/kanban.md) --- */

  /** A board figure: its inspector bar, its lane holder, caption. */
  private renderKanban(
    block: Extract<DocBlock, { kind: "kanban" }>,
    idx: number,
  ): HTMLElement {
    const figure = document.createElement("figure");
    figure.className = "folio-kanban";
    figure.dataset.blockIndex = String(idx);
    if (block.kanban.id) figure.dataset.kanbanId = block.kanban.id;
    figure.dataset.kanbanSource = block.kanban.source;
    // Generated output: the cards never swallow typed text.
    figure.contentEditable = "false";
    figure.appendChild(this.buildKanbanInspector(figure, block));
    const holder = document.createElement("div");
    holder.className = "kanban-holder";
    figure.appendChild(holder);
    if (block.kanban.caption) {
      const cap = document.createElement("figcaption");
      cap.textContent = block.kanban.caption;
      figure.appendChild(cap);
    }
    this.drawKanban(figure);
    return figure;
  }

  /** The board's lanes, drawn from the recalculated source table - a
   * table edit redraws it like any figure over the table. */
  private drawKanban(figure: HTMLElement): void {
    if (!this.doc) return;
    const idx = Number(figure.dataset.blockIndex ?? "-1");
    const byIndex = this.doc.blocks[idx];
    const source = figure.dataset.kanbanSource;
    const block =
      byIndex !== undefined && byIndex.kind === "kanban"
        ? byIndex
        : this.doc.blocks.find(
            (b) => b.kind === "kanban" && b.kanban.source === source,
          );
    if (!block || block.kind !== "kanban") return;
    const holder = figure.querySelector<HTMLElement>(".kanban-holder");
    if (!holder) return;
    try {
      const tableBlock = this.doc.blocks.find(
        (b) => b.kind === "table" && b.table.id === block.kanban.source,
      );
      if (tableBlock?.kind !== "table") {
        throw new Error(
          `kanban source table '${block.kanban.source}' not found`,
        );
      }
      const sourceTable = recalcTable(
        tableBlock.table,
        this.tablePool(),
        this.memo(),
      );
      const lanes = kanbanLanes(sourceTable, block.kanban);
      holder.textContent = "";
      for (const lane of lanes) {
        const laneEl = document.createElement("div");
        laneEl.className = "kanban-lane";
        laneEl.dataset.lane = lane.name;
        const head = document.createElement("div");
        head.className = "kanban-lane-head";
        head.textContent = lane.name;
        const count = document.createElement("span");
        count.className = "kanban-lane-count";
        count.textContent = String(lane.cards.length);
        head.appendChild(count);
        laneEl.appendChild(head);
        const cardsEl = document.createElement("div");
        cardsEl.className = "kanban-cards";
        for (const card of lane.cards) {
          const cardEl = document.createElement("div");
          cardEl.className = "kanban-card";
          cardEl.dataset.row = String(card.row);
          const title = document.createElement("div");
          title.className = "kanban-card-title";
          title.textContent = card.title;
          cardEl.appendChild(title);
          const detail = card.detail.filter((d) => d !== "");
          if (detail.length) {
            const d = document.createElement("div");
            d.className = "kanban-card-detail";
            d.textContent = detail.join(" · ");
            cardEl.appendChild(d);
          }
          cardsEl.appendChild(cardEl);
        }
        laneEl.appendChild(cardsEl);
        holder.appendChild(laneEl);
      }
      if (!lanes.length) {
        const empty = document.createElement("p");
        empty.className = "chart-empty";
        empty.textContent =
          "Nothing to show: no cards in any lane (the lane column is empty).";
        holder.appendChild(empty);
      }
      this.attachKanbanDrag(holder, block, tableBlock);
    } catch (e) {
      holder.textContent = `Kanban error: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  /**
   * A board the table supports the move on is GRABBED: dragging a
   * card to another lane writes its LANE CELL (a single-`select`
   * column accepts the option), and with an order column a drag
   * within a lane reorders. Committed on mouseup through the same
   * path as a picker commit; Esc cancels and writes nothing. A
   * multi-select or non-select lane column refuses the move
   * quietly - no grab cursor, the reason on hover, never a silent
   * drop (docs/specs/interactive-figures.md).
   */
  private attachKanbanDrag(
    holder: HTMLElement,
    block: Extract<DocBlock, { kind: "kanban" }>,
    tableBlock: Extract<DocBlock, { kind: "table" }>,
  ): void {
    const laneCi = tableBlock.table.columns.findIndex(
      (c) => c.name === block.kanban.lane,
    );
    const laneCol = tableBlock.table.columns[laneCi];
    const editable =
      laneCol?.type === "select" && laneCol.multi !== true && laneCi >= 0;
    if (!editable) {
      for (const card of Array.from(
        holder.querySelectorAll<HTMLElement>(".kanban-card"),
      )) {
        card.title =
          "not draggable: the lane column must be a single-select column";
      }
      return;
    }
    holder.dataset.kanbanEditable = "1";
    const laneOf = (el: HTMLElement | null): HTMLElement | null =>
      el?.closest?.(".kanban-lane") ?? null;

    interface KbDrag {
      card: HTMLElement;
      from: HTMLElement;
      row: number;
      moved: boolean;
      over: HTMLElement | null;
    }
    let drag: KbDrag | null = null;

    const laneUnder = (x: number, y: number): HTMLElement | null => {
      for (const lane of Array.from(
        holder.querySelectorAll<HTMLElement>(".kanban-lane"),
      )) {
        const r = lane.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
          return lane;
        }
      }
      return null;
    };

    holder.addEventListener("mousedown", (ev) => {
      if (drag || ev.button !== 0) return;
      const card = (ev.target as Element | null)?.closest?.(
        ".kanban-card",
      ) as HTMLElement | null;
      if (!card) return;
      const from = laneOf(card);
      if (!from) return;
      drag = {
        card,
        from,
        row: Number(card.dataset.row ?? "-1"),
        moved: false,
        over: null,
      };
      ev.preventDefault();
      ev.stopPropagation();
      const onMove = (ev2: MouseEvent): void => {
        if (!drag) return;
        if (
          !drag.moved &&
          Math.abs(ev2.clientX - ev.clientX) < 3 &&
          Math.abs(ev2.clientY - ev.clientY) < 3
        )
          return;
        drag.moved = true;
        drag.card.classList.add("kb-dragging");
        const over = laneUnder(ev2.clientX, ev2.clientY);
        if (over !== drag.over) {
          drag.over?.classList.remove("kb-over");
          over?.classList.add("kb-over");
          drag.over = over;
        }
      };
      const commit = (doCommit: boolean): void => {
        const d = drag;
        if (!d) return;
        drag = null;
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        document.removeEventListener("keydown", onKey, true);
        d.card.classList.remove("kb-dragging");
        d.over?.classList.remove("kb-over");
        if (!d.moved || !doCommit) return;
        const to = d.over;
        if (!to || to === d.from) return;
        const laneName = to.dataset.lane ?? "";
        if (!laneName) return;
        const td = this.shadowRoot?.querySelector<HTMLElement>(
          `figure[data-table-id="${tableBlock.table.id}"] td[data-row-index="${String(d.row)}"][data-col-index="${String(laneCi)}"]`,
        );
        if (td) {
          this.commitCellValue(td, tableBlock, laneName);
        } else {
          const row = tableBlock.table.rows[d.row];
          if (row) {
            row[laneCi] = laneName;
            this.updateRowCalculations(null, tableBlock);
            this.emitChange("move a kanban card");
            this.refreshDependents(tableBlock.table.id);
          }
        }
      };
      const onUp = (): void => {
        commit(true);
      };
      const onKey = (ev2: KeyboardEvent): void => {
        if (ev2.key === "Escape") {
          ev2.preventDefault();
          ev2.stopPropagation();
          commit(false);
        }
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
      document.addEventListener("keydown", onKey, true);
    });
  }

  /**
   * The kanban inspector (spec: docs/specs/figure-inspectors.md):
   * source table, lane, card, order and detail columns, and the
   * caption - the whole directive editable in the document view.
   */
  private buildKanbanInspector(
    figure: HTMLElement,
    block: Extract<DocBlock, { kind: "kanban" }>,
  ): HTMLElement {
    const bar = this.figureBar();
    // The bar is one of the sub-bar's morph modes
    // (docs/design/sub-bar-figure-context.md): with a host slot it
    // moves there on reveal - the panel holds its controls.
    bar.dataset.inspectorMode = "morph";
    const srcSel = document.createElement("select");
    srcSel.className = "insp-source";
    srcSel.title = "Source table";
    for (const b of this.doc?.blocks ?? []) {
      if (b.kind !== "table" || b.table.simple) continue;
      const o = document.createElement("option");
      o.value = b.table.id;
      o.textContent = `@${b.table.id}`;
      srcSel.appendChild(o);
    }
    srcSel.addEventListener("change", () => {
      show();
      patch();
    });
    // The column selects fill on show (and on a source change).
    const laneSel = document.createElement("select");
    laneSel.title = "Lane column (a select column)";
    const cardSel = document.createElement("select");
    cardSel.title = "Card title column";
    const orderSel = document.createElement("select");
    orderSel.title = "Order column (a number column), or none";
    const detailInp = document.createElement("input");
    detailInp.type = "text";
    detailInp.placeholder = "detail: col, col";
    const capInp = document.createElement("input");
    capInp.type = "text";
    capInp.className = "insp-caption";
    capInp.placeholder = "caption";
    const rebuild = (sel: HTMLSelectElement, kinds: string[]): void => {
      sel.textContent = "";
      const none = document.createElement("option");
      none.value = "";
      none.textContent = "(none)";
      sel.appendChild(none);
      const table = this.doc?.blocks.find(
        (b) => b.kind === "table" && b.table.id === srcSel.value,
      );
      if (table?.kind !== "table") return;
      for (const c of table.table.columns) {
        if (!kinds.includes(c.type)) continue;
        const o = document.createElement("option");
        o.value = c.name;
        o.textContent = c.name;
        sel.appendChild(o);
      }
    };
    const patch = (): void => {
      const kanban = block.kanban;
      kanban.source = srcSel.value;
      kanban.lane = laneSel.value;
      kanban.card = cardSel.value;
      if (orderSel.value === "") delete kanban.order;
      else kanban.order = orderSel.value;
      const detail = detailInp.value
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s !== "");
      if (detail.length) kanban.detail = detail;
      else delete kanban.detail;
      if (capInp.value.trim() === "") delete kanban.caption;
      else kanban.caption = capInp.value.trim();
      figure.dataset.kanbanSource = kanban.source;
      const cap = figure.querySelector("figcaption");
      if (cap) cap.textContent = kanban.caption ?? "";
      this.drawKanban(figure);
      this.emitChange();
    };
    for (const sel of [laneSel, cardSel, orderSel]) {
      sel.addEventListener("change", patch);
    }
    detailInp.addEventListener("change", patch);
    capInp.addEventListener("change", patch);
    const enterPatches: HTMLElement[] = [detailInp, capInp];
    for (const inp of enterPatches) {
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          patch();
        }
      });
    }
    const show = (): void => {
      srcSel.value = block.kanban.source;
      rebuild(laneSel, ["select"]);
      rebuild(cardSel, ["text", "number", "date", "formula"]);
      rebuild(orderSel, ["number"]);
      laneSel.value = block.kanban.lane;
      cardSel.value = block.kanban.card;
      orderSel.value = block.kanban.order ?? "";
      detailInp.value = (block.kanban.detail ?? []).join(", ");
      capInp.value = block.kanban.caption ?? "";
      bar.hidden = false;
    };
    figure.addEventListener("mousedown", () => show());
    bar.classList.add("labelled-bar");
    bar.append(
      labelled("Data", srcSel),
      labelled("Lane", laneSel),
      labelled("Card", cardSel),
      labelled("Order", orderSel),
      labelled("Detail", detailInp),
      labelled("Caption", capInp),
    );
    return bar;
  }

  /* --- The SVG drawing editor (spec: docs/specs/svg-editor.md) --- */

  /** The figure whose drawing is open in the editor (one at a time). */
  private svgEdit: HTMLElement | null = null;
  /** The editor's one selection inside that figure. */
  private svgSelEl: SVGElement | null = null;
  /** Removes the click-outside listener when the session ends. */
  private svgOutside: (() => void) | null = null;
  /** A drag or frame-resize is in flight: Esc cancels it before it
   * leaves the drawing (spec: svg-editor.md). */
  private svgDragging = false;

  /** A shape's geometry attributes, by kind (the drag's undo set). */
  private static readonly SVG_GEO: Record<string, string[]> = {
    rect: ["x", "y", "width", "height"],
    circle: ["cx", "cy", "r"],
    ellipse: ["cx", "cy", "rx", "ry"],
    line: ["x1", "y1", "x2", "y2"],
    text: ["x", "y"],
  };

  /**
   * The drawing's tools, presented in its bar the way every other
   * figure's tools are (docs/specs/figure-inspectors.md): a click
   * inside the drawing reveals the bar and arms the in-place editor -
   * there is no Edit mode to enter and leave, no second gesture
   * between the user and the shapes. Esc or a click outside the
   * drawing ends it (the one contract every inspector follows).
   */
  private buildSvgEditControls(figure: HTMLElement): HTMLElement[] {
    // The drawing app's door (spec: docs/specs/svg-app.md): the same
    // full-screen surface the dataset browser gives a table.
    const full = document.createElement("button");
    full.type = "button";
    full.className = "svg-app-btn";
    full.title =
      "Open the drawing full-screen - the drawing app (pan, zoom, tools, colors)";
    full.setAttribute("aria-label", "Open the drawing full-screen");
    full.appendChild(
      iconSvg(
        '<path d="M2 6.5V2h4.5M9.5 2H14v4.5M14 9.5V14H9.5M6.5 14H2V9.5" stroke-linecap="round"/><rect x="6.5" y="6.5" width="3" height="3" stroke-linejoin="round"/>',
      ),
    );
    full.addEventListener("click", () => {
      this.openSvgApp(Number(figure.dataset.blockIndex ?? "-1"));
    });
    // A press inside the drawing reveals the bar (the reveal every
    // figure has) AND arms the editor: the tools below are the
    // drawing's own, so there is no mode to enter first.
    figure.addEventListener("mousedown", (ev) => {
      if (ev.button !== 0) return;
      if (this.svgEdit !== figure) this.enterSvgEdit(figure);
      // Whatever the press landed on, the next key is the drawing's -
      // unless a text edit took the caret in the meantime (double-click
      // on a text shape opens one, and stealing focus would close it).
      setTimeout(() => {
        if (this.svgEdit !== figure || !figure.isConnected) return;
        const active = this.shadowRoot?.activeElement ?? document.activeElement;
        if (active instanceof Element && active.closest("input, textarea")) {
          return;
        }
        figure.focus({ preventScroll: true });
      }, 0);
    });
    const tools = document.createElement("span");
    tools.className = "svg-edit-controls";
    // Shape buttons speak the icon language of every drawing editor
    // (the bar's icons are aria-hidden SVG, like the toolbar's).
    const SHAPE_ICON: Record<string, string> = {
      rect: '<rect x="2.5" y="4.5" width="11" height="7"/>',
      circle: '<circle cx="8" cy="8" r="5.5"/>',
      line: '<path d="M3 13 L13 3"/>',
      text: '<path d="M3 4.5h10M8 4.5V13"/>',
    };
    for (const kind of ["rect", "circle", "line", "text"] as const) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "insp-select svg-tool";
      b.setAttribute(
        "aria-label",
        `Add a ${kind} at the middle of the drawing`,
      );
      b.title = `Add a ${kind} at the middle of the drawing`;
      b.appendChild(iconSvg(SHAPE_ICON[kind] ?? ""));
      b.dataset.shape = kind;
      b.addEventListener("click", () => {
        this.svgAddShape(figure, kind);
      });
      tools.appendChild(b);
    }
    for (const [name, attr] of [
      ["Fill", "fill"],
      ["Stroke", "stroke"],
    ] as const) {
      const lab = document.createElement("span");
      lab.className = "svg-edit-label";
      lab.textContent = `${name}:`;
      tools.appendChild(lab);
      for (const [token, value, chrome] of [
        ["accent", "var(--folio-accent)", "--active-bg"],
        ["ink", "var(--folio-ink)", "--text"],
        ["muted", "var(--folio-ink-muted)", "--text-muted"],
        ["paper", "var(--folio-paper)", "--card"],
        ["none", null, null],
      ] as const) {
        const s = document.createElement("button");
        s.type = "button";
        s.className = `svg-swatch ${value === null ? "none" : ""}`.trim();
        s.title = `${name}: ${token} (a theme colour, never a literal)`;
        // The morphed bar lives in the host's sub-bar, where the
        // theme's own variables are not in scope: the swatch asks for
        // both names, so it wears a colour in either home instead of
        // rendering as an empty box (the PR #138 class of trap).
        if (value !== null)
          s.style.background = `var(${value.slice(4, -1)}, var(${chrome}))`;
        s.dataset.paint = attr;
        s.dataset.token = token;
        s.addEventListener("click", () => {
          this.svgStyle(figure, attr, value);
        });
        tools.appendChild(s);
      }
    }
    const fit = document.createElement("button");
    fit.type = "button";
    fit.className = "insp-select svg-tool";
    fit.setAttribute("aria-label", "Fit canvas");
    fit.title =
      "Fit canvas - grow the paper so every shape shows, with breathing room";
    // The paper (dashed) with a shape inside it: distinct from the
    // full-screen button's corner arrows.
    fit.appendChild(
      iconSvg(
        '<rect x="2" y="2" width="12" height="12" rx="1" stroke-dasharray="2 2"/><rect x="5.5" y="5.5" width="5" height="5" rx="1"/>',
      ),
    );
    fit.dataset.fit = "1";
    fit.addEventListener("click", () => {
      this.svgFitCanvas(figure);
    });
    tools.appendChild(fit);
    tools.append(
      ...this.svgTransformButtons({
        els: () => (this.svgSelEl ? [this.svgSelEl] : []),
        commit: (label) => this.svgCommit(figure, label),
      }),
    );
    // The picture's events are reached through the figure (the bar
    // is built before the picture exists), and only while editing.
    figure.addEventListener("mousedown", (ev) => {
      if (this.svgEdit !== figure || ev.button !== 0) return;
      if (!(ev.target instanceof SVGElement)) return;
      // The PICTURE's svg, not the bar's icons (figure-wide "svg"
      // would match a toolbar icon first in DOM order).
      const svg = figure.querySelector<SVGSVGElement>(".code-view svg");
      if (!svg || !svg.contains(ev.target)) return;
      this.svgEditDown(figure, svg, ev);
    });
    figure.addEventListener("dblclick", (ev) => {
      if (this.svgEdit !== figure) return;
      if (!(ev.target instanceof SVGElement)) return;
      if (ev.target.localName !== "text") return;
      ev.preventDefault();
      this.svgEditText(figure, ev.target);
    });
    // The keys the drawing handles are also answered here, for a press
    // that never leaves the shadow tree (a synthetic event; a real key
    // is composed and the document listener above has it first, and
    // stops it there - one handler, never two).
    figure.addEventListener("keydown", (ev) => {
      if (this.svgEdit !== figure) return;
      this.svgEditKey(figure, ev);
    });
    return [full, tools];
  }

  /**
   * Rotate and flip buttons, shared by the figure's bar (the shape the
   * in-place editor has selected) and the app's transform panel (the
   * app's selection). Both write the same `transform` attribute, so a
   * drawing made either way carries the same markup, and each click is
   * one undo step.
   */
  private svgTransformButtons(target: {
    els: () => SVGElement[];
    commit: (label: string) => void;
  }): HTMLElement[] {
    const OPS: Array<[string, string, string, (b: Box) => void]> = [
      [
        "rotate-left",
        "Rotate 90 degrees anticlockwise",
        '<path d="M3 8a5 5 0 1 1 1.8 3.9" stroke-linecap="round"/><path d="M3 3.5V8h4.5" stroke-linecap="round" stroke-linejoin="round"/>',
        (b) => rotateEls(target.els(), -90, b),
      ],
      [
        "rotate-right",
        "Rotate 90 degrees clockwise",
        '<path d="M13 8a5 5 0 1 0-1.8 3.9" stroke-linecap="round"/><path d="M13 3.5V8H8.5" stroke-linecap="round" stroke-linejoin="round"/>',
        (b) => rotateEls(target.els(), 90, b),
      ],
      [
        "flip-x",
        "Flip horizontally",
        '<path d="M8 1.5v13" stroke-dasharray="2 2"/><path d="M5.5 4L2 8l3.5 4z"/><path d="M10.5 4L14 8l-3.5 4z" fill="none"/>',
        (b) => flipEls(target.els(), "x", b),
      ],
      [
        "flip-y",
        "Flip vertically",
        '<path d="M1.5 8h13" stroke-dasharray="2 2"/><path d="M4 5.5L8 2l4 3.5z"/><path d="M4 10.5L8 14l4-3.5z" fill="none"/>',
        (b) => flipEls(target.els(), "y", b),
      ],
    ];
    return OPS.map(([name, tip, icon, op]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "insp-select svg-tool";
      b.dataset.svgTransform = name;
      b.title = tip;
      b.setAttribute("aria-label", tip);
      b.appendChild(iconSvg(icon));
      b.addEventListener("click", () => {
        const els = target.els();
        const box = this.svgBoxOf(els);
        if (!box) return;
        op(box);
        target.commit(tip.toLowerCase());
      });
      return b;
    });
  }

  /** The union of a selection's boxes (the pivot a transform turns
   * about), or null when nothing in it is drawable. */
  private svgBoxOf(els: SVGElement[]): Box | null {
    let box: Box | null = null;
    for (const el of els) {
      const b = appBoxEl(el);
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

  /**
   * Arm the in-place editor on the drawing about to be acted on: the
   * bar's tools are the drawing's tools, so a tool click on a bar that
   * is up but not yet armed (the palette opened it) arms it first -
   * never a silent no-op.
   */
  private svgArm(figure: HTMLElement): SVGSVGElement | null {
    if (this.svgEdit !== figure) {
      const why = this.enterSvgEdit(figure);
      if (why) return null;
    }
    return figure.querySelector<SVGSVGElement>(".code-view svg");
  }

  /**
   * The drawing a palette command means: the SVG figure at the caret,
   * the one last clicked, or the one the bar has armed. The armed one
   * matters: a press inside a drawing puts focus on the figure, where
   * there is no caret to find.
   */
  private svgFigureInFocus(): HTMLElement | null {
    const at = this.caretPoint()?.node ?? null;
    const el = at instanceof Element ? at : (at?.parentElement ?? null);
    return (
      el?.closest<HTMLElement>("figure.folio-drawn.folio-svg") ??
      (this.lastBlock?.matches("figure.folio-drawn.folio-svg")
        ? this.lastBlock
        : null) ??
      (this.svgEdit?.matches("figure.folio-drawn.folio-svg")
        ? this.svgEdit
        : null)
    );
  }

  /**
   * The palette's "Edit the selected drawing": the drawn SVG at the
   * caret (or the drawing last clicked) opens in the editor.
   */
  editSvgDrawing(): string | null {
    const figure = this.svgFigureInFocus();
    if (!figure?.isConnected) {
      return "Click an SVG drawing first (or insert one: search 'svg')";
    }
    const bar = this.barOf(figure);
    if (bar) bar.hidden = false;
    return this.svgEdit === figure ? null : this.enterSvgEdit(figure);
  }

  /** Enter the editor: the picture becomes the canvas. */
  private enterSvgEdit(figure: HTMLElement): string | null {
    const svg = figure.querySelector<SVGSVGElement>(".code-view svg");
    if (!svg) {
      return "The drawing did not render - fix its markup first";
    }
    if (this.svgEdit && this.svgEdit !== figure) this.exitSvgEdit();
    this.svgEdit = figure;
    this.svgSelEl = null;
    figure.classList.add("svg-editing");
    // The bar rides along (morphed into the sub-bar, the editing
    // state shows through the bar's own class there).
    const bar = this.barOf(figure);
    bar?.classList.add("svg-editing");
    if (bar) bar.hidden = false;
    // Grabbed shapes say so on hover; everything else says why it is
    // not (the contract's quiet refusal - never an error).
    for (const el of Array.from(svg.children)) {
      if (!(el instanceof SVGElement)) continue;
      if (el.hasAttribute("data-svg-edit")) continue;
      if (SVG_EDITABLE.has(el.localName)) {
        el.setAttribute("data-svg-editable", "1");
        this.svgHoverTitle(
          el,
          el.localName === "text"
            ? "drag to move; double-click to edit the text"
            : "drag to move; a corner resizes it",
        );
      } else if (el.localName !== "defs") {
        this.svgHoverTitle(el, "not editable in the drawing editor");
      }
    }
    // The keyboard acts on the figure, not on text elsewhere. The
    // focus is deferred by a turn: the editor is armed from the press
    // that revealed it, and the browser's own mousedown focus move
    // (onto whatever was clicked inside the drawing) lands after this
    // handler - a synchronous focus here was overwritten, and Esc then
    // reached the page body instead of the drawing.
    figure.tabIndex = -1;
    setTimeout(() => {
      if (this.svgEdit === figure && figure.isConnected) {
        figure.focus({ preventScroll: true });
      }
    }, 0);
    const onDoc = (ev: PointerEvent): void => {
      if (!figure.isConnected) {
        this.exitSvgEdit();
        return;
      }
      // The morphed bar in the slot is part of the figure (the
      // hit-area rule) - a click on its tools must not end the session.
      if (!this.pressInside(figure, ev.composedPath() as EventTarget[])) {
        this.exitSvgEdit();
      }
    };
    document.addEventListener("pointerdown", onDoc);
    // The keys are the drawing's while it is armed - arrows nudge,
    // Delete removes, Esc leaves - wherever the last press landed
    // (a tool button, the morphed bar in the host's slot, the page
    // body). Text fields keep their own keys: typing still wins.
    const onKey = (ev: KeyboardEvent): void => {
      if (this.svgEdit !== figure) return;
      // A TEXT FIELD's keys are its own (the in-place text edit). The
      // check is on the focused field, not on composedPath's target:
      // a key in the shadow tree is retargeted to the host, and the
      // article around the drawing IS contenteditable - matching that
      // would swallow every key.
      const active = this.shadowRoot?.activeElement ?? document.activeElement;
      if (active instanceof Element && active.closest("input, textarea")) {
        return;
      }
      this.svgEditKey(figure, ev);
    };
    document.addEventListener("keydown", onKey, true);
    this.svgOutside?.();
    this.svgOutside = (): void => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey, true);
    };
    // The canvas frame shows from the first moment (nothing is
    // selected yet, and the frame is not a selection).
    this.svgDrawSel(figure);
    return null;
  }

  /** Leave the editor: the picture redraws clean, as the source says. */
  private exitSvgEdit(): void {
    const figure = this.svgEdit;
    this.svgOutside?.();
    this.svgOutside = null;
    this.svgEdit = null;
    this.svgSelEl = null;
    if (!figure) return;
    figure.classList.remove("svg-editing");
    this.barOf(figure)?.classList.remove("svg-editing");
    this.svgStrip(figure);
    void this.drawSvg(figure);
  }

  /**
   * The paper grows rather than swallowing a shape: when the selection
   * (or a frame around it) reaches past the viewBox, the viewBox
   * expands to hold it, grid-snapped and keeping the drawing's `width`
   * scale - so a shape dragged at the edge is never lost off the page
   * (spec: svg-app.md, "The paper grows"). Returns whether it grew, so
   * a gesture can say so in the status line.
   */
  private svgGrowPaper(svg: SVGSVGElement, els: SVGElement[]): boolean {
    const box = this.svgBoxOf(els);
    if (!box) return false;
    const vb = viewBoxOf(svg);
    const wAttr = svg.getAttribute("width");
    const scale = wAttr !== null && vb.w > 0 ? Number(wAttr) / vb.w : null;
    const grown = growViewBox(vb, box, SVG_GRID);
    if (!grown) return false;
    svg.setAttribute(
      "viewBox",
      `${num(grown.x)} ${num(grown.y)} ${num(grown.w)} ${num(grown.h)}`,
    );
    if (scale !== null && Number.isFinite(scale)) {
      svg.setAttribute("width", num(grown.w * scale));
    }
    return true;
  }

  /** Take the editor's own nodes and marks off a picture (or its clone). */
  private svgStrip(target: HTMLElement | SVGElement): void {
    for (const n of Array.from(target.querySelectorAll("[data-svg-edit]"))) {
      n.remove();
    }
    for (const n of Array.from(
      target.querySelectorAll("[data-svg-editable]"),
    )) {
      n.removeAttribute("data-svg-editable");
    }
  }

  /** A hover title the editor adds (stripped before any commit). */
  private svgHoverTitle(el: SVGElement, text: string): void {
    if (
      Array.from(el.children).some(
        (c) => c.localName === "title" && !c.hasAttribute("data-svg-edit"),
      )
    ) {
      return; // The drawing brought its own title: keep it.
    }
    const t = document.createElementNS("http://www.w3.org/2000/svg", "title");
    t.setAttribute("data-svg-edit", "1");
    t.textContent = text;
    el.prepend(t);
  }

  /** The topmost editable shape at the point, or null. */
  private svgHit(
    svg: SVGSVGElement,
    cx: number,
    cy: number,
  ): SVGElement | null {
    let hit: SVGElement | null = null;
    for (const el of Array.from(svg.children)) {
      if (!(el instanceof SVGElement)) continue;
      if (!SVG_EDITABLE.has(el.localName)) continue;
      if (el.hasAttribute("data-svg-edit")) continue;
      const r = el.getBoundingClientRect();
      if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
        hit = el; // Later elements paint on top.
      }
    }
    return hit;
  }

  /** A screen point in the picture's viewBox units. */
  private svgPt(
    svg: SVGSVGElement,
    cx: number,
    cy: number,
  ): { x: number; y: number } {
    // The CTM is the truth: preserveAspectRatio letterboxes a
    // picture whose element box is not the viewBox's own aspect.
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const p = new DOMPoint(cx, cy).matrixTransform(ctm.inverse());
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
        return { x: p.x, y: p.y };
      }
    }
    const r = svg.getBoundingClientRect();
    const b = viewBoxOf(svg);
    return {
      x: b.x + ((cx - r.left) / (r.width || 1)) * b.w,
      y: b.y + ((cy - r.top) / (r.height || 1)) * b.h,
    };
  }

  /**
   * The editor's keyboard: arrows nudge (Shift by a grid step,
   * un-snapped - the keyboard is for fine placement), Delete or
   * Backspace removes the selection, Esc leaves the editor.
   */
  private svgEditKey(figure: HTMLElement, ev: KeyboardEvent): void {
    const el = this.svgSelEl;
    if (ev.key === "Escape") {
      // A drag in flight cancels first (its own listener runs after
      // this one); the next Esc leaves the drawing.
      if (this.svgDragging) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.exitSvgEdit();
      return;
    }
    if (ev.key === "Delete" || ev.key === "Backspace") {
      // The editor owns these keys: with no selection they are a
      // quiet no-op, never the document's block deletion.
      ev.preventDefault();
      ev.stopPropagation();
      if (!el) return;
      el.remove();
      this.svgSelEl = null;
      this.svgDrawSel(figure);
      this.svgCommit(figure, "remove an SVG shape");
      return;
    }
    if (!el) return;
    const step = ev.shiftKey ? 8 : 1;
    const d: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = d[ev.key];
    if (!move) return;
    ev.preventDefault();
    ev.stopPropagation();
    moveShape(el, move[0], move[1]);
    const svg = figure.querySelector<SVGSVGElement>(".code-view svg");
    if (svg) this.svgGrowPaper(svg, [el]);
    this.svgDrawSel(figure);
    this.svgCommit(figure, "nudge an SVG shape");
  }

  /**
   * Pointer down on the picture: select the shape under it and drag
   * it (a handle's own pointerdown resizes instead). Drags preview
   * freely, commit snapped on pointerup, and Esc cancels - writing
   * nothing (the interactive-figures contract).
   */
  private svgEditDown(
    figure: HTMLElement,
    svg: SVGSVGElement,
    ev: MouseEvent,
  ): void {
    const handleEl =
      (ev.target as Element | null)?.closest?.("[data-svg-handle]") ?? null;
    // A handle drags the SELECTION (it only exists for one); the
    // canvas drags whatever shape is topmost under the pointer.
    const hit = handleEl
      ? this.svgSelEl
      : this.svgHit(svg, ev.clientX, ev.clientY);
    this.svgSelEl = hit;
    this.svgDrawSel(figure);
    if (!hit) return;
    const geo = FolioDoc.SVG_GEO[hit.localName] ?? [];
    const snapshot = geo.map(
      (n) => [n, hit.getAttribute(n)] as [string, string | null],
    );
    const restore = (): void => {
      for (const [n, v] of snapshot) {
        if (v === null) hit.removeAttribute(n);
        else hit.setAttribute(n, v);
      }
    };
    const start = this.svgPt(svg, ev.clientX, ev.clientY);
    ev.preventDefault();
    ev.stopPropagation();
    this.svgDragging = true;

    interface SvgDrag {
      moved: boolean;
      dx: number;
      dy: number;
      box: { x: number; y: number; w: number; h: number } | null;
    }
    const drag: SvgDrag = { moved: false, dx: 0, dy: 0, box: null };
    const preview = (cx: number, cy: number): void => {
      const p = this.svgPt(svg, cx, cy);
      if (resize) {
        // The anchor is the opposite corner; the box follows the
        // pointer, snapped, never degenerate past one grid step.
        const ax = resize.ax;
        const ay = resize.ay;
        const px = snap(p.x);
        const py = snap(p.y);
        restore();
        drag.box = {
          x: Math.min(ax, px),
          y: Math.min(ay, py),
          w: Math.max(Math.abs(ax - px), SVG_GRID),
          h: Math.max(Math.abs(ay - py), SVG_GRID),
        };
        drag.moved = true;
        resizeShape(hit, drag.box);
      } else {
        const dx = snap(p.x - start.x);
        const dy = snap(p.y - start.y);
        restore();
        drag.moved = drag.moved || dx !== 0 || dy !== 0;
        drag.dx = dx;
        drag.dy = dy;
        moveShape(hit, dx, dy);
      }
      // The paper grows to keep what is being moved on it.
      this.svgGrowPaper(svg, [hit]);
      this.svgDrawSel(figure);
    };
    // A handle in the picture resizes from its opposite corner; for
    // a line it is the other endpoint.
    const resize = handleEl
      ? {
          ax: Number(handleEl.getAttribute("data-ax") ?? "0"),
          ay: Number(handleEl.getAttribute("data-ay") ?? "0"),
        }
      : null;
    const finish = (commit: boolean): void => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("keydown", onKey, true);
      this.svgDragging = false;
      if (!drag.moved) {
        restore(); // A click, not a drag: selection only.
        this.svgDrawSel(figure);
        return;
      }
      if (!commit) {
        restore();
        this.svgDrawSel(figure);
        return;
      }
      this.svgCommit(
        figure,
        resize ? "resize an SVG shape" : "drag an SVG shape",
      );
    };
    const onMove = (ev2: MouseEvent): void => {
      if (!this.svgEdit) return;
      preview(ev2.clientX, ev2.clientY);
    };
    const onUp = (): void => {
      finish(true);
    };
    const onKey = (ev2: KeyboardEvent): void => {
      if (ev2.key === "Escape") {
        ev2.preventDefault();
        ev2.stopPropagation();
        finish(false);
      }
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.addEventListener("keydown", onKey, true);
  }

  /**
   * The selection's outline and handles, drawn by the host on top of
   * the picture (data-svg-edit, stripped before every commit - the
   * static render and the golden tests never see them).
   */
  private svgDrawSel(figure: HTMLElement): void {
    const svg = figure.querySelector<SVGSVGElement>(".code-view svg");
    if (!svg) return;
    // Only the drawn overlay goes (its own nodes, marked data-svg-ui);
    // the hover TITLES are data-svg-edit but survive a redraw.
    for (const n of Array.from(svg.querySelectorAll("[data-svg-ui]"))) {
      n.remove();
    }
    const ns = "http://www.w3.org/2000/svg";
    // The CANVAS frame first: the viewBox's own boundary, drawn by
    // the host so the drawing's edge is never mistaken for a shape
    // (a near-canvas shape would otherwise read as the viewBox).
    const vb = viewBoxOf(svg);
    const frame = document.createElementNS(ns, "rect");
    frame.setAttribute("data-svg-edit", "1");
    frame.setAttribute("data-svg-ui", "1");
    frame.setAttribute("class", "svg-vb-frame");
    frame.setAttribute("x", num(vb.x));
    frame.setAttribute("y", num(vb.y));
    frame.setAttribute("width", num(vb.w));
    frame.setAttribute("height", num(vb.h));
    svg.appendChild(frame);
    // The frame's corners AND sides are the CANVAS's handles, obvious
    // ones: squares that stay the same size on screen whatever the
    // drawing's scale (a corner drags both axes, a side one). A
    // corner's anchor is the opposite corner; a side's, the opposite
    // side.
    const ctm = svg.getScreenCTM();
    const unit = ctm && ctm.a !== 0 ? 1 / Math.abs(ctm.a) : 1;
    const mid = { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 };
    const hw = 6 * unit; // corner squares: 12 screen px wide
    const hs = 5 * unit; // side squares: 10 screen px wide
    for (const [hx, hy, half, cursor, axis] of [
      [vb.x, vb.y, hw, "nwse-resize", "xy"],
      [vb.x + vb.w, vb.y, hw, "nesw-resize", "xy"],
      [vb.x, vb.y + vb.h, hw, "nesw-resize", "xy"],
      [vb.x + vb.w, vb.y + vb.h, hw, "nwse-resize", "xy"],
      [mid.x, vb.y, hs, "ns-resize", "y"],
      [vb.x + vb.w, mid.y, hs, "ew-resize", "x"],
      [mid.x, vb.y + vb.h, hs, "ns-resize", "y"],
      [vb.x, mid.y, hs, "ew-resize", "x"],
    ] as Array<[number, number, number, string, "x" | "y" | "xy"]>) {
      const c = document.createElementNS(ns, "rect");
      c.setAttribute("data-svg-edit", "1");
      c.setAttribute("data-svg-ui", "1");
      c.setAttribute("data-svg-frame", "1");
      c.setAttribute("class", "svg-frame-handle");
      c.setAttribute("x", num(hx - half));
      c.setAttribute("y", num(hy - half));
      c.setAttribute("width", num(half * 2));
      c.setAttribute("height", num(half * 2));
      c.style.cursor = cursor;
      c.addEventListener("mousedown", (ev) => {
        if (this.svgEdit !== figure || ev.button !== 0) return;
        this.svgCanvasDrag(
          figure,
          svg,
          ev,
          vb.x + vb.w - hx,
          vb.y + vb.h - hy,
          axis,
        );
      });
      svg.appendChild(c);
    }
    const el = this.svgSelEl;
    if (!el || !el.isConnected || !svg.contains(el)) return;
    const b = shapeBox(el);
    if (!b) return;
    const pad = 3;
    const outline = document.createElementNS(ns, "rect");
    outline.setAttribute("data-svg-edit", "1");
    outline.setAttribute("data-svg-ui", "1");
    outline.setAttribute("class", "svg-sel-box");
    const box =
      el.localName === "text"
        ? { x: b.x - pad, y: b.y - 16 - pad, w: 60 + pad * 2, h: 16 + pad * 2 }
        : { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
    outline.setAttribute("x", num(box.x));
    outline.setAttribute("y", num(box.y));
    outline.setAttribute("width", num(Math.max(box.w, 4)));
    outline.setAttribute("height", num(Math.max(box.h, 4)));
    svg.appendChild(outline);
    const pts: Array<{ hx: number; hy: number; ax: number; ay: number }> = [];
    if (el.localName === "line") {
      // Each endpoint's resize anchor is the other endpoint.
      const x1 = Number(el.getAttribute("x1") ?? 0);
      const y1 = Number(el.getAttribute("y1") ?? 0);
      const x2 = Number(el.getAttribute("x2") ?? 0);
      const y2 = Number(el.getAttribute("y2") ?? 0);
      pts.push(
        { hx: x1, hy: y1, ax: x2, ay: y2 },
        { hx: x2, hy: y2, ax: x1, ay: y1 },
      );
    } else if (el.localName !== "text") {
      // A corner's resize anchor is the opposite corner.
      pts.push(
        { hx: b.x, hy: b.y, ax: b.x + b.w, ay: b.y + b.h },
        { hx: b.x + b.w, hy: b.y, ax: b.x, ay: b.y + b.h },
        { hx: b.x, hy: b.y + b.h, ax: b.x + b.w, ay: b.y },
        { hx: b.x + b.w, hy: b.y + b.h, ax: b.x, ay: b.y },
      );
    }
    for (const { hx, hy, ax, ay } of pts) {
      const c = document.createElementNS(ns, "circle");
      c.setAttribute("data-svg-edit", "1");
      c.setAttribute("data-svg-ui", "1");
      c.setAttribute("data-svg-handle", "1");
      c.setAttribute("class", "svg-handle");
      c.setAttribute("cx", num(hx));
      c.setAttribute("cy", num(hy));
      c.setAttribute("r", num(4 * unit)); // 8 screen px at any scale
      c.dataset.ax = String(ax);
      c.dataset.ay = String(ay);
      svg.appendChild(c);
    }
  }

  /** Insert a default shape at the drawing's middle, snapped, selected. */
  /**
   * A frame corner drag RESIZES THE CANVAS: the viewBox (and, when
   * the picture carries its own width, the on-screen width with it,
   * so the drawing keeps its scale instead of zooming). Snapped to
   * the grid, committed on pointerup, Esc cancels - one undo step.
   * The pointer mapping is frozen at the gesture's start: the CTM
   * changes as the viewBox does, and the drag must not chase it.
   */
  private svgCanvasDrag(
    figure: HTMLElement,
    svg: SVGSVGElement,
    ev: MouseEvent,
    ax: number,
    ay: number,
    axis: "x" | "y" | "xy",
  ): void {
    ev.preventDefault();
    ev.stopPropagation();
    const vb0 = viewBoxOf(svg);
    const vbAttr0 = svg.getAttribute("viewBox");
    const wAttr0 = svg.getAttribute("width");
    const scale = wAttr0 !== null && vb0.w > 0 ? Number(wAttr0) / vb0.w : null;
    const ctm0 = svg.getScreenCTM();
    const pt = (cx: number, cy: number): { x: number; y: number } => {
      if (ctm0) {
        const p = new DOMPoint(cx, cy).matrixTransform(ctm0.inverse());
        if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
          return { x: p.x, y: p.y };
        }
      }
      return this.svgPt(svg, cx, cy);
    };
    const restore = (): void => {
      if (vbAttr0 === null) svg.removeAttribute("viewBox");
      else svg.setAttribute("viewBox", vbAttr0);
      if (wAttr0 === null) svg.removeAttribute("width");
      else svg.setAttribute("width", wAttr0);
    };
    let moved = false;
    const preview = (cx: number, cy: number): void => {
      const p = pt(cx, cy);
      const px = snap(p.x);
      const py = snap(p.y);
      // A corner drags both axes; a side only its own (the other
      // keeps the canvas it started with).
      const x = axis === "y" ? vb0.x : Math.min(ax, px);
      const y = axis === "x" ? vb0.y : Math.min(ay, py);
      const w = axis === "y" ? vb0.w : Math.max(Math.abs(ax - px), SVG_GRID);
      const h = axis === "x" ? vb0.h : Math.max(Math.abs(ay - py), SVG_GRID);
      if (!moved && x === vb0.x && y === vb0.y && w === vb0.w && h === vb0.h) {
        return;
      }
      moved = true;
      svg.setAttribute("viewBox", `${num(x)} ${num(y)} ${num(w)} ${num(h)}`);
      if (scale !== null) svg.setAttribute("width", num(w * scale));
      this.svgDrawSel(figure);
    };
    const finish = (commit: boolean): void => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("keydown", onKey, true);
      if (!moved) {
        this.svgDrawSel(figure); // A click on the handle: nothing.
        return;
      }
      if (!commit) {
        restore();
        this.svgDrawSel(figure);
        return;
      }
      this.svgCommit(figure, "resize the canvas");
      this.svgDrawSel(figure);
    };
    const onMove = (ev2: MouseEvent): void => {
      if (!this.svgEdit) return;
      preview(ev2.clientX, ev2.clientY);
    };
    const onUp = (): void => {
      finish(true);
    };
    const onKey = (ev2: KeyboardEvent): void => {
      if (ev2.key === "Escape") {
        ev2.preventDefault();
        ev2.stopPropagation();
        finish(false);
      }
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.addEventListener("keydown", onKey, true);
  }

  /**
   * The Fit canvas button: the smallest grid-aligned viewBox holding
   * the canvas and every shape, grown only (a drawing already inside
   * it changes nothing; nothing is ever hidden, never shrunk).
   */
  private svgFitCanvas(figure: HTMLElement): void {
    const svg = this.svgArm(figure);
    if (!svg) return;
    const vb = viewBoxOf(svg);
    let target: Box | null = null;
    for (const el of Array.from(svg.children)) {
      if (!(el instanceof SVGElement)) continue;
      if (!SVG_EDITABLE.has(el.localName)) continue;
      if (el.hasAttribute("data-svg-edit")) continue;
      const b = shapeBox(el);
      if (!b) continue;
      target = target
        ? {
            x: Math.min(target.x, b.x),
            y: Math.min(target.y, b.y),
            w:
              Math.max(target.x + target.w, b.x + b.w) -
              Math.min(target.x, b.x),
            h:
              Math.max(target.y + target.h, b.y + b.h) -
              Math.min(target.y, b.y),
          }
        : b;
    }
    if (!target) return;
    // Fit leaves the drawing breathing room: a grid-snapped margin
    // of a tenth of the DRAWING on every side (so it stays a quiet
    // no-op on the second click - growBox never shrinks). A canvas
    // the drawing fills grows visibly on the first.
    const mx = Math.max(SVG_GRID, snap(target.w / 10));
    const my = Math.max(SVG_GRID, snap(target.h / 10));
    const grown = growBox(vb, {
      x: target.x - mx,
      y: target.y - my,
      w: target.w + 2 * mx,
      h: target.h + 2 * my,
    });
    if (
      grown.x === vb.x &&
      grown.y === vb.y &&
      grown.w === vb.w &&
      grown.h === vb.h
    ) {
      return; // Everything already shows: a quiet no-op.
    }
    const wAttr = svg.getAttribute("width");
    const scale = wAttr !== null && vb.w > 0 ? Number(wAttr) / vb.w : null;
    svg.setAttribute(
      "viewBox",
      `${num(grown.x)} ${num(grown.y)} ${num(grown.w)} ${num(grown.h)}`,
    );
    if (scale !== null) svg.setAttribute("width", num(grown.w * scale));
    this.svgCommit(figure, "fit the canvas");
    this.svgDrawSel(figure);
  }

  private svgAddShape(
    figure: HTMLElement,
    kind: "rect" | "circle" | "line" | "text",
  ): void {
    const svg = this.svgArm(figure);
    if (!svg) return;
    const b = viewBoxOf(svg);
    const cx = snap(b.x + b.w / 2);
    const cy = snap(b.y + b.h / 2);
    const ns = "http://www.w3.org/2000/svg";
    const el = document.createElementNS(ns, kind);
    el.setAttribute("data-svg-editable", "1");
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
    this.svgHoverTitle(el, "drag to move; double-click to edit the text");
    svg.appendChild(el);
    this.svgSelEl = el;
    this.svgCommit(figure, "add an SVG shape");
    this.svgDrawSel(figure);
  }

  /** A swatch click: a theme token (or none) onto the selection. */
  private svgStyle(
    figure: HTMLElement,
    attr: "fill" | "stroke",
    value: string | null,
  ): void {
    const el = this.svgSelEl;
    if (!el) return;
    if (value === null) el.removeAttribute(attr);
    else el.setAttribute(attr, value);
    this.svgCommit(figure, "recolor an SVG shape");
  }

  /**
   * Double-click a text shape: its string edits in place (Enter
   * commits, Esc cancels - the input is host UI, never markup).
   */
  private svgEditText(figure: HTMLElement, el: SVGElement): void {
    const view = figure.querySelector<HTMLElement>(".code-view");
    const svg = figure.querySelector<SVGSVGElement>(".code-view svg");
    if (!view || !svg) return;
    const r = el.getBoundingClientRect();
    const vr = view.getBoundingClientRect();
    const input = document.createElement("input");
    input.className = "svg-text-input";
    // Only the element's own text nodes: the editor's hover title is
    // host UI that happens to live inside the element.
    const ownText = (): string =>
      Array.from(el.childNodes)
        .filter((n): n is Text => n.nodeType === 3)
        .map((n) => n.data)
        .join("");
    input.value = ownText();
    input.style.left = `${String(r.left - vr.left)}px`;
    input.style.top = `${String(r.top - vr.top)}px`;
    input.style.width = `${String(Math.max(r.width, 80))}px`;
    input.style.fontSize = `${String(Math.max(12, Math.round(r.height || 16)))}px`;
    let done = false;
    const close = (commit: boolean): void => {
      if (done) return;
      done = true;
      input.remove();
      if (commit && input.value !== ownText()) {
        el.textContent = input.value;
        this.svgCommit(figure, "edit SVG text");
        this.svgDrawSel(figure);
      }
      figure.focus();
    };
    input.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") {
        ev.preventDefault();
        close(true);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        close(false);
      }
    });
    input.addEventListener("blur", () => close(true));
    view.appendChild(input);
    input.focus();
    input.select();
  }

  /**
   * A commit: the picture's markup, minus the editor's own nodes and
   * marks, becomes the block's text - the same model write as typing,
   * one undo step per gesture (labels coalesce a burst).
   */
  private svgCommit(figure: HTMLElement, label: string): void {
    const svg = figure.querySelector<SVGSVGElement>(".code-view svg");
    const idx = Number(figure.dataset.blockIndex ?? "-1");
    const block = this.doc?.blocks[idx];
    if (!svg || !block || block.kind !== "code") return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    this.svgStrip(clone);
    block.text = formatSvg(clone);
    const code = figure.querySelector<HTMLElement>("pre.folio-code > code");
    if (code) code.textContent = block.text;
    this.emitChange(label);
  }

  /* --- The full-screen SVG drawing app (spec: docs/specs/svg-app.md) --- */

  /**
   * Open the svg block at index full-screen: a viewport-owning
   * overlay in the shadow root (like the dataset browser), with the
   * tool column, the fill/stroke panel, and the canvas. The block's
   * markup stays the model: every gesture commits through
   * appCommit, one undo step, and the in-flow figure follows.
   */
  openSvgApp(blockIndex: number): void {
    const block = this.doc?.blocks[blockIndex];
    if (!block || block.kind !== "code" || block.lang !== "svg") return;
    if (this.svgEdit) this.exitSvgEdit();
    this.svgAppIndex = blockIndex;
    let overlay = this.svgApp;
    if (overlay === null || this.shadowRoot?.contains(overlay) !== true) {
      overlay = this.buildSvgApp();
      this.svgApp = overlay;
      this.shadowRoot?.appendChild(overlay);
    }
    this.app = {
      tool: "select",
      sel: [],
      view: { scale: 1, ox: 0, oy: 0 },
      snapOn: true,
    };
    overlay.hidden = false;
    this.appRenderCanvas();
    this.appFit();
    this.appSyncTools();
    this.appSyncHistory();
    overlay.focus();
  }

  /** The palette's "Open the selected drawing full-screen". */
  openSvgAppAtCaret(): string | null {
    const figure = this.svgFigureInFocus();
    if (!figure?.isConnected) {
      return "Click an SVG drawing first (or insert one: search 'svg')";
    }
    this.openSvgApp(Number(figure.dataset.blockIndex ?? "-1"));
    return null;
  }

  /** Close the app; with returnToDocument, land on the drawing's
   * figure (the way back, like the dataset browser's). */
  private closeSvgApp(returnToDocument = false): void {
    if (!this.svgApp) return;
    this.closeMenu();
    this.svgApp.hidden = true;
    this.app = null;
    if (!returnToDocument) {
      this.svgAppIndex = -1;
      return;
    }
    const index = this.svgAppIndex;
    this.svgAppIndex = -1;
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const el =
      index >= 0
        ? (host?.children[index] as HTMLElement | undefined)
        : undefined;
    if (!host || !el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    this.holdReveal(host, el);
    if (host.getAttribute("contenteditable") === "true")
      (host as HTMLElement).focus({ preventScroll: true });
  }

  private appSvg(): SVGSVGElement | null {
    return (
      this.svgApp?.querySelector<SVGSVGElement>("svg.folio-svgapp-canvas") ??
      null
    );
  }

  private appViewport(): HTMLElement | null {
    return (
      this.svgApp?.querySelector<HTMLElement>(".folio-svgapp-viewport") ?? null
    );
  }

  /** (Re)build the canvas element from the block's markup, through
   * the same sanitizer the static render uses. */
  private appRenderCanvas(): void {
    const vp = this.appViewport();
    const block = this.doc?.blocks[this.svgAppIndex];
    if (!vp || !block || block.kind !== "code") return;
    vp.innerHTML = "";
    const holder = document.createElement("div");
    holder.innerHTML = sanitizeSvg(block.text);
    const svg = holder.querySelector("svg");
    if (!svg) return;
    svg.classList.add("folio-svgapp-canvas");
    vp.appendChild(svg);
    // The header carries the drawing's context, like the dataset
    // browser's: its section in the document.
    const title = this.svgApp?.querySelector<HTMLElement>(
      ".folio-svgapp-title",
    );
    if (title) title.textContent = "SVG drawing";
    const where = this.svgApp?.querySelector<HTMLElement>(
      ".folio-svgapp-where",
    );
    if (where) {
      let label = "";
      for (let i = this.svgAppIndex - 1; i >= 0; i--) {
        const b = this.doc?.blocks[i];
        if (b?.kind === "heading") {
          label = `in \u201c${b.text}\u201d`;
          break;
        }
      }
      where.textContent = label;
    }
    this.appDrawSel();
  }

  /** Position and size the canvas element from the view state. The
   * element keeps the drawing's own viewBox, so the screen CTM stays
   * the pointer-mapping truth. */
  private appApplyView(): void {
    const svg = this.appSvg();
    const st = this.app;
    if (!svg || !st) return;
    const vb = viewBoxOf(svg);
    svg.style.left = `${num((vb.x - st.view.ox) * st.view.scale)}px`;
    svg.style.top = `${num((vb.y - st.view.oy) * st.view.scale)}px`;
    svg.style.width = `${num(vb.w * st.view.scale)}px`;
    svg.style.height = `${num(vb.h * st.view.scale)}px`;
    this.appStatus();
  }

  private appFit(): void {
    const svg = this.appSvg();
    const vp = this.appViewport();
    const st = this.app;
    if (!svg || !vp || !st) return;
    st.view = fitView(
      viewBoxOf(svg),
      Math.max(vp.clientWidth, 1),
      Math.max(vp.clientHeight, 1),
    );
    this.appApplyView();
  }

  private appZoom(factor: number): void {
    const vp = this.appViewport();
    const st = this.app;
    if (!vp || !st) return;
    st.view = zoomAt(st.view, vp.clientWidth / 2, vp.clientHeight / 2, factor);
    this.appApplyView();
  }

  /** 100%, centered on the canvas: the head row's button and the key. */
  private appZoom100(): void {
    const st = this.app;
    const svg = this.appSvg();
    const vp = this.appViewport();
    if (!st || !svg || !vp) return;
    const vb = viewBoxOf(svg);
    st.view = {
      scale: 1,
      ox: vb.x + vb.w / 2 - vp.clientWidth / 2,
      oy: vb.y + vb.h / 2 - vp.clientHeight / 2,
    };
    this.appApplyView();
  }

  /** The viewport's cursor: the hand while panning (space held or the
   * hand tool), else the active tool's own. */
  private appCursor(): void {
    const vp = this.appViewport();
    const st = this.app;
    if (!vp || !st) return;
    vp.style.cursor =
      this.appSpace || st.tool === "hand"
        ? "grab"
        : st.tool === "select"
          ? "default"
          : "crosshair";
  }

  /** What the last gesture did, for the status line (a group has no
   * panel to appear in now - the line says it instead). */
  private appNote: string | null = null;
  private appNoteTimer: number | null = null;

  private appSay(text: string): void {
    this.appNote = text;
    if (this.appNoteTimer !== null) clearTimeout(this.appNoteTimer);
    this.appNoteTimer = window.setTimeout(() => {
      this.appNote = null;
      this.appNoteTimer = null;
      this.appStatus();
    }, 4000);
    this.appStatus();
  }

  private appStatus(cursor?: { x: number; y: number }): void {
    const st = this.app;
    const svg = this.appSvg();
    const el = this.svgApp?.querySelector<HTMLElement>(".folio-svgapp-status");
    if (!st || !svg || !el) return;
    const count = appShapes(svg).length;
    const zoom = `${String(Math.round(st.view.scale * 100))}%`;
    const at = cursor ? ` \u00b7 ${num(cursor.x)}, ${num(cursor.y)}` : "";
    const note = this.appNote ? ` \u00b7 ${this.appNote}` : "";
    el.textContent = `${String(count)} ${count === 1 ? "shape" : "shapes"} \u00b7 ${String(st.sel.length)} selected \u00b7 ${zoom}${at}${note}`;
    const zoomEl = this.svgApp?.querySelector<HTMLElement>(
      ".folio-svgapp-zoomval",
    );
    if (zoomEl) zoomEl.textContent = zoom;
  }

  /** The topmost modelled shape at a screen point, or null. Locked
   * layers (pointer-events="none") are not grabbable. */
  private appHit(cx: number, cy: number): SVGElement | null {
    const svg = this.appSvg();
    if (!svg) return null;
    let hit: SVGElement | null = null;
    for (const el of appShapes(svg)) {
      if (el.getAttribute("pointer-events") === "none") continue;
      const r = el.getBoundingClientRect();
      if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
        hit = el; // Later elements paint on top.
      }
    }
    return hit;
  }

  /** The host-drawn overlay: the canvas frame, the marquee, the
   * selection outlines and (for one selection) the resize handles -
   * all data-svg-ui/data-svg-edit, stripped before every commit, so
   * the markup, the static render and the golden tests never see
   * them. */
  private appDrawSel(): void {
    const svg = this.appSvg();
    const st = this.app;
    if (!svg || !st) return;
    for (const n of Array.from(svg.querySelectorAll("[data-svg-ui]")))
      n.remove();
    const ns = "http://www.w3.org/2000/svg";
    const vb = viewBoxOf(svg);
    const frame = document.createElementNS(ns, "rect");
    frame.setAttribute("data-svg-edit", "1");
    frame.setAttribute("data-svg-ui", "1");
    frame.setAttribute("class", "svg-vb-frame");
    frame.setAttribute("x", num(vb.x));
    frame.setAttribute("y", num(vb.y));
    frame.setAttribute("width", num(vb.w));
    frame.setAttribute("height", num(vb.h));
    svg.appendChild(frame);
    for (const el of st.sel) {
      if (!el.isConnected || !svg.contains(el)) continue;
      const b = appBoxEl(el);
      if (!b) continue;
      const pad = 3;
      const outline = document.createElementNS(ns, "rect");
      outline.setAttribute("data-svg-edit", "1");
      outline.setAttribute("data-svg-ui", "1");
      outline.setAttribute("class", "svg-sel-box");
      const box =
        el.localName === "text"
          ? {
              x: b.x - pad,
              y: b.y - 16 - pad,
              w: 60 + pad * 2,
              h: 16 + pad * 2,
            }
          : { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
      outline.setAttribute("x", num(box.x));
      outline.setAttribute("y", num(box.y));
      outline.setAttribute("width", num(Math.max(box.w, 4)));
      outline.setAttribute("height", num(Math.max(box.h, 4)));
      svg.appendChild(outline);
    }
    // Resize handles for a single selection, as in the in-place
    // editor: corners for rect/circle/ellipse, endpoints for a line.
    if (st.sel.length === 1) {
      const el: SVGElement | undefined = st.sel[0];
      const b = el ? appBoxEl(el) : null;
      if (
        el &&
        b &&
        el.localName !== "text" &&
        el.localName !== "path" &&
        el.localName !== "polyline" &&
        el.localName !== "polygon"
      ) {
        const ctm = svg.getScreenCTM();
        const unit = ctm && ctm.a !== 0 ? 1 / Math.abs(ctm.a) : 1;
        const pts: Array<{ hx: number; hy: number; ax: number; ay: number }> =
          [];
        if (el.localName === "line") {
          pts.push(
            {
              hx: Number(el.getAttribute("x1") ?? 0),
              hy: Number(el.getAttribute("y1") ?? 0),
              ax: Number(el.getAttribute("x2") ?? 0),
              ay: Number(el.getAttribute("y2") ?? 0),
            },
            {
              hx: Number(el.getAttribute("x2") ?? 0),
              hy: Number(el.getAttribute("y2") ?? 0),
              ax: Number(el.getAttribute("x1") ?? 0),
              ay: Number(el.getAttribute("y1") ?? 0),
            },
          );
        } else {
          pts.push(
            { hx: b.x, hy: b.y, ax: b.x + b.w, ay: b.y + b.h },
            { hx: b.x + b.w, hy: b.y, ax: b.x, ay: b.y + b.h },
            { hx: b.x, hy: b.y + b.h, ax: b.x + b.w, ay: b.y },
            { hx: b.x + b.w, hy: b.y + b.h, ax: b.x, ay: b.y },
          );
        }
        for (const { hx, hy, ax, ay } of pts) {
          const c = document.createElementNS(ns, "circle");
          c.setAttribute("data-svg-edit", "1");
          c.setAttribute("data-svg-ui", "1");
          c.setAttribute("data-svg-handle", "1");
          c.setAttribute("class", "svg-handle");
          c.setAttribute("cx", num(hx));
          c.setAttribute("cy", num(hy));
          c.setAttribute("r", num(4 * unit));
          c.dataset.ax = String(ax);
          c.dataset.ay = String(ay);
          svg.appendChild(c);
        }
      }
    }
    // The node tool's overlay: a selected path's anchors and bezier
    // handles, each draggable (data-svg-node / data-svg-handle with
    // data-which). Host-drawn, stripped before every commit.
    if (st.tool === "node" && st.sel.length === 1) {
      const el: SVGElement | undefined = st.sel[0];
      const p = el && isNodeEditable(el) ? pathDataOf(el) : null;
      if (el && p) {
        const ctm = svg.getScreenCTM();
        const unit = ctm && ctm.a !== 0 ? 1 / Math.abs(ctm.a) : 1;
        p.nodes.forEach((n, i) => {
          for (const which of ["in", "out"] as const) {
            const h = n[which];
            if (!h) continue;
            const line = document.createElementNS(ns, "line");
            line.setAttribute("data-svg-edit", "1");
            line.setAttribute("data-svg-ui", "1");
            line.setAttribute("class", "svg-node-arm");
            line.setAttribute("x1", num(n.x));
            line.setAttribute("y1", num(n.y));
            line.setAttribute("x2", num(h.x));
            line.setAttribute("y2", num(h.y));
            svg.appendChild(line);
            const c = document.createElementNS(ns, "circle");
            c.setAttribute("data-svg-edit", "1");
            c.setAttribute("data-svg-ui", "1");
            c.setAttribute("data-svg-handle", "1");
            c.setAttribute("data-svg-node", String(i));
            c.setAttribute("data-svg-which", which);
            c.setAttribute("class", "svg-handle svg-node-handle");
            c.setAttribute("cx", num(h.x));
            c.setAttribute("cy", num(h.y));
            c.setAttribute("r", num(3 * unit));
            svg.appendChild(c);
          }
          const a = document.createElementNS(ns, "rect");
          a.setAttribute("data-svg-edit", "1");
          a.setAttribute("data-svg-ui", "1");
          a.setAttribute("data-svg-node", String(i));
          a.setAttribute("class", "svg-handle svg-node-anchor");
          const half = 4 * unit;
          a.setAttribute("x", num(n.x - half));
          a.setAttribute("y", num(n.y - half));
          a.setAttribute("width", num(half * 2));
          a.setAttribute("height", num(half * 2));
          svg.appendChild(a);
        });
      }
    }
    this.appSyncPanel();
    this.appStatus();
  }

  /** A commit from the app: the canvas's markup minus the host's
   * overlay becomes the block's text; the in-flow figure follows
   * the model; one undo step per gesture. */
  private appCommit(label: string): void {
    const svg = this.appSvg();
    const block = this.doc?.blocks[this.svgAppIndex];
    if (!svg || !block || block.kind !== "code") return;
    block.text = commitMarkup(svg);
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const fig = host?.children[this.svgAppIndex] as HTMLElement | undefined;
    if (fig) {
      const code = fig.querySelector<HTMLElement>("pre.folio-code > code");
      if (code) code.textContent = block.text;
      void this.drawSvg(fig);
    }
    this.emitChange(label);
    this.appDrawSel();
    this.appSyncHistory();
  }

  private appSetTool(tool: AppTool): void {
    if (!this.app) return;
    this.app.tool = tool;
    this.appSyncTools();
    this.appCursor();
    // The node tool is invisible until something has points: say what
    // it needs, right where the user is looking (the status line).
    if (tool === "node") {
      this.appSay(
        "Node tool: click a shape to edit its points - a rect, circle, ellipse or line becomes a path first",
      );
    }
  }

  private appSyncTools(): void {
    const st = this.app;
    if (!st || !this.svgApp) return;
    for (const b of Array.from(
      this.svgApp.querySelectorAll<HTMLButtonElement>("[data-app-tool]"),
    )) {
      const on = b.dataset.appTool === st.tool;
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("on", on);
    }
    const snap =
      this.svgApp.querySelector<HTMLButtonElement>(".folio-svgapp-snap");
    if (snap) snap.setAttribute("aria-pressed", String(st.snapOn));
  }

  /** Mirror the host's canUndo/canRedo onto the app's head row - the
   * toolbar's buttons are behind the overlay while the app is open. */
  private appSyncHistory(): void {
    if (!this.svgApp) return;
    const undoBtn =
      this.svgApp.querySelector<HTMLButtonElement>(".folio-svgapp-undo");
    const redoBtn =
      this.svgApp.querySelector<HTMLButtonElement>(".folio-svgapp-redo");
    if (undoBtn) undoBtn.disabled = !this.canUndo();
    if (redoBtn) redoBtn.disabled = !this.canRedo();
  }

  /** Reflect the selection in the fill/stroke panel (a literal color
   * lands in the color input; a theme token lights its swatch). */
  private appSyncPanel(): void {
    const st = this.app;
    if (!st || !this.svgApp) return;
    const el = st.sel.length === 1 ? st.sel[0] : null;
    const fill = el?.getAttribute("fill");
    const stroke = el?.getAttribute("stroke");
    for (const [attr, colorSel] of [
      ["fill", ".folio-svgapp-fill-color"],
      ["stroke", ".folio-svgapp-stroke-color"],
    ] as const) {
      const input = this.svgApp.querySelector<HTMLInputElement>(colorSel);
      if (!input) continue;
      const v = attr === "fill" ? fill : stroke;
      input.value = v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : "#000000";
      for (const s of Array.from(
        this.svgApp.querySelectorAll<HTMLButtonElement>(
          `[data-app-paint="${attr}"]`,
        ),
      )) {
        s.classList.toggle(
          "on",
          s.dataset.token !== undefined && s.dataset.value === v,
        );
      }
    }
  }

  /** Pointer down on the canvas: the active tool's gesture. */
  private appDown(ev: PointerEvent): void {
    this.closeMenu();
    const st = this.app;
    const svg = this.appSvg();
    const vp = this.appViewport();
    if (!st || !svg || !vp) return;
    // The middle button pans, and so does a drag with space held -
    // whatever the tool (spec: the view).
    const panning = ev.button === 1 || this.appSpace;
    if (ev.button !== 0 && !panning) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (panning || st.tool === "hand") {
      this.appPanDrag(ev, st);
      return;
    }
    if (!(ev.target instanceof SVGElement) && ev.target !== svg) return;
    const p = this.svgPt(svg, ev.clientX, ev.clientY);
    const s = (v: number): number => (st.snapOn ? snap(v) : v);
    if (st.tool === "text") {
      const el = insertShape(svg, "text", s(p.x), s(p.y));
      st.sel = [el];
      this.appCommit("add SVG text");
      return;
    }
    if (st.tool === "pen") {
      this.appPenDown(ev, svg, st);
      return;
    }
    if (st.tool === "pencil") {
      this.appPencilDown(ev, svg, st);
      return;
    }
    if (st.tool === "polyline" || st.tool === "polygon") {
      this.appPolyClick(ev, svg, st);
      return;
    }
    if (st.tool === "node") {
      this.appNodeDown(ev, svg, st);
      return;
    }
    if (
      st.tool === "rect" ||
      st.tool === "circle" ||
      st.tool === "ellipse" ||
      st.tool === "line"
    ) {
      this.appDrawDrag(ev, svg, st, st.tool, s(p.x), s(p.y));
      return;
    }
    // The selector: a handle drags the single selection (resize), a
    // shape drags the selection (move), empty space marquees.
    const handleEl =
      (ev.target as Element | null)?.closest?.("[data-svg-handle]") ?? null;
    const hit = handleEl
      ? st.sel.length === 1
        ? st.sel[0]
        : null
      : this.appHit(ev.clientX, ev.clientY);
    if (hit && !handleEl) {
      if (ev.shiftKey) {
        const i = st.sel.indexOf(hit);
        if (i >= 0) st.sel.splice(i, 1);
        else st.sel.push(hit);
      } else if (!st.sel.includes(hit)) {
        st.sel = [hit];
      }
      this.appDrawSel();
      this.appMoveDrag(svg, st, p);
      return;
    }
    if (handleEl && hit) {
      this.appDrawSel();
      this.appResizeDrag(svg, st, hit, handleEl as Element);
      return;
    }
    this.appMarqueeDrag(ev, svg, st, p);
  }

  /** Shared drag plumbing: move/up on the document; pointerup calls
   * finish(true), Esc calls finish(false). Each gesture tracks its
   * own "moved" to tell a click from a drag. */
  private appDragSession(
    preview: (cx: number, cy: number) => void,
    finish: (commit: boolean) => void,
  ): void {
    const onMove = (ev2: PointerEvent): void => {
      if (!this.appSvg()) return;
      preview(ev2.clientX, ev2.clientY);
    };
    const cleanup = (): void => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("keydown", onKey, true);
    };
    const onUp = (): void => {
      cleanup();
      finish(true);
    };
    const onKey = (ev2: KeyboardEvent): void => {
      if (ev2.key === "Escape") {
        ev2.preventDefault();
        ev2.stopPropagation();
        cleanup();
        finish(false);
      }
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("keydown", onKey, true);
  }

  /** Pan with the hand tool. */
  private appPanDrag(ev: PointerEvent, st: NonNullable<typeof this.app>): void {
    const startView = { ...st.view };
    const sx = ev.clientX;
    const sy = ev.clientY;
    this.appDragSession(
      (cx, cy) => {
        st.view = panBy(startView, cx - sx, cy - sy);
        this.appApplyView();
      },
      () => undefined,
    );
  }

  /** Move the selection, snapped on commit; Esc restores. */
  private appMoveDrag(
    svg: SVGSVGElement,
    st: NonNullable<typeof this.app>,
    start: { x: number; y: number },
  ): void {
    const geo = FolioDoc.SVG_GEO;
    const attrsOf = (el: SVGElement): string[] =>
      geo[el.localName] ??
      (el.localName === "path"
        ? ["d"]
        : el.localName === "polyline" || el.localName === "polygon"
          ? ["points"]
          : []);
    const snapshots = st.sel.map((el) => ({
      el,
      attrs: attrsOf(el).map(
        (n) => [n, el.getAttribute(n)] as [string, string | null],
      ),
    }));
    const restore = (): void => {
      for (const { el, attrs } of snapshots) {
        for (const [n, v] of attrs) {
          if (v === null) el.removeAttribute(n);
          else el.setAttribute(n, v);
        }
      }
    };
    let moved = false;
    this.appDragSession(
      (cx, cy) => {
        const p = this.svgPt(svg, cx, cy);
        const dx = st.snapOn ? snap(p.x - start.x) : p.x - start.x;
        const dy = st.snapOn ? snap(p.y - start.y) : p.y - start.y;
        restore();
        moved = moved || dx !== 0 || dy !== 0;
        moveEls(st.sel, dx, dy);
        this.svgGrowPaper(svg, st.sel);
        this.appDrawSel();
      },
      (commit) => {
        if (!commit || !moved) {
          restore(); // Esc cancels, a click is selection only.
          this.appDrawSel();
          return;
        }
        this.appCommit("drag an SVG shape");
      },
    );
  }

  /** Drag-create a shape: the anchor is the down point, the box
   * follows the pointer snapped; a click (no drag) inserts the
   * default at the point. */
  private appDrawDrag(
    ev: PointerEvent,
    svg: SVGSVGElement,
    st: NonNullable<typeof this.app>,
    kind: "rect" | "circle" | "ellipse" | "line",
    ax: number,
    ay: number,
  ): void {
    const ns = "http://www.w3.org/2000/svg";
    const el = document.createElementNS(ns, kind) as SVGElement;
    if (kind === "line") {
      el.setAttribute("stroke", "var(--folio-ink)");
      el.setAttribute("stroke-width", "2");
    } else {
      el.setAttribute("fill", "var(--folio-accent)");
    }
    svg.appendChild(el);
    let moved = false;
    this.appDragSession(
      (cx, cy) => {
        const p = this.svgPt(svg, cx, cy);
        const px = st.snapOn ? snap(p.x) : p.x;
        const py = st.snapOn ? snap(p.y) : p.y;
        moved = true;
        resizeShape(el, {
          x: Math.min(ax, px),
          y: Math.min(ay, py),
          w: Math.max(Math.abs(ax - px), st.snapOn ? SVG_GRID : 0.5),
          h: Math.max(Math.abs(ay - py), st.snapOn ? SVG_GRID : 0.5),
        });
      },
      (commit) => {
        if (!moved) {
          // A click, not a drag: the default shape at the point
          // (Esc without movement writes nothing).
          el.remove();
          if (commit) {
            const p = this.svgPt(svg, ev.clientX, ev.clientY);
            const fresh = insertShape(
              svg,
              kind,
              st.snapOn ? snap(p.x) : p.x,
              st.snapOn ? snap(p.y) : p.y,
            );
            st.sel = [fresh];
            this.appCommit(`add SVG ${kind}`);
          } else {
            this.appDrawSel();
          }
          return;
        }
        if (!commit) {
          el.remove();
          this.appDrawSel();
          return;
        }
        st.sel = [el];
        this.appCommit(`draw an SVG ${kind}`);
      },
    );
  }

  /** A handle drag resizes the single selection (anchor = the
   * opposite corner/endpoint), as in the in-place editor. */
  private appResizeDrag(
    svg: SVGSVGElement,
    st: NonNullable<typeof this.app>,
    el: SVGElement,
    handleEl: Element,
  ): void {
    const ax = Number(handleEl.getAttribute("data-ax") ?? "0");
    const ay = Number(handleEl.getAttribute("data-ay") ?? "0");
    const geo = FolioDoc.SVG_GEO[el.localName] ?? [];
    const snapshot = geo.map(
      (n) => [n, el.getAttribute(n)] as [string, string | null],
    );
    const restore = (): void => {
      for (const [n, v] of snapshot) {
        if (v === null) el.removeAttribute(n);
        else el.setAttribute(n, v);
      }
    };
    let moved = false;
    this.appDragSession(
      (cx, cy) => {
        const p = this.svgPt(svg, cx, cy);
        const px = st.snapOn ? snap(p.x) : p.x;
        const py = st.snapOn ? snap(p.y) : p.y;
        restore();
        moved = true;
        resizeShape(el, {
          x: Math.min(ax, px),
          y: Math.min(ay, py),
          w: Math.max(Math.abs(ax - px), st.snapOn ? SVG_GRID : 0.5),
          h: Math.max(Math.abs(ay - py), st.snapOn ? SVG_GRID : 0.5),
        });
        this.appDrawSel();
      },
      (commit) => {
        if (!commit || !moved) {
          restore();
          this.appDrawSel();
          return;
        }
        this.appCommit("resize an SVG shape");
      },
    );
  }

  /** A rubber-band marquee from empty space selects every shape whose
   * box it touches (selection is view state - no commit). */
  private appMarqueeDrag(
    ev: PointerEvent,
    svg: SVGSVGElement,
    st: NonNullable<typeof this.app>,
    anchor: { x: number; y: number },
  ): void {
    const ns = "http://www.w3.org/2000/svg";
    const rect = document.createElementNS(ns, "rect");
    rect.setAttribute("data-svg-edit", "1");
    rect.setAttribute("data-svg-ui", "1");
    rect.setAttribute("class", "folio-svgapp-marquee");
    svg.appendChild(rect);
    this.appDragSession(
      (cx, cy) => {
        const p = this.svgPt(svg, cx, cy);
        const box = marqueeBox(anchor, p);
        rect.setAttribute("x", num(box.x));
        rect.setAttribute("y", num(box.y));
        rect.setAttribute("width", num(box.w));
        rect.setAttribute("height", num(box.h));
      },
      (commit) => {
        rect.remove();
        if (!commit) {
          st.sel = [];
          this.appDrawSel();
          return;
        }
        const p = this.svgPt(svg, ev.clientX, ev.clientY);
        const box = marqueeBox(anchor, p);
        st.sel = appShapes(svg).filter((el) => {
          const b = appBoxEl(el);
          return b !== null && boxesHit(box, b);
        });
        this.appDrawSel();
      },
    );
  }

  /** Pen: each click adds a node to the draft path; dragging out of
   * the click sets that node's curve handle; Enter/double-click
   * finishes, Esc cancels the whole draft. */
  private appPenDown(
    ev: PointerEvent,
    svg: SVGSVGElement,
    st: NonNullable<typeof this.app>,
  ): void {
    const ns = "http://www.w3.org/2000/svg";
    const p0 = this.svgPt(svg, ev.clientX, ev.clientY);
    const pt: Pt = {
      x: st.snapOn ? snap(p0.x) : p0.x,
      y: st.snapOn ? snap(p0.y) : p0.y,
    };
    if (!this.appDraft || this.appDraft.kind !== "pen") {
      const el = document.createElementNS(ns, "path") as SVGElement;
      // d first, so the canonical markup reads geometry before paint.
      el.setAttribute("d", `M ${num(pt.x)} ${num(pt.y)}`);
      el.setAttribute("fill", "none");
      el.setAttribute("stroke", "var(--folio-ink)");
      el.setAttribute("stroke-width", "2");
      svg.appendChild(el);
      this.appDraft = {
        kind: "pen",
        el,
        p: {
          nodes: [{ x: pt.x, y: pt.y, in: null, out: null }],
          closed: false,
        },
        pts: [pt],
      };
    } else {
      this.appDraft.p?.nodes.push({ x: pt.x, y: pt.y, in: null, out: null });
      this.appDraft.pts.push(pt);
    }
    const draft = this.appDraft;
    const p = draft.p;
    if (!p) return;
    writePathD(draft.el, p);
    const last = p.nodes[p.nodes.length - 1];
    if (!last) return;
    let moved = false;
    this.appDragSession(
      (cx, cy) => {
        const q = this.svgPt(svg, cx, cy);
        moved = true;
        last.out = { x: q.x, y: q.y };
        writePathD(draft.el, p);
      },
      (commit) => {
        if (!commit) {
          draft.el.remove();
          this.appDraft = null;
          this.appDrawSel();
          return;
        }
        if (!moved) last.out = null; // A plain click: a corner node.
        writePathD(draft.el, p);
      },
    );
  }

  /** Pencil: a freehand drag becomes a simplified polyline path. */
  private appPencilDown(
    ev: PointerEvent,
    svg: SVGSVGElement,
    st: NonNullable<typeof this.app>,
  ): void {
    const ns = "http://www.w3.org/2000/svg";
    const el = document.createElementNS(ns, "path") as SVGElement;
    const p0 = this.svgPt(svg, ev.clientX, ev.clientY);
    el.setAttribute("d", `M ${num(p0.x)} ${num(p0.y)}`);
    el.setAttribute("fill", "none");
    el.setAttribute("stroke", "var(--folio-ink)");
    el.setAttribute("stroke-width", "2");
    svg.appendChild(el);
    const pts: Pt[] = [p0];
    this.appDraft = { kind: "pencil", el, p: null, pts };
    const write = (): void => {
      writePathD(el, {
        nodes: simplifyPoints(pts, 1.5).map((q) => ({
          x: q.x,
          y: q.y,
          in: null,
          out: null,
        })),
        closed: false,
      });
    };
    write();
    this.appDragSession(
      (cx, cy) => {
        const q = this.svgPt(svg, cx, cy);
        const last = pts[pts.length - 1];
        if (last && Math.hypot(q.x - last.x, q.y - last.y) >= 1.5) {
          pts.push(q);
          write();
        }
      },
      (commit) => {
        if (!commit) {
          el.remove();
          this.appDraft = null;
          this.appDrawSel();
          return;
        }
        const nodes = simplifyPoints(pts, 2).map((q) => ({
          x: st.snapOn ? snap(q.x) : q.x,
          y: st.snapOn ? snap(q.y) : q.y,
          in: null,
          out: null,
        }));
        if (nodes.length < 2) {
          el.remove();
          this.appDraft = null;
          this.appDrawSel();
          return;
        }
        writePathD(el, { nodes, closed: false });
        this.appDraft = null;
        st.sel = [el];
        this.appCommit("draw a freehand path");
      },
    );
  }

  /** Polyline/polygon: each click adds a vertex to the draft; Enter or
   * double-click finishes it (a polygon closes). */
  private appPolyClick(
    ev: PointerEvent,
    svg: SVGSVGElement,
    st: NonNullable<typeof this.app>,
  ): void {
    const ns = "http://www.w3.org/2000/svg";
    const p0 = this.svgPt(svg, ev.clientX, ev.clientY);
    const pt: Pt = {
      x: st.snapOn ? snap(p0.x) : p0.x,
      y: st.snapOn ? snap(p0.y) : p0.y,
    };
    const kind = st.tool as "polyline" | "polygon";
    if (!this.appDraft || this.appDraft.kind !== kind) {
      const el = document.createElementNS(ns, kind) as SVGElement;
      if (kind === "polygon") el.setAttribute("fill", "var(--folio-accent)");
      else el.setAttribute("fill", "none");
      el.setAttribute("stroke", "var(--folio-ink)");
      el.setAttribute("stroke-width", "2");
      svg.appendChild(el);
      this.appDraft = { kind, el, p: null, pts: [pt] };
    } else {
      this.appDraft.pts.push(pt);
    }
    const draft = this.appDraft;
    if (!draft) return;
    draft.el.setAttribute(
      "points",
      draft.pts.map((q) => `${num(q.x)} ${num(q.y)}`).join(" "),
    );
  }

  /** Enter/double-click: commit the draft in flight, if it is long
   * enough to be a shape. */
  private appFinishDraft(): void {
    const st = this.app;
    const draft = this.appDraft;
    if (!st || !draft) return;
    if (draft.kind === "pen" && draft.p) {
      const nodes = draft.p.nodes;
      const last = nodes[nodes.length - 1];
      // A trailing handle with no next node is a half-finished
      // curve: drop it.
      if (last && last.out && nodes.length > 1) {
        const next = nodes[nodes.length - 2];
        if (next) last.out = null;
      }
      if (nodes.length < 2) {
        draft.el.remove();
        this.appDraft = null;
        return;
      }
      writePathD(draft.el, draft.p);
      st.sel = [draft.el];
      this.appDraft = null;
      this.appCommit("draw a path");
      return;
    }
    if (draft.kind === "polyline" || draft.kind === "polygon") {
      const need = draft.kind === "polygon" ? 3 : 2;
      if (draft.pts.length < need) {
        draft.el.remove();
        this.appDraft = null;
        this.appDrawSel();
        return;
      }
      st.sel = [draft.el];
      this.appDraft = null;
      this.appCommit(`draw a ${draft.kind}`);
      return;
    }
    // Pencil drafts finish on pointerup, not Enter.
  }

  /** The node tool: drag an anchor or a bezier handle of the selected
   * path; a click on the path selects it (and shows its nodes). */
  private appNodeDown(
    ev: PointerEvent,
    svg: SVGSVGElement,
    st: NonNullable<typeof this.app>,
  ): void {
    const t = ev.target as Element | null;
    const nodeEl = t?.closest?.("[data-svg-node]") ?? null;
    const sel = st.sel.length === 1 ? st.sel[0] : null;
    const p = sel && isNodeEditable(sel) ? pathDataOf(sel) : null;
    if (nodeEl && sel && p) {
      const i = Number(nodeEl.getAttribute("data-svg-node") ?? "-1");
      const which = nodeEl.getAttribute("data-svg-which");
      // The gesture's geometry lives in `d` on a path and in `points`
      // on a polygon/polyline: restore the one this element uses, or a
      // polygon's preview compounds on every pointermove.
      const geoAttr = sel.localName === "path" ? "d" : "points";
      const d0 = sel.getAttribute(geoAttr);
      const start = this.svgPt(svg, ev.clientX, ev.clientY);
      const node0 = p.nodes[i];
      if (!node0) return;
      this.appDragSession(
        (cx, cy) => {
          const q = this.svgPt(svg, cx, cy);
          // Restore, then apply the total delta from the gesture's
          // start (the CTM may shift under a zoom, so recompute).
          if (d0 !== null) sel.setAttribute(geoAttr, d0);
          const pp = pathDataOf(sel);
          if (!pp) return;
          const dx = q.x - start.x;
          const dy = q.y - start.y;
          if (which === "in" || which === "out") {
            setHandle(pp, i, which, { x: q.x, y: q.y });
          } else {
            moveNode(
              pp,
              i,
              st.snapOn ? snap(dx) : dx,
              st.snapOn ? snap(dy) : dy,
            );
          }
          writePathD(sel, pp);
          this.appDrawSel();
        },
        (commit) => {
          if (!commit) {
            if (d0 !== null) sel.setAttribute(geoAttr, d0);
            else sel.removeAttribute(geoAttr);
            this.appDrawSel();
            return;
          }
          this.appCommit("edit path nodes");
        },
      );
      return;
    }
    // Nothing grabbable under the pointer: pick the node-editable shape
    // the click actually landed on - through a group, whose own box
    // covers everything inside it (the demo drawings are built of
    // groups, and selecting the group showed no points at all).
    const target = this.appNodeTarget(ev.clientX, ev.clientY);
    if (target) {
      st.sel = [target];
      this.appDrawSel();
      return;
    }
    // Nothing with points under the pointer: give the shape there a
    // path of its own, the way Inkscape's node tool does. Refusing
    // ("a rect has no points") looked like a tool that does nothing at
    // all on a drawing built of rectangles - which is what the demo
    // drawings, and most people's first drawing, are.
    const convertible = this.appConvertibleAt(ev.clientX, ev.clientY);
    if (convertible) {
      const was = convertible.localName;
      const path = shapeToPath(convertible);
      if (path) {
        st.sel = [path];
        this.appCommit("convert an SVG shape to a path");
        this.appSay(
          `The ${was} is a path now - drag its points (Ctrl+Z puts the ${was} back)`,
        );
        this.appDrawSel();
        return;
      }
    }
    const hit = this.appHit(ev.clientX, ev.clientY);
    st.sel = hit ? [hit] : [];
    this.appSay(
      hit
        ? hit.localName === "text"
          ? "A text keeps its own editor - double-click it to change its words"
          : `Nothing to edit in that ${hit.localName}`
        : "Nothing here to edit - click a shape to give it a path",
    );
    this.appDrawSel();
  }

  /** The topmost shape under a screen point that the node tool can turn
   * into a path - looking inside groups, the same way appNodeTarget
   * does, because a group is one shape to the selector but its
   * rectangles are what the pointer is really on. */
  private appConvertibleAt(cx: number, cy: number): SVGElement | null {
    const svg = this.appSvg();
    if (!svg) return null;
    const inside = (el: SVGElement): boolean => {
      const r = el.getBoundingClientRect();
      return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
    };
    let found: SVGElement | null = null;
    for (const shape of appShapes(svg)) {
      if (shape.getAttribute("pointer-events") === "none") continue;
      const candidates = SHAPE_TO_PATH.has(shape.localName)
        ? [shape]
        : Array.from(shape.querySelectorAll<SVGElement>("*")).filter((el) =>
            SHAPE_TO_PATH.has(el.localName),
          );
      for (const el of candidates) if (inside(el)) found = el;
    }
    return found;
  }

  /** The topmost node-editable shape under a screen point, looking
   * inside groups (a group is one shape to the selector, but its paths
   * are what the node tool edits). */
  private appNodeTarget(cx: number, cy: number): SVGElement | null {
    const svg = this.appSvg();
    if (!svg) return null;
    const inside = (el: SVGElement): boolean => {
      const r = el.getBoundingClientRect();
      return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
    };
    let found: SVGElement | null = null;
    for (const shape of appShapes(svg)) {
      if (shape.getAttribute("pointer-events") === "none") continue;
      const candidates = isNodeEditable(shape)
        ? [shape]
        : Array.from(shape.querySelectorAll<SVGElement>("*")).filter((el) =>
            isNodeEditable(el),
          );
      for (const el of candidates) {
        // The first node-editable candidate that sits under the pointer
        // wins: a click in the middle of a group's open path strokes
        // nothing, so ask the geometry, not the paint.
        if (inside(el)) found = el;
      }
    }
    return found;
  }

  /** Double-click a path's edge: split the segment nearest the click
   * at its midpoint (one undo step). */
  private appNodeSplit(el: SVGElement, at: Pt): void {
    const p = pathDataOf(el);
    if (!p) return;
    const n = p.nodes.length;
    const count = p.closed ? n : n - 1;
    let best = -1;
    let bestD = Infinity;
    for (let s = 0; s < count; s++) {
      const a = p.nodes[s];
      const b = p.nodes[(s + 1) % n];
      if (!a || !b) continue;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const d = Math.hypot(mx - at.x, my - at.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    if (best < 0 || bestD > 40) return; // Too far from any edge.
    splitSegment(p, best, 0.5);
    writePathD(el, p);
    this.appCommit("split a path segment");
  }

  /** Ctrl+G: wrap the selection in a group (the layers panel's rows
   * are the drawing's top-level groups); Ctrl+Shift+G unwraps one. */
  private appGroup(): void {
    const st = this.app;
    const svg = this.appSvg();
    if (!st || !svg || st.sel.length === 0) return;
    const n = st.sel.length;
    const g = groupEls(st.sel);
    if (!g) return;
    st.sel = [g];
    this.appSay(
      n === 1
        ? "Grouped 1 shape (Ctrl+Shift+G ungroups)"
        : `Grouped ${String(n)} shapes (Ctrl+Shift+G ungroups)`,
    );
    this.appCommit("group SVG shapes");
  }

  private appUngroup(): void {
    const st = this.app;
    if (!st || st.sel.length !== 1) return;
    const el = st.sel[0];
    if (!el || el.localName !== "g") return;
    const freed = ungroupEl(el as SVGGElement);
    st.sel = freed;
    this.appSay(
      `Ungrouped ${String(freed.length)} shapes (Ctrl+G groups again)`,
    );
    this.appCommit("ungroup SVG shapes");
  }

  /** Delete the selection: one implementation for the key and the
   * menu. Returns whether anything was removed. */
  private appDeleteSelection(): boolean {
    const st = this.app;
    if (!st || st.sel.length === 0) return false;
    for (const el of st.sel) el.remove();
    st.sel = [];
    this.appCommit("remove SVG shapes");
    return true;
  }

  /** Duplicate the selection (Ctrl+D and the menu): the copies land a
   * grid step off, selected, in one undo step. */
  private appDuplicate(): boolean {
    const st = this.app;
    if (!st || st.sel.length === 0) return false;
    st.sel = st.sel.map((el) => duplicateEl(el));
    this.appCommit("duplicate SVG shapes");
    return true;
  }

  /** Arrange the selection (the head row's four and the menu's four):
   * one undo step whatever the selection's size. */
  private appZOrder(op: (el: SVGElement) => void, label: string): boolean {
    const st = this.app;
    if (!st || st.sel.length === 0) return false;
    for (const el of st.sel) op(el);
    this.appCommit(label);
    return true;
  }

  /** Rotate or flip the selection about its own box - the panel's
   * pair and the menu's four steps. */
  private appTransform(op: (box: Box) => void, label: string): boolean {
    const st = this.app;
    if (!st || st.sel.length === 0) return false;
    const box = this.svgBoxOf(st.sel);
    if (!box) return false;
    op(box);
    this.appCommit(label);
    return true;
  }

  /** Select every modelled shape (Ctrl+A and the menu). */
  private appSelectAll(): boolean {
    const svg = this.appSvg();
    const st = this.app;
    if (!svg || !st) return false;
    st.sel = appShapes(svg);
    this.appDrawSel();
    this.appStatus();
    return st.sel.length > 0;
  }

  /** Ctrl+C / Ctrl+X: the selection's markup into the app's own
   * clipboard - and, best effort, the system clipboard's text, so a
   * shape can be pasted into another document. Cut removes after the
   * copy, in one undo step. Returns whether anything was copied. */
  private appCopy(cut: boolean): boolean {
    const st = this.app;
    if (!st || st.sel.length === 0) return false;
    this.appClip = copyMarkup(st.sel);
    void navigator.clipboard?.writeText(this.appClip.join("\n")).catch(() => {
      /* no permission: the app's own clipboard still holds it */
    });
    const n = this.appClip.length;
    const what = n === 1 ? "shape" : "shapes";
    if (cut) {
      for (const el of st.sel) el.remove();
      st.sel = [];
      this.appCommit("cut SVG shapes");
      this.appSay(`Cut ${String(n)} ${what} (Ctrl+V pastes)`);
    } else {
      this.appSay(`Copied ${String(n)} ${what} (Ctrl+V pastes)`);
    }
    return true;
  }

  /** Ctrl+V: the app's own clipboard as shapes, one grid step off
   * their old place so the copy is visibly on top; markup from the
   * system clipboard (an SVG snippet pasted in from anywhere) goes
   * through the same sanitizer as any svg block. Returns whether it
   * pasted - when it did not, the key's default runs. */
  private appPaste(markup?: readonly string[]): boolean {
    const svg = this.appSvg();
    const st = this.app;
    if (!svg || !st) return false;
    const src = markup ?? this.appClip;
    if (src.length === 0) return false;
    const made = pasteShapes(svg, src);
    if (made.length === 0) {
      this.appSay("Nothing in that clipboard the app can draw");
      return true;
    }
    st.sel = made;
    this.svgGrowPaper(svg, made);
    this.appCommit("paste SVG shapes");
    const n = made.length;
    this.appSay(`Pasted ${String(n)} ${n === 1 ? "shape" : "shapes"}`);
    return true;
  }

  /**
   * Right-click in the drawing app (spec: docs/specs/svg-app.md, "The
   * menu"): the same `.folio-menu` as the document's, on what the
   * pointer is on - a shape outside the selection is selected first,
   * so the menu always acts on what was clicked. Every row that has a
   * key shows it, and a row that cannot run says why it is disabled.
   */
  private openAppMenu(ev: MouseEvent): void {
    const st = this.app;
    const svg = this.appSvg();
    const overlay = this.svgApp;
    if (!st || !svg || !overlay) return;
    ev.preventDefault();
    ev.stopPropagation();
    const hit = this.appHit(ev.clientX, ev.clientY);
    if (hit && !st.sel.includes(hit)) {
      st.sel = [hit];
      this.appDrawSel();
      this.appStatus();
    }
    const sel = st.sel;
    const one = sel.length === 1 ? (sel[0] ?? null) : null;
    const aGroup = one !== null && one.localName === "g" ? one : null;
    const copyRow = (label: string, cut: boolean): MenuItem => ({
      label,
      icon: cut ? MENU_ICONS.cut : MENU_ICONS.copy,
      kbd: cut ? "Ctrl+X" : "Ctrl+C",
      run: () => {
        this.appCopy(cut);
      },
    });
    const pasteRow: MenuItem = {
      label: "Paste",
      icon: MENU_ICONS.paste,
      kbd: "Ctrl+V",
      run: () => {
        if (!this.appPaste()) this.appSay("Copy a shape first (Ctrl+C)");
      },
    };
    const canvasRows: MenuItem[] = [
      {
        label: "Select all",
        icon: MENU_ICONS["select-all"],
        kbd: "Ctrl+A",
        run: () => {
          this.appSelectAll();
        },
      },
      {
        label: "Fit canvas",
        icon: APP_MENU_ICONS.fit,
        kbd: "0",
        run: () => this.appFit(),
      },
      {
        label: "Zoom to 100%",
        icon: APP_MENU_ICONS["zoom-100"],
        kbd: "1",
        run: () => this.appZoom100(),
      },
    ];
    const groups: MenuItem[][] = [];
    if (sel.length === 0) {
      // Nothing under the pointer: the clipboard and the view are the
      // only things a right-click on the paper can mean.
      groups.push([pasteRow], canvasRows);
    } else {
      groups.push([
        copyRow("Cut", true),
        copyRow("Copy", false),
        pasteRow,
        {
          label: "Duplicate",
          icon: APP_MENU_ICONS.duplicate,
          kbd: "Ctrl+D",
          run: () => {
            this.appDuplicate();
          },
        },
      ]);
      groups.push([
        {
          label: "Delete",
          icon: APP_MENU_ICONS.delete,
          kbd: "Delete",
          run: () => {
            this.appDeleteSelection();
          },
        },
      ]);
      groups.push([
        {
          label: "Group",
          icon: APP_MENU_ICONS.group,
          kbd: "Ctrl+G",
          disabled:
            sel.length > 1 ? undefined : "Select two or more shapes to group",
          run: () => this.appGroup(),
        },
        {
          label: "Ungroup",
          icon: APP_MENU_ICONS.ungroup,
          kbd: "Ctrl+Shift+G",
          disabled: aGroup ? undefined : "Select a group to ungroup",
          run: () => this.appUngroup(),
        },
      ]);
      const order: Array<[string, string, (el: SVGElement) => void]> = [
        ["Bring to front", "to-front", zToFront],
        ["Raise one step", "forward", zUp],
        ["Lower one step", "backward", zDown],
        ["Send to back", "to-back", zToBack],
      ];
      groups.push(
        order.map(([label, icon, op]) => ({
          label,
          icon: APP_MENU_ICONS[icon as keyof typeof APP_MENU_ICONS],
          run: () => {
            this.appZOrder(op, "reorder SVG shapes");
          },
        })),
      );
      const turns: Array<[string, string, (box: Box) => void, string]> = [
        [
          "Rotate 90° anticlockwise",
          "rotate-left",
          (b) => rotateEls(sel, -90, b),
          "rotate SVG shapes",
        ],
        [
          "Rotate 90° clockwise",
          "rotate-right",
          (b) => rotateEls(sel, 90, b),
          "rotate SVG shapes",
        ],
        [
          "Flip horizontally",
          "flip-x",
          (b) => flipEls(sel, "x", b),
          "flip SVG shapes",
        ],
        [
          "Flip vertically",
          "flip-y",
          (b) => flipEls(sel, "y", b),
          "flip SVG shapes",
        ],
      ];
      groups.push(
        turns.map(([label, icon, op, commit]) => ({
          label,
          icon: APP_MENU_ICONS[icon as keyof typeof APP_MENU_ICONS],
          run: () => {
            this.appTransform(op, commit);
          },
        })),
      );
      groups.push(canvasRows);
    }
    this.openMenuAt({
      root: overlay,
      x: ev.clientX,
      y: ev.clientY,
      label: "Drawing menu",
      className: "folio-menu folio-app-menu",
      groups,
    });
  }

  /** The palette's clipboard steps for the app's shapes (AGENTS.md:
   * the palette is the menu): the same three Ctrl+C/X/V take. */
  svgAppClipboard(op: "copy" | "cut" | "paste"): string | null {
    if (!this.app || !this.appSvg()) {
      return "Open a drawing full-screen first (search 'drawing full-screen')";
    }
    if (op === "paste") {
      return this.appPaste()
        ? null
        : "Copy a shape first (Ctrl+C), or paste SVG from the system clipboard (Ctrl+V)";
    }
    return this.appCopy(op === "cut") ? null : "Select a shape first";
  }

  /** Double-click a text shape: edit its string in place (Enter
   * commits, Esc cancels - the input is host UI, never markup). */
  private appTextEdit(el: SVGElement): void {
    const vp = this.appViewport();
    const svg = this.appSvg();
    if (!vp || !svg) return;
    const r = el.getBoundingClientRect();
    const vr = vp.getBoundingClientRect();
    const input = document.createElement("input");
    input.className = "folio-svgapp-text-input";
    const ownText = (): string =>
      Array.from(el.childNodes)
        .filter((n): n is Text => n.nodeType === 3)
        .map((n) => n.data)
        .join("");
    input.value = ownText();
    input.style.left = `${String(r.left - vr.left)}px`;
    input.style.top = `${String(r.top - vr.top)}px`;
    input.style.width = `${String(Math.max(r.width, 80))}px`;
    input.style.fontSize = `${String(Math.max(12, Math.round(r.height || 16)))}px`;
    let done = false;
    const close = (commit: boolean): void => {
      if (done) return;
      done = true;
      input.remove();
      if (commit && input.value !== ownText()) {
        el.textContent = input.value;
        this.appCommit("edit SVG text");
      }
      this.svgApp?.focus();
    };
    input.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") {
        ev.preventDefault();
        close(true);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        close(false);
      }
    });
    input.addEventListener("blur", () => close(true));
    vp.appendChild(input);
    input.focus();
    input.select();
  }

  /** The app's keyboard: Esc closes; arrows nudge, Delete removes,
   * Ctrl+D duplicates, Ctrl+A selects all; the tool keys switch
   * tools. Every handled key is stopped - never the document's. */
  private appKey(ev: KeyboardEvent): void {
    const st = this.app;
    if (!st) return;
    // Esc closes the menu first: it is the most transient thing on
    // screen, and closing the whole app under it would lose the place.
    if (this.menu && ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      this.closeMenu();
      return;
    }
    const inField = (ev.target as HTMLElement | null)?.closest?.(
      "input, select, textarea",
    );
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      // Esc cancels a draft in flight first; the second Esc closes.
      if (this.appDraft) {
        this.appDraft.el.remove();
        this.appDraft = null;
        this.appDrawSel();
        return;
      }
      this.closeSvgApp(true);
      return;
    }
    if (inField) return;
    if (ev.key === "Enter" && this.appDraft) {
      ev.preventDefault();
      ev.stopPropagation();
      this.appFinishDraft();
      return;
    }
    const svg = this.appSvg();
    if (ev.key === "Delete" || ev.key === "Backspace") {
      ev.preventDefault();
      ev.stopPropagation();
      this.appDeleteSelection();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === "d" || ev.key === "D")) {
      ev.preventDefault();
      ev.stopPropagation();
      this.appDuplicate();
      return;
    }
    if (
      (ev.ctrlKey || ev.metaKey) &&
      (ev.key === "z" || ev.key === "Z" || ev.key === "y" || ev.key === "Y")
    ) {
      // The overlay owns the keyboard while the app is open: undo and
      // redo the drawing's gestures (the document listener skips the
      // shadow tree).
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key.toLowerCase() === "y" || ev.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === "g" || ev.key === "G")) {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.shiftKey) this.appUngroup();
      else this.appGroup();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === "a" || ev.key === "A")) {
      ev.preventDefault();
      ev.stopPropagation();
      this.appSelectAll();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey) {
      const k = ev.key.toLowerCase();
      if (k === "c" || k === "x") {
        ev.preventDefault();
        ev.stopPropagation();
        if (!this.appCopy(k === "x")) this.appSay("Select a shape first");
        return;
      }
      if (k === "v") {
        // The app's own copy pastes here; with nothing copied the real
        // paste runs, and the system clipboard's SVG comes in through
        // the overlay's paste listener.
        if (this.appPaste()) {
          ev.preventDefault();
          ev.stopPropagation();
        }
        return;
      }
    }
    if (ev.key === " ") {
      // Hold space and drag: the app pans, whatever the tool (spec:
      // the view) - and space must never scroll the page behind it.
      ev.preventDefault();
      if (!this.appSpace) {
        this.appSpace = true;
        this.appCursor();
      }
      return;
    }
    const d: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = d[ev.key];
    if (move && st.sel.length > 0) {
      ev.preventDefault();
      ev.stopPropagation();
      const step = ev.shiftKey ? SVG_GRID : 1;
      moveEls(st.sel, move[0] * step, move[1] * step);
      if (svg) this.svgGrowPaper(svg, st.sel);
      this.appCommit("nudge an SVG shape");
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    // The zoom controls' keys: the same steps the head row's buttons
    // take, so the whole view is reachable without the mouse.
    if (ev.key === "+" || ev.key === "=") {
      ev.preventDefault();
      ev.stopPropagation();
      this.appZoom(1.25);
      return;
    }
    if (ev.key === "-" || ev.key === "_") {
      ev.preventDefault();
      ev.stopPropagation();
      this.appZoom(1 / 1.25);
      return;
    }
    if (ev.key === "0") {
      ev.preventDefault();
      ev.stopPropagation();
      this.appFit();
      return;
    }
    if (ev.key === "1") {
      ev.preventDefault();
      ev.stopPropagation();
      this.appZoom100();
      return;
    }
    const toolKey: Record<string, AppTool> = {
      v: "select",
      n: "node",
      r: "rect",
      c: "circle",
      e: "ellipse",
      l: "line",
      t: "text",
      b: "pen",
      p: "pencil",
      y: "polyline",
      o: "polygon",
      h: "hand",
    };
    const tool = toolKey[ev.key.toLowerCase()];
    if (tool) {
      ev.preventDefault();
      ev.stopPropagation();
      this.appSetTool(tool);
    }
  }

  /** Build the app's overlay: tool column, toolbar (zoom, snap,
   * z-order, close), the fill/stroke panel, the status line. */
  private buildSvgApp(): HTMLElement {
    const overlay = document.createElement("div");
    overlay.className = "folio-svgapp-overlay";
    overlay.hidden = true;
    overlay.contentEditable = "false";
    overlay.tabIndex = -1;
    overlay.addEventListener("keydown", (ev) => this.appKey(ev));
    overlay.addEventListener("keyup", (ev) => {
      if (ev.key !== " ") return;
      this.appSpace = false;
      this.appCursor();
    });
    // SVG copied from anywhere else: the app's own copy is handled on
    // the key itself (it keeps the drawing's markup exactly), so this
    // only sees the system clipboard.
    overlay.addEventListener("paste", (ev) => {
      if (!this.app) return;
      const text = ev.clipboardData?.getData("text/plain") ?? "";
      if (text.trim() === "") return;
      ev.preventDefault();
      this.appPaste([text]);
    });

    const panel = document.createElement("div");
    panel.className = "folio-svgapp-panel";

    const head = document.createElement("div");
    head.className = "folio-svgapp-head";
    const idWrap = document.createElement("div");
    idWrap.className = "folio-svgapp-id";
    const title = document.createElement("span");
    title.className = "folio-svgapp-title";
    const where = document.createElement("span");
    where.className = "folio-svgapp-where";
    idWrap.append(title, where);
    head.appendChild(idWrap);

    const tools = document.createElement("span");
    tools.className = "folio-svgapp-tools";
    // One drawing language for the whole tool row: a 16-unit box,
    // 1.5 stroke, round joins, nothing filled - so the shapes' icons
    // read as outlines (what they draw) and a curve reads as a curve.
    const TOOL_ICON: Record<AppTool, string> = {
      select:
        '<path d="M4 2.5l8 5.6-3.4.6 1.8 4-1.6.7-1.8-4-2.6 2.4z" stroke-linejoin="round"/>',
      node: '<path d="M4 12c3-0.2 5-1.4 6-3s1.4-3.6 1.6-6"/><rect x="1.6" y="10.4" width="3.2" height="3.2" rx=".6"/><rect x="10.2" y="1.6" width="3.2" height="3.2" rx=".6"/>',
      rect: '<rect x="2.5" y="4.5" width="11" height="7" rx="1.2"/>',
      circle: '<circle cx="8" cy="8" r="5.4"/>',
      ellipse: '<ellipse cx="8" cy="8" rx="6.4" ry="4.2"/>',
      line: '<path d="M3 13L13 3"/>',
      text: '<path d="M3.5 4.5h9M8 4.5V13" stroke-linecap="round"/>',
      pen: '<path d="M2.6 13.4l1-3.6 6.6-6.6 2.6 2.6-6.6 6.6z" stroke-linejoin="round"/><path d="M9.4 3.6l2.6 2.6"/>',
      pencil:
        '<path d="M2.6 13.4l.7-3 7-7 2.3 2.3-7 7z" stroke-linejoin="round"/><path d="M9.3 4.4l2.3 2.3"/>',
      polyline:
        '<path d="M2.5 12.5L6 5.5l4 4.5 3.5-6.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="2.5" cy="12.5" r="1.1"/><circle cx="13.5" cy="3.5" r="1.1"/>',
      polygon:
        '<path d="M8 2.6l5.3 3.6-2 6.2h-6.6l-2-6.2z" stroke-linejoin="round"/>',
      hand: '<path d="M6 8.6V4.7a1.1 1.1 0 0 1 2.2 0v3.6m0-1V3.4a1.1 1.1 0 0 1 2.2 0v4.9m0-1.6V5.2a1.1 1.1 0 0 1 2.2 0v4.6c0 2.3-1.8 4.2-4.1 4.2h-1.2c-1.4 0-2.7-.8-3.3-2.1L3.4 9.9a1.1 1.1 0 0 1 1.9-1.2l.7 1.2" stroke-linecap="round" stroke-linejoin="round"/>',
    };
    const TOOL_NAME: Record<AppTool, string> = {
      select: "Select (V) - click, marquee, drag, handles",
      node: "Node (N) - edit a path's points and handles",
      rect: "Rectangle (R) - drag to draw",
      circle: "Circle (C) - drag to draw",
      ellipse: "Ellipse (E) - drag to draw",
      line: "Line (L) - drag to draw",
      text: "Text (T) - click to place, double-click to edit",
      pen: "Pen (B) - click nodes, drag for curve handles; Enter ends",
      pencil: "Pencil (P) - drag freehand",
      polyline: "Polyline (Y) - click each vertex; Enter ends",
      polygon: "Polygon (O) - click each vertex; Enter ends, closes",
      hand: "Pan (H) - drag the canvas",
    };
    for (const tool of APP_TOOLS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "folio-svgapp-tool";
      b.dataset.appTool = tool;
      b.title = TOOL_NAME[tool];
      b.setAttribute("aria-label", TOOL_NAME[tool]);
      b.setAttribute("aria-pressed", "false");
      b.appendChild(iconSvg(TOOL_ICON[tool]));
      b.addEventListener("click", () => this.appSetTool(tool));
      tools.appendChild(b);
    }
    head.appendChild(tools);

    const zoom = document.createElement("span");
    zoom.className = "folio-svgapp-zoom";
    const zoomOut = document.createElement("button");
    zoomOut.type = "button";
    zoomOut.className = "folio-svgapp-zbtn";
    zoomOut.textContent = "\u2212";
    zoomOut.title = "Zoom out";
    zoomOut.setAttribute("aria-label", "Zoom out");
    zoomOut.addEventListener("click", () => this.appZoom(1 / 1.25));
    const zoomVal = document.createElement("span");
    zoomVal.className = "folio-svgapp-zoomval";
    zoomVal.textContent = "100%";
    const zoomIn = document.createElement("button");
    zoomIn.type = "button";
    zoomIn.className = "folio-svgapp-zbtn";
    zoomIn.textContent = "+";
    zoomIn.title = "Zoom in";
    zoomIn.setAttribute("aria-label", "Zoom in");
    zoomIn.addEventListener("click", () => this.appZoom(1.25));
    const zoomFit = document.createElement("button");
    zoomFit.type = "button";
    zoomFit.className = "folio-svgapp-zbtn folio-svgapp-zfit";
    zoomFit.title = "Zoom to fit the canvas";
    zoomFit.setAttribute("aria-label", "Zoom to fit");
    zoomFit.appendChild(
      iconSvg(
        '<path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" stroke-linecap="round"/>',
      ),
    );
    zoomFit.addEventListener("click", () => this.appFit());
    const zoom100 = document.createElement("button");
    zoom100.type = "button";
    zoom100.className = "folio-svgapp-zbtn folio-svgapp-z100";
    zoom100.textContent = "100%";
    zoom100.title = "Zoom to 100% (centered on the canvas)";
    zoom100.setAttribute("aria-label", "Zoom to 100 percent");
    zoom100.addEventListener("click", () => this.appZoom100());
    zoom.append(zoomOut, zoomVal, zoomIn, zoomFit, zoom100);
    head.appendChild(zoom);

    const snapBtn = document.createElement("button");
    snapBtn.type = "button";
    snapBtn.className = "folio-svgapp-tool folio-svgapp-snap";
    snapBtn.title = "Snap to the 8-unit grid (drags, draws, nudges with Shift)";
    snapBtn.setAttribute("aria-label", "Snap to grid");
    snapBtn.setAttribute("aria-pressed", "true");
    snapBtn.appendChild(
      iconSvg(
        '<path d="M2 5.5h12M2 8.5h12M2 11.5h12M5.5 2v12M8.5 2v12M11.5 2v12"/>',
      ),
    );
    snapBtn.addEventListener("click", () => {
      if (!this.app) return;
      this.app.snapOn = !this.app.snapOn;
      this.appSyncTools();
    });
    head.appendChild(snapBtn);

    const zorder = document.createElement("span");
    zorder.className = "folio-svgapp-zorder";
    const Z: Array<[string, string, (el: SVGElement) => void]> = [
      ["front", "Bring to front", (el) => zToFront(el)],
      ["up", "Raise one step", (el) => zUp(el)],
      ["down", "Lower one step", (el) => zDown(el)],
      ["back", "Send to back", (el) => zToBack(el)],
    ];
    const Z_ICON: Record<string, string> = {
      front: '<path d="M8 2v8M5 5l3-3 3 3"/><path d="M4 13.5h8"/>',
      up: '<path d="M8 3v9M5 6l3-3 3 3"/>',
      down: '<path d="M8 13V4M5 10l3 3 3-3"/>',
      back: '<path d="M8 14V6M5 11l3 3 3-3"/><path d="M4 2.5h8"/>',
    };
    for (const [name, tip, op] of Z) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "folio-svgapp-tool";
      b.dataset.appZ = name;
      b.title = tip;
      b.setAttribute("aria-label", tip);
      b.appendChild(iconSvg(Z_ICON[name] ?? ""));
      b.addEventListener("click", () => {
        this.appZOrder(op, "reorder SVG shapes");
      });
      zorder.appendChild(b);
    }
    head.appendChild(zorder);

    // The host's undo/redo sit behind the overlay, so the head row
    // carries the same pair (spec: docs/specs/svg-app.md).
    const hist = document.createElement("span");
    hist.className = "folio-svgapp-hist";
    const HIST: Array<[string, string, () => boolean]> = [
      ["undo", "Undo (Ctrl+Z)", () => this.undo()],
      ["redo", "Redo (Ctrl+Shift+Z)", () => this.redo()],
    ];
    const HIST_ICON: Record<string, string> = {
      undo: '<path d="M3.5 7h6a3 3 0 1 1 0 6H6" stroke-linecap="round"/><path d="M6 4L3.5 7 6 10" stroke-linecap="round" stroke-linejoin="round"/>',
      redo: '<path d="M12.5 7h-6a3 3 0 1 0 0 6H10" stroke-linecap="round"/><path d="M10 4l2.5 3L10 10" stroke-linecap="round" stroke-linejoin="round"/>',
    };
    for (const [name, tip, op] of HIST) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `folio-svgapp-tool folio-svgapp-${name}`;
      b.title = tip;
      b.setAttribute("aria-label", name === "undo" ? "Undo" : "Redo");
      b.disabled = true;
      b.appendChild(iconSvg(HIST_ICON[name] ?? ""));
      b.addEventListener("click", () => {
        op();
      });
      hist.appendChild(b);
    }
    head.appendChild(hist);

    const done = document.createElement("button");
    done.type = "button";
    done.className = "folio-svgapp-done";
    done.textContent = "\u2715";
    done.title = "Close the drawing app and return to the drawing (Esc)";
    done.setAttribute("aria-label", "Back to document");
    done.addEventListener("click", () => this.closeSvgApp(true));
    head.appendChild(done);
    panel.appendChild(head);

    const body = document.createElement("div");
    body.className = "folio-svgapp-body";
    const vp = document.createElement("div");
    vp.className = "folio-svgapp-viewport";
    vp.addEventListener("pointerdown", (ev) => this.appDown(ev));
    vp.addEventListener("contextmenu", (ev) => this.openAppMenu(ev));
    vp.addEventListener("dblclick", (ev) => {
      const st = this.app;
      if (!st) return;
      // A draft in flight ends on double-click (pen, polyline, polygon).
      if (this.appDraft) {
        ev.preventDefault();
        this.appFinishDraft();
        return;
      }
      const svg = this.appSvg();
      if (st.tool === "node" && svg) {
        // Double-click a selected path's (or polygon's) edge: split
        // the nearest segment at the click.
        const sel = st.sel.length === 1 ? st.sel[0] : null;
        if (sel && isNodeEditable(sel)) {
          ev.preventDefault();
          this.appNodeSplit(sel, this.svgPt(svg, ev.clientX, ev.clientY));
        }
        return;
      }
      if (st.tool !== "select") return;
      const t = ev.target;
      if (
        t instanceof SVGElement &&
        t.localName === "text" &&
        !t.hasAttribute("data-svg-edit")
      ) {
        ev.preventDefault();
        this.appTextEdit(t);
      }
    });
    vp.addEventListener(
      "wheel",
      (ev) => {
        ev.preventDefault();
        const st = this.app;
        const v = this.appViewport();
        if (!st || !v) return;
        const r = v.getBoundingClientRect();
        st.view = zoomAt(
          st.view,
          ev.clientX - r.left,
          ev.clientY - r.top,
          ev.deltaY < 0 ? 1.25 : 1 / 1.25,
        );
        this.appApplyView();
      },
      { passive: false },
    );
    vp.addEventListener("pointermove", (ev) => {
      const st = this.app;
      const svg = this.appSvg();
      if (!st || !svg) return;
      const p = this.svgPt(svg, ev.clientX, ev.clientY);
      this.appStatus(p);
    });
    body.appendChild(vp);

    // The fill/stroke panel: theme tokens AND a free colour choice
    // (spec: docs/specs/svg-app.md - the app may write literal
    // colors; the in-place editor's swatches stay token-only).
    const side = document.createElement("aside");
    side.className = "folio-svgapp-side";
    for (const [labelText, attr, colorCls] of [
      ["Fill", "fill", "folio-svgapp-fill-color"],
      ["Stroke", "stroke", "folio-svgapp-stroke-color"],
    ] as const) {
      const group = document.createElement("div");
      group.className = "folio-svgapp-paint";
      const lab = document.createElement("span");
      lab.className = "folio-svgapp-plabel";
      lab.textContent = `${labelText}:`;
      group.appendChild(lab);
      for (const [token, value] of APP_TOKENS) {
        const s = document.createElement("button");
        s.type = "button";
        s.className = "svg-swatch";
        s.dataset.appPaint = attr;
        s.dataset.token = token;
        s.dataset.value = value;
        s.title = `${labelText}: ${token} (a theme colour)`;
        s.style.background = value;
        s.addEventListener("click", () => {
          if (!this.app || this.app.sel.length === 0) return;
          setPaint(this.app.sel, attr, value);
          this.appCommit("recolor an SVG shape");
        });
        group.appendChild(s);
      }
      const color = document.createElement("input");
      color.type = "color";
      color.className = colorCls;
      color.title = `${labelText}: any colour you choose`;
      color.setAttribute("aria-label", `${labelText} colour`);
      color.addEventListener("change", () => {
        if (!this.app || this.app.sel.length === 0) return;
        setPaint(this.app.sel, attr, color.value);
        this.appCommit("recolor an SVG shape");
      });
      group.appendChild(color);
      const none = document.createElement("button");
      none.type = "button";
      none.className = "svg-swatch none folio-svgapp-none";
      none.dataset.appPaint = attr;
      none.title = `${labelText}: none`;
      none.setAttribute("aria-label", `${labelText} none`);
      none.addEventListener("click", () => {
        if (!this.app || this.app.sel.length === 0) return;
        setPaint(this.app.sel, attr, null);
        this.appCommit("recolor an SVG shape");
      });
      group.appendChild(none);
      side.appendChild(group);
    }
    const widthWrap = document.createElement("div");
    widthWrap.className = "folio-svgapp-paint";
    const wlab = document.createElement("span");
    wlab.className = "folio-svgapp-plabel";
    wlab.textContent = "Stroke width:";
    const width = document.createElement("input");
    width.type = "number";
    width.className = "folio-svgapp-width";
    width.min = "0";
    width.step = "0.5";
    width.title = "Stroke width of the selection";
    width.setAttribute("aria-label", "Stroke width");
    width.addEventListener("change", () => {
      if (!this.app || this.app.sel.length === 0) return;
      const v = Number(width.value);
      for (const el of this.app.sel) {
        if (Number.isFinite(v) && v > 0)
          el.setAttribute("stroke-width", num(v));
        else el.removeAttribute("stroke-width");
      }
      this.appCommit("set SVG stroke width");
    });
    widthWrap.append(wlab, width);
    side.appendChild(widthWrap);

    // A linear-gradient fill: two chosen colors become a gradient in
    // defs and the selection's fill points at it.
    const gradWrap = document.createElement("div");
    gradWrap.className = "folio-svgapp-paint";
    const gradBtn = document.createElement("button");
    gradBtn.type = "button";
    gradBtn.className = "folio-svgapp-gradbtn";
    gradBtn.textContent = "Linear gradient";
    gradBtn.title =
      "Fill the selection with a linear gradient between the two colors";
    const c2 = document.createElement("input");
    c2.type = "color";
    c2.className = "folio-svgapp-fill-color2";
    c2.value = "#ffffff";
    c2.title = "Gradient end color";
    c2.setAttribute("aria-label", "Gradient end color");
    gradBtn.addEventListener("click", () => {
      const st = this.app;
      const svg = this.appSvg();
      if (!st || !svg || st.sel.length === 0) return;
      const c1 =
        this.svgApp?.querySelector<HTMLInputElement>(".folio-svgapp-fill-color")
          ?.value ?? "#000000";
      const id = uniqueId(svg, "folio-grad");
      makeLinearGradient(svg, id, c1, c2.value);
      setPaint(st.sel, "fill", `url(#${id})`);
      this.appCommit("fill with a gradient");
    });
    gradWrap.append(gradBtn, c2);
    side.appendChild(gradWrap);

    // Arrowheads: a marker in defs, referenced by marker-end.
    const markerWrap = document.createElement("div");
    markerWrap.className = "folio-svgapp-paint";
    const mLab = document.createElement("span");
    mLab.className = "folio-svgapp-plabel";
    mLab.textContent = "Marker end:";
    const marker = document.createElement("select");
    marker.className = "folio-svgapp-marker";
    marker.title = "Arrowhead at the end of the selection's strokes";
    marker.setAttribute("aria-label", "Marker at stroke end");
    for (const [value, label] of [
      ["none", "none"],
      ["arrow", "arrow"],
    ] as const) {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      marker.appendChild(opt);
    }
    marker.addEventListener("change", () => {
      const st = this.app;
      const svg = this.appSvg();
      if (!st || !svg || st.sel.length === 0) return;
      if (marker.value === "none") {
        for (const el of st.sel) el.removeAttribute("marker-end");
      } else {
        const stroke = st.sel[0]?.getAttribute("stroke") ?? "var(--folio-ink)";
        const id = `folio-arrow-${stroke.replace(/[^a-z0-9]/gi, "")}`;
        makeMarker(svg, id, stroke);
        for (const el of st.sel) el.setAttribute("marker-end", `url(#${id})`);
      }
      this.appCommit("set SVG marker");
    });
    markerWrap.append(mLab, marker);
    side.appendChild(markerWrap);

    // The non-destructive booleans (spec: svg-app.md, phase 3): with
    // exactly two shapes selected, intersect clips the first with the
    // second, subtract masks the first with the second removed.
    const combineWrap = document.createElement("div");
    combineWrap.className = "folio-svgapp-paint folio-svgapp-combine";
    const combineBtn = (label: string, tip: string, op: () => void): void => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "folio-svgapp-combinebtn";
      b.textContent = label;
      b.title = tip;
      b.addEventListener("click", op);
      combineWrap.appendChild(b);
    };
    combineBtn("Intersect", "Clip the first shape with the second", () => {
      const st = this.app;
      const svg = this.appSvg();
      if (!st || !svg || st.sel.length !== 2) return;
      const [a, b] = st.sel;
      if (!a || !b) return;
      intersectShapes(svg, a, b);
      st.sel = [a];
      this.appCommit("intersect SVG shapes");
    });
    combineBtn("Subtract", "Remove the second shape from the first", () => {
      const st = this.app;
      const svg = this.appSvg();
      if (!st || !svg || st.sel.length !== 2) return;
      const [a, b] = st.sel;
      if (!a || !b) return;
      subtractShapes(svg, a, b, viewBoxOf(svg));
      st.sel = [a];
      this.appCommit("subtract SVG shapes");
    });
    side.appendChild(combineWrap);

    // Transform: rotate and flip the selection (the same buttons the
    // figure's bar carries - one implementation, both homes). The
    // layers panel that used to sit here listed every top-level group
    // as a "layer", which read as a feature SVG does not have; it
    // returns when layers have a model of their own (spec:
    // svg-app.md, "Layers").
    const transformWrap = document.createElement("div");
    transformWrap.className = "folio-svgapp-paint folio-svgapp-transform";
    const tLab = document.createElement("span");
    tLab.className = "folio-svgapp-plabel";
    tLab.textContent = "Transform:";
    transformWrap.appendChild(tLab);
    transformWrap.append(
      ...this.svgTransformButtons({
        els: () => this.app?.sel ?? [],
        commit: (label) => this.appCommit(label),
      }),
    );
    side.appendChild(transformWrap);
    body.appendChild(side);
    panel.appendChild(body);

    const status = document.createElement("div");
    status.className = "folio-svgapp-status";
    panel.appendChild(status);

    overlay.appendChild(panel);
    return overlay;
  }

  /* --- Diagram editors (spec: docs/specs/diagram-editors.md) --- */

  /** The figure whose flowchart is open in the structure editor. */
  private diagramEdit: HTMLElement | null = null;
  private diagramSel: {
    kind: "node" | "edge";
    id: string;
    to: string | null;
  } | null = null;
  private diagramOutside: (() => void) | null = null;
  /** Which row the bar is showing (a diagram's rows are edited one at
   * a time - the bar is one line). */
  private diagramRow = 0;

  /** The palette's "Edit the selected diagram": the flowchart at
   * the caret (or the diagram last clicked) opens in the editor. */
  editDiagramDrawing(): string | null {
    const figure = this.diagramAtCaret();
    if (!figure) {
      return "Click a diagram first (or insert one: search 'mermaid')";
    }
    // The tools live in the bar, so the palette opens the bar - the
    // context follows it (there is no mode to enter).
    const bar = this.barOf(figure);
    if (bar) bar.hidden = false;
    this.diagramToolsState(figure);
    // A rows diagram has its tools in the bar now: opening it is the
    // whole answer, so there is nothing to report.
    return this.diagramRowSpec(figure) ? null : this.diagramEditWhy(figure);
  }

  /** The diagram at the caret - or the one last clicked, since a click
   * inside the picture puts the caret on the figure itself. */
  private diagramAtCaret(): HTMLElement | null {
    const at = this.caretPoint()?.node ?? null;
    const el = at instanceof Element ? at : (at?.parentElement ?? null);
    const figure =
      el?.closest<HTMLElement>("figure.folio-diagram") ??
      (this.lastBlock?.matches("figure.folio-diagram") ? this.lastBlock : null);
    return figure?.isConnected ? figure : null;
  }

  /** The palette's "Add a row to the diagram": a row of the diagram's
   * own type, after its last one. */
  addDiagramRow(): string | null {
    const figure = this.diagramAtCaret();
    if (!figure) {
      return "Click a diagram first (or insert one: search 'mermaid')";
    }
    const spec = this.diagramRowSpec(figure);
    if (!spec) {
      return (
        this.diagramEditWhy(figure) ??
        "A flowchart is edited in its picture - its nodes are the rows"
      );
    }
    const block = this.diagramBlock(figure);
    const type = block ? diagramTypeOf(block.diagram.text) : null;
    if (!block || !type) return "This diagram has no tools yet";
    const res = addDiagramRow(block.diagram.text, type, this.todayIso());
    if (res.line < 0) return `A ${spec.one} could not be added here`;
    this.diagramRow = diagramRows(block.diagram.text, type).filter(
      (r) => r.line < res.line,
    ).length;
    const bar = this.barOf(figure);
    if (bar) bar.hidden = false;
    this.diagramTextOp(figure, `add a ${spec.one}`, () => res.text);
    return null;
  }

  /** The palette's "Delete the row the diagram's bar shows". */
  deleteDiagramRow(): string | null {
    const figure = this.diagramAtCaret();
    if (!figure) {
      return "Click a diagram first (or insert one: search 'mermaid')";
    }
    const spec = this.diagramRowSpec(figure);
    const block = this.diagramBlock(figure);
    const type = block ? diagramTypeOf(block.diagram.text) : null;
    if (!spec) {
      return (
        this.diagramEditWhy(figure) ??
        "A flowchart is edited in its picture - select a node and press Delete"
      );
    }
    if (!block || !type) return "This diagram has no tools yet";
    const rows = diagramRows(block.diagram.text, type);
    const row = rows[this.diagramRow];
    if (!row) return `This diagram has no ${spec.many} to delete`;
    const bar = this.barOf(figure);
    if (bar) bar.hidden = false;
    this.diagramTextOp(figure, `remove a ${spec.one}`, (t) =>
      removeDiagramRow(t, type, row.line),
    );
    return null;
  }

  /* --- The full-screen diagram app (spec: docs/specs/diagram-app.md) --- */

  /**
   * Open a diagram full-screen: a viewport-owning overlay in the
   * shadow root, like the dataset browser and the drawing app - the
   * same "document cites, app explores" split. The surface is the SAME
   * figure the page holds: its bar (the type picker, the gestures, the
   * rows), its picture, and its source pane as a column beside it. No
   * second editor exists, so every gesture keeps its one-undo-step
   * contract and the page's figure catches up when the app closes.
   */
  openDiagramApp(blockIndex: number): void {
    const block = this.doc?.blocks[blockIndex];
    if (!block || block.kind !== "diagram") return;
    let overlay = this.diagramApp;
    if (overlay === null || this.shadowRoot?.contains(overlay) !== true) {
      overlay = this.buildDiagramApp();
      this.diagramApp = overlay;
      this.shadowRoot?.appendChild(overlay);
    }
    // One diagram at a time: leaving the old session first keeps the
    // gestures pointed at the figure on screen.
    if (this.diagramEdit && this.diagramEdit !== this.diagramAppFigure())
      this.exitDiagramEdit();
    const figure = this.diagramAppMount(blockIndex);
    if (!figure) return;
    this.diagramAppIndex = blockIndex;
    overlay.hidden = false;
    const title = overlay.querySelector<HTMLElement>(".dapp-title");
    if (title) {
      const type = diagramTypeOf(block.diagram.text);
      const label = type
        ? (DIAGRAM_TYPES.find((t) => t.id === type)?.label ?? type)
        : "As written";
      title.textContent = `Diagram - ${label}`;
    }
    this.enterDiagramEdit(figure);
    // enterDiagramEdit draws when the picture has gestures; a type
    // edited as rows still needs its first picture here.
    if (this.diagramEditWhy(figure) !== null) void this.drawDiagram(figure);
    overlay.focus();
  }

  /** The palette's "Open the selected diagram full-screen". */
  openDiagramAppAtCaret(): string | null {
    const figure = this.diagramAtCaret();
    if (!figure) {
      return "Click a diagram first (or insert one: search 'mermaid')";
    }
    if (this.diagramApp?.contains(figure) === true) {
      return "This diagram is already open full-screen";
    }
    this.openDiagramApp(Number(figure.dataset.blockIndex ?? "-1"));
    return null;
  }

  /** Close the app; with returnToDocument, land on the diagram's
   * figure (the way back the other apps take). Closing also redraws
   * that figure: the edits made in the app are the document's. */
  private closeDiagramApp(returnToDocument = false): void {
    const overlay = this.diagramApp;
    if (!overlay) return;
    const index = this.diagramAppIndex;
    this.diagramAppIndex = -1;
    if (this.diagramEdit === this.diagramAppFigure()) this.exitDiagramEdit();
    overlay.hidden = true;
    this.diagramApp?.querySelector(".dapp-body")?.replaceChildren();
    if (!returnToDocument) return;
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const el =
      index >= 0
        ? (host?.children[index] as HTMLElement | undefined)
        : undefined;
    const page = el?.matches("figure.folio-diagram") === true ? el : null;
    if (page) {
      // The page's pane and picture are the document's: the app's
      // edits are theirs, so they catch up on the way out.
      this.diagramSyncSource(page);
      void this.drawDiagram(page);
    }
    if (!host || !el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    this.holdReveal(host, el);
  }

  /** The app's skeleton: chrome row, the body the figure mounts into,
   * and a status line that says how to leave. */
  private buildDiagramApp(): HTMLElement {
    const app = document.createElement("div");
    app.className = "folio-diagram-app";
    app.hidden = true;
    app.tabIndex = -1;
    app.setAttribute("role", "dialog");
    app.setAttribute("aria-label", "Diagram editor");
    const top = document.createElement("div");
    top.className = "dapp-top";
    const title = document.createElement("span");
    title.className = "dapp-title";
    top.appendChild(title);
    const close = document.createElement("button");
    close.type = "button";
    close.className = "dapp-close";
    close.title = "Close the diagram editor (Esc) - the document is behind it";
    close.setAttribute("aria-label", "Close the diagram editor");
    close.textContent = "\u2715";
    close.addEventListener("click", () => {
      this.closeDiagramApp(true);
    });
    top.appendChild(close);
    app.appendChild(top);
    const body = document.createElement("div");
    body.className = "dapp-body";
    app.appendChild(body);
    const status = document.createElement("div");
    status.className = "dapp-status";
    status.textContent =
      "Esc closes the editor; every change is one undo step and lands in the document";
    app.appendChild(status);
    // Esc anywhere in the app leaves early - the one inspector
    // contract, with the panel's own promise kept: nothing to press
    // twice. The app's own listener runs before the host's.
    app.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      this.closeDiagramApp(true);
    });
    return app;
  }

  /** The app's figure, wearing exactly what the page's figure wears:
   * the bar (built by the same builder), the picture holder, and the
   * editable source pane. The bar stays in the app - its morph is the
   * page's, and the panel it morphs into is behind the app. */
  private diagramAppFigure(): HTMLElement | null {
    return (
      this.diagramApp?.querySelector<HTMLElement>("figure.folio-diagram") ??
      null
    );
  }

  /** Mount the block's figure into the app: the same DOM the page's
   * render builds, so nothing here is a second editor. */
  private diagramAppMount(blockIndex: number): HTMLElement | null {
    const block = this.doc?.blocks[blockIndex];
    const body = this.diagramApp?.querySelector<HTMLElement>(".dapp-body");
    if (!block || block.kind !== "diagram" || !body) return null;
    this.diagramAppFigure()?.remove();
    const figure = document.createElement("figure");
    figure.className = "folio-diagram dapp-figure";
    figure.dataset.diagramId = block.diagram.id;
    figure.contentEditable = "false";
    figure.tabIndex = -1;
    const bar = this.buildDiagramInspector(figure);
    // The page's bar morphs into the host's sub-bar; this one is the
    // app's own furniture and stays where the reader sees it.
    delete bar.dataset.inspectorMode;
    // There is nothing to open from inside the app: its door is the
    // page's bar (the reader is already here).
    bar.querySelector(".diagram-app-open")?.remove();
    figure.appendChild(bar);
    const holder = document.createElement("div");
    holder.className = "diagram-holder";
    // A press on the picture arms the gestures and takes the keyboard
    // (Delete acts on the selection, never on the block).
    holder.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      figure.focus({ preventScroll: true });
    });
    figure.appendChild(holder);
    // The source: a TEXTAREA, not the page's contenteditable pre. It
    // sits outside the article, and a shadow-root contenteditable is
    // where the engines disagree about carets and line breaks - a
    // textarea has native keys, selection, IME and undo everywhere, and
    // its value is the text exactly (spec: docs/specs/diagram-app.md).
    const ta = document.createElement("textarea");
    ta.className = "dapp-source";
    ta.spellcheck = false;
    ta.value = block.diagram.text;
    ta.title = "The diagram's mermaid source - type to change the picture";
    ta.setAttribute("aria-label", "Diagram source");
    const commit = (): void => {
      const b = this.diagramBlock(figure);
      if (!b || ta.value === b.diagram.text) return;
      b.diagram.text = ta.value;
      this.emitChange("edit the diagram's source");
      this.diagramToolsState(figure);
      void this.drawDiagram(figure);
    };
    ta.addEventListener("input", commit);
    // The pane owns its keys (native caret, native undo); only Esc (the
    // app's own way out) and the document's shortcuts pass through.
    ta.addEventListener("keydown", (ev) => {
      // Esc leaves from the pane too. The pane owns its keys, so it
      // answers the one key that is the surface's, not the text's.
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        this.closeDiagramApp(true);
        return;
      }
      if (ev.ctrlKey || ev.metaKey) return;
      ev.stopPropagation();
    });
    figure.appendChild(ta);
    body.replaceChildren(figure);
    bar.hidden = false;
    return figure;
  }

  private diagramBlock(
    figure: HTMLElement,
  ): Extract<DocBlock, { kind: "diagram" }> | null {
    const id = figure.dataset.diagramId;
    const block = this.doc?.blocks.find(
      (b) => b.kind === "diagram" && b.diagram.id === id,
    );
    return block && block.kind === "diagram" ? block : null;
  }

  /** Why this diagram has no structure gestures, or null when it has
   * them. A text-only diagram is still fully editable - its source is
   * on the page under the picture - so this is a note, not a refusal. */
  private diagramEditWhy(figure: HTMLElement): string | null {
    const block = this.diagramBlock(figure);
    if (!block) return "Click a diagram first";
    if (block.diagram.flow) {
      return "A flow diagram is bound to its edge table - edit its mermaid text";
    }
    if (!parseFlow(block.diagram.text)) {
      return "This diagram has no tools yet - edit the mermaid text below";
    }
    return null;
  }

  /** The toolset reflects what this picture can do: a flowchart gets
   * the gesture vocabulary, every other type gets its own ROWS, and a
   * diagram with neither (a flow bound to an edge table) keeps the
   * gestures disabled with the reason - never a button that lies about
   * being available, never an empty bar. */
  private diagramToolsState(figure: HTMLElement): void {
    const host = this.barOf(figure) ?? figure;
    const why = this.diagramEditWhy(figure);
    const spec = this.diagramRowSpec(figure);
    const flowTools = host.querySelector<HTMLElement>(".diagram-flow-tools");
    if (flowTools) {
      // Present (and disabled, with the reason) whenever no row editor
      // takes its place: only the flowchart's own cookies are hidden.
      flowTools.hidden = spec !== null;
      for (const btn of Array.from(
        flowTools.querySelectorAll<HTMLButtonElement>(".svg-tool"),
      )) {
        btn.disabled = why !== null;
      }
    }
    this.diagramRowState(host, figure, spec, why);
    this.diagramPickerState(host, figure);
  }

  /** The document's date, for a new gantt task with nothing to chain
   * onto (a task after another one says "after <id>" instead). */
  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  /** The rows this diagram is edited as, or null when it has gestures
   * (a flowchart) or is an edge table's animation. */
  private diagramRowSpec(figure: HTMLElement): RowSpec | null {
    const block = this.diagramBlock(figure);
    if (!block || block.diagram.flow) return null;
    const type = diagramTypeOf(block.diagram.text);
    return type ? rowSpec(type) : null;
  }

  /**
   * The rows editor: one row at a time, its own fields, plus a stepper
   * (the bar is one line - a pie of twenty slices must not become a
   * wall of inputs). Every field commits on blur/Enter as ONE undo
   * step, and the picture is the preview.
   */
  private diagramRowState(
    host: ParentNode,
    figure: HTMLElement,
    spec: RowSpec | null,
    why: string | null,
    focus?: string,
  ): void {
    const box = host.querySelector<HTMLElement>(".diagram-row-tools");
    if (!box) return;
    box.replaceChildren();
    const block = this.diagramBlock(figure);
    const type = block ? diagramTypeOf(block.diagram.text) : null;
    const rows = block && type ? diagramRows(block.diagram.text, type) : [];
    // The hint says what the bar does for THIS type, in its own words.
    const hint = host.querySelector<HTMLElement>(".diagram-edit-hint");
    if (hint) {
      hint.textContent = spec
        ? rows.length === 0
          ? `no ${spec.many} yet - + adds one; the source is under the picture`
          : `${rows.length} ${rows.length === 1 ? spec.one : spec.many} - edit them here; the source is under the picture`
        : (why ??
          "drag node to node to connect; double-click renames; Delete removes");
    }
    box.hidden = !spec;
    if (!spec || !block || !type) return;
    if (this.diagramRow > rows.length - 1) this.diagramRow = rows.length - 1;
    if (this.diagramRow < 0) this.diagramRow = 0;
    const row = rows[this.diagramRow];
    const step = (delta: number): void => {
      const next = this.diagramRow + delta;
      if (next < 0 || next > rows.length - 1) return;
      this.diagramRow = next;
      this.diagramRowState(host, figure, spec, why);
    };
    const stepper = (glyph: string, label: string, delta: number): void => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "insp-select svg-tool diagram-row-step";
      btn.textContent = glyph;
      btn.title = `${label} (${this.diagramRow + 1} of ${rows.length})`;
      btn.setAttribute("aria-label", label);
      btn.disabled = row === undefined || rows.length < 2;
      btn.addEventListener("click", () => step(delta));
      box.appendChild(btn);
    };
    stepper("\u2039", "Previous row", -1);
    const pos = document.createElement("span");
    pos.className = "diagram-row-pos";
    pos.textContent = `${row ? this.diagramRow + 1 : 0}/${rows.length}`;
    box.appendChild(pos);
    stepper("\u203a", "Next row", 1);
    if (row) {
      for (const f of spec.fields) {
        const inp = document.createElement("input");
        inp.className = "insp-select diagram-row-field";
        inp.type = f.kind === "number" ? "number" : "text";
        inp.value = row.values[f.key] ?? "";
        inp.title = `${f.label} of this ${spec.one}`;
        inp.setAttribute("aria-label", `${spec.one} ${f.label}`);
        inp.dataset.key = f.key;
        inp.style.width = `${f.width ?? 10}ch`;
        if (f.options?.length) {
          const listId = `${barId(box)}-${f.key}`;
          const list = document.createElement("datalist");
          list.id = listId;
          for (const o of f.options) {
            const opt = document.createElement("option");
            opt.value = o;
            list.appendChild(opt);
          }
          inp.setAttribute("list", listId);
          box.appendChild(list);
        }
        inp.addEventListener("change", () => {
          this.diagramTextOp(figure, `set the ${spec.one}'s ${f.label}`, (t) =>
            setRowField(t, type, row.line, f.key, inp.value),
          );
        });
        inp.addEventListener("keydown", (ev) => {
          // Enter commits without leaving the field: the bar keeps the
          // caret where the author put it.
          if (ev.key !== "Enter") return;
          ev.preventDefault();
          this.diagramTextOp(figure, `set the ${spec.one}'s ${f.label}`, (t) =>
            setRowField(t, type, row.line, f.key, inp.value),
          );
        });
        box.appendChild(inp);
        if (focus === f.key) inp.focus();
      }
    }
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "insp-select svg-tool diagram-row-add";
    addBtn.setAttribute("aria-label", `Add a ${spec.one}`);
    addBtn.title = `Add a ${spec.one}`;
    addBtn.appendChild(
      iconSvg('<path d="M8 3v10M3 8h10" stroke-linecap="round"/>'),
    );
    addBtn.addEventListener("click", () => {
      const res = addDiagramRow(block.diagram.text, type, this.todayIso());
      if (res.line < 0) return;
      // The new row's place in the list is what the stepper lands on.
      const before = diagramRows(block.diagram.text, type).filter(
        (r) => r.line < res.line,
      ).length;
      this.diagramRow = before;
      this.diagramTextOp(figure, `add a ${spec.one}`, () => res.text);
    });
    box.appendChild(addBtn);
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "insp-select svg-tool diagram-row-del";
    delBtn.setAttribute("aria-label", `Remove this ${spec.one}`);
    delBtn.title = `Remove this ${spec.one}`;
    delBtn.textContent = "\u2212";
    delBtn.disabled = row === undefined;
    delBtn.addEventListener("click", () => {
      if (!row) return;
      this.diagramTextOp(figure, `remove a ${spec.one}`, (t) =>
        removeDiagramRow(t, type, row.line),
      );
    });
    box.appendChild(delBtn);
  }

  /**
   * One edit of the mermaid text, from a bar field or button: the model
   * follows, the source pane on the page follows, and it is ONE undo
   * step - the same contract as the flowchart's gestures. */
  private diagramTextOp(
    figure: HTMLElement,
    label: string,
    fn: (text: string) => string,
  ): void {
    const block = this.diagramBlock(figure);
    if (!block) return;
    const text = fn(block.diagram.text);
    if (text === block.diagram.text) return;
    block.diagram.text = text;
    this.diagramSyncSource(figure);
    this.emitChange(label);
    this.diagramToolsState(figure);
    void this.drawDiagram(figure);
  }

  /**
   * The type picker follows the text: the block's own type is selected,
   * a grammar folio does not name reads "As written" (never the first
   * entry, which would claim the wrong thing), and the option goes when
   * the text gains a name again. A flow diagram IS its edge table's
   * animation: its type is not the author's to pick here.
   */
  private diagramPickerState(host: ParentNode, figure: HTMLElement): void {
    const picker = host.querySelector<HTMLSelectElement>(".diagram-type");
    if (!picker) return;
    const block = this.diagramBlock(figure);
    const current = diagramTypeOf(block?.diagram.text ?? "");
    const other = picker.querySelector<HTMLOptionElement>('option[value=""]');
    if (current === null) {
      if (!other) {
        const o = document.createElement("option");
        o.value = "";
        o.textContent = "As written";
        picker.prepend(o);
      }
      picker.value = "";
    } else {
      other?.remove();
      picker.value = current;
    }
    picker.disabled = block?.diagram.flow !== undefined;
  }

  /** The picture becomes a canvas of connectable, renamable nodes while
   * its bar is open - the one inspector contract, not a mode of its
   * own. The layout engine keeps the geometry: nothing here moves a
   * node. */
  private enterDiagramEdit(figure: HTMLElement): void {
    if (this.diagramEdit === figure) return;
    if (this.diagramEdit) this.exitDiagramEdit();
    const block = this.diagramBlock(figure);
    if (!block) return;
    this.diagramEdit = figure;
    this.diagramSel = null;
    this.diagramRow = 0;
    this.diagramToolsState(figure);
    // A picture with no gestures keeps no gesture look: the cursors
    // and the bar's editing state are the editable diagram's.
    if (this.diagramEditWhy(figure) !== null) return;
    figure.classList.add("diagram-editing");
    // The bar rides along (morphed into the sub-bar, the editing
    // state shows through the bar's own class there).
    this.barOf(figure)?.classList.add("diagram-editing");
    figure.focus();
    // The session ends with a click outside its figure, like every
    // inspector (and Esc, and the bar's Done). The morphed bar in
    // the slot is part of the figure (the hit-area rule).
    const onDoc = (ev: PointerEvent): void => {
      if (!figure.isConnected) {
        this.exitDiagramEdit();
        return;
      }
      if (!this.pressInside(figure, ev.composedPath() as EventTarget[])) {
        this.exitDiagramEdit();
      }
    };
    document.addEventListener("pointerdown", onDoc);
    this.diagramOutside?.();
    this.diagramOutside = (): void => {
      document.removeEventListener("pointerdown", onDoc);
    };
    // The direction button says the flow's own direction.
    const dirBtn = (this.barOf(figure) ?? figure).querySelector<HTMLElement>(
      ".diagram-edit-controls [data-dir]",
    );
    if (dirBtn) {
      const d = parseFlow(block.diagram.text)?.direction;
      dirBtn.textContent = d === "LR" || d === "RL" ? "LR" : "TD";
    }
    void this.drawDiagram(figure);
  }

  /** Leave: the overlays come off, the picture stays as rendered. */
  private exitDiagramEdit(): void {
    const figure = this.diagramEdit;
    this.diagramOutside?.();
    this.diagramOutside = null;
    this.diagramEdit = null;
    this.diagramSel = null;
    if (!figure) return;
    figure.classList.remove("diagram-editing");
    this.barOf(figure)?.classList.remove("diagram-editing");
    this.diagramStrip(figure);
  }

  /** The source pane on the page follows the model (it is part of the
   * figure, not a bar field). */
  private diagramSyncSource(figure: HTMLElement): void {
    const block = this.diagramBlock(figure);
    if (!block) return;
    const code = figure.querySelector<HTMLElement>(".diagram-source > code");
    if (code) code.textContent = block.diagram.text;
    // The full-screen app's pane is the same text: a gesture in the
    // picture shows there too - but never under the reader's caret,
    // which a rewritten value would send to the end.
    const pane = figure.querySelector<HTMLTextAreaElement>(".dapp-source");
    if (pane && pane !== this.shadowRoot?.activeElement)
      pane.value = block.diagram.text;
  }

  /**
   * Change the diagram's TYPE: the opener is rewritten, and when the
   * grammar differs the body becomes that type's starter - a sequence
   * cannot be converted into a pie, and half a conversion is a parse
   * error the reader has to clean up. One undo step, and the gestures
   * follow the new grammar (only flowcharts have any).
   */
  private diagramRetype(figure: HTMLElement, next: DiagramTypeId): void {
    const block = this.diagramBlock(figure);
    if (!block) return;
    const text = retypeDiagram(block.diagram.text, next);
    if (text === block.diagram.text) return;
    block.diagram.text = text;
    this.diagramSyncSource(figure);
    this.emitChange("change the diagram's type");
    this.diagramSel = null;
    this.diagramStrip(figure);
    this.diagramToolsState(figure);
    const editable = this.diagramEditWhy(figure) === null;
    figure.classList.toggle("diagram-editing", editable);
    this.barOf(figure)?.classList.toggle("diagram-editing", editable);
    void this.drawDiagram(figure);
  }

  /** One gesture, one undo step: parse the text, mutate the model,
   * write it back, redraw. The unmodelled lines ride along. */
  private diagramOp(
    figure: HTMLElement,
    label: string,
    op: (flow: FlowDoc) => void,
  ): void {
    const block = this.diagramBlock(figure);
    if (!block) return;
    const flow = parseFlow(block.diagram.text);
    if (!flow) {
      this.exitDiagramEdit();
      return;
    }
    op(flow);
    block.diagram.text = serializeFlow(flow);
    // The source pane on the page follows the gesture.
    this.diagramSyncSource(figure);
    this.emitChange(label);
    void this.drawDiagram(figure);
  }

  /** The editor's own nodes off a picture (or the whole figure). */
  private diagramStrip(target: HTMLElement | SVGElement): void {
    for (const n of Array.from(
      target.querySelectorAll("[data-diagram-edit], [data-diagram-sel]"),
    )) {
      n.remove();
    }
    for (const n of Array.from(target.querySelectorAll(".diagram-rename"))) {
      n.remove();
    }
  }

  /** A node group's mermaid id (the render id prefixes it). */
  private diagramNodeId(g: Element): string | null {
    const m = /flowchart-(.+)-\d+$/.exec(g.getAttribute("id") ?? "");
    return m ? (m[1] ?? "") : null;
  }

  private diagramSvg(figure: HTMLElement): SVGSVGElement | null {
    return figure.querySelector<SVGSVGElement>(".diagram-holder svg");
  }

  /** The topmost node group under a screen point (engine-safe: the
   * CTM and bounding rects are the truth, not elementFromPoint). */
  private diagramNodeHit(
    figure: HTMLElement,
    cx: number,
    cy: number,
  ): { id: string; g: SVGGElement } | null {
    const svg = this.diagramSvg(figure);
    if (!svg) return null;
    let hit: { id: string; g: SVGGElement } | null = null;
    for (const g of Array.from(svg.querySelectorAll<SVGGElement>("g.node"))) {
      const id = this.diagramNodeId(g);
      if (!id) continue;
      const r = g.getBoundingClientRect();
      if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
        hit = { id, g };
      }
    }
    return hit;
  }

  /** The picture's CHROME: hover titles and the fat hit echoes.
   * Drawn once per mermaid render, never on a selection change - a
   * rebuilt echo would eat the very click that started on it (the
   * dblclick would retarget to the svg). */
  private diagramChrome(figure: HTMLElement): void {
    if (this.diagramEdit !== figure) return;
    const svg = this.diagramSvg(figure);
    const block = this.diagramBlock(figure);
    if (!svg || !block) return;
    const flow = parseFlow(block.diagram.text);
    if (!flow) return;
    const modelled = new Set(flowNodes(flow).map((n) => n.id));
    const NS = "http://www.w3.org/2000/svg";
    for (const g of Array.from(svg.querySelectorAll<SVGGElement>("g.node"))) {
      const id = this.diagramNodeId(g);
      if (!id) continue;
      const t = document.createElementNS(NS, "title");
      t.setAttribute("data-diagram-edit", "1");
      t.textContent = modelled.has(id)
        ? "double-click to rename; drag to another node to connect"
        : "not editable in the diagram editor";
      g.prepend(t);
    }
    for (const p of Array.from(
      svg.querySelectorAll<SVGPathElement>("path[data-id]"),
    )) {
      // A fat transparent echo over each edge: a two-unit curve is
      // impossible to click (or hover) precisely - the echo carries
      // the identity and the title, under the nodes in stacking.
      const e = this.diagramEdgeOf(flow, p);
      const echo = p.cloneNode(false) as SVGPathElement;
      echo.removeAttribute("id");
      echo.removeAttribute("class");
      echo.removeAttribute("style");
      echo.setAttribute("data-diagram-edit", "hit");
      echo.setAttribute("fill", "none");
      echo.setAttribute("stroke", "transparent");
      echo.setAttribute("stroke-width", "12");
      echo.setAttribute("pointer-events", "stroke");
      const t = document.createElementNS(NS, "title");
      t.setAttribute("data-diagram-edit", "1");
      t.textContent = e
        ? "double-click to label; Delete removes"
        : "not editable in the diagram editor";
      echo.prepend(t);
      p.parentNode?.insertBefore(echo, p.nextSibling);
    }
    // An edge's LABEL sits on the line and steals the click. Only
    // labelled edges have one, and DOM order is NOT edge order, so
    // the label takes the identity of the path whose line passes
    // nearest its centre (screen space, both engines agree there).
    const reals = Array.from(
      svg.querySelectorAll<SVGPathElement>(
        "path[data-id]:not([data-diagram-edit])",
      ),
    );
    const ctm = svg.getScreenCTM();
    if (ctm) {
      for (const label of Array.from(
        svg.querySelectorAll<SVGGElement>("g.edgeLabel"),
      )) {
        const lr = label.getBoundingClientRect();
        const lx = lr.left + lr.width / 2;
        const ly = lr.top + lr.height / 2;
        let did = "";
        let best = Infinity;
        for (const path of reals) {
          const total = path.getTotalLength();
          for (let k = 0; k <= 12; k++) {
            const m = path.getPointAtLength((total * k) / 12);
            const q = new DOMPoint(m.x, m.y).matrixTransform(ctm);
            const d = Math.hypot(q.x - lx, q.y - ly);
            if (d < best) {
              best = d;
              did = path.getAttribute("data-id") ?? "";
            }
          }
        }
        if (!did) continue;
        label.setAttribute("data-id", did);
        label.setAttribute("data-diagram-edit", "label");
        const t = document.createElementNS(NS, "title");
        t.setAttribute("data-diagram-edit", "1");
        t.textContent = this.diagramEdgeOf(flow, label)
          ? "double-click to label; Delete removes"
          : "not editable in the diagram editor";
        label.prepend(t);
      }
    }
  }

  /**
   * The selection's marks (and nothing else): cheap to redraw, and
   * they never touch the chrome. A selected edge keeps a fat halo
   * UNDER its line - a dashed clone on a one-pixel curve is invisible
   * at a glance, and "nothing shows it is selected" was the report.
   */
  private diagramDrawSel(figure: HTMLElement): void {
    if (this.diagramEdit !== figure) return;
    const svg = this.diagramSvg(figure);
    if (!svg) return;
    for (const n of Array.from(svg.querySelectorAll("[data-diagram-sel]"))) {
      n.remove();
    }
    const sel = this.diagramSel;
    if (!sel) return;
    const accent = this.diagramAccent();
    if (sel.kind === "node") {
      this.diagramNodeBox(
        this.diagramNodeGroup(figure, sel.id),
        accent,
        "node",
        "4 3",
      );
    } else if (sel.kind === "edge" && sel.to) {
      const p = this.diagramEdgePath(figure, sel.id, sel.to);
      if (!p) return;
      const halo = p.cloneNode(false) as SVGPathElement;
      halo.removeAttribute("id");
      halo.removeAttribute("class");
      halo.removeAttribute("style");
      halo.removeAttribute("data-id");
      halo.removeAttribute("marker-end");
      halo.removeAttribute("marker-start");
      halo.setAttribute("data-diagram-sel", "halo");
      halo.setAttribute("fill", "none");
      halo.setAttribute("stroke", accent);
      halo.setAttribute("stroke-width", "9");
      halo.setAttribute("stroke-opacity", "0.3");
      halo.setAttribute("stroke-linecap", "round");
      halo.setAttribute("pointer-events", "none");
      p.parentNode?.insertBefore(halo, p);
      const sel2 = p.cloneNode(false) as SVGPathElement;
      sel2.removeAttribute("id");
      sel2.removeAttribute("class");
      sel2.removeAttribute("style");
      sel2.removeAttribute("data-id");
      sel2.setAttribute("data-diagram-sel", "edge");
      sel2.setAttribute("fill", "none");
      sel2.setAttribute("stroke", accent);
      sel2.setAttribute("stroke-width", "2");
      sel2.setAttribute("stroke-dasharray", "4 3");
      sel2.setAttribute("pointer-events", "none");
      svg.appendChild(sel2);
    }
  }

  /** Is the caret (or this event's target) inside a figure's SOURCE
   * pane - the editable island under a diagram's picture? Keys there
   * edit the text: Backspace must not read as "the figure is selected"
   * (which deletes the block), and Enter is a line break, not a
   * paragraph past the figure. */
  /**
   * A block the caret cannot enter, so the document's keyboard and the
   * browser's own moves must step OVER it: a generated figure, and a
   * DRAWN code block - its picture is not editable and its code pane is
   * an island inside it (drawn-blocks.md), so a drawn figure is atomic
   * like the rest (report: no way to get a caret past a trailing
   * drawing, which is what drove a reader to backspace into it).
   */
  private isInertBlock(b: DocBlock | undefined | null): boolean {
    return (
      isFigureBlock(b) ||
      (b?.kind === "code" && b.lang !== undefined && isDrawnLang(b.lang))
    );
  }

  private inFigureSource(target?: EventTarget | null): boolean {
    const inSource = (n: unknown): boolean => {
      const el = n instanceof Element ? n : null;
      return !!el?.closest("figure.folio-diagram pre.folio-code");
    };
    if (inSource(target)) return true;
    if (this.lastSource?.isConnected === true) return true;
    return inSource(this.caretPoint()?.node ?? null);
  }

  /** The theme's accent - every editor mark is drawn in it. */
  private diagramAccent(): string {
    const theme = this.doc ? themeFromDoc(this.doc) : presetTheme(undefined);
    return theme.colors[this.mode()].accent;
  }

  /** A box around a node's own geometry - the layout engine owns the
   * geometry, so its bbox is the only truth. `mark` names the box for
   * the CSS and the tests; a node being dropped on gets a solid one. */
  private diagramNodeBox(
    g: SVGGElement | null,
    accent: string,
    mark: string,
    dash: string | null,
  ): SVGRectElement | null {
    if (!g) return null;
    const bb = g.getBBox();
    const o = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    o.setAttribute("data-diagram-sel", mark);
    o.setAttribute("x", String(Math.round(bb.x - 4)));
    o.setAttribute("y", String(Math.round(bb.y - 4)));
    o.setAttribute("width", String(Math.round(bb.width + 8)));
    o.setAttribute("height", String(Math.round(bb.height + 8)));
    o.setAttribute("rx", "4");
    o.setAttribute("fill", "none");
    o.setAttribute("stroke", accent);
    o.setAttribute("stroke-width", mark === "drop" ? "3" : "2");
    if (dash) o.setAttribute("stroke-dasharray", dash);
    o.setAttribute("pointer-events", "none");
    g.ownerSVGElement?.appendChild(o);
    return o;
  }

  /** The modelled edge behind a rendered path, if there is one. */
  private diagramEdgeOf(
    flow: FlowDoc,
    p: Element,
  ): { from: string; to: string } | null {
    const m = /^L_([A-Za-z0-9_-]+)_([A-Za-z0-9_-]+)_\d+$/.exec(
      p.getAttribute("data-id") ?? "",
    );
    if (!m) return null;
    return edgeOf(flow, m[1] ?? "", m[2] ?? "")
      ? { from: m[1] ?? "", to: m[2] ?? "" }
      : null;
  }

  private diagramEdgePath(
    figure: HTMLElement,
    from: string,
    to: string,
  ): SVGPathElement | null {
    const svg = this.diagramSvg(figure);
    if (!svg) return null;
    for (const p of Array.from(
      svg.querySelectorAll<SVGPathElement>("path[data-id]"),
    )) {
      const m = /^L_([A-Za-z0-9_-]+)_([A-Za-z0-9_-]+)_\d+$/.exec(
        p.getAttribute("data-id") ?? "",
      );
      if (m && m[1] === from && m[2] === to) return p;
    }
    return null;
  }

  /** A node's rendered group, or null when it is not drawn. */
  private diagramNodeGroup(
    figure: HTMLElement,
    id: string,
  ): SVGGElement | null {
    const svg = this.diagramSvg(figure);
    if (!svg) return null;
    for (const g of Array.from(svg.querySelectorAll<SVGGElement>("g.node"))) {
      if (this.diagramNodeId(g) === id) return g;
    }
    return null;
  }

  /** An in-place text edit over the picture: a node's label or an
   * edge's label. Enter commits, Esc cancels, a blur commits. */
  private diagramLabelEdit(
    figure: HTMLElement,
    at: DOMRect,
    value: string,
    commit: (text: string) => void,
  ): void {
    const holder = figure.querySelector<HTMLElement>(".diagram-holder");
    if (!holder) return;
    for (const n of Array.from(holder.querySelectorAll(".diagram-rename"))) {
      n.remove();
    }
    const hr = holder.getBoundingClientRect();
    const inp = document.createElement("input");
    inp.className = "diagram-rename";
    inp.type = "text";
    inp.value = value;
    inp.style.left = `${String(Math.round(at.left - hr.left))}px`;
    inp.style.top = `${String(Math.round(at.top - hr.top))}px`;
    inp.style.width = `${String(Math.max(Math.round(at.width) + 16, 60))}px`;
    inp.setAttribute("data-diagram-edit", "1");
    inp.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") {
        ev.preventDefault();
        commit(inp.value.trim());
        inp.remove();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        inp.remove();
      }
    });
    inp.addEventListener("blur", () => {
      if (inp.isConnected) commit(inp.value.trim());
      inp.remove();
    });
    holder.appendChild(inp);
    inp.focus();
    inp.select();
  }

  /** The bar's diagram controls: the Edit toggle, the tools, and
   * the standing hint. The picture's events ride the figure. */
  private buildDiagramEditControls(figure: HTMLElement): HTMLElement[] {
    const tools = document.createElement("span");
    tools.className = "diagram-edit-controls";
    // The type picker names what this block IS (spec:
    // docs/specs/diagrams-mermaid.md). The grammars do not convert, so
    // a switch to another type starts that type's template - one undo
    // step - and the gestures follow it immediately.
    const type = document.createElement("select");
    type.className = "insp-select diagram-type";
    type.title = "The diagram's type - switching starts that type's template";
    type.setAttribute("aria-label", "Diagram type");
    for (const t of DIAGRAM_TYPES) {
      const o = document.createElement("option");
      o.value = t.id;
      o.textContent = t.label;
      type.appendChild(o);
    }
    this.diagramPickerState(tools, figure);
    type.addEventListener("change", () => {
      if (type.value === "") return;
      this.diagramRetype(figure, type.value as DiagramTypeId);
    });
    tools.appendChild(type);
    // The full-screen editor's door (spec: docs/specs/diagram-app.md) -
    // the drawing app's corner-arrows, in the diagram's own bar.
    const full = document.createElement("button");
    full.type = "button";
    full.className = "insp-select svg-tool diagram-app-open";
    full.title =
      "Open the diagram full-screen - the picture and its source, side by side";
    full.setAttribute("aria-label", "Open the diagram full-screen");
    full.appendChild(
      iconSvg(
        '<path d="M2 6.5V2h4.5M9.5 2H14v4.5M14 9.5V14H9.5M6.5 14H2V9.5" stroke-linecap="round"/><rect x="6.5" y="6.5" width="3" height="3" stroke-linejoin="round"/>',
      ),
    );
    full.addEventListener("click", () => {
      const idx = Number(figure.dataset.blockIndex ?? "-1");
      if (idx >= 0) this.openDiagramApp(idx);
    });
    tools.appendChild(full);
    // The flowchart's gestures live in their own set: only a flowchart
    // has them (the layout engine keeps its geometry), so another
    // type's rows take this set's place entirely - never both.
    const flow = document.createElement("span");
    flow.className = "diagram-flow-tools";
    // Add node: the layout engine places it; double-click renames.
    const add = document.createElement("button");
    add.type = "button";
    add.className = "insp-select svg-tool";
    add.setAttribute("aria-label", "Add a node");
    add.title = "Add a node (the layout engine places it)";
    add.appendChild(
      iconSvg('<path d="M8 3v10M3 8h10" stroke-linecap="round"/>'),
    );
    add.addEventListener("click", () => {
      if (this.diagramEdit !== figure) return;
      if (this.diagramEditWhy(figure) !== null) return;
      this.diagramOp(figure, "add a node", (flow) => {
        const id = nextNodeId(serializeFlow(flow));
        flow.lines.push({
          kind: "node",
          ref: { id, shape: "plain", label: "" },
        });
      });
    });
    flow.appendChild(add);
    // Direction: TD <-> LR, one undo step.
    const dir = document.createElement("button");
    dir.type = "button";
    dir.className = "insp-select svg-tool";
    dir.setAttribute("aria-label", "Flip the flow's direction");
    dir.title = "Flip the flow's direction (TD <-> LR)";
    dir.textContent = "TD";
    dir.dataset.dir = "1";
    dir.addEventListener("click", () => {
      if (this.diagramEdit !== figure) return;
      if (this.diagramEditWhy(figure) !== null) return;
      const block = this.diagramBlock(figure);
      const flow = block ? parseFlow(block.diagram.text) : null;
      const next =
        flow?.direction === "LR" || flow?.direction === "RL" ? "TD" : "LR";
      this.diagramOp(figure, "flip the flow's direction", (f) => {
        setDirection(f, next);
      });
      dir.textContent = next;
    });
    flow.appendChild(dir);
    tools.appendChild(flow);
    // The hint closes the bar's first line (right-aligned, it ellipsizes
    // before any tool does) - never after the rows, whose own fields
    // take the second line whole.
    const hint = document.createElement("span");
    hint.className = "diagram-edit-hint";
    hint.textContent =
      "drag node to node to connect; double-click renames; Delete removes";
    tools.appendChild(hint);
    // Every other type is edited as ROWS - one row per statement, its
    // own fields, filled by diagramRowState (spec: diagram-editors.md).
    const rowTools = document.createElement("span");
    rowTools.className = "diagram-row-tools";
    rowTools.hidden = true;
    tools.appendChild(rowTools);
    // The picture's gestures: reach them through the figure, only
    // while editing (the svg is async, so always re-find it).
    figure.addEventListener("mousedown", (ev) => {
      if (this.diagramEdit !== figure || ev.button !== 0) return;
      const svg = this.diagramSvg(figure);
      const target = ev.target as Element | null;
      // The picture only: the bar's buttons share the figure. A
      // node's label is an HTML div inside the svg's foreignObject,
      // so no SVGElement check - containment is the test.
      if (!svg || !target || !svg.contains(target)) return;
      const nodeEl = target.closest("g.node");
      const edgeEl = target.closest("path[data-id], g.edgeLabel[data-id]");
      if (!nodeEl && !edgeEl) {
        // A click on the empty canvas clears the selection.
        this.diagramSel = null;
        this.diagramDrawSel(figure);
        return;
      }
      const block = this.diagramBlock(figure);
      const flow = block ? parseFlow(block.diagram.text) : null;
      if (!flow) return;
      if (edgeEl && !nodeEl) {
        const e = this.diagramEdgeOf(flow, edgeEl as SVGPathElement);
        this.diagramSel = e ? { kind: "edge", id: e.from, to: e.to } : null;
        this.diagramDrawSel(figure);
        return;
      }
      if (!nodeEl) return;
      const hit = this.diagramNodeHit(figure, ev.clientX, ev.clientY);
      if (!hit || hit.g !== nodeEl) {
        this.diagramSel = null;
        this.diagramDrawSel(figure);
        return;
      }
      const fromRef = hit ? nodeOf(flow, hit.id) : null;
      if (!fromRef) {
        // Not modelled: refuse quietly (it keeps its hover title).
        this.diagramSel = null;
        this.diagramDrawSel(figure);
        return;
      }
      const from = hit.id;
      this.diagramSel = { kind: "node", id: from, to: null };
      this.diagramDrawSel(figure);
      // Drag node to node: an elastic edge. A drop on the empty
      // canvas grows a NEW node, connected - so every gesture on a
      // node does something (nothing here is a failed move).
      ev.preventDefault();
      ev.stopPropagation();
      // preventDefault also cancels the mousedown's focus: the
      // keyboard must stay on the figure, or Delete would act on
      // the document instead of the selection.
      figure.focus();
      const svgEl = svg;
      const r = hit.g.getBoundingClientRect();
      const start = this.svgPt(
        svgEl,
        r.left + r.width / 2,
        r.top + r.height / 2,
      );
      const down = { x: ev.clientX, y: ev.clientY };
      let ghost: SVGPathElement | null = null;
      let drop: SVGRectElement | null = null;
      let targetId: string | null = null;
      let moved = false;
      const accent = this.diagramAccent();
      // The drop target: the node under the cursor gets a solid box
      // while it is the one the drop would connect to (the report:
      // nothing said which node a drag would land on).
      const markDrop = (id: string | null): void => {
        if (id === targetId) return;
        targetId = id;
        drop?.remove();
        drop = null;
        if (!id || id === from) return;
        drop = this.diagramNodeBox(
          this.diagramNodeGroup(figure, id),
          accent,
          "drop",
          null,
        );
      };
      const onMove = (ev2: MouseEvent): void => {
        if (!this.diagramEdit) return;
        if (
          !moved &&
          Math.hypot(ev2.clientX - down.x, ev2.clientY - down.y) < 4
        ) {
          return; // A click, not a drag: selection only.
        }
        moved = true;
        if (!ghost) {
          // The source keeps its selection ring (dashed); the picture
          // switches to a connect cursor for the length of the drag.
          figure.classList.add("diagram-connecting");
          ghost = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "path",
          );
          ghost.setAttribute("data-diagram-sel", "ghost");
          ghost.setAttribute("fill", "none");
          ghost.setAttribute("stroke", accent);
          ghost.setAttribute("stroke-width", "2");
          ghost.setAttribute("stroke-dasharray", "5 4");
          ghost.setAttribute("pointer-events", "none");
          svgEl.appendChild(ghost);
        }
        const p = this.svgPt(svgEl, ev2.clientX, ev2.clientY);
        ghost.setAttribute(
          "d",
          `M ${num(start.x)} ${num(start.y)} L ${num(p.x)} ${num(p.y)}`,
        );
        markDrop(
          this.diagramNodeHit(figure, ev2.clientX, ev2.clientY)?.id ?? null,
        );
      };
      const endDrag = (): void => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        document.removeEventListener("keydown", onKey, true);
        ghost?.remove();
        drop?.remove();
        figure.classList.remove("diagram-connecting");
      };
      const onUp = (ev2: MouseEvent): void => {
        endDrag();
        if (!this.diagramEdit || !moved) return;
        const target = this.diagramNodeHit(figure, ev2.clientX, ev2.clientY);
        if (target && target.id !== from) {
          this.diagramOp(figure, "connect two nodes", (flow2) => {
            const f = nodeOf(flow2, from);
            const t = nodeOf(flow2, target.id);
            if (f && t) addEdge(flow2, { ...f }, { ...t });
          });
        } else if (!target) {
          this.diagramOp(figure, "add a node", (flow2) => {
            const f = nodeOf(flow2, from);
            const id = nextNodeId(serializeFlow(flow2));
            if (f) addEdge(flow2, { ...f }, { id, shape: "plain", label: "" });
          });
        }
      };
      const onKey = (ev2: KeyboardEvent): void => {
        if (ev2.key === "Escape") {
          ev2.preventDefault();
          ev2.stopPropagation();
          endDrag();
        }
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
      document.addEventListener("keydown", onKey, true);
    });
    figure.addEventListener("dblclick", (ev) => {
      if (this.diagramEdit !== figure) return;
      const svg = this.diagramSvg(figure);
      const target = ev.target as Element | null;
      if (!svg || !target || !svg.contains(target)) return;
      const block = this.diagramBlock(figure);
      const flow = block ? parseFlow(block.diagram.text) : null;
      if (!flow) return;
      const nodeEl = target.closest("g.node");
      if (nodeEl) {
        const hit = this.diagramNodeHit(figure, ev.clientX, ev.clientY);
        const ref = hit ? nodeOf(flow, hit.id) : null;
        if (hit && ref) {
          ev.preventDefault();
          this.diagramLabelEdit(
            figure,
            hit.g.getBoundingClientRect(),
            ref.label,
            (text) => {
              this.diagramOp(figure, "rename a node", (flow2) => {
                setNode(flow2, hit.id, {
                  id: hit.id,
                  shape: text ? ref.shape : "plain",
                  label: text,
                });
              });
            },
          );
        }
        return;
      }
      const edgeEl = target.closest("path[data-id], g.edgeLabel[data-id]");
      if (edgeEl) {
        const e = this.diagramEdgeOf(flow, edgeEl as SVGPathElement);
        if (e) {
          ev.preventDefault();
          const er = (edgeEl as SVGPathElement).getBoundingClientRect();
          this.diagramLabelEdit(
            figure,
            new DOMRect(
              er.left + er.width / 2 - 40,
              er.top + er.height / 2 - 12,
              80,
              24,
            ),
            edgeOf(flow, e.from, e.to)?.label ?? "",
            (text) => {
              this.diagramOp(figure, "label an edge", (flow2) => {
                const edge = edgeOf(flow2, e.from, e.to);
                if (edge) edge.label = text;
              });
            },
          );
        }
      }
    });
    figure.addEventListener("keydown", (ev) => {
      if (this.diagramEdit !== figure) return;
      if (ev.key === "Escape") {
        // Esc dismisses the bar - the one inspector contract - and the
        // tools go with it (they are the bar's content).
        ev.preventDefault();
        ev.stopPropagation();
        const bar = this.barOf(figure);
        if (bar && !bar.hidden) bar.hidden = true;
        else this.exitDiagramEdit();
        return;
      }
      if (ev.key !== "Delete" && ev.key !== "Backspace") return;
      // The source pane on the page owns these keys: typing there must
      // delete characters, not nodes (the picture's Delete removes the
      // selection).
      if (this.inFigureSource(ev.target)) return;
      // A selected node or edge owns the key. With NOTHING selected the
      // press falls through to the document's own rule, which is what a
      // figure is: Delete on it removes the block (block-schema.md).
      const sel = this.diagramSel;
      if (!sel) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (sel.kind === "node") {
        this.diagramSel = null;
        this.diagramOp(figure, "remove a node", (flow) => {
          removeNode(flow, sel.id);
        });
      } else if (sel.to) {
        this.diagramSel = null;
        this.diagramOp(figure, "remove an edge", (flow) => {
          removeEdge(flow, sel.id, sel.to ?? "");
        });
      }
    });
    return [tools];
  }

  /* --- Motion figures (spec: docs/specs/motion-figures.md) --- */

  /** Playback timers by figure, so a re-render stops its own. */
  private motionTimers = new WeakMap<HTMLElement, number>();

  private renderMotion(
    block: Extract<DocBlock, { kind: "motion" }>,
    idx: number,
  ): HTMLElement {
    // A re-render replaces the figure: stop the old one's playback.
    const old = this.shadowRoot?.querySelector<HTMLElement>(
      `figure.folio-motion[data-block-index="${String(idx)}"]`,
    );
    if (old) this.motionStop(old);
    const figure = document.createElement("figure");
    figure.className = "folio-motion";
    figure.dataset.blockIndex = String(idx);
    const motion = block.motion;
    if (motion.id) figure.dataset.motionId = motion.id;
    if (motion.source) figure.dataset.motionSource = motion.source;
    figure.contentEditable = "false";
    const stage = document.createElement("div");
    stage.className = "motion-stage";
    figure.appendChild(stage);
    figure.appendChild(this.buildMotionInspector(figure, block));
    if (motion.caption) {
      const cap = document.createElement("figcaption");
      cap.textContent = motion.caption;
      figure.appendChild(cap);
    }
    try {
      let table: Table | undefined;
      if (motion.source) {
        const tb = this.doc?.blocks.find(
          (b) => b.kind === "table" && b.table.id === motion.source,
        );
        if (!tb || tb.kind !== "table") {
          throw new Error(`motion source table '@${motion.source}' not found`);
        }
        table = recalcTable(tb.table, this.tablePool(), this.memo());
      }
      const data = motionData(motion, table);
      const theme = this.doc ? themeFromDoc(this.doc) : presetTheme(undefined);
      const ink = theme.colors[this.mode()];
      const style = {
        ink: ink.ink,
        muted: ink.muted,
        accent: ink.accent,
        paper: ink.paper,
      };
      const { display, print } = renditionsOf(motion);
      figure.dataset.display = display.kind;
      figure.dataset.print = print.kind;
      if (display.kind === "frame")
        figure.dataset.displayFrame = String(display.n);
      if (print.kind === "frame") figure.dataset.printFrame = String(print.n);
      // The player view is always built (poster/frame reuse the
      // static container; the player is the display default).
      const view = document.createElement("div");
      view.className = "motion-view";
      view.innerHTML = playerSvg(data, style);
      stage.appendChild(view);
      if (display.kind === "filmstrip" || print.kind === "filmstrip") {
        const strip = document.createElement("div");
        strip.className = "motion-filmstrip";
        strip.innerHTML = filmstripSvg(data, style);
        stage.appendChild(strip);
      }
      // Screen and print static renditions (poster / frame:N / flowmap)
      // live in separate containers - they can differ (display: poster
      // with a flow's print-default flowmap).
      const staticContent = (r: Rendition): string =>
        r.kind === "flowmap"
          ? flowmapSvg(data, style)
          : r.kind === "trails"
            ? trailsSvg(data, style)
            : frameSvg(data, r.kind === "frame" ? r.n : 0, style);
      const isStatic = (k: string): boolean =>
        k === "poster" || k === "frame" || k === "flowmap" || k === "trails";
      if (isStatic(display.kind)) {
        const stat = document.createElement("div");
        stat.className = "motion-static";
        stat.innerHTML = staticContent(display);
        stage.appendChild(stat);
      }
      if (isStatic(print.kind)) {
        const pstat = document.createElement("div");
        pstat.className = "motion-print-static";
        pstat.innerHTML = staticContent(print);
        stage.appendChild(pstat);
      }
      this.showMotionFrame(figure, 0);
      // The player autoplays and loops - no transport controls.
      if (display.kind === "player") this.motionPlay(figure);
    } catch (e) {
      stage.textContent = `Motion error: ${e instanceof Error ? e.message : String(e)}`;
    }
    return figure;
  }

  /** Show exactly one frame group of a motion figure's player SVG.
   * Scoped to the player view: filmstrip thumbs and the static
   * poster/frame renditions also contain .mframe groups and must
   * stay visible. */
  private showMotionFrame(figure: HTMLElement, i: number): void {
    const groups = figure.querySelectorAll<SVGGElement>(".motion-view .mframe");
    groups.forEach((g, gi) => {
      g.style.display = gi === i ? "" : "none";
    });
    figure.dataset.frame = String(i);
  }

  private motionPlay(figure: HTMLElement): void {
    this.motionStop(figure);
    const n = figure.querySelectorAll(".motion-view .mframe").length;
    if (n < 2 || figure.dataset.display !== "player") return;
    figure.dataset.playing = "1";
    let i = Number(figure.dataset.frame ?? 0);
    const timer = window.setInterval(() => {
      i = (i + 1) % n;
      this.showMotionFrame(figure, i);
    }, 1000 / 15);
    this.motionTimers.set(figure, timer);
  }

  private motionStop(figure: HTMLElement): void {
    const t = this.motionTimers.get(figure);
    if (t !== undefined) {
      window.clearInterval(t);
      this.motionTimers.delete(figure);
    }
    delete figure.dataset.playing;
  }

  /** The motion figure's inspector bar (the one inspector contract):
   * Source, display and print rendition, caption - model writes that
   * re-render the figure in place. Playback itself needs no controls -
   * the player autoplays and loops. */
  private buildMotionInspector(
    figure: HTMLElement,
    block: Extract<DocBlock, { kind: "motion" }>,
  ): HTMLElement {
    const bar = this.figureBar();
    bar.classList.add("labelled-bar");
    // The bar is one of the sub-bar's morph modes
    // (docs/design/sub-bar-figure-context.md): with a host slot it
    // moves there on reveal - the panel holds its controls.
    bar.dataset.inspectorMode = "morph";
    const motion = block.motion;
    const rerender = (): void => {
      const host = figure.parentElement;
      // The context was open while editing: the morph ends with the
      // old figure (its bar's home dies with it), and the fresh
      // bar re-reveals - and re-morphs - on the fresh figure.
      const wasOpen = !bar.hidden || this.slotted?.bar === bar;
      this.unslotIfOwner(figure);
      const fresh = this.renderMotion(
        block,
        Number(figure.dataset.blockIndex ?? -1),
      );
      if (host) host.replaceChild(fresh, figure);
      const nb = fresh.querySelector<HTMLElement>(".folio-inspector");
      if (nb && wasOpen) nb.hidden = false;
      this.emitChange();
    };

    const srcSel = document.createElement("select");
    srcSel.className = "insp-source";
    srcSel.title = "Source table";
    if (motion.type === "swarm") {
      const none = document.createElement("option");
      none.value = "";
      none.textContent = "(built-in simulation)";
      srcSel.appendChild(none);
    }
    for (const b of this.doc?.blocks ?? []) {
      if (b.kind !== "table" || b.table.simple) continue;
      const o = document.createElement("option");
      o.value = b.table.id;
      o.textContent = `@${b.table.id}`;
      srcSel.appendChild(o);
    }
    srcSel.value = motion.source ?? "";
    srcSel.addEventListener("change", () => {
      if (srcSel.value === "") delete motion.source;
      else motion.source = srcSel.value;
      rerender();
    });

    // flowmap only exists for flow figures (it needs edges).
    const renditionOpts =
      motion.type === "flow"
        ? ["player", "filmstrip", "flowmap", "trails", "poster"]
        : ["player", "filmstrip", "trails", "poster"];
    const mkRendition = (
      label: string,
      current: string | undefined,
      dflt: string,
    ): HTMLSelectElement => {
      const sel = document.createElement("select");
      sel.title = label;
      const def = document.createElement("option");
      def.value = "";
      def.textContent = `default (${dflt})`;
      sel.appendChild(def);
      for (const v of renditionOpts) {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = v;
        sel.appendChild(o);
      }
      sel.value = current ?? "";
      return sel;
    };
    const displaySel = mkRendition(
      "Shown in the document",
      motion.display,
      "player",
    );
    displaySel.className = "insp-display";
    displaySel.addEventListener("change", () => {
      if (displaySel.value === "") delete motion.display;
      else motion.display = displaySel.value;
      rerender();
    });
    const printSel = mkRendition(
      "Printed / PDF rendition",
      motion.print,
      motion.type === "flow" ? "flowmap" : "filmstrip",
    );
    printSel.className = "insp-print";
    printSel.addEventListener("change", () => {
      if (printSel.value === "") delete motion.print;
      else motion.print = printSel.value;
      rerender();
    });

    const capInp = document.createElement("input");
    capInp.className = "insp-caption";
    capInp.type = "text";
    capInp.placeholder = "caption";
    capInp.value = motion.caption ?? "";
    capInp.addEventListener("change", () => {
      const v = capInp.value.trim();
      if (v) motion.caption = v;
      else delete motion.caption;
      rerender();
    });
    capInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        capInp.dispatchEvent(new Event("change"));
      }
    });

    bar.append(
      labelled("Data", srcSel),
      labelled("Display", displaySel),
      labelled("Print", printSel),
      labelled("Caption", capInp),
    );
    const show = (): void => {
      srcSel.value = motion.source ?? "";
      displaySel.value = motion.display ?? "";
      printSel.value = motion.print ?? "";
      capInp.value = motion.caption ?? "";
      bar.hidden = false;
    };
    figure.addEventListener("mousedown", () => show());
    return bar;
  }

  /** Each chart's readout, by its holder (it is redrawn in place). */
  private readouts = new WeakMap<
    HTMLElement,
    {
      r: Readout;
      layer: SVGGElement;
      guide: SVGLineElement;
      dots: SVGCircleElement[];
      panel: HTMLElement;
      live: HTMLElement;
      formatOf: (name: string) => (v: number) => string;
      band: SVGRectElement | null;
      at: number;
    }
  >();

  /**
   * The chart readout (docs/specs/chart-readout.md): point at a chart -
   * or tap it, or give it focus and use the arrow keys - and a guide
   * marks the nearest x, with each series' value there in its column's
   * format. A reading aid only: nothing changes, nothing prints, and a
   * click still opens the chart's inspector.
   */
  private attachReadout(
    holder: HTMLElement,
    r: Readout,
    formatOf: (name: string) => (v: number) => string,
  ): void {
    const svg = holder.querySelector("svg");
    if (!svg || r.xs.length === 0) return;
    const NS = "http://www.w3.org/2000/svg";
    const layer = document.createElementNS(NS, "g");
    layer.setAttribute("class", "readout-layer");
    layer.style.display = "none";
    // Bars: a soft band behind the category; lines: a dashed guide.
    let band: SVGRectElement | null = null;
    if (r.band) {
      band = document.createElementNS(NS, "rect");
      band.setAttribute("class", "readout-band");
      band.setAttribute("y", String(r.top));
      band.setAttribute("height", String(r.bottom - r.top));
      band.setAttribute("width", String(r.band));
      layer.appendChild(band);
    }
    const guide = document.createElementNS(NS, "line");
    guide.setAttribute("class", "readout-guide");
    guide.setAttribute("y1", String(r.top));
    guide.setAttribute("y2", String(r.bottom));
    if (r.band) guide.style.display = "none";
    layer.appendChild(guide);
    const dots = r.series.map((s) => {
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("class", "readout-dot");
      c.setAttribute("r", "4");
      c.setAttribute("fill", s.color);
      layer.appendChild(c);
      return c;
    });
    svg.appendChild(layer);
    const panel = document.createElement("div");
    panel.className = "chart-readout";
    panel.hidden = true;
    panel.setAttribute("aria-hidden", "true");
    const live = document.createElement("div");
    live.className = "readout-live";
    live.setAttribute("aria-live", "polite");
    holder.append(panel, live);
    const before = this.readouts.get(holder);
    this.readouts.set(holder, {
      r,
      layer,
      guide,
      dots,
      panel,
      live,
      formatOf,
      band,
      at: Math.min(before?.at ?? -1, r.xs.length - 1),
    });
    // Focused before it had drawn (Tab, or the palette's "Read a
    // chart's values" on a lazy chart): the readout shows now.
    if (this.shadowRoot?.activeElement === holder) {
      queueMicrotask(() => {
        const st = this.readouts.get(holder);
        if (st && this.shadowRoot?.activeElement === holder) {
          this.showReadout(holder, st.at >= 0 ? st.at : st.r.xs.length - 1);
        }
      });
    }
    if (holder.dataset.readout) return;
    // The listeners outlive redraws: bound once, they read the current
    // readout.
    holder.dataset.readout = "1";
    holder.tabIndex = 0;
    holder.setAttribute(
      "aria-description",
      "Use the left and right arrow keys to read the chart's values",
    );
    const nearest = (clientX: number): number => {
      const st = this.readouts.get(holder);
      const box = holder.querySelector("svg")?.getBoundingClientRect();
      if (!st || !box || box.width === 0) return -1;
      const x = ((clientX - box.left) * st.r.width) / box.width;
      let best = 0;
      st.r.xs.forEach((xi, i) => {
        if (Math.abs(xi - x) < Math.abs((st.r.xs[best] ?? 0) - x)) best = i;
      });
      return best;
    };
    holder.addEventListener("pointermove", (ev) => {
      if (ev.pointerType !== "touch")
        this.showReadout(holder, nearest(ev.clientX));
    });
    holder.addEventListener("pointerleave", (ev) => {
      // Hide unless the chart itself has focus (the keyboard route); the
      // caret being elsewhere in the document is not that.
      if (
        ev.pointerType !== "touch" &&
        this.shadowRoot?.activeElement !== holder
      ) {
        this.hideReadout(holder);
      }
    });
    // A tap shows it (no hover on touch); a tap elsewhere blurs it.
    holder.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "touch")
        this.showReadout(holder, nearest(ev.clientX));
    });
    holder.addEventListener("focus", () => {
      const st = this.readouts.get(holder);
      if (st) this.showReadout(holder, st.at >= 0 ? st.at : st.r.xs.length - 1);
    });
    holder.addEventListener("blur", () => this.hideReadout(holder));
    holder.addEventListener("keydown", (ev) => {
      const st = this.readouts.get(holder);
      if (!st) return;
      const last = st.r.xs.length - 1;
      const to =
        ev.key === "ArrowRight"
          ? Math.min(st.at + 1, last)
          : ev.key === "ArrowLeft"
            ? Math.max(st.at - 1, 0)
            : ev.key === "PageDown"
              ? Math.min(st.at + 12, last)
              : ev.key === "PageUp"
                ? Math.max(st.at - 12, 0)
                : ev.key === "Home"
                  ? 0
                  : ev.key === "End"
                    ? last
                    : null;
      // Esc puts the readout away - and only that: with none showing,
      // it is left to the rest of the document.
      if (ev.key === "Escape") {
        if (st.panel.hidden) return;
        ev.stopPropagation();
        this.hideReadout(holder);
        holder.blur();
        return;
      }
      if (to === null) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.showReadout(holder, to);
    });
  }

  /**
   * The palette's "Read a chart's values": focus the chart most in view
   * (the readout then shows, and the arrow keys move it). Returns why
   * not, or null.
   */
  focusChartReadout(): string | null {
    // Every chart that can be read - drawn or still waiting (focusing a
    // waiting one draws it, and the readout follows).
    const holders = Array.from(
      this.shadowRoot?.querySelectorAll<HTMLElement>(
        ".chart-holder[data-readable]",
      ) ?? [],
    );
    if (!holders.length)
      return "This document has no line or bar chart to read";
    const mid = window.innerHeight / 2;
    const distance = (h: HTMLElement): number => {
      const b = h.getBoundingClientRect();
      return Math.abs((b.top + b.bottom) / 2 - mid);
    };
    const best = holders.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    best.scrollIntoView({ block: "nearest" });
    best.focus();
    return null;
  }

  private showReadout(holder: HTMLElement, i: number): void {
    const st = this.readouts.get(holder);
    if (!st || i < 0 || i >= st.r.xs.length) return;
    st.at = i;
    const x = st.r.xs[i] ?? 0;
    st.guide.setAttribute("x1", String(x));
    st.guide.setAttribute("x2", String(x));
    if (st.band && st.r.band) {
      st.band.setAttribute("x", String(x - st.r.band / 2));
    }
    st.r.series.forEach((s, k) => {
      const dot = st.dots[k];
      const y = s.ys[i];
      if (!dot) return;
      dot.style.display = y === null || y === undefined ? "none" : "";
      dot.setAttribute("cx", String(x + (s.dx ?? 0)));
      dot.setAttribute("cy", String(y ?? 0));
    });
    st.layer.style.display = "";
    const label = readoutLabel(st.r.labels[i] ?? "");
    const rows = st.r.series.map((s) => ({
      name: s.name,
      color: s.color,
      text:
        s.values[i] === null || s.values[i] === undefined
          ? "-"
          : st.formatOf(s.name)(s.values[i] ?? 0),
    }));
    st.panel.textContent = "";
    const head = document.createElement("div");
    head.className = "readout-head";
    head.textContent = label;
    st.panel.appendChild(head);
    for (const row of rows) {
      const line = document.createElement("div");
      line.className = "readout-row";
      const sw = document.createElement("i");
      sw.style.background = row.color;
      const name = document.createElement("span");
      name.textContent = row.name;
      const val = document.createElement("b");
      val.textContent = row.text;
      line.append(sw, name, val);
      st.panel.appendChild(line);
    }
    st.panel.hidden = false;
    // Beside the guide, on whichever side has room - always inside the
    // chart. A narrow chart has no room beside: a compact panel goes to
    // the top corner away from the point read.
    const svg = holder.querySelector("svg");
    const box = svg?.getBoundingClientRect();
    const hb = holder.getBoundingClientRect();
    if (box) {
      const px = box.left - hb.left + (x / st.r.width) * box.width;
      const compact = hb.width < 520;
      st.panel.classList.toggle("compact", compact);
      const w = st.panel.offsetWidth;
      const right = px > hb.width / 2;
      let left = compact
        ? right
          ? 0
          : hb.width - w
        : right
          ? px - 10 - w
          : px + 10;
      left = Math.max(0, Math.min(left, hb.width - w));
      st.panel.style.left = `${String(left)}px`;
      st.panel.style.right = "";
      st.panel.style.top = compact
        ? "0px"
        : `${String(box.top - hb.top + (st.r.top / st.r.height) * box.height)}px`;
    }
    st.live.textContent = `${label}: ${rows.map((r2) => `${r2.name} ${r2.text}`).join(", ")}`;
  }

  private hideReadout(holder: HTMLElement): void {
    const st = this.readouts.get(holder);
    if (!st) return;
    st.layer.style.display = "none";
    st.panel.hidden = true;
  }

  /**
   * Render a diagram block with Mermaid (ADR-0010). The library is
   * loaded lazily via dynamic import so documents without diagrams
   * never pay for it; it is bundled, so rendering is offline.
   */
  /** Render mermaid text to an SVG string, dressed from the theme
   * (shared by diagram blocks and flow-figure layouts). The idPrefix
   * keeps layout extraction from colliding with the diagram block's
   * own rendering of the same text. */
  private async renderMermaidSvg(
    id: string,
    text: string,
    idPrefix = "folio-diagram-",
  ): Promise<string> {
    const mermaid = (await import("mermaid")).default;
    // Diagrams dress from the theme and the rendition: mermaid's
    // `base` theme takes the page's own fonts and colors, so a
    // diagram belongs to its document in either mode.
    const theme = this.doc ? themeFromDoc(this.doc) : presetTheme(undefined);
    const c = theme.colors[this.mode()];
    mermaid.initialize({
      securityLevel: "strict",
      startOnLoad: false,
      theme: "base",
      themeVariables: {
        darkMode: this.mode() === "dark",
        // A pale halo on every node reads as a glow on dark paper.
        dropShadow: "none",
        fontFamily: theme.bodyFont,
        background: c.paper,
        primaryColor: c.tint,
        primaryTextColor: c.ink,
        primaryBorderColor: c.accent,
        secondaryColor: c.paper,
        tertiaryColor: c.paper,
        lineColor: c.muted,
        textColor: c.ink,
        mainBkg: c.tint,
        nodeBorder: c.accent,
        clusterBkg: c.paper,
        clusterBorder: c.hairline,
        edgeLabelBackground: c.paper,
        noteBkgColor: c.tint,
        noteTextColor: c.ink,
        noteBorderColor: c.hairline,
        actorBkg: c.tint,
        actorBorder: c.accent,
        actorTextColor: c.ink,
        signalColor: c.ink,
        signalTextColor: c.ink,
      },
    });
    const { svg } = await mermaid.render(`${idPrefix}${id}`, text);
    return svg;
  }

  private async drawDiagram(figure: HTMLElement): Promise<void> {
    if (!this.doc) return;
    const id = figure.dataset.diagramId;
    const block = this.doc.blocks.find(
      (b) => b.kind === "diagram" && b.diagram.id === id,
    );
    const holder = figure.querySelector<HTMLElement>(".diagram-holder");
    if (!block || block.kind !== "diagram" || !holder) return;
    try {
      const svg = await this.renderMermaidSvg(id ?? "", block.diagram.text);
      if (!figure.isConnected) return;
      const flowId = block.diagram.flow;
      if (!flowId) {
        holder.innerHTML = svg;
        // A redraw inside the editor (its own commit, or a text
        // edit) replaces the picture: chrome and selection follow.
        if (this.diagramEdit === figure) {
          this.diagramChrome(figure);
          this.diagramDrawSel(figure);
        }
        return;
      }
      // flow=@edges: the diagram becomes an animated flow figure - the
      // packets play inside the diagram's own SVG (spec:
      // docs/specs/flow-geometry.md).
      const tb = this.doc.blocks.find(
        (b) => b.kind === "table" && b.table.id === flowId,
      );
      if (!tb || tb.kind !== "table") {
        holder.textContent = `Flow error: edge table '@${flowId}' not found`;
        return;
      }
      const centers = nodeCentersFromMermaidSvg(svg);
      if (centers.length === 0) {
        holder.textContent = `Flow error: no flowchart/graph nodes in #${id ?? ""} - a flow needs a mermaid graph`;
        return;
      }
      const vb = mermaidViewBox(svg);
      const table = recalcTable(tb.table, this.tablePool(), this.memo());
      const data = motionData(
        { type: "flow", source: flowId, width: vb.w, height: vb.h },
        table,
        centers,
      );
      data.baseSvg = svg;
      const theme = themeFromDoc(this.doc);
      const c = theme.colors[this.mode()];
      const style = {
        ink: c.ink,
        muted: c.muted,
        accent: c.accent,
        paper: c.paper,
      };
      // The figure hosts the player: the same classes/datasets as a
      // motion figure, so the rendition CSS and playback work as-is.
      // Screen plays the packets in the diagram; print shows trails.
      figure.classList.add("folio-motion");
      figure.dataset.display = "player";
      figure.dataset.print = "trails";
      figure.dataset.diagramFlow = flowId;
      holder.classList.add("motion-view");
      holder.innerHTML = playerSvg(data, style);
      const pstat = document.createElement("div");
      pstat.className = "motion-print-static";
      pstat.innerHTML = trailsSvg(data, style);
      figure.appendChild(pstat);
      this.motionStop(figure);
      this.showMotionFrame(figure, 0);
      this.motionPlay(figure);
    } catch (e) {
      if (figure.isConnected) {
        holder.textContent = `Diagram error: ${diagramErrorText(e)}`;
      }
    }
  }

  /**
   * Render a math block with KaTeX (ADR-0011). Loaded lazily like
   * mermaid so documents without math never pay for it; bundled, so
   * rendering stays offline. The KaTeX stylesheet is injected into
   * this shadow root (scoped trees cannot see page CSS) on first
   * use. throwOnError: false renders bad LaTeX as visible inline
   * error text, matching the diagram error contract.
   */
  private async drawMath(figure: HTMLElement): Promise<void> {
    const idx = Number(figure.dataset.blockIndex ?? -1);
    const block = this.doc?.blocks[idx];
    const holder = figure.querySelector<HTMLElement>(".math-holder");
    if (!block || block.kind !== "math" || !holder) return;
    try {
      const [katexMod, cssMod] = await Promise.all([
        import("katex"),
        import("katex/dist/katex.min.css?inline"),
      ]);
      const root = this.shadowRoot;
      if (root && root.querySelector("style#folio-katex") === null) {
        const style = document.createElement("style");
        style.id = "folio-katex";
        style.textContent = (cssMod as unknown as { default: string }).default;
        root.appendChild(style);
      }
      const html = katexMod.default.renderToString(block.text, {
        displayMode: true,
        throwOnError: false,
      });
      if (figure.isConnected) holder.innerHTML = html;
    } catch (e) {
      if (figure.isConnected) {
        holder.textContent = `Math error: ${
          e instanceof Error ? e.message : String(e)
        }`;
      }
    }
  }

  /**
   * Rebuild the block list from the article's children. Text blocks
   * (prose, headings, code) are re-derived wholesale - the DOM is
   * the source of truth during typing, including native structural
   * edits (Enter splits, Backspace merges). Generated blocks
   * (tables, charts, diagrams) carry their structured data in the
   * model only, so they are preserved by figure identity, in
   * document order.
   */
  private syncFromDom(): void {
    if (!this.doc) return;
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (!host) return;
    const generated = this.doc.blocks.filter((b) => isFigureBlock(b));
    let gi = 0;
    const next: DocBlock[] = [];
    // Slide wrappers (.folio-slide) are presentational only: flatten
    // them so their children are the blocks, in order.
    const blockEls: HTMLElement[] = [];
    for (const child of Array.from(host.children)) {
      const el = child as HTMLElement;
      if (el.classList.contains("folio-notes")) continue;
      if (el.classList.contains("folio-slide")) {
        for (const inner of Array.from(el.children)) {
          const ie = inner as HTMLElement;
          if (!ie.classList.contains("folio-notes")) blockEls.push(ie);
        }
      } else {
        blockEls.push(el);
      }
    }
    for (const el of blockEls) {
      if (
        (el.tagName === "ASIDE" && el.classList.contains("folio-fndefs")) ||
        (el.tagName === "NAV" && el.classList.contains("folio-toc"))
      ) {
        const g = generated[gi];
        gi += 1;
        if (g) next.push(g);
        continue;
      }
      if (el.classList.contains("folio-pagemark")) {
        // A page-section marker survives the sync like other generated
        // blocks (it is a "figure" in BLOCK_CLASS).
        const g = generated[gi];
        gi += 1;
        if (g) next.push(g);
        continue;
      }
      if (el.tagName === "ASIDE" && el.classList.contains("folio-comment")) {
        // A comment block survives the sync like other generated
        // blocks - but its body is an editable island, so the text
        // is read back from the DOM (spec: docs/specs/comments.md).
        const g = generated[gi];
        gi += 1;
        if (g?.kind === "comment") {
          const bodyEl = el.querySelector(".folio-comment-body");
          if (bodyEl) {
            g.comment.text = htmlToInlineMarkdown(bodyEl.innerHTML).replace(
              /\n+$/,
              "",
            );
          }
        }
        if (g) next.push(g);
        continue;
      }
      if (el.tagName === "FIGURE" && el.classList.contains("folio-codeblock")) {
        // A code block renders as a figure (its header is the
        // inspector) but stays a text block: the body is re-derived
        // from the DOM like prose. Syntax colors and strudel's
        // playing lights are spans over the text - innerText reads
        // through them.
        const pre = el.querySelector<HTMLElement>("pre.folio-code");
        // The engine's own delete takes a drawn figure APART instead of
        // removing it: the picture goes (it is not editable) and the
        // code, hidden until the header opens, stays - so the drawing
        // vanished from the page while the block lived on, and the next
        // render drew it back (report, 2026-12: "backspace until the svg
        // is gone, go to markdown - it is still there, back in the
        // editor it has reappeared"). No picture, no block. A HIDDEN
        // picture is still a picture (`show=code`).
        if (
          el.classList.contains("folio-drawn") &&
          !el.querySelector(".code-view")
        ) {
          continue;
        }
        // Likewise no code body at all: a shell the engine has deleted
        // into. Re-deriving it would leave an empty fence and draw "not
        // valid SVG" (an empty ```svg block in the source). A body the
        // user emptied still HAS its <pre> (select-all + delete leaves
        // `<pre><br></pre>`), so it stays a block.
        if (!pre) continue;
        next.push({
          kind: "code",
          ...(el.dataset.lang !== undefined ? { lang: el.dataset.lang } : {}),
          ...(el.dataset.info !== undefined ? { info: el.dataset.info } : {}),
          text: pre ? this.normalizeCodeBody(pre) : "",
        });
        continue;
      }
      if (el.tagName === "FIGURE") {
        const g = generated[gi];
        gi += 1;
        // A diagram keeps its source on the page (the pane under the
        // picture): it is typed there, so the body is the model, like
        // a code block's.
        if (g?.kind === "diagram") {
          const pre = el.querySelector<HTMLElement>("pre.diagram-source");
          if (pre) g.diagram.text = this.normalizeCodeBody(pre);
        }
        if (g) next.push(g);
        continue;
      }
      const headingMatch = /^H([1-6])$/.exec(el.tagName);
      if (headingMatch) {
        next.push({
          kind: "heading",
          level: Number(headingMatch[1]),
          text: el.textContent ?? "",
        });
        continue;
      }
      if (el.tagName === "PRE" && el.querySelector("code") !== null) {
        next.push({
          kind: "code",
          ...(el.dataset.lang !== undefined ? { lang: el.dataset.lang } : {}),
          text: el.innerText,
        });
        continue;
      }
      if (el.tagName === "UL" || el.tagName === "OL") {
        next.push({ kind: "list", ...readListBody(el) });
        continue;
      }
      if (el.tagName === "BLOCKQUOTE") {
        // Rendered from a prose block starting with ">" - put the
        // marker back so the model round-trips byte-identically.
        const md = htmlToInlineMarkdown(el.innerHTML).replace(/\n+$/, "");
        next.push({ kind: "prose", text: `> ${md}` });
        continue;
      }
      const md = htmlToInlineMarkdown(el.innerHTML).replace(/\n+$/, "");
      next.push({ kind: "prose", text: md });
    }
    // Native structural edits (Enter splits) create elements without
    // a block index; re-stamp positionally so index-based lookups
    // (setBlockKind, toggleCodeBlock, caret tracking) keep working
    // between renders. Only when the child count matches the rebuilt
    // model - otherwise the DOM is not 1:1 and stamping would lie.
    if (next.length === blockEls.length) {
      blockEls.forEach((child, i) => {
        (child as HTMLElement).dataset.blockIndex = String(i);
      });
    }
    this.doc.blocks = next;
  }

  /**
   * The page, taken as the truth: the model follows it. Typing does
   * that on every input event, but an edit that REMOVES a figure -
   * Backspace past the end of the block above it - is not reported by
   * every engine: WebKitGTK deletes the element and fires nothing, so
   * the model is a step behind the page. The deleting keys (see the
   * article's keyup) and every command that splices blocks at the
   * caret adopt the page first. Reads do NOT (getMarkdown stays pure):
   * the page is not a faithful inverse of the model - the golden
   * round-trip tests pin that - only an edit path is. Without this the
   * model resurrects what the reader deleted: the source view still
   * shows the drawing ("I delete it, I go to markdown - it is still
   * there"), and going back to the document draws it again (report,
   * 2026-12).
   */
  private adoptPageEdits(): void {
    this.syncFromDom();
  }

  private handleInput(ev?: Event): void {
    if (
      ev?.target instanceof Element &&
      ev.target.closest(".folio-inspector, .folio-fc-body, .folio-fc-study")
    ) {
      return;
    }
    this.syncFromDom();
    const host =
      this.shadowRoot?.querySelector<HTMLElement>("article.folio-doc");
    if (host) this.wrapSlides(host);
    this.refreshSlideState();
    // Footnote numbers and the Notes section follow the text - but not
    // while the caret is in a note (rebuilding would drop it).
    if (
      host &&
      !(ev?.target instanceof Element && ev.target.closest(".folio-notes"))
    ) {
      this.renderNotes(host);
    }
    if (host) this.renderCrossRefs(host);
    this.scheduleJscadRedraw();
    this.autoformatList();
    this.commitCaretCell();
    this.freezeStrudelLights();
    this.scheduleMarks();
    this.emitChange("type");
  }

  /**
   * Commit the cell the caret is in, if any. Typing steals focus
   * from the cell to the article after the first keystroke, so
   * blur-based commits alone left everything after the first
   * character dangling in the DOM. Committing per keystroke is
   * idempotent and keeps formulas and the Markdown source live.
   */
  private commitCaretCell(): void {
    if (!this.doc) return;
    const cell = this.resolveCell(null);
    if (!cell) return;
    const figure = cell.closest("figure");
    const idx = Number(figure?.dataset.blockIndex ?? -1);
    const block = this.doc.blocks[idx];
    if (!block || block.kind !== "table") return;
    // Per keystroke the model (and the Markdown source) follow the
    // text, but the recalculation waits until the caret leaves the
    // cell: on a big document it took a beat per letter.
    this.commitCell(cell, block, true);
  }

  /** Bring every figure up to date with the text typed so far (before
   * printing or exporting). */
  flushEdits(): void {
    this.flushPendingRecalc();
  }

  /** A cell edited by typing whose table has not recalculated yet. */
  private pendingCell: { td: HTMLTableCellElement; tableId: string } | null =
    null;

  /** Recalculate the table (and what depends on it) of the cell typed
   * in, once the caret has left it. */
  private flushPendingRecalc(): void {
    const pending = this.pendingCell;
    if (!pending || !this.doc) return;
    this.pendingCell = null;
    const block = this.doc.blocks.find(
      (b) => b.kind === "table" && b.table.id === pending.tableId,
    );
    if (block?.kind !== "table") return;
    const figure =
      pending.td.closest<HTMLElement>("figure") ??
      this.shadowRoot?.querySelector<HTMLElement>(
        `figure[data-table-id="${pending.tableId}"]`,
      ) ??
      null;
    this.updateRowCalculations(figure, block);
  }

  private handleCellBlur(ev: FocusEvent): void {
    const td = ev.target as HTMLTableCellElement;
    if (!td.dataset.rowIndex || !this.doc) return;
    const figure = td.closest("figure");
    const idx = Number(figure?.dataset.blockIndex ?? -1);
    const block = this.doc.blocks[idx];
    if (!block || block.kind !== "table") return;
    this.commitCell(td, block);
  }

  /**
   * Write the cell's text into the model. Idempotent, and surgical:
   * the edited cell is the live DOM, so committing must not re-render
   * the table (that would destroy the caret mid-typing). Only the
   * row's formula cells and the charts are refreshed in place.
   */
  private commitCell(
    td: HTMLTableCellElement,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    defer = false,
  ): void {
    // A structural edit (context menu, palette) re-renders the table;
    // the focused cell's removal-blur then fires on the OLD figure,
    // and committing it would write the stale text into the SHIFTED
    // model (an inserted row inheriting the old cell's text). Only
    // the live cell at these coordinates may commit.
    if (!td.isConnected) return;
    const fig = td.closest("figure");
    if (!fig || !this.shadowRoot?.contains(fig)) return;
    const live = this.shadowRoot.querySelector(
      `figure[data-block-index="${String(Number(fig.dataset.blockIndex ?? -1))}"] ` +
        `td[data-row-index="${td.dataset.rowIndex ?? ""}"][data-col-index="${td.dataset.colIndex ?? ""}"]`,
    );
    if (live !== td) return;
    const r = Number(td.dataset.rowIndex);
    const c = Number(td.dataset.colIndex);
    const col = block.table.columns[c];
    if (!col || col.type === "formula") return;
    const text = (td.textContent ?? "").trim();
    // Only NUMBER columns coerce; a text cell keeps exactly what was
    // typed - visiting "0.90" in a simple table must not rewrite it.
    const value: string | number =
      col.type === "number" && /^-?[0-9]+(\.[0-9]+)?$/.test(text)
        ? parseFloat(text)
        : text;
    const row = block.table.rows[r];
    if (!row) return;
    if (row[c] === value) {
      // Leaving a cell whose typing is already in the model: its
      // recalculation is all that is left to do.
      if (!defer && this.pendingCell?.td === td) this.flushPendingRecalc();
      return;
    }
    row[c] = value;
    if (defer) {
      this.pendingCell = { td, tableId: block.table.id };
    } else {
      if (this.pendingCell?.td === td) this.pendingCell = null;
      this.updateRowCalculations(td.closest("figure"), block);
    }
    this.emitChange("cell");
  }

  /** Stable hue per option value, so a status is the same chip color
   * in every table (spec: select-columns.md). */
  private chipHue(value: string): number {
    let h = 0;
    for (let i = 0; i < value.length; i++) {
      h = (h * 31 + value.charCodeAt(i)) >>> 0;
    }
    return h % 360;
  }

  /** Render a select/date/datetime cell's content (chips / ISO text).
   * Works on any cell host: a table `td` in the document, or a
   * `.folio-ds-cell` div in the dataset browser. */
  private renderControlCell(
    td: HTMLElement,
    col: Extract<Table["columns"][number], { type: string }>,
    v: Cell | undefined,
  ): void {
    td.textContent = "";
    if (col.type === "select") {
      const raw = String(v ?? "");
      const parts = col.multi
        ? raw
            .split(",")
            .map((x) => x.trim())
            .filter((x) => x !== "")
        : raw === ""
          ? []
          : [raw];
      for (const part of parts) {
        const ok = col.options?.includes(part) ?? false;
        const chip = document.createElement("span");
        chip.className = "folio-chip" + (ok ? "" : " folio-chip-error");
        chip.textContent = part;
        chip.style.setProperty("--chip-hue", String(this.chipHue(part)));
        chip.title = ok
          ? part
          : `'${part}' is not in options: [${(col.options ?? []).join(", ")}]`;
        td.appendChild(chip);
        if (col.multi && parts.indexOf(part) < parts.length - 1) {
          td.appendChild(document.createTextNode(", "));
        }
      }
      if (parts.length === 0) td.textContent = "";
    } else {
      // date / datetime: ISO text in the doc, as today. Keep the
      // calendar button when re-rendering after a picker commit.
      const btn = td.querySelector(".folio-date-btn");
      td.textContent = String(v ?? "");
      if (btn) td.appendChild(btn);
    }
  }

  /** Write a control-chosen value into the model (same path as a
   * typed cell commit). The cell may live in the document's table
   * figure or in the dataset browser. */
  private commitCellValue(
    td: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    value: Cell,
  ): void {
    const r = Number(td.dataset.rowIndex);
    const c = Number(td.dataset.colIndex);
    const row = block.table.rows[r];
    const col = block.table.columns[c];
    if (!row || !col) return;
    if (row[c] === value) return;
    row[c] = value;
    // The owning figure: the cell's own figure in the document, or -
    // for a cell in the dataset browser - the table's figure there.
    const figure = (td.closest("figure") ??
      this.shadowRoot?.querySelector(
        `figure[data-table-id="${block.table.id}"]`,
      )) as HTMLElement | null;
    this.updateRowCalculations(figure, block);
    this.emitChange("cell");
    const recalced = recalcTable(block.table, this.tablePool(), this.memo());
    if (td.closest(".folio-ds-overlay") !== null) {
      // A sheet edit: the in-flow figure's cell must not go stale
      // (the browser's edit is not its DOM), then redraw the sheet
      // so chips, dates, and formula cells all refresh.
      const ftd = figure?.querySelector<HTMLElement>(
        `td[data-row-index="${String(r)}"][data-col-index="${String(c)}"]`,
      );
      if (ftd) this.renderControlCell(ftd, col, recalced.rows[r]?.[c]);
      this.refreshDatasetBrowser();
      return;
    }
    // Re-render this cell's content (chips / date text).
    this.renderControlCell(td, col, recalced.rows[r]?.[c]);
  }

  /** Open the in-cell control for a select/date/datetime cell:
   * dropdown (single select), checkable list (multi), date or
   * datetime-local picker. The cell may be a `td` in the document's
   * table or a `.folio-ds-cell` in the dataset browser. */
  private openCellControl(
    td: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    col: Table["columns"][number],
  ): void {
    this.closeCellControl();
    const r = Number(td.dataset.rowIndex);
    const c = Number(td.dataset.colIndex);
    const current = String(block.table.rows[r]?.[c] ?? "");
    // The sheet's cells clip (overflow: hidden); lift the clip while
    // a pop is open so it is not cut off.
    const overflow = td.style.overflow;
    td.style.position = "relative";
    td.style.overflow = "visible";
    // The "anchor" is the element a click counts as inside: the pop
    // box (multi list), the chip-turned-select (single select), or the
    // invisible date input whose native calendar is open.
    let anchor: HTMLElement | null = null;
    const setAnchor = (
      el: HTMLElement,
      restore: (() => void) | undefined,
    ): void => {
      anchor = el;
      // A mousedown inside the control must not reach the table's
      // handler: revealing the inspector bar shifts the table (and
      // the pop with it) mid-click, and the click then lands off the
      // control's button.
      el.addEventListener("mousedown", (ev) => ev.stopPropagation());
      this.activeCellPop = { pop: el, td, overflow, restore };
    };
    const close = () => this.closeCellControl();
    // The control closes on a click OUTSIDE it (never on blur: the
    // dropdown/picker itself takes focus when clicked). composedPath
    // sees through the shadow boundary, so a click inside the anchor -
    // retargeted to the host at the document listener - still counts
    // as inside.
    this.cellPopOutside = (ev: MouseEvent) => {
      if (anchor !== null && !ev.composedPath().includes(anchor)) close();
    };
    document.addEventListener("mousedown", this.cellPopOutside, true);

    if (col.type === "date" || col.type === "datetime") {
      // The in-cell calendar: a month-grid pop right at the cell.
      // Own calendar, not the native picker - showPicker is not
      // reliable cross-browser and an invisible anchor gives no
      // fallback. The cell's own content (ISO text + calendar icon)
      // stays in place underneath; a typed ISO value still works via
      // the cell's text editing.
      const calPop = this.openDatePicker(td, block, col, current, close);
      setAnchor(calPop, undefined);
      return;
    }

    // select, single or multi
    if (col.multi) {
      const pop = document.createElement("div");
      pop.className = "folio-cell-pop";
      td.appendChild(pop);
      setAnchor(pop, undefined);
      const cur = new Set(
        current
          .split(",")
          .map((x) => x.trim())
          .filter((x) => x !== ""),
      );
      for (const opt of col.options ?? []) {
        const label = document.createElement("label");
        label.className = "folio-cell-opt";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = cur.has(opt);
        cb.addEventListener("change", () => {
          if (cb.checked) cur.add(opt);
          else cur.delete(opt);
        });
        label.appendChild(cb);
        label.appendChild(document.createTextNode(opt));
        pop.appendChild(label);
      }
      const done = document.createElement("button");
      done.type = "button";
      done.className = "folio-cell-done";
      done.textContent = "Done";
      done.addEventListener("click", () => {
        this.commitCellValue(td, block, [...cur].join(", "));
        close();
      });
      pop.appendChild(done);
      pop.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") close();
        if (
          ev.key === "Enter" &&
          (ev.target as HTMLElement).tagName !== "INPUT"
        ) {
          this.commitCellValue(td, block, [...cur].join(", "));
          close();
        }
        ev.stopPropagation();
      });
      (pop.querySelector("input") as HTMLElement | null)?.focus();
      return;
    }

    // Single select: the CHIP itself becomes the dropdown - a styled
    // <select> in the chip's place (same pill, same hue, a caret), not
    // a detached list spaced below the cell (spec: select-columns.md).
    const wrap = document.createElement("span");
    wrap.className = "folio-chip-open";
    const sel = document.createElement("select");
    sel.className = "folio-chip folio-chip-select";
    sel.title = "Choose a value";
    sel.setAttribute("aria-label", col.name);
    sel.style.setProperty("--chip-hue", String(this.chipHue(current)));
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = "(blank)";
    sel.appendChild(blank);
    for (const opt of col.options ?? []) {
      const o = document.createElement("option");
      o.value = opt;
      o.textContent = opt;
      sel.appendChild(o);
    }
    sel.value = col.options?.includes(current) ? current : "";
    const caret = document.createElement("span");
    caret.className = "folio-chip-caret";
    caret.textContent = "▾";
    wrap.append(sel, caret);
    td.textContent = "";
    td.appendChild(wrap);
    setAnchor(wrap, () => {
      // Re-draw the chip on close: a commit already re-rendered the
      // cell; Esc / an outside click lands here unchanged.
      const rr = Number(td.dataset.rowIndex);
      const cc = Number(td.dataset.colIndex);
      const recalced = recalcTable(block.table, this.tablePool(), this.memo());
      this.renderControlCell(td, col, recalced.rows[rr]?.[cc]);
    });
    sel.addEventListener("change", () => {
      this.commitCellValue(td, block, sel.value);
      close();
    });
    sel.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") close();
      ev.stopPropagation();
    });
    sel.focus();
    // Open the native list right away where supported, so the chip
    // literally turns into the dropdown (we are inside the click /
    // Enter gesture here).
    try {
      sel.showPicker();
    } catch {
      // not supported - the styled select still shows in place
    }
  }

  /** The in-cell calendar (spec: date-column-controls.md): a
   * month-grid pop anchored at the cell - prev/next month, today
   * ringed, the current value filled. Clicking a day commits the ISO
   * value (plus the time field's HH:MM for datetime columns) and
   * closes. Returns the pop element (the outside-click anchor). */
  private openDatePicker(
    td: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    col: Table["columns"][number],
    current: string,
    close: () => void,
  ): HTMLElement {
    const pop = document.createElement("div");
    pop.className = "folio-cal-pop";
    pop.contentEditable = "false";
    td.appendChild(pop);
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(current);
    const now = new Date();
    let vy = m ? Number(m[1]) : now.getFullYear();
    let vm = m ? Number(m[2]) - 1 : now.getMonth();
    const pad = (n: number): string => String(n).padStart(2, "0");
    const monthFmt = new Intl.DateTimeFormat(undefined, {
      month: "long",
      year: "numeric",
    });
    const wdFmt = new Intl.DateTimeFormat(undefined, { weekday: "short" });
    // 2026-11-02 is a Monday: weekday labels, Monday-first grid.
    const weekdays = Array.from({ length: 7 }, (_, i) =>
      wdFmt.format(new Date(2026, 10, 2 + i)),
    );
    let timeInput: HTMLInputElement | null = null;

    // Keep the pop inside the viewport: flip above the cell when
    // there is no room below, align right edges when there is no room
    // to the right, clamp to the left edge as a last resort.
    const place = (): void => {
      pop.style.top = "";
      pop.style.bottom = "";
      pop.style.left = "";
      pop.style.right = "";
      const cellRect = td.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 8;
      let r = pop.getBoundingClientRect();
      if (r.bottom > vh - margin && cellRect.top > r.height + margin) {
        pop.style.top = "auto";
        pop.style.bottom = "100%"; // open upward
        r = pop.getBoundingClientRect();
      }
      // A viewport with no room on EITHER side (a short window, a
      // tall row) keeps the pop's bottom edge inside it, riding up
      // over the cell - the pop never leaves the screen. The focus
      // scroll can move the page under the pop between the two
      // checks, so this re-measures like the flip does.
      if (r.bottom > vh - margin) {
        pop.style.bottom = "auto";
        pop.style.top = `${Math.round(vh - margin - r.height - cellRect.top)}px`;
        r = pop.getBoundingClientRect();
      }
      if (r.right > vw - margin) {
        pop.style.left = "auto";
        pop.style.right = "0"; // pop's right edge on the cell's
        r = pop.getBoundingClientRect();
      }
      if (r.left < margin) {
        pop.style.right = "auto";
        pop.style.left = `${Math.round(margin - r.left)}px`;
      }
    };

    const render = (): void => {
      pop.textContent = "";
      const head = document.createElement("div");
      head.className = "folio-cal-head";
      const prev = document.createElement("button");
      prev.type = "button";
      prev.className = "folio-cal-nav";
      prev.textContent = "‹";
      prev.title = "Previous month";
      prev.setAttribute("aria-label", "Previous month");
      const next = document.createElement("button");
      next.type = "button";
      next.className = "folio-cal-nav";
      next.textContent = "›";
      next.title = "Next month";
      next.setAttribute("aria-label", "Next month");
      const title = document.createElement("span");
      title.className = "folio-cal-title";
      title.textContent = monthFmt.format(new Date(vy, vm, 1));
      prev.addEventListener("click", () => {
        vm -= 1;
        if (vm < 0) {
          vm = 11;
          vy -= 1;
        }
        render();
      });
      next.addEventListener("click", () => {
        vm += 1;
        if (vm > 11) {
          vm = 0;
          vy += 1;
        }
        render();
      });
      head.append(prev, title, next);
      pop.appendChild(head);

      const grid = document.createElement("div");
      grid.className = "folio-cal-grid";
      for (const wd of weekdays) {
        const el = document.createElement("span");
        el.className = "folio-cal-wd";
        el.textContent = wd;
        grid.appendChild(el);
      }
      const firstOffset = (new Date(vy, vm, 1).getDay() + 6) % 7;
      const daysInMonth = new Date(vy, vm + 1, 0).getDate();
      for (let i = 0; i < firstOffset; i++)
        grid.appendChild(document.createElement("span"));
      for (let d = 1; d <= daysInMonth; d++) {
        const day = document.createElement("button");
        day.type = "button";
        day.className = "folio-cal-day";
        day.textContent = String(d);
        if (
          vy === now.getFullYear() &&
          vm === now.getMonth() &&
          d === now.getDate()
        )
          day.classList.add("today");
        if (
          m &&
          vy === Number(m[1]) &&
          vm === Number(m[2]) - 1 &&
          d === Number(m[3])
        )
          day.classList.add("selected");
        day.addEventListener("click", () => {
          const iso = `${String(vy)}-${pad(vm + 1)}-${pad(d)}`;
          const value =
            col.type === "datetime"
              ? `${iso}T${timeInput?.value || "09:00"}`
              : iso;
          this.commitCellValue(td, block, value);
          close();
        });
        grid.appendChild(day);
      }
      pop.appendChild(grid);

      if (col.type === "datetime") {
        const row = document.createElement("div");
        row.className = "folio-cal-time";
        timeInput = document.createElement("input");
        timeInput.type = "time";
        timeInput.className = "folio-cell-input";
        timeInput.value = m?.[4] ? `${m[4]}:${m[5]}` : "09:00";
        timeInput.setAttribute("aria-label", "Time");
        timeInput.addEventListener("change", () => {
          if (!timeInput?.value) return;
          const datePart = m
            ? `${m[1]}-${m[2]}-${m[3]}`
            : `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
          this.commitCellValue(td, block, `${datePart}T${timeInput.value}`);
          close();
        });
        row.appendChild(timeInput);
        pop.appendChild(row);
      }
      // Keyboard: focus the selected day, else today, else the 1st -
      // but do NOT let the browser's focus-reveal scroll the page or
      // the table's scroller: place() fits the pop into the viewport
      // itself, and the reveal scroll lands mid-animation where the
      // clamp measures the wrong cell position (and then scrolls
      // again, with no scroll event, past the clamp).
      const focusSel =
        pop.querySelector<HTMLElement>(".folio-cal-day.selected") ??
        pop.querySelector<HTMLElement>(".folio-cal-day.today") ??
        pop.querySelector<HTMLElement>(".folio-cal-day");
      focusSel?.focus({ preventScroll: true });
      place();
    };
    pop.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") close();
      ev.stopPropagation();
    });
    render();
    // The clamp is measured against the viewport, but the page can
    // move while the pop is open. Scroll events are not composed, so
    // they do not cross the shadow root: a window listener alone
    // cannot see the table's own scroller - listen on every
    // scrollable ancestor of the cell as well. The listeners un-arm
    // themselves once the pop is closed.
    const scrollTargets: EventTarget[] = [window];
    for (let a = td.parentElement; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (/(auto|scroll)/.test(`${s.overflow}${s.overflowY}${s.overflowX}`))
        scrollTargets.push(a);
    }
    const onScroll = (): void => {
      if (!pop.isConnected) {
        for (const t of scrollTargets)
          t.removeEventListener("scroll", onScroll, true);
        return;
      }
      place();
    };
    for (const t of scrollTargets) t.addEventListener("scroll", onScroll, true);
    // A bold span inside the pop can ask for a bundled face that is
    // not loaded yet (PT Sans 700 is its own file); the swap grows
    // or shrinks the pop AFTER place() measured it, undoing the
    // viewport clamp. Re-place once the pending loads settle.
    document.fonts.addEventListener(
      "loadingdone",
      () => {
        if (pop.isConnected) place();
      },
      { once: true },
    );
    return pop;
  }

  private activeCellPop: {
    pop: HTMLElement;
    td: HTMLElement;
    overflow: string;
    restore: (() => void) | undefined;
  } | null = null;

  private cellPopOutside: ((ev: MouseEvent) => void) | null = null;

  private closeCellControl(): void {
    if (this.cellPopOutside) {
      document.removeEventListener("mousedown", this.cellPopOutside, true);
      this.cellPopOutside = null;
    }
    if (this.activeCellPop) {
      this.activeCellPop.pop.remove();
      this.activeCellPop.td.style.overflow = this.activeCellPop.overflow;
      this.activeCellPop.restore?.();
      this.activeCellPop = null;
    }
  }

  /** Refresh the row's formula cells and dependent charts in place. */
  private updateRowCalculations(
    figure: HTMLElement | null,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
  ): void {
    this.forgetRecalc();
    const recalced = recalcTable(block.table, this.tablePool(), this.memo());
    // Formulas may reference other rows (_prev, name:row), so an
    // edit ripples through every formula cell of the table, not
    // just the edited row. Text-only updates: no structural
    // re-render, the caret in the edited cell is untouched.
    // The table's rendered cells, found once (a windowed table shows
    // only some rows: one query per cell was thousands of misses).
    const own = cellsOf(figure);
    block.table.columns.forEach((col, c) => {
      if (col.type !== "formula") return;
      for (const [key, cell] of own) {
        const [row, cc] = key.split(":").map(Number);
        if (cc !== c || row === undefined) continue;
        const v = recalced.rows[row]?.[c];
        cell.textContent = formatComputed(v, col.format);
        cell.classList.toggle("num", typeof v === "number");
      }
    });
    this.updateTotalsRow(figure, block);
    this.refreshDependents(block.table.id);
    // Cross-table references ripple: another table's formulas may
    // read this one (budget.r3.q2), so their cells refresh too -
    // text-only updates in place, the edited caret untouched.
    this.rippleFormulas(block.table.id);
  }

  /** Refresh the totals footer in place after a cell edit (text-only,
   * like the formula cells - no re-render, so the caret stays put). */
  private updateTotalsRow(
    figure: HTMLElement | null,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
  ): void {
    if (!block.table.totals?.length) return;
    const foot = figure?.querySelector<HTMLElement>("tfoot tr.folio-totals");
    if (!foot) return;
    let totals: Map<number, Cell>;
    try {
      totals = recalcTotals(block.table, this.tablePool(), this.memo());
    } catch (e) {
      foot.title = `Totals error: ${e instanceof Error ? e.message : String(e)}`;
      return;
    }
    for (const td of Array.from(
      foot.querySelectorAll<HTMLTableCellElement>("td[data-col-index]"),
    )) {
      const ci = Number(td.dataset.colIndex ?? -1);
      const col = block.table.columns[ci];
      const tv = totals.get(ci);
      if (tv !== undefined && col) {
        td.textContent = formatComputed(tv, col.format);
        td.classList.toggle("num", typeof tv === "number");
      }
    }
  }

  /**
   * Every OTHER table's formula cells, recalculated in place (text
   * only, never a re-render, so a caret anywhere stays put): after a
   * table they may read changed - an edited table, or a compute
   * block's output (ADR-0030).
   */
  private rippleFormulas(changedId: string): void {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    for (const other of this.doc?.blocks ?? []) {
      if (other.kind !== "table" || other.table.id === changedId) {
        continue;
      }
      const otherFigure = host?.querySelector(
        `figure[data-table-id="${other.table.id}"]`,
      ) as HTMLElement | null;
      if (!otherFigure) continue;
      let recalcedOther;
      try {
        recalcedOther = recalcTable(other.table, this.tablePool(), this.memo());
      } catch {
        continue; // its own error renders on its next full render
      }
      const theirs = cellsOf(otherFigure);
      other.table.columns.forEach((col, c) => {
        if (col.type !== "formula") return;
        for (const [key, cell] of theirs) {
          const [row, cc] = key.split(":").map(Number);
          if (cc !== c || row === undefined) continue;
          const v = recalcedOther.rows[row]?.[c];
          cell.textContent = formatComputed(v, col.format);
          if (typeof v === "number") cell.classList.add("num");
          cell.classList.toggle("num", typeof v === "number");
        }
      });
    }
  }

  /**
   * The cell a keyboard event applies to. Engines move focus to the
   * article when text is typed into a nested editable cell (the
   * caret stays in the cell), so the event target is often the
   * article: resolve in order - the event target, the caret (via the
   * shadow root's selection, Chromium), then the last focused cell
   * while focus is still inside this component (WebKitGTK has no
   * pierceable selection API at all).
   */
  private resolveCell(target: EventTarget | null): HTMLTableCellElement | null {
    if (target instanceof Element) {
      const td = target.closest(
        "td[data-row-index]",
      ) as HTMLTableCellElement | null;
      if (td) {
        this.lastCell = td;
        return td;
      }
    }
    const root = this.shadowRoot as
      | (ShadowRoot & {
          getSelection?: () => Selection | null;
        })
      | null;
    const sel = root?.getSelection?.();
    if (sel && sel.anchorNode !== null) {
      let n: Node | null = sel.anchorNode;
      while (n !== null && !(n instanceof HTMLTableCellElement)) {
        n = n.parentNode;
      }
      if (
        n instanceof HTMLTableCellElement &&
        n.dataset.rowIndex !== undefined
      ) {
        this.lastCell = n;
        return n;
      }
      // The caret is resolvable and NOT in a cell: it is
      // authoritative. A stale lastCell must not win here, or Enter
      // in a paragraph after using a table adds a table row instead
      // of splitting the paragraph.
      this.lastCell = null;
      return null;
    }
    // No pierceable selection (WebKitGTK typing in a cell steals
    // focus to the article): the last focused cell is the best
    // available context - but the most recent CLICK still wins:
    // it resolves through the shadow root's hit testing, which is
    // the one pierce available on WebKitGTK. Without this, Enter
    // in a paragraph after using a table grew the table (the
    // focused article kept the stale cell authoritative).
    if (
      this.lastCell !== null &&
      this.shadowRoot?.contains(this.lastCell) === true &&
      this.shadowRoot?.activeElement !== null
    ) {
      if (this.lastBlock !== null && !this.lastBlock.contains(this.lastCell)) {
        this.lastCell = null;
        return null;
      }
      return this.lastCell;
    }
    return null;
  }

  private refreshTableBlock(
    stale: HTMLElement | null,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
  ): void {
    if (!stale || !this.doc || !this.shadowRoot) return;
    this.forgetRecalc();
    const idx = Number(stale.dataset.blockIndex ?? -1);
    // A blur handler may already have replaced the figure: refresh
    // whichever figure is the block's now.
    const host = this.shadowRoot.querySelector("article.folio-doc");
    const figure = stale.isConnected
      ? stale
      : host?.querySelector<HTMLElement>(
          `:scope > [data-block-index="${String(idx)}"]`,
        );
    if (!host || !figure || figure.parentElement !== host) return;
    const fresh = this.renderTable(block, idx);
    fresh.dataset.blockIndex = String(idx);
    host.replaceChild(fresh, figure);
    this.refreshDependents(block.table.id);
  }

  /**
   * Everything drawn FROM a table, after its data changed: every chart
   * (a chart may read any table), and the models bound to it
   * (`params=@table`). ONE place, so no edit path forgets one.
   */
  private refreshDependents(tableId: string): void {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    for (const cf of Array.from(
      host?.querySelectorAll<HTMLElement>("[data-chart-source]") ?? [],
    )) {
      this.drawChart(cf);
    }
    // Kanban boards reading this dataset redraw in place (their
    // cards are the table's rows).
    for (const kb of Array.from(
      host?.querySelectorAll<HTMLElement>("[data-kanban-source]") ?? [],
    )) {
      this.drawKanban(kb);
    }
    // Motion figures reading this dataset redraw in place.
    // Flow diagrams (mermaid block with flow=@table) redraw too.
    for (const df of Array.from(
      host?.querySelectorAll<HTMLElement>(
        "figure.folio-diagram[data-diagram-flow]",
      ) ?? [],
    )) {
      if (df.dataset.diagramFlow !== tableId) continue;
      void this.drawDiagram(df);
    }
    for (const mf of Array.from(
      host?.querySelectorAll<HTMLElement>(
        "figure.folio-motion[data-motion-source]",
      ) ?? [],
    )) {
      if (mf.dataset.motionSource !== tableId) continue;
      const idx = Number(mf.dataset.blockIndex ?? -1);
      const b = this.doc?.blocks[idx];
      if (b?.kind === "motion" && mf.parentElement) {
        mf.parentElement.replaceChild(this.renderMotion(b, idx), mf);
      }
    }
    for (const mf of Array.from(
      host?.querySelectorAll<HTMLElement>("figure.folio-jscad") ?? [],
    )) {
      if (this.jscadParams(mf)?.table === tableId) void this.drawJscad(mf);
    }
    // Vega-Lite charts reading this dataset ("name": "@table").
    for (const vf of Array.from(
      host?.querySelectorAll<HTMLElement>("figure.folio-vega-lite") ?? [],
    )) {
      const src = vf.querySelector<HTMLElement>("pre.folio-code > code");
      let refs: string[] = [];
      try {
        refs = vegaDataRefs(JSON.parse(src ? this.codeText(src) : ""));
      } catch {
        continue;
      }
      if (refs.includes(tableId)) void this.drawVegaLite(vf);
    }
    // Compute blocks reading this dataset (data=@a,@b) - and, on a
    // compute output, the charts and formulas bound to it, which
    // refreshDependents redraws when the compute block republishes
    // (spec: compute-blocks.md, "Outputs").
    for (const cf of Array.from(
      host?.querySelectorAll<HTMLElement>("figure.folio-compute") ?? [],
    )) {
      if (this.computeBinding(cf)?.data.includes(tableId))
        void this.drawCompute(cf);
    }
  }

  /**
   * Convert the caret's block to a heading level or a paragraph
   * (the toolbar's H1/H2/P buttons in document view). execCommand
   * cannot act inside the shadow tree, so the conversion is
   * model-level.
   */
  setBlockKind(kind: "h1" | "h2" | "h3" | "p"): void {
    if (!this.doc) return;
    const idx = this.blockIndexAtCaret();
    if (idx < 0) return;
    const block = this.doc.blocks[idx];
    // Figures are generated blocks - they have no text to turn into a
    // heading or paragraph.
    if (!block || isFigureBlock(block)) {
      return;
    }
    // A list unlists into one block PER ITEM - merging its items
    // into one paragraph would run them together on the page.
    const texts = block.kind === "list" ? flattenList(block) : [block.text];
    if (kind === "p") {
      if (block.kind === "prose") return;
      this.doc.blocks.splice(
        idx,
        1,
        ...texts.map((text): DocBlock => ({ kind: "prose", text })),
      );
    } else {
      const level = kind === "h1" ? 1 : kind === "h2" ? 2 : 3;
      if (block.kind === "heading" && block.level === level) return;
      this.doc.blocks.splice(
        idx,
        1,
        ...texts.map((text): DocBlock => ({ kind: "heading", level, text })),
      );
    }
    this.render();
    this.emitChange();
    this.focusBlockStart(idx);
  }

  /**
   * Toggle the caret's block as a list (spec: docs/specs/lists.md):
   * a paragraph becomes a one-item list (its source line breaks are
   * soft wraps, not items); a list of the same kind unlists into one
   * paragraph per item; a list of the other kind switches between
   * bulleted and numbered.
   */
  toggleList(ordered: boolean): void {
    if (!this.doc) return;
    // In a SUB-list, the buttons switch that sub-list's kind - the
    // outer list is left alone (a bulleted list under a numbered
    // item). The same kind again is a no-op there.
    const li = this.caretListItem();
    const list = li?.parentElement;
    if (li && list && list.parentElement?.tagName === "LI") {
      const want = ordered ? "OL" : "UL";
      if (list.tagName !== want) {
        this.moveListItem(li, () => swapListTag(list, want));
      }
      return;
    }
    const idx = this.blockIndexAtCaret();
    if (idx < 0) return;
    const block = this.doc.blocks[idx];
    if (!block) return;
    if (block.kind === "list") {
      if (block.ordered === ordered) {
        this.doc.blocks.splice(
          idx,
          1,
          ...flattenList(block).map((text): DocBlock => ({
            kind: "prose",
            text,
          })),
        );
      } else {
        // Only the top level switches kind; sub-lists keep theirs.
        this.doc.blocks[idx] = { kind: "list", ordered, items: block.items };
      }
    } else if (block.kind === "prose" || block.kind === "heading") {
      this.doc.blocks[idx] = {
        kind: "list",
        ordered,
        items: [{ text: block.text }],
      };
    } else {
      return;
    }
    this.render();
    this.emitChange();
    this.focusBlockStart(idx, true);
  }

  /**
   * The caret inside this shadow root. Chromium has
   * `shadowRoot.getSelection()`; WebKit (the Linux desktop's
   * WebKitGTK) does not - there, the standard
   * `getComposedRanges({ shadowRoots })` is the only way to see a
   * caret inside the component. Without it every caret-aware command
   * acted on the last CLICKED block instead.
   */
  private caretPoint(): {
    node: Node;
    offset: number;
    collapsed: boolean;
    endNode: Node;
    endOffset: number;
  } | null {
    const root = this.shadowRoot as
      (ShadowRoot & { getSelection?: () => Selection | null }) | null;
    if (!root) return null;
    if (typeof root.getSelection === "function") {
      const sel = root.getSelection();
      return sel && sel.rangeCount > 0 && sel.anchorNode
        ? {
            node: sel.anchorNode,
            offset: sel.anchorOffset,
            collapsed: sel.isCollapsed,
            endNode: sel.focusNode ?? sel.anchorNode,
            endOffset: sel.focusNode ? sel.focusOffset : sel.anchorOffset,
          }
        : null;
    }
    const ds = document.getSelection() as
      | (Selection & { getComposedRanges?: (...a: unknown[]) => StaticRange[] })
      | null;
    if (!ds?.getComposedRanges) return null;
    let ranges: StaticRange[] = [];
    try {
      ranges = ds.getComposedRanges({ shadowRoots: [root] });
    } catch {
      try {
        ranges = ds.getComposedRanges(root);
      } catch {
        return null;
      }
    }
    const r = ranges[0];
    return r && root.contains(r.startContainer)
      ? {
          node: r.startContainer,
          offset: r.startOffset,
          collapsed: r.collapsed,
          endNode: r.endContainer,
          endOffset: r.endOffset,
        }
      : null;
  }

  /** Put the caret at `node`/`offset`: the shadow selection where it
   * exists (Chromium), else the document selection (WebKit accepts a
   * shadow node there). */
  private setCaret(node: Node, offset: number): void {
    const root = this.shadowRoot as
      (ShadowRoot & { getSelection?: () => Selection | null }) | null;
    const sel =
      typeof root?.getSelection === "function"
        ? root.getSelection()
        : document.getSelection();
    if (!sel) return;
    const max =
      node.nodeType === Node.TEXT_NODE
        ? (node.textContent ?? "").length
        : node.childNodes.length;
    const at = Math.min(offset, max);
    // setBaseAndExtent, not addRange: WebKit silently IGNORES
    // addRange() for a range inside a shadow root.
    sel.setBaseAndExtent(node, at, node, at);
  }

  /**
   * The caret position nearest the pointer inside `el`. Uses
   * document.caretRangeFromPoint where it pierces the shadow root
   * (Chromium); where it does not (WebKitGTK returns the shadow host),
   * scans el's text boundaries for the one whose caret rect is nearest
   * the click - so clicking mid-text, or past the end of a short
   * label like a new column's default heading, lands where the eye
   * says on every engine.
   */
  private caretNearPoint(
    el: HTMLElement,
    x: number,
    y: number,
  ): { node: Node; offset: number } | null {
    const range = document.caretRangeFromPoint(x, y);
    if (range && el.contains(range.startContainer)) {
      return { node: range.startContainer, offset: range.startOffset };
    }
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let best: { node: Node; offset: number; d: number } | null = null;
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const len = t.textContent?.length ?? 0;
      for (let i = 0; i <= len; i++) {
        const r = document.createRange();
        r.setStart(t, i);
        r.collapse(true);
        const rect = r.getBoundingClientRect();
        const d = Math.hypot(rect.left - x, rect.top + rect.height / 2 - y);
        if (!best || d < best.d) best = { node: t, offset: i, d };
      }
    }
    return best ? { node: best.node, offset: best.offset } : null;
  }

  /** The caret as it was when the host's UI took focus. */
  private savedCaret: { node: Node; offset: number } | null = null;

  /**
   * Remember the caret before the host's UI (the command palette)
   * takes focus; `restoreCaret` puts it back after. Closing a dialog
   * refocuses the article with the caret at its START - commands run
   * from the palette would otherwise act on the first block.
   */
  saveCaret(): void {
    this.savedCaret = this.caretPoint();
  }

  restoreCaret(): void {
    const at = this.savedCaret;
    if (!at || !at.node.isConnected) return;
    this.shadowRoot
      ?.querySelector<HTMLElement>("article.folio-doc")
      ?.focus({ preventScroll: true });
    this.setCaret(at.node, at.offset);
    this.trackCaret();
  }

  /** The caret's list item, if it is in one (and still attached). */
  private caretListItem(): HTMLElement | null {
    this.trackCaret();
    const li = this.lastLi;
    return li?.isConnected && li.closest("article.folio-doc") ? li : null;
  }

  /**
   * Move a list item in the DOM, keeping the caret where it was, then
   * sync the model (spec: docs/specs/lists.md, Tab / Shift+Tab).
   */
  private moveListItem(li: HTMLElement, move: () => void): void {
    const at = this.caretPoint();
    move();
    if (at && li.contains(at.node)) this.setCaret(at.node, at.offset);
    this.syncFromDom();
    this.emitChange();
  }

  /** Put the caret at the start of `el`. */
  private placeCaret(el: HTMLElement): void {
    this.setCaret(el, 0);
  }

  /** Tab: nest the caret's item under the item above it. */
  indentListItem(): boolean {
    const li = this.caretListItem();
    const prev = li?.previousElementSibling;
    const list = li?.parentElement;
    if (!li || !list || prev?.tagName !== "LI") return false;
    this.moveListItem(li, () => {
      let sub = Array.from(prev.children).find(
        (c) => c.tagName === "UL" || c.tagName === "OL",
      );
      if (!sub) {
        sub = document.createElement(list.tagName.toLowerCase());
        prev.appendChild(sub);
      }
      sub.appendChild(li);
    });
    return true;
  }

  /** Shift+Tab: lift the caret's item one level, keeping order. */
  outdentListItem(): boolean {
    const li = this.caretListItem();
    const list = li?.parentElement;
    const parentLi = list?.parentElement;
    if (!li || !list) return false;
    // On a TOP-level item, Shift+Tab steps out of the list entirely.
    if (parentLi?.tagName !== "LI") return this.liftOutOfList(li);
    this.moveListItem(li, () => {
      // Later siblings stay AFTER it: they become its own sub-list.
      const followers = Array.from(list.children).filter(
        (c) =>
          c !== li &&
          li.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
      if (followers.length > 0) {
        let own = Array.from(li.children).find(
          (c) => c.tagName === "UL" || c.tagName === "OL",
        );
        if (!own) {
          own = document.createElement(list.tagName.toLowerCase());
          li.appendChild(own);
        }
        for (const f of followers) own.appendChild(f);
      }
      parentLi.after(li);
      if (list.children.length === 0) list.remove();
    });
    return true;
  }

  /**
   * Turn a TOP-level list item into a paragraph, splitting the list
   * around it (spec: docs/specs/lists.md): items before stay, the
   * item's own sub-list and the items after follow the paragraph as
   * lists (a numbered tail keeps counting). The caret stays put.
   */
  private liftOutOfList(li: HTMLElement): boolean {
    const list = li.parentElement;
    if (!list?.parentElement?.matches("article.folio-doc")) return false;
    const at = this.caretPoint();
    const isSub = (c: Element): boolean => /^(UL|OL)$/.test(c.tagName);
    const sub = Array.from(li.children).find(isSub) as HTMLElement | undefined;
    const before = Array.from(list.children).indexOf(li);
    const after = Array.from(list.children).slice(before + 1);
    const p = document.createElement("p");
    for (const n of Array.from(li.childNodes)) if (n !== sub) p.appendChild(n);
    if (p.childNodes.length === 0) p.appendChild(document.createElement("br"));
    const tail: HTMLElement[] = sub ? [sub] : [];
    if (after.length > 0) {
      const rest = document.createElement(list.tagName.toLowerCase());
      if (list instanceof HTMLOListElement) {
        (rest as HTMLOListElement).start = list.start + before + 1;
      }
      rest.append(...after);
      tail.push(rest);
    }
    li.remove();
    list.after(p, ...tail);
    if (list.children.length === 0) list.remove();
    if (at && p.contains(at.node)) this.setCaret(at.node, at.offset);
    else this.setCaret(p, 0);
    this.syncFromDom();
    this.emitChange();
    this.trackCaret();
    return true;
  }

  /** Whether the caret is collapsed at the very start of `li`'s text. */
  private caretAtItemStart(li: HTMLElement): boolean {
    const at = this.caretPoint();
    if (!at?.collapsed || !li.contains(at.node)) return false;
    const r = document.createRange();
    r.setStart(li, 0);
    r.setEnd(at.node, at.offset);
    return r.toString().replace(/\u200b/g, "") === "";
  }

  /** Whether the caret sits in a list, and which kind. */
  listAtCaret(): "bulleted" | "numbered" | null {
    const block = this.doc?.blocks[this.blockIndexAtCaret()];
    if (block?.kind !== "list") return null;
    return block.ordered ? "numbered" : "bulleted";
  }

  /**
   * The Markdown habit: `- ` (or `* `, `1. `) typed at the start of
   * an otherwise empty paragraph turns it into a list.
   */
  private autoformatList(): boolean {
    if (!this.doc) return false;
    // Inside a list item: `- ` / `1. ` typed into an EMPTY item sets
    // that list's kind - the Markdown habit, at any depth.
    const li = this.caretListItem();
    const own = li
      ? Array.from(li.childNodes)
          .filter((n) => !(n instanceof Element && /^(UL|OL)$/.test(n.tagName)))
          .map((n) => n.textContent ?? "")
          .join("")
      : "";
    const lm = /^(?:([-*+])|(\d{1,9})[.)])[ \u00a0]$/.exec(own);
    if (li && lm) {
      const list = li.parentElement;
      this.moveListItem(li, () => {
        for (const n of Array.from(li.childNodes)) {
          if (!(n instanceof Element && /^(UL|OL)$/.test(n.tagName)))
            n.remove();
        }
        li.prepend(document.createElement("br"));
        const want = lm[2] !== undefined ? "OL" : "UL";
        if (list && list.tagName !== want) swapListTag(list, want);
      });
      this.placeCaret(li);
      return true;
    }
    const idx = this.blockIndexAtCaret();
    const block = this.doc.blocks[idx];
    if (block?.kind !== "prose") return false;
    const m = /^(?:([-*+])|(1)[.)])[ \u00a0]$/.exec(block.text);
    if (!m) return false;
    this.doc.blocks[idx] = {
      kind: "list",
      ordered: m[2] !== undefined,
      items: [{ text: "" }],
    };
    this.render();
    this.focusBlockStart(idx);
    return true;
  }

  /**
   * Insert an empty Mermaid diagram block after the caret's block
   * (the toolbar's diagram button).
   */
  insertDiagram(): void {
    this.insertDiagramOfType("flowchart");
  }

  /**
   * Insert a diagram of one mermaid type, after the caret's block: the
   * block starts as that type's starter (spec:
   * docs/specs/diagrams-mermaid.md). Only flowcharts have structure
   * gestures; the rest render and are edited as text.
   */
  insertDiagramOfType(id: DiagramTypeId): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const idx = this.blockIndexAtCaret();
    const at = idx >= 0 ? idx + 1 : this.doc.blocks.length;
    this.doc.blocks.splice(at, 0, {
      kind: "diagram",
      diagram: {
        id: `diagram-${Date.now().toString(36)}`,
        text: diagramType(id).starter,
      },
    });
    this.render();
    this.emitChange("insert");
  }

  /**
   * The caret position nearest a point inside one paragraph of
   * this component's tree, computed geometrically. Every
   * document-level caret API (caretRangeFromPoint,
   * caretPositionFromPoint, getComposedRanges) retargets to the
   * shadow host in WebKitGTK (verified against 2.54, the Tauri
   * engine), so the only pierce is the shadow root's own hit
   * testing - and even that resolves the block, not the offset.
   * The offset is found by walking the paragraph's text nodes and
   * measuring caret rects. The vertical term dominates: the right
   * line first, then the nearest horizontal position - real
   * users release drags a few pixels off the line.
   */
  private caretFromPointIn(
    p: HTMLElement,
    x: number,
    y: number,
  ): { node: Node; offset: number; dist: number } | null {
    let best: { node: Node; offset: number } | null = null;
    let bestDist = Infinity;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let node: Node | null = walker.nextNode();
    while (node !== null) {
      const len = node.textContent?.length ?? 0;
      for (let i = 0; i <= len; i++) {
        range.setStart(node, i);
        range.collapse(true);
        const rect = range.getClientRects()[0];
        if (rect) {
          const caretX = i === len ? rect.right : rect.left;
          const dx = Math.abs(caretX - x);
          const dy = Math.abs((rect.top + rect.bottom) / 2 - y);
          const dist = dy * 4 + dx;
          if (dist < bestDist) {
            bestDist = dist;
            best = { node, offset: i };
          }
        }
      }
      node = walker.nextNode();
    }
    return best ? { ...best, dist: bestDist } : null;
  }

  /**
   * The caret position nearest a point anywhere in the article's
   * prose, for engines where caretRangeFromPoint does not pierce
   * (WebKitGTK): the best geometric position across every prose
   * paragraph. Chromium's caretRangeFromPoint pierces and handles
   * pointer slop natively, so it is the fast path there.
   */
  private caretOverParagraphs(
    x: number,
    y: number,
  ): { node: Node; offset: number; p: HTMLElement } | null {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    if (!host) return null;
    const pierced = document.caretRangeFromPoint(x, y);
    if (pierced) {
      const n = pierced.startContainer;
      const p = (n instanceof Element ? n : (n.parentElement ?? null))?.closest(
        "p[data-block-index]",
      ) as HTMLElement | null;
      if (p) return { node: n, offset: pierced.startOffset, p };
    }
    let best: { node: Node; offset: number; p: HTMLElement } | null = null;
    let bestDist = Infinity;
    for (const p of Array.from(
      host.querySelectorAll<HTMLElement>("p[data-block-index]"),
    )) {
      const c = this.caretFromPointIn(p, x, y);
      if (c && c.dist < bestDist) {
        bestDist = c.dist;
        best = { node: c.node, offset: c.offset, p };
      }
    }
    return best;
  }

  /**
   * The text Range between two caret points, or null when the two
   * points do not describe a usable non-collapsed prose selection.
   * The endpoints may sit in different paragraphs, but only in
   * ADJACENT ones - a selection spanning a heading or a generated
   * block between the endpoints would wrap non-prose content.
   */
  private rangeBetweenPoints(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): Range | null {
    if (Math.hypot(x1 - x0, y1 - y0) <= 3) return null;
    const c0 = this.caretOverParagraphs(x0, y0);
    const c1 = this.caretOverParagraphs(x1, y1);
    if (!c0 || !c1) return null;
    const adjacent =
      c0.p === c1.p ||
      c0.p.nextElementSibling === c1.p ||
      c1.p.nextElementSibling === c0.p;
    if (!adjacent) return null;
    const range = document.createRange();
    const forward =
      c0.node === c1.node
        ? c0.offset <= c1.offset
        : (c0.node.compareDocumentPosition(c1.node) &
            Node.DOCUMENT_POSITION_FOLLOWING) !==
          0;
    const [start, end] = forward ? [c0, c1] : [c1, c0];
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    return range.collapsed ? null : range;
  }

  /**
   * The word around a point, mirroring the browser's double-click
   * word selection. A drag never runs for a double click, so
   * without this the fallback had nothing to format after the
   * most common selection gesture of all.
   */
  private wordRangeAt(x: number, y: number): Range | null {
    const c = this.caretOverParagraphs(x, y);
    if (!c || c.node.nodeType !== Node.TEXT_NODE) return null;
    const text = c.node.textContent ?? "";
    const isWord = (ch: string | undefined): boolean =>
      ch !== undefined && /[\w]/.test(ch);
    if (!isWord(text[c.offset]) && !isWord(text[c.offset - 1])) {
      return null;
    }
    let s = c.offset;
    let e = c.offset;
    while (s > 0 && isWord(text[s - 1])) s--;
    while (e < text.length && isWord(text[e])) e++;
    if (e <= s) return null;
    const range = document.createRange();
    range.setStart(c.node, s);
    range.setEnd(c.node, e);
    return range;
  }

  /**
   * The first text position inside the range, for the "what you
   * see is what you toggle" rule. A selection that begins exactly
   * at a format boundary (the caret before a <strong> and the
   * caret at its first text position are the same visual point)
   * must still toggle the format its first visible character
   * carries - starting the ancestor walk at the range's raw start
   * container would miss the element and wrap instead.
   */
  private firstPositionNodeInRange(range: Range): Node | null {
    const startNode = range.startContainer;
    const startLen = startNode.textContent?.length ?? 0;
    if (startNode.nodeType === Node.TEXT_NODE && range.startOffset < startLen) {
      return startNode;
    }
    const walker = document.createTreeWalker(
      range.commonAncestorContainer,
      NodeFilter.SHOW_TEXT,
    );
    let n: Node | null = null;
    while ((n = walker.nextNode()) !== null) {
      if (n === startNode) {
        if (range.startOffset < (n.textContent?.length ?? 0)) return n;
        continue;
      }
      if (range.intersectsNode(n)) return n;
    }
    return null;
  }

  /**
   * Apply (or remove) an inline semantic format around the current
   * selection (the toolbar's inline format buttons in document
   * view). execCommand cannot act on a selection inside the shadow
   * tree, so this wraps the selection range with the semantic
   * element directly - or unwraps the matching ancestor when the
   * selection already carries the format. The selection resolves
   * in order: the shadow root's selection (Chromium), then the
   * last mouse-drag range (WebKitGTK, which exposes no pierceable
   * selection API - without the fallback every click reported
   * "Select some text first"). Returns false when there is nothing
   * usable to format.
   */
  applyInlineFormat(
    tag: "strong" | "em" | "del" | "ins" | "sub" | "sup",
  ): boolean {
    const root = this.shadowRoot as
      | (ShadowRoot & {
          getSelection?: () => Selection | null;
        })
      | null;
    const sel = root?.getSelection?.();
    let range: Range;
    let anchorNode: Node | null;
    if (sel && sel.rangeCount > 0 && sel.anchorNode !== null) {
      range = sel.getRangeAt(0);
      anchorNode = sel.anchorNode;
    } else if (
      this.dragRange !== null &&
      this.dragRange.startContainer.isConnected
    ) {
      range = this.dragRange.cloneRange();
      anchorNode = range.startContainer;
    } else {
      return false;
    }
    const anchorEl =
      anchorNode instanceof Element
        ? anchorNode
        : (anchorNode?.parentElement ?? null);
    const block = anchorEl?.closest("[data-block-index]") as HTMLElement | null;
    if (!block || !INLINE_BLOCKS.has(block.tagName) || !block.isConnected) {
      return false;
    }

    const synonyms: Record<string, string[]> = {
      strong: ["STRONG", "B"],
      em: ["EM", "I"],
      del: ["DEL", "S", "STRIKE"],
      ins: ["INS", "U"],
      sub: ["SUB"],
      sup: ["SUP"],
    };
    const tags = synonyms[tag] ?? [];
    let n: Node | null =
      this.firstPositionNodeInRange(range) ?? anchorNode ?? null;
    while (n && n !== block) {
      if (n instanceof Element && tags.includes(n.tagName)) {
        // Toggle off: unwrap the existing format element.
        n.replaceWith(...Array.from(n.childNodes));
        this.syncFromDom();
        this.emitChange();
        return true;
      }
      n = n.parentNode;
    }
    if (range.collapsed) return false;
    const wrap = document.createElement(tag);
    try {
      wrap.appendChild(range.extractContents());
      range.insertNode(wrap);
      if (sel) {
        const after = document.createRange();
        after.selectNodeContents(wrap);
        sel.removeAllRanges();
        sel.addRange(after);
      }
    } catch {
      return false;
    }
    this.syncFromDom();
    this.emitChange();
    return true;
  }

  /**
   * Insert an empty equation block after the caret's block (the
   * insert group's equation button).
   */
  insertMath(): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    const idx = this.blockIndexAtCaret();
    const at = idx >= 0 ? idx + 1 : this.doc.blocks.length;
    this.doc.blocks.splice(at, 0, {
      kind: "math",
      text: "E = mc^2",
    });
    this.render();
    this.emitChange();
    // A new equation is for writing: its editor opens with the
    // placeholder selected, so typing replaces it (focus fell to the
    // page body, and typed LaTeX went nowhere).
    const fig = this.shadowRoot?.querySelector<HTMLElement>(
      `article.folio-doc > [data-block-index="${String(at)}"]`,
    );
    fig?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    const ta = fig?.querySelector<HTMLTextAreaElement>(
      ".folio-inspector textarea",
    );
    ta?.focus();
    ta?.select();
  }

  /**
   * Toggle the caret's block between prose and a fenced code block
   * (the toolbar's code button in document view).
   */
  toggleCodeBlock(): void {
    if (!this.doc) return;
    const idx = this.blockIndexAtCaret();
    if (idx < 0) return;
    const block = this.doc.blocks[idx];
    if (!block) return;
    if (block.kind === "prose") {
      this.doc.blocks[idx] = { kind: "code", text: block.text };
      this.render();
      this.emitChange();
      this.focusBlockStart(idx);
    } else if (block.kind === "code") {
      this.doc.blocks[idx] = { kind: "prose", text: block.text };
      this.render();
      this.emitChange();
      this.focusBlockStart(idx);
    }
  }

  /** Re-rendering loses the caret; put it back at the block start. */
  private focusBlockStart(idx: number, atEnd = false): void {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const child = (host?.children[idx] ?? null) as HTMLElement | null;
    // A code figure's caret belongs in its body, not its header; a
    // list's, in its first (or last) item.
    const el =
      child?.querySelector<HTMLElement>("pre.folio-code > code") ??
      (child && /^(UL|OL)$/.test(child.tagName)
        ? child.querySelector<HTMLElement>(atEnd ? "li:last-of-type" : "li")
        : null) ??
      child;
    if (!el) return;
    el.focus();
    (host as HTMLElement | null)?.focus({ preventScroll: true });
    // The caret goes in through setCaret: WebKit ignores addRange()
    // inside a shadow root (the bullet button dropped focus on the
    // desktop app).
    let node: Node = el;
    if (atEnd) {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let t = w.nextNode(); t; t = w.nextNode()) node = t;
      this.setCaret(
        node,
        node === el ? el.childNodes.length : (node.textContent ?? "").length,
      );
    } else {
      this.setCaret(el, 0);
    }
    this.trackCaret();
  }

  /**
   * The block index at the caret: the shadow selection's anchor
   * (Chromium), or the last clicked block (tracked via shadow-root
   * hit testing, which pierces in every engine).
   */
  private blockIndexAtCaret(): number {
    let n: Node | null = this.caretPoint()?.node ?? null;
    while (n !== null && !(n instanceof HTMLElement)) {
      n = n.parentNode;
    }
    let el: HTMLElement | null =
      n instanceof HTMLElement
        ? (n.closest("[data-block-index]") as HTMLElement | null)
        : null;
    if (el === null) el = this.lastBlock;
    return Number(el?.dataset.blockIndex ?? -1);
  }

  /**
   * Is the caret at the very END of block idx's content? Used for
   * Enter: at a heading's end the key opens a paragraph after the
   * block; mid-heading the engine's native split stays.
   */
  private caretAtBlockEnd(idx: number): boolean {
    const at = this.caretPoint();
    if (!at) return false;
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const el = host?.children[idx] as HTMLElement | undefined;
    if (!el) return false;
    let n: Node | null = at.node;
    while (n !== null && n !== el) n = n.parentNode;
    if (n === null) return false; // the caret is not in this block
    const end = document.createRange();
    end.selectNodeContents(el);
    end.collapse(false);
    try {
      return end.comparePoint(at.node, at.offset) >= 0;
    } catch {
      return false;
    }
  }

  /** True when the caret sits at the very end of block idx's text.
   * (caretAtBlockEnd's comparePoint misses the boundary case
   * (lastTextNode, len) vs (block, childCount) - it returns -1 there -
   * so measure the text up to the caret instead.) */
  private caretAtTextEndOfBlock(
    idx: number,
    at: { node: Node; offset: number },
  ): boolean {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const el = host?.children[idx] as HTMLElement | undefined;
    if (!el) return false;
    let n: Node | null = at.node;
    while (n !== null && n !== el) n = n.parentNode;
    if (n === null) return false; // the caret is not in this block
    const r = document.createRange();
    r.selectNodeContents(el);
    try {
      r.setEnd(at.node, at.offset);
    } catch {
      return false;
    }
    return r.toString().length === (el.textContent ?? "").length;
  }

  /** Append an empty paragraph and focus it - the way to add content
   * below a trailing non-editable figure (image, chart, ...). */
  private appendParagraphAtEnd(): void {
    if (!this.doc) return;
    this.doc.blocks.push({ kind: "prose", text: "" });
    this.render();
    this.emitChange();
    this.focusBlockStart(this.doc.blocks.length - 1);
  }

  /**
   * Insert a SIMPLE table (a standard Markdown pipe table) after the
   * caret's block - what a Markdown user expects (spec: docs/specs/
   * simple-tables.md). `insertDataset` inserts a typed dataset.
   */
  insertTable(): void {
    this.insertTableBlock(true);
  }

  /** Insert a typed dataset (`::: table`) after the caret's block. */
  insertDataset(): void {
    this.insertTableBlock(false);
  }

  private insertTableBlock(simple: boolean): void {
    if (!this.doc) return;
    this.adoptPageEdits();
    // After the caret's block (tracked through the shadow root -
    // window.getSelection() cannot see inside it, which appended
    // every new table at the END of the document).
    const at = this.blockIndexAtCaret();
    const idx = at >= 0 ? at + 1 : this.doc.blocks.length;
    this.doc.blocks.splice(idx, 0, {
      kind: "table",
      table: simple
        ? {
            id: `table-${String(Date.now().toString(36))}`,
            columns: [
              { name: "Column 1", type: "text" },
              { name: "Column 2", type: "text" },
            ],
            rows: [
              ["", ""],
              ["", ""],
            ],
            simple: { align: ["none", "none"] },
          }
        : {
            id: `table-${String(Date.now().toString(36))}`,
            columns: [
              { name: "item", type: "text" },
              { name: "value", type: "number" },
            ],
            rows: [
              ["", ""],
              ["", ""],
            ],
          },
    });
    this.render();
    this.emitChange();
    // Bring the new table into view, caret in its first cell.
    const fig = this.shadowRoot?.querySelector<HTMLElement>(
      `article.folio-doc > [data-block-index="${String(idx)}"]`,
    );
    fig?.scrollIntoView({ block: "center" });
    fig?.querySelector<HTMLElement>("td[data-row-index]")?.focus();
  }

  private handleKeydown(ev: KeyboardEvent): void {
    // The full-screen diagram app owns its keys (spec:
    // docs/specs/diagram-app.md): its pane is a textarea with native
    // editing, so the document's key handling stands down while focus
    // is in the app. Esc is the one key the surface keeps for itself -
    // answered HERE too, because WebKitGTK retargets keys from the
    // shadow tree to the article, where the pane's own listener cannot
    // help (the engine matrix in AGENTS.md).
    const app = this.diagramApp;
    if (app && !app.hidden) {
      const active = this.shadowRoot?.activeElement;
      const inApp = active instanceof HTMLElement && app.contains(active);
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        this.closeDiagramApp(true);
        return;
      }
      if (inApp) return;
    }
    // Esc clears all cross-filter selections (spec: cross-filtering.md).
    if (ev.key === "Escape" && this.crossFilters.size > 0) {
      const sources = [...this.crossFilters.keys()];
      this.crossFilters.clear();
      for (const src of sources) this.redrawLinkedCharts(src);
    }
    if (!this.doc) return;
    // The inspector's inputs own their keystrokes.
    if (ev.target instanceof Element && ev.target.closest(".folio-inspector")) {
      return;
    }
    // Undo/redo (spec: docs/specs/undo-redo.md). The Markdown
    // textarea lives outside the shadow root, so its native undo
    // is untouched; inspector inputs keep their per-field undo
    // via the guard above.
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey) {
      const key = ev.key.toLowerCase();
      if (key === "z" && !ev.shiftKey) {
        ev.preventDefault();
        this.undo();
        return;
      }
      if ((key === "z" && ev.shiftKey) || key === "y") {
        ev.preventDefault();
        this.redo();
        return;
      }
    }
    // A comment body is its own editable island, and its head holds
    // real buttons (spec: docs/specs/comments.md): the article's block
    // handling must not see their keystrokes - only undo/redo above
    // applies there.
    if (
      ev.target instanceof Element &&
      (ev.target.closest(".folio-comment-body") ||
        ev.target.closest(".folio-comment-head button") ||
        // The audio player's controls are their own island: their
        // keys belong to them (Backspace on a focused play button
        // must not remove the figure, arrows on the seek slider
        // seek, Space toggles play).
        ev.target.closest(
          ".folio-audio-player button, .folio-audio-player input, .folio-audio-player [role='slider']",
        ))
    ) {
      return;
    }
    // While a deck is being studied, a key that lands on the article
    // (focus escaped the study UI - a real mouse click on the figure
    // can select it and focus the host) still drives the study view.
    if (this.studying) {
      const st = this.studying;
      const targetFig =
        ev.target instanceof Element
          ? (ev.target.closest("figure.folio-flashcards") as HTMLElement | null)
          : null;
      const studyingFig =
        targetFig ??
        (this.lastBlock?.matches("figure.folio-flashcards[studying]")
          ? this.lastBlock
          : null);
      const deckBlock = this.doc.blocks.find(
        (b) => b.kind === "flashcards" && b.flashcards.id === st.deckId,
      );
      if (studyingFig && deckBlock?.kind === "flashcards") {
        this.studyKeydown(ev, deckBlock.flashcards);
        return;
      }
    }
    // The table context menu from the keyboard: Shift+F10 or the
    // Menu key opens it at the caret's cell (spec:
    // docs/specs/table-context-menu.md).
    if (ev.key === "ContextMenu" || (ev.key === "F10" && ev.shiftKey)) {
      const at = this.tableCellAtCaret();
      if (at) {
        ev.preventDefault();
        const rect = at.cell.getBoundingClientRect();
        this.showMenu(
          rect.left + 4,
          rect.bottom + 4,
          at.block,
          at.r,
          at.c,
          at.header,
          at.figure,
        );
        return;
      }
    }
    // Esc dismisses a code figure's open header early - the one
    // inspector contract (docs/specs/figure-inspectors.md). A drawn
    // figure's source hides with it, so the caret moves past it.
    if (ev.key === "Escape") {
      const at = this.caretPoint();
      const node =
        at && (at.node instanceof Element ? at.node : at.node.parentElement);
      const fig = node?.closest<HTMLElement>("figure.folio-codeblock");
      // The header may have morphed into the host slot: ask barOf,
      // not the figure (it may live at either address).
      const bar = fig ? this.barOf(fig) : null;
      if (fig && bar && !bar.hidden) {
        ev.preventDefault();
        bar.hidden = true;
        if (fig.classList.contains("folio-drawn")) {
          const idx = Number(fig.dataset.blockIndex ?? -1);
          const host = fig.closest("article.folio-doc");
          if (host && idx + 1 < host.children.length) {
            this.focusBlockStart(idx + 1);
          } else {
            (document.getSelection() as Selection | null)?.removeAllRanges();
          }
        }
        return;
      }
    }
    // A removable figure (diagram, image, audio, flashcards deck) can
    // be the Backspace target three ways: the key event's target (a
    // real click focuses the figure in Chromium), the caret/selection
    // spanning it (WebKitGTK: addRange drops shadow nodes, so cases
    // select with setBaseAndExtent), or the last mousedown block.
    const REMOVABLE =
      "figure.folio-diagram, figure.folio-image, figure.folio-audio, figure.folio-flashcards";
    let removableFigure =
      ev.target instanceof Element
        ? (ev.target.closest(REMOVABLE) as HTMLElement | null)
        : null;
    if (!removableFigure) {
      const at = this.caretPoint();
      const n =
        at && (at.node instanceof Element ? at.node : at.node.parentElement);
      removableFigure = (n?.closest(REMOVABLE) as HTMLElement | null) ?? null;
    }
    if (!removableFigure && this.lastBlock?.matches(REMOVABLE)) {
      removableFigure = this.lastBlock;
    }
    // A diagram's source is an editable island inside its figure:
    // Backspace there edits the text, it does not remove the block.
    if (removableFigure && this.inFigureSource(ev.target))
      removableFigure = null;
    if (
      removableFigure &&
      (ev.key === "Backspace" || ev.key === "Delete") &&
      this.doc
    ) {
      ev.preventDefault();
      const idx = Number(removableFigure.dataset.blockIndex ?? -1);
      if (idx >= 0) {
        this.doc.blocks.splice(idx, 1);
        this.render();
        this.emitChange("delete");
      }
      return;
    }
    // ArrowDown onto or past a non-editable figure (image, chart,
    // ...): the caret cannot enter it, so at the document's end there
    // would be nowhere to type - append an empty paragraph below it.
    if (
      ev.key === "ArrowDown" &&
      !ev.shiftKey &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      !ev.altKey &&
      this.doc
    ) {
      // A selected figure or comment aside owns the key event (its
      // target is the non-editable block - the comment body's own keys
      // were handled above)
      const figTarget =
        ev.target instanceof Element
          ? (ev.target.closest(
              "figure, aside.folio-comment",
            ) as HTMLElement | null)
          : null;
      if (figTarget && figTarget.contentEditable === "false") {
        const idx = Number(figTarget.dataset.blockIndex ?? -1);
        if (idx >= 0) {
          ev.preventDefault();
          if (idx + 1 < this.doc.blocks.length) this.focusBlockStart(idx + 1);
          else this.appendParagraphAtEnd();
        }
        return;
      }
      // Caret at the very end of a block directly above a TRAILING
      // figure: the browser's ArrowDown has no editable target below,
      // so offer the new paragraph ourselves.
      const at = this.caretPoint();
      const el =
        at && (at.node instanceof Element ? at.node : at.node.parentElement);
      const blk = el?.closest("[data-block-index]");
      const idx = blk ? Number(blk.getAttribute("data-block-index") ?? -1) : -1;
      if (
        at &&
        idx >= 0 &&
        this.caretAtTextEndOfBlock(idx, at) &&
        this.isInertBlock(this.doc.blocks[idx + 1]) &&
        idx + 2 >= this.doc.blocks.length
      ) {
        ev.preventDefault();
        this.appendParagraphAtEnd();
        return;
      }
    }
    // Ctrl/Cmd+A in a code body selects the CODE, never the whole
    // document (where the next keystroke would replace everything).
    if (
      ev.key.toLowerCase() === "a" &&
      (ev.ctrlKey || ev.metaKey) &&
      !ev.altKey
    ) {
      const at = this.caretPoint()?.node ?? null;
      const host = at instanceof Element ? at : (at?.parentElement ?? null);
      const pre = host?.closest<HTMLElement>("pre.folio-code");
      if (pre) {
        ev.preventDefault();
        const root = this.shadowRoot as
          (ShadowRoot & { getSelection?: () => Selection | null }) | null;
        const sel =
          typeof root?.getSelection === "function"
            ? root.getSelection()
            : document.getSelection();
        sel?.setBaseAndExtent(pre, 0, pre, pre.childNodes.length);
        return;
      }
    }
    // A figure beside the caret goes WHOLE (docs/specs/block-schema.md:
    // a figure is deleted as a block). An inert figure - a drawn block,
    // a generated one - is taken apart by the engine instead: a drawing
    // lost its picture while its code stayed, and Delete merged that
    // code into the paragraph above as raw text (report, 2026-12). So
    // the two boundary gestures are answered here, at the block list:
    // Backspace in an EMPTY paragraph below a figure, and Delete at the
    // end of the block above one.
    if (
      this.doc &&
      (ev.key === "Backspace" || ev.key === "Delete") &&
      !ev.shiftKey &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      !ev.altKey
    ) {
      const at = this.caretPoint();
      const node =
        at && (at.node instanceof Element ? at.node : at.node.parentElement);
      const holder = node?.closest<HTMLElement>("[data-block-index]") ?? null;
      const idx = holder ? Number(holder.dataset.blockIndex ?? -1) : -1;
      const empty = (holder?.textContent ?? "").trim() === "";
      if (
        at?.collapsed &&
        holder &&
        idx >= 0 &&
        !holder.closest("figure") &&
        !this.inFigureSource(ev.target)
      ) {
        const victim =
          ev.key === "Backspace" && empty
            ? idx - 1
            : ev.key === "Delete" && this.caretAtTextEndOfBlock(idx, at)
              ? idx + 1
              : -1;
        if (victim >= 0 && this.isInertBlock(this.doc.blocks[victim])) {
          ev.preventDefault();
          this.doc.blocks.splice(victim, 1);
          this.render();
          this.emitChange("delete");
          return;
        }
      }
    }
    if (ev.key === "Backspace" && this.removeEmptyCodeBlock()) {
      ev.preventDefault();
      return;
    }
    // A header-name rename owns its Enter/Tab/Escape/Ctrl+A;
    // every other keystroke passes through so typing edits the
    // name natively.
    const headerName = this.resolveHeaderName(ev.target);
    if (headerName) {
      this.handleHeaderKeys(ev, headerName);
      return;
    }
    const cell = this.resolveCell(ev.target);
    if (cell) {
      // Ctrl/Cmd+A with the caret in a cell selects the CELL, not the
      // whole article: the article is the browser's editing host, and
      // a document-wide select-all from a cell risks replacing the
      // entire document with the next keystroke.
      if (ev.key.toLowerCase() === "a" && (ev.ctrlKey || ev.metaKey)) {
        // Select the cell via the shadow root's selection only: the
        // document-level selection cannot write ranges inside the
        // shadow tree, and on WebKitGTK doing so corrupts the caret
        // and sends typed text into the light DOM. Where no shadow
        // selection exists, select-all stays inert rather than
        // destructive.
        ev.preventDefault();
        const root = this.shadowRoot as
          | (ShadowRoot & {
              getSelection?: () => Selection | null;
            })
          | null;
        const sel = root?.getSelection?.();
        if (sel) {
          const range = document.createRange();
          range.selectNodeContents(cell);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
      this.handleTableNav(ev, cell);
      return;
    }
    // Lists: Backspace at the very START of an item removes its
    // bullet first - a nested item lifts a level, a top-level one
    // becomes a paragraph - like a word processor. Only a second
    // Backspace merges lines.
    if (
      ev.key === "Backspace" &&
      !ev.shiftKey &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      !ev.altKey
    ) {
      const li = this.caretListItem();
      if (li && this.caretAtItemStart(li)) {
        ev.preventDefault();
        if (li.parentElement?.parentElement?.tagName === "LI") {
          this.outdentListItem();
        } else {
          this.liftOutOfList(li);
        }
        return;
      }
    }
    // Lists (spec: docs/specs/lists.md): Tab nests the caret's item,
    // Shift+Tab lifts it. Outside a list, Tab keeps its usual job.
    if (isTabKey(ev) && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const li = this.caretListItem();
      if (li) {
        ev.preventDefault();
        if (ev.shiftKey) this.outdentListItem();
        else this.indentListItem();
        return;
      }
    }
    if (ev.key !== "Enter") return;
    let idx = -1;
    if (ev.target instanceof Element) {
      const el = ev.target.closest("[data-block-index]") as HTMLElement | null;
      idx = Number(el?.dataset.blockIndex ?? -1);
    }
    // Engines put keydown focus on the article; resolve the block
    // from the caret (or the last clicked block) instead.
    if (idx < 0) idx = this.blockIndexAtCaret();
    if (idx < 0) return;
    const block = this.doc.blocks[idx];
    if (!block) return;
    if (block.kind === "diagram" && this.inFigureSource(ev.target)) {
      // Enter in a diagram's source is a line break in its code, like a
      // code block's - the pane is the block's text, not its figure. The
      // newline is inserted by hand: in a <pre> both execCommand forms
      // leave a <br> PLUS a newline, which reads back as two lines.
      ev.preventDefault();
      const range = this.selectionRange();
      if (range) {
        const nl = document.createTextNode("\n");
        range.deleteContents();
        range.insertNode(nl);
        this.setCaret(nl, 1);
      }
      this.syncFromDom();
      this.emitChange();
      return;
    }
    if (
      // Every figure kind (table, chart, image, math, diagram, comment,
      // ...) renders contenteditable=false, so the caret can only sit
      // at its edge: Enter there opens a paragraph after it - one
      // predicate covers all of them, including future kinds (spec:
      // docs/specs/block-schema.md).
      isFigureBlock(block) ||
      (block.kind === "heading" &&
        (!this.caretPoint() || this.caretAtBlockEnd(idx)))
    ) {
      // Enter at a figure's edge or at the END of a heading: open a
      // new empty paragraph AFTER the block. Without this there is no
      // way to add a line past a table or the title without the
      // Markdown view (WebKitGTK does nothing natively at a heading's
      // end; Chromium splits only mid-heading).
      ev.preventDefault();
      this.doc.blocks.splice(idx + 1, 0, { kind: "prose", text: "" });
      this.render();
      this.focusBlockStart(idx + 1);
      this.emitChange("insert");
      return;
    }
    if (block.kind === "code") {
      // A line break inside the code block, not a block split.
      // syncFromDom reads code blocks via innerText so the inserted
      // <br> becomes a real newline in the model.
      ev.preventDefault();
      document.execCommand("insertLineBreak");
      this.syncFromDom();
      this.emitChange();
      return;
    }
    // Prose and headings: let the engine handle Enter natively -
    // the caret lands on the new line in every engine, exactly like
    // a word processor - and the structural sync rebuilds the model
    // from the DOM on the input event. The old model-split +
    // re-render path destroyed the caret, which is why typing
    // after Enter needed a click first.
  }

  /**
   * The header-name span a keyboard event applies to. Same
   * resolution ladder as cells: the event target, the caret through
   * the shadow root's selection (Chromium), then the last focused
   * name span while focus is still inside the component (WebKitGTK
   * has no selection API that pierces the shadow root). A caret
   * inside a data cell is explicitly NOT a header rename.
   */
  private resolveHeaderName(target: EventTarget | null): HTMLElement | null {
    if (target instanceof Element) {
      const span = target.closest("thead th .name") as HTMLElement | null;
      if (span) return span;
    }
    const root = this.shadowRoot as
      | (ShadowRoot & {
          getSelection?: () => Selection | null;
        })
      | null;
    const sel = root?.getSelection?.();
    if (sel && sel.anchorNode !== null) {
      let n: Node | null = sel.anchorNode;
      while (n !== null) {
        if (n instanceof Element) {
          const span = n.closest("thead th .name") as HTMLElement | null;
          if (span) return span;
          if (n.closest("td[data-row-index]") !== null) return null;
        }
        n = n.parentNode;
      }
    }
    if (
      this.lastHeaderName !== null &&
      this.shadowRoot?.contains(this.lastHeaderName) === true &&
      this.shadowRoot?.activeElement !== null
    ) {
      if (
        this.lastBlock !== null &&
        !this.lastBlock.contains(this.lastHeaderName)
      ) {
        this.lastHeaderName = null;
        return null;
      }
      return this.lastHeaderName;
    }
    return null;
  }

  /**
   * Keys while the caret is in a header name (the in-place rename,
   * spec: docs/specs/table-inspector.md): Enter commits and drops
   * into the column's first editable cell; Tab commits and moves to
   * the next header (past the last, into the first editable cell);
   * Escape reverts; Ctrl+A selects the name, never the document.
   */
  private handleHeaderKeys(ev: KeyboardEvent, span: HTMLElement): void {
    const th = span.closest("th");
    const figure = span.closest("figure");
    const ci = Number(th?.dataset.colIndex ?? -1);
    const idx = Number(figure?.dataset.blockIndex ?? -1);
    const block = this.doc?.blocks[idx];
    if (!th || !figure || !block || block.kind !== "table") return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      const col = block.table.columns[ci];
      if (col) span.textContent = col.name;
      return;
    }
    if (ev.key.toLowerCase() === "a" && (ev.ctrlKey || ev.metaKey)) {
      ev.preventDefault();
      const root = this.shadowRoot as
        | (ShadowRoot & {
            getSelection?: () => Selection | null;
          })
        | null;
      const sel = root?.getSelection?.();
      if (sel) {
        const range = document.createRange();
        range.selectNodeContents(span);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      return;
    }
    if (ev.key !== "Enter" && !isTabKey(ev)) return;
    if (isTabKey(ev) && ev.shiftKey && th.previousElementSibling === null) {
      // Before the first header: commit, and leave focus movement to
      // the browser exactly as cell navigation does.
      this.commitHeaderRename(span, figure, block, ci);
      return;
    }
    ev.preventDefault();
    this.commitHeaderRename(span, figure, block, ci);
    if (!this.caretFollowsFocus()) return;
    const editable = block.table.columns
      .map((c, i) => (c.type !== "formula" ? i : -1))
      .filter((i) => i >= 0);
    if (ev.key === "Enter") {
      const target = editable.includes(ci) ? ci : (editable[0] ?? -1);
      if (target >= 0) this.focusCell(idx, 0, target);
      return;
    }
    if (th.nextElementSibling === null) {
      if (editable.length > 0) this.focusCell(idx, 0, editable[0] ?? 0);
      return;
    }
    const nextTh = th.nextElementSibling as HTMLElement | null;
    const nextName = ev.shiftKey
      ? (th.previousElementSibling as HTMLElement | null)
      : nextTh;
    (nextName?.querySelector("span.name") as HTMLElement | null)?.focus();
  }

  /**
   * Commit an in-place header rename: a model write, exactly like
   * an inspector edit. Charts that select or sort by the old name
   * follow the rename; formula expressions are free Jexl text and
   * do not - a rename that orphans a formula reference surfaces as
   * the table's error line (guarded render), never a crash.
   */
  private commitHeaderRename(
    span: HTMLElement,
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    ci: number,
  ): void {
    const col = block.table.columns[ci];
    if (!col) return;
    const text = (span.textContent ?? "").replace(/\s+/g, " ").trim();
    if (text === "") {
      // A column must keep a name: revert rather than commit "".
      if (span.textContent !== col.name) span.textContent = col.name;
      return;
    }
    if (text === col.name) return;
    const old = col.name;
    col.name = text;
    for (const b of this.doc?.blocks ?? []) {
      if (b.kind !== "chart" || b.chart.source !== block.table.id) continue;
      b.chart.query.select = b.chart.query.select.map((s) =>
        s === old ? text : s,
      );
      if (b.chart.query.sort && b.chart.query.sort.by === old) {
        b.chart.query.sort.by = text;
      }
    }
    const opt = figure.querySelector<HTMLElement>(
      `.insp-col option[value="${String(ci)}"]`,
    );
    if (opt) opt.textContent = text;
    try {
      this.updateRowCalculations(figure, block);
    } catch {
      // A formula still references the old name: the guarded
      // re-render shows the error line instead of leaving the
      // table's cells half-updated.
      this.refreshTableBlock(figure, block);
    }
    this.emitChange();
  }

  /**
   * Keyboard navigation inside tables (spec: docs/specs/
   * table-keyboard.md): Tab/Shift+Tab move across editable cells
   * (formula columns are skipped), Enter moves down a row; both grow
   * the table when moving past the last row. Commits the current
   * cell (and recalculates formulas) before moving.
   */
  private growTable(
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
  ): void {
    const row = block.table.columns.map(() => "");
    block.table.rows.push(row);
    this.newRow = { block, row };
  }

  /** Row `r` is the row Tab/Enter just added, still with nothing in
   * it: moving past it adds no second blank row. */
  private isBlankNewRow(
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    r: number,
  ): boolean {
    const added = this.newRow;
    if (added?.block !== block || block.table.rows[r] !== added.row) {
      return false;
    }
    return this.isBlankRow(block, added.row);
  }

  /**
   * Focus or a press landed on `target`: if that is outside the row
   * Tab/Enter just added and the row is still blank, take it away
   * again - Enter to confirm a value must not leave a stray empty row.
   * Removed in place (its row element and the model row; formulas
   * and charts refresh), never by re-rendering the table: the press
   * may be on another of its cells, which must survive to take focus.
   */
  private leaveNewRow(target: Element | null): void {
    const added = this.newRow;
    if (!added) return;
    const { block } = added;
    const rows = block.table.rows;
    const r = rows.indexOf(added.row);
    const idx = this.doc?.blocks.indexOf(block) ?? -1;
    if (idx < 0) {
      this.newRow = null; // another document since
      return;
    }
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const figure = host?.querySelector<HTMLElement>(
      `:scope > [data-block-index="${String(idx)}"]`,
    );
    const tr = figure
      ?.querySelector(`td[data-row-index="${String(r)}"]`)
      ?.closest("tr");
    if (tr && target && tr.contains(target)) return;
    this.newRow = null;
    // Only the last row, only blank, never a table's only row.
    if (r < 0 || r !== rows.length - 1 || rows.length <= 1) return;
    if (!this.isBlankRow(block, added.row)) return;
    rows.pop();
    if (tr) {
      tr.remove();
      this.updateRowCalculations(figure ?? null, block);
    } else {
      this.refreshTableBlock(figure ?? null, block);
    }
    if (this.lastCell && !this.lastCell.isConnected) this.lastCell = null;
    this.emitChange();
  }

  /** Nothing typed in the row (formula cells do not count). */
  private isBlankRow(
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    row: Cell[],
  ): boolean {
    return block.table.columns.every(
      (col, c) => col.type === "formula" || String(row[c] ?? "").trim() === "",
    );
  }

  private handleTableNav(ev: KeyboardEvent, td: HTMLTableCellElement): void {
    const isArrow = ev.key === "ArrowUp" || ev.key === "ArrowDown";
    if (!isTabKey(ev) && ev.key !== "Enter" && !isArrow) return;
    const figure = td.closest("figure") as HTMLElement | null;
    if (!figure) return;
    const idx = Number(figure.dataset.blockIndex ?? -1);
    const block = this.doc?.blocks[idx];
    if (!block || block.kind !== "table") return;
    const cols = block.table.columns;
    const editable = cols
      .map((c, i) => (c.type !== "formula" ? i : -1))
      .filter((i) => i >= 0);
    if (editable.length === 0) return;
    let r = Number(td.dataset.rowIndex);
    let c = Number(td.dataset.colIndex);
    if (isArrow) {
      // Arrows move one row up/down in the SAME column (the browser's
      // native arrows move by visual x, which lands in a different
      // column when columns differ in width). Arrows never grow the
      // table; at the edge the key is left to the browser, which moves
      // the caret out of the table.
      const next = ev.key === "ArrowUp" ? r - 1 : r + 1;
      if (next < 0 || next >= block.table.rows.length) return;
      ev.preventDefault();
      this.commitCell(td, block);
      r = next;
      if (cols[c]?.type === "formula") {
        const right = editable.filter((i) => i > c);
        const left = editable.filter((i) => i < c);
        c = right[0] ?? left[left.length - 1] ?? c;
      }
      const target = this.focusCell(idx, r, c);
      if (!this.caretFollowsFocus() && target) {
        // WebKitGTK: focus alone does not carry the caret - place it
        // at the start of the target cell through the document
        // selection (setCaret's setBaseAndExtent, which WebKit accepts
        // for shadow nodes), so Up/Down visibly move the caret.
        const w = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
        const node = w.firstChild() ?? target;
        this.setCaret(node, 0);
        this.trackCaret();
      }
      return;
    }
    ev.preventDefault();
    this.commitCell(td, block);
    let needsRender = false;
    if (ev.key === "Enter") {
      if (ev.shiftKey) {
        r = Math.max(0, r - 1);
      } else {
        r += 1;
        if (r >= block.table.rows.length) {
          if (this.isBlankNewRow(block, r - 1)) return;
          this.growTable(block);
          needsRender = true;
        }
      }
    } else if (ev.shiftKey) {
      const prev = editable.filter((i) => i < c);
      if (prev.length > 0) {
        c = prev[prev.length - 1] ?? 0;
      } else {
        const prevRow = r - 1;
        if (prevRow < 0) return; // leave focus movement to the browser
        r = prevRow;
        c = editable[editable.length - 1] ?? 0;
      }
    } else {
      const next = editable.filter((i) => i > c);
      if (next.length > 0) {
        c = next[0] ?? 0;
      } else {
        const nextRow = r + 1;
        if (nextRow >= block.table.rows.length) {
          if (this.isBlankNewRow(block, r)) return;
          this.growTable(block);
          needsRender = true;
        }
        r = nextRow;
        c = editable[0] ?? 0;
      }
    }
    if (needsRender) {
      const host = figure.parentElement;
      this.refreshTableBlock(
        (host?.querySelector(
          `figure[data-block-index="${String(idx)}"]`,
        ) as HTMLElement | null) ?? null,
        block,
      );
      this.emitChange();
    }
    if (!this.caretFollowsFocus()) {
      // WebKitGTK: JavaScript cannot move the caret into a cell - no
      // selection API pierces the shadow root and focus does not
      // carry the caret. Tab/Enter commit the cell (recalculating
      // formulas, growing the table at the edges) and keep the caret
      // in place; the user clicks the next cell. Moving focus without
      // the caret would send typed text into the wrong cell or
      // nowhere at all.
      return;
    }
    this.focusCell(idx, r, c);
  }

  /**
   * Whether focusing a cell also moves the caret into it (so typing
   * after Tab/Enter lands in the focused cell). True in Chromium;
   * false in WebKitGTK.
   */
  private caretFollowsFocus(): boolean {
    return (
      typeof (
        ShadowRoot.prototype as unknown as {
          getSelection?: unknown;
        }
      ).getSelection === "function"
    );
  }

  private focusCell(
    idx: number,
    r: number,
    c: number,
  ): HTMLTableCellElement | null {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const figure = host?.children[idx] as HTMLElement | undefined;
    const cell = figure?.querySelector(
      `td[data-row-index="${String(r)}"][data-col-index="${String(c)}"]`,
    ) as HTMLTableCellElement | null;
    cell?.focus();
    return cell;
  }

  /**
   * The toolbar's link button (spec: docs/specs/links.md). With
   * the caret in a link it opens the link menu to CHANGE it; with
   * a selection it links that text (the menu follows, to set the
   * URL); with a bare caret it inserts a link template. Returns
   * false when there is no prose context (the host flashes).
   */
  linkButtonAction(): boolean {
    if (!this.doc) return false;
    const root = this.shadowRoot as
      | (ShadowRoot & {
          getSelection?: () => Selection | null;
        })
      | null;
    const sel = root?.getSelection?.();
    let range: Range | null = null;
    if (sel && sel.rangeCount > 0 && sel.anchorNode !== null) {
      range = sel.getRangeAt(0);
    } else if (
      this.dragRange !== null &&
      this.dragRange.startContainer.isConnected
    ) {
      range = this.dragRange.cloneRange();
    }
    if (range === null) return false;
    const n = this.firstPositionNodeInRange(range) ?? range.startContainer;
    const el = n instanceof Element ? n : (n?.parentElement ?? null);
    const block = el?.closest("[data-block-index]") as HTMLElement | null;
    if (!block || !INLINE_BLOCKS.has(block.tagName) || !block.isConnected) {
      return false;
    }
    const existing = (el as Element).closest?.(
      "a[href]",
    ) as HTMLAnchorElement | null;
    if (existing) {
      this.openLinkMenu(existing);
      return true;
    }
    // Wrap the selection (or insert a template) as a link.
    const anchor = document.createElement("a");
    anchor.setAttribute("href", "url");
    if (range.collapsed) {
      anchor.textContent = "link text";
      range.insertNode(anchor);
    } else {
      try {
        range.surroundContents(anchor);
      } catch {
        anchor.textContent = String(range);
        range.insertNode(anchor);
      }
    }
    this.syncFromDom();
    this.emitChange();
    this.openLinkMenu(anchor);
    return true;
  }

  /**
   * The link control (spec: docs/specs/links.md): a floating bar
   * anchored under the link - label and URL editable, Apply writes
   * the DOM (then structural sync derives the source), Remove
   * unwraps. Any click outside (or Esc) closes it.
   */
  private openLinkMenu(anchor: HTMLAnchorElement): void {
    this.closeMenu();
    const root = this.shadowRoot;
    if (!root || !anchor.isConnected) return;
    const menu = document.createElement("div");
    menu.className = "folio-menu folio-link-menu";
    menu.contentEditable = "false";

    const labelInp = document.createElement("input");
    labelInp.className = "link-label";
    labelInp.type = "text";
    labelInp.placeholder = "link text";
    labelInp.value = anchor.textContent ?? "";
    const urlInp = document.createElement("input");
    urlInp.className = "link-url";
    urlInp.type = "text";
    urlInp.placeholder = "url or document path";
    urlInp.value = anchor.getAttribute("href") ?? "";

    const apply = (): void => {
      const href = urlInp.value.trim();
      if (href !== "") anchor.setAttribute("href", href);
      const label = labelInp.value;
      if (label !== (anchor.textContent ?? "")) {
        anchor.textContent = label;
      }
      this.syncFromDom();
      this.emitChange();
      this.closeMenu();
    };
    for (const inp of [labelInp, urlInp]) {
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          apply();
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          this.closeMenu();
        }
      });
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "link-remove";
    remove.textContent = "Remove link";
    remove.addEventListener("click", () => {
      anchor.replaceWith(...Array.from(anchor.childNodes));
      this.syncFromDom();
      this.emitChange();
      this.closeMenu();
    });

    const done = document.createElement("button");
    done.type = "button";
    done.className = "link-apply";
    done.textContent = "Apply";
    done.addEventListener("click", apply);

    menu.append(labelInp, urlInp, remove, done);
    root.appendChild(menu);
    this.menu = menu;
    const rect = anchor.getBoundingClientRect();
    menu.style.left = `${rect.left + window.scrollX}px`;
    menu.style.top = `${rect.bottom + 6 + window.scrollY}px`;
    document.addEventListener("pointerdown", this.menuCloser, {
      once: true,
    });
    (labelInp.value === "" ? urlInp : labelInp).focus();
  }

  private handleContextMenu(ev: MouseEvent): void {
    // Proofing first: a grammar/spelling mark under the pointer gets
    // its own menu (word-processor style); in a table cell the table
    // menu keeps the right-click and carries the spelling group.
    // Anywhere else in the document: the general menu (clipboard +
    // comment) - so on the desktop, where the webview's own menu is
    // suppressed, right-click always lands on a folio menu (spec:
    // docs/specs/context-menu.md).
    if (this.tryProofingMenu(ev)) return;
    if (this.tableContextMenu(ev)) return;
    this.openGeneralMenu(ev);
  }

  private tableContextMenu(
    ev: MouseEvent,
    spellAt?: { range: Range; word: string },
  ): boolean {
    const cell = (ev.target as HTMLElement).closest(
      "td[data-row-index], th[data-col-index]",
    ) as HTMLElement | null;
    if (!cell) return false;
    this.openTableMenu(ev, cell, spellAt);
    return true;
  }

  /** The document's general context menu (spec:
   *  docs/specs/context-menu.md): the usual clipboard candidates plus
   *  Add comment and Set comment author. The host sets onRequestComment
   *  and onEditAuthor (it owns the author name); the palette's "Add a
   *  comment" / "Set comment author" run the same hooks. */
  onRequestComment: (() => void) | null = null;

  /** Set the author name stamped on new comments - the host owns the
   *  profile/storage, the component only asks (spec:
   *  docs/specs/comments.md, "Setting the author"). Triggered by the
   *  context menu's "Set comment author" and by clicking a comment's
   *  author name, which passes that comment's author so the host can
   *  prefill and rename even when no name is stored yet. */
  onEditAuthor: ((currentAuthor?: string) => void) | null = null;

  private openGeneralMenu(ev: MouseEvent): void {
    if (!this.doc) return;
    ev.preventDefault();
    const root = this.shadowRoot;
    if (!root) return;
    const sel = this.selectionRange();
    const hasSelection = sel !== null && !sel.collapsed;
    const groups: MenuItem[][] = [
      [
        {
          label: "Cut",
          icon: MENU_ICONS.cut,
          kbd: "Ctrl+X",
          disabled: hasSelection ? undefined : "Nothing selected",
          run: () => void document.execCommand("cut"),
        },
        {
          label: "Copy",
          icon: MENU_ICONS.copy,
          kbd: "Ctrl+C",
          disabled: hasSelection ? undefined : "Nothing selected",
          run: () => void document.execCommand("copy"),
        },
        {
          label: "Paste",
          icon: MENU_ICONS.paste,
          kbd: "Ctrl+V",
          run: () => void this.menuPaste(),
        },
      ],
      [
        {
          label: "Select all",
          icon: MENU_ICONS["select-all"],
          kbd: "Ctrl+A",
          run: () => void document.execCommand("selectAll"),
        },
      ],
      [
        {
          label: "Add comment",
          icon: MENU_ICONS.comment,
          run: () => {
            if (this.onRequestComment) this.onRequestComment();
            else this.status("Comments are not wired up in this host");
          },
        },
        {
          label: "Set comment author…",
          icon: MENU_ICONS.comment,
          run: () => {
            if (this.onEditAuthor) this.onEditAuthor();
            else this.status("Comments are not wired up in this host");
          },
        },
      ],
    ];
    this.openMenuAt({
      root,
      x: ev.clientX,
      y: ev.clientY,
      label: "Document menu",
      className: "folio-menu folio-doc-menu",
      groups,
    });
  }

  /**
   * One builder for every right-click menu in the component - the
   * document's and the drawing app's - so they read the same, close
   * the same way (Escape, a press outside) and clamp into the window.
   */
  private openMenuAt(opts: {
    root: ParentNode;
    x: number;
    y: number;
    label: string;
    className: string;
    groups: MenuItem[][];
  }): void {
    this.closeMenu();
    const menu = document.createElement("div");
    menu.className = opts.className;
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", opts.label);
    menu.addEventListener("keydown", (mev) => {
      if (mev.key === "Escape") {
        mev.preventDefault();
        mev.stopPropagation();
        this.closeMenu();
      }
    });
    opts.groups.forEach((group, gi) => {
      if (gi > 0) {
        const sep = document.createElement("div");
        sep.className = "menu-sep";
        sep.setAttribute("role", "separator");
        menu.appendChild(sep);
      }
      for (const item of group) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "menuitem");
        btn.appendChild(iconSvg(item.icon));
        const label = document.createElement("span");
        label.className = "mi-label";
        label.textContent = item.label;
        btn.appendChild(label);
        if (item.kbd) {
          const kbd = document.createElement("span");
          kbd.className = "menu-kbd";
          kbd.textContent = item.kbd;
          btn.appendChild(kbd);
        }
        if (item.disabled) {
          btn.disabled = true;
          btn.title = item.disabled;
          btn.setAttribute("aria-disabled", "true");
        } else {
          btn.title = item.label;
        }
        btn.addEventListener("mousedown", (mev) => mev.preventDefault());
        btn.addEventListener("click", () => {
          this.closeMenu();
          item.run();
        });
        menu.appendChild(btn);
      }
    });
    menu.style.left = "0px";
    menu.style.top = "0px";
    opts.root.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    menu.style.left = `${String(Math.max(8, Math.min(opts.x, window.innerWidth - rect.width - 8)))}px`;
    menu.style.top = `${String(Math.max(8, Math.min(opts.y, window.innerHeight - rect.height - 8)))}px`;
    this.menu = menu;
    setTimeout(() => {
      document.addEventListener("pointerdown", this.menuCloser, {
        once: true,
      });
      document.addEventListener("keydown", this.menuKeyCloser);
    });
  }

  /** Paste from the context menu: read the clipboard, insert plain
   *  text at the selection (the same rule as a real paste event -
   *  never markup), else fall back to execCommand for engines whose
   *  clipboard API needs a permission we do not have. */
  private async menuPaste(): Promise<void> {
    let text = "";
    try {
      text = await navigator.clipboard.readText();
    } catch {
      // fall through to execCommand below
    }
    if (text === "") {
      document.execCommand("paste");
      return;
    }
    const root = this.shadowRoot as
      (ShadowRoot & { getSelection?: () => Selection | null }) | null;
    const sel = root?.getSelection?.() ?? window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    if (!document.execCommand("insertText", false, text)) {
      const node = document.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    this.syncFromDom();
    this.emitChange();
  }

  private openTableMenu(
    ev: MouseEvent,
    cell: HTMLElement,
    spellAt?: { range: Range; word: string },
  ): void {
    if (!this.doc) return;
    ev.preventDefault();
    const figure = cell.closest("figure") as HTMLElement | null;
    if (!figure) return;
    const idx = Number(figure.dataset.blockIndex ?? -1);
    const block = this.doc.blocks[idx];
    if (!block || block.kind !== "table") return;
    const tr = cell.closest("tr") as HTMLTableRowElement | null;
    const rowIndex = tr ? Number(tr.dataset.rowIndex ?? 0) : 0;
    const colIndex = Number(cell.dataset.colIndex ?? 0);
    this.showMenu(
      ev.clientX,
      ev.clientY,
      block,
      rowIndex,
      colIndex,
      cell.tagName === "TH",
      figure,
      spellAt,
    );
  }

  /* ---------------- Proofing: bundled spell + grammar marks -------- */

  private marksTimer: number | null = null;
  private marksBusy = false;
  private marksPending = false;
  private grammarHits: { block: number; hit: GrammarHit }[] = [];

  /** Re-apply proofing marks, debounced (after render and input). */
  private scheduleMarks(): void {
    // A pass is async (it awaits the dictionary / the grammar wasm):
    // while one is in flight, remember that another was asked for
    // instead of starting a concurrent one - two passes unwrapping and
    // rewrapping the same text interleave and nest the mark spans (and
    // scramble grammarHits indices).
    if (this.marksBusy) {
      this.marksPending = true;
      return;
    }
    if (this.marksTimer !== null) clearTimeout(this.marksTimer);
    this.marksTimer = window.setTimeout(() => {
      this.marksTimer = null;
      void this.runMarks();
    }, 300);
  }

  /** Run one mark pass, never concurrently with another. */
  private async runMarks(): Promise<void> {
    if (this.marksBusy) {
      this.marksPending = true;
      return;
    }
    this.marksBusy = true;
    try {
      await this.applyMarks();
    } finally {
      this.marksBusy = false;
      if (this.marksPending) {
        this.marksPending = false;
        this.scheduleMarks();
      }
    }
  }

  /** The caret, or the selection, as (block index, text offsets in
   * the block), so a re-mark pass can put it back after rewrapping
   * words. atStart disambiguates a boundary offset: block offset N can
   * mean (nodeA, len) or (nodeB, 0) - the saved caret's own offset-0
   * tells restoreBlockSelection which side of the boundary to land on.
   * A selection is saved too: the pass detaches the nodes it points at,
   * and a selection the user made while the pass ran must not collapse
   * into the old caret (the toolbar then said "Select some text
   * first"). */
  private saveBlockSelection(): {
    block: number;
    start: number;
    end: number;
    atStart: boolean;
  } | null {
    // caretPoint, not window.getSelection(): on WebKitGTK the
    // document selection does not pierce the shadow root (its anchor
    // is the host), so the caret would look "not in a block" and the
    // pass would skip save/restore, letting the rewrap drift it.
    const at = this.caretPoint();
    if (!at) return null;
    const el = at.node instanceof Element ? at.node : at.node.parentElement;
    // A caret inside a header's in-place rename (th .name) is owned by
    // that span's focus/blur handlers - a mark pass must not save and
    // restore it, or it steals focus and drops the "editing" state.
    if (el?.closest("th")) return null;
    const blockEl = el?.closest("[data-block-index]");
    if (!blockEl) return null;
    const offsetOf = (node: Node, offset: number): number | null => {
      const range = document.createRange();
      range.selectNodeContents(blockEl);
      try {
        range.setEnd(node, offset);
      } catch {
        return null;
      }
      return range.toString().length;
    };
    const start = offsetOf(at.node, at.offset);
    // A selection that runs out of the block cannot be put back by
    // offsets: leave it to the browser rather than saving half of it.
    const end = at.collapsed ? start : offsetOf(at.endNode, at.endOffset);
    if (start === null || end === null) return null;
    return {
      block: Number(blockEl.getAttribute("data-block-index") ?? -1),
      start,
      end,
      atStart: at.collapsed && at.offset === 0,
    };
  }

  private restoreBlockSelection(
    saved: {
      block: number;
      start: number;
      end: number;
      atStart: boolean;
    } | null,
  ): void {
    if (!saved || saved.block < 0) return;
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    const blockEl = host?.querySelector<HTMLElement>(
      `[data-block-index="${String(saved.block)}"]`,
    );
    if (!blockEl) return;
    // Text nodes carry the offsets; element nodes are only a fallback
    // target for a caret that lived on an element at a boundary (e.g.
    // (li, 0) in an empty list item, whose block offset equals the end
    // of the previous text node). The first such element wins - that is
    // the shallowest, matching how the engine placed the caret.
    const positionAt = (
      offset: number,
      atStart: boolean,
    ): { node: Node; offset: number } | null => {
      const walker = document.createTreeWalker(
        blockEl,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      );
      let remaining = offset;
      let node = walker.nextNode();
      let target: { node: Node; offset: number } | null = null;
      let elementAtStart: Element | null = null;
      while (node) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          if (
            node !== blockEl &&
            atStart &&
            remaining === 0 &&
            !elementAtStart
          ) {
            elementAtStart = node as Element;
          }
        } else {
          const len = node.textContent?.length ?? 0;
          if (remaining < len) {
            target = { node, offset: remaining };
            break;
          }
          if (remaining === len && !atStart) {
            target = { node, offset: len };
            break;
          }
          remaining -= len;
        }
        node = walker.nextNode();
      }
      if (!target && elementAtStart)
        target = { node: elementAtStart, offset: 0 };
      return target;
    };
    const start = positionAt(saved.start, saved.atStart);
    if (!start) return;
    if (saved.end === saved.start) {
      this.setCaret(start.node, start.offset);
      return;
    }
    const end = positionAt(saved.end, false);
    if (!end) return;
    const root = this.shadowRoot as
      (ShadowRoot & { getSelection?: () => Selection | null }) | null;
    const sel =
      typeof root?.getSelection === "function"
        ? root.getSelection()
        : document.getSelection();
    // setBaseAndExtent, not addRange: WebKit ignores addRange() for a
    // range inside a shadow root (see setCaret).
    sel?.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
  }

  /** Unwrap old marks, then re-apply spell (and grammar, if on). */
  private async applyMarks(): Promise<void> {
    const host =
      this.shadowRoot?.querySelector<HTMLElement>("article.folio-doc");
    if (!host) return;
    const caret = this.saveBlockSelection();
    for (const el of Array.from(
      host.querySelectorAll(
        ".folio-misspelled, .folio-grammar, .folio-invalid",
      ),
    )) {
      el.replaceWith(...Array.from(el.childNodes));
    }
    // replaceWith leaves the unwrapped text SPLIT into adjacent text
    // nodes; without normalize(), a hit whose range crosses one of
    // those seams (always, after a wrap+unwrap) fails wrapOffsets'
    // sNode !== eNode check and the mark silently never comes back
    // on re-passes (grammar marks vanished on the second pass).
    host.normalize();
    this.grammarHits = [];
    if (this.spellcheck) {
      const s = await spellReady();
      if (s) this.markMisspellings(host, s);
    }
    if (grammarEnabled()) await this.markGrammar(host);
    this.markInvalidCells(host);
    // No marks applied: leave the caret alone entirely. A save/restore
    // with zero marks is not a no-op - the block offset is ambiguous at
    // text-node boundaries, so a caret at (node2, 0) would restore to
    // (node1, len) and visibly jump (e.g. arrow keys in a list).
    if (
      !host.querySelector(".folio-misspelled, .folio-grammar, .folio-invalid")
    )
      return;
    // Only restore if the user is still in the same block - a pending
    // pass must not yank focus back after Tab moved to another cell.
    // A selection is restored too: it is the user's, and collapsing it
    // into the old caret turned the next toolbar click into "Select
    // some text first".
    const stillThere = this.currentBlockIndex();
    if (caret && (stillThere === null || stillThere === caret.block)) {
      this.restoreBlockSelection(caret);
    }
  }

  /** The data-block-index of the block holding the current selection,
   * or null when the selection is outside the document. Uses
   * caretPoint(): on WebKitGTK the document selection does not pierce
   * the shadow root, so the old window.getSelection() always resolved
   * to the host and returned null. */
  private currentBlockIndex(): number | null {
    const at = this.caretPoint();
    if (!at) return null;
    const el = at.node instanceof Element ? at.node : at.node.parentElement;
    const blockEl = el?.closest("[data-block-index]");
    return blockEl
      ? Number(blockEl.getAttribute("data-block-index") ?? -1)
      : null;
  }

  /** Wrap every misspelled word in prose/cells in a squiggle span.
   * The model never sees the spans: htmlToInlineMarkdown unwraps
   * unknown spans on sync. */
  private markMisspellings(host: HTMLElement, spell: SpellChecker): void {
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const el = (node as Text).parentElement;
        if (!el) return NodeFilter.FILTER_REJECT;
        if (
          el.closest(
            ".folio-inspector, pre, code, .folio-menu, script, style, th .name",
          )
        )
          // (th .name is the in-place column-rename control: a mark
          // pass rewrapping inside it blurs the rename and drops the
          // th's "editing" state - column names are identifiers, not
          // prose, so they carry no squiggle; right-click still offers
          // suggestions there via wordAtPoint.)
          return NodeFilter.FILTER_REJECT;
        // The nearest contenteditable boundary decides: tables set
        // contenteditable=false on the <table> but true on each cell.
        const ce = el.closest("[contenteditable]");
        if (ce && ce.getAttribute("contenteditable") === "false")
          return NodeFilter.FILTER_REJECT;
        if (!el.closest("p, h1, h2, h3, h4, h5, h6, li, td, th"))
          return NodeFilter.FILTER_REJECT;
        // Typed columns (number/date/datetime/...) hold data, not
        // prose: their cells are never spell-checked. markInvalidCells
        // underlines values the column's type does not accept instead.
        const td = el.closest("td[data-col-index]");
        if (td) {
          const col = this.columnAt(td as HTMLElement);
          if (col && col.type !== "text") return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const targets: { node: Text; start: number; end: number }[] = [];
    let n = walker.nextNode();
    while (n) {
      const text = (n as Text).textContent ?? "";
      WORD_RE.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = WORD_RE.exec(text)) !== null) {
        if (isMisspelled(spell, m[0]))
          targets.push({
            node: n as Text,
            start: m.index,
            end: m.index + m[0].length,
          });
      }
      n = walker.nextNode();
    }
    // Wrap from the end of each text node backwards so offsets stay valid.
    const byNode = new Map<Text, typeof targets>();
    for (const t of targets) {
      const arr = byNode.get(t.node) ?? [];
      arr.push(t);
      byNode.set(t.node, arr);
    }
    for (const [node, arr] of byNode) {
      arr.sort((a, b) => b.start - a.start);
      for (const t of arr) {
        const range = document.createRange();
        range.setStart(node, t.start);
        range.setEnd(node, t.end);
        const span = document.createElement("span");
        span.className = "folio-misspelled";
        span.spellcheck = false;
        try {
          range.surroundContents(span);
        } catch {
          // range crosses an element boundary - leave it unmarked
        }
      }
    }
  }

  /** The model column a rendered cell/header belongs to, or null when
   * the element is not inside a table block. */
  private columnAt(cell: HTMLElement): Column | null {
    const ci = Number(cell.dataset.colIndex ?? -1);
    if (ci < 0) return null;
    const blockEl = cell.closest("[data-block-index]");
    const bi = Number(blockEl?.getAttribute("data-block-index") ?? -1);
    const block = bi >= 0 ? this.doc?.blocks[bi] : undefined;
    if (!block || block.kind !== "table") return null;
    return block.table.columns[ci] ?? null;
  }

  /** Wrap the text of a typed cell whose value the column's type does
   * not accept in a .folio-invalid span (error-colour underline).
   * Data is not spell-checked, but a value the type cannot hold is
   * marked instead (spec: docs/specs/spellcheck-grammar.md, "Typed
   * columns"). The span unwraps on sync like the other mark spans, so
   * the model never sees it. */
  private markInvalidCells(host: HTMLElement): void {
    for (const td of Array.from(
      host.querySelectorAll<HTMLElement>("td[data-row-index][data-col-index]"),
    )) {
      // select/formula/relation cells are not free text
      if (td.getAttribute("contenteditable") === "false") continue;
      const col = this.columnAt(td);
      if (!col) continue;
      if (
        col.type !== "number" &&
        col.type !== "date" &&
        col.type !== "datetime"
      )
        continue;
      if (isValidCellValue(col, td.textContent ?? "")) continue;
      // Wrap the cell's text node(s) in place; the text node itself is
      // moved into the span, so a saved caret (node + offset) stays valid.
      const walker = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
      const texts: Text[] = [];
      let n = walker.nextNode();
      while (n) {
        if ((n as Text).textContent?.trim()) texts.push(n as Text);
        n = walker.nextNode();
      }
      for (const node of texts) {
        const span = document.createElement("span");
        span.className = "folio-invalid";
        span.spellcheck = false;
        node.parentNode?.replaceChild(span, node);
        span.appendChild(node);
      }
    }
  }

  /** Lint prose/heading blocks with Harper and wrap the hits in
   * grammar spans (opt-in; the WASM is lazy-loaded on first use). */
  private async markGrammar(host: HTMLElement): Promise<void> {
    const blocks = Array.from(
      host.querySelectorAll<HTMLElement>(
        "p[data-block-index], h1[data-block-index], h2[data-block-index], h3[data-block-index]",
      ),
    );
    for (const el of blocks) {
      const text = el.textContent ?? "";
      if (!text.trim() || text.length > 20000) continue;
      const hits = await lintText(text);
      if (hits.length === 0) continue;
      const block = Number(el.getAttribute("data-block-index") ?? -1);
      // Wrap from the last hit backwards so offsets stay valid.
      for (const hit of [...hits].sort((a, b) => b.start - a.start)) {
        const wrapped = this.wrapOffsets(el, hit.start, hit.end);
        if (wrapped) {
          wrapped.classList.add("folio-grammar");
          wrapped.spellcheck = false;
          wrapped.dataset.hit = String(this.grammarHits.length);
          this.grammarHits.push({ block, hit });
        }
      }
    }
  }

  /** Wrap the [start, end) char range of a block element's text in a
   * span (when both ends land in the same text node). */
  private wrapOffsets(
    el: HTMLElement,
    start: number,
    end: number,
  ): HTMLElement | null {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let acc = 0;
    let node = walker.nextNode();
    let sNode: Text | null = null;
    let sOff = 0;
    let eNode: Text | null = null;
    let eOff = 0;
    while (node) {
      const len = (node as Text).textContent?.length ?? 0;
      if (!sNode && start <= acc + len) {
        sNode = node as Text;
        sOff = start - acc;
      }
      if (!eNode && end <= acc + len) {
        eNode = node as Text;
        eOff = end - acc;
      }
      acc += len;
      node = walker.nextNode();
    }
    if (!sNode || !eNode || sNode !== eNode) return null;
    const range = document.createRange();
    range.setStart(sNode, sOff);
    range.setEnd(eNode, eOff);
    const span = document.createElement("span");
    try {
      range.surroundContents(span);
    } catch {
      return null;
    }
    return span;
  }

  /** The word at a pointer position (prose or table cell), or null.
   * caretRangeFromPoint does not pierce the shadow root, so try the
   * standard caretPositionFromPoint first, then scan the editable
   * blocks directly. */
  private wordAtPoint(
    x: number,
    y: number,
  ): { range: Range; word: string; node: Node } | null {
    const host = this.shadowRoot?.querySelector("article.folio-doc");
    let node: Node | null = null;
    let offset = 0;
    // Synthetic contextmenu events (tests, Shift+F10) can carry
    // non-finite coordinates - the caret APIs throw on those.
    const finite = Number.isFinite(x) && Number.isFinite(y);
    const posFn = (
      document as Document & {
        caretPositionFromPoint?: (
          x: number,
          y: number,
        ) => { offsetNode: Node; offset: number } | null;
      }
    ).caretPositionFromPoint;
    const pos =
      finite && posFn ? safeCaretPosition(posFn, document, x, y) : null;
    if (pos && pos.offsetNode.nodeType === Node.TEXT_NODE) {
      node = pos.offsetNode;
      offset = pos.offset;
    } else if (finite) {
      let pierced: Range | null = null;
      try {
        pierced = document.caretRangeFromPoint(x, y);
      } catch {
        pierced = null;
      }
      if (
        pierced &&
        pierced.startContainer.nodeType === Node.TEXT_NODE &&
        host?.contains(pierced.startContainer)
      ) {
        node = pierced.startContainer;
        offset = pierced.startOffset;
      }
    }
    if (!node && host && finite) {
      let best: { node: Node; offset: number; dist: number } | null = null;
      for (const block of Array.from(
        host.querySelectorAll<HTMLElement>("p[data-block-index], td"),
      )) {
        const c = this.caretFromPointIn(block, x, y);
        if (c && (!best || c.dist < best.dist)) best = c;
      }
      if (best) {
        node = best.node;
        offset = best.offset;
      }
    }
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const text = node.textContent ?? "";
    const isWordChar = (ch: string | undefined): boolean =>
      ch !== undefined && /[\p{L}\p{N}'’]/u.test(ch);
    if (!isWordChar(text[offset]) && !isWordChar(text[offset - 1])) return null;
    let s = offset;
    let e = offset;
    while (s > 0 && isWordChar(text[s - 1])) s--;
    while (e < text.length && isWordChar(text[e])) e++;
    if (e <= s) return null;
    const range = document.createRange();
    range.setStart(node, s);
    range.setEnd(node, e);
    return { range, word: text.slice(s, e), node };
  }

  /** Spelling/grammar menu when the pointer is on a marked word. */
  private tryProofingMenu(ev: MouseEvent): boolean {
    const targetEl =
      ev.target instanceof Element
        ? ev.target
        : ((ev.target as Node | null)?.parentElement ?? null);
    // A right-click directly on a mark span always means that word -
    // coordinates can be stale (the inspector bar's reveal scroll
    // shifts what a real right-click lands on).
    const grammarSpan = targetEl?.closest(
      ".folio-grammar",
    ) as HTMLElement | null;
    if (grammarSpan) {
      const entry = this.grammarHits[Number(grammarSpan.dataset.hit ?? -1)];
      if (entry) {
        ev.preventDefault();
        this.showGrammarMenu(ev.clientX, ev.clientY, entry, grammarSpan);
        return true;
      }
    }
    // A right-click on a typed-cell value the column cannot hold: an
    // informational menu says what the column expects (no corrections -
    // the fix is to type a valid value).
    const invalidMark = targetEl?.closest(
      ".folio-invalid",
    ) as HTMLElement | null;
    if (invalidMark) {
      const cell = invalidMark.closest(
        "td[data-col-index]",
      ) as HTMLElement | null;
      const col = cell ? this.columnAt(cell) : null;
      if (cell && col) {
        ev.preventDefault();
        this.openProofMenu(
          ev.clientX,
          ev.clientY,
          [
            [
              {
                label: `“${col.name}” expects ${expectedFor(col)}`,
                title: `Invalid ${col.type} value in column “${col.name}”`,
              },
            ],
          ],
          "Invalid value",
        );
        return true;
      }
    }
    if (this.spellcheck) {
      const s = spellNow();
      const mark = targetEl?.closest(".folio-misspelled") as HTMLElement | null;
      if (mark && s) {
        const word = mark.textContent ?? "";
        if (word && isMisspelled(s, word)) {
          const range = document.createRange();
          range.selectNodeContents(mark);
          const at = { range, word, node: mark };
          // In a table cell the table menu owns the right-click; the
          // spelling group is prepended to it there.
          const cell = mark.closest(
            "td[data-row-index], th[data-col-index]",
          ) as HTMLElement | null;
          if (cell) this.openTableMenu(ev, cell, at);
          else {
            ev.preventDefault();
            this.showSpellMenu(ev.clientX, ev.clientY, at);
          }
          return true;
        }
      }
    }
    const at = this.wordAtPoint(ev.clientX, ev.clientY);
    if (!at) return false;
    const el = at.node instanceof Element ? at.node : at.node.parentElement;
    const grammarSpan2 = el?.closest(".folio-grammar") as HTMLElement | null;
    if (grammarSpan2) {
      const entry = this.grammarHits[Number(grammarSpan2.dataset.hit ?? -1)];
      if (entry) {
        ev.preventDefault();
        this.showGrammarMenu(ev.clientX, ev.clientY, entry, grammarSpan2);
        return true;
      }
    }
    if (this.spellcheck) {
      const s = spellNow();
      if (s && isMisspelled(s, at.word)) {
        if (el?.closest("td[data-row-index], th[data-col-index]")) {
          const cell = el.closest(
            "td[data-row-index], th[data-col-index]",
          ) as HTMLElement;
          this.openTableMenu(ev, cell, at);
        } else {
          ev.preventDefault();
          this.showSpellMenu(ev.clientX, ev.clientY, at);
        }
        return true;
      }
    }
    return false;
  }

  private showSpellMenu(
    x: number,
    y: number,
    at: { range: Range; word: string },
  ): void {
    const s = spellNow();
    if (!s) return;
    const groups: {
      label: string;
      title?: string;
      run?: () => void;
    }[][] = [];
    const sugs = suggestions(s, at.word);
    if (sugs.length > 0) {
      groups.push(
        sugs.map((sug) => ({
          label: sug,
          run: () => {
            at.range.deleteContents();
            at.range.insertNode(document.createTextNode(sug));
            this.syncFromDom();
            this.emitChange();
            this.scheduleMarks();
          },
        })),
      );
    }
    groups.push([
      {
        label: `Add “${at.word}” to dictionary`,
        run: () => {
          addCustomWord(at.word);
          this.scheduleMarks();
        },
      },
    ]);
    this.openProofMenu(x, y, groups, "Spelling");
  }

  private showGrammarMenu(
    x: number,
    y: number,
    entry: { block: number; hit: GrammarHit },
    span: HTMLElement,
  ): void {
    const groups: {
      label: string;
      title?: string;
      run?: () => void;
    }[][] = [];
    if (entry.hit.suggestions.length > 0) {
      groups.push(
        entry.hit.suggestions.map((s) => ({
          label: s.text === "" ? "(remove)" : s.text,
          title: `${entry.hit.kind}: ${entry.hit.message}`,
          run: () => {
            span.textContent = s.text;
            this.syncFromDom();
            this.emitChange();
            this.scheduleMarks();
          },
        })),
      );
    } else {
      groups.push([
        {
          label: entry.hit.message,
          title: entry.hit.kind,
        },
      ]);
    }
    this.openProofMenu(x, y, groups, "Grammar");
  }

  /** A generic proofing menu (same chrome as the table menu). */
  private openProofMenu(
    x: number,
    y: number,
    groups: { label: string; title?: string; run?: () => void }[][],
    label: string,
  ): void {
    this.closeMenu();
    const root = this.shadowRoot;
    if (!root) return;
    const menu = document.createElement("div");
    menu.className = "folio-menu folio-proof-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", label);
    menu.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        this.closeMenu();
      }
    });
    groups.forEach((group, gi) => {
      if (gi > 0) {
        const sep = document.createElement("div");
        sep.className = "menu-sep";
        sep.setAttribute("role", "separator");
        menu.appendChild(sep);
      }
      for (const item of group) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "menuitem");
        const lbl = document.createElement("span");
        lbl.className = "mi-label";
        lbl.textContent = item.label;
        btn.appendChild(lbl);
        btn.title = item.title ?? item.label;
        btn.addEventListener("mousedown", (ev) => ev.preventDefault());
        btn.addEventListener("click", () => {
          this.closeMenu();
          item.run?.();
        });
        menu.appendChild(btn);
      }
    });
    menu.style.left = "0px";
    menu.style.top = "0px";
    root.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    menu.style.left = `${String(Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)))}px`;
    menu.style.top = `${String(Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)))}px`;
    this.menu = menu;
    setTimeout(() => {
      document.addEventListener("pointerdown", this.menuCloser, { once: true });
      document.addEventListener("keydown", this.menuKeyCloser);
    });
  }

  /** Palette/host API: turn the bundled grammar check on/off. */
  get grammarOn(): boolean {
    return grammarEnabled();
  }

  setGrammar(on: boolean): void {
    setGrammarEnabled(on);
    this.scheduleMarks();
  }

  /** One item of the table context menu (spec:
   * docs/specs/table-context-menu.md). */
  private showMenu(
    x: number,
    y: number,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    r: number,
    c: number,
    header: boolean,
    figure: HTMLElement,
    spellAt?: { range: Range; word: string },
  ): void {
    this.closeMenu();
    const root = this.shadowRoot;
    if (!root) return;
    const t = block.table;
    const col = t.columns[c];
    // Only a data cell (not a header, not a formula column) takes
    // cut/paste/clear - the same guards applyTableAction enforces.
    const editableCell = !header && col !== undefined && col.type !== "formula";
    const groups: {
      label: string;
      action: TableAction;
      icon: string;
      kbd?: string | undefined;
      disabled?: string | undefined;
      /** Direct handler instead of applyTableAction (e.g. show a
       * specific hidden column by index). */
      run?: (() => void) | undefined;
    }[][] = [
      [
        {
          // The discoverable way into the full-window sheet.
          label: "Open the dataset",
          action: "open-dataset",
          icon: MENU_ICONS["open-dataset"],
          disabled: t.simple
            ? "A simple table has no dataset browser - make it a dataset first"
            : undefined,
        },
      ],
      [
        {
          label: "Cut",
          action: "cut-cell",
          icon: MENU_ICONS.cut,
          kbd: "Ctrl+X",
          disabled: editableCell
            ? undefined
            : "Only an editable data cell can be cut",
        },
        {
          label: "Copy",
          action: "copy-cell",
          icon: MENU_ICONS.copy,
          kbd: "Ctrl+C",
        },
        {
          label: "Paste",
          action: "paste-cell",
          icon: MENU_ICONS.paste,
          kbd: "Ctrl+V",
          disabled: editableCell
            ? undefined
            : "Only an editable data cell can be pasted into",
        },
      ],
      [
        {
          label: "Insert row above",
          action: "row-above",
          icon: MENU_ICONS["row-above"],
        },
        {
          label: "Insert row below",
          action: "row-below",
          icon: MENU_ICONS["row-below"],
        },
        {
          label: "Insert column left",
          action: "column-left",
          icon: MENU_ICONS["column-left"],
        },
        {
          label: "Insert column right",
          action: "column-right",
          icon: MENU_ICONS["column-right"],
        },
      ],
      [
        {
          label: "Delete row",
          action: "delete-row",
          icon: MENU_ICONS["delete-row"],
          disabled:
            t.rows.length <= 1 ? "A table keeps at least one row" : undefined,
        },
        {
          label: "Delete column",
          action: "delete-column",
          icon: MENU_ICONS["delete-column"],
          disabled:
            col?.type === "formula"
              ? "Delete a formula column from its inspector (other formulas may use it)"
              : t.columns.length <= 1
                ? "A table keeps at least one column"
                : undefined,
        },
        {
          label: "Clear contents",
          action: "clear-cell",
          icon: MENU_ICONS["clear-cell"],
          disabled: editableCell
            ? undefined
            : "Only an editable data cell can be cleared",
        },
      ],
      [
        {
          label: "Sort ascending",
          action: "sort-asc",
          icon: MENU_ICONS["sort-asc"],
          disabled: col === undefined ? "No column here" : undefined,
        },
        {
          label: "Sort descending",
          action: "sort-desc",
          icon: MENU_ICONS["sort-desc"],
          disabled: col === undefined ? "No column here" : undefined,
        },
        {
          label:
            col === undefined ? "Hide column" : `Hide column '${col.name}'`,
          action: "hide-column",
          icon: MENU_ICONS["hide-column"],
          disabled: t.simple
            ? "A simple table shows all its columns - make it a dataset to hide some"
            : col?.hidden
              ? "Already hidden"
              : undefined,
        },
      ],
    ];
    // Hidden columns have no header to right-click, so the menu offers
    // them back here (individually up to five, else one "show all") -
    // merged from the hide/show-column menu work.
    if (!t.simple) {
      const hidden = t.columns
        .map((x, i) => ({ x, i }))
        .filter(({ x }) => x.hidden);
      if (hidden.length > 0) {
        const org = groups[groups.length - 1];
        if (!org) return;
        if (hidden.length <= 5) {
          for (const { x, i } of hidden) {
            org.push({
              label: `Show column '${x.name}'`,
              action: "hide-column",
              icon: MENU_ICONS["hide-column"],
              run: () => this.setColumnsHidden(figure, block, [i], false),
            });
          }
        } else {
          org.push({
            label: `Show all ${String(hidden.length)} hidden columns`,
            action: "hide-column",
            icon: MENU_ICONS["hide-column"],
            run: () =>
              this.setColumnsHidden(
                figure,
                block,
                hidden.map(({ i }) => i),
                false,
              ),
          });
        }
      }
    }
    // A misspelled word under the pointer: its suggestions ride at the
    // top of the table menu (word-processor style), not in a menu of
    // their own.
    const spell = spellAt ? spellNow() : null;
    if (spellAt && spell) {
      const spellGroup: (typeof groups)[number] = suggestions(
        spell,
        spellAt.word,
      ).map((sug) => ({
        label: sug,
        action: "" as TableAction,
        icon: "",
        run: () => {
          spellAt.range.deleteContents();
          spellAt.range.insertNode(document.createTextNode(sug));
          // Cells commit through the model (syncFromDom skips figures):
          // data cells via commitCell, headers via commitHeaderRename.
          const td = figure.querySelector<HTMLElement>(
            `td[data-row-index="${String(r)}"][data-col-index="${String(c)}"]`,
          );
          if (td && !header) {
            this.commitCell(td as HTMLTableCellElement, block);
          } else {
            const span = figure.querySelector<HTMLElement>(
              `th[data-col-index="${String(c)}"] span`,
            );
            if (span) this.commitHeaderRename(span, figure, block, c);
          }
          this.scheduleMarks();
        },
      }));
      spellGroup.push({
        label: `Add “${spellAt.word}” to dictionary`,
        action: "" as TableAction,
        icon: "",
        run: () => {
          addCustomWord(spellAt.word);
          this.scheduleMarks();
        },
      });
      groups.unshift(spellGroup);
    }
    const menu = document.createElement("div");
    menu.className = "folio-menu folio-table-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Table menu");
    menu.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        this.closeMenu();
      }
    });
    groups.forEach((group, gi) => {
      if (gi > 0) {
        const sep = document.createElement("div");
        sep.className = "menu-sep";
        sep.setAttribute("role", "separator");
        menu.appendChild(sep);
      }
      for (const item of group) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "menuitem");
        btn.dataset.action = item.action;
        btn.appendChild(iconSvg(item.icon));
        const label = document.createElement("span");
        label.className = "mi-label";
        label.textContent = item.label;
        btn.appendChild(label);
        if (item.kbd) {
          const kbd = document.createElement("span");
          kbd.className = "menu-kbd";
          kbd.textContent = item.kbd;
          btn.appendChild(kbd);
        }
        if (item.disabled) {
          btn.disabled = true;
          btn.title = item.disabled;
          btn.setAttribute("aria-disabled", "true");
        } else {
          btn.title = item.label;
        }
        // The press must not reach the document (caret, inspectors).
        btn.addEventListener("mousedown", (ev) => ev.preventDefault());
        btn.addEventListener("click", () => {
          this.closeMenu();
          if (item.run) item.run();
          else this.applyTableAction(block, r, c, item.action, figure, header);
        });
        menu.appendChild(btn);
      }
    });
    // Outside the editable article (its handlers must not see the
    // menu), fixed at the pointer - clamped into the window once the
    // menu's real size is known.
    menu.style.left = "0px";
    menu.style.top = "0px";
    root.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    menu.style.left = `${String(Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)))}px`;
    menu.style.top = `${String(Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)))}px`;
    this.menu = menu;
    setTimeout(() => {
      document.addEventListener("pointerdown", this.menuCloser, {
        once: true,
      });
      document.addEventListener("keydown", this.menuKeyCloser);
    });
  }

  /**
   * One edit to a table - from the context menu or the palette
   * ("Insert a column", "Sort ascending", ...). A formula column
   * cannot be deleted or cleared this way (other formulas may read
   * it). Returns why not, or null.
   */
  private applyTableAction(
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    r: number,
    c: number,
    action: TableAction,
    figure: HTMLElement,
    header = false,
  ): string | null {
    const t = block.table;
    const col = t.columns[c];
    // A structural edit must not lose a typed-but-uncommitted cell,
    // and must not let the re-render's removal-blur commit the stale
    // cell into the SHIFTED model (an inserted row inheriting the old
    // cell's text): commit the caret's cell and drop its focus first,
    // while the model still matches the DOM.
    this.commitCaretCell();
    const active = this.shadowRoot?.activeElement;
    if (active instanceof HTMLElement) active.blur();

    // Clipboard and visibility are not shape edits; they get their
    // own paths (hide re-shows the inspector on the column).
    if (
      action === "cut-cell" ||
      action === "copy-cell" ||
      action === "paste-cell"
    ) {
      return this.applyCellClipboard(block, r, c, action, figure, header);
    }
    if (action === "hide-column") {
      if (t.simple) {
        return "A simple table shows all its columns - make it a dataset to hide some";
      }
      if (!col) return "No column here";
      if (col.hidden) return null;
      this.patchColumn(figure, block, c, { hidden: true });
      return null;
    }
    if (action === "open-dataset") {
      if (t.simple) {
        return "A simple table has no dataset browser - make it a dataset first";
      }
      this.openDataset(t.id);
      return null;
    }

    switch (action) {
      case "row-above":
        t.rows.splice(
          r,
          0,
          t.columns.map(() => ""),
        );
        break;
      case "row-below":
        t.rows.splice(
          r + 1,
          0,
          t.columns.map(() => ""),
        );
        break;
      case "delete-row":
        if (t.rows.length <= 1) return "A table keeps at least one row";
        t.rows.splice(r, 1);
        break;
      case "column-left":
      case "column-right": {
        const at = action === "column-left" ? c : c + 1;
        const names = new Set(t.columns.map((cc) => cc.name.toLowerCase()));
        let name = "new";
        for (let i = 2; names.has(name); i++) name = `new_${String(i)}`;
        t.columns.splice(at, 0, { name, type: "text" });
        t.rows.forEach((row) => row.splice(at, 0, ""));
        break;
      }
      case "delete-column": {
        if (col?.type === "formula") {
          return "Delete a formula column from its inspector (other formulas may use it)";
        }
        if (t.columns.length <= 1) return "A table keeps at least one column";
        t.columns.splice(c, 1);
        t.rows.forEach((row) => row.splice(c, 1));
        break;
      }
      case "clear-cell": {
        if (!col) return "No column here";
        if (col.type === "formula") {
          return "A formula cell is computed - edit its ƒx in the inspector";
        }
        const row = t.rows[r];
        if (row) row[c] = "";
        break;
      }
      case "sort-asc":
      case "sort-desc": {
        if (!col) return "No column here";
        // A formula column sorts by what it computes, so recalculate
        // first (and surface a broken formula as the reason).
        try {
          const recalced =
            col.type === "formula"
              ? recalcTable(t, this.tablePool(), this.memo())
              : undefined;
          t.rows = sortedRows(
            t,
            col.name,
            action === "sort-asc" ? "asc" : "desc",
            recalced,
          );
        } catch (e) {
          return e instanceof Error ? e.message : String(e);
        }
        this.forgetRecalc();
        break;
      }
    }
    this.refreshTableBlock(figure, block);
    this.emitChange();
    return null;
  }

  /**
   * Hide or show columns (spec: docs/specs/table-inspector.md):
   * model write, one re-render for the whole batch, change event.
   * Render-time only - the columns stay in the data.
   */
  private setColumnsHidden(
    figure: HTMLElement,
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    indexes: number[],
    hidden: boolean,
  ): void {
    for (const c of indexes) {
      const col = block.table.columns[c];
      if (!col) continue;
      if (hidden) col.hidden = true;
      else delete col.hidden;
    }
    this.refreshTableBlock(figure, block);
    this.emitChange();
  }

  /** The component's own clipboard for cell cut/copy/paste (context
   * menu, palette): always works - offline, in tests, in WebKitGTK.
   * The system clipboard is written best-effort on copy/cut and read
   * best-effort on paste when the internal buffer is empty. */
  private cellClipboard = "";

  /** Cut/copy/paste of the cell at (r, c) - see cellClipboard. */
  private applyCellClipboard(
    block: Extract<Doc["blocks"][number], { kind: "table" }>,
    r: number,
    c: number,
    action: "cut-cell" | "copy-cell" | "paste-cell",
    figure: HTMLElement,
    header = false,
  ): string | null {
    const t = block.table;
    const col = t.columns[c];
    if (!col) return "No column here";
    const row = t.rows[r];
    if (action === "copy-cell" || action === "cut-cell") {
      if (action === "cut-cell" && header) {
        return "A header is renamed in place - click its name";
      }
      let text: string;
      if (header) {
        text = col.name;
      } else if (col.type === "formula") {
        // Copy what the formula computes, not its source.
        try {
          text = String(
            recalcTable(t, this.tablePool(), this.memo()).rows[r]?.[c] ?? "",
          );
        } catch {
          text = String(row?.[c] ?? "");
        }
      } else {
        text = String(row?.[c] ?? "");
      }
      this.cellClipboard = text;
      void navigator.clipboard?.writeText(text).catch(() => {});
      if (action === "cut-cell") {
        if (col.type === "formula") {
          return "A formula cell is computed - edit its ƒx in the inspector";
        }
        if (row) row[c] = "";
        this.refreshTableBlock(figure, block);
        this.emitChange();
      }
      return null;
    }
    // paste-cell
    if (header) return "A header is renamed in place - click its name";
    if (col.type === "formula") {
      return "A formula cell is computed - edit its ƒx in the inspector";
    }
    if (!row) return "No row here";
    const put = (text: string): void => {
      const v = text.replace(/\s+$/, "");
      if (v === "") return;
      const n = Number(v);
      row[c] =
        col.type === "number" && v.trim() !== "" && !Number.isNaN(n) ? n : v;
      this.refreshTableBlock(figure, block);
      this.emitChange();
    };
    if (this.cellClipboard !== "") {
      put(this.cellClipboard);
      return null;
    }
    // Nothing cut or copied in folio yet: try the system clipboard
    // (best-effort; the permission may be denied).
    void navigator.clipboard
      ?.readText()
      .then(put)
      .catch(() => {});
    return null;
  }

  /** The table cell at the caret, with its model coordinates - the
   * palette's table actions and the keyboard-opened context menu. */
  private tableCellAtCaret(): {
    block: Extract<Doc["blocks"][number], { kind: "table" }>;
    r: number;
    c: number;
    header: boolean;
    figure: HTMLElement;
    cell: HTMLElement;
  } | null {
    const at = this.caretPoint();
    const el =
      at && (at.node instanceof Element ? at.node : at.node.parentElement);
    const cell = el?.closest<HTMLElement>(
      "td[data-row-index], th[data-col-index], td",
    );
    const figure = cell?.closest<HTMLElement>("figure[data-table-id]");
    const block =
      figure && this.doc?.blocks[Number(figure.dataset.blockIndex ?? -1)];
    if (!cell || !figure || block?.kind !== "table") return null;
    const tr = cell.closest<HTMLElement>("tr");
    const r = Number(tr?.dataset.rowIndex ?? cell.dataset.rowIndex ?? 0);
    const c = Number(
      cell.dataset.colIndex ?? (cell as HTMLTableCellElement).cellIndex,
    );
    return { block, r, c, header: cell.tagName === "TH", figure, cell };
  }

  /**
   * The palette's table edits act on the table cell at the caret.
   * Returns why not, or null.
   */
  tableActionAtCaret(action: TableAction): string | null {
    const at = this.tableCellAtCaret();
    if (!at) return "Click into a table cell first";
    return this.applyTableAction(
      at.block,
      at.r,
      at.c,
      action,
      at.figure,
      at.header,
    );
  }

  /**
   * The palette's "Choose how many rows a table shows": open the bar
   * of the table at the caret on its Rows picker. A message when there
   * is no dataset there.
   */
  focusTableRows(): string | null {
    const at = this.caretPoint();
    const el =
      at && (at.node instanceof Element ? at.node : at.node.parentElement);
    const figure = el?.closest<HTMLElement>("figure[data-table-id]");
    const block =
      figure && this.doc?.blocks[Number(figure.dataset.blockIndex ?? -1)];
    if (!figure || block?.kind !== "table") {
      return "Click into a table first";
    }
    if (block.table.simple) {
      return "A simple table shows the document's number of rows - make it a dataset to choose";
    }
    this.showInspector(figure, block, 0);
    // The bar may have morphed into the host slot: ask it, not the
    // figure (barOf knows both addresses).
    this.barOf(figure)?.querySelector<HTMLSelectElement>(".insp-rows")?.focus();
    return null;
  }

  /** Palette entry: open the dataset browser for the table at the
   * caret (the context menu's top item is the same action). */
  openDatasetAtCaret(): string | null {
    const at = this.tableCellAtCaret();
    if (!at) return "Click into a table first";
    if (at.block.table.simple) {
      return "A simple table has no dataset browser - make it a dataset first";
    }
    this.openDataset(at.block.table.id);
    return null;
  }

  /** Palette entry: open the table at the caret's column controls. */
  focusTableColumns(): string | null {
    const at = this.caretPoint();
    const el =
      at && (at.node instanceof Element ? at.node : at.node.parentElement);
    const figure = el?.closest<HTMLElement>("figure[data-table-id]");
    const block =
      figure && this.doc?.blocks[Number(figure.dataset.blockIndex ?? -1)];
    if (!figure || block?.kind !== "table") {
      return "Click into a table first";
    }
    if (block.table.simple) {
      return "A simple table shows all its columns - make it a dataset to hide some";
    }
    this.showInspector(figure, block, 0);
    this.barOf(figure)
      ?.querySelector<HTMLInputElement>(".insp-visible")
      ?.focus();
    return null;
  }

  private menuCloser = (ev: Event): void => {
    if (ev.composedPath().includes(this.menu ?? ({} as HTMLElement))) return;
    this.closeMenu();
  };

  /** Esc closes an open menu even when the focus is in the
   * document, not the menu (the keyboard-opened menu's case). */
  private menuKeyCloser = (ev: Event): void => {
    if (ev instanceof KeyboardEvent && ev.key === "Escape") this.closeMenu();
  };

  private closeMenu(): void {
    document.removeEventListener("keydown", this.menuKeyCloser);
    if (this.menu) {
      this.menu.remove();
      this.menu = null;
    }
  }
}

customElements.define("folio-doc", FolioDoc);

declare global {
  interface HTMLElementTagNameMap {
    "folio-doc": FolioDoc;
  }
}
