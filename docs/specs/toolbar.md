# Toolbar: the header, the paper-docked sub-bar, and the status bar

## Status: accepted (2026-10-21, restructured 2026-11-30)

## Decision

The toolbar had grown to ~30 buttons in one row. Wider than a laptop
window, it scrolled sideways inside itself, so its right end (search,
settings, dark mode, help) was off-screen with nothing to say so. It
became one row that always fits. The editorial redesign
(docs/design/stitch-ui-redesign/) then split the chrome by job: **the
header names the document; the sub-bar works on it; the status bar
reports on it.** Same layout on web and desktop.

## Layout

### The header (one 52px row, sticky)

- Sidebar toggle; the **folio** wordmark (web only - the desktop
  window's title bar names the app and the document).
- **File**: New (both hosts), Open and Save (desktop only), and the
  **Export ▾** menu (PDF; docs/specs/print.md).
- **History**: undo, redo.
- Document identity (center, hidden under 900px): the document's
  title (its first H1, like the window title) and the **save pill** -
  "Saved" quiet, "Edited" in the ochre the design system reserves
  for live indicators. It follows the same dirty/clean transitions
  as the unsaved-changes check (docs/specs/unsaved-changes.md):
  loads and saves make it quiet, edits make it live, undo returns it.
- **⋯ More tools** (only when needed), the **Present ▾** dropdown,
  the Write | Source view switch, search (Ctrl+K), document
  settings, dark mode, help. Present is its own labelled dropdown
  (a play glyph, the word, a chevron), left of the view switch:
  it starts a show or the presenter view while the switch says
  which surface edits land in.

### The sub-bar (paper-docked, sticky above the paper)

- **+ Insert ▾** first, as the bar's one filled (primary) button:
  every insert, grouped (Tables and charts, Media, Technical,
  Music), with an icon and a name each - table, dataset, chart,
  Vega-Lite chart; image, audio clip, record audio; equation, code
  block, Mermaid, Graphviz, SVG drawing, 3D model; Strudel, sheet
  music.
- **Block**: the text style menu ("Paragraph ▾": Paragraph,
  Heading 1-3, each shown at its size).
- **Format**: B I S U, link.
- **Lists**: the bulleted / numbered list buttons - one click
  each, not a dropdown (faster than the prototype's menu).
- **Theme ▾** (right): names the document's current theme; its menu
  lists every shipped theme with its one-line description, the
  current one ticked. Picking one writes the `theme:` frontmatter
  line through the same parse/serialize pipeline as the settings
  dialog - Folio removes the line (docs/specs/themes.md) - as one
  undoable step. One way to change a look: the picker, the settings
  dialog, and the palette all write the same line.
- **The figure context** (right of the groups, when a table or
  chart is clicked): the figure's inspector bar drops as a panel
  below the card - the same controls the floating bars had
  (docs/specs/figure-inspectors.md, docs/design/
  sub-bar-figure-context.md). The prose groups hide while it is
  up; the card's height is pinned so the page never shifts. It
  leaves on any click outside the figure, or Esc inside it.
- The bar is a floating card, as wide as the sheet (max 760px),
  rounded, 1px border, soft ambient shadow - the design system's
  surface-container-lowest, whiter than the canvas. It wraps rather
  than clips on narrow screens - the Insert menu must hang below -
  and stays docked under the header.

### The status bar (32px, fixed at the viewport's foot)

- Left: keyboard hints ("Ctrl+K commands"; the "/" insert hint
  arrives with the inline slash menu).
- Right: the document's word count ("N words · Markdown" - tokens
  with at least one letter or digit; frontmatter is not prose) and,
  in the source view, the caret's "Ln N, Col N". Both follow every
  change, including undo and programmatic ones (theme picks,
  settings).
- Hidden while presenting (the deck owns the screen).

## Contract

- **Same buttons, new places.** The toolbar buttons kept their ids
  and handlers (`#btn-table`, `button[data-block="h2"]`, ...); menus
  hold the real buttons. Inserts that existed only in the palette
  are menu items that run the palette entry's own action
  (`data-insert` = the entry's title): one implementation, two ways
  in.
- **Menus** open under their trigger and close on a pick, a click
  elsewhere, Esc, or a window resize. Triggers and items act on
  mousedown and cancel it, so the document keeps its caret and the
  pick acts there. Menus are `position: fixed`, placed below the
  trigger and clamped to the window (the toolbar clips sideways
  overflow, which would otherwise cut them).
- **Text style menu**: its trigger names the style at the caret
  ("Heading 2"; "Paragraph" when there is none) by mirroring the
  items' `active` state. The current item is ticked, as in any menu.
- **More tools**: header groups carry a `data-overflow` rank (1
  leaves first): view switch, history, file. The format groups no
  longer leave - they live in the sub-bar, so the header fits at
  800px and above and only a phone needs More tools (the view
  switch). On every header resize, all groups go home, then leave
  in rank order until the row fits; then any group that fits again
  comes back, most important first. Groups keep their bar order in
  the menu, each as a labelled row (from `data-label`). The
  Recording · Stop button re-fits the row when it appears or goes.
- **One height**: every control in the header is 36px - a group's
  28px buttons in its padded, bordered box, and standalone buttons
  sized to match; every control in the sub-bar is 28px (the save
  pill is a label, deliberately quieter). Every shape is a rounded
  rectangle (8px; no capsules), every control an icon (help is a
  stroked question mark).
- **Phone width** (≤ 560px): no wordmark, the style menu shows a
  short name (P, H1, H2, H3), Insert shows only its icon, Recording
  · Stop shortens to Stop, and the search button drops its Ctrl K
  hint (≤ 760px).
- **Recording**: Record audio lives in the Insert menu, so while it
  records the bar shows a pulsing **Recording · Stop** button that
  stops it.
- **Focus**: pressing a header button never takes focus from the
  document (mousedown is cancelled), so typing after a click on dark
  mode still goes into the page. Tab still reaches every button.
- **After an insert** the caret is not lost: a new equation opens its
  editor with the placeholder selected (typing replaces it); a new
  chart leaves the caret at the start of the block after it.
- **Dark mode button** shows the mode it switches to: a moon in light
  mode, a sun in dark.
- **Window title**: "<first H1, or Untitled> — folio", in the tab and
  (desktop) the window's title bar (`core:window:allow-set-title`).
- **Keys** (desktop): Ctrl+N new, Ctrl+O open, Ctrl+S save. A
  browser keeps Ctrl+N/O/S for itself; there, New is in the toolbar
  and the palette.

## Acceptance

- e2e: `tests/e2e/toolbar.spec.ts` (the chrome fits at
  1280/1000/800/390 with nothing past the edge and nothing lost;
  More tools holds the phone's view switch and gives it back; the
  style menu names the caret's style and sets it; Insert places a
  palette-only insert; recording shows Stop; header clicks keep
  the caret; the window title follows the H1).
- e2e: `tests/e2e/chrome.spec.ts` (the header names the document
  and its save state; the sub-bar holds the format groups, stays
  docked over the paper, and its theme picker writes the `theme:`
  line - Folio removes it; the status bar counts words and names
  the source caret's line and column).
- WebKitGTK: `tests/webkitgtk/toolbar-menus.js`.
- First-contact eval: `evals/toolbar-first-contact.md`,
  `evals/chrome-first-contact.md`.
