import { ArrowDown, ArrowDownWideNarrow, ArrowUp, Download, Search, SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { sum } from '../lib/calc.js'
import { downloadReport } from '../lib/excel.js'
import { money, pct, showDate } from '../lib/format.js'
import { moneyDate, periods } from '../lib/insight.js'
import { fromParams, heavy, noSpend, PAY, SHOW, SORTS, spendBoard, toParams } from '../lib/spend.js'
import { useStore } from '../lib/store.jsx'
import { ExpenseForm, useOptions } from './ExpenseForm.jsx'
import { StatusButton } from './ExpenseTable.jsx'
import { DateField } from './DateField.jsx'
import { Dialog, Field, Money, parseAmount, Segments, Select } from './Ui.jsx'

const phone = matchMedia('(max-width: 820px)')
const onPhone = (f) => {
  phone.addEventListener('change', f)
  return () => phone.removeEventListener('change', f)
}
export const usePhone = () => useSyncExternalStore(onPhone, () => phone.matches)
const WORDS = { supplier: { one: 'ספק', many: 'ספקים' }, category: { one: 'קטגוריה', many: 'קטגוריות' } }
const GROUPED = { id: 'group', name: 'לפי קבוצות', group: 'לפי שם' }

/* the filters of a page that lists suppliers or categories, and everything that is counted from them */
export function useSpend(by) {
  const { db, today } = useStore(),
    [search, setSearch] = useSearchParams(),
    [q, setQ] = useState(''),
    [withVat, setVat] = useState(false)
  const base = useMemo(() => (by === 'category' ? { ...noSpend, sort: 'group' } : noSpend), [by]),
    f = useMemo(() => fromParams((k) => search.get(k), by, base), [search, by, base])
  const set = (x) => setSearch(toParams({ ...f, ...x }, base), { replace: true })
  const board = useMemo(() => spendBoard(db, by, f, { today, withVat, q }), [db, by, f, today, withVat, q])
  const clear = () => {
    setQ('')
    setSearch(f.sort === base.sort ? {} : { sort: f.sort }, { replace: true }) // the order is not a filter
  }
  return { by, f, set, q, setQ, withVat, setVat, board, clear, today, db }
}

/* ---------- the headline: how much, what was paid of it, and what is left to pay ---------- */
export function SpendHero({ x }) {
  const { by, board, withVat, setVat } = x,
    s = board.sum,
    parts = [
      ['paid', 'שולם', s.paid],
      ['open', 'עוד לא שולם', s.open],
      ['wait', 'ממתין לאישור', s.waiting],
    ].filter(([k, , n]) => n || k !== 'wait'),
    all = parts.reduce((n, [, , v]) => n + Math.max(0, v), 0) || 1
  return (
    <section className="sphero">
      <div className="sphero__n">
        <p>הוצאות, {withVat ? 'כולל מע״מ' : 'לפני מע״מ'}</p>
        <b className="num">{money(s.total)}</b>
        <p>
          {s.count === 1 ? 'הוצאה אחת' : `${s.count} הוצאות`}, {s.people === 1 ? `${WORDS[by].one} ${by === 'supplier' ? 'אחד' : 'אחת'}` : `${s.people} ${WORDS[by].many}`}
        </p>
      </div>
      <div className="sphero__bar">
        <div className="sptrack" aria-hidden>
          {parts.map(([k, , n]) => n > 0 && <i key={k} className={`is-${k}`} style={{ width: `${(n / all) * 100}%` }} />)}
        </div>
        <dl>
          {parts.map(([k, t, n]) => (
            <div key={k}>
              <dt>
                <i className={`is-${k}`} aria-hidden />
                {t}
              </dt>
              <dd className="num">{money(n)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <Segments
        label="מע״מ"
        value={withVat ? 'incl' : 'excl'}
        onChange={(v) => setVat(v === 'incl')}
        options={[
          ['excl', 'לפני מע״מ'],
          ['incl', 'כולל מע״מ'],
        ]}
      />
    </section>
  )
}

/* ---------- filters and order ---------- */
export function SpendFilters({ x, placeholder }) {
  const { by, f, set, q, setQ, board, clear, today, db } = x,
    small = usePhone(),
    options = useOptions(),
    [more, setMore] = useState(false),
    [range, setRange] = useState(false),
    [typed, setTyped] = useState({})
  const other = by === 'supplier' ? 'category' : 'supplier',
    times = periods(today),
    time = times.find((p) => p.from === f.from && p.to === f.to),
    names = (list, id) => list.find((o) => o.id === id)?.name,
    people = [{ id: '', name: 'כל הספקים' }, { id: '-', name: 'בלי ספק' }, ...options.suppliers],
    cats = [{ id: '', name: 'כל הקטגוריות' }, ...options.categories],
    groups = [...new Set(options.categories.map((c) => c.group))]
  const amount = (k, v) => {
    setTyped((o) => ({ ...o, [k]: v }))
    const n = v.trim() ? parseAmount(v) : null
    if (n !== null || !v.trim()) set({ [k]: n })
  }
  const shown = (k) => (f[k] === null && parseAmount(typed[k] ?? '') !== null ? '' : (typed[k] ?? (f[k] === null ? '' : String(f[k]))))
  const chips = [
    f.project && [names(db.bud_projects, f.project), { project: '' }],
    f.supplier && [names(people, f.supplier), { supplier: '' }],
    f.category && [names(cats, f.category), { category: '' }],
    f.group && [f.group, { group: '' }],
    f.status !== 'all' && [PAY.find(([id]) => id === f.status)[1], { status: 'all' }],
    f.show !== 'all' && [SHOW[by].find(([id]) => id === f.show)[1], { show: 'all' }],
    (f.from || f.to) && [time?.name ?? [f.from && `מ-${showDate(f.from)}`, f.to && `עד ${showDate(f.to)}`].filter(Boolean).join(' '), { from: '', to: '' }],
    (f.min !== null || f.max !== null) && [[f.min !== null && `מ-${money(f.min)}`, f.max !== null && `עד ${money(f.max)}`].filter(Boolean).join(' '), { min: null, max: null }],
  ].filter(Boolean)
  const drop = (c) => {
    if ('min' in c) setTyped({})
    if ('from' in c) setRange(false)
    set(c)
  }
  const wipe = () => {
    setTyped({})
    setRange(false)
    clear()
  }
  const fit = small ? '' : 'picker--fit'
  const main = {
    project: <Select className={fit} label="פרויקט" value={f.project} onChange={(project) => set({ project })} options={[{ id: '', name: 'כל הפרויקטים' }, ...db.bud_projects.map((p) => ({ id: p.id, name: p.name }))]} />,
    other: other === 'category' ? <Select className={fit} label="קטגוריה" value={f.category} onChange={(category) => set({ category })} options={cats} /> : <Select className={fit} label="ספק" value={f.supplier} onChange={(supplier) => set({ supplier })} options={people} />,
    time: (
      <Select
        className={fit}
        label="תקופה"
        value={range || !time ? 'range' : time.name}
        onChange={(v) => {
          setRange(v === 'range')
          if (v === 'range') setMore(true)
          const p = times.find((t) => t.name === v)
          if (p) set({ from: p.from, to: p.to })
        }}
        options={[...times.map((p) => [p.name, p.name]), ['range', 'בחירת תאריכים']]}
      />
    ),
    status: <Select className={fit} label="מצב תשלום" value={f.status} onChange={(status) => set({ status })} options={PAY} />,
    show: <Select className={fit} label={by === 'supplier' ? 'אילו ספקים' : 'אילו קטגוריות'} value={f.show} onChange={(show) => set({ show })} options={SHOW[by].map(([id, name]) => ({ id, name, note: String(board.counts[id]) }))} />,
  }
  const group = <Select label="קבוצת קטגוריות" value={f.group} onChange={(g) => set({ group: g })} options={[['', 'כל הקבוצות'], ...groups.map((g) => [g, g])]} />
  const rest = (
    <>
      <Field label="קבוצת קטגוריות">{group}</Field>
      <Field label="מתאריך">
        <DateField value={f.from} max={f.to || undefined} to={f.to} onChange={(from) => set({ from })} />
      </Field>
      <Field label="עד תאריך">
        <DateField value={f.to} min={f.from || undefined} from={f.from} onChange={(to) => set({ to })} />
      </Field>
      <label className="field">
        <span>הוצאות, מסכום</span>
        <input className="input input--num" inputMode="decimal" placeholder="0" value={shown('min')} onChange={(e) => amount('min', e.target.value)} />
      </label>
      <label className="field">
        <span>עד סכום</span>
        <input className="input input--num" inputMode="decimal" placeholder="ללא הגבלה" value={shown('max')} onChange={(e) => amount('max', e.target.value)} />
      </label>
    </>
  )
  const n = board.rows.filter((r) => r.id).length,
    on = { project: f.project, other: f[other], time: f.from || f.to, status: f.status !== 'all', show: f.show !== 'all' },
    inside = [f.group, f.from || f.to, f.min !== null || f.max !== null].filter(Boolean).length
  return (
    <section className="spfilter" aria-label="סינון ומיון">
      <div className="spfilter__line">
        <label className="dash__search">
          <Search size={18} aria-hidden />
          <span className="sr">חיפוש</span>
          <input type="search" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button type="button" className="btn" aria-expanded={more} onClick={() => setMore(!more)}>
          <SlidersHorizontal size={18} aria-hidden />
          {small ? 'סינון' : 'תאריכים וסכומים'}
          {(small ? chips.length : inside) > 0 && <span className="badge">{small ? chips.length : inside}</span>}
        </button>
        <SortPick x={x} />
      </div>
      {!small && (
        <div className="spfilter__line">
          {Object.entries(main).map(([k, el]) => (
            <span key={k} className={on[k] ? 'is-on' : undefined}>
              {el}
            </span>
          ))}
        </div>
      )}
      {!small && more && <div className="dash__fields">{rest}</div>}
      {(chips.length > 0 || q.trim()) && (
        <div className="row chips">
          {chips.map(([name, off]) => (
            <button key={name} type="button" onClick={() => drop(off)}>
              {name}
              <X size={15} aria-hidden />
              <span className="sr">, הסרת הסינון</span>
            </button>
          ))}
          <button type="button" className="chips__all" onClick={wipe}>
            ניקוי הכול
          </button>
        </div>
      )}
      <p className="sr" role="status">
        {n} {WORDS[by].many}, {money(board.sum.total)}
      </p>
      {small && more && (
        <Dialog title="סינון" onClose={() => setMore(false)}>
          <div className="dialog__body">
            <div className="grid2">
              <Field label="פרויקט">{main.project}</Field>
              <Field label={other === 'category' ? 'קטגוריה' : 'ספק'}>{main.other}</Field>
              <Field label="תקופה">{main.time}</Field>
              <Field label="מצב תשלום">{main.status}</Field>
              <Field label="מה להציג">{main.show}</Field>
              {rest}
            </div>
          </div>
          <div className="dialog__foot">
            <button className="btn" onClick={wipe}>
              ניקוי
            </button>
            <button className="btn btn--main" onClick={() => setMore(false)}>
              {n === 1 ? `הצגת ${WORDS[by].one} ${by === 'supplier' ? 'אחד' : 'אחת'}` : `הצגת ${n} ${WORDS[by].many}`}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}

export const SortPick = ({ x }) => (
  <span className="sortby">
    <ArrowDownWideNarrow size={18} aria-hidden />
    <Select className="picker--fit" label="מיון" value={x.f.sort} onChange={(sort) => x.set({ sort })} options={x.by === 'category' ? [GROUPED, ...SORTS] : SORTS} />
  </span>
)

/* a column head that sorts: the first press is what people look for (high first, א first), the second turns it over */
export function SortHead({ x, k, children, className }) {
  const s = x.f.sort,
    on = s === k || s === `-${k}`
  return (
    <th className={className} aria-sort={on ? (s === k ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => x.set({ sort: on ? (s === k ? `-${k}` : k) : k === 'name' ? k : `-${k}` })}>
        {children}
        {on && (s === k ? <ArrowUp size={15} aria-hidden /> : <ArrowDown size={15} aria-hidden />)}
      </button>
    </th>
  )
}

/* ---------- the dashboard: by supplier and by category, side by side. A press on one narrows the other ---------- */
export function SpendCharts({ x }) {
  const { by, f, set, board } = x,
    small = usePhone(),
    [tab, setTab] = useState(by),
    other = by === 'supplier' ? 'category' : 'supplier'
  if (!board.mine.length) return null
  const top = Math.max(1, ...[...board.mine, ...board.others].filter((r) => r.id).map((r) => r.total)) // one scale, so the same length is the same money in both
  const chart = (dim) => <Ranks key={dim} top={top} dim={dim} rows={dim === by ? board.mine : board.others} picked={f[dim]} from={f[dim === 'supplier' ? 'category' : 'supplier'] && name(x, dim === 'supplier' ? 'category' : 'supplier')} onPick={(id) => set({ [dim]: f[dim] === id ? '' : id })} />
  return small ? (
    <div className="spcharts">
      <Segments
        label="הדשבורד לפי"
        value={tab}
        onChange={setTab}
        options={[
          ['supplier', 'לפי ספקים'],
          ['category', 'לפי קטגוריות'],
        ]}
      />
      {chart(tab)}
    </div>
  ) : (
    <div className="spcharts">
      {chart(by)}
      {chart(other)}
    </div>
  )
}
const name = (x, dim) => (x.f[dim] === '-' ? 'בלי ספק' : (dim === 'supplier' ? x.db.bud_suppliers : x.db.bud_categories).find((r) => r.id === x.f[dim])?.name)

const FIRST = 8
function Ranks({ dim, top, rows: every, picked, from, onPick }) {
  const [all, setAll] = useState(false),
    rows = every.filter((r) => r.id),
    none = every.find((r) => !r.id), // not a supplier: said beside the list, not ranked in it
    total = sum(every, (r) => Math.max(0, r.total)) || 1,
    few = heavy(every)
  const list = all ? rows : rows.slice(0, FIRST)
  return (
    <section className="panel ranks">
      <header>
        <h2>{dim === 'supplier' ? 'הוצאות לפי ספקים' : 'הוצאות לפי קטגוריות'}</h2>
        <p className="muted">
          {from
            ? `רק ${from}`
            : few
              ? `${few.n === 1 ? (dim === 'supplier' ? 'ספק אחד הוא' : 'קטגוריה אחת היא') : `${few.n} ${dim === 'supplier' ? 'הספקים הגדולים' : 'הקטגוריות הגדולות'} ${dim === 'supplier' ? 'הם' : 'הן'}`} ${pct(few.pct)} מההוצאות`
              : 'לחיצה על שורה מסננת את כל הדף'}
        </p>
      </header>
      <ul>
        {list.map((r) => {
          const id = r.id || '-',
            part = (r.total / total) * 100,
            due = Math.max(0, r.total - Math.max(0, r.paid))
          return (
            <li key={id}>
              <button type="button" aria-pressed={picked === id} onClick={() => onPick(id)} title={`${r.name}: ${money(r.total)}, שולם ${money(r.paid)}${due > 0.5 ? `, עוד לא שולם ${money(due)}` : ''}`}>
                <span className="ranks__name">{r.name}</span>
                <small className="num">{part > 0 && part < 1 ? 'פחות מ-1%' : pct(part)}</small>
                <b className="num">{money(r.total)}</b>
                <span className="ranks__track" aria-hidden>
                  <span style={{ width: `${Math.max(0.8, (Math.max(0, r.total) / top) * 100)}%` }}>
                    {r.paid > 0 && <i className="is-paid" style={{ flexGrow: r.paid }} />}
                    {due > 0.5 && <i className="is-open" style={{ flexGrow: due }} />}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {none && (
        <button type="button" className="ranks__none" aria-pressed={picked === '-'} onClick={() => onPick('-')}>
          <span>
            {none.name}, {none.count === 1 ? 'הוצאה אחת' : `${none.count} הוצאות`}
          </span>
          <small className="num">{pct((none.total / total) * 100)}</small>
          <b className="num">{money(none.total)}</b>
        </button>
      )}
      <footer>
        {rows.length > FIRST && (
          <button type="button" className="lines__more" onClick={() => setAll(!all)}>
            {all ? 'הצגה מקוצרת' : rows.length - FIRST === 1 ? `עוד ${WORDS[dim].one} ${dim === 'supplier' ? 'אחד' : 'אחת'}` : `עוד ${rows.length - FIRST} ${WORDS[dim].many}`}
          </button>
        )}
        <span className="ranks__key">
          <i className="is-paid" /> שולם <i className="is-open" /> עוד לא שולם
        </span>
      </footer>
    </section>
  )
}

/* the expenses behind the number: shown once something is chosen, and a press opens one for editing */
export function SpendItems({ x }) {
  const { board, withVat, db } = x,
    [limit, setLimit] = useState(6),
    [editing, setEditing] = useState(null)
  const names = useMemo(() => Object.fromEntries(['bud_projects', 'bud_categories', 'bud_suppliers'].map((t) => [t, new Map(db[t].map((r) => [r.id, r.name]))])), [db])
  if (!board.active || !board.items.length) return null
  const left = board.items.length - limit
  return (
    <section className="sheet spitems">
      <div className="sheet__head">
        <h2>
          ההוצאות עצמן <span className="badge">{board.items.length}</span>
        </h2>
      </div>
      <ul className="list">
        {board.items.slice(0, limit).map((e) => (
          <li key={e.id}>
            <div className="grow">
              <button type="button" className="linkish" title="עריכה" onClick={() => setEditing(e)}>
                {names.bud_suppliers.get(e.supplier_id) ?? names.bud_categories.get(e.category_id) ?? 'הוצאה'}
              </button>
              <div className="small muted">{[e.supplier_id && names.bud_categories.get(e.category_id), names.bud_projects.get(e.project_id), showDate(moneyDate(e)), e.invoice_no && `חשבונית ${e.invoice_no}`, e.notes].filter(Boolean).join(', ')}</div>
            </div>
            <b>
              <Money n={withVat ? e.gross : e.net} />
            </b>
            <StatusButton e={e} />
          </li>
        ))}
      </ul>
      {left > 0 && (
        <button type="button" className="lines__more" onClick={() => setLimit(limit + 20)}>
          {left === 1 ? 'עוד הוצאה אחת' : `עוד ${Math.min(20, left)} הוצאות`}
        </button>
      )}
      {editing && <ExpenseForm key={editing.id} expense={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}

/* spent of the budget: the bar, the percent, and how much over */
export function Used({ r }) {
  if (!r.pct) return null
  return (
    <span className={`used${r.over > 0.5 ? ' used--over' : r.pct >= 85 && r.pct < 99.95 ? ' used--near' : ''}`}>
      <span className="used__t" aria-hidden>
        <i style={{ width: `${Math.min(100, r.pct)}%` }} />
      </span>
      <span className="num">{pct(r.pct)}</span>
      {r.total - r.used > 0.5 && r.over <= 0.5 && (
        <small className="muted">
          <Money n={r.used} /> בפרויקטים עם תקציב
        </small>
      )}
      {r.over > 0.5 && (
        <small>
          {r.pct < 100 ? 'חריגה בחלק מהפרויקטים' : 'חריגה'} <Money n={r.over} />
        </small>
      )}
    </span>
  )
}

/* what is on the screen, to Excel: the table in its order, and the other breakdown on a second sheet */
export function SpendExcel({ x, title }) {
  const { toast } = useStore(),
    { by, board, withVat } = x
  const go = async () => {
    const supplier = by === 'supplier',
      col = (h, f, w = f ? 16 : 30) => ({ h, f, w }),
      m = withVat ? 'כולל מע״מ' : 'לפני מע״מ',
      day = (d) => (d ? d : null)
    const head = (dim) => (dim === 'supplier' ? [col('ספק')] : [col('קטגוריה'), col('קבוצה', undefined, 24)]),
      first = (dim, r) => (dim === 'supplier' ? [r.name] : [r.name, r.group])
    const own = {
      title: WORDS[by].many,
      cols: [...head(by), ...(supplier ? [col('טלפון', undefined, 20), col('מייל', undefined, 28), col('ח״פ', undefined, 14)] : []), col('כמות הוצאות', 'count', 12), col('לפני מע״מ', 'money'), col('מע״מ', 'money'), col('סה״כ', 'money'), col(`עוד לא שולם, ${m}`, 'money', 20), col(`תקציב, ${m}`, 'money', 20), col('ניצול התקציב', 'pct', 14), col('תשלום אחרון', 'date', 14)],
      rows: board.rows.map((r) => [...first(by, r), ...(supplier ? [r.item?.phone ?? '', r.item?.email ?? '', r.item?.vat_id ?? ''] : []), r.count, r.net, r.vat, r.gross, r.open, r.planned || null, r.pct ? r.pct / 100 : null, day(r.last)]),
      total: supplier ? [4, 5, 6, 7, 8, 9] : [2, 3, 4, 5, 6, 7],
    }
    const dim = supplier ? 'category' : 'supplier',
      k = head(dim).length
    const beside = { title: WORDS[dim].many, cols: [...head(dim), col('כמות הוצאות', 'count', 12), col('לפני מע״מ', 'money'), col('מע״מ', 'money'), col('סה״כ', 'money')], rows: board.others.map((r) => [...first(dim, r), r.count, r.net, r.vat, r.gross]), total: [k, k + 1, k + 2, k + 3] }
    await downloadReport(title, { tables: [own, beside].filter((t) => t.rows.length) }).catch(() => toast('הקובץ לא נוצר. נסו שוב.', { bad: true }))
  }
  return (
    <button type="button" className="btn btn--s" disabled={!board.rows.length} onClick={() => void go()}>
      <Download size={16} aria-hidden />
      הורדה לאקסל
    </button>
  )
}
