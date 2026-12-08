# Spec: bundled spell and grammar checking

Status: implemented (ADR-0033). Supersedes the native-spellcheck-only stance
of the earlier draft of this spec.

## Why bundled

- Native `contenteditable` spellcheck is unavailable or unreliable in the
  environments folio runs in: WebKitGTK (Linux desktop shell) has no system
  dictionary integration, and native suggestions are unreachable inside
  table-cell content and custom context menus.
- folio must render and proof fully offline (ADR-0005): the checker ships
  with the app, no network at check time.
- Deterministic, testable in headless CI (jsdom / Playwright): native
  spellcheck is not.

## Spell check (default ON)

- Engine: **nspell** (MIT) with the vendored Hunspell `en_US` dictionary
  (`src/assets/dict/`, license in `LICENSE.en_US.txt`). Loaded lazily from
  bundled assets on first use; no runtime network.
- The host sets `spellcheck="false"` on the rendered article so the browser
  never draws its own squiggles; the bundled checker owns all marks.
- Component attribute `spellcheck` (default true) toggles it:
  `<folio-doc spellcheck="false">` disables checking. Toggling is available
  from the command palette ("Turn spell check off/on").
- Marks: misspelled words are wrapped in `<span class="folio-misspelled">`
  (wavy underline in `--folio-error`). Wraps are re-applied after every
  render and debounced (300 ms) after input. They are pure view-layer spans:
  `htmlToInlineMarkdown` unwraps unknown spans, so the Markdown model never
  contains them, and they are suppressed in `@media print`.
- Scope: prose blocks (`p`, headings, list items) and table data cells
  (`td`) — every editable text surface. Inspector chrome, code, menus and
  the header rename control (`th .name`) are excluded: a mark pass
  rewrapping inside the rename target would blur it and drop the
  header's "editing" state (right-click in a header still offers
  suggestions via hit-testing, just without a squiggle).
- Not words, never checked: a token containing any digit
  (`/\p{N}/u`) is not a word — numbers ("3", "3.14"), dates
  ("2026-11-17" splits into digit runs), versions ("v0.2"), codes.
  Spell-checking them just underlined every number in the document
  red (2026-11-18 bug report); the dictionary is not even consulted
  for them.
- Caret- and selection-safe: marks are applied with the caret, or the
  selection, saved and put back per block as text offsets — the rewrap
  replaces the nodes it points at. A caret returns collapsed; a
  selection returns covering the same characters. It used to collapse
  a selection made while the pass was in flight (the pass awaits the
  dictionary and the grammar wasm), and the next format-bar click
  answered "Select some text first" (2026-12-04 bug: the underline
  half of tests/e2e/app.spec.ts failed one run in three; cases
  tests/e2e/proofing.spec.ts and
  tests/webkitgtk/proofing-selection-native.js).
- Re-pass-safe: each pass first unwraps old marks and then calls
  `host.normalize()` - `replaceWith` leaves the unwrapped text split
  into adjacent text nodes, and a hit crossing such a seam would fail
  to re-wrap (both range ends must land in one text node), silently
  dropping the mark on every pass after the first (2026-11-18 bug:
  grammar marks vanished in WebKitGTK; regression case
  tests/webkitgtk/proofing-grammar-native.js).
- Passes are serialized: a mark pass is async (it awaits the dictionary /
  the grammar engine), and a pass requested while one is in flight runs
  only after it finishes — concurrent passes would interleave the
  unwrap/rewrap and nest the mark spans.
- Context menu: right-click a misspelled word in prose → suggestions
  (top 8 from nspell) that replace the word in place and re-sync the
  model, plus "Add to dictionary". In a table cell the right-click
  keeps opening the table menu (cells are the table's context); the
  spelling suggestions and "Add to dictionary" are prepended as the
  menu's top group, word-processor style.
- Custom words persist in `localStorage` under `folio.spellcheck.custom.v1`.

## Grammar check (opt-in, OFF by default)

- Engine: **harper.js** (Apache-2.0), lazy-loaded as a separate chunk on
  first use — the ~20 MB slim wasm downloads once (from the app's own
  assets, still offline after first load) and is cached. Eager bundling
  stays possible later if it proves valuable; the lazy chunk is deliberate.
- English-only in this pass. Consent = running the palette command
  "Check grammar with Harper…" (the command title states the one-time
  download). State persists in `localStorage` under `folio.grammar.v1`;
  the component exposes `grammarOn` / `setGrammar(on)`.
- Marks: grammar hits are wrapped in `<span class="folio-grammar">` (wavy
  underline in `--folio-accent`), same view-layer rules as spell marks.
- Context menu: right-click a grammar mark → its suggestions; clicking one
  replaces the span text and re-syncs.

## Typed columns

Table cells of a typed column hold data, not prose (2026-11-18 bug
report: a date column's "2026-11-17" was underlined as misspelled
digits, and numbers anywhere were squiggled):

- Cells of `number`, `date`, `datetime`, `select`, `formula` and
  `relation` columns are never spell-checked; only `text` columns are
  (select/formula/relation cells are not free text anyway — they render
  chips/computed values with `contenteditable="false"`).
- Instead, a hand-edited typed cell whose text is NOT a valid value of
  the column's type is wrapped in `<span class="folio-invalid">`: a
  double underline in `--folio-error` (distinct from the wavy spelling
  squiggle — a hard type error, not a maybe-misspelled word). Like the
  other marks it is a pure view-layer span (unwrapped on sync, never in
  `getDoc()`, suppressed in `@media print`).
- Validation is a pure engine function — `isValidCellValue(col, value)`
  and the `expectedFor(col)` hint in `src/engine/cellvalidate.ts` (zero
  UI deps, unit-tested in `tests/engine/cellvalidate.test.ts`):
  - empty is always valid; `text`, `formula`, `relation` accept anything;
  - `number`: the same shape the engine's `cell()` coerces,
    `-?digits(.digits)?`;
  - `date` / `datetime`: anything `toIso()` reads (ISO plus the common
    published shapes) — and `isoOf` rejects impossible calendar dates
    ("2026-02-30", "2026-13-01");
  - `select`: the value(s) must be in the column's `options`
    (comma-split when `multi: true`).
- Context menu: right-click a `.folio-invalid` mark → an informational
  "Invalid value" menu naming what the column expects ("“day” expects
  a date, e.g. 2026-11-17") — no corrections, the fix is to type a
  valid value.
- The Markdown source view needs no special case: directive bodies are
  never marked there (see below), so table data is untouched in source.

## Markdown source view

- The source view is a transparent textarea over a syntax-highlight
  overlay (`#md-view`, built from `highlightMarkdown` tokens), so the
  bundled checkers mark it too: misspelled words (and grammar hits, when
  enabled) are wrapped in the same mark spans inside the overlay. The
  textarea's value never contains marks; its native `spellcheck` stays
  `false` so squiggles never double up.
- Only prose tokens are checked (`text`, headings, bold/italic/strike/
  underline). Code spans, fenced code, math, the YAML frontmatter block,
  and the bodies of any `::: ` directive block (table/chart/mermaid/
  image/audio - an image's `src: data:...` line included) are markup,
  not prose, and are never marked.
- Oversized text is never checked: words longer than 64 chars and prose
  tokens longer than 4096 chars are not words/prose (a pasted image's
  `data:` URL is one multi-megabyte line). Spell-marking it pegged the
  engine for minutes - hunspell on a megabyte "word" allocates until the
  tab dies, and high-entropy base64 splits into >100k "words".
- Marks are re-applied (debounced 300 ms) after every source render, and
  passes are serialized like in the document view. The `spellcheck`
  attribute governs both views; the grammar toggle governs both too.
- Right-clicking a marked word in the source view opens the same
  suggestion menu as the document view (the textarea has no native spell
  menu); picking a suggestion rewrites the source in place, and the
  change lands in the model when the view switches back.

## Grammar lint input is bounded

Harper never sees data. Before linting, `maskForLint`
(src/spell/grammar.ts) replaces every unbroken run longer than 128
characters (data: URIs, base64, hashes) with spaces of the same
length, and the source view additionally blanks frontmatter and
`:::` directive lines - hits there are never shown anyway. Offsets
are preserved, so marks and suggestions still index the real text.
Harper runs on the main thread and its cost on such runs is
super-linear: unmasked, the Levantine Arabic example (eight ~5 kB
audio clips) took ~30 s and froze the app after switching to the
Markdown view with grammar check on.

## Known grammar-coverage gaps (2026-11-18)

Verified against harper.js 3.0.0 (the pinned version) and 3.2.0 (latest),
slim and full binaries, default and all-rules-on configs: Harper catches
pronoun-verb agreement ("I has a dog"), "their/they're/there" confusions,
repeated words ("the the") and misspellings, but does NOT flag
article-before-verb ("The is a problems with this sentence.") or
article + plural ("a problems") - so some obviously wrong sentences get
no mark. That is an upstream rule-coverage gap, not a folio pipeline issue
(the marks themselves are covered by tests/e2e/proofing.spec.ts and
tests/webkitgtk/proofing-native.js). Upgrading harper.js is the lever if
its rule set grows.

## Out of scope

- Tauri per-engine native spellcheck as the primary mechanism. If a future
  Tauri build wants native marks, they must not double with bundled marks;
  the article stays `spellcheck="false"` either way.
- Multi-language dictionaries, grammar in other languages, real-time
  grammar while typing (grammar lints on render/debounce like spell, but
  is opt-in).

## Acceptance

- Misspellings show squiggles in prose and table cells; right-click offers
  working suggestions and add-to-dictionary; palette toggles checking;
  `spellcheck="false"` clears marks; marks never enter `getDoc()` Markdown
  and never print.
- Tokens containing digits (numbers, dates, versions) are never
  spell-marked, in prose or in cells; typed-column cells are never
  spell-checked, and a value the column's type rejects shows the
  `.folio-invalid` underline with an "Invalid value" right-click menu
  naming the expected shape.
- Grammar is off until the palette command runs; then grammar marks appear
  with working suggestions; state persists across reloads.
- Works with JavaScript-only environments (no network at check time after
  first grammar load).
