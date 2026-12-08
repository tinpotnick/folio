# Themes

## Status: accepted (2026-10-20, ADR-0002's named references made
real; revised 2026-10-21: ten distinct looks, bundled faces, per-mode
colors)

## Decision

The frontmatter's `theme:` line references a theme by name. A theme
is a whole LOOK, not a font swap: a PRESET of typed theme values
(`THEME_PRESETS` in src/render/theme.ts) covering

- **typefaces**: text, title (h1), headings (h2-h6), and code, all
  bundled (ADR-0017), so a theme looks the same on every machine;
- **scale and rhythm**: body size, line height, measure (column
  width), h1/h2/h3 sizes; the measure is the sheet's width in the
  paper's natural orientation and is only turned, never replaced,
  when `page.orientation` turns the page (document-settings.md);
- **heading treatment**: weight, tracking, h1 alignment
  (start/center), a rule above or below h2, and h3 as an uppercase
  or small-caps label;
- **text**: justified or ragged paragraphs, caption alignment and
  italics;
- **tables**: one of six table styles (below);
- **colors** for BOTH renditions: paper, ink, muted, heading,
  accent, rule, hairline, tint, plus a chart palette per mode. Dark
  mode re-dresses a document in its own theme's dark colors
  (docs/specs/dark-light-mode.md), so a dark Editorial page is
  still recognisably Editorial.

The document's own style keys override a theme KEY BY KEY (explicit
always wins). Unknown names fall back to the default look, because
a document may outlive a theme.

## Shipped themes

| Name | Label | Look |
|---|---|---|
| `default` | Folio | Gelasio headings over PT Sans, ink-navy accents on white paper, booktabs tables, the editorial chart ramp (docs/design/stitch-ui-redesign/) |
| `corporate-report` | Corporate report | Inter, navy headings with an underline rule, banded (filled) table header, corporate blues |
| `technical` | Technical | IBM Plex Sans, wide measure, uppercase h3 labels, full-grid tables, slate and teal |
| `editorial` | Editorial | Fraunces display over Literata text, warm off-white paper, rule above h2, minimal tables, italic captions, warm palette |
| `manuscript` | Manuscript | EB Garamond on cream, centered title, small-caps h3, narrow measure, sepia palette |
| `modern` | Modern | Space Grotesk headings, Inter text, striped tables, violet accent, vivid palette |
| `newsroom` | Newsroom | Heavy Libre Franklin heads, thick rule above h2, ledger tables, red accent |
| `elegant` | Elegant | Playfair Display over airy Inter, centered title, gold table rules, emerald and gold |
| `academic` | Academic | Justified Source Serif, compact heads, centered title, narrow measure, greyscale figures |
| `swiss` | Swiss | Bold Inter, oversized tight title, rules above h2, signal-red accent |
| `deck` | Deck | Slide paper in 16:9 that follows the mode: white in light, light ink on #14161c in dark; centered titles, uppercase h3 labels, ledger tables, `slide.scale` 1.7 |

`deck-clean` (the pre-merge light deck: white slides in BOTH
modes) stays in `THEME_PRESETS` as an unlisted legacy alias -
documents that pinned it keep their look, but the pickers offer
only the mode-following `deck`.

## Slide keys (`slide.*`, docs/specs/slides.md)

Applied on top of ANY theme while the slideshow is playing (never
written to documents):

| Key | Values | Meaning |
|---|---|---|
| `slide.scale` | number (default 1.6) | multiplies the theme's type ramp for slides |
| `slide.aspect` | `16/9` (default) or `4/3` | slide aspect; also the print page size while playing |
| `slide.background.light` / `.dark` | color | solid deck background per rendition |
| `slide.valign` | `start` (default) or `center` | vertical placement of slide bodies |
| `slide.title` | `corner` (default) or `centered` | title-slide treatment |
| `slide.image.placement` | `above` (default) or `background` | image with content: stacks, or fills behind with scrim |
| `slide.image.width` | CSS length | contained image width on content slides |
| `slide.scrim.light` / `.dark` | color+alpha | legibility scrim under background images |

## Figure keys (`figure.image.*`, docs/specs/images.md)

Document-wide layout for image figures, applied on top of ANY theme
in the document view (slides keep their own `slide.image.*`
placement, so these keys are inert while playing):

| Key | Values | Meaning |
|---|---|---|
| `figure.image.layout` | `block` (default), `float-left`, `float-right` | block figure, or float so text wraps around it |
| `figure.image.align` | `left`, `center` (default), `right` | block alignment (margins); caption text alignment when floated |
| `figure.image.width` | CSS length (default `100%`) | figure max-width; validated (junk falls back to `100%`) |

Nothing per-image is stored in the document (ADR-0013 non-goals
stand); these keys style every image figure consistently.

### The theme owns the figure's size and place

A theme also states, once, how big a figure is and where it goes.
That is what makes an academic page read as an academic page: every
plate the same half-measure width, sitting in the text with the
prose running down its side. The author never restates it per image.

| Field | Values | Meaning |
|---|---|---|
| `layout` | `block` (default), `float-left`, `float-right` | a block in the text, or wrapped in it - the prose flows down the figure's side |
| `align` | `left`, `center` (default), `right` | block placement in the measure; caption alignment when wrapped |
| `width` | CSS length or % (default `100%`) | the figure box's max-width - every figure of a kind is the same size |
| `gap` | CSS length | space above and below; the text's gutter when wrapped |

Images read these from `figureImage`, charts from `figureChart` (both
are typed theme values, not document keys); at most two themes share
a placement, and the shipped set spans squared-off full measure to a
half-measure float.

| Theme | image layout | image width | text wraps | chart width |
|---|---|---|---|---|
| Folio (default) | block, centred | 100% | no | 100% |
| Corporate report | block, centred | 92% | no | 92% |
| Technical | block, centred | 100% | no | 100% |
| Editorial | block, centred | 100% | no | 100% |
| Manuscript | block, left | 78% | no | 82% |
| Modern | block, centred | 88% | no | 90% |
| Newsroom | float right | 44% | yes | 48% |
| Elegant | block, centred | 72% | no | 76% |
| Academic | float right | 47% | yes | 52% |
| Swiss | block, left | 100% | no | 100% |
| Deck (and its legacy alias) | block, centred | 100% | no | 100% |

Careful with `gap`: it reaches the figure as `margin-top` and
`margin-bottom` (never the margin shorthand, which would wipe out the
alignment), or as the wrapped figure's gutter.

### The dress: the theme's own voice

The keys above move the figure; the **dress** is the theme's own, and
a style key never changes it:

| Field | Values | Meaning |
|---|---|---|
| `figureImage.radius` | CSS length (`0` squares it) | the picture's corners |
| `figureImage.frame` | `none`, `hairline`, `rule`, `matte` | the edge: nothing, the theme's hairline, its strong table rule, or a padded paper matte |
| `figureImage.lift` | `none`, `soft`, `strong` | a shadow off the paper, tuned per rendition |

Charts carry no dress: a chart is drawn on the page, not placed on
it.

| Theme | radius | frame | lift |
|---|---|---|---|
| Folio (default) | 3px | hairline | none |
| Corporate report | 4px | none | soft |
| Technical | 0 | rule | none |
| Editorial | 2px | matte | none |
| Manuscript | 0 | none | none |
| Modern | 12px | none | soft |
| Newsroom | 0 | rule | none |
| Elegant | 8px | hairline | soft |
| Academic | 0 | hairline | none |
| Swiss | 0 | none | none |
| Deck | 3px | hairline | none |
| Deck, legacy alias (`deck-clean`) | 2px | none | none |

Deck keeps folio's own dress: a slide is already a framed, lit
surface, so the picture does not add a second one.

## Table styles (`table.style`)

| Style | Rendering |
|---|---|
| `booktabs` | heavy top and bottom rules, a light rule under the header, and a quiet tonal band behind the header cells (the theme's own tint; ink text, never accent text - the banded-header lesson from PR #138) |
| `plain` | full grid with a tinted header row |
| `striped` | header underline, alternating tinted rows |
| `minimal` | small uppercase muted header, hairlines between rows |
| `banded` | header filled with the accent color, hairline rows, accent bottom rule; in dark mode the band is the accent sunk into the paper, with heading ink. Hover and rename deepen the band rather than replacing it |
| `ledger` | thick top rule, uppercase header, a hairline under every row |

## Chart palettes (`chart.palette`)

`muted`, `corporate`, `ink`, `warm`, `sepia`, `vivid`, `news`,
`jewel`, `mono`, `swiss`. Each is hand-tuned for both papers: the
dark set uses the same hues, lighter and slightly less saturated,
never neon. There is no algorithmic "brightening".

## Switching

The document settings dialog opens on a **theme picker**: one card
per theme, previewing the theme's paper, title face and palette in
the current mode, with a one-line description. The palette command
**Change theme** opens the dialog with the picker focused, and the
**Theme ▾** menu in the paper-docked sub-bar
(docs/specs/toolbar.md) lists the same themes where the document
is: each item shows the theme's two papers - light then dark -
as a chip beside its name, the tick rides the label's row, and a
pick applies the look immediately, so the change is visible
at first glance. Every way in writes the `theme:` frontmatter line
through the same parse/serialize pipeline as editing the YAML by
hand, as one undoable step; Folio (`default`) REMOVES the line.

Below the picker, the **Overrides** section shows the individual
style keys. Each "Theme default (...)" entry and size placeholder
names what the SELECTED theme gives. The section says how many keys
override the theme, and **Reset to theme** clears them all. An
override masks the theme, and a picker that silently changes
nothing was the original complaint.

## Acceptance

- Unit (`tests/render/theme.test.ts`): eleven themes (plus the
  unlisted `deck-clean` legacy alias); themes name only
  bundled faces; ANY two themes differ on at least three visible
  axes (fonts, weight, table style, palette, paper, accent,
  alignment, rules, measure); every theme in BOTH modes clears
  contrast checks (ink and heading at least 7:1, muted and accent
  at least 4.5:1, every chart series at least 3:1 on its paper);
  style keys override key by key; unknown names fall back.
- e2e (`tests/e2e/settings.spec.ts`, "themes" describe): ten
  cards, with the document's theme checked; a card previews its
  face; picking Editorial on a bare document renders Literata 18px,
  updates the defaults, and writes `theme: editorial`; Folio
  removes the line while style keys survive; the override count and
  Reset to theme; the palette's Change theme focuses the picker.
- e2e (`tests/e2e/inspector.spec.ts`, "header legibility"): in
  every table style and both modes, a hovered or renamed header
  keeps at least 4.5:1 text contrast. This is the regression for
  banded headers going blank on click.
- First-contact eval: `evals/themes-first-contact.md`.
