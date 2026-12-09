import { expect, test } from "@playwright/test";

/**
 * The dev server must never let a webview STORE what it serves
 * (docs/specs/diagrams-mermaid.md, vite.config.ts's freshDevModules).
 *
 * Why it matters, in one sentence: Vite transforms `src/*` against the
 * CURRENT dep optimizer hash, and a re-optimization DELETES the chunk
 * files the old entry named - so a webview holding an `immutable`
 * copy of `/node_modules/.vite/deps/mermaid.js` keeps importing
 * mermaid's per-type chunks that no longer exist and every state, pie,
 * ER or gantt diagram says "Diagram error: Importing a module script
 * failed" while the flowchart (already in memory) still draws. That was
 * a real report, twice: the first fix set the header BEFORE the
 * response, where Vite's own static middleware overwrote it, so it
 * changed nothing at all.
 */
test("the dev server tells the webview to store nothing", async ({
  page,
  request,
}) => {
  await page.goto("/");
  for (const url of [
    "/",
    "/src/main.ts",
    "/node_modules/.vite/deps/mermaid.js",
    "/@vite/client",
  ]) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(200);
    expect(res.headers()["cache-control"], url).toBe("no-store");
  }
});
