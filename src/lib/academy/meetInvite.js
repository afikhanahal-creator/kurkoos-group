/* The ten meetings of the course with Shlomi, as invites that are ready to send (admin tab "זימונים לקורס").
   The office types the student once; every invite already has the course, the chapter, the office address and Shlomi as a guest.
   Each invite opens in Google Calendar under the Afik Hanahal account (authuser), so saving it there sends the invitations from that mail.
   Times are Israel's: the link carries the local time with ctz=Asia/Jerusalem, the .ics file carries UTC worked out for that date (DST included). */
export const SENDER = 'afik.hanahal@gmail.com', MENTOR = 'skurkoos@gmail.com', MENTOR_NAME = 'שלומי קורקוס', COUNT = 10, TZ = 'Asia/Jerusalem'
export const PLACE = 'הנגר 24, הוד השרון, מגדלי Amy, קומה 2, משרד בסוף המסדרון, קבוצת קורקוס'
export const MEETINGS_PAGE = 'https://claude.ai/artifact/PXa9WxJ85pWnn36a1NJFQo', ACADEMY = 'https://www.kurkoos-group.co.il/academy'
export const OFFICE_CALENDAR = `https://calendar.google.com/calendar/r?authuser=${encodeURIComponent(SENDER)}`

export const isMail = (x) => /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/.test(String(x || '').trim())
/** a slip that is common in a mail ("gmail.co", "gmial.com"): the address that was probably meant, or ''. Only offered, never changed by itself */
const SLIP = { 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'gmail.comm': 'gmail.com', 'gmail.co.il': 'gmail.com', 'gmai.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmil.com': 'gmail.com', 'gmaill.com': 'gmail.com', 'hotmail.co': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'hotmial.com': 'hotmail.com', 'outlook.co': 'outlook.com', 'outlook.con': 'outlook.com', 'yahoo.co': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'icloud.co': 'icloud.com', 'icloud.con': 'icloud.com', 'walla.co': 'walla.co.il', 'walla.il': 'walla.co.il' }
export const mailFix = (x) => { const [, who, at] = /^([^\s@]+)@([^\s@]+)$/.exec(String(x || '').trim().toLowerCase()) || []; return SLIP[at] ? `${who}@${SLIP[at]}` : '' }
const pad = (n) => String(n).padStart(2, '0')
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))
const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '')

/** a calendar day plus n days, on the calendar itself (never through local time, so a DST night does not move it) */
export function addDays(day, n) { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

/** the ten dates: from the first one, every `every` days. A date changed by hand stays as it is */
export function planDays(first, every = 7, count = COUNT) { return isDay(first) ? Array.from({ length: count }, (_, i) => addDays(first, i * Math.max(1, Math.round(every) || 7))) : Array(count).fill('') }

/** Israel's offset from UTC, in minutes, at that moment */
function offsetAt(ms) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(ms / 60e3) * 60e3) / 60e3 }
/** a day and an hour in Israel, as a moment */
export function israelToUtc(day, time) { const [y, m, d] = day.split('-').map(Number), [h, mi] = time.split(':').map(Number), guess = Date.UTC(y, m - 1, d, h, mi); let t = guess - offsetAt(guess) * 60e3; t = guess - offsetAt(t) * 60e3; return new Date(t) }

const local = (day, time, plus = 0) => { const [h, m] = time.split(':').map(Number), all = h * 60 + m + plus, d = addDays(day, Math.floor(all / 1440)), r = ((all % 1440) + 1440) % 1440; return `${d.replace(/-/g, '')}T${pad(Math.floor(r / 60))}${pad(r % 60)}00` }
const stamp = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')

/** what one invite says. `lesson` is the chapter of the course this meeting teaches */
export function inviteOf({ i, lesson, course, student, day, time, minutes = 90, note = '' }) {
  const first = String(student?.name || '').trim().split(/\s+/)[0] || ''
  const title = `מפגש ${i} מתוך ${COUNT}: ${lesson?.title || 'מפגש ליווי'} | ${course} עם ${MENTOR_NAME}`
  const top = [first && `שלום ${first},`, `מפגש ${i} מתוך ${COUNT} ב${course}, עם ${MENTOR_NAME}.`, lesson?.title && `הנושא: ${lesson.title}.`, String(note || '').trim()].filter(Boolean)
  const details = [...top, '', `איפה: ${PLACE}.`, ...(student?.name ? [`סטודנט: ${String(student.name).trim()}.`] : []), `לפני המפגש כדאי לעבור על הפרק באקדמיה: ${ACADEMY}`, '', 'קבוצת קורקוס'].join('\n')
  const guests = [String(student?.email || '').trim(), MENTOR].filter(isMail)
  return { i, title, details, guests, day, time, minutes, ready: isDay(day) && isTime(time) && isMail(student?.email) }
}

/** the link that opens the invite, filled in, in the Afik Hanahal account. Saving it there sends it to every guest */
export function calendarLink(inv) {
  if (!isDay(inv.day) || !isTime(inv.time)) return ''
  const q = new URLSearchParams({ action: 'TEMPLATE', authuser: SENDER, text: inv.title, dates: `${local(inv.day, inv.time)}/${local(inv.day, inv.time, inv.minutes)}`, ctz: TZ, location: PLACE, details: inv.details, add: inv.guests.join(','), crm: 'BUSY', trp: 'true' })
  return `https://calendar.google.com/calendar/render?${q}`
}

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const fold = (line) => { const out = []; let rest = line; while (new TextEncoder().encode(rest).length > 74) { let k = 74; while (new TextEncoder().encode(rest.slice(0, k)).length > 74) k--; out.push(rest.slice(0, k)); rest = ` ${rest.slice(k)}` } out.push(rest); return out.join('\r\n') }
/** all the ready invites as one .ics file, for any other calendar (the student's, Outlook) */
export function icsOf(invites, now = new Date()) {
  const ev = invites.filter((x) => x.ready).flatMap((x) => { const a = israelToUtc(x.day, x.time), b = new Date(a.getTime() + x.minutes * 60e3); return ['BEGIN:VEVENT', `UID:kurkoos-course-${x.day}-${x.time.replace(':', '')}-${x.i}@kurkoos-group.co.il`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(a)}`, `DTEND:${stamp(b)}`, `SUMMARY:${esc(x.title)}`, `LOCATION:${esc(PLACE)}`, `DESCRIPTION:${esc(x.details)}`, `ORGANIZER;CN=אפיק הנחל:mailto:${SENDER}`, ...x.guests.map((g) => `ATTENDEE;ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${g}`), 'END:VEVENT'] })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kurkoos Group//Course invites//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...ev, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}

/** the chapters in the order the course teaches them (its tracks), so meeting k is the k-th chapter */
export function lessonOrder(course) { const all = course?.lessons || [], seen = new Set(), out = []; for (const n of (course?.tracks || []).flatMap((t) => t.ch || [])) { const l = all.find((x) => x.n === n); if (l && !seen.has(n)) { seen.add(n); out.push(l) } } for (const l of all) if (!seen.has(l.n)) out.push(l); return out }

/** meeting 3 teaches chapter 3: the ten meetings are the ten chapters, without the opening and the last challenge.
    A course that is numbered in another way goes by its own order. `pick` is a chapter that was chosen by hand */
export function lessonFor(order, i, pick = null) { const by = (n) => order.find((l) => l.n === n); return (pick !== null && pick !== undefined && by(pick)) || (Array.from({ length: COUNT }, (_, k) => k + 1).every(by) ? by(i) : order[i - 1]) }

/** six weeks that hold the month, from a Sunday. `month` is 2027-01 */
export function gridOf(month) { const first = `${month}-01`, back = new Date(`${first}T00:00:00Z`).getUTCDay(); return Array.from({ length: 42 }, (_, i) => addDays(first, i - back)) }
/** the days that are shown: a month from its Sunday, and this month from this week, because nobody invites to a day that passed */
export function daysOf(month, today) { if (month !== today.slice(0, 7)) { const g = gridOf(month); return g[35].slice(0, 7) === month ? g : g.slice(0, 35) } const back = new Date(`${today}T00:00:00Z`).getUTCDay(); return Array.from({ length: 35 }, (_, i) => addDays(today, i - back)) }
export const shiftMonth = (month, n) => { const [y, m] = month.split('-').map(Number), d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7) }
/** a moment, as the day and the hour in Israel */
export function israelOf(t) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` } }
/** what already stands at that time: [{ start, end }] that overlaps the meeting. Touching ends do not count */
export function clashes(list, day, time, minutes) { if (!isDay(day) || !isTime(time)) return []; const a = israelToUtc(day, time).getTime(), b = a + minutes * 60e3; return (list || []).filter((x) => Date.parse(x.start) < b && Date.parse(x.end) > a) }

/** What was typed, as an hour: 18, 1830, 18:30, 9.15. Empty when it is not one */
export function hourOf(text) { const m = /^\s*(\d{1,2})(?:[:.\s]?(\d{2}))?\s*$/.exec(String(text || '')); return m && +m[1] < 24 && +(m[2] || 0) < 60 ? `${pad(+m[1])}:${m[2] || '00'}` : '' }

/** one student of the course, as the office keeps them: typed once */
export function cleanStudent(s = {}) {
  const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n), minutes = Math.round(+s.minutes), at = (o, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => +k >= 1 && +k <= COUNT && Number.isInteger(+k)).map(([k, v]) => [k, f(v)]).filter(([, v]) => v !== '' && v !== null))
  return { name: line(s.name, 80), email: line(s.email, 160).toLowerCase(), course: line(s.course, 60), time: isTime(s.time) ? s.time : '18:00', minutes: minutes >= 15 && minutes <= 480 ? minutes : 90, notes: at(s.notes, (v) => String(v ?? '').trim().slice(0, 600)), picks: at(s.picks, (v) => (Number.isInteger(+v) && v !== '' && v !== null ? +v : null)) }
}

/** the end of a meeting, as a day and an hour in Israel */
export function endOf(day, time, minutes) { const x = local(day, time, minutes); return { day: `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6, 8)}`, time: `${x.slice(9, 11)}:${x.slice(11, 13)}` } }

/** one meeting of one student keeps one calendar event: sending it again after a date changed moves that event (and tells the guests),
    and a second press never makes a second invite. Google takes an id of 0-9 and a-v, so a hex digest fits as it is */
export async function eventId(email, i) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`kurkoos-course|${String(email).trim().toLowerCase()}|${i}`)); return `kc${[...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 40)}` }

/** a short print of the words and the length, kept on the event: how a second press knows that nothing changed */
export function saidOf(inv) { let h = 5381; for (const c of `${inv.title}|${inv.details}|${inv.minutes}`) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36) }

/** what the server sends to Google Calendar. The place and Shlomi are always there, whatever the screen sent; at most 6 guests */
export function eventOf(inv) {
  const e = endOf(inv.day, inv.time, inv.minutes), guests = [...[...new Set((inv.guests || []).map((g) => String(g).trim().toLowerCase()))].filter((g) => isMail(g) && g !== MENTOR).slice(0, 5), MENTOR]
  return { summary: String(inv.title || '').slice(0, 300), description: String(inv.details || '').slice(0, 4000), location: PLACE, start: { dateTime: `${inv.day}T${inv.time}:00`, timeZone: TZ }, end: { dateTime: `${e.day}T${e.time}:00`, timeZone: TZ }, attendees: guests.map((email) => ({ email })), status: 'confirmed', extendedProperties: { private: { course: 'kurkoos', i: String(inv.i || ''), said: saidOf(inv) } }, guestsCanModify: false, reminders: { useDefault: true } }
}
export const canSend = (inv) => isDay(inv?.day) && isTime(inv?.time) && Number.isFinite(+inv?.minutes) && +inv.minutes >= 15 && +inv.minutes <= 480 && (inv.guests || []).some((g) => isMail(g) && String(g).trim().toLowerCase() !== MENTOR)
