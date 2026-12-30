import { useEffect, useState } from 'react'
import { shapeColor, shapeLabel } from '../he'
import Icon from '../Icon'
import { api, type Adjust, type Profile, type Viseme } from '../api'

type Props = { pid: string; frame: number; visemes: Viseme[]; profile: Profile | null; setProfile: (p: Profile) => void
  onSeek: (f: number) => void; refresh: () => void; notify: (m: string, err?: boolean) => void }

const ADJ: [keyof Adjust, string, number, number, number][] = [
  ['scale', 'גודל', .6, 1.6, .01], ['dx', 'שמאלה, ימינה', -.6, .6, .005], ['dy', 'למעלה, למטה', -.6, .6, .005], ['rot', 'סיבוב', -25, 25, .5]]

export default function Library(p: Props) {
  const [sel, setSel] = useState('AA')
  const [sugg, setSugg] = useState<Record<string, { f: number; open: number }[]>>({})
  const [saved, setSaved] = useState<{ id: string; name: string; shapes: string[] }[]>([])
  useEffect(() => { api.suggestions(p.pid).then(setSugg).catch(() => {}); api.profiles().then(setSaved).catch(() => {}) }, [p.pid])
  const prof = p.profile; if (!prof) return <div className="panel">טוען…</div>
  const items = prof.visemes[sel] ?? []
  const adj = (scope: string): Adjust => ({ scale: 1, dx: 0, dy: 0, rot: 0, ...(prof.adjust[scope] ?? {}) })
  const setAdj = async (scope: string, k: keyof Adjust, v: number) => {
    const next = { ...prof.adjust, [scope]: { ...adj(scope), [k]: v } }
    p.setProfile({ ...prof, adjust: next })
    try { p.setProfile(await api.adjust(p.pid, next)); p.refresh() } catch (e: any) { p.notify(e.message, true) }
  }
  const act = async (fn: () => Promise<Profile>, ok: string) => {
    try { p.setProfile(await fn()); p.refresh(); p.notify(ok) } catch (e: any) { p.notify(e.message, true) }
  }
  return (
    <div className="panel library">
      <h2>ספריית צורות הפה</h2>
      <p className="muted small">כל צורה נגזרת מפריים אמיתי של הסרטון. בודקים את מה שסומן "אוטומטי", ומחליפים אם צריך.</p>
      <div className="vgrid">
        {p.visemes.map(v => {
          const its = prof.visemes[v.id] ?? []
          return <button key={v.id} className={'vcard' + (sel === v.id ? ' sel' : '')} onClick={() => setSel(v.id)} title={v.he}>
            {its[0] ? <img src={api.assetUrl(p.pid, its[0].file)} alt="" /> : <div className="empty">חסר</div>}
            <span className="vname" style={{ background: shapeColor(v.id) }}>{shapeLabel(v.id)}</span>
            {its.length > 1 && <span className="count">{its.length}</span>}
            {its.some(a => a.auto) && <span className="auto">אוטומטי</span>}
          </button>
        })}
      </div>
      <div className="vdetail">
        <div className="vtitle"><b>{shapeLabel(sel)}</b> <span className="muted">{p.visemes.find(v => v.id === sel)?.he}</span></div>
        <div className="row wrap">
          <button className="primary" onClick={() => act(() => api.crop(p.pid, sel, p.frame), `הצורה "${shapeLabel(sel)}" נוספה`)}>הוספה מהפריים הנוכחי</button>
          <button onClick={() => act(() => api.crop(p.pid, sel, p.frame, true), `הצורה "${shapeLabel(sel)}" הוחלפה`)}>החלפה</button>
          <label className="button">העלאת PNG<input type="file" accept="image/png" hidden onChange={e => {
            const f = e.target.files?.[0]; if (f) act(() => api.upload(p.pid, sel, f), 'התמונה נוספה'); e.target.value = ''
          }} /></label>
        </div>
        {items.length > 0 && <div className="assets">
          {items.map((a, i) => <div key={a.file} className="asset">
            <img src={api.assetUrl(p.pid, a.file)} alt="" onClick={() => a.frame !== undefined && p.onSeek(a.frame)} title={a.frame !== undefined ? `מפריים ${a.frame}, לחיצה מציגה אותו` : 'PNG'} />
            <span className="small">{a.kind === 'png' ? 'PNG' : `פריים ${a.frame}`}{a.auto ? ', אוטומטי' : ''}</span>
            <button className="x" onClick={() => act(() => api.removeAsset(p.pid, sel, i), 'הוסר')} aria-label="הסרה"><Icon n="close" s={11} /></button>
          </div>)}
        </div>}
        {(sugg[sel] ?? []).length > 0 && <>
          <div className="small muted">הצעות מהסרטון. לוחצים כדי לראות, ואז מוסיפים:</div>
          <div className="cands">{sugg[sel].map(c =>
            <button key={c.f} onClick={() => p.onSeek(c.f)} className={c.f === p.frame ? 'on' : ''}>{c.f}</button>)}</div>
        </>}
        <details><summary>כוונון המיקום</summary><h3>רק "{shapeLabel(sel)}"</h3>
        {ADJ.map(([k, label, lo, hi, st]) => <div key={k} className="slider">
          <span>{label}</span><input type="range" dir="ltr" aria-label={label} min={lo} max={hi} step={st} value={adj(sel)[k]} onChange={e => setAdj(sel, k, +e.target.value)} />
          <span className="mono">{adj(sel)[k].toFixed(k === 'rot' ? 1 : 2)}</span></div>)}
        <h3>כל הצורות</h3>
        {ADJ.map(([k, label, lo, hi, st]) => <div key={k} className="slider">
          <span>{label}</span><input type="range" dir="ltr" aria-label={label} min={lo} max={hi} step={st} value={adj('global')[k]} onChange={e => setAdj('global', k, +e.target.value)} />
          <span className="mono">{adj('global')[k].toFixed(k === 'rot' ? 1 : 2)}</span></div>)}</details>
      </div>
      <h3>הדמות</h3>
      <p className="muted">שומרים את הצורות של הדמות וטוענים אותן בסרטון הבא.</p>
      <div className="row wrap">
        <button onClick={async () => {
          const name = prompt('שם הדמות', prof.name && prof.name !== 'character' ? prof.name : 'שלומי'); if (!name) return
          try { await api.saveProfile(p.pid, name); setSaved(await api.profiles()); p.notify(`הדמות "${name}" נשמרה`) } catch (e: any) { p.notify(e.message, true) }
        }}>שמירת הדמות</button>
        {saved.length > 0 && <select defaultValue="" onChange={e => { const id = e.target.value; if (id) act(() => api.loadProfile(p.pid, id), 'הדמות נטענה'); e.target.value = '' }}>
          <option value="">טעינת דמות שמורה</option>
          {saved.map(s => <option key={s.id} value={s.id}>{s.name} ({s.shapes.length} צורות)</option>)}
        </select>}
      </div>
    </div>
  )
}
