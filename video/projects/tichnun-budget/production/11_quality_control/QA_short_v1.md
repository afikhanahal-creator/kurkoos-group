# QA: הגרסה הקצרה v1 (‏38.55 ש')

הקריינות: ElevenLabs המקורית, בלי שינוי מילה. ירדו שתי פסקאות שלמות: "הרבה אנשים מחכים..." ו-"בקבוצת קורקוס אנחנו מחברים...". האצה פי 1.04.
אנימציה: H3 Max, ‏15 ש', ‏768x1344 (`media/ai/canva_h3max_short.mp4`, ב-Canva: VAHdIbx1mfI). השוטים הואטו פי 1.1–1.25 עם אינטרפולציה.

| # | זמן | שוט | מקור | סטטוס | הערה |
|---|---|---|---|---|---|
| 1 | 0–3.4 | הזוג על המגרש | AI | PASS | הם פותחים את התוכנית (P02); המודל חילק אותה לשני דפים |
| 2 | 3.4–7.6 | שלד אמיתי | צילום | PASS | 4.2 השניות הראשונות, לפני שהמכולה עם הטלפון נכנסת לפריים |
| 3 | 7.6–12.7 | דגם הווילה | AI | PASS | מרתף, מפלסים, זכוכית ובריכה גלויים; שבב לכל מילה. בתנועה המצלמה כמעט לא זזה, ופוש איטי הוסף בעריכה |
| 4 | 12.7–14.6 | פאן על השלד | צילום | PASS | |
| 5 | 14.6–18.1 | האדריכלית מקיפה את המרתף | AI | PASS | המבט לפני העיפרון (P02) |
| 6 | 18.1–21.5 | המהנדס עם הזוג | AI | PASS חלקי | בקצה הימני היה עותק של הבעל; החיתוך מוציא אותו |
| 7 | 21.5–24.2 | אדריכלית, מהנדס, יועץ | AI | PASS חלקי | המודל הוסיף בשורה הקדמית עותקים של האדריכלית והיועץ. החיתוך העליון ושיפוע כחול בתחתית מסתירים אותם; קצה ראש קירח נראה רגע בפינה |
| 8 | 24.2–27.1 | תוכניות על השולחן: העיפרון סוגר עיגול, גלילי תוכניות והדגם (v2, במקום קשירת הברזל) | AI | PASS | חיתוך תקריב מסוף שוט האדריכלית |
| 9 | 27.1–29.0 | חפירה וקידוח | תמונה | PASS | פוש איטי |
| 10 | 29.0–33.4 | פנים השלד עם פתח החלון + כרטיס המדריך | צילום + גרפיקה | PASS | |
| 11 | 33.4–38.55 | לוגו וחתימה | גרפיקה | PASS | |

5.3: P01 N/A (אין עיוות), P02 PASS, P03 PASS, P04 PASS, P05 NOT VERIFIED (בגדים כמעט לא זזים), P06 PASS, P07 PASS, P08 PASS, P09 PASS,
P10 PASS (מאופק), P11 PASS חלקי (עותקים בשוטים 6–7, מוסתרים), P12 PASS. רציפות: הדמויות זהות בין השוטים. כנות לגבי הכלי: התזמון לפי עריכה, לא לפי המודל.

סאונד: מוזיקה שקטה עם הנמכה מתחת לקול, בלי צלילי מעבר. -13.9 LUFS, שיא -1.5 dBFS, `vo_noise.py check`: none.
טקסטים: כולם מהקריינות, חוץ משם המדריך וכתובת האתר בכרטיס ההנעה לפעולה (מהאתר עצמו).

## v3 (2026-12-08): Shlomi Kurkoos as the lead character
- New H3 Max clip (Canva VAHdI13K0mM, media/ai/canva_h3max_founder.mp4), presenter = the approved animated character of Shlomi (media/ref/shlomi_pixar_ref.jpg, cropped from the owner's post, no text).
- Replaced: "check" (Shlomi with the couple over the budget), "team" (architect, Shlomi, consultant), the plans insert (Shlomi squares the drawings and closes the binder), the last shot (Shlomi and the couple at the finished villa, under the guide card and the close).
- Titles of the check and plans shots moved down (y 900/940) to keep his face clear; guide card moved to y 1050.
- Identity: same face, hair, glasses, blazer in all four shots; one of him per frame. PASS.
- Audio unchanged from v2: vo_noise check "none", -13.9 LUFS.

## v4 (2026-12-08): Shlomi taller and fuller
- Owner: Shlomi is about 1.90 m and fuller than the others. New H3 Max clip (Canva VAHdI434aHw, media/ai/canva_h3max_founder_tall.mp4) with his height and build in the spec; replaces the v3 shots.
- Check shot: the model added a second man behind the husband; cropped to Shlomi over the plans (zoom 1.45, left side). Villa shot: the first interpolated frame was a blend with the previous shot, replaced by the next frame.
- Height: a head above the architect and the consultant, half a head and more above the husband, broader than all. PASS.
- Audio unchanged: vo_noise check "none".

## v5 (2026-12-08): one text layer
- Owner: the subtitles appeared twice (title cards at the top and the captions at the bottom) and did not feel in sync.
- Removed every title card; the word-by-word captions are the only subtitle layer (74px). The labels on the model, the three roles, the guide card and the close stay: each appears on its own word.
- Sync measured against a transcription of the final voice track: 78 words, median offset 0.01 s.
- Audio unchanged: vo_noise check "none".
