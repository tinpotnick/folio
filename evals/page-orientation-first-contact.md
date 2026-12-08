---
name: page-orientation-first-contact
feature: landscape orientation visible in the document view (docs/specs/document-settings.md)
steps:
  - Open a report example in the document view and notice how wide the page is.
  - Open Document settings and switch Orientation from Portrait to Landscape, then Apply.
  - Look at the page again in the document view; then print it (Ctrl+P) or Export as PDF.
expected:
  - The page turns on screen straight after Apply - the sheet is visibly wider, the same text measure on a landscape page - with no reload and no second step.
  - The source gains `page.orientation: "landscape"` in the style header and the document's text is untouched.
  - Print and Export as PDF use the exact paper (A4 landscape, running header and "Page n of N" as before).
  - The control is found from visible affordances (Document settings' Orientation dropdown beside Paper size; the help topic "Printing and PDF" says the page turns on screen too).
---

# First-contact eval: page orientation

A new user wants a landscape page and expects the document view to
show the page they will print, not only the printout.
