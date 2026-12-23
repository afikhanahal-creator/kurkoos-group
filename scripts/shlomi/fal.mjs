// fal.ai queue client: submit once, wait, read. A paid job is never submitted twice because of a network hiccup while waiting.
import { readFileSync } from 'node:fs'
const KEY = () => process.env.FAL_KEY
const H = () => ({ Authorization: `Key ${KEY()}`, 'Content-Type': 'application/json' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const safe = (t) => String(t || '').replaceAll(KEY() || '\u0000', '***').replace(/data:[^"\s]{60,}/g, 'data:…').slice(0, 500)
export const dataUri = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`

export async function fal(model, input, { minutes = 25 } = {}) {
  const r = await fetch(`https://queue.fal.run/${model}`, { method: 'POST', headers: H(), body: JSON.stringify(input) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.status_url) {
    if (r.status === 401) throw new Error('המפתח של fal לא תקין')
    if (r.status === 403) throw new Error('fal סירב: אין יתרה בחשבון או שאין הרשאה. ' + safe(JSON.stringify(j)))
    throw new Error(`fal ${model} ${r.status}: ${safe(JSON.stringify(j))}`)
  }
  const until = Date.now() + minutes * 60_000
  while (Date.now() < until) {
    await sleep(4000)
    const s = await fetch(j.status_url, { headers: H() }).then((x) => x.json()).catch(() => null)
    if (!s || s.status === 'IN_QUEUE' || s.status === 'IN_PROGRESS') continue
    if (s.status !== 'COMPLETED' || s.error) throw new Error(`fal ${model}: ${safe(s.error || JSON.stringify(s))}`)
    for (let i = 0; i < 4; i++) {
      const o = await fetch(j.response_url, { headers: H() }).catch(() => null)
      if (o?.ok) return o.json()
      if (o && o.status < 500) throw new Error(`fal ${model} ${o.status}: ${safe(await o.text())}`)
      await sleep(3000)
    }
    throw new Error(`fal ${model}: התוצאה לא נקראה`)
  }
  throw new Error(`fal ${model}: לא הסתיים אחרי ${minutes} דקות`)
}
export async function save(url, path) {
  const { writeFileSync } = await import('node:fs')
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url).catch(() => null)
    if (r?.ok) { writeFileSync(path, Buffer.from(await r.arrayBuffer())); return path }
    await sleep(2500)
  }
  throw new Error('הורדת הקובץ נכשלה')
}
