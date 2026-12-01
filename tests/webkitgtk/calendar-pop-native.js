// The in-cell calendar's placement (spec: date-column-controls):
// opening it on a date cell keeps the pop inside the viewport
// without scrolling the page out from under the user - the day
// button takes focus with preventScroll and place() fits the pop
// itself. Both engines' focus-reveal scroll otherwise lands
// mid-scroll, where the clamp measures the wrong cell position.
const host = document.querySelector("#the-doc");
await host.load(
  "# T\n\n" +
    "::: table {#t}\n" +
    "columns:\n" +
    "  - {name: due, type: date}\n" +
    "  - {name: b, type: number}\n" +
    "data:\n" +
    "  - [2026-01-02, 1]\n" +
    "  - [2026-02-03, 2]\n" +
    "  - [2026-03-04, 3]\n" +
    "  - [2026-04-05, 4]\n" +
    ":::\n\n" +
    "Text after.\n",
);
await new Promise((r) => setTimeout(r, 400));
const root = host.shadowRoot;
const td = root.querySelector('td[data-row-index="3"][data-col-index="0"]');
const btn = td.querySelector(".folio-date-btn");
const scrollBefore = window.scrollY;
// Scroll the last row toward the bottom of the window, the hard case
// for the clamp: no room below, room above.
td.scrollIntoView({ block: "end" });
await new Promise((r) => setTimeout(r, 200));
const scrollAtOpen = window.scrollY;
btn.dispatchEvent(
  new MouseEvent("click", {
    bubbles: true,
    cancelable: true,
    clientX: 10,
    clientY: 10,
    button: 0,
  }),
);
await new Promise((r) => setTimeout(r, 400));
const pop = root.querySelector(".folio-cal-pop");
const r = pop.getBoundingClientRect();
const inView = r.top >= 7 && r.bottom <= window.innerHeight - 7;
const noScroll = window.scrollY === scrollAtOpen;
// Shadow boundary: from the page, activeElement is the host - ask
// the shadow root, which knows the focused day button.
const ae = root.activeElement;
const focused = !!ae && pop.contains(ae);
return (
  "| pop opened: " +
  (pop instanceof Element) +
  "\n| pop inside viewport: " +
  inView +
  "\n| opening the pop scrolled nothing: " +
  noScroll +
  "\n| day button focused: " +
  focused
);
