import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type AudioInfo, type Health, type Job, type Key, type Profile, type Project, type Report, type Track } from './api'
import { he, JOBS, shapeColor, shapeLabel } from './he'
import Icon from './Icon'
import logo from '../../../../public/kurkoos-logo-h-white.svg'
import Library from './components/Library'
import Preview from './components/Preview'
import SidePanel from './components/SidePanel'
import Timeline from './components/Timeline'

function NewProject({ onCreated }: { onCreated: (id: string) => void }) {
  const [video, setVideo] = useState<File | null>(null)
  const [voice, setVoice] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [list, setList] = useState<{ id: string; name: string; analyzed: boolean }[]>([])
  useEffect(() => { api.projects().then(setList).catch(() => {}) }, [])
  return (
    <div className="home">
      <header className="top"><img src={logo} alt="קבוצת קורקוס" /><b>סטודיו סנכרון שפתיים</b></header>
      <div className="welcome">
        <h1>פרויקט חדש</h1>
        <p className="muted">מעלים סרטון מוכן וקריינות, והפה של הדמות זז לפי הקול. שאר התמונה נשאר כמו שהוא, והקבצים לא יוצאים מהמחשב.</p>
        <div className="drop">
          <label className={'file' + (video ? ' has' : '')}><span>הסרטון (MP4)</span>
            <input type="file" accept="video/*" onChange={e => setVideo(e.target.files?.[0] ?? null)} />
            <b><Icon n={video ? 'check' : 'film'} s={20} /><bdi>{video?.name ?? 'בחירת סרטון'}</bdi></b><small>עדיף 5 עד 10 שניות, עם הפנים מקרוב ומלפנים</small></label>
          <label className={'file' + (voice ? ' has' : '')}><span>הקריינות (WAV או MP3)</span>
            <input type="file" accept="audio/*,.wav,.mp3,.m4a" onChange={e => setVoice(e.target.files?.[0] ?? null)} />
            <b><Icon n={voice ? 'check' : 'mic'} s={20} /><bdi>{voice?.name ?? 'בחירת קריינות'}</bdi></b><small>לא חובה אם הקול כבר בסרטון. עדיף קול נקי, בלי מוזיקה</small></label>
          <button className="primary big" disabled={!video || busy} onClick={async () => {
            setBusy(true); setErr('')
            const fd = new FormData(); fd.append('video', video!); if (voice) fd.append('voice', voice)
            try { onCreated((await api.create(fd)).id) } catch (e: any) { setErr(he(e.message)); setBusy(false) }
          }}>{busy ? 'מעלה…' : 'ניתוח הסרטון'}</button>
          {err && <p className="error" role="alert">{err}</p>}
        </div>
        {list.length > 0 && <section className="recent"><h2>פרויקטים קודמים</h2>
          {list.map(p => <button key={p.id} onClick={() => onCreated(p.id)}><Icon n="folder" s={18} /><bdi>{p.name}</bdi>{!p.analyzed && <span className="muted">עוד לא נותח</span>}</button>)}</section>}
      </div>
    </div>
  )
}

export default function App() {
  const [pid, setPid] = useState<string | null>(() => new URLSearchParams(location.search).get('p'))
  const [health, setHealth] = useState<Health | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [audio, setAudio] = useState<AudioInfo | null>(null)
  const [track, setTrack] = useState<Track | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [job, setJob] = useState<Job | null>(null)
  const [frame, setFrame] = useState(0)
  const [keys, setKeys] = useState<Key[]>([])
  const [selKey, setSelKey] = useState<number | null>(null)
  const [bust, setBust] = useState(0)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [toast, setToast] = useState<{ m: string; err?: boolean } | null>(null)
  const undo = useRef<Key[][]>([]); const redo = useRef<Key[][]>([])

  const notify = useCallback((m: string, err = false) => { setToast({ m: he(m), err }); setTimeout(() => setToast(null), err ? 6000 : 2500) }, [])
  useEffect(() => { api.health().then(setHealth).catch(e => notify(e.message, true)) }, [])
  useEffect(() => { if (pid) history.replaceState(null, '', `?p=${pid}`) }, [pid])

  const load = useCallback(async () => {
    if (!pid) return
    const p = await api.project(pid); setProject(p); setKeys(p.keyframes); setJob(p.job)
    if (p.analyzed) {
      const [a, t, pr] = await Promise.all([api.audio(pid), api.tracking(pid), api.profile(pid)])
      setAudio(a); setTrack(t); setProfile(pr)
      api.report(pid).then(setReport).catch(() => setReport(null))
      if (p.job?.kind === 'preview' && p.job.state === 'done') setPreviewUrl(p.job.result.url)
    }
    setBust(b => b + 1)
  }, [pid])
  useEffect(() => { load().catch(e => notify(e.message, true)) }, [load])

  // poll a running job
  useEffect(() => {
    if (!pid || job?.state !== 'running') return
    const t = setInterval(async () => {
      const j = await api.job(pid); setJob(j)
      if (j && j.state !== 'running') {
        clearInterval(t)
        if (j.state === 'error') notify(`${JOBS[j.kind] ?? j.kind}: ${he(j.message)}`, true)
        else {
          if (j.kind === 'preview') setPreviewUrl(j.result.url)
          if (j.kind === 'export') { setReport(j.result); notify('הסרטון מוכן. ההורדה ודוח האיכות בלשונית איכות') }
          await load()
        }
      }
    }, 800)
    return () => clearInterval(t)
  }, [pid, job?.state, job?.id])

  const startJob = async (pr: Promise<Job>) => { try { setJob(await pr) } catch (e: any) { notify(e.message, true) } }

  // keyframe edits with undo / redo, saved to the server
  const commit = useCallback(async (next: Key[]) => {
    undo.current.push(keys); redo.current = []; setKeys(next)
    try { await api.keyframes(pid!, next); setBust(b => b + 1) } catch (e: any) { notify(e.message, true) }
  }, [keys, pid])
  const setShape = (v: string) => {
    const next = keys.filter(k => k.f !== frame).concat({ f: frame, v }).sort((a, b) => a.f - b.f); commit(next); setSelKey(frame)
  }
  const deleteKey = () => {
    const f = selKey ?? frame; if (!keys.some(k => k.f === f)) return
    commit(keys.filter(k => k.f !== f)); setSelKey(null)
  }
  const home = () => { // everything of the last project goes, so that it never shows inside the next one
    setPid(null); setProject(null); setAudio(null); setTrack(null); setProfile(null); setReport(null); setJob(null); setPreviewUrl(null)
    setFrame(0); setKeys([]); setSelKey(null); undo.current = []; redo.current = []; history.replaceState(null, '', '/')
  }
  const step = (dir: 1 | -1) => {
    const h = dir < 0 ? undo.current : redo.current; const o = dir < 0 ? redo.current : undo.current
    const prev = h.pop(); if (!prev) return
    o.push(keys); setKeys(prev); api.keyframes(pid!, prev).then(() => setBust(b => b + 1))
  }
  const ids = health?.visemes.map(v => v.id) ?? []
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { // e.code: the shortcuts work on a Hebrew keyboard too
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return
      const n = project?.meta?.frames ?? 1
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); step(e.shiftKey ? 1 : -1); return }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); step(1); return }
      if (e.key === 'ArrowRight') setFrame(f => Math.min(n - 1, f + (e.shiftKey ? 10 : 1)))
      else if (e.key === 'ArrowLeft') setFrame(f => Math.max(0, f - (e.shiftKey ? 10 : 1)))
      else if (e.key === 'Delete' || e.key === 'Backspace') deleteKey()
      else if (/^[0-9]$/.test(e.key)) { const i = (+e.key + 9) % 10; if (ids[i]) setShape(ids[i]) }
      else if (e.code === 'KeyO') setShape('ORIG')
    }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  })

  if (!pid) return <NewProject onCreated={id => { setPid(id) }} />
  if (!project) return <div className="welcome" role="status"><p>טוען…</p>{toast?.err && <p className="error">{toast.m}</p>}
    <button onClick={home}>לכל הפרויקטים</button></div>
  const meta = project.meta
  const running = job?.state === 'running'
  const cur = [...keys].sort((a, b) => a.f - b.f).filter(k => k.f <= frame).pop()
  const lost = track?.filter(t => !t[0]).length ?? 0

  return (
    <div className="app">
      <header className="top">
        <img src={logo} alt="קבוצת קורקוס" />
        <bdi className="pname">{project.name}</bdi>
        <button className="ghost" onClick={home}>כל הפרויקטים</button>
        <div className="grow" />
        {job && (running || job.state === 'error') && <div className={'job ' + job.state} role="status">
          <span>{JOBS[job.kind] ?? job.kind}: {he(job.message)}</span>{running && <progress value={job.progress} max={1} />}</div>}
        <button className="ghost" disabled={running || !project.analyzed} onClick={() => startJob(api.preview(pid))}>תצוגה מקדימה</button>
        <button className="light" disabled={running || !project.analyzed} onClick={() => startJob(api.exportVideo(pid, true))}>ייצוא סרטון</button>
      </header>
      {!project.analyzed ? <div className="welcome" role="status"><h1>{job?.state === 'error' ? 'הניתוח נכשל' : 'מנתח את הסרטון'}</h1>
        {job?.state === 'error' ? <p className="error">{he(job.message)}</p> : <><p>{he(job?.message)}</p><progress className="wide" value={job?.progress ?? 0} max={1} /></>}</div> :
        <main>
          <Library pid={pid} frame={frame} visemes={health?.visemes ?? []} profile={profile} setProfile={setProfile}
            onSeek={setFrame} refresh={() => setBust(b => b + 1)} notify={notify} />
          <section className="center">
            {track && lost > track.length * .2 && <p className="hint"><Icon n="warn" />הפה לא זוהה ב {Math.round(lost / track.length * 100)}% מהסרטון. בוחרים "סימון הפה ביד" ומציירים מסגרת סביב הפה.</p>}
            {meta && <Preview pid={pid} frame={frame} frames={meta.frames} fps={meta.fps} width={meta.width} height={meta.height}
              bust={bust} previewUrl={previewUrl} onFrame={setFrame}
              onRoi={box => startJob(api.track(pid, { mode: 'roi', frame, box }))} />}
            <div className="shapebar">
              <span className="muted">צורת הפה עכשיו: <b>{cur ? shapeLabel(cur.v) : 'אין'}</b></span>
              {health?.visemes.map((v, i) => <button key={v.id} style={{ background: shapeColor(v.id) }} className={'shape' + (cur?.v === v.id ? ' cur' : '')}
                title={`${v.he}, מקש ${(i + 1) % 10}`} onClick={() => setShape(v.id)}>{shapeLabel(v.id)}</button>)}
              <button onClick={() => setShape('ORIG')} title="להשאיר מכאן את הפה המקורי, מקש O">מקור</button>
              <span className="grow" />
              <button onClick={() => step(-1)} disabled={!undo.current.length} title="ביטול, Ctrl+Z" aria-label="ביטול"><Icon n="undo" /></button>
              <button onClick={() => step(1)} disabled={!redo.current.length} title="ביצוע חוזר, Ctrl+Shift+Z" aria-label="ביצוע חוזר"><Icon n="redo" /></button>
              <button onClick={deleteKey} title="מחיקת הסימון, Delete" aria-label="מחיקת הסימון"><Icon n="trash" /></button>
              <button onClick={async () => {
                if (!confirm('לבנות מחדש את כל צורות הפה לפי הקול? השינויים שעשיתם ביד יוחלפו.')) return
                try { const r = await api.autoVisemes(pid, true); undo.current.push(keys); setKeys(r.keyframes); setBust(b => b + 1) } catch (e: any) { notify(e.message, true) }
              }}>בנייה מחדש לפי הקול</button>
              <button onClick={() => startJob(api.track(pid, { mode: 'landmarks' }))} disabled={running}>זיהוי פנים מחדש</button>
            </div>
            {meta && <Timeline frames={meta.frames} fps={meta.fps} frame={frame} keys={keys} audio={audio} track={track}
              onSeek={setFrame} onSelectKey={setSelKey} selectedKey={selKey} />}
          </section>
          <SidePanel project={project} health={health} report={report} frame={frame} onSeek={setFrame}
            reload={() => load()} notify={notify} startJob={startJob} job={job} />
        </main>}
      {toast && <div className={'toast' + (toast.err ? ' err' : '')} role={toast.err ? 'alert' : 'status'}>{toast.m}</div>}
    </div>
  )
}
