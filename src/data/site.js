/* ============================================================
   הגדרות אתר כלליות — פרטי קשר, רשתות חברתיות, ניווט.
   ערוך כאן את פרטי הקבוצה.
   ============================================================ */

/* אזור השירות של הקבוצה. מקור אחד ל-areaServed בנתונים המובנים
   (עמודי השירות, ה-prerender ועמודי בניית הבית), כדי שהרשימה תהיה זהה
   בכל מקום. הרשימה ב-index.html וב-public/llms.txt מעודכנת ידנית לאותן ערים. */
export const SERVICE_AREA = ['הוד השרון', 'רעננה', 'כפר סבא', 'יהוד-מונוסון', 'תל אביב', 'הרצליה', 'רמת השרון', 'קרית אונו']
export const SERVICE_AREA_LD = SERVICE_AREA.map((name) => ({ '@type': 'City', name }))

export const site = {
  name: { he: 'קורקוס גרופ', en: 'Kurkoos Group' },
  logoText: { he: 'קורקוס', en: 'KURKOOS' },
  /* כתובת האתר בפרודקשן — משמשת ל-URLs מוחלטים ב-structured data (SEO).
     עדכן אם הדומיין שונה. */
  url: 'https://www.kurkoos-group.co.il',

  contact: {
    phone: '055-981-1814',
    phoneDisplay: '055-981-1814',
    whatsapp: '972559811814',
    /* מרכז המפה של המשרד. הערכים האלה משמשים רק כדי למרכז את המפה
       המעוצבת בלי קריאת geocoding. כפתור הניווט עצמו נשען על טקסט
       הכתובת שמתחת, כך שתיקון הכתובת מתקן גם את הניווט. */
    office: { lat: 32.1306224, lng: 34.8950305 },
    email: 'kurkoosgroup.sales@gmail.com',
    address: { he: 'רחוב הנגר 24, הוד השרון, מגדלי Amy קומה 2', en: '24 HaNagar St., Hod HaSharon, Amy Towers, Floor 2' },
    hours: { he: "א'–ה' 9:00-18:00", en: 'Sun–Thu 9:00-18:00' },
  },

  /* קישור הביקורות של פרופיל העסק בגוגל (הבעלים, 27.12.2026). כתובת שנשמרת באדמין גוברת עליו */
  googleReviewUrl: 'https://g.page/r/CWTraHnxuJAqEAI/review',

  /* עמודי הרשתות: פייסבוק ואינסטגרם של אפיק הנחל (זרוע התיווך והשיווק), וטיקטוק ויוטיוב של קבוצת קורקוס.
     מחוברים גם ב-sameAs בסכמה שב-index.html, כדי שגוגל יקשר בין
     האתר לפרופילים ויזהה אותם כאותה ישות. */
  social: [
    { name: 'אפיק הנחל בפייסבוק', url: 'https://www.facebook.com/profile.php?id=61573376818745', icon: 'facebook' },
    { name: 'אפיק הנחל באינסטגרם', url: 'https://www.instagram.com/afik.hanahal/', icon: 'instagram' },
    { name: 'קבוצת קורקוס בטיקטוק', url: 'https://www.tiktok.com/@kurkoos_group', icon: 'tiktok' },
    { name: 'קבוצת קורקוס ביוטיוב', url: 'https://www.youtube.com/channel/UCz9rcqOLpEcei551pYby7qg', icon: 'youtube' },
  ],

  /* ניווט ראשי — מבוסס תחומים (דיוויזיות), במבנה של תדהר.
     פריט עם children מציג תפריט נפתח (mega-menu).
     label: {he,en} גובר על מפתח התרגום nav.<key>. */
  nav: [
    {
      key: 'about',
      to: '/about',
      children: [
        { label: { he: 'אודות הקבוצה', en: 'About the group' }, to: '/about' },
        { label: { he: 'הצוות וההנהלה', en: 'Team & management' }, to: '/team' },
        { label: { he: 'שרשרת הערך', en: 'Value chain' }, to: '/about#value-chain' },
      ],
    },
    {
      label: { he: 'יזמות', en: 'Development' },
      to: '/divisions/development',
      children: [
        { label: { he: 'ייזום נדל"ן', en: 'Real-estate development' }, to: '/divisions/development' },
        { label: { he: 'קורקוס יזמות', en: 'Kurkoos Development' }, to: '/divisions/development#why' },
        { label: { he: 'פרויקטים נבחרים', en: 'Selected projects' }, to: '/divisions/development#projects' },
        { label: { he: 'המדריך ליזמות נדל"ן', en: 'The development guide' }, to: '/yazamut-nadlan' },
      ],
    },
    {
      label: { he: 'ביצוע', en: 'Execution' },
      to: '/divisions/execution',
      children: [
        { label: { he: 'ביצוע ובנייה', en: 'Execution & Construction' }, to: '/divisions/execution' },
        { label: { he: 'ראיתה. ביצוע מנצח.', en: 'Raita. Winning execution.' }, to: '/divisions/execution#why' },
        { label: { he: 'פרויקטים נבחרים', en: 'Selected projects' }, to: '/divisions/execution#projects' },
        { label: { he: 'המדריך לתהליך הבנייה', en: 'The construction-process guide' }, to: '/constructions' },
      ],
    },
    {
      label: { he: 'פיקוח פרויקטים', en: 'Project supervision' },
      to: '/divisions/supervision',
      children: [
        { label: { he: 'פיקוח פרויקטים', en: 'Project supervision' }, to: '/divisions/supervision' },
        { label: { he: 'שכינתא ניהול ויזום פרויקטים', en: 'Shechinta Project Management' }, to: '/divisions/supervision#why' },
        { label: { he: 'פרויקטים נבחרים', en: 'Selected projects' }, to: '/divisions/supervision#projects' },
        { label: { he: 'המדריך לפיקוח בנייה', en: 'The construction-supervision guide' }, to: '/construction-supervision' },
      ],
    },
    {
      label: { he: 'תיווך', en: 'Brokerage' },
      to: '/divisions/brokerage',
      children: [
        { label: { he: 'תיווך ושיווק', en: 'Brokerage & Marketing' }, to: '/divisions/brokerage' },
        { label: { he: 'אפיק הנחל', en: 'Afik Hanachal' }, to: '/divisions/brokerage#why' },
        { label: { he: 'פרויקטים בשיווק', en: 'Projects in marketing' }, to: '/divisions/brokerage#projects' },
        { label: { he: 'המדריך לרוכש ולמוכר', en: 'The buyer & seller guide' }, to: '/real-estate-guide' },
      ],
    },
    {
      label: { he: 'מנטורינג', en: 'Mentorship' },
      to: '/livy-yazamim',
      children: [
        { label: { he: 'ליווי יזמי נדל"ן צעירים', en: 'Young Real Estate Entrepreneur Mentorship' }, to: '/livy-yazamim' },
        { label: { he: 'המדריך ליזמי נדל"ן צעירים', en: 'The Young Entrepreneurs Guide' }, to: '/madrich-yazamim' },
      ],
    },
    { key: 'contact', to: '/#contact' },
  ],
}

export default site
