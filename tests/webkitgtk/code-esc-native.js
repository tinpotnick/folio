// native-key: Escape
// The code header morphs into the sub-bar's slot (phase 3 of
// docs/design/sub-bar-figure-context.md) under REAL GTK keys: a
// press inside a code figure reveals the header in the panel, and
// with the caret inside the figure a real Escape dismisses it. The
// component asks barOf for the bar, because it lives in the slot,
// outside the figure (spec: docs/specs/figure-inspectors.md).
const host = document.querySelector("#the-doc");
await host.load("# T\n\n```js\nconst x = 1\n```\n\nIntro\n");
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms ?? 3000)) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return fn();
};
await until(() =>
  host.shadowRoot.querySelector("figure.folio-codeblock pre.folio-code code"),
);
const root = host.shadowRoot;
const fig = root.querySelector("figure.folio-codeblock");
const code = fig.querySelector("pre.folio-code code");

// A press inside the figure reveals the header: it morphs into the slot.
const r = code.getBoundingClientRect();
for (const type of ["mousedown", "mouseup", "click"]) {
  code.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      clientX: r.left + 8,
      clientY: r.top + 4,
    }),
  );
}
const slot = document.querySelector("#figure-context");
await until(() => slot.querySelector(".folio-inspector"));
window.__slottedAtReveal =
  slot.querySelector(".folio-inspector").closest("#figure-context") === slot;

// The caret sits inside the figure (the Esc path reads it) - the
// first text node (the body may hold syntax-token spans) and
// setBaseAndExtent because addRange drops shadow nodes on WebKitGTK.
const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
const txt = walker.nextNode();
document.getSelection().setBaseAndExtent(txt, 0, txt, 0);
root.querySelector("article").focus();

window.__folioCheck = () => {
  const home = root.querySelector("figure.folio-codeblock .folio-inspector");
  const blocks = host.getDoc().blocks;
  return [
    "the header morphed into the slot: " + window.__slottedAtReveal,
    "the real Escape dismissed it - bar home: " + (home !== null),
    "the home bar is hidden: " + (home ? home.hidden : "no bar"),
    "the slot emptied: " + (slot.querySelector(".folio-inspector") === null),
    "the code block survived: " +
      (blocks.some((b) => b.kind === "code" && b.text === "const x = 1")
        ? "true"
        : "false"),
  ].join(" | ");
};
return "set";
