# Document settings

## Status: accepted (2026-10-18)

## Decision

A settings dialog with typed controls over the frontmatter style
keys (font dropdowns, sizes, table style, chart palette, page
breaks) - the closed theme schema already enumerates the keys and
their value spaces, so the dialog is generated from that schema.
The YAML header stays the source of truth: the dialog writes
through the same parse/serialize pipeline as editing the header by
hand, never a second representation.

## Contract

- **UI**: a sliders button in the toolbar (not a rayed gear, which
  read as a sun beside the dark-mode moon), a palette command
  ("Document settings"), and `<dialog id="settings-modal">` with a
  form of typed controls. Cancel/Close/Esc discard; Apply writes.
- **Values**: "default" and empty fields REMOVE the key so the
  theme default applies. Existing key ORDER is preserved (the
  dialog must not churn the user's YAML); keys the dialog does not
  know about pass through untouched; new keys append.
- **Apply**: parse the current Markdown (from the document view's
  model or the source editor), replace the style pairs, serialize,
  reload the component, refresh the source editor. The theme
  re-renders immediately; the caret is not preserved across an
  Apply (the document reloads).
- **Theme picker** (first): one card per shipped theme, previewing
  its paper, title face and palette in the current mode; writes the
  `theme:` line. See docs/specs/themes.md. Exactly ONE card is
  marked - the document's own theme, which also carries the
  dialog's initial focus (a focus ring on any other card would read
  as a second selection).
- **Overrides** (below the picker): each "Theme default (...)"
  option and size placeholder names the SELECTED theme's value.
  Each field that overrides the theme is marked (an accent edge), a
  note counts them, and **Reset to
  theme** clears every override field.
- **Controls** (style keys):
  - `body.font.family` ("Body font"), `h1.font.family` ("Title (H1)
    font"): a dropdown of the bundled faces (ADR-0017), plus the
    current value if it is custom.
  - `body.font.size`, `h1.font.size`, `h2.font.size`,
    `h3.font.size`: free text; the placeholder shows the theme's
    value.
  - `table.style`: booktabs, plain, striped, minimal, banded, or
    ledger (docs/specs/themes.md).
  - `chart.palette`: muted, corporate, ink, warm, sepia, vivid,
    news, jewel, mono, or swiss.
  - `pagebreak.h1`, `pagebreak.h2` - "before" or unset. Maps to
    `break-before: page` (plus the legacy alias) on the heading,
    guarded by `:not(:first-child)` so the first heading never
    opens a blank page. Screen rendering ignores it; it applies in
    paged media (print). Markdown has no page-break token and
    folio adds none - a page break is a style, not content
    (non-negotiable: documents are semantic).
  - `citation.style`: author-date (default) or numeric
    (docs/specs/citations.md).
  - `page.numbers` - unset (on) or "off": "Page n of N" bottom right
    on printed and exported pages (print.md, ADR-0027).
  - `page.header` - unset (the document title, from page 2), "off",
    or custom text: the running header, top left, on printed and
    exported pages (print.md, ADR-0027).
  - `page.footer` - unset or "off" (none), or custom text: the
    running footer, bottom left, on printed and exported pages
    (print.md, "Page sections").
  - A `::: page` block in the body overrides any of the three from
    its position onwards (docs/specs/print.md, "Page sections").
  - `page.size` - `a4` (default) | `a5` | `letter` | `16:9` | `4:3`:
    the paper size of printed and exported pages (docs/specs/
    slides.md). While the slideshow is playing, the effective size is
    the slide aspect instead.
  - `page.orientation` - `portrait` (default) | `landscape`: the
    orientation of the page. The deck sizes `16:9` / `4:3` are
    landscape by definition; `portrait` there swaps the dimensions. A
    `::: page` block can override size and orientation per section
    (print.md, "Page sections"). The settings dialog shows an
    Orientation dropdown next to Paper size.
  - **What the reader sees when the page turns**: print and PDF take
    the paper's EXACT geometry (`pageSizeCss`); the document view
    echoes its SHAPE - the sheet turns by the paper's own long/short
    ratio and the theme's typographic measure is scaled with it
    (A4/A5 landscape x1.414, Letter x1.294, a deck size in portrait
    x0.5625 / x0.75; `pageWidthScale` in src/render/theme.ts). So
    landscape is visibly a landscape page on screen, and no theme
    loses its measure - a 620px journal page stays a journal page,
    turned. Paper size itself stays print-only: A4 and A5 print
    differently but read the same.

## Acceptance

- e2e: `tests/e2e/settings.spec.ts` (open/close, no-op Apply is
  byte-identical, font/size/table/palette/page-break writes reach
  the source AND the rendered shadow style, palette entry, Cancel
  discards, reopening shows applied values).
- Unit: `tests/render/theme.test.ts` (page-break rules emitted
  only for `before`, guarded by `:not(:first-child)`; plain table
  override).
- First-contact eval: `evals/document-settings-first-contact.md`.
