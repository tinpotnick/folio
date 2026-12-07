import { expect, type Page } from "@playwright/test";

/**
 * Select a word in the rendered document, as a double-click would, by
 * setting the shadow root's selection directly (Playwright's own
 * mouse selection does not reach into the shadow root).
 *
 * The write is retried until it lands in nodes that survive a frame:
 * applying an inline format re-renders the paragraph, so a selection
 * made into the pre-render nodes is detached by the time the next
 * toolbar click reads it - `applyInlineFormat` then finds no connected
 * block and refuses, and the test fails one run in three with
 * "Select some text first". Waiting for the re-render before
 * returning is what makes the sequence deterministic.
 */
export async function selectWord(page: Page, word: string): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async (needle) => {
          const root = document.querySelector("folio-doc")?.shadowRoot as
            (ShadowRoot & { getSelection?: () => Selection | null }) | null;
          const paragraphs = Array.from(root?.querySelectorAll("p") ?? []);
          const p = paragraphs.find((el) => el.textContent?.includes(needle));
          if (!root || !p) return false;
          const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const idx = node.textContent?.indexOf(needle) ?? -1;
            if (idx < 0) continue;
            const sel = root.getSelection?.();
            sel?.setBaseAndExtent(node, idx, node, idx + needle.length);
            // Two frames: the re-render a format click schedules lands here.
            await new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            );
            const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
            return (
              range !== null &&
              range.startContainer.isConnected &&
              range.toString() === needle
            );
          }
          return false;
        }, word),
      { timeout: 5_000 },
    )
    .toBe(true);
}
