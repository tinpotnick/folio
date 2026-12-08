# Drawn code blocks

## Status: accepted (2026-10-21)

## Decision

Some code languages describe a PICTURE. Their block is DRAWN: the
figure is the picture, and the code is how you edit it. This is one
contract for every such language (JSCAD, Graphviz, and the ones that
follow), so each new language adds only its own drawing function.

## Contract

- **Model**: an ordinary fenced code block; on GitHub it stays code.
- **Registry**: `DRAWN_LANGS` in the component (language -> the
  picture's accessible name). Drawn figures carry `folio-drawn
  folio-<lang>`; the picture lives in `.code-view`.
- **The code shows only while the header is open** (the one inspector
  contract): click the picture to reveal the header and code, click
  away to hide both - unless the block says otherwise:
- **Show** (2026-10-29): the header's **Show** picker - "drawing",
  "code", "both" - writes `show=code` or `show=both` into the fence
  info (```` ```dot show=both ````); "drawing" is the default and is
  never written. `code`: the page shows the code, not the picture, as
  a code block reads. `both`: the picture with its code under it,
  header open or not. Print follows the choice (the code prints only
  when shown). The figure carries `show-drawing|code|both`; nothing
  re-renders on a change. Ctrl+K "Show a drawing's code, the drawing,
  or both" opens the picker for the drawn block last used. On GitHub
  the fence stays a code block (info after the language is ignored).
  Mermaid diagrams are `::: mermaid` blocks, not fences, and are not
  covered.
- **Redraw**: typing in the code redraws 600 ms after the pause;
  switching light/dark redraws in the mode's colours.
- **Errors are the figure**: "<What> error: message" in
  `.code-view.drawn-error` (JSCAD keeps "Model error" /
  `.jscad-error`).
- **SVG is sanitized** (`src/render/svg-sanitize.ts`): shapes, text,
  styles, `#id` references and `data:` images stay; scripts, event
  handlers, `javascript:` links, `foreignObject`/iframes, and anything
  that would LOAD from outside (external `href`s, `url(http...)`,
  `@import`) are removed. Plain web links on `<a>` stay, since a click
  loads nothing on render.
- **Insert**: each language has a palette entry and a language-picker
  entry; inserting on an empty line takes the line's place.

## BibTeX (`bibtex`, also `biblatex`)

- The picture is the formatted reference list; see citations.md.

## Graphviz (`dot`, also `graphviz`)

- Laid out and drawn by Graphviz (`@viz-js/viz`, WebAssembly,
  bundled, loaded on the first diagram; ADR-0021). It is draw-only:
  no script runs.
- The theme supplies DEFAULT attributes, which the graph's own
  attributes override: the text face (the theme's body font), ink,
  rules, node fill (the theme's tint) and border (accent), edge colour
  (muted), and a node margin. Graphviz measures text with its own
  metrics, so the margin keeps labels off the border.
- Natural size, shrunk only when wider than the page.
- DOT `URL`/`href` attributes become sanitized links.

## Vega-Lite (`vega-lite`, ADR-0022)

- The block is a Vega-Lite JSON spec; invalid JSON is "Chart error:
  the spec is not valid JSON (...)".
- `"data": {"name": "@dataset"}`, at any depth, reads the dataset's
  recalculated rows (`bindVegaData`, `src/render/vega-data.ts`).
  Editing the dataset redraws every Vega-Lite chart that names it
  (`refreshDependents`). An unknown dataset, or any `"data": {"url"}`,
  is an error naming the problem; the loader fetches nothing.
- Theme config (overridden by the spec's own `config`): the body face;
  ink for titles, axes, legends and headers; hairline grid; the theme
  palette as the category range; heatmaps and ramps run from a
  visible start (the accent mixed 18% into the paper, so the lowest
  cells never vanish on dark paper) to the accent; rules and text in
  ink; horizontal x labels; type at folio's own chart sizes (axis
  labels and legends 11px, titles 12px, chart title 14px). A single or layered chart with no `width` of its own takes
  the page's width.
- Rendered headless (`vega` `none` renderer) to SVG, then sanitized.

## One block, one unit (2026-12)

The picture is not editable, so the engine's own edits land on the
figure's PARTS, never on the block: Backspace took the picture and left
the code (the drawing vanished while the block lived on, and the next
render drew it back), and Delete at the end of the paragraph above
merged the markup into that paragraph as raw text. So a drawn block is
one unit in every direction:

- **Deleting it deletes the block.** Delete at the end of the block
  above, or Backspace in an empty paragraph below it, splices the block
  out of the model (docs/specs/block-schema.md, "Delete and Backspace
  at a figure's edge"); Backspace in an empty code body still removes
  it, and a drawn figure whose PICTURE the engine deleted is no block
  at all when the page is read back (docs/specs/code-blocks.md).
- **A caret reaches past it.** ArrowDown, or a click below a trailing
  drawing, opens a paragraph after it like any figure - the reader no
  longer has to backspace into the picture to get below it.
- **Reading the document is safe.** The deleting key and every insert
  adopt the page before the model is used, so the Markdown view, a save
  and the draft never show a drawing the reader has deleted.

## SVG (`svg`)

- The block's markup, sanitized, is the drawing ("Drawing error: not
  valid SVG ..." when there is no `<svg>`).
- It inherits the page's ink as `currentColor`, and may use the
  theme's variables (`var(--folio-accent)`, `--folio-ink-muted`, ...),
  so a hand-drawn figure follows the theme and the mode.
- Natural size, shrunk only when wider than the page.
- The drawing is EDITABLE IN PLACE (spec: svg-editor.md): the
  header's Edit button (or the palette's "Edit the selected drawing")
  makes the picture the canvas - drag, resize, nudge, recolour from
  the theme's tokens, add shapes - every gesture writing this
  block's markup.

## ABC sheet music (`abc`, ADR-0023)

- Engraved by abcjs, responsive to the column, in the theme's ink
  (`foregroundColor`) and body face (title, tempo, chords, lyrics).
- A tune with no music lines is "Music error: ..."; abcjs warnings
  (an unknown symbol, an overlong bar) show under the score as "Music
  warning: ...".
- **Play / Stop** in the header: abcjs gives the note sequence (MIDI
  pitch; start and duration in whole notes at the tune's `Q:` tempo),
  and folio's offline synth plays it. No soundfont is fetched. The
  figure carries `data-playing` while it plays; a full re-render stops
  it. **Stop** is disabled until something is playing. Header buttons
  (Play, Stop, Export STL) are styled as the bar's controls, sized to
  their label.

## Acceptance

- Unit: `tests/render/tone-synth.test.ts`,
  `tests/render/svg-sanitize.test.ts`,
  `tests/render/vega-data.test.ts`.
- e2e: `tests/e2e/drawn.spec.ts` (the sample draws, in the theme's
  face, code hidden; editing redraws; a syntax error is the figure;
  DOT links cannot run script; the palette inserts one; Vega-Lite reads
  a dataset and follows its edits, refuses URL data with no request,
  reports invalid JSON; SVG follows the theme's ink, scripts, handlers
  and outside loads are removed, non-SVG is reported, and a drawing
  deleted out of the page stays deleted when the next block is
  inserted, Delete above a drawing removes the block and never merges
  its markup into the prose, and a caret reaches past a trailing
  drawing to backspace it away; ABC engraves, plays with no request and
  stops, a tune with no music is reported). The JSCAD suite still
  passes on the shared path. WebKitGTK:
  `tests/webkitgtk/drawn-deleted-native.js` (the page loses the figure
  without an input event - the desktop app's delete - and the insert
  that follows must not draw it back, nor leave an empty fence).
- Sample: `demo/examples/drawings.md`. First-contact eval:
  `evals/drawn-blocks-first-contact.md`.
