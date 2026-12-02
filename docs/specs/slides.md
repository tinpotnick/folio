# Slideshow (present a document as slides)

## Status: accepted (2026-10-31)

## Decision

Every folio document is and stays a plain Markdown document. There is
no slide mode in the file and no separate slides view: **you hit
play**. Play turns on slide rendering of the current document view -
one slide per H2 - and fullscreen; Esc (or the play button again)
turns both off. How the document displays is a property of the
session, not of the document - the file on disk never changes because
you presented it.

**H1 is the document title - invisible to the slideshow; every H2 is
a slide.** The H1 and anything under it before the first H2 are the
deck's front matter: presenter instructions, deck-level notes, shown
in document view and hidden while playing. This matches the rest of
folio (a lone H1 is the title in the contents list and names the
file), so nothing is special-cased: slides are H2 sections.

## Why this fits folio

- Page breaks on headings already exist as a style, not content:
  `pagebreak.h1` / `pagebreak.h2` (docs/specs/document-settings.md)
  emit `break-before: page` in paged media today. A slide is the same
  H1 boundary made visible on screen while slide rendering is on.
- All aesthetics live in themes (ADR-0002, docs/specs/themes.md):
  the new `slide.*` keys apply on top of ANY theme while slide
  rendering is on, so every existing theme can present. The
  dedicated `deck` preset is a whole look whose PAPER follows the
  app mode - white slides in light mode, light ink on #14161c in
  dark - picked with the same theme picker as reports. (The
  pre-merge `deck-clean` stays as an unlisted legacy alias for
  documents that pinned it.) A deck
  theme is a whole look; the `slide.*` keys just make slide rendering
  legible on any look. Documents stay semantic; no inline styling,
  non-negotiable #1 intact - and no new frontmatter keys.
- Data flows into slides unchanged: tables are typed datasets and
  charts are queries over them (ADR-0003, ADR-0004), rendered as
  vector SVG that prints crisp; compute blocks (ADR-0030) cover the
  "run it through code" case.
- Export reuses one pipeline: printing while slide rendering is on
  uses `@page { size: 16in 9in }` with `break-before: page` on H1s -
  one slide per PDF page, the same thing PowerPoint's own
  "Save as PDF" produces (docs/specs/print.md, ADR-0025).

## Contract

- **Model**: nothing. No frontmatter key, no new block kinds, no
  page-break token in content. The block schema and the golden
  round-trip tests (tests/golden/) are untouched by construction.
  Whether a document is being shown as a deck is decided at play
  time, by the user pressing play - never stored in the file.
- **Slide structure (slide rendering on)**: each H2 starts a slide
  (wrapped in a presentational `.folio-slide` div - `display:
  contents` otherwise, and `syncFromDom` reads through it, so the
  model and the Markdown are untouched); the H2 text is the slide
  title; everything until the next H2 is the slide body. H3-H6 are
  in-slide headings. The H1 and its preamble are the deck's front
  matter, hidden while playing. The contents list is unchanged (a
  lone H1 is the title in every view).
- **Views**: two views as today - Markdown source and document
  (src/main.ts `btnView`/`btnMd`) - plus a **slide-rendering flag** on
  the document view that play toggles. Clicking either view button
  while presenting stops the show (play = slides, doc = plain
  document, md = source). The flag only changes styling:
  every slide stays in the article's DOM at once, so WYSIWYG editing
  works exactly as in document view - `syncFromDom` (src/component.ts)
  rebuilds the model from the whole article either way. The one hard
  rule is **no windowing**: slides are never removed from the DOM for
  being off-screen. That is the fatal complication
  docs/specs/section-windowing.md identifies - a partial DOM would
  make structural sync silently delete unrendered blocks.
- **Entry points**: one play button in the toolbar's View group -
  its body toggles play/stop, its chevron opens a dropdown with the
  two options, "Play slideshow" (slide rendering + fullscreen;
  arrow keys / click advance, Esc exits both) and "Open presenter
  view" - plus the palette commands of the same names. The presenter
  window is NOT auto-opened on play - a second window is a deliberate
  choice, never a surprise. Like the source/document toggle, all of
  it is session state, never written to the file.
- **Slide rendering (theme-driven)**: a slide is a full-viewport page
  (`aspect-ratio` from the theme's `slide.aspect`, default `16/9`;
  `4/3` is a valid theme value), scaled to fit, with the H1 as its title and
  the body flowed under it.
- **Slide typography is a scale, not new sizes**: the theme's normal
  type ramp (body size, line height, h1-h3 sizes) is multiplied by a
  single `slide.scale` factor (closed schema key, theme value, e.g.
  1.6) so a book-body 11pt reads as slide-body ~18pt. The document's
  own `body.font.size` etc. still apply as the base; slide rendering
  only scales. `slide.title.size` / `slide.body.size` may override the
  scaled h1 / body for a given theme, but defaults are derived from
  the ramp x scale, never absolute literals.
- **Per-block slide rules** (theme decisions, applied only while slide
  rendering is on): bullets render as slide bullets (larger markers,
  looser leading); a blockquote is a pull-quote; tables and charts
  render at slide scale (figure max-width = slide width minus
  padding), captions stay with their figure; code/math blocks render
  at body scale, not scaled up. Values live in themes, never in the
  document.
- **Speaker notes** (v2): a trailing blockquote on a slide is its
  speaker note. The main display NEVER shows it while playing (the
  PowerPoint presenter rule - notes are for the presenter, not the
  projector); N or the palette's "Toggle speaker notes" shows them.
  Notes are `display: none` in print media always. A `>`-led prose
  block renders as `<blockquote>` (and syncs back with the marker, so
  the source round-trips). Visibility is a host attribute
  `slides-notes` on the component, reflected onto the article and
  re-applied after every render, so the presenter window keeps notes
  on across document syncs.
- **Inserting a note** (`insertSpeakerNotes`): the Insert menu's
  "Speaker notes" (and the palette's "Insert speaker notes") appends
  a `>` prose block to the TAIL of the caret's slide - the section
  opened by the nearest H2 above the caret, ending where the next H1
  or H2 begins - with the caret in it. Never at the caret: a
  blockquote mid-slide is a pull-quote, not a note, so an insert
  there would silently do nothing in the presenter view. A slide that
  already ends in a blockquote has its note: the action puts the
  caret at the end of that note rather than stacking a second. With
  the caret in the deck's front matter (above the first H2) it
  refuses and says a slide starts at a level-2 heading. Inserting
  while playing turns the notes on, so the new note is visible.
- **Images on slides** (`slide.image.placement`, theme key, default
  `above`): an image block **alone** on a slide always renders
  full-bleed - the divider/background slide. An image **with other
  content** on the slide either stacks above the text, contained at
  `slide.image.width` (`above`), or fills the slide as a background
  with the content overlaid (`background`, `object-fit: cover`) -
  the common PowerPoint look. `background` applies a legibility scrim
  from the theme (`slide.scrim`, a color + opacity per mode, default
  a soft dark scrim in light mode / light scrim in dark) under the
  text. Which placement a deck uses is a theme decision; the document
  only supplies blocks.
- **Slide composition (theme-driven, per-deck not per-slide)**:
  - `slide.valign: start | center` (default `start`) - vertical
    placement of the slide body. A slide whose body is a single
    sentence, a single blockquote (pull-quote), or empty (a pure
    title slide) centers automatically regardless of the key;
    `center` centers all slides in the deck.
  - `slide.title: corner | centered` (default `corner`) - a pure
    title slide (H1 + at most one short paragraph) centers the H1 as
    a title-slide title in `centered` themes.
  - Slides are single-column: content never splits into regions
    (image left, text right is out of scope, below). The one
    exception is `slide.image.placement: background`, where the image
    is behind the single column of content, not beside it.
  - All composition keys live in the theme; the document only ever
    supplies blocks, so two decks on the same theme look consistent
    and a deck never carries layout literals (ADR-0002).
- **Backgrounds**: whole-deck background comes from the theme
  (`slide.background`, a solid color per mode - dark deck themes
  included; dark mode already re-dresses per theme). Per-slide
  background COLOR is not expressible - it would be inline styling
  (ADR-0002). A per-slide photographic background is the image rules
  above: image-only slide (full-bleed) or `slide.image.placement:
  background` (cover + scrim). Gradients/patterns are not in the
  closed schema.
- **Overflow policy**: a slide does not flow to a second page on
  screen; `slide.scale` plus the slide rules above set the type scale
  and the view clips/warns. The
  component measures overflow (slide scrollHeight vs slide height) and
  reports it to the host as an attribute (e.g. `slides="overflow"`,
  alongside the existing `mode` attribute read at src/component.ts);
  the host renders the "slide overflows" marker in the status bar.
  Auto-splitting a slide into two is NOT in this proposal.
- **Navigation**: arrow keys / click advance while playing; the
  section browser lists slides; a slide counter "n of N" in the status
  bar while slide rendering is on. Edge cases: advancing past the
  last slide clamps (stays on the last slide); deleting the current
  H1 mid-play moves to the slide now at that position; a 10k-H1
  document gets no per-slide rendering work beyond the CSS already
  applied to every block.
- **Presenter view** (web host popup; desktop: a second
  `WebviewWindow`): the toolbar presenter button or "Open presenter
  view" (palette; starts the show if it isn't running) opens a
  second window (`?presenter=1` on the web, label "presenter" on
  desktop) with the same document in slide
  rendering and speaker notes ALWAYS visible - a top bar shows
  "Slide n of N", the current slide's title and the next one. The
  slide index syncs both ways over a `BroadcastChannel`
  ("folio-slides"); document edits flow to the presenter window
  (debounced). The main display never shows notes; N still toggles
  them there for single-screen use. The file on disk is unchanged.
  Opening it (2026-11-02, #131):
  - Web: the popup opens FIRST, in the click, before any fullscreen
    request (one could use up the click's permission to open it). The
    main window goes fullscreen only with a second screen
    (`screen.isExtended`): on one screen the full-screen deck covered
    the presenter window, and it seemed never to open. A blocked
    popup says so ("allow pop-ups for this site") and the show does
    not start, so the message is not replaced by the slide counter.
  - Leaving fullscreen while a presenter window is open never stops
    the show - the web popup, or the desktop's native window (tracked
    until it sends "presenter-bye" as it closes).
  - The presenter window asks for the deck ("hello") only once its
    own start-up is done. Asked earlier, the reply could land first
    and start-up's blank document replaced the deck - on the desktop,
    where start-up waits on the app, it always did ("Untitled" in the
    presenter window, the deck in the main one).
  Desktop (Tauri): "Open presenter view" invokes the
  `open_presenter_window` command, which builds a second
  `WebviewWindow` (label "presenter", same front-end with
  `?presenter=1`, capability added) instead of a browser popup.
  Cross-window messaging is BroadcastChannel mirrored through
  localStorage (`storage` events), deduped by (from, seq) - WebKitGTK
  delivers storage events reliably across webviews.
- **Play vs. edit**: while playing, the document view is still
  contenteditable, but arrow keys / click advance slides instead of
  moving the caret; clicking into text places the caret and typing
  works as in document view. Play is a display flag, not a lock.
  Arrows and Page Up/Down always drive the show; Space and N type when
  the caret is in text. Play drops any caret left from editing and
  starts at slide 1 (2026-11-01: a caret left in a table cell took the
  arrows, and the show opened wherever the document was scrolled,
  "Slide 1 of 4" over slide 2).
- **The screen while playing** (2026-11-02): the slides are the whole
  screen - no toolbar, section browser or help panel, black around
  the slides. (2026-11-01 kept the toolbar so its view buttons could
  stop the show; nobody presenting wants it.) The host can keep room
  above the slides with `--folio-slide-inset` (0 now). Each slide is
  the whole screen tall (`--screen-h`), with its content laid out in
  the largest 16:9 (or 4:3) box that fits (`--slide-h`), centred: a
  screen taller than the slide (16:10) showed the top of the NEXT
  slide under it (2026-11-02). Padding and figure sizes follow
  `--slide-h`; on paper a slide is sized by its aspect, as before. A
  slide title has no top margin - the slide's padding is it.
- **The show's controls** (`#show-controls`, bottom left): ‹, › and
  "End show (Esc)". They show for 4 s as the show starts - so the way
  out is learnt at once - and for 2.5 s whenever the mouse moves, then
  fade; their clicks never also advance the show. Never printed.
- **Ending the show**: Esc, End show, or closing the presenter window
  (it sends "presenter-bye" - from the desktop's close-requested event,
  beforeunload and pagehide, since a native close does not reliably
  fire beforeunload; the main window stops playing). The first Esc is
  the browser's, leaving fullscreen - so leaving fullscreen ends the
  show, except in the 2 s after a presenter window opens (its opening
  leaves fullscreen too). Ignoring every exit while one was open made
  Esc need pressing twice. When the show ends, the main window sends
  "show-ended" and the presenter window closes itself. While playing,
  the play button and its "Stop slideshow" menu item show a stop
  square.
- **The presenter window never asks to save**: closing it closes no
  document (it shows the main window's), so both close guards - the
  browser's beforeunload and the desktop's close-requested - skip it.
- **Recording the README demo**: `scripts/record-present-gif.mjs`
  (needs the dev server and ffmpeg) re-records `docs/media/present.gif`
  at 1280x720 - re-run it after changing how slides look.
- **Discoverability (ADR-0009 layer 1)**: the play button sits in the
  toolbar next to the view toggle, with palette commands "Play
  slideshow" / "Stop slideshow" and matching in-app-help entries in
  the same commit; a document with two or more H1s surfaces a
  "Play as slides" hint in the empty/status area. The first-contact
  eval must complete "present this document" with no instructions.
- **Paper size is a style key, not a constant**: new closed style key
  `page.size` (ADR-0002 schema change, typed values such as `a4` |
  `letter` | `a5` | `16:9` | `4:3`; no key means the theme's
  `pageSize` - `a4` for report themes, `16:9` for the deck themes),
  with a typed dropdown
  in the settings dialog alongside the existing `pagebreak.h1` /
  `page.numbers` controls (fillSettings, src/main.ts:3483). Today
  the size is
  hard-coded in three places - the print stylesheet's `@page`
  (index.html:1400), the desktop `export_pdf` PageSetup
  (apps/desktop/src-tauri/src/lib.rs), and the furniture stamper's
  fallback (apps/desktop/src-tauri/src/pdf_furniture.rs) - and all
  three read the key instead: the stylesheet emits
  `@page { size: <value> }`, and the desktop export passes the value
  through the same `furniture` payload it already takes. A raw
  Markdown file with no key assumes the THEME's default paper
  (`a4` for report themes; the `deck`/`deck-clean` slide themes
  default to `16:9`, so a deck prints/exports as slides even without
  playing).
- **Print / export**: while slide rendering is on (or while playing),
  the effective `page.size` is the slide aspect (`16:9` unless the
  theme's `slide.aspect` says otherwise) - play sets it for the
  session, the file is unchanged. Printing and "Export ▾ as PDF"
  (docs/specs/print.md) then paginate one slide per page via
  `break-before: page` on H1s. H1s always break in paged output while
  slide rendering is on, whether or not the document sets
  `pagebreak.h1: before` (which stays meaningful only for reports);
  `page.numbers` / `page.header` furniture is suppressed on slides.
  The existing `beforeprint` normalization (src/main.ts
  `preparePrint`) already switches out of source view and exits
  fullscreen, and gains one step: slide rendering stays on if it was
  on. With slide rendering off, printing is unchanged: continuous
  paper at the document's `page.size` (default A4). Page size follows
  style + session, never a hard-coded constant.
- **Per AGENTS.md**, shipping this requires, all in the same commit:
  palette entries ("Play slideshow" / "Stop slideshow"), an in-app-help
  topic (`demo/help/slides.md`, listed in demo/help/index.md - help is
  folio documents per docs/specs/in-app-help.md), the toolbar play
  button, a first-contact eval (`evals/slides-first-contact.md`), unit
  + e2e + golden-style tests, and this spec moved to accepted.

## Deliberately out of scope

- A layout engine. CSS paged media plus theme policy does the work;
  what remains (two-column slide layouts, speaker notes) is deferred.
- Two-column or multi-region slide layouts (would need new block
  kinds - the closed block schema changes only with its own ADR).
- Speaker notes as a first-class block (a trailing blockquote rendered
  only while playing is a possible later addition).
- Windowed/lazy rendering of slides (off-screen slides removed from
  the DOM): breaks the DOM-is-source-of-truth editing model; see
  docs/specs/section-windowing.md. All slides stay in the DOM.
- A separate Slides view, or a `mode: slides` frontmatter key, or any
  document-level slide marker: display is the session's business, not
  the file's.
- Live presenter view / remote control.

## Acceptance (when implemented)

- Unit: `tests/engine/doc.test.ts` unchanged (no model change);
  `tests/render/theme.test.ts` (slide theme keys resolve while slide
  rendering is on and fall back like any theme key).
- Golden-style: a small deck fixture rendered with slide rendering
  on and off serializes byte-identically - the load-bearing invariant
  that play never touches the model.
- e2e: `tests/e2e/slides.spec.ts` (play toggles slide rendering and
  fullscreen; one slide per H2; the H1/preamble hide while playing;
  notes toggle and never print; editing inside a slide keeps the
  model intact; the shipped deck example plays; navigation and
  counter; print media while playing uses 16:9 pages; print with
  slide rendering off stays A4; export produces the deck PDF; the
  saved file is byte-identical before and after playing).
- Eval: `evals/slides-first-contact.md`.
