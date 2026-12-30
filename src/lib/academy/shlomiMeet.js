/* A meeting with Shlomi, sent from the calendar of Afik Hanahal (admin tab "זימון פגישה עם שלומי", MeetTab.jsx; server/course-invites.js).
   The office picks a person who is already in the system, picks what kind of meeting it is, and then only a day and an hour:
   - office: the office at Ha-Nagar 24, with the building, the floor and the way to the room
   - tour:   a project of ours, and its address comes from the project
   - video:  a Google Meet call, the link is made by Google with the event
   Shlomi is always a guest. One meeting is one event (its id is made once, when the meeting is first sent), so a second press never sends twice
   and a new date moves the same event. */
import { MENTOR, MENTOR_NAME, endOf, isMail, saidOf, TZ } from './meetInvite.js'

export const OFFICE = 'הנגר 24, הוד השרון, מגדלי Amy, בניין A, קומה 2, משרד בסוף המסדרון מצד שמאל, קבוצת קורקוס'
export const KINDS = {
  office: { label: 'פגישה במשרד', minutes: 60 },
  tour: { label: 'סיור בפרויקט', minutes: 60 },
  video: { label: 'שיחת וידאו', minutes: 45 },
}
export const MEET_TAG = 'shlomi'

/** an id Google takes (0-9 and a-v), of our meetings only */
export const isMeetId = (id) => /^km[0-9a-f]{32}$/.test(String(id || ''))
export function newMeetId() { const b = new Uint8Array(16); crypto.getRandomValues(b); return `km${[...b].map((x) => x.toString(16).padStart(2, '0')).join('')}` }

/** a project's name, as the CMS keeps it: text, or { he, en } */
export const projectName = (p) => { const n = p?.name; return String((n && typeof n === 'object' ? n.he || n.en : n) || '').trim() }
/** where the tour is: the project's own address, and its town when the address does not say it */
export function projectPlace(p) {
  const name = projectName(p), at = String(p?.address || '').trim(), town = String(p?.location || '').trim()
  const where = at && town && !at.includes(town) ? `${at}, ${town}` : at || town
  return where ? `${where}${name && !where.includes(name) ? ` (${name})` : ''}` : ''
}
/** the place of the meeting, by its kind. A video call has no place */
export const placeOf = (kind, project) => (kind === 'office' ? OFFICE : kind === 'tour' ? projectPlace(project) : '')

const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))
const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '')

/** what the invite says */
export function meetOf({ kind = 'office', project = null, person, day, time, minutes, note = '' }) {
  const k = KINDS[kind] ? kind : 'office', name = String(person?.name || '').trim(), first = name.split(/\s+/)[0] || '', pName = projectName(project), place = placeOf(k, project)
  const what = k === 'tour' ? `סיור ב${pName || 'פרויקט'} עם ${MENTOR_NAME}` : k === 'video' ? `שיחת וידאו עם ${MENTOR_NAME}` : `פגישה עם ${MENTOR_NAME} במשרד`
  const title = `${what}${name ? ` | ${name}` : ''}`
  const where = k === 'office' ? [`איפה: ${OFFICE}.`, 'מגיעים לבניין A במגדלי Amy, עולים לקומה 2, והמשרד בסוף המסדרון מצד שמאל.']
    : k === 'tour' ? [`איפה: ${place || 'כתובת הפרויקט תישלח בנפרד'}.`, 'נפגשים בכניסה לפרויקט. מומלץ נעליים סגורות.']
      : ['איך: שיחת וידאו ב-Google Meet. הקישור לשיחה נמצא בזימון הזה.']
  const details = [first && `שלום ${first},`, `${what}.`, String(note || '').trim(), '', ...where, ...(name ? [`עם: ${name}.`] : []), '', 'קבוצת קורקוס']
    .filter((x) => typeof x === 'string').filter((x, i, a) => x !== '' || (i > 0 && a[i - 1] !== '')).join('\n')
  const guests = [String(person?.email || '').trim().toLowerCase(), MENTOR].filter(isMail)
  const length = Math.round(+minutes) || KINDS[k].minutes
  return { kind: k, project: k === 'tour' ? String(project?.slug || '') : '', title, details, place, guests, day, time, minutes: length, ready: isDay(day) && isTime(time) && isMail(person?.email) && String(person.email).trim().toLowerCase() !== MENTOR && (k !== 'tour' || !!place) }
}

/** what the server sends to Google Calendar. Shlomi is always there, the place is the one the server worked out, at most 6 guests.
    A video call asks Google for a Meet link (the request id is the event id, so a second try does not make a second call) */
export function meetEventOf(m, id, place) {
  const e = endOf(m.day, m.time, m.minutes), guests = [...[...new Set((m.guests || []).map((g) => String(g).trim().toLowerCase()))].filter((g) => isMail(g) && g !== MENTOR).slice(0, 5), MENTOR]
  return { summary: String(m.title || '').slice(0, 300), description: String(m.details || '').slice(0, 4000), location: place || '', start: { dateTime: `${m.day}T${m.time}:00`, timeZone: TZ }, end: { dateTime: `${e.day}T${e.time}:00`, timeZone: TZ }, attendees: guests.map((email) => ({ email })), status: 'confirmed', extendedProperties: { private: { meet: MEET_TAG, kind: m.kind, project: m.project || '', said: saidOf(m) } }, guestsCanModify: false, reminders: { useDefault: true }, ...(m.kind === 'video' ? { conferenceData: { createRequest: { requestId: id, conferenceSolutionKey: { type: 'hangoutsMeet' } } } } : {}) }
}

/** a person the office meets: typed once, or already in the system (a student, a lead) */
export function cleanPerson(p = {}) {
  const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
  return { name: line(p.name, 80), email: line(p.email, 160).toLowerCase(), phone: line(p.phone, 30) }
}
