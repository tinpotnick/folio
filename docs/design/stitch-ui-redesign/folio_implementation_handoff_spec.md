# folio — UI & Implementation Handoff Spec

This specification summarizes the resolved UI architecture, interaction model, and screen inventory for **folio**, designed to be implemented alongside `DESIGN.md`, `tailwind.config.js`, `components/*.html`, and the screen prototypes in `screens/`.

---

## 1. Core Product Model

- **One Document, Multiple Renders:** A document is the presentation. Authors write prose, typed datasets (`@budget`), live charts (`#budget-chart`), Python compute blocks (`:::python`), and inline speaker notes (`:::note`) together in **Write** mode, or edit the underlying syntax in **Source** mode.
- **Pure Document Sheet:** The paper sheet (`max-w-[760px]` on desktop, full-bleed on mobile) contains only document content—no app hints, banners, or chrome inside the paper.
- **Inline Speaker Notes:** `Speaker note · hidden when presenting` blocks live inline inside the document in both **Write** mode and the **Slides / Presenter** editor view. They are hidden only on the projected/full-screen audience output.

---

## 2. Application Shell & Chrome

### Top Header (`min-h-[52px]`, sticky)
- **Left:** Section outline drawer toggle (`dock_to_right`), `# folio` brand mark, `File ▾` dropdown (`New document`, `Open file…`, `Save`, `Export → PDF report / Plain Markdown (.md)`), and `Undo` / `Redo`.
- **Center:** Active filename (`q3-launch-budget.md`) + save state pill (`Saved`).
- **Right:** `Present ▾` dropdown (`Present full screen`, `With presenter window`), 2-mode segmented switcher (`Write | Source`), `Ctrl K` Command Palette trigger, and Light/Dark theme toggle.

### Paper-Docked Context-Aware Sub-Bar (`max-w-[760px]`, sticky `top-[60px]`)
The sub-bar sits directly above the paper sheet and adapts to the active mode and cursor selection:

- **Write Mode — Prose (Default):** `+ Insert` (grouped popover for `Table`, `Chart`, `Python`, `Speaker note`), `Paragraph ▾`, `B` `I` `U` `🔗`, `Lists ▾`, and `Editorial ▾` document theme switcher on the right.
- **Write Mode — Table Context (clicking `@budget`):** Morphs to `@budget` badge, `+ Row`, `+ Column`, `Type: Number (£k) ▾`, `fx Formula`, and `Done`.
- **Write Mode — Chart Context (clicking `#budget-chart`):** Morphs to `#budget-chart` badge, `Chart: Bar ▾`, `Source: @budget ▾`, and `Done`.
- **Source Mode:** `+ Insert` (inserts `:::table`, `:::chart`, `:::note` Markdown syntax) and `Format` (tidies/wraps Markdown and aligns table pipes) on the left; `Editorial ▾` theme switcher on the right (updates `theme:` in YAML frontmatter).

### Bottom Application Status Bar (`min-h-[32px]`, `mt-auto`)
- **Left:** Quiet keyboard hints (`Type / to insert a block · Ctrl+K commands` in Write mode; `Ln 18, Col 1 · Ctrl+K commands` in Source mode).
- **Right:** Document metrics (`48 words · Markdown`, plus line count in Source mode).

---

## 3. Command & Insertion Flows

| Trigger | Scope | Presentation |
| --- | --- | --- |
| **`/` (Inline Slash Menu)** | Block insertion only (`/table`, `/chart`, `/python`, `/note`, `/h2`, `/hr`) | Compact popover (`w-72`) anchored directly under the cursor inside the paper; **no modal scrim**. |
| **`Ctrl+K` (Command Palette)** | Global actions: insert blocks, present (`F5` / `Shift+F5`), export (`Ctrl+E`), switch theme, open examples | Centered modal (`max-w-[560px]`) over a dimmed workspace scrim with live search and keyboard navigation. |
| **`+ Insert` (Sub-Bar)** | Same block-insertion items as `/` for mouse/touch users | Grouped dropdown anchored to the `+ Insert` button. |

---

## 4. Slides & Presenter Window

- **Slides / Presenter View (`FolioSlides.html`):** Triggered from `Present ▾`. Shows a `w-60` slide-deck outline rail on the left, the active slide in the main stage with its **inline speaker note** visible for rehearsal/editing, and a `Present` CTA that launches the clean audience output (hiding `:::note` blocks).

---

## 5. Open Document & Storage Providers

- **Two-Pane Open Dialog (`FolioExamples.html`):** Accessible via `File → Open file…` or `Ctrl+O`.
  - **Left Source Rail (`220px`):**
    - *Workspace:* `Recent`, `Examples` (filterable template cards), `Local file…`.
    - *Storage Providers:* `Google Drive`, `GitHub`, `Dropbox` with connected status dots or `Connect` prompts.
  - **Right Content Pane:** Renders the folder/file browser for the selected provider, OAuth connect prompt when disconnected, or the 2-column example cards when `Examples` is selected.
  - **Provider Contract:** Files remain plain `.md` in the user's chosen storage; providers should implement a minimal adapter (`list(path)`, `read(id)`, `write(id, markdown)`, `connect()`).

---

## 6. Design System & Export Notes for Mistral Vibe

- **Tokens:** All colors (light + dark), typography (`Gelasio` display/headline, `PT Sans` body/UI, `PT Mono` code/tabular figures), spacing (`4px` grid), and radii live in `DESIGN.md` and `tailwind.config.js`.
- **Framework Portability:** All screen files in `screens/` are framework-agnostic semantic HTML + Tailwind CSS. When porting to **folio**'s target framework, preserve the `tailwind.config.js` theme extensions, `tabular-nums` on all dataset/chart figures, and `min-h-screen` / `mt-auto` flex shell structure.

### Screen Inventory
1. `screens/folio-workspace/FolioWorkspace.html` — Desktop Write mode + interactive `@budget` & `#budget-chart`
2. `screens/folio-workspace-mobile/FolioWorkspaceMobile.html` — Mobile (`390px`) full-bleed paper layout
3. `screens/folio-slides/FolioSlides.html` — Slides & Presenter view with inline speaker notes
4. `screens/folio-command-palette/FolioCommandPalette.html` — `Ctrl+K` global Command Palette
5. `screens/folio-slash-menu/FolioSlashMenu.html` — Inline `/` block insertion popover
6. `screens/folio-source/FolioSource.html` — Raw typed Markdown Source mode
7. `screens/folio-examples/FolioExamples.html` — Two-pane Open Document, Storage Providers & Examples dialog
8. `screens/folio-workspace-dark/FolioWorkspaceDark.html` — Dark Mode workspace
