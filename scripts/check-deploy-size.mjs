/* ============================================================
   תקציב גודל ל-deployment, רץ בסוף כל build.

   למה זה קיים: Vercel מחייבת אחסון ב-GB-months, כלומר גודל כפול
   מספר הימים שהוא יושב שם. כל גרסה שעולה לאוויר נשמרת ונספרת
   מחדש בכל יום. עם כשש גרסאות שמורות, כל מגה בתוצר ה-build שווה
   בערך 180 מגה-חודש בחשבון החודשי.

   החשבון מול המכסה החינמית (10 GB-months):
     19MB  × 6 גרסאות × 30 יום ≈ 3.4 GB-months   ✓ המצב היום
     30MB  × 6 גרסאות × 30 יום ≈ 5.4 GB-months   ✓ התקרה כאן
     76MB  × 6 גרסאות × 30 יום ≈ 13.7 GB-months  ✗ המצב שגרם לחריגה

   פעם אחת כבר נכנסו לכאן 23MB של WASM ו-33MB של סרטונים בלי
   ששמנו לב, וזה מה שמילא את המכסה. הבדיקה הזו מפילה את ה-build
   לפני שזה קורה שוב, כי חריגה מתגלה רק במייל מ-Vercel בסוף החודש.
   ============================================================ */
import { readdirSync, statSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')

/* 28.12.2026: 36 → 37. Astryx לניהול האקדמיה הוסיף כ-1 MB (נטען רק בניהול ובהגדרות הסטודנט), ועם עמודי הפרויקטים מה-CMS התוצר
   עבר את 36 ושתי פריסות נעצרו. גם ב-37 זה כ-6.5 GB-months מתוך 10. עמודי הפרויקטים נבנים רק עם המפתח הציבורי: בנייה מקומית בלעדיו קטנה בכ-0.2 MB */
/* 29.12.2026: 36 סרטוני הדוגמה של האפקטים במנוע התוכן (public/engine/fx, 2.4 MB) עברו ל-Cloudinary: הכתובות ב-FXC שבתוך public/engine/index.html. התקרה נשארת 37, והמרווח הוא לכתבות ולפיתוח */
const BUDGET_MB = 37        // הורד מ-44 ל-36 ב-20.12.2026: סרטון ההסבר של מערכת הכספים (10.6 MB) עבר ל-Cloudinary (EXPLAINER_SRC ב-src/pages/finance/Explainer.jsx), והתוצר ב-Vercel ירד לכ-32.6 MB. המרווח הוא לכתבות השבועיות, כ-0.1 MB כל אחת. לפני כן: הועלה מ-43 ל-44 ב-20.12.2026 לבקשת הבעלים: הכתבות השבועיות ועמודי הפרויקטים הביאו את התוצר ב-Vercel ל-43.2 MB, וה-deploy נעצר מהבוקר. כל כתבה מוסיפה כ-0.1 MB, כך שהמרווח יספיק לשבועות ספורים; הפתרון הקבוע הוא להעביר את public/finance/explainer.mp4 (10.6 MB) ל-Cloudinary. לפני כן: הועלה מ-42 ל-43 ב-8.12.2026 באישור הבעלים: מערכת הצעות המחיר (/admin/quotes) הוסיפה כ-1.4 MB של קוד וגופנים, והתוצר הגיע ל-41.96. לפני כן: הועלה מ-32 ל-42 ב-7.12.2026 באישור הבעלים: סרטון ההסבר של מערכת הכספים עבר ל-HD ב-#498 (10.6 MB) וה-deploy נעצר מאז 4.12. אם הסרטון יעבור ל-Cloudinary אפשר לחזור ל-32. לפני כן: הועלה מ-30 ל-32 ב-21.11.2026 בשביל סרטון ההסבר של מערכת הכספים (public/finance/explainer.mp4, 1.7 MB, 720p בלי קול); אם הוא יעבור ל-Cloudinary אפשר לחזור ל-30. לפני כן: הורד ל-30 ב-1.11.2026: הסרטונים עברו ל-Cloudinary (src/lib/cms.js MOVED_VIDEOS). היסטוריה: מעבר לזה ה-build נכשל. הועלה מ-30 בשביל 3 MB של לולאות וידאו מהשטח בעמוד הביצוע (public/divisions/showcase), ול-34 בשביל גרסת הטלפון של סרטון הרחפן (kurkoos-showcase-m.mp4, 1.2 MB), ול-38 בשביל עותקי WebM (3.6 MB) לדפדפנים בלי H.264
const WARN_MB = 25          // מעבר לזה מתריעים בלוג
const BIG_FILE_MB = 5       // קובץ בודד גדול מזה חשוד כמעט תמיד
const MB = 1024 * 1024

function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (entry.isFile()) out.push([full, statSync(full).size])
  }
  return out
}

let files
try { files = walk(dist) }
catch { console.error('\n✗ תקציב גודל: לא נמצאה תיקיית dist — ה-build לא הפיק תוצר.\n'); process.exit(1) }

const total = files.reduce((s, [, size]) => s + size, 0)
const totalMb = total / MB
const biggest = files.filter(([, s]) => s > BIG_FILE_MB * MB).sort((a, b) => b[1] - a[1])

const list = (rows) => rows.map(([f, s]) => `     ${(s / MB).toFixed(1)} MB  ${relative(dist, f)}`).join('\n')

if (totalMb > BUDGET_MB) {
  console.error(
    `\n✗ תקציב גודל נחרג: תוצר ה-build הוא ${totalMb.toFixed(1)} MB, התקרה היא ${BUDGET_MB} MB.\n` +
    `  בקצב הזה החשבון החודשי ב-Vercel הוא כ-${(totalMb * 6 * 30 / 1024).toFixed(1)} GB-months מתוך 10 שיש במכסה החינמית.\n` +
    (biggest.length ? `  הקבצים הכבדים:\n${list(biggest)}\n` : '') +
    '  בדקו אם משהו כבד נכנס ל-public/ בלי צורך, או אם ספרייה חדשה מכניסה WASM או מודל לתוך dist.\n' +
    '  אם הגידול מוצדק, עדכנו את BUDGET_MB בקובץ scripts/check-deploy-size.mjs.\n' +
    '  ה-deploy נעצר כדי לא לחרוג מהמכסה.\n'
  )
  process.exit(1)
}

if (biggest.length) {
  console.warn(`⚠ תקציב גודל: יש קבצים גדולים מ-${BIG_FILE_MB} MB בתוצר:\n${list(biggest)}`)
}
if (totalMb > WARN_MB) {
  console.warn(`⚠ תקציב גודל: ${totalMb.toFixed(1)} MB מתוך תקרה של ${BUDGET_MB} MB — מתקרבים, שווה לבדוק מה נוסף.`)
}

console.log(`✓ תקציב גודל: ${totalMb.toFixed(1)} MB מתוך ${BUDGET_MB} MB (כ-${(totalMb * 6 * 30 / 1024).toFixed(1)} GB-months מתוך 10 במכסה)`)
