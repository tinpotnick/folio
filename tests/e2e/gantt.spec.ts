import { expect, test, type Page } from "@playwright/test";

/**
 * Gantt charts (spec: docs/specs/chart-rendering.md, "Gantt"): one
 * bar per row over a task + start + end date select, milestones for
 * blank ends, and WRITE-BACK - dragging a bar reschedules its row
 * through the interactive-figures contract (docs/specs/
 * interactive-figures.md): a model write, undoable, snapped to
 * days, refused quietly when the data does not support the move.
 */

async function loadDoc(page: Page, markdown: string): Promise<void> {
  await page.goto("/");
  await page.locator("folio-doc h1").first().waitFor();
  await page.locator("#btn-markdown").click();
  await page.locator("#editor").fill(markdown);
  await page.locator("#btn-view").click();
  await page.locator("#the-doc h1").first().waitFor();
}

async function source(page: Page): Promise<string> {
  await page.locator("#btn-markdown").click();
  const md = await page.locator("#editor").inputValue();
  await page.locator("#btn-view").click();
  await page.locator("#the-doc h1").first().waitFor();
  return md;
}

const DOC = `# T

::: table {#plan}
columns:
  - {name: task, type: text}
  - {name: start, type: date}
  - {name: end, type: date}
data:
  - [Write, 2026-01-05, 2026-01-20]
  - [Print, 2026-02-01, 2026-02-14]
  - [Ship, 2026-02-20, ""]
:::

::: chart {#gantt}
source: @plan
query: {select: [task, start, end]}
type: gantt
caption: "The launch plan"
:::
`;

test.describe("gantt charts", () => {
  test("draws one bar per timed row, a milestone for a blank end", async ({
    page,
  }) => {
    await loadDoc(page, DOC);
    const fig = page.locator('#the-doc figure[data-chart-id="gantt"]');
    await expect(fig.locator(".chart-holder svg")).toBeVisible();
    // Two spans and one milestone; the blank-end row is a diamond.
    await expect(fig.locator("rect.gantt-bar")).toHaveCount(2);
    await expect(fig.locator(".gantt-milestone")).toHaveCount(1);
    // Tooltips read the span, the milestone its date.
    await expect(
      fig.locator("rect.gantt-bar title", {
        hasText: "Write: 2026-01-05 → 2026-01-20",
      }),
    ).toHaveCount(1);
    await expect(
      fig.locator(".gantt-milestone title", {
        hasText: "Ship: 2026-02-20 (milestone)",
      }),
    ).toHaveCount(1);
    // The left axis names the task column; the time axis reads
    // itself. Bars carry the source row for the drag.
    await expect(fig.locator(".axis-title")).toContainText("task");
    const rows = await fig
      .locator(".gantt-bar[data-source-row]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-source-row")));
    expect(rows).toEqual(["0", "1", "2"]);
    const md = await source(page);
    expect(md).toContain("type: gantt");
  });

  test("dragging a bar reschedules its row in the table and the source", async ({
    page,
  }) => {
    await loadDoc(page, DOC);
    const fig = page.locator('#the-doc figure[data-chart-id="gantt"]');
    await expect(fig.locator(".chart-holder svg")).toBeVisible();
    const bar = fig.locator('rect.gantt-bar[data-source-row="0"]');
    const bb = await bar.boundingBox();
    const svg = fig.locator(".chart-holder svg");
    const svgBox = await svg.boundingBox();
    expect(bb).not.toBeNull();
    expect(svgBox).not.toBeNull();
    if (!bb || !svgBox) return;
    // Grab the bar's middle and drag it right by half the chart's
    // width - the write must land on whole days.
    const scale = await svg.evaluate((el) => {
      const s = el as SVGSVGElement;
      return {
        dmin: Number(s.dataset.dmin),
        dmax: Number(s.dataset.dmax),
        x0: Number(s.dataset.x0),
        x1: Number(s.dataset.x1),
        w: s.viewBox.baseVal.width,
      };
    });
    const daysPerPx =
      ((scale.dmax - scale.dmin) / (scale.x1 - scale.x0)) *
      (scale.w / svgBox.width);
    const dx = svgBox.width / 2;
    const days = Math.round(dx * daysPerPx);
    const startX = bb.x + bb.width / 2;
    const startY = bb.y + bb.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + dx, startY, { steps: 8 });
    await page.mouse.up();
    // The table's start and end cells moved by exactly `days`.
    const cell = (col: number): Promise<string | null> =>
      page
        .locator(
          `#the-doc figure[data-table-id="plan"] td[data-row-index="0"][data-col-index="${col}"]`,
        )
        .textContent();
    const addDays = (iso: string, n: number): string => {
      const d = new Date(`${iso}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + n);
      return d.toISOString().slice(0, 10);
    };
    expect(await cell(1)).toBe(addDays("2026-01-05", days));
    expect(await cell(2)).toBe(addDays("2026-01-20", days));
    // The model write reached the source, and the chart redrew on
    // the new dates.
    const md = await source(page);
    expect(md).toContain(
      `[Write, ${addDays("2026-01-05", days)}, ${addDays("2026-01-20", days)}]`,
    );
    await expect(
      fig.locator("rect.gantt-bar title", {
        hasText: `Write: ${addDays("2026-01-05", days)} → ${addDays("2026-01-20", days)}`,
      }),
    ).toHaveCount(1);
    // Undo reverts the drag: one step, both cells back.
    await page.locator("#the-doc h1").first().click();
    await page.keyboard.press("Control+z");
    expect(await cell(1)).toBe("2026-01-05");
    expect(await cell(2)).toBe("2026-01-20");
  });

  test("an edge drag extends the timeframe; the drag is not a cross-filter", async ({
    page,
  }) => {
    await loadDoc(page, DOC);
    const fig = page.locator('#the-doc figure[data-chart-id="gantt"]');
    await expect(fig.locator(".chart-holder svg")).toBeVisible();
    // Only one chart on the page: a click on a bar would select its
    // task as a cross-filter; a released DRAG must not.
    const bar = fig.locator('rect.gantt-bar[data-source-row="1"]');
    const bb = await bar.boundingBox();
    expect(bb).not.toBeNull();
    if (!bb) return;
    await page.mouse.move(bb.x + bb.width - 2, bb.y + bb.height / 2);
    await page.mouse.down();
    await page.mouse.move(bb.x + bb.width + 30, bb.y + bb.height / 2, {
      steps: 4,
    });
    await page.mouse.up();
    // No filter chip appeared (the drag is not a selection).
    await expect(fig.locator(".crossfilter-chips .folio-chip")).toHaveCount(0);
    // The end date grew; the start date did not move.
    const cell = (col: number): Promise<string | null> =>
      page
        .locator(
          `#the-doc figure[data-table-id="plan"] td[data-row-index="1"][data-col-index="${col}"]`,
        )
        .textContent();
    expect(await cell(1)).toBe("2026-02-01");
    expect((await cell(2)) ?? "").not.toBe("2026-02-14");
    expect((await cell(2)) ?? "").not.toBe("");
  });

  test("a chart the data does not support the move on is not grabbed", async ({
    page,
  }) => {
    await loadDoc(page, DOC2_FORMULA);
    const fig = page.locator('#the-doc figure[data-chart-id="locked"]');
    await expect(fig.locator(".chart-holder svg")).toBeVisible();
    // The formula start column does not accept a write: no grab
    // cursor, and the bars say so on hover - quietly, no error.
    await expect(fig.locator(".chart-holder svg")).not.toHaveAttribute(
      "data-gantt-editable",
    );
    await expect(
      fig.locator("rect.gantt-bar title", { hasText: "not draggable" }),
    ).toHaveCount(2);
    // A drag still does nothing to the model.
    const bar = fig.locator('rect.gantt-bar[data-source-row="0"]');
    const bb = await bar.boundingBox();
    expect(bb).not.toBeNull();
    if (!bb) return;
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.mouse.down();
    await page.mouse.move(bb.x + bb.width / 2 + 40, bb.y + bb.height / 2, {
      steps: 4,
    });
    await page.mouse.up();
    // The formula's date and the end date are both unchanged.
    const md = await source(page);
    expect(md).toContain("[Write, 2026-01-05,");
    expect(md).toContain("2026-01-20]");
  });

  test("the palette's Insert a Gantt chart takes the text and two date columns", async ({
    page,
  }) => {
    await loadDoc(page, DOC);
    await page
      .locator(
        '#the-doc figure[data-table-id="plan"] td[data-row-index="0"][data-col-index="0"]',
      )
      .click();
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("insert a gantt");
    await page.keyboard.press("Enter");
    const figs = page.locator('#the-doc figure[data-chart-source="plan"]');
    await expect(figs).toHaveCount(2);
    await expect(figs.nth(1).locator("rect.gantt-bar")).toHaveCount(2);
    const md = await source(page);
    expect(md).toContain("type: gantt");
    expect(md).toContain("select: [task, start, end]");
  });

  test("the sprint plan example draws its timeline, milestone and all", async ({
    page,
  }) => {
    await page.goto("/?doc=demo/examples/project-plan.md");
    await expect(
      page.locator("folio-doc h1", { hasText: "Sprint plan" }),
    ).toBeVisible();
    const fig = page.locator('#the-doc figure[data-chart-id="timeline"]');
    await fig.scrollIntoViewIfNeeded();
    await expect(fig.locator(".chart-holder svg")).toBeVisible();
    // Three spans and one milestone (the task with no target date).
    await expect(fig.locator("rect.gantt-bar")).toHaveCount(3);
    await expect(fig.locator(".gantt-milestone")).toHaveCount(1);
    // The bars wide enough wear their duration in days.
    const dur = fig.locator("text.gantt-dur");
    const durs = await dur.allTextContents();
    expect(durs).toContain("1d");
    // Tooltips count the days.
    await expect(
      fig.locator("rect.gantt-bar title", {
        hasText: "Chip rendering: 2026-11-10 → 2026-11-11 (1 day)",
      }),
    ).toHaveCount(1);
    // Plain date columns: the bars are grabbed (the example's point).
    await expect(fig.locator(".chart-holder svg")).toHaveAttribute(
      "data-gantt-editable",
    );
    // The example's other charts still share the table.
    await expect(
      page.locator('#the-doc figure[data-chart-id="by-status"] rect[data-cat]'),
    ).toHaveCount(6);
  });

  test("a bar's edges say they are grabbable: resize cursor and handles", async ({
    page,
  }) => {
    await loadDoc(page, DOC);
    const fig = page.locator('#the-doc figure[data-chart-id="gantt"]');
    await expect(fig.locator(".chart-holder svg")).toBeVisible();
    const bar = fig.locator('rect.gantt-bar[data-source-row="0"]');
    const bb = await bar.boundingBox();
    expect(bb).not.toBeNull();
    if (!bb) return;
    // Over the body: the grab cursor, no handles.
    await bar.hover({ position: { x: bb.width / 2, y: bb.height / 2 } });
    await expect(bar).toHaveCSS("cursor", "grab");
    await expect(fig.locator(".gantt-handle")).toHaveCount(0);
    // At an edge: the resize cursor and the two edge handles.
    await bar.hover({ position: { x: 2, y: bb.height / 2 } });
    await expect(bar).toHaveCSS("cursor", "ew-resize");
    await expect(fig.locator(".gantt-handle")).toHaveCount(2);
    // Leaving the bar takes the handles with it.
    await fig.locator(".chart-holder svg").click({ position: { x: 8, y: 8 } });
    await expect(fig.locator(".gantt-handle")).toHaveCount(0);
  });

  test("switching a chart to gantt without date columns is the visible error", async ({
    page,
  }) => {
    await page.goto("/?doc=demo/examples/field-operations.md");
    await expect(
      page.locator("folio-doc h1", { hasText: "Q3 Field Operations Review" }),
    ).toBeVisible();
    const fig = page.locator(
      '#the-doc figure[data-chart-source="regional-data"]',
    );
    await fig.locator(".chart-holder").click({ position: { x: 6, y: 6 } });
    const insp = page.locator("#figure-context .folio-inspector");
    await expect(insp).toBeVisible();
    await insp.locator(".insp-select").fill("region, q2, q3");
    await insp.locator(".insp-select").press("Enter");
    await insp.locator('.insp-type button[data-type="gantt"]').click();
    await expect(fig.locator(".chart-holder")).toContainText(
      "gantt charts need a start date to read",
    );
  });
});

const DOC2_FORMULA = `# T

::: table {#computed}
columns:
  - {name: task, type: text}
  - {name: base, type: date}
  - {name: start, type: formula, expr: base}
  - {name: end, type: date}
data:
  - [Write, 2026-01-05, "", 2026-01-20]
  - [Print, 2026-02-01, "", 2026-02-14]
:::

::: chart {#locked}
source: @computed
query: {select: [task, start, end]}
type: gantt
:::
`;
