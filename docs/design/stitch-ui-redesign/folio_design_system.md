---
name: "folio Editorial Workspace"
description: "A calm, paper-first document workspace pairing quiet chrome with crisp editorial typography and live computational blocks."
---

## Overview

**folio Editorial Workspace** is designed for writers, analysts, and technical authors who want their numbers and prose to live together in one calm, readable page. The interface gets out of the way: the chrome uses whitespace and subtle tonal separation rather than heavy borders, keeping all visual focus on the document sheet itself.

The aesthetic blends **Editorial Minimalism** with **Modern Utility**: generous paper margins, warm-neutral surfaces, crisp ink-navy accents, and a restrained, single-row header that surfaces document identity and save status without clutter.

## Colors

The palette pairs a deep **Ink Navy** primary with cool-neutral paper surfaces and an understated **Amber Ochre** tertiary accent reserved for live formula badges and active indicators.

- **Primary:** Deep Ink Navy for primary actions, active view indicators, and interactive focus rings.
- **Secondary:** Muted Slate for secondary controls, toolbar icons, and metadata.
- **Tertiary:** Warm Ochre for live dataset/formula indicators and subtle highlights.
- **Surface Hierarchy:** Light mode steps from `#FAF9FC` canvas ground to `#FFFFFF` document paper (`surface-container-lowest`) and `#F4F3F7` / `#EEEDF1` for quiet popover/menu surfaces.

```yaml
colors:
  light:
    primary: "#022448"
    on-primary: "#FFFFFF"
    primary-container: "#1E3A5F"
    on-primary-container: "#FFFFFF"
    secondary: "#555F70"
    on-secondary: "#FFFFFF"
    secondary-container: "#D6E0F4"
    on-secondary-container: "#1E293B"
    tertiary: "#7B5823"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FFEEDC"
    on-tertiary-container: "#452B00"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF9FC"
    on-background: "#1A1C1E"
    surface: "#FAF9FC"
    surface-dim: "#DAD9DD"
    surface-bright: "#FAF9FC"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F4F3F7"
    surface-container: "#EEEDF1"
    surface-container-high: "#E9E7EB"
    surface-container-highest: "#E3E2E6"
    on-surface: "#1A1C1E"
    surface-variant: "#E0E2EB"
    on-surface-variant: "#43474E"
    outline: "#74777F"
    outline-variant: "#C4C6CF"
    inverse-surface: "#2F3033"
    inverse-on-surface: "#F1F0F4"
    inverse-primary: "#ADC8F5"
  dark:
    primary: "#ADC8F5"
    on-primary: "#133155"
    primary-container: "#1E3A5F"
    on-primary-container: "#D5E3FF"
    secondary: "#BDC7DA"
    on-secondary: "#273140"
    secondary-container: "#40495A"
    on-secondary-container: "#D9E3F7"
    tertiary: "#EDBF7F"
    on-tertiary: "#452B00"
    tertiary-container: "#503300"
    on-tertiary-container: "#FFDDB2"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#121316"
    on-background: "#E3E2E6"
    surface: "#121316"
    surface-dim: "#121316"
    surface-bright: "#38393C"
    surface-container-lowest: "#0D0E11"
    surface-container-low: "#1A1C1E"
    surface-container: "#1E2022"
    surface-container-high: "#292A2D"
    surface-container-highest: "#343538"
    on-surface: "#E3E2E6"
    surface-variant: "#43474E"
    on-surface-variant: "#C4C6CF"
    outline: "#8E9199"
    outline-variant: "#43474E"
    inverse-surface: "#E3E2E6"
    inverse-on-surface: "#2F3033"
    inverse-primary: "#455F87"
```

## Typography

**Gelasio** brings literary clarity to document headings and report titles, while **PT Sans** keeps UI chrome, toolbar actions, and body copy crisp and highly legible at every size. **PT Mono** handles formulas, Markdown syntax, keyboard shortcuts, and tabular dataset figures (`tabular-nums`).

```yaml
typography:
  display-lg:
    fontFamily: "Gelasio"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Gelasio"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Gelasio"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "PT Sans"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "PT Sans"
    fontSize: 15px
    fontWeight: 700
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "PT Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "PT Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  label-lg:
    fontFamily: "PT Sans"
    fontSize: 13px
    fontWeight: 700
    lineHeight: 18px
    letterSpacing: 0px
  label-sm:
    fontFamily: "PT Sans"
    fontSize: 11px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.25px
  mono-sm:
    fontFamily: "PT Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop uses a **Centered Paper Canvas** (`max-w-[760px]` document sheet inside a `1280px` viewport) with a slim `52px` single-row top bar and an optional collapsible section outline on the left. Mobile (`390px`) switches to **full-bleed paper** (`surface-container-lowest`) with `20px` horizontal padding so prose never feels doubly framed. Spacing follows a strict `4px` base grid.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 20px
```

## Elevation & Depth

Hierarchy relies on **tonal layering** and **hairline ghost dividers** (`outline-variant` at low visual weight) rather than heavy drop shadows or boxed toolbar pills. Only floating menus (such as the grouped `+ Insert` popover or command palette) use a soft ambient shadow (`0 8px 24px rgba(26, 28, 30, 0.08)`) paired with a `1px` `outline-variant` border to separate them cleanly from the paper beneath.

## Shapes

Controls use crisp, restrained corners (`6px`–`8px`) that echo printed stationery, while the document sheet itself uses a subtle `12px` radius on desktop and `0px` (full-bleed) on mobile.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel immediate and quiet. Hover states, active toggles, and menu reveals settle quickly without bounce or layout shift.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Plain-spoken, calm, and direct—never promotional or jargon-heavy.
- **Capitalisation:** Sentence case for all menu items, buttons, and section headings (`New document`, `Insert block`, `Export PDF`).
- **Action labels:** Verb-first where an action changes state (`Insert table`, `Present slides`), concise nouns only for view modes (`Read`, `Present`, `Source`).
- **Numbers & units:** Always `tabular-nums` inside datasets, totals, and chart legends.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Dropdown Menu** → `@components/dropdown-menu.html` — `dropdown-menu-standard`, `dropdown-menu-with-icon`, `dropdown-menu-with-submenu`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
