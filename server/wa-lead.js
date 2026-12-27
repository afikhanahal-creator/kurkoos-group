// Someone wrote to the office's WhatsApp from a button of this site: a lead on the board (owner, 2026-12-27). Until then only forms
// became leads, and most people press WhatsApp. The Afik Hanahal system, which owns the line, tells us (lib/kurkoos-bridge.js there):
//   POST { kind: 'open', id, phone, name, text, at }     a new inquiry
//   POST { kind: 'choice', id, phone, name, text, at }   a button they tapped in our automatic answer: added to their lead
// Authorization: Bearer FINANCE_WHATSAPP_WEBHOOK_TOKEN, the token the two sites already share. Nothing is sent to the person from here.
import crypto from 'node:crypto'
import { phoneOf } from '../src/lib/reviews/core.js'
import { withoutMark } from '../src/lib/waMark.js'

const KEEP_DAYS = 30
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
async function db(path, init = {}) {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const r = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', ...init.headers } })
  if (!r.ok) throw new Error(`database: HTTP ${r.status}`)
  return r.status === 204 ? null : r.json().catch(() => null)
}
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n)
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y) }
const local = (p) => (/^9725\d{8}$/.test(p) ? `0${p.slice(3)}` : `+${p}`)

/** What to do with the event, given the leads of the last 30 days: { insert } | { id, patch } | { skip } */
export function planLead(e, recent, now = Date.now()) {
  const mine = recent.filter((l) => phoneOf(l.phone) === e.phone).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0]
  const words = withoutMark(e.text), said = e.kind === 'choice' ? `בחרו: ${words}` : words || 'פנו מכפתור הוואטסאפ באתר'
  if (mine) {
    const old = String(mine.message || '')
    // someone whose inquiry was closed and who writes again on another day is a new lead
    const again = e.kind === 'open' && ['lost', 'won'].includes(mine.status) && now - Date.parse(mine.created_at) > 86400e3
    if (!again && old.includes(said)) return { skip: 'known' }
    if (!again) return { id: mine.id, patch: { message: `${old}${old ? '\n' : ''}${e.kind === 'open' && old ? 'כתבו בוואטסאפ: ' : ''}${said}`.slice(0, 2000), ...(e.kind === 'choice' && !mine.project ? { project: { he: words } } : {}) } }
  }
  if (e.kind === 'choice') return { skip: 'no lead' }
  return { insert: { name: e.name || 'פנייה בוואטסאפ', phone: local(e.phone), message: said, source: 'whatsapp', status: 'new' } }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
  if (!same(String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim(), String(process.env.FINANCE_WHATSAPP_WEBHOOK_TOKEN || '').trim())) { res.status(401).json({ error: 'unauthorized' }); return }
  let b = req.body
  if (typeof b === 'string') { try { b = JSON.parse(b) } catch { b = {} } }
  b = b || {}
  const e = { kind: b.kind, phone: phoneOf(`+${String(b.phone || '').replace(/\D/g, '')}`), name: line(b.name, 120), text: line(b.text, 1000) }
  if (!['open', 'choice'].includes(e.kind) || !e.phone) { res.status(400).json({ error: 'bad request' }); return }
  try {
    const since = new Date(Date.now() - KEEP_DAYS * 86400e3).toISOString()
    const plan = planLead(e, (await db(`leads?created_at=gte.${since}&select=id,phone,message,project,status,created_at&order=created_at.desc&limit=1000`)) || [])
    if (plan.insert) await db('leads', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(plan.insert) })
    else if (plan.patch) await db(`leads?id=eq.${encodeURIComponent(plan.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(plan.patch) })
    res.status(200).json({ ok: true, did: plan.insert ? 'added' : plan.patch ? 'updated' : plan.skip })
  } catch { res.status(502).json({ error: 'save failed' }) }
}
