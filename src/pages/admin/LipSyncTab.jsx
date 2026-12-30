import './LipSyncTab.css'

/* ============================================================
   סנכרון שפתיים: הכניסה לסטודיו שרץ על המחשב (video/lipsync-studio).
   הסטודיו לא יושב בשרת של האתר: הוא צריך Python, מודלים ומעבד חזק, והסרטונים לא יוצאים מהמחשב.
   לכן הוא נפתח בחלון משלו ולא בתוך העמוד, וה-CSP של האתר נשאר סגור.
   ============================================================ */
const STUDIO_URL = 'http://localhost:8765'
const WIN_NAME = 'kurkoos-lipsync'

const STEPS = [
  { t: 'מעלים סרטון וקריינות', d: 'סרטון MP4 של 5 עד 10 שניות, וקריינות נקייה בלי מוזיקה.' },
  { t: 'בודקים את צורות הפה', d: 'הסטודיו בוחר אותן מהסרטון עצמו. מחליפים את מה שלא מתאים.' },
  { t: 'צופים ומתקנים', d: 'משווים לפני ואחרי, ומשנים צורת פה בלחיצה על ציר הזמן.' },
  { t: 'מייצאים', d: 'מקבלים MP4 עם דוח איכות, מוכן להעלאה לסושיאל.' },
]

export default function LipSyncTab({ onNavigate }) {
  return (
    <div className="ls">
      <section className="ls-main">
        <div>
          <h2>סטודיו סנכרון שפתיים</h2>
          <p>מתאים את הפה של דמות מונפשת לקריינות בעברית. רק הפה משתנה, ושאר התמונה נשאר כמו שהוא.</p>
          <div className="ls-acts">
            <a className="ls-open" href={STUDIO_URL} target={WIN_NAME}>פתיחת הסטודיו</a>
            <button type="button" className="ls-link" onClick={() => onNavigate('videos')}>לסרטונים לסושיאל</button>
          </div>
        </div>
        <div className="ls-start">
          <h3>החלון לא נטען?</h3>
          <p>הסטודיו רץ על המחשב שבו הוא מותקן, וצריך להפעיל אותו קודם. בתיקיית הפרויקט לוחצים פעמיים על הקובץ:</p>
          <code dir="ltr">video\lipsync-studio\start_studio.bat</code>
          <p>הדפדפן נפתח לבד. משאירים את החלון השחור פתוח כל זמן שעובדים. מהטלפון הסטודיו לא זמין.</p>
        </div>
      </section>

      <ol className="ls-steps" aria-label="איך עובדים">
        {STEPS.map((s, i) => <li key={s.t}><span aria-hidden="true">{i + 1}</span><h3>{s.t}</h3><p>{s.d}</p></li>)}
      </ol>

      <section className="ls-tips">
        <h3>מה נותן תוצאה טובה</h3>
        <ul>
          <li>פנים מקרוב ומלפנים. פנים קטנות או בפרופיל לרוב לא מזוהות.</li>
          <li>סרטון שבו הדמות גם פותחת וגם סוגרת את הפה, כי צורות הפה נלקחות ממנו.</li>
          <li>אם הפה לא מזוהה, מציירים סביבו מסגרת והסטודיו עוקב אחריה.</li>
        </ul>
      </section>
    </div>
  )
}
