import { expect, test, type Page } from "@playwright/test";

/** The sub-bar's figure context (docs/design/
 * sub-bar-figure-context.md): clicking inside a table or chart
 * moves its inspector bar into the sub-bar - the same controls,
 * ids and handlers - and the prose groups step aside until the
 * click leaves the figure. The dismissal contract is unchanged:
 * hide on any click outside the figure, Esc inside the bar, no
 * close button. */

async function loadDoc(page: Page, markdown: string): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.locator("folio-doc h1").first().waitFor();
  await page.locator("#btn-markdown").click();
  await page.locator("#editor").fill(markdown);
  await page.locator("#btn-view").click();
  await page.locator("#the-doc h1").first().waitFor();
}

const DOC = `# T

::: table {#budget}
columns:
  - {name: k, type: text}
  - {name: v, type: number}
data:
  - [a, 1]
  - [b, 2]
:::

::: chart {#c}
source: @budget
query: {select: [k, v]}
type: bar
:::
`;

test("a chart click morphs the sub-bar; edits apply from it", async ({
  page,
}) => {
  await loadDoc(page, DOC);
  await page.locator("#the-doc figure[data-chart-source]").click();
  await expect(page.locator("#figure-context .folio-inspector")).toBeVisible();
  // The prose groups stepped aside.
  await expect(page.locator("#insert-bar")).toBeHidden();
  await expect(page.locator("#fmt-bar")).toBeHidden();
  // Nothing appeared in flow above the figure.
  await expect(
    page.locator("#the-doc figure[data-chart-source] .folio-inspector"),
  ).toHaveCount(0);

  // An edit from the slot reaches the source and redraws.
  await page.locator("#figure-context .insp-caption").fill("Cap!");
  await page.locator("#figure-context .insp-caption").press("Enter");
  await page.locator("#btn-markdown").click();
  expect(await page.locator("#editor").inputValue()).toContain(
    'caption: "Cap!"',
  );
  await page.locator("#btn-view").click();
});

test("a press on the morphed bar keeps the context (the hit area)", async ({
  page,
}) => {
  await loadDoc(page, DOC);
  await page.locator("#the-doc td").first().click();
  const bar = page.locator("#figure-context .folio-inspector");
  await expect(bar).toBeVisible();
  // Clicking around the panel's controls is not a click outside the
  // figure: the mode survives.
  await page.locator("#figure-context .insp-caption").click();
  await expect(bar).toBeVisible();
  await page.locator("#figure-context .insp-caption").fill("x");
  await expect(bar).toBeVisible();
});

test("the context leaves on outside clicks, Esc, and new documents", async ({
  page,
}) => {
  await loadDoc(page, DOC);
  const bar = page.locator("#figure-context .folio-inspector");

  // Outside: the desk around the page.
  await page.locator("#the-doc td").first().click();
  await expect(bar).toBeVisible();
  await page.mouse.click(20, 750);
  await expect(bar).toBeHidden();
  await expect(page.locator("#insert-bar")).toBeVisible();

  // Outside: the host's own chrome.
  await page.locator("#the-doc td").first().click();
  await expect(bar).toBeVisible();
  await page.locator("#btn-mode").click();
  await expect(bar).toBeHidden();

  // Esc inside the bar dismisses early.
  await page.locator("#the-doc td").first().click();
  await expect(bar).toBeVisible();
  await page.locator("#figure-context .insp-caption").click();
  await page.keyboard.press("Escape");
  await expect(bar).toBeHidden();
  await expect(page.locator("#lists-bar")).toBeVisible();

  // A new document is a new set of figures.
  await page.locator("#the-doc td").first().click();
  await expect(bar).toBeVisible();
  await page.locator("#btn-new").click();
  await page.locator("#the-doc h1").first().waitFor();
  await expect(bar).toBeHidden();
  await expect(page.locator("#fmt-bar")).toBeVisible();
});

test("a second figure swaps the context, not a second bar", async ({
  page,
}) => {
  await loadDoc(page, DOC);
  await page.locator("#the-doc td").first().click();
  await expect(page.locator("#figure-context .folio-inspector")).toBeVisible();
  await page
    .locator("#the-doc figure[data-chart-source] .chart-holder")
    .click({ position: { x: 6, y: 6 } });
  // The chart's bar REPLACES the table's - one context at a time.
  await expect(
    page.locator("#figure-context .folio-inspector .insp-source"),
  ).toBeVisible();
  await expect(page.locator("#figure-context .folio-inspector")).toHaveCount(1);
});

test("the inspected column keeps its highlight with the bar gone", async ({
  page,
}) => {
  await loadDoc(page, DOC);
  await page.locator("#the-doc th").first().click();
  await expect(page.locator("#figure-context .folio-inspector")).toBeVisible();
  // The figure carries the morph's twin of the :has() highlight.
  await expect(page.locator("#the-doc figure[data-table-id]")).toHaveClass(
    /insp-slotted/,
  );
});

test("revealing the context never moves the page", async ({ page }) => {
  await loadDoc(page, DOC);
  const cell = page.locator("#the-doc td").first();
  const before = await cell.boundingBox();
  await cell.click();
  await expect(page.locator("#figure-context .folio-inspector")).toBeVisible();
  const after = await cell.boundingBox();
  expect(after?.y).toBe(before?.y);
});
