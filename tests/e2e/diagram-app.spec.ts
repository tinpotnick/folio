import { expect, test, type Locator, type Page } from "@playwright/test";

/** The full-screen diagram app (spec: docs/specs/diagram-app.md). */

const FLOW = `# T

::: mermaid {#flowapp}
graph TD
  A[Start] --> B{Choice}
  B -->|yes| C[End one]
:::

Intro
`;

const GANTT = `# T

::: mermaid {#ganttapp}
gantt
  title Plan
  dateFormat YYYY-MM-DD
  section Build
  Design :a1, 2026-01-05, 5d
  Build :a2, after a1, 8d
:::

Intro
`;

async function loadDoc(page: Page, markdown: string): Promise<void> {
  await page.goto("/");
  await page.locator("folio-doc h1").first().waitFor();
  await page.locator("#btn-markdown").click();
  await page.locator("#editor").fill(markdown);
  await page.locator("#btn-view").click();
  await page.locator("#the-doc h1").first().waitFor();
}

/** The app's overlay (a singleton in the shadow root). */
function appOf(page: Page): Locator {
  return page.locator("folio-doc .folio-diagram-app");
}

/** Open the document's diagram through the bar's own door. */
async function openApp(page: Page): Promise<Locator> {
  const fig = page.locator("#the-doc figure.folio-diagram");
  await fig.locator(".diagram-holder svg").first().waitFor();
  await fig.locator(".diagram-holder").click();
  await page.locator("#figure-context .diagram-app-open").click();
  const app = appOf(page);
  await expect(app).toBeVisible();
  return app;
}

test("the bar's door opens the picture and its source full-screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await loadDoc(page, FLOW);
  const app = await openApp(page);
  // Full-bleed: it owns the viewport (no card, no backdrop).
  const box = await app.boundingBox();
  const vp = page.viewportSize();
  expect(box?.width).toBe(vp?.width);
  expect(box?.height).toBe(vp?.height);
  await expect(app.locator(".dapp-title")).toContainText("Flowchart");
  // The SAME figure: its bar (no door back to itself), its picture, its
  // editable source as a column beside the picture.
  const figure = app.locator("figure.folio-diagram");
  await expect(figure.locator(".diagram-holder svg")).toBeVisible();
  await expect(figure.locator("textarea.dapp-source")).toHaveValue(/graph TD/);
  await expect(figure.locator(".diagram-type")).toBeVisible();
  await expect(figure.locator(".diagram-app-open")).toHaveCount(0);
  // Side by side, picture first: the canvas is left of the source.
  const pic = await figure.locator(".diagram-holder").boundingBox();
  const src = await figure.locator("textarea.dapp-source").boundingBox();
  expect(pic?.x).toBeLessThan(src?.x ?? 0);
  expect((pic?.width ?? 0) + (src?.width ?? 0)).toBeGreaterThan(600);
});

test("the app's picture is the flowchart's canvas: drag connects, Delete removes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await loadDoc(page, FLOW);
  const app = await openApp(page);
  const source = app.locator("textarea.dapp-source");
  const node = (id: string): Locator =>
    app.locator(`.diagram-holder svg g.node[id*="-flowchart-${id}-"]`);
  await expect(node("A")).toBeVisible();
  // Drag A onto C: one edge, one undo step, straight into the model.
  const a = await node("A").boundingBox();
  const c = await node("C").boundingBox();
  if (!a || !c) throw new Error("no node box");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 30, a.y + a.height / 2 + 30, {
    steps: 4,
  });
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(source).toHaveValue(/A\[Start\] --> C\[End one\]/);
  // Delete removes the selection in the app, never the block.
  await node("B").click();
  await page.keyboard.press("Delete");
  await expect(source).not.toHaveValue(/B\{Choice\}/);
  await expect(page.locator("#editor")).not.toHaveValue(/^$/);
});

test("typing the source beside the picture redraws it, one undo step", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await loadDoc(page, FLOW);
  const app = await openApp(page);
  const source = app.locator("textarea.dapp-source");
  // The pane is the block's text: put the caret at its end and type a
  // node, the way the page's pane works.
  await source.click();
  await source.press("Control+End");
  await page.keyboard.type("\n  C --> D[Done]");
  await expect(source).toHaveValue(/C --> D\[Done\]/);
  await expect(
    app.locator('.diagram-holder svg g.node[id*="-flowchart-D-"]'),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(appOf(page)).toBeHidden();
  // The document's own figure caught up: one model, two surfaces.
  const page1 = page.locator("#the-doc figure.folio-diagram");
  await expect(page1.locator("pre.diagram-source")).toContainText(
    "C --> D[Done]",
  );
  await expect(
    page1.locator('.diagram-holder svg g.node[id*="-flowchart-D-"]'),
  ).toBeVisible();
});

test("a type edited as rows has its rows in the app, on the bar's second line", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await loadDoc(page, GANTT);
  const app = await openApp(page);
  const bar = app.locator(".folio-inspector");
  await expect(bar.locator(".diagram-edit-hint")).toContainText("2 tasks");
  const field = bar.locator('.diagram-row-field[data-key="name"]');
  await expect(field).toBeVisible();
  await field.fill("Renamed");
  await field.press("Enter");
  await expect(app.locator("textarea.dapp-source")).toHaveValue(/Renamed/);
  // The rows sat on a line of their own, under the type picker.
  const picker = await bar.locator(".diagram-type").boundingBox();
  const rows = await bar.locator(".diagram-row-tools").boundingBox();
  expect(rows?.y ?? 0).toBeGreaterThan(picker?.y ?? 0);
});

test("the palette opens it, Esc closes it and lands back on the figure", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await loadDoc(page, FLOW);
  const fig = page.locator("#the-doc figure.folio-diagram");
  await fig.locator(".diagram-holder svg").first().waitFor();
  await fig.locator(".diagram-holder").click();
  await page.keyboard.press("Control+k");
  await page.locator("#palette-input").fill("diagram full-screen");
  await page.keyboard.press("Enter");
  const app = appOf(page);
  await expect(app).toBeVisible();
  await expect(app.locator(".dapp-title")).toContainText("Flowchart");
  // Esc leaves early - the app's own listener, before the document's.
  await page.keyboard.press("Escape");
  await expect(app).toBeHidden();
  await expect(fig).toBeInViewport();
});
