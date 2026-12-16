import { ArrowDownWideNarrow, Check, MessageCircle, Search, SlidersHorizontal, X } from 'lucide-react'
import { Link } from '../lib/nav.jsx'
import { useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { isLive, projectStats, sum } from '../lib/calc.js'
import { money, monthName, pct, showDate } from '../lib/format.js'
import { breakdown, byMonth, matches, monthEnd, noFilter, order, payments, periods } from '../lib/insight.js'
import { paymentText } from '../lib/notify.js'
import { useStore } from '../lib/store.jsx'
import { ExpenseForm } from './ExpenseForm.jsx'
import { Money, parseAmount, Segments, Select } from './Ui.jsx'

/* checked for colour blindness in this order; a category keeps its colour under every filter. Pure red stays out: it means over budget */
const COLORS = ['#1a7fb0', '#e08a1e', '#6a55c8', '#1fa37a', '#b5562b', '#3f74d6', '#d0568f'],
  REST = '#7d8998'
const SORTS = [
  ['big', 'מהגדול לקטן'],
  ['small', 'מהקטן לגדול'],
  ['new', 'מהחדש לישן'],
  ['old', 'מהישן לחדש'],
]
const css = (vars) => vars

/* a number that rolls to its new value */
function Roll({ n }) {
  const [shown, setShown] = useState(n),
    from = useRef(0)
  useEffect(() => {
    const a = from.current,
      start = performance.now(),
      still = document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const step = (t) => {
      const k = still ? 1 : Math.min(1, Math.max(0, (t - start) / 700)),
        v = a + (n - a) * (1 - (1 - k) ** 4)
      from.current = v
      setShown(v)
      if (k < 1) frame = requestAnimationFrame(step)
    }
    step(start)
    const last = setTimeout(() => {
      cancelAnimationFrame(frame)
      from.current = n
      setShown(n)
    }, 900) // a tab in the background draws no frames
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(last)
    }
  }, [n])
  return (
    <>
      <span aria-hidden className="num">
        {money(shown)}
      </span>
      <span className="sr">{money(n)}</span>
    </>
  )
}

export function Dashboard({ actions }) {
  const { db, today } = useStore()
  const [search] = useSearchParams()
  const [f, setF] = useState({ ...noFilter, project: search.get('project'), supplier: search.get('supplier') }),
    [sort, setSort] = useState('big'),
    [withVat, setWithVat] = useState(false),
    [q, setQ] = useState(''),
    [min, setMin] = useState(''),
    [max, setMax] = useState('')
  const [hover, setHover] = useState(null),
    [allCats, setAllCats] = useState(false),
    [allSups, setAllSups] = useState(false),
    [limit, setLimit] = useState(10),
    [more, setMore] = useState(false),
    [editing, setEditing] = useState(null)
  const set = (x) => {
    setF((o) => ({ ...o, ...x }))
    setLimit(10)
    setHover(null)
  }
  const value = useMemo(() => (p) => (withVat ? p.gross : p.net), [withVat])
  const projects = useMemo(() => db.bud_projects.filter((p) => p.status !== 'archived'), [db.bud_projects])
  const stats = useMemo(() => new Map(projects.map((p) => [p.id, projectStats(db, p, today)])), [db, projects, today])
  const all = useMemo(() => {
    const live = new Set(projects.map((p) => p.id))
    return payments(db.bud_expenses.filter((e) => live.has(e.project_id) && isLive(e)))
  }, [db.bud_expenses, projects])
  const color = useMemo(() => {
    const m = new Map(
      breakdown(
        all,
        (p) => p.category,
        (p) => p.net,
      ).map((c, i) => [c.id, COLORS[i] ?? REST]),
    )
    return (id) => m.get(id) ?? REST
  }, [all])
  const names = useMemo(
    () => ({
      c: new Map(db.bud_categories.map((x) => [x.id, x.name])),
      s: new Map(db.bud_suppliers.map((x) => [x.id, x.name])),
      p: new Map(db.bud_projects.map((x) => [x.id, x.name])),
    }),
    [db.bud_categories, db.bud_suppliers, db.bud_projects],
  )
  const cat = (id) => names.c.get(id) ?? 'בלי קטגוריה',
    sup = (id) => names.s.get(id ?? '') ?? 'בלי ספק'
  const t = q.trim(),
    found = (p) => !t || [cat(p.category), sup(p.supplier), names.p.get(p.project), ...p.parts.map((e) => e.notes)].some((x) => x?.includes(t))
  const pick = (except) => all.filter(matches(f, value, except)).filter(found)
  const rows = pick(),
    total = sum(rows, value),
    beside = pick('project')
  const cats = breakdown(pick('category'), (p) => p.category, value),
    catTotal = cats.reduce((s, c) => s + Math.max(0, c.total), 0) || 1
  const sups = breakdown(pick('supplier'), (p) => p.supplier ?? '', value),
    topSup = Math.max(1, ...sups.map((s) => s.total))
  const months = byMonth(rows, value),
    topMonth = Math.max(1, ...months.map((m) => m.total)),
    busy = months.filter((m) => m.total).length
  const bars = useRef(null),
    span = months.length // a long history opens on its latest months
  useEffect(() => {
    bars.current?.scrollTo({ left: -bars.current.scrollWidth })
  }, [span])
  const list = [...rows].sort(order[sort](value))
  /* the ring: coloured categories each on their own, the small ones together */
  const ring = cats.filter((c) => color(c.id) !== REST && c.total > 0).map((c) => ({ id: c.id, name: cat(c.id), total: c.total, color: color(c.id) }))
  const small = sum(
    cats.filter((c) => color(c.id) === REST && c.total > 0),
    (c) => c.total,
  )
  if (small > 0) ring.push({ id: '', name: 'שאר הקטגוריות', total: small, color: REST })
  const around = 2 * Math.PI * 92
  let at = 0
  const arcs = ring.map((a) => {
    const len = (a.total / catTotal) * around,
      start = at
    at += len
    return { ...a, dash: `${Math.max(1.5, len - (ring.length > 1 ? 3 : 0))} ${around}`, off: -start }
  })
  const focus = hover ?? f.category,
    lit = (id) => focus !== null && (color(focus) === REST ? '' : focus) === id
  const mid = focus === null ? null : focus === '' ? { name: 'שאר הקטגוריות', total: small } : { name: cat(focus), total: cats.find((c) => c.id === focus)?.total ?? 0 }
  const said = f.status === 'paid' ? 'שולם' : f.status === 'pending' ? 'מחכה לתשלום' : 'שולם ומחכה לתשלום'
  const offAmount = () => {
    set({ min: null, max: null })
    setMin('')
    setMax('')
  }
  const chips = [
    f.project && [names.p.get(f.project), () => set({ project: null })],
    f.category && [cat(f.category), () => set({ category: null })],
    f.supplier !== null && [sup(f.supplier), () => set({ supplier: null })],
    (f.from || f.to) && [
      periods(today).find((x) => x.from === f.from && x.to === f.to)?.name ?? [f.from && `מ-${showDate(f.from)}`, f.to && `עד ${showDate(f.to)}`].filter(Boolean).join(' '),
      () => set({ from: '', to: '' }),
    ],
    (f.min !== null || f.max !== null) && [[f.min !== null && `מ-${money(f.min)}`, f.max !== null && `עד ${money(f.max)}`].filter(Boolean).join(' '), offAmount],
  ].filter(Boolean)
  const clear = () => {
    setF({ ...noFilter, status: f.status })
    setQ('')
    setMin('')
    setMax('')
    setLimit(10)
  }
  const amount = (k, v) => {
    ;(k === 'min' ? setMin : setMax)(v)
    const n = v.trim() ? parseAmount(v) : null
    if (n !== null || !v.trim()) set({ [k]: n })
  }
  const to = db.bud_settings[0]?.recipients[0] ?? ''
  return (
    <div className="dash">
      <section className="dash__hero">
        <header className="dash__top">
          <h1>ניתוח הוצאות</h1>
          <div className="row">{actions}</div>
        </header>
        <div className="dash__sum">
          <div>
            <p className="dash__said">
              {said}, {withVat ? 'כולל מע״מ' : 'לפני מע״מ'}
            </p>
            <p className="dash__total">
              <Roll n={total} />
            </p>
            <p className="dash__sub">
              {rows.length === 1 ? 'תשלום אחד' : `${rows.length} תשלומים`}.{' '}
              {withVat ? (
                <>
                  לפני מע״מ <Money n={sum(rows, (p) => p.net)} />
                </>
              ) : (
                <>
                  כולל מע״מ <Money n={sum(rows, (p) => p.gross)} />
                </>
              )}
              , מתוכם מע״מ <Money n={sum(rows, (p) => p.vat)} />
            </p>
            <div className="row dash__modes">
              <Segments
                label="מה להציג"
                value={f.status}
                onChange={(status) => set({ status })}
                options={[
                  ['paid', 'שולם'],
                  ['pending', 'ממתין'],
                  ['all', 'הכול'],
                ]}
              />
              <Segments
                label="מע״מ"
                value={withVat ? 'incl' : 'excl'}
                onChange={(v) => setWithVat(v === 'incl')}
                options={[
                  ['excl', 'לפני מע״מ'],
                  ['incl', 'כולל מע״מ'],
                ]}
              />
            </div>
          </div>
          <div className="dash__cards" role="group" aria-label="סינון לפי פרויקט">
            {projects.map((p, i) => {
              const mine = beside.filter((x) => x.project === p.id),
                s = stats.get(p.id),
                on = f.project === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`pcard pcard--${i % 3}`}
                  aria-pressed={on}
                  onClick={() => set({ project: on ? null : p.id })}
                  onPointerMove={(e) => {
                    const r = e.currentTarget.getBoundingClientRect()
                    e.currentTarget.style.setProperty('--x', String((e.clientX - r.left) / r.width))
                    e.currentTarget.style.setProperty('--y', String((e.clientY - r.top) / r.height))
                  }}
                >
                  <span className="pcard__top">
                    <b>{p.name}</b>
                    {on ? (
                      <span className="pcard__on">
                        <Check size={16} aria-hidden />
                      </span>
                    ) : (
                      <svg aria-hidden width="26" height="30" viewBox="0 0 26 30" fill="currentColor">
                        <path d="M1 12h4v18H1zM8 5h4v25H8zM15 0h4v30h-4zM22 9h3v21h-3z" />
                      </svg>
                    )}
                  </span>
                  <span>
                    <span className="pcard__n num">{money(sum(mine, value))}</span>
                    <span className="pcard__bar">
                      <i style={{ width: `${Math.min(100, s.usedPct)}%` }} />
                    </span>
                    <span className="pcard__note">
                      <span>{mine.length === 1 ? 'תשלום אחד' : `${mine.length} תשלומים`}</span>
                      <span>{s.budget ? `נוצלו ${pct(s.usedPct)} מהתקציב` : 'בלי תקציב'}</span>
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="dash__filter" aria-label="סינון">
        <div className="dash__line">
          <div className="pills" role="group" aria-label="תקופה">
            {periods(today).map((x) => (
              <button key={x.name} type="button" aria-pressed={f.from === x.from && f.to === x.to} onClick={() => set({ from: x.from, to: x.to })}>
                {x.name}
              </button>
            ))}
          </div>
          <label className="dash__search">
            <Search size={18} aria-hidden />
            <span className="sr">חיפוש</span>
            <input
              type="search"
              placeholder="ספק, קטגוריה או הערה"
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setLimit(10)
              }}
            />
          </label>
          <button type="button" className="btn" aria-expanded={more} onClick={() => setMore(!more)}>
            <SlidersHorizontal size={18} aria-hidden />
            תאריכים וסכומים
          </button>
        </div>
        {more && (
          <div className="dash__fields">
            <label className="field">
              <span>מתאריך</span>
              <input type="date" className="input" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} />
            </label>
            <label className="field">
              <span>עד תאריך</span>
              <input type="date" className="input" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
            </label>
            <label className="field">
              <span>מסכום</span>
              <input className="input input--num" inputMode="decimal" placeholder="0" value={min} onChange={(e) => amount('min', e.target.value)} />
            </label>
            <label className="field">
              <span>עד סכום</span>
              <input className="input input--num" inputMode="decimal" placeholder="ללא הגבלה" value={max} onChange={(e) => amount('max', e.target.value)} />
            </label>
          </div>
        )}
        {(chips.length > 0 || t) && (
          <div className="row chips">
            {chips.map(([name, off]) => (
              <button key={name} type="button" onClick={off}>
                {name}
                <X size={15} aria-hidden />
                <span className="sr">, הסרת הסינון</span>
              </button>
            ))}
            <button type="button" className="chips__all" onClick={clear}>
              ניקוי הכול
            </button>
          </div>
        )}
      </section>
      <p className="sr" role="status">
        {rows.length} תשלומים, {money(total)}
      </p>

      {!rows.length ? (
        <section className="panel dash__none">
          <h2>אין כאן תשלומים</h2>
          <p className="muted">
            {chips.length || t
              ? 'שום תשלום לא מתאים לסינון הזה.'
              : f.status === 'pending'
                ? 'אין הוצאות שמחכות לתשלום. הוצאה שתסמנו ״ממתין לתשלום״ תופיע כאן.'
                : 'הוסיפו הוצאה ראשונה, והפילוח יופיע כאן.'}
          </p>
          {(chips.length > 0 || t) && (
            <button className="btn btn--main" onClick={clear}>
              ניקוי הסינון
            </button>
          )}
        </section>
      ) : (
        <>
          <div className="dash__grid">
            <section className="panel">
              <h2>לאן הלך הכסף</h2>
              <div className="donut">
                <div className="donut__ring" onPointerLeave={() => setHover(null)}>
                  <svg viewBox="0 0 240 240" role="img" aria-label={`פילוח לפי קטגוריות: ${ring.map((r) => `${r.name} ${pct((r.total / catTotal) * 100)}`).join(', ')}`}>
                    <circle cx="120" cy="120" r="92" fill="none" stroke="var(--mist-2)" strokeWidth="26" />
                    {arcs.map((a) => (
                      <circle
                        key={a.id || 'rest'}
                        className="arc"
                        cx="120"
                        cy="120"
                        r="92"
                        fill="none"
                        stroke={a.color}
                        strokeDasharray={a.dash}
                        strokeDashoffset={a.off}
                        style={{ strokeWidth: lit(a.id) ? 34 : 26, opacity: focus === null || lit(a.id) ? 1 : 0.28 }}
                        onPointerEnter={() => setHover(a.id)}
                        onClick={() => (a.id ? set({ category: f.category === a.id ? null : a.id }) : setAllCats(true))}
                      />
                    ))}
                  </svg>
                  <div className="donut__mid">
                    <span>{mid?.name ?? said}</span>
                    <b className="num">{money(mid?.total ?? sum(cats, (c) => c.total))}</b>
                    {mid && <small>{pct((mid.total / catTotal) * 100)}</small>}
                  </div>
                </div>
                <div className="lines">
                  {(allCats ? cats : cats.slice(0, 7)).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={f.category === c.id}
                      onPointerEnter={() => setHover(c.id)}
                      onPointerLeave={() => setHover(null)}
                      onClick={() => set({ category: f.category === c.id ? null : c.id })}
                    >
                      <i style={{ background: color(c.id) }} />
                      <span className="grow">{cat(c.id)}</span>
                      <small>{c.total > 0 && c.total / catTotal < 0.01 ? 'פחות מ-1%' : pct((c.total / catTotal) * 100)}</small>
                      <b className="num">{money(c.total)}</b>
                    </button>
                  ))}
                  {cats.length > 7 && (
                    <button type="button" className="lines__more" onClick={() => setAllCats(!allCats)}>
                      {allCats ? 'פחות קטגוריות' : `עוד ${cats.length - 7} קטגוריות`}
                    </button>
                  )}
                </div>
              </div>
            </section>
            <section className="panel">
              <div>
                <h2>קצב התשלומים</h2>
                <p className="muted">
                  {busy > 1 ? (
                    <>
                      בממוצע <Money n={total / busy} /> בחודש שהיו בו תשלומים
                    </>
                  ) : (
                    'לחיצה על חודש מסננת את כל הדף'
                  )}
                </p>
              </div>
              <div className="bars" ref={bars}>
                {months.map((m, i) => {
                  const from = `${m.month}-01`,
                    end = monthEnd(m.month),
                    on = f.from === from && f.to === end
                  return (
                    <button
                      key={m.month}
                      type="button"
                      aria-pressed={on}
                      disabled={!m.total}
                      aria-label={`${monthName(m.month, true)}, ${money(m.total)}`}
                      title={`${monthName(m.month, true)}: ${money(m.total)}`}
                      onClick={() => set(on ? { from: '', to: '' } : { from, to: end })}
                    >
                      <span className="bars__n num">{m.total ? `⁦${Math.abs(m.total) >= 1000 ? `${Math.round(m.total / 1000)}K` : Math.round(m.total)}⁩` : ''}</span>
                      <i className={m.total === topMonth ? 'top' : ''} style={css({ '--h': Math.max(0, m.total / topMonth), '--d': `${Math.min(i, 12) * 45}ms` })} />
                      <span>
                        {monthName(m.month).split(' ')[0]}
                        <small>{i === 0 || m.month.endsWith('-01') ? m.month.slice(0, 4) : '\u00a0'}</small>
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          </div>

          <div className="dash__grid dash__grid--flip">
            <section className="panel">
              <h2>{f.status === 'pending' ? 'למי צריך לשלם' : f.status === 'paid' ? 'למי שילמנו' : 'לפי ספק'}</h2>
              <div className="lines lines--bars">
                {(allSups ? sups : sups.slice(0, 8)).map((s, i) => (
                  <button key={s.id} type="button" aria-pressed={f.supplier === s.id} onClick={() => set({ supplier: f.supplier === s.id ? null : s.id })}>
                    <span className="grow">{sup(s.id)}</span>
                    <b className="num">{money(s.total)}</b>
                    <span className="track">
                      <i style={css({ '--w': `${Math.max(1, (s.total / topSup) * 100)}%`, '--d': `${Math.min(i, 10) * 40}ms` })} />
                    </span>
                  </button>
                ))}
              </div>
              {sups.length > 8 && (
                <button type="button" className="lines__more" onClick={() => setAllSups(!allSups)}>
                  {allSups ? 'פחות ספקים' : `עוד ${sups.length - 8} ספקים`}
                </button>
              )}
            </section>
            <section className="panel">
              <div className="row row--between">
                <h2>כל התשלומים</h2>
                <label className="row sortby">
                  <ArrowDownWideNarrow size={18} aria-hidden />
                  <span className="sr">סדר</span>
                  <Select small className="picker--fit" label="סדר" value={sort} onChange={setSort} options={SORTS} />
                </label>
              </div>
              <ul className="feed">
                {list.slice(0, limit).map((p) => {
                  const e = p.parts[0],
                    label = p.supplier ? sup(p.supplier) : cat(p.category)
                  const body = (
                    <>
                      <span className="feed__mark" style={{ background: color(p.category) }} aria-hidden>
                        {label.trim()[0]}
                      </span>
                      <span className="grow">
                        <b>{label}</b>
                        <small>
                          {cat(p.category)}, {names.p.get(p.project)}
                        </small>
                        <small>
                          {p.paid ? 'שולם ב-' : e.due_date ? 'יורד ב-' : 'ממתין מ-'}
                          {showDate(p.date)}
                          {p.parts.length > 1 && `, מחולק ל-${p.parts.length} יחידות`}
                        </small>
                      </span>
                      <span className="feed__n">
                        <b className="num">{money(value(p))}</b>
                        <small>
                          מע״מ <Money n={p.vat} />
                        </small>
                      </span>
                    </>
                  )
                  return (
                    <li key={p.id}>
                      {p.parts.length > 1 ? (
                        <Link href={`/projects/${p.project}?tab=expenses`}>{body}</Link>
                      ) : (
                        <button type="button" title="עריכה" onClick={() => setEditing(e)}>
                          {body}
                        </button>
                      )}
                      {!p.paid && e.due_date && (
                        <a
                          className="icon wa"
                          href={`https://wa.me/${to}?text=${encodeURIComponent(paymentText(db, p.parts, today))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`שליחת תזכורת בוואטסאפ על ${label}`}
                          title="שליחת תזכורת בוואטסאפ"
                        >
                          <MessageCircle size={20} />
                        </a>
                      )}
                    </li>
                  )
                })}
              </ul>
              {list.length > limit && (
                <button type="button" className="lines__more" onClick={() => setLimit(limit + 20)}>
                  עוד {Math.min(20, list.length - limit)} תשלומים
                </button>
              )}
            </section>
          </div>
        </>
      )}
      {editing && <ExpenseForm key={editing.id} expense={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
