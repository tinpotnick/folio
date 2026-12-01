# Stitch UI redesign review

What shipped back from a Stitch design review of folio's UI, kept here
as the source of truth for the editorial redesign and for the parts
of it that are still future work.

- `folio_design_system.md` — the design language: color tokens
  (light + dark), typography (Gelasio / PT Sans / PT Mono), spacing,
  surface and motion rules.
- `folio_implementation_handoff_spec.md` — the resolved screen
  inventory and interaction model the prototypes demonstrate.
- `screens/*.html` — the eight clickable prototypes (workspace light
  and dark, source view, examples/open dialog, command palette, inline
  slash menu, slides view, mobile). These are the visual ground truth:
  where a shipped screen and a prototype disagree, check the
  "implemented / deferred" list below before deciding which wins.

## What is implemented

The redesign landed as a **restyle in place**, not a restructure:
the existing header, format bar, palette, status bar, and the
Open dialog keep their DOM and behavior, but read through the new
tokens. The structural half followed as its own pass
(docs/specs/toolbar.md): the header is document identity
(title + save pill, undo/redo, File, the view cluster), the format
and insert groups moved to a **paper-docked sub-bar** (with the
**Theme ▾** picker, applied immediately, undoable), and a
**bottom status bar** carries the Ctrl+K hint, the word count, and
the source caret's line and column. No new dependencies beyond the
three bundled fonts (ADR-0007/ADR-0017 check: they are Fontsource
packages, the house way to bundle fonts).

### Chrome tokens (index.html, `:root` + `html[data-mode="dark"]`)

| Stitch token            | Light value | folio chrome var | Dark value |
| ----------------------- | ----------- | ---------------- | ---------- |
| `background`/`surface`  | `#FAF9FC`   | `--bg`, `--surface` | `#121316` |
| `surface-container-low`  | `#F4F3F7`   | `--surface-2`   | `#1A1C1E` |
| `surface-container`     | `#EEEDF1`   | `--surface-3`   | `#1E2022` |
| `on-surface`            | `#1A1C1E`   | `--text`        | `#E3E2E6` |
| `on-surface-variant`    | `#43474E`   | `--text-muted`  | `#C4C6CF` |
| `outline-variant`       | `#C4C6CF`   | `--border-strong`, `--gutter` | `#43474E` |
| `surface-container-high`| `#E9E7EB`   | `--border`      | `#292A2D` |
| `primary`               | `#022448`   | `--active-bg`, `--accent-text` | `#ADC8F5` |
| `primary-container`     | `#D6E0F4`   | `--accent-bg`   | `#40495A` |
| `on-primary`            | `#FFFFFF`   | `--active-fg`   | `#133155` |
| `error-container`       | `#FFDAD6`   | `--rec-bg`      | (dark)     |
| `on-error-container`    | `#93000A`   | `--rec-fg`      | (dark)     |

The header is a single quiet 52px row that melts into the canvas
behind a hairline; the palette modal is a floating surface (1px
`outline-variant` border + soft ambient shadow). The save-conflict
dialog's hunk border now uses `--border` (it previously fell back to a
hardcoded gray through an undefined `--line` variable).

### Default document theme (src/render/theme.ts, `DEFAULT_THEME`)

The closed theme schema (ADR: docs/adr/, spec: docs/specs/themes.md)
is unchanged; only the VALUES of the default theme ("Folio") moved:

| Theme key        | New value                                   |
| ---------------- | ------------------------------------------- |
| `bodyFont`       | PT Sans (16px, 1.625 line height)           |
| `h1Font`/`headingFont` | Gelasio, weight 700, tracking -0.01em |
| `monoFont`       | PT Mono                                     |
| heading sizes    | 27pt / 18pt / 13.5pt                        |
| light colors     | ink `#1A1C1E`, accent `#022448`, paper `#FFFFFF`, hairline `#C4C6CF`, tint `#F4F3F7` |
| dark colors      | ink `#E3E2E6`, accent `#ADC8F5`, paper `#1E2022`, hairline `#43474E`, tint `#292A2D` |

Document headings render at INK color, not at the navy accent — that
is the prototypes' ground truth. The chart ramp (`PALETTES.editorial`)
keeps the Stitch hue family (navy, ochre, slate) plus a red and a teal
derived at the same tone, because every series color must clear the
3:1-on-paper legibility gate in tests/render/theme.test.ts.

`demo/welcome.md` now pins `theme: default` so first contact shows the
new look; the other demo examples keep their pins — they exist to
showcase the theme catalogue.

### Fonts (src/render/fonts.ts, ADR-0017)

Gelasio (variable, latin, normal + italic), PT Sans (static 400/700
normal + 400 italic), and PT Mono (single weight 400; bold
synthesizes) are bundled through Fontsource exactly like the
existing faces, so documents render fully offline and Vite emits
hashed assets.

## What is deferred

- **Storage providers / Open dialog rail** — deliberately untouched:
  a draft PR with its own design is landing soon and will own that
  surface.
- **Figure-context morphing** — the sub-bar switching to table/chart
  controls when a figure is clicked, replacing the per-figure
  inspector bars (decided: yes, in a follow-up pass; the inspector
  contract in docs/specs/figure-inspectors.md holds until then).
- **The inline slash menu** (`/` at the caret inserts blocks) and
  the **mobile full-bleed paper** layout — phase 2, with their own
  WebKitGTK cases (caret-sensitive).
- Syntax-highlight colors (`--syntax-*`) and the slide-playing black
  backdrop are intentionally outside the token remap.
