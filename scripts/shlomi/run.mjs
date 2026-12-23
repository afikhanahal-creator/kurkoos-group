// The daily Shlomi reel: one article → a 40 second animated story with a moral, for approval in the content engine.
//   node scripts/shlomi/run.mjs                 the real run (FAL_KEY, ANTHROPIC_API_KEY)
//   node scripts/shlomi/run.mjs --script        only choose an article and write the script (a few cents)
//   node scripts/shlomi/run.mjs --mock          no network: the sample script, still pictures and a test tone, to test the edit
// Nothing is published here. The episode waits in the engine ("סרטונים ורילס") until the owner approves it.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, appendFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chooseArticle, scriptProblems, wordTimes, matchWords, tempoFor, shotTimes, actionSeconds, costOf, words } from './lib.mjs'
import { fal, save, dataUri } from './fal.mjs'

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..')
const C = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'))
const MOCK = process.argv.includes('--mock'), ONLY_SCRIPT = process.argv.includes('--script')
const LIST = join(root, 'public', 'engine', 'shlomi.json')
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
const W = join(root, 'video', 'projects', 'shlomi', MOCK ? 'mock' : today); mkdirSync(W, { recursive: true })
const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26 })
const dur = (p) => +sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p])
const note = (t) => { console.log(t); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, t + '\n\n') }
const read = () => (existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : { episodes: [] })

const COLS = { yazamut: 'יזמות', brokerage: 'רוכש ומוכר', constructions: 'ביצוע ובנייה', supervision: 'פיקוח', mentorguide: 'מדריך היזם' }
async function articles() {
  const out = []
  for (const column of Object.keys(COLS)) {
    const dir = join(root, 'src', 'content', column); if (!existsSync(dir)) continue
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.js') && !x.startsWith('_'))) {
      const a = (await import(pathToFileURL(join(dir, f)))).default
      if (a?.slug && a.title && a.body && a.published !== false && String(a.date) <= today) out.push({ ...a, column, date: String(a.date), body: String(a.body) })
    }
  }
  return out
}

let client
async function claude(content, system, max = 9000) {
  if (!client) client = new (await import('@anthropic-ai/sdk')).default()
  const m = await client.messages.create({ model: C.models.script, max_tokens: max, output_config: { effort: 'low' }, ...(system ? { system } : {}), messages: [{ role: 'user', content }] })
  const t = (m.content.find((b) => b.type === 'text') || {}).text || ''
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))
}
async function writeScript(a, range, extra = '') {
  const ask = `הכתבה:\nכותרת: ${a.title}\nטור: ${COLS[a.column]}\n\n${a.body.slice(0, 14000)}\n\nפרקים קודמים, לא לחזור על הרעיון שלהם: ${read().episodes.slice(-25).map((e) => e.title).join(' · ') || 'אין'}\nסך המילים בקריינות: ${range[0]} עד ${range[1]}.${extra}`
  let s, bad = ['']
  for (let i = 0; i < 4 && bad.length; i++) {
    try { s = await claude(ask + (s ? `\n\nהניסיון הקודם:\n${JSON.stringify(s)}\nתקן: ${bad.join('; ')}` : ''), readFileSync(join(here, 'prompt.md'), 'utf8')); bad = scriptProblems(s, range) } catch (e) { bad = [`JSON לא תקין: ${e.message}`] }
    if (bad.length) console.log('תיקון תסריט:', bad.join(' | '))
  }
  if (bad.length) throw new Error('התסריט לא עבר את הבדיקות: ' + bad.join('; '))
  // a second reader, who did not write it: every fact must come from the article
  const v = await claude(`כתבה:\n${a.body.slice(0, 14000)}\n\nתסריט:\n${s.shots.map((x) => x.say).join('\n')}\n${s.caption}\n\nהאם יש בתסריט עובדה, מספר, חוק או המלצה מקצועית שלא נתמכים בכתבה? סיפור על דמות אלמונית מותר. החזר JSON: {"ok":true} או {"ok":false,"problems":["..."]}`, null, 3000)
  if (!v.ok) { if (extra.includes('עובדות')) throw new Error('עובדות שלא מהכתבה: ' + (v.problems || []).join('; ')); return writeScript(a, range, `${extra}\nעובדות שאסור לכתוב כי אינן בכתבה: ${(v.problems || []).join('; ')}`) }
  return s
}

async function speak(s) {
  const text = s.shots.map((x) => x.say.trim()).join('\n')
  const p = join(W, 'voice_raw.mp3')
  if (MOCK) {
    const n = words(text).length, d = 36.4
    sh('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `sine=f=170:d=${d}`, '-af', "volume='0.35*(0.55+0.45*sin(2*PI*2.6*t))':eval=frame,lowpass=f=900", p])
    let t = 0.12; const per = (d - 0.3) / n
    return { p, ws: matchWords(s.shots, words(text).map((x) => { const o = { text: x, start: t, end: t + per * 0.85 }; t += per; return o })), chars: text.length }
  }
  const r = await fal(C.voice.model, { text, voice: C.voice.id, stability: C.voice.stability, language_code: 'he', timestamps: true, output_format: 'mp3_44100_128' }, { minutes: 6 })
  await save(r.audio.url, p)
  const t = wordTimes(r.timestamps)
  if (!t.length) throw new Error('אין תזמון מילים מהקול. צורת התשובה: ' + JSON.stringify(r.timestamps)?.slice(0, 300))
  return { p, ws: matchWords(s.shots, t), chars: text.length }
}

/* one still per shot, always drawn from the same reference pictures; a separate look checks that it is him */
async function picture(s, i, refs) {
  const x = s.shots[i], file = join(W, `shot${i + 1}.png`)
  if (MOCK) { sh('ffmpeg', ['-y', '-v', 'error', '-i', join(here, 'character', C.character.refs[i % 2]), '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920', '-frames:v', '1', file]); return { file, url: file, tries: 1, ok: true } }
  const base = `${C.style}\n\nVertical 9:16 film still. ${x.image}\n\n` + (x.shlomi ? `The man called Shlomi must be exactly the man in the reference images: same face, hair, glasses and clothes. ${C.character.look}. Only one Shlomi in the picture; everyone else looks clearly different (no glasses, other hair and clothes).` : 'The man from the reference images is not in this picture; use the references only for the rendering style.') + '\nLeave headroom: the top 18% of the frame is empty background. Faces in the upper half, calm uncluttered lower third. No text, letters, numbers, signs, logos, captions or watermarks anywhere.'
  let why = '', last
  for (let t = 1; t <= 3; t++) {
    const r = await fal(C.models.image, { prompt: base + (why ? `\nFix these problems: ${why}` : ''), image_urls: refs, aspect_ratio: '9:16', resolution: '2K', output_format: 'png', num_images: 1 }, { minutes: 8 })
    last = { file: await save(r.images[0].url, file), url: r.images[0].url, tries: t }
    const small = join(W, `look${i + 1}.jpg`); sh('ffmpeg', ['-y', '-v', 'error', '-i', file, '-vf', 'scale=720:-2', '-frames:v', '1', small])
    const img = (p) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: readFileSync(p).toString('base64') } })
    const v = await claude([img(join(here, 'character', C.character.refs[0])), img(small), { type: 'text', text: `Image 1 is the reference of the character. Image 2 is a new film still. Check image 2 only for clear faults: ${x.shlomi ? 'the character is not recognisably the same man (hair, glasses, face, navy blazer, light blue shirt); ' : ''}any readable or garbled text, sign or logo; deformed hands, extra limbs or duplicate Shlomi; ${x.kind === 'talk' ? 'his face is not clearly visible toward the camera; ' : ''}unsafe or offensive content. Return JSON only: {"ok":true} or {"ok":false,"why":"short English instruction to fix"}` }], null, 2000).catch(() => ({ ok: true, unread: true }))
    if (v.ok) return { ...last, ok: true, unread: v.unread }
    why = v.why || ''; console.log(`שוט ${i + 1}, ניסיון ${t}: ${why}`)
  }
  return { ...last, ok: false, why }
}

async function clip(s, i, pic, t) {
  const x = s.shots[i], d = t.end - t.start, file = join(W, `clip${i + 1}.mp4`)
  if (MOCK) { sh('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-i', pic.file, '-t', String(d), '-vf', "zoompan=z='1+0.0006*on':d=1:s=720x1280:fps=30", '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', file]); return file }
  if (x.kind === 'talk') {
    // his lips are driven by this exact piece of the narration, so picture and voice start on the same sample
    const a = join(W, `say${i + 1}.mp3`)
    sh('ffmpeg', ['-y', '-v', 'error', '-i', join(W, 'voice.wav'), '-ss', String(t.start), '-t', String(d), '-c:a', 'libmp3lame', '-b:a', '192k', a])
    const r = await fal(C.models.talk, { image_url: pic.url, audio_url: dataUri(a, 'audio/mpeg'), prompt: `${x.motion} Animated film character talking to the camera with natural blinks and small hand gestures. Steady identity.` }, { minutes: 40 })
    return save(r.video.url, file)
  }
  const r = await fal(C.models.action, { prompt: `${x.motion} Animated family film. Nobody speaks, mouths closed. The characters keep their exact look.`, start_image_url: pic.url, duration: String(actionSeconds(d)), generate_audio: false, negative_prompt: 'text, letters, subtitles, logo, watermark, morphing face, extra fingers, talking, blur, distortion' }, { minutes: 40 })
  return save(r.video.url, file)
}

async function toCloudinary(file, id) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME || 'hb7875r8', preset = process.env.CLOUDINARY_UPLOAD_PRESET || 'kurkoos_site'
  const fd = new FormData(); fd.append('file', new Blob([readFileSync(file)]), id); fd.append('upload_preset', preset); fd.append('folder', 'kurkoos/shlomi')
  const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/auto/upload`, { method: 'POST', body: fd }); const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.secure_url) throw new Error('העלאה ל-Cloudinary נכשלה: ' + (j.error?.message || r.status))
  return j.secure_url
}

async function main() {
  if (!MOCK && !ONLY_SCRIPT && !process.env.FAL_KEY) return note('### הסוכן של שלומי מחכה למפתח\nחסר הסוד `FAL_KEY` ב-GitHub. לא נוצר סרטון ולא חויב דבר.')
  const db = read()
  if (!MOCK && !ONLY_SCRIPT && db.episodes.some((e) => e.date === today) && process.env.FORCE !== 'true') return note(`כבר יש פרק של ${today}.`)
  const list = await articles()
  const a = MOCK ? list.find((x) => x.slug === 'how-to-choose-architect-for-house') || list[0] : chooseArticle(list, db.episodes)
  if (!a) throw new Error('אין כתבות')
  console.log(`כתבה: ${a.title} (${COLS[a.column]})`)
  let range = C.speech.words
  let s = MOCK ? JSON.parse(readFileSync(join(here, 'sample.json'), 'utf8')) : await writeScript(a, range)
  if (ONLY_SCRIPT) return console.log(JSON.stringify(s, null, 1))

  // the voice first: it is cheap, and everything else is cut to it
  let v, tempo = null, chars = 0
  for (let i = 0; i < 3; i++) {
    v = await speak(s); chars += v.chars
    const raw = v.ws.at(-1).end; tempo = tempoFor(raw, C.speech)
    if (tempo) break
    const n = v.ws.length, k = Math.round(n * 36 / raw); range = [k - 3, k + 3]
    console.log(`הקריינות ${raw.toFixed(1)} שניות. כותב שוב ל-${range.join(' עד ')} מילים`)
    s = await writeScript(a, range)
  }
  if (!tempo) throw new Error('הקריינות לא נכנסת ל-40 שניות')
  const ws = v.ws.map((w) => ({ ...w, start: w.start / tempo, end: w.end / tempo }))
  sh('ffmpeg', ['-y', '-v', 'error', '-i', v.p, '-af', `atempo=${tempo},aresample=48000,highpass=f=70,apad=whole_dur=${C.seconds}`, '-t', String(C.seconds), '-ac', '2', '-c:a', 'pcm_s16le', join(W, 'voice.wav')])
  const times = shotTimes(ws, s.shots.length)
  const plan = costOf(s.shots, times, C.prices, chars)
  if (plan > C.maxCostPerVideo) throw new Error(`העלות הצפויה $${plan} מעל התקרה $${C.maxCostPerVideo}`)
  console.log(`קריינות ${ws.at(-1).end.toFixed(1)} שניות, עלות צפויה כ-$${plan}`)

  const refs = MOCK ? [] : C.character.refs.map((r) => dataUri(join(here, 'character', r), 'image/jpeg'))
  const pics = await Promise.all(s.shots.map((_, i) => picture(s, i, refs)))
  const cost = costOf(s.shots, times, C.prices, chars, pics.reduce((n, p) => n + p.tries, 0))
  const bad = pics.map((p, i) => (p.ok ? null : `שוט ${i + 1}: ${p.why}`)).filter(Boolean)
  if (bad.length > 2) throw new Error('יותר משני שוטים לא עברו את בדיקת הדמות, עוצר לפני האנימציה: ' + bad.join(' | '))
  if (cost > C.maxCostPerVideo) throw new Error(`העלות $${cost} מעל התקרה, עוצר לפני האנימציה`)
  const clips = []
  for (let i = 0; i < s.shots.length; i += 3) clips.push(...await Promise.all(s.shots.slice(i, i + 3).map((_, k) => clip(s, i + k, pics[i + k], times[i + k]))))

  writeFileSync(join(W, 'edit.json'), JSON.stringify({ seconds: C.seconds, cover: s.cover, sub: s.sub, moral: s.moral, words: ws, shots: s.shots.map((x, i) => ({ kind: x.kind, file: clips[i], still: pics[i].file, ...times[i] })) }, null, 1))
  console.log(sh('python3', [join(here, 'compose.py'), W]))
  const qa = JSON.parse(readFileSync(join(W, 'qa.json'), 'utf8'))
  if (qa.fail.length) throw new Error('בדיקת הסרטון נכשלה: ' + qa.fail.join('; '))
  if (MOCK) return console.log('mock: ' + join(W, 'reel.mp4'))

  const id = `shlomi_${today.replaceAll('-', '')}`
  const [video, cover] = [await toCloudinary(join(W, 'reel.mp4'), `${id}.mp4`), await toCloudinary(join(W, 'cover.jpg'), `${id}.jpg`)]

  const BASE = { yazamut: 'yazamut-nadlan', brokerage: 'real-estate-guide', constructions: 'constructions', supervision: 'construction-supervision', mentorguide: 'madrich-yazamim' }
  const link = `https://www.kurkoos-group.co.il/${BASE[a.column]}/${a.slug}`
  const ep = { id, date: today, slug: a.slug, column: a.column, article: a.title, link, title: s.title, moral: s.moral, video, cover, caption: `${s.caption.trim()}\n\nהכתבה המלאה: ${link}\n\n${(s.hashtags || []).join(' ')}`, script: s.shots.map((x) => x.say), seconds: qa.seconds, cost, notes: [...bad, ...(pics.some((p) => p.unread) ? ['חלק מהתמונות לא נבדקו אוטומטית'] : [])] }
  db.episodes = [...db.episodes.filter((e) => e.id !== id), ep]
  writeFileSync(LIST, JSON.stringify(db, null, 1) + '\n')
  note(`### פרק חדש מוכן לאישור: ${s.title}\n${video}\n\nמתוך: ${a.title}. עלות משוערת: $${cost}.${bad.length ? '\n\nלבדוק: ' + bad.join(' | ') : ''}`)
}
main().catch((e) => { note('### הפרק של היום לא הושלם\n' + e.message); process.exit(1) })
