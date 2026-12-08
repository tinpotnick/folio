# Block schema spec (v1)

The document model. Everything else (editor, renderer, engine) is a
view or transformation of this structure.

## Schema

```yaml
Document:
  version: 1
  frontmatter:          # optional comment + theme ref + style overrides
  blocks: [Block, ...]  # ordered, addressable by anchor id

Frontmatter:
  comment?: string      # first `#` line of the YAML header, preserved
                        # verbatim; new documents carry a pointer to the
                        # app ("Best viewed in folio: …"), existing files
                        # are never retrofitted
  theme?: string
  style: [key, value][]

Block:
  kind: prose | heading | table | chart | diagram | callout | comment
         | page
  id: string           # stable, used by refs (@regional-data)
  data: Table | Chart | Diagram | ...

Every kind is classified exactly once as "text" or "figure" in
`BLOCK_CLASS` (src/engine/doc.ts) - a Record keyed by the kind union,
so adding a kind without classifying it is a compile error.
"text" blocks (prose, heading, list, code) are edited inline;
"figure" blocks (table, chart, motion, diagram, math, image, audio,
footnotes, toc, comment, page) render as contenteditable=false elements,
so the caret can only sit at their edges. One predicate
(`isFigureBlock`) drives every edge behavior in the component: Enter
with a figure selected opens a new paragraph AFTER it, ArrowDown past
a trailing one appends a paragraph, and clicking below a trailing one
offers the same - a new block kind classified "figure" gets all three
for free (docs/specs/figure-inspectors.md for the reveal contract).

A DRAWN code block (`svg`, `dot`, `vega-lite`, `abc`, `jscad`) is a
"text" kind in the engine (its fence is its model) but a FIGURE to the
reader, so `isInertBlock` (the component's predicate) gives it the same
edge behaviors: the caret reaches past a trailing one (ArrowDown, a
click below it) instead of having nowhere to go - which is what drove a
reader to backspace INTO the drawing (2026-12). Its picture is not
editable, so the engine deletes and merges the figure's PARTS rather
than the block: the picture alone (the drawing looked gone while its
code lived on), or its markup as raw text in the paragraph above. The
sync repairs the first (a drawn figure with no picture is no block) and
the boundary rules below pre-empt the second.

Comment (spec: docs/specs/comments.md) - a review block, serialized as
`::: comment {#c-1}` with known `key: value` header lines (anchor,
quote, author, created, resolved, in-reply-to), then the free-text
body until the closing `:::`:
  id: string           # e.g. c-1; replies point at it (in-reply-to)
  anchor?: string      # block id (or heading slug) commented on
  quote?: string       # quoted text inside the anchor, for highlight
  author?: string
  created?: string     # ISO date
  resolved?: boolean
  replyTo?: string     # comment id this replies to
  text: string         # the comment body

Page section (spec: docs/specs/print.md, "Page sections") - print
furniture and page geometry that change mid-document, serialized as
`::: page {#sec-2}` with known `key: value` header lines and NO body
(the closing `:::` follows the last header line directly):
  id: string           # e.g. sec-2
  header?: string      # running header text from this point on
  footer?: string      # running footer text from this point on
  numbers?: string     # "off" / "on" - page numbering from this point on
  size?: string        # a page.size value (a4 | a5 | letter | 16:9 | 4:3)
  orientation?: string # "portrait" | "landscape"
All keys optional; omitted keys carry forward from the previous
section (doc-level style defaults before the first block).
Classified "figure": renders as an invisible placeholder on screen
(page furniture never prints on screen - it is page-only), and in
paged media it forces a page break and sets the section's furniture.

Table:
  columns: [Column, ...]
  rows: [[Cell, ...], ...]      # snapshot always stored inline
  bindings: [Binding, ...]      # optional external sources
  Column:
    name: string
    type: text | number | date | datetime | select | formula | relation
    # typed (non-text) cells are validated against the type in the
    # editor (src/engine/cellvalidate.ts): an invalid value is underlined
    # in the error colour - see specs/spellcheck-grammar.md "Typed
    # columns"; typed cells are never spell-checked (data, not prose).
    unit?: string
    format?: percent | currency | ...
    hidden?: true      # render-time only: not drawn, still in the data
                         # (formulas, charts, dataset browser see it)
  Cell reading is column-typed (2026-11-04): a NUMBER (or other
  non-text) column coerces a bare numeral to a number; TEXT and DATE
  columns always read text, so a leading-zero identifier like
  "01632960123" (a CDR caller id) keeps its zero across save/reload -
  the Markdown source may show it bare, the column type decides.
  Binding:
    kind: csv | json-api | peer  # peer = table in another embedded doc
    descriptor: string           # connection metadata
    mode: manual | on-open       # never required for render

Chart:
  source: table-id
  query: {select, filter, group, aggregate, sort}
  type: bar | line | scatter | ...
  caption: string
```

## Invariants (these are the contract; tests must keep them green)

1. **Offline render:** any document renders fully with the network
   cut off. Bindings are enhancement; snapshots are source of truth.
2. **Round-trip identity:** parsed document -> serialized document is
   byte-identical. Empty prose blocks round-trip too: the serializer
   joins blocks with a blank line, so n consecutive empty prose
   blocks serialize to a run of 2n blank lines and parse back to n
   empty blocks (floor(k/2) for a run of k). Leading and trailing
   blank runs are plain separators and carry no blocks.
3. **Recalc correctness:** editing any cell updates every dependent
   formula and chart with no user action.
4. **Theme closure:** a document + any conformant theme renders;
   documents contain zero style literals.

## Delete and Backspace at a figure's edge

A figure beside the caret is removed WHOLE, as one block:
**Delete at the end of the block above an inert figure**, and
**Backspace in an empty paragraph below one**, splice it out of the
model in one step (and render), instead of the engine being left to
edit the figure's parts - which is how a drawing's markup used to land
in the paragraph above as raw text (2026-12). Backspace in an empty
code body still removes a code block (docs/specs/code-blocks.md).

## Enter at block edges

Enter mid-prose splits the paragraph natively (every engine). At a
block's edge the component inserts instead: **Enter with the caret at
the end of a heading, or at a non-editable figure's edge (table,
chart, motion), opens a new empty paragraph AFTER that block** and
focuses it - there is otherwise no way to add a line past the title
or a trailing table without the Markdown view (WebKitGTK does nothing
natively at a heading's end). Enter inside a table cell navigates
cells instead (docs/specs/table-keyboard.md).
