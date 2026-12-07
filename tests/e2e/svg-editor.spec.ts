import { expect, test, type Locator, type Page } from "@playwright/test";

/** The SVG drawing editor (spec: docs/specs/svg-editor.md). */

const DRAWING = `# T

\`\`\`svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" width="240">
  <rect x="16" y="16" width="64" height="48" fill="var(--folio-accent)"/>
  <text x="120" y="60" font-size="14" fill="currentColor">Hi</text>
  <path d="M180 20 L 220 60" stroke="currentColor"/>
</svg>
\`\`\`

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

async function enterEdit(page: Page): Promise<Locator> {
  const fig = page.locator("#the-doc figure.folio-svg");
  await fig.locator(".code-view").waitFor();
  // One gesture: a press inside the drawing reveals its bar and arms
  // the editor (there is no Edit button to press - figure-inspectors
  // contract, spec: svg-editor.md).
  await fig.locator(".code-view").click();
  await expect(fig).toHaveClass(/svg-editing/);
  return fig;
}

/** A viewBox point's screen position (the CTM is the truth). */
async function screenAt(
  fig: Locator,
  vb: { x: number; y: number },
): Promise<{ x: number; y: number }> {
  const p = await fig.locator(".code-view svg").evaluate((svg, { x, y }) => {
    const ctm = (svg as SVGSVGElement).getScreenCTM();
    if (!ctm) return null;
    const q = new DOMPoint(x, y).matrixTransform(ctm);
    return { x: q.x, y: q.y };
  }, vb);
  if (!p) throw new Error("no CTM");
  return p;
}

async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
}

async function source(page: Page): Promise<string> {
  await page.locator("#btn-markdown").click();
  const md = await page.locator("#editor").inputValue();
  await page.locator("#btn-view").click();
  await page.locator("#the-doc h1").first().waitFor();
  return md;
}

test.describe("the SVG drawing editor", () => {
  test("a drag moves the shape and writes the markup; one undo restores it", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const fig = await enterEdit(page);
    const code = fig.locator("pre.folio-code code");
    await expect(code).toContainText(
      '<rect x="16" y="16" width="64" height="48" fill="var(--folio-accent)"/>',
    );
    // +96, +24 viewBox units: the drag snaps to the 8-unit grid.
    const from = await screenAt(fig, { x: 48, y: 40 });
    const to = await screenAt(fig, { x: 144, y: 64 });
    await drag(page, from, to);
    await expect(code).toContainText(
      '<rect x="112" y="40" width="64" height="48" fill="var(--folio-accent)"/>',
    );
    // The canvas frame shows the viewBox's own boundary (host UI).
    const frame = fig.locator(".code-view svg .svg-vb-frame");
    await expect(frame).toHaveCount(1);
    await expect(frame).toHaveAttribute("width", "240");
    await expect(frame).toHaveAttribute("height", "120");
    // The selection outline and handles never reach the markup.
    expect(await code.textContent()).not.toContain("data-svg-edit");
    // The Markdown source shows the same markup.
    const md = await source(page);
    expect(md).toContain('x="112" y="40"');
    // One undo step restores the position (the click into the text
    // also leaves the editor, as clicking outside a figure does).
    await page.locator("#the-doc h1").first().click();
    await page.keyboard.press("Control+z");
    await expect(
      page.locator("#the-doc figure.folio-svg pre.folio-code code"),
    ).toContainText('<rect x="16" y="16"');
  });

  test("Esc during a drag cancels the drag and writes nothing; a second Esc leaves", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const fig = await enterEdit(page);
    const code = fig.locator("pre.folio-code code");
    const from = await screenAt(fig, { x: 48, y: 40 });
    const to = await screenAt(fig, { x: 128, y: 40 });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(code).toContainText('<rect x="16" y="16"');
    // The DRAG was canceled; the editor is still open.
    await expect(fig).toHaveClass(/svg-editing/);
    await page.keyboard.press("Escape");
    await expect(fig).not.toHaveClass(/svg-editing/);
  });

  test("a corner handle resizes; arrows nudge; Delete removes", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const fig = await enterEdit(page);
    const code = fig.locator("pre.folio-code code");
    // Click to select: four handles appear (host-drawn).
    const mid = await screenAt(fig, { x: 48, y: 40 });
    await page.mouse.click(mid.x, mid.y);
    await expect(fig.locator(".code-view svg [data-svg-handle]")).toHaveCount(
      4,
    );
    // The bottom-right handle, dragged to (144, 104) viewBox units.
    const from = await screenAt(fig, { x: 80, y: 64 });
    const to = await screenAt(fig, { x: 144, y: 104 });
    await drag(page, from, to);
    await expect(code).toContainText(
      '<rect x="16" y="16" width="128" height="88" fill="var(--folio-accent)"/>',
    );
    // The keyboard is for fine placement: arrows nudge un-snapped.
    const mid2 = await screenAt(fig, { x: 80, y: 60 });
    await page.mouse.click(mid2.x, mid2.y);
    await page.keyboard.press("ArrowRight");
    await expect(code).toContainText('<rect x="17"');
    await page.keyboard.press("Shift+ArrowDown");
    await expect(code).toContainText('y="24"');
    await page.keyboard.press("Delete");
    await expect(code).not.toContainText("<rect");
  });

  test("the shape buttons add shapes; the swatches paint in theme tokens", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const fig = await enterEdit(page);
    const code = fig.locator("pre.folio-code code");
    await page
      .locator('#figure-context .svg-tool[data-shape="circle"]')
      .click();
    // The tool buttons are icons (aria-hidden SVG, named on hover).
    await expect(
      page.locator('#figure-context .svg-tool[data-shape="circle"] svg'),
    ).toBeVisible();
    await expect(code).toContainText(
      '<circle cx="120" cy="64" r="24" fill="var(--folio-accent)"/>',
    );
    // The new shape is selected: a swatch writes straight onto it.
    // The pause keeps the two gestures two undo steps (undo groups
    // anything within 100 ms into one step).
    await page.waitForTimeout(200);
    await page
      .locator(
        '#figure-context .svg-swatch[data-paint="fill"][data-token="ink"]',
      )
      .click();
    await expect(code).toContainText(
      '<circle cx="120" cy="64" r="24" fill="var(--folio-ink)"/>',
    );
    // Undo works on the document (a click into the text first, as
    // everywhere): one step reverts the recolour, one removes it.
    await page.locator("#the-doc h1").first().click();
    await page.keyboard.press("Control+z");
    await expect(
      page.locator("#the-doc figure.folio-svg pre.folio-code code"),
    ).toContainText(
      '<circle cx="120" cy="64" r="24" fill="var(--folio-accent)"/>',
    );
    await page.keyboard.press("Control+z");
    await expect(
      page.locator("#the-doc figure.folio-svg pre.folio-code code"),
    ).not.toContainText("<circle");
  });

  test("double-click edits a text in place; Enter commits, Esc cancels", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const fig = await enterEdit(page);
    const code = fig.locator("pre.folio-code code");
    const at = await screenAt(fig, { x: 126, y: 56 });
    await page.mouse.dblclick(at.x, at.y);
    const input = fig.locator(".svg-text-input");
    await expect(input).toHaveValue("Hi");
    await input.fill("Hello world");
    await page.keyboard.press("Enter");
    await expect(code).toContainText(">Hello world</text>");
    await page.mouse.dblclick(at.x, at.y);
    await fig.locator(".svg-text-input").fill("Nope");
    await page.keyboard.press("Escape");
    await expect(code).toContainText(">Hello world</text>");
  });

  test("an unmodelled shape stays untouched and says why on hover", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const fig = await enterEdit(page);
    const path = fig.locator(".code-view svg > path");
    await expect(path.locator("title")).toHaveText(
      "not editable in the drawing editor",
    );
    // The refusal title is host UI: it never reaches the markup.
    const code = fig.locator("pre.folio-code code");
    const from = await screenAt(fig, { x: 48, y: 40 });
    const to = await screenAt(fig, { x: 80, y: 40 });
    await drag(page, from, to);
    await expect(code).toContainText(
      '<path d="M180 20 L 220 60" stroke="currentColor"/>',
    );
    expect(await code.textContent()).not.toContain("not editable");
  });

  test("the palette edits the drawing at the caret; outside clicks leave", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const fig = page.locator("#the-doc figure.folio-svg");
    await fig.locator(".code-view").click();
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("edit the selected drawing");
    await page.keyboard.press("Enter");
    await expect(fig).toHaveClass(/svg-editing/);
    // The tools are simply there - the shapes, the swatches, Fit
    // canvas and the rotate/flip pair (no Edit mode to enter).
    await expect(
      page.locator('#figure-context .svg-tool[data-shape="rect"]'),
    ).toBeVisible();
    await expect(
      page.locator('#figure-context .svg-tool[data-svg-transform="flip-x"]'),
    ).toBeVisible();
    // A click outside the drawing leaves the editor AND dismisses the
    // bar: it goes home into the figure (hidden).
    await page.locator("#the-doc p", { hasText: "Intro" }).click();
    await expect(fig).not.toHaveClass(/svg-editing/);
  });

  test("the frame's corners resize the canvas; a drag past the edge grows the paper", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const fig = await enterEdit(page);
    const code = fig.locator("pre.folio-code code");
    // Drag the frame's bottom-right corner out: the viewBox (and
    // the picture's width, so the scale holds) follow, snapped. The
    // grab is on the handle's visible half (its centre is the
    // canvas corner itself).
    const from = await screenAt(fig, { x: 238, y: 118 });
    const to = await screenAt(fig, { x: 318, y: 158 });
    await drag(page, from, to);
    await expect(code).toContainText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 160" width="320">',
    );
    // One undo step restores the canvas (a click into the text
    // first, as everywhere).
    await page.locator("#the-doc h1").first().click();
    await page.keyboard.press("Control+z");
    await expect(
      page.locator("#the-doc figure.folio-svg pre.folio-code code"),
    ).toContainText('viewBox="0 0 240 120"');
    // A shape dragged past the paper's edge is never lost: the paper
    // grows to hold it (spec: svg-app.md, "The paper grows"), inside
    // the same undo step as the move.
    const fig2 = page.locator("#the-doc figure.folio-svg");
    const code2 = fig2.locator("pre.folio-code code");
    await fig2.locator(".code-view").click();
    await fig2.locator(".code-view svg > rect:not([data-svg-edit])").click();
    const growFrom = await screenAt(fig2, { x: 40, y: 32 });
    const growTo = await screenAt(fig2, { x: 400, y: 40 });
    await drag(page, growFrom, growTo);
    // The shape is past the paper it started on, and the paper grew
    // to hold it with its margin - one commit, snaps intact, and the
    // picture's width follows so the scale holds. Read as the
    // invariant rather than a byte pattern: the drag distance belongs
    // to the pointer, not to this test.
    const markup = (await code2.textContent()) ?? "";
    const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(markup);
    const rect = /<rect x="(\d+)" y="(\d+)" width="(\d+)"/.exec(markup);
    expect(vb?.[1]).toBeDefined();
    expect(rect?.[1]).toBeDefined();
    const left = Number(rect?.[1]);
    const boxW = Number(vb?.[1]);
    const rectW = Number(rect?.[3]);
    expect(left).toBeGreaterThan(240); // dragged past the old edge
    expect(boxW).toBeGreaterThan(240); // so the paper grew
    expect(boxW).toBeGreaterThanOrEqual(left + rectW + 8); // with its margin
    expect(markup).toContain(`width="${String(boxW)}"`);
  });

  test("Fit canvas gives a full drawing breathing room, then is a quiet no-op", async ({
    page,
  }) => {
    await loadDoc(
      page,
      `# T

\`\`\`svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" width="240">
  <rect x="0" y="0" width="240" height="120" fill="var(--folio-accent)"/>
</svg>
\`\`\`

Intro
`,
    );
    await enterEdit(page);
    await page.locator("#figure-context .svg-tool[data-fit]").click();
    // A drawing that fills the canvas gains a tenth of itself as
    // margin: the click visibly grows the canvas (the picture's
    // width follows, so the scale holds).
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    await expect(code).toContainText('viewBox="-24 -16 288 152"');
    await expect(code).toContainText('width="288"');
    // The second fit changes nothing and writes nothing: no commit,
    // the editor stays open.
    const fig2 = page.locator("#the-doc figure.folio-svg");
    await expect(fig2).toHaveClass(/svg-editing/);
    // The second fit changes nothing and writes nothing: no commit,
    // the editor stays open.
    await page.locator("#figure-context .svg-tool[data-fit]").click();
    await expect(
      page.locator("#the-doc figure.folio-svg pre.folio-code code"),
    ).toContainText('viewBox="-24 -16 288 152"');
    await expect(fig2).toHaveClass(/svg-editing/);
  });

  test("a side handle grows the canvas on one axis only", async ({ page }) => {
    await loadDoc(page, DRAWING);
    const fig = await enterEdit(page);
    const code = fig.locator("pre.folio-code code");
    // The right side's handle, dragged out: only the width grows
    // (the handle's centre is the side's midpoint).
    const from = await screenAt(fig, { x: 238, y: 60 });
    const to = await screenAt(fig, { x: 320, y: 60 });
    await drag(page, from, to);
    await expect(code).toContainText('viewBox="0 0 320 120"');
    await expect(code).toContainText('width="320"');
    // One undo step restores the canvas.
    await page.locator("#the-doc h1").first().click();
    await page.keyboard.press("Control+z");
    await expect(
      page.locator("#the-doc figure.folio-svg pre.folio-code code"),
    ).toContainText('viewBox="0 0 240 120"');
  });

  test("at a narrow window the header's controls wrap, not overflow", async ({
    page,
  }) => {
    // Loaded at a normal width (the toolbar hides its buttons at
    // 390px), then narrowed for the editor itself.
    await loadDoc(page, DRAWING);
    await page.setViewportSize({ width: 390, height: 700 });
    await enterEdit(page);
    // The editing controls are all on the page (the swatch row
    // wraps onto further rows instead of pushing the page wide).
    await expect(
      page.locator(
        '#figure-context .svg-swatch[data-paint="fill"][data-token="none"]',
      ),
    ).toBeVisible();
    await expect(
      page.locator(
        '#figure-context .svg-tool[data-svg-transform="rotate-right"]',
      ),
    ).toBeVisible();
    const doc = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    expect(doc.scrollW).toBeLessThanOrEqual(doc.clientW);
  });
});
