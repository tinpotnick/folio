// native-key: Escape
// The full-screen diagram app under a real GTK key (spec:
// docs/specs/diagram-app.md). Two contracts meet here:
//
// - the SURFACE: the bar's door opens a viewport-owning overlay in the
//   shadow root, and a real Escape closes it and leaves the reader on
//   the diagram's figure (the same "way back" the drawing app takes);
// - the PANE: the app's source is a textarea, not the page's
//   contenteditable pre, because a contenteditable inside a shadow root
//   is exactly where the engines disagree (WebKitGTK has no
//   shadowRoot.getSelection()). What the pane promises - an input event
//   commits the text and the model follows - is proven here with a real
//   DOM input event; the typing itself is proven in Chromium's e2e
//   (tests/e2e/diagram-app.spec.ts), where keys can be awaited.
//
// Real GTK LETTERS into a shadow-root textarea are deliberately not
// asserted: on the headless Broadway display the view's keyboard focus
// is a coin flip for printable keys (Return lands, letters vanish in
// the IM context), so a case that leans on it passes on a fast machine
// and fails on a slow one - a flaky case is a bug, not a test.
const host = document.querySelector("#the-doc");
await host.load("# T\n\n::: mermaid {#d}\ngraph TD\n  A --> B\n:::\n\nIntro\n");
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms ?? 6000)) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return fn();
};
const root = () => host.shadowRoot;
await until(() =>
  root().querySelector("figure.folio-diagram .diagram-holder svg"),
);
const fig = root().querySelector("figure.folio-diagram");
// A press on the picture reveals the bar (the one inspector contract);
// the app's door is in that bar.
fig
  .querySelector(".diagram-holder")
  .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
const slot = document.querySelector("#figure-context");
await until(() => slot.querySelector(".diagram-app-open") !== null);
// ONE press on the door: opening again would remount the pane.
slot.querySelector(".diagram-app-open")?.click();
const app = () => root().querySelector(".folio-diagram-app");
const pane = () => app()?.querySelector("textarea.dapp-source") ?? null;
const text = () =>
  host.getDoc().blocks.find((b) => b.kind === "diagram")?.diagram?.text ?? "";
const opened = await until(() => {
  const a = app();
  return !!a && !a.hidden && !!a.querySelector("textarea.dapp-source");
});
// The body is the diagram's own figure (the same DOM the page holds),
// read now: closing the app empties the body.
const hadFigure = !!app()?.querySelector("figure.folio-diagram.dapp-figure");
const paneAtStart = pane();
const before = paneAtStart?.value ?? "";
// The app's pane is the block's text, and an input event there is a
// commit: the model follows and the pane is not rewritten under the
// caret (that would send the caret to the end mid-word).
paneAtStart.value = before + "\n  x";
paneAtStart.dispatchEvent(new Event("input", { bubbles: true }));
const committed = await until(() => text().includes("\n  x"));
const kept = paneAtStart.value === before + "\n  x";
// The real key: Escape, which the app answers itself.
paneAtStart.focus();
window.__folioCheck = () => {
  return [
    "the bar's door opened the app: " + opened,
    "the app's body is the diagram's own figure: " + hadFigure,
    "the pane holds the block's text: " + before.startsWith("graph TD"),
    "an input in the pane reaches the model: " + committed,
    "the pane is not rewritten under the caret: " + kept,
    // Escape: the app closes, and the page's own pane caught up.
    "the app closed on a real Escape: " + (app()?.hidden === true),
    "the page's pane followed the app: " +
      (root()
        .querySelector("figure.folio-diagram pre.diagram-source")
        ?.textContent?.includes("\n  x") ===
        true),
  ].join(" | ");
};
return "set";
