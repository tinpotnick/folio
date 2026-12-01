import { expect, test, type Page } from "@playwright/test";

/**
 * The table inspector: an Excel-style bar at the top of a table
 * figure. Clicking a cell shows the clicked column's properties -
 * name, type, unit, format, and for formula columns the ƒx
 * expression - all editable in place. The document stays the
 * source of truth: edits are model writes, exactly like editing
 * the YAML by hand.
 */

async function waitForDocument(page: Page): Promise<void> {
  await page.goto("/?doc=demo/examples/field-operations.md");
  await expect(
    page.locator("folio-doc h1", { hasText: "Q3 Field Operations Review" }),
  ).toBeVisible();
}

// The table's bar morphs into the sub-bar's figure-context panel
// (docs/design/sub-bar-figure-context.md), so tests address it
// there, not inside the figure.
function inspector(page: Page) {
  return page.locator("#figure-context .folio-inspector");
}

test.describe("table inspector", () => {
  test("hidden until a cell is clicked; visible with the column's data", async ({
    page,
  }) => {
    await waitForDocument(page);
    await expect(inspector(page)).toBeHidden();
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="1"]',
      )
      .click();
    await expect(inspector(page)).toBeVisible();
    await expect(inspector(page).locator(".insp-col")).toHaveValue("1");
    await expect(inspector(page).locator(".insp-type")).toHaveValue("number");
    await expect(inspector(page).locator(".insp-unit")).toHaveValue("£k");
    // Clicking the formula column shows the ƒx expression.
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="3"]',
      )
      .click();
    await expect(inspector(page).locator(".insp-col")).toHaveValue("3");
    await expect(inspector(page).locator(".insp-expr")).toBeVisible();
    await expect(inspector(page).locator(".insp-expr")).toHaveValue(
      "(q3 - q2) / q2",
    );
  });

  test("spreadsheet-style bar: column picker + format options in one group, full-width formula row, labelled dataset button", async ({
    page,
  }) => {
    // Wide viewport: the one-line assertion below is borderline at the
    // default 1280px when the runner's font rendering is wider - CI has
    // wrapped this row since #141. 1600px leaves slack for that.
    await page.setViewportSize({ width: 1600, height: 900 });
    await waitForDocument(page);
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="3"]',
      )
      .click();
    const bar = inspector(page);
    const fig = page.locator('#the-doc figure[data-table-id="regional-data"]');
    await expect(bar).toBeVisible();
    // The column picker AND the formatting options (visible, type,
    // unit, format) sit in one bordered group box - the column
    // editor; its tooltip names the column.
    const group = bar.locator(".insp-group");
    await expect(group).toBeVisible();
    await expect(group.locator(".insp-col")).toBeVisible();
    await expect(group.locator(".insp-visible")).toBeVisible();
    await expect(group.locator(".insp-type")).toBeVisible();
    await expect(group.locator(".insp-unit")).toBeVisible();
    await expect(group.locator(".insp-format")).toBeVisible();
    await expect(group).toHaveAttribute("title", /column 'growth'/);
    // Scoped rows, in order: table-level controls, the caption on its
    // own full-width line, then the column group and its ƒx row (the
    // column editor is one contiguous block).
    const rowOrder = await bar.evaluate((el) =>
      Array.from(el.children).map((c) => c.className),
    );
    expect(rowOrder).toEqual([
      "insp-table-row",
      "insp-cap-row",
      "insp-group",
      "insp-fx-row",
    ]);
    // Row 1 order: id, Open dataset, Convert, then Rows + Chart it as
    // one pair (they wrap together, never "Chart it" alone).
    const row1 = bar.locator(".insp-table-row");
    const controls = await row1.evaluate((el) =>
      Array.from(el.children)
        .map((c) => c.className.split(" ")[0] ?? "")
        .filter((c) => c !== "" && c !== "insp-note"),
    );
    expect(controls).toEqual([
      "insp-kind",
      "insp-dataset",
      "insp-convert",
      "insp-pair",
    ]);
    const pair = row1.locator(".insp-pair");
    await expect(pair.locator(".insp-rows")).toBeVisible();
    await expect(pair.locator(".insp-chart")).toBeVisible();
    // Chart it carries its bar-chart icon.
    await expect(pair.locator(".insp-chart svg")).toBeVisible();
    // Row 1 is one line tall, always (the bar row scrolls sideways
    // instead of wrapping): its height matches a single control's.
    const row1Box = await row1.boundingBox();
    expect(row1Box).not.toBeNull();
    const dsBox = await row1.locator(".insp-dataset").boundingBox();
    if (row1Box && dsBox) {
      expect(row1Box.height).toBeLessThanOrEqual(dsBox.height * 1.2);
    }
    // The caption spans the bar's full width on its own line.
    const capRow = bar.locator(".insp-cap-row");
    await expect(capRow).toBeVisible();
    const barW = (await bar.boundingBox())?.width ?? 0;
    const capW = (await capRow.locator(".insp-caption").boundingBox())?.width;
    expect(capW).toBeGreaterThanOrEqual(barW - 20);
    // The inspected column lights up in the table: the figure carries
    // data-insp-col and its header gets the accent ring while the bar
    // is open (text color untouched - contrast holds in every theme).
    await expect(fig).toHaveAttribute("data-insp-col", "3");
    const th = fig.locator('th[data-col-index="3"]');
    const ringOf = () => th.evaluate((el) => getComputedStyle(el).boxShadow);
    const ringOpen = await ringOf();
    expect(ringOpen).toContain("inset");
    const cellBg = await fig
      .locator('td[data-row-index="0"][data-col-index="3"]')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(cellBg).not.toBe("rgba(0, 0, 0, 0)");
    // The formula bar is a full-width row: the textarea spans the
    // bar's width and is tall enough to edit a long expression.
    const fxRow = bar.locator(".insp-fx-row");
    await expect(fxRow).toBeVisible();
    const expr = bar.locator(".insp-expr");
    await expect(expr.evaluate((el) => el.tagName)).resolves.toBe("TEXTAREA");
    const barBox = await bar.boundingBox();
    const rowBox = await fxRow.boundingBox();
    const exprBox = await expr.boundingBox();
    expect(barBox).not.toBeNull();
    expect(rowBox).not.toBeNull();
    expect(exprBox).not.toBeNull();
    if (barBox && rowBox && exprBox) {
      expect(rowBox.width).toBeGreaterThanOrEqual(barBox.width - 20);
      expect(exprBox.height).toBeGreaterThanOrEqual(40);
    }
    // A non-formula column keeps the formula row (a spreadsheet's
    // formula bar never disappears) but disabled, saying how to make
    // the column a formula.
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="1"]',
      )
      .click();
    await expect(fig).toHaveAttribute("data-insp-col", "1");
    await expect(fxRow).toBeVisible();
    await expect(expr).toBeDisabled();
    await expect(expr).toHaveAttribute("placeholder", /formula/);
    // Switching the type to formula (in the same group box) enables
    // the row, seeded with 0.
    await group.locator(".insp-type").selectOption("formula");
    await expect(expr).toBeEnabled();
    await expect(expr).toHaveValue("0");
    // Clicking away hides the bar; the column highlight goes with it.
    await page
      .locator("folio-doc p", { hasText: "Growth was strongest" })
      .click();
    await expect(bar).toBeHidden();
    expect(await ringOf()).toBe("none");
    // The dataset button says what it does.
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="1"]',
      )
      .click();
    await expect(bar.locator(".insp-dataset")).toContainText("Open dataset");
    await expect(bar.locator(".insp-dataset")).toHaveAttribute(
      "title",
      /dataset browser/,
    );
  });

  test("clicking away from the table hides the bar", async ({ page }) => {
    await waitForDocument(page);
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="1"]',
      )
      .click();
    await expect(inspector(page)).toBeVisible();
    // The panel drops over the paper's top (the morph), so click
    // prose below it, away from the table.
    await page
      .locator("folio-doc p", { hasText: "Growth was strongest" })
      .click();
    await expect(inspector(page)).toBeHidden();
  });

  test("editing the formula recalculates the column", async ({ page }) => {
    await waitForDocument(page);
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="3"]',
      )
      .click();
    await inspector(page).locator(".insp-expr").fill("q3 - q2");
    await inspector(page).locator(".insp-expr").press("Enter");
    // The column keeps its percent format: 89 renders as 8900%.
    await expect(
      page.locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="3"]',
      ),
    ).toHaveText("8900.0%");
    await inspector(page).locator(".insp-format").selectOption("default");
    await expect(
      page.locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="3"]',
      ),
    ).toHaveText("89");
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain(
      'expr: "q3 - q2"',
    );
  });

  test("editing the unit updates the header and the source", async ({
    page,
  }) => {
    await waitForDocument(page);
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="1"]',
      )
      .click();
    await inspector(page).locator(".insp-unit").fill("£m");
    await inspector(page).locator(".insp-unit").press("Enter");
    await expect(
      page.locator(
        '#the-doc figure[data-table-id="regional-data"] th[data-col-index="1"] .unit',
      ),
    ).toHaveText(" (£m)");
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain('unit: "£m"');
  });

  test("units are visible in headers without hovering (dead metadata no more)", async ({
    page,
  }) => {
    await waitForDocument(page);
    await expect(
      page.locator(
        '#the-doc figure[data-table-id="regional-data"] th[data-col-index="1"]',
      ),
    ).toHaveText("q2 (£k)");
  });

  test("changing the column type reaches the source", async ({ page }) => {
    await waitForDocument(page);
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="1"]',
      )
      .click();
    await inspector(page).locator(".insp-type").selectOption("text");
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain(
      "{name: q2, type: text",
    );
  });

  test("headers, captions, and charts are not editable surfaces", async ({
    page,
  }) => {
    await waitForDocument(page);
    const table = page.locator(
      '#the-doc figure[data-table-id="regional-data"]',
    );
    // The table element carries the explicit no-editing flag; the
    // header (no attribute of its own) inherits it.
    const tableEditable = await table
      .locator("table")
      .evaluate((el) => (el as HTMLElement).contentEditable);
    expect(tableEditable).toBe("false");
    const capEditable = await table
      .locator("figcaption")
      .evaluate((el) => (el as HTMLElement).contentEditable);
    expect(capEditable).toBe("false");
    // The header's NAME is the one editable leaf (the in-place
    // rename); the unit span and the th itself are not.
    const nameEditable = await table
      .locator('th[data-col-index="1"] .name')
      .evaluate((el) => (el as HTMLElement).isContentEditable);
    expect(nameEditable).toBe(true);
    const unitEditable = await table
      .locator('th[data-col-index="1"] .unit')
      .evaluate((el) => (el as HTMLElement).isContentEditable);
    expect(unitEditable).toBe(false);
    const chartEditable = await page
      .locator('#the-doc figure[data-chart-source="regional-data"]')
      .evaluate((el) => (el as HTMLElement).contentEditable);
    expect(chartEditable).toBe("false");
    // Data cells remain the editable leaves.
    const tdEditable = await table
      .locator('td[data-row-index="0"][data-col-index="1"]')
      .evaluate((el) => (el as HTMLElement).contentEditable);
    expect(tdEditable).toBe("true");
  });

  test("the caption is edited through the inspector, not in place", async ({
    page,
  }) => {
    await waitForDocument(page);
    const table = page.locator(
      '#the-doc figure[data-table-id="regional-data"]',
    );
    await table.locator('td[data-row-index="0"][data-col-index="1"]').click();
    const insp = inspector(page);
    await expect(insp.locator(".insp-caption")).toHaveValue(
      "Q3 revenue by region (GBP thousands)",
    );
    await insp.locator(".insp-caption").fill("Q3 revenue by region");
    await insp.locator(".insp-caption").press("Enter");
    await expect(table.locator("figcaption")).toHaveText(
      "Q3 revenue by region",
    );
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain(
      'caption: "Q3 revenue by region"',
    );
  });

  test("the format select drives percent rendering", async ({ page }) => {
    await waitForDocument(page);
    await page
      .locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="3"]',
      )
      .click();
    await expect(
      page.locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="3"]',
      ),
    ).toHaveText("21.6%");
    await inspector(page).locator(".insp-format").selectOption("default");
    // Plain rendering shows the raw ratio.
    await expect(
      page.locator(
        '#the-doc figure[data-table-id="regional-data"] td[data-row-index="0"][data-col-index="3"]',
      ),
    ).toHaveText(/0\.21601/);
  });

  test("renaming a column in place updates the header, source, and charts", async ({
    page,
  }) => {
    await waitForDocument(page);
    const table = page.locator(
      '#the-doc figure[data-table-id="regional-data"]',
    );
    await table.locator('th[data-col-index="0"] .name').click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("area");
    await page.keyboard.press("Enter");
    await expect(table.locator('th[data-col-index="0"]')).toHaveText("area");
    await page.locator("#btn-markdown").click();
    const src = await page.locator("#editor").inputValue();
    expect(src).toContain("{name: area, type: text");
    // The chart selecting the old name follows the rename.
    expect(src).toContain("select: [area, growth]");
  });

  test("a header rename commits on blur as well as Enter", async ({ page }) => {
    await waitForDocument(page);
    const table = page.locator(
      '#the-doc figure[data-table-id="regional-data"]',
    );
    await table.locator('th[data-col-index="0"] .name').click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("area");
    await page
      .locator("folio-doc p", { hasText: "Growth was strongest" })
      .click();
    await expect(table.locator('th[data-col-index="0"]')).toHaveText("area");
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain(
      "{name: area, type: text",
    );
  });

  test("renaming a column a formula references shows an error, not a crash", async ({
    page,
  }) => {
    await waitForDocument(page);
    const table = page.locator(
      '#the-doc figure[data-table-id="regional-data"]',
    );
    await table.locator('th[data-col-index="1"] .name').click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("q2b");
    await page.keyboard.press("Enter");
    // The guarded render: the recalc error is shown in place.
    await expect(table.locator(".folio-table-error")).toBeVisible();
    await expect(table.locator(".folio-table-error")).toContainText("q2");
    // The rename still committed to the source, and the app is
    // alive: a paragraph takes typing as normal.
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain(
      "{name: q2b, type: number",
    );
    await page.locator("#btn-view").click();
    await page
      .locator("folio-doc p", { hasText: "Growth was strongest" })
      .click();
    await page.keyboard.type(" still");
    await expect(
      page.locator("folio-doc p", { hasText: "Growth was strongest" }),
    ).toContainText("still");
  });

  test("Escape reverts an in-progress header rename", async ({ page }) => {
    await waitForDocument(page);
    const table = page.locator(
      '#the-doc figure[data-table-id="regional-data"]',
    );
    await table.locator('th[data-col-index="0"] .name').click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("zzz");
    await page.keyboard.press("Escape");
    await expect(table.locator('th[data-col-index="0"]')).toHaveText("region");
    await page.locator("#btn-markdown").click();
    expect(await page.locator("#editor").inputValue()).toContain(
      "{name: region, type: text",
    );
  });

  test("clearing a header name reverts it - a column always keeps a name", async ({
    page,
  }) => {
    await waitForDocument(page);
    const table = page.locator(
      '#the-doc figure[data-table-id="regional-data"]',
    );
    await table.locator('th[data-col-index="0"] .name').click();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Enter");
    await expect(table.locator('th[data-col-index="0"]')).toHaveText("region");
  });

  test("Tab moves across headers; Enter drops into the column's first cell", async ({
    page,
  }) => {
    await waitForDocument(page);
    const table = page.locator(
      '#the-doc figure[data-table-id="regional-data"]',
    );
    const active = (): Promise<string> =>
      page.locator("#the-doc").evaluate((el) => {
        const a = (el.shadowRoot as ShadowRoot | null)
          ?.activeElement as HTMLElement | null;
        if (a === null) return "none";
        if (a.tagName === "TD") {
          return `TD:${a.dataset.colIndex ?? ""}:${a.dataset.rowIndex ?? ""}`;
        }
        const th = a.closest("th") as HTMLElement | null;
        return th === null ? "OTHER" : `SPAN:${th.dataset.colIndex ?? ""}`;
      });
    await table.locator('th[data-col-index="0"] .name').click();
    await page.keyboard.press("Tab");
    await expect.poll(active).toBe("SPAN:1");
    await page.keyboard.press("Enter");
    await expect.poll(active).toBe("TD:1:0");
  });

  test("editing a header hides the unit and gives the name the full cell", async ({
    page,
  }) => {
    await waitForDocument(page);
    const th = page.locator(
      '#the-doc figure[data-table-id="regional-data"] th[data-col-index="1"]',
    );
    const unit = th.locator(".unit");
    await expect(th).toHaveText("q2 (£k)");
    const idleBg = await th.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    await th.locator(".name").click();
    await expect(th).toHaveClass(/editing/);
    await expect(unit).toBeHidden();
    // The name fills the cell while editing: the span is the
    // whole header, not a sliver next to the unit.
    const display = await th
      .locator(".name")
      .evaluate((el) => getComputedStyle(el).display);
    expect(display).toBe("block");
    // The blue highlight is the CELL's, like a data cell: it
    // fills the whole th, not a box hugging the text.
    const thBg = await th.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    // (Its color is the table style's: a pale wash on light
    // headers, a deeper band on banded ones - see "header
    // legibility" below.)
    expect(thBg).not.toBe(idleBg);
    const nameBg = await th
      .locator(".name")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(nameBg).toBe("rgba(0, 0, 0, 0)");
    await page.keyboard.type("zzz");
    await page.keyboard.press("Escape");
    // Escape reverts the text but keeps the rename session: the
    // caret is still in the name and the unit stays hidden.
    await expect(th).toHaveClass(/editing/);
    await expect(unit).toBeHidden();
    await expect(th).toHaveText("q2 (£k)");
    // Leaving the header ends the session and restores the unit.
    await page
      .locator("folio-doc p", { hasText: "Growth was strongest" })
      .click();
    await expect(th).not.toHaveClass(/editing/);
    await expect(unit).toBeVisible();
  });

  test("clicking anywhere in the header (except the unit) starts the rename", async ({
    page,
  }) => {
    await waitForDocument(page);
    const th = page.locator(
      '#the-doc figure[data-table-id="regional-data"] th[data-col-index="1"]',
    );
    // The left edge of the th is padding, not the name span.
    await th.click({ position: { x: 2, y: 8 } });
    await expect(th).toHaveClass(/editing/);
    await page.keyboard.press("Escape");
    // End the rename session by leaving the header.
    await page
      .locator("folio-doc p", { hasText: "Growth was strongest" })
      .click();
    await expect(th).not.toHaveClass(/editing/);
    // The unit is the exception: it opens the column in the
    // inspector and never starts a rename.
    await th.locator(".unit").click();
    await expect(th).not.toHaveClass(/editing/);
    await expect(inspector(page)).toBeVisible();
    await expect(inspector(page).locator(".insp-col")).toHaveValue("1");
  });
});

/**
 * Regression: in a banded theme (the sample's corporate-report) the
 * header text is paper-colored on an accent band. The hover and
 * rename highlights replaced the band with a pale wash, so clicking
 * a header made its text vanish (white on near-white).
 */
test.describe("header legibility across table styles", () => {
  /** Contrast of the th's text against its painted background. */
  function headerContrast(page: Page, col: string): Promise<number> {
    return page.locator("#the-doc").evaluate((host, col) => {
      const root = host.shadowRoot as ShadowRoot;
      const th = root.querySelector(
        `figure[data-table-id="regional-data"] th[data-col-index="${col}"]`,
      ) as HTMLElement;
      const article = root.querySelector("article") as HTMLElement;
      const rgba = (s: string): number[] =>
        (s.match(/[\d.]+/g) ?? []).map(Number).concat([1]).slice(0, 4);
      const [pr, pg, pb] = rgba(getComputedStyle(article).backgroundColor);
      const [r, g, b, a] = rgba(getComputedStyle(th).backgroundColor);
      // The th's (possibly translucent) fill over the paper.
      const bg = [
        (r ?? 0) * (a ?? 1) + (pr ?? 0) * (1 - (a ?? 1)),
        (g ?? 0) * (a ?? 1) + (pg ?? 0) * (1 - (a ?? 1)),
        (b ?? 0) * (a ?? 1) + (pb ?? 0) * (1 - (a ?? 1)),
      ];
      const fg = rgba(getComputedStyle(th).color).slice(0, 3);
      const lum = (c: number[]): number => {
        const l = c.map((v) => {
          const x = v / 255;
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        });
        return (
          0.2126 * (l[0] ?? 0) + 0.7152 * (l[1] ?? 0) + 0.0722 * (l[2] ?? 0)
        );
      };
      const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
    }, col);
  }

  for (const mode of ["light", "dark"]) {
    for (const style of [
      "banded",
      "booktabs",
      "plain",
      "striped",
      "minimal",
      "ledger",
    ]) {
      test(`a ${style} header stays legible when hovered and renamed (${mode})`, async ({
        page,
      }) => {
        await page.addInitScript(
          (m) => localStorage.setItem("folio:mode", m),
          mode,
        );
        await page.goto("/?doc=demo/examples/field-operations.md");
        await page.locator("folio-doc h1").first().waitFor();
        await page.evaluate(async (style) => {
          const md = await (
            await fetch("/demo/examples/field-operations.md")
          ).text();
          const next = md.replace(
            /^theme: .*$/m,
            `theme: corporate-report\nstyle:\n  table.style: "${style}"`,
          );
          await (
            document.querySelector("#the-doc") as unknown as {
              load(s: string): Promise<void>;
            }
          ).load(next);
        }, style);
        const th = page.locator(
          '#the-doc figure[data-table-id="regional-data"] th[data-col-index="0"]',
        );
        await th.locator(".name").hover();
        expect(await headerContrast(page, "0")).toBeGreaterThanOrEqual(4.5);
        await th.locator(".name").click();
        await expect(th).toHaveClass(/editing/);
        expect(await headerContrast(page, "0")).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

// Regression (first-contact eval): the ONE inspector contract says
// "hide on ANY click outside" - a click on the desk around the page
// (outside the component entirely) left the bar open.
test("a click on the desk outside the page hides the inspector", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/?doc=demo/examples/field-operations.md");
  const fig = page.locator('#the-doc figure[data-table-id="regional-data"]');
  await fig.locator("td").first().click();
  await expect(inspector(page)).toBeVisible();
  await page.mouse.click(40, 500);
  await expect(inspector(page)).toBeHidden();
});
