import { expect, test, type Page } from "@playwright/test";

/**
 * Kanban boards (spec: docs/specs/kanban.md): a dataset's rows as
 * cards in lanes - one per select-column value - with WRITE-BACK:
 * dragging a card writes its lane cell (interactive-figures.md):
 * a model write, undoable, refused quietly when the lane column
 * does not support the move.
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

::: table {#tasks}
columns:
  - {name: task, type: text}
  - {name: status, type: select, options: [todo, doing, done]}
  - {name: owner, type: select, options: [Nick, Sam]}
data:
  - [Write, doing, Nick]
  - [Print, todo, Sam]
  - [Ship, done, Nick]
  - [Void, "", Sam]
:::

::: kanban {#board}
source: @tasks
lane: status
card: task
detail: [owner]
caption: "Sprint 42"
:::
`;

test.describe("kanban boards", () => {
  test("one lane per option, one card per row; blanks stay off the board", async ({
    page,
  }) => {
    await loadDoc(page, DOC);
    const fig = page.locator('#the-doc figure[data-kanban-id="board"]');
    await expect(fig.locator(".kanban-lane")).toHaveCount(3);
    // Options' declared order, empty ones included; a lane's head
    // names it with its card count.
    const lanes = fig.locator(".kanban-lane");
    await expect(lanes.nth(0)).toHaveAttribute("data-lane", "todo");
    await expect(lanes.nth(1)).toHaveAttribute("data-lane", "doing");
    await expect(lanes.nth(2)).toHaveAttribute("data-lane", "done");
    await expect(lanes.nth(0).locator(".kanban-lane-count")).toHaveText("1");
    // Three cards (the blank-status row is not on the board), with
    // their detail values muted on them.
    await expect(fig.locator(".kanban-card")).toHaveCount(3);
    await expect(
      fig.locator('.kanban-card[data-row="0"] .kanban-card-detail'),
    ).toHaveText("Nick");
    const md = await source(page);
    expect(md).toContain("::: kanban {#board}");
  });

  test("dragging a card writes its status cell, the chip and the source", async ({
    page,
  }) => {
    await loadDoc(page, DOC);
    const fig = page.locator('#the-doc figure[data-kanban-id="board"]');
    const card = fig.locator('.kanban-card[data-row="0"]');
    const from = fig.locator('.kanban-lane[data-lane="doing"]');
    const to = fig.locator('.kanban-lane[data-lane="done"]');
    await expect(card).toBeVisible();
    const cb = await card.boundingBox();
    const tb = await to.boundingBox();
    expect(cb).not.toBeNull();
    expect(tb).not.toBeNull();
    if (!cb || !tb) return;
    // Drag "Write" from doing to done.
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await page.mouse.down();
    await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, {
      steps: 8,
    });
    await expect(to).toHaveClass(/kb-over/);
    await page.mouse.up();
    // The board moved the card...
    await expect(to.locator('.kanban-card[data-row="0"]')).toHaveCount(1);
    await expect(from.locator('.kanban-card[data-row="0"]')).toHaveCount(0);
    // ...and the table's status cell and its chip followed, with
    // the model write in the source.
    const status = () =>
      page
        .locator(
          '#the-doc figure[data-table-id="tasks"] td[data-row-index="0"][data-col-index="1"]',
        )
        .textContent();
    expect(await status()).toBe("done");
    await expect(
      page.locator(
        '#the-doc figure[data-table-id="tasks"] td[data-row-index="0"][data-col-index="1"] .folio-chip',
      ),
    ).toHaveText("done");
    const md = await source(page);
    expect(md).toContain("[Write, done, Nick]");
    // Undo puts the card back in one step.
    await page.locator("#the-doc h1").first().click();
    await page.keyboard.press("Control+z");
    await expect(from.locator('.kanban-card[data-row="0"]')).toHaveCount(1);
    expect(await status()).toBe("doing");
  });

  test("a drop on the card's own lane writes nothing", async ({ page }) => {
    await loadDoc(page, DOC);
    const fig = page.locator('#the-doc figure[data-kanban-id="board"]');
    const card = fig.locator('.kanban-card[data-row="0"]');
    const lane = fig.locator('.kanban-lane[data-lane="doing"]');
    const cb = await card.boundingBox();
    const lb = await lane.boundingBox();
    expect(cb).not.toBeNull();
    expect(lb).not.toBeNull();
    if (!cb || !lb) return;
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await page.mouse.down();
    await page.mouse.move(lb.x + lb.width / 2, lb.y + 30, { steps: 6 });
    await page.mouse.up();
    const md = await source(page);
    expect(md).toContain("[Write, doing, Nick]");
  });

  test("a multi-select lane column refuses the move quietly", async ({
    page,
  }) => {
    await loadDoc(page, DOC_MULTI);
    const fig = page.locator('#the-doc figure[data-kanban-id="locked"]');
    await expect(fig.locator(".kanban-lane")).toHaveCount(2);
    await expect(fig.locator(".kanban-holder")).not.toHaveAttribute(
      "data-kanban-editable",
    );
    // The cards say why on hover - no grab, no error.
    await expect(fig.locator(".kanban-card").first()).toHaveAttribute(
      "title",
      "not draggable: the lane column must be a single-select column",
    );
    // A drag writes nothing.
    const card = fig.locator('.kanban-card[data-row="0"]');
    const cb = await card.boundingBox();
    const to = fig.locator(".kanban-lane").nth(1);
    const tb = await to.boundingBox();
    expect(cb).not.toBeNull();
    expect(tb).not.toBeNull();
    if (!cb || !tb) return;
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await page.mouse.down();
    await page.mouse.move(tb.x + tb.width / 2, tb.y + 30, { steps: 6 });
    await page.mouse.up();
    const md = await source(page);
    expect(md).toContain("[Write, a, Nick]");
  });

  test("editing the table moves the card live; the inspector edits the board", async ({
    page,
  }) => {
    await loadDoc(page, DOC);
    const fig = page.locator('#the-doc figure[data-kanban-id="board"]');
    // Change a status through the chip dropdown: the card moves.
    const cell = page.locator(
      '#the-doc figure[data-table-id="tasks"] td[data-row-index="1"][data-col-index="1"]',
    );
    await cell.click();
    await cell.locator("select.folio-chip-select").selectOption("done");
    const done = fig.locator('.kanban-lane[data-lane="done"]');
    await expect(done.locator('.kanban-card[data-row="1"]')).toHaveCount(1);
    // The board's own bar: Detail changes what the cards carry.
    await fig.locator(".kanban-holder").click({ position: { x: 4, y: 4 } });
    const insp = page.locator("#figure-context .folio-inspector");
    await expect(insp).toBeVisible();
    await insp.locator("input.insp-caption").fill("Renamed");
    await insp.locator("input.insp-caption").press("Enter");
    await expect(fig.locator("figcaption")).toHaveText("Renamed");
    const md = await source(page);
    expect(md).toContain('caption: "Renamed"');
  });

  test("the palette's Insert a kanban board takes the select and text columns", async ({
    page,
  }) => {
    await loadDoc(page, DOC_NOBOARD);
    await page
      .locator(
        '#the-doc figure[data-table-id="tasks"] td[data-row-index="0"][data-col-index="0"]',
      )
      .click();
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("insert a kanban");
    await page.keyboard.press("Enter");
    const fig = page.locator('#the-doc figure[data-kanban-source="tasks"]');
    await expect(fig).toHaveCount(1);
    await expect(fig.locator(".kanban-lane")).toHaveCount(3);
    await expect(fig.locator(".kanban-card")).toHaveCount(3);
    const md = await source(page);
    expect(md).toContain("lane: status");
    expect(md).toContain("card: task");
  });

  test("the sprint plan example draws its board", async ({ page }) => {
    await page.goto("/?doc=demo/examples/project-plan.md");
    await expect(
      page.locator("folio-doc h1", { hasText: "Sprint plan" }),
    ).toBeVisible();
    const fig = page.locator('#the-doc figure[data-kanban-id="board"]');
    await fig.scrollIntoViewIfNeeded();
    await expect(fig.locator(".kanban-lane")).toHaveCount(3);
    // The example's rows: one doing, two todo, one done.
    await expect(
      fig.locator('.kanban-lane[data-lane="doing"] .kanban-card'),
    ).toHaveCount(1);
    await expect(
      fig.locator('.kanban-lane[data-lane="todo"] .kanban-card'),
    ).toHaveCount(2);
    await expect(
      fig.locator('.kanban-lane[data-lane="done"] .kanban-card'),
    ).toHaveCount(1);
    // A select lane column: the board is grabbed.
    await expect(fig.locator(".kanban-holder")).toHaveAttribute(
      "data-kanban-editable",
    );
  });
});

const DOC_MULTI = `# T

::: table {#tasks}
columns:
  - {name: task, type: text}
  - {name: status, type: select, options: [a, b], multi: true}
  - {name: owner, type: select, options: [Nick, Sam]}
data:
  - [Write, a, Nick]
  - [Print, b, Sam]
:::

::: kanban {#locked}
source: @tasks
lane: status
card: task
:::
`;

const DOC_NOBOARD = `# T

::: table {#tasks}
columns:
  - {name: task, type: text}
  - {name: status, type: select, options: [todo, doing, done]}
  - {name: owner, type: select, options: [Nick, Sam]}
data:
  - [Write, doing, Nick]
  - [Print, todo, Sam]
  - [Ship, done, Nick]
  - [Void, "", Sam]
:::
`;
