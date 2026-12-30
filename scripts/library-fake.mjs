// An in-memory Supabase for server/library.js: rows, one private bucket and signed addresses (scripts/library-tests.mjs)
export function fake({ used = 600e6, quota = 1073741824, publicBucket = false } = {}) {
  const w = { rows: new Map(), col: new Map(), files: new Map(), bucket: null, users: { staff: { id: 'u1', email: 'shlomi@test' }, other: { id: 'u2', email: 'x@test' } }, failInsert: false, calls: [] }
  if (publicBucket) w.bucket = { public: true }
  const J = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  w.fetch = async (u, o = {}) => {
    const url = new URL(String(u)), p = url.pathname, m = o.method || 'GET', h = new Headers(o.headers), tok = (h.get('authorization') || '').replace('Bearer ', ''), body = () => JSON.parse(o.body || '{}'), service = tok === 'service'; w.calls.push(`${m} ${p}`)
    if (p === '/auth/v1/user') return w.users[tok] ? J(200, w.users[tok]) : J(401, {})
    if (p.endsWith('/rpc/is_site_staff')) return J(200, tok === 'staff')
    if (!service) throw new Error(`without the service key: ${p}`)
    if (p.endsWith('/rpc/storage_usage')) return J(200, { storage_bytes: used, quota_bytes: quota })
    if (p === '/rest/v1/social_config') { w.cfg ||= new Map(); const k = (url.searchParams.get('key') || '').replace('eq.', ''); if (m === 'POST') { const b = body(); w.cfg.set(b.key, b.value); return J(201) } if (m === 'DELETE') { w.cfg.delete(k); return new Response(null, { status: 204 }) } return J(200, w.cfg.has(k) ? [{ value: w.cfg.get(k) }] : []) }
    if (p === '/rest/v1/engine_docs') {
      const id = (url.searchParams.get('id') || '').replace('eq.', ''), token = (url.searchParams.get('data->share->>token') || '').replace('eq.', '')
      if (m === 'POST') { if (w.failInsert) return J(500, {}); const b = body(), pre = h.get('prefer') || ''; if (/ignore-duplicates/.test(pre) && w.rows.has(b.id)) return J(200, []); w.rows.set(b.id, b.data); w.col.set(b.id, b.collection || 'library'); return J(201, /representation/.test(pre) ? [{ id: b.id, data: b.data }] : undefined) }
      const col = (url.searchParams.get('collection') || '').replace('eq.', ''), was = (url.searchParams.get('data->>at') || '').replace('eq.', '')
      const hit = [...w.rows].filter(([k, d]) => (!id || k === id) && (!col || (w.col.get(k) || 'library') === col) && (!was || d.at === was) && (!token || d.share?.token === token))
      if (m === 'PATCH') { for (const [k] of hit) w.rows.set(k, body().data); return J(200, hit.map(([k]) => ({ id: k, data: w.rows.get(k) }))) }
      if (m === 'DELETE') { for (const [k] of hit) w.rows.delete(k); return new Response(null, { status: 204 }) }
      return J(200, hit.map(([k, data]) => ({ id: k, data })))
    }
    const s = p.replace('/storage/v1/', '')
    if (s === 'bucket/library') return w.bucket ? J(200, w.bucket) : J(400, {})
    if (s === 'bucket') { w.bucket = { public: body().public }; return J(200, {}) }
    if (s.startsWith('object/upload/sign/library/')) return J(200, { url: `/object/upload/sign/library/${s.split('/').pop()}?token=up` })
    if (s.startsWith('object/sign/library/')) { const f = s.split('/').pop(); return w.files.has(f) ? J(200, { signedURL: `/object/sign/library/${f}?token=t` }) : J(400, {}) }
    if (s.startsWith('object/info/library/')) { const f = w.files.get(s.split('/').pop()); return f ? J(200, { size: f.length }) : J(404, {}) }
    if (s === 'object/library' && m === 'DELETE') { for (const x of body().prefixes) w.files.delete(x); return J(200, []) }
    if (s.startsWith('object/library/')) { const f = s.split('/').pop(); if (m === 'POST') { w.files.set(f, Buffer.from(o.body)); return J(200, {}) } return w.files.has(f) ? new Response(w.files.get(f)) : J(404, {}) }
    throw new Error(`unexpected ${m} ${p}`)
  }
  return w
}
export async function ask(handler, token, body, more = {}) { const r = {}; await handler({ method: 'POST', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...more }, body }, { setHeader() {}, status(c) { r.code = c; return this }, json(b) { r.body = b } }); return r }
