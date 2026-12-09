import { expect, test } from "@playwright/test";

/**
 * A stale module graph heals itself, once (spec:
 * docs/specs/diagrams-mermaid.md, "a shipped build"). A deploy or an app
 * update replaces the hashed chunks WHOLESALE; a page that loaded before
 * it asks for files that no longer exist, which a build reports as
 * `vite:preloadError` (every `await import()` goes through Vite's
 * preload helper). The answer is a fresh module graph - but only one:
 * a reload loop would hide a genuinely broken build behind a flicker.
 */
test("a failed lazy import reloads once, and the work survives it", async ({
  page,
}) => {
  // A later launch: the guide has been seen, so the document is a plain
  // blank page and editing makes it dirty (the guide is a playground -
  // nothing typed in it is unsaved work, so nothing is kept).
  await page.addInitScript(() => localStorage.setItem("folio.guided", "1"));
  await page.goto("/");
  await page.locator("folio-doc h1").first().waitFor();
  await page.locator("#btn-markdown").click();
  await page.locator("#editor").fill("# T\n\nwork in progress\n");
  await page.waitForTimeout(400);

  const navs: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) navs.push(frame.url());
  });
  const reloaded = page.waitForEvent("load");
  await page.evaluate(() => {
    window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
  });
  await reloaded;
  // The draft was flushed before the reload, so the reader's work came
  // back rather than being traded for the fix.
  await expect(page.locator("#editor")).toHaveValue(/work in progress/);
  const at = await page.evaluate(() =>
    sessionStorage.getItem("folio:stale-reload-at"),
  );
  expect(Number(at)).toBeGreaterThan(0);

  // A second failure inside the window is a broken build, not a stale
  // one: no second reload, the figure keeps its own error text.
  const before = navs.length;
  await page.evaluate(() => {
    window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
  });
  await page.waitForTimeout(1500);
  expect(navs.length).toBe(before);
});
