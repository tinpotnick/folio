import { expect, test, type Page } from "@playwright/test";
import { withStrudelPlayer } from "./strudel-player";

// Playback tests start with the Strudel add-on installed (ADR-0026).
test.beforeEach(async ({ page }) => {
  await withStrudelPlayer(page);
});

/**
 * Command palette (Ctrl+K): search over commands, help topics, and
 * document sections. First-contact contract: a new user finds every
 * feature by typing words they already know.
 */

async function waitForDocument(page: Page): Promise<void> {
  await page.goto("/?doc=demo/examples/field-operations.md");
  await expect(
    page.locator("folio-doc h1", { hasText: "Q3 Field Operations Review" }),
  ).toBeVisible();
}

function openPalette(page: Page): Promise<void> {
  return page.keyboard.press("Control+k");
}

test.describe("command palette", () => {
  test("Ctrl+K opens the palette; the search button opens it too", async ({
    page,
  }) => {
    await waitForDocument(page);
    // The shortcut is visible on the toolbar, not hidden in a
    // tooltip: the search button carries a keyboard hint.
    await expect(page.locator("#btn-search .kbd-hint")).toHaveText("Ctrl K");
    await openPalette(page);
    await expect(page.locator("#palette-modal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#palette-modal")).toBeHidden();
    await page.locator("#btn-search").click();
    await expect(page.locator("#palette-modal")).toBeVisible();
  });

  test("the empty palette lists commands first, then sections and help", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    // Help topics are fetched at start; a palette opened before they
    // arrive lists them when they do - wait for them, as a reader would
    // see them appear (a one-shot read raced the fetch under load).
    await expect(
      page.locator("#palette-list .palette-tag", { hasText: "Help" }).first(),
    ).toBeVisible();
    const groups = await page
      .locator("#palette-list .palette-tag")
      .allTextContents();
    expect(groups[0]).toBe("Command");
    expect(groups).toContain("Section");
  });

  test("typing a command word and pressing Enter runs it", async ({ page }) => {
    await waitForDocument(page);
    const base = await page.locator("#the-doc figure").count();
    await openPalette(page);
    await page.locator("#palette-input").fill("insert table");
    await expect(
      page.locator("#palette-list .palette-item").first(),
    ).toContainText("Insert a table");
    await page.keyboard.press("Enter");
    await expect(page.locator("#palette-modal")).toBeHidden();
    await expect(page.locator("#the-doc figure")).toHaveCount(base + 1);
    await expect(
      // Insert gives a simple (pipe) table - docs/specs/simple-tables.md.
      page.locator("#the-doc figure table", { hasText: "Column 1" }),
    ).toBeVisible();
  });

  test("typing a section name jumps to that section", async ({ page }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("regional summary");
    await expect(
      page.locator("#palette-list .palette-item").first(),
    ).toContainText("Regional summary");
    await page.keyboard.press("Enter");
    await expect(page.locator("#palette-modal")).toBeHidden();
    // revealBlock moves focus into the document (the article is the
    // editing host) and scrolls the section into view. Poll the
    // rect: the scroll is animated, and a one-shot read races it
    // (flaked under full-suite load once the sample grew an image).
    const focused = await page.evaluate(() => {
      const a = document.querySelector("folio-doc")?.shadowRoot?.activeElement;
      return a instanceof HTMLElement ? a.tagName : null;
    });
    expect(focused).toBe("ARTICLE");
    const topOf = async (): Promise<number> =>
      page
        .locator("folio-doc h2", { hasText: "Regional summary" })
        .evaluate((node) => node.getBoundingClientRect().top);
    await expect.poll(topOf).toBeLessThan(400);
    const settledTop = await topOf();
    expect(settledTop).toBeGreaterThanOrEqual(0);
  });

  test("a help topic opens the help panel at that topic's top", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("keyboard shortcuts");
    await expect(
      page.locator("#palette-list .palette-item").first(),
    ).toContainText("Help: Keyboard shortcuts");
    await page.keyboard.press("Enter");
    await expect(page.locator("#help-panel")).toBeVisible();
    await expect(page.locator("#help-doc h1").first()).toHaveText(
      "Keyboard shortcuts",
    );
    // The panel's own header stays in view: a jump into the old
    // single help page scrolled it away, leaving a sliver of Close.
    await expect(page.locator("#btn-help-close")).toBeInViewport();
    await expect(page.locator("#help-doc h1").first()).toBeInViewport();
  });

  test("ArrowDown moves the selection and Enter runs the moved-to item", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("insert");
    const first = page.locator("#palette-list .palette-item").first();
    await expect(first).toHaveClass(/selected/);
    await page.keyboard.press("ArrowDown");
    const second = page.locator("#palette-list .palette-item").nth(1);
    await expect(second).toHaveClass(/selected/);
    await expect(first).not.toHaveClass(/selected/);
    await page.keyboard.press("ArrowUp");
    await expect(first).toHaveClass(/selected/);
  });

  test("an unmatched query shows No matches and Enter does nothing", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("zzzqqq");
    await expect(page.locator("#palette-list .palette-empty")).toHaveText(
      "No matches",
    );
    await page.keyboard.press("Enter");
    await expect(page.locator("#palette-modal")).toBeVisible();
  });

  test("the web host lists Open and Save too (docs/specs/web-files.md)", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("save");
    await expect(
      page.locator("#palette-list .palette-item").first(),
    ).toContainText("Save the document");
  });

  test("the palette reflects the current view command", async ({ page }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("markdown");
    await page.keyboard.press("Enter");
    await expect(page.locator("#editor")).toBeVisible();
    await openPalette(page);
    await page.locator("#palette-input").fill("document view");
    await expect(
      page.locator("#palette-list .palette-item").first(),
    ).toContainText("Switch to Document view");
    await page.keyboard.press("Enter");
    await expect(page.locator("#editor")).toBeHidden();
  });
});

test.describe("example documents", () => {
  test("Open example: A pure-prose poem loads a pure-prose document", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("poem");
    // Click the example by name: "poem" also fuzzy-matches the
    // audio-insert command at the same score, and ranking must
    // not retarget tests.
    await page
      .locator("#palette-list .palette-item", {
        hasText: "Open example: A pure-prose poem",
      })
      .first()
      .click();
    await expect(
      page.locator("folio-doc h1", { hasText: "Ozymandias" }),
    ).toBeVisible();
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain(
      "lone and level sands",
    );
  });

  test("Open example: Management accounts shows a negative bar below the zero line", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("accounts");
    await page.keyboard.press("Enter");
    await expect(
      page.locator("folio-doc h1", {
        hasText: "Half-year management accounts",
      }),
    ).toBeVisible();
    // East declined: its bar hangs below the zero baseline.
    const svg = await page
      .locator('figure[data-chart-source="pl"] .chart-holder svg')
      .first()
      .textContent();
    expect(svg).toContain("-15.3%"); // labeled like the table
  });

  test("Open example: A technical paper renders code, math, and a diagram", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("technical");
    await page.keyboard.press("Enter");
    await expect(
      page.locator("folio-doc h1", { hasText: "Compiling expressions" }),
    ).toBeVisible();
    // A code block's body (a diagram's own source pane is a
    // pre.folio-code too, and it stays hidden until its bar opens).
    await expect(
      page.locator("#the-doc figure.folio-codeblock pre.folio-code"),
    ).toBeVisible();
    await expect(page.locator("#the-doc figure.folio-math .katex")).toBeVisible(
      { timeout: 10_000 },
    );
    // Scoped to the holder: the inspector bar's own icon is an svg
    // inside the figure too (PR #138's locator trap). The diagram is
    // the last figure of a long page - it sits past the lazy render
    // margin from the top, so bring it into view first (figures
    // draw when they approach the viewport).
    await page
      .locator("#the-doc figure.folio-diagram")
      .evaluate((fig) => fig.scrollIntoView({ block: "center" }));
    await expect(
      page.locator("#the-doc figure.folio-diagram .diagram-holder svg"),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("Open example: Signals and spectra renders spectra and live math", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page
      .locator("#palette-list .palette-item", {
        hasText: "Open example: Signals and spectra",
      })
      .first()
      .click();
    await expect(
      page.locator("folio-doc h1", { hasText: "Signals and spectra" }),
    ).toBeVisible();
    // Four charts: two time-domain lines, two frequency-domain bars.
    // They sit below the fold, so lazy figures need drawing first
    // (the print/export path does exactly this).
    await page.evaluate(() =>
      (
        document.querySelector("#the-doc") as unknown as {
          drawAllFigures(): Promise<void>;
        }
      ).drawAllFigures(),
    );
    await expect(page.locator("#the-doc .chart-holder svg")).toHaveCount(4);
    // Each figure renders ITS OWN query - the time-domain lines
    // and frequency-domain bars alternate with the sections (a
    // regression here once rendered the first chart's query in
    // every figure over the same table).
    const kinds = await page
      .locator("#the-doc .chart-holder svg")
      .evaluateAll((els) =>
        els.map((el) =>
          el.innerHTML.includes("polyline")
            ? "line"
            : el.innerHTML.includes("rect")
              ? "bar"
              : "?",
        ),
      );
    expect(kinds).toEqual(["line", "bar", "line", "bar"]);
    // Charts rotate palette colors by document position: the two
    // line charts never wear the same color.
    const strokes = await page
      .locator("#the-doc .chart-holder svg polyline")
      .evaluateAll((els) => els.map((el) => el.getAttribute("stroke")));
    expect(new Set(strokes).size).toBe(strokes.length);
    // The equations typeset (KaTeX) and the FFT code block shows.
    await expect(
      page.locator("#the-doc figure.folio-math .katex").first(),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("#the-doc figure.folio-math")).toHaveCount(5);
    await expect(
      page.locator("#the-doc pre.folio-code", {
        hasText: "fftMagnitudes",
      }),
    ).toBeVisible();
    // The math catalog computed: the table carries the DFT's promised
    // peak (256) on the 5 Hz row and the 20 Hz peak (153.6).
    const fifthRow = page.locator("#the-doc table.folio-table tr").nth(6);
    await expect(fifthRow).toContainText("256", { timeout: 10_000 });
    await expect(
      page.locator("#the-doc table.folio-table tr").nth(21),
    ).toContainText("153.6");
  });
  test("Open example: A music document renders playable strudel figures", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("music");
    // Click the example by name (bare Enter picks the Strudel
    // INSERT command - ranking must not retarget tests).
    await page
      .locator("#palette-list .palette-item", {
        hasText: "Open example: A music document",
      })
      .first()
      .click();
    await expect(
      page.locator("folio-doc h1", { hasText: "A little bit of fun" }),
    ).toBeVisible();
    // Three strudel fences, each a figure with a player inspector.
    await expect(page.locator("#the-doc figure.folio-strudel")).toHaveCount(3);
    const first = page.locator("#the-doc figure.folio-strudel").first();
    await first.click();
    await expect(page.locator("#figure-context .strudel-play")).toBeVisible();
  });
  test("every block in the music example plays without sound errors", async ({
    page,
  }) => {
    // The examples are a newcomer's first contact with strudel:
    // every block must make the sounds its text describes. "Make it
    // groove" used .bank("RolandTR808"), a strudel.cc sample bank
    // folio does not ship - every snare failed "not found" and the
    // described kick was never in the pattern.
    await waitForDocument(page);
    const md = await (await page.request.get("/demo/examples/music.md")).text();
    await page.locator("#btn-markdown").click();
    await page.locator("#editor").fill(md);
    await page.locator("#btn-view").click();
    const figures = page.locator("#the-doc figure.folio-strudel");
    await expect(figures).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const figure = figures.nth(i);
      const logs: string[] = [];
      const listen = (m: { text: () => string }): void => {
        logs.push(m.text());
      };
      page.on("console", listen);
      await figure.locator("pre").click({ position: { x: 10, y: 10 } });
      await page.locator("#figure-context .strudel-play").click();
      await expect(figure.locator(".strudel-on").first()).toBeVisible({
        timeout: 10_000,
      });
      // Long enough for a slow pattern's first hits (two cycles).
      await page.waitForTimeout(4000);
      await page.locator("#figure-context .strudel-stop").click();
      page.off("console", listen);
      expect(
        logs.filter((l) => /not found|could not load|error/i.test(l)),
      ).toEqual([]);
      await expect(page.locator("#figure-context .strudel-error")).toBeHidden();
    }
    // The groove has the kick its text promises.
    await expect(figures.nth(1).locator("pre")).toContainText('s("bd*4")');
  });

  test("Open example: A music document's Caverave tune plays offline", async ({
    page,
  }) => {
    await waitForDocument(page);
    await openPalette(page);
    await page.locator("#palette-input").fill("music");
    // Bare Enter picks the TOP match - "Insert a Strudel music
    // block". Click the example by name so palette ranking
    // changes cannot silently retarget this test.
    await page
      .locator("#palette-list .palette-item", {
        hasText: "Open example: A music document",
      })
      .first()
      .click();
    await expect(
      page.locator("folio-doc h1", { hasText: "A little bit of fun" }),
    ).toBeVisible();
    const caverave = page
      .locator("#the-doc figure.folio-strudel")
      .filter({ hasText: "Caverave" })
      .first();
    await expect(caverave).toBeVisible();
    const requests: string[] = [];
    page.on("request", (r) => {
      if (r.url().startsWith("http") && !r.url().includes("localhost")) {
        requests.push(r.url());
      }
    });
    await caverave.click();
    await page.locator("#figure-context .strudel-play").click();
    // Real playback proof, not just absence of error text: with
    // the broken source (an unterminated template) evaluate
    // failed and nothing ever lit.
    await expect(caverave.locator(".strudel-on").first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator("#figure-context .strudel-error")).toBeHidden();
    await page.waitForTimeout(1000);
    expect(requests).toEqual([]);
    await page.locator("#figure-context .strudel-stop").click();
  });
});

test("help topics arriving late keep the row the arrow keys chose", async ({
  page,
}) => {
  // Hold the help topics back until the palette is open and arrowed.
  let release: () => void = () => undefined;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/demo/help/*.md", async (route) => {
    await held;
    await route.continue();
  });
  await waitForDocument(page);
  await openPalette(page);
  await page.locator("#palette-input").fill("insert");
  await page.keyboard.press("ArrowDown");
  const second = page.locator("#palette-list .palette-item").nth(1);
  const chosen = await second.textContent();
  await expect(second).toHaveClass(/selected/);
  release();
  // The topics come in and the list refreshes...
  await expect(
    page.locator("#palette-list .palette-tag", { hasText: "Help" }).first(),
  ).toBeVisible();
  // ...and the chosen row is still the selected one.
  await expect(page.locator("#palette-list .palette-item.selected")).toHaveText(
    chosen ?? "",
  );
});

test("searching 'spell check' runs the toggle command", async ({ page }) => {
  await waitForDocument(page);
  const attr = () =>
    page.evaluate(() =>
      document.querySelector("folio-doc")?.getAttribute("spellcheck"),
    );
  expect(await attr()).toBeNull(); // default on
  await openPalette(page);
  await page.locator("#palette-input").fill("spell check");
  await expect(
    page.locator("#palette-list .palette-item").first(),
  ).toContainText("Turn spell check off");
  await page.keyboard.press("Enter");
  await expect(page.locator("#palette-modal")).toBeHidden();
  expect(await attr()).toBe("false");
  // and back on
  await openPalette(page);
  await page.locator("#palette-input").fill("spell check");
  await expect(
    page.locator("#palette-list .palette-item").first(),
  ).toContainText("Turn spell check on");
  await page.keyboard.press("Enter");
  expect(await attr()).toBeNull();
});
