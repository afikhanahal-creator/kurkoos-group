# Astryx in the academy

Owner, 2026-12-28: "start with Astryx and improve all the pages, so that it does not look like a system that AI built".
Astryx is a design system of Meta (`@astryxdesign/core`, Beta, pinned). It needs React 19.

## What it does here
| Where | What comes from Astryx |
|---|---|
| Management (`AcademyTab.jsx`, `AcademyParts.jsx`, `AcademyBank.jsx`) | tables, tabs, filters, search, lists to choose from, switches, checkboxes, progress bars, buttons, empty states |
| Editors (`AcademyEdit.jsx`): a chapter, a question, the meetings | text fields that grow with the text, choosers, switches, buttons, empty states. A chapter opens one part at a time and marks what was changed; a question stands beside the live question of the student; a right answer is marked, never typed as a number (S75) |
| Knowledge center (`LibraryTab.jsx`) | the search, the filters (one chooser for each), the order, the view and the buttons above the shelves, and in the recordings (`LibraryVoices.jsx`) the switch of each chapter and the bar of what was recorded. On a phone the order and the choosing of several stand inside the filter, so a document is seen without scrolling. The shelves themselves are ours |
| Students' app (`Controls.jsx`) | switches and choosers, in the settings and in the display window |

The chapters, the films, the drawings and the openings stay ours: they are what makes the course look like Kurkoos, and no library has them.

## Rules
1. The theme is `src/components/astryx/kurkoosTheme.ts`. After a change: `npx astryx theme build src/components/astryx/kurkoosTheme.ts`. A colour or a size changes there and not on a page.
2. A new component is exported from `Office.jsx` (management) or used in `Student.jsx` (the app), and nowhere else is `@astryxdesign/core` imported. The styles follow by themselves.
3. Its own `<Theme>`, `reset.css` and `astryx.css` are never used: they write on the whole page, and the names of their colours are also names of the site. `scripts/astryx-css.mjs` cuts the sheet to what a kit uses and keeps it inside `[data-astryx-theme]` (S72).
4. A student never downloads it with the first screen: it is about 200 KB packed. Until it arrives, or with no connection, the phone's own control is there and does the same.
5. A list of records is a table. On a phone the table keeps the columns that a person acts on, and the rest goes into the row.
