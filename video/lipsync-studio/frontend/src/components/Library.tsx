import { useEffect, useState } from 'react'
import { api, type Adjust, type Profile, type Viseme } from '../api'

type Props = { pid: string; frame: number; visemes: Viseme[]; profile: Profile | null; setProfile: (p: Profile) => void
  onSeek: (f: number) => void; refresh: () => void; notify: (m: string, err?: boolean) => void }

const ADJ: [keyof Adjust, string, number, number, number][] = [
  ['scale', 'Size', .6, 1.6, .01], ['dx', 'Left / right', -.6, .6, .005], ['dy', 'Up / down', -.6, .6, .005], ['rot', 'Rotation °', -25, 25, .5]]

export default function Library(p: Props) {
  const [sel, setSel] = useState('AA')
  const [sugg, setSugg] = useState<Record<string, { f: number; open: number }[]>>({})
  const [saved, setSaved] = useState<{ id: string; name: string; shapes: string[] }[]>([])
  useEffect(() => { api.suggestions(p.pid).then(setSugg).catch(() => {}); api.profiles().then(setSaved).catch(() => {}) }, [p.pid])
  const prof = p.profile; if (!prof) return <div className="panel">Loading…</div>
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
      <h3>Mouth library</h3>
      <p className="muted small">Each shape is cut from a real frame of this video (nothing is drawn by AI). Shapes marked
        <b> auto</b> were picked by the mouth measurements: check them.</p>
      <div className="vgrid">
        {p.visemes.map((v, i) => {
          const its = prof.visemes[v.id] ?? []
          return <button key={v.id} className={'vcard' + (sel === v.id ? ' sel' : '')} onClick={() => setSel(v.id)} style={{ borderColor: v.color }}>
            {its[0] ? <img src={api.assetUrl(p.pid, its[0].file)} alt={v.id} /> : <div className="empty">empty</div>}
            <span className="vname" style={{ background: v.color }}>{(i + 1) % 10} · {v.id}</span>
            {its.length > 1 && <span className="count">{its.length}</span>}
            {its.some(a => a.auto) && <span className="auto">auto</span>}
          </button>
        })}
      </div>
      <div className="vdetail">
        <div className="vtitle"><b>{sel}</b> <span className="muted">{p.visemes.find(v => v.id === sel)?.he}</span></div>
        <div className="row wrap">
          <button className="primary" onClick={() => act(() => api.crop(p.pid, sel, p.frame), `${sel}: cut from frame ${p.frame}`)}>Cut from frame {p.frame}</button>
          <button onClick={() => act(() => api.crop(p.pid, sel, p.frame, true), `${sel} replaced`)}>Replace with frame {p.frame}</button>
          <label className="button">Upload PNG<input type="file" accept="image/png" hidden onChange={e => {
            const f = e.target.files?.[0]; if (f) act(() => api.upload(p.pid, sel, f), `${sel}: PNG added`); e.target.value = ''
          }} /></label>
        </div>
        {items.length > 0 && <div className="assets">
          {items.map((a, i) => <div key={a.file} className="asset">
            <img src={api.assetUrl(p.pid, a.file)} alt="" onClick={() => a.frame !== undefined && p.onSeek(a.frame)} title={a.frame !== undefined ? `from frame ${a.frame}: click to see it` : 'PNG'} />
            <span className="small">{a.kind === 'png' ? 'PNG' : `frame ${a.frame}`}{a.auto ? ' · auto' : ''}</span>
            <button className="x" onClick={() => act(() => api.removeAsset(p.pid, sel, i), 'removed')}>✕</button>
          </div>)}
        </div>}
        {(sugg[sel] ?? []).length > 0 && <>
          <div className="small muted">Candidates in this video (click to view, then cut):</div>
          <div className="cands">{sugg[sel].map(c =>
            <button key={c.f} onClick={() => p.onSeek(c.f)} className={c.f === p.frame ? 'on' : ''}>f{c.f}</button>)}</div>
        </>}
        <h4>Placement of {sel}</h4>
        {ADJ.map(([k, label, lo, hi, st]) => <div key={k} className="slider">
          <span>{label}</span><input type="range" min={lo} max={hi} step={st} value={adj(sel)[k]} onChange={e => setAdj(sel, k, +e.target.value)} />
          <span className="mono">{adj(sel)[k].toFixed(k === 'rot' ? 1 : 2)}</span></div>)}
        <h4>Placement of every shape</h4>
        {ADJ.map(([k, label, lo, hi, st]) => <div key={k} className="slider">
          <span>{label}</span><input type="range" min={lo} max={hi} step={st} value={adj('global')[k]} onChange={e => setAdj('global', k, +e.target.value)} />
          <span className="mono">{adj('global')[k].toFixed(k === 'rot' ? 1 : 2)}</span></div>)}
      </div>
      <h4>Character profile</h4>
      <div className="row wrap">
        <button onClick={async () => {
          const name = prompt('Profile name', prof.name || 'character'); if (!name) return
          try { await api.saveProfile(p.pid, name); setSaved(await api.profiles()); p.notify(`profile "${name}" saved`) } catch (e: any) { p.notify(e.message, true) }
        }}>Save as profile…</button>
        {saved.length > 0 && <select defaultValue="" onChange={e => { const id = e.target.value; if (id) act(() => api.loadProfile(p.pid, id), 'profile loaded'); e.target.value = '' }}>
          <option value="">Load a saved profile…</option>
          {saved.map(s => <option key={s.id} value={s.id}>{s.name} ({s.shapes.length} shapes)</option>)}
        </select>}
      </div>
    </div>
  )
}
