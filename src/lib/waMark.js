/* כל הודעה שנפתחת מכפתור וואטסאפ באתר אומרת שהגיעה מהאתר. לפי המשפט הזה מערכת אפיק הנחל, שמחזיקה את הקו, מזהה פנייה של קורקוס:
   היא עונה בכפתורים ומכניסה אותה ללוח הלידים (server/wa-lead.js). בלי המשפט הפנייה נראית כמו כל שיחה אחרת. */
export const WA_MARK = 'הגעתי דרך האתר של קבוצת קורקוס'
const HAS = /(?:באתר|מהאתר|דרך האתר)\s+של\s+(?:קבוצת\s+)?קורקוס|Kurkoos Group website/i
export function withMark(text) {
  const t = String(text || '').trim()
  return !t ? `שלום, ${WA_MARK}.` : HAS.test(t) ? t : `${t} (${WA_MARK})`
}
/** What the person said beyond the mark, for the leads board; '' when it is only the opening line of the button */
export const withoutMark = (text) => {
  const t = String(text || '').replace(`(${WA_MARK})`, '').replace(/\s+/g, ' ').trim()
  return /^שלום, הגעתי דרך האתר של קבוצת קורקוס( וברצוני ליצור קשר)?\.?$/.test(t) ? '' : t
}
