// The hand over of TikTok and YouTube videos to Metricool, for the scheduled task of docs/engine/tiktok-bridge.md.
//   node scripts/social-handoff.mjs due                                the videos to schedule now, ready for createScheduledPost
//   node scripts/social-handoff.mjs done <item_id> <tt|yt> <id> <uuid> this one is in Metricool
//   node scripts/social-handoff.mjs fail <item_id> <tt|yt> "<reason>"  Metricool refused it
// The task has no key of the site. GitHub Actions has one (AI_CONTROL_SECRET), so this starts .github/workflows/social-handoff.yml
// and reads its answer from the log. The log of a public repository is public, so the answer is encrypted for this run only.
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import '../supabase/functions/social/yt-meta.js'
import { isoToIsrael } from '../src/lib/socialVideos/core.js'

const REPO = 'afikhanahal-creator/kurkoos-group', FLOW = 'social-handoff.yml'

export function seal(text, key) {
  const k = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv)
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()])
  const pub = crypto.createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' })
  return [crypto.publicEncrypt({ key: pub, oaepHash: 'sha256' }, k), iv, c.getAuthTag(), body].map((x) => x.toString('base64')).join('.')
}
export function unseal(box, priv) {
  const [k, iv, tag, body] = box.split('.').map((x) => Buffer.from(x, 'base64'))
  const d = crypto.createDecipheriv('aes-256-gcm', crypto.privateDecrypt({ key: priv, oaepHash: 'sha256' }, k), iv)
  d.setAuthTag(tag); return Buffer.concat([d.update(body), d.final()]).toString('utf8')
}
/** what createScheduledPost needs for one line */
export function ready(x) {
  const post = { item_id: x.item_id, net: x.net, network: x.net === 'yt' ? 'youtube' : 'tiktok', label: x.label, israelTime: isoToIsrael(x.at), media: x.media_url, text: x.text }
  if (!/^https:\/\/(res\.cloudinary\.com\/hb7875r8|filnzlnvujnlazwcxbuq\.supabase\.co\/storage\/v1\/object\/public)\//.test(x.media_url || '')) return { ...post, skip: 'the video is not on our own storage' }
  if (x.net === 'tt') return { ...post, tiktokData: { privacyOption: 'PUBLIC_TO_EVERYONE', title: [...(x.title || x.label)].slice(0, 90).join(''), disableComment: false, disableDuet: false, disableStitch: false } }
  const Y = globalThis.ytMeta
  return { ...post, text: Y.description(x.text, x.link), youtubeData: Y.data({ name: x.label, text: x.text, exact: x.title && x.title !== x.label ? x.title : '' }) }
}

async function inActions() {
  const { AI_CONTROL_SECRET: secret, ASK, KEY } = process.env
  if (!secret) { console.error('AI_CONTROL_SECRET is not set'); process.exit(1) }
  const r = await fetch('https://www.kurkoos-group.co.il/api/social-videos', { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...JSON.parse(Buffer.from(ASK, 'base64').toString('utf8')), a: 'handoff' }), signal: AbortSignal.timeout(58_000) })
  const text = await r.text()
  console.log(`BOX:${seal(JSON.stringify({ http: r.status, text }), KEY)}`)
}

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 32e6 })
async function ask(body) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
  const nonce = crypto.randomBytes(9).toString('hex')
  gh('workflow', 'run', FLOW, '-R', REPO, '--ref', 'main', '-f', `nonce=${nonce}`, '-f', `ask=${Buffer.from(JSON.stringify(body)).toString('base64')}`, '-f', `key=${publicKey.export({ format: 'der', type: 'spki' }).toString('base64')}`)
  let run
  for (let i = 0; i < 60 && run?.status !== 'completed'; i++) {
    await wait(5000)
    run = JSON.parse(gh('run', 'list', '-R', REPO, '-w', FLOW, '-L', '20', '--json', 'databaseId,displayTitle,status,conclusion')).find((r) => r.displayTitle === `handoff ${nonce}`)
  }
  if (run?.status !== 'completed') throw new Error('GitHub Actions did not finish in five minutes')
  if (run.conclusion !== 'success') throw new Error(`the run failed: https://github.com/${REPO}/actions/runs/${run.databaseId}`)
  const box = /BOX:([A-Za-z0-9+/=.]+)/.exec(gh('run', 'view', String(run.databaseId), '-R', REPO, '--log'))?.[1]
  if (!box) throw new Error('no answer in the log')
  const { http, text } = JSON.parse(unseal(box, privateKey))
  if (http !== 200) throw new Error(`the site answered ${http}: ${text.slice(0, 200)}`)
  return JSON.parse(text)
}

async function main([cmd, item_id, net, x, uuid]) {
  if (cmd === '--in-actions') return inActions()
  if (cmd === 'due') { const { items } = await ask({ do: 'due' }); console.log(JSON.stringify(items.map(ready), null, 1)); return }
  if (cmd === 'done' && uuid) { console.log(JSON.stringify(await ask({ do: 'done', item_id, net, id: x, uuid }))); return }
  if (cmd === 'fail' && x) { console.log(JSON.stringify(await ask({ do: 'fail', item_id, net, error: x }))); return }
  console.error('due | done <item_id> <tt|yt> <id> <uuid> | fail <item_id> <tt|yt> "<reason>"'); process.exit(2)
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main(process.argv.slice(2)).catch((e) => { console.error(String(e.stderr || e.message).slice(0, 400)); process.exit(1) })
