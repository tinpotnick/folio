import { describe, expect, it } from "vitest";
import { parseDoc } from "@folio/engine/doc";
import {
  PALETTES,
  pageSizeCss,
  pageWidthScale,
  presetTheme,
  themeCss,
  themeFromDoc,
  themeInfo,
  themeNames,
  type Mode,
  type Theme,
} from "@folio/render/theme";
import { BUNDLED_FONTS, fontStack } from "@folio/render/fonts";

function themeOf(frontmatter: string, mode: Mode = "light"): string {
  const doc = parseDoc(`${frontmatter}# T\n\nSome prose.\n`);
  return themeCss(themeFromDoc(doc), mode);
}

function docTheme(frontmatter: string): Theme {
  return themeFromDoc(parseDoc(`${frontmatter}# T\n`));
}

/** WCAG relative luminance / contrast of two #rrggbb colors. */
function luminance(hex: string): number {
  const v = hex.replace("#", "");
  const ch = [0, 2, 4].map((o) => parseInt(v.slice(o, o + 2), 16) / 255);
  const lin = ch.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return (
    0.2126 * (lin[0] ?? 0) + 0.7152 * (lin[1] ?? 0) + 0.0722 * (lin[2] ?? 0)
  );
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

describe("theme style keys", () => {
  it("the default theme has no page-break rules and is booktabs", () => {
    const css = themeOf("");
    // Slide rules are scoped to [slides] and print; the plain
    // document emits no break rules.
    expect(css).not.toContain("article.folio-doc:not([slides]) > .folio-slide");
    expect(docTheme("").tableStyle).toBe("booktabs");
  });

  it("pagebreak.h1 and pagebreak.h2 emit guarded page-break rules", () => {
    const css = themeOf(
      "---\nstyle:\n  pagebreak.h1: before\n  pagebreak.h2: before\n---\n\n",
    );
    expect(css).toContain("h1:not(:first-child)");
    expect(css).toContain("h2:not(:first-child)");
    expect(css).toContain("break-before: page");
  });

  it("a page-break rule is not emitted for other values", () => {
    const css = themeOf("---\nstyle:\n  pagebreak.h1: never\n---\n\n");
    expect(css).not.toContain("article.folio-doc > h1:not(:first-child)");
  });

  it("table.style plain emits the full grid", () => {
    const css = themeOf('---\nstyle:\n  table.style: "plain"\n---\n\n');
    expect(css).toContain(
      "table.folio-table td, table.folio-table th { border: 1px solid var(--folio-rule); }",
    );
  });

  it("an unknown table.style keeps the theme's own", () => {
    const t = docTheme(
      '---\ntheme: modern\nstyle:\n  table.style: "zebra"\n---\n\n',
    );
    expect(t.tableStyle).toBe("striped");
  });

  it("a style key overrides its theme, key by key", () => {
    const t = docTheme(
      '---\ntheme: editorial\nstyle:\n  table.style: "plain"\n  chart.palette: "corporate"\n---\n\n',
    );
    expect(t.tableStyle).toBe("plain");
    expect(t.palette).toBe(PALETTES["corporate"]);
    // ...and everything else is still editorial.
    expect(t.h1Font).toBe(fontStack("Fraunces"));
    expect(t.bodySize).toBe("18px");
  });

  it("an unknown theme name falls back to the default look", () => {
    expect(docTheme("---\ntheme: literary\n---\n\n")).toEqual(docTheme(""));
  });

  it("figure.image.* keys set the document-wide image figure layout", () => {
    const t = docTheme(
      "---\nstyle:\n  figure.image.layout: float-right\n  figure.image.align: right\n  figure.image.width: 60%\n---\n\n",
    );
    expect(t.figureImage).toEqual({
      layout: "float-right",
      align: "right",
      width: "60%",
      // The document moves the figure; the theme still dresses it.
      radius: "3px",
      frame: "hairline",
      lift: "none",
      gap: "1.5em",
    });
    const css = themeOf(
      "---\nstyle:\n  figure.image.layout: float-right\n  figure.image.align: right\n  figure.image.width: 60%\n---\n\n",
    );
    expect(css).toContain("figure.folio-image");
    expect(css).toContain("float: right");
    expect(css).toContain("max-width: 60%");
    // scoped away from slides, which have their own placement
    expect(css).toContain("article.folio-doc:not([slides]) figure.folio-image");
  });

  it("figure.image.* defaults to block/center/100% and rejects junk", () => {
    expect(docTheme("").figureImage).toEqual({
      layout: "block",
      align: "center",
      width: "100%",
      radius: "3px",
      frame: "hairline",
      lift: "none",
      gap: "1.5em",
    });
    const t = docTheme(
      "---\nstyle:\n  figure.image.layout: sideways\n  figure.image.width: 60%; background: red\n---\n\n",
    );
    expect(t.figureImage.layout).toBe("block");
    expect(t.figureImage.width).toBe("100%"); // unsafe CSS rejected
  });
});

describe("the theme dresses the images (spec: docs/specs/images.md)", () => {
  const dress = (name: string, mode: Mode = "light"): string =>
    themeCss(presetTheme(name), mode);

  it("a style key moves the figure and leaves the theme's dress alone", () => {
    const plain = themeCss(presetTheme("editorial"), "light");
    const moved = themeOf(
      "---\ntheme: editorial\nstyle:\n  figure.image.layout: float-left\n---\n\n",
    );
    for (const css of [plain, moved]) {
      // editorial's matte: a padded, paper-white edge around the print
      expect(css).toContain("padding: 8px");
      expect(css).toContain("background: var(--folio-paper");
      expect(css).toContain("border-radius: 2px");
      expect(css).toContain("box-shadow: none");
    }
    expect(moved).toContain("float: left");
    expect(moved).not.toBe(plain);
  });

  it("every shipped theme dresses images its own way", () => {
    const seen = new Map<string, string[]>();
    for (const name of themeNames()) {
      const fi = presetTheme(name).figureImage;
      expect(fi.radius, name).toMatch(/^\d+(px)?$/);
      expect(fi.gap, name).toMatch(/^[\d.]+em$/);
      const css = dress(name);
      expect(css, name).toContain(`border-radius: ${fi.radius}`);
      if (fi.frame === "none") {
        expect(css, name).toContain("border: 0");
      } else if (fi.frame === "rule") {
        expect(css, name).toContain("border: 1px solid var(--folio-table-rule");
      } else {
        expect(css, name).toContain("border: 1px solid var(--folio-rule");
      }
      expect(css, name).toContain(
        fi.lift === "none" ? "box-shadow: none" : "box-shadow: 0",
      );
      // A theme's width reaches the figure, and so does its gap: above
      // and below for a block figure (never the margin shorthand - that
      // would wipe out the alignment), as the text's gutter when the
      // figure is wrapped.
      expect(css, name).toContain(`max-width: ${fi.width}`);
      if (fi.layout === "block") {
        expect(css, name).toContain(`margin-top: ${fi.gap}`);
        expect(css, name).toContain(`margin-bottom: ${fi.gap}`);
      } else {
        const side = fi.layout === "float-left" ? "left" : "right";
        expect(css, name).toContain(`float: ${side}`);
        expect(css, name).toContain(fi.gap);
      }
      const key = JSON.stringify(fi);
      seen.set(key, [...(seen.get(key) ?? []), name]);
    }
    // Distinct voices, not one shared rule: at most two themes may
    // agree, and the range spans squared to rounded and framed to bare.
    for (const [key, who] of seen) {
      expect(who.length, `${key}: ${who.join(", ")}`).toBeLessThanOrEqual(2);
    }
    const radii = themeNames().map((n) => presetTheme(n).figureImage.radius);
    expect(new Set(radii).size).toBeGreaterThanOrEqual(3);
    const frames = themeNames().map((n) => presetTheme(n).figureImage.frame);
    expect(new Set(frames).size).toBeGreaterThanOrEqual(3);
  });

  it("every theme sizes and places the pictures, wrapping text or not", () => {
    const fi = themeNames().map((n) => presetTheme(n).figureImage);
    // One size, one spot, all through the document: the theme says it
    // once, so the pictures agree with each other (spec: an academic
    // page's plates are all the same width, sitting in the same place).
    expect(new Set(fi.map((f) => f.width)).size).toBeGreaterThanOrEqual(4);
    // Some themes set the picture beside the prose and let the text run
    // down its side - that IS the layout, not an author's per-image call.
    expect(new Set(fi.map((f) => f.layout))).toEqual(
      new Set(["block", "float-right"]),
    );
    for (const name of themeNames()) {
      const css = dress(name);
      expect(css, name).toContain(
        `max-width: ${presetTheme(name).figureImage.width}`,
      );
      expect(css, name).toContain(
        "article.folio-doc:not([slides]) figure.folio-image {",
      );
    }
  });

  it("charts follow the theme's placement too", () => {
    for (const name of themeNames()) {
      const fc = presetTheme(name).figureChart;
      const css = dress(name);
      expect(css, name).toContain(
        "article.folio-doc:not([slides]) figure[data-chart-source]",
      );
      expect(css, name).toContain(`max-width: ${fc.width}`);
      if (fc.layout !== "block") {
        const side = fc.layout === "float-left" ? "left" : "right";
        expect(css, name).toContain(`float: ${side}`);
      }
    }
    // A document with no theme keeps its charts across the measure.
    expect(presetTheme(undefined).figureChart).toEqual({
      layout: "block",
      align: "center",
      width: "100%",
      gap: "1.6em",
    });
  });

  it("the lift is a shadow the rendition can carry", () => {
    const modern = presetTheme("modern");
    const light = themeCss(modern, "light");
    const dark = themeCss(modern, "dark");
    expect(light).toContain("rgba(15, 20, 30, 0.14)");
    expect(dark).toContain("rgba(0, 0, 0, 0.55)");
    // ...and a theme with no lift stays flat in both renditions.
    const swiss = themeCss(presetTheme("swiss"), "dark");
    expect(swiss).toContain("box-shadow: none");
  });

  it("the dress is scoped away from slides, which place their own images", () => {
    const css = dress("editorial");
    expect(css).toContain(
      "article.folio-doc:not([slides]) figure.folio-image img",
    );
  });

  it("the crop tool sees the bare picture, not the theme's dress", () => {
    // Cropping maps the drag to the painted pixels: a frame or matte
    // left in place shifts every selection by its own thickness.
    for (const name of [...themeNames(), "deck-clean"]) {
      const css = dress(name, "dark");
      const bare = /figure\.folio-image\.cropping img \{([^}]*)\}/.exec(css);
      expect(bare, name).not.toBeNull();
      const rule = bare?.[1] ?? "";
      for (const decl of [
        "border: 0",
        "padding: 0",
        "border-radius: 0",
        "box-shadow: none",
      ]) {
        expect(rule, `${name}: ${decl}`).toContain(decl);
      }
    }
  });
});

describe("shipped themes", () => {
  const names = themeNames();

  it("ships eleven themes, default first; the deck follows the mode", () => {
    expect(names).toHaveLength(11);
    expect(names[0]).toBe("default");
    expect(names).toContain("deck");
    // The pre-merge light deck is an unlisted legacy alias: still
    // rendered for old documents, no longer offered.
    expect(names).not.toContain("deck-clean");
    expect(themeInfo("deck-clean").label).toContain("legacy");
    expect(presetTheme("deck-clean").colors.dark.paper).toBe("#ffffff");
  });

  it("the deck theme flips its paper with the mode", () => {
    const deck = presetTheme("deck");
    expect(deck.colors.light.paper).toBe("#ffffff");
    expect(deck.colors.dark.paper).toBe("#14161c");
    expect(deck.slide.background.light).toBe("#ffffff");
    expect(deck.slide.background.dark).toBe("#14161c");
  });

  it("every theme names only bundled faces (offline, identical everywhere)", () => {
    for (const name of names) {
      const t = presetTheme(name);
      for (const stack of [t.bodyFont, t.h1Font, t.headingFont, t.monoFont]) {
        const family = /^"([^"]+)"/.exec(stack)?.[1] ?? "";
        expect(BUNDLED_FONTS, `${name}: ${stack}`).toContain(family);
      }
    }
  });

  // The bug this guards: three "themes" that differed by a font
  // size. Any two themes must differ on at least three visible axes.
  it("any two themes differ visibly", () => {
    const axes = (t: Theme): string[] => [
      t.bodyFont,
      t.h1Font,
      String(t.headingWeight),
      t.tableStyle,
      t.palette.light.join(),
      t.colors.light.paper,
      t.colors.light.accent,
      t.h1Align,
      t.h2Rule,
      t.h3Case,
      t.measure,
      JSON.stringify(t.figureImage),
    ];
    for (const a of names) {
      for (const b of names) {
        if (a >= b) continue;
        const ax = axes(presetTheme(a));
        const bx = axes(presetTheme(b));
        const diff = ax.filter((v, i) => v !== bx[i]).length;
        expect(diff, `${a} vs ${b}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  for (const mode of ["light", "dark"] as const) {
    it(`every theme is legible in the ${mode} rendition`, () => {
      for (const name of names) {
        const t = presetTheme(name);
        const c = t.colors[mode];
        const at = `${name} (${mode})`;
        // Body text: AAA. Muted text and links: AA.
        expect(contrast(c.ink, c.paper), `${at} ink`).toBeGreaterThanOrEqual(7);
        expect(
          contrast(c.heading, c.paper),
          `${at} heading`,
        ).toBeGreaterThanOrEqual(7);
        expect(
          contrast(c.muted, c.paper),
          `${at} muted`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(c.accent, c.paper),
          `${at} accent`,
        ).toBeGreaterThanOrEqual(4.5);
        // Chart series are graphics: 3:1 against the page.
        for (const s of t.palette[mode]) {
          expect(
            contrast(s, c.paper),
            `${at} series ${s}`,
          ).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }
});

describe("renditions", () => {
  it("the mode picks the theme's own colors", () => {
    const t = presetTheme("editorial");
    expect(themeOf("---\ntheme: editorial\n---\n\n", "light")).toContain(
      `--folio-paper: ${t.colors.light.paper};`,
    );
    expect(themeOf("---\ntheme: editorial\n---\n\n", "dark")).toContain(
      `--folio-paper: ${t.colors.dark.paper};`,
    );
  });

  it("print is the light rendition on white, even from dark", () => {
    const css = themeOf("---\ntheme: manuscript\n---\n\n", "dark");
    const print = css.slice(css.indexOf("@media print {\n      /* Print"));
    expect(print).toContain(
      `--folio-ink: ${presetTheme("manuscript").colors.light.ink};`,
    );
    expect(print).toContain("--folio-paper: #ffffff;");
  });

  it("a bundled family gets its category fallback; others a serif", () => {
    expect(fontStack("Inter")).toContain("sans-serif");
    expect(fontStack("Merriweather")).toBe('"Merriweather", Georgia, serif');
  });
});

describe("slides (docs/specs/slides.md)", () => {
  it("slide rules are scoped to [slides] and never apply to the plain document", () => {
    const css = themeOf("");
    expect(css).toContain("article.folio-doc[slides]");
    // Slide-only declarations must live only in [slides]-scoped rules.
    // (Other rules MAY be scoped away from slides with :not([slides]) -
    // e.g. figure.image.* layout, which slides replace with their own.)
    const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const chunk of noComments.split("}")) {
      if (!chunk.includes("--slide-h")) {
        continue;
      }
      const parts = chunk.split("{");
      const selector = parts.length > 1 ? parts[parts.length - 2] : chunk;
      expect(selector).toContain("[slides]");
    }
    expect(css).toContain("aspect-ratio: 16 / 9");
  });

  it("slide CSS scales the theme ramp by slide.scale", () => {
    const css = themeOf("---\nstyle:\n  slide.scale: 2\n---\n\n");
    expect(css).toContain("font-size: calc(16px * 2)");
  });

  it("slide.aspect 4/3 changes the slide aspect and print size", () => {
    const css = themeOf("---\nstyle:\n  slide.aspect: 4/3\n---\n\n");
    expect(css).toContain("aspect-ratio: 4 / 3");
  });

  it("slide rendering breaks every H1 onto its own printed page", () => {
    const css = themeOf("");
    expect(css).toContain("article.folio-doc[slides] .folio-slide");
    expect(css).toContain("break-before: page");
    // The H1 is the deck title, hidden while playing.
    expect(css).toContain("article.folio-doc[slides] > h1");
  });

  it("page.size is a typed style key, default a4, 16:9 maps to 16in 9in", () => {
    expect(docTheme("").pageSize).toBe("a4");
    expect(docTheme("---\nstyle:\n  page.size: letter\n---\n\n").pageSize).toBe(
      "letter",
    );
    expect(docTheme("---\nstyle:\n  page.size: 16:9\n---\n\n").pageSize).toBe(
      "16:9",
    );
    expect(docTheme("---\nstyle:\n  page.size: bogus\n---\n\n").pageSize).toBe(
      "a4",
    );
    expect(pageSizeCss("a4")).toBe("A4");
    expect(pageSizeCss("16:9")).toBe("16in 9in");
    expect(pageSizeCss("4:3")).toBe("10.67in 8in");
  });

  it("page.orientation turns the sheet on screen at the paper's own ratio", () => {
    // Portrait paper widens by its long/short side when it turns;
    // a deck size is landscape already, so PORTRAIT is what turns it.
    expect(pageWidthScale("a4", "portrait")).toBe(1);
    expect(pageWidthScale("a4", "landscape")).toBeCloseTo(297 / 210, 6);
    expect(pageWidthScale("a5", "landscape")).toBeCloseTo(210 / 148, 6);
    expect(pageWidthScale("letter", "landscape")).toBeCloseTo(11 / 8.5, 6);
    expect(pageWidthScale("16:9", "landscape")).toBe(1);
    expect(pageWidthScale("16:9", "portrait")).toBeCloseTo(9 / 16, 6);
    expect(pageWidthScale("4:3", "portrait")).toBeCloseTo(3 / 4, 6);

    // The measure is turned, never replaced - and the natural
    // orientation's stylesheet is the theme's own, untouched.
    const theme = presetTheme("default");
    expect(themeCss(theme, "light")).toContain(`max-width: ${theme.measure};`);
    expect(
      themeCss(theme, "light", pageWidthScale("a4", "landscape")),
    ).toContain(`max-width: calc(${theme.measure} * 1.4143);`);
  });

  it("deck themes default their paper to the slide aspect", () => {
    expect(docTheme("---\ntheme: deck\n---\n\n").pageSize).toBe("16:9");
    expect(docTheme("---\ntheme: deck-clean\n---\n\n").pageSize).toBe("16:9");
    // An explicit key still wins over the theme default.
    expect(
      docTheme("---\ntheme: deck\nstyle:\n  page.size: a4\n---\n\n").pageSize,
    ).toBe("a4");
  });

  it("deck themes ship with slide keys and pass the legibility rules", () => {
    for (const name of ["deck", "deck-clean"]) {
      const t = presetTheme(name);
      expect(t.slide.scale).toBeGreaterThan(1);
      expect(["16/9", "4/3"]).toContain(t.slide.aspect);
    }
  });
});

/**
 * The chrome style contract (the mechanical traps from PR #138, pinned
 * so they fail in `just test` instead of in review): the theme CSS is
 * one template literal, shared inspector-control rules must not use
 * the `font:` shorthand, one 28px control height, and print hides the
 * editing furniture including the inspected-column highlight.
 */
describe("chrome style contract", () => {
  it("the built theme CSS never contains a stray backtick", () => {
    for (const mode of ["light", "dark"] as const) {
      const css = themeCss(presetTheme("default"), mode);
      expect(css).not.toContain("`");
    }
  });

  it("shared inspector control rules: 28px height, 6px radius, no font shorthand", () => {
    const css = themeCss(presetTheme("default"), "light");
    const inputRule =
      /\.folio-inspector select,[^}]*?input:not\(\[type="checkbox"\]\) \{([^}]*)\}/.exec(
        css,
      )?.[1] ?? "";
    expect(inputRule).toContain("height: 28px");
    expect(inputRule).toContain("border-radius: 6px");
    // The shorthand resets font-style and outranks class rules (it
    // broke .insp-unit's italic) - pinned so it does not return.
    expect(inputRule).not.toMatch(/\bfont:/);
    const btnRule = /\.folio-inspector button \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(btnRule).toContain("height: 28px");
    expect(btnRule).toContain("border-radius: 6px");
  });

  it("the formula row is a full-width, tall textarea rule", () => {
    const css = themeCss(presetTheme("default"), "light");
    const fx =
      /\.folio-inspector \.insp-fx-row \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(fx).toContain("flex-basis: 100%");
    const expr =
      /\.folio-inspector \.insp-expr \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(expr).toContain("min-height");
    expect(expr).toContain("resize: vertical");
  });

  it("print hides the inspector and the inspected-column highlight", () => {
    const css = themeCss(presetTheme("default"), "light");
    const print = css.slice(css.indexOf("@media print"));
    expect(print).toContain(".folio-inspector");
    expect(print).toContain("figure[data-insp-col] td");
    expect(print).toContain("figure[data-insp-col] th");
  });
});
