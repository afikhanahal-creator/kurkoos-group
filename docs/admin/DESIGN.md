# The look of the office (`/admin`)

Owner, 2026-12-28: "the desk of a project manager", for all the tabs. Test: `node scripts/admin-design-tests.mjs`.

- **Product.** The desk of a small building company: its site, its leads, its course and its papers.
- **Character.** Exact, quiet, a little dense, like a site office.
- **World.** Drawings, scale rules, files on a table. The ground is a neutral grey, the menu is night blue.
- **Moment.** The overview: what waits for an answer, and one big chart. Nothing else on a screen competes with its content.
- **Signature.** A short scale rule under the title of every screen. Only there.

## Rules
1. **One colour for the main action:** `--adm-act`. Red only for deleting, for what is wrong and for what waits too long.
2. **Depth is a line.** Only what floats has a shadow (`--adm-shadow-lg`). No gradient, no glass, no glow.
3. **Two weights,** 400 and 700. Nothing under 13px. Every text has a contrast of 4.4 at least, in light and in dark.
4. **An icon comes from the library:** `Icon` (`src/pages/library/ui.jsx`) for an action, `DESK` in `scripts/icons/map.mjs` for a screen in the menu. Never an emoji, never a typed arrow.
5. **A number is a number:** a name, a figure, and what it is compared to. No small chart in it, no coloured edge.
6. **Words:** one line of help and not a paragraph, a comma and not a dash, a verb on a button ("פרויקט חדש", not "+ פרויקט"), plural and never "בחרי". An error goes through `plainError`.
7. A chip is a small square (`--radius-pill` is 6px inside `.adm`). Only a switch and a dot are round.
8. The whole width of the screen (owner, 2026-12-27).
9. **On a phone nothing is under 16px** (owner, 2026-12-28: "everything is really small"). A small size is written `max(0.84rem, var(--adm-min, 0px))`, and `--adm-min` is 16px up to 820px. Figures stand two in a row and are never cut at the edge (test A7).

## "דירוגים בגוגל" (2027-01-02)
Three views, kept in the address (`view`): the state, the searches, the pages and the index. The four figures choose the chart (`SearchFigures.jsx`, `searchFigures.css`). A place in Google has one scale of four
shades on the whole screen (1 to 3, 4 to 10, 11 to 20, further): the darker, the closer to the top. Green and red only say that something changed. A long list opens with a few rows.
Its moment is the ruler (`Ruler`): an architect's scale bar from place 1 on the right, and every search stands on it at its place. A change always says what it is compared to ("לעומת 117"). Two cards side by side are never of the same size and the same kind.
