/* The words and the mail that go out with the link of the academy. A personal set-password link goes only to its student; the general link is /academy */
export const HOME = 'https://www.kurkoos-group.co.il/academy', COVER = 'https://www.kurkoos-group.co.il/academy-icons/cover.jpg?v=1'
const h = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const inviteText = ({ name, url } = {}) => (url
  ? `שלום ${name.split(' ')[0]},\nהגישה שלך ל-Kurkoos Academy, תוכנית הליווי ליזמי נדל"ן, מוכנה.\n\nכאן בוחרים סיסמה ונכנסים. הקישור אישי, ופעיל 3 ימים:\n${url}`
  : `Kurkoos Academy, תוכנית הליווי ליזמי נדל"ן של קבוצת קורקוס.\nשיעורים אינטראקטיביים, כלים לעבודה ותיק עסקה אישי.\n\n${HOME}`)
export const inviteSubject = (p) => (p?.url ? 'הגישה שלך ל-Kurkoos Academy' : 'Kurkoos Academy: ליווי יזמי נדל"ן')
/** Mail programs do not draw a picture for a link, so the picture is part of the mail. Tables and inline styles, because that is what they read */
export function inviteMail({ name, url } = {}) {
  const to = url || HOME, btn = url ? 'בחירת סיסמה וכניסה' : 'כניסה לאקדמיה'
  return `<table dir="rtl" role="presentation" cellpadding="0" cellspacing="0" width="600" style="width:100%;max-width:600px;border-collapse:collapse;font-family:Arial,sans-serif;color:#12202b;text-align:right"><tr><td><a href="${h(to)}"><img src="${COVER}" width="600" alt="Kurkoos Academy, ליווי יזמי נדל&quot;ן" style="display:block;width:100%;height:auto;border:0"></a></td></tr><tr><td style="padding:26px 24px;background:#ffffff;border:1px solid #d3dde4;border-top:0"><p style="margin:0 0 12px;font-size:20px;font-weight:bold;color:#07293a">${url ? `שלום ${h(name.split(' ')[0])}, הגישה שלך מוכנה` : 'ליווי יזמי נדל&quot;ן'}</p><p style="margin:0 0 20px;font-size:16px;line-height:1.6">${url ? 'בוחרים סיסמה פעם אחת, ומתחילים מהפרק הראשון. הקישור אישי, ופעיל 3 ימים.' : 'שיעורים אינטראקטיביים, כלים לעבודה ותיק עסקה אישי. בונים יזם, קומה אחרי קומה.'}</p><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#105572;border-radius:8px"><a href="${h(to)}" style="display:inline-block;padding:14px 26px;font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none">${btn}</a></td></tr></table></td></tr><tr><td style="padding:14px 24px;font-size:12px;color:#51606d">קבוצת קורקוס. כל הזכויות שמורות</td></tr></table>`
}
