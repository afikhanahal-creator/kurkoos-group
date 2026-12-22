# שדרוג מנוע הסושיאל של קבוצת קורקוס

## מה היה קיים לפני השדרוג

- מנוע תוכן מונוליתי ב־`public/engine/index.html`: לוח, תזמון, גלריה, עורך פוסטים ווידאו, נתונים ב־Supabase (`engine_docs`, `engine-media`), Claude דרך `server/claude.js`, תמונות OpenAI דרך `server/engine-image.js`, Metricool דרך `server/metricool.js` כטיוטה בלבד.
- סטודיו קריאייטיב ב־`public/engine/studio/`: 12 כיווני עיצוב ב־4 משפחות, 19 וריאציות קומפוזיציה, 3 קונספטים ממשפחות שונות, עורך שכבות מלא, QA עיצובי עם ציון וסף 8.5, ייצוא PNG, JPEG, SVG ו־JSON, ספריות רפרנסים ותמונות.
- פורמטים: feed, square, story, facebook, carousel. לא היה LinkedIn.

## הפערים שנסגרו בשדרוג הזה

טאב חדש בסטודיו, אסטרטגיה וכתיבה, ב־`public/engine/studio/strategy.js` ו־`strategy-ui.js`:

1. שמונה קטגוריות תוכן עם נתח חודשי, קהל, מטרה, סוגי תמונה וכיווני עיצוב: שיווק פרויקט, מאחורי הקלעים, סמכות מקצועית, תוכן מלמד, אנשים וחברה, סיפור הצלחה, תובנות שוק, קריאייטיב ומעורבות.
2. לוח תוכן חודשי מאוזן: בלי אותה קטגוריה פעמיים ברצף, סיבוב פורמטים, הורדת נתח לקטגוריות ששומשו יותר מדי לאחרונה, ייצוא CSV ו־JSON.
3. ארבע זוויות כתיבה לכל רעיון: מקצועית, סיפורית, שיווקית, יצירתית. דרך Claude בשרת האתר כשמחובר, אחרת מנוע מקומי. בשני המקרים רק מהעובדות שהמשתמש כתב בבריף.
4. רשימת ביטויים גנריים חסומים ונתונים שלא אושרו, כולל 80 פרויקטים, 1,500 משפחות ו־10 שנות אחריות.
5. התאמת פלטפורמה לאינסטגרם, פייסבוק ולינקדאין: אורך, האשטגים, קריאה לפעולה וכללי טון.
6. קרוסלה מנקודות אמיתיות: שער, שקף לכל נקודה, סגירה, ושליחה לעיצוב בפורמט carousel.
7. בחירת תמונה חכמה: התאמת סוג לקטגוריה, אותו פרויקט, הורדת דירוג לתמונה ששימשה לאחרונה ולכפילויות, הדמיה מסומנת ומדורגת נמוך מתמונה אמיתית, בלי המלצה על החומש במודעות.
8. ספריית 18 סוגי תבניות מהבריף, כל סוג ממופה לכיווני העיצוב האמיתיים שכבר מרנדרים בסטודיו.
9. QA טקסט עם ציון מבוסס בדיקות מוגדרות: גנריות, נתונים לא מאושרים, פרט אמיתי, כותרת, חזרתיות מול פוסטים קודמים, מקפים, אימוגי, אורך לפלטפורמה, קריאה לפעולה.
10. למידה מביצועים רק ממדדים אמיתיים בפוסטים. בלי מספיק נתונים המערכת אומרת זאת ולא ממציאה.
11. ממשק הסטודיו עבר לאלמוני בלבד בכותרות ובגוף.

## מותג

Navy #07293a, Teal #105572, Mist #8fb6c8, Paper #f7f8fa, Red #a90b0c כהדגשה אחת. אלמוני בלבד. תמונה אמיתית לפני הדמיה, הדמיה מסומנת. בלי מקפים כפיסוק. לא ראיתה באנגלית.

## Canva ו־Figma

אין חיבור פעיל של Canva או Figma מתוך האתר, והממשק אומר זאת במפורש. העיצוב נעשה בסטודיו עם ייצוא PNG, JPEG, SVG ו־JSON. חיבור אמיתי ידרוש הרשאת API של חשבונות Canva ו־Figma והגדרת מפתחות ב־Vercel, או שימוש ב־Connectors של Muse מחוץ לאתר.

## מה עדיין פתוח

- פרסום ותזמון נשארים דרך Metricool כטיוטה לאישור, כמו קודם.
- מדדי ביצועים צריכים להיכנס לפוסטים, ידנית או ממשיכת Metricool, כדי שהלמידה תעבוד על נתונים אמיתיים.
- QA העיצובי הקיים בודק את העמוד הראשון בקרוסלה. הרחבה לכל השקפים היא שלב הבא.
- פורמט LinkedIn נוסף כשכבת התאמת טקסט ופורמט מומלץ. רינדור ייעודי 1200x627 עדיין לא נוסף למנוע העיצוב.

## מבחן תוצאה

חמישה נושאים נבנו כדוגמאות עיצוב עם תמונות אמיתיות מהאתר: פרויקט הנרייטה סאלד, בית פרטי בשרון, תהליך בנייה, רכישת מגרש כקרוסלה, מאחורי הקלעים. מול הפוסטים הישנים: כותרת אחת חדה, פרט אמיתי אחד, קטגוריה ברורה, טון מתחלף בין נייבי לנייר, בלי משפטי חלום ובלי תבנית אחת שחוזרת.

## Bulk improve all posts
New studio tab "שיפור כל הפוסטים" (`?mode=bulk`): scans every post, QA scores from defined
checks (generic phrases, unverified figures, headline length, duplicate opening/headline,
caption substance, real vs AI image, photo reuse, layout fatigue, hyphens), filters by
status (draft/review/approved/scheduled/published), weakest first. Improve runs with
progress and cancel, Claude rewrite through the site route with facts-only prompt and local
deterministic fallback, swaps reused/missing/AI images for least-used real library photos
(renders labelled, Humash excluded), redesigns via the studio direction engine rotating
composition family, tone (paper/navy) and typography so bulk output is not one template.
Before/after review per post with design preview; approve saves a NEW draft linked via
`improvedFrom`, originals untouched, nothing published or scheduled.
Run the 28 needs-review first (filter review, limit 28), then drafts in batches.
