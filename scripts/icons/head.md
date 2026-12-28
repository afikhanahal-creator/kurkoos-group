# Icons of the academy

One family for the whole academy and the knowledge center: **Phosphor {V}** (collection `ph` on https://icones.js.org/), MIT licence, commercial use allowed, the notice is kept at the top of `src/lib/icons/icons.js`.
Compared on 2026-12-28 with Carbon (no crane) and Material Symbols Light Sharp (too thin at 20 px). Phosphor has the crane, the blueprint, the hard hat, the plot and the ruler in one hand.

- **Two weights, two jobs.** A *mark* says what a thing is (duotone: a line and a pale layer). An *action* says what a button does (bold, one colour).
- **Colour means something.** The line takes the colour of the text. The pale layer is mist; red only where the student is now; white on a filled tile.
- **Sizes:** 14, 16, 18, 20, 22, 24, 28, 30 and 38. **Hebrew:** forward points left; pictures with a direction are turned (`flip`).
- **Names, not pictures.** Every icon next to words is hidden from screen readers; a button with an icon alone has an `aria-label`.
- **To change or add:** one line in `scripts/icons/map.mjs`, then `npm i --prefix /tmp/ph @iconify-json/ph && node scripts/icons/build.mjs /tmp/ph`. This file is made by the same command. Tests S40 and S49.
- **Left out on purpose:** pictures with a dollar sign, a house for anything that is not "home", trophies and rockets. The scale models (`film/iso.jsx`) are illustrations and not icons.

**מתי אייקון ומתי דגם.** בתפריט ובכפתור: אייקון קו, ובמקום שבו נמצאים הוא מלא. בשורה של תוכן (פרק, חלק, כלי, שורה בתיק העסקה, יעד): דגם קטן, `Tile.jsx`, על הנייר של החומר שלו. הושלם: וי ירוק בפינה, והדגם נשאר. נמצאים כאן: מסגרת אדומה.

## Marks

| Name | Source | What it says | Where | Size, px |
|---|---|---|---|---|
{MARKS}

## Actions

| Name | Source | What it says | Where | Size, px |
|---|---|---|---|---|
{ACTIONS}
