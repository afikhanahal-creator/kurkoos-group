# Icons of the academy

One family for the whole academy and the knowledge center: **Phosphor 2.1.1** (collection `ph` on https://icones.js.org/), MIT licence, commercial use allowed, the notice is kept at the top of `src/lib/icons/icons.js`.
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
| `home` | `ph:house-line-duotone` | הבית של הקורס | ניווט | 22 עד 38 |
| `chapters` | `ph:stack-duotone` | הפרקים, קומה על קומה | ניווט | 22 עד 38 |
| `deal` | `ph:briefcase-duotone` | תיק העסקה | ניווט, היום | 22 עד 38 |
| `tools` | `ph:toolbox-duotone` | ארגז הכלים | ניווט | 22 עד 38 |
| `library` | `ph:books-duotone` | ספריית המסמכים | ניווט | 22 עד 38 |
| `words` | `ph:book-bookmark-duotone` | מילון המונחים | ניווט, חיפוש | 22 עד 38 |
| `me` | `ph:user-circle-duotone` | הדרך שלי | ניווט | 22 עד 38 |
| `settings` | `ph:sliders-horizontal-duotone` | הגדרות | הדרך שלי | 22 עד 38 |
| `sim` | `ph:strategy-duotone` | סימולטור: החלטות ותוצאות | כלים, היום | 22 עד 38 |
| `know` | `ph:graph-duotone` | מפת הידע: מושגים שקשורים זה לזה | הדרך שלי | 22 עד 38 |
| `note` | `ph:note-pencil-duotone` | הערה אישית | שיעור, מחברת | 22 עד 38 |
| `review` | `ph:cards-duotone` | אימון יומי בכרטיסים | היום | 22 עד 38 |
| `won` | `ph:medal-duotone` | הישגים | הדרך שלי | 22 עד 38 |
| `skill` | `ph:certificate-duotone` | מה כבר יודעים לעשות | הדרך שלי | 22 עד 38 |
| `learn` | `ph:book-open-text-duotone` | חלק 1: לומדים | פרק | 22 עד 38 |
| `field` | `ph:map-pin-area-duotone` | חלק 2: בשטח | פרק, היום | 22 עד 38 |
| `practice` | `ph:pencil-ruler-duotone` | חלק 3: מתרגלים | פרק | 22 עד 38 |
| `test` | `ph:clipboard-text-duotone` | חלק 4: מסכמים ובודקים | פרק | 22 עד 38 |
| `c0` | `ph:tree-structure-duotone` | יסודות: מי עושה מה | פרק | 22 עד 38 |
| `c1` | `ph:polygon-duotone` | איתור קרקע: גבולות המגרש | פרק | 22 עד 38 |
| `c2` | `ph:chart-line-up-duotone` | היתכנות ודוח אפס | פרק | 22 עד 38 |
| `c3` | `ph:handshake-duotone` | משא ומתן וסגירה | פרק | 22 עד 38 |
| `c4` | `ph:scales-duotone` | ליווי משפטי | פרק | 22 עד 38 |
| `c5` | `ph:bank-duotone` | מימון בנקאי | פרק | 22 עד 38 |
| `c6` | `ph:stamp-duotone` | היתרים ורישוי | פרק | 22 עד 38 |
| `c7` | `ph:hand-coins-duotone` | תזרים ותקציב | פרק | 22 עד 38 |
| `c8` | `ph:crane-tower-duotone` | פיקוח ובנייה | פרק | 22 עד 38 |
| `c9` | `ph:megaphone-duotone` | שיווק ומכירות | פרק | 22 עד 38 |
| `c10` | `ph:key-duotone` | מסירה | פרק | 22 עד 38 |
| `c11` | `ph:buildings-duotone` | האתגר המסכם: עסקה שלמה | פרק | 22 עד 38 |
| `contract` | `ph:signature-duotone` | חוזה והסכם | כלי | 22 עד 38 |
| `ask` | `ph:chats-circle-duotone` | רשימת שאלות | כלי | 22 עד 38 |
| `compare` | `ph:columns-duotone` | משווים זה מול זה | כלי | 22 עד 38 |
| `people` | `ph:users-three-duotone` | אנשים וקשרים | כלי | 22 עד 38 |
| `sums` | `ph:calculator-duotone` | חישוב | כלי | 22 עד 38 |
| `diary` | `ph:notebook-duotone` | יומן ומעקב | כלי, מחברת | 22 עד 38 |
| `risk` | `ph:traffic-cone-duotone` | סיכון ואזהרה | כלי | 22 עד 38 |
| `money` | `ph:coins-duotone` | כסף ומימון | כלי | 22 עד 38 |
| `checks` | `ph:list-checks-duotone` | רשימת בדיקה | כלי | 22 עד 38, הפוך לעברית |
| `plan` | `ph:blueprint-duotone` | תוכנית בנייה | כלי | 22 עד 38 |
| `place` | `ph:map-trifold-duotone` | שכונה ומקום | כלי | 22 עד 38 |
| `site` | `ph:hard-hat-duotone` | באתר הבנייה | כלי | 22 עד 38 |
| `price` | `ph:tag-duotone` | מחיר והצעה | כלי | 22 עד 38 |
| `door` | `ph:door-open-duotone` | מסירה לדיירים | כלי | 22 עד 38 |
| `way` | `ph:signpost-duotone` | איפה עומדים ולאן ממשיכים | כלי, חיפוש | 22 עד 38 |

## Actions

| Name | Source | What it says | Where | Size, px |
|---|---|---|---|---|
| `exit` | `ph:sign-out-bold` | יציאה מהחשבון | הדרך שלי | 14 עד 24, הפוך לעברית |
| `close` | `ph:x-bold` | סגירה | חלונות | 14 עד 24 |
| `next` | `ph:caret-left-bold` | קדימה (בעברית, שמאלה) | שורות וכפתורים | 14 עד 24 |
| `prev` | `ph:caret-right-bold` | אחורה (בעברית, ימינה) | חזרה | 14 עד 24 |
| `full` | `ph:corners-out-bold` | מסך מלא | מסמך, מצגת | 14 עד 24 |
| `unfull` | `ph:corners-in-bold` | יציאה ממסך מלא | מסמך, מצגת | 14 עד 24 |
| `boxup` | `ph:export-bold` | כפתור השיתוף של אייפון | הוספה למסך הבית | 14 עד 24 |
| `down` | `ph:download-simple-bold` | הורדה למכשיר | מסמכים | 14 עד 24 |
| `up` | `ph:upload-simple-bold` | העלאת קובץ | מרכז הידע | 14 עד 24 |
| `raise` | `ph:arrow-up-bold` | הזזה למעלה ברשימה | ניהול | 14 עד 24 |
| `share` | `ph:share-network-bold` | שיתוף | מרכז הידע | 14 עד 24 |
| `trash` | `ph:trash-bold` | מחיקה | מרכז הידע | 14 עד 24 |
| `zin` | `ph:magnifying-glass-plus-bold` | הגדלה | מסמך | 14 עד 24 |
| `zout` | `ph:magnifying-glass-minus-bold` | הקטנה | מסמך | 14 עד 24 |
| `list` | `ph:list-bullets-bold` | תצוגת רשימה, תוכן השיעור | שיעור, טבלה | 14 עד 24, הפוך לעברית |
| `check` | `ph:check-bold` | הושלם, נכון | בכל מקום | 14 עד 24 |
| `play` | `ph:play-fill` | התחלה והמשך | כפתורים, סרטון | 14 עד 24, הפוך לעברית |
| `pause` | `ph:pause-fill` | עצירה | סרטון | 14 עד 24 |
| `reset` | `ph:arrow-counter-clockwise-bold` | מהתחלה | סרטון, הגדרות | 14 עד 24 |
| `screen` | `ph:presentation-bold` | הצגה על מסך | מצגת, טבלה | 14 עד 24 |
| `lock` | `ph:lock-simple-bold` | פרק סגור | פרקים | 14 עד 24 |
| `mark` | `ph:bookmark-simple-bold` | שמירה | שיעור, מילון | 14 עד 24 |
| `marked` | `ph:bookmark-simple-fill` | נשמר | שיעור, מילון | 14 עד 24 |
| `files` | `ph:files-bold` | מסמכים | מרכז הידע | 14 עד 24 |
| `find` | `ph:magnifying-glass-bold` | חיפוש | ניווט ושדות חיפוש | 14 עד 24 |
| `caret` | `ph:caret-down-bold` | פתיחת רשימה | זימונים לקורס | 14 עד 24 |
| `clock` | `ph:clock-bold` | בחירת שעה | זימונים לקורס | 14 עד 24 |
| `day` | `ph:calendar-blank-bold` | בחירת יום | זימונים לקורס | 14 עד 24 |
| `print` | `ph:printer-bold` | הדפסה | תיק העסקה, כלים | 14 עד 24 |
| `go` | `ph:check-circle-bold` | החלטה: ממשיכים | תיק העסקה | 14 עד 24 |
| `wait` | `ph:hourglass-medium-bold` | החלטה: ממשיכים רק אם | תיק העסקה | 14 עד 24 |
| `stop` | `ph:hand-palm-bold` | החלטה: עוצרים | תיק העסקה | 14 עד 24 |
| `box` | `ph:archive-bold` | ארכיון | מרכז הידע | 14 עד 24 |
| `plus` | `ph:plus-bold` | הוספה | ניהול | 14 עד 24 |
| `gear` | `ph:sliders-horizontal-bold` | סינון והגדרות | ניהול | 14 עד 24 |
| `shuffle` | `ph:shuffle-bold` | נוסח אחר | ניהול | 14 עד 24 |
| `pen` | `ph:pencil-simple-bold` | עריכה | ניהול | 14 עד 24 |
| `more` | `ph:dots-three-bold` | עוד פעולות | ניהול | 14 עד 24 |
| `copy` | `ph:copy-bold` | העתקה | ניהול | 14 עד 24 |
| `out` | `ph:arrow-square-out-bold` | נפתח בחלון חדש | ניהול | 14 עד 24 |
| `file` | `ph:file-text-bold` | מסמך | ניהול | 14 עד 24 |
| `star` | `ph:star-bold` | ביקורת | ניהול | 14 עד 24 |
| `book` | `ph:book-open-bold` | מדריך | ניהול | 14 עד 24 |
