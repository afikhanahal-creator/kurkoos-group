import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type AudioInfo, type Health, type Job, type Key, type Profile, type Project, type Report, type Track } from './api'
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
    <div className="welcome">
      <h1>AI LipSync Studio</h1>
      <p className="muted">Local lip sync for rendered 3D cartoon video. The original frames are kept: only the mouth region
        changes, using mouth shapes cut from the video itself.</p>
      <div className="drop">
        <label className="file"><span>Rendered video (MP4)</span><input type="file" accept="video/*" onChange={e => setVideo(e.target.files?.[0] ?? null)} />
          <b>{video?.name ?? 'choose…'}</b></label>
        <label className="file"><span>Voice (WAV / MP3), optional if the video has sound</span><input type="file" accept="audio/*,.wav,.mp3,.m4a" onChange={e => setVoice(e.target.files?.[0] ?? null)} />
          <b>{voice?.name ?? 'choose…'}</b></label>
        <button className="primary big" disabled={!video || busy} onClick={async () => {
          setBusy(true); setErr('')
          const fd = new FormData(); fd.append('video', video!); if (voice) fd.append('voice', voice)
          try { onCreated((await api.create(fd)).id) } catch (e: any) { setErr(e.message); setBusy(false) }
        }}>{busy ? 'Uploading…' : 'Start'}</button>
        {err && <p className="error">{err}</p>}
      </div>
      {list.length > 0 && <div className="recent"><h3>Projects</h3>
        {list.map(p => <button key={p.id} onClick={() => onCreated(p.id)}>{p.name} <span className="muted small">{p.id}</span></button>)}</div>}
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

  const notify = useCallback((m: string, err = false) => { setToast({ m, err }); setTimeout(() => setToast(null), err ? 6000 : 2500) }, [])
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
        if (j.state === 'error') notify(`${j.kind}: ${j.message}`, true)
        else {
          if (j.kind === 'preview') setPreviewUrl(j.result.url)
          if (j.kind === 'export') { setReport(j.result); notify('export done: see the quality report') }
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
  const step = (dir: 1 | -1) => {
    const h = dir < 0 ? undo.current : redo.current; const o = dir < 0 ? redo.current : undo.current
    const prev = h.pop(); if (!prev) return
    o.push(keys); setKeys(prev); api.keyframes(pid!, prev).then(() => setBust(b => b + 1))
  }
  const ids = health?.visemes.map(v => v.id) ?? []
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return
      const n = project?.meta?.frames ?? 1
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : -1); return }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); step(1); return }
      if (e.key === 'ArrowRight') setFrame(f => Math.min(n - 1, f + (e.shiftKey ? 10 : 1)))
      else if (e.key === 'ArrowLeft') setFrame(f => Math.max(0, f - (e.shiftKey ? 10 : 1)))
      else if (e.key === 'Delete' || e.key === 'Backspace') deleteKey()
      else if (/^[0-9]$/.test(e.key)) { const i = (+e.key + 9) % 10; if (ids[i]) setShape(ids[i]) }
      else if (e.key.toLowerCase() === 'o') setShape('ORIG')
    }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  })

  if (!pid) return <NewProject onCreated={id => { setPid(id) }} />
  if (!project) return <div className="welcome"><p>Loading…</p></div>
  const meta = project.meta
  const running = job?.state === 'running'
  const cur = [...keys].sort((a, b) => a.f - b.f).filter(k => k.f <= frame).pop()

  return (
    <div className="app">
      <header>
        <b className="logo">AI LipSync Studio</b>
        <span className="pname">{project.name}</span>
        <button onClick={() => { setPid(null); setProject(null); history.replaceState(null, '', '/') }}>Projects</button>
        <div className="grow" />
        {job && (running || job.state === 'error') && <div className={'job ' + job.state}>
          <span>{job.kind}: {job.message}</span>{running && <progress value={job.progress} max={1} />}</div>}
        <button disabled={running || !project.analyzed} onClick={() => startJob(api.preview(pid))}>Render preview</button>
        <button className="primary" disabled={running || !project.analyzed} onClick={() => startJob(api.exportVideo(pid, true))}>Export MP4</button>
      </header>
      {!project.analyzed ? <div className="welcome"><h2>Analysing…</h2><p>{job?.message}</p>
        <progress value={job?.progress ?? 0} max={1} />{job?.state === 'error' && <p className="error">{job.message}</p>}</div> :
        <main>
          <Library pid={pid} frame={frame} visemes={health?.visemes ?? []} profile={profile} setProfile={setProfile}
            onSeek={setFrame} refresh={() => setBust(b => b + 1)} notify={notify} />
          <section className="center">
            {meta && <Preview pid={pid} frame={frame} frames={meta.frames} fps={meta.fps} width={meta.width} height={meta.height}
              bust={bust} previewUrl={previewUrl} onFrame={setFrame}
              onRoi={box => startJob(api.track(pid, { mode: 'roi', frame, box }))} />}
            <div className="shapebar">
              <span className="muted small">Shape at frame {frame}: <b>{cur?.v ?? '–'}</b>{cur && cur.f !== frame ? ` (from f${cur.f})` : ''} · set:</span>
              {health?.visemes.map((v, i) => <button key={v.id} style={{ background: v.color }} className={cur?.v === v.id ? 'cur' : ''}
                title={`${v.he} (key ${(i + 1) % 10})`} onClick={() => setShape(v.id)}>{v.id}</button>)}
              <button onClick={() => setShape('ORIG')} title="Keep the original frames from here (key O)">ORIG</button>
              <button onClick={deleteKey} title="Delete the selected key (Del)">Delete key</button>
              <button onClick={() => step(-1)} disabled={!undo.current.length} title="Ctrl+Z">Undo</button>
              <button onClick={() => step(1)} disabled={!redo.current.length} title="Ctrl+Shift+Z">Redo</button>
              <button onClick={async () => {
                if (!confirm('Rebuild every shape from the sound (and the words, if transcribed)? Manual keys are replaced.')) return
                const r = await api.autoVisemes(pid, true); undo.current.push(keys); setKeys(r.keyframes); setBust(b => b + 1)
              }}>Auto from voice</button>
              <button onClick={() => startJob(api.track(pid, { mode: 'landmarks' }))} disabled={running}
                title={`Tracking: ${project.track_mode}`}>Re-track face</button>
            </div>
            {meta && <Timeline frames={meta.frames} fps={meta.fps} frame={frame} keys={keys} audio={audio} track={track}
              visemes={health?.visemes ?? []} onSeek={setFrame} onSelectKey={setSelKey} selectedKey={selKey} />}
          </section>
          <SidePanel project={project} health={health} report={report} frame={frame} onSeek={setFrame}
            reload={() => load()} notify={notify} startJob={startJob} job={job} />
        </main>}
      {toast && <div className={'toast' + (toast.err ? ' err' : '')}>{toast.m}</div>}
    </div>
  )
}
