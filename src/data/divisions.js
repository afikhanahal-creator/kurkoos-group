/* ============================================================
   תחומי הפעילות (דיוויזיות), שירותי הליבה של קורקוס גרופ.
   כל תחום מקבל דף נחיתה מלא: באנר, אינטרו, "למה אנחנו",
   פרויקטים, מדריך, סיפורי הצלחה.
   ------------------------------------------------------------
   slug     : נתיב הדף (/divisions/<slug>)
   icon     : שם אייקון מ-Icon.jsx
   category : מסנן את הפרויקטים הרלוונטיים; null = כל הפרויקטים
   ============================================================ */

export const divisions = [
  {
    slug: 'residential',
    // כותרת ותיאור לחיפוש. התווית בתפריט נשארת קצרה, וזו הצורה שגוגל מציג
    seoTitle: 'דירות חדשות ווילות בהוד השרון',
    seoDescription: 'דירות חדשות, וילות ובתים פרטיים של קבוצת קורקוס בהוד השרון: פרויקטים בבנייה ובתכנון, מהיזמות דרך הביצוע והפיקוח ועד מסירת המפתח.',
    /* משפט התשובה שפותח את העמוד. הפרויקטים מ-villasPage.js ומ-development.intro */
    answer: {
      he: 'תחום המגורים של קבוצת קורקוס מייזם ומקים פרויקטים למגורים בהוד השרון: הנרייטה סאלד 22-24, ארבע יחידות דו משפחתיות במערב העיר, יורדי הים 3, שתי וילות בשכונת גרינברג, וחנקין 41, בניין בוטיק של שש דירות במגדיאל. הביצוע בידי ראיתה והפיקוח בידי שכינתא, שתי זרועות של אותה קבוצה.',
      link: { to: '/projects', label: 'כל הפרויקטים של הקבוצה' },
    },
    related: [
      { to: '/projects', label: 'פרויקטים חדשים ודירות חדשות בהוד השרון' },
      { to: '/villas-sharon', label: 'הווילות והבתים הפרטיים שאנחנו בונים' },
      { to: '/real-estate-guide/kniya-mekablan-mul-yad-shniya', label: 'קנייה מקבלן מול יד שנייה' },
      { to: '/constructions/likuei-bniya-tkufat-bedek', label: 'תקופת בדק אחרי המסירה' },
      { to: '/constructions/tofes-4-ichlus', label: 'טופס 4: מתי אפשר להיכנס לדירה' },
      { to: '/real-estate-guide/hon-atzmi-mashkanta-rechisha', label: 'כמה הון עצמי צריך לדירה' },
    ],
    icon: 'house',
    category: 'residential',
    name: { he: 'פרויקטים למגורים', en: 'Residential projects' },
    menuTitle: { he: 'מגורים', en: 'Residential' },
    hero: {
      title: { he: 'דירות חדשות ווילות בהוד השרון ובאזור המרכז', en: 'Residential projects in Hod HaSharon and central Israel' },
      subtitle: {
        he: 'בתים שנבנים סביב האנשים שגרים בהם, מאיכות הבנייה ועד תחושת הקהילה.',
        en: 'Homes built around the people who live in them, from build quality to a sense of community.',
      },
      image: '/divisions/kurkoos-showcase-poster.jpg',
    },
    intro: {
      he: 'תחום המגורים של קורקוס מתמחה בייזום והקמה של פרויקטים למגורים ברמת גימור גבוהה, עם דגש על תכנון חכם, אור טבעי ומרחבים משותפים שמייצרים קהילה. אנחנו מלווים את הרוכשים מהרגע הראשון ועד מסירת המפתח, ובאחריות מלאה גם אחרי.',
      en: 'The Kurkoos residential division specializes in initiating and building high-finish residential projects, emphasizing smart planning, natural light and shared spaces that create community. We accompany buyers from day one to key handover, with full responsibility after, too.',
    },
    why: [
      { icon: 'shield', title: { he: 'איכות בלתי מתפשרת', en: 'Uncompromising quality' }, desc: { he: 'בקרת איכות בכל שלב, חומרים מהשורה הראשונה וגימור מוקפד.', en: 'Quality control at every stage, premium materials and meticulous finish.' } },
      { icon: 'handshake', title: { he: 'ליווי אישי', en: 'Personal guidance' }, desc: { he: 'מלווה רוכשים ייעודי לכל לקוח, לאורך כל הדרך.', en: 'A dedicated buyer representative for every client, all the way.' } },
      { icon: 'check', title: { he: 'שקיפות מלאה', en: 'Full transparency' }, desc: { he: 'דיווח שוטף על התקדמות הבנייה ולוחות הזמנים.', en: 'Ongoing reporting on construction progress and schedule.' } },
      { icon: 'building', title: { he: 'תכנון מתקדם', en: 'Advanced planning' }, desc: { he: 'אדריכלות עכשווית, מרחבים משותפים ובית חכם.', en: 'Contemporary architecture, shared spaces and smart homes.' } },
    ],
    guide: {
      title: { he: 'המדריך לרכישת דירה', en: 'The apartment-buying guide' },
      desc: { he: 'כל מה שצריך לדעת לפני שקונים דירה על הנייר, שלב אחר שלב.', en: 'Everything to know before buying off-plan, step by step.' },
    },
    /* שאלות נפוצות, מוצגות בעמוד ומוזנות ל-Structured Data (FAQPage) */
    faqs: [
      {
        q: { he: 'אילו דירות חדשות ווילות יש בהוד השרון?', en: 'Which new homes are there in Hod HaSharon?' },
        a: {
          he: 'בחנקין 41, בשכונת מגדיאל, נבנה בניין בוטיק של שש דירות, עם גינה פרטית של כ-150 מ"ר ושתי חניות נפרדות לכל דירה בחניון תת קרקעי. בהנרייטה סאלד 22-24, במערב הוד השרון, נבנות ארבע יחידות דו משפחתיות של כ-300 מ"ר בנוי. יורדי הים 3 בשכונת גרינברג, שתי וילות, נמצא בתכנון. מה פנוי היום, אומרים בשיחה.',
          en: 'Hankin 41 is a six-apartment boutique building under construction in Magdiel; Henrietta Szold 22-24 has four semi-detached units in the west of the city; Yordei HaYam 3, two villas, is being planned.',
        },
      },
      {
            "q": {
                  "he": "מה חשוב לבדוק כשקונים דירה חדשה מקבלן?",
                  "en": "What should you check when buying a new apartment from a developer?"
            },
            "a": {
                  "he": "לפני רכישת דירה חדשה חשוב לבדוק את זהות היזם והקבלן המבצע, את המפרט הטכני המצורף לחוזה, את הבטוחות לפי חוק המכר, את לוחות הזמנים למסירה ואת התוכניות המאושרות של הפרויקט. מומלץ להיעזר בעורך דין מטעמכם שמתמחה במקרקעין לפני חתימה.",
                  "en": "Before buying a new apartment, check who the developer and contractor are, the technical specification attached to the contract, the Sale Law guarantees, delivery timelines and the project's approved plans. Use your own real-estate lawyer before signing."
            }
      },
      {
            "q": {
                  "he": "אילו בטוחות מקבל רוכש דירה חדשה בישראל?",
                  "en": "What guarantees does a new-home buyer receive in Israel?"
            },
            "a": {
                  "he": "חוק המכר (דירות) (הבטחת השקעות) מחייב את המוכר להעמיד בטוחה על כל תשלום מעבר ל-7% ממחיר הדירה, לרוב ערבות בנקאית או פוליסת ביטוח. בנוסף קובע חוק המכר תקופת בדק ותקופת אחריות שבהן היזם אחראי לתיקון ליקויים בדירה.",
                  "en": "Israel's Sale Law requires the seller to secure any payment above 7% of the price, usually with a bank guarantee or insurance policy. The law also sets inspection and warranty periods in which the developer must repair defects."
            }
      },
      {
            "q": {
                  "he": "מה קורה אחרי מסירת המפתח?",
                  "en": "What happens after key handover?"
            },
            "a": {
                  "he": "אחרי המסירה מתחילה תקופת הבדק הקבועה בחוק המכר, שבמהלכה היזם אחראי לתקן ליקויים שמתגלים בדירה, כאשר משך התקופה משתנה לפי סוג הליקוי. מומלץ לתעד ליקויים בפרוטוקול המסירה ולדווח בכתב על כל ליקוי שמתגלה.",
                  "en": "After handover the statutory inspection period begins, during which the developer must fix defects; its length varies by defect type. Document defects in the handover protocol and report new ones in writing."
            }
      },
      {
            "q": {
                  "he": "מה ההבדל בין קניית דירה על הנייר לדירה מוכנה?",
                  "en": "What is the difference between buying off-plan and a finished home?"
            },
            "a": {
                  "he": "בקנייה על הנייר רוכשים דירה לפני או במהלך הבנייה, לרוב במחיר נמוך יותר ועם אפשרות לשינויי דיירים, אך עם המתנה עד המסירה. בדירה מוכנה רואים בדיוק מה קונים ונכנסים מהר, לרוב במחיר גבוה יותר. בשני המקרים חשוב לבדוק את היזם, החוזה והבטוחות.",
                  "en": "Off-plan means buying before or during construction, usually at a lower price with customization options but a wait until delivery. A finished home is what-you-see-is-what-you-get with fast entry, usually at a higher price. Either way, check the developer, contract and guarantees."
            }
      }
],
  },
  {
    slug: 'execution',
    // השירות ניתן בכל רחבי ישראל (הבעלים, אוקטובר 2026): נכנס ל-areaServed של ה-Service
    nationwide: true,
    // כותרת ותיאור לחיפוש. התווית בתפריט נשארת קצרה, וזו הצורה שגוגל מציג
    seoTitle: 'קבלן ביצוע לבתים פרטיים ווילות בכל הארץ',
    seoDescription: 'ראיתה, זרוע הביצוע של קבוצת קורקוס, היא קבלן ביצוע וחברת בנייה לבתים פרטיים ווילות על המגרש שלכם, בשרון ובכל הארץ, משלד ועד גימור. ספרו לנו על המגרש.',
    serviceName: 'ביצוע ובנייה: בניית בתים פרטיים, וילות ופרויקטים למגורים',
    /* משפט התשובה שפותח את העמוד, עם קישור לעמוד הבנייה והפיקוח בהוד השרון */
    answer: {
      he: 'ראיתה היא חברת הבנייה והקבלן המבצע של קבוצת קורקוס, שמשרדה ברחוב הנגר 24 בהוד השרון. היא בונה בתים פרטיים ווילות כקבלן מפתח על המגרש של הלקוח, בשרון, במרכז ובכל רחבי ישראל: יסודות, שלד, מעטפת ואיטום, מערכות, גמר ופיתוח החצר, עד המסירה. שכינתא, זרוע נפרדת של הקבוצה, מפקחת על הבנייה מטעם בעל הבית.',
      link: { to: '/hod-hasharon/bniya-vepikuach', label: 'חברת בנייה ופיקוח בהוד השרון' },
    },
    related: [
      { to: '/hod-hasharon/bniya-vepikuach', label: 'חברת בנייה ופיקוח בהוד השרון' },
      { to: '/villas-sharon', label: 'הווילות והבתים הפרטיים שאנחנו בונים בהוד השרון' },
      { to: '/kablan-bniya-bayit-prati', label: 'קבלן לבניית בית פרטי' },
      { to: '/bniyat-vila-sharon', label: 'ביצוע ובניית וילות באזור השרון' },
      { to: '/constructions/livchor-chevrat-bniya-bayit-prati', label: 'איך בוחרים חברת בנייה לבית פרטי' },
      { to: '/constructions/kama-ole-livnot-bayit-prati', label: 'כמה עולה לבנות בית פרטי' },
      { to: '/constructions/shlavei-bniyat-bayit-prati', label: 'שלבי בניית בית פרטי' },
      { to: '/constructions/bniyat-vila-mah-kolel', label: 'בניית וילה: מה זה כולל' },
      { to: '/constructions/heter-bniya-bayit-prati', label: 'היתר בנייה לבית פרטי' },
      { to: '/bniyat-bayit-prati', label: 'בניית בית פרטי בכל הארץ' },
      { to: '/constructions/kablan-mafteach-o-nihul-atzmi', label: 'קבלן מפתח לבית פרטי' },
      { to: '/constructions/loach-zmanim-bniyat-bayit', label: 'לוח זמנים לבניית בית' },
      { to: '/divisions/supervision', label: 'פיקוח בנייה עם שכינתא' },
      { to: '/shelot-ve-tshuvot', label: 'שאלות ותשובות על בנייה ופיקוח' },
    ],
    icon: 'crane',
    category: null,
    name: { he: 'ראיתה. ביצוע מנצח.', en: 'Raita. Winning execution.' },
    menuTitle: { he: 'ביצוע', en: 'Execution' },
    hero: {
      title: { he: 'קבלן ביצוע ובנייה לבתים פרטיים ווילות', en: 'Execution & Construction' },
      subtitle: {
        he: 'מהיסודות ועד מסירת המפתח, בנייה איכותית, בזמן ובתקציב, עם צוותי שטח מהמנוסים בארץ.',
        en: 'From foundations to handover, quality construction, on time and on budget, with some of Israel’s most experienced field teams.',
      },
      // תמונת רקע מאתר בנייה אמיתי, שמור את הקובץ ב: public/divisions/execution-bg.jpg
      image: '/divisions/execution-bg.jpg',
    },
    intro: {
      he: 'ראיתה, זרוע הביצוע של קורקוס, מתרגמת תכניות לבניינים ולבתים. אנחנו מבצעים פרויקטים בסטנדרט הגבוה ביותר, שלד, מעטפת וגימור, תוך בקרת איכות בכל שלב, ניהול קבלני משנה ועמידה קפדנית בלוחות זמנים ובתקציב. אנחנו בונים את הפרויקטים של הקבוצה, כמו הווילות והבתים הדו משפחתיים בהוד השרון, בונים בתים פרטיים ווילות עבור לקוחות פרטיים על המגרש שלהם, ומשמשים קבלן מבצע עבור יזמים וגופים מוסדיים. מי שבונה איתנו יכול לצרף גם פיקוח בנייה של שכינתא, זרוע נפרדת של אותה קבוצה.',
      en: 'The Kurkoos execution arm turns plans into buildings. We deliver complex projects to the highest standard, structure, envelope and finish, with quality control at every stage, subcontractor management and strict adherence to schedule and budget. We build both for our own projects and as a contractor for developers and institutional clients.',
    },
    why: [
      { icon: 'crane', title: { he: 'ביצוע מקצועי', en: 'Professional execution' }, desc: { he: 'צוותי שטח מנוסים ושיטות בנייה מתקדמות בכל פרויקט.', en: 'Experienced field teams and advanced construction methods on every project.' } },
      { icon: 'check', title: { he: 'בקרת איכות', en: 'Quality control' }, desc: { he: 'בקרה הדוקה מהשלד ועד הגימור, מול מפרט ותקנים.', en: 'Tight control from structure to finish, against spec and standards.' } },
      { icon: 'shield', title: { he: 'בטיחות בעבודה', en: 'Site safety' }, desc: { he: 'תרבות בטיחות מחמירה ועמידה מלאה בתקני הבנייה.', en: 'A strict safety culture and full compliance with building codes.' } },
      { icon: 'building', title: { he: 'עמידה בזמנים ובתקציב', en: 'On time, on budget' }, desc: { he: 'ניהול פרויקט קפדני ושקיפות מלאה בכל אבן דרך.', en: 'Rigorous project management and full transparency at every milestone.' } },
    ],
    guide: {
      title: { he: 'המדריך לתהליך הבנייה', en: 'The construction-process guide' },
      desc: { he: 'מה קורה באתר מהחפירה ועד מסירת המפתח, שלב אחר שלב.', en: 'What happens on site from excavation to handover, step by step.' },
    },
    /* שאלות נפוצות, מוצגות בעמוד ומוזנות ל-Structured Data (FAQPage) */
    faqs: [
      {
        q: { he: 'מה בודקים לפני שבוחרים קבלן וילות?', en: 'What should you check before choosing a villa contractor?' },
        a: {
          he: 'בודקים שהקבלן רשום בפנקס הקבלנים בסיווג שמתאים להיקף הבית, שיש לו ניסיון עם מרתף ובריכה ולא רק עם דירות, מי מנהל את האתר ביום יום, ומי בודק את העבודה מטעמכם. מבקשים לבקר באתר פעיל ולא רק לראות תמונות. ראיתה בונה וילות על המגרש של הלקוח, ואפשר לתאם סיור בפרויקטים של הקבוצה בהוד השרון.',
          en: 'Check the contractor register and classification, experience with basements and pools, who runs the site daily, and who inspects on your behalf. Ask to visit an active site.',
        },
      },
      {
        q: { he: 'מה עושה קבלן ביצוע פרויקטים?', en: 'What does an execution contractor do?' },
        a: {
          he: 'קבלן ביצוע לוקח אחריות על הבנייה עצמה לפי התוכניות והמפרט: עבודות עפר ויסודות, שלד, מעטפת ואיטום, חשמל ואינסטלציה, גמר ופיתוח. הוא מנהל את האתר, את קבלני המשנה, את לוח הזמנים ואת הבטיחות. בקבוצת קורקוס זו ראיתה, שבונה בתים פרטיים ווילות באזור השרון ובכל הארץ, ואפשר לצרף פיקוח של שכינתא מטעם המזמין.',
          en: 'The execution contractor is responsible for the construction itself: earthworks, structure, envelope, systems, finishes and site management. In Kurkoos Group this is Raita.',
        },
      },
      {
        q: { he: 'האם ראיתה בונה בתים פרטיים גם מחוץ לשרון?', en: 'Does Raita build private houses outside the Sharon?' },
        a: {
          he: 'כן. המשרד של הקבוצה נמצא ברחוב הנגר 24 בהוד השרון, והפרויקטים שהיא מקימה כיום נבנים בעיר, אבל ראיתה בונה בתים פרטיים ווילות על המגרש של הלקוח גם מחוץ לשרון, בכל רחבי ישראל, ושכינתא מפקחת מטעמו. בפגישה הראשונה עוברים על המגרש, התוכניות ולוח הזמנים, ואומרים בכנות אם ואיך הבנייה אצלכם מתאימה לנו.',
          en: 'Yes. The office is in Hod HaSharon, and Raita builds private houses and villas on the client’s plot across Israel, with Shechinta supervising.',
        },
      },
      {
        q: { he: 'מה זה קבלן מפתח?', en: 'What is a turnkey contractor?' },
        a: {
          he: 'קבלן מפתח הוא גוף אחד שמתחייב לבנות את הבית לפי תוכנית ומפרט ולמסור אותו גמור. הוא מביא את אנשי המקצוע, מתאם ביניהם ואחראי על התוצאה, כך שיש כתובת אחת. ראיתה בונה בתים פרטיים ווילות כקבלן מפתח, ואפשר לצרף פיקוח נפרד של שכינתא.',
          en: 'One party that commits to build the house to plan and specification and hand it over finished. Raita builds as a turnkey contractor; Shechinta supervision can be added.',
        },
      },
      {
        q: { he: 'איזו חברה בונה וילה פרטית מהיסודות ועד המסירה?', en: 'Which company builds a private villa from foundations to handover?' },
        a: {
          he: 'ראיתה, חברת הבנייה של קבוצת קורקוס, בונה וילות ובתים פרטיים כקבלן מפתח, גם על המגרש של הלקוח: עבודות עפר ויסודות, שלד, מעטפת ואיטום, מערכות, גמר ופיתוח החצר. הקבוצה מקימה בעצמה וילות בהוד השרון, בשלושה מפלסים וכ-300 מ"ר בנוי, ולכל בנייה אפשר לצרף פיקוח נפרד של שכינתא מטעם בעל הבית.',
          en: 'Raita, the construction company of Kurkoos Group, builds villas and private houses as a turnkey contractor, including on the client\u2019s own plot. Supervision by Shechinta can be added on the owner\u2019s behalf.',
        },
      },
      {
        q: { he: 'האם קורקוס גרופ היא קבלן מבצע?', en: 'Is Kurkoos Group a general contractor?' },
        a: {
          he: 'כן. ראיתה היא זרוע הביצוע של קורקוס גרופ, והיא משמשת קבלן מבצע בהוד השרון ובאזור המרכז: שלד, מעטפת וגימור, בקרת איכות וניהול קבלני משנה. היא מבצעת את הפרויקטים שהקבוצה מייזמת, בונה בתים פרטיים ווילות עבור לקוחות פרטיים, ומבצעת פרויקטים עבור יזמים וגופים אחרים.',
          en: 'Yes. Raita is the execution arm of Kurkoos Group and acts as the general contractor for residential projects in Hod HaSharon and central Israel: structure, envelope and finishing, quality control and subcontractor management, both for the group\u2019s own projects and for other developers.',
        },
      },

      {
        q: { he: 'האם ראיתה בונה בית פרטי על מגרש של לקוח פרטי?', en: 'Does Raita build a private house on a private client\u2019s plot?' },
        a: {
          he: 'כן. ראיתה בונה בתים פרטיים ווילות עבור לקוחות פרטיים על המגרש שלהם, כחברת ביצוע. מי שבונה איתנו יכול לצרף גם פיקוח של שכינתא, זרוע הניהול והפיקוח של הקבוצה, כך שהביצוע והבקרה עליו נמצאים באותה קבוצה אבל בידיים נפרדות.',
          en: 'Yes. Raita builds private houses and villas for private clients on their own plot, as a construction company. Clients can add supervision by Shechinta, the group\u2019s separate management and supervision arm.',
        },
      },
      {
        q: { he: 'מה צריך כדי להתחיל לבנות בית פרטי?', en: 'What do you need to start building a private house?' },
        a: {
          he: 'מגרש בבעלותכם, תוכניות של אדריכל והיתר בנייה בתוקף, או לפחות תוכניות בשלב מתקדם. בפגישה הראשונה עוברים יחד על התוכניות, המפרט הטכני, לוח הזמנים והיקף העבודה, ורק אחרי זה מגיעה הצעה. אם עוד אין היתר, כדאי לדבר איתנו כבר בשלב התכנון, כי החלטות תכנון משפיעות ישירות על עלות הביצוע.',
          en: 'A plot you own, architect\u2019s plans and a valid building permit, or plans at an advanced stage. In the first meeting we go through the plans, specification, schedule and scope together, and only then send a quote.',
        },
      },
      {
            "q": {
                  "he": "מה כולל שלב הביצוע בפרויקט בנייה?",
                  "en": "What does the execution stage of a construction project include?"
            },
            "a": {
                  "he": "שלב הביצוע כולל את עבודות העפר והביסוס, הקמת השלד, עבודות המעטפת והאיטום, מערכות החשמל, האינסטלציה והמיזוג, עבודות הגמר והפיתוח הסביבתי, עד קבלת טופס 4 ומסירת הדירות. לאורך כל הדרך מתבצעות בדיקות איכות ובקרת התקדמות מול לוחות הזמנים.",
                  "en": "Execution covers earthworks and foundations, the structural frame, envelope and waterproofing, electrical, plumbing and HVAC systems, finishing works and site development, through Form 4 and apartment handover, with ongoing quality checks and schedule control."
            }
      },
      {
            "q": {
                  "he": "מה זה טופס 4?",
                  "en": "What is Form 4?"
            },
            "a": {
                  "he": "טופס 4 הוא אישור אכלוס שמנפיקה הרשות המקומית, המאשר שהמבנה נבנה בהתאם להיתר וראוי לחיבור לתשתיות חשמל, מים וביוב. בלי טופס 4 אי אפשר לאכלס את הבניין כחוק, ולכן קבלתו היא אבן דרך מרכזית בסיום כל פרויקט.",
                  "en": "Form 4 is the occupancy approval issued by the local authority confirming the building matches its permit and can be connected to utilities. Legal occupancy is impossible without it, making it a key project milestone."
            }
      },
      {
            "q": {
                  "he": "איך שומרים על לוחות זמנים בפרויקט בנייה?",
                  "en": "How do you keep a construction project on schedule?"
            },
            "a": {
                  "he": "שמירה על לוח זמנים מתחילה בתכנון ביצוע מפורט לפני עליית הקבלן לשטח, וממשיכה במעקב התקדמות שוטף, תיאום מוקדם של קבלני משנה וחומרים, וטיפול מיידי בחסמים כשהם עוד קטנים. פערים מזוהים מוקדם דרך השוואה שוטפת בין התכנון לביצוע בפועל.",
                  "en": "Staying on schedule starts with detailed execution planning before mobilization and continues with ongoing progress tracking, early coordination of subcontractors and materials, and resolving blockers while they are small."
            }
      },
      {
            "q": {
                  "he": "מה ההבדל בין קבלן ראשי לקבלן משנה?",
                  "en": "What is the difference between a main contractor and a subcontractor?"
            },
            "a": {
                  "he": "הקבלן הראשי אחראי כלפי המזמין על ביצוע הפרויקט כולו: ניהול האתר, לוחות הזמנים, הבטיחות והאיכות. קבלני המשנה מבצעים עבורו עבודות ייעודיות כמו חשמל, אינסטלציה, אלומיניום או גמר, באחריות ובתיאום של הקבלן הראשי.",
                  "en": "The main contractor is responsible to the client for the whole project: site management, schedule, safety and quality. Subcontractors perform specific trades such as electrical, plumbing or finishes under the main contractor's coordination."
            }
      }
],
  },
  {
    slug: 'development',
    // כותרת ותיאור לחיפוש. התווית בתפריט נשארת קצרה, וזו הצורה שגוגל מציג
    seoTitle: 'יזמות נדל"ן בהוד השרון ובאזור המרכז',
    seoDescription: 'קורקוס יזמות מהוד השרון מייזמת פרויקטים למגורים, בתים פרטיים ובנייני בוטיק: מאיתור הקרקע ובדיקת ההיתכנות ועד המסירה. יש לכם קרקע? דברו איתנו.',
    serviceName: 'יזמות נדל"ן למגורים בהוד השרון',
    answer: {
      he: 'קורקוס יזמות היא זרוע הייזום של קבוצת קורקוס, שמשרדה ברחוב הנגר 24 בהוד השרון. היא מייזמת פרויקטים למגורים, בתים פרטיים ובנייני בוטיק, מאיתור הקרקע ובדיקות ההיתכנות, דרך התכנון והרישוי ועד השיווק והמסירה. בין הפרויקטים שלה בהוד השרון: הנרייטה סאלד 22-24, יורדי הים 3 וחנקין 41 במגדיאל. היא עובדת גם עם בעלי קרקע ומגרשים בשרון שמחפשים יזם.',
      link: { to: '/real-estate-guide/yesh-li-migrash', label: 'יש לכם מגרש: לבנות, למכור או לעבוד עם יזם' },
    },
    related: [
      { to: '/villas-sharon', label: 'הפרויקטים שלנו בהוד השרון' },
      { to: '/madrich-yazamim/bdikat-hetkenut-karka', label: 'בדיקת היתכנות לפני רכישת קרקע' },
      { to: '/madrich-yazamim/zchuyot-bniya-ma-baamt-kniten', label: 'זכויות בנייה: מה באמת קניתם' },
      { to: '/madrich-yazamim/doch-efes-kli-haavoda', label: 'דוח אפס: התחשיב לפני העסקה' },
      { to: '/madrich-yazamim/itur-hizdamnut-lifnei-hashuk', label: 'איתור קרקע ועסקאות לפני השוק' },
      { to: '/yazamut-nadlan/betterment-levy-silent-brake', label: 'היטל השבחה' },
      { to: '/madrich-yazamim/iskat-kombinatsia', label: 'עסקת קומבינציה' },
      { to: '/yazamut-nadlan/sikunim-beyazamut-nadlan', label: 'סיכונים ביזמות נדל"ן' },
      { to: '/real-estate-guide/yesh-li-migrash', label: 'יש לכם מגרש? לבנות, למכור או לעבוד עם יזם' },
      { to: '/livy-yazamim', label: 'ליווי אישי ליזמים בתחילת הדרך' },
    ],
    icon: 'building',
    category: null,
    name: { he: 'קורקוס יזמות', en: 'Kurkoos Development' },
    menuTitle: { he: 'יזמות', en: 'Development' },
    hero: {
      title: { he: 'יזמות נדל"ן', en: 'Real-estate development' },
      subtitle: {
        he: 'מאיתור הקרקע ועד מסירת המפתח, יוזמים פרויקטים שמייצרים ערך לרוכשים, לשותפים ולסביבה.',
        en: 'From land acquisition to key handover, initiating projects that create value for buyers, partners and the surroundings.',
      },
      image: '/divisions/humash-22-24.webp',
    },
    intro: {
      he: 'זרוע הייזום של קורקוס היא המנוע שמניע כל פרויקט. אנחנו מאתרים קרקעות והזדמנויות, מובילים תכנון ורישוי מול הרשויות, בונים מבנה פיננסי איתן ומנהלים את הסיכון, ומלווים את הפרויקט מהרעיון הראשוני ועד שהדיירים מקבלים את המפתח. בין הפרויקטים של הקבוצה בהוד השרון: הנרייטה סאלד 22-24, ארבעה בתים דו משפחתיים במערב העיר, יורדי הים 3, שתי וילות בשכונת גרינברג, ובניין הבוטיק חנקין 41 במגדיאל. אנחנו עובדים גם עם בעלי קרקע ומגרשים בשרון שמחפשים יזם. כל יזמה נמדדת בערך האמיתי שהיא מייצרת לכל הצדדים.',
      en: 'The Kurkoos development arm is the engine behind every project. We identify land and opportunities, lead planning and permitting with the authorities, build a solid financial structure and manage risk, guiding each project from the initial idea until residents receive their keys. Every venture is measured by the real value it creates for all sides.',
    },
    why: [
      { icon: 'building', title: { he: 'ראייה אסטרטגית', en: 'Strategic vision' }, desc: { he: 'איתור קרקעות והזדמנויות עם פוטנציאל ערך אמיתי.', en: 'Sourcing land and opportunities with real value potential.' } },
      { icon: 'shield', title: { he: 'איתנות פיננסית', en: 'Financial strength' }, desc: { he: 'מבנה הון יציב, ביטחונות וערבויות מלאות לאורך הפרויקט.', en: 'A stable capital structure, securities and full guarantees throughout.' } },
      { icon: 'check', title: { he: 'תכנון ורישוי', en: 'Planning & permitting' }, desc: { he: 'ניהול מקצועי של הליכים מול רשויות ומוסדות תכנון.', en: 'Professional management of processes with authorities and planning bodies.' } },
      { icon: 'handshake', title: { he: 'שותפות לטווח ארוך', en: 'Long-term partnership' }, desc: { he: 'יחסים הוגנים ושקופים עם בעלי קרקע ושותפים.', en: 'Fair, transparent relationships with landowners and partners.' } },
    ],
    guide: {
      title: { he: 'המדריך ליזמות נדל"ן', en: 'The development guide' },
      desc: { he: 'איך פרויקט נולד, מאיתור הקרקע ועד קבלת ההיתר.', en: 'How a project is born, from land sourcing to building permit.' },
    },
    /* שאלות נפוצות, מוצגות בעמוד ומוזנות ל-Structured Data (FAQPage) */
    faqs: [
      {
        q: { he: 'יש לי מגרש בשרון. איך עובדים עם יזם, ומה חשוב בחוזה?', en: 'I own a plot in the Sharon. How does working with a developer work?' },
        a: {
          he: 'קורקוס יזמות עובדת עם בעלי קרקע ומגרשים בשרון שמחפשים יזם. עבודה עם יזם מתאימה כשהזכויות במגרש גדולות ממה שאתם צריכים. בחוזה העיקר הוא בטוחות שמגינות עליכם עד שתקבלו את התמורה, לוח זמנים עם השלכות לאיחור, הגדרה מדויקת של מה תקבלו, ומה קורה אם הפרויקט נעצר. עורך הדין צריך לייצג רק אתכם.',
          en: 'Kurkoos Development works with plot owners in the Sharon. In the contract the key points are guarantees, a timetable with consequences, exactly what you receive, and what happens if the project stops.',
        },
      },
      {
        q: { he: 'יש לי מגרש, או שאני מחפש מגרש. אפשר לקבל אצלכם גם את הקרקע וגם את הבנייה?', en: 'Can you help with both the land and the building?' },
        a: {
          he: 'כן, בזרועות שונות של אותה קבוצה. קורקוס יזמות עובדת עם בעלי קרקע ומגרשים בשרון שמחפשים יזם, אפיק הנחל, זרוע התיווך, עוסקת במגרשים וקרקעות ומלווה רוכשים, וראיתה בונה בתים פרטיים ווילות על המגרש של הלקוח. כך אפשר לעבור מהקרקע לבנייה בלי להחליף כתובת, מקרקע ועד מסירת מפתח.',
          en: 'Yes, through different arms of the same group: Kurkoos Initiation works with landowners looking for a developer, Afik HaNahal deals in plots and land, and Raita builds private houses on the client\u2019s plot.',
        },
      },
      {
            "q": {
                  "he": "מה עושה חברת יזמות נדל״ן?",
                  "en": "What does a real-estate development company do?"
            },
            "a": {
                  "he": "חברת יזמות נדל״ן מובילה פרויקט מהרעיון ועד המסירה: איתור קרקע ובדיקות היתכנות, תכנון ורישוי מול הרשויות, גיוס מימון וליווי בנקאי, ניהול הביצוע, שיווק ומכירת הדירות ומסירתן לרוכשים. היזם נושא באחריות הכוללת לפרויקט ולתוצאה שלו.",
                  "en": "A developer leads a project from idea to handover: sourcing land and feasibility checks, planning and permits, financing, managing construction, marketing and sales, and delivering to buyers. The developer bears overall responsibility for the project."
            }
      },
      {
            "q": {
                  "he": "מה ההבדל בין יזם לקבלן?",
                  "en": "What is the difference between a developer and a contractor?"
            },
            "a": {
                  "he": "היזם הוא הגורם שמוביל את הפרויקט ונושא באחריות הכוללת: הוא רוכש את הקרקע, מתכנן, מממן, משווק ומוכר. הקבלן הוא הגורם המקצועי שמבצע את עבודות הבנייה בפועל עבור היזם. לעיתים קבוצה אחת מחזיקה בשני הכובעים, כמו קבוצת קורקוס שפועלת גם בייזום וגם בביצוע.",
                  "en": "The developer leads the project and bears overall responsibility: buying the land, planning, financing, marketing and selling. The contractor physically builds it for the developer. Sometimes one group does both, as Kurkoos does with its development and execution arms."
            }
      },
      {
            "q": {
                  "he": "איך מתחיל פרויקט נדל״ן?",
                  "en": "How does a real-estate project begin?"
            },
            "a": {
                  "he": "פרויקט מתחיל באיתור קרקע מתאימה ובבדיקות היתכנות: מצב תכנוני וזכויות בנייה, בדיקות משפטיות של הבעלות, ובדיקה כלכלית שנקראת דוח אפס שמעריכה עלויות, הכנסות ורווחיות. רק אחרי שהבדיקות מאשרות את הכדאיות מתקדמים לרכישה, לתכנון ולרישוי.",
                  "en": "A project starts with sourcing suitable land and feasibility checks: planning status and building rights, legal ownership checks, and a financial appraisal (zero report) estimating costs, revenue and profitability. Only then do purchase, planning and permits proceed."
            }
      },
      {
            "q": {
                  "he": "כמה זמן נמשך פרויקט יזמות למגורים?",
                  "en": "How long does a residential development project take?"
            },
            "a": {
                  "he": "משך הפרויקט משתנה מאוד לפי היקפו ולפי המצב התכנוני של הקרקע. ככלל, שלבי התכנון והרישוי הם לרוב החלק הארוך והפחות צפוי בתהליך, בעוד שהבנייה עצמה נמשכת בדרך כלל שנתיים עד שלוש בפרויקט מגורים טיפוסי. קרקע עם תוכנית מאושרת מקצרת את הדרך משמעותית.",
                  "en": "Duration varies greatly with scope and the land's planning status. Planning and permitting are usually the longest, least predictable part, while construction itself typically takes two to three years for a residential project. Land with an approved plan shortens the path significantly."
            }
      }
],
  },
  {
    slug: 'supervision',
    // השירות ניתן בכל רחבי ישראל (הבעלים, אוקטובר 2026): נכנס ל-areaServed של ה-Service
    nationwide: true,
    // כותרת ותיאור לחיפוש. התווית בתפריט נשארת קצרה, וזו הצורה שגוגל מציג
    seoTitle: 'פיקוח בנייה פרטית וניהול פרויקטים בכל הארץ',
    seoDescription: 'שכינתא, זרוע הפיקוח של קבוצת קורקוס, מפקחת מטעמכם על בניית בית פרטי, וילה או בניין מגורים, בשרון ובכל הארץ: איכות, תקציב ולוח זמנים. דברו עם מפקח.',
    serviceName: 'ניהול ופיקוח בנייה: מפקח בנייה וניהול פרויקט מטעם המזמין',
    answer: {
      he: 'פיקוח בנייה הוא בקרה מקצועית על הבנייה מטעם מי שמזמין אותה: בדיקה שהביצוע תואם לתוכניות, למפרט ולתקנים, בדיקת חשבונות הקבלן לפני תשלום ומעקב אחרי התקציב ולוח הזמנים. שכינתא, זרוע הפיקוח של קבוצת קורקוס מרחוב הנגר 24 בהוד השרון, מפקחת מטעם בעל הבית על בית פרטי, וילה או בניין מגורים, בשרון ובכל רחבי ישראל, גם כשקבלן אחר בונה.',
      link: { to: '/hod-hasharon/bniya-vepikuach', label: 'חברת בנייה ופיקוח בהוד השרון' },
    },
    related: [
      { to: '/hod-hasharon/bniya-vepikuach', label: 'חברת בנייה ופיקוח בהוד השרון' },
      { to: '/bniyat-bayit-prati', label: 'בניית בית פרטי עם פיקוח, בכל הארץ' },
      { to: '/construction-supervision/mefakeach-bniya-bayit-prati', label: 'מפקח בנייה לבית פרטי: מה הוא בודק' },
      { to: '/construction-supervision/protokol-mesira-bayit-prati', label: 'פרוטוקול מסירה לבית פרטי' },
      { to: '/construction-supervision/mechir-pikuach-bniya', label: 'כמה עולה פיקוח בנייה' },
      { to: '/construction-supervision/eich-livchor-mefakeach-bniya', label: 'איך בוחרים מפקח בנייה' },
      { to: '/construction-supervision/bdikat-cheshbonot-kablan', label: 'בדיקת חשבונות קבלן לפני תשלום' },
      { to: '/construction-supervision/nihul-proyekt-bniyat-bayit', label: 'ניהול פרויקט בניית בית פרטי' },
      { to: '/construction-supervision/mefakeach-mul-kablan', label: 'מה עושה מפקח בנייה, ומה עושה הקבלן' },
      { to: '/construction-supervision/pikuach-yetzikat-beton', label: 'פיקוח על יציקת בטון' },
      { to: '/construction-supervision/likuei-itum', label: 'ליקויי איטום ואיך עוצרים אותם' },
      { to: '/construction-supervision/fikuach-al-avodot-gmar', label: 'פיקוח על עבודות גמר' },
      { to: '/constructions/concrete-cube-test-failure-beyetzika', label: 'בדיקת בטון: מה עושים כשהיא נכשלת' },
      { to: '/construction-supervision/construction-supervision-bdek-dira-lifney-mesira', label: 'בדק דירה לפני מסירה' },
      { to: '/construction-supervision/construction-supervision-harigot-taktziv', label: 'חריגות תקציב בבנייה פרטית' },
      { to: '/constructions/kablan-mafteach-o-nihul-atzmi', label: 'קבלן מפתח או ניהול עצמי' },
      { to: '/divisions/execution', label: 'ביצוע ובנייה עם ראיתה' },
      { to: '/shelot-ve-tshuvot', label: 'שאלות ותשובות על פיקוח ובדיקות' },
    ],
    icon: 'shield',
    category: null,
    name: { he: 'שכינתא פיקוח', en: 'Shechinta Supervision' },
    menuTitle: { he: 'פיקוח פרויקטים', en: 'Project supervision' },
    hero: {
      title: { he: 'פיקוח בנייה וניהול פרויקטים', en: 'Construction management & supervision' },
      subtitle: {
        he: 'עיניים מקצועיות על כל פרט, פיקוח הנדסי צמוד שמבטיח איכות, בטיחות ועמידה בתקציב ובזמנים.',
        en: 'Professional eyes on every detail, close engineering supervision that ensures quality, safety, budget and schedule.',
      },
      image: '/execution-gallery/4.jpg',
    },
    intro: {
      he: 'שכינתא, זרוע הניהול והפיקוח של קורקוס גרופ, שומרת שכל פרויקט מבוצע בדיוק כפי שתוכנן. צוות המפקחים שלנו מלווה את הבנייה מההיתר ועד המסירה, בודק איכות וחומרים, מאשר חשבונות קבלן לפי אבני הדרך, מנהל לוחות זמנים ותקציב ואוכף תקני בטיחות. אנחנו מספקים ניהול ופיקוח בנייה לפרויקטים של הקבוצה וללקוחות חיצוניים: יזמים, גופים מוסדיים, בעלי נכסים, ומשפחות שבונות בית פרטי או וילה ורוצות מפקח בנייה מטעמן.',
      en: 'The Shechinta supervision arm ensures every project is executed exactly as planned. Our supervisors accompany construction from permit to handover, checking quality and materials, approving contractor invoices, managing schedule and budget, and enforcing safety standards. We provide supervision for our own projects and for external clients alike: developers, institutional bodies and property owners.',
    },
    why: [
      { icon: 'shield', title: { he: 'פיקוח הנדסי צמוד', en: 'Close engineering oversight' }, desc: { he: 'נוכחות בשטח ובקרה רציפה לאורך כל הבנייה.', en: 'On-site presence and continuous control throughout construction.' } },
      { icon: 'check', title: { he: 'בקרת איכות וחומרים', en: 'Quality & materials control' }, desc: { he: 'בדיקה שיטתית מול המפרט ומול תקני הבנייה.', en: 'Systematic checking against the spec and building standards.' } },
      { icon: 'building', title: { he: 'בקרת תקציב וחשבונות', en: 'Budget & billing control' }, desc: { he: 'אישור חשבונות קבלן ומניעת חריגות תקציב.', en: 'Contractor-invoice approval and prevention of budget overruns.' } },
      { icon: 'crane', title: { he: 'ניהול לוחות זמנים', en: 'Schedule management' }, desc: { he: 'תיאום קבלנים ועמידה באבני הדרך של הפרויקט.', en: 'Contractor coordination and meeting project milestones.' } },
    ],
    guide: {
      title: { he: 'המדריך לפיקוח בנייה', en: 'The construction-supervision guide' },
      desc: { he: 'מה תפקיד המפקח ולמה הוא חוסך לכם זמן וכסף.', en: 'What a supervisor does and why it saves you time and money.' },
    },
    /* שאלות נפוצות, מוצגות בעמוד ומוזנות ל-Structured Data (FAQPage) */
    faqs: [
      {
        /* ספרינט 22: שתי שאלות לפי תקציר ה-AI של גוגל על "פיקוח בנייה פרטית" (docs/seo/serp-briefs-2026-12-20.md).
           מתוך mefakeach-bniya-bayit-prati, mefakeach-mul-kablan, bdikat-cheshbonot-kablan ו-protokol-mesira-bayit-prati. */
        q: { he: 'מה כולל פיקוח בנייה פרטית?', en: 'What does private construction supervision include?' },
        a: {
          he: 'פיקוח בנייה פרטית הוא ליווי מקצועי מטעם בעל הבית, לא מטעם הקבלן. המפקח בודק שהביצוע תואם לתוכניות, למפרט ולתקנים, ובודק בשלבים שאחר כך מתכסים, כמו ברזל לפני יציקה ואיטום לפני כיסוי. הוא בודק כל חשבון של הקבלן לפני תשלום, עוקב אחרי התקציב ולוח הזמנים, ומלווה עד פרוטוקול המסירה.',
          en: 'Private construction supervision is professional oversight on behalf of the owner, not the contractor: checking the work against plans, spec and standards, inspecting stages before they are covered (rebar before a pour, waterproofing before it is closed), checking every contractor bill before payment, tracking budget and schedule, and accompanying the handover protocol.',
        },
      },
      {
        q: { he: 'מה ההבדל בין מפקח בנייה למנהל העבודה של הקבלן?', en: 'How is a construction supervisor different from the contractor\u2019s site manager?' },
        a: {
          he: 'מנהל העבודה של הקבלן אחראי שהעבודה תתבצע, והמפקח אחראי שהיא תתבצע נכון. המפקח עובד עבורכם: הוא לא נותן לקבלנים הוראות עבודה ולא מחליף את מנהל העבודה, אבל הקבלן מקבל תשלום רק על מה שהמפקח אישר שבוצע.',
          en: 'The contractor\u2019s site manager is responsible for the work getting done; the supervisor is responsible for it being done right. The supervisor works for you, does not direct the contractors or replace the site manager, and the contractor is paid only for what the supervisor approved.',
        },
      },
      {
        q: { he: 'מה ההבדל בין פיקוח עליון לפיקוח צמוד?', en: 'What is the difference between periodic and full-time supervision?' },
        a: {
          he: 'בפיקוח עליון המפקח מגיע בשלבים מוגדרים ובודק לפני שממשיכים. בפיקוח צמוד יש נוכחות קבועה באתר, וזה ההבדל הגדול ביותר במחיר. בבית פרטי רבים בוחרים פיקוח בשלבים, בלי לדלג על שלב קריטי: לפני יציקות, באיטום, לפני סגירת קירות ובמסירה.',
          en: 'Periodic supervision checks at defined stages; full-time supervision means a constant presence on site, which is the biggest difference in price.',
        },
      },
      {
        q: { he: 'האם מפקח בנייה חייב להיות מהנדס?', en: 'Does a construction supervisor have to be an engineer?' },
        a: {
          he: 'מי שמגיע לאתר יכול להיות מהנדס אזרחי, הנדסאי בניין או בעל ניסיון בשטח. חשוב לדעת מי בדיוק יעמוד מולכם, ואם הוא מהנדס, לבקש את פרטי הרישום ולבדוק אותם בפנקס המהנדסים והאדריכלים.',
          en: 'The person on site may be a civil engineer, a building technician or an experienced site professional. Ask who exactly, and check any engineer in the official register.',
        },
      },
      {
        q: { he: 'האם צריך מפקח גם כשבונים עם קבלן מפתח?', en: 'Do you need a supervisor with a turnkey contractor?' },
        a: {
          he: 'מומלץ. קבלן מפתח אחראי לבנייה, והמפקח בודק אותה מטעמכם מול התוכנית, התקציב ולוח הזמנים. בקבוצת קורקוס ראיתה בונה כקבלן מפתח ושכינתא מפקחת, בשתי זרועות נפרדות, כך שמי שבונה לא מפקח על עצמו.',
          en: 'Recommended. The turnkey contractor is responsible for the build; the supervisor checks it on your behalf. At Kurkoos Group Raita builds and Shechinta supervises, as separate arms.',
        },
      },
      {
        q: { he: 'מי מבצע פיקוח הנדסי וניהול תקציב על בניית בית פרטי?', en: 'Who provides engineering supervision and budget control for a private house build?' },
        a: {
          he: 'שכינתא, זרוע הניהול והפיקוח של קבוצת קורקוס, מפקחת על בניית בתים פרטיים ווילות מטעם בעל הבית. הפיקוח כולל בדיקות בשלבים שאחר כך מתכסים, כמו ברזל לפני יציקה ואיטום לפני כיסוי, בדיקה של כל חשבון קבלן מול מה שבוצע לפני שהוא משולם, ומעקב שוטף אחרי התקציב ולוח הזמנים עד פרוטוקול המסירה. שכינתא עובדת גם כשקבלן אחר בונה, בהוד השרון ובערי השרון והמרכז.',
          en: 'Shechinta, the management and supervision arm of Kurkoos Group, supervises private houses and villas on the owner\u2019s behalf: critical-stage inspections, checking every contractor bill before payment, and budget and schedule control through handover, also when another contractor builds.',
        },
      },
      {
        q: { he: 'האם קורקוס גרופ מבצעת ניהול ופיקוח על פרויקטים?', en: 'Does Kurkoos Group provide project management and supervision?' },
        a: {
          he: 'כן. שכינתא היא זרוע הניהול והפיקוח של קורקוס גרופ, והיא מנהלת ומפקחת על פרויקטי בנייה מטעם המזמין: בקרת איכות בשלבי הביצוע, בקרת תקציב ולוחות זמנים, בדיקות קבלה וליווי עד המסירה. השירות ניתן גם ללקוחות חיצוניים ולא רק לפרויקטים של הקבוצה.',
          en: 'Yes. Shchinta is the project management and supervision arm of Kurkoos Group, supervising construction projects on behalf of the client: quality control during execution, budget and schedule control, acceptance testing and handover, for external clients as well as the group\u2019s own projects.',
        },
      },

      {
        q: { he: 'האם אפשר לקבל פיקוח על בניית בית פרטי?', en: 'Can I get supervision for building a private house?' },
        a: {
          he: 'כן. שכינתא מפקחת גם על בניית בתים פרטיים ווילות מטעם בעל הבית: בדיקות בשלבים הקריטיים כמו יציקות ואיטום, בדיקת חשבונות הקבלן לפני תשלום, מעקב לוח זמנים, וליווי המסירה עם פרוטוקול מסירה. הפיקוח אפשרי גם כשקבלן אחר בונה את הבית.',
          en: 'Yes. Shechinta also supervises private houses and villas on the owner\u2019s behalf, including when another contractor builds the house.',
        },
      },
      {
        q: { he: 'קבלן מפתח או מפקח בנייה: מה צריך לבית פרטי?', en: 'Turnkey contractor or supervisor for a private house?' },
        a: {
          he: 'הקבלן בונה, והמפקח בודק את הבנייה מטעמכם. אלה שני תפקידים שונים, ובבית פרטי כדאי שיהיו שניהם, כי המפקח הוא זה שמזהה ליקוי כשעוד זול לתקן אותו. בקורקוס גרופ שני התפקידים קיימים באותה קבוצה אבל בזרועות נפרדות: ראיתה בונה ושכינתא מפקחת.',
          en: 'The contractor builds and the supervisor checks the work for you. A private house benefits from both. At Kurkoos Group both exist in separate arms: Raita builds and Shechinta supervises.',
        },
      },
      {
            "q": {
                  "he": "מה עושה מפקח בנייה?",
                  "en": "What does a construction supervisor do?"
            },
            "a": {
                  "he": "מפקח בנייה מבצע בקרה מקצועית על עבודות הבנייה מטעם מזמין העבודה: בודק שהביצוע תואם לתוכניות, למפרט ולתקנים, מאשר שלבי עבודה וחשבונות קבלן, עוקב אחרי לוחות זמנים ומתעד את ההתקדמות. המפקח הוא העיניים המקצועיות של המזמין באתר.",
                  "en": "A construction supervisor professionally controls the works on the client's behalf: verifying execution matches plans, specs and standards, approving work stages and contractor invoices, tracking schedule and documenting progress."
            }
      },
      {
            "q": {
                  "he": "מה כולל פיקוח על פרויקט בנייה?",
                  "en": "What does construction supervision include?"
            },
            "a": {
                  "he": "פיקוח מלא כולל בדיקות איכות בשלבים קריטיים כמו יציקות ואיטום, בקרת התאמה לתוכניות ולהיתר, בדיקת חשבונות חלקיים של הקבלן לפני תשלום, מעקב לוחות זמנים ותקציב, ניהול ישיבות אתר ותיעוד שוטף, וליווי מסירות ובדיקת תיקון ליקויים.",
                  "en": "Full supervision includes quality checks at critical stages such as concrete pours and waterproofing, verifying conformity to plans and permit, reviewing contractor payment applications, schedule and budget tracking, site meetings, documentation and handover support."
            }
      },
      {
            "q": {
                  "he": "למה חשוב פיקוח בנייה מטעם המזמין?",
                  "en": "Why is client-side supervision important?"
            },
            "a": {
                  "he": "בלי גורם מקצועי מטעם המזמין, האינטרס של הקבלן הוא שיקבע בשטח. מפקח עצמאי מזהה ליקויים כשעוד קל וזול לתקן אותם, מוודא שכל שקל בחשבון הקבלן משקף עבודה שבוצעה בפועל, ושומר שהפרויקט יעמוד באיכות, בתקציב ובלוח הזמנים שהוגדרו.",
                  "en": "Without a professional on the client's side, the contractor's interest sets the tone. An independent supervisor catches defects while they are cheap to fix, ensures every invoice reflects work actually done, and protects quality, budget and schedule."
            }
      },
      {
            "q": {
                  "he": "מה ההבדל בין מפקח בנייה למנהל פרויקט?",
                  "en": "What is the difference between a supervisor and a project manager?"
            },
            "a": {
                  "he": "מנהל פרויקט מוביל את הפרויקט כולו מטעם המזמין: תכנון, התקשרויות, תקציב ולוחות זמנים ברמת העל. מפקח הבנייה מתמקד בבקרת הביצוע בשטח: איכות, התאמה לתוכניות ואישור חשבונות. בפרויקטים רבים שני התפקידים משלימים זה את זה, ולעיתים גורם אחד ממלא את שניהם.",
                  "en": "A project manager leads the whole project for the client: planning, contracting, budget and high-level schedule. A supervisor focuses on on-site execution control: quality, conformity and invoice approval. The roles complement each other and are sometimes combined."
            }
      },
      // מחיר הפיקוח: construction-supervision/mechir-pikuach-bniya. בלי סכומים.
      {
        q: { he: 'ממה נקבע מחיר פיקוח בנייה לבית פרטי?', en: 'What determines the price of construction supervision for a private house?' },
        a: {
          he: 'אין מחיר אחד לפיקוח בנייה. המחיר נקבע לפי מודל ההתקשרות (אחוז מעלות הבנייה, ריטיינר חודשי, תשלום לפי ביקור או מחיר קבוע לכל שלב) ולפי היקף הפיקוח שבחוזה: באילו שלבים המפקח מגיע, פיקוח עליון או צמוד, איך נראה הדיווח, והאם בדיקת חשבונות הקבלן לפני תשלום כלולה. משווים הצעות רק אחרי שכל אחת עונה על אותן שאלות בכתב.',
          en: 'There is no single price. It depends on the engagement model (percentage of build cost, monthly retainer, per visit or fixed price per stage) and on the scope in the contract: which stages are inspected, periodic or close supervision, how reporting looks, and whether contractor invoice checks are included. Compare quotes only after each answers the same questions in writing.',
        },
      },
      // אזור הפעילות הארצי: לפי הבעלים (אוקטובר 2026)
      {
        q: { he: 'אתם מפקחים גם על בנייה מחוץ לשרון?', en: 'Do you supervise construction outside the Sharon area?' },
        a: {
          he: 'כן. המשרד של שכינתא נמצא ברחוב הנגר 24 בהוד השרון, והפיקוח ניתן בשרון, במרכז ובכל רחבי ישראל: בית פרטי, וילה או בניין מגורים, גם כשקבלן אחר בונה. בפגישה הראשונה עוברים על התוכניות, שלב הבנייה ולוח הזמנים, ואומרים בכנות אם ואיך הפיקוח אצלכם מתאים לנו.',
          en: 'Yes. Shechinta is based at HaNagar 24, Hod HaSharon, and supervises in the Sharon, the centre and across Israel: private houses, villas or residential buildings, also when another contractor builds.',
        },
      }
],
  },
  {
    slug: 'brokerage',
    // כותרת ותיאור לחיפוש. התווית בתפריט נשארת קצרה, וזו הצורה שגוגל מציג
    seoTitle: 'תיווך נכסים, מגרשים וקרקעות בשרון ובמרכז',
    seoDescription: 'אפיק הנחל, משרד התיווך של קבוצת קורקוס בהוד השרון: קנייה ומכירה של בתים, וילות, דירות, מגרשים וקרקעות, מהערכת השווי ועד החתימה. ספרו לנו על הנכס.',
    serviceName: 'תיווך נדל"ן ושיווק פרויקטים בהוד השרון',
    /* משפט התשובה שפותח את העמוד, מתוך seoDescription, intro ו-hero */
    answer: {
      he: 'אפיק הנחל היא משרד התיווך והשיווק של קבוצת קורקוס, ברחוב הנגר 24 בהוד השרון. היא מלווה קנייה ומכירה של בתים פרטיים, וילות, דירות, מגרשים וקרקעות, ומשווקת את הפרויקטים של הקבוצה ושל לקוחותיה, מהערכת השווי ועד החתימה, בשרון ובמרכז.',
      link: { to: '/migrashim-vekarkaot', label: 'מגרשים וקרקעות: לקנות, לבדוק, לבנות או למכור' },
    },
    related: [
      { to: '/migrashim-vekarkaot', label: 'מגרשים וקרקעות: לקנות, לבדוק, לבנות או למכור' },
      { to: '/real-estate-guide/timchur-dira-lemchira-hamechir-harishon', label: 'תמחור דירה למכירה' },
      { to: '/real-estate-guide/bdikot-lifney-rechishat-dira', label: 'הבדיקות לפני רכישת דירה' },
      { to: '/real-estate-guide/mas-rechisha-madregot', label: 'מס רכישה: המדרגות והפטורים' },
      { to: '/real-estate-guide/bdikot-lifnei-kniyat-migrash', label: 'מה בודקים לפני שקונים מגרש לבית' },
      { to: '/real-estate-guide/yesh-li-migrash', label: 'יש לכם מגרש? לבנות, למכור או לעבוד עם יזם' },
      { to: '/real-estate-guide/iskaot-noflot', label: 'למה עסקאות נופלות ברגע האחרון' },
      { to: '/vilot-lemchira-sharon', label: 'וילות למכירה בשרון' },
      { to: '/villas-sharon', label: 'הפרויקטים בשיווק בהוד השרון' },
    ],
    icon: 'brokerage',
    category: null,
    name: { he: 'אפיק הנחל', en: 'Afik Hanachal' },
    menuTitle: { he: 'תיווך', en: 'Brokerage' },
    hero: {
      title: { he: 'תיווך נדל"ן ושיווק נכסים', en: 'Brokerage & Marketing' },
      subtitle: {
        he: 'מומחים בשיווק בתי יוקרה ואיתור מגרשים וקרקעות בשרון ובמרכז, המלווים אתכם בתהליך הרכישה והמכירה עד למציאת הנכס המדויק עבורכם',
        en: 'Experts in luxury home marketing and sourcing plots and land across the Sharon and central regions, guiding you through buying and selling until we find the exact property for you.',
      },
      image: '/afik-hanahal-cover.webp',
    },
    intro: {
      he: 'אפיק הנחל, משרד התיווך והשיווק של קורקוס בהוד השרון, מחבר בין אנשים לבתים. אנחנו משווקים את הפרויקטים של הקבוצה ושל לקוחותינו, בתים פרטיים, וילות, דירות ומגרשים, מלווים רוכשים ומוכרים לאורך כל העסקה, ומתאימים לכל לקוח את הנכס המדויק לצרכים, לתקציב ולחלום שלו. עם היכרות עמוקה של השוק, שקיפות מלאה ושירות אישי, אנחנו הופכים את אחת ההחלטות הגדולות בחיים לתהליך בטוח ונעים.',
      en: 'The Kurkoos brokerage and marketing arm connects people with homes. We market the group’s projects and our clients’ properties, accompany buyers and sellers throughout the deal, and match each client with the exact property for their needs, budget and dream. With deep market knowledge, full transparency and personal service, we turn one of life’s biggest decisions into a safe, pleasant process.',
    },
    why: [
      { icon: 'handshake', title: { he: 'ליווי אישי לאורך העסקה', en: 'Personal guidance throughout' }, desc: { he: 'מתווך ייעודי שמלווה אתכם מהחיפוש ועד חתימת החוזה.', en: 'A dedicated agent guiding you from search to signing.' } },
      { icon: 'building', title: { he: 'שיווק פרויקטים', en: 'Project marketing' }, desc: { he: 'אסטרטגיית שיווק חכמה שמציגה כל פרויקט במלוא הערך שלו.', en: 'Smart marketing strategy that presents each project at its full value.' } },
      { icon: 'check', title: { he: 'התאמת הנכס המדויק', en: 'The right-fit property' }, desc: { he: 'הבנה עמוקה של הצרכים והתאמה מדויקת מתוך השוק כולו.', en: 'A deep grasp of your needs and a precise match from the whole market.' } },
      { icon: 'shield', title: { he: 'שקיפות וביטחון', en: 'Transparency & confidence' }, desc: { he: 'מידע מלא, מחירים הוגנים וליווי משפטי בכל שלב.', en: 'Full information, fair pricing and legal support at every stage.' } },
    ],
    guide: {
      title: { he: 'המדריך לרוכש ולמוכר', en: 'The buyer & seller guide' },
      desc: { he: 'איך לקנות או למכור נכון, צעד אחר צעד, בלי הפתעות.', en: 'How to buy or sell right, step by step, with no surprises.' },
    },
    /* שאלות נפוצות, מוצגות בעמוד ומוזנות ל-Structured Data (FAQPage) */
    faqs: [
      {
        q: { he: 'אתם עוזרים גם לקנות מגרש לבניית בית פרטי?', en: 'Do you help buy a plot for building a private house?' },
        a: {
          he: 'אפיק הנחל, משרד התיווך של קבוצת קורקוס בהוד השרון, עוסקת גם במגרשים וקרקעות ומלווה רוכשים לאורך העסקה. היתרון הוא שהקבוצה גם בונה: אחרי הרכישה ראיתה יכולה לבנות את הבית על המגרש ושכינתא לפקח על הבנייה. לפני שחותמים על מגרש בודקים טאבו, תוכנית ודוח קרקע, עם עורך דין ואדריכל.',
          en: 'Afik HaNahal, the group\u2019s brokerage office in Hod HaSharon, also deals in plots and land and accompanies buyers. After the purchase, Raita can build the house and Shechinta can supervise.',
        },
      },
      {
            "q": {
                  "he": "מה ההבדל בין תיווך נדל״ן לשיווק פרויקטים?",
                  "en": "What is the difference between brokerage and project marketing?"
            },
            "a": {
                  "he": "תיווך מחבר בין מוכר לקונה בנכס בודד, לרוב יד שנייה, והמתווך מלווה את שני הצדדים עד העסקה. שיווק פרויקטים הוא ליווי מכירות שלם של פרויקט חדש מטעם היזם: אסטרטגיית מחיר, חומרי שיווק, ניהול מכירות וליווי רוכשים. אפיק הנחל, זרוע התיווך והשיווק של קורקוס גרופ, פועלת בשני התחומים.",
                  "en": "Brokerage connects a seller and buyer on a single, usually second-hand property. Project marketing is full sales management of a new project for the developer: pricing strategy, marketing assets, sales and buyer guidance. Afik Hanachal, Kurkoos Group's brokerage arm, does both."
            }
      },
      {
            "q": {
                  "he": "איך קובעים מחיר נכון לדירה לפני מכירה?",
                  "en": "How do you price a home correctly before selling?"
            },
            "a": {
                  "he": "תמחור נכון מבוסס על עסקאות אמת שנסגרו לאחרונה בנכסים דומים באזור, ולא על מחירי פרסום. משקללים את מצב הנכס, הקומה, הכיוונים, החניה והמעלית, ובוחנים את היצע הנכסים המתחרים כרגע בשוק. מחיר פתיחה גבוה מדי מבריח קונים רציניים ומאריך את זמן המכירה.",
                  "en": "Correct pricing relies on recently closed deals for similar properties nearby, not asking prices. Factor in condition, floor, orientation, parking and elevator, and the competing supply. An inflated opening price drives serious buyers away and lengthens the sale."
            }
      },
      {
            "q": {
                  "he": "מה חשוב לדעת לפני חתימה על הסכם בלעדיות?",
                  "en": "What should you know before signing an exclusivity agreement?"
            },
            "a": {
                  "he": "הסכם בלעדיות נותן למתווך אחד את זכות השיווק לתקופה מוגדרת, ובתמורה הוא מחויב לפי החוק לבצע פעולות שיווק מוגדרות. לפני חתימה חשוב לוודא מה תקופת הבלעדיות, אילו פעולות שיווק הובטחו בכתב, ומה גובה דמי התיווך. בלעדיות למתווך שעובד באמת היא כלי שמשרת את המוכר.",
                  "en": "Exclusivity gives one agent the marketing rights for a set period and legally obligates defined marketing actions in return. Before signing, confirm the period, the written marketing commitments and the fee. Exclusivity with an agent who truly works serves the seller."
            }
      },
      {
            "q": {
                  "he": "איך נערכים נכון למכירת דירה?",
                  "en": "How do you prepare to sell a home?"
            },
            "a": {
                  "he": "מתחילים באיסוף המסמכים: נסח טאבו, היתרים ותשריט, ומוודאים שאין חריגות רישום. ממשיכים בהכנת הנכס לצילום ולהצגה, בקביעת מחיר מבוסס נתונים ובבניית תוכנית שיווק. במקביל כדאי לבדוק מראש את היבטי המס של העסקה, ובעיקר מס שבח ופטורים אפשריים.",
                  "en": "Start by collecting documents: title extract, permits and floor plan, and verify there are no registration issues. Prepare the property for photos and viewings, set a data-based price and build a marketing plan. Check the tax side, especially capital-gains exemptions, in advance."
            }
      }
],
  },
]

export function getDivision(slug) {
  return divisions.find((d) => d.slug === slug)
}

export default divisions
