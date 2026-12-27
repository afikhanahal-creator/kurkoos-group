// node scripts/finance-forward-tests.mjs — a forwarded email is read as the original supplier's (server/finance/forwarded.js)
import { forwardInfo, forwardedMeta, parseForwardDate } from '../server/finance/forwarded.js'
import { gate } from '../server/finance/triage.js'
import { ownerNoticeText } from '../server/finance/ownerNotice.js'
import { candidateQueries } from '../server/finance/providers/gmail.js'
import { watchDecision } from '../server/finance/agents.js'

let pass = 0, fail = 0
const ok = (c, name, got) => { if (c) { pass++; console.log('ok   ', name) } else { fail++; console.log('FAIL ', name, got === undefined ? '' : JSON.stringify(got)) } }

const YAAKOV = 'Yaacov Kurkus <yaacov.kurkus@gmail.com>'

// 1. Gmail in English
const gmailEn = forwardInfo({ subject: 'Fwd: Tax invoice 37427', from: YAAKOV, date: '2026-12-23T09:00:00.000Z', text:
`Please file this

---------- Forwarded message ---------
From: Barak Garage <office@barak-garage.co.il>
Date: Tue, Dec 16, 2026 at 10:02 AM
Subject: Tax invoice 37427
To: <yaacov.kurkus@gmail.com>

Attached is the invoice.` })
ok(gmailEn?.fromAddr === 'office@barak-garage.co.il', 'Gmail EN: the original sender', gmailEn)
ok(gmailEn?.subject === 'Tax invoice 37427', 'Gmail EN: the original subject', gmailEn?.subject)
ok(gmailEn?.date === '2026-12-16T08:02:00.000Z', 'Gmail EN: the original date, Israel time', gmailEn?.date)
ok(gmailEn?.byAddr === 'yaacov.kurkus@gmail.com', 'Gmail EN: who forwarded it', gmailEn?.byAddr)

// 2. Gmail in Hebrew (the date line is "תאריך: יום ג׳, 16 בדצמ׳ 2026 ב-10:02")
const gmailHe = forwardInfo({ subject: 'הועבר: חשבונית מס 8133774', from: YAAKOV, text:
`---------- הודעה שהועברה ---------
מאת: ‏לייזר מכרני העתקות <laser@print.co.il>
תאריך: יום ג׳, 16 בדצמ׳ 2026 ב-10:02
נושא: חשבונית מס 8133774
אל: <yaacov.kurkus@gmail.com>` })
ok(gmailHe?.fromAddr === 'laser@print.co.il', 'Gmail HE: the original sender', gmailHe)
ok(gmailHe?.subject === 'חשבונית מס 8133774', 'Gmail HE: the original subject', gmailHe?.subject)
ok(gmailHe?.date === '2026-12-16T08:02:00.000Z', 'Gmail HE: the original date', gmailHe?.date)

// 3. Outlook
const outlook = forwardInfo({ subject: 'FW: Your Partner bill', from: YAAKOV, text:
`-----Original Message-----
From: Partner <billing@partner.co.il>
Sent: Monday, December 1, 2026 9:15 PM
To: Yaacov
Subject: Your Partner bill for November` })
ok(outlook?.fromAddr === 'billing@partner.co.il' && outlook?.subject === 'Your Partner bill for November', 'Outlook: sender and subject', outlook)
ok(outlook?.date === '2026-12-01T19:15:00.000Z', 'Outlook: "9:15 PM" in Israel winter time', outlook?.date)

// 4. iPhone Mail, in HTML only
const iphone = forwardInfo({ subject: 'Fwd: Receipt', from: YAAKOV, html:
'<div>Sent from my iPhone</div><div>Begin forwarded message:<br><br><b>From:</b> Meta &lt;advertise-noreply@support.facebook.com&gt;<br><b>Date:</b> 18 December 2026 at 7:31:00 GMT+2<br><b>Subject:</b> Your Meta ads receipt<br></div>' })
ok(iphone?.fromAddr === 'advertise-noreply@support.facebook.com', 'iPhone HTML: the original sender', iphone)
ok(iphone?.date === '2026-12-18T05:31:00.000Z', 'iPhone HTML: a date with its own zone', iphone?.date)

// 5. A forward whose header could not be read: the subject still says so, and the forwarder stays the sender
const bare = forwardInfo({ subject: 'Fwd: חשבונית', from: YAAKOV, text: 'רצ"ב' })
ok(bare && bare.fromAddr === '' && bare.subject === 'חשבונית', 'subject only: a forward with no original sender', bare)
const bareMeta = forwardedMeta({ email_from: YAAKOV, email_subject: 'Fwd: חשבונית', email_date: '2026-12-23T09:00:00.000Z' }, bare)
ok(bareMeta.email_from === YAAKOV && bareMeta.email_subject === 'חשבונית', 'subject only: the forwarder stays the sender, "Fwd:" leaves the subject', bareMeta)

// 6. Not a forward
ok(forwardInfo({ subject: 'חשבונית מס 5512', from: 'Supplier <a@b.co.il>', text: 'מצורפת חשבונית' }) === null, 'an ordinary email is not a forward')
ok(forwardInfo({ subject: 'Re: הצעת מחיר', from: YAAKOV, text: 'On Tue, Dec 16, 2026 at 10:02 AM Barak wrote:\n> ok' }) === null, 'a reply is not a forward')

// 7. The meta the pipeline reads
const meta = forwardedMeta({ email_message_id: 'm1', email_from: YAAKOV, email_subject: 'Fwd: Tax invoice 37427', email_date: '2026-12-23T09:00:00.000Z', mailbox_id: 'mb' }, gmailEn)
ok(/^Barak Garage <office@barak-garage\.co\.il> \(הועבר ע״י yaacov\.kurkus@gmail\.com\)$/.test(meta.email_from), 'meta: the supplier first, then who forwarded it', meta.email_from)
ok(meta.email_subject === 'Tax invoice 37427' && meta.email_date === '2026-12-16T08:02:00.000Z' && meta.email_message_id === 'm1', 'meta: the original subject and date, the rest kept', meta)
ok(forwardedMeta({ email_date: '2026-12-01T00:00:00.000Z' }, { date: '2026-12-20T00:00:00.000Z', fromAddr: '' }).email_date === '2026-12-01T00:00:00.000Z', 'meta: a forwarded date after the email itself is not believed')
const plain = forwardInfo({ subject: 'Fwd: x', from: YAAKOV, text: '---------- Forwarded message ---------\nFrom: billing@acme.com\nDate: 16.12.2026 10:02\nSubject: Invoice' })
ok(plain?.from === 'billing@acme.com <billing@acme.com>' && plain?.date === '2026-12-16T08:02:00.000Z', 'a bare address and a dd.mm.yyyy date', plain)
ok(forwardInfo({ subject: 'Fwd: x', from: YAAKOV, text: '---------- Forwarded message ---------\nFrom: Yaacov <yaacov.kurkus@gmail.com>\nSubject: x' })?.fromAddr === '', 'forwarding one\'s own mail does not make oneself the supplier')

// 8. Dates
ok(parseForwardDate('Wed, 1 Jul 2026 10:00') === '2026-07-01T07:00:00.000Z', 'summer date: Israel is +3')
ok(parseForwardDate('blah') === null, 'no date, no guess')

// 9. The owners' rule (2026-12-23): everything an owner sends or forwards is read in full, the reading decides
const trusted = new Set(['yaacov.kurkus@gmail.com'])
ok(gate({ name: 'scan_001.pdf', subject: 'x', from: YAAKOV }, { trusted }).verdict === 'invoice', 'owner: a file he sends himself is read in full')
ok(gate({ name: 'brochure.pdf', subject: 'קטלוג', from: YAAKOV }, { trusted, noiseSenders: new Set(['yaacov.kurkus@gmail.com']) }).verdict === 'invoice', 'owner: not even a file name or the sender memory skips it')
ok(gate({ name: 'brochure.pdf', subject: 'x', from: meta.email_from }, { trusted, forwardedBy: 'yaacov.kurkus@gmail.com' }).verdict === 'invoice', 'owner: a forward of his is read in full')
ok(gate({ name: 'brochure.pdf', subject: 'x', from: 'Shop <news@shop.test>' }, { trusted }).verdict === 'noise', 'owner rule: someone else is judged as before')

// 10. The gate (team members who are not owners): a team member's forward is read in full; a team member is never a noise sender
const team = new Set(['yaacov.kurkus@gmail.com'])
ok(gate({ name: 'scan_001.pdf', subject: 'x', from: meta.email_from }, { team, forwardedBy: 'yaacov.kurkus@gmail.com' }).verdict === 'invoice', 'gate: a forward by a team member is read in full')
ok(gate({ name: 'newsletter.pdf', subject: 'x', from: meta.email_from }, { team, forwardedBy: 'yaacov.kurkus@gmail.com' }).verdict === 'noise', 'gate: a file whose own name says it is not a document is still skipped')
ok(gate({ name: 'scan.pdf', subject: 'x', from: YAAKOV }, { team, noiseSenders: new Set(['yaacov.kurkus@gmail.com']) }).verdict === 'unsure', 'gate: a team member is never skipped as a noise sender')
ok(gate({ name: 'scan.pdf', subject: 'x', from: meta.email_from }, { team, forwardedBy: 'someone@else.com' }).verdict === 'unsure', 'gate: a forward by someone outside the team is not trusted')

// 11. The WhatsApp notice to the team
const n1 = ownerNoticeText({ by: 'יעקב', forwarded: true, supplier: 'מוסך א.א.א ברק', total: 17700, company: 'אפיק הנחל', link: 'https://x/admin/finance/documents/1' })
ok(n1.startsWith('מסמך חדש הועבר במייל מיעקב ונקלט במערכת.') && /ספק: מוסך א\.א\.א ברק/.test(n1) && /סכום: .*17,700/.test(n1) && /חברה: אפיק הנחל/.test(n1) && n1.endsWith('https://x/admin/finance/documents/1'), 'notice: who, supplier, amount, company and the link', n1)
const n2 = ownerNoticeText({ by: 'יעקב', unclear: true, subject: 'חשבונית' })
ok(/נשלח במייל מיעקב/.test(n2) && /ממתין לבדיקה/.test(n2) && !/סכום:/.test(n2), 'notice: a document that was not fully read says so', n2)
ok(!/undefined|null/.test(ownerNoticeText({ supplier: 'x', total: 5 })), 'notice: nothing empty is printed')
// 12. The collection also lists mail the mailbox sent to itself (SENT + INBOX), never mail it sent to others
const qs = candidateQueries(new Date('2026-12-25T00:00:00Z'), '', null)
ok(qs.length === 2 && /-in:sent/.test(qs[0]) && /in:inbox in:sent/.test(qs[1]) && !/-in:sent/.test(qs[1]), 'collection: the inbox query and the sent-to-itself query', qs)
ok(qs.every((q) => /-in:spam -in:trash/.test(q) && /after:1798156800/.test(q)), 'collection: both skip spam and trash, from the same moment', qs)
// 13. The one-minute watch: a new message starts the collection; a message that already started one waits 15 minutes
const now = Date.parse('2026-12-25T10:00:00Z')
ok(watchDecision(['a', 'b'], new Set(['a', 'b']), {}, now).run === false, 'watch: nothing new, nothing runs (and nothing is written)')
ok(watchDecision(['a', 'n'], new Set(['a']), {}, now).run === true, 'watch: a message not seen before starts the collection at once')
ok(watchDecision(['n'], new Set(), { n: now - 5 * 60_000 }, now).run === false, 'watch: a message that keeps failing is not retried every minute')
ok(watchDecision(['n'], new Set(), { n: now - 16 * 60_000 }, now).run === true, 'watch: after 15 minutes it is tried again')
console.log(`forward: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
