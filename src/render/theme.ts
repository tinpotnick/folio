/**
 * Closed, typed theme schema (ADR-0002). Documents reference themes;
 * they never carry style. This module maps frontmatter style keys to
 * a typed Theme and emits the component's CSS.
 *
 * A theme is a whole LOOK, not a font swap (spec: docs/specs/
 * themes.md): typefaces, scale, heading treatment, table style,
 * chart palette, and colors - for BOTH renditions. Dark mode is a
 * rendition of the same theme (like print), so every theme carries
 * its own dark colors and dark palette: a dark editorial page is
 * still recognisably editorial.
 */
import { CITATION_STYLES, type CitationStyle } from "../engine/citations.js";
import type { Doc } from "../engine/doc.js";
import { fontStack } from "./fonts.js";

/** The rendition: the host's ambient mode (`<folio-doc mode>`). */
export type Mode = "light" | "dark";

export const TABLE_STYLES = [
  "booktabs",
  "plain",
  "striped",
  "minimal",
  "banded",
  "ledger",
] as const;
export type TableStyle = (typeof TABLE_STYLES)[number];

/** One rendition's document colors. */
export interface ThemeColors {
  paper: string;
  ink: string;
  /** Captions, units, formula cells, axis ticks. */
  muted: string;
  heading: string;
  /** Links, heading accents, the banded table header. */
  accent: string;
  /** Table rules (booktabs top/bottom), heading rules. */
  rule: string;
  /** Light separators: grid lines, row rules, chart grid. */
  hairline: string;
  /** Header bands, stripes, code backgrounds. */
  tint: string;
}

export interface Theme {
  bodyFont: string;
  bodySize: string;
  lineHeight: number;
  /** The text column's width. */
  measure: string;
  h1Font: string;
  /** h2-h6 (h1 has its own key). */
  headingFont: string;
  monoFont: string;
  h1Size: string;
  h2Size: string;
  h3Size: string;
  headingWeight: number;
  headingTracking: string;
  /** h3 as a small-caps / uppercase label, or plain. */
  h3Case: "none" | "uppercase" | "small-caps";
  h1Align: "start" | "center";
  /** A rule over (or under) every h2. */
  h2Rule: "none" | "above" | "below";
  justify: boolean;
  captionAlign: "start" | "center";
  captionItalic: boolean;
  tableStyle: TableStyle;
  /** Rows a windowed table figure shows in flow (table.rows.show). */
  tableRowsShow: number;
  palette: Record<Mode, string[]>;
  colors: Record<Mode, ThemeColors>;
  pageBreakH1: boolean;
  pageBreakH2: boolean;
  /** How citations read (docs/specs/citations.md). */
  citationStyle: CitationStyle;
  /** Paper size for print/PDF (`page.size` style key, default a4). */
  pageSize: PageSize;
  /** Slide look, applied on top of any theme while playing (slides.md). */
  slide: SlideTheme;
  /** Flashcard deck look (docs/specs/flashcards.md). */
  flashcard: FlashcardTheme;
  /** Image figure layout, document-wide - theme-owned per ADR-0002;
   *  never a per-image document key (docs/specs/images.md). */
  figureImage: FigureImageTheme;
  /** Where a chart sits on the page and how wide it is - theme-owned,
   *  like the image figure's own placement (docs/specs/themes.md). */
  figureChart: FigurePlacement;
}

/** Where a figure sits on the page and how big it is: a block in the
 * text (and where it is aligned), or wrapped in the text, so the prose
 * runs down the figure's side. A theme sets this once for every figure
 * of a kind, so a document's pictures and charts move and resize as
 * one with the theme (ADR-0002, ADR-0013). The image figure reads the
 * same four fields from the `figure.image.*` style keys. */
export interface FigurePlacement {
  /** block (default), or float so text wraps around the figure. */
  layout: "block" | "float-left" | "float-right";
  /** Horizontal placement of the figure box and its caption text. */
  align: "left" | "center" | "right";
  /** Figure box max width (CSS length or % of the measure). */
  width: string;
  /** Space above and below the figure - and the gutter the text keeps
   * when it wraps around it. */
  gap: string;
}

/** How a theme dresses an image figure (spec: docs/specs/images.md,
 * "The theme dresses it"). The placement is also document-wide style
 * keys (`figure.image.*`); the dress is the theme's own voice, so
 * every image in a document matches its furniture without a single
 * style literal in the text (ADR-0002, ADR-0013). */
export interface FigureImageTheme extends FigurePlacement {
  /** The picture's corner radius (a CSS length; `0` squares it). */
  radius: string;
  /** The edge around the picture: none, a hairline rule, the strong
   * table rule, or a paper matte (a print's white edge, padded). */
  frame: "none" | "hairline" | "rule" | "matte";
  /** How far the picture sits off the paper. */
  lift: "none" | "soft" | "strong";
}

/** The flashcard.* keys: closed, typed, theme-side only (ADR-0002) -
 *  docs/specs/flashcards.md. Feedback colors are per rendition; the
 *  radius and all layout live here too, so the deck restyles with any
 *  theme and dark mode without a single style literal in a document. */
export interface FlashcardTheme {
  /** Tile/card corner radius. */
  radius: string;
  /** Matched / correct feedback. */
  ok: Record<Mode, string>;
  okBg: Record<Mode, string>;
  okBorder: Record<Mode, string>;
  /** Wrong-attempt feedback. */
  bad: Record<Mode, string>;
  badBg: Record<Mode, string>;
  badBorder: Record<Mode, string>;
}

/** Typed `page.size` values (docs/specs/slides.md). */
export const PAGE_SIZES = ["a4", "a5", "letter", "16:9", "4:3"] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** The slide.* keys: closed, typed, theme-side only (ADR-0002). */
export interface SlideTheme {
  /** Multiplies the theme's type ramp while slide rendering is on. */
  scale: number;
  /** Slide page aspect; also the print page size while playing. */
  aspect: "16/9" | "4/3";
  /** Solid deck background per mode (overrides the paper color). */
  background: Record<Mode, string>;
  /** Vertical placement of the slide body. */
  valign: "start" | "center";
  /** Title-slide treatment for a pure title slide. */
  title: "corner" | "centered";
  /** Image placement on content slides; alone-on-a-slide is always full-bleed. */
  imagePlacement: "above" | "background";
  /** Contained image width on content slides. */
  imageWidth: string;
  /** Scrim under overlaid content when an image is the background. */
  scrim: Record<Mode, string>;
}

/**
 * Chart palettes, each hand-tuned for BOTH papers: the dark set is
 * lighter and a little less saturated - the same hues, readable on
 * a dark page without turning neon.
 */
export const PALETTES: Record<string, Record<Mode, string[]>> = {
  muted: {
    light: ["#2f4a86", "#1f7d70", "#9c6210", "#b04228", "#644a86", "#4a6647"],
    dark: ["#a8bdf2", "#7adccc", "#f4cca0", "#f0aa96", "#ccb8e8", "#b0d0aa"],
  },
  corporate: {
    light: ["#1f3a5f", "#3f72a6", "#5a8cbc", "#a8875b", "#5b6b7a"],
    dark: ["#7fa6d6", "#a9c6e6", "#5a8fc4", "#d1b384", "#9aa8b6"],
  },
  ink: {
    light: ["#334155", "#0f766e", "#b45309", "#6d28d9", "#64748b"],
    dark: ["#93a8c4", "#5eb8ad", "#d9a35b", "#a78bda", "#cbd5e1"],
  },
  warm: {
    light: ["#9c3520", "#9c5c10", "#47704f", "#703854", "#2d5278"],
    dark: ["#f4a08e", "#f4c87e", "#a8dcbe", "#dfa8cc", "#a8cdf0"],
  },
  sepia: {
    light: ["#7a4a2a", "#a8763e", "#5d6b4a", "#8c3b3b", "#4a5a6e"],
    dark: ["#c99a74", "#d8b07a", "#a4b38a", "#cf8a7f", "#97a9bf"],
  },
  vivid: {
    light: ["#5b3fd1", "#0e8ca8", "#c2387a", "#b5700f", "#2f9e5e"],
    dark: ["#a594f9", "#5cc6dc", "#e57aa9", "#eab057", "#6cc792"],
  },
  news: {
    light: ["#c8102e", "#2b2b2b", "#2a6ebb", "#a67a00", "#8a8a8a"],
    dark: ["#ec6a6a", "#d4d4d4", "#6ea8e6", "#f0c24b", "#a3a3a3"],
  },
  jewel: {
    light: ["#1e5c4a", "#b08d3c", "#6b3a5e", "#2c4a7a", "#a0522d"],
    dark: ["#6fbfa5", "#d9b864", "#b98aae", "#8aa8d8", "#d99068"],
  },
  mono: {
    light: ["#262626", "#737373", "#1d4ed8", "#8a8a8a", "#525252"],
    dark: ["#b0b0b0", "#7a7a7a", "#7aa2f7", "#d4d4d4", "#727272"],
  },
  swiss: {
    light: ["#e4251b", "#111111", "#8a8a8a", "#a37c00", "#3a5f8f"],
    dark: ["#ef5b50", "#d6d6d6", "#8a8a8a", "#e8c14d", "#7fa1cf"],
  },
  // The redesign's own chart ramp (docs/design/
  // stitch-ui-redesign/): ink navy, ochre, muted slate - the Stitch
  // tokens - plus a red and a teal derived at the same tone, so a
  // five-series chart stays legible (contrast gate: tests/render/
  // theme.test.ts) and a dark editorial page is still recognisably
  // editorial.
  editorial: {
    light: ["#022448", "#7b5823", "#555f70", "#8c3b3b", "#2f6b5f"],
    dark: ["#adc8f5", "#edbf7f", "#bdc7da", "#f0b8a8", "#a5d8c0"],
  },
};

// The editorial redesign (docs/design/stitch-ui-redesign/): Gelasio
// displays, PT Sans body, PT Mono code, ink-navy accents on cool
// paper. The Stitch tokens map onto the closed schema - nothing
// here widens it.
const DEFAULT_THEME: Theme = {
  bodyFont: fontStack("PT Sans"),
  bodySize: "16px",
  lineHeight: 1.625,
  measure: "720px",
  h1Font: fontStack("Gelasio"),
  headingFont: fontStack("Gelasio"),
  monoFont: fontStack("PT Mono"),
  h1Size: "27pt",
  h2Size: "18pt",
  h3Size: "13.5pt",
  headingWeight: 700,
  headingTracking: "-0.01em",
  h3Case: "none",
  h1Align: "start",
  h2Rule: "none",
  justify: false,
  captionAlign: "center",
  captionItalic: false,
  tableStyle: "booktabs",
  tableRowsShow: 50,
  palette: PALETTES["editorial"] ?? { light: ["#022448"], dark: ["#adc8f5"] },
  colors: {
    light: {
      paper: "#ffffff",
      ink: "#1a1c1e",
      muted: "#43474e",
      heading: "#1a1c1e",
      accent: "#022448",
      rule: "#1a1c1e",
      hairline: "#c4c6cf",
      tint: "#f4f3f7",
    },
    dark: {
      paper: "#1e2022",
      ink: "#e3e2e6",
      muted: "#c4c6cf",
      heading: "#e3e2e6",
      accent: "#adc8f5",
      rule: "#8e9199",
      hairline: "#43474e",
      tint: "#292a2d",
    },
  },
  pageBreakH1: false,
  pageBreakH2: false,
  citationStyle: "author-date",
  pageSize: "a4",
  slide: {
    scale: 1.6,
    aspect: "16/9",
    background: { light: "#ffffff", dark: "#1e2022" },
    valign: "start",
    title: "corner",
    imagePlacement: "above",
    imageWidth: "70%",
    scrim: {
      light: "rgba(255, 255, 255, 0.72)",
      dark: "rgba(20, 20, 24, 0.72)",
    },
  },
  figureImage: {
    layout: "block",
    align: "center",
    width: "100%",
    radius: "3px",
    frame: "hairline",
    lift: "none",
    gap: "1.5em",
  },
  figureChart: {
    layout: "block",
    align: "center",
    width: "100%",
    gap: "1.6em",
  },
  flashcard: {
    radius: "12px",
    ok: { light: "#1a7f37", dark: "#3fb950" },
    okBg: { light: "#dafbe1", dark: "#12261e" },
    okBorder: { light: "#a6e5b8", dark: "#1f4d33" },
    bad: { light: "#cf222e", dark: "#f85149" },
    badBg: { light: "#ffebe9", dark: "#3a1d1d" },
    badBorder: { light: "#ffb3ad", dark: "#6e2b28" },
  },
};

function palette(name: string): Record<Mode, string[]> {
  return PALETTES[name] ?? DEFAULT_THEME.palette;
}

/** A theme's catalogue entry: what the settings dialog shows. */
export interface ThemeInfo {
  label: string;
  description: string;
}

/** The deck's papers: the white and dark renditions of one look. */
const DECK_LIGHT_COLORS: ThemeColors = {
  paper: "#ffffff",
  ink: "#17202a",
  muted: "#5b6675",
  heading: "#101820",
  accent: "#2b5d94",
  rule: "#17202a",
  hairline: "#dfe5ec",
  tint: "#f2f6fa",
};
const DECK_DARK_COLORS: ThemeColors = {
  paper: "#14161c",
  ink: "#e8ebf1",
  muted: "#9aa4b2",
  heading: "#f5f7fb",
  accent: "#8fb0f5",
  rule: "#e8ebf1",
  hairline: "#333947",
  tint: "#1d2029",
};

/** The deck's look, shared by the Deck preset and its legacy alias. */
const DECK_LOOK: Partial<Theme> = {
  bodyFont: fontStack("Inter"),
  headingFont: fontStack("Inter"),
  h1Font: fontStack("Inter"),
  bodySize: "16px",
  lineHeight: 1.55,
  // A deck prints as slides even without playing: paper defaults
  // to the slide aspect.
  pageSize: "16:9",
  h1Size: "34pt",
  h2Size: "22pt",
  h3Size: "17pt",
  headingWeight: 700,
  headingTracking: "-0.02em",
  h1Align: "center",
  h2Rule: "above",
  h3Case: "uppercase",
  tableStyle: "ledger",
  palette: {
    light: PALETTES["corporate"]?.light ?? DEFAULT_THEME.palette.light,
    dark: PALETTES["muted"]?.dark ?? DEFAULT_THEME.palette.dark,
  },
  colors: {
    light: DECK_LIGHT_COLORS,
    dark: DECK_DARK_COLORS,
  },
  slide: {
    scale: 1.7,
    aspect: "16/9",
    background: { light: "#ffffff", dark: "#14161c" },
    valign: "start",
    title: "centered",
    imagePlacement: "above",
    imageWidth: "68%",
    scrim: {
      light: "rgba(255, 255, 255, 0.72)",
      dark: "rgba(20, 22, 28, 0.72)",
    },
  },
};

/** A theme's image dress, laid over folio's own (the fallback look). */
function imageLook(over: Partial<FigureImageTheme>): FigureImageTheme {
  return { ...DEFAULT_THEME.figureImage, ...over };
}

/**
 * Named themes (ADR-0002): a theme is a PRESET of typed theme
 * values, applied before the document's own style keys - a style
 * key always overrides its theme. Unknown names fall back to the
 * default look (a document may outlive a theme).
 */
export const THEME_PRESETS: Record<
  string,
  { info: ThemeInfo; look: Partial<Theme> }
> = {
  // folio's own look - also the fallback for unknown names.
  default: {
    info: {
      label: "Folio",
      description:
        "Gelasio headings, PT Sans body, ink-navy accents, booktabs tables",
    },
    look: {},
  },
  "corporate-report": {
    info: {
      label: "Corporate report",
      description: "Inter, navy headings, banded table headers",
    },
    look: {
      // A tidy report: figures are inset from the measure, so the text
      // column always reads wider than they do.
      figureImage: imageLook({
        layout: "block",
        align: "center",
        width: "92%",
        radius: "4px",
        frame: "none",
        lift: "soft",
        gap: "1.6em",
      }),
      figureChart: {
        layout: "block",
        align: "center",
        width: "92%",
        gap: "1.6em",
      },
      bodyFont: fontStack("Inter"),
      bodySize: "15.5px",
      lineHeight: 1.6,
      h1Font: fontStack("Inter"),
      headingFont: fontStack("Inter"),
      h1Size: "26pt",
      h2Size: "17pt",
      h3Size: "13pt",
      headingWeight: 700,
      headingTracking: "-0.018em",
      h2Rule: "below",
      captionAlign: "start",
      tableStyle: "banded",
      palette: palette("corporate"),
      colors: {
        light: {
          paper: "#ffffff",
          ink: "#1e2733",
          muted: "#5b6675",
          heading: "#1f3a5f",
          accent: "#2b5d94",
          rule: "#1f3a5f",
          hairline: "#dfe5ec",
          tint: "#eef3f8",
        },
        dark: {
          paper: "#19202a",
          ink: "#dfe6ee",
          muted: "#93a1b1",
          heading: "#b4cdea",
          accent: "#8fb4de",
          rule: "#7fa6d6",
          hairline: "#2b3542",
          tint: "#222b37",
        },
      },
    },
  },
  technical: {
    info: {
      label: "Technical",
      description: "IBM Plex Sans, gridded tables, slate and teal",
    },
    look: {
      // Gridded and full measure: the frame IS the figure's edge.
      figureImage: imageLook({
        layout: "block",
        align: "center",
        width: "100%",
        radius: "0",
        frame: "rule",
        lift: "none",
        gap: "1.3em",
      }),
      figureChart: {
        layout: "block",
        align: "center",
        width: "100%",
        gap: "1.4em",
      },
      bodyFont: fontStack("IBM Plex Sans"),
      bodySize: "15px",
      lineHeight: 1.6,
      measure: "760px",
      h1Font: fontStack("IBM Plex Sans"),
      headingFont: fontStack("IBM Plex Sans"),
      h1Size: "22pt",
      h2Size: "16pt",
      h3Size: "11pt",
      headingWeight: 600,
      headingTracking: "0",
      h3Case: "uppercase",
      captionAlign: "start",
      tableStyle: "plain",
      palette: palette("ink"),
      colors: {
        light: {
          paper: "#ffffff",
          ink: "#1d2430",
          muted: "#5f6b7a",
          heading: "#111827",
          accent: "#0f766e",
          rule: "#94a3b8",
          hairline: "#e2e8f0",
          tint: "#f1f5f9",
        },
        dark: {
          paper: "#171c21",
          ink: "#d8dee6",
          muted: "#8b97a6",
          heading: "#f1f5f9",
          accent: "#5eb8ad",
          rule: "#4b5563",
          hairline: "#2a323c",
          tint: "#1f262e",
        },
      },
    },
  },
  editorial: {
    info: {
      label: "Editorial",
      description: "Fraunces display, Literata text, warm magazine palette",
    },
    look: {
      // Wide, matted, generous: a print plate across the measure.
      figureImage: imageLook({
        layout: "block",
        align: "center",
        width: "100%",
        radius: "2px",
        frame: "matte",
        lift: "none",
        gap: "1.9em",
      }),
      figureChart: {
        layout: "block",
        align: "center",
        width: "100%",
        gap: "1.9em",
      },
      bodyFont: fontStack("Literata"),
      bodySize: "18px",
      lineHeight: 1.7,
      measure: "680px",
      h1Font: fontStack("Fraunces"),
      headingFont: fontStack("Fraunces"),
      h1Size: "36pt",
      h2Size: "22pt",
      h3Size: "15pt",
      headingWeight: 600,
      headingTracking: "-0.015em",
      h2Rule: "above",
      captionAlign: "start",
      captionItalic: true,
      tableStyle: "minimal",
      palette: palette("warm"),
      colors: {
        light: {
          paper: "#fffdf9",
          ink: "#23201c",
          muted: "#6d665c",
          heading: "#1a1714",
          accent: "#b4442c",
          rule: "#23201c",
          hairline: "#ebe5da",
          tint: "#f6f1e8",
        },
        dark: {
          paper: "#1d1a17",
          ink: "#e9e3d8",
          muted: "#a59d90",
          heading: "#f6f0e6",
          accent: "#e4806a",
          rule: "#8c8478",
          hairline: "#332e28",
          tint: "#26221e",
        },
      },
    },
  },
  manuscript: {
    info: {
      label: "Manuscript",
      description: "EB Garamond on cream, centred title, small-caps subheads",
    },
    look: {
      // A typed manuscript: the plate sits left, narrower than the prose.
      figureImage: imageLook({
        layout: "block",
        align: "left",
        width: "78%",
        radius: "0",
        frame: "none",
        lift: "none",
        gap: "1.7em",
      }),
      figureChart: {
        layout: "block",
        align: "left",
        width: "82%",
        gap: "1.6em",
      },
      bodyFont: fontStack("EB Garamond"),
      bodySize: "19.5px",
      lineHeight: 1.6,
      measure: "640px",
      h1Font: fontStack("EB Garamond"),
      headingFont: fontStack("EB Garamond"),
      h1Size: "30pt",
      h2Size: "19pt",
      h3Size: "15pt",
      headingWeight: 500,
      headingTracking: "0.01em",
      h3Case: "small-caps",
      h1Align: "center",
      captionItalic: true,
      tableStyle: "booktabs",
      palette: palette("sepia"),
      colors: {
        light: {
          paper: "#fbf7ee",
          ink: "#2b2620",
          muted: "#776c5e",
          heading: "#2b2620",
          accent: "#8c3b3b",
          rule: "#2b2620",
          hairline: "#e6dccb",
          tint: "#f3ecdf",
        },
        dark: {
          paper: "#1f1b16",
          ink: "#e8dfcf",
          muted: "#a89a85",
          heading: "#f2e9d8",
          accent: "#d58f84",
          rule: "#9a8c76",
          hairline: "#362f27",
          tint: "#29241e",
        },
      },
    },
  },
  modern: {
    info: {
      label: "Modern",
      description: "Space Grotesk headings, Inter text, striped tables",
    },
    look: {
      // Rounded and inset: room around every figure.
      figureImage: imageLook({
        layout: "block",
        align: "center",
        width: "88%",
        radius: "12px",
        frame: "none",
        lift: "soft",
        gap: "1.9em",
      }),
      figureChart: {
        layout: "block",
        align: "center",
        width: "90%",
        gap: "1.8em",
      },
      bodyFont: fontStack("Inter"),
      bodySize: "16px",
      lineHeight: 1.65,
      h1Font: fontStack("Space Grotesk"),
      headingFont: fontStack("Space Grotesk"),
      h1Size: "32pt",
      h2Size: "19pt",
      h3Size: "14pt",
      headingWeight: 700,
      headingTracking: "-0.025em",
      captionAlign: "start",
      tableStyle: "striped",
      palette: palette("vivid"),
      colors: {
        light: {
          paper: "#ffffff",
          ink: "#18181b",
          muted: "#63636e",
          heading: "#0b0b0f",
          accent: "#5b3fd1",
          rule: "#d4d4d8",
          hairline: "#ececf0",
          tint: "#f5f4fb",
        },
        dark: {
          paper: "#18171c",
          ink: "#e7e6ee",
          muted: "#9d9aab",
          heading: "#fafafa",
          accent: "#a594f9",
          rule: "#3f3d4a",
          hairline: "#2a2832",
          tint: "#211f28",
        },
      },
    },
  },
  newsroom: {
    info: {
      label: "Newsroom",
      description: "Heavy Libre Franklin heads, rules above, red accent",
    },
    look: {
      // Newspaper setting: figures wrap, the text runs down their side.
      figureImage: imageLook({
        layout: "float-right",
        align: "left",
        width: "44%",
        radius: "0",
        frame: "rule",
        lift: "none",
        gap: "1.4em",
      }),
      figureChart: {
        layout: "float-right",
        align: "left",
        width: "48%",
        gap: "1.4em",
      },
      bodySize: "17px",
      lineHeight: 1.55,
      h1Font: fontStack("Libre Franklin"),
      headingFont: fontStack("Libre Franklin"),
      h1Size: "32pt",
      h2Size: "18pt",
      h3Size: "11.5pt",
      headingWeight: 800,
      headingTracking: "-0.02em",
      h3Case: "uppercase",
      h2Rule: "above",
      captionAlign: "start",
      tableStyle: "ledger",
      palette: palette("news"),
      colors: {
        light: {
          paper: "#ffffff",
          ink: "#121212",
          muted: "#5e5e5e",
          heading: "#121212",
          accent: "#c8102e",
          rule: "#121212",
          hairline: "#e2e2e2",
          tint: "#f4f4f4",
        },
        dark: {
          paper: "#161616",
          ink: "#e8e8e8",
          muted: "#9e9e9e",
          heading: "#fafafa",
          accent: "#f0646a",
          rule: "#d0d0d0",
          hairline: "#2c2c2c",
          tint: "#202020",
        },
      },
    },
  },
  elegant: {
    info: {
      label: "Elegant",
      description: "Playfair Display over airy Inter, emerald and gold",
    },
    look: {
      // A quiet plate with a wide margin: small and centred.
      figureImage: imageLook({
        layout: "block",
        align: "center",
        width: "72%",
        radius: "8px",
        frame: "hairline",
        lift: "soft",
        gap: "1.9em",
      }),
      figureChart: {
        layout: "block",
        align: "center",
        width: "76%",
        gap: "1.8em",
      },
      bodyFont: fontStack("Inter"),
      bodySize: "15.5px",
      lineHeight: 1.8,
      measure: "660px",
      h1Font: fontStack("Playfair Display"),
      headingFont: fontStack("Playfair Display"),
      h1Size: "34pt",
      h2Size: "21pt",
      h3Size: "10.5pt",
      headingWeight: 500,
      headingTracking: "0",
      h3Case: "uppercase",
      h1Align: "center",
      captionItalic: true,
      tableStyle: "minimal",
      palette: palette("jewel"),
      colors: {
        light: {
          paper: "#ffffff",
          ink: "#262626",
          muted: "#6b6b6b",
          heading: "#14201b",
          accent: "#1e5c4a",
          rule: "#b08d3c",
          hairline: "#ece7dc",
          tint: "#f7f5ef",
        },
        dark: {
          paper: "#141816",
          ink: "#e6e3dc",
          muted: "#a3a097",
          heading: "#f5f1e8",
          accent: "#6fbfa5",
          rule: "#b9994f",
          hairline: "#2a302c",
          tint: "#1c211e",
        },
      },
    },
  },
  academic: {
    info: {
      label: "Academic",
      description: "Justified serif, compact heads, greyscale figures",
    },
    look: {
      // A journal page: figures sit IN the text, half measure, wrapped.
      figureImage: imageLook({
        layout: "float-right",
        align: "left",
        width: "47%",
        radius: "0",
        frame: "hairline",
        lift: "none",
        gap: "1.4em",
      }),
      figureChart: {
        layout: "float-right",
        align: "left",
        width: "52%",
        gap: "1.4em",
      },
      bodySize: "16px",
      lineHeight: 1.55,
      measure: "620px",
      h1Size: "21pt",
      h2Size: "14pt",
      h3Size: "12pt",
      headingWeight: 700,
      headingTracking: "0",
      h1Align: "center",
      justify: true,
      captionAlign: "center",
      tableStyle: "booktabs",
      palette: palette("mono"),
      colors: {
        light: {
          paper: "#ffffff",
          ink: "#1a1a1a",
          muted: "#5a5a5a",
          heading: "#000000",
          accent: "#1d4ed8",
          rule: "#000000",
          hairline: "#e3e3e3",
          tint: "#f4f4f4",
        },
        dark: {
          paper: "#1b1b1b",
          ink: "#e2e2e2",
          muted: "#9a9a9a",
          heading: "#f5f5f5",
          accent: "#8fb0ff",
          rule: "#bdbdbd",
          hairline: "#2f2f2f",
          tint: "#242424",
        },
      },
    },
  },
  swiss: {
    info: {
      label: "Swiss",
      description: "Bold Inter, oversized title, signal-red accent",
    },
    look: {
      // The grid: flush left, full measure, nothing decorative.
      figureImage: imageLook({
        layout: "block",
        align: "left",
        width: "100%",
        radius: "0",
        frame: "none",
        lift: "none",
        gap: "2.2em",
      }),
      figureChart: {
        layout: "block",
        align: "left",
        width: "100%",
        gap: "2.2em",
      },
      bodyFont: fontStack("Inter"),
      bodySize: "16px",
      lineHeight: 1.55,
      h1Font: fontStack("Inter"),
      headingFont: fontStack("Inter"),
      h1Size: "42pt",
      h2Size: "20pt",
      h3Size: "11pt",
      headingWeight: 800,
      headingTracking: "-0.035em",
      h3Case: "uppercase",
      h2Rule: "above",
      captionAlign: "start",
      tableStyle: "minimal",
      palette: palette("swiss"),
      colors: {
        light: {
          paper: "#ffffff",
          ink: "#111111",
          muted: "#666666",
          heading: "#111111",
          accent: "#e4251b",
          rule: "#111111",
          hairline: "#e5e5e5",
          tint: "#f3f3f3",
        },
        dark: {
          paper: "#121212",
          ink: "#ececec",
          muted: "#9a9a9a",
          heading: "#ffffff",
          accent: "#ff5a4f",
          rule: "#ececec",
          hairline: "#2b2b2b",
          tint: "#1c1c1c",
        },
      },
    },
  },
  // One deck theme, both renditions: light mode gets white slides,
  // dark mode the light-ink-on-#14161c deck (docs/specs/themes.md).
  // Layout keys are mode-blind - the deck's centered, uppercase
  // look is the deck in BOTH modes; only the colors flip. The look
  // is a local const so the legacy alias below can spread it (the
  // presets object cannot reference itself mid-initialization).
  deck: {
    info: {
      label: "Deck",
      description:
        "Slide paper in 16:9 that follows the mode: white in light, light ink on dark in dark",
    },
    look: DECK_LOOK,
  },
  // The pre-merge light deck, kept as an UNLISTED legacy alias:
  // documents that pinned `theme: deck-clean` keep their look, but
  // the pickers offer only the one mode-following Deck.
  "deck-clean": {
    info: {
      label: "Deck (light, legacy)",
      description: "The pre-merge light deck: white slides in both modes",
    },
    look: {
      // The legacy light deck keeps the plain, centred placement.
      figureImage: imageLook({
        layout: "block",
        align: "center",
        width: "100%",
        radius: "2px",
        frame: "none",
        lift: "none",
        gap: "1.3em",
      }),
      figureChart: {
        layout: "block",
        align: "center",
        width: "100%",
        gap: "1.3em",
      },
      ...DECK_LOOK,
      palette: {
        light: PALETTES["corporate"]?.light ?? DEFAULT_THEME.palette.light,
        dark: PALETTES["corporate"]?.light ?? DEFAULT_THEME.palette.dark,
      },
      colors: {
        light: DECK_LIGHT_COLORS,
        dark: DECK_LIGHT_COLORS,
      },
      slide: {
        scale: DECK_LOOK.slide?.scale ?? 1.7,
        aspect: DECK_LOOK.slide?.aspect ?? "16/9",
        background: { light: "#ffffff", dark: "#ffffff" },
        valign: DECK_LOOK.slide?.valign ?? "start",
        title: DECK_LOOK.slide?.title ?? "centered",
        imagePlacement: DECK_LOOK.slide?.imagePlacement ?? "above",
        imageWidth: DECK_LOOK.slide?.imageWidth ?? "68%",
        scrim: {
          light: "rgba(255, 255, 255, 0.72)",
          dark: "rgba(255, 255, 255, 0.72)",
        },
      },
    },
  },
};

/** Presets kept only so documents that pinned them keep their look;
 * the pickers do not offer them. */
const LEGACY_THEME_ALIASES = new Set(["deck-clean"]);

/** The theme names the pickers offer, in order. */
export function themeNames(): string[] {
  return Object.keys(THEME_PRESETS).filter(
    (name) => !LEGACY_THEME_ALIASES.has(name),
  );
}

/** A theme's label and description (unknown names: the default's). */
export function themeInfo(name: string): ThemeInfo {
  return (
    (THEME_PRESETS[name] ?? THEME_PRESETS["default"])?.info ?? {
      label: name,
      description: "",
    }
  );
}

/** A named theme with no document overrides. */
export function presetTheme(name: string | undefined): Theme {
  const look = name !== undefined ? THEME_PRESETS[name]?.look : undefined;
  return { ...DEFAULT_THEME, ...(look ?? {}) };
}

export function themeFromDoc(doc: Doc): Theme {
  const style = new Map(doc.frontmatter.style);
  // The named theme presets the base look; the document's own
  // style keys then override key by key (ADR-0002: style lives
  // with the theme, and explicit always wins).
  const base = presetTheme(doc.frontmatter.theme);
  const bodyFamily = style.get("body.font.family");
  const h1Family = style.get("h1.font.family");
  const tableStyle = style.get("table.style");
  return {
    ...base,
    bodyFont: bodyFamily ? fontStack(bodyFamily) : base.bodyFont,
    bodySize: style.get("body.font.size") ?? base.bodySize,
    h1Font: h1Family ? fontStack(h1Family) : base.h1Font,
    h1Size: style.get("h1.font.size") ?? base.h1Size,
    h2Size: style.get("h2.font.size") ?? base.h2Size,
    h3Size: style.get("h3.font.size") ?? base.h3Size,
    tableStyle: (TABLE_STYLES as readonly string[]).includes(tableStyle ?? "")
      ? (tableStyle as TableStyle)
      : base.tableStyle,
    tableRowsShow: (() => {
      const raw = Number(style.get("table.rows.show"));
      return Number.isFinite(raw) && raw >= 3
        ? Math.floor(raw)
        : base.tableRowsShow;
    })(),
    palette: PALETTES[style.get("chart.palette") ?? ""] ?? base.palette,
    pageBreakH1: style.get("pagebreak.h1") === "before",
    pageBreakH2: style.get("pagebreak.h2") === "before",
    citationStyle: (CITATION_STYLES as readonly string[]).includes(
      style.get("citation.style") ?? "",
    )
      ? (style.get("citation.style") as CitationStyle)
      : base.citationStyle,
    pageSize: (PAGE_SIZES as readonly string[]).includes(
      style.get("page.size") ?? "",
    )
      ? (style.get("page.size") as PageSize)
      : base.pageSize,
    slide: slideFromStyle(base.slide, style),
    figureImage: figureImageFromStyle(base.figureImage, style),
  };
}

/** The figure.image.* style keys overlay the theme's figureImage
 *  block. Width must be a plain CSS length/percentage - it lands in
 *  the generated stylesheet. */
function figureImageFromStyle(
  base: FigureImageTheme,
  style: Map<string, string>,
): FigureImageTheme {
  const layout = style.get("figure.image.layout");
  const align = style.get("figure.image.align");
  const width = style.get("figure.image.width");
  if (layout === undefined && align === undefined && width === undefined) {
    return base;
  }
  return {
    ...base,
    layout:
      layout === "float-left" || layout === "float-right"
        ? layout
        : layout === "block"
          ? "block"
          : base.layout,
    align:
      align === "left" || align === "center" || align === "right"
        ? align
        : base.align,
    width:
      width !== undefined && /^[\d.]+(px|em|rem|%|ch|vw|vh)?$/i.test(width)
        ? width
        : base.width,
  };
}

/** The slide.* style keys overlay the theme's slide block. */
function slideFromStyle(
  base: SlideTheme,
  style: Map<string, string>,
): SlideTheme {
  const scale = Number(style.get("slide.scale"));
  const aspect = style.get("slide.aspect");
  const valign = style.get("slide.valign");
  const title = style.get("slide.title");
  const placement = style.get("slide.image.placement");
  const scrimLight = style.get("slide.scrim.light");
  const scrimDark = style.get("slide.scrim.dark");
  const bgLight = style.get("slide.background.light");
  const bgDark = style.get("slide.background.dark");
  return {
    scale: Number.isFinite(scale) && scale > 0 ? scale : base.scale,
    aspect: aspect === "4/3" ? "4/3" : aspect === "16/9" ? "16/9" : base.aspect,
    background: {
      light: bgLight ?? base.background.light,
      dark: bgDark ?? base.background.dark,
    },
    valign:
      valign === "center"
        ? "center"
        : valign === "start"
          ? "start"
          : base.valign,
    title:
      title === "centered"
        ? "centered"
        : title === "corner"
          ? "corner"
          : base.title,
    imagePlacement:
      placement === "background"
        ? "background"
        : placement === "above"
          ? "above"
          : base.imagePlacement,
    imageWidth: style.get("slide.image.width") ?? base.imageWidth,
    scrim: {
      light: scrimLight ?? base.scrim.light,
      dark: scrimDark ?? base.scrim.dark,
    },
  };
}

/**
 * The editing chrome inside the document (inspector bars, menus, the
 * dataset browser, code syntax colors) follows the MODE, not the
 * theme: it is app furniture, shared by every theme.
 */
const CHROME: Record<Mode, Record<string, string>> = {
  light: {
    "rule-strong": "#d0d7de",
    "surface-2": "#fafbfc",
    "input-bg": "#ffffff",
    focus: "#1f3fbf",
    hover: "#f3f4f6",
    unit: "#9a6700",
    "sy-comment": "#6e7781",
    "sy-keyword": "#cf222e",
    "sy-string": "#0a3069",
    "sy-blue": "#0550ae",
    "sy-purple": "#8250df",
    "sy-orange": "#953800",
    "sy-green": "#116329",
    "sy-green-bg": "#dafbe1",
    "sy-red": "#82071e",
    "sy-red-bg": "#ffebe9",
  },
  dark: {
    "rule-strong": "#3f3f46",
    "surface-2": "#1f1f23",
    "input-bg": "#18181b",
    focus: "#9db4ff",
    hover: "#2a2a2f",
    unit: "#d6a24a",
    "sy-comment": "#8b8b93",
    "sy-keyword": "#f08d84",
    "sy-string": "#a3c9ef",
    "sy-blue": "#8fb8e8",
    "sy-purple": "#c9b2f0",
    "sy-orange": "#e8ac74",
    "sy-green": "#9cc99a",
    "sy-green-bg": "#1f2e22",
    "sy-red": "#f0a39b",
    "sy-red-bg": "#3a2222",
  },
};

/**
 * The rendition's custom properties. The component sets them on
 * :host; a host may still override any of them from outside
 * (`folio-doc { --folio-paper: ... }` beats :host).
 */
function modeVars(theme: Theme, mode: Mode): string {
  const c = theme.colors[mode];
  const vars: Record<string, string> = {
    paper: c.paper,
    ink: c.ink,
    "ink-muted": c.muted,
    heading: c.heading,
    accent: c.accent,
    "table-rule": c.rule,
    rule: c.hairline,
    tint: c.tint,
    surface: c.tint,
    ...CHROME[mode],
  };
  return Object.entries(vars)
    .map(([k, v]) => `--folio-${k}: ${v};`)
    .join("\n      ");
}

/** Table-style rules, layered over the booktabs base. */
function tableCss(style: TableStyle, mode: Mode): string {
  const T = "table.folio-table";
  switch (style) {
    case "plain":
      return `${T} thead tr { border-top: 1px solid var(--folio-table-rule); }
    ${T} thead th { border-bottom: 1px solid var(--folio-table-rule); background: var(--folio-tint); }
    ${T} tbody tr:last-child td { border-bottom: 1px solid var(--folio-table-rule); }
    ${T} td, ${T} th { border: 1px solid var(--folio-rule); }`;
    case "striped":
      return `${T} thead tr { border-top: none; }
    ${T} thead th { border-bottom: 2px solid var(--folio-table-rule); }
    ${T} tbody tr:last-child td { border-bottom: none; }
    ${T} tbody tr:nth-child(even) td { background: var(--folio-tint); }`;
    case "minimal":
      return `${T} thead tr { border-top: none; }
    ${T} thead th {
      border-bottom: 1px solid var(--folio-table-rule);
      font-size: 0.78em;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--folio-ink-muted);
    }
    ${T} thead th .unit { text-transform: none; letter-spacing: 0; }
    ${T} tbody tr:last-child td { border-bottom: none; }
    ${T} tbody td { border-bottom: 1px solid var(--folio-rule); }`;
    case "banded": {
      // Light: paper text on a solid accent band. Dark: a solid band
      // of a light accent would be the loudest thing on the page, so
      // the band is the accent sunk into the paper, with heading ink.
      const band = (pct: number): string =>
        mode === "dark"
          ? `color-mix(in srgb, var(--folio-accent) ${String(pct)}%, var(--folio-paper))`
          : `color-mix(in srgb, var(--folio-accent) ${String(100 - (pct - 26))}%, var(--folio-ink))`;
      const ink =
        mode === "dark" ? "var(--folio-heading)" : "var(--folio-paper)";
      return `${T} thead tr { border-top: none; }
    ${T} thead th {
      border-bottom: none;
      background: ${mode === "dark" ? band(26) : "var(--folio-accent)"};
      color: ${ink};
    }
    ${T} thead th .unit { color: inherit; opacity: 0.8; }
    /* Hover and rename keep the band and only deepen it - the
       generic pale wash would leave paper text on near-paper,
       invisible. */
    ${T} thead th:has(.name:hover) { background: ${band(34)}; }
    ${T} thead th.editing {
      background: ${band(40)};
      box-shadow: inset 0 0 0 1px ${ink};
      caret-color: ${ink};
    }
    ${T} tbody tr:last-child td { border-bottom: 2px solid var(--folio-accent); }
    ${T} tbody td { border-bottom: 1px solid var(--folio-rule); }`;
    }
    case "ledger":
      return `${T} thead tr { border-top: 3px solid var(--folio-table-rule); }
    ${T} thead th {
      border-bottom: 1px solid var(--folio-table-rule);
      font-size: 0.8em;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    ${T} thead th .unit { text-transform: none; letter-spacing: 0; }
    ${T} tbody td { border-bottom: 1px solid var(--folio-rule); }
    ${T} tbody tr:last-child td { border-bottom: 1px solid var(--folio-table-rule); }`;
    case "booktabs":
      // The editorial tables (docs/design/stitch-ui-redesign/): a
      // quiet tonal band behind the header cells - PR #138's
      // lesson, tint the CELLS and keep the ink text, never the
      // accent as text. Every booktabs theme bands in its own tint.
      return `${T} thead th { background: var(--folio-tint); }`;
  }
}

/** The CSS `@page { size: ... }` value for a typed page size and
 *  orientation (spec: docs/specs/print.md, "Page sections"). No
 *  orientation = the size's natural one (portrait paper, landscape
 *  decks); explicit "portrait" on a deck size swaps its dimensions. */
export function pageSizeCss(size: PageSize, orientation?: string): string {
  const landscape = orientation === "landscape";
  const portrait = orientation === "portrait";
  switch (size) {
    case "a4":
      return landscape ? "A4 landscape" : "A4";
    case "a5":
      return landscape ? "A5 landscape" : "A5";
    case "letter":
      return landscape ? "letter landscape" : "letter";
    case "16:9":
      return portrait ? "9in 16in" : "16in 9in";
    case "4:3":
      return portrait ? "8in 10.67in" : "10.67in 8in";
  }
}

/** Each paper's long side over its short one. */
const PAPER_ASPECT: Record<PageSize, number> = {
  a4: 297 / 210,
  a5: 210 / 148,
  letter: 11 / 8.5,
  "16:9": 16 / 9,
  "4:3": 4 / 3,
};

/**
 * How wide the SHEET is on screen, as a multiple of the theme's
 * `measure` (spec: docs/specs/document-settings.md, "Orientation"):
 * 1 in the paper's natural orientation, the paper's own long/short
 * ratio once it turns to landscape, and the reciprocal when a deck
 * size (`16:9`, `4:3`) turns to portrait. The theme keeps its
 * typographic measure - the paper's SHAPE is what shows, not its
 * millimetres: print and PDF take the exact size from pageSizeCss.
 */
export function pageWidthScale(size: PageSize, orientation: string): number {
  const landscape = orientation === "landscape";
  const byNature = size === "16:9" || size === "4:3";
  if (landscape === byNature) return 1;
  return landscape ? PAPER_ASPECT[size] : 1 / PAPER_ASPECT[size];
}

/** The article's on-screen width: the theme's measure, turned by the
 *  page's orientation. A CSS length either way - no variable the
 *  themes' own measure has to compete with. */
function pageWidthCss(measure: string, widthScale: number): string {
  if (widthScale === 1) return measure;
  return `calc(${measure} * ${String(Number(widthScale.toFixed(4)))})`;
}

/**
 * Slide rendering (docs/specs/slides.md): applied only while the
 * component's `slides` attribute is set - one slide per H1, full DOM,
 * no windowing. Type scales by slide.scale over the theme's ramp;
 * composition and image rules are theme decisions. Print paginates
 * one slide per page and uses the slide aspect as the page size.
 */
/** The flashcard deck + study-mode look (docs/specs/flashcards.md):
 *  every color is a flashcard.* theme value emitted as a --folio-fc-*
 *  variable, so any theme (and dark mode) restyles the deck. Layout and
 *  interaction live in the component; this is the skin only. */
export function flashcardCss(theme: Theme, mode: Mode): string {
  const f = theme.flashcard;
  return `
    :host {
      --folio-fc-radius: ${f.radius};
      --folio-fc-ok: ${f.ok[mode]};
      --folio-fc-ok-bg: ${f.okBg[mode]};
      --folio-fc-ok-border: ${f.okBorder[mode]};
      --folio-fc-bad: ${f.bad[mode]};
      --folio-fc-bad-bg: ${f.badBg[mode]};
      --folio-fc-bad-border: ${f.badBorder[mode]};
    }
    figure.folio-flashcards {
      margin: 1.2em 0;
      font-family: system-ui, sans-serif;
      font-size: 13px;
      color: var(--folio-ink);
    }
    figure.folio-flashcards:focus {
      outline: 2px solid var(--folio-focus, #1f3fbf);
    }
    figure.folio-flashcards .folio-fc-label {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--folio-ink-muted, #6b7280);
      padding: 1px 1px 6px;
      user-select: none;
    }
    .folio-fc-label .fc-title { font-weight: 600; color: var(--folio-ink); }
    .folio-fc-label .fc-badge {
      margin-inline-start: auto;
      background: var(--folio-accent);
      color: var(--folio-paper);
      border-radius: 999px;
      padding: 1px 9px;
      font-size: 11px;
      font-weight: 600;
    }
    .folio-fc-label .fc-badge.due-zero {
      background: var(--folio-tint);
      color: var(--folio-ink-muted);
    }
    .folio-fc-body {
      border: 1px solid var(--folio-rule);
      border-radius: var(--folio-fc-radius);
      background: var(--folio-paper);
      overflow: hidden;
    }
    .folio-fc-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 24px minmax(0, 1fr) auto auto;
      gap: 8px;
      align-items: center;
      padding: 7px 12px;
      border-bottom: 1px solid var(--folio-rule);
    }
    .folio-fc-row:last-of-type { border-bottom: none; }
    .folio-fc-row.sel {
      background: color-mix(in srgb, var(--folio-accent) 7%, var(--folio-paper));
    }
    .folio-fc-row input {
      border: 1px solid transparent;
      background: transparent;
      border-radius: 6px;
      font: inherit;
      font-size: 15px;
      color: var(--folio-ink);
      padding: 4px 8px;
      width: 100%;
      box-sizing: border-box;
      unicode-bidi: plaintext;
      text-align: start;
    }
    .folio-fc-row input:hover { border-color: var(--folio-rule); }
    .folio-fc-row input:focus {
      border-color: var(--folio-accent);
      outline: none;
      background: var(--folio-paper);
    }
    .folio-fc-row .fc-divider {
      color: var(--folio-rule-strong, #d0d7de);
      text-align: center;
    }
    .fc-icon-btn {
      width: 28px;
      height: 28px;
      border-radius: 6px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      background: var(--folio-paper);
      color: var(--folio-ink-muted);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      cursor: pointer;
    }
    .fc-icon-btn:hover { border-color: var(--folio-ink-muted); color: var(--folio-ink); }
    .fc-icon-btn.has-audio { color: var(--folio-accent); border-color: var(--folio-accent); }
    .fc-icon-btn.recording {
      color: var(--folio-fc-bad);
      border-color: var(--folio-fc-bad);
      animation: folio-fc-pulse 1.2s ease-in-out infinite;
    }
    .folio-fc-add {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 9px;
      margin: 10px 12px 12px;
      width: calc(100% - 24px);
      box-sizing: border-box;
      font: inherit;
      font-size: 13px;
      color: var(--folio-ink-muted);
      border: 1px dashed var(--folio-rule-strong, #d0d7de);
      border-radius: 8px;
      background: none;
      cursor: pointer;
    }
    .folio-fc-add:hover { color: var(--folio-accent); border-color: var(--folio-accent); }
    /* Study mode: a session flag on the figure, never in the file. */
    .folio-fc-study {
      border: 1px solid var(--folio-rule);
      border-radius: var(--folio-fc-radius);
      background: var(--folio-paper);
      padding: 18px 20px 14px;
    }
    .folio-fc-head {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 13px;
      color: var(--folio-ink-muted);
    }
    .fc-mode { display: flex; gap: 4px; }
    .fc-mode-btn {
      border: 1px solid transparent;
      background: none;
      font: inherit;
      color: var(--folio-ink-muted);
      padding: 2px 8px;
      border-radius: 6px;
      cursor: pointer;
    }
    .fc-mode-btn.on { background: var(--folio-tint); color: var(--folio-ink); font-weight: 600; }
    .fc-progress {
      flex: 1;
      height: 6px;
      border-radius: 3px;
      background: var(--folio-rule);
      overflow: hidden;
    }
    .fc-progress > i {
      display: block;
      height: 100%;
      background: var(--folio-accent);
      border-radius: 3px;
    }
    .folio-fc-card {
      margin-top: 16px;
      min-height: 240px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 18px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: var(--folio-fc-radius);
      background: var(--folio-paper);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05), 0 10px 30px rgba(0, 0, 0, 0.07);
      padding: 28px;
      text-align: center;
    }
    .folio-fc-word {
      font-size: 52px;
      line-height: 1.5;
      unicode-bidi: plaintext;
    }
    .folio-fc-word.small { font-size: 26px; }
    .fc-play {
      width: 58px;
      height: 58px;
      border-radius: 50%;
      border: none;
      cursor: pointer;
      background: var(--folio-accent);
      color: var(--folio-paper);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 14px color-mix(in srgb, var(--folio-accent) 40%, transparent);
    }
    .fc-play:hover { filter: brightness(1.08); }
    .fc-sub { color: var(--folio-ink-muted); font-size: 14px; }
    .fc-divider { width: 60%; border-top: 1px solid var(--folio-rule); }
    .fc-srs { display: flex; gap: 8px; margin-top: 20px; justify-content: center; }
    .fc-srs button {
      font: inherit;
      font-size: 13px;
      cursor: pointer;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 8px;
      background: var(--folio-tint);
      color: var(--folio-ink);
      padding: 7px 14px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1px;
    }
    .fc-srs button small { font-size: 10.5px; color: var(--folio-ink-muted); }
    .fc-srs button:hover { border-color: var(--folio-ink-muted); }
    .fc-srs button.again {
      background: var(--folio-fc-bad-bg);
      border-color: var(--folio-fc-bad-border);
      color: var(--folio-fc-bad);
    }
    .fc-srs button.again small { color: var(--folio-fc-bad); }
    .fc-srs button.good {
      background: var(--folio-fc-ok-bg);
      border-color: var(--folio-fc-ok-border);
      color: var(--folio-fc-ok);
    }
    .fc-srs button.good small { color: var(--folio-fc-ok); }
    .folio-fc-match {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 18px;
      margin-top: 16px;
    }
    .folio-fc-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
    .fc-col-label {
      margin: 0 2px;
      font-size: 11px;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--folio-ink-muted);
      font-weight: 600;
    }
    .folio-fc-tile {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      box-sizing: border-box;
      font: inherit;
      font-size: 16px;
      text-align: start;
      cursor: pointer;
      padding: 13px 16px;
      border-radius: var(--folio-fc-radius);
      border: 1px solid var(--folio-rule);
      background: var(--folio-tint);
      color: var(--folio-ink);
      unicode-bidi: plaintext;
    }
    .folio-fc-tile:hover { border-color: var(--folio-ink-muted); }
    .folio-fc-tile.sel {
      border-color: var(--folio-accent);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--folio-accent) 35%, transparent);
      background: var(--folio-paper);
    }
    .folio-fc-tile.ok {
      background: var(--folio-fc-ok-bg);
      border-color: var(--folio-fc-ok-border);
      color: var(--folio-fc-ok);
      cursor: default;
    }
    .folio-fc-tile.bad {
      background: var(--folio-fc-bad-bg);
      border-color: var(--folio-fc-bad-border);
      color: var(--folio-fc-bad);
      animation: folio-fc-shake 0.3s;
    }
    .folio-fc-tile .fc-word { font-size: 22px; }
    .fc-wave { display: flex; align-items: center; gap: 2px; height: 18px; }
    .fc-wave i { width: 3px; border-radius: 2px; background: currentColor; opacity: 0.8; }
    .fc-dur {
      margin-inline-start: auto;
      font-size: 12px;
      color: var(--folio-ink-muted);
      font-variant-numeric: tabular-nums;
    }
    .folio-fc-tile.ok .fc-dur, .folio-fc-tile.bad .fc-dur { color: inherit; opacity: 0.7; }
    .fc-check { margin-inline-start: auto; }
    .folio-fc-prompt {
      margin-top: 16px;
      padding: 22px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: var(--folio-fc-radius);
      background: var(--folio-paper);
      font-size: 19px;
    }
    .folio-fc-prompt .folio-fc-word { font-size: 26px; }
    .folio-fc-opts {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-top: 14px;
    }
    .folio-fc-opts .folio-fc-tile { justify-content: space-between; }
    .fc-key {
      font-size: 11px;
      color: var(--folio-ink-muted);
      border: 1px solid var(--folio-rule);
      border-radius: 4px;
      padding: 0 5px;
    }
    .folio-fc-tile.ok .fc-key, .folio-fc-tile.bad .fc-key {
      border-color: currentColor;
      color: inherit;
    }
    .folio-fc-foot {
      margin-top: 14px;
      text-align: center;
      font-size: 12px;
      color: var(--folio-ink-muted);
    }
    .folio-fc-foot kbd {
      font-family: inherit;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-bottom-width: 2px;
      border-radius: 4px;
      padding: 0 5px;
      font-size: 11px;
      background: var(--folio-tint);
    }
    .folio-inspector .insp-fc-title { flex: 1; min-width: 120px; }
    figure.folio-flashcards[studying] .folio-fc-body { display: none; }
    .folio-fc-word-small { font-size: 26px; }
    .folio-fc-done { font-size: 28px; }
    .folio-fc-back {
      font-size: 40px;
      line-height: 1.3;
      unicode-bidi: plaintext;
    }
    .fc-play.small { width: 32px; height: 32px; }
    .fc-front-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    @keyframes folio-fc-shake {
      25% { transform: translateX(-5px); }
      75% { transform: translateX(5px); }
    }
    @keyframes folio-fc-pulse { 50% { opacity: 0.45; } }
    @media (prefers-reduced-motion: reduce) {
      .folio-fc-tile.bad, .fc-icon-btn.recording { animation: none; }
    }
    /* Print: the study UI never prints; the deck prints as its card
       list, which stays in the DOM underneath. */
    @media print {
      figure.folio-flashcards .folio-fc-study { display: none !important; }
    }
  `;
}

export function slideCss(theme: Theme, mode: Mode): string {
  const s = theme.slide;
  const aspect = s.aspect === "4/3" ? "4 / 3" : "16 / 9";
  const scrim = s.scrim[mode];
  const bg = s.background[mode];
  const titleCentered = s.title === "centered";
  const valignCenter = s.valign === "center";
  return `
    /* Slide wrappers are presentational: in the document view they
       are transparent, so editing is exactly as before. */
    .folio-slide { display: contents; }
    article.folio-doc[slides] {
      /* A slide's height: the screen less what the host keeps above
         the slides (its toolbar). Slide padding and figure sizes follow
         it - they used the whole screen (vh), and overflowed. */
      --screen-h: calc(100vh - var(--folio-slide-inset, 0px));
      /* The slide's own box: the largest ${s.aspect === "4/3" ? "4:3" : "16:9"} that fits the screen. */
      --slide-h: min(
        var(--screen-h),
        100vw * ${s.aspect === "4/3" ? "3 / 4" : "9 / 16"}
      );
      max-width: none;
      margin: 0;
      background: ${bg};
      padding: 0;
      overflow: hidden;
      font-size: calc(${theme.bodySize} * ${String(s.scale)});
    }
    /* The H1 and its preamble are the deck's front matter - never a
       slide: hidden while playing, shown in document view. */
    article.folio-doc[slides] > h1,
    article.folio-doc[slides] > h1 ~ *:not(.folio-slide) {
      display: none;
    }
    /* The slide currently being shown (the presenter window marks
       it; harmless on the main display). */
    article.folio-doc[slides] .folio-slide.current {
      outline: 2px solid var(--folio-accent, #1f3fbf);
      outline-offset: -2px;
    }
    /* Each slide is the whole screen tall, its ${s.aspect === "4/3" ? "4:3" : "16:9"} box centred in
       it: a screen taller than the slide (16:10) showed the top of the
       NEXT slide under this one. */
    article.folio-doc[slides] > .folio-slide {
      box-sizing: border-box;
      width: 100%;
      /* The screen less what the host keeps above the slides (its
         toolbar: --folio-slide-inset). */
      max-width: calc(
        var(--slide-h) * ${s.aspect === "4/3" ? "4 / 3" : "16 / 9"}
      );
      height: var(--screen-h);
      margin: 0 auto;
      padding: calc((var(--screen-h) - var(--slide-h)) / 2 + var(--slide-h) * 0.06)
        7vw;
      display: flex;
      flex-direction: column;
      justify-content: ${valignCenter ? "center" : "flex-start"};
      overflow: hidden;
      position: relative;
      background: ${bg};
    }
    article.folio-doc[slides] .folio-slide > h2 {
      font-size: calc(${theme.h2Size} * ${String(s.scale)});
      flex: none;
      /* The slide's padding is its top margin: the document's heading
         space above the title (~100px) squeezed every slide's body
         and tipped a chart slide into overflowing. */
      margin-top: 0;
    }
    /* Sparse slides center on their own: a lone sentence, a lone
       blockquote (pull-quote), or an empty body (pure title slide). */
    article.folio-doc[slides] .folio-slide.slides-solo {
      justify-content: center;
    }
    article.folio-doc[slides] .folio-slide.slides-solo > h2 {
      ${titleCentered ? "text-align: center; margin: auto;" : "margin: auto 0;"}
    }
    article.folio-doc[slides] .folio-slide > h3 { font-size: calc(${theme.h3Size} * ${String(s.scale)}); }
    article.folio-doc[slides] .folio-slide li { margin: 0.35em 0; }
    /* A trailing blockquote on a slide is its speaker note. The main
       display never shows it while playing (the PowerPoint presenter
       rule - "make them laugh" must not project); N or the palette
       toggles the notes on for the presenter, and print never
       includes them. */
    article.folio-doc[slides] .folio-slide > blockquote:last-child {
      display: none;
    }
    article.folio-doc[slides].slides-notes .folio-slide > blockquote:last-child {
      display: block;
      font-size: 0.62em;
      font-style: italic;
      color: var(--folio-ink-muted, #57606a);
      border-left: 0.12em solid var(--folio-accent, currentColor);
      padding-left: 0.8em;
      margin: auto 0 0;
    }
    article.folio-doc[slides] .folio-slide figure {
      margin: 0.6em 0;
      max-width: 100%;
    }
    article.folio-doc[slides] .folio-slide figure img,
    article.folio-doc[slides] .folio-slide figure svg {
      max-width: 100%;
      max-height: calc(var(--slide-h) * 0.62);
      object-fit: contain;
    }
    /* Image-only slide: full-bleed divider/background. */
    article.folio-doc[slides] .folio-slide > figure:only-child {
      position: absolute;
      inset: 0;
      margin: 0;
      padding: 0;
    }
    article.folio-doc[slides] .folio-slide > figure:only-child img {
      width: 100%;
      height: 100%;
      max-height: none;
      object-fit: cover;
    }
    article.folio-doc[slides] .folio-slide > figure:only-child figcaption {
      position: absolute;
    }
    /* Image with content: stacks above it, or fills the slide as a
       background with a scrim under the text. */
    article.folio-doc[slides] .folio-slide > figure:not(:only-child) {
      width: ${s.imagePlacement === "background" ? "100%" : s.imageWidth};
      ${s.imagePlacement === "background" ? "position: absolute; inset: 0; margin: 0; padding: 0; z-index: -1;" : ""}
    }
    article.folio-doc[slides] .folio-slide > figure:not(:only-child) img {
      ${s.imagePlacement === "background" ? "width: 100%; height: 100%; max-height: none; object-fit: cover;" : ""}
    }
    article.folio-doc[slides].slides-scrim .folio-slide::before {
      content: "";
      position: absolute;
      inset: 0;
      background: ${scrim};
      z-index: -1;
    }
    article.folio-doc[slides] .folio-slide > pre,
    article.folio-doc[slides] .folio-slide figure.folio-codeblock {
      font-size: ${theme.bodySize};
    }
    @media print {
      article.folio-doc[slides] .folio-slide {
        break-before: page;
        page-break-before: always;
        aspect-ratio: ${aspect};
        max-height: none;
        /* Paper sizes a slide by its aspect, as before - the screen's
           full-height cell is for the screen. */
        height: auto;
        padding: calc(var(--slide-h) * 0.06) 7vw;
        break-inside: avoid;
      }
      article.folio-doc[slides] .folio-slide:first-of-type {
        break-before: auto;
        page-break-before: auto;
      }
      /* Speaker notes never print - even when toggled on for the
         presenter (match the .slides-notes selector's specificity,
         and win by coming later in the sheet). */
      article.folio-doc[slides] .folio-slide > blockquote:last-child,
      article.folio-doc[slides].slides-notes
        .folio-slide
        > blockquote:last-child {
        display: none;
      }
    }
  `;
}

/** The theme's heading treatment (font, weight, rules, case). */
function headingCss(theme: Theme): string {
  const h3Case =
    theme.h3Case === "uppercase"
      ? "text-transform: uppercase; letter-spacing: 0.08em;"
      : theme.h3Case === "small-caps"
        ? "font-variant: small-caps; letter-spacing: 0.04em; text-transform: lowercase;"
        : "";
  const h2Rule =
    theme.h2Rule === "above"
      ? "border-top: 2px solid var(--folio-table-rule); padding-top: 0.45em;"
      : theme.h2Rule === "below"
        ? "border-bottom: 1px solid var(--folio-rule); padding-bottom: 0.3em;"
        : "";
  return `
    article.folio-doc h1,
    article.folio-doc h2,
    article.folio-doc h3,
    article.folio-doc h4,
    article.folio-doc h5,
    article.folio-doc h6 {
      font-family: ${theme.headingFont};
      font-weight: ${String(theme.headingWeight)};
      letter-spacing: ${theme.headingTracking};
      color: var(--folio-heading);
    }
    article.folio-doc h1 { font-family: ${theme.h1Font}; }
    article.folio-doc h2 { ${h2Rule} }
    article.folio-doc h3 { ${h3Case} }
    ${
      theme.h1Align === "center"
        ? "article.folio-doc h1 { text-align: center; }"
        : ""
    }
    ${
      theme.justify
        ? "article.folio-doc p { text-align: justify; hyphens: auto; text-wrap: pretty; }"
        : ""
    }`;
}

/** Document-wide image figure layout (the figure.image.* style keys):
 *  block with alignment, or float so text wraps around the figure.
 *  Scoped to non-slide rendering - slides have their own placement
 *  (slide.image.*). */
function figureImageCss(fi: FigureImageTheme, mode: Mode): string {
  // The picture's own dress: the theme's corners, edge and lift. The
  // frame rules use the theme's own rule colors, so dark mode follows
  // without a second set of values.
  const edge =
    fi.frame === "none"
      ? "border: 0;"
      : fi.frame === "rule"
        ? "border: 1px solid var(--folio-table-rule, #8a8f98);"
        : "border: 1px solid var(--folio-rule, #c6cbd1);";
  const matte =
    fi.frame === "matte"
      ? "padding: 8px; background: var(--folio-paper, #ffffff);"
      : "";
  const lift =
    fi.lift === "none"
      ? "box-shadow: none;"
      : fi.lift === "soft"
        ? mode === "dark"
          ? "box-shadow: 0 1px 3px rgba(0, 0, 0, 0.55);"
          : "box-shadow: 0 1px 3px rgba(15, 20, 30, 0.14);"
        : mode === "dark"
          ? "box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6), 0 2px 6px rgba(0, 0, 0, 0.45);"
          : "box-shadow: 0 10px 28px rgba(15, 20, 30, 0.16), 0 2px 6px rgba(15, 20, 30, 0.1);";
  const dress = `
    article.folio-doc:not([slides]) figure.folio-image img {
      box-sizing: border-box;
      border-radius: ${fi.radius};
      ${edge}
      ${matte}
      ${lift}
    }
    /* While cropping, the picture is bare: the drag maps to the
       painted pixels, so a frame or a matte would shift every
       selection by its own thickness. */
    article.folio-doc:not([slides]) figure.folio-image.cropping img {
      border: 0;
      padding: 0;
      border-radius: 0;
      box-shadow: none;
      background: none;
    }`;
  return `${dress}
    ${figurePlacementCss("figure.folio-image", fi)}`;
}

/** Where a figure sits and how wide it is, for one figure selector: a
 *  block in the text (aligned in the measure), or wrapped in it - the
 *  text then keeps `gap` as a gutter down the figure's side. Shared by
 *  images and charts, so both follow the theme's own placement
 *  (docs/specs/themes.md). */
function figurePlacementCss(sel: string, p: FigurePlacement): string {
  const capAlign =
    p.align === "center" ? "center" : p.align === "right" ? "right" : "start";
  const scope = `article.folio-doc:not([slides]) ${sel}`;
  if (p.layout === "float-left" || p.layout === "float-right") {
    const side = p.layout === "float-left" ? "left" : "right";
    const margin =
      side === "left"
        ? `${p.gap} 1.2em ${p.gap} 0`
        : `${p.gap} 0 ${p.gap} 1.2em`;
    return `${scope} {
      float: ${side};
      max-width: ${p.width};
      margin: ${margin};
    }
    ${scope} figcaption {
      text-align: ${capAlign};
    }`;
  }
  const margin =
    p.align === "center"
      ? "margin-left: auto; margin-right: auto;"
      : p.align === "left"
        ? "margin-right: auto;"
        : "margin-left: auto;";
  return `${scope} {
      max-width: ${p.width};
      ${margin}
      margin-top: ${p.gap};
      margin-bottom: ${p.gap};
    }
    ${scope} figcaption {
      text-align: ${capAlign};
    }`;
}

/** The stylesheet for a theme. `widthScale` turns the sheet with the
 *  document's page orientation (pageWidthScale): 1 - the default - is
 *  the theme's own measure, untouched. */
export function themeCss(
  theme: Theme,
  mode: Mode = "light",
  widthScale = 1,
): string {
  return `
    :host {
      display: block;
      ${modeVars(theme, mode)}
    }
    /* Author display rules beat the UA's [hidden] mapping, and the
       host page's guard does not pierce the shadow boundary. */
    [hidden] {
      display: none !important;
    }
    article.folio-doc {
      max-width: ${pageWidthCss(theme.measure, widthScale)};
      margin: 0 auto;
      font-family: ${theme.bodyFont};
      font-size: ${theme.bodySize};
      line-height: ${String(theme.lineHeight)};
      color: var(--folio-ink);
      /* The document OWNS its paper - a PAGE, with its own margins,
         so a tinted or dark paper never runs text into its edge.
         Hosts set the margin and the page's lift on their desk. */
      background: var(--folio-paper);
      padding: var(--folio-page-padding, 0);
      border-radius: var(--folio-page-radius, 0);
      box-shadow: var(--folio-page-shadow, none);
      min-height: var(--folio-page-min-height, 0);
      box-sizing: border-box;
      font-optical-sizing: auto;
      text-rendering: optimizeLegibility;
    }
    /* The page's own top margin is the padding: the first block
       never adds a second one. */
    article.folio-doc > :first-child { margin-top: 0; }
    h1 {
      font-size: ${theme.h1Size};
      line-height: 1.2;
      margin: 1.6em 0 0.6em;
    }
    h2 {
      font-size: ${theme.h2Size};
      line-height: 1.25;
      margin: 1.8em 0 0.5em;
    }
    h3 {
      font-size: ${theme.h3Size};
      line-height: 1.3;
      margin: 1.5em 0 0.4em;
    }
    /* Right-to-left scripts (Arabic, Hebrew, ...) follow their own
       direction: each block's direction and justification derive
       from its first strong character (unicode-bidi: plaintext),
       so an Arabic paragraph right-aligns while the surrounding
       English document is untouched. A direction is typography,
       not content - it lives in the theme, never in the document
       (AGENTS.md #1). */
    article.folio-doc h1,
    article.folio-doc h2,
    article.folio-doc p,
    article.folio-doc li,
    article.folio-doc figcaption,
    article.folio-doc td,
    article.folio-doc th {
      unicode-bidi: plaintext;
      text-align: start;
    }
    ${headingCss(theme)}
    article.folio-doc .folio-table-source {
      text-align: ${theme.captionAlign === "center" ? "center" : "start"};
    }
    article.folio-doc figcaption {
      ${theme.captionAlign === "center" ? "text-align: center;" : ""}
      ${theme.captionItalic ? "font-style: italic;" : ""}
    }
    figure {
      margin: 1.6em 0;
    }
    ${figureImageCss(theme.figureImage, mode)}
    ${figurePlacementCss("figure[data-chart-source]", theme.figureChart)}
    figcaption {
      font-size: 0.85em;
      color: var(--folio-ink-muted, #57606a);
      margin-top: 0.4em;
      text-align: center;
    }
    table.folio-table {
      border-collapse: collapse;
      width: 100%;
      font-variant-numeric: tabular-nums;
    }
    /* A date never breaks across lines (2010-\n01-31). */
    table.folio-table td.date { white-space: nowrap; }
    table.folio-table thead tr { border-top: 2px solid var(--folio-table-rule, #1a1c1e); }
    table.folio-table thead th {
      border-bottom: 1px solid var(--folio-table-rule, #1a1c1e);
      text-align: left;
      /* em, not px: a table shrunk to fit its page (component
         fitTable) tightens its padding with its type. */
      padding: 0.4em 0.65em;
      font-weight: 600;
    }
    table.folio-table tbody tr:last-child td {
      border-bottom: 2px solid var(--folio-table-rule, #1a1c1e);
    }
    table.folio-table td, table.folio-table th { padding: 0.32em 0.65em; }
    table.folio-table td:empty::after {
      content: "\\00a0";
      opacity: 0;
    }
    table.folio-table thead th .unit {
      font-weight: 400;
      font-style: italic;
      font-size: 0.8em;
      color: var(--folio-ink-muted, #57606a);
    }
    table.folio-table thead th .name { user-select: text; }
    /* The header highlight is the CELL's, exactly like a data
       cell: the blue wash and the faint inner border fill the
       whole th - never a box hugging the text. Hover follows the
       name only (the unit is not an editing affordance). */
    table.folio-table thead th:has(.name:hover) {
      background: rgba(76, 110, 245, 0.05);
    }
    table.folio-table thead th.editing {
      outline: none;
      background: rgba(76, 110, 245, 0.07);
      box-shadow: inset 0 0 0 1px rgba(76, 110, 245, 0.25);
    }
    table.folio-table thead th .name:focus { outline: none; }
    /* While the name is edited the th is all name: the unit hides
       and the span fills the cell, so renaming feels like editing
       any other cell. */
    table.folio-table thead th.editing .unit { display: none; }
    table.folio-table thead th.editing .name { display: block; }
    .folio-table-error {
      color: var(--folio-unit, #9a6700);
      font-size: 0.9em;
      padding: 6px 2px;
    }
    .folio-table-error[title] { cursor: pointer; }
    .folio-table-error[title]:hover { text-decoration: underline; }
    /* The derived totals row (spec: docs/specs/table-totals.md). */
    table.folio-table tfoot tr.folio-totals td {
      border-top: 2px solid var(--folio-table-rule, currentColor);
      font-weight: 600;
    }
    /* Select-column chips and the in-cell control pop (specs:
       select-columns.md, date-column-controls.md). */
    table.folio-table td.folio-control-cell { white-space: nowrap; }
    .folio-chip {
      display: inline-block;
      padding: 0 8px;
      border-radius: 999px;
      font-size: 0.85em;
      line-height: 1.6;
      color: color-mix(in srgb, hsl(var(--chip-hue) 65% 45%) 55%, var(--folio-ink, #1a1c1e));
      background: color-mix(in srgb, hsl(var(--chip-hue) 70% 55%) 22%, var(--folio-paper, #ffffff));
      border: 1px solid color-mix(in srgb, hsl(var(--chip-hue) 70% 55%) 45%, transparent);
    }
    .folio-chip-error {
      color: var(--folio-error, #b42318);
      background: color-mix(in srgb, var(--folio-error, #b42318) 14%, var(--folio-paper, #ffffff));
      border-color: var(--folio-error, #b42318);
    }
    /* A single-select chip mid-edit IS the dropdown: a <select>
       wearing the chip's own pill and hue, with a caret (spec:
       select-columns.md) - not a detached list below the cell. */
    .folio-chip-open {
      position: relative;
      display: inline-flex;
      align-items: center;
      max-width: 100%;
    }
    select.folio-chip.folio-chip-select {
      appearance: none;
      -webkit-appearance: none;
      cursor: pointer;
      padding-right: 18px;
      max-width: 100%;
      font-family: inherit;
      font-weight: inherit;
      height: auto;
      min-height: 0;
    }
    .folio-chip-caret {
      position: absolute;
      right: 6px;
      pointer-events: none;
      font-size: 0.7em;
      opacity: 0.75;
    }
    /* Bundled proofing marks (spec: docs/specs/spellcheck-grammar.md):
       the spans the spell/grammar/validation passes wrap around
       flagged words. They never reach the model (unknown spans unwrap
       on sync) and never print. */
    .folio-misspelled {
      text-decoration-line: underline;
      text-decoration-style: wavy;
      text-decoration-color: var(--folio-error, #b42318);
      text-decoration-thickness: 1px;
      text-underline-offset: 2px;
    }
    .folio-grammar {
      text-decoration-line: underline;
      text-decoration-style: wavy;
      text-decoration-color: var(--folio-accent, #1f3fbf);
      text-decoration-thickness: 1px;
      text-underline-offset: 2px;
    }
    /* A typed table cell whose value the column's type rejects: a
       double underline in the error colour - distinct from the wavy
       spelling squiggle, since this is a hard type error, not a
       maybe-misspelled word. */
    .folio-invalid {
      text-decoration-line: underline;
      text-decoration-style: double;
      text-decoration-color: var(--folio-error, #b42318);
      text-decoration-thickness: 1px;
      text-underline-offset: 2px;
    }
    @media print {
      .folio-misspelled,
      .folio-grammar,
      .folio-invalid { text-decoration: none; }
    }
    .folio-cell-pop,
    .folio-cal-pop {
      position: absolute;
      top: 100%;
      left: 0;
      z-index: 60;
      min-width: 150px;
      padding: 6px;
      border-radius: 8px;
      background: var(--folio-paper, #ffffff);
      border: 1px solid var(--folio-rule-strong, currentColor);
      box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    /* The in-cell calendar (spec: date-column-controls.md): a
       month grid pop at the cell - today ringed, the current value
       filled. Own calendar, so it looks and behaves the same in every
       browser (the native showPicker is not reliable everywhere). */
    .folio-cal-pop { min-width: 224px; user-select: none; }
    .folio-cal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      margin-bottom: 4px;
    }
    .folio-cal-title {
      font-weight: 600;
      font-size: 12px;
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-cal-nav {
      border: none;
      background: none;
      cursor: pointer;
      font-size: 14px;
      line-height: 1;
      padding: 3px 8px;
      border-radius: 6px;
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-cal-nav:hover { background: var(--folio-tint, #f0f2f5); }
    .folio-cal-grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 2px;
    }
    .folio-cal-wd {
      font-size: 10px;
      color: var(--folio-ink-muted, #57606a);
      text-align: center;
      padding: 2px 0;
    }
    .folio-cal-day {
      border: none;
      background: none;
      cursor: pointer;
      border-radius: 6px;
      padding: 4px 0;
      font-size: 12px;
      text-align: center;
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-cal-day:hover { background: var(--folio-tint, #f0f2f5); }
    .folio-cal-day:focus-visible {
      outline: 2px solid var(--folio-focus, #1f3fbf);
      outline-offset: -1px;
    }
    .folio-cal-day.today {
      box-shadow: inset 0 0 0 1px var(--folio-accent, #1f3fbf);
    }
    .folio-cal-day.selected {
      background: var(--folio-accent, #1f3fbf);
      color: #ffffff;
    }
    .folio-cal-time {
      margin-top: 6px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .folio-cell-input {
      font: inherit;
      color: var(--folio-ink, #1a1c1e);
      background: var(--folio-paper, #ffffff);
      border: 1px solid var(--folio-rule, #d0d4da);
      border-radius: 6px;
      padding: 2px 6px;
      width: 100%;
    }
    .folio-cell-opt {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 2px 4px;
      border-radius: 4px;
      cursor: pointer;
    }
    .folio-cell-opt:hover { background: var(--folio-tint, #f0f2f5); }
    .folio-cell-done {
      margin-top: 4px;
      align-self: flex-end;
    }
    /* The calendar button inside date/datetime cells - in the
       document table and in the dataset browser sheet (spec:
       date-column-controls.md): quiet until the cell is hovered. */
    table.folio-table td .folio-date-btn,
    .folio-ds-cell .folio-date-btn {
      visibility: hidden;
      border: none;
      background: none;
      padding: 0 2px;
      margin-left: 2px;
      cursor: pointer;
      color: var(--folio-ink-muted, #57606a);
      vertical-align: baseline;
    }
    table.folio-table td:hover .folio-date-btn,
    table.folio-table td:focus-within .folio-date-btn,
    .folio-ds-cell:hover .folio-date-btn,
    .folio-ds-cell:focus-within .folio-date-btn {
      visibility: visible;
    }
    /* Cross-filter chips above linked charts (spec:
       docs/specs/cross-filtering.md). */
    .crossfilter-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      padding: 2px 0;
    }
    .crossfilter-chips[hidden] { display: none; }
    .xf-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 0 6px 0 10px;
      border-radius: 999px;
      font-size: 0.8em;
      line-height: 1.7;
      color: var(--folio-ink, #1a1c1e);
      background: var(--folio-tint, #eef0f3);
      border: 1px solid var(--folio-rule, #d0d4da);
      cursor: pointer;
    }
    .xf-chip:hover { border-color: var(--folio-accent, #2b5d94); }
    .xf-x { font-weight: 700; }
    table.folio-table tfoot tr.folio-totals td.folio-total-label {
      color: var(--folio-ink-muted);
      font-weight: 600;
    }
    ${tableCss(theme.tableStyle, mode)}
    ${
      theme.pageBreakH1
        ? `@media print { article.folio-doc > h1:not(:first-child) { break-before: page; page-break-before: always; } }`
        : ""
    }
    ${
      theme.pageBreakH2
        ? `@media print { article.folio-doc > h2:not(:first-child) { break-before: page; page-break-before: always; } }`
        : ""
    }
    ${slideCss(theme, mode)}
    ${flashcardCss(theme, mode)}
    /* Numbers right-align (ADR-0002, derived from the column type).
       Specific enough to beat the bidi rule's text-align: start. */
    article.folio-doc td.num,
    article.folio-doc th.num { text-align: right; }
    article.folio-doc td.align-center,
    article.folio-doc th.align-center { text-align: center; }
    /* The table bar names the table's kind (spec: simple-tables.md). */
    .folio-inspector .insp-kind {
      flex: none;
      font-weight: 600;
      color: var(--folio-ink-muted);
      padding: 0 4px;
      white-space: nowrap;
    }
    /* "visible" checkbox: hide a column from the rendered table only. */
    .folio-inspector .insp-vis {
      flex: none;
      display: flex;
      align-items: center;
      gap: 3px;
      font-size: 12px;
      color: var(--folio-ink-muted);
      white-space: nowrap;
      cursor: pointer;
    }
    .folio-inspector .insp-convert {
      flex: none;
      margin-left: auto;
    }
    .folio-inspector .insp-convert.blocked {
      opacity: 0.6;
    }
    .folio-inspector .insp-chart {
      flex: none;
    }
    .folio-inspector .insp-hint {
      align-self: center;
      color: var(--folio-ink-muted);
      font-size: 12px;
    }
    .folio-inspector .insp-note {
      flex-basis: 100%;
      color: var(--folio-unit);
      font-size: 12px;
    }
    /* A table bar wraps rather than running past the page. */
    figure[data-table-kind] > .folio-inspector { flex-wrap: wrap; }
    .folio-table-scroll {
      overflow-x: auto;
      overscroll-behavior-x: contain;
    }
    /* Long numbers never wrap mid-value; the scroller takes the
       width instead. */
    table.folio-table td.num { white-space: nowrap; }
    td.folio-formula {
      font-feature-settings: "tnum";
      color: var(--folio-ink-muted, #57606a);
      cursor: default;
    }
    pre.folio-code {
      font-family: ${theme.monoFont};
      font-size: 0.86em;
      background: var(--folio-surface, #f6f8fa);
      border: 1px solid var(--folio-rule, #c4c6cf);
      border-radius: 6px;
      padding: 12px 14px;
      white-space: pre-wrap;
      overflow-wrap: break-word;
      margin: 0.9em 0;
    }
    pre.folio-code code {
      background: transparent;
      padding: 0;
      border-radius: 0;
    }
    figure.folio-diagram {
      margin: 0.9em 0;
      padding: 12px;
      border: 1px dashed var(--folio-rule);
      border-radius: 6px;
    }
    figure.folio-diagram:focus {
      outline: 2px solid var(--folio-focus, #1f3fbf);
      border-style: solid;
    }
    /* The bar is a chip in the main toolbar's language (spec:
       docs/specs/toolbar.md): a 1px rule-strong border, 8px radius,
       one 28px control height - the same shapes the header uses. */
    .folio-inspector {
      display: flex;
      gap: 8px;
      align-items: center;
      padding: 4px 8px;
      margin-bottom: 8px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 8px;
      background: var(--folio-surface-2, #fafbfc);
      box-shadow:
        0 1px 2px rgba(0, 0, 0, 0.05),
        0 4px 14px rgba(0, 0, 0, 0.06);
      font-family: system-ui, sans-serif;
      font-size: 12px;
    }
    /* Labelled fields (the chart bar): label over control, wrapping. */
    .folio-inspector.labelled-bar {
      flex-wrap: wrap;
      align-items: flex-end;
      row-gap: 6px;
    }
    /* Crop mode appends zoom + Apply + Cancel: let them wrap onto a
       second row instead of overflowing the bar's right edge. */
    .folio-inspector.cropping {
      flex-wrap: wrap;
      row-gap: 6px;
    }
    .folio-inspector .insp-field {
      display: flex;
      flex-direction: column;
      gap: 2px;
      flex: 1 1 110px;
      min-width: 0;
    }
    .folio-inspector .insp-field > select,
    .folio-inspector .insp-field > input {
      width: 100%;
      box-sizing: border-box;
    }
    .folio-inspector .insp-label {
      font-size: 10.5px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--folio-ink-muted);
    }
    .folio-inspector select,
    .folio-inspector input:not([type="checkbox"]) {
      /* No font shorthand here: it would reset font-style and
         outrank .insp-unit's italic (specificity (0,2,1) beats
         (0,2,0)). */
      font-family: inherit;
      font-size: 12px;
      height: 28px;
      box-sizing: border-box;
      padding: 2px 8px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-inspector input[type="checkbox"] {
      width: 14px;
      height: 14px;
      accent-color: var(--folio-accent, #1f3fbf);
      margin: 0;
    }
    .folio-inspector select:hover,
    .folio-inspector input:not([type="checkbox"]):hover {
      border-color: var(--folio-ink-muted, #57606a);
    }
    .folio-inspector select:focus-visible,
    .folio-inspector input:focus-visible {
      outline: 2px solid var(--folio-focus, #1f3fbf);
      outline-offset: 1px;
    }
    .folio-inspector input:disabled {
      opacity: 0.55;
    }
    /* Every button in a bar: one 28px height, 6px radius, bordered
       chip - the toolbar's standalone-button shape. */
    .folio-inspector button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font: inherit;
      font-size: 12px;
      height: 28px;
      box-sizing: border-box;
      padding: 0 10px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
      cursor: pointer;
      white-space: nowrap;
    }
    .folio-inspector button svg {
      width: 14px;
      height: 14px;
      flex: none;
    }
    /* A group of related controls (the table bar's formatting
       options) sits in one toolbar-style box: border, 8px radius,
       tight padding - the header's group shape. */
    .folio-inspector .insp-group {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 3px 4px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-left: 3px solid var(--folio-accent, #1f3fbf);
      border-radius: 8px;
      background: var(--folio-input-bg, #ffffff);
      /* The group must never push the bar (or the page) wider than
         the figure: shrink below min-content and wrap the column
         controls inside the box instead of overflowing. */
      min-width: 0;
      flex-wrap: wrap;
      row-gap: 4px;
    }
    /* The picker at the group's left edge is the "name box": bold,
       borderless on the group's own background. */
    .folio-inspector .insp-group .insp-col {
      font-weight: 600;
      border-color: transparent;
      background: transparent;
    }
    /* The inspected column lights up in the table while its bar is
       open (spec: docs/specs/table-inspector.md): the header in the
       accent with an accent underline, the cells on the tint - like
       Excel's selected column. :has() ties it to the bar's being
       visible, so no cleanup is needed when the bar hides. */
    ${Array.from({ length: 41 }, (_, c) => {
      // While the morph is on, the bar lives in the host's sub-bar
      // slot (docs/design/sub-bar-figure-context.md), not in the
      // figure: the .insp-slotted class carries the highlight.
      const sel = `figure[data-insp-col="${String(c)}"]:has(> .folio-inspector:not([hidden])), figure[data-insp-col="${String(c)}"].insp-slotted`;
      // The header keeps its own ink (an accent-colored label fails
      // contrast on some themes' banded headers): an accent ring
      // plus underline instead; the cells take the tint.
      return `${sel} th[data-col-index="${String(c)}"] { box-shadow: inset 0 0 0 1.5px var(--folio-accent, #1f3fbf), inset 0 -2px 0 var(--folio-accent, #1f3fbf); }
    ${sel} td[data-col-index="${String(c)}"] { background: var(--folio-tint); }`;
    }).join("\n    ")}
    /* The bar's rows are scoped, not accidental wraps: row 1 is
       table-level (identity, actions, Rows, Chart it); the caption,
       the column group box and the ƒx row follow as their own lines.
       Row 1 is kept to one line on a normal page: the kind label
       truncates (its title carries the full id) and Rows + Chart it
       sit in a pair that wraps as one unit - never "Chart it" alone. */
    .folio-inspector .insp-table-row {
      flex-basis: 100%;
      /* min-width: 0 lets the row shrink to the bar's width so its
         own overflow-x scroll works - otherwise the nowrap row's
         min-content width pushes the whole bar (and figure) wide. */
      min-width: 0;
      display: flex;
      /* One line, always: the controls scroll sideways rather than
         wrapping when the table (and so the bar) is narrow or the
         platform's fonts run wide - a wrapped "Chart it" alone was
         unreadable. */
      flex-wrap: nowrap;
      overflow-x: auto;
      align-items: center;
      gap: 6px;
    }
    .folio-inspector .insp-kind {
      max-width: 90px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .folio-inspector .insp-pair {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: none;
    }
    /* The caption gets its own full-width line under the row-1
       controls - a table's title is not a cramped side field. */
    .folio-inspector .insp-cap-row {
      flex-basis: 100%;
      display: flex;
    }
    .folio-inspector .insp-cap-row .insp-caption {
      flex: 1;
      width: 100%;
    }
    .folio-inspector .insp-group {
      flex-basis: 100%;
    }
    /* The formula bar: a full-width row under the column group, its
       textarea tall enough to edit a long expression (Excel's
       formula bar, in the bar) - same accent left edge as the group
       above it, so the two read as one column editor. */
    .folio-inspector .insp-fx-row {
      flex-basis: 100%;
      display: flex;
      align-items: flex-start;
      gap: 6px;
      border-left: 3px solid var(--folio-accent, #1f3fbf);
      padding-left: 5px;
    }
    .folio-inspector textarea {
      font: inherit;
      font-size: 12px;
      box-sizing: border-box;
      padding: 4px 8px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-inspector textarea:hover {
      border-color: var(--folio-ink-muted, #57606a);
    }
    .folio-inspector textarea:focus-visible {
      outline: 2px solid var(--folio-focus, #1f3fbf);
      outline-offset: 1px;
    }
    .folio-inspector textarea:disabled {
      opacity: 0.55;
    }
    .folio-inspector .insp-expr {
      flex: 1;
      width: 100%;
      min-width: 0;
      min-height: 2.8em;
      resize: vertical;
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
      line-height: 1.4;
    }
    .folio-inspector button:hover:not(:disabled) {
      background: var(--folio-hover, #f3f4f6);
    }
    .folio-inspector button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    /* The chart bar's segmented type picker: icon buttons at the
       same 28px height, the active type ringed in the accent. */
    .folio-inspector .insp-seg {
      display: flex;
      gap: 2px;
      align-items: center;
    }
    .folio-inspector .insp-seg .insp-type-btn {
      width: 30px;
      padding: 0;
      display: grid;
      place-items: center;
      border-color: transparent;
      background: transparent;
      color: var(--folio-ink-muted, #57606a);
    }
    .folio-inspector .insp-seg .insp-type-btn svg {
      width: 16px;
      height: 16px;
      display: block;
    }
    .folio-inspector .insp-seg .insp-type-btn:hover:not(:disabled) {
      background: var(--folio-hover, #f3f4f6);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-inspector .insp-seg .insp-type-btn[aria-pressed="true"] {
      background: var(--folio-tint);
      color: var(--folio-accent);
      border-color: var(--folio-accent);
    }
    .folio-inspector .insp-unit {
      font-style: italic;
      width: 5em;
    }
    /* The select-column extras (options list + multi checkbox) sit
       inline in the column group; the options input is a compact
       field that can shrink inside a narrow bar. */
    .folio-inspector .insp-select-opts {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }
    .folio-inspector .insp-options {
      width: 12ch;
      min-width: 0;
    }
    .folio-inspector .insp-multi {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      white-space: nowrap;
      font-size: 12px;
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-inspector .insp-source-text {
      flex: 1;
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
      resize: vertical;
      min-height: 3em;
      box-sizing: border-box;
    }
    .folio-inspector .insp-select,
    .folio-inspector .insp-filter,
    .folio-inspector .insp-caption {
      flex: 1;
      min-width: 60px;
    }
    .folio-inspector .insp-fx {
      font-style: italic;
      color: var(--folio-ink-muted, #57606a);
      flex: none;
      padding-top: 6px;
    }
    /* --- Table viewport status line (windowed tables) --- */
    .folio-table-more {
      font-size: 0.8em;
      color: var(--folio-ink-muted, #57606a);
      margin-top: 0.35em;
      display: flex;
      gap: 10px;
      align-items: center;
    }
    .folio-table-more .ds-open {
      font: inherit;
      font-size: 0.95em;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      background: var(--folio-input-bg, #ffffff);
      border-radius: 5px;
      padding: 1px 8px;
      cursor: pointer;
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-table-more .ds-open:hover { background: var(--folio-hover, #f3f4f6); }
    .folio-inspector .insp-dataset {
      flex: none;
      padding: 0 8px;
      line-height: 1.4;
    }

    /* --- Dataset browser: a full-bleed spreadsheet surface on the
         document's paper (spec: docs/specs/dataset-browser.md). No
         card edge, no desk, no backdrop - toolbar, formula bar, then
         the grid with a row-number gutter. Chrome (toolbar, gutter,
         header row) sits on the surface tint; the grid sits on paper
         with light gridlines, like a sheet. --- */
    .folio-ds-overlay {
      position: fixed;
      inset: 0;
      z-index: 200;
      background: var(--folio-paper, #ffffff);
      display: flex;
      overflow: hidden;
    }
    .folio-ds-overlay[hidden] { display: none; }
    .folio-ds-panel {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--folio-paper, #ffffff);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-ds-head {
      flex: none;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      background: var(--folio-surface, #f6f8fa);
      border-bottom: 1px solid var(--folio-rule-strong, #d0d7de);
    }
    .folio-ds-id {
      display: flex;
      align-items: baseline;
      gap: 8px;
      min-width: 0;
      flex: none;
    }
    .folio-ds-title {
      font-weight: 600;
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
      font-size: 13px;
      color: var(--folio-heading, var(--folio-ink, #1a1c1e));
      white-space: nowrap;
    }
    .folio-ds-where {
      font-size: 12px;
      color: var(--folio-ink-muted, #57606a);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .folio-ds-filter {
      flex: 1;
      min-width: 120px;
      font: inherit;
      font-size: 13px;
      padding: 5px 9px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
    }
    .folio-ds-filter:focus {
      outline: none;
      border-color: var(--folio-accent, #1f3fbf);
      box-shadow: 0 0 0 3px
        color-mix(in srgb, var(--folio-accent, #1f3fbf) 25%, transparent);
    }
    .folio-ds-count {
      font-size: 12px;
      color: var(--folio-ink-muted, #57606a);
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    /* Window chrome, not a web "back" link: an icon-only close at the
       toolbar's far right. Esc does the same. */
    .folio-ds-done {
      flex: none;
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      font-size: 15px;
      line-height: 1;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: var(--folio-ink-muted, #57606a);
      cursor: pointer;
    }
    .folio-ds-done:hover {
      background: var(--folio-hover, #f3f4f6);
      color: var(--folio-ink, #1a1c1e);
    }
    /* The formula bar: name box (cell ref), ƒx, the selected cell's
       content - its formula for computed columns. */
    .folio-ds-fbar {
      flex: none;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 12px;
      background: var(--folio-surface, #f6f8fa);
      border-bottom: 1px solid var(--folio-rule, #c4c6cf);
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
      font-size: 12.5px;
    }
    .folio-ds-ref {
      min-width: 64px;
      padding: 2px 8px;
      background: var(--folio-input-bg, #ffffff);
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 4px;
      text-align: center;
      white-space: nowrap;
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-ds-fx {
      color: var(--folio-ink-muted, #57606a);
      font-style: italic;
      user-select: none;
    }
    .folio-ds-fxcontent {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-ds-grid {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      position: relative;
      font-variant-numeric: tabular-nums;
    }
    .folio-ds-canvas { position: relative; }
    .folio-ds-header {
      position: sticky;
      top: 0;
      z-index: 2;
      display: grid;
      height: 36px;
      background: var(--folio-surface, #f6f8fa);
      border-bottom: 1px solid var(--folio-rule-strong, #d0d7de);
    }
    .folio-ds-gutterhead {
      position: sticky;
      left: 0;
      z-index: 3;
      background: var(--folio-surface, #f6f8fa);
      border-right: 1px solid var(--folio-rule-strong, #d0d7de);
    }
    .folio-ds-hcell {
      display: flex;
      align-items: center;
      padding: 0 12px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: var(--folio-ink, #1a1c1e);
      cursor: pointer;
      border-right: 1px solid var(--folio-rule, #c4c6cf);
      user-select: none;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .folio-ds-hcell:hover { background: var(--folio-hover, #eceff2); }
    .folio-ds-hcell.sorted { color: var(--folio-accent, #1f3fbf); }
    .folio-ds-row {
      position: absolute;
      left: 0;
      right: 0;
      height: 32px;
      display: grid;
      border-bottom: 1px solid var(--folio-rule, #eef0f3);
      background: var(--folio-paper, #ffffff);
    }
    .folio-ds-gutter {
      position: sticky;
      left: 0;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      padding: 0 8px;
      font-size: 11px;
      color: var(--folio-ink-muted, #57606a);
      background: var(--folio-surface, #f6f8fa);
      border-right: 1px solid var(--folio-rule-strong, #d0d7de);
      user-select: none;
    }
    .folio-ds-cell {
      display: flex;
      align-items: center;
      padding: 0 12px;
      font-size: 13.5px;
      border-right: 1px solid var(--folio-rule, #eef0f3);
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .folio-ds-cell.selected {
      box-shadow: inset 0 0 0 2px var(--folio-accent, #1f3fbf);
      background: color-mix(
        in srgb,
        var(--folio-accent, #1f3fbf) 8%,
        var(--folio-paper, #ffffff)
      );
    }
    .folio-ds-cell.num { justify-content: flex-end; }
    .folio-ds-cell:not(.computed):not(.selected):hover {
      background: var(--folio-hover, #f3f4f6);
      cursor: text;
    }
    /* Select-chip cells open a dropdown, they are not typed into. */
    .folio-ds-cell.folio-control-cell:not(.selected):hover {
      cursor: pointer;
    }
    .folio-ds-cell.computed { color: var(--folio-ink-muted, #57606a); }
    .folio-ds-edit {
      font: inherit;
      font-size: 13.5px;
      width: 100%;
      border: none;
      outline: none;
      padding: 0;
      background: transparent;
      color: inherit;
    }

    /* --- The full-screen drawing app: a full-bleed surface on the
         document's paper (spec: docs/specs/svg-app.md), mirroring the
         dataset browser. Toolbar rows on the surface tint, the canvas
         on paper, the panel at the right. No card, no desk, no
         backdrop. --- */
    /* The drawing app's right-click menu: the document menu's own
       language, a little tighter, and above the app's panel. */
    .folio-app-menu {
      min-width: 210px;
      z-index: 320;
    }
    .folio-svgapp-overlay {
      position: fixed;
      inset: 0;
      z-index: 200;
      background: var(--folio-paper, #ffffff);
      display: flex;
      overflow: hidden;
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-svgapp-overlay[hidden] { display: none; }
    .folio-svgapp-overlay:focus { outline: none; }
    .folio-svgapp-panel {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--folio-paper, #ffffff);
    }
    .folio-svgapp-head {
      flex: none;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding: 6px 12px;
      background: var(--folio-surface, #f6f8fa);
      border-bottom: 1px solid var(--folio-rule-strong, #d0d7de);
    }
    .folio-svgapp-id {
      display: flex;
      align-items: baseline;
      gap: 8px;
      min-width: 0;
      flex: none;
    }
    .folio-svgapp-title {
      font-weight: 600;
      font-size: 13px;
      color: var(--folio-heading, var(--folio-ink, #1a1c1e));
      white-space: nowrap;
    }
    .folio-svgapp-where {
      font-size: 12px;
      color: var(--folio-ink-muted, #57606a);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .folio-svgapp-tools,
    .folio-svgapp-zoom,
    .folio-svgapp-zorder,
    .folio-svgapp-hist {
      display: flex;
      align-items: center;
      gap: 2px;
      flex: none;
    }
    .folio-svgapp-tool:disabled {
      opacity: 0.35;
      cursor: default;
    }
    .folio-svgapp-tool:disabled:hover {
      background: transparent;
      color: var(--folio-ink-muted, #57606a);
    }
    .folio-svgapp-tool {
      width: 30px;
      height: 30px;
      display: grid;
      place-items: center;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--folio-ink-muted, #57606a);
      cursor: pointer;
      padding: 0;
    }
    .folio-svgapp-tool:hover {
      background: var(--folio-hover, #eceff2);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-svgapp-tool.on {
      background: var(--folio-accent-soft, rgba(31, 63, 191, 0.12));
      border-color: var(--folio-accent, #1f3fbf);
      color: var(--folio-accent, #1f3fbf);
    }
    .folio-svgapp-zbtn {
      min-width: 28px;
      height: 28px;
      padding: 0 6px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--folio-ink-muted, #57606a);
      font-family: inherit;
      font-size: 13px;
      cursor: pointer;
    }
    .folio-svgapp-zbtn:hover {
      background: var(--folio-hover, #eceff2);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-svgapp-zoomval {
      min-width: 44px;
      text-align: center;
      font-size: 12px;
      color: var(--folio-ink-muted, #57606a);
      font-variant-numeric: tabular-nums;
    }
    .folio-svgapp-done {
      flex: none;
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      font-size: 15px;
      line-height: 1;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: var(--folio-ink-muted, #57606a);
      cursor: pointer;
      margin-left: auto;
    }
    .folio-svgapp-done:hover {
      background: var(--folio-hover, #f3f4f6);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-svgapp-body {
      flex: 1;
      min-height: 0;
      display: flex;
      overflow: hidden;
    }
    .folio-svgapp-viewport {
      flex: 1;
      min-width: 0;
      position: relative;
      overflow: hidden;
      background:
        repeating-conic-gradient(var(--folio-rule, #eef0f3) 0% 25%, transparent 0% 50%) 0 0 / 24px 24px,
        var(--folio-paper, #ffffff);
    }
    .folio-svgapp-canvas {
      position: absolute;
      box-shadow: 0 0 0 1px var(--folio-rule-strong, #d0d7de);
      background: var(--folio-paper, #ffffff);
    }
    .folio-svgapp-marquee {
      fill: color-mix(in srgb, var(--folio-accent, #1f3fbf) 12%, transparent);
      stroke: var(--folio-accent, #1f3fbf);
      stroke-width: 1;
      stroke-dasharray: 4 3;
      pointer-events: none;
    }
    .folio-svgapp-side {
      flex: none;
      width: 208px;
      overflow-y: auto;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      background: var(--folio-surface, #f6f8fa);
      border-left: 1px solid var(--folio-rule-strong, #d0d7de);
      font-size: 12.5px;
    }
    .folio-svgapp-paint {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
    }
    .folio-svgapp-plabel {
      width: 100%;
      font-weight: 600;
      font-size: 11.5px;
      letter-spacing: 0.02em;
      color: var(--folio-ink-muted, #57606a);
    }
    .folio-svgapp-side .svg-swatch.on {
      outline: 2px solid var(--folio-accent, #1f3fbf);
      outline-offset: 1px;
    }
    .folio-svgapp-fill-color,
    .folio-svgapp-stroke-color {
      width: 30px;
      height: 26px;
      padding: 1px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      cursor: pointer;
    }
    .folio-svgapp-width {
      width: 64px;
      font-family: inherit;
      font-size: 12.5px;
      padding: 4px 6px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-svgapp-gradbtn,
    .folio-svgapp-combinebtn {
      font-family: inherit;
      font-size: 12px;
      padding: 4px 8px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
      cursor: pointer;
    }
    .folio-svgapp-gradbtn:hover,
    .folio-svgapp-combinebtn:hover {
      background: var(--folio-hover, #eceff2);
    }
    .folio-svgapp-fill-color2 {
      width: 30px;
      height: 26px;
      padding: 1px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      cursor: pointer;
    }
    .folio-svgapp-marker {
      font-family: inherit;
      font-size: 12.5px;
      padding: 3px 4px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-svgapp-combine {
      gap: 6px;
    }
    .folio-svgapp-transform {
      gap: 6px;
      border-top: 1px solid var(--folio-rule, #c4c6cf);
      padding-top: 8px;
    }
    /* The rotate/flip buttons are the bar's, shared: icon-sized in
       both homes (the bar's base button rule already sizes them). */
    .folio-svgapp-transform .svg-tool {
      flex: none;
      display: inline-flex;
      align-items: center;
      height: 26px;
      padding: 0 7px;
      line-height: 0;
      font-family: inherit;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
      cursor: pointer;
    }
    .folio-svgapp-transform .svg-tool:hover {
      background: var(--folio-hover, #eceff2);
    }
    .folio-svgapp-transform .svg-tool svg {
      width: 14px;
      height: 14px;
      display: block;
    }
    .folio-svgapp-text-input {
      position: absolute;
      z-index: 5;
      border: 1px solid var(--folio-accent, #1f3fbf);
      border-radius: 4px;
      padding: 1px 4px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
      font-family: inherit;
    }
    .folio-svgapp-status {
      flex: none;
      padding: 4px 12px;
      font-size: 12px;
      color: var(--folio-ink-muted, #57606a);
      background: var(--folio-surface, #f6f8fa);
      border-top: 1px solid var(--folio-rule, #c4c6cf);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    figure.folio-image {
      margin: 1.2em 0;
      user-select: none;
      position: relative;
    }
    figure.folio-image img {
      display: block;
      max-width: 100%;
      height: auto;
      margin: 0 auto;
    }
    figure.folio-image:focus {
      outline: 2px solid var(--folio-focus, #1f3fbf);
    }
    figure.folio-image .folio-crop-stage {
      overflow: auto;
      max-height: 70vh;
      position: relative;
      border: 1px dashed var(--folio-focus, #1f3fbf);
    }
    figure.folio-image .folio-crop-overlay {
      position: absolute;
      left: 0;
      top: 0;
      cursor: crosshair;
      background: rgba(0, 0, 0, 0.25);
      touch-action: none;
    }
    figure.folio-image .folio-crop-rect {
      position: absolute;
      border: 2px solid var(--accent, #4c6ef5);
      background: rgba(76, 110, 245, 0.15);
      box-sizing: border-box;
      pointer-events: none;
    }
    /* Grabable handles on the crop rect: corners resize, centre moves.
       The rect itself is pointer-events: none, so handles opt back in. */
    figure.folio-image .folio-crop-rect .folio-crop-handle {
      position: absolute;
      width: 12px;
      height: 12px;
      box-sizing: border-box;
      background: var(--folio-paper, #ffffff);
      border: 2px solid var(--accent, #4c6ef5);
      border-radius: 3px;
      pointer-events: auto;
    }
    figure.folio-image .folio-crop-h-nw {
      left: -6px;
      top: -6px;
      cursor: nwse-resize;
    }
    figure.folio-image .folio-crop-h-ne {
      right: -6px;
      top: -6px;
      cursor: nesw-resize;
    }
    figure.folio-image .folio-crop-h-sw {
      left: -6px;
      bottom: -6px;
      cursor: nesw-resize;
    }
    figure.folio-image .folio-crop-h-se {
      right: -6px;
      bottom: -6px;
      cursor: nwse-resize;
    }
    figure.folio-image .folio-crop-h-move {
      left: 50%;
      top: 50%;
      width: 14px;
      height: 14px;
      transform: translate(-50%, -50%);
      border-radius: 50%;
      cursor: move;
    }
    .folio-inspector .insp-zoom {
      width: 90px;
    }
    figure.folio-audio {
      margin: 1.2em 0;
      user-select: none;
    }
    figure.folio-audio .folio-audio-label {
      font-size: 12px;
      color: var(--folio-ink-muted, #6b7280);
      padding: 1px 1px 6px;
      user-select: none;
    }
    /* folio's own audio player (mock-ups: docs/mockups/audio-player/):
       a theme-styled card over a hidden <audio> engine. All colors
       come from the existing --folio-* vars; the density tier
       (card/strip/chip) is set from the container width. */
    figure.folio-audio .folio-audio-player {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: var(--folio-tint, #f4f3f7);
      border: 1px solid var(--folio-hairline, #c4c6cf);
      border-radius: 12px;
      padding: 12px 14px;
      user-select: none;
      font-family: system-ui, sans-serif;
      font-size: 12px;
      color: var(--folio-ink, #1a1c1e);
    }
    figure.folio-audio .folio-audio-engine {
      display: none;
    }
    figure.folio-audio .ap-main {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    figure.folio-audio .ap-play {
      flex: none;
      width: 46px;
      height: 46px;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: var(--folio-accent, #022448);
      color: var(--folio-paper, #ffffff);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    figure.folio-audio .ap-play:hover {
      opacity: 0.9;
    }
    figure.folio-audio .ap-play:focus-visible,
    figure.folio-audio .ap-speed:focus-visible,
    figure.folio-audio .ap-wave:focus-visible,
    figure.folio-audio .ap-more button:focus-visible,
    figure.folio-audio .ap-speed-opt:focus-visible {
      outline: 2px solid var(--folio-focus, #1f3fbf);
      outline-offset: 2px;
    }
    figure.folio-audio .ap-wave {
      flex: 1;
      min-width: 0;
      height: 40px;
      position: relative;
      cursor: pointer;
      touch-action: none;
    }
    figure.folio-audio .ap-wave-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    figure.folio-audio .ap-bar {
      fill: var(--folio-ink-muted, #5c636b);
      opacity: 0.45;
    }
    figure.folio-audio .ap-bar.on {
      fill: var(--folio-accent, #022448);
      opacity: 1;
    }
    figure.folio-audio .ap-head {
      fill: var(--folio-accent, #022448);
    }
    figure.folio-audio .ap-track {
      display: none;
      position: absolute;
      left: 0;
      right: 0;
      top: 50%;
      height: 5px;
      margin-top: -2.5px;
      border-radius: 3px;
      background: color-mix(in srgb, var(--folio-ink-muted, #5c636b) 35%, var(--folio-paper, #ffffff));
    }
    figure.folio-audio .ap-track-fill {
      height: 100%;
      width: 0;
      border-radius: 3px;
      background: var(--folio-accent, #022448);
    }
    /* No decodable peaks (external URL): a plain progress track. */
    figure.folio-audio .folio-audio-player[data-peaks="none"] .ap-wave-svg {
      display: none;
    }
    figure.folio-audio .folio-audio-player[data-peaks="none"] .ap-track {
      display: block;
    }
    figure.folio-audio .ap-time {
      flex: none;
      color: var(--folio-ink-muted, #5c636b);
      font-size: 12.5px;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    figure.folio-audio .ap-speed {
      flex: none;
      min-width: 44px;
      height: 26px;
      padding: 0 8px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 13px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
      font-family: system-ui, sans-serif;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
    }
    figure.folio-audio .ap-speed:hover {
      background: var(--folio-hover, #f3f4f6);
    }
    figure.folio-audio .ap-speed-pop {
      position: absolute;
      right: 12px;
      bottom: calc(100% - 2px);
      z-index: 3;
      display: flex;
      flex-direction: column;
      padding: 5px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 8px;
      background: var(--folio-paper, #ffffff);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.16);
    }
    figure.folio-audio .ap-speed-opt {
      border: none;
      background: none;
      text-align: left;
      padding: 5px 18px;
      border-radius: 5px;
      font-family: system-ui, sans-serif;
      font-size: 12.5px;
      color: var(--folio-ink, #1a1c1e);
      cursor: pointer;
    }
    figure.folio-audio .ap-speed-opt:hover {
      background: var(--folio-hover, #f3f4f6);
    }
    figure.folio-audio .ap-speed-opt[aria-checked="true"] {
      background: color-mix(in srgb, var(--folio-accent, #022448) 10%, var(--folio-paper, #ffffff));
      color: var(--folio-accent, #022448);
      font-weight: 600;
    }
    /* Volume + download: collapsed until the card is hovered/focused. */
    figure.folio-audio .ap-more {
      display: none;
      align-items: center;
      gap: 8px;
      justify-content: flex-end;
    }
    figure.folio-audio .folio-audio-player:hover .ap-more,
    figure.folio-audio .folio-audio-player:focus-within .ap-more {
      display: flex;
    }
    figure.folio-audio .ap-more button {
      flex: none;
      width: 26px;
      height: 26px;
      padding: 0;
      border: 1px solid var(--folio-hairline, #c4c6cf);
      border-radius: 6px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink-muted, #5c636b);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    figure.folio-audio .ap-more button:hover {
      color: var(--folio-ink, #1a1c1e);
    }
    figure.folio-audio .ap-vol-btn.muted {
      opacity: 0.5;
    }
    figure.folio-audio .ap-vol {
      width: 72px;
      accent-color: var(--folio-accent, #022448);
    }
    /* Strip tier (~240-480px): the native player's shape, themed. */
    figure.folio-audio .folio-audio-player[data-density="strip"] {
      padding: 8px 12px;
      border-radius: 23px;
    }
    figure.folio-audio .folio-audio-player[data-density="strip"] .ap-main {
      gap: 10px;
    }
    figure.folio-audio .folio-audio-player[data-density="strip"] .ap-play {
      width: 32px;
      height: 32px;
    }
    figure.folio-audio .folio-audio-player[data-density="strip"] .ap-play svg {
      width: 13px;
      height: 13px;
    }
    figure.folio-audio .folio-audio-player[data-density="strip"] .ap-wave {
      height: 24px;
    }
    figure.folio-audio .folio-audio-player[data-density="strip"] .ap-wave-svg {
      display: none;
    }
    figure.folio-audio .folio-audio-player[data-density="strip"] .ap-track {
      display: block;
    }
    figure.folio-audio .folio-audio-player[data-density="strip"] .ap-speed {
      height: 22px;
      min-width: 38px;
    }
    figure.folio-audio .folio-audio-player[data-density="strip"] .ap-more {
      display: none;
    }
    /* Chip tier (<240px, e.g. a table cell): play + duration pill. */
    figure.folio-audio .folio-audio-player[data-density="chip"] {
      flex-direction: row;
      width: fit-content;
      padding: 3px 12px 3px 4px;
      border-radius: 15px;
      gap: 8px;
    }
    figure.folio-audio .folio-audio-player[data-density="chip"] .ap-main {
      gap: 8px;
    }
    figure.folio-audio .folio-audio-player[data-density="chip"] .ap-play {
      width: 24px;
      height: 24px;
    }
    figure.folio-audio .folio-audio-player[data-density="chip"] .ap-play svg {
      width: 11px;
      height: 11px;
    }
    figure.folio-audio .folio-audio-player[data-density="chip"] .ap-wave,
    figure.folio-audio .folio-audio-player[data-density="chip"] .ap-speed,
    figure.folio-audio .folio-audio-player[data-density="chip"] .ap-more {
      display: none;
    }
    figure.folio-audio .folio-audio-player[data-density="chip"] .ap-cur,
    figure.folio-audio .folio-audio-player[data-density="chip"] .ap-sep {
      display: none;
    }
    figure.folio-audio .folio-audio-pending {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border: 1px dashed var(--folio-rule-strong, #d0d7de);
      border-radius: 8px;
      color: var(--folio-ink-muted, #6b7280);
      font-size: 12px;
      user-select: none;
    }
    figure.folio-audio:focus {
      outline: 2px solid var(--folio-focus, #1f3fbf);
    }
    .folio-inspector .insp-alt {
      flex: 1;
      min-width: 120px;
    }
    .folio-inspector .insp-file {
      max-width: 180px;
      font-size: 12px;
    }
    figure.folio-codeblock {
      margin: 0.9em 0;
      padding: 0;
    }
    figure.folio-codeblock pre.folio-code {
      margin: 0;
    }
    /* The code header sits on the code body like a tab strip. */
    figure.folio-codeblock > .code-inspector {
      /* Sticky, so a long block's header (strudel's Play/Stop)
         stays in view while the caret is deep inside it. Hosts
         with their own sticky chrome set --folio-sticky-top. */
      position: sticky;
      top: var(--folio-sticky-top, 0px);
      z-index: 2;
      margin-bottom: 0;
      border-bottom: none;
      border-radius: 6px 6px 0 0;
      background: var(--folio-hover, #eef1f4);
    }
    figure.folio-codeblock > .code-inspector:not([hidden]) + pre.folio-code {
      border-top-left-radius: 0;
      border-top-right-radius: 0;
    }
    .code-inspector select.code-lang {
      font-weight: 600;
    }
    /* Syntax colors (highlight.js token classes; GitHub light). */
    pre.folio-code .hljs-comment,
    pre.folio-code .hljs-quote {
      color: var(--folio-sy-comment, #6e7781);
      font-style: italic;
    }
    pre.folio-code .hljs-keyword,
    pre.folio-code .hljs-selector-tag,
    pre.folio-code .hljs-doctag,
    pre.folio-code .hljs-template-tag {
      color: var(--folio-sy-keyword, #cf222e);
    }
    pre.folio-code .hljs-string,
    pre.folio-code .hljs-regexp,
    pre.folio-code .hljs-meta .hljs-string {
      color: var(--folio-sy-string, #0a3069);
    }
    pre.folio-code .hljs-number,
    pre.folio-code .hljs-literal,
    pre.folio-code .hljs-attr,
    pre.folio-code .hljs-attribute,
    pre.folio-code .hljs-symbol,
    pre.folio-code .hljs-meta,
    pre.folio-code .hljs-selector-attr,
    pre.folio-code .hljs-selector-class,
    pre.folio-code .hljs-selector-id,
    pre.folio-code .hljs-variable.language_ {
      color: var(--folio-sy-blue, #0550ae);
    }
    pre.folio-code .hljs-title,
    pre.folio-code .hljs-title.function_,
    pre.folio-code .hljs-title.class_,
    pre.folio-code .hljs-section {
      color: var(--folio-sy-purple, #8250df);
    }
    pre.folio-code .hljs-built_in,
    pre.folio-code .hljs-type,
    pre.folio-code .hljs-params,
    pre.folio-code .hljs-variable,
    pre.folio-code .hljs-template-variable {
      color: var(--folio-sy-orange, #953800);
    }
    pre.folio-code .hljs-name,
    pre.folio-code .hljs-tag,
    pre.folio-code .hljs-selector-pseudo,
    pre.folio-code .hljs-bullet {
      color: var(--folio-sy-green, #116329);
    }
    pre.folio-code .hljs-addition {
      color: var(--folio-sy-green, #116329);
      background: var(--folio-sy-green-bg, #dafbe1);
    }
    pre.folio-code .hljs-deletion {
      color: var(--folio-sy-red, #82071e);
      background: var(--folio-sy-red-bg, #ffebe9);
    }
    pre.folio-code .hljs-emphasis { font-style: italic; }
    pre.folio-code .hljs-strong { font-weight: 600; }
    /* Strudel's playing lights: an atom lights the moment its
       note sounds and fades out once it is released. */
    figure.folio-strudel .strudel-atom {
      border-radius: 3px;
      transition: background-color 420ms ease-out, box-shadow 420ms ease-out;
    }
    figure.folio-strudel .strudel-atom.strudel-on {
      background-color: rgba(130, 80, 223, 0.28);
      box-shadow: 0 0 0 1px rgba(130, 80, 223, 0.55);
      transition-duration: 0ms;
    }
    /* The online-samples consent (ADR-0019): a warning row of its own. */
    .folio-inspector .strudel-consent, .folio-inspector .strudel-addon {
      flex-basis: 100%;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      padding: 6px 8px;
      border-radius: 5px;
      background: color-mix(in srgb, var(--folio-unit) 14%, transparent);
      color: var(--folio-ink);
      font-size: 12px;
    }
    .folio-inspector .strudel-consent[hidden] { display: none; }
    .folio-inspector .strudel-addon[hidden] { display: none; }
    figure.folio-codeblock > .code-inspector { flex-wrap: wrap; }
    /* JSCAD (spec: jscad-blocks.md): the MODEL is the figure; its code
       shows only while the header is open (the one inspector
       contract: click to reveal, click away to hide). */
    figure.folio-drawn > .folio-inspector[hidden] ~ pre.folio-code {
      display: none;
    }
    figure.folio-drawn > .folio-inspector:not([hidden]) ~ .code-view {
      border-bottom: 1px dashed var(--folio-rule);
      margin-bottom: 8px;
    }
    /* Show (drawn-blocks.md): the code alone, or the drawing and its
       code together, whether or not the header is open. */
    figure.folio-drawn.show-code > .folio-inspector[hidden] ~ pre.folio-code,
    figure.folio-drawn.show-both > .folio-inspector[hidden] ~ pre.folio-code {
      display: block;
    }
    figure.folio-drawn.show-code > .code-view { display: none; }
    figure.folio-drawn.show-both > .code-view {
      border-bottom: 1px dashed var(--folio-rule);
      margin-bottom: 8px;
    }
    figure.folio-drawn .code-view {
      color: var(--folio-ink-muted);
      font-size: 0.9em;
      padding: 4px 0;
      overflow-x: auto;
    }
    /* The morph's twins (docs/design/sub-bar-figure-context.md):
       with the bar in the host's slot the sibling selectors above
       cannot see it, so the slotted figure keeps the header-open
       look - the drawn code pane shows, the views keep their rule. */
    figure.folio-drawn.insp-slotted > pre.folio-code {
      display: block;
    }
    figure.folio-drawn.insp-slotted > .code-view {
      border-bottom: 1px dashed var(--folio-rule);
      margin-bottom: 8px;
    }
    /* Sheet music (abcjs): the score fills the column. */
    figure.folio-abc .abc-score svg { width: 100%; height: auto; }
    figure.folio-abc .abc-warnings {
      color: var(--folio-unit);
      font-size: 0.8em;
      margin-top: 4px;
    }
    /* SVG drawings inherit the page's ink as currentColor. */
    figure.folio-svg .code-view { color: var(--folio-ink); }
    figure.folio-bibtex .code-view,
    figure.folio-biblatex .code-view { color: var(--folio-ink); font-size: 1em; overflow-x: visible; }
    /* Header buttons (Play, Stop, Export STL) look like the bar's
       controls, sized to their label - not stretched browser grey. */
    figure.folio-codeblock .folio-inspector button.insp-select {
      flex: none;
    }
    /* Compute blocks (ADR-0030): the output tables are the figure,
       themed like every table; the out= names field sits in the bar. */
    /* Compute blocks (ADR-0030): the block is its code; one quiet
       line under it says what it published, or what went wrong. */
    figure.folio-compute .compute-status {
      font-family: ${theme.monoFont};
      font-size: 0.8em;
      color: var(--folio-ink-muted);
      margin: 4px 2px 0;
    }
    figure.folio-compute .compute-status.computing { opacity: 0.6; }
    figure.folio-compute .compute-status.compute-error {
      color: var(--folio-unit);
      font-family: ${theme.monoFont};
      white-space: pre-wrap;
    }
    figure.folio-compute .compute-open {
      font: inherit;
      color: var(--folio-accent);
      background: none;
      border: none;
      padding: 0;
      cursor: pointer;
      text-decoration: underline dotted;
      text-underline-offset: 2px;
    }
    figure.folio-compute .compute-publish {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
      font-size: 12px;
    }
    figure.folio-compute .compute-publish[hidden] { display: none; }
    figure.folio-compute .compute-publish-label,
    figure.folio-compute .compute-publish-hint {
      color: var(--folio-ink-muted);
    }
    figure.folio-compute .compute-var {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-family: ${theme.monoFont};
    }
    figure.folio-codeblock .folio-inspector input.insp-input {
      flex: none;
      width: 140px;
    }
    /* Code shows what was typed: no ligatures (-> must not become an
       arrow glyph while writing DOT or JavaScript). */
    pre.folio-code,
    article.folio-doc code {
      font-variant-ligatures: none;
      font-feature-settings: "liga" 0, "calt" 0;
    }
    figure.folio-drawn .code-view > svg {
      display: block;
      max-width: 100%;
      height: auto;
      margin: 0 auto;
    }
    figure.folio-drawn .code-view.drawn-error {
      color: var(--folio-unit);
      font-family: ${theme.monoFont};
      font-size: 0.82em;
      white-space: pre-wrap;
    }
    figure.folio-jscad .jscad-view {
      cursor: grab;
      touch-action: none;
      user-select: none;
      color: var(--folio-ink-muted);
      font-size: 0.9em;
      padding: 4px 0;
    }
    figure.folio-jscad .jscad-view:active { cursor: grabbing; }
    figure.folio-jscad .jscad-view.jscad-building svg {
      opacity: 0.45;
      transition: opacity 200ms;
    }
    figure.folio-jscad select.jscad-view-pick,
    figure.folio-jscad select.jscad-data,
    figure.folio-jscad select.jscad-row,
    figure.folio-jscad .jscad-export { flex: none; }
    figure.folio-jscad .jscad-view svg {
      display: block;
      width: 100%;
      height: auto;
      max-height: 420px;
    }
    figure.folio-jscad .jscad-view.jscad-error {
      color: var(--folio-unit);
      cursor: default;
      font-family: ${theme.monoFont};
      font-size: 0.82em;
      white-space: pre-wrap;
    }
    figure.folio-jscad > .folio-inspector:not([hidden]) ~ .jscad-view {
      border-bottom: 1px dashed var(--folio-rule);
      margin-bottom: 8px;
    }
    figure.folio-jscad.insp-slotted > .jscad-view {
      border-bottom: 1px dashed var(--folio-rule);
      margin-bottom: 8px;
    }
    .strudel-consent button { flex: none; }
    .strudel-addon button { flex: none; }
    .folio-inspector .strudel-consent > span { flex: 1 1 260px; }
    .folio-inspector .strudel-addon > span { flex: 1 1 260px; }
    .folio-inspector .strudel-error {
      color: var(--folio-sy-red, #b3261e);
      font-size: 12px;
    }
    figure.folio-math {
      margin: 1.2em 0;
      overflow-x: auto;
      overflow-y: hidden;
    }
    figure.folio-math .math-holder .katex-display {
      margin: 0;
    }
    code {
      font-family: ${theme.monoFont};
      font-size: 0.9em;
      background: var(--folio-surface, #f6f8fa);
      padding: 0.1em 0.3em;
      border-radius: 3px;
    }
    p { margin: 0.9em 0; }
    /* Lists (spec: docs/specs/lists.md): the theme's rhythm, markers
       in muted ink so the text leads. */
    article.folio-doc ul,
    article.folio-doc ol {
      margin: 0.9em 0;
      padding-inline-start: 1.6em;
    }
    article.folio-doc li {
      margin: 0.3em 0;
      padding-inline-start: 0.25em;
    }
    /* A sub-list sits tight under its item: nesting must not loosen
       the list's rhythm. */
    article.folio-doc li > ul,
    article.folio-doc li > ol {
      margin: 0.15em 0 0;
    }
    article.folio-doc li::marker {
      color: var(--folio-ink-muted);
    }
    article.folio-doc ol > li::marker {
      font-variant-numeric: tabular-nums;
    }
    article.folio-doc[contenteditable="true"] { caret-color: var(--folio-ink, #1a1c1e); }
    article.folio-doc[contenteditable="true"]:focus { outline: none; }
    article.folio-doc > .folio-revealed:focus { outline: none; }
    /* An empty paragraph is a blank line, as in a word processor (a
       literal "…" read as a glitch above an inserted figure); empty
       headings keep a mark so they can be seen and clicked. */
    p:empty { min-height: 1lh; }
    /* A note being written (a blockquote the insert puts the caret in)
       needs a box to hold the caret: without one Chromium's selection
       normalisation moves the caret past it into the next block, and
       typing landed in the following heading. */
    article.folio-doc > blockquote:empty { min-height: 1lh; }
    h1:empty::before, h2:empty::before {
      content: "…";
      color: var(--folio-ink-muted, #b0b8c1);
    }
    /* A new document: an untitled title, and one line saying how to
       go on - gone as soon as there is anything to show. */
    article.folio-doc > h1:first-child:empty::before {
      content: "Untitled";
      /* Quieter than ink, but louder than the hint under it - in
         both modes (an opacity made it the dimmest thing on dark). */
      color: color-mix(in srgb, var(--folio-ink) 38%, var(--folio-paper));
    }
    article.folio-doc:has(> h1:only-child:empty)::after,
    article.folio-doc:has(> h1:only-child:empty + br:last-child)::after {
      content: "Type a title, then press Enter to start writing. Ctrl+K finds tables, charts and everything else.";
      display: block;
      margin-top: 0.75em;
      color: color-mix(in srgb, var(--folio-ink-muted) 75%, var(--folio-paper));
      font-size: 0.95em;
      pointer-events: none;
    }
    /* Table of contents (docs/specs/contents.md). */
    article.folio-doc > nav.folio-toc {
      margin: 1.6em 0 2em;
      padding: 1em 0 0.4em;
      border-top: 1px solid var(--folio-rule, #d0d7de);
      border-bottom: 1px solid var(--folio-rule, #d0d7de);
    }
    nav.folio-toc .folio-toc-title {
      margin: 0 0 0.6em;
      font-weight: 600;
      color: var(--folio-ink-muted);
      font-size: 0.85em;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    nav.folio-toc ol { list-style: none; margin: 0; padding: 0; }
    nav.folio-toc ol ol { padding-left: 1.4em; }
    nav.folio-toc li { margin: 0.3em 0; }
    nav.folio-toc > ol > li > a.folio-toc-link { font-weight: 600; }
    nav.folio-toc a.folio-toc-link {
      color: var(--folio-ink);
      text-decoration: none;
      cursor: pointer;
    }
    nav.folio-toc a.folio-toc-link:hover { color: var(--folio-accent); }
    nav.folio-toc .folio-toc-empty { color: var(--folio-ink-muted); font-style: italic; margin: 0 0 0.6em; }

    /* Cross-references (docs/specs/cross-references.md): the caption's
       number is CSS-drawn from data-label, so caption text stays the
       author's own. */
    figcaption[data-label]::before {
      content: attr(data-label) ". ";
      font-weight: 600;
      font-style: normal;
      color: var(--folio-ink);
    }
    a.folio-xref {
      color: var(--folio-accent);
      text-decoration: none;
      cursor: pointer;
      border-bottom: 1px dotted color-mix(in srgb, var(--folio-accent) 50%, transparent);
    }
    a.folio-xref:hover { border-bottom-style: solid; }
    a.folio-xref.folio-xref-missing { color: var(--folio-ink-muted); font-style: italic; }
    /* An imported table's source line, under its caption. */
    .folio-table-source {
      margin: 0.3em 0 0;
      font-size: 0.8em;
      color: var(--folio-ink-muted);
    }
    .folio-personal { font-weight: 600; color: var(--folio-unit); }
    /* Citations and the reference list (docs/specs/citations.md). */
    span.folio-cite {
      color: var(--folio-accent);
      cursor: pointer;
      border-bottom: 1px dotted color-mix(in srgb, var(--folio-accent) 50%, transparent);
    }
    span.folio-cite:hover { border-bottom-style: solid; }
    span.folio-cite.folio-cite-missing { color: var(--folio-ink-muted); font-style: italic; }
    figure.folio-bibtex, figure.folio-biblatex { margin: 0.6em 0 1.6em; }
    article.folio-doc ol.folio-refs {
      list-style: none;
      margin: 0;
      padding: 0;
      font-size: 0.92em;
      line-height: 1.5;
    }
    article.folio-doc ol.folio-refs li { margin: 0 0 0.55em; border-radius: 4px; }
    /* Author-date: a hanging indent, as APA sets it. */
    article.folio-doc ol.folio-refs-author-date li { padding-left: 2em; text-indent: -2em; }
    /* Numeric: the labels in their own column. */
    article.folio-doc ol.folio-refs-numeric li { display: grid; grid-template-columns: 2.6em 1fr; }
    ol.folio-refs-numeric .ref-label { color: var(--folio-ink-muted); font-variant-numeric: tabular-nums; }
    article.folio-doc ol.folio-refs a { color: inherit; text-decoration: none; overflow-wrap: anywhere; }
    article.folio-doc ol.folio-refs a:hover { color: var(--folio-accent); text-decoration: underline; }
    article.folio-doc ol.folio-refs-uncited { color: var(--folio-ink-muted); margin-top: 0.4em; }
    .folio-refs-note, .folio-refs-error {
      margin: 0.4em 0 0;
      font-size: 0.85em;
      color: var(--folio-ink-muted);
      font-style: italic;
    }
    .folio-refs-error { color: var(--folio-unit); font-style: normal; }
    @media print {
      span.folio-cite {
        color: inherit !important;
        border-bottom: none !important;
      }
      .folio-refs-note, .folio-refs-error, ol.folio-refs-uncited { display: none !important; }
    }
    /* A referenced figure with no caption still shows its number. */
    figure[data-xlabel]::after {
      content: attr(data-xlabel);
      display: block;
      margin-top: 0.4em;
      font-size: 0.85em;
      font-weight: 600;
      text-align: center;
      color: var(--folio-ink);
    }
    /* Page-section markers (docs/specs/print.md, "Page sections"): a
       ::: page block is page furniture, never screen content - hidden
       on screen, a zero-height forced page break in print. The
       first-child guard keeps a leading marker from opening a blank
       first page (same as pagebreak.h1). */
    .folio-pagemark { display: none; }
    @media print {
      .folio-pagemark {
        display: block;
        height: 0;
        margin: 0;
        padding: 0;
        break-before: page;
        page-break-before: always;
      }
      .folio-pagemark:first-child {
        break-before: auto;
        page-break-before: auto;
      }
    }
    /* Where a reference landed, picked out for a moment. */
    .folio-xref-target { animation: folio-fn-flash 1.6s ease-out; border-radius: 4px; }
    /* On paper a reference is just words: "see Table 2". */
    @media print {
      a.folio-xref {
        color: inherit !important;
        border-bottom: none !important;
        text-decoration: none !important;
      }
    }

    /* Footnotes (docs/specs/footnotes.md): numbers in the theme's
       accent; the notes gathered at the end, smaller, under a rule. */
    sup.folio-fnref { line-height: 0; font-size: 0.72em; margin-left: 0.05em; }
    sup.folio-fnref a {
      color: var(--folio-accent);
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      font-variant-numeric: lining-nums;
      /* A bigger target than the digit: padding, pulled back by margin. */
      padding: 0.35em 0.3em;
      margin: -0.35em -0.15em;
    }
    sup.folio-fnref a:hover { text-decoration: underline; }
    article.folio-doc > section.folio-notes {
      margin-top: 3em;
      padding-top: 1em;
      border-top: 1px solid var(--folio-rule, #d0d7de);
      font-size: 0.88em;
      color: var(--folio-ink);
    }
    section.folio-notes .folio-notes-title {
      margin: 0 0 0.6em;
      font-weight: 600;
      color: var(--folio-ink-muted);
      font-size: 0.95em;
    }
    section.folio-notes ol { margin: 0; padding-left: 1.6em; }
    section.folio-notes li { margin: 0.35em 0; }
    section.folio-notes li::marker { color: var(--folio-ink-muted); font-variant-numeric: tabular-nums; }
    section.folio-notes .fn-text:focus { outline: none; }
    section.folio-notes .fn-text:empty::before {
      content: "Type the note…";
      color: var(--folio-ink-muted);
      font-style: italic;
    }
    section.folio-notes .fn-missing { color: var(--folio-ink-muted); font-style: italic; }
    section.folio-notes .fn-back {
      color: var(--folio-accent);
      text-decoration: none;
      cursor: pointer;
      white-space: nowrap;
      padding: 0.2em 0.35em;
      margin: -0.2em -0.15em;
      border-radius: 4px;
    }
    section.folio-notes .fn-back:hover { background: var(--folio-hover, rgba(0,0,0,0.06)); }
    /* The note a reference jumped to, picked out for a moment. */
    section.folio-notes li.folio-fn-target { animation: folio-fn-flash 1.6s ease-out; }
    @keyframes folio-fn-flash {
      0%, 30% { background: color-mix(in srgb, var(--folio-accent) 26%, transparent); }
      100% { background: transparent; }
    }
    section.folio-notes li { border-radius: 4px; }
    @media print {
      section.folio-notes .fn-back { display: none; }
      sup.folio-fnref a { color: inherit; font-weight: normal; text-decoration: none; }
    }
    /* Review comments (spec: docs/specs/comments.md): an aside in the
       margin flow, a soft highlight on the quoted text. The highlight
       is a mark, never a style literal in the document. */
    aside.folio-comment {
      margin: 0.6em 0;
      padding: 0.5em 0.8em;
      border-left: 0.18em solid var(--folio-accent, #4c6ef5);
      border-radius: 0 6px 6px 0;
      background: var(--folio-tint, rgba(0, 0, 0, 0.04));
      font-size: 0.88em;
    }
    aside.folio-comment.resolved { opacity: 0.55; }
    aside.folio-comment .folio-comment-head {
      display: flex;
      align-items: baseline;
      gap: 0.5em;
      flex-wrap: wrap;
    }
    aside.folio-comment button.folio-comment-author {
      border: none;
      background: transparent;
      padding: 0;
      font-family: inherit;
      font-size: inherit;
      font-weight: 600;
      color: inherit;
      cursor: pointer;
    }
    aside.folio-comment button.folio-comment-author:hover {
      text-decoration: underline;
    }
    aside.folio-comment .folio-comment-date,
    aside.folio-comment .folio-comment-badge {
      color: var(--folio-ink-muted);
      font-size: 0.92em;
    }
    aside.folio-comment .folio-comment-badge {
      border: 1px solid var(--folio-rule, #d0d7de);
      border-radius: 999px;
      padding: 0 0.5em;
    }
    aside.folio-comment .folio-comment-resolve,
    aside.folio-comment .folio-comment-delete {
      margin-left: auto;
      border: 1px solid var(--folio-rule, #d0d7de);
      border-radius: 4px;
      background: transparent;
      color: var(--folio-ink-muted);
      font-family: inherit;
      font-size: 0.92em;
      padding: 0.05em 0.5em;
      cursor: pointer;
    }
    aside.folio-comment .folio-comment-delete { margin-left: 0; }
    aside.folio-comment .folio-comment-resolve:hover,
    aside.folio-comment .folio-comment-delete:hover {
      color: var(--folio-ink);
      border-color: var(--folio-ink-muted);
    }
    aside.folio-comment .folio-comment-quote {
      margin-top: 0.3em;
      padding-left: 0.6em;
      border-left: 2px solid var(--folio-rule, #d0d7de);
      color: var(--folio-ink-muted);
      font-style: italic;
      overflow-wrap: anywhere;
    }
    aside.folio-comment .folio-comment-body { margin-top: 0.25em; }
    aside.folio-comment .folio-comment-body:empty::before {
      content: "Type the comment…";
      color: var(--folio-ink-muted);
      font-style: italic;
    }
    aside.folio-comment .folio-comment-body:focus { outline: none; }
    mark.folio-comment-mark {
      background: color-mix(in srgb, var(--folio-accent, #4c6ef5) 26%, transparent);
      color: inherit;
      border-radius: 2px;
      cursor: pointer;
    }
    @media print {
      aside.folio-comment { display: none; }
      mark.folio-comment-mark { background: transparent; }
    }
    article.folio-doc a {
      color: var(--folio-accent);
      text-decoration: underline;
      text-decoration-color: color-mix(in srgb, var(--folio-accent) 40%, transparent);
      text-decoration-thickness: 1px;
      text-underline-offset: 2px;
      cursor: pointer;
    }
    article.folio-doc a:hover { text-decoration-color: var(--folio-accent); }
    .folio-link-menu {
      display: flex;
      gap: 6px;
      align-items: center;
    }
    .folio-link-menu input {
      font: inherit;
      font-size: 13px;
      padding: 3px 6px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 5px;
      background: var(--folio-input-bg, #ffffff);
      color: var(--folio-ink, #1a1c1e);
    }
    .folio-link-menu .link-url {
      width: 240px;
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
    }
    .folio-link-menu button {
      font: inherit;
      font-size: 12px;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      background: var(--folio-input-bg, #ffffff);
      border-radius: 5px;
      padding: 3px 8px;
      cursor: pointer;
      color: var(--folio-ink, #1a1c1e);
      white-space: nowrap;
    }
    .folio-link-menu button:hover { background: var(--folio-hover, #f3f4f6); }
    .folio-link-menu .link-remove { color: var(--folio-sy-red, #9a3131); }
    td[contenteditable]:hover { background: rgba(76, 110, 245, 0.05); }
    td[contenteditable]:focus {
      outline: none;
      background: rgba(76, 110, 245, 0.07);
      box-shadow: inset 0 0 0 1px rgba(76, 110, 245, 0.25);
    }
    th { user-select: none; }
    figure[data-chart-source] { user-select: none; }
    /* The table's menu sits at the pointer, outside the article. It
       is dressed like the host toolbar's menus (index.html .menu):
       10px radius, 6px padding, icon + label + kbd rows, group
       separators, disabled items dimmed with the reason in their
       tooltip (spec: docs/specs/table-context-menu.md). */
    .folio-menu.folio-table-menu { position: fixed; }
    .folio-menu {
      position: absolute;
      font: 13px system-ui, -apple-system, "Segoe UI", sans-serif;
      color: var(--folio-ink);
      z-index: 100;
      background: var(--folio-input-bg, #ffffff);
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 10px;
      box-shadow:
        0 12px 32px rgba(15, 20, 30, 0.14),
        0 2px 6px rgba(15, 20, 30, 0.08);
      padding: 6px;
      min-width: 230px;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .folio-menu button {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-height: 32px;
      padding: 0 10px;
      border: none;
      background: transparent;
      text-align: left;
      font: inherit;
      font-size: 13px;
      border-radius: 6px;
      cursor: pointer;
      color: var(--folio-ink, #1a1c1e);
      white-space: nowrap;
    }
    .folio-menu button svg {
      width: 16px;
      height: 16px;
      flex: none;
      color: var(--folio-ink-muted, #57606a);
    }
    .folio-menu button .mi-label { flex: 1 1 auto; }
    .folio-menu button .menu-kbd {
      flex: none;
      font-size: 11px;
      line-height: 1.3;
      color: var(--folio-ink-muted, #57606a);
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 5px;
      padding: 1px 5px;
      background: var(--folio-surface-2, #fafbfc);
    }
    .folio-menu button:hover:not(:disabled) {
      background: var(--folio-hover, #f3f4f6);
    }
    .folio-menu button:disabled {
      opacity: 0.45;
      cursor: default;
    }
    .folio-menu .menu-sep {
      flex: none;
      height: 1px;
      margin: 4px 8px;
      background: var(--folio-rule, #c4c6cf);
    }
    .chart-holder svg { width: 100%; height: auto; display: block; }
    .chart-empty {
      margin: 0;
      padding: 2.5em 1em;
      text-align: center;
      color: var(--folio-ink-muted);
      font-style: italic;
      border: 1px dashed var(--folio-rule-strong, rgba(0,0,0,0.2));
      border-radius: 6px;
    }
    /* --- Motion figures (spec: docs/specs/motion-figures.md) --- */
    /* Screen shows the rendition the block's display: key chose; the
       other rendition containers stay hidden. */
    .folio-motion .motion-view,
    .folio-motion .motion-filmstrip,
    .folio-motion .motion-static,
    .folio-motion .motion-print-static { display: none; }
    .folio-motion[data-display="player"] .motion-view,
    .folio-motion[data-display="poster"] .motion-static,
    .folio-motion[data-display="frame"] .motion-static,
    .folio-motion[data-display="flowmap"] .motion-static,
    .folio-motion[data-display="trails"] .motion-static {
      display: block;
    }
    .folio-motion[data-display="filmstrip"] .motion-filmstrip {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 6px;
    }
    .folio-motion .motion-view svg,
    .folio-motion .motion-static svg,
    .folio-motion .motion-print-static svg {
      width: 100%;
      height: auto;
      display: block;
    }
    .folio-motion .motion-thumb {
      width: 100%;
      height: auto;
      border: 1px solid var(--folio-rule, #c4c6cf);
      border-radius: 6px;
      background: var(--folio-paper, #ffffff);
    }
    /* Print/PDF shows the block's print: rendition (print: player
       maps to filmstrip - a still PDF cannot play). */
    @media print {
      .folio-motion .motion-view,
      .folio-motion .motion-filmstrip,
      .folio-motion .motion-static,
      .folio-motion .motion-print-static {
        display: none !important;
      }
      .folio-motion[data-print="player"] .motion-view,
      .folio-motion[data-print="poster"] .motion-print-static,
      .folio-motion[data-print="frame"] .motion-print-static,
      .folio-motion[data-print="flowmap"] .motion-print-static,
      .folio-motion[data-print="trails"] .motion-print-static {
        display: block !important;
      }
      .folio-motion[data-print="filmstrip"] .motion-filmstrip {
        display: grid !important;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 6px;
      }
    }
    /* The chart readout (docs/specs/chart-readout.md). */
    .chart-holder { position: relative; }
    /* A chart still waiting to draw (lazy figures) keeps the space it
       will take - every chart draws in a 640x300 frame - so drawing it
       never pushes the page (or what you pointed at) down. */
    figure[data-pending] .chart-holder:empty { aspect-ratio: 640 / 300; }
    .chart-holder:focus { outline: none; }
    .chart-holder:focus-visible { outline: 2px solid var(--folio-focus, #1f3fbf); outline-offset: 4px; border-radius: 4px; }
    /* A Gantt chart the table supports the move on is grabbed: its
       bars say so (docs/specs/interactive-figures.md). The today
       line is a quiet hairline, never a statement. The edge handles
       appear on hover; they never eat the pointer (the drag starts
       on the bar underneath). */
    svg[data-gantt-editable] .gantt-bar { cursor: grab; }
    svg[data-gantt-editable] .gantt-bar:active { cursor: grabbing; }
    /* The duration label rides ON its bar, drawn after it - it must
       never eat the pointer: grabbing a bar at its middle (where the
       label sits) is the most natural gesture of all. */
    .gantt-dur { pointer-events: none; }
    /* A kanban board (spec: docs/specs/kanban.md): lanes as quiet
       columns on the paper, cards as small panels. A board whose
       lane column accepts the move is grabbed
       (docs/specs/interactive-figures.md). */
    .kanban-holder { display: flex; gap: 10px; overflow-x: auto; align-items: flex-start; }
    .kanban-lane { flex: 1 1 0; min-width: 150px; border: 1px solid var(--folio-rule, #c4c6cf); border-radius: 8px; padding: 8px; background: var(--folio-paper, #fff); }
    .kanban-lane-head { font-size: 12px; font-weight: 600; color: var(--folio-ink, #1a1c1e); display: flex; justify-content: space-between; margin-bottom: 6px; }
    .kanban-lane-count { color: var(--folio-ink-muted, #57606a); font-weight: 400; }
    .kanban-cards { display: flex; flex-direction: column; gap: 6px; min-height: 12px; }
    .kanban-card { border: 1px solid var(--folio-rule-strong, #c6cbd1); border-left: 3px solid var(--folio-accent, #1f3fbf); border-radius: 6px; padding: 6px 8px; background: var(--folio-paper, #fff); }
    .kanban-card-title { font-size: 13px; color: var(--folio-ink, #1a1c1e); }
    .kanban-card-detail { font-size: 11px; color: var(--folio-ink-muted, #57606a); margin-top: 2px; }
    .kanban-holder[data-kanban-editable] .kanban-card { cursor: grab; }
    .kanban-holder[data-kanban-editable] .kanban-card:active { cursor: grabbing; }
    .kanban-card.kb-dragging { opacity: 0.4; }
    .kanban-lane.kb-over { border-color: var(--folio-accent, #1f3fbf); box-shadow: 0 0 0 2px color-mix(in srgb, var(--folio-accent, #1f3fbf) 25%, transparent); }
    /* The SVG drawing editor (spec: docs/specs/svg-editor.md): the
       picture is the canvas; the outline, handles, the swatch row
       and the text input are host affordances, never in the markup,
       and the shared control rules below set the fonts explicitly
       (never the font shorthand - it resets font-style). */
    figure.folio-drawn.svg-editing { outline: 1px solid var(--folio-accent, #1f3fbf); outline-offset: 6px; }
    figure.svg-editing .code-view { position: relative; }
    figure.svg-editing svg > [data-svg-editable] { cursor: grab; }
    /* The canvas frame: the viewBox's own boundary, dashed and
       muted, unmistakably not a shape. */
    .svg-vb-frame { fill: none; stroke: var(--folio-rule-strong, #c6cbd1); stroke-width: 1; stroke-dasharray: 3 3; pointer-events: none; }
    .svg-frame-handle { fill: var(--folio-paper, #fff); stroke: var(--folio-rule-strong, #c6cbd1); stroke-width: 2; }
    .svg-frame-handle:hover { fill: var(--folio-rule-strong, #c6cbd1); }
    .svg-sel-box { fill: none; stroke: var(--folio-accent, #1f3fbf); stroke-width: 1; stroke-dasharray: 4 2; pointer-events: none; }
    .svg-handle { fill: var(--folio-paper, #fff); stroke: var(--folio-accent, #1f3fbf); stroke-width: 1.5; }
    .svg-handle:hover { fill: var(--folio-accent, #1f3fbf); }
    /* The drawing app's node tool (spec: docs/specs/svg-app.md):
       anchors are squares, handles round, joined by a thin arm. */
    .svg-node-anchor { fill: var(--folio-paper, #fff); }
    .svg-node-handle { fill: var(--folio-paper, #fff); }
    .svg-node-arm {
      stroke: var(--folio-accent, #1f3fbf);
      stroke-width: 1;
      opacity: 0.7;
      pointer-events: none;
    }
    /* The editing controls wrap like the crop bar's do (nothing may
       push the page wider than its window). */
    figure.svg-editing > .folio-inspector { flex-wrap: wrap; }
    .svg-edit-controls { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; max-width: 100%; row-gap: 4px; }
    /* The svg bar's buttons size to their content (the insp-select
       stretch rule is for dropdowns, not tool buttons) - the
       full-screen button included: it wore insp-select and stretched
       across the whole bar. */
    .folio-inspector .svg-app-btn,
    .folio-inspector .svg-tool { flex: none; min-width: 0; }
    .folio-inspector .svg-app-btn { padding: 0 7px; line-height: 0; }
    .folio-inspector .svg-app-btn svg { display: block; }
    .folio-inspector .svg-tool { padding: 0 7px; line-height: 0; }
    .svg-tool svg { display: block; }
    /* The diagram structure editor (spec: docs/specs/
       diagram-editors.md): same bar pattern, same button sizes. */
    /* The toolset IS the bar's content - no Edit toggle to open it
       (the odd one out among the figures' bars). A diagram whose
       picture has no gestures yet keeps its tools, disabled, with the
       reason in the hint: its text is below, on the page. */
    .diagram-edit-controls { display: flex; flex: 1 1 100%; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; max-width: 100%; row-gap: 6px; }
    .diagram-edit-controls > .insp-select, .diagram-edit-controls > select { flex: none; }
    .diagram-edit-controls .svg-tool[disabled] { opacity: 0.45; cursor: default; }
    .diagram-edit-controls .svg-tool { flex: none; padding: 0 7px; line-height: normal; font-size: 12px; }
    /* The hint sits at the line's end and gives way first: it may
       ellipsize, the tools may not. */
    .diagram-edit-hint { flex: 1 1 auto; min-width: 0; margin-left: auto; font-family: inherit; font-size: 12px; line-height: 16px; color: var(--folio-ink-muted, #57606a); text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    /* Two tool sets, one at a time: the flowchart's gestures, or the
       type's rows (the hidden attribute must win over the flex rule).
       The rows take a line of their own - a gantt row is six fields,
       and packed beside the type picker they were unreadable slivers. */
    .diagram-flow-tools { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
    .diagram-row-tools { display: flex; flex: 1 1 100%; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; row-gap: 6px; }
    .diagram-flow-tools[hidden], .diagram-row-tools[hidden] { display: none; }
    .diagram-row-pos { font-family: inherit; font-size: 11px; font-variant-numeric: tabular-nums; color: var(--folio-ink-muted, #57606a); white-space: nowrap; }
    .diagram-row-field { flex: none; min-width: 0; font-family: inherit; font-size: 12px; padding: 1px 5px; }
    figure.folio-diagram .diagram-holder { position: relative; }
    /* The diagram's SOURCE is on the page, under its picture - the
       toolbar only holds the editor's controls (spec: docs/specs/
       diagram-editors.md). It shows with the bar, like a drawn
       block's code: the rendered document shows pictures, not
       syntax. */
    figure.folio-diagram > pre.folio-code {
      margin: 8px 0 0;
      padding: 8px 0 0;
      border-top: 1px dashed var(--folio-rule, #d0d7de);
      background: transparent;
      color: var(--folio-ink-muted, #57606a);
      font-size: 0.9em;
    }
    figure.folio-diagram > .folio-inspector[hidden] ~ pre.folio-code {
      display: none;
    }
    /* The morph's twin (docs/design/sub-bar-figure-context.md): with
       the bar in the host's slot the sibling selector cannot see it. */
    figure.folio-diagram.insp-slotted > pre.folio-code { display: block; }
    /* The full-screen diagram app (spec: docs/specs/diagram-app.md):
       the SAME figure the page holds - its bar, its picture, its source
       pane as a column - with the room the bar needed. Paper, no card,
       no backdrop (the dataset browser's shape). */
    .folio-diagram-app {
      position: fixed;
      inset: 0;
      z-index: 220;
      display: flex;
      flex-direction: column;
      background: var(--folio-paper, #ffffff);
      color: var(--folio-ink, #1a1c1e);
      outline: none;
    }
    .folio-diagram-app[hidden] { display: none; }
    .folio-diagram-app:focus { outline: none; }
    .dapp-top {
      flex: none;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      background: var(--folio-surface, #f6f8fa);
      border-bottom: 1px solid var(--folio-rule-strong, #d0d7de);
      font-size: 13px;
    }
    .dapp-title {
      font-weight: 600;
      color: var(--folio-heading, #1a1c1e);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .dapp-close {
      margin-left: auto;
      flex: none;
      width: 26px;
      height: 26px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--folio-rule-strong, #d0d7de);
      border-radius: 6px;
      background: var(--folio-paper, #ffffff);
      color: var(--folio-ink, #1a1c1e);
      font-family: inherit;
      font-size: 13px;
      cursor: pointer;
    }
    .dapp-close:hover { background: var(--folio-tint, #f0f4f9); }
    .dapp-body { flex: 1; min-height: 0; }
    /* The figure lays itself out as the app: the bar on top, then the
       picture and the source side by side. */
    .dapp-body > figure.folio-diagram {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(260px, 30%);
      grid-template-rows: auto minmax(0, 1fr);
      height: 100%;
      margin: 0;
      padding: 0;
    }
    .dapp-figure > .folio-inspector {
      grid-column: 1 / -1;
      grid-row: 1;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 6px 12px;
      border: 0;
      border-bottom: 1px solid var(--folio-rule, #eaeef2);
      background: var(--folio-paper, #ffffff);
    }
    .dapp-figure > .diagram-holder {
      grid-column: 1;
      grid-row: 2;
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 0;
      min-height: 0;
      overflow: auto;
      padding: 20px;
      background: var(--folio-paper, #ffffff);
    }
    /* The picture FITS the canvas it was given: mermaid caps its own svg
       with an INLINE max-width (a figure on a page wants that, a
       full-screen canvas does not), and only !important outranks an
       inline style. With a viewBox and the default preserveAspectRatio
       the picture scales proportionally into the box - vector, so
       growing costs nothing - and never overflows it. */
    .dapp-figure > .diagram-holder > svg {
      width: 100%;
      height: 100%;
      max-width: none !important;
    }
    figure.dapp-figure > .dapp-source {
      grid-column: 2;
      grid-row: 2;
      display: block;
      width: 100%;
      height: 100%;
      margin: 0;
      border: 0;
      border-left: 1px solid var(--folio-rule, #eaeef2);
      border-radius: 0;
      background: var(--folio-surface, #f6f8fa);
      color: var(--folio-ink, #1a1c1e);
      padding: 12px 14px;
      overflow: auto;
      resize: none;
      font-family: "PT Mono", ui-monospace, monospace;
      font-size: 12px;
      line-height: 1.6;
      white-space: pre-wrap;
      outline: none;
    }
    figure.dapp-figure > .dapp-source:focus-visible {
      box-shadow: inset 0 0 0 2px var(--folio-accent, #1f3fbf);
    }
    .dapp-status {
      flex: none;
      padding: 5px 12px;
      border-top: 1px solid var(--folio-rule, #eaeef2);
      background: var(--folio-surface, #f6f8fa);
      color: var(--folio-ink-muted, #57606a);
      font-size: 11px;
    }
    /* Chrome, not paper: the app never prints (the panel's own rule). */
    @media print {
      .folio-diagram-app { display: none !important; }
    }
    .diagram-rename { position: absolute; z-index: 3; border: 1px solid var(--folio-accent, #0969da); border-radius: 4px; background: var(--folio-input-bg, #ffffff); color: var(--folio-ink, #1a1c1e); font-family: inherit; font-size: 12px; padding: 2px 6px; }
    figure.diagram-editing .diagram-holder svg g.node { cursor: pointer; }
    figure.diagram-editing .diagram-holder svg path[data-id] { cursor: crosshair; }
    /* While a connect drag is live the picture says so: a crosshair over
       the canvas, and a copy cursor over the node the drop would land on
       (the drop box itself is drawn in the picture). */
    figure.diagram-connecting .diagram-holder svg { cursor: crosshair; }
    figure.diagram-connecting .diagram-holder svg g.node { cursor: copy; }
    .svg-edit-label { font-family: inherit; font-size: 12px; color: var(--folio-ink-muted, #57606a); }
    .svg-swatch,
    .folio-inspector .svg-swatch { flex: none; width: 16px; height: 16px; min-width: 16px; border-radius: 50%; border: 1px solid var(--folio-rule-strong, #c6cbd1); padding: 0; font-family: inherit; font-size: 12px; cursor: pointer; }
    .svg-swatch.none,
    .folio-inspector .svg-swatch.none { background: linear-gradient(135deg, transparent 44%, var(--folio-rule-strong, #c6cbd1) 44%, var(--folio-rule-strong, #c6cbd1) 56%, transparent 56%); }
    .svg-text-input { position: absolute; border: 1px solid var(--folio-accent, #1f3fbf); background: var(--folio-paper, #fff); color: var(--folio-ink, #1a1c1e); font-family: inherit; padding: 1px 4px; z-index: 5; outline: none; }
    .gantt-today { opacity: 0.7; }
    .gantt-handle { fill: var(--folio-paper, #ffffff); stroke: var(--folio-accent, #1f3fbf); stroke-width: 1.5; pointer-events: none; }
    .readout-guide { stroke: var(--folio-ink-muted); stroke-width: 1; stroke-dasharray: 3 3; }
    .readout-dot { stroke: var(--folio-paper); stroke-width: 2; }
    .readout-band { fill: var(--folio-ink); opacity: 0.06; }
    /* The readout layer is a hover highlight, not a click target:
       marks underneath must receive clicks (cross-filtering). */
    .readout-layer { pointer-events: none; }
    .chart-readout.compact { font-size: 11px; padding: 4px 7px; max-width: 100%; white-space: normal; }
    .chart-readout {
      position: absolute;
      z-index: 3;
      pointer-events: none;
      background: var(--folio-paper);
      color: var(--folio-ink);
      border: 1px solid var(--folio-rule-strong, rgba(0,0,0,0.15));
      border-radius: 6px;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.14);
      padding: 6px 9px;
      font-size: 12px;
      line-height: 1.5;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .chart-readout .readout-head { color: var(--folio-ink-muted); margin-bottom: 2px; }
    .chart-readout .readout-row { display: flex; align-items: center; gap: 6px; }
    .chart-readout .readout-row i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
    .chart-readout .readout-row b { margin-left: auto; padding-left: 12px; font-weight: 600; }
    .readout-live {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
    @media print {
      .chart-readout, .readout-layer, .readout-live { display: none !important; }
    }
    /* A legend under a chart with several series. */
    .chart-legend {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px 16px;
      font-size: 0.8em;
      color: var(--folio-ink-muted);
      margin-top: 2px;
    }
    .chart-legend .legend-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .chart-legend i {
      width: 10px;
      height: 10px;
      border-radius: 2px;
      display: inline-block;
    }
    .folio-inspector .insp-field:has(> .insp-stack) {
      flex: 0 0 auto;
      align-items: center;
    }
    /* The segmented type picker keeps its own width (six icon
       buttons), not the fields' stretch. */
    .folio-inspector .insp-field:has(> .insp-seg) {
      flex: 0 1 auto;
    }
    @media print {
      /* Print is always the LIGHT rendition on white paper,
         whatever the app mode. */
      :host {
        ${modeVars(theme, "light")}
        --folio-paper: #ffffff;
      }
      article.folio-doc {
        max-width: none;
        padding: 0;
        box-shadow: none;
      }
      article.folio-doc h1,
      article.folio-doc h2,
      article.folio-doc h3 {
        break-after: avoid;
      }
      figure,
      table.folio-table,
      pre.folio-code {
        break-inside: avoid;
      }
      figure.folio-audio .folio-audio-player {
        display: none;
      }
      /* Paper shows the document, never the editing furniture: an
         inspector bar left open, or a drawn figure's source - and
         never the inspected-column highlight. */
      .folio-inspector,
      figure.folio-compute .compute-status,
      figure.folio-drawn > pre.folio-code,
      .folio-table-more .ds-open,
      .folio-ds-overlay,
      .folio-svgapp-overlay {
        display: none !important;
      }
      figure[data-insp-col] th {
        color: inherit !important;
        box-shadow: none !important;
      }
      figure[data-insp-col] td {
        background: none !important;
      }
      figure.folio-drawn > .code-view {
        border-bottom: none !important;
        margin-bottom: 0 !important;
      }
      /* ...unless the block asks for its code: it prints as shown. */
      figure.folio-drawn.show-code > pre.folio-code,
      figure.folio-drawn.show-both > pre.folio-code {
        display: block !important;
      }
      figure.folio-drawn.show-both > .code-view {
        margin-bottom: 8px !important;
      }
      * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  `;
}
