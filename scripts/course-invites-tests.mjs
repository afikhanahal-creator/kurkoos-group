// Tests for the ten course invites (admin tab "זימונים לקורס", src/lib/academy/meetInvite.js). Run: node scripts/course-invites-tests.mjs
import { COUNT, MENTOR, PLACE, SENDER, addDays, calendarLink, icsOf, inviteOf, isMail, israelToUtc, lessonOrder, planDays } from '../src/lib/academy/meetInvite.js'
let fail = 0; const t = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) fail = 1 }
const course = { lessons: [{ n: 3, title: 'ג' }, { n: 1, title: 'א' }, { n: 2, title: 'ב' }, { n: 9, title: 'ט' }], tracks: [{ title: 'x', ch: [1, 2] }, { title: 'y', ch: [3] }] }
t('I1 chapters follow the tracks, the rest after', lessonOrder(course).map((l) => l.n).join() === '1,2,3,9')
const days = planDays('2027-03-21', 7)
t('I2 ten dates, a week apart, across the DST night', days.length === COUNT && days[0] === '2027-03-21' && days[1] === '2027-03-28' && days[9] === '2027-05-23')
t('I3 no first date: ten empty dates', planDays('', 7).every((d) => d === ''))
t('I4 adding days crosses months and years', addDays('2026-12-29', 7) === '2027-01-05')
t('I5 Israel winter time is UTC+2', israelToUtc('2027-01-05', '18:00').toISOString() === '2027-01-05T16:00:00.000Z')
t('I6 Israel summer time is UTC+3', israelToUtc('2027-06-01', '18:00').toISOString() === '2027-06-01T15:00:00.000Z')
const st = { name: 'דנה כהן', email: 'dana@example.com' }, inv = inviteOf({ i: 3, lesson: { n: 2, title: 'בדיקת היתכנות' }, course: 'ליווי יזמי נדל"ן', student: st, day: '2027-01-05', time: '23:30', minutes: 90 })
t('I7 every invite has the student and Shlomi as guests', inv.guests.join() === `dana@example.com,${MENTOR}`)
t('I8 the title names the meeting, the chapter, the course and Shlomi', /מפגש 3 מתוך 10/.test(inv.title) && inv.title.includes('בדיקת היתכנות') && inv.title.includes('ליווי יזמי') && inv.title.includes('שלומי קורקוס'))
t('I9 the text has the office address and greets by first name', inv.details.includes(PLACE) && inv.details.startsWith('שלום דנה,'))
const u = new URL(calendarLink(inv)), q = u.searchParams
t('I10 the link opens in the Afik Hanahal account', u.host === 'calendar.google.com' && q.get('authuser') === SENDER && q.get('action') === 'TEMPLATE')
t('I11 the link is in Israel time and ends past midnight on the next day', q.get('ctz') === 'Asia/Jerusalem' && q.get('dates') === '20270105T233000/20270106T010000')
t('I12 the link carries the guests and the place', q.get('add') === `dana@example.com,${MENTOR}` && q.get('location') === PLACE)
t('I13 a bad mail is not ready and is not a guest', !inviteOf({ i: 1, lesson: { n: 1, title: 'א' }, course: 'c', student: { name: 'x', email: 'not-a-mail' }, day: '2027-01-05', time: '18:00' }).ready && !isMail('a@b') && isMail('a@b.co'))
t('I14 no date, no link', calendarLink({ ...inv, day: '' }) === '')
const ics = icsOf([inv, { ...inv, i: 4, ready: false }], new Date('2026-12-28T10:00:00Z'))
t('I15 .ics holds only ready invites, in UTC, with Afik as organizer', (ics.match(/BEGIN:VEVENT/g) || []).length === 1 && ics.includes('DTSTART:20270105T213000Z') && ics.includes(`ORGANIZER;CN=אפיק הנחל:mailto:${SENDER}`) && ics.includes(`ATTENDEE;ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${MENTOR}`))
t('I16 .ics lines are folded to 75 bytes', ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75))
process.exit(fail)
