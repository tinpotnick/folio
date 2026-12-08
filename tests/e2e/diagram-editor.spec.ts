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

const PIE = `# T

::: mermaid {#pie1}
pie title Split
  "Alpha" : 40
  "Beta" : 35
  "Gamma" : 25
:::

Intro
`;

const GANTT = `# T

::: mermaid {#gantt1}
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

/** The diagram's source ON THE PAGE - the pane under its picture. The
 * bar holds the editor's controls only (spec: diagram-editors.md), so
 * the source is addressed in the document, wherever the bar lives. */
const SOURCE = "#the-doc figure.folio-diagram pre.diagram-source";

async function sourceOf(page: Page): Promise<string> {
  return page.locator(SOURCE).innerText();
}

async function enterEdit(page: Page): Promise<Locator> {
  const fig = page.locator("#the-doc figure.folio-diagram");
  await fig.locator(".diagram-holder").waitFor();
  // A click inside the figure reveals its bar - and the bar IS the
  // toolset: there is no Edit mode to enter.
  await nodeOf(fig, "A").waitFor();
  await fig.locator(".diagram-holder").click();
  await expect(fig).toHaveClass(/diagram-editing/);
  await expect(
    page.locator("#figure-context .diagram-edit-controls"),
  ).toBeVisible();
  await expect(
    page.locator("#figure-context .diagram-edit-hint"),
  ).toContainText("drag node to node to connect");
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

/** A rect in the bar, rounded: comparing tops and heights is what the
 * layout contract is about. */
type Box = { w: number; h: number; top: number };
type LineBoxes = {
  group: Box;
  controls: Box[];
  hint: Box | null;
  rows: Box | null;
  rowControls: Box[];
};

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
    await expect(page.locator(SOURCE)).toContainText(/C\[End one\] --> D/);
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
    await expect(page.locator(SOURCE)).toContainText(/C\[End one\] --> n1/);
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
    await expect(page.locator(SOURCE)).toContainText(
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
    await expect(page.locator(SOURCE)).toContainText(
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
    // Esc dismisses the bar - and the gestures go with it.
    await page.keyboard.press("Escape");
    await expect(fig).not.toHaveClass(/diagram-editing/);
    await expect(
      page.locator("#figure-context .diagram-edit-controls"),
    ).toBeHidden();
  });

  test("the direction flips TD to LR; the palette enters and refuses others", async ({
    page,
  }) => {
    await loadDoc(page, FLOW);
    const fig = page.locator("#the-doc figure.folio-diagram");
    await nodeOf(page.locator("#the-doc figure.folio-diagram"), "A").waitFor();
    await fig.locator(".diagram-holder").click();
    await expect(fig).toHaveClass(/diagram-editing/);
    await page
      .locator("#figure-context .diagram-edit-controls [data-dir]")
      .click();
    await expect(page.locator(SOURCE)).toContainText(/graph LR/);
    await expect(
      page.locator("#figure-context .diagram-edit-controls [data-dir]"),
    ).toHaveText("LR");
    await page.keyboard.press("Escape");
    // A sequence diagram has no picture gestures, so its bar carries its
    // ROWS instead: the gestures step aside rather than sit there
    // disabled, and the source is on the page for the rest.
    await loadDoc(page, SEQ);
    const fig2 = page.locator("#the-doc figure.folio-diagram");
    await fig2.locator(".diagram-holder svg").first().waitFor();
    await fig2.locator(".diagram-holder").click();
    await expect(fig2).not.toHaveClass(/diagram-editing/);
    await expect(
      page.locator("#figure-context .diagram-flow-tools"),
    ).toBeHidden();
    await expect(
      page.locator("#figure-context .diagram-row-tools"),
    ).toBeVisible();
    await expect(
      page.locator("#figure-context .diagram-edit-hint"),
    ).toContainText("1 message");
    // The palette's way in opens the same bar, and says nothing to
    // explain away: the rows are the tools.
    await page.keyboard.press("Escape");
    await page.mouse.click(40, 620);
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("edit the selected diagram");
    await page.keyboard.press("Enter");
    await expect(
      page.locator("#figure-context .diagram-row-tools"),
    ).toBeVisible();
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

  test("a selected connector shows a halo; a drag marks its drop target", async ({
    page,
  }) => {
    await loadDoc(page, FLOW);
    const fig = await enterEdit(page);
    // A node's selection is a dashed box...
    const a = nodeOf(fig, "A");
    await a.click();
    await expect(fig.locator('[data-diagram-sel="node"]')).toHaveCount(1);
    // ...and an edge's is a fat halo UNDER a crisp dashed line: a
    // one-pixel dashed clone on a one-pixel curve showed nothing.
    const edge = fig.locator(
      '.diagram-holder svg path[data-id="L_B_C_0"]:not([data-diagram-edit])',
    );
    const pts = await pointsOn(page, edge);
    if (!pts[0]) throw new Error("no clear point on the yes edge");
    await page.mouse.click(pts[0].x, pts[0].y);
    await expect(fig.locator('[data-diagram-sel="halo"]')).toHaveCount(1);
    await expect(fig.locator('[data-diagram-sel="edge"]')).toHaveCount(1);
    await expect(fig.locator('[data-diagram-sel="node"]')).toHaveCount(0);
    const halo = fig.locator('[data-diagram-sel="halo"]');
    expect(Number(await halo.getAttribute("stroke-width"))).toBeGreaterThan(4);
    // A drag marks where it would land: solid box on the node under
    // the cursor, nothing while it is over the canvas, and the picture
    // takes the connect cursor for the length of the drag.
    const c = nodeOf(fig, "C");
    const d = nodeOf(fig, "D");
    const from = await centerOf(c);
    const to = await centerOf(d);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await expect(fig).toHaveClass(/diagram-connecting/);
    await expect(fig.locator('[data-diagram-sel="drop"]')).toHaveCount(1);
    const svgBox = await fig.locator(".diagram-holder svg").boundingBox();
    if (!svgBox) throw new Error("no svg");
    await page.mouse.move(svgBox.x + svgBox.width * 0.92, from.y, {
      steps: 5,
    });
    await expect(fig.locator('[data-diagram-sel="drop"]')).toHaveCount(0);
    await page.mouse.up();
    await expect(fig).not.toHaveClass(/diagram-connecting/);
    await expect(fig.locator('[data-diagram-sel="drop"]')).toHaveCount(0);
    // The drop on the canvas still grows a connected node.
    await expect(page.locator(SOURCE)).toContainText(/C\[End one\] --> n1/);
  });

  test("the source is on the page: typing it redraws, Backspace edits text", async ({
    page,
  }) => {
    await loadDoc(page, FLOW);
    const fig = page.locator("#the-doc figure.folio-diagram");
    const pane = page.locator(SOURCE);
    await nodeOf(fig, "A").waitFor();
    // The rendered document shows pictures, not syntax: the source
    // appears with the bar (the one inspector contract)...
    await expect(pane).toBeHidden();
    await fig.locator(".diagram-holder").click();
    await expect(pane).toBeVisible();
    // ...and it is the mermaid text, in the document, not in the bar.
    await expect(pane).toContainText("graph TD");
    await expect(pane).toContainText("A[Start] --> B{Choice}");
    await expect(page.locator("#figure-context .insp-source-text")).toHaveCount(
      0,
    );
    // Typing in it is typing the model: the picture follows.
    await pane.locator("code").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("  B --> C");
    await expect(pane).toContainText("B --> C");
    await expect(fig.locator(".diagram-holder svg g.node")).toHaveCount(4);
    // Backspace here edits the text - it does not remove the diagram
    // (the figure is a Backspace target of its own).
    await page.keyboard.press("Backspace");
    await expect(pane).toContainText("  B --> ");
    await expect(page.locator("#the-doc figure.folio-diagram")).toHaveCount(1);
    // The document's own source view follows every keystroke.
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain("  B --> \n");
  });

  test("the type picker switches type as one undo step, and the palette inserts each type", async ({
    page,
  }) => {
    await loadDoc(page, FLOW);
    const fig = page.locator("#the-doc figure.folio-diagram");
    await nodeOf(fig, "A").waitFor();
    await fig.locator(".diagram-holder").click();
    const picker = page.locator("#figure-context .diagram-type");
    // The picker names what the block is, and offers every type.
    await expect(picker).toHaveValue("flowchart");
    await expect(picker.locator("option")).toHaveCount(7);
    // The grammars do not convert: switching to a pie starts the pie
    // template - a converted body would be a parse error to clean up.
    await picker.selectOption("pie");
    await expect(page.locator(SOURCE)).toContainText("pie title Split");
    await expect(page.locator(SOURCE)).not.toContainText("graph TD");
    // The picture is redrawn from the new text: a pie, not nodes.
    await expect(fig.locator(".diagram-holder svg")).toBeVisible();
    await expect(fig.locator(".diagram-holder svg g.node")).toHaveCount(0);
    // The gestures leave with the flowchart; the pie's rows arrive.
    await expect(fig).not.toHaveClass(/diagram-editing/);
    await expect(
      page.locator("#figure-context .diagram-flow-tools"),
    ).toBeHidden();
    await expect(
      page.locator("#figure-context .diagram-edit-hint"),
    ).toContainText("3 slices");
    await page.keyboard.press("Escape");
    // ONE undo restores the flowchart's own text.
    await page.mouse.click(40, 620);
    await page.keyboard.press("Control+z");
    expect(await page.locator("#editor").inputValue()).toContain("graph TD");
    // The palette inserts each type as its starter, searchable by the
    // words a user knows rather than by the control's label.
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("mermaid gantt");
    await page.keyboard.press("Enter");
    await expect(page.locator("#status")).toContainText(
      "Gantt diagram inserted",
    );
    await expect(page.locator("#the-doc figure.folio-diagram")).toHaveCount(2);
    await page.locator("#btn-markdown").click();
    const md = await page.locator("#editor").inputValue();
    expect(md).toContain("gantt");
    expect(md).toContain("dateFormat YYYY-MM-DD");
    await page.locator("#btn-view").click();
    // The inserted block's bar names its own type.
    const second = page.locator("#the-doc figure.folio-diagram").nth(1);
    await second.locator(".diagram-holder svg").first().waitFor();
    await second.locator(".diagram-holder").click();
    await expect(page.locator("#figure-context .diagram-type")).toHaveValue(
      "gantt",
    );
  });

  test("a non-flowchart type is edited as rows: fields, add, delete, one undo step", async ({
    page,
  }) => {
    await loadDoc(page, PIE);
    const fig = page.locator("#the-doc figure.folio-diagram");
    await fig.locator(".diagram-holder svg").first().waitFor();
    await fig.locator(".diagram-holder").click();
    const bar = page.locator("#figure-context");
    // The type picker still names the block; the flowchart's gestures
    // are gone, the rows are here.
    await expect(bar.locator(".diagram-type")).toHaveValue("pie");
    await expect(bar.locator(".diagram-flow-tools")).toBeHidden();
    await expect(bar.locator(".diagram-row-pos")).toHaveText("1/3");
    await expect(bar.locator(".diagram-edit-hint")).toContainText("3 slices");
    // One field: the model follows, the picture redraws.
    await bar.locator('.diagram-row-field[data-key="value"]').fill("50");
    await bar.locator('.diagram-row-field[data-key="value"]').press("Enter");
    await expect(page.locator(SOURCE)).toContainText('"Alpha" : 50');
    await expect(fig.locator(".diagram-holder svg")).toBeVisible();
    // Stepping shows the next slice's own fields.
    await bar.locator(".diagram-row-step").nth(1).click();
    await expect(bar.locator(".diagram-row-pos")).toHaveText("2/3");
    await expect(
      bar.locator('.diagram-row-field[data-key="label"]'),
    ).toHaveValue("Beta");
    // A row is added with the type's own shape, and the bar lands on it.
    await bar.locator(".diagram-row-add").click();
    await expect(page.locator(SOURCE)).toContainText("New slice");
    await expect(bar.locator(".diagram-row-pos")).toHaveText("4/4");
    await expect(bar.locator(".diagram-edit-hint")).toContainText("4 slices");
    // Delete removes the row being shown; the count and the picture follow.
    await bar.locator(".diagram-row-del").click();
    await expect(page.locator(SOURCE)).not.toContainText("New slice");
    await expect(bar.locator(".diagram-row-pos")).toHaveText("3/3");
    // ONE undo for every one of those edits: back to the block's text.
    await page.keyboard.press("Escape");
    await page.mouse.click(40, 620);
    await page.keyboard.press("Control+z");
    expect(await page.locator("#editor").inputValue()).toContain(
      '"Gamma" : 25',
    );
  });

  test("a sequence's rows are its messages; a gantt's are its tasks", async ({
    page,
  }) => {
    await loadDoc(page, SEQ);
    const fig = page.locator("#the-doc figure.folio-diagram");
    await fig.locator(".diagram-holder svg").first().waitFor();
    await fig.locator(".diagram-holder").click();
    const bar = page.locator("#figure-context");
    await expect(bar.locator(".diagram-edit-hint")).toContainText("1 message");
    // The arrow is the row's, not a field: it survives an edit.
    await bar.locator('.diagram-row-field[data-key="text"]').fill("Bye");
    await bar.locator('.diagram-row-field[data-key="text"]').press("Enter");
    await expect(page.locator(SOURCE)).toContainText("Alice->>Bob: Bye");
    // A gantt task chains onto the id above it, so a new bar has a date.
    await loadDoc(page, GANTT);
    const fig2 = page.locator("#the-doc figure.folio-diagram");
    await fig2.locator(".diagram-holder svg").first().waitFor();
    await fig2.locator(".diagram-holder").click();
    await expect(
      page.locator("#figure-context .diagram-edit-hint"),
    ).toContainText("2 tasks");
    await page.locator("#figure-context .diagram-row-add").click();
    await expect(page.locator(SOURCE)).toContainText("after a2");
  });

  test("every type renders its own picture, none says Diagram error", async ({
    page,
  }) => {
    // Each type is a lazy mermaid chunk: a type that fails to load shows
    // "Diagram error" in place of its picture, which is what a stale
    // module graph looks like to a reader (spec: diagrams-mermaid.md).
    for (const query of [
      "mermaid sequence",
      "mermaid pie chart",
      "mermaid gantt",
      "mermaid class",
      "mermaid state",
      "mermaid entity relationship",
    ]) {
      await loadDoc(page, "# T\n\nIntro\n");
      await page.keyboard.press("Control+k");
      await page.locator("#palette-input").fill(query);
      await page.keyboard.press("Enter");
      const fig = page.locator("#the-doc figure.folio-diagram");
      await expect(fig).toHaveCount(1);
      await expect(fig.locator(".diagram-holder svg")).toBeVisible();
      await expect(fig.locator(".diagram-holder")).not.toContainText(
        "Diagram error",
      );
    }
  });

  test("the bar's tools share one line and one control height", async ({
    page,
  }) => {
    // The bar is morphed into the host's panel, out of the theme's
    // reach, so the panel carries its rules (index.html: keep the two
    // in step). One height and one top for every control on the line -
    // the block-level tool group sat 7px below the type picker - and
    // the rows get a line of their own instead of slivers beside it.
    const boxOf = async (sel: string): Promise<LineBoxes> =>
      page
        .locator("#figure-context .diagram-edit-controls")
        .evaluate((g, s) => {
          const box = (el: Element): { w: number; h: number; top: number } => {
            const r = el.getBoundingClientRect();
            return {
              w: Math.round(r.width),
              h: Math.round(r.height),
              top: Math.round(r.top),
            };
          };
          const shown = (el: Element): boolean =>
            (el as HTMLElement).offsetParent !== null;
          const group = box(g);
          const one = (
            q: string,
          ): { w: number; h: number; top: number } | null => {
            const el = g.querySelector(q);
            return el ? box(el) : null;
          };
          return {
            group,
            controls: Array.from(g.querySelectorAll(s)).filter(shown).map(box),
            hint: one(".diagram-edit-hint"),
            rows: one(".diagram-row-tools"),
            rowControls: Array.from(
              g.querySelectorAll(".diagram-row-tools > *"),
            )
              .filter(shown)
              .map(box),
          };
        }, sel);
    await loadDoc(page, FLOW);
    await enterEdit(page);
    const flow = await boxOf(".diagram-type, .svg-tool");
    // The type picker, the full-screen door and both gesture buttons:
    // one height, one top, on one line.
    expect(flow.controls).toHaveLength(4);
    expect(new Set(flow.controls.map((c) => c.h)).size).toBe(1);
    expect(new Set(flow.controls.map((c) => c.top)).size).toBe(1);
    // The hint ends the line without stretching the bar or wrapping.
    expect(flow.hint).not.toBeNull();
    expect(flow.hint?.h).toBeLessThanOrEqual(flow.group.h);
    expect(flow.hint?.w).toBeLessThanOrEqual(flow.group.w);
    // A row type: its controls take a second line, whole, all aligned.
    await loadDoc(page, GANTT);
    const fig = page.locator("#the-doc figure.folio-diagram");
    await fig.locator(".diagram-holder svg").first().waitFor();
    await fig.locator(".diagram-holder").click();
    await expect(
      page.locator("#figure-context .diagram-edit-hint"),
    ).toContainText("2 tasks");
    const gantt = await boxOf(".diagram-type, .svg-tool");
    const rows = gantt.rows;
    const hint = gantt.hint;
    expect(rows).not.toBeNull();
    expect(hint).not.toBeNull();
    if (!rows || !hint) return;
    // The rows own their line: below the hint, as wide as the bar.
    expect(rows.top).toBeGreaterThan(hint.top);
    expect(rows.w).toBe(gantt.group.w);
    // Every field and stepper is centred on the line (the row counter
    // is shorter, not lower): one baseline, not one height.
    const centres = gantt.rowControls.map((c) => Math.round(c.top + c.h / 2));
    expect(Math.max(...centres) - Math.min(...centres)).toBeLessThanOrEqual(1);
    expect(gantt.rowControls.length).toBeGreaterThan(4);
  });

  test("a grammar the picker does not name reads As written", async ({
    page,
  }) => {
    // Mermaid renders more than folio names: the picker must not claim
    // the first entry is what is there, and choosing a type from it is
    // still one honest undo step.
    const md = `# T

::: mermaid {#m1}
mindmap
  root
    leaf
:::

Intro
`;
    await loadDoc(page, md);
    const fig = page.locator("#the-doc figure.folio-diagram");
    await fig.locator(".diagram-holder svg").first().waitFor();
    await fig.locator(".diagram-holder").click();
    const picker = page.locator("#figure-context .diagram-type");
    await expect(picker).toHaveValue("");
    await expect(picker.locator("option").first()).toHaveText("As written");
    await picker.selectOption("sequence");
    await expect(page.locator(SOURCE)).toContainText("sequenceDiagram");
    // back to the flowchart's own type: the mindmap text is gone (the
    // switch is a template, one undo step), and so is "As written"
    // once the block has a type the picker names.
    await expect(picker.locator("option").first()).toHaveText("Flowchart");
    await page.keyboard.press("Escape");
    await page.mouse.click(40, 620);
    await page.keyboard.press("Control+z");
    expect(await page.locator("#editor").inputValue()).toContain("mindmap");
  });
});
