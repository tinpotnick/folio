# The sub-bar's figure context

Status: implemented (phases 1-3: every figure bar in the component
morphs into the panel; the in-flow bars remain as the bare-host
fallback - see "Phasing" below)

## Problem

The chrome has two control surfaces for figures. Every figure that
can be edited from the document view does it through a **per-figure
inspector bar** that appears in flow above it - the table's formula
bar (docs/specs/table-inspector.md), the chart bar, the math and
diagram source fields (docs/specs/figure-inspectors.md). The
editorial redesign made the paper-docked sub-bar the one place
formatting controls live (docs/specs/toolbar.md), and the Stitch
prototype drew figure controls THERE, not over the figure: the
sub-bar has a prose mode, a table mode, a chart mode.

Two surfaces means two visual languages, two reveal geometries, and
the in-flow bars' scroll compensation to keep the clicked figure
still. One surface - the sub-bar - needs neither: the bar is
already on screen and already sticky, so morphing its content moves
nothing.

## Decision

**The sub-bar morphs.** A click inside a figure swaps the sub-bar's
prose groups for that figure's controls; a click anywhere outside
the figure swaps them back. One exception, added with phase 3: a
CODE block's context keeps the prose groups up - clicking into code
to type is everyday editing, and taking the toolbar away from
ordinary typing would make the morph feel like a punishment (the
`folio-context` event tells the host which shape the context has;
the demo host is the one that decides). The per-figure inspector bars are
REPLACED, not kept alongside - a full morph was chosen in the
redesign review; two ways to reach the same controls is the thing
this removes.

While a figure is active the sub-bar leads with a **context chip**
naming the figure (`@budget`, `#budget-chart` - the mono chip the
Stitch screens use), so the bar says what it is working on.

## The one contract, carried over

The dismissal contract (AGENTS.md Working rules, spelled out in
docs/specs/figure-inspectors.md) keeps its wording with the surface
renamed:

- **Reveal** on a click inside the figure.
- **Hide** on any click outside it - the rest of the page, the desk
  around the page, and the host's own UI. The document-level
  listener that catches presses that never reach the shadow tree
  stays.
- **Esc** dismisses early.
- **No close button.** The Stitch screens' **Done** button is
  rejected: the spec already removed an inconsistent second
  dismissal path once, and the morph makes "leave the figure" the
  same gesture it always was.

One addition the morph needs: **the bar itself is outside the
figure**, so a click on the morphed bar must not count as a
click outside. The bar is part of the active figure's hit area
while the mode is on. (The in-flow bars did not face this because
they sat inside the figure's wrapper.)

## Mode inventory

Each current inspector bar becomes a sub-bar mode. The controls are
the SAME controls - ids, handlers, model writes - moving house, not
being redesigned:

| Mode               | Chip  | Controls (from the current bar)                                                                                                                        |
| ------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prose (default)    | -     | Insert, Paragraph ▾, B I S U link, Lists, Theme                                                                                                        |
| Dataset table      | `@id` | the formula bar's cell reference + formula/value field; column type; + Row / + Column (applyTableAction's caret commit unchanged); hidden-columns link |
| Chart              | `#id` | Data (datasets only), the Type icon segment, Columns, Filter, Sort by + Order, Caption                                                                 |
| Kanban             | `#id` | the kanban board's own bar (a chart type with its own inspector, not the chart bar): the swimlane columns, the query, the move rule                    |
| Image              | `#id` | alt text, caption, replace file, crop                                                                                                                  |
| Audio              | `#id` | alt text, caption, replace file (the audio bar mirrors the image bar)                                                                                  |
| Code block / drawn | -     | language picker, per-language controls (Strudel's player), the jscad / Strudel / SVG bindings' views                                                   |
| Equation           | `#id` | the LaTeX source                                                                                                                                       |
| Mermaid / Graphviz | `#id` | the source, and the diagram's own editor's entry point (the structure editor, docs/specs/diagram-editors.md); both engines ride the one diagram bar    |
| SVG drawing        | `#id` | the drawing editor's entry point + viewBox tools                                                                                                       |
| Deck (flashcards)  | `#id` | the deck bar's title and study controls                                                                                                                |
| Motion             | `#id` | source, display and print rendition, caption                                                                                                           |

Every figure bar in the component is on this list (`figureBar()`
callers): table, chart, kanban, image, audio, code, math, diagram,
flashcards, motion. Inspectors that are NOT figure bars - the
right-click table context menu, the flashcard study view, the
dataset browser - are untouched by this change.

### The source-editing modes

The panel IS the drawer. An EQUATION's source bar is a one-line bar
in flow only because the flow bar was narrow; the morph's panel is
an overlay, so its textarea moves into it directly - no
chip/summary/Edit-source hop, no second drawer surface. The
semantics are unchanged: Enter applies (the figure redraws in
place), Esc inside the textarea ends the context.

A DIAGRAM's source is not in the panel at all: it is a pane on the
page, under the picture, like every other code block's body (spec:
docs/specs/diagram-editors.md - the toolbar holds controls, the
document holds code). Its bar carries the structure editor's
controls, which ride the morph; the bar carries the figure's
`diagram-editing` state as its own class so the panel can key on it.

## Geometry and state

- The context is a PANEL that drops below the sub-bar card, over
  the paper - not a row inside it: the sub-bar is in FLOW, so
  growing it would shift the whole page under the click (the jump
  the in-flow bars' scroll compensation used to hide). The card's
  own height is pinned (min-height), so prose and context states
  are the same height: revealing moves nothing, and real
  right-clicks on a cell land where they always did.
- Only one figure is active at a time; a click into a second figure
  swaps the mode to that figure. There is no "no figure" middle
  state.
- Caret rules are unchanged: a click inside a figure puts no caret
  in text; the prose tools' active reflections stay off while the
  mode is on, exactly as they are off today for a figure click
  (reflectToolbarState's onFigure case).
- While presenting, the sub-bar is hidden (html.playing) and with it
  every mode - unchanged.

## Palette, help, evals

- No new palette entries: the morph is a surface move. The existing
  commands each inspector had stay as they are.
- help/toolbar.md gains the mode behaviour; the inspector help
  topics point at the sub-bar instead of "the bar above the figure".
- First-contact eval per AGENTS.md: a new user clicks a chart and
  changes its type using only visible affordances - now the affordance
  is the sub-bar itself (evals/figure-inspectors-first-contact.md
  moves with the code).

## Verification

- The full inspector e2e surface (figures.spec, table-* specs,
  settings, backlog-polish "chart caption lights no block button")
  moves its assertions to the sub-bar; the dismissal cases (click on
  the desk, host UI, Esc order) must pass unchanged.
- **Engine matrix**: the bar's hit-area rule (a bar click is not an
  outside click) and the Esc nesting are pointer/keyboard behaviour
  - verified in BOTH Chromium e2e and a native WebKitGTK case,
    because the two disagree exactly there (`document.caretRangeFromPoint`
    does not pierce the shadow root; `ShadowRoot.getSelection` does not
    exist).
- Golden round-trips untouched: the morph writes nothing new to the
  document model.

## Phasing (one PR, ordered commits)

1. **The morph itself**: the sub-bar's mode machinery + the table and
   chart modes (the two Stitch modes, the biggest usability win),
   old bars removed for those two, specs updated in the same commit.
2. **Source modes**: equation, Mermaid, Graphviz, SVG drawer; their
   bars removed.
3. **The rest**: kanban, image, audio, code header, deck, motion.

Phases 1-3 are done. The original phase-3 step "delete the in-flow
bar code entirely" was DELIBERATELY NOT taken: the component is a
framework-agnostic web component (ADR-0006) and `inspectorSlot` is
null by default, so the in-flow bar IS the bare host's interface -
a host that provides no slot keeps working exactly as before. The
in-flow renderer and its scroll compensation stay as that fallback
(and the observer's morph branch simply never fires without a
slot). Two rules complete the morph's lifecycle:

- A figure about to be replaced (in-place re-render, binding
  update, language change) unslots first if it owns the bar - the
  fresh figure's own bar takes over, revealed when it was open.
- A FULL render replaces every figure, so it ends the morphed
  context outright: the slot empties and no bar stays in the panel
  pointing at a dead figure.
