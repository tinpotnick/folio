import { expect, test, type Locator, type Page } from "@playwright/test";

/** The full-screen SVG drawing app (spec: docs/specs/svg-app.md). */

const DRAWING = `# T

\`\`\`svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" width="240">
  <rect x="16" y="16" width="64" height="48" fill="var(--folio-accent)"/>
  <text x="120" y="60" font-size="14" fill="currentColor">Hi</text>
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

async function openApp(page: Page): Promise<Locator> {
  const fig = page.locator("#the-doc figure.folio-svg");
  await fig.locator(".code-view").waitFor();
  await fig.locator(".code-view").click();
  await page.locator("#figure-context .svg-app-btn").click();
  const overlay = page.locator(".folio-svgapp-overlay");
  await expect(overlay).toBeVisible();
  await expect(overlay.locator("svg.folio-svgapp-canvas")).toBeVisible();
  return overlay;
}

/** A viewBox point's screen position inside the app's canvas. */
async function screenAt(
  overlay: Locator,
  vb: { x: number; y: number },
): Promise<{ x: number; y: number }> {
  const p = await overlay
    .locator("svg.folio-svgapp-canvas")
    .evaluate((svg, { x, y }) => {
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

test.describe("the full-screen drawing app", () => {
  test("opens from the figure bar, draws a rect by drag, writes the markup; Esc closes back to the figure", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    await expect(overlay.locator(".folio-svgapp-title")).toContainText(
      "SVG drawing",
    );
    // The canvas shows the drawing, fitted; the frame is host-drawn.
    const frame = overlay.locator("svg.folio-svgapp-canvas .svg-vb-frame");
    await expect(frame).toHaveCount(1);
    await expect(frame).toHaveAttribute("width", "240");
    // Pick the rectangle tool and drag (48,40) -> (144,104).
    await overlay.locator('[data-app-tool="rect"]').click();
    await drag(
      page,
      await screenAt(overlay, { x: 48, y: 40 }),
      await screenAt(overlay, { x: 144, y: 104 }),
    );
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    await expect(code).toContainText(
      '<rect x="48" y="40" width="96" height="64" fill="var(--folio-accent)"/>',
    );
    // Esc closes the app and lands back on the drawing's figure.
    await page.keyboard.press("Escape");
    await expect(overlay).toBeHidden();
    await expect(page.locator("#the-doc figure.folio-svg")).toBeVisible();
    // The Markdown source shows it too, and the app's canvas chrome
    // never leaks into the markup.
    const md = await source(page);
    expect(md).toContain('x="48" y="40" width="96" height="64"');
    expect(md).not.toContain("data-svg-edit");
    expect(md).not.toContain("folio-svgapp-canvas");
  });

  test("one undo restores a drawn shape while the app is open", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    await overlay.locator('[data-app-tool="circle"]').click();
    await drag(
      page,
      await screenAt(overlay, { x: 48, y: 40 }),
      await screenAt(overlay, { x: 112, y: 88 }),
    );
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    await expect(code).toContainText("<circle");
    await page.keyboard.press("Control+z");
    await expect(code).not.toContainText("<circle");
  });

  test("selects a shape and recolors it with a chosen color, not just a theme token", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    // Select the rect (the select tool is active by default).
    const mid = await screenAt(overlay, { x: 48, y: 40 });
    await page.mouse.click(mid.x, mid.y);
    await expect(overlay.locator("svg .svg-sel-box")).toHaveCount(1);
    // A theme token first, then the free colour choice.
    await overlay
      .locator('[data-app-paint="fill"][data-token="muted"]')
      .click();
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    await expect(code).toContainText('fill="var(--folio-ink-muted)"');
    await overlay.locator(".folio-svgapp-fill-color").evaluate((el) => {
      (el as HTMLInputElement).value = "#ff8800";
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect(code).toContainText('fill="#ff8800"');
    // The in-flow figure followed the model.
    await expect(
      page.locator("#the-doc figure.folio-svg .code-view rect"),
    ).toHaveAttribute("fill", "#ff8800");
  });

  test("the pen draws a path (click nodes, Enter ends) and the markup is canonical", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    await overlay.locator('[data-app-tool="pen"]').click();
    // Two clicks: (40,40) then (120,40) - a straight segment.
    const a = await screenAt(overlay, { x: 40, y: 40 });
    const b = await screenAt(overlay, { x: 120, y: 40 });
    await page.mouse.click(a.x, a.y);
    await page.mouse.click(b.x, b.y);
    await page.keyboard.press("Enter");
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    await expect(code).toContainText(
      '<path d="M 40 40 L 120 40" fill="none" stroke="var(--folio-ink)" stroke-width="2"/>',
    );
    // Esc during a draft cancels it and writes nothing more.
    await overlay.locator('[data-app-tool="pen"]').click();
    const c = await screenAt(overlay, { x: 40, y: 80 });
    await page.mouse.click(c.x, c.y);
    await page.keyboard.press("Escape");
    await expect(code).not.toContainText("M 40 80");
  });

  test("the node tool drags a path anchor and writes the new d", async ({
    page,
  }) => {
    await loadDoc(
      page,
      `# T\n\n\`\`\`svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120">\n  <path d="M 40 40 L 120 40 L 120 100" fill="none" stroke="currentColor"/>\n</svg>\n\`\`\`\n`,
    );
    const overlay = await openApp(page);
    await overlay.locator('[data-app-tool="node"]').click();
    // Click the path to select it and reveal its anchors.
    const mid = await screenAt(overlay, { x: 80, y: 40 });
    await page.mouse.click(mid.x, mid.y);
    await expect(overlay.locator("svg .svg-node-anchor")).toHaveCount(3);
    // Drag the last anchor (120,100) by (+40,+0) -> (160,100), snapped.
    const anchor = await screenAt(overlay, { x: 120, y: 100 });
    const to = await screenAt(overlay, { x: 160, y: 100 });
    await drag(page, anchor, to);
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    await expect(code).toContainText("L 160 100");
    expect(await code.textContent()).not.toContain("data-svg-node");
  });

  test("Ctrl+G groups the selection into a <g> and the status line says so", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    // Select both shapes with Ctrl+A, then group.
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+g");
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    await expect(code).toContainText("<g>");
    // A group is a group, not a "layer": the panel that listed every
    // top-level <g> as a layer is gone (spec: svg-app.md), so the
    // status line is what tells the user what just happened.
    await expect(overlay.locator(".folio-svgapp-status")).toContainText(
      "Grouped 2 shapes",
    );
    await expect(overlay.locator(".folio-svgapp-layer")).toHaveCount(0);
    // Ctrl+Shift+G takes it apart again, one undo step later.
    await page.keyboard.press("Control+Shift+g");
    await expect(code).not.toContainText("<g>");
    await expect(overlay.locator(".folio-svgapp-status")).toContainText(
      "Ungrouped 2 shapes",
    );
  });

  test("rotate and flip write transforms, and a drag off the paper grows it", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    // Select the rect, then turn it a quarter turn from the panel.
    const at = await screenAt(overlay, { x: 40, y: 40 });
    await page.mouse.click(at.x, at.y);
    await overlay
      .locator(
        '.folio-svgapp-transform .svg-tool[data-svg-transform="rotate-right"]',
      )
      .click();
    await expect(code).toContainText("rotate(90");
    // The rectangle turns about its own centre: markup, not geometry.
    await expect(code).toContainText("<rect x=");
    await overlay
      .locator('.folio-svgapp-transform .svg-tool[data-svg-transform="flip-x"]')
      .click();
    await expect(code).toContainText("scale(-1 1)");
    // Drag the shape past the paper's right edge: the paper grows to
    // hold it instead of swallowing it (item: "an object is gone").
    const inApp = await screenAt(overlay, { x: 40, y: 40 });
    await drag(page, inApp, { x: inApp.x + 900, y: inApp.y });
    await expect(code).toContainText("viewBox=");
    const box = await code.textContent();
    expect(box).not.toContain('viewBox="0 0 240 120"');
  });

  test("the node tool reaches into a group, edits a polygon's points, and gives a rect a path of its own", async ({
    page,
  }) => {
    await loadDoc(
      page,
      `# T\n\n\`\`\`svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" width="240">\n  <g fill="none" stroke="currentColor">\n    <path d="M 20 20 L 100 20 L 100 90 Z"/>\n  </g>\n  <polygon points="140,20 200,20 200,90" fill="none" stroke="currentColor"/>\n  <rect x="16" y="104" width="30" height="12"/>\n</svg>\n\`\`\`\n`,
    );
    const overlay = await openApp(page);
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    await overlay.locator('[data-app-tool="node"]').click();
    // The status line says what the tool needs (it used to say nothing,
    // which read as a broken tool).
    await expect(overlay.locator(".folio-svgapp-status")).toContainText(
      "Node tool: click a shape",
    );
    // A path INSIDE a group: the click picks the path, not the group.
    const inGroup = await screenAt(overlay, { x: 60, y: 20 });
    await page.mouse.click(inGroup.x, inGroup.y);
    await expect(overlay.locator("svg .svg-node-anchor")).toHaveCount(3);
    // A polygon's corner points are nodes too (spec: svg-app.md).
    const inPoly = await screenAt(overlay, { x: 170, y: 20 });
    await page.mouse.click(inPoly.x, inPoly.y);
    await expect(overlay.locator("svg .svg-node-anchor")).toHaveCount(3);
    // Drag its first corner (140,20) by (-8,-8) - one snapped unit pair.
    const corner = await screenAt(overlay, { x: 140, y: 20 });
    const to = await screenAt(overlay, { x: 132, y: 12 });
    await drag(page, corner, to);
    await expect(code).toContainText('points="132,12 200,20 200,90"');
    // A rect has no points of its own, so the tool gives it a path -
    // refusing there ("a rect has no points") read as a tool that does
    // nothing, because a drawing of rectangles is what people draw.
    const rect = await screenAt(overlay, { x: 30, y: 110 });
    await page.mouse.click(rect.x, rect.y);
    await expect(overlay.locator(".folio-svgapp-status")).toContainText(
      "The rect is a path now",
    );
    await expect(overlay.locator("svg .svg-node-anchor")).toHaveCount(4);
    await expect(code).toContainText(
      'd="M 16 104 L 46 104 L 46 116 L 16 116 Z"',
    );
    await expect(code).not.toContainText('<rect x="16" y="104"');
    // Its corners drag like any path's, and one undo gives the rect back.
    const rectCorner = await screenAt(overlay, { x: 16, y: 104 });
    const rectTo = await screenAt(overlay, { x: 8, y: 96 });
    await drag(page, rectCorner, rectTo);
    await expect(code).toContainText('d="M 8 96 L 46');
    await page.keyboard.press("Control+z");
    await expect(code).toContainText("<rect");
  });

  test("an arrowhead marker goes into defs and onto the line's marker-end", async ({
    page,
  }) => {
    await loadDoc(
      page,
      `# T\n\n\`\`\`svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120">\n  <line x1="16" y1="60" x2="200" y2="60" stroke="var(--folio-ink)" stroke-width="2"/>\n</svg>\n\`\`\`\n`,
    );
    const overlay = await openApp(page);
    const mid = await screenAt(overlay, { x: 100, y: 60 });
    await page.mouse.click(mid.x, mid.y);
    await overlay.locator(".folio-svgapp-marker").selectOption("arrow");
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    await expect(code).toContainText('marker-end="url(#folio-arrow-');
    await expect(code).toContainText("<marker");
    await expect(code).toContainText("<defs>");
  });

  test("the palette opens the app for the drawing at the caret", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    await page.locator("#the-doc figure.folio-svg .code-view").click();
    await page.keyboard.press("Control+k");
    await page.keyboard.type("full-screen");
    await page.keyboard.press("Enter");
    const overlay = page.locator(".folio-svgapp-overlay");
    await expect(overlay).toBeVisible();
    await page.locator(".folio-svgapp-done").click();
    await expect(overlay).toBeHidden();
  });
  test("undo and redo work while the app is open: the app and its zoom stay, and the head row's pair tracks history", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    const status = overlay.locator(".folio-svgapp-status");
    const undoBtn = overlay.locator(".folio-svgapp-undo");
    const redoBtn = overlay.locator(".folio-svgapp-redo");
    const zoom = overlay.locator(".folio-svgapp-zoomval");
    // Loading the document is itself a step; nothing to redo yet.
    await expect(undoBtn).toBeEnabled();
    await expect(redoBtn).toBeDisabled();

    // One gesture, one step.
    await overlay.locator('[data-app-tool="rect"]').click();
    await drag(
      page,
      await screenAt(overlay, { x: 150, y: 70 }),
      await screenAt(overlay, { x: 210, y: 110 }),
    );
    await expect(status).toContainText("3 shapes");
    const drawn = (await code.innerText()).trim();
    const zoomBefore = await zoom.innerText();
    await expect(undoBtn).toBeEnabled();
    await expect(redoBtn).toBeDisabled();

    // Ctrl+Z used to run the step and then close the app with its
    // re-render, which read as "undo does nothing".
    await page.keyboard.press("Control+z");
    await expect(status).toContainText("2 shapes");
    await expect(overlay.locator("svg.folio-svgapp-canvas")).toBeVisible();
    await expect(zoom).toHaveText(zoomBefore);
    await expect(code).not.toHaveText(drawn);
    await expect(redoBtn).toBeEnabled();

    // Ctrl+Shift+Z puts it back, still inside the app.
    await page.keyboard.press("Control+Shift+z");
    await expect(status).toContainText("3 shapes");
    await expect(code).toHaveText(drawn);
    await expect(undoBtn).toBeEnabled();

    // The head row's own pair does the same by click.
    await undoBtn.click();
    await expect(status).toContainText("2 shapes");
    await expect(overlay).toBeVisible();
    await redoBtn.click();
    await expect(status).toContainText("3 shapes");
    await expect(redoBtn).toBeDisabled();
  });

  test("the key map follows through: every tool key, nudge, delete, select-all, duplicate, the zoom keys", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    const status = overlay.locator(".folio-svgapp-status");
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");

    const TOOL_KEYS: Array<[string, string]> = [
      ["v", "select"],
      ["n", "node"],
      ["r", "rect"],
      ["c", "circle"],
      ["e", "ellipse"],
      ["l", "line"],
      ["t", "text"],
      ["b", "pen"],
      ["p", "pencil"],
      ["y", "polyline"],
      ["o", "polygon"],
      ["h", "hand"],
    ];
    for (const [key, tool] of TOOL_KEYS) {
      await page.keyboard.press(key);
      await expect(
        overlay.locator(`[data-app-tool="${tool}"]`),
        `the ${key} key picks the ${tool} tool`,
      ).toHaveAttribute("aria-pressed", "true");
    }

    // The selector's own keys, on the rect at viewBox (16,16)-(80,64).
    await page.keyboard.press("v");
    const rect = await screenAt(overlay, { x: 40, y: 40 });
    await page.mouse.click(rect.x, rect.y);
    await expect(status).toContainText("1 selected");
    await page.keyboard.press("ArrowRight");
    await expect(code).toContainText('<rect x="17"');
    await page.keyboard.press("Shift+ArrowRight");
    await expect(code).toContainText('<rect x="25"');
    // A burst of nudges is one step (docs/specs/undo-redo.md).
    await page.keyboard.press("Control+z");
    await expect(code).toContainText('<rect x="16"');

    await page.keyboard.press("Delete");
    await expect(status).toContainText("1 shape");
    await page.keyboard.press("Control+z");
    await expect(code).toContainText('<rect x="16"');
    // Backspace removes like Delete does; the undo left nothing
    // selected, so the shape is clicked again first.
    await page.mouse.click(rect.x, rect.y);
    await expect(status).toContainText("1 selected");
    await page.keyboard.press("Backspace");
    await expect(status).toContainText("1 shape");
    await page.keyboard.press("Control+z");
    await expect(status).toContainText("2 shapes");

    await page.keyboard.press("Control+a");
    await expect(status).toContainText("2 selected");
    await page.keyboard.press("Control+d");
    await expect(status).toContainText("4 shapes");
    await page.keyboard.press("Control+z");
    await expect(status).toContainText("2 shapes");

    // The zoom header's steps by key: 100%, fit, out, in.
    const zoom = overlay.locator(".folio-svgapp-zoomval");
    await page.keyboard.press("1");
    await expect(zoom).toHaveText("100%");
    await page.keyboard.press("0");
    const fitted = await zoom.innerText();
    expect(fitted).not.toBe("100%");
    await page.keyboard.press("-");
    expect(await zoom.innerText()).not.toBe(fitted);
    await page.keyboard.press("+");
    await expect(zoom).toHaveText(fitted);
  });

  test("Ctrl+C copies the shapes, Ctrl+V pastes them a grid step off, Ctrl+X cuts - one undo step each", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    const status = overlay.locator(".folio-svgapp-status");
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");

    const rect = await screenAt(overlay, { x: 40, y: 40 });
    await page.mouse.click(rect.x, rect.y);
    await expect(status).toContainText("1 selected");

    await page.keyboard.press("Control+c");
    await expect(status).toContainText("Copied 1 shape");
    await page.keyboard.press("Control+v");
    await expect(status).toContainText("Pasted 1 shape");
    await expect(status).toContainText("3 shapes");
    await expect(status).toContainText("1 selected");
    await expect(code).toContainText('<rect x="24" y="24"');

    // Long enough that the cut is its own step, not the paste's tail.
    await page.waitForTimeout(150);
    await page.keyboard.press("Control+x");
    await expect(status).toContainText("Cut 1 shape");
    await expect(status).toContainText("2 shapes");
    await expect(code).not.toContainText('<rect x="24" y="24"');

    await page.keyboard.press("Control+z");
    await expect(status).toContainText("3 shapes");
    await page.keyboard.press("Control+z");
    await expect(status).toContainText("2 shapes");

    // The palette is the menu: the same steps are findable by words.
    await page.mouse.click(rect.x, rect.y);
    await expect(status).toContainText("1 selected");
    await page.keyboard.press("Control+k");
    await page.keyboard.type("copy the selected shapes");
    await page.keyboard.press("Enter");
    await expect(status).toContainText("Copied 1 shape");
    await page.keyboard.press("Control+k");
    await page.keyboard.type("paste shapes into");
    await page.keyboard.press("Enter");
    await expect(status).toContainText("Pasted 1 shape");
    await expect(status).toContainText("3 shapes");
  });

  test("space-drag and the middle button pan whatever the tool, and draw nothing", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    const status = overlay.locator(".folio-svgapp-status");
    const canvas = overlay.locator("svg.folio-svgapp-canvas");
    const left = async (): Promise<string> =>
      (await canvas.evaluate((el) => (el as HTMLElement).style.left)) ?? "";
    const zoom = overlay.locator(".folio-svgapp-zoomval");
    const p = await screenAt(overlay, { x: 120, y: 60 });
    const zoomBefore = await zoom.innerText();

    const before = await left();
    await page.keyboard.down(" ");
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 60, p.y + 30, { steps: 4 });
    await page.mouse.up();
    await page.keyboard.up(" ");
    expect(await left()).not.toBe(before);
    await expect(zoom).toHaveText(zoomBefore);

    // The middle button pans with a drawing tool active - and draws
    // nothing (this is the button that used to be ignored).
    await page.keyboard.press("r");
    const before2 = await left();
    await page.mouse.move(p.x, p.y);
    await page.mouse.down({ button: "middle" });
    await page.mouse.move(p.x - 40, p.y - 20, { steps: 3 });
    await page.mouse.up({ button: "middle" });
    expect(await left()).not.toBe(before2);
    await expect(status).toContainText("2 shapes");
  });

  test("right-click in the app gives the shapes' own menu: group, order, rotate, delete - and Esc closes the menu, not the app", async ({
    page,
  }) => {
    await loadDoc(page, DRAWING);
    const overlay = await openApp(page);
    const code = page.locator("#the-doc figure.folio-svg pre.folio-code code");
    const status = overlay.locator(".folio-svgapp-status");
    const menu = overlay.locator(".folio-app-menu");
    const item = (label: string) =>
      menu.locator(`button:has(.mi-label:text-is("${label}"))`);

    // A right-click on a shape selects it and offers the shape rows.
    const rect = await screenAt(overlay, { x: 40, y: 40 });
    const right = async (x: number, y: number): Promise<void> => {
      await page.mouse.move(x, y);
      await page.mouse.down({ button: "right" });
      await page.mouse.up({ button: "right" });
    };
    await right(rect.x, rect.y);
    await expect(menu).toBeVisible();
    await expect(status).toContainText("1 selected");
    await expect(item("Cut")).toBeVisible();
    await expect(item("Delete")).toBeVisible();
    // One shape cannot group; the row says why instead of doing nothing.
    await expect(item("Group")).toBeDisabled();
    await expect(item("Group")).toHaveAttribute(
      "title",
      "Select two or more shapes to group",
    );

    // Esc closes the menu and leaves the app where it was.
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(overlay).toBeVisible();

    // Group from the menu: select both shapes first, then right-click.
    await page.keyboard.press("Control+a");
    await expect(status).toContainText("2 selected");
    await right(rect.x, rect.y);
    await item("Group").click();
    await expect(status).toContainText("Grouped 2 shapes");
    await expect(code).toContainText("<g");

    // A group can be ungrouped from the same menu.
    await right(rect.x, rect.y);
    await item("Ungroup").click();
    await expect(status).toContainText("Ungrouped 2 shapes");

    // Rotate and flip write one transform each, one undo step each.
    await right(rect.x, rect.y);
    await item("Rotate 90° clockwise").click();
    await expect(code).toContainText("rotate(90");
    await right(rect.x, rect.y);
    await item("Flip horizontally").click();
    await expect(code).toContainText("scale(-1");
    // One undo takes the flip back (whether or not it coalesced with
    // the rotate - two blind undos could eat the document load below
    // them), and the app stays open on the drawing.
    await page.keyboard.press("Control+z");
    await expect(code).not.toContainText("scale(-1");
    await expect(overlay).toBeVisible();

    // A press on the canvas closes the menu without acting on it.
    await right(rect.x, rect.y);
    await expect(menu).toBeVisible();
    const away = await screenAt(overlay, { x: 200, y: 100 });
    await page.mouse.click(away.x, away.y);
    await expect(menu).toBeHidden();
    await expect(overlay).toBeVisible();

    // On bare paper the menu offers the clipboard and the view only.
    await right(away.x, away.y);
    await expect(menu).toBeVisible();
    await expect(item("Select all")).toBeVisible();
    await expect(item("Fit canvas")).toBeVisible();
    await expect(item("Zoom to 100%")).toBeVisible();
    await expect(item("Delete")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();

    // Delete, from the menu, is one undo step.
    await right(rect.x, rect.y);
    await item("Delete").click();
    await expect(status).toContainText("1 shape");
    await page.keyboard.press("Control+z");
    await expect(status).toContainText("2 shapes");
  });
});
