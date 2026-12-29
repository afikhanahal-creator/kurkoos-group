/* The one place where a picture is chosen. name: [Phosphor icon, what it says to the student, where it shows]. Change a line, run `node scripts/icons/build.mjs`, and it changes everywhere.
   Browse: https://icones.js.org/collection/ph (Phosphor only, so all of them have the same line, corners and weight) */
export const MARKS = {
  home: ['house-line', 'הבית של הקורס', 'ניווט'], chapters: ['stack', 'הפרקים, קומה על קומה', 'ניווט'], deal: ['briefcase', 'תיק העסקה', 'ניווט, היום'], tools: ['toolbox', 'ארגז הכלים', 'ניווט'],
  library: ['books', 'ספריית המסמכים', 'ניווט'], words: ['book-bookmark', 'מילון המונחים', 'ניווט, חיפוש'], me: ['user-circle', 'הדרך שלי', 'ניווט'], settings: ['sliders-horizontal', 'הגדרות', 'הדרך שלי'],
  sim: ['strategy', 'סימולטור: החלטות ותוצאות', 'כלים, היום'], know: ['graph', 'מפת הידע: מושגים שקשורים זה לזה', 'הדרך שלי'], note: ['note-pencil', 'הערה אישית', 'שיעור, מחברת'], review: ['cards', 'אימון יומי בכרטיסים', 'היום'], won: ['medal', 'הישגים', 'הדרך שלי'], skill: ['certificate', 'מה כבר יודעים לעשות', 'הדרך שלי'],
  learn: ['book-open-text', 'חלק 1: לומדים', 'פרק'], field: ['map-pin-area', 'חלק 2: בשטח', 'פרק, היום'], practice: ['pencil-ruler', 'חלק 3: מתרגלים', 'פרק'], test: ['clipboard-text', 'חלק 4: מסכמים ובודקים', 'פרק'],
  c0: ['tree-structure', 'יסודות: מי עושה מה', 'פרק'], c1: ['polygon', 'איתור קרקע: גבולות המגרש', 'פרק'], c2: ['chart-line-up', 'היתכנות ודוח אפס', 'פרק'], c3: ['handshake', 'משא ומתן וסגירה', 'פרק'], c4: ['scales', 'ליווי משפטי', 'פרק'], c5: ['bank', 'מימון בנקאי', 'פרק'],
  c6: ['stamp', 'היתרים ורישוי', 'פרק'], c7: ['hand-coins', 'תזרים ותקציב', 'פרק'], c8: ['crane-tower', 'פיקוח ובנייה', 'פרק'], c9: ['megaphone', 'שיווק ומכירות', 'פרק'], c10: ['key', 'מסירה', 'פרק'], c11: ['buildings', 'האתגר המסכם: עסקה שלמה', 'פרק'],
  contract: ['signature', 'חוזה והסכם', 'כלי'], ask: ['chats-circle', 'רשימת שאלות', 'כלי'], compare: ['columns', 'משווים זה מול זה', 'כלי'], people: ['users-three', 'אנשים וקשרים', 'כלי'], sums: ['calculator', 'חישוב', 'כלי'], diary: ['notebook', 'יומן ומעקב', 'כלי, מחברת'], risk: ['traffic-cone', 'סיכון ואזהרה', 'כלי'], money: ['coins', 'כסף ומימון', 'כלי'],
  checks: ['list-checks', 'רשימת בדיקה', 'כלי', 'flip'], plan: ['blueprint', 'תוכנית בנייה', 'כלי'], place: ['map-trifold', 'שכונה ומקום', 'כלי'], site: ['hard-hat', 'באתר הבנייה', 'כלי'], price: ['tag', 'מחיר והצעה', 'כלי'], door: ['door-open', 'מסירה לדיירים', 'כלי'], way: ['signpost', 'איפה עומדים ולאן ממשיכים', 'כלי, חיפוש'],
}
/* small signs of an action. The bold weight of the same family, so they hold at 16 to 24 px. A fourth value `flip` turns the picture round for Hebrew */
export const ACTIONS = {
  exit: ['sign-out', 'יציאה מהחשבון', 'הדרך שלי', 'flip'], close: ['x', 'סגירה', 'חלונות'], next: ['caret-left', 'קדימה (בעברית, שמאלה)', 'שורות וכפתורים'], prev: ['caret-right', 'אחורה (בעברית, ימינה)', 'חזרה'], full: ['corners-out', 'מסך מלא', 'מסמך, מצגת'], unfull: ['corners-in', 'יציאה ממסך מלא', 'מסמך, מצגת'],
  down: ['download-simple', 'הורדה למכשיר', 'מסמכים'], up: ['upload-simple', 'העלאת קובץ', 'מרכז הידע'], raise: ['arrow-up', 'הזזה למעלה ברשימה', 'ניהול'], share: ['share-network', 'שיתוף', 'מרכז הידע'], trash: ['trash', 'מחיקה', 'מרכז הידע'], zin: ['magnifying-glass-plus', 'הגדלה', 'מסמך'], zout: ['magnifying-glass-minus', 'הקטנה', 'מסמך'],
  list: ['list-bullets', 'תצוגת רשימה, תוכן השיעור', 'שיעור, טבלה', 'flip'], check: ['check', 'הושלם, נכון', 'בכל מקום'], play: ['play:fill', 'התחלה והמשך', 'כפתורים, סרטון', 'flip'], pause: ['pause:fill', 'עצירה', 'סרטון'], reset: ['arrow-counter-clockwise', 'מהתחלה', 'סרטון, הגדרות'], screen: ['presentation', 'הצגה על מסך', 'מצגת, טבלה'],
  lock: ['lock-simple', 'פרק סגור', 'פרקים'], mark: ['bookmark-simple', 'שמירה', 'שיעור, מילון'], marked: ['bookmark-simple:fill', 'נשמר', 'שיעור, מילון'], files: ['files', 'מסמכים', 'מרכז הידע'], find: ['magnifying-glass', 'חיפוש', 'ניווט ושדות חיפוש'],
  caret: ['caret-down', 'פתיחת רשימה', 'זימונים לקורס'], clock: ['clock', 'בחירת שעה', 'זימונים לקורס'], day: ['calendar-blank', 'בחירת יום', 'זימונים לקורס'], print: ['printer', 'הדפסה', 'תיק העסקה, כלים'], go: ['check-circle', 'החלטה: ממשיכים', 'תיק העסקה'], wait: ['hourglass-medium', 'החלטה: ממשיכים רק אם', 'תיק העסקה'], stop: ['hand-palm', 'החלטה: עוצרים', 'תיק העסקה'],
  box: ['archive', 'ארכיון', 'מרכז הידע'], plus: ['plus', 'הוספה', 'ניהול'], gear: ['sliders-horizontal', 'סינון והגדרות', 'ניהול'], shuffle: ['shuffle', 'נוסח אחר', 'ניהול'], pen: ['pencil-simple', 'עריכה', 'ניהול'], more: ['dots-three', 'עוד פעולות', 'ניהול'], copy: ['copy', 'העתקה', 'ניהול'], out: ['arrow-square-out', 'נפתח בחלון חדש', 'ניהול'], file: ['file-text', 'מסמך', 'ניהול'], star: ['star', 'ביקורת', 'ניהול'], book: ['book-open', 'מדריך', 'ניהול'],
}
/* the signs of the menus. Where the student is, the sign is full (the fill weight); everywhere else it is a line */
export const FULL = ['home', 'chapters', 'deal', 'tools', 'library', 'words', 'me', 'settings', 'know', 'note', 'practice']
/* the menu of the office (Admin.jsx), one sign for each screen, by the id of the tab. A file of its own, so a student never downloads it */
export const DESK = {
  overview: 'house-line', pages: 'browsers', projects: 'buildings', home_featured: 'star', villas: 'house-simple', headings: 'text-aa', counters: 'hash', logos: 'images-square', activities: 'squares-four', testimonials: 'quotes', content: 'article', covers: 'image',
  leads: 'user-list', dm: 'chat-circle-dots', newsletter: 'envelope-simple', analytics: 'chart-line-up', seo: 'magnifying-glass', offsite: 'link', social: 'calendar-dots', videos: 'film-strip', engine: 'newspaper',
  academy: 'graduation-cap', invites: 'paper-plane-tilt', meetings: 'calendar-check', library: 'books', fonts: 'text-t', quotes: 'file-text', budget: 'wallet', finance: 'receipt', ai: 'robot', settings: 'gear-six',
}
/* the signs on the answers of the practice, white, for the stylesheet only (play.css). A sign says which block it is and never what the answer is */
export const SIGNS = { door: 'door-fill', roof: 'house-simple-fill', key: 'key-fill', wall: 'wall-fill', yes: 'check-bold', no: 'x-bold' }
