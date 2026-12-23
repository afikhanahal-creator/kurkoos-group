# גוגל עסקים וטיקטוק, ישירות ממנוע התוכן (2026-12-22)

הקוד: `supabase/functions/social/index.ts` (שרת), V177 ו-V261 ב-`public/engine/index.html` (מסכים), `supabase/social_google_tiktok.sql` (מסד).
המפתחות נשמרים ב-`social_config`, שרק השרת קורא. הם אף פעם לא חוזרים לדפדפן.

## מה יוצא לאן
| ערוץ | פוסט תמונה | סרטון |
|---|---|---|
| פייסבוק, אינסטגרם | ישיר | ישיר |
| גוגל עסקים | ישיר, עם כפתור "מידע נוסף" לקישור | לא |
| טיקטוק | ידני ("להעלות עכשיו") | ישיר: כטיוטה באפליקציה, או פרסום מלא אחרי אישור של טיקטוק |

הקישור של גוגל: מה שנכתב בחלון התזמון, אחרת הקישור הראשון בטקסט, אחרת האתר של המותג.
מספרי טלפון, האשטגים וקישורים יורדים מהטקסט שנשלח לגוגל (`googleText`).

## סדר ההעלאה לאוויר
1. להריץ את `supabase/social_google_tiktok.sql`.
2. לפרוס את הפונקציה `social` (‏verify_jwt כבוי, כמו היום).
3. למזג ל-main.

## גוגל
התנאים של גוגל: פרופיל מאומת ופעיל 60 יום ומעלה, אתר של העסק, ופרויקט ב-Google Cloud. הבקשה: טופס ה-API של Business Profile,
"Application for Basic API Access", מכתובת מייל שהיא בעלים או מנהל של הפרופיל. עד שבועיים. אושר = המכסה 300 QPM, לא אושר = 0.
אחרי האישור: להפעיל בפרויקט את My Business Account Management, My Business Business Information ו-Google My Business API, ליצור OAuth client
מסוג Web application עם כתובת החזרה שמופיעה במנוע, ולהעביר את מסך ההסכמה ל-In production (במצב Testing ההתחברות פגה אחרי 7 ימים).

## טיקטוק
אפליקציה ב-developers.tiktok.com עם Login Kit ו-Content Posting API, הרשאות `user.info.basic` ו-`video.upload`.
בלי ביקורת של טיקטוק פרסום ישיר יוצא רק כפרטי, ולכן ברירת המחדל היא טיוטה. אחרי הביקורת: `video.publish`, מצב "ישירות" והתחברות מחדש.
