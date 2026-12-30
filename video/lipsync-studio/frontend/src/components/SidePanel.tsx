import { useEffect, useState } from 'react'
import { he } from '../he'
import Icon from '../Icon'
import { api, type Health, type Project, type Report, type Word } from '../api'

type Props = { project: Project; health: Health | null; report: Report | null; frame: number
  onSeek: (f: number) => void; reload: () => void; notify: (m: string, err?: boolean) => void; startJob: (p: Promise<any>) => void; job?: any }

const SETTINGS: [string, string, number, number, number, string][] = [
  ['lead_frames', 'הפה מקדים את הקול (פריימים)', 0, 4, 1, 'אנימטורים פותחים את הפה פריים או שניים לפני הצליל'],
  ['audio_offset_ms', 'הזזת הקול (אלפיות שנייה)', -1000, 1000, 10, 'מספר חיובי: הקול מתחיל מאוחר יותר'],
  ['min_hold_frames', 'אורך מינימלי לצורה (פריימים)', 1, 6, 1, 'צורה קצרה יותר מתמזגת עם השכנה'],
  ['transition_frames', 'מעבר רך (פריימים)', 0, 4, 1, '0 הוא מעבר חד, כמקובל באנימציה'],
  ['feather', 'ריכוך השוליים', .02, .15, .005, 'כמה רך הגבול בין הפה לפנים'],
  ['color_match', 'התאמת תאורה', 0, 1, .05, 'התאמת הפה לתאורה של הפריים'],
  ['max_jaw_shift', 'תנועת לסת מרבית', .1, .8, .05, 'ביחס למרחק בין העיניים'],
  ['max_yaw_diff', 'סובלנות לסיבוב הראש', .05, .4, .01, 'פה שצולם מזווית שונה מדי לא ייכנס'],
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
            {{ settings: 'הגדרות', transcript: 'תמלול', qa: 'איכות', engines: 'מנועים' }[t]}</button>)}
      </div>

      {tab === 'settings' && <div>
        {SETTINGS.map(([k, label, lo, hi, st, help]) => <div className="slider col" key={k} >
          <div className="row between"><span>{label}</span><span className="mono">{s[k]}</span></div>
          <input type="range" dir="ltr" aria-label={label} min={lo} max={hi} step={st} value={s[k] ?? 0} onChange={e => setS({ ...s, [k]: +e.target.value })} />
          <small className="muted">{help}</small>
        </div>)}
        <button className="primary" onClick={async () => {
          try { await api.settings(p.project.id, s); p.reload(); p.notify('ההגדרות נשמרו') } catch (e: any) { p.notify(e.message, true) }
        }}>שמירת ההגדרות</button>
        <p className="muted small">שינוי בהקדמת הפה, בהזזת הקול או באורך המינימלי בונה מחדש את צורות הפה, ומוחק שינויים שנעשו ביד.</p>
      </div>}

      {tab === 'transcript' && <div>
        <p className="small muted">לא חובה, אבל משפר את הדיוק באותיות כמו ב, מ ו פ. התמלול נעשה על המחשב. בפעם הראשונה יורד מודל של כ 1.6GB.{p.health && !p.health.whisper ? ' רכיב התמלול לא מותקן.' : ''}</p>
        <button className="primary" disabled={!p.health?.whisper} onClick={() => p.startJob(api.transcribe(p.project.id))}>
          {words.length ? 'תמלול מחדש' : 'תמלול הקריינות'}</button>
        {words.length > 0 && <>
          <div className="words">
            {words.map((w, i) => <div key={i} className="word">
              <input dir="rtl" value={w.w} onChange={e => setWords(words.map((x, j) => j === i ? { ...x, w: e.target.value } : x))} />
              <input type="number" step={.01} value={w.s} onChange={e => setWords(words.map((x, j) => j === i ? { ...x, s: +e.target.value } : x))} />
              <input type="number" step={.01} value={w.e} onChange={e => setWords(words.map((x, j) => j === i ? { ...x, e: +e.target.value } : x))} />
              <button onClick={() => p.onSeek(Math.floor(w.s * fps))} aria-label="מעבר למילה"><Icon n="play" s={12} /></button>
              <button className="x" onClick={() => setWords(words.filter((_, j) => j !== i))} aria-label="מחיקת המילה"><Icon n="close" s={11} /></button>
            </div>)}
          </div>
          <div className="row">
            <button onClick={() => setWords([...words, { w: '', s: p.frame / fps, e: p.frame / fps + .3 }])}>הוספת מילה כאן</button>
            <button className="primary" onClick={async () => {
              try { await api.transcript(p.project.id, words); p.reload(); p.notify('צורות הפה נבנו לפי המילים') } catch (e: any) { p.notify(e.message, true) }
            }}>שמירת המילים</button>
          </div>
        </>}
      </div>}

      {tab === 'qa' && <div>
        {!p.report ? <p className="muted">הדוח נוצר אחרי ייצוא הסרטון.</p> : <>
          <div className={'verdict ' + (p.report.passed ? 'ok' : 'warn')}>{p.report.passed ? 'כל הבדיקות עברו' : 'יש מה לבדוק'}</div>
          {p.report.checks.map(c => <div key={c.name} className={'check ' + (c.ok ? 'ok' : 'warn')}>
            <div><Icon n={c.ok ? 'check' : 'warn'} /> {he(c.name)}</div>
            <div className="small muted">{he(c.detail)}</div>
            {c.frames && c.frames.length > 0 && <div className="cands">{c.frames.slice(0, 20).map(([a, b]) =>
              <button key={a} onClick={() => p.onSeek(a)}>{a === b ? a : <bdi dir="ltr">{a}-{b}</bdi>}</button>)}</div>}
          </div>)}
          <div className="small muted">{p.report.applied} מתוך {p.report.frames} פריימים נערכו. הקול {p.report.audio_copied ? 'הועתק בלי שינוי' : 'נשמר באיכות גבוהה'}.</div>
          {Object.keys(p.report.kept).length > 0 && <div className="small">נשארו כמו במקור: {Object.entries(p.report.kept).map(([k, v]) => `${he(k)} (${v})`).join(', ')}</div>}
          <a className="button primary" href={`/api/outputs/${encodeURIComponent(p.report.file)}`} download><Icon n="download" /> הורדת הסרטון</a>
          {p.project.exports.length > 0 && <a className="button" href={`/api/outputs/${encodeURIComponent(p.project.exports[p.project.exports.length - 1].project_file)}`} download>קובץ הפרויקט</a>}
        </>}
      </div>}

      {tab === 'engines' && <div>
        <p className="small">כרטיס מסך: {p.health?.gpu ?? 'לא זוהה, העבודה על המעבד'}</p>
        {p.health?.engines.map(e => <div key={e.id} className={'check ' + (e.available ? 'ok' : 'warn')}>
          <div>{e.available && <Icon n="check" />} {he(e.name)}</div>
          <div className="small muted">{he(e.note)}</div>
          {!e.available && e.reason && <div className="small">{he(e.reason)}</div>}
        </div>)}
        {p.health?.engines.find(e => e.id === 'musetalk')?.available && <>
          <h3>MuseTalk</h3>
          <p className="small muted">מצייר מחדש את חלק הפנים התחתון לפי הקול ומשווה למקור. איטי בלי כרטיס מסך, ולא משנה את התוצאה של הסטודיו.</p>
          <button disabled={p.job?.state === 'running'} onClick={() => p.startJob(api.musetalk(p.project.id))}>הרצה על הסרטון</button>
          {p.job?.kind === 'musetalk' && p.job.state === 'done' && (() => { const r = p.job.result; return <div className={'check ' + (r.usable ? 'ok' : 'warn')}>
            <div><Icon n={r.usable ? 'check' : 'warn'} /> {he(r.recommendation)}</div>
            <div className="small muted">הפנים זוהו ב {(r.face_found * 100).toFixed(0)}% מהפריימים</div>
            {r.problems.map((x: string) => <div key={x} className="small">{he(x)}</div>)}
            <video src={r.url} controls style={{ width: '100%', marginTop: 6 }} />
            <a className="button" href={r.url} download>הורדת הסרטון</a>
          </div> })()}
        </>}
        <h3>בדיקת סרטון מכלי אחר</h3>
        <p className="small muted">סנכרנתם את אותו סרטון בכלי אחר? מעלים אותו, והסטודיו בודק שהדמות לא השתנתה.</p>
        <label className="button">העלאת סרטון<input type="file" accept="video/*" hidden onChange={async e => {
          const f = e.target.files?.[0]; if (!f) return; setEv({ busy: true })
          try { setEv(await api.evaluate(p.project.id, f)) } catch (er: any) { setEv(null); p.notify(er.message, true) }
          e.target.value = ''
        }} /></label>
        {ev?.busy && <p className="muted">בודק…</p>}
        {ev && !ev.busy && <div className={'check ' + (ev.usable ? 'ok' : 'warn')}>
          <div><Icon n={ev.usable ? 'check' : 'warn'} /> {he(ev.recommendation)}</div>
          <div className="small muted">הפנים זוהו ב {(ev.face_found * 100).toFixed(0)}% מהפריימים</div>
          {ev.problems.map((x: string) => <div key={x} className="small">{he(x)}</div>)}
        </div>}
      </div>}
    </div>
  )
}
