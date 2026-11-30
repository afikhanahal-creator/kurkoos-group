// The invitation to Kurkoos Finance, sent by the system itself through Resend (not by Supabase Auth's built-in mail,
// which delivers only to members of the Supabase project team and drops every other address without an error:
// an invitation to yaacov.kurkus@gmail.com on 2026-11-30 "went out" and never arrived).
// The server asks Supabase for the sign-in link (admin/generate_link) and mails it in this template.
// Every cell carries dir="rtl" and text-align:right of its own: Gmail and Outlook drop <body> styles.
import { env } from './env.js'
import { resendPost } from './http.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const INVITE_SUBJECT = 'הוזמנתם ל-Kurkoos Finance, מערכת הכספים של קבוצת קורקוס'
export const ADDED_SUBJECT = 'נוספתם ל-Kurkoos Finance, מערכת הכספים של קבוצת קורקוס'

/* existing = the person already has a password: the button opens the sign-in page and step 2 is "your password" */
export function inviteHtml({ name = '', email, link, existing = false }) {
  const greet = name ? esc(name) : ''
  let html = `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>הוזמנתם ל-Kurkoos Finance</title>
</head>
<body style="margin:0;padding:0;background:#eef1f4;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef1f4;">
  <tr><td align="center" style="padding:32px 14px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:16px;border:1px solid #dde3e9;">

      <!-- the letterhead -->
      <tr><td dir="rtl" style="background:#07293a;border-radius:16px 16px 0 0;padding:26px 32px;text-align:right;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td dir="rtl" valign="middle" style="text-align:right;font-family:Arial,Helvetica,sans-serif;">
            <div style="font-size:21px;line-height:26px;font-weight:bold;color:#ffffff;">Kurkoos Finance</div>
            <div style="font-size:14px;line-height:20px;color:#b9d0dc;padding-top:2px;">מערכת הכספים של קבוצת קורקוס</div>
          </td>
          <td width="64" valign="middle" style="text-align:left;"><img src="https://www.kurkoos-group.co.il/finance/email-logo-white.png" width="44" height="52" alt="קבוצת קורקוס" style="display:block;border:0;"></td>
        </tr></table>
      </td></tr>

      <!-- the greeting and what this is -->
      <tr><td dir="rtl" style="padding:34px 32px 6px;text-align:right;font-family:Arial,Helvetica,sans-serif;color:#1f2a33;">
        <div style="font-size:24px;line-height:32px;font-weight:bold;color:#07293a;">שלום ${greet},</div>
        <div style="font-size:16px;line-height:26px;padding-top:10px;color:#3a4651;">הוזמנתם להצטרף למערכת הכספים של קבוצת קורקוס. כאן מרוכזות כל החשבוניות והקבלות של הקבוצה, במקום אחד.</div>
      </td></tr>

      <!-- the one action -->
      <tr><td align="center" style="padding:26px 32px 8px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td align="center" bgcolor="#105572" style="border-radius:10px;">
            <a href="${esc(link)}" target="_blank" style="display:inline-block;padding:16px 44px;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:22px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:10px;">כניסה למערכת</a>
          </td>
        </tr></table>
      </td></tr>
      <tr><td dir="rtl" align="center" style="padding:6px 32px 0;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b7680;">הקישור אישי, ובתוקף 24 שעות</td></tr>

      <!-- three steps -->
      <tr><td dir="rtl" style="padding:30px 32px 4px;text-align:right;font-family:Arial,Helvetica,sans-serif;">
        <div style="font-size:15px;line-height:22px;font-weight:bold;color:#07293a;padding-bottom:12px;">איך מתחברים, בשלושה צעדים</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td width="34" valign="top" style="padding:0 0 14px;"><div style="width:26px;height:26px;border-radius:13px;background:#e3eef3;color:#105572;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:26px;font-weight:bold;text-align:center;">1</div></td>
            <td dir="rtl" valign="top" style="padding:2px 0 14px;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#1f2a33;">לוחצים על <b>כניסה למערכת</b>.</td>
          </tr>
          <tr>
            <td width="34" valign="top" style="padding:0 0 14px;"><div style="width:26px;height:26px;border-radius:13px;background:#e3eef3;color:#105572;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:26px;font-weight:bold;text-align:center;">2</div></td>
            <td dir="rtl" valign="top" style="padding:2px 0 14px;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#1f2a33;">בוחרים סיסמה, לפחות 10 תווים.</td>
          </tr>
          <tr>
            <td width="34" valign="top" style="padding:0 0 4px;"><div style="width:26px;height:26px;border-radius:13px;background:#e3eef3;color:#105572;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:26px;font-weight:bold;text-align:center;">3</div></td>
            <td dir="rtl" valign="top" style="padding:2px 0 4px;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#1f2a33;">מהפעם הבאה נכנסים עם המייל והסיסמה בכתובת:<br><a href="https://www.kurkoos-group.co.il/admin/finance" style="color:#105572;font-weight:bold;text-decoration:none;white-space:nowrap;" dir="ltr">kurkoos-group.co.il/admin/finance</a></td>
          </tr>
        </table>
      </td></tr>

      <!-- the account -->
      <tr><td dir="rtl" style="padding:22px 32px 0;text-align:right;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f7f9;border-radius:10px;"><tr>
          <td dir="rtl" style="padding:14px 18px;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#3a4651;">
            המשתמש שלכם<br><span dir="ltr" style="font-weight:bold;color:#07293a;font-size:15px;white-space:nowrap;">${esc(email)}</span>
          </td>
        </tr></table>
      </td></tr>

      <!-- if the button does not open -->
      <tr><td dir="rtl" style="padding:22px 32px 0;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b7680;">
        הכפתור לא נפתח? מעתיקים את הקישור הזה לדפדפן:<br>
        <a href="${esc(link)}" dir="ltr" style="color:#105572;word-break:break-all;">${esc(link)}</a>
      </td></tr>

      <!-- the footer -->
      <tr><td dir="rtl" style="padding:28px 32px 26px;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:19px;color:#8a949c;">
        <div style="border-top:1px solid #e6ebef;padding-top:16px;">לא ציפיתם להזמנה? אפשר להתעלם מהמייל, ושום חשבון לא ייפתח.<br>קבוצת קורקוס · הנגר 24, הוד השרון</div>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`
  if (!greet) html = html.replace('שלום ,', 'שלום,')
  if (existing) {
    html = html.replace('הקישור אישי, ובתוקף 24 שעות', 'נכנסים עם המייל והסיסמה שכבר יש לכם')
      .replace('בוחרים סיסמה, לפחות 10 תווים.', 'נכנסים עם המייל והסיסמה שלכם.')
      .replace('הוזמנתם להצטרף', 'נוספתם')
  }
  return html
}

const auth = (path, init = {}) => fetch(`${env.sbUrl()}/auth/v1/${path}`, { ...init, headers: { apikey: env.sbKey(), Authorization: `Bearer ${env.sbKey()}`, 'Content-Type': 'application/json' } })

/* Returns { uid, emailed, existing, error }. Without RESEND_API_KEY it falls back to Supabase's own invitation. */
export async function sendInvite({ email, fullName = '', redirectTo }) {
  if (!process.env.RESEND_API_KEY) {
    const r = await auth(`invite?redirect_to=${encodeURIComponent(redirectTo)}`, { method: 'POST', body: JSON.stringify({ email, data: { full_name: fullName } }) })
    const d = await r.json().catch(() => ({}))
    if (r.ok) return { uid: d.id, emailed: true, existing: false, via: 'supabase' }
    return { uid: await findUser(email), emailed: false, existing: true, error: d.msg || d.message, via: 'supabase' }
  }
  // a new person, or one invited before who never chose a password: an invitation link (it signs them in once)
  const r = await auth('admin/generate_link', { method: 'POST', body: JSON.stringify({ type: 'invite', email, data: { full_name: fullName }, redirect_to: redirectTo }) })
  const d = await r.json().catch(() => ({}))
  let uid; let link; let existing = false
  if (r.ok) {
    uid = d.id || d.user?.id
    link = d.action_link || d.properties?.action_link
  } else {
    // already has a confirmed account and a password: tell them they were added, with the sign-in page
    uid = await findUser(email)
    if (!uid) return { uid: null, emailed: false, existing: false, error: d.msg || d.message || d.error_description || 'ההזמנה נכשלה' }
    existing = true; link = redirectTo
  }
  if (!link) return { uid, emailed: false, existing, error: 'לא התקבל קישור כניסה' }
  const m = await resendPost({ to: [email], subject: existing ? ADDED_SUBJECT : INVITE_SUBJECT, html: inviteHtml({ name: fullName, email, link, existing }) }, 20_000)
  if (!m.ok) return { uid, emailed: false, existing, error: `שליחת המייל נכשלה (${m.status}): ${(await m.text().catch(() => '')).slice(0, 160)}` }
  return { uid, emailed: true, existing, via: 'resend' }
}

async function findUser(email) {
  for (let page = 1; page <= 20; page++) {
    const list = await auth(`admin/users?per_page=200&page=${page}`, { method: 'GET' }).then((x) => x.json()).catch(() => ({}))
    const users = list.users || []
    const hit = users.find((u) => String(u.email).toLowerCase() === email)
    if (hit) return hit.id
    if (users.length < 200) return null
  }
  return null
}
