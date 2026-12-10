import { useEffect, useState } from 'react'
import { api, type Health, type Project, type Report, type Word } from '../api'

type Props = { project: Project; health: Health | null; report: Report | null; frame: number
  onSeek: (f: number) => void; reload: () => void; notify: (m: string, err?: boolean) => void; startJob: (p: Promise<any>) => void; job?: any }

const SETTINGS: [string, string, number, number, number, string][] = [
  ['lead_frames', 'Mouth leads the sound (frames)', 0, 4, 1, 'Animators open the mouth 1–2 frames before the sound'],
  ['audio_offset_ms', 'Voice offset (ms)', -1000, 1000, 10, 'Positive: the voice starts later'],
  ['min_hold_frames', 'Shortest shape (frames)', 1, 6, 1, 'Shorter shapes merge into their neighbour'],
  ['transition_frames', 'Cross-fade (frames)', 0, 4, 1, '0 = hard switch, the cartoon standard'],
  ['feather', 'Mask edge', .02, .15, .005, 'Softness of the mask edge, inwards'],
  ['color_match', 'Light match', 0, 1, .05, 'Match the pasted mouth to the frame'],
  ['max_jaw_shift', 'Largest jaw move', .1, .8, .05, 'Share of the eye distance'],
  ['max_yaw_diff', 'Head-turn tolerance', .05, .4, .01, 'A mouth shot from another angle is not used'],
]

export default function SidePanel(p: Props) {
  const [tab, setTab] = useState<'settings' | 'transcript' | 'qa' | 'engines'>('settings')
  const [s, setS] = useState(p.project.settings)
  const [words, setWords] = useState<Word[]>(p.project.transcript?.words ?? [])
  const [ev, setEv] = useState<any>(null)
  useEffect(() => { setS(p.project.settings); setWords(p.project.transcript?.words ?? []) }, [p.project])
  useEffect(() => { if (p.report) setTab('qa') }, [p.report])
  const fps = p.project.meta?.fps ?? 30

  return (
    <div className="panel side">
      <div className="tabs">
        {(['settings', 'transcript', 'qa', 'engines'] as const).map(t =>
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t === 'qa' ? 'Quality' : t[0].toUpperCase() + t.slice(1)}</button>)}
      </div>

      {tab === 'settings' && <div>
        {SETTINGS.map(([k, label, lo, hi, st, help]) => <div className="slider col" key={k} title={help}>
          <div className="row between"><span>{label}</span><span className="mono">{s[k]}</span></div>
          <input type="range" min={lo} max={hi} step={st} value={s[k] ?? 0} onChange={e => setS({ ...s, [k]: +e.target.value })} />
        </div>)}
        <button className="primary" onClick={async () => {
          try { await api.settings(p.project.id, s); p.reload(); p.notify('settings applied') } catch (e: any) { p.notify(e.message, true) }
        }}>Apply settings</button>
        <p className="muted small">Lead and offset re-analyse the voice and rebuild the shape track (your manual keys are replaced).</p>
      </div>}

      {tab === 'transcript' && <div>
        <p className="small muted">Optional. A local Hebrew Whisper ({p.health?.whisper ? 'installed' : 'not installed'}) writes the words.
          Hebrew letters add lip closures (ב מ פ), ו/פ as v/f, hiss (ס ש צ ז) and tongue (ל ד ת נ); vowels always come from the sound.</p>
        <button className="primary" disabled={!p.health?.whisper} onClick={() => p.startJob(api.transcribe(p.project.id))}>
          {words.length ? 'Transcribe again' : 'Transcribe the voice'}</button>
        {words.length > 0 && <>
          <div className="words">
            {words.map((w, i) => <div key={i} className="word">
              <input dir="rtl" value={w.w} onChange={e => setWords(words.map((x, j) => j === i ? { ...x, w: e.target.value } : x))} />
              <input type="number" step={.01} value={w.s} onChange={e => setWords(words.map((x, j) => j === i ? { ...x, s: +e.target.value } : x))} />
              <input type="number" step={.01} value={w.e} onChange={e => setWords(words.map((x, j) => j === i ? { ...x, e: +e.target.value } : x))} />
              <button onClick={() => p.onSeek(Math.floor(w.s * fps))}>▶</button>
              <button className="x" onClick={() => setWords(words.filter((_, j) => j !== i))}>✕</button>
            </div>)}
          </div>
          <div className="row">
            <button onClick={() => setWords([...words, { w: '', s: p.frame / fps, e: p.frame / fps + .3 }])}>+ word at playhead</button>
            <button className="primary" onClick={async () => {
              try { await api.transcript(p.project.id, words); p.reload(); p.notify('shapes rebuilt from the words') } catch (e: any) { p.notify(e.message, true) }
            }}>Apply words</button>
          </div>
        </>}
      </div>}

      {tab === 'qa' && <div>
        {!p.report ? <p className="muted">Export to get the quality report.</p> : <>
          <div className={'verdict ' + (p.report.passed ? 'ok' : 'warn')}>{p.report.passed ? 'All checks passed' : 'Some checks need a look'}</div>
          {p.report.checks.map(c => <div key={c.name} className={'check ' + (c.ok ? 'ok' : 'warn')}>
            <div><b>{c.ok ? '✓' : '!'}</b> {c.name}</div>
            <div className="small muted">{c.detail}</div>
            {c.frames && c.frames.length > 0 && <div className="cands">{c.frames.slice(0, 20).map(([a, b]) =>
              <button key={a} onClick={() => p.onSeek(a)}>{a === b ? `f${a}` : `f${a}–${b}`}</button>)}</div>}
          </div>)}
          <div className="small muted">{p.report.applied} of {p.report.frames} frames edited ·
            voice {p.report.audio_copied ? 'copied untouched' : 're-encoded (AAC 320k)'}</div>
          {Object.keys(p.report.kept).length > 0 && <div className="small">Kept original: {Object.entries(p.report.kept).map(([k, v]) => `${v}× ${k}`).join(', ')}</div>}
          <a className="button primary" href={`/api/outputs/${encodeURIComponent(p.report.file)}`} download>Download the video</a>
          {p.project.exports.length > 0 && <a className="button" href={`/api/outputs/${encodeURIComponent(p.project.exports[p.project.exports.length - 1].project_file)}`} download>Project file</a>}
        </>}
      </div>}

      {tab === 'engines' && <div>
        <p className="small">GPU: {p.health?.gpu ?? 'none (CPU only)'}</p>
        {p.health?.engines.map(e => <div key={e.id} className={'check ' + (e.available ? 'ok' : 'warn')}>
          <div><b>{e.available ? '✓' : '–'}</b> {e.name}</div>
          <div className="small muted">{e.note}</div>
          {!e.available && e.reason && <div className="small">Not available: {e.reason}</div>}
        </div>)}
        {p.health?.engines.find(e => e.id === 'musetalk')?.available && <>
          <h4>MuseTalk</h4>
          <p className="small muted">Redraws the lower face from the voice, then checks the result against the original.
            Slow on a CPU. The viseme result is not changed.</p>
          <button disabled={p.job?.state === 'running'} onClick={() => p.startJob(api.musetalk(p.project.id))}>Run MuseTalk on this clip</button>
          {p.job?.kind === 'musetalk' && p.job.state === 'done' && (() => { const r = p.job.result; return <div className={'check ' + (r.usable ? 'ok' : 'warn')}>
            <div><b>{r.usable ? '✓' : '!'}</b> {r.recommendation}</div>
            <div className="small muted">face found {(r.face_found * 100).toFixed(0)}% · upper-face drift {r.upper_face_drift?.toFixed(3)} ·
              outside PSNR {r.outside_psnr_db?.toFixed(1)} dB</div>
            {r.problems.map((x: string) => <div key={x} className="small">• {x}</div>)}
            <video src={r.url} controls style={{ width: '100%', marginTop: 6 }} />
            <a className="button" href={r.url} download>Download the MuseTalk video</a>
          </div> })()}
        </>}
        <h4>Check an AI result</h4>
        <p className="small muted">Ran MuseTalk, LatentSync or Wav2Lip elsewhere? Upload its video: it is checked against the
          original (face found, upper face unchanged, frame outside the mouth unchanged).</p>
        <label className="button">Upload AI video<input type="file" accept="video/*" hidden onChange={async e => {
          const f = e.target.files?.[0]; if (!f) return; setEv({ busy: true })
          try { setEv(await api.evaluate(p.project.id, f)) } catch (er: any) { setEv(null); p.notify(er.message, true) }
          e.target.value = ''
        }} /></label>
        {ev?.busy && <p className="muted">Checking…</p>}
        {ev && !ev.busy && <div className={'check ' + (ev.usable ? 'ok' : 'warn')}>
          <div><b>{ev.usable ? '✓' : '!'}</b> {ev.recommendation}</div>
          <div className="small muted">face found {(ev.face_found * 100).toFixed(0)}% · upper-face drift {ev.upper_face_drift?.toFixed(3)} ·
            outside PSNR {ev.outside_psnr_db?.toFixed(1)} dB</div>
          {ev.problems.map((x: string) => <div key={x} className="small">• {x}</div>)}
        </div>}
      </div>}
    </div>
  )
}
