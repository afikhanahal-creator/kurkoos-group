/* What the numbers of "דירוגים בגוגל" mean, in plain words (owner, 2027-01-02: "explain what every number says, so that we can decide").
   Every sentence is worked out from the report itself: what it is, what it says now, and what to do about it. Nothing is promised and nothing is guessed */
const n0 = (v) => Math.round(v).toLocaleString('he-IL'), d1 = (v) => (Math.round(v * 10) / 10).toLocaleString('he-IL')
const pageOf = (p) => Math.max(1, Math.ceil(Math.round(p) / 10)), PAGE = ['', 'העמוד הראשון', 'העמוד השני', 'העמוד השלישי', 'העמוד הרביעי']
const pageName = (p) => PAGE[pageOf(p)] || `עמוד ${pageOf(p)}`
const move = (a, b, word) => (b == null ? '' : Math.round(a) === Math.round(b) ? ' אותו מספר כמו בתקופה הקודמת.' : ` ${n0(Math.abs(a - b))} ${a > b ? 'יותר' : 'פחות'} ${word}מבתקופה הקודמת.`)

export function explain(D) {
  const c = D.totals.cur, p = D.totals.prev, days = D.days || D.series.length || 28, perDay = c.clicks / days, one = c.clicks ? c.impressions / c.clicks : null
  const grew = p && c.impressions > p.impressions * 1.1, lessCtr = p && c.ctr < p.ctr * 0.95
  return {
    clicks: { what: 'כל קליק הוא כניסה לאתר מתוצאות החיפוש של גוגל. זה המספר שהכי קרוב לפניות.',
      now: c.clicks ? `${n0(c.clicks)} כניסות ב-${days} ימים, ${perDay >= 1 ? `בערך ${n0(perDay)} ביום` : 'פחות מאחת ביום'}.${move(c.clicks, p?.clicks, '')}` : 'בתקופה הזו עוד לא נכנסו מגוגל.',
      act: p && c.clicks < p.clicks * 0.9 ? 'יש ירידה. בודקים ב"חיפושים" מה ירד, ומעדכנים קודם את העמוד הזה.' : 'כדי להגדיל: קודם חיפושים שכבר קרובים לעמוד הראשון, ואחר כך כותרות שרואים ולא לוחצים עליהן.' },
    impressions: { what: 'כמה פעמים קישור לאתר הופיע בתוצאות החיפוש. גם אם האדם לא גלל עד אליו ולא שם לב.',
      now: one ? `מכל ${n0(one)} הופעות יוצאת כניסה אחת.${move(c.impressions, p?.impressions, 'הופעות ')}` : `${n0(c.impressions)} הופעות, ועוד בלי כניסות.`,
      act: grew ? 'גוגל מציג את האתר ביותר חיפושים. השלב הבא הוא לעלות בהם במקום, כי רק אז לוחצים.' : 'כדי להגדיל: עמודים שעונים על שאלות שעוד אין להן תשובה באתר.' },
    ctr: { what: 'מתוך כל ההופעות, בכמה מהן לחצו על האתר.',
      now: c.ctr ? `מכל 100 הופעות, ${c.ctr * 100 >= 1 ? `בערך ${d1(c.ctr * 100)}` : 'פחות מאחת'} הופכות לכניסה.` : 'עוד אין כניסות, ולכן אין מה לחשב.',
      act: grew && lessCtr ? 'ירד כי ההופעות גדלו מהר יותר מהכניסות. כך קורה כשנוספים חיפושים שבהם האתר עוד נמוך, וזו לא בהכרח בעיה.' : 'מי שנמצא בעמוד הראשון ולא לוחצים עליו צריך כותרת טובה יותר. הרשימה ב"חיפושים", תחת "רואים ולא לוחצים".' },
    position: { what: 'המקום הממוצע בכל החיפושים יחד. 1 הוא הראשון, ומ-11 מתחיל העמוד השני. מספר נמוך הוא טוב.',
      now: c.position ? `${d1(c.position)} הוא אזור ${pageName(c.position)}.${p?.position ? (Math.abs(p.position - c.position) < 0.1 ? ' בלי שינוי.' : ` ${c.position < p.position ? 'השתפר' : 'ירד'} ב-${d1(Math.abs(p.position - c.position))} מקומות.`) : ''}` : 'עוד אין מיקום לחשב.',
      act: 'זה ממוצע, וחיפושים שוליים מושכים אותו למטה. לא מחליטים לפיו: מסתכלים על חיפוש אחד, כמו "בניית וילה", ועל המקום שלו.' },
    bands: 'רוב הכניסות מגיעות מהעמוד הראשון. לכן המטרה היא להעביר חיפושים מהקבוצה השלישית לשנייה, ולא להוסיף עוד חיפושים רחוקים.',
    split: 'מי שמחפש את השם כבר מכיר אתכם. מי שמחפש שירות הוא לקוח חדש, ושם הקידום עובד. זה המספר שצריך לגדול.',
  }
}
/** The screen in three sentences at most: what is good, what holds it back, and where to start. view: which part of the screen shows it */
export function brief(D) {
  const c = D.totals.cur, p = D.totals.prev, out = [], up = p?.clicks ? (c.clicks - p.clicks) / p.clicks : null
  if (up != null) out.push(Math.abs(up) < 0.05 ? { t: 'יציב', s: `נכנסו מגוגל ${n0(c.clicks)} פעמים, כמו בתקופה הקודמת.` } : { t: up > 0 ? 'בצמיחה' : 'בירידה', s: `נכנסו מגוגל ${n0(c.clicks)} פעמים, לעומת ${n0(p.clicks)} בתקופה הקודמת.` })
  else out.push({ t: 'התחלה', s: `נכנסו מגוגל ${n0(c.clicks)} פעמים. עוד אין תקופה קודמת להשוות אליה.` })
  const all = D.firstPage.all, far = all - D.firstPage.cur; if (all) out.push({ t: 'מה עוצר', s: far / all >= 0.5 ? `ב-${n0(far)} מתוך ${n0(all)} חיפושים האתר נמצא אחרי העמוד הראשון, ושם כמעט לא לוחצים.` : `ב-${n0(D.firstPage.cur)} מתוך ${n0(all)} חיפושים האתר כבר בעמוד הראשון. עכשיו עובדים על המקום בתוכו.` })
  // the same number the ruler points at: places 11 to 15
  const P = D.bands?.places, near = P ? P.slice(10, 15).reduce((a, b) => a + b, 0) : D.near.length, un = D.unclicked.length; if (near || un) out.push({ t: 'איפה מתחילים', s: near ? `${near === 1 ? 'חיפוש אחד נמצא' : `${n0(near)} חיפושים נמצאים`} ממש מתחת לעמוד הראשון, במקומות 11 עד 15. זה המקום שבו עבודה קטנה יכולה להביא הכי הרבה.` : `${un === 1 ? 'חיפוש אחד' : `${n0(un)} חיפושים`} בעמוד הראשון כמעט בלי קליקים. מתחילים מהכותרות שלהם.`, view: 'plan' })
  return out
}
