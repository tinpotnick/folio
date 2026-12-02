import { expect, test, type Locator, type Page } from "@playwright/test";

/** The diagram structure editor (spec: docs/specs/diagram-editors.md). */

const FLOW = `# T

::: mermaid {#flow1}
graph TD
  A[Start] --> B{Choice}
  B -->|yes| C[End one]
  A -.-> D
:::

Intro
`;

const SEQ = `# T

::: mermaid {#seq1}
sequenceDiagram
  Alice->>Bob: Hi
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

/** The diagram's source text, straight from the model. The bar has
 * morphed into the sub-bar's panel (docs/design/
 * sub-bar-figure-context.md), so the textarea is addressed there. */
async function sourceOf(page: Page): Promise<string> {
  return page.locator("#figure-context .insp-source-text").inputValue();
}

async function enterEdit(page: Page): Promise<Locator> {
  const fig = page.locator("#the-doc figure.folio-diagram");
  await fig.locator(".diagram-holder").waitFor();
  // A click inside the figure reveals the bar (the inspector
  // contract); its Edit button opens the editor.
  await nodeOf(fig, "A").waitFor();
  await fig.locator(".diagram-holder").click();
  await page.locator("#figure-context .diagram-edit-btn").click();
  await expect(fig).toHaveClass(/diagram-editing/);
  await expect(page.locator("#figure-context .diagram-edit-btn")).toHaveText(
    "Done",
  );
  // Entering re-renders through mermaid and then draws the hover
  // titles: any title says the fresh picture is ready for gestures.
  await expect(nodeOf(fig, "A").locator("title")).toHaveText(/./);
  return fig;
}

/** A node's screen centre (the CTM is not needed: the group's own
 * box is the truth for a click). */
async function centerOf(loc: Locator): Promise<{ x: number; y: number }> {
  const bb = await loc.boundingBox();
  if (!bb) throw new Error("no box");
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
}

function nodesOf(fig: Locator): Locator {
  // Scoped to the picture: the bar's icon buttons are svg too.
  return fig.locator(".diagram-holder svg g.node");
}

/** A node by its mermaid id (the hover titles carry the editor's
 * vocabulary, so text filters are useless here). */
function nodeOf(fig: Locator, id: string): Locator {
  return fig.locator(`.diagram-holder svg g.node[id*="-flowchart-${id}-"]`);
}

/** Screen points ON an edge's visible line that really resolve to
 * that edge (labels and nodes sit on the line; the bare midpoint
 * may not), outermost first. A commit re-renders the picture, so
 * the sample retries until the line is live and clear. */
async function pointsOn(
  page: Page,
  path: Locator,
): Promise<Array<{ x: number; y: number }>> {
  for (let i = 0; i < 10; i++) {
    const pts = await samplePoints(path);
    if (pts.length > 0) return pts;
    await page.waitForTimeout(100);
  }
  throw new Error("no clear point on the edge");
}

async function samplePoints(
  path: Locator,
): Promise<Array<{ x: number; y: number }>> {
  const pts = await path.evaluate((p) => {
    const el = p as SVGPathElement;
    const svg = el.ownerSVGElement;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return [];
    const root = document.querySelector("folio-doc")?.shadowRoot ?? document;
    const did = el.getAttribute("data-id");
    const total = el.getTotalLength();
    const out: Array<{ x: number; y: number }> = [];
    const order = [6, 4, 8, 2, 10, 1, 11, 3, 9, 5, 7];
    for (const k of order) {
      const m = el.getPointAtLength((total * k) / 12);
      const q = new DOMPoint(m.x, m.y).matrixTransform(ctm);
      const at = root.elementFromPoint(q.x, q.y);
      if (
        at
          ?.closest?.("path[data-id], g.edgeLabel[data-id]")
          ?.getAttribute("data-id") === did
      ) {
        out.push({ x: q.x, y: q.y });
      }
    }
    return out;
  });
  return pts;
}

test.describe("the diagram structure editor", () => {
  test("a drag connects two nodes; one undo restores the text", async ({
    page,
  }) => {
    await loadDoc(page, FLOW);
    const fig = await enterEdit(page);
    // C --> D does not exist yet: drag C onto D.
    const c = nodeOf(fig, "C");
    const d = nodeOf(fig, "D");
    const from = await centerOf(c);
    const to = await centerOf(d);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect(page.locator("#figure-context .insp-source-text")).toHaveValue(
      /C\[End one\] --> D/,
    );
    // The picture re-renders through mermaid: the new edge draws.
    await expect(
      fig.locator(
        '.diagram-holder svg path[data-id="L_C_D_0"]:not([data-diagram-edit])',
      ),
    ).toHaveCount(1);
    // One undo step restores the text (a click outside leaves first,
    // as clicking outside a figure does).
    await page.mouse.click(40, 500);
    await page.keyboard.press("Control+z");
    const md = await page.locator("#editor").inputValue();
    expect(md).toContain("B -->|yes| C[End one]");
    expect(md).not.toMatch(/C\[End one\] --> D/);
  });

  test("a drop on the empty canvas grows a new node, connected", async ({
    page,
  }) => {
    await loadDoc(page, FLOW);
    const fig = await enterEdit(page);
    const c = nodeOf(fig, "C");
    const from = await centerOf(c);
    // Well right of the diagram: the empty canvas.
    const svgBox = await fig.locator(".diagram-holder svg").boundingBox();
    if (!svgBox) throw new Error("no svg");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(svgBox.x + svgBox.width * 0.92, from.y, {
      steps: 5,
    });
    await page.mouse.up();
    await expect(page.locator("#figure-context .insp-source-text")).toHaveValue(
      /C\[End one\] --> n1/,
    );
    // The new node renders (mermaid places it).
    await expect(fig.locator(".diagram-holder svg g.node")).toHaveCount(5);
  });

  test("double-click renames a node and labels an edge", async ({ page }) => {
    await loadDoc(page, FLOW);
    const fig = await enterEdit(page);
    // Rename A.
    const a = nodeOf(fig, "A");
    await a.dblclick();
    const inp = fig.locator(".diagram-rename");
    await expect(inp).toBeVisible();
    await inp.fill("Kickoff");
    await page.keyboard.press("Enter");
    await expect(page.locator("#figure-context .insp-source-text")).toHaveValue(
      /A\[Kickoff\] --> B\{Choice\}/,
    );
    await expect(fig.locator(".diagram-rename")).toHaveCount(0);
    // The rename commit re-renders through mermaid: the wider label
    // moves everything, so aim only once the fresh picture is up.
    await expect(nodeOf(fig, "A")).toContainText("Kickoff");
    // Label the dotted A --> D edge: aim at a point on the line
    // (the fat transparent echo carries the identity).
    const dotted = fig.locator(
      '.diagram-holder svg path[data-id="L_A_D_0"]:not([data-diagram-edit])',
    );
    // The fresh picture is ready when its hit echo (chrome) is up.
    await expect(
      fig.locator(
        '.diagram-holder svg path[data-id="L_A_D_0"][data-diagram-edit="hit"]',
      ),
    ).toHaveCount(1);
    // Aim like a human: the first clear point on the line, and a
    // retry at the next one if the click raced a re-render.
    let opened = false;
    for (const q of (await pointsOn(page, dotted)).slice(0, 3)) {
      await page.mouse.dblclick(q.x, q.y);
      opened = await fig
        .locator(".diagram-rename")
        .isVisible()
        .catch(() => false);
      if (opened) break;
    }
    expect(opened).toBe(true);
    const inp2 = fig.locator(".diagram-rename");
    await inp2.fill("later");
    await page.keyboard.press("Enter");
    // The dotted arrow keeps mermaid's own labelled form.
    await expect(page.locator("#figure-context .insp-source-text")).toHaveValue(
      /A\[Kickoff\] -. later \.-> D/,
    );
  });

  test("Delete removes a node with its edges; an edge alone; Esc leaves", async ({
    page,
  }) => {
    await loadDoc(page, FLOW);
    const fig = await enterEdit(page);
    // Select D by clicking it, then Delete: D and its edges go.
    const d = nodeOf(fig, "D");
    await d.click();
    await page.keyboard.press("Delete");
    const text = await sourceOf(page);
    // D and both its statements are gone ("graph TD" keeps its D).
    expect(text).not.toContain("A -.-> D");
    expect(text).toContain("A[Start] --> B{Choice}");
    // The editor is still open (the commit redraws in place).
    await expect(fig).toHaveClass(/diagram-editing/);
    // The commit re-rendered the picture; wait for the fresh one
    // (D is gone) before aiming at the yes-edge.
    await expect(
      fig.locator('.diagram-holder svg g.node[id*="-flowchart-D-"]'),
    ).toHaveCount(0);
    // Select the yes-edge and delete just that.
    const yes = fig.locator(
      '.diagram-holder svg path[data-id="L_B_C_0"]:not([data-diagram-edit])',
    );
    const yesPts = await pointsOn(page, yes);
    if (!yesPts[0]) throw new Error("no clear point on the yes edge");
    await page.mouse.click(yesPts[0].x, yesPts[0].y);
    await page.keyboard.press("Delete");
    const text2 = await sourceOf(page);
    expect(text2).not.toContain("yes");
    expect(text2).toContain("A[Start] --> B{Choice}");
    // Esc leaves; the button says Edit again.
    await page.keyboard.press("Escape");
    await expect(fig).not.toHaveClass(/diagram-editing/);
    await expect(page.locator("#figure-context .diagram-edit-btn")).toHaveText(
      "Edit",
    );
  });

  test("the direction flips TD to LR; the palette enters and refuses others", async ({
    page,
  }) => {
    await loadDoc(page, FLOW);
    const fig = page.locator("#the-doc figure.folio-diagram");
    await nodeOf(page.locator("#the-doc figure.folio-diagram"), "A").waitFor();
    await fig.locator(".diagram-holder").click();
    await page.locator("#figure-context .diagram-edit-btn").click();
    await expect(fig).toHaveClass(/diagram-editing/);
    await page
      .locator("#figure-context .diagram-edit-controls [data-dir]")
      .click();
    await expect(page.locator("#figure-context .insp-source-text")).toHaveValue(
      /graph LR/,
    );
    await expect(
      page.locator("#figure-context .diagram-edit-controls [data-dir]"),
    ).toHaveText("LR");
    await page.keyboard.press("Escape");
    // The palette enters the editor at the caret, and refuses a
    // sequence diagram with a reason (not a silent nothing).
    await loadDoc(page, SEQ);
    const fig2 = page.locator("#the-doc figure.folio-diagram");
    await fig2.locator(".diagram-holder svg").first().waitFor();
    await fig2.locator(".diagram-holder").click();
    await page.locator("#figure-context .diagram-edit-btn").click();
    await expect(fig2).not.toHaveClass(/diagram-editing/);
    await expect(
      page.locator("#figure-context .diagram-edit-btn"),
    ).toHaveAttribute(
      "title",
      "Only flowcharts (graph/flowchart) can be edited visually yet",
    );
  });

  test("unmodelled shapes refuse quietly; the hover title says why", async ({
    page,
  }) => {
    const md = `# T

::: mermaid {#q1}
graph TD
  A["Quoted [x]"] --> B
  B[Second]
:::

Intro
`;
    await loadDoc(page, md);
    const fig = await enterEdit(page);
    const a = nodesOf(fig).first();
    await expect(a.locator("title")).toHaveText(
      "not editable in the diagram editor",
    );
    // The modelled node B says what it can do.
    const b = nodeOf(fig, "B");
    await expect(b.locator("title")).toHaveText(
      "double-click to rename; drag to another node to connect",
    );
    // The text is untouched by the refusal.
    expect(await sourceOf(page)).toContain('A["Quoted [x]"]');
  });
});
