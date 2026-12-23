// A document with no printed date takes its date from the email (server/finance/emailDate.js). Run: node scripts/finance-emaildate-tests.mjs
import { dateFromEmail, datesIn, emailDay } from '../server/finance/emailDate.js'
let pass = 0; let fail = 0
const ok = (c, name, got = '') => { if (c) { pass++; console.log('ok', name) } else { fail++; console.log('FAIL', name, got) } }

// the real case: Meta's receipt for Raita, 18.12.2026, "Billing period Dec 14-17, 2026", no issue date printed
const meta = dateFromEmail({ text: "Email states 'This is not an invoice' (receipt of payment only). Billing period Dec 14-17, 2026; no explicit issue date.", emailDate: '2026-12-18T06:12:00Z' })
ok(meta?.date === '2026-12-17' && meta.source === 'email_body', 'Meta billing period → its last day, from the body', JSON.stringify(meta))
ok(/נלקח מגוף המייל \(17\.12\.2026\)/.test(meta?.reason || ''), 'the reason says where the date came from', meta?.reason)

// nothing in the body → the day the email was sent, in Israel (23:30 UTC on the 17th is already the 18th in Israel)
const sent = dateFromEmail({ text: 'Thanks for your payment', emailDate: '2026-12-17T23:30:00Z' })
ok(sent?.date === '2026-12-18' && sent.source === 'email_sent', 'no date in the body → the Israel day it was sent', JSON.stringify(sent))
ok(emailDay('Thu, 17 Dec 2026 23:30:00 +0000') === '2026-12-18', 'an RFC 2822 date is read too')

// the formats
ok(JSON.stringify(datesIn('Date: 2026-12-16')) === '["2026-12-16"]', 'ISO date')
ok(JSON.stringify(datesIn('תאריך: 16/12/2026')) === '["2026-12-16"]', 'Israeli day/month/year')
ok(JSON.stringify(datesIn('16.12.26')) === '["2026-12-16"]', 'two-digit year')
ok(JSON.stringify(datesIn('Paid on 16 Dec 2026')) === '["2026-12-16"]', 'day month year in English')
ok(JSON.stringify(datesIn('שולם ב-16 בדצמבר 2026')) === '["2026-12-16"]', 'Hebrew month')
ok(JSON.stringify(datesIn('December 16, 2026')) === '["2026-12-16"]', 'full English month')
ok(datesIn('31/02/2026').length === 0 && datesIn('קבלה 37427, ₪278.46').length === 0, 'no impossible or invented dates')

// never after the email, never a year and more before it
const future = dateFromEmail({ text: 'Next billing: Jan 15, 2027', emailDate: '2026-12-18T08:00:00Z' })
ok(future?.date === '2026-12-18' && future.source === 'email_sent', 'a date after the email (next billing) is ignored', JSON.stringify(future))
const old = dateFromEmail({ text: 'Customer since 03/04/2019', emailDate: '2026-12-18T08:00:00Z' })
ok(old?.source === 'email_sent', 'a date years before the email is ignored', JSON.stringify(old))
ok(dateFromEmail({ text: '', emailDate: null }) === null, 'no email date and nothing written → nothing')

console.log(`\nemail date: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
