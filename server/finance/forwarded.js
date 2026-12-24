/* An email someone forwarded to a finance mailbox (owner, 2026-12-23: Yaakov forwards supplier documents to afik.hanahal@gmail.com
   before his own mailbox is connected). The forward's own sender, subject and date are the person who forwarded it; the document's
   are in the forwarded header inside the body ("---------- Forwarded message ---------", "מאת:", "Date:"). Read naively, every
   forwarded invoice looked like Yaakov's (supplier memory, the date of the forward, and a forwarder whose skipped mails make him a
   "noise sender"). forwardInfo() finds the original sender, subject and date; the pipeline then reads the email as the supplier's,
   and keeps who forwarded it. Pure: no network, tested in scripts/finance-forward-tests.mjs. */

const SUBJECT_FWD = /^\s*(?:(?:fwd?|fw|הועבר|העברה|tr|wg|rv)\s*:\s*)+/i
const MARKERS = [
  /-{2,}\s*forwarded message\s*-{2,}/i,
  /begin forwarded message\s*:/i,
  /-{2,}\s*original message\s*-{2,}/i,
  /-{2,}\s*הודעה (?:שהועברה|מקורית)\s*-{2,}/,
  /-{2,}\s*(?:mensaje reenviado|message transféré)\s*-{2,}/i,
]
const FIELD = {
  from: /^(?:from|מאת|von|de)\s*:\s*(.+)$/i,
  date: /^(?:date|sent|תאריך|נשלח|datum|fecha)\s*:\s*(.+)$/i,
  subject: /^(?:subject|נושא|betreff|asunto|objet)\s*:\s*(.+)$/i,
}
const HEB_MONTH = { ינואר: 0, פברואר: 1, מרץ: 2, מרס: 2, אפריל: 3, מאי: 4, יוני: 5, יולי: 6, אוגוסט: 7, ספטמבר: 8, אוקטובר: 9, נובמבר: 10, דצמבר: 11 }
const EN_MONTH = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }

export const addrOf = (from) => (String(from || '').match(/<([^>]+)>/)?.[1] || String(from || '').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] || '').trim().toLowerCase()

const textOf = (msg) => {
  if (msg?.text && String(msg.text).trim()) return String(msg.text)
  return String(msg?.html || '')
    .replace(/<(?:br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
}

/* "Tue, 16 Dec 2026 at 10:02", "16 Dec 2026, 10:02", "יום ג׳, 16 בדצמ׳ 2026 ב-10:02", "16.12.2026 10:02", an RFC date.
   Hours are read as Israel time when no zone is given (a Hebrew or Israeli mail client writes local time). Returns ISO or null. */
export function parseForwardDate(s) {
  const t = String(s || '').replace(/\u200f|\u200e/g, '').trim()
  if (!t) return null
  const hm = t.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|AM|PM)?/)
  let h = hm ? Number(hm[1]) : 12, m = hm ? Number(hm[2]) : 0
  if (hm?.[3]) { const pm = /pm/i.test(hm[3]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0 }
  // a zone is "GMT+2", "UTC+02:00" or an RFC "+0200" after a space; "ב-10:02" (a Hebrew "at") is not a zone
  const z = t.match(/(?:GMT|UTC)\s*([+-])(\d{1,2})(?::?(\d{2}))?\b/) || t.match(/\s([+-])(\d{2})(\d{2})\b/)
  const zone = z && [z[0], z[1], z[2].padStart(2, '0'), z[3] || '00']
  const build = (y, mo, d) => {
    if (!(y > 1990 && y < 2100 && mo >= 0 && mo < 12 && d >= 1 && d <= 31)) return null
    let off
    if (zone) off = (zone[1] === '-' ? -1 : 1) * (Number(zone[2]) * 60 + Number(zone[3]))
    else { // Israel: +2 in winter, +3 from the Friday before the last Sunday of March to the last Sunday of October
      const lastSun = (mon) => { const x = new Date(Date.UTC(y, mon + 1, 0)); return x.getUTCDate() - x.getUTCDay() }
      const day = Date.UTC(y, mo, d)
      off = day >= Date.UTC(y, 2, lastSun(2) - 2) && day < Date.UTC(y, 9, lastSun(9)) ? 180 : 120
    }
    const iso = new Date(Date.UTC(y, mo, d, h, m) - off * 60_000)
    return Number.isNaN(iso.getTime()) ? null : iso.toISOString()
  }
  let x = t.match(/(\d{1,2})[./](\d{1,2})[./](\d{2,4})/)
  if (x) { const y = Number(x[3]) < 100 ? 2000 + Number(x[3]) : Number(x[3]); return build(y, Number(x[2]) - 1, Number(x[1])) }
  x = t.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (x) return build(Number(x[1]), Number(x[2]) - 1, Number(x[3]))
  x = t.match(/(\d{1,2})\s+(?:ב)?([א-ת]+)[׳'"]?\s+(\d{4})/)
  if (x) { const k = Object.keys(HEB_MONTH).find((n) => n.startsWith(x[2].replace(/[׳']$/, '')) || x[2].startsWith(n.slice(0, 3))); if (k != null) return build(Number(x[3]), HEB_MONTH[k], Number(x[1])) }
  x = t.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/)
  if (x && EN_MONTH[x[2].toLowerCase()] != null) return build(Number(x[3]), EN_MONTH[x[2].toLowerCase()], Number(x[1]))
  x = t.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/)
  if (x && EN_MONTH[x[1].toLowerCase()] != null) return build(Number(x[3]), EN_MONTH[x[1].toLowerCase()], Number(x[2]))
  return null
}

/* msg: { subject, from, date, text, html }. Returns null when the email is not a forward, otherwise
   { by, byAddr, from, fromAddr, subject, date } — the original's fields that were found ('' / null when not). */
export function forwardInfo(msg) {
  const subj = String(msg?.subject || '')
  const body = textOf(msg)
  const marker = MARKERS.map((re) => body.search(re)).filter((i) => i >= 0).sort((a, b) => a - b)[0]
  const bySubject = SUBJECT_FWD.test(subj)
  if (marker == null && !bySubject) return null
  const out = { by: String(msg?.from || ''), byAddr: addrOf(msg?.from), from: '', fromAddr: '', subject: subj.replace(SUBJECT_FWD, '').trim(), date: null }
  // the first header block after the marker (or, with no marker, the first block that has a From line)
  const lines = body.slice(marker ?? 0).split(/\r?\n/).map((l) => l.replace(/^[>\s*]+/, '').replace(/\*/g, '').trim())
  let started = false
  for (const l of lines.slice(0, marker == null ? 400 : 40)) {
    const f = l.match(FIELD.from), d = l.match(FIELD.date), s = l.match(FIELD.subject)
    if (f && !out.from) { out.from = f[1].trim(); started = true; continue }
    if (!started) continue
    if (d && !out.date) out.date = parseForwardDate(d[1])
    else if (s) out.subject = s[1].trim() || out.subject
    else if (!l) { if (out.from && (out.date || out.subject)) break }
  }
  out.fromAddr = addrOf(out.from)
  if (out.fromAddr && !/</.test(out.from)) out.from = `${out.from.replace(out.fromAddr, '').replace(/[\[\]()<>"]/g, '').trim() || out.fromAddr} <${out.fromAddr}>`
  if (out.fromAddr && out.fromAddr === out.byAddr) { out.from = ''; out.fromAddr = '' }   // a reply chain to oneself is not a supplier
  return out
}

/* the mail's meta as the pipeline should read it: the supplier as sender, the original subject and date, and who forwarded it.
   The forwarder stays in email_from after the supplier ("… (הועבר ע״י …)"), so the address the pipeline reads (the first <…>)
   is the supplier's. A forward whose original sender could not be read keeps the forwarder as the sender. */
export function forwardedMeta(meta, info) {
  if (!info) return meta
  const by = info.byAddr || info.by
  return {
    ...meta,
    email_from: String(info.fromAddr ? `${info.from} (הועבר ע״י ${by})` : meta.email_from || '').slice(0, 300),
    email_subject: (info.subject || meta.email_subject || '').slice(0, 300),
    email_date: info.date && (!meta.email_date || Date.parse(info.date) <= Date.parse(meta.email_date)) ? info.date : meta.email_date,
  }
}
