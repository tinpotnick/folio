# Mermaid diagram blocks

## Status: accepted (2026-10-18) - ADR-0010

## Decision

Diagrams are semantic blocks rendered by Mermaid (ADR-0010: MIT,
actively maintained, no existing dependency covers diagram
rendering). Like charts, a diagram is generated output from the
document - never hand-drawn markup.

## Syntax

    ::: mermaid {#flow}
    graph TD
      A --> B
    :::

The body is raw Mermaid text until the closing `:::`. No inline
styling, no HTML in the body (Mermaid runs at securityLevel
"strict").

On the page the figure is its picture plus its source: a code pane
under the picture holding exactly that body, shown while the
figure's bar is open and typed in place (it is the model - typing
redraws the picture). The toolbar holds the structure editor's
controls, never the code (spec: docs/specs/diagram-editors.md).

The opener may carry one attribute, `flow=@edges` (spec:
flow-geometry.md): the diagram then also plays the edge table's
packets inside its own SVG - an animated flow diagram:

    ::: mermaid {#net} flow=@roads
    graph LR
      Market --> Square
    :::

Unknown attributes are a parse error; the directive round-trips
byte-identically.

## Types

The types folio inserts and can switch between (the toolbar's picker
and one palette entry each), each with the starter an empty block of
that type begins as - all valid mermaid, all rendering from their own
text:

| Type | Opener | Starter |
| --- | --- | --- |
| Flowchart | `graph` | `graph TD` with `A --> B` |
| Sequence | `sequenceDiagram` | two participants, one exchange |
| Class | `classDiagram` | a class with a field and a method, one relation |
| State | `stateDiagram-v2` | `[*]` into a draft, out of review |
| Entity relationship | `erDiagram` | customer/order/line cardinalities |
| Pie chart | `pie` | a titled split of three slices |
| Gantt | `gantt` | a titled plan with `dateFormat` and two tasks |

The list is closed in `src/render/diagram-types.ts` (detection, labels
and starters - pure and headless, ADR-0005); the picker's rules are in
diagram-editors.md.

Mermaid lazy-imports a chunk per diagram type, so a diagram's first
render of a type can fail on a webview holding a stale module graph
(the dev server's app modules are built against a dependency hash that
has since changed). That is a stale file, not a broken document. It was
reported twice ("state, entity pie and gantt say Diagram error: import
failed, the flowchart still draws", then "still getting import issues"
after the first fix), and both times the mechanism was the same: Vite
transforms `src/*` against the CURRENT dep optimizer hash, a
re-optimization DELETES the chunk files the old entry named, and Vite
serves the optimizer's own output as `immutable` - so a webview may
answer an `immutable` copy of `/node_modules/.vite/deps/mermaid.js`
(the dep entry keeps its URL while its contents change) that imports
per-type chunks which no longer exist, while the flowchart still draws
because its chunk is already in memory.

The dev server therefore tells a webview to store NOTHING:
`freshDevModules` (vite.config.ts) forces `Cache-Control: no-store` on
every response, and it does so AT THE WRITE (`res.writeHead`, patched)
because Vite's own static middleware sets `no-cache` for `/src/*` and
`immutable` for the deps AFTER any header a pre-middleware sets - the
first version of the fix set the header earlier and changed nothing,
which is why the report came back. e2e: tests/e2e/dev-cache.spec.ts
asserts `no-store` for the entry, `src/*`, the deps entry and
`@vite/client`, and fails on the earlier version.

`no-store` stops the webview STORING a module graph; it cannot clear one
already on disk. That is the other half of a report after the fix: the
desktop app's own cache held four generations of `mermaid.js`, all but
the newest naming chunks that were gone. One command clears it, and only
this cache - documents, drafts and settings live beside it, not in it:

    just clear-webview-cache      # quit the app first, then restart

The error text says what to do in the app itself - "reload the window to
finish the update" - instead of leaving the reader with "Importing a
module script failed".

The WebKitGTK harness has the same trap in its own profile
(tests/webkitgtk/run.py, "Careful with stale caches").

**A shipped build** has the same failure one layer out, and it heals
itself once. A deploy or a desktop update replaces the hashed modules
wholesale; a page that loaded before it asks for files that are gone,
and in a build every `await import()` goes through Vite's preload
helper, which reports exactly that as `vite:preloadError` (mermaid's
per-type chunks, pyodide, the grammars). Nothing in the page can repair
a module graph, so `src/main.ts` flushes the draft and reloads ONCE -
at most one reload a minute, because a second failure is a build that
is genuinely broken and a reload loop would hide it behind a flicker
instead of the figure's own error text. e2e:
tests/e2e/stale-modules.spec.ts. The desktop half - an old
`index.html` after an update - is fixed where the bundle is served:
docs/specs/desktop-tauri-host.md, "An update replaces the bundle".

## Contract

- **Engine** (`src/engine/doc.ts`): `kind: "diagram"`, `diagram:
{ id, text }` - pure parse/serialize, unterminated diagrams are
  parse errors, round-trip identity holds.
- **Selection & deletion**: diagram figures are selectable
  (`tabindex="-1"`, focus outline + solid border on selection);
  Backspace or Delete on a selected diagram removes the block from
  the model (click a diagram, press Backspace).
- **Component**: renders `figure.folio-diagram` (non-editable) with
  the raw text as fallback content, then swaps in the rendered SVG
  asynchronously. Mermaid is dynamically imported only when a
  document contains a diagram - documents without diagrams never
  load it, and it is bundled, so rendering is fully offline
  (ADR-0005). A flowchart's inspector bar also carries the visual
  structure editor (spec: diagram-editors.md).
- **Toolbar**: the insert group's diagram button inserts a starter
  `::: mermaid` block (after the caret's block in document view;
  around the caret's paragraph in Markdown view).
- **Highlighter**: `::: mermaid` delimiters as directive tokens;
  body lines as code tokens.
- Broken diagrams show a `Diagram error: ...` message in place -
  the document still parses and round-trips (the diagram text is
  the source of truth, exactly like tables and charts).

## Acceptance

- `just lint`, `just test`, `just build` green; engine round-trip
  tests; e2e: diagram renders an SVG and round-trips; broken
  diagram shows an error without crashing.
