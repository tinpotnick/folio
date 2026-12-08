# Themes

- A theme changes the whole look at once: fonts, heading style,
  table style, colors, and chart palette, in light AND dark mode.
  The **Theme** menu in the toolbar above the paper lists them all,
  search "theme" in the palette (**Change theme**), or open the
  document settings (sliders icon) and pick a card: Folio,
  Corporate report, Technical, Editorial, Manuscript, Modern,
  Newsroom, Elegant, Academic, Swiss. Each settings card previews
  its paper, title face, and colors.
- Picking one writes the `theme:` line at the top of the source.
- Individual settings below the cards still override the theme,
  key by key. Overridden fields are marked, the dialog counts
  them, and **Reset to theme** clears them all.
- Style keys in the source's `style:` header dress the document
  further: `figure.image.layout: float-left` (or `float-right`)
  makes image figures float so text wraps around them, with
  `figure.image.width` (e.g. `40%`) sizing them and
  `figure.image.align` placing block images. These apply to every
  image in the document at once - they move the picture, and the
  dress around it stays the theme's.
- A theme sizes and places the figures too, and dresses the
  pictures: how wide they are, whether the text wraps around them
  (Academic and Newsroom float them half measure; the rest set them
  across the measure), the corners, the edge (an unframed one, a
  hairline, the strong table rule, or a padded paper matte), a
  shadow or none, and the space above and below. Charts follow the
  same placement. That is why the same photo reads as Swiss or as
  Editorial without touching the document.
