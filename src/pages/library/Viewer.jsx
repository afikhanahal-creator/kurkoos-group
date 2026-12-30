import { useCallback, useEffect, useRef, useState } from 'react'
import { dateText, sizeText } from '../../lib/library/core.js'
import { drawPage, openPdf, readDocx, readSheets } from '../../lib/library/readers.js'
import { keepPage, readAt } from './reading.js'
import SheetList from './SheetList.jsx'
import { Find, Mine } from './Side.jsx'
import { Btn, useFull, useKeys } from './ui.jsx'
import './library.css'

/* מסמך על כל המסך. משמש גם את האדמין וגם את קישור השיתוף. source: { url } */
const ZOOM = [0.6, 0.8, 1, 1.25, 1.6, 2.1]
function Page({ pdf, n, width, ratio, root }) {
  const box = useRef(null), canvas = useRef(null), [near, setNear] = useState(false), [text, setText] = useState('')
  useEffect(() => { const o = new IntersectionObserver((es) => es.forEach((e) => { setNear(e.isIntersecting) }), { root: root.current, rootMargin: '60% 0px' }); o.observe(box.current); return () => o.disconnect() }, [n, root])
  useEffect(() => {
    if (!near) return undefined
    let task = null, off = false
    pdf.getPage(n).then(async (p) => { if (off) return; task = await drawPage(p, canvas.current, width); await task.promise; if (!off && !text) p.getTextContent().then((t) => setText(t.items.map((i) => i.str).join(' '))).catch(() => {}) }).catch(() => {})
    return () => { off = true; task?.cancel() }
  }, [near, pdf, n, width]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="lb-page" ref={box} data-page={n} style={{ width, height: width * ratio }}><canvas ref={canvas} dir="ltr" aria-hidden="true" /><p className="lb-sr">{`עמוד ${n}. ${text}`}</p></div>
}
/* mine: { at, save } is there only for a student. at is kept in their account, so the page is the same on every device */
function Pdf({ bytes, id, mine, start, hold, onAt }) {
  const [doc, setDoc] = useState(null), [err, setErr] = useState(''), [zoom, setZoom] = useState(2), [one, setOne] = useState(false), [cur, setCur] = useState(1), [size, setSize] = useState([800, 600]), root = useRef(null)
  useEffect(() => { let pdf, off = false; openPdf(bytes.slice()).then(async (p) => { pdf = p; const vp = (await p.getPage(1)).getViewport({ scale: 1 }); if (!off) setDoc({ pdf: p, n: p.numPages, ratio: vp.height / vp.width }) }).catch(() => setErr('הקובץ לא נפתח. אפשר להוריד אותו ולפתוח במחשב')); return () => { off = true; pdf?.destroy() } }, [bytes])
  useEffect(() => { const o = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height])); o.observe(root.current); return () => o.disconnect() }, [])
  const jump = (n) => { const k = Math.min(Math.max(1, n), doc?.n || 1); setCur(k); if (!one) root.current.querySelector(`[data-page="${k}"]`)?.scrollIntoView({ block: 'start' }) }
  const flip = (d) => jump(cur + d)
  /* back to the page where it was left, on this device */
  const from = useRef(start || mine?.at?.p || readAt()[id]?.[0] || 1), [back, setBack] = useState(false), settled = useRef(false)
  useEffect(() => { if (!doc) return undefined; const p = from.current; if (p > 1 && p <= doc.n) { jump(p); setBack(true) } const t = setTimeout(() => { settled.current = true }, 700); return () => clearTimeout(t) }, [doc]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (doc && settled.current) { keepPage(id, cur, doc.n); if (cur !== from.current) setBack(false) } }, [cur, doc, id])
  hold.current = { doc, jump }; useEffect(() => { onAt(doc, cur) }, [doc, cur, onAt])
  const kept = mine?.at?.m || [], on = kept.includes(cur)
  useKeys({ ArrowLeft: () => flip(1), ArrowRight: () => flip(-1), PageDown: () => flip(1), PageUp: () => flip(-1), '+': () => setZoom((z) => Math.min(z + 1, ZOOM.length - 1)), '-': () => setZoom((z) => Math.max(z - 1, 0)), ...(one ? { ' ': () => flip(1) } : {}) })
  const fit = Math.max(260, Math.min(size[0] - 24, 980)), width = Math.round(one ? Math.min(size[0] - 24, (size[1] - 24) / (doc?.ratio || 1.41)) : fit * ZOOM[zoom])
  /* the page is the one a third of the way down the screen, so on a phone, where two or three are seen at once, the number does not run ahead. At the very end it is the last one */
  const scan = () => { const b = root.current; if (one || !doc || !b) return; const n = b.scrollTop + b.clientHeight > b.scrollHeight - 4 ? doc.n : Math.floor((b.scrollTop + b.clientHeight * 0.3) / (width * doc.ratio + 14)) + 1; if (n !== cur) setCur(Math.min(Math.max(1, n), doc.n)) }
  return <><div className={`lb-scroll${one ? ' is-one' : ''}`} onScroll={scan} ref={root} tabIndex={0} aria-label="המסמך">{err ? <p className="lb-msg" role="alert">{err}</p> : !doc ? <p className="lb-msg" role="status">פותח את המסמך…</p> : one ? <Page key={`one-${cur}`} pdf={doc.pdf} n={cur} width={width} ratio={doc.ratio} root={root} /> : Array.from({ length: doc.n }, (_, i) => <Page key={i} pdf={doc.pdf} n={i + 1} width={width} ratio={doc.ratio} root={root} />)}</div>
    {doc && <div className="lb-pager"><Btn icon="prev" label="העמוד הקודם" onClick={() => flip(-1)} disabled={cur === 1} /><label><span className="lb-sr">עמוד</span><input type="number" min="1" max={doc.n} value={cur} onChange={(e) => e.target.value && jump(+e.target.value)} /></label><span>מתוך {doc.n}</span>{mine && <Btn icon={on ? 'marked' : 'mark'} label={on ? 'הסרת הסימון מהעמוד' : 'סימון העמוד'} className={on ? 'is-kept' : ''} aria-pressed={on} onClick={() => mine.save({ m: on ? kept.filter((x) => x !== cur) : [...kept, cur].sort((a, b) => a - b) })} />}{back && <button type="button" className="lb-b has-text" onClick={() => { setBack(false); jump(1) }}>המשכתם מעמוד {from.current}. להתחלה</button>}<Btn icon="next" label="העמוד הבא" onClick={() => flip(1)} disabled={cur === doc.n} />{!one && <><Btn icon="zout" label="הקטנה" onClick={() => setZoom(zoom - 1)} disabled={zoom === 0} /><Btn icon="zin" label="הגדלה" onClick={() => setZoom(zoom + 1)} disabled={zoom === ZOOM.length - 1} /></>}<Btn icon="screen" text={one ? 'כל העמודים' : 'עמוד על כל המסך'} onClick={() => setOne(!one)} /></div>}</>
}
/* a phone held upright. Turned on its side there is room, and the table itself comes back */
function useSmall() { const q = '(max-width: 640px)', [on, set] = useState(() => window.matchMedia(q).matches); useEffect(() => { const m = window.matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, []); return on }
function Sheets({ bytes }) {
  const [d, setD] = useState(null), [i, setI] = useState(0), small = useSmall(), [wide, setWide] = useState(false), top = useRef(null), list = small && !wide
  useEffect(() => { if (top.current) { top.current.scrollTop = 0; top.current.scrollLeft = 0 } }, [i, list])
  useEffect(() => { readSheets(bytes.buffer.slice(0)).then(setD).catch(() => setD([])) }, [bytes])
  if (!d) return <p className="lb-msg" role="status">פותח את הטבלה…</p>
  if (!d.length) return <p className="lb-msg">הטבלה לא נפתחה כאן. אפשר להוריד אותה ולפתוח ב-Excel.</p>
  return <><div className="lb-scroll" ref={top} tabIndex={0} aria-label={d[i].name}>{small && <p className="sl-note">כאן קוראים. כדי לשנות מספרים, לבחור תרחיש ולראות גרפים, מורידים ופותחים ב-Excel.</p>}{list ? <SheetList rows={d[i].rows} /> : <div className="lb-sheet"><table style={{ width: d[i].widths.reduce((a, b) => a + b, 0) }}><colgroup>{d[i].widths.map((w, k) => <col key={k} style={{ width: w }} />)}</colgroup><tbody>{d[i].rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} rowSpan={c.h} colSpan={c.x} className={c.num ? 'is-num' : ''} style={c.look && { background: c.look.bg || undefined, color: c.look.ink || undefined, fontWeight: c.look.bold ? 700 : undefined, fontSize: c.look.size > 12 ? `${c.look.size / 12}rem` : undefined, textAlign: c.look.mid ? 'center' : undefined }}>{c.num ? <bdi>{c.v}</bdi> : c.v}</td>)}</tr>)}</tbody></table></div>}</div>
    <div className="lb-pager is-tabs" role="group" aria-label="גיליונות">{small && <Btn icon={wide ? 'list' : 'screen'} text={wide ? 'כרשימה' : 'כטבלה'} onClick={() => setWide(!wide)} />}{d.map((s, k) => <Btn key={s.name} text={s.name} on={k === i} onClick={() => setI(k)} />)}<span className="lb-dim">הגרפים והעריכה: מורידים ופותחים ב-Excel</span></div></>
}
function Word({ bytes }) {
  const [d, setD] = useState(null)
  useEffect(() => { readDocx(bytes.buffer.slice(0)).then(setD).catch(() => setD([])) }, [bytes])
  if (!d) return <p className="lb-msg" role="status">פותח את המסמך…</p>
  if (!d.length) return <p className="lb-msg">המסמך לא נפתח כאן. אפשר להוריד אותו ולפתוח ב-Word.</p>
  const T = { h1: 'h2', h2: 'h3', h3: 'h4', p: 'p', li: 'p' }
  return <div className="lb-scroll" tabIndex={0} aria-label="המסמך"><article className="lb-paper">{d.map((b, i) => { if (b.t === 'table') return <table key={i}><tbody>{b.rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>; const E = T[b.t]; return <E key={i} className={`${b.t === 'li' ? 'is-li' : ''}${b.fill ? ' is-fill' : ''}`}>{b.runs.map(([t, bold], k) => (bold && b.t[0] !== 'h' ? <b key={k}>{t}</b> : t))}</E> })}</article></div>
}
const Plain = ({ bytes }) => <div className="lb-scroll" tabIndex={0}><pre className="lb-paper">{new TextDecoder().decode(bytes)}</pre></div>

export default function Viewer({ item, source, error, onClose, actions, mine, start, near }) {
  const hold = useRef({}), [side, setSide] = useState(''), [at, setAt] = useState([null, 1]), onAt = useCallback((d, n) => setAt([d, n]), []), [doc, cur] = at, jump = (n) => { hold.current.jump?.(n); if (window.matchMedia('(max-width: 820px)').matches) setSide('') }
  /* the page is written once, when the document is closed, and not at every turn of a page */
  const end = useRef(null); end.current = () => { if (mine && doc && doc.n > 1 && (mine.at?.p !== cur || mine.at?.of !== doc.n)) mine.save({ p: cur, of: doc.n }) }; useEffect(() => { const f = () => { if (document.visibilityState === 'hidden') end.current() }; document.addEventListener('visibilitychange', f); return () => { document.removeEventListener('visibilitychange', f); end.current() } }, [])
  const root = useRef(null), [bytes, setBytes] = useState(null), [bad, setBad] = useState(''), [full, toggle, canFull] = useFull(root)
  const byBytes = ['pdf', 'xlsx', 'docx', 'text'].includes(item.kind)
  useEffect(() => { if (!source?.url || !byBytes) return undefined; let off = false; fetch(source.url).then((r) => { if (!r.ok) throw new Error(); return r.arrayBuffer() }).then((b) => !off && setBytes(new Uint8Array(b))).catch(() => !off && setBad('הקובץ לא נטען. בודקים את החיבור ומנסים שוב')); return () => { off = true } }, [source?.url, byBytes])
  useKeys({ f: toggle, F: toggle, 'כ': toggle })
  const wait = error || bad
  return <div className="lb" ref={root} dir="rtl">
    <div role="banner" className="lb-top"><img src="/kurkoos-logo-h-white.svg" alt="קבוצת קורקוס" /><div className="lb-name"><h1>{item.title}</h1><p>{[item.uploaded && `הועלה ב-${dateText(item.uploaded)}`, item.kind !== 'course' && item.size && sizeText(item.size)].filter(Boolean).join(' · ')}</p></div>
      <div className="lb-acts">{doc && <Btn icon="find" text="חיפוש במסמך" aria-expanded={side === 'find'} onClick={() => setSide(side === 'find' ? '' : 'find')} />}{mine && <Btn icon="pen" text="ההערות שלי" className={mine.at?.t || mine.at?.m?.length ? 'has-dot' : ''} aria-expanded={side === 'mine'} onClick={() => setSide(side === 'mine' ? '' : 'mine')} />}{actions}{canFull && <Btn icon={full ? 'unfull' : 'full'} label={full ? 'יציאה ממסך מלא' : 'מסך מלא (F)'} onClick={toggle} />}{onClose && <Btn icon="close" label="סגירה (Esc)" onClick={onClose} />}</div></div>
    <div className={`lb-body${side ? ' has-side' : ''}`}><div role="main" className="lb-doc">{wait ? <p className="lb-msg" role="alert">{wait}</p> : !source || (byBytes && !bytes) ? <p className="lb-msg" role="status">טוען…</p>
      : item.kind === 'pdf' ? <Pdf bytes={bytes} id={item.id} mine={mine} start={start} hold={hold} onAt={onAt} /> : item.kind === 'xlsx' ? <Sheets bytes={bytes} /> : item.kind === 'docx' ? <Word bytes={bytes} /> : item.kind === 'text' ? <Plain bytes={bytes} />
          : item.kind === 'image' ? <div className="lb-scroll is-one"><img className="lb-img" src={source.url} alt={item.title} /></div> : item.kind === 'video' ? <div className="lb-scroll is-one"><video className="lb-img" src={source.url} controls playsInline /></div> : item.kind === 'audio' ? <div className="lb-scroll is-one"><audio src={source.url} controls /></div>
            : <p className="lb-msg">את הקובץ הזה אי אפשר להציג כאן. מורידים אותו בכפתור למעלה.</p>}</div>
      {side && <aside className="lb-side" aria-label={side === 'find' ? 'חיפוש במסמך' : 'ההערות שלי'}><header><h2>{side === 'find' ? 'חיפוש במסמך' : 'ההערות שלי'}</h2><Btn icon="close" label="סגירת הצד" onClick={() => setSide('')} /></header>{side === 'find' ? <Find doc={doc} onJump={jump} /> : <Mine at={mine.at} save={mine.save} pages={doc?.n || 0} cur={cur} onJump={jump} near={near} />}</aside>}</div>
  </div>
}
