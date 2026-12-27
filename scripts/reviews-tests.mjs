// Google review requests over WhatsApp: the texts, the lists, the pace and the queue (src/lib/reviews, server/reviews.js), against a
// pretend database and a pretend line. Run: node scripts/reviews-tests.mjs
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import * as C from '../src/lib/reviews/core.js'
import { readContacts } from '../src/lib/reviews/readFile.js'
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name) }

await t('R1 every ready text passes the rules it is held to, and there are texts for everyone', () => {
  assert.ok(C.TEMPLATES.length >= 220); assert.equal(new Set(C.TEMPLATES.map((x) => x.text)).size, C.TEMPLATES.length); assert.equal(new Set(C.TEMPLATES.map((x) => x.id)).size, C.TEMPLATES.length)
  for (const x of C.TEMPLATES) { assert.equal(C.textProblem(x.text), '', x.id); assert.ok(!/ [-–—] /.test(x.text), x.id); const r = C.render(x.text, { name: 'דנה לוי', project: 'חנקין 41' }, 'https://g.page/x'); assert.equal(r.includes('https://g.page/x'), !x.kind.startsWith('site'), x.id); assert.ok( !/[{}]/.test(r) && !r.includes('הסר'), x.id) }
  for (const [k] of C.KINDS) for (const e of ['00', '01', '02', '03']) { const got = C.templateFor({ phone: '97250000000' + e, kind: k }).kind; assert.ok(got === k || (['project', 'build', 'watch', 'deal', 'land', 'other'].includes(k) && got === 'any'), `${k}: ${got}`) }
  for (const [k] of C.TEXT_GROUPS) assert.ok(C.TEMPLATES.filter((x) => x.kind === k).length >= 4, k)
  // people who were not clients are asked only about work done together
  for (const x of C.TEMPLATES.filter((y) => ['partner', 'supplier', 'shlomi', 'friend', 'investor'].includes(y.kind))) assert.match(x.text, /עבד|עובד|עבוד|ביצע|פרויקט|שטח|אתר|שותפ|עסקאות|שותף|לבנות|יזם|התנהלנו|בעיה|ליווי/, x.id)
  for (const [k] of C.STYLES) assert.ok(C.TEMPLATES.filter((x) => x.style === k).length >= 6, k); assert.ok(C.TEMPLATES.every((x) => x.kind === 'site-reminder' || C.STYLES.some(([k]) => k === x.style)))
  assert.equal(C.templateFor({ phone: '1', kind: 'partner', count: 1, sentTpl: 'site-colleague' }).id, 'site-remind')
  assert.equal(C.templateFor({ phone: '1', kind: 'build', count: 1 }, 'warm').kind, 'reminder')
  assert.ok(C.render('היי {שם}, {קישור}', { name: '' }, 'U').startsWith('היי, U')); assert.ok(C.render('היי {שם},', { name: 'משפחת לוי' }, '').startsWith('היי משפחת לוי,'))
})
await t('R2 a text that asks for stars, offers something or has no link is refused', () => { for (const x of ['', 'נשמח לביקורת שלכם בגוגל בבקשה', 'תנו לנו 5 כוכבים בבקשה {קישור}', 'כתבו ביקורת וקבלו הנחה {קישור}', 'נשמח לביקורת חיובית מכם {קישור}']) assert.ok(C.textProblem(x), x); for (const x of ['אפשר להשיב כאן בוואטסאפ, ונפרסם רק באישורכם', 'איך התנהלה העבודה ומי מתנהל מולכם? {קישור}']) assert.equal(C.textProblem(x), '', x) })
await t('R3 phones in every form', () => {
  for (const p of ['054-304-9491', '0543049491', '+972 54 304 9491', '972543049491', '543049491', '+972(0)54-3049491', '9.72543049491E11', '00972543049491', 543049491]) assert.equal(C.phoneOf(p), '972543049491', String(p))
  for (const p of ['', '03-5551234', '12345', '05430494', 'דנה', null, '2026-12-27']) assert.equal(C.phoneOf(p), '', String(p))
  assert.equal(C.phoneOf('+1 415 555 0100'), '14155550100')
})
await t('R4 lists: pasted from Excel, commas, free text, phone cards; doubles and bad rows are told apart', () => {
  let r = C.parseText('שם פרטי\tשם משפחה\tנייד\tפרויקט\nדנה\tלוי\t050-1112233\tחנקין 41\nרון\tכהן\t0501112233\t\nגיל\tבר\t03-1234567\t')
  assert.deepEqual(r.people, [{ phone: '972501112233', name: 'דנה לוי', project: 'חנקין 41' }]); assert.equal(r.twice, 1); assert.equal(r.bad.length, 1)
  r = C.parseText('דנה לוי, 0501112233\nרון כהן 052-9998877\n"כהן, משה";x'); assert.deepEqual(r.people.map((p) => [p.name, p.phone]), [['דנה לוי', '972501112233'], ['רון כהן', '972529998877']])
  r = C.parseText('0501112233\n0529998877'); assert.equal(r.people.length, 2); assert.equal(r.people[0].name, '')
  r = C.parseText('BEGIN:VCARD\nVERSION:3.0\nFN:דנה לוי\nTEL;TYPE=CELL:+972-50-111-2233\nEND:VCARD\nBEGIN:VCARD\nFN:רון\nitem1.TEL:0529998877\nEND:VCARD'); assert.deepEqual(r.people.map((p) => p.name), ['דנה לוי', 'רון'])
})
await t('R5 a real xlsx file', async () => {
  const files = { 'xl/sharedStrings.xml': '<sst><si><t>שם</t></si><si><t>טלפון</t></si><si><t>דנה &amp; רון</t></si></sst>', 'xl/worksheets/sheet1.xml': '<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"/><c r="C2"><v>501112233</v></c></row></sheetData>' }
  const parts = [], dir = []; let off = 0
  for (const [name, body] of Object.entries(files)) { const nb = Buffer.from(name), z = deflateRawSync(Buffer.from(body)), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt16LE(nb.length, 26); const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42); parts.push(h, nb, z); dir.push(c, nb); off += 30 + nb.length + z.length }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16)
  const r = await readContacts(new File([Buffer.concat([...parts, cd, end])], 'list.xlsx')); assert.deepEqual(r.people, [{ phone: '972501112233', name: 'דנה & רון', project: '' }])
  await assert.rejects(() => readContacts(new File(['x'], 'list.xlsx')), /להעתיק את הטבלה/)
})
await t('R5b one-tap changes keep every text whole: its link, its name, one signature, and nothing that was not offered', () => {
  const all = { hello: 'שלום', sign: 'shlomi', extras: C.EXTRAS.map((e) => e[0]), note: 'היה כיף לראות אתכם.' }
  for (const x of C.TEMPLATES) { const y = C.tweaked(x.text, all); assert.equal(C.textProblem(y), '', x.id); assert.equal(y.includes('{קישור}'), x.text.includes('{קישור}'), x.id); assert.equal((y.match(/(תודה|בברכה), (שלומי|קבוצת|אפיק)/g) || []).length, 1, x.id); assert.ok(y.startsWith('שלום {שם}, היה כיף לראות אתכם.'), x.id + y.slice(0, 60)); assert.ok(C.render(y, { name: 'דנה' }, 'https://g.page/r/abcdefghijk/review').length < 1500) }
  assert.equal(C.cleanTweak({ hello: 'יו', sign: 'x', extras: ['x'], note: ' ' }), null); assert.equal(C.tweaked('א', null), 'א'); assert.ok(!C.cleanTweak({ note: 'שלום {קישור}' }).note.includes('{'))
})
await t('R6 sending hours in Israel: not at night, not on Friday afternoon, not on Saturday', () => {
  assert.ok(C.open(Date.parse('2026-12-27T10:00Z'))); for (const x of ['2026-12-27T06:00Z', '2026-12-27T19:00Z', '2027-01-01T12:00Z', '2027-01-02T10:00Z']) assert.ok(!C.open(Date.parse(x)), x)
  assert.equal(new Date(C.nextOpen(Date.parse('2027-01-01T12:00Z'))).toISOString(), '2027-01-03T07:30:00.000Z'); assert.equal(C.dayOf(C.nextDay(Date.parse('2026-12-27T10:00Z'))), '2026-12-28')
  assert.ok(C.gapMs(() => 0) >= 60000); assert.equal(C.daysFor(25, 10, 5), 3); assert.equal(C.daysFor(3, 10, 0), 1)
})
await t('R7 who asked to stop', () => { for (const x of ['הסר', 'תסירו אותי', 'הסר.', 'אל תשלחו לי', 'STOP']) assert.ok(C.wantsOut(x), x); for (const x of ['כתבתי, תודה', 'הסרתי את הגדר', '']) assert.ok(!C.wantsOut(x), x) })

// ---------- the server ----------
Object.assign(process.env, { SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', GREENAPI_ID_INSTANCE: '7700111', GREENAPI_TOKEN: 'line-SECRET', AI_CONTROL_SECRET: 'x'.repeat(20) })
const store = new Map(); let sent = [], lineSays = 200, has = true, incoming = []
globalThis.fetch = async (url, o = {}) => {
  url = decodeURIComponent(String(url)); const J = (status, b) => ({ ok: status < 300, status, json: async () => b, text: async () => JSON.stringify(b) }), who = String(o.headers?.Authorization || '').slice(7)
  await new Promise((r) => setTimeout(r, 1))
  if (url.endsWith('/auth/v1/user')) return ['staff', 'other'].includes(who) ? J(200, { id: who }) : J(401, {})
  if (url.endsWith('/rpc/is_site_staff')) return J(200, who === 'staff')
  if (url.includes('/site_settings')) return J(200, [])
  if (url.includes('/sendMessage/')) { if (lineSays === 'slow') throw Object.assign(new Error('x'), { name: 'AbortError' }); if (lineSays === 200) sent.push(JSON.parse(o.body)); return J(lineSays, {}) }
  if (url.includes('/checkWhatsapp/')) return J(200, { existsWhatsapp: has })
  if (url.includes('/lastIncomingMessages/')) return J(200, incoming)
  const id = /[?&]id=eq\.([^&]+)/.exec(url)?.[1], cond = [...url.matchAll(/data->>(\w+)=eq\.([^&]*)/g)]
  if (o.method === 'POST') { for (const r of JSON.parse(o.body)) if (!(o.headers.Prefer.includes('ignore') && store.has(r.id))) store.set(r.id, r.data); return J(201, null) }
  if (o.method === 'DELETE') { store.delete(id); return J(204, null) }
  if (o.method === 'PATCH') { const d = store.get(id); if (!d || cond.some(([, k, v]) => String(d[k]) !== v)) return J(200, []); store.set(id, JSON.parse(o.body).data); return J(200, [{ data: store.get(id) }]) }
  return J(200, id ? (store.has(id) ? [{ data: structuredClone(store.get(id)) }] : []) : [...store].map(([i, d]) => ({ id: i, data: structuredClone(d) })))
}
const { default: handler, tick } = await import('../server/reviews.js')
const call = async (who, body) => { const out = {}; await handler({ method: 'POST', headers: { authorization: 'Bearer ' + who }, body }, { setHeader() {}, status(c) { out.code = c; return this }, json(b) { out.body = b } }); return out }
const NOON = Date.parse('2026-12-27T10:00Z'), people = (k) => Array.from({ length: k }, (_, i) => ({ name: `לקוח ${i}`, phone: `05011122${String(i).padStart(2, '0')}`, kind: 'build' }))
const reset = async (k, cap = 5) => { store.clear(); sent = []; lineSays = 200; has = true; incoming = []; await call('staff', { type: 'add', people: people(k) }); await call('staff', { type: 'list' }); await call('staff', { type: 'settings', cap }); return call('staff', { type: 'queue', phones: [...store.keys()].filter((x) => x !== '_queue'), real: true }) }

await t('R8 only site staff; the job may tick and nothing else', async () => {
  for (const type of ['list', 'add', 'queue', 'tick']) for (const who of ['', 'other']) assert.equal((await call(who, { type })).code, 401)
  assert.equal((await call('x'.repeat(20), { type: 'list' })).code, 401); const r = await call('x'.repeat(20), { type: 'tick' }); assert.equal(r.code, 200); assert.deepEqual(Object.keys(r.body).sort(), ['left', 'line', 'nextAt', 'state'])
})
await t('R9 one message at a time: ten callers at once send one', async () => { const q = await reset(4); assert.equal(q.body.queued, 4); await Promise.all(Array.from({ length: 10 }, () => tick(NOON))); assert.equal(sent.length, 1); await tick(NOON + 1000); assert.equal(sent.length, 1); await tick(NOON + 200e3); assert.equal(sent.length, 2); assert.notEqual(sent[0].chatId, sent[1].chatId) })
await t('R10 the daily cap, and nothing at night', async () => {
  await reset(8); for (let i = 0; i < 12; i++) await tick(NOON + i * 200e3); assert.equal(sent.length, 5); const r = await tick(NOON + 9e6); assert.equal(r.state, 'wait'); assert.equal(C.dayOf(r.nextAt), '2026-12-28')
  await tick(Date.parse('2026-12-28T02:00Z')); assert.equal(sent.length, 5); await tick(Date.parse('2026-12-28T09:00Z')); assert.equal(sent.length, 6)
})
await t('R11 a person gets it once: not queued again, not after "wrote", "stop" or two messages', async () => {
  await reset(1); await tick(NOON); const p = '972501112200', again = () => call('staff', { type: 'queue', phones: [p], real: true }).then((r) => r.body.queued)
  assert.equal(await again(), 0); store.get(p).asked = '2026-11-01T10:00:00Z'; assert.equal(await again(), 1); await tick(NOON + 1e6); assert.equal(sent.length, 2); assert.ok(C.TEMPLATES.filter((x) => x.kind === 'reminder').some((x) => x.id === store.get(p).sentTpl))
  store.get(p).asked = '2026-11-01T10:00:00Z'; assert.equal(await again(), 0); store.get(p).count = 1; await call('staff', { type: 'patch', phone: p, patch: { wrote: true } }); assert.equal(await again(), 0)
  await call('staff', { type: 'add', people: [{ name: 'אחר', phone: '0501112200' }] }); assert.equal(store.get(p).wrote, true)
})
await t('R12 "הסר" stops for good, and another answer is only noted', async () => {
  await reset(3); await tick(NOON); const [a] = [...store.keys()].filter((k) => store.get(k).status === 'sent'); incoming = [{ chatId: a + '@c.us', timestamp: Date.now() / 1000 + 60, textMessage: 'הסר' }]
  await tick(NOON + 2 * 3600e3); assert.equal(store.get(a).optout, true); assert.ok(C.blocked(store.get(a)))
})
await t('R13 trouble on the line: a timeout is never sent again, a quota waits an hour, a dead line stops the queue, no WhatsApp is skipped', async () => {
  await reset(2); lineSays = 'slow'; await tick(NOON); lineSays = 200; await tick(NOON + 200e3); assert.equal(sent.length, 1); assert.equal([...store.values()].filter((d) => d.status === 'unclear').length, 1); assert.equal((await tick(NOON + 400e3)).state, 'empty')
  await reset(1); lineSays = 466; assert.equal((await tick(NOON)).state, 'later'); lineSays = 200; await tick(NOON + 600e3); assert.equal(sent.length, 0); await tick(NOON + 3700e3); assert.equal(sent.length, 1)
  await reset(2); lineSays = 401; assert.equal((await tick(NOON)).state, 'paused'); lineSays = 200; await tick(NOON + 1e6); assert.equal(sent.length, 0); await call('staff', { type: 'settings', paused: false }); await tick(NOON + 2e6); assert.equal(sent.length, 1)
  await reset(1); has = false; await tick(NOON); assert.equal(sent.length, 0); assert.equal([...store.values()].find((d) => d.kind).status, 'nowa')
})
await t('R14 sending needs the confirmation and a proper text; cancel and pause work; the token is never in an answer', async () => {
  await reset(2); await call('staff', { type: 'cancel' }); assert.equal((await tick(NOON)).state, 'empty'); const phones = [...store.keys()].filter((x) => x !== '_queue')
  assert.equal((await call('staff', { type: 'queue', phones })).code, 400); assert.equal((await call('staff', { type: 'queue', phones, real: true, text: 'קבלו מתנה על ביקורת {קישור}' })).code, 400)
  await call('staff', { type: 'queue', phones, real: true, text: 'היי {שם}, הנוסח שלי לבקשה: {קישור}' }); await call('staff', { type: 'settings', paused: true }); assert.equal((await tick(NOON)).state, 'paused'); await call('staff', { type: 'settings', paused: false }); await tick(NOON); assert.match(sent[0].message, /^היי לקוח, הנוסח שלי לבקשה: https:\/\/g\.page/)
  const l = await call('staff', { type: 'list' }); assert.equal(l.body.people.length, 2); assert.ok(!JSON.stringify(l.body).includes('SECRET'))
  const s = await call('staff', { type: 'settings', saveTemplate: { label: 'שלי', text: 'היי {שם}, נשמח לביקורת: {קישור}' } }); assert.equal(s.body.queue.templates.length, 1)
})
await t('R15 through the Afik Hanahal line: one message, never again the other way; it says who answered', async () => {
  process.env.FINANCE_WHATSAPP_WEBHOOK_TOKEN = 'shared-SECRET'; const before = globalThis.fetch; let afik = [], answer = { ok: true }, status = 200, replies = {}
  globalThis.fetch = async (u, o = {}) => { u = String(u); if (!u.startsWith('https://www.afikhanahal.co.il/')) return before(u, o); const b = JSON.parse(o.body); assert.equal(o.headers.Authorization, 'Bearer shared-SECRET'); assert.ok(!u.includes('SECRET')); const J = (x) => ({ ok: status < 300, status, json: async () => x }); if (b.check) return J({ ok: true }); if (u.endsWith('kurkoos-replies')) return J({ ok: true, replies }); afik.push(b); if (answer === 'slow') throw Object.assign(new Error('x'), { name: 'TimeoutError' }); return J(answer) }
  await reset(1); await tick(NOON); assert.equal(afik.length, 1); assert.equal(sent.length, 0); assert.ok(!afik[0].text.includes('הסר') && afik[0].text.includes('קורקוס')); const [p] = [...store.keys()].filter((k) => store.get(k).status === 'sent')
  replies = { [p]: { at: '2026-12-27T12:00:00Z', out: true } }; await call('staff', { type: 'add', people: [{ name: 'ב', phone: '0529998877' }] }); await call('staff', { type: 'queue', phones: ['972529998877'], real: true, tweak: { sign: 'afik' } }); await tick(NOON + 2 * 3600e3); assert.equal(store.get(p).optout, true); assert.match(afik.at(-1).text, /תודה, אפיק הנחל/)
  await reset(1); answer = 'slow'; await tick(NOON); assert.equal(sent.length, 0); assert.equal([...store.values()].filter((d) => d.status === 'unclear').length, 1)
  await reset(1); answer = { ok: false, optout: true }; await tick(NOON); assert.equal([...store.values()].filter((d) => d.optout).length, 1); assert.equal(sent.length, 0)
  await reset(1); status = 404; await tick(NOON); assert.equal(sent.length, 1); status = 200; answer = { ok: true }
  await reset(1); afik = []; await call('staff', { type: 'settings', afikUrl: 'https://g.page/r/AFIK/review' }); assert.equal((await call('staff', { type: 'settings', afikUrl: 'https://evil.com' })).code, 400); await call('staff', { type: 'patch', phone: '972501112200', patch: { kind: 'deal' } }); await tick(NOON); assert.match(afik[0].text, /r\/AFIK/); globalThis.fetch = before; delete process.env.FINANCE_WHATSAPP_WEBHOOK_TOKEN
})
console.log(`${n}/16 passed`)
