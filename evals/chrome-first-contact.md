---
name: chrome-first-contact
feature: the restructured chrome (docs/specs/toolbar.md)
steps:
  - Start the demo host and open the Field operations example. Without
    reading any docs, find out what document you are looking at and
    whether it has unsaved changes.
  - Make an edit, then look at the same places again. Undo it.
  - Find the word count of the document; switch to the Markdown
    source view and find where the caret is.
  - Without opening any dialog or the command palette, change the
    document's theme. Then set it back to the way it was.
expected:
  - The header names the document by its title, with a save pill:
    "Saved" quiet and grey, "Edited" ochre. Editing flips it within
    a keystroke; undo returns it to Saved.
  - The format controls (Paragraph, B I S U, + Insert) are in the
    toolbar docked above the paper, and stay in view while the page
    scrolls - the header holds New, Open/Save, undo/redo and the
    view buttons only.
  - The status bar at the foot shows the word count on the right
    (writing changes it), and in the source view the caret's
    "Ln N, Col N"; "Ctrl+K commands" is named on the left.
  - The Theme menu at the right of the paper toolbar names the
    current theme; picking another changes the look immediately and
    the source's `theme:` line matches; picking Folio removes the
    line. The label follows undo too.
