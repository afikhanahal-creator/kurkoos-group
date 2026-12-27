/* A document an owner sent or forwarded to a finance mailbox came in (owner, 2026-12-23: "when Yaakov sends a document and it goes
   into the system, send a tidy message from Afik Hanahal's number so everyone knows"). The same wording the WhatsApp intake answers
   with, sent from the connected line (sendText, so it goes out whether or not the automatic replies are on) to the team's numbers:
   fin_settings.owner_mail_notice = { senders: [fin_whatsapp_senders ids] } when set, else the registered numbers of the active
   admins. Once per document (the audit trail is the memory of "once"). */
import { sb, one, audit, patch, insert } from './db.js'
import { money as _m } from './format-server.js'

const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || ''

/* the text alone (pure, tested in scripts/finance-forward-tests.mjs) */
export function ownerNoticeText({ by = '', forwarded = false, supplier = '', total = null, currency = 'ILS', company = '', subject = '', link = '', unclear = false }) {
  const who = by ? `מ${by.startsWith('ה') ? by.slice(1) : by}` : ''
  const head = `מסמך חדש ${forwarded ? 'הועבר' : 'נשלח'} במייל${who ? ` ${who}` : ''} ונקלט במערכת.`
  if (unclear) return `${head}\nלא הצלחנו לקרוא את כל הפרטים, והמסמך ממתין לבדיקה.${subject ? `\n\nנושא: ${subject}` : ''}${link ? `\n${link}` : ''}`
  return `${head}\n\nספק: ${supplier}\nסכום: ${_m(total)}${currency && currency !== 'ILS' ? ` ${currency}` : ''}${company ? `\nחברה: ${company}` : ''}\n\nאפשר לצפות בו ב-Kurkoos Finance.${link ? `\n${link}` : ''}`
}

/* Who gets the notice: the numbers chosen on the "מספרי WhatsApp" screen (fin_settings.owner_mail_notice.senders), or, until anyone
   chose, the registered numbers of the active admins. { senders: [{ id, phone }], explicit } */
export async function noticeRecipients() {
  const setting = await one('fin_settings?key=eq.owner_mail_notice&select=value').catch(() => null)
  const ids = Array.isArray(setting?.value?.senders) ? setting.value.senders.filter((x) => /^[0-9a-f-]{36}$/i.test(x)) : null
  if (ids) return { explicit: true, senders: ids.length ? ((await sb(`fin_whatsapp_senders?id=in.(${ids.join(',')})&active=is.true&select=id,phone`).catch(() => [])) || []) : [] }
  const admins = ((await sb('fin_members?role=eq.admin&active=is.true&user_id=not.is.null&select=user_id').catch(() => [])) || []).map((r) => r.user_id)
  return { explicit: false, senders: admins.length ? ((await sb(`fin_whatsapp_senders?user_id=in.(${admins.join(',')})&active=is.true&select=id,phone`).catch(() => [])) || []) : [] }
}
/* the screen's choice, kept as the full list (a number not on it gets nothing) */
export async function setNoticeRecipients(ids, user) {
  const clean = [...new Set((Array.isArray(ids) ? ids : []).filter((x) => /^[0-9a-f-]{36}$/i.test(String(x))))].slice(0, 30)
  const known = clean.length ? ((await sb(`fin_whatsapp_senders?id=in.(${clean.join(',')})&select=id`)) || []).map((r) => r.id) : []
  const at = { value: { senders: known }, updated_at: new Date().toISOString() }
  const done = await patch('fin_settings?key=eq.owner_mail_notice', at).catch(() => null)
  if (!done || (Array.isArray(done) && !done.length)) await insert('fin_settings', { key: 'owner_mail_notice', ...at })
  await audit('settings', 'owner_mail_notice', 'notice_recipients', { senders: known.length }, user).catch(() => {})
  return noticeRecipients()
}

/* doc: the stored row; byAddr: the owner's address (who sent or forwarded it); forwarded: true for a forward */
export async function notifyOwnerMailDocument(doc, { byAddr, forwarded = false } = {}) {
  if (!doc?.id || !byAddr) return { sent: 0, reason: 'nothing' }
  if (await one(`fin_audit?entity_id=eq.${doc.id}&action=eq.owner_mail_notice&select=id`).catch(() => null)) return { sent: 0, reason: 'already' }
  const member = await one(`fin_members?email=ilike.${encodeURIComponent(byAddr)}&active=is.true&select=full_name`).catch(() => null)
  const { senders } = await noticeRecipients()
  const phones = [...new Set(senders.map((s) => String(s.phone || '').replace(/\D/g, '')).filter((p) => /^\d{9,15}$/.test(p)))]
  if (!phones.length) return { sent: 0, reason: 'no_recipients' }
  const company = doc.business_id ? (await one(`fin_businesses?id=eq.${doc.business_id}&select=name`).catch(() => null))?.name : ''
  const site = String(process.env.SITE_URL || '').replace(/\/$/, '')
  const text = ownerNoticeText({
    by: firstName(member?.full_name), forwarded, supplier: doc.supplier_name || '', total: doc.total_amount, currency: doc.currency || 'ILS',
    company: company || '', subject: doc.email_subject || '', link: site ? `${site}/admin/finance/documents/${doc.id}` : '',
    unclear: doc.status === 'failed' || !doc.supplier_name || doc.total_amount == null,
  })
  const { sendText } = await import('./whatsapp.js')
  let sent = 0
  for (const p of phones) if ((await sendText(p, text).catch(() => ({ ok: false }))).ok) sent++
  if (sent) await audit('document', doc.id, 'owner_mail_notice', { to: phones.map((p) => `…${p.slice(-4)}`), by: byAddr }, { email: 'agent' }).catch(() => {})
  return { sent, reason: sent ? 'sent' : 'failed' }
}
