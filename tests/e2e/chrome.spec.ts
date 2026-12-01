import { expect, test, type Page } from "@playwright/test";

/** The chrome restructure (spec: docs/specs/toolbar.md; design:
 * docs/design/stitch-ui-redesign/): the header names the document,
 * the paper-docked sub-bar works on it, and the bottom status bar
 * carries hints and honest metrics. */

async function open(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?doc=demo/examples/report.md");
  await page.locator("#the-doc h1").first().waitFor();
}

test.describe("document identity", () => {
  test("the header names the document by its title", async ({ page }) => {
    await open(page);
    await expect(page.locator("#doc-name")).toHaveText("Two-year sales report");
    await expect(page.locator("#save-pill")).toHaveText("Saved");
  });

  test("editing flips the pill to Edited; undo returns it to Saved", async ({
    page,
  }) => {
    await open(page);
    await expect(page.locator("#save-pill")).toHaveText("Saved");
    await expect(page.locator("#save-pill")).not.toHaveClass(/edited/);
    await page.locator("#the-doc p").first().click();
    await page.keyboard.type("New opening sentence. ");
    await expect(page.locator("#save-pill")).toHaveText("Edited");
    await expect(page.locator("#save-pill")).toHaveClass(/edited/);
    await page.keyboard.press("Control+z");
    await expect(page.locator("#save-pill")).toHaveText("Saved");
    await expect(page.locator("#save-pill")).not.toHaveClass(/edited/);
  });
});

test.describe("the header view cluster", () => {
  test("Present is its own dropdown, before the Write/Source switch", async ({
    page,
  }) => {
    await open(page);
    const order = await page
      .locator("header .toolbar > [data-overflow]")
      .evaluateAll((els) => els.map((el) => el.id));
    expect(order.indexOf("present-bar")).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("present-bar")).toBeLessThan(
      order.indexOf("view-switch"),
    );
    // The button says what it is, not just a play glyph.
    await expect(page.locator("#btn-play .play-word")).toHaveText("Present");
  });
});

test.describe("the sub-bar", () => {
  test("formatting and insertion live at the paper, not in the header", async ({
    page,
  }) => {
    await open(page);
    for (const id of ["#insert-bar", "#block-bar", "#fmt-bar", "#lists-bar"])
      await expect(page.locator(`#sub-bar ${id}`)).toHaveCount(1);
    for (const id of ["#block-bar", "#fmt-bar", "#insert-bar"])
      await expect(page.locator(`header ${id}`)).toHaveCount(0);
    // The Stitch order: Insert leads as the primary action, the
    // paragraph style follows it, then inline formats, then lists.
    const order = await page
      .locator("#sub-bar > .fmt")
      .evaluateAll((els) => els.map((el) => el.id));
    expect(order).toEqual(["insert-bar", "block-bar", "fmt-bar", "lists-bar"]);
  });

  test("the sub-bar stays docked over the paper while the page scrolls", async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() => window.scrollBy(0, 600));
    const top = await page
      .locator("#sub-bar")
      .evaluate((el) => el.getBoundingClientRect().top);
    // Just under the header, not scrolled away with the page.
    expect(top).toBeGreaterThanOrEqual(40);
    expect(top).toBeLessThanOrEqual(80);
  });

  test("the theme picker names the current theme and applies a pick", async ({
    page,
  }) => {
    await open(page);
    // report.md pins newsroom.
    await expect(page.locator("#theme-label")).toHaveText("Newsroom");
    await page.locator("#btn-theme-menu").click();
    await expect(page.locator("#theme-menu")).toBeVisible();
    // Every item carries its styling hint: the theme's two papers
    // (light then dark) as a chip beside the name - and the Deck
    // is ONE mode-following preset, white in light, dark in dark.
    const items = page.locator("#theme-menu > button");
    await expect(items).toHaveCount(11);
    await expect(items.locator(".theme-chip-half")).toHaveCount(22);
    const deck = page.locator('#theme-menu button[data-theme="deck"]');
    const halves = await deck
      .locator(".theme-chip-half")
      .evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).backgroundColor),
      );
    expect(halves).toEqual(["rgb(255, 255, 255)", "rgb(20, 22, 28)"]);
    // The tick rides the label's row, not the description's.
    await expect(
      page.locator("#theme-menu button[aria-checked='true'] .theme-head"),
    ).toHaveCount(1);
    await page.locator('#theme-menu button[data-theme="manuscript"]').click();
    await expect(page.locator("#theme-label")).toHaveText("Manuscript");
    // The frontmatter line changed through the same pipeline as the
    // settings dialog, as one undoable step.
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain(
      "theme: manuscript",
    );
    await page.locator("#btn-view").click();
    // Picking Folio removes the line entirely.
    await page.locator("#btn-theme-menu").click();
    await page.locator('#theme-menu button[data-theme="default"]').click();
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).not.toContain("theme:");
  });
});

test.describe("the status bar", () => {
  test("counts the document's words, not its markdown plumbing", async ({
    page,
  }) => {
    await open(page);
    const words = await page.locator("#word-count").textContent();
    expect(words).toMatch(/^\d+ words · Markdown$/);
    // Writing adds words at once.
    await page.locator("#the-doc p").first().click();
    await page.keyboard.type("Ten extra words appear right now today. ");
    const after = await page.locator("#word-count").textContent();
    expect(Number((after ?? "").replace(/\D.*/, ""))).toBeGreaterThan(
      Number((words ?? "").replace(/\D.*/, "")),
    );
  });

  test("source mode shows the caret's line and column", async ({ page }) => {
    await open(page);
    await page.locator("#btn-markdown").click();
    await expect(page.locator("#caret-pos")).toBeVisible();
    // The caret enters source mode wherever the document's caret
    // was; the position is named either way.
    await expect(page.locator("#caret-pos")).toHaveText(/^Ln \d+, Col \d+$/);
    await page.locator("#editor").click();
    await page.keyboard.press("Control+Home");
    await expect(page.locator("#caret-pos")).toHaveText("Ln 1, Col 1");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#caret-pos")).toHaveText("Ln 2, Col 1");
  });
});
