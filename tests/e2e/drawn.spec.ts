import { expect, test, type Page } from "@playwright/test";
import { readThrough, scrollToFigure } from "./reader";

/** Drawn code blocks (spec: docs/specs/drawn-blocks.md). */

async function loadDoc(page: Page, markdown: string): Promise<void> {
  await page.goto("/");
  await page.locator("folio-doc h1").first().waitFor();
  await page.locator("#btn-markdown").click();
  await page.locator("#editor").fill(markdown);
  await page.locator("#btn-view").click();
  await page.locator("#the-doc h1").first().waitFor();
}

test.describe("Graphviz", () => {
  test("the sample draws its graphs, themed, with no errors", async ({
    page,
  }) => {
    await page.goto("/?doc=demo/examples/drawings.md");
    const views = page.locator("#the-doc figure.folio-dot .code-view svg");
    await expect(views).toHaveCount(2, { timeout: 15_000 });
    await expect(page.locator("#the-doc .drawn-error")).toHaveCount(0);
    // Nodes carry the theme's text face, not Times.
    const font = await views
      .first()
      .locator("text")
      .first()
      .getAttribute("font-family");
    expect(font).toContain("Literata");
    // Code hidden until a click.
    await expect(
      page.locator("#the-doc figure.folio-dot pre.folio-code").first(),
    ).toBeHidden();
  });

  test("editing redraws; a syntax error is the figure", async ({ page }) => {
    await loadDoc(page, "# T\n\n```dot\ndigraph { a -> b }\n```\n");
    const fig = page.locator("#the-doc figure.folio-dot");
    await expect(fig.locator(".code-view svg g.node")).toHaveCount(2, {
      timeout: 10_000,
    });
    await fig.locator(".code-view").click();
    await fig.locator("pre.folio-code code").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.type(" b -> c");
    await expect(fig.locator(".code-view svg g.node")).toHaveCount(3, {
      timeout: 10_000,
    });
    await page.keyboard.type(" -> ");
    await expect(fig.locator(".drawn-error")).toContainText("Diagram error", {
      timeout: 10_000,
    });
  });

  test("DOT links cannot run script", async ({ page }) => {
    await loadDoc(
      page,
      '# T\n\n```dot\ndigraph { a [URL="javascript:alert(1)"] }\n```\n',
    );
    const view = page.locator("#the-doc figure.folio-dot .code-view");
    await expect(view.locator("svg")).toBeVisible({ timeout: 10_000 });
    expect(await view.innerHTML()).not.toContain("javascript");
  });

  test("the palette inserts a diagram", async ({ page }) => {
    await loadDoc(page, "# T\n\nIntro\n");
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("graphviz");
    await page.keyboard.press("Enter");
    await expect(
      page.locator("#the-doc figure.folio-dot .code-view svg"),
    ).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("Vega-Lite", () => {
  test("the sample's charts read the dataset, and follow its edits", async ({
    page,
  }) => {
    await page.goto("/?doc=demo/examples/drawings.md");
    await page.locator("#the-doc h1").first().waitFor();
    await readThrough(page);
    const views = page.locator(
      "#the-doc figure.folio-vega-lite .code-view svg",
    );
    await expect(views).toHaveCount(2, { timeout: 20_000 });
    await expect(page.locator("#the-doc .drawn-error")).toHaveCount(0);
    const heat = views.first();
    const before = await heat.innerHTML();
    const cell = page.locator(
      '#the-doc figure[data-table-id="visits"] td[data-row-index="0"][data-col-index="2"]',
    );
    await cell.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("400");
    await page.keyboard.press("Tab");
    await expect
      .poll(() => heat.innerHTML(), { timeout: 10_000 })
      .not.toBe(before);
  });

  test("URL data is refused: documents render offline", async ({ page }) => {
    const remote: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("example.com")) remote.push(r.url());
    });
    await loadDoc(
      page,
      '# T\n\n```vega-lite\n{"data": {"url": "https://example.com/d.csv"}, "mark": "point"}\n```\n',
    );
    await expect(page.locator("#the-doc .drawn-error")).toContainText(
      "render offline",
      { timeout: 15_000 },
    );
    expect(remote).toEqual([]);
  });

  test("invalid JSON says so, and the palette inserts a chart", async ({
    page,
  }) => {
    await loadDoc(page, "# T\n\n```vega-lite\n{ nope\n```\n\nIntro\n");
    await expect(page.locator("#the-doc .drawn-error")).toContainText(
      "not valid JSON",
      { timeout: 15_000 },
    );
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("vega");
    await page.keyboard.press("Enter");
    await expect(
      page.locator("#the-doc figure.folio-vega-lite .code-view svg"),
    ).toHaveCount(1, { timeout: 15_000 });
  });
});

test.describe("SVG drawings", () => {
  test("the sample draws, following the theme's ink", async ({ page }) => {
    await page.goto("/?doc=demo/examples/drawings.md");
    await scrollToFigure(page.locator("#the-doc figure.folio-svg"));
    const svg = page.locator("#the-doc figure.folio-svg .code-view svg");
    await expect(svg).toBeVisible({ timeout: 10_000 });
    const ink = await svg
      .locator("text")
      .first()
      .evaluate((el) => getComputedStyle(el).fill);
    const article = await page
      .locator("#the-doc article")
      .evaluate((el) => getComputedStyle(el).color);
    expect(ink).toBe(article);
  });

  test("scripts, handlers and outside loads are removed", async ({ page }) => {
    const remote: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("example.com")) remote.push(r.url());
    });
    let alerted = false;
    page.on("dialog", (d) => {
      alerted = true;
      void d.dismiss();
    });
    await loadDoc(
      page,
      '# T\n\n```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>alert(1)</script><rect width="5" height="5" onclick="alert(2)"/><image href="https://example.com/x.png" width="5" height="5"/></svg>\n```\n',
    );
    const view = page.locator("#the-doc figure.folio-svg .code-view");
    await expect(view.locator("rect")).toHaveCount(1);
    const html = await view.innerHTML();
    expect(html).not.toMatch(/script|onclick|example\.com/);
    await view.locator("rect").click({ force: true });
    expect(alerted).toBe(false);
    expect(remote).toEqual([]);
  });

  /**
   * Deleting a figure is a PAGE edit before it is a model edit: the
   * engine removes the element. WebKitGTK - the desktop app's engine -
   * reports no input event for it, so the model stays a step behind the
   * page. Everything that READS the document must adopt the page first,
   * or the deleted drawing comes back: in the Markdown view, and in the
   * document view when the next block re-renders it. Report (2026-12):
   * "I add svg, I delete it, I go to markdown - it is still there, and
   * back in the editor it has reappeared".
   */
  test("a drawing deleted out of the page is gone from the Markdown view too", async ({
    page,
  }) => {
    await loadDoc(
      page,
      '# T\n\nIntro\n\n```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10"><rect width="5" height="5"/></svg>\n```\n',
    );
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(1);
    // The caret sits in the text above the drawing, as it does when a
    // reader backspaces past its end.
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    // The engine's delete: the key goes down, the figure leaves the
    // page in the DOM, and no input event follows it (WebKitGTK's
    // behaviour - a figure is not a caret target).
    await page.keyboard.down("Backspace");
    await page.evaluate(() => {
      const host = document.querySelector("#the-doc") as HTMLElement & {
        shadowRoot: ShadowRoot;
      };
      host.shadowRoot
        .querySelector("article.folio-doc > figure.folio-svg")
        ?.remove();
    });
    await page.keyboard.up("Backspace");
    // The Markdown view: the host serializes the document here.
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).not.toContain("```svg");
    // Back in the document view, the next block cannot draw it again.
    await page.locator("#btn-view").click();
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(0);
    await page.locator("#btn-insert-menu").click();
    await page
      .locator('#insert-menu [data-insert="Insert a Graphviz diagram (DOT)"]')
      .click();
    await expect(page.locator("#the-doc figure.folio-dot")).toHaveCount(1);
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(0);
  });

  /**
   * The engine's delete does not remove a drawing whole: it takes the
   * PICTURE (the one part that is not editable) and leaves the code,
   * hidden until the header opens. The drawing looked gone, the block
   * was not - and the next render drew it back. No picture, no block.
   */
  test("a drawing whose picture the engine deleted is gone for good", async ({
    page,
  }) => {
    await loadDoc(
      page,
      '# T\n\nIntro\n\n```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10"><rect width="5" height="5"/></svg>\n```\n',
    );
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(1);
    // Backspace on the drawing: the picture leaves the page, no input
    // event reports it (WebKitGTK - a figure is not a caret target).
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    await page.keyboard.down("Backspace");
    await page.evaluate(() => {
      const host = document.querySelector("#the-doc") as HTMLElement & {
        shadowRoot: ShadowRoot;
      };
      host.shadowRoot
        .querySelector("article.folio-doc > figure.folio-svg .code-view")
        ?.remove();
    });
    await page.keyboard.up("Backspace");
    // The source view is where the reader checks.
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).not.toContain("```svg");
    await page.locator("#btn-view").click();
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(0);
  });

  test("a drawing the engine deleted into leaves no empty fence behind", async ({
    page,
  }) => {
    await loadDoc(
      page,
      '# T\n\nIntro\n\n```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10"><rect width="5" height="5"/></svg>\n```\n',
    );
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(1);
    // Backspacing through the figure takes its parts one at a time: the
    // picture, then the code body. A figure with no body is no longer a
    // code block - it drew "not valid SVG" and left an empty ```svg
    // fence in the source.
    // One Backspace at a time through the figure: the picture, then the
    // code body - no input event for either.
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    await page.keyboard.down("Backspace");
    await page.evaluate(() => {
      const host = document.querySelector("#the-doc") as HTMLElement & {
        shadowRoot: ShadowRoot;
      };
      const fig = host.shadowRoot.querySelector(
        "article.folio-doc > figure.folio-svg",
      );
      fig?.querySelector(".code-view")?.remove();
      fig?.querySelector("pre.folio-code")?.remove();
    });
    await page.keyboard.up("Backspace");
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).not.toContain("```svg");
    await page.locator("#btn-view").click();
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(0);
  });

  /**
   * A drawing is one unit: its picture and its code pane are parts of
   * the block, not text in the flow. Editable all the way through, the
   * engine treated them as its own content - Backspace deleted the
   * PICTURE and left the code, so the drawing vanished and came back on
   * the next render, and Delete at the end of the paragraph above merged
   * the markup into it as raw text (report, 2026-12: "I click before the
   * svg, del - it goes, but now I see the raw text").
   */
  test("Delete above a drawing removes the block, not its parts", async ({
    page,
  }) => {
    await loadDoc(
      page,
      '# T\n\nIntro\n\n```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10"><rect width="5" height="5"/></svg>\n```\n',
    );
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(1);
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Delete");
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(0);
    // The markup never lands in the prose as text.
    await expect(page.locator("#the-doc p")).toHaveText("Intro");
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).not.toContain("```svg");
  });

  test("a caret reaches past a trailing drawing, and Backspace there removes it", async ({
    page,
  }) => {
    await loadDoc(
      page,
      '# T\n\nIntro\n\n```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10"><rect width="5" height="5"/></svg>\n```\n',
    );
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(1);
    // ArrowDown past the drawing makes a paragraph below it - the caret
    // could not get there at all before.
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#the-doc p")).toHaveCount(2);
    await page.keyboard.press("Backspace");
    await expect(page.locator("#the-doc figure.folio-svg")).toHaveCount(0);
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).not.toContain("```svg");
  });

  test("markup that is not SVG says so; the palette inserts one", async ({
    page,
  }) => {
    await loadDoc(page, "# T\n\n```svg\n<div>no</div>\n```\n\nIntro\n");
    await expect(page.locator("#the-doc .drawn-error")).toContainText(
      "Drawing error: not valid SVG",
    );
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("svg drawing");
    await page.keyboard.press("Enter");
    await expect(
      page.locator("#the-doc figure.folio-svg .code-view svg"),
    ).toHaveCount(1);
  });
});

test.describe("ABC sheet music", () => {
  test("the sample engraves a score in the theme's ink", async ({ page }) => {
    await page.goto("/?doc=demo/examples/drawings.md");
    await scrollToFigure(page.locator("#the-doc figure.folio-abc"));
    const score = page.locator("#the-doc figure.folio-abc .abc-score svg");
    await expect(score).toBeVisible({ timeout: 15_000 });
    expect(await score.locator(".abcjs-note").count()).toBeGreaterThan(20);
    await expect(
      page.locator("#the-doc figure.folio-abc .drawn-error"),
    ).toHaveCount(0);
  });

  test("Play sounds it offline; Stop silences it", async ({ page }) => {
    const remote: string[] = [];
    page.on("request", (r) => {
      if (!r.url().includes("localhost")) remote.push(r.url());
    });
    await page.goto("/?doc=demo/examples/drawings.md");
    const fig = page.locator("#the-doc figure.folio-abc");
    await scrollToFigure(fig);
    await expect(fig.locator(".abc-score svg")).toBeVisible({
      timeout: 15_000,
    });
    await fig.locator(".code-view").click();
    // The player controls ride the bar, morphed into the panel.
    await page.locator("#figure-context .abc-play").click();
    await expect(fig).toHaveAttribute("data-playing", "true");
    await expect(page.locator("#figure-context .abc-play")).toContainText(
      "Playing",
    );
    await page.locator("#figure-context .abc-stop").click();
    await expect(fig).not.toHaveAttribute("data-playing", "true");
    // No soundfont (or anything else) was fetched.
    expect(remote).toEqual([]);
  });

  test("text that is not a tune says so; the palette inserts one", async ({
    page,
  }) => {
    await loadDoc(page, "# T\n\n```abc\nT:Only a title\n```\n\nIntro\n");
    await expect(page.locator("#the-doc .drawn-error")).toContainText(
      "Music error",
      { timeout: 10_000 },
    );
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("sheet music");
    await page.keyboard.press("Enter");
    await expect(
      page.locator("#the-doc figure.folio-abc .abc-score svg"),
    ).toHaveCount(1, { timeout: 10_000 });
  });
});
