// The academy tables in memory, on top of scripts/library-fake.mjs (scripts/academy-tests.mjs and the browser walk-through)
import crypto from 'node:crypto'
import { fake } from './library-fake.mjs'
export function academyFake(o) {
  const w = fake(o), T = { acad_students: [], acad_sessions: [], acad_events: [], acad_messages: [] }, J = (s, b) => new Response(b === undefined ? null : JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } }), base = w.fetch
  const DEF = { acad_students: () => ({ id: crypto.randomUUID(), phone: '', pass_hash: null, setup_hash: null, setup_until: null, status: 'invited', modules: [], view_until: null, tools_until: null, tools_on: true, progress: {}, last_login: null, created_at: new Date().toISOString() }), acad_sessions: () => ({ created_at: new Date().toISOString(), seen_at: new Date().toISOString() }), acad_events: () => ({ id: T.acad_events.length + 1, at: new Date().toISOString(), student_id: null, module: null, resource: '', result: 'ok', meta: {} }), acad_messages: () => ({ id: crypto.randomUUID(), reply: null, reply_by: null, replied_at: null, created_at: new Date().toISOString() }) }
  const path = (row, k) => k.split('->').reduce((o, y) => o?.[y], row), test = (row, k, v) => { const x = path(row, k); if (v === 'is.null') return x == null; if (v === 'not.is.null') return x != null; const [, op, y] = /^(\w+)\.([\s\S]*)$/.exec(v); return op === 'eq' ? String(x) === y : op === 'neq' ? String(x) !== y : op === 'gte' ? String(x) >= y : op === 'in' ? y.slice(1, -1).split(',').includes(String(x)) : false }
  w.t = T; w.mails = []; w.pushes = []; w.pushCode = 201
  w.fetch = async (u, q = {}) => {
    const url = new URL(String(u)), m = q.method || 'GET', p = url.pathname.replace('/rest/v1/', '')
    if (url.hostname === 'api.resend.com') { w.mails.push(JSON.parse(q.body)); return J(200, {}) }
    if (/googleapis\.com$|push\.apple\.com$/.test(url.hostname)) { w.pushes.push({ url: String(u), headers: q.headers, body: q.body }); return new Response(null, { status: w.pushCode }) }
    if (p === 'rpc/acad_progress') { const b = JSON.parse(q.body), s = T.acad_students.find((x) => x.id === b.p_student); for (const [k, v] of Object.entries(b.p_patch)) { if (v && typeof v === 'object') { const part = { ...s.progress[k] }; for (const [i, y] of Object.entries(v)) part[i] = y && typeof y === 'object' && !Array.isArray(y) ? { ...part[i], ...y } : y; s.progress = { ...s.progress, [k]: part } } else s.progress = { ...s.progress, [k]: v } } return J(200, s.progress) }
    if (p === 'engine_docs' && url.searchParams.get('select') === 'data' && url.searchParams.get('id') && m === 'GET') { const id = url.searchParams.get('id').replace('eq.', ''), d = w.rows.get(id); return J(200, d ? [{ data: d }] : []) }
    if (!T[p]) return base(u, q)
    if (new Headers(q.headers).get('authorization') !== 'Bearer service') throw new Error(`without the service key: ${p}`)
    w.calls.push(`${m} ${p}`); const f = [...url.searchParams].filter(([k]) => !['select', 'order', 'limit'].includes(k)); let hit = T[p].filter((r) => f.every(([k, v]) => test(r, k, v)))
    if (m === 'POST') { const b = JSON.parse(q.body); if (p === 'acad_students' && T[p].some((x) => x.email === b.email)) return J(409, {}); const r = { ...DEF[p](), ...b }; T[p].push(r); return J(201, [r]) }
    if (m === 'PATCH') { if (p === 'acad_events') return J(400, {}); hit.forEach((r) => Object.assign(r, JSON.parse(q.body))); return J(200, hit) }
    if (m === 'DELETE') { T[p] = T[p].filter((r) => !hit.includes(r)); if (p === 'acad_students') for (const k of ['acad_sessions', 'acad_messages']) T[k] = T[k].filter((r) => T.acad_students.some((s) => s.id === r.student_id)); return new Response(null, { status: 204 }) }
    if (/desc/.test(url.searchParams.get('order') || '')) hit = hit.toReversed()
    const cols = url.searchParams.get('select'); return J(200, hit.slice(0, +url.searchParams.get('limit') || 1e4).map((r) => (cols === '*' ? r : Object.fromEntries(cols.split(',').map((c) => { const [a, b] = c.includes(':') ? c.split(':') : [c, c]; return [a, path(r, b)] })))))
  }
  return w
}
export async function hit(handler, { cookie, staff, body, headers = {}, ip = '1.1.1.1', method = 'POST' }) {
  const r = { headers: {} }
  await handler({ method, headers: { host: 'site.test', origin: 'https://site.test', 'content-type': 'application/json', 'x-real-ip': ip, 'user-agent': 'test', ...(cookie ? { cookie } : {}), ...(staff ? { authorization: `Bearer ${staff}` } : {}), ...headers }, body }, { setHeader(k, v) { r.headers[k] = v }, status(c) { r.code = c; return this }, json(b) { r.body = b } })
  const c = /__Secure-acad=([^;]*)/.exec(r.headers['Set-Cookie'] || ''); if (c?.[1]) r.cookie = `__Secure-acad=${c[1]}`; return r
}
