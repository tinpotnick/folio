import { expect, test, type Page } from "@playwright/test";

/**
 * Slideshow (docs/specs/slides.md): play toggles a slide-rendering
 * flag on the document view (the H1 is the deck title, one slide per
 * H2, full DOM) plus fullscreen. The file is never changed by
 * presenting.
 */

const DECK = [
  "# The deck title",
  "",
  "Preamble instructions under the H1 - front matter, never a slide.",
  "",
  "## Alpha",
  "",
  "- one",
  "- two",
  "",
  "## Beta",
  "",
  "Just a sentence.",
  "",
  "> A speaker note for this slide.",
  "",
  "## Gamma",
  "",
  "![pic](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==)",
  "",
].join("\n");

async function loadDeck(page: Page): Promise<void> {
  await page.goto("/?doc=demo/examples/field-operations.md");
  await expect(
    page.locator("#the-doc h1", { hasText: "Q3 Field Operations Review" }),
  ).toBeVisible();
  await page.locator("#btn-markdown").click();
  await page.locator("#editor").fill(DECK);
  await page.locator("#btn-view").click();
  await expect(page.locator("#the-doc h2", { hasText: "Alpha" })).toBeVisible();
}

/** Toggle play via the play button's dropdown (Export-style menu). */
async function togglePlay(page: Page): Promise<void> {
  await page.locator("#btn-play").click();
  await page.locator("#mi-play").click();
}

async function slideHeads(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector("#the-doc")?.shadowRoot;
    return Array.from(
      root?.querySelectorAll("article.folio-doc .folio-slide > h2") ?? [],
    ).map((h) => (h as HTMLElement).textContent);
  });
}

async function h1Visible(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const root = document.querySelector("#the-doc")?.shadowRoot;
    const h1 = root?.querySelector("article.folio-doc > h1");
    return h1 ? getComputedStyle(h1 as HTMLElement).display !== "none" : false;
  });
}

test.describe("slideshow", () => {
  test("play toggles slide rendering on the document view", async ({
    page,
  }) => {
    await loadDeck(page);
    await expect(page.locator("#the-doc")).not.toHaveAttribute("slides", /.*/);
    await togglePlay(page);
    await expect(page.locator("#the-doc")).toHaveAttribute("slides", /.*/);
    // While presenting, the play control is the active one - not the
    // document icon.
    await expect(page.locator("#btn-play")).toHaveClass(/active/);
    await expect(page.locator("#btn-view")).not.toHaveClass(/active/);
    // Full DOM, no windowing: every slide is in the article at once.
    expect(await slideHeads(page)).toEqual(["Alpha", "Beta", "Gamma"]);
    // H1 is the deck title: hidden while playing, present in the DOM.
    expect(await h1Visible(page)).toBe(false);
    // No toolbar while presenting: the show's own control ends it.
    await page.locator("#show-end").click();
    await expect(page.locator("#the-doc")).not.toHaveAttribute("slides", /.*/);
    await expect(page.locator("#btn-play")).not.toHaveClass(/active/);
    await expect(page.locator("#btn-view")).toHaveClass(/active/);
  });

  test("palette offers Play slideshow / Stop slideshow", async ({ page }) => {
    await loadDeck(page);
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("play");
    await expect(
      page.locator("#palette-modal .palette-item", {
        hasText: "Play slideshow",
      }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("presenter");
    await expect(
      page.locator("#palette-modal .palette-item", {
        hasText: "Open presenter view",
      }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("play");
    await page.keyboard.press("Enter");
    await expect(page.locator("#the-doc")).toHaveAttribute("slides", /.*/);
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("stop");
    await expect(
      page.locator("#palette-modal .palette-item", {
        hasText: "Stop slideshow",
      }),
    ).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("#the-doc")).not.toHaveAttribute("slides", /.*/);
  });

  test("one slide per H2; counter reads n of N", async ({ page }) => {
    await loadDeck(page);
    await togglePlay(page);
    await expect(page.locator("#status")).toContainText("Slide 1 of 3");
    const heads = await slideHeads(page);
    expect(heads).toHaveLength(3);
    // The H1 is the title, not a slide; the preamble is not a slide.
    await expect(page.locator("#the-doc h1")).toHaveCount(1);
  });

  test("arrow keys advance and clamp at the last slide; Esc stops", async ({
    page,
  }) => {
    await loadDeck(page);
    await togglePlay(page);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#status")).toContainText("Slide 2 of 3");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#status")).toContainText("Slide 3 of 3");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#status")).toContainText("Slide 3 of 3");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#status")).toContainText("Slide 2 of 3");
    await page.keyboard.press("Escape");
    await expect(page.locator("#the-doc")).not.toHaveAttribute("slides", /.*/);
  });

  test("slide CSS applies only with the flag: aspect and scale", async ({
    page,
  }) => {
    await loadDeck(page);
    // Document view: no slide wrappers, no flag - the article's
    // children are exactly the blocks.
    const before = await page.evaluate(() => {
      const root = document.querySelector("#the-doc")?.shadowRoot;
      const art = root?.querySelector("article.folio-doc");
      return {
        wrappers: art?.querySelectorAll(":scope > .folio-slide").length ?? -1,
        attr: art?.hasAttribute("slides") ?? true,
      };
    });
    expect(before.wrappers).toBe(0);
    expect(before.attr).toBe(false);
    await page.setViewportSize({ width: 1280, height: 720 });
    await togglePlay(page);
    // On a 16:9 screen a slide is exactly 16:9 (its box is the largest
    // 16:9 that fits; a taller screen pads it, never stretches it).
    const box = await page
      .locator("#the-doc .folio-slide")
      .first()
      .boundingBox();
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(16 / 9, 2);
  });

  test("print media while playing uses 16:9 pages, one slide per page", async ({
    page,
  }) => {
    await loadDeck(page);
    await togglePlay(page);
    await page.emulateMedia({ media: "print" });
    const size = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue(
        "--folio-page-size",
      ),
    );
    // beforeprint sets the page size from the session (16:9 while playing).
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    const sizeAfter = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue(
        "--folio-page-size",
      ),
    );
    expect(sizeAfter.trim()).toBe("16in 9in");
    expect(size).not.toBe("16in 9in");
    const css = await page.evaluate(() => {
      const root = document.querySelector("#the-doc")?.shadowRoot;
      return root?.querySelector("style")?.textContent ?? "";
    });
    expect(css).toContain("article.folio-doc[slides] .folio-slide");
    await page.emulateMedia({ media: "screen" });
  });

  test("print with play off stays A4", async ({ page }) => {
    await loadDeck(page);
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    const size = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue(
        "--folio-page-size",
      ),
    );
    expect(size.trim()).toBe("A4");
  });

  test("page furniture is suppressed while playing", async ({ page }) => {
    await loadDeck(page);
    // Play off: beforeprint stamps the running header and page numbers.
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    const off = await page.evaluate(
      () => document.querySelector("#print-furniture")?.textContent ?? "",
    );
    expect(off).toContain("@top-left");
    expect(off).toContain("counter(page)");
    // Playing: one slide per page needs no furniture.
    await togglePlay(page);
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    const on = await page.evaluate(
      () => document.querySelector("#print-furniture")?.textContent ?? "",
    );
    expect(on).not.toContain("@top-left");
    expect(on).not.toContain("counter(page)");
  });

  test("the document model is unchanged by playing", async ({ page }) => {
    await loadDeck(page);
    const before = await page.evaluate(
      () =>
        document.querySelector("#the-doc")?.getAttribute("src") ??
        (
          document.querySelector("#the-doc") as unknown as {
            getMarkdown(): string;
          }
        ).getMarkdown(),
    );
    await togglePlay(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Escape");
    const after = await page.evaluate(() =>
      (
        document.querySelector("#the-doc") as unknown as {
          getMarkdown(): string;
        }
      ).getMarkdown(),
    );
    expect(after).toBe(before);
  });

  test("presenting hides the toolbar; the show's controls appear, and End show brings it back", async ({
    page,
  }) => {
    await loadDeck(page);
    await togglePlay(page);
    await expect(page.locator("header").first()).toBeHidden();
    // Shown as the show starts, so the way out is learnt at once...
    await expect(page.locator("#show-controls")).toHaveClass(/visible/);
    await expect(page.locator("#show-end")).toContainText("End show");
    // ...faded once the mouse rests, and back when it moves.
    await expect(page.locator("#show-controls")).not.toHaveClass(/visible/, {
      timeout: 8000,
    });
    await page.mouse.move(200, 200);
    await page.mouse.move(240, 260);
    await expect(page.locator("#show-controls")).toHaveClass(/visible/);
    // Next and previous, without the click also advancing the show.
    await page.locator("#show-next").click();
    await expect(page.locator("#status")).toContainText("Slide 2 of 3");
    await page.locator("#show-prev").click();
    await expect(page.locator("#status")).toContainText("Slide 1 of 3");
    await page.locator("#show-end").click();
    await expect(page.locator("#the-doc")).not.toHaveAttribute("slides", /.*/);
    await expect(page.locator("header").first()).toBeVisible();
    await expect(page.locator("#show-controls")).toBeHidden();
  });

  test("while playing, the play control is a stop square", async ({ page }) => {
    await loadDeck(page);
    const icon = (sel: string) => page.locator(sel).first().getAttribute("d");
    const play = await icon("#btn-play svg:not(.chev) path");
    await togglePlay(page);
    expect(await icon("#btn-play svg:not(.chev) path")).not.toBe(play);
    expect(await icon("#mi-play svg path")).toBe(
      await icon("#btn-play svg:not(.chev) path"),
    );
    await page.keyboard.press("Escape");
    expect(await icon("#btn-play svg:not(.chev) path")).toBe(play);
  });

  test("TOC lists the H2 slides; a lone H1 stays the title in both views", async ({
    page,
  }) => {
    await loadDeck(page);
    // The deck has 3 H1s, so both modes list them; use a lone-H1 doc
    // to see the difference.
    await page.locator("#btn-markdown").click();
    await page
      .locator("#editor")
      .fill("# Only\n\n[[_TOC_]]\n\nText.\n\n## A slide\n\nBody.\n");
    await page.locator("#btn-view").click();
    // A lone H1 is the title in BOTH views now (H2s are the slides).
    await expect(page.locator("#the-doc nav.folio-toc")).toContainText(
      "A slide",
    );
    await expect(page.locator("#the-doc nav.folio-toc")).not.toContainText(
      "Only",
    );
  });

  test("settings dialog writes page.size through the YAML pipeline", async ({
    page,
  }) => {
    await loadDeck(page);
    await page.locator("#btn-settings").click();
    await page.locator("#set-page-size").selectOption("16:9");
    await page.locator("#settings-form button[type=submit]").click();
    await expect(page.locator("#status")).toContainText("Settings applied");
    // The serializer quotes the value (it contains a colon); the
    // document's Markdown carries the key through the YAML pipeline.
    const md = await page.evaluate(() =>
      (
        document.querySelector("#the-doc") as unknown as {
          getMarkdown(): string;
        }
      ).getMarkdown(),
    );
    expect(md).toContain('page.size: "16:9"');
    // And it round-trips back out of the Markdown view.
    await page.locator("#btn-markdown").click();
    await page.locator("#btn-view").click();
    const md2 = await page.evaluate(() =>
      (
        document.querySelector("#the-doc") as unknown as {
          getMarkdown(): string;
        }
      ).getMarkdown(),
    );
    expect(md2).toContain('page.size: "16:9"');
  });

  test("deck themes appear in the theme picker", async ({ page }) => {
    await loadDeck(page);
    await page.locator("#btn-settings").click();
    // One Deck preset, mode-following: light slides in light mode,
    // dark in dark. The pre-merge deck-clean is an unlisted legacy.
    const deck = page.locator(".theme-card", { hasText: "Deck" });
    await expect(deck).toBeVisible();
    await expect(
      page.locator(".theme-card", { hasText: "Deck (light" }),
    ).toHaveCount(0);
    await page.locator("#btn-settings-cancel").click();
  });
});

test.describe("slideshow v2: H2 slides, notes, example deck", () => {
  test("speaker notes stay off the main display; N shows them; never print", async ({
    page,
  }) => {
    await loadDeck(page);
    await togglePlay(page);
    const note = page.locator("#the-doc .folio-slide > blockquote:last-child");
    await expect(note).toHaveCount(1);
    // The PowerPoint presenter rule: the main display never shows notes.
    await expect(note).toBeHidden();
    // N toggles them on for the presenter...
    await page.keyboard.press("n");
    await expect(note).toBeVisible();
    expect(
      await page.evaluate(() =>
        document.querySelector("#the-doc")?.classList.contains("slides-notes"),
      ),
    ).toBe(true);
    // ...and the palette offers the same action...
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("notes");
    await expect(
      page.locator("#palette-modal .palette-item", {
        hasText: "Toggle speaker notes",
      }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    // ...and N again hides them.
    await page.keyboard.press("n");
    await expect(note).toBeHidden();
    // Notes are display:none in print media, with or without the toggle.
    await page.keyboard.press("n");
    await page.emulateMedia({ media: "print" });
    const printDisplay = await page.evaluate(() => {
      const root = document.querySelector("#the-doc")?.shadowRoot;
      const q = root?.querySelector(".folio-slide > blockquote:last-child");
      return q ? getComputedStyle(q as HTMLElement).display : "";
    });
    expect(printDisplay).toBe("none");
    await page.emulateMedia({ media: "screen" });
  });

  test("editing inside a slide keeps the model intact (wrappers are transparent)", async ({
    page,
  }) => {
    await loadDeck(page);
    await togglePlay(page);
    const before = await page.evaluate(() =>
      (
        document.querySelector("#the-doc") as unknown as {
          getMarkdown(): string;
        }
      ).getMarkdown(),
    );
    await page
      .locator("folio-doc .folio-slide p", { hasText: "Just a sentence." })
      .click();
    await page.keyboard.type(" More.");
    const after = await page.evaluate(() =>
      (
        document.querySelector("#the-doc") as unknown as {
          getMarkdown(): string;
        }
      ).getMarkdown(),
    );
    expect(after).toBe(
      before.replace("Just a sentence.", "Just a sentence. More."),
    );
    // The slide wrappers survive the sync (still 3 slides).
    expect(await slideHeads(page)).toEqual(["Alpha", "Beta", "Gamma"]);
  });

  test("Insert › Speaker notes puts the note at the slide's tail, ready to type", async ({
    page,
  }) => {
    await loadDeck(page);
    const markdown = async (): Promise<string> =>
      page.evaluate(() =>
        (
          document.querySelector("#the-doc") as unknown as {
            getMarkdown(): string;
          }
        ).getMarkdown(),
      );
    const addNote = async (): Promise<void> => {
      await page.locator("#btn-insert-menu").click();
      await page
        .locator('#insert-menu [data-insert="Insert speaker notes"]')
        .click();
    };
    // The caret is mid-slide (Alpha's first bullet): the note must NOT
    // land there - a blockquote mid-slide is a pull-quote, not a note.
    await page.locator("#the-doc li", { hasText: "one" }).click();
    await addNote();
    await expect(page.locator("#status")).toContainText("Speaker note added");
    await page.keyboard.type("Stress the numbers.");
    expect(await markdown()).toContain(
      "- one\n- two\n\n> Stress the numbers.\n\n## Beta",
    );
    // Beta already ends in a note: the action goes to that note instead
    // of stacking a second (which would be a pull-quote).
    await page.locator("#the-doc h2", { hasText: "Beta" }).click();
    await addNote();
    await page.keyboard.type(" Wrap up.");
    expect(await markdown()).toContain(
      "> A speaker note for this slide. Wrap up.",
    );
    expect(await markdown()).not.toContain("\n>\n");
    // Both notes are real notes: one blockquote at the tail of each.
    await togglePlay(page);
    await page.keyboard.press("n");
    const tails = page.locator("#the-doc .folio-slide > blockquote:last-child");
    await expect(tails).toHaveCount(2);
    await expect(tails.first()).toContainText("Stress the numbers.");
    await expect(tails.last()).toContainText("A speaker note for this slide.");
  });

  test("speaker notes need a slide: the front matter says so", async ({
    page,
  }) => {
    await loadDeck(page);
    // The preamble under the H1 is the deck's front matter, never a slide.
    await page
      .locator("#the-doc p", { hasText: "Preamble instructions" })
      .click();
    await page.locator("#btn-insert-menu").click();
    await page
      .locator('#insert-menu [data-insert="Insert speaker notes"]')
      .click();
    await expect(page.locator("#status")).toContainText(
      "Put the cursor on a slide first",
    );
    // The palette has the same action, found in the user's own words.
    await page.keyboard.press("Control+k");
    await page.locator("#palette-input").fill("speaker notes");
    await expect(
      page.locator("#palette-list .palette-item", {
        hasText: "Insert speaker notes",
      }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test("presenter view: a second window shows the notes and syncs both ways", async ({
    page,
  }) => {
    await loadDeck(page);
    // The presenter view is the play button's dropdown (chevron),
    // which offers the two presentation options; it starts the show.
    await page.locator("#btn-play").click();
    await expect(page.locator("#mi-play")).toBeVisible();
    await expect(page.locator("#mi-presenter")).toBeVisible();
    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      page.locator("#mi-presenter").click(),
    ]);
    await popup.waitForLoadState("domcontentloaded");
    await expect(popup.locator("#presenter-bar")).toContainText("Slide 1 of 3");
    await expect(popup.locator("#presenter-bar")).toContainText("now: Alpha");
    // Notes on the presenter window, never on the main display.
    await expect(
      popup.locator("#the-doc .folio-slide blockquote"),
    ).toBeVisible();
    await expect(
      page.locator("#the-doc .folio-slide > blockquote:last-child"),
    ).toBeHidden();
    // Main window drives -> presenter follows.
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#status")).toContainText("Slide 2 of 3");
    await expect(popup.locator("#presenter-bar")).toContainText("Slide 2 of 3");
    // Presenter window drives -> main follows.
    await popup.keyboard.press("ArrowRight");
    await expect(popup.locator("#presenter-bar")).toContainText("Slide 3 of 3");
    await expect(page.locator("#status")).toContainText("Slide 3 of 3");
  });

  test("the shipped deck example plays: H2 slides, chart on a slide", async ({
    page,
  }) => {
    await page.goto("/?doc=demo/examples/deck.md");
    await expect(
      page.locator("#the-doc h1", { hasText: "Quarterly Review Deck" }),
    ).toBeVisible();
    // The deck THEME defaults its paper to the slide aspect: printing
    // without playing already yields 16:9 pages.
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    const size = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue(
        "--folio-page-size",
      ),
    );
    expect(size.trim()).toBe("16in 9in");
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await togglePlay(page);
    expect(await slideHeads(page)).toEqual([
      "Revenue by region",
      "Regional detail",
      "Growth chart",
      "Closing",
    ]);
    await expect(page.locator("#status")).toContainText("Slide 1 of 4");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#status")).toContainText("Slide 3 of 4");
    await expect(page.locator("#the-doc [data-chart-source]")).toBeVisible();
    // Preamble hidden while playing.
    expect(await h1Visible(page)).toBe(false);
  });
});

test.describe("slideshow: what a presenter sees (from recording the README demo)", () => {
  test("each slide fills the screen: no toolbar, no overflow, no side panels", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(() => localStorage.setItem("folio.guided", "1"));
    await page.goto("/?doc=demo/examples/deck.md");
    await page.locator("#the-doc h1").first().waitFor();
    await togglePlay(page);
    await expect(page.locator("html")).toHaveClass(/playing/);
    await expect(page.locator("header").first()).toBeHidden();
    // A slide sized to the screen but under a toolbar overflowed.
    await expect(page.locator("#status")).toHaveText("Slide 1 of 4");
    const box = await page
      .locator("#the-doc .folio-slide")
      .first()
      .boundingBox();
    expect(Math.abs(box?.y ?? -1)).toBeLessThan(2);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(721);
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveClass(/playing/);
  });

  test("after editing a table, play starts at slide 1 and the arrows advance", async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem("folio.guided", "1"));
    await page.goto("/?doc=demo/examples/deck.md");
    const cell = page.locator(
      '#the-doc figure[data-table-id="deck-regional"] td[data-row-index="1"][data-col-index="2"]',
    );
    await cell.scrollIntoViewIfNeeded();
    await cell.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("520");
    await page.keyboard.press("Tab");
    await togglePlay(page);
    await expect(page.locator("#status")).toHaveText("Slide 1 of 4");
    const first = page.locator("#the-doc .folio-slide > h2").first();
    await expect(first).toHaveText("Revenue by region");
    await expect(first).toBeInViewport();
    // The caret left in the table no longer takes the arrows.
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#status")).toHaveText("Slide 2 of 4");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#status")).toHaveText("Slide 3 of 4");
  });
});

test.describe("presenter view: it opens, and shows the deck", () => {
  test("desktop: a slow start-up no longer replaces the deck with a blank document", async ({
    page,
    context,
  }) => {
    await page.addInitScript(() => localStorage.setItem("folio.guided", "1"));
    await page.goto("/?doc=demo/examples/deck.md");
    await page.locator("#the-doc h1").first().waitFor();
    // The desktop's presenter window: Tauri, the window labelled
    // "presenter", and start-up waiting on the app (every call slow).
    const pres = await context.newPage();
    await pres.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
        metadata: { currentWindow: { label: "presenter" } },
        invoke: () => new Promise((r) => setTimeout(() => r(null), 800)),
        transformCallback: () => 0,
      };
    });
    await pres.goto("/");
    await expect(pres.locator("#presenter-bar")).toContainText(
      "now: Revenue by region",
      { timeout: 10_000 },
    );
    // ...and it is still the deck once start-up has long finished (it
    // was replaced by a blank "Untitled" document).
    await pres.waitForTimeout(2000);
    await expect(pres.locator("#the-doc .folio-slide > h2").first()).toHaveText(
      "Revenue by region",
    );
  });

  test("web, one screen: the presenter window opens and the deck stays windowed beside it", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("folio.guided", "1");
      // Count fullscreen requests: on one screen the full-screen deck
      // covered the presenter window (#131) - headless Chromium never
      // shows it, so the request itself is what is checked.
      const w = window as unknown as { fullscreenAsks: number };
      w.fullscreenAsks = 0;
      Element.prototype.requestFullscreen = function () {
        w.fullscreenAsks += 1;
        return Promise.resolve();
      };
    });
    await page.goto("/?doc=demo/examples/deck.md");
    await page.locator("#the-doc h1").first().waitFor();
    await page.locator("#btn-play").click();
    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      page.locator("#mi-presenter").click(),
    ]);
    await expect(popup.locator("#presenter-bar")).toContainText("Slide 1 of 4");
    await expect(page.locator("#status")).toContainText("Slide 1 of 4");
    expect(
      await page.evaluate(
        () => (window as unknown as { fullscreenAsks: number }).fullscreenAsks,
      ),
    ).toBe(0);
  });

  test("web: a blocked pop-up says so, and the show does not start", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("folio.guided", "1");
      window.open = () => null;
    });
    await page.goto("/?doc=demo/examples/deck.md");
    await page.locator("#the-doc h1").first().waitFor();
    await page.locator("#btn-play").click();
    await page.locator("#mi-presenter").click();
    await expect(page.locator("#status")).toContainText(
      "allow pop-ups for this site",
    );
    await expect(page.locator("#the-doc")).not.toHaveAttribute("slides", /.*/);
  });
});

test.describe("presenter view: closing it", () => {
  test("closing the presenter window ends the show, and never asks to save", async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem("folio.guided", "1"));
    await page.goto("/?doc=demo/examples/deck.md");
    await page.locator("#the-doc h1").first().waitFor();
    await page.locator("#btn-play").click();
    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      page.locator("#mi-presenter").click(),
    ]);
    await expect(popup.locator("#presenter-bar")).toContainText("Slide 1 of 4");
    await expect(page.locator("#the-doc")).toHaveAttribute("slides", /.*/);
    // Closing it is not closing the document: no unsaved prompt.
    const asked = await popup.evaluate(() => {
      const ev = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(asked).toBe(false);
    await popup.close({ runBeforeUnload: true });
    await expect(page.locator("#the-doc")).not.toHaveAttribute("slides", /.*/);
    await expect(page.locator("header").first()).toBeVisible();
  });
});

test.describe("presenting: the screen, Esc, and the presenter window", () => {
  const deck = async (page: Page): Promise<void> => {
    await page.addInitScript(() => localStorage.setItem("folio.guided", "1"));
    await page.goto("/?doc=demo/examples/deck.md");
    await page.locator("#the-doc h1").first().waitFor();
  };

  test("a screen taller than 16:9 shows one slide, none of the next", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 }); // 16:10
    await deck(page);
    await togglePlay(page);
    const slides = page.locator("#the-doc .folio-slide");
    const first = await slides.nth(0).boundingBox();
    const second = await slides.nth(1).boundingBox();
    expect(Math.round(first?.height ?? 0)).toBe(800);
    // The next slide's top used to show under this one.
    expect(second?.y ?? 0).toBeGreaterThanOrEqual(799);
  });

  test("one Esc ends the show, even with the presenter window open", async ({
    page,
  }) => {
    await deck(page);
    await page.locator("#btn-play").click();
    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      page.locator("#mi-presenter").click(),
    ]);
    await expect(popup.locator("#presenter-bar")).toContainText("Slide 1 of 4");
    const leaveFullscreen = () =>
      page.evaluate(() =>
        document.dispatchEvent(new Event("fullscreenchange")),
      );
    // Opening the presenter window leaves fullscreen: not an Esc.
    await leaveFullscreen();
    await expect(page.locator("#the-doc")).toHaveAttribute("slides", /.*/);
    // Later, leaving fullscreen is the Esc the browser took: the show ends.
    await page.waitForTimeout(2200);
    await leaveFullscreen();
    await expect(page.locator("#the-doc")).not.toHaveAttribute("slides", /.*/);
  });

  test("ending the show closes the presenter window", async ({ page }) => {
    await deck(page);
    await page.locator("#btn-play").click();
    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      page.locator("#mi-presenter").click(),
    ]);
    await expect(popup.locator("#presenter-bar")).toContainText("Slide 1 of 4");
    await Promise.all([
      popup.waitForEvent("close"),
      page.locator("#show-end").click(),
    ]);
  });

  test("desktop: closing the presenter window ends the show", async ({
    page,
    context,
  }) => {
    await deck(page);
    await togglePlay(page);
    // The desktop's presenter window, with Tauri's close-requested
    // event captured as Tauri registers it (listen + transformCallback).
    const pres = await context.newPage();
    await pres.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      const cbs: Record<number, (e: unknown) => void> = {};
      let next = 1;
      w.__closeRequested = null;
      w.__TAURI_INTERNALS__ = {
        metadata: { currentWindow: { label: "presenter" } },
        transformCallback: (cb: (e: unknown) => void) => {
          const id = next++;
          cbs[id] = cb;
          return id;
        },
        invoke: (cmd: string, args: { event?: string; handler?: number }) => {
          if (cmd === "plugin:event|listen") {
            if (args.event === "tauri://close-requested")
              w.__closeRequested = args.handler;
            return Promise.resolve(next++);
          }
          return Promise.resolve(null);
        },
      };
      w.__fire = (id: number) =>
        cbs[id]?.({ event: "tauri://close-requested", id: 1, payload: null });
    });
    await pres.goto("/");
    await expect(pres.locator("#presenter-bar")).toContainText("Slide 1 of 4");
    await expect
      .poll(() =>
        pres.evaluate(
          () =>
            (window as unknown as { __closeRequested: unknown })
              .__closeRequested,
        ),
      )
      .not.toBeNull();
    // The native close button.
    await pres.evaluate(() => {
      const w = window as unknown as {
        __fire: (id: number) => void;
        __closeRequested: number;
      };
      w.__fire(w.__closeRequested);
    });
    await expect(page.locator("#the-doc")).not.toHaveAttribute("slides", /.*/);
  });
});
