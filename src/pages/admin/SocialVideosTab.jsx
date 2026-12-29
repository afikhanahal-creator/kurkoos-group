import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../../components/ui/Icon.jsx'
import { compressImage, uploadMedia } from '../../lib/cms.js'
import { toast } from '../../lib/toast.js'
import { NETS, NET_IDS, STYLES, driveView, factCheck, groupPosts, israelDate, israelToIso, netOfUrl, postKey, published } from '../../lib/socialVideos/core.js'
import { PlanLine, ScheduleDialog, useModal } from './SocialSchedule.jsx'
import { canEdit, isFile, pending, plans, queueItems } from '../../lib/socialVideos/schedule.js'
import { adoptPosts, enqueue, loadAll, queueList, rewrite, savePost, saveVideo, syncNow } from '../../lib/socialVideos/api.js'
import { downloadCover } from '../../lib/socialVideos/cover.js'
import '../../../supabase/functions/social/yt-meta.js'
import './SocialVideosTab.css'

const ytMeta = globalThis.ytMeta   // הכותרת והתיאור ליוטיוב, אותם כללים כמו בפרסום האוטומטי

/* ============================================================
   סרטונים לסושיאל: כל הסרטונים של קבוצת קורקוס במקום אחד.
   הסרטון לצפייה יושב בגוגל דרייב והקובץ לפרסום ב-Cloudinary, הכיתוב נערך כאן,
   התזמון עובר דרך התור של מנוע התוכן (SocialSchedule.jsx),
   ותאריכי הפרסום נקראים מהעמודים של קבוצת קורקוס (server/social-videos.js).
   הכללים: src/lib/socialVideos/core.js
   ============================================================ */

const STALE = 2 * 60 * 1000    // בכניסה ללשונית ובחזרה אליה: בדיקה חדשה מול הרשתות אם האחרונה ישנה מזה
const FRESH = 7 * 86400000     // פרסום שלא זוהה מהשבוע האחרון מוצג למעלה
const IG_MAX = 2200
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

export default function SocialVideosTab() {
  const [data, setData] = useState(null)      // { videos, posts, sync }
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)      // id של סרטון, או 'new'
  const [plan, setPlan] = useState(null)      // id של הסרטון שחלון התזמון שלו פתוח
  const [queue, setQueue] = useState([])      // התור לפרסום, המשותף עם מנוע התוכן

  const last = useRef(0), running = useRef(false), othersRef = useRef(null)

  // התור הוא תוספת לרשימה: אם הוא לא נקרא, הסרטונים עדיין מוצגים, וחלון התזמון יגיד מה לא עובד
  const readQueue = useCallback(async () => { const l = await queueList(); setQueue(l); return l }, [])
  const reload = useCallback(async () => { const d = await loadAll(); last.current = d.sync ? Date.parse(d.sync.at) : 0; setData(d); return d }, [])
  const check = useCallback(async (quiet) => {
    if (running.current) return
    running.current = true; setChecking(true)
    try {
      const r = await syncNow()
      await reload()
      if (!quiet) toast.success(r.added ? `נרשמו ${r.added} פרסומים חדשים` : 'הכול מעודכן, אין פרסומים חדשים')
    } catch (e) { if (!quiet) toast.error(e.message) } finally { running.current = false; setChecking(false) }
  }, [reload])
  useEffect(() => {
    let live = true
    const quiet = () => readQueue().catch(() => {})
    quiet()
    const look = () => { if (live && Date.now() - last.current > STALE) check(true) }
    const back = () => { if (document.visibilityState === 'visible') { look(); quiet() } }
    reload().then(() => { look(); if (live) document.addEventListener('visibilitychange', back) })
      .catch(() => live && setError('הרשימה לא נטענה. בודקים את החיבור לאינטרנט ומרעננים את העמוד'))
    return () => { live = false; document.removeEventListener('visibilitychange', back) }
  }, [reload, check, readQueue])

  const list = useMemo(() => {
    if (!data) return []
    const by = published(data.posts)
    return Object.entries(data.videos).filter(([, v]) => !v.hidden)
      .map(([id, v]) => { const pub = by[id] || []; return { id, ...v, pub, first: pub[0]?.at } })
      .sort((a, b) => ((a.first || a.made || '') < (b.first || b.made || '') ? 1 : -1))
  }, [data])
  const byVideo = useMemo(() => plans(queue), [queue])
  const others = useMemo(() => (data ? groupPosts(data.posts) : []), [data])

  if (error) return <p className="sv-empty" role="alert">{error}</p>
  if (!data) return <div className="adm-msg adm-msg--loading"><span className="adm-spin" />טוען…</div>

  const out = list.filter((v) => v.first), waiting = list.filter((v) => !v.first)
  const term = q.trim()
  const shown = (filter === 'out' ? out : filter === 'wait' ? waiting : list).filter((v) => !term || `${v.title} ${v.caption}`.includes(term))
  const setPost = async (key, post) => { await savePost(key, post); setData((d) => ({ ...d, posts: { ...d.posts, [key]: post } })) }
  const setVideo = async (id, v) => { await saveVideo(id, v); setData((d) => ({ ...d, videos: { ...d.videos, [id]: v } })) }
  const fresh = others.filter((g) => Date.now() - Date.parse(g.at) < FRESH)
  // סרטון שכבר מתוזמן: הכיתוב החדש נכנס גם לתור, אחרת היה עולה הכיתוב הישן
  const saveEdited = async (id, next) => {
    await setVideo(id, next)
    if (!pending(byVideo[id]) || !isFile(next.file)) return
    const now = plans(await readQueue())[id]
    if (!pending(now)) return
    if (!canEdit(now.rows)) throw new Error('הכיתוב נשמר ברשימה, אבל הסרטון כבר בדרך לפרסום ויעלה עם הכיתוב הקודם')
    await enqueue(queueItems(id, next, { nets: now.nets.map((x) => x.net), at: now.at, base: now.base }))
  }
  const planned = plan ? list.find((v) => v.id === plan) : null
  const current = open && open !== 'new' ? list.find((v) => v.id === open) : null

  return (
    <div className="sv">
      <div className="sv-bar">
        <div className="sv-chips" role="group" aria-label="סינון">
          {[['all', 'הכול', list.length], ['out', 'פורסמו', out.length], ['wait', 'מחכים לפרסום', waiting.length]].map(([id, label, n]) => (
            <button key={id} type="button" className="sv-chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label} <b>{n}</b></button>
          ))}
        </div>
        <label className="sv-search">
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש בכותרת ובכיתוב" aria-label="חיפוש בכותרת ובכיתוב" />
        </label>
        <button type="button" className="sv-btn sv-btn--pri" onClick={() => setOpen('new')}><Icon name="plus" size={18} /> הוספת סרטון</button>
      </div>

      <SyncLine sync={data.sync} checking={checking} onCheck={() => check(false)} />
      {fresh.length > 0 && (
        <p className="sv-fresh">
          <span>{fresh.length === 1 ? <>פורסם ב-{israelDate(fresh[0].at)} ולא זוהה: <b>{fresh[0].title}</b></> : `${fresh.length} פרסומים מהשבוע האחרון לא זוהו לפי הטקסט שלהם`}</span>
          <button type="button" className="sv-btn" onClick={() => { othersRef.current.open = true; othersRef.current.scrollIntoView({ block: 'start' }) }}>לבחור סרטון</button>
        </p>
      )}

      {shown.length ? (
        <ul className="sv-grid">
          {shown.map((v) => <Card key={v.id} v={v} checking={checking} plan={byVideo[v.id]} onPlan={() => setPlan(v.id)} onOpen={() => setOpen(v.id)} />)}
        </ul>
      ) : (
        <p className="sv-empty">{term ? `לא נמצא סרטון עם "${term}"` : filter === 'wait' ? 'כל הסרטונים כבר פורסמו' : 'אין כאן סרטונים עדיין'}</p>
      )}

      {others.length > 0 && (
        <Others boxRef={othersRef} groups={others} videos={list} posts={data.posts} setPost={setPost} onAdopt={async (g) => {
          const r = await adoptPosts(g.keys)
          await reload()
          setOpen(r.id)
        }} />
      )}

      {planned && (
        <ScheduleDialog key={planned.id} v={planned} plan={byVideo[planned.id]} queue={queue} onClose={() => setPlan(null)} onChange={readQueue}
          onFile={async ({ file, dur }) => { const { id, pub, first, ...v } = planned; await setVideo(id, { ...v, file, dur: v.dur || dur }) }} />
      )}
      {(open === 'new' || current) && (
        <VideoDialog key={open} v={current} posts={data.posts} setPost={setPost} onClose={() => setOpen(null)} onSave={async (id, next) => { await saveEdited(id, next); if (!current) { setOpen(null); toast.success('הסרטון נוסף לרשימה') } }}
          onRemove={async () => {
            const { id, pub, first, ...v } = current
            await setVideo(id, { ...v, hidden: true })
            setOpen(null)
            toast('הסרטון הוסר מהרשימה. הקובץ בדרייב נשאר', { duration: 7000, action: { label: 'ביטול', onClick: () => setVideo(id, v).catch((e) => toast.error(e.message)) } })
          }} />
      )}
    </div>
  )
}

/* ---------- מצב הבדיקה מול הרשתות ---------- */
function SyncLine({ sync, checking, onCheck }) {
  const down = sync ? NET_IDS.filter((n) => !sync.nets[n]?.ok).map((n) => NETS[n].name) : []
  return (
    <div className="sv-sync">
      <span role="status">{checking ? 'בודק מה פורסם ברשתות…' : sync ? `תאריכי הפרסום נבדקו ב-${israelDate(sync.at)}` : 'תאריכי הפרסום עוד לא נבדקו מול הרשתות'}</span>
      {sync && (
        <ul className="sv-sync__nets">
          {NET_IDS.map((n) => {
            const s = sync.nets[n] || { off: true }
            const word = s.ok ? 'מחובר' : s.off ? 'לא מחובר' : 'הבדיקה נכשלה'
            return <li key={n} className={s.ok ? 'is-ok' : 'is-off'} title={s.error || undefined}><Icon name={NETS[n].icon} size={15} /> {NETS[n].name} <em>{word}</em></li>
          })}
        </ul>
      )}
      <button type="button" className="sv-link" onClick={onCheck} disabled={checking}>בדיקה עכשיו</button>
      {down.length > 0 && !checking && <p>פרסומים ב{down.join(' וב')} לא נקראו בבדיקה האחרונה. הבדיקה תחזור לבד, ועד אז אפשר לרשום אותם ביד בחלון של הסרטון.</p>}
    </div>
  )
}

/* ---------- כרטיס סרטון ---------- */
const Cover = ({ v }) => (v.cover ? <img src={v.cover} alt="" width="540" height="960" loading="lazy" decoding="async" /> : <span className="sv-card__none">אין קאבר</span>)

/* הורדת הקאבר: אותו כפתור בכרטיס ובחלון הסרטון */
function CoverButton({ cover, title, label, onError }) {
  const [busy, setBusy] = useState(false)
  const get = async () => { setBusy(true); try { await downloadCover({ cover, title }) } catch (e) { onError(e.message) } finally { setBusy(false) } }
  return <button type="button" className="sv-btn sv-btn--dl" disabled={busy} onClick={get} aria-label={label}><Icon name="download" size={17} /> {busy ? 'מוריד…' : 'הורדת קאבר'}</button>
}

function Card({ v, plan, checking, onOpen, onPlan }) {
  // פרסום אחד לכל רשת: הראשון. כל הפרסומים מופיעים בחלון הסרטון
  const nets = NET_IDS.map((n) => v.pub.find((p) => p.net === n)).filter(Boolean)
  return (
    <li className="sv-card">
      {v.drive ? (
        <a className="sv-card__cover" href={v.drive} target="_blank" rel="noopener noreferrer" aria-label={`צפייה בסרטון ${v.title} בגוגל דרייב`}>
          <Cover v={v} />
          <span className="sv-card__play"><Icon name="play" size={20} /></span>
          {v.dur ? <span className="sv-card__dur">{clock(v.dur)}</span> : null}
        </a>
      ) : <div className="sv-card__cover"><Cover v={v} /></div>}
      <h2 className="sv-card__title">{v.title}</h2>
      {nets.length ? (
        <ul className="sv-dates">
          {nets.map((p) => (
            <li key={p.key}>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`הפוסט ב${NETS[p.net].name}, פורסם ${israelDate(p.at)}`}><Icon name={NETS[p.net].icon} size={16} /> <time dateTime={p.at}>{israelDate(p.at)}</time></a>
              ) : <span><Icon name={NETS[p.net].icon} size={16} /> <time dateTime={p.at}>{israelDate(p.at)}</time></span>}
            </li>
          ))}
        </ul>
      ) : checking ? <p className="sv-card__wait is-checking">בודק אם פורסם…</p> : <p className="sv-card__wait">עוד לא פורסם{v.made ? <span> · הוכן {israelDate(v.made, { dateOnly: true })}</span> : null}</p>}
      <PlanLine plan={plan} />
      <div className="sv-card__acts">
        <button type="button" className={`sv-btn sv-btn--plan${v.pub.length ? '' : ' sv-btn--pri'}`} onClick={onPlan} aria-label={`תזמון ${v.title}`}><Icon name="clock" size={17} /> {pending(plan) ? 'שינוי תזמון' : 'תזמון'}</button>
        {v.drive ? <a className="sv-btn" href={v.drive} target="_blank" rel="noopener noreferrer">צפייה בדרייב</a> : <button type="button" className="sv-btn" onClick={onOpen}>הוספת קישור</button>}
        <button type="button" className="sv-btn" onClick={onOpen} aria-label={`הכיתוב של ${v.title}`}>כיתוב</button>
        {v.cover && <CoverButton cover={v.cover} title={v.title} label={`הורדת הקאבר של ${v.title}`} onError={toast.error} />}
      </div>
    </li>
  )
}

/* ---------- פורסמו ולא ברשימה ---------- */
function Others({ boxRef, groups, videos, posts, setPost, onAdopt }) {
  const [busy, setBusy] = useState('')
  const run = async (g, fn) => { setBusy(g.keys[0]); try { await fn() } catch (e) { toast.error(e.message) } finally { setBusy('') } }
  const each = (g, patch) => Promise.all(g.keys.map((k) => setPost(k, { ...posts[k], ...patch })))
  return (
    <details className="sv-others" ref={boxRef}>
      <summary><Icon name="chevron" size={18} /> פורסמו ברשתות ועדיין לא ברשימה <b>{groups.length}</b></summary>
      <ul>
        {groups.map((g) => (
          <li key={g.keys[0]} aria-busy={busy === g.keys[0]}>
            <div className="sv-others__txt">
              <strong>{g.title}</strong>
              <span>
                <time dateTime={g.at}>{israelDate(g.at)}</time>
                {g.posts.map((p) => <a key={p.key} href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`הפוסט ב${NETS[p.net].name}`}><Icon name={NETS[p.net].icon} size={16} /></a>)}
              </span>
            </div>
            <div className="sv-others__acts">
              <button type="button" className="sv-btn" disabled={!!busy} onClick={() => run(g, () => onAdopt(g))}>{busy === g.keys[0] ? 'רגע…' : 'הוספה לרשימה'}</button>
              <select value="" disabled={!!busy} aria-label={`שיוך לסרטון קיים: ${g.title}`} onChange={(e) => { const id = e.target.value; if (id) run(g, () => each(g, { video: id, how: 'hand' })) }}>
                <option value="">שיוך לסרטון קיים</option>
                {videos.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
              </select>
              <button type="button" className="sv-link" disabled={!!busy} onClick={() => run(g, async () => {
                await each(g, { how: 'skip' })
                toast('הפוסט לא יוצג כאן יותר', { action: { label: 'ביטול', onClick: () => each(g, { how: 'auto' }).catch((e) => toast.error(e.message)) } })
              })}>הסתרה</button>
            </div>
          </li>
        ))}
      </ul>
    </details>
  )
}

/* ---------- חלון הסרטון: כיתוב, סגנון, פרטים ופרסומים ---------- */
const EMPTY = { title: '', drive: '', cover: '', caption: '' }
function VideoDialog({ v, posts, setPost, onClose, onSave, onRemove }) {
  const ref = useRef(null), file = useRef(null)
  const start = useMemo(() => ({ ...EMPTY, ...(v ? { title: v.title, drive: v.drive || '', cover: v.cover || '', caption: v.caption || '' } : {}) }), [v])
  const [f, setF] = useState(start)
  const [busy, setBusy] = useState('')         // 'save' | 'cover' | style id | 'ask'
  const [before, setBefore] = useState(null)   // הנוסח שלפני השכתוב, לחזרה
  const [ask, setAsk] = useState('')
  const [bad, setBad] = useState('')
  const [msg, setMsg] = useState(null)         // { ok, text }: הודעות קופצות מוסתרות מאחורי חלון מודאלי, ולכן ההודעה כאן
  const say = (ok, text) => setMsg({ ok, text })
  const dirty = Object.keys(EMPTY).some((k) => f[k] !== start[k])
  const set = (k) => (e) => { setMsg(null); setF((x) => ({ ...x, [k]: e.target.value })) }

  useModal(ref)
  const close = () => { if (busy !== 'save' && (!dirty || window.confirm('יש שינויים שלא נשמרו. לסגור בלי לשמור?'))) onClose() }
  const copy = async (text = f.caption, what = 'הכיתוב הועתק') => { try { await navigator.clipboard.writeText(text); say(true, what) } catch { say(false, 'ההעתקה נחסמה בדפדפן. מסמנים את הטקסט ומעתיקים') } }

  const save = async (e) => {
    e.preventDefault()
    const title = f.title.trim(), drive = f.drive.trim() ? driveView(f.drive) : ''
    if (!title) { setBad('title'); return }
    if (f.drive.trim() && !drive) { setBad('drive'); return }
    setBad(''); setMsg(null); setBusy('save')
    try {
      const { id, pub, first, ...old } = v || { made: israelIsoDay() }
      await onSave(id || `v-${Date.now().toString(36)}`, { ...old, title, drive, cover: f.cover, caption: f.caption.trim() })
      if (!v) return   // סרטון חדש: החלון נסגר והכרטיס מופיע ברשימה
      setBefore(null); setBusy(''); say(true, 'נשמר')
    } catch (x) { setBusy(''); say(false, `השמירה נכשלה, והשינויים עדיין כאן. ${x.message}`) }
  }
  const change = async (style) => {
    setMsg(null); setBusy(style || 'ask')
    try {
      const text = await rewrite({ title: f.title, caption: f.caption, style, ask: style ? '' : ask.trim() })
      setBefore(f.caption); setF((x) => ({ ...x, caption: text }))
      if (!style) setAsk('')
    } catch (x) { say(false, x.message) } finally { setBusy('') }
  }
  const pickCover = async (e) => {
    const img = e.target.files?.[0]
    e.target.value = ''
    if (!img) return
    setMsg(null); setBusy('cover')
    try {
      const small = await compressImage(img, { maxW: 720, maxH: 1280, quality: 0.78 })
      const url = await uploadMedia(small, 'social-videos', { compress: false })
      setF((x) => ({ ...x, cover: url }))
    } catch { say(false, 'הקאבר לא עלה. מנסים שוב, או בוחרים תמונה אחרת') } finally { setBusy('') }
  }
  const warn = before !== null ? factCheck(before, f.caption) : []
  const count = f.caption.length

  return (
    <dialog ref={ref} className="sv-dlg" aria-labelledby="sv-dlg-h" onClose={onClose} onCancel={(e) => { e.preventDefault(); close() }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }} onMouseDown={(e) => { if (e.target === ref.current) close() }}>
      <form className="sv-dlg__box" onSubmit={save} noValidate>
        <header className="sv-dlg__head">
          <h2 id="sv-dlg-h">{v ? v.title : 'הוספת סרטון'}</h2>
          <button type="button" className="sv-dlg__x" onClick={close} aria-label="סגירה"><Icon name="close" size={20} /></button>
        </header>

        <div className="sv-dlg__body">
          <div className="sv-dlg__side">
            <div className="sv-dlg__cover">{f.cover ? <img src={f.cover} alt="תמונת הקאבר" /> : <span>אין קאבר</span>}</div>
            <button type="button" className="sv-btn" disabled={!!busy} onClick={() => file.current?.click()}>{busy === 'cover' ? 'מעלה…' : f.cover ? 'החלפת קאבר' : 'העלאת קאבר'}</button>
            <input ref={file} type="file" accept="image/*" hidden onChange={pickCover} />
            {f.cover && <CoverButton cover={f.cover} title={f.title} onError={(t) => say(false, t)} />}
            {v?.drive && <a className="sv-btn" href={v.drive} target="_blank" rel="noopener noreferrer">צפייה בדרייב</a>}
          </div>

          <div className="sv-dlg__main">
            <section>
              <div className="sv-label">
                <label htmlFor="sv-cap">הכיתוב</label>
                <span className={count > IG_MAX ? 'is-bad' : ''}>{count > IG_MAX ? `${count.toLocaleString('he-IL')} תווים, אינסטגרם מקבל עד ${IG_MAX.toLocaleString('he-IL')}` : `${count.toLocaleString('he-IL')} תווים`}</span>
                <button type="button" className="sv-link" disabled={!f.caption} onClick={() => copy()}>העתקת הכיתוב</button>
                <button type="button" className="sv-link" disabled={!f.title.trim()} onClick={() => copy(ytMeta.title(f.title, f.caption), 'הכותרת ליוטיוב הועתקה')}>כותרת ליוטיוב</button>
                <button type="button" className="sv-link" disabled={!f.caption} onClick={() => copy(ytMeta.description(f.caption, v?.article), 'התיאור ליוטיוב הועתק')}>תיאור ליוטיוב</button>
              </div>
              <textarea id="sv-cap" value={f.caption} onChange={set('caption')} rows={13} dir="rtl" readOnly={!!busy && busy !== 'cover'} />
              {before !== null && (
                <div className={`sv-note${warn.length ? ' is-warn' : ''}`} role="status">
                  <p>{warn.length ? `כדאי לבדוק לפני ששומרים: ${warn.join('. ')}.` : 'זה נוסח חדש. הוא יישמר רק אחרי לחיצה על "שמירה".'}</p>
                  <button type="button" className="sv-link" onClick={() => { setF((x) => ({ ...x, caption: before })); setBefore(null) }}>חזרה לנוסח הקודם</button>
                </div>
              )}
              <div className="sv-styles" role="group" aria-labelledby="sv-st">
                <span id="sv-st">שינוי לפי סגנון</span>
                {STYLES.map((s) => <button key={s.id} type="button" className="sv-chip" disabled={!!busy || !f.caption.trim()} title={s.how} onClick={() => change(s.id)}>{busy === s.id ? 'כותב…' : s.label}</button>)}
              </div>
              <div className="sv-ask">
                <input value={ask} onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (ask.trim() && f.caption.trim() && !busy) change('') } }} maxLength={300} placeholder="או בקשה משלכם: להוסיף שאלה בסוף, לקצר לטיקטוק" aria-label="בקשה לשינוי הכיתוב" />
                <button type="button" className="sv-btn" disabled={!!busy || !ask.trim() || !f.caption.trim()} onClick={() => change('')}>{busy === 'ask' ? 'כותב…' : 'שכתוב'}</button>
              </div>
            </section>

            <section className="sv-fields">
              <label>כותרת
                <input value={f.title} onChange={set('title')} aria-invalid={bad === 'title'} maxLength={120} />
                {bad === 'title' && <small role="alert">חסרה כותרת</small>}
              </label>
              <label>קישור לסרטון בגוגל דרייב
                <input value={f.drive} onChange={set('drive')} dir="ltr" inputMode="url" aria-invalid={bad === 'drive'} placeholder="https://drive.google.com/file/d/…" />
                {bad === 'drive' && <small role="alert">זה לא קישור לקובץ בדרייב. בדרייב: קליק ימני על הסרטון, "העתקת קישור"</small>}
              </label>
            </section>

            {v && <Published v={v} posts={posts} setPost={setPost} say={say} />}
          </div>
        </div>

        <footer className="sv-dlg__foot">
          <button type="submit" className="sv-btn sv-btn--pri" disabled={!!busy || !dirty}>{busy === 'save' ? 'שומר…' : v ? 'שמירה' : 'הוספה לרשימה'}</button>
          <button type="button" className="sv-btn" onClick={close}>סגירה</button>
          <p className={`sv-msg${msg && !msg.ok ? ' is-bad' : ''}`} role="status">{msg ? msg.text : ''}</p>
          {v && <button type="button" className="sv-link sv-link--del" disabled={!!busy} onClick={() => onRemove().catch((e) => say(false, e.message))}>הסרה מהרשימה</button>}
        </footer>
      </form>
    </dialog>
  )
}
const israelIsoDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())

function Published({ v, posts, setPost, say }) {
  const [form, setForm] = useState(null)   // { net, at, url }
  const [bad, setBad] = useState('')
  const [busy, setBusy] = useState(false)
  const [undo, setUndo] = useState(null)   // { key, p }: השיוך שבוטל
  const run = async (fn) => { setBusy(true); try { await fn() } catch (e) { say(false, e.message) } finally { setBusy(false) } }
  const add = () => {
    const url = form.url.trim(), net = url ? netOfUrl(url) : form.net, at = israelToIso(form.at)
    if (url && !net) { setBad('הקישור לא מפייסבוק, אינסטגרם, טיקטוק או יוטיוב'); return }
    if (!at) { setBad('חסרים תאריך ושעה'); return }
    if (Date.parse(at) > Date.now()) { setBad('התאריך עוד לא הגיע'); return }
    setBad('')
    const key = (url && postKey(net, url)) || `${net}:hand-${v.id}-${Date.parse(at)}`
    // פוסט שכבר נקרא מהרשת שומר על השעה המדויקת שלו
    run(async () => { await setPost(key, posts[key] ? { ...posts[key], video: v.id, how: 'hand' } : { net, at, url, text: '', thumb: '', video: v.id, how: 'hand' }); setForm(null) })
  }
  return (
    <section className="sv-pub" aria-busy={busy}>
      <h3>איפה ומתי פורסם</h3>
      {v.pub.length ? (
        <ul>
          {v.pub.map(({ key, ...p }) => (
            <li key={key}>
              <Icon name={NETS[p.net].icon} size={18} /> <b>{NETS[p.net].name}</b> <time dateTime={p.at}>{israelDate(p.at)}</time>
              {p.url && <a className="sv-link" href={p.url} target="_blank" rel="noopener noreferrer">לפוסט</a>}
              <button type="button" className="sv-link" disabled={busy} onClick={() => run(async () => {
                await setPost(key, { ...p, video: null, how: p.url ? 'hand' : 'skip' })
                setUndo({ key, p })
              })}>לא הסרטון הזה</button>
            </li>
          ))}
        </ul>
      ) : undo ? null : <p>עוד לא נמצא פרסום. אחרי שהסרטון עולה לרשתות, התאריך נרשם כאן לבד.</p>}
      {undo && <p role="status">הפרסום ב{NETS[undo.p.net].name} הוסר מהסרטון. <button type="button" className="sv-link" disabled={busy} onClick={() => run(async () => { await setPost(undo.key, undo.p); setUndo(null) })}>ביטול</button></p>}
      {form ? (
        <div className="sv-pub__form">
          <label>רשת
            <select value={form.net} onChange={(e) => setForm({ ...form, net: e.target.value })}>{NET_IDS.map((n) => <option key={n} value={n}>{NETS[n].name}</option>)}</select>
          </label>
          <label>תאריך ושעה<input type="datetime-local" value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value })} /></label>
          <label>קישור לפוסט (לא חובה)<input dir="ltr" inputMode="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></label>
          {bad && <small role="alert">{bad}</small>}
          <div><button type="button" className="sv-btn" disabled={busy} onClick={add}>רישום</button> <button type="button" className="sv-link" onClick={() => { setForm(null); setBad('') }}>ביטול</button></div>
        </div>
      ) : <button type="button" className="sv-link" onClick={() => setForm({ net: 'fb', at: '', url: '' })}>רישום פרסום ביד</button>}
    </section>
  )
}
