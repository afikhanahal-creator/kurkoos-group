import { Check, ChevronLeft, CircleDashed, Scale, Shuffle, TrendingUp, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { insert, patch, remove } from '../lib/backend.js'
import { round2, sum } from '../lib/calc.js'
import { money } from '../lib/format.js'
import { backwards, canGive, coverSteps, gapOf, gapRows, GROW, shortOf, sourcesOf, SPARE, suggest, together } from '../lib/gap.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { FixCategory, lockRow } from './Actions.jsx'
import { AmountInput, Dialog, parseAmount, Select } from './Ui.jsx'

/* one colour, one icon and one word for every state, the same on all the budget screens */
export const STATE = {
  unplanned: ['care', 'עוד לא הוגדר', TriangleAlert],
  over: ['bad', 'חריגה', TriangleAlert],
  near: ['near', 'קרוב לתקרה', TrendingUp],
  full: ['good', 'נוצל במלואו', Check],
  ok: ['good', 'בתקציב', Check],
  idle: ['idle', 'טרם התחיל', CircleDashed],
}
export function StateTag({ s, children }) {
  const [tone, text, Icon] = STATE[s]
  return (
    <span className={`state state--${tone}`}>
      <Icon size={15} aria-hidden />
      {children ?? text}
    </span>
  )
}

/* who was paid: up to two names, then how many more */
export function payees(db, r) {
  const names = [...new Set(r.expenses.map((e) => db.bud_suppliers.find((s) => s.id === e.supplier_id)?.name).filter(Boolean))]
  return names.slice(0, 2).join(', ') + (names.length > 2 ? ` ועוד ${names.length - 2}` : '')
}
const bills = (n) => (n === 1 ? 'הוצאה אחת' : `${n} הוצאות`)

/* opens the two ways to settle a gap: give it a budget, or move it to where it belongs */
export function useGap(project, c) {
  const [cover, setCover] = useState(null),
    [move, setMove] = useState(null)
  return {
    cover: (rows) => setCover(rows),
    move: (row) => setMove(row),
    dialogs: (
      <>
        {cover && (
          <CoverGap
            project={project}
            c={c}
            rows={cover}
            onClose={() => setCover(null)}
            onMove={(r) => {
              setCover(null)
              setMove(r)
            }}
          />
        )}
        {move && <FixCategory project={project} row={move} start="move" onClose={() => setMove(null)} />}
      </>
    ),
  }
}

/* what is outside the budget, first, with the way to settle it */
export function GapPanel({ c, gap, list }) {
  const { db } = useStore(),
    [all, setAll] = useState(false),
    rows = gapRows(c),
    total = sum(rows, gapOf),
    none = rows.filter((r) => !r.planned),
    settled = none.length === rows.length && rows.every((r) => !r.pending), // everything here already left the bank, only its budget line is missing
    covered = c.unallocated >= total
  if (!c.allocated) return null
  if (!rows.length)
    return (
      <section className="gap gap--good" aria-live="polite">
        <span className="gap__icon">
          <Check size={24} aria-hidden />
        </span>
        <div>
          <h2>הכול מדויק</h2>
          <p>כל מה ששולם וכל מה שהתחייבתם עליו נמצא בתקציב.</p>
        </div>
      </section>
    )
  return (
    <section className={`gap${none.length ? '' : ' gap--bad'}`}>
      <span className="gap__icon">
        <Scale size={24} aria-hidden />
      </span>
      <div className="gap__say">
        <h2>
          <b className="num">{money(total)}</b> {settled ? 'שולמו ועוד לא הוגדרו בתקציב' : 'מחוץ לתקציב'}
        </h2>
        <p>
          {none.length ? `${none.length === 1 ? 'קטגוריה אחת' : `${none.length} קטגוריות`} עם הוצאות ובלי תקציב` : ''}
          {none.length && rows.length > none.length ? ', ועוד ' : ''}
          {rows.length > none.length ? `${rows.length - none.length === 1 ? 'קטגוריה אחת' : `${rows.length - none.length} קטגוריות`} בחריגה` : ''}.{' '}
          {c.unallocated > 0.5 && !covered ? `נשארו ${money(c.unallocated)} שעוד לא חולקו.` : ''}
        </p>
        {covered && (
          <p className="gap__how">
            <Check size={18} aria-hidden />
            <span>
              יש לזה כיסוי: תקציב הפרויקט נשאר <b className="num">{money(c.budget)}</b>. הסכום ייצא מתוך <b className="num">{money(c.unallocated)}</b> שעוד לא חולקו, ויישארו <b className="num">{money(round2(c.unallocated - total))}</b>.
            </span>
          </p>
        )}
      </div>
      <button className="btn btn--main gap__all" onClick={() => gap.cover(rows)}>
        {covered ? 'אישור והכנסה לתקציב' : 'סגירת הפער'}
      </button>
      {list && (
        <ul className="gap__rows">
          {(all ? rows : rows.slice(0, 5)).map((r) => (
            <li key={r.id}>
              <span className="gap__name">
                <b>{r.name}</b>
                <small>{[bills(r.expenses.length), payees(db, r)].filter(Boolean).join(' · ')}</small>
              </span>
              <StateTag s={r.planned ? 'over' : 'unplanned'} />
              <b className="num gap__n">{money(gapOf(r))}</b>
              <span className="gap__do">
                <button className="btn btn--s" onClick={() => gap.cover([r])}>
                  הוספה לתקציב<span className="sr"> של {r.name}</span>
                </button>
                <button className="btn btn--s btn--quiet" onClick={() => gap.move(r)}>
                  <Shuffle size={16} aria-hidden />
                  שיוך אחר<span className="sr"> של {r.name}</span>
                </button>
              </span>
            </li>
          ))}
          {rows.length > 5 && (
            <li className="gap__more">
              <button className="btn btn--s" onClick={() => setAll(!all)}>
                {all ? 'הצגת פחות' : `עוד ${rows.length - 5}`}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  )
}

/* every gap gets a budget, and the money has a source: nothing is added out of thin air */
function CoverGap({ project, c, rows, onClose, onMove }) {
  const { work, add } = useStore(),
    [picks, setPicks] = useState(() => suggest(rows, c, project).map((p) => ({ ...p, text: p.amount.toLocaleString('en-US', { maximumFractionDigits: 2 }), on: true }))),
    [open, setOpen] = useState(rows.length === 1 ? rows[0].id : null),
    [lock, setLock] = useState(false),
    [busy, setBusy] = useState(false)
  const { spare, givers } = sourcesOf(c, project),
    names = new Map(c.rows.map((r) => [r.id, r.name])),
    set = (id, change) => setPicks((l) => l.map((p) => (p.id === id ? { ...p, ...change } : p)))
  const on = picks.filter((p) => p.on).map((p) => ({ ...p, amount: parseAmount(p.text) })),
    bad = on.filter((p) => !(p.amount > 0)),
    good = on.filter((p) => p.amount > 0),
    short = shortOf(good, c, project),
    total = sum(good, (p) => p.amount),
    from = (id) => sum(good.filter((p) => p.from === id), (p) => p.amount)
  const options = [
    ...(spare > 0.5 ? [{ id: SPARE, name: 'מהסכום שעוד לא חולק', note: money(spare) }] : []),
    { id: GROW, name: 'הגדלת תקציב הפרויקט' },
    ...givers.filter((r) => !rows.some((x) => x.id === r.id)).map((r) => ({ id: r.id, name: r.name, group: 'על חשבון קטגוריה אחרת', note: `נשארו ${money(canGive(r))}` })),
  ]
  const go = async () => {
    if (busy || bad.length || short.size || !good.length) return
    setBusy(true)
    if (lock && !(await add('bud_baselines', [lockRow(project, c, '')]))) return setBusy(false)
    const { fresh, amounts, budget } = coverSteps(good, c, project, (category_id, amount, title, notes) => ({
      id: newId(), project_id: project.id, category_id, unit_id: null, supplier_id: null, amount, planned_date: null, notes, title, created_at: stamp(),
    }))
    const steps = [
      ...(fresh.length ? [[() => insert('bud_lines', fresh), () => remove('bud_lines', fresh.map((l) => l.id))]] : []),
      ...amounts.map((a) => [() => patch('bud_lines', [a.id], { amount: a.now, unit_price: null }), () => patch('bud_lines', [a.id], { amount: a.was, unit_price: a.price })]),
      ...(budget ? [[() => patch('bud_projects', [project.id], { budget: budget.now }), () => patch('bud_projects', [project.id], { budget: budget.was })]] : []),
    ]
    const ok = await work(() => together(steps), `${money(total)} נכנסו לתקציב`, () => together(backwards(steps)), { art: 'divide', big: true })
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title={rows.length === 1 ? `הוספת ${rows[0].name} לתקציב` : 'אישור והכנסה לתקציב'} onClose={onClose}>
      <div className="dialog__body">
        <p className="muted">כל סכום נכנס לתקציב של הקטגוריה שלו. ההוצאות עצמן לא משתנות. אפשר לשנות מאיפה כל סכום מגיע.</p>
        <ul className="cover">
          {rows.map((r) => {
            const p = picks.find((x) => x.id === r.id),
              n = parseAmount(p.text),
              need = gapOf(r),
              wrong = p.on && (!(n > 0) || short.has(p.from)),
              wide = p.on && (open === r.id || wrong)
            return (
              <li key={r.id} className={p.on ? '' : 'is-off'}>
                <div className="cover__top">
                  {rows.length > 1 ? (
                    <label className="check grow">
                      <input type="checkbox" checked={p.on} onChange={(e) => set(r.id, { on: e.target.checked })} />
                      <b>{r.name}</b>
                    </label>
                  ) : (
                    <b className="grow">{bills(r.expenses.length)}</b>
                  )}
                  {rows.length > 1 && !wide && <b className="num">{money(n)}</b>}
                  <span className={rows.length > 1 && !wide ? 'cover__from' : 'small'}>{rows.length > 1 && !wide ? (p.on ? options.find((o) => o.id === p.from)?.name : 'לא עכשיו') : r.planned ? `נרשמו ${money(r.used)} מתוך ${money(r.planned)}` : `נרשמו ${money(r.used)}`}</span>
                  {rows.length > 1 && p.on && !wrong && (
                    <button type="button" className="btn btn--s" aria-expanded={wide} onClick={() => setOpen(wide ? null : r.id)}>
                      {wide ? 'סגירה' : 'שינוי'}
                      <span className="sr"> של {r.name}</span>
                    </button>
                  )}
                </div>
                {wide && (
                  <div className="cover__in">
                    <label className="field">
                      <span>כמה להוסיף</span>
                      <AmountInput value={p.text} onChange={(text) => set(r.id, { text })} />
                    </label>
                    <div className="field">
                      <span>מאיפה</span>
                      <Select label={`מאיפה הכסף של ${r.name}`} value={p.from} onChange={(x) => set(r.id, { from: x })} options={options} />
                    </div>
                    {!(n > 0) ? (
                      <small className="err" role="alert">
                        הקלידו סכום
                      </small>
                    ) : short.has(p.from) ? (
                      <small className="err" role="alert">
                        חסרים שם {money(short.get(p.from))}. בחרו מקור אחר או סכום קטן יותר.
                      </small>
                    ) : n < need - 0.005 ? (
                      <small>עדיין יישארו {money(round2(need - n))} מחוץ לתקציב.</small>
                    ) : null}
                    <button type="button" className="linkish cover__move" onClick={() => onMove(r)}>
                      נרשם בקטגוריה הלא נכונה? שיוך לקטגוריה אחרת
                      <ChevronLeft size={16} aria-hidden />
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {good.length > 0 && !short.size && (
          <dl className="cover__sum" aria-live="polite">
            {project.budget > 0 && (
              <div>
                <dt>תקציב הפרויקט</dt>
                <dd className="num">{from(GROW) ? `${money(project.budget)} ← ${money(project.budget + from(GROW))}` : `${money(project.budget)}, בלי שינוי`}</dd>
              </div>
            )}
            {from(SPARE) > 0 && (
              <div>
                <dt>יישארו לחלק</dt>
                <dd className="num">{money(spare - from(SPARE))}</dd>
              </div>
            )}
            {[...new Set(good.map((p) => p.from))]
              .filter((id) => id !== GROW && id !== SPARE)
              .map((id) => (
                <div key={id}>
                  <dt>יישארו ב{names.get(id)}</dt>
                  <dd className="num">{money(c.rows.find((r) => r.id === id).left - from(id))}</dd>
                </div>
              ))}
          </dl>
        )}
        {!c.base && c.budget > 0 && (
          <label className="check">
            <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
            <span>
              לנעול קודם את התקציב המקורי
              <small className="muted" style={{ display: 'block' }}>
                כך תמיד תראו מה תכננתם בהתחלה ומה נוסף אחר כך. נעילה נשארת קבועה.
              </small>
            </span>
          </label>
        )}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
        <button className="btn btn--main" disabled={busy || !good.length || !!bad.length || !!short.size} onClick={() => void go()}>
          {busy ? 'שומר…' : `אישור והכנסת ${money(total)} לתקציב`}
        </button>
      </div>
    </Dialog>
  )
}
