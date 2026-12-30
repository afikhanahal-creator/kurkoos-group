// Tests for the ten course invites (admin tab "זימונים לקורס", src/lib/academy/meetInvite.js). Run: node scripts/course-invites-tests.mjs
import { COUNT, MENTOR, PLACE, SENDER, addDays, canSend, clashes, cleanStudent, daysOf, endOf, gridOf, hourOf, lessonFor, shiftMonth, eventId, eventOf, calendarLink, icsOf, inviteOf, isMail, israelToUtc, lessonOrder, planDays } from '../src/lib/academy/meetInvite.js'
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
t('I17 an empty note leaves no empty lines at the top', !inv.details.split('\n\n')[0].includes('\n\n') && inviteOf({ i: 1, lesson: { title: 'א' }, course: 'c', student: st, day: '2027-01-05', time: '18:00', note: '' }).details.split('\n').indexOf('') === 3)
const ev = eventOf({ ...inv, guests: ['dana@example.com', 'evil', 'a@x.co', 'b@x.co', 'c@x.co', 'd@x.co', 'e@x.co', 'f@x.co'] })
t('I18 the event always has Shlomi and the office, in Israel time, at most 6 guests', ev.location === PLACE && ev.attendees.some((a) => a.email === MENTOR) && ev.attendees.length === 6 && ev.start.timeZone === 'Asia/Jerusalem' && ev.start.dateTime === '2027-01-05T23:30:00' && ev.end.dateTime === '2027-01-06T01:00:00')
t('I19 the end crosses midnight', endOf('2027-01-05', '23:30', 90).day === '2027-01-06' && endOf('2027-01-05', '23:30', 90).time === '01:00')
const id1 = await eventId('Dana@Example.com ', 3), id2 = await eventId('dana@example.com', 3), id3 = await eventId('dana@example.com', 4)
t('I20 one event per student and meeting: same id for the same mail, a Google-valid id', id1 === id2 && id1 !== id3 && /^[a-v0-9]{5,1024}$/.test(id1))
t('I21 nothing is sent without a student, a date or a sane length', canSend(inv) && !canSend({ ...inv, guests: [MENTOR] }) && !canSend({ ...inv, day: '' }) && !canSend({ ...inv, minutes: 2000 }))

const ten = Array.from({ length: 12 }, (_, n) => ({ n, title: `פרק ${n}` }))
t('I22 meeting 3 teaches chapter 3, a topic chosen by hand wins, and another numbering goes by its order', lessonFor(ten, 3).n === 3 && lessonFor(ten, 10).n === 10 && lessonFor(ten, 3, 0).n === 0 && lessonFor(lessonOrder(course), 4).n === 9)
t('I23 a month is whole weeks from a Sunday, and this month starts at this week', gridOf('2027-01')[0] === '2026-12-27' && daysOf('2027-01', '2026-12-29').length === 42 && daysOf('2027-02', '2026-12-29').length === 35 && daysOf('2026-12', '2026-12-29')[0] === '2026-12-27' && daysOf('2026-12', '2026-12-29').at(-1) === '2027-01-30' && shiftMonth('2026-12', 1) === '2027-01')
const at = (a, b) => ({ start: `2027-01-05T${a}:00+02:00`, end: `2027-01-05T${b}:00+02:00` })
t('I24 an hour that is taken is found, and a meeting that ends when ours starts is not', clashes([at('17:00', '18:30')], '2027-01-05', '18:00', 90).length === 1 && clashes([at('16:00', '18:00'), at('19:30', '20:00')], '2027-01-05', '18:00', 90).length === 0)
const cs = cleanStudent({ name: ' דנה\nכהן ', email: 'Dana@Example.com ', time: '99:00', minutes: 5, notes: { 3: ' מחברת ', 77: 'x' }, picks: { 2: '4' }, admin: true })
t('I25 a student is kept clean: known fields only, a sane hour and length', cs.name === 'דנה כהן' && cs.email === 'dana@example.com' && cs.time === '18:00' && cs.minutes === 90 && cs.notes[3] === 'מחברת' && !cs.notes[77] && cs.picks[2] === 4 && !('admin' in cs))
t('I26 an hour is read the way it is typed, and nothing else passes', ['18', '1830', '18:30', '9.15', ' 7:05 '].map(hourOf).join() === '18:00,18:30,18:30,09:15,07:05' && ['', '24:00', '18:75', 'abc', '1'.repeat(6)].every((x) => hourOf(x) === ''))
const { readFileSync } = await import('node:fs'), scr = readFileSync(new URL('../src/pages/admin/CourseInvitesTab.jsx', import.meta.url), 'utf8')
t('I27 the screen has our own pickers, and none of the browser (owner, 2026-12-29)', !/<select|type="(time|date|number)"/.test(scr))

/* ---------- the server, against a fake Supabase and a fake Google Calendar ---------- */
Object.assign(process.env, { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'k'.repeat(40), SUPABASE_ANON_KEY: 'anon', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'cs', SITE_URL: 'https://site.test' })
const config = new Map(), events = new Map(), calls = [], json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
let staff = true
const docsRows = new Map()
let apiOff = false
globalThis.fetch = async (u, init = {}) => {
  const url = new URL(u), m = init.method || 'GET', body = init.body ? (typeof init.body === 'string' ? (init.body.startsWith('{') ? JSON.parse(init.body) : Object.fromEntries(new URLSearchParams(init.body))) : Object.fromEntries(init.body)) : null
  if (url.host === 'db.test' && url.pathname === '/auth/v1/user') return json(200, { id: 'u1' })
  if (url.host === 'db.test' && url.pathname.endsWith('/is_site_staff')) return json(200, staff)
  if (url.host === 'db.test' && url.pathname.endsWith('/social_config')) { const k = (url.searchParams.get('key') || '').replace('eq.', ''); if (m === 'POST') { config.set(body.key, body.value); return json(201) } if (m === 'DELETE') { config.delete(k); return json(204) } return json(200, config.has(k) ? [{ value: config.get(k) }] : []) }
  if (url.host === 'db.test' && url.pathname.endsWith('/site_staff')) return json(200, [{ user_id: 'u1' }])
  if (url.host === 'db.test' && url.pathname.endsWith('/projects')) { const slug = (url.searchParams.get('slug') || '').replace('eq.', ''); return json(200, [{ slug: 'hankin-41', name: 'חנקין 41', address: 'חנקין 41', location: 'הוד השרון' }, { slug: 'no-address', name: 'בלי כתובת', address: '', location: '' }].filter((p) => p.slug === slug)) }
  if (apiOff && url.host === 'www.googleapis.com') return json(403, { error: { message: 'Google Calendar API has not been used in project 1 before or it is disabled.', errors: [{ reason: 'accessNotConfigured' }] } })
  if (url.host === 'db.test' && url.pathname.endsWith('/engine_docs')) { const id = (url.searchParams.get('id') || '').replace('eq.', ''); if (m === 'POST') { docsRows.set(body.id, body); return json(201) } if (m === 'DELETE') { docsRows.delete(id); return json(204) } return json(200, [...docsRows.values()].filter((r) => url.searchParams.get('collection') === `eq.${r.collection}`).map((r) => ({ data: r.data }))) }
  if (url.host === 'oauth2.googleapis.com') { if (body.grant_type === 'authorization_code') return json(200, { access_token: 'at', refresh_token: 'rt', scope: 'openid https://www.googleapis.com/auth/calendar.events', id_token: `x.${Buffer.from(JSON.stringify({ email: SENDER })).toString('base64url')}.y` }); return json(200, { access_token: 'at', expires_in: 3600 }) }
  if (url.host === 'www.googleapis.com') {
    calls.push(`${m} ${url.pathname.split('/').pop()}${url.search}`)
    const id = url.pathname.split('/events')[1]?.slice(1)
    if (m === 'POST') { if (events.has(body.id)) return json(409, { error: { message: 'duplicate' } }); events.set(body.id, { ...body, status: 'confirmed', start: { dateTime: `${body.start.dateTime}+02:00` }, htmlLink: 'https://calendar.google.com/x' }); return json(200, events.get(body.id)) }
    if (m === 'GET' && !id) return json(200, { items: [...[...events.values()].map((e) => ({ ...e, end: { dateTime: `${e.end.dateTime}+02:00` } })), { id: 'private1', status: 'confirmed', summary: 'רופא שיניים', start: { dateTime: '2027-01-06T10:00:00+02:00' }, end: { dateTime: '2027-01-06T11:00:00+02:00' }, htmlLink: 'https://calendar.google.com/secret' }, { id: 'free1', status: 'confirmed', transparency: 'transparent', start: { dateTime: '2027-01-07T10:00:00+02:00' }, end: { dateTime: '2027-01-07T11:00:00+02:00' } }, { id: 'day1', status: 'confirmed', start: { date: '2027-01-08' }, end: { date: '2027-01-09' } }] })
    if (m === 'GET') return events.has(id) ? json(200, events.get(id)) : json(404, { error: {} })
    if (m === 'PUT') { const e = { ...events.get(id), ...body, start: { dateTime: `${body.start.dateTime}+02:00` } }; events.set(id, e); return json(200, e) }
    if (m === 'DELETE') { if (!events.has(id)) return json(410, {}); events.set(id, { ...events.get(id), status: 'cancelled' }); return new Response(null, { status: 204 }) }
  }
  throw new Error(`unexpected ${m} ${u}`)
}
const { default: handler, signInReturn } = await import('../server/course-invites.js')
const call = (body, auth = true) => new Promise((done) => { const res = { code: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, status(c) { this.code = c; return this }, json(b) { done({ code: this.code, body: b }) } }; handler({ method: 'POST', headers: auth ? { authorization: 'Bearer a.b.c' } : {}, body }, res) })
t('C1 no staff token, no calendar', (await call({ type: 'status' }, false)).code === 401)
staff = false; t('C2 a signed-in account that is not staff is refused', (await call({ type: 'status' })).code === 401); staff = true
t('C3 before connecting: sending says to connect', (await call({ type: 'send', invite: inv })).body.code === 'none')
const c = await call({ type: 'connect' }), go = new URL(c.body.url), state = go.searchParams.get('state')
t('C4 connecting asks Google for the calendar only, for the Afik Hanahal account', go.searchParams.get('scope').split(' ').includes('https://www.googleapis.com/auth/calendar.events') && !go.searchParams.get('scope').includes('gmail') && go.searchParams.get('login_hint') === SENDER && state.startsWith('cal.'))
const back = (cookie) => new Promise((done) => { const res = { headers: {}, statusCode: 0, setHeader(k, v) { this.headers[k] = v }, end() { done(this.headers.Location) } }; signInReturn({ url: `/api/finance-oauth?state=${encodeURIComponent(state)}&code=abc`, headers: { cookie } }, res) })
t('C5 a return without the browser cookie is refused', (await back('cal_state=wrong')).endsWith('cal=state'))
const n = JSON.parse(Buffer.from(state.split('.')[1], 'base64url').toString()).n
t('C6 the right browser connects, and the token is kept encrypted', (await back(`cal_state=${n}`)).endsWith('tab=invites&cal=ok') && !String(config.get('google_calendar_invites')).includes('"rt":"rt"'))
t('C7 status shows the connected account', (await call({ type: 'status' })).body.account === SENDER)
const s1 = await call({ type: 'send', invite: { ...inv, guests: ['dana@example.com'] } })
t('C8 sending makes one event, mailed by Google to the student and Shlomi', s1.body.how === 'sent' && calls.at(-1).endsWith('?sendUpdates=all') && [...events.values()][0].attendees.map((a) => a.email).join() === `dana@example.com,${MENTOR}`)
t('C9 a second press does not send again', (await call({ type: 'send', invite: inv })).body.how === 'already' && events.size === 1)
t('C10 a new date moves the same event and tells the guests', (await call({ type: 'send', invite: { ...inv, day: '2027-01-12' } })).body.how === 'moved' && events.size === 1 && calls.at(-1).startsWith('PUT') && calls.at(-1).endsWith('sendUpdates=all'))
const l = await call({ type: 'list', email: 'DANA@example.com' })
t('C11 the list reads the calendar: meeting 3 sent, the others not', l.body.meetings[2].state === 'sent' && l.body.meetings.filter((x) => x.state === 'none').length === 9)
t('C12 cancelling tells the guests and shows cancelled', (await call({ type: 'cancel', email: 'dana@example.com', i: 3 })).body.meeting.state === 'cancelled' && calls.at(-1) === 'DELETE ' + calls.at(-1).split(' ')[1])
t('C13 sending a cancelled meeting again brings it back', (await call({ type: 'send', invite: inv })).body.how === 'sent' && [...events.values()][0].status === 'confirmed')
const mo = await call({ type: 'month', from: '2026-12-27', to: '2027-02-06' })
t('C16 the month shows our meeting with its student, and of anything else only the hours', mo.body.ours.length === 1 && mo.body.ours[0].i === 3 && mo.body.ours[0].email === 'dana@example.com' && mo.body.busy.length === 1 && !/רופא|secret/.test(JSON.stringify(mo.body)))
t('C17 a range that is not a month is refused', (await call({ type: 'month', from: '2026-01-01', to: '2027-02-06' })).code === 400 && (await call({ type: 'month', from: 'x', to: 'y' })).code === 400)
t('C18 new words or another length at the same hour are sent once more, and then not again', (await call({ type: 'send', invite: { ...inv, minutes: 60 } })).body.how === 'changed' && (await call({ type: 'send', invite: { ...inv, minutes: 60 } })).body.how === 'already')
const sv = await call({ type: 'student', student: { name: 'דנה כהן', email: 'DANA@example.com', time: '17:00', minutes: 60 } })
t('C19 a student is typed once: saved, listed, saved again without a twin, and no mail in the address of the row', sv.body.student.email === 'dana@example.com' && (await call({ type: 'student', student: { name: 'דנה כהן לוי', email: 'dana@example.com' } })).code === 200 && (await call({ type: 'students' })).body.students.map((x) => x.name).join() === 'דנה כהן לוי' && ![...docsRows.keys()].join().includes('@'))
t('C20 a student without a mail, and Shlomi himself, are refused', (await call({ type: 'student', student: { name: 'x y', email: 'no' } })).code === 400 && (await call({ type: 'student', student: { name: 'שלומי', email: MENTOR } })).code === 400)
await call({ type: 'forget', email: 'dana@example.com' }); t('C21 forgetting a student leaves the calendar as it is', !(await call({ type: 'students' })).body.students.length && events.size === 1)
apiOff = true; process.env.GOOGLE_CLIENT_ID = '424242-abc.apps.googleusercontent.com'; const no = await call({ type: 'month', from: '2026-12-27', to: '2027-02-06' }); apiOff = false; process.env.GOOGLE_CLIENT_ID = 'cid'
t('C22 a Calendar API that is off opens the project of our own client, and not another one', no.code === 502 && no.body.code === 'api-off' && no.body.fix === 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=424242')
/* ---------- a meeting with Shlomi: office, a tour of a project, a video call ---------- */
const { KINDS, OFFICE, meetOf, meetEventOf, newMeetId, isMeetId, projectPlace, cleanPerson } = await import('../src/lib/academy/shlomiMeet.js')
const dana = { name: 'דנה כהן', email: 'Dana@Example.com' }, hankin = { slug: 'hankin-41', name: 'חנקין 41', address: 'חנקין 41', location: 'הוד השרון' }
const mo1 = meetOf({ kind: 'office', person: dana, day: '2027-01-05', time: '10:00', minutes: 60 })
t('M1 an office meeting has the full office address, the way to the room, and Shlomi', mo1.place === OFFICE && OFFICE.includes('הנגר 24') && OFFICE.includes('קומה 2') && OFFICE.includes('מצד שמאל') && mo1.details.includes('בסוף המסדרון מצד שמאל') && mo1.guests.join() === `dana@example.com,${MENTOR}` && mo1.ready)
const mt = meetOf({ kind: 'tour', project: hankin, person: dana, day: '2027-01-05', time: '10:00' })
t('M2 a tour takes the project\'s own address and names the project', mt.place === 'חנקין 41, הוד השרון' && mt.title.includes('סיור בחנקין 41') && mt.ready && projectPlace({ name: 'x', address: '', location: '' }) === '')
t('M3 a tour without a project, or a project without an address, is not ready', !meetOf({ kind: 'tour', person: dana, day: '2027-01-05', time: '10:00' }).ready && !meetOf({ kind: 'tour', project: { slug: 'x', name: 'x' }, person: dana, day: '2027-01-05', time: '10:00' }).ready)
const mv = meetOf({ kind: 'video', person: dana, day: '2027-01-05', time: '10:00' }), vid = newMeetId(), ve = meetEventOf(mv, vid, '')
t('M4 a video call has no place and asks Google for a Meet link', mv.place === '' && mv.minutes === KINDS.video.minutes && ve.conferenceData.createRequest.conferenceSolutionKey.type === 'hangoutsMeet' && ve.conferenceData.createRequest.requestId === vid && !meetEventOf(mo1, vid, OFFICE).conferenceData)
t('M5 a meeting id is one Google takes, and the course ids are not ours', isMeetId(vid) && /^[a-v0-9]{5,1024}$/.test(vid) && !isMeetId(id1) && newMeetId() !== vid)
t('M6 no empty lines at the top, and a note is kept', !mo1.details.includes('\n\n\n') && meetOf({ kind: 'office', person: dana, day: '2027-01-05', time: '10:00', note: 'מביאים תוכניות' }).details.split('\n')[2] === 'מביאים תוכניות')
t('M7 a person is kept clean', JSON.stringify(cleanPerson({ name: ' דנה\nכהן ', email: 'A@B.CO ', phone: '050', admin: 1 })) === JSON.stringify({ name: 'דנה כהן', email: 'a@b.co', phone: '050' }))
t('M8 Shlomi himself is not a person to invite', !meetOf({ kind: 'office', person: { name: 'ש', email: MENTOR }, day: '2027-01-05', time: '10:00' }).ready)
const mid = newMeetId(), sendM = (m, x = {}) => call({ type: 'meet-send', meet: { ...m, id: mid, ...x } })
const ms1 = await sendM({ ...mo1, place: 'somewhere else' })
t('M9 an office meeting is sent from the calendar with the office address, whatever the screen sent', ms1.body.how === 'sent' && events.get(mid).location === OFFICE && events.get(mid).attendees.some((a) => a.email === MENTOR) && calls.at(-1).includes('sendUpdates=all'))
t('M10 a second press does not send again', (await sendM(mo1)).body.how === 'already')
t('M11 a new date moves the same meeting and tells the guests', (await sendM(mo1, { day: '2027-01-07' })).body.how === 'moved' && calls.at(-1).startsWith('PUT'))
const mtid = newMeetId(), mts = await call({ type: 'meet-send', meet: { ...mt, id: mtid } })
t('M12 a tour takes the address from the projects table', mts.body.how === 'sent' && events.get(mtid).location === 'חנקין 41, הוד השרון')
t('M13 a tour of a project without an address, or of no project, is refused', (await call({ type: 'meet-send', meet: { ...mt, id: newMeetId(), project: 'no-address' } })).code === 400 && (await call({ type: 'meet-send', meet: { ...mt, id: newMeetId(), project: '' } })).code === 400)
const mvid = newMeetId(), mvs = await call({ type: 'meet-send', meet: { ...mv, id: mvid } })
t('M14 a video call asks for a Meet link', mvs.body.how === 'sent' && calls.at(-1).includes('conferenceDataVersion=1') && events.get(mvid).conferenceData?.createRequest && !events.get(mvid).location)
t('M15 a meeting needs our id, a kind, a person, a day and an hour', (await call({ type: 'meet-send', meet: { ...mo1, id: 'evil' } })).code === 400 && (await call({ type: 'meet-send', meet: { ...mo1, id: newMeetId(), kind: 'party' } })).code === 400 && (await call({ type: 'meet-send', meet: { ...mo1, id: newMeetId(), guests: [MENTOR] } })).code === 400)
const mm = await call({ type: 'month', from: '2026-12-27', to: '2027-02-06' })
t('M16 the month lists our meetings with their kind and guest, and keeps the hour taken', mm.body.meets.length === 3 && mm.body.meets.some((m) => m.kind === 'tour' && m.place.includes('חנקין')) && mm.body.meets.every((m) => m.email === 'dana@example.com') && mm.body.busy.filter((b) => b.meet).length === 3 && mm.body.ours.length === 1)
t('M17 cancelling tells the guests; a course meeting cannot be cancelled from here', (await call({ type: 'meet-cancel', id: mid })).body.how === 'cancelled' && events.get(mid).status === 'cancelled' && (await call({ type: 'meet-cancel', id: id1 })).code === 400)
const pp = await call({ type: 'person', person: { name: 'יוסי לוי', email: 'YOSSI@x.co', phone: '050-1' } })
t('M18 a person is typed once, listed, and forgotten', pp.body.person.email === 'yossi@x.co' && (await call({ type: 'people' })).body.people.map((x) => x.name).join() === 'יוסי לוי' && (await call({ type: 'person', person: { name: 'x', email: MENTOR } })).code === 400 && (await call({ type: 'person-forget', email: 'yossi@x.co' })).body.ok && !(await call({ type: 'people' })).body.people.length)
const c2 = await call({ type: 'connect', tab: 'meet' }), st2 = new URL(c2.body.url).searchParams.get('state'), n2 = JSON.parse(Buffer.from(st2.split('.')[1], 'base64url').toString())
t('M19 connecting from this tab comes back to it', n2.b === 'meet' && !JSON.parse(Buffer.from(new URL((await call({ type: 'connect', tab: 'evil' })).body.url).searchParams.get('state').split('.')[1], 'base64url').toString()).b)
const ms = readFileSync(new URL('../src/pages/admin/MeetTab.jsx', import.meta.url), 'utf8')
t('M20 the screen has our own pickers, and none of the browser', !/<select|type="(time|date|number)"/.test(ms))
t('C14 an invite without a student is refused', (await call({ type: 'send', invite: { ...inv, guests: [MENTOR] } })).code === 400)
t('C15 disconnecting forgets the token', (await call({ type: 'disconnect' })).body.ok && !config.has('google_calendar_invites'))
process.exit(fail)
