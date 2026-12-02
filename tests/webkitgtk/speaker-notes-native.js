// native-key: k e y
// A speaker note added from the Insert menu in the desktop engine: the
// caret is mid-slide (WebKitGTK has no shadowRoot.getSelection, so only
// the tracked last-clicked block says which slide it is in), the note
// lands at the slide's TAIL - a blockquote mid-slide would be a
// pull-quote and never show in the presenter view - and REAL keys type
// into the empty blockquote it just put the caret in.
const host = document.querySelector("#the-doc");
await host.load(
  "# Deck\n\nFront matter.\n\n## Alpha\n\n- one\n- two\n\n## Beta\n\nText.\n",
);
await new Promise((r) => setTimeout(r, 300));
const root = host.shadowRoot;
const tick = () => new Promise((r) => setTimeout(r, 150));
const press = (el) => {
  el.dispatchEvent(
    new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
  );
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
};

// A caret mid-slide: the first bullet of Alpha.
const li = root.querySelector("article li");
const r = li.getBoundingClientRect();
const at = {
  bubbles: true,
  cancelable: true,
  clientX: r.left + 4,
  clientY: r.top + r.height / 2,
  button: 0,
};
li.dispatchEvent(new MouseEvent("mousedown", at));
li.dispatchEvent(new MouseEvent("mouseup", at));
await tick();

press(document.querySelector("#btn-insert-menu"));
await tick();
const menu = document.querySelector("#insert-menu");
const item = document.querySelector(
  '#insert-menu [data-insert="Insert speaker notes"]',
);
const found = !menu.hidden && item !== null;
press(item);
await tick();

window.__folioCheck = () => {
  const md = host.getMarkdown();
  const sel = document.getSelection();
  const rg = sel?.getComposedRanges({ shadowRoots: [root] })[0];
  const n = rg?.startContainer ?? null;
  const el = n ? (n.nodeType === 1 ? n : n.parentElement) : null;
  return (
    "| the menu offers Speaker notes: " +
    found +
    "\n| the note is on Alpha's tail, typed into: " +
    md.includes("- two\n\n> key\n\n## Beta") +
    "\n| the caret is in the new note: " +
    (!!el && el.closest("blockquote") !== null) +
    "\n| no note was added to Beta: " +
    !md.includes("## Beta\n\nText.\n\n>") +
    "\n| the front matter is untouched: " +
    md.includes("# Deck\n\nFront matter.\n\n## Alpha")
  );
};
