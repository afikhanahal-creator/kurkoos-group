/* הצילומים שלנו מהשטח, לעמודי הבנייה והווילות. מקור אחד לעמוד החי ולגרסה הסטטית (prerender),
   כדי שגם מי שקורא בלי JavaScript, כמו מנועי תשובות, יקבל תמונות עם תיאור.
   כלל ברזל: התיאור אומר רק מה שרואים בתמונה. מיקום נכתב רק כשהוא ידוע: קבצי szold צולמו באתר הנרייטה סאלד
   (data/executionShowcase.js). הדמיה תמיד כתובה כהדמיה. */
const G = '/execution-gallery', S = '/divisions/showcase'
export const SITE_PHOTOS = {
  basement: { src: `${G}/1.jpg`, w: 1440, h: 810, alt: 'קירות מרתף ועמודי בטון באתר בנייה של קבוצת קורקוס', cap: 'קירות המרתף והעמודים, לפני התקרה הראשונה' },
  frame: { src: `${G}/2.jpg`, w: 1440, h: 810, alt: 'שלד בתים צמודי קרקע בבנייה: עמודי בטון, בלוקים ותבניות', cap: 'שלד של בתים צמודי קרקע: בטון, בלוקים ותבניות' },
  walls: { src: `${G}/6.jpg`, w: 1440, h: 810, alt: 'תבניות עץ לקירות מרתף וברזל זיון באתר בנייה', cap: 'תבניות לקירות המרתף, רגע לפני היציקה' },
  forms: { src: '/divisions/execution-bg.jpg', w: 1440, h: 810, alt: 'עובד מרכיב תבניות לקיר בטון באתר של ראיתה', cap: 'הרכבת תבניות לקיר בטון' },
  slab: { src: `${S}/frame-a.webp`, w: 720, h: 450, alt: 'רשת ברזל על תקרה לפני יציקת בטון', cap: 'הברזל של התקרה, השלב שהמפקח בודק לפני היציקה' },
  blocks: { src: `${S}/frame-b.webp`, w: 720, h: 450, alt: 'קיר בלוקים ועמוד בטון בין שתי קומות של בית בבנייה', cap: 'קירות בלוקים ועמוד בטון, בין קומה לקומה' },
  cage: { src: `${S}/szold-a.webp`, w: 720, h: 450, alt: 'כלוב ברזל לכלונס מונף באתר הנרייטה סאלד 22-24 בהוד השרון', cap: 'הנרייטה סאלד 22-24: כלוב ברזל לכלונס' },
  drill: { src: `${S}/szold-b.webp`, w: 720, h: 450, alt: 'קידוח ועבודות עפר באתר הנרייטה סאלד 22-24 בהוד השרון', cap: 'הנרייטה סאלד 22-24: קידוח ועבודות עפר' },
  tie: { src: `${S}/szold-c.webp`, w: 720, h: 450, alt: 'קשירת ברזל לכלונסאות באתר הנרייטה סאלד 22-24 בהוד השרון', cap: 'הנרייטה סאלד 22-24: קשירת הברזל' },
  szold: { src: '/divisions/henrietta-szold-villas.webp', w: 1600, h: 883, alt: 'הדמיה של הבתים הדו משפחתיים עם בריכה בהנרייטה סאלד 22-24, מערב הוד השרון', cap: 'הדמיה: הנרייטה סאלד 22-24, מערב הוד השרון' },
}
const PAGE = {
  '/villas-sharon': ['szold', 'drill', 'cage', 'frame'],
  '/vilot-lemchira-sharon': ['drill', 'cage', 'tie'],
  '/bniyat-vila-sharon': ['drill', 'frame', 'slab'],
  '/bniyat-bayit-prati/hod-hasharon': ['cage', 'tie', 'walls'],
  '/bniyat-bayit-prati': ['walls', 'basement', 'blocks'],
  '/kablan-bniya-bayit-prati': ['forms', 'slab', 'basement'],
  /* בעמוד הביצוע אלה תמונות הגלריה של העמוד עצמו */
  '/divisions/execution': ['basement', 'frame', 'walls'],
}
export const photosOf = (path) => (PAGE[path] || []).map((k) => SITE_PHOTOS[k])
export const PHOTOS_TITLE = 'ככה זה נראה באתרים שלנו', PHOTOS_LEAD = 'צילומים מאתרי הבנייה של ראיתה, זרוע הביצוע של הקבוצה. אפשר לתאם סיור ולראות מקרוב.'
