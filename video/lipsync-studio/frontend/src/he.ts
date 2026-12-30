/* The Hebrew of the studio. The server answers in English (its tests and project files depend on it); what it says is turned into Hebrew here. */

/** The ten mouth shapes: a short label for a button, and a colour that white text is readable on (4.5 at least). */
export const SHAPES: Record<string, { label: string; color: string }> = {
  REST: { label: 'סגור', color: '#5a6b76' }, AA: { label: 'אָה', color: '#a93226' }, EE: { label: 'אִי', color: '#96600a' },
  OO: { label: 'אוֹ', color: '#17704a' }, FV: { label: 'ו / פ', color: '#0e6f86' }, MBP: { label: 'ב מ פ', color: '#6a4a9c' },
  L: { label: 'ל ד ת', color: '#a03a72' }, TH: { label: 'לשון', color: '#5f7021' }, SZ: { label: 'ס ש צ', color: '#2f62a8' },
  WQ: { label: 'אוּ', color: '#1c6f6b' }, ORIG: { label: 'מקור', color: '#33454f' },
}
export const shapeLabel = (id: string) => SHAPES[id]?.label ?? id
export const shapeColor = (id: string) => SHAPES[id]?.color ?? '#5a6b76'

export const JOBS: Record<string, string> = {
  analyze: 'ניתוח הסרטון', track: 'זיהוי הפה', preview: 'תצוגה מקדימה', export: 'ייצוא', transcribe: 'תמלול', musetalk: 'MuseTalk',
}

/* longer sentences first: a short one may be a part of them */
const RULES: [RegExp, string | ((...m: string[]) => string)][] = [
  // steps of a job
  [/^reading the video$/, 'קורא את הסרטון'], [/^making the preview copy$/, 'מכין עותק קל לתצוגה'],
  [/^tracking the mouth: frame (\d+)\/(\d+)$/, (_, a, b) => `מזהה את הפה, פריים ${a} מתוך ${b}`], [/^tracking the mouth$/, 'מזהה את הפה'],
  [/^tracking: frame (\d+)\/(\d+)$/, (_, a, b) => `מזהה את הפנים, פריים ${a} מתוך ${b}`],
  [/^optical flow: frame (\d+)\/(\d+)$/, (_, a, b) => `עוקב אחרי המסגרת, פריים ${a} מתוך ${b}`],
  [/^tracking your mouth box with optical flow$/, 'עוקב אחרי המסגרת שסימנתם'],
  [/^looking for mouth shapes in the video$/, 'מחפש צורות פה בסרטון'], [/^listening to the voice$/, 'מנתח את הקריינות'],
  [/^transcribing the Hebrew voice.*$/, 'מתמלל את הקריינות, בפעם הראשונה יורד מודל של כ 1.6GB'],
  [/^preview: frame (\d+)\/(\d+)$/, (_, a, b) => `פריים ${a} מתוך ${b}`], [/^export \(with quality checks\): frame (\d+)\/(\d+)$/, (_, a, b) => `פריים ${a} מתוך ${b}`],
  [/^encoding$/, 'שומר את הסרטון'], [/^MuseTalk running locally$/, 'רץ על המחשב'], [/^checking the result against the original$/, 'משווה למקור'],
  // why a frame stays as it was
  [/^kept: (.+)$/, (_, w) => `נשאר כמו במקור: ${he(w)}`], [/^frame (\d+): (.+)$/, (_, f, w) => `פריים ${f}: ${he(w)}`],
  [/^marked original$/, 'סומן להישאר מקור'], [/^not tracked$|^no mouth tracked$/, 'הפה לא זוהה'], [/^no face found$/, 'לא נמצאו פנים'],
  [/^face too small$/, 'הפנים קטנות מדי'], [/^mouth hidden or unclear.*$/, 'הפה מוסתר או לא ברור'], [/^lost by optical flow$/, 'המעקב אבד'],
  [/^beyond the tracked frames$/, 'מעבר לקטע שנותח'], [/^mouth outside the frame$/, 'הפה מחוץ לתמונה'],
  [/^head turned away from every mouth asset$/, 'הראש מסובב ואין צורת פה מזווית כזאת'], [/^no mouth asset for (\w+)$/, (_, v) => `אין בספרייה צורת פה "${shapeLabel(v)}"`],
  // errors
  [/failed to fetch|networkerror|load failed/i, 'אין חיבור לסטודיו. בודקים שהחלון השחור שלו עדיין פתוח ומרעננים את העמוד'],
  [/^no such project$/, 'הפרויקט לא נמצא'], [/^no voice: .*$/, 'אין קול בסרטון. מוסיפים קובץ קריינות'], [/^no video stream in the file$/, 'הקובץ לא מכיל וידאו'],
  [/^"(\w+)" is still running$/, (_, k) => `עדיין עובד על: ${JOBS[k] ?? k}`], [/^faster-whisper is not installed$/, 'רכיב התמלול לא מותקן'],
  [/^not an image$/, 'הקובץ הוא לא תמונה'], [/^the PNG needs a transparent background.*$/, 'צריך PNG עם רקע שקוף'],
  [/^model .+ is missing.*$/, 'מודל זיהוי הפנים חסר. מריצים שוב את ההתקנה'], [/^no Whisper model could be loaded.*$/, 'מודל התמלול לא נטען. בודקים את החיבור לאינטרנט'],
  [/^ffmpeg failed while writing the video$/, 'שמירת הסרטון נכשלה'], [/^no such (frame|profile)$/, 'לא נמצא'],
  // the quality report
  [/^pixels outside the mouth mask unchanged$/, 'שינויים מחוץ לפה'], [/^every speaking frame edited$/, 'סנכרון ברגעי הדיבור'],
  [/^audio and video lengths match$/, 'אורך הקול מול הסרטון'], [/^no visible flicker$/, 'הבהובים'], [/^measured lip sync.*$/, 'התאמה בין הפה לקול'],
  [/^(\d+) pixels changed outside the mask.*$/, (_, n) => `${n} פיקסלים השתנו מחוץ לפה`],
  [/^(\d+) speaking frames kept original: ?(.*)$/, (_, n, l) => `${n} פריימים של דיבור נשארו כמו במקור${l ? ': ' + l.split(', ').map(x => x.replace(/^(\d+)x (.+)$/, (_m, c, w) => `${he(w)} (${c})`)).join(', ') : ''}`],
  [/^video ([\d.]+) s, voice ([\d.]+) s \((.+) frames apart\)$/, (_, a, b, c) => `סרטון ${a} שניות, קול ${b} שניות${c === 'None' ? '' : `, הפרש של ${c} פריימים`}`],
  [/^(\d+) frames where the edited mouth jumps.*$/, (_, n) => `${n} פריימים שבהם הפה קופץ יותר מבמקור`],
  [/^(-?[\d.]+) after, (-?[\d.]+) before, on (\d+) frames.*$/, (_, a, b, n) => `ציון ${a} אחרי, ${b} לפני, נמדד על ${n} פריימים. ציון טוב הוא 0.6 ומעלה`],
  // engines
  [/^Viseme compositing.*$/, 'החלפת צורות פה (מובנה)'], [/^MuseTalk 1\.5 .*$/, 'MuseTalk 1.5 (לא חובה)'],
  [/^Keeps the original frames.*$/, 'שומר על הפריימים המקוריים ומשנה רק את הפה. מומלץ לדמויות מונפשות'],
  [/^Trained on real faces\..*$/, 'אומן על פנים אמיתיות. בדמויות בסגנון פיקסאר הוא עלול לרכך את העור ולמחוק זיפים'],
  [/^MuseTalk is not installed.*$/, 'לא מותקן'], [/^no Python environment for MuseTalk.*$/, 'סביבת ההרצה שלו חסרה'], [/^MuseTalk v1\.5 weights are missing$/, 'קובצי המודל חסרים'],
  [/^usable: .*$/, 'אפשר להשתמש. משווים לתוצאה של הסטודיו ובוחרים'], [/^use the viseme compositing workflow instead$/, 'עדיף להשתמש בתוצאה של הסטודיו'],
  [/^the lower face lost (\d+%).*$/, (_, n) => `אבדו ${n} מהפרטים בחלק התחתון של הפנים, והדמות נראית אחרת`],
  [/^the face was found on only (\d+%).*$/, (_, n) => `הפנים זוהו רק ב ${n} מהפריימים`], [/^the upper face moved.*$/, 'החלק העליון של הפנים זז'],
  [/^the frame outside the mouth changed.*$/, 'התמונה השתנתה גם מחוץ לפה'],
]

/** Hebrew for a sentence of the server. One that is not known stays as it came: better English than a hidden error. */
export function he(s?: string | null): string {
  if (!s) return ''
  for (const [re, to] of RULES) { const m = re.exec(s); if (m) return typeof to === 'string' ? to : to(...(m as unknown as string[])) }
  return s
}
