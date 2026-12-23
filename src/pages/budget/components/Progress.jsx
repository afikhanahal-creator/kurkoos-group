import { Camera, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { docLink, explain, uploadDoc } from '../lib/backend.js'
import { STAGES, stagePlan } from '../lib/control.js'
import { money, pct, showDate } from '../lib/format.js'
import { changed, newId, stamp, useStore } from '../lib/store.jsx'
import { useQuick } from './Inline.jsx'
import { AmountInput, Dialog, Empty, Field, parseAmount } from './Ui.jsx'
import { DateField } from './DateField.jsx'

export function ProgressTab({ project: p, c }) {
  const { add, del, today } = useStore(),
    quick = useQuick(),
    [form, setForm] = useState(null)
  const standard = () =>
    void add(
      'bud_stages',
      STAGES.map(([name, weight], i) => ({ id: newId(), project_id: p.id, name, sort: i + 1, weight, progress: 0, planned_pct: null, planned_start: null, planned_end: null, actual_start: null, actual_end: null, budget: null, notes: '', photos: [], created_at: stamp() })),
      'שלבי הבנייה נוספו',
    )
  const all = c.stages.reduce((s, g) => s + g.weight, 0)
  const setProgress = (g, n) => {
    if (n === g.progress) return
    void quick('bud_stages', g, { progress: n, ...(n > 0 && !g.actual_start ? { actual_start: today } : {}), ...(n >= 100 ? (g.actual_end ? {} : { actual_end: today }) : g.actual_end ? { actual_end: null } : {}) }, `${g.name}: ${pct(n)}`)
  }
  return (
    <div className="stack">
      {!c.stages.length ? (
        <section className="sheet">
          <Empty title="עוד לא הוגדרו שלבי בנייה">
            <p>ההתקדמות בשטח נמדדת בנפרד מהכסף. מעדכנים אחוז ביצוע לכל שלב, והמערכת משווה אותו לתשלומים וללוח הזמנים.</p>
            <div className="row">
              <button className="btn btn--main" onClick={standard}>
                הוספת 11 השלבים הרגילים
              </button>
              <button className="btn" onClick={() => setForm({})}>
                שלב אחד
              </button>
            </div>
          </Empty>
        </section>
      ) : (
        <>
          <section className="hero">
            <div className="row row--between">
              <div>
                <p className="hero__say">
                  בוצעו <span className="num">{pct(c.physical)}</span>
                </p>
                <p className="muted">{c.physicalPlan === null ? 'הוסיפו תאריכים לשלבים כדי להשוות ללוח הזמנים.' : `לפי לוח הזמנים היום: ${pct(c.physicalPlan)}.`}</p>
              </div>
              <button className="btn" onClick={() => setForm({})}>
                <Plus size={18} aria-hidden />
                שלב חדש
              </button>
            </div>
            <MoneyVsWork c={c} />
          </section>
          <section className="sheet">
            <div className="sheet__head">
              <h2>שלבי הבנייה</h2>
              <span className="muted small">גררו את הפס או הקלידו אחוז. נשמר לבד.</span>
            </div>
            <ul className="stages">
              {c.stages.map((g) => {
                const plan = stagePlan(g, today),
                  late = plan !== null && plan - g.progress > 10
                return (
                  <li key={g.id}>
                    <div className="stages__name">
                      <b>{g.name}</b>
                      <span className="muted small">
                        משקל {all ? pct((g.weight / all) * 100) : '0%'}
                        {g.planned_end && `, ${g.planned_start ? `${showDate(g.planned_start)} עד ` : 'עד '}${showDate(g.planned_end)}`}
                        {g.budget ? `, תקציב ${money(g.budget)}` : ''}
                      </span>
                      {g.notes && <span className="muted small">{g.notes}</span>}
                      <Photos g={g} />
                    </div>
                    <Slide g={g} plan={plan} onSave={(n) => setProgress(g, n)} />
                    <span className={`tag ${g.progress >= 100 ? 'tag--ok' : late ? 'tag--near' : 'tag--idle'}`}>{g.progress >= 100 ? `הושלם${g.actual_end ? ` ${showDate(g.actual_end)}` : ''}` : late ? 'מאחור' : g.progress > 0 ? 'בביצוע' : 'טרם התחיל'}</span>
                    <span className="stages__do">
                      <button className="icon" title="עריכה" aria-label={`עריכת ${g.name}`} onClick={() => setForm(g)}>
                        <Pencil size={18} />
                      </button>
                      <button className="icon" title="מחיקה" aria-label={`מחיקת ${g.name}`} onClick={() => void del('bud_stages', [g.id], 'השלב נמחק')}>
                        <Trash2 size={18} />
                      </button>
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}
      {form && <StageForm project={p} stage={form.id ? form : null} next={Math.max(0, ...c.stages.map((g) => g.sort)) + 1} onClose={() => setForm(null)} />}
    </div>
  )
}

/* construction and money are compared in shekels: what the work is worth, and what was paid for it */
export function MoneyVsWork({ c }) {
  const x = c.evm
  if (x.ev === null) return null
  const bars = [
      ['ערך העבודה שבוצעה', x.ev, 'work'],
      ...(x.pv !== null ? [['לפי התוכנית עד היום', x.pv, 'plan']] : []),
      ['שולם על הבנייה', x.ac, 'money'],
    ],
    full = Math.max(x.bac, x.ac, 1)
  return (
    <div className="stack stack--s">
      <ul className="versus">
        {bars.map(([t, n, k]) => (
          <li key={t}>
            <span>{t}</span>
            <span className="versus__track">
              <i className={`versus__${k}`} style={{ width: `${(Math.max(0, n) / full) * 100}%` }} />
            </span>
            <b className="num">{money(n)}</b>
          </li>
        ))}
      </ul>
      <p className={x.cpi !== null && x.cpi < 0.9 ? 'notice' : 'muted'}>
        {x.cpi === null
          ? 'עוד לא שולם כלום על הבנייה.'
          : x.cpi < 0.9
            ? `שולמו ${money(-x.cv)} יותר מערך העבודה. זו נקודה לבדיקה ולא בהכרח בעיה: ייתכן ששולמו מקדמות או חומרים מראש.`
            : x.cpi > 1.15
              ? `העבודה שבוצעה שווה ${money(x.cv)} יותר ממה ששולם. כדאי לוודא שכל החשבוניות נרשמו.`
              : 'הכסף והעבודה מתקדמים יחד.'}{' '}
        הערך מחושב מתוך תקציב בנייה של {money(x.bac)}{x.side.length > 0 && `, בלי ${x.side.join(', ')}`}.
      </p>
    </div>
  )
}

function Slide({ g, plan, onSave }) {
  const [v, setV] = useState(String(g.progress))
  useEffect(() => setV(String(g.progress)), [g.progress])
  const save = (x = v) => {
    const n = Number(x)
    if (x === '' || !(n >= 0 && n <= 100)) setV(String(g.progress))
    else onSave(Math.round(n))
  }
  return (
    <div className="slide">
      <div className="slide__box" style={{ '--v': `${Number(v) || 0}%` }}>
        <input type="range" min="0" max="100" step="5" value={Number(v) || 0} aria-label={`אחוז ביצוע של ${g.name}`} onChange={(e) => setV(e.target.value)} onPointerUp={(e) => save(e.currentTarget.value)} onKeyUp={(e) => e.key.startsWith('Arrow') && save(e.currentTarget.value)} />
        {plan !== null && <span className="slide__plan" style={{ right: `${plan}%` }} title={`לפי לוח הזמנים: ${pct(plan)}`} />}
      </div>
      <span className="slide__n">
        <input className="input input--s input--num" inputMode="numeric" aria-label={`אחוז ביצוע של ${g.name}, במספר`} value={v} onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value.replace(/[^\d]/g, ''))} onBlur={() => save()} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />%
      </span>
    </div>
  )
}

function Photos({ g }) {
  const { toast } = useStore(),
    quick = useQuick(),
    [links, setLinks] = useState({}),
    [busy, setBusy] = useState(false),
    photos = g.photos ?? [],
    key = photos.join()
  useEffect(() => {
    let on = true
    for (const x of photos) docLink(x).then((u) => on && setLinks((l) => ({ ...l, [x]: u })), () => {})
    return () => {
      on = false
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const up = async (e) => {
    const files = [...e.target.files]
    e.target.value = ''
    setBusy(true)
    try {
      const made = []
      for (const f of files) made.push(await uploadDoc(f))
      await quick('bud_stages', g, { photos: [...photos, ...made] }, 'התמונות נוספו')
    } catch (x) {
      toast(x instanceof Error && x.message === 'too big' ? 'התמונה גדולה מ-4MB.' : `התמונה לא עלתה. ${explain(x)}`, { bad: true })
    }
    setBusy(false)
  }
  return (
    <div className="photos">
      {photos.map((x, i) => (
        <span key={x}>
          <a href={links[x]} target="_blank" rel="noopener noreferrer" aria-label={`תמונה ${i + 1} של ${g.name}`}>
            {links[x] && <img src={links[x]} alt="" loading="lazy" />}
          </a>
          <button aria-label={`הסרת תמונה ${i + 1}`} title="הסרה" onClick={() => void quick('bud_stages', g, { photos: photos.filter((y) => y !== x) }, 'התמונה הוסרה')}>
            ×
          </button>
        </span>
      ))}
      <label className="photos__add">
        <Camera size={16} aria-hidden />
        {busy ? 'מעלה…' : 'תמונה'}
        <input type="file" className="sr" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={(e) => void up(e)} />
      </label>
    </div>
  )
}

function StageForm({ project, stage: g, next, onClose }) {
  const { add, edit } = useStore(),
    [v, setV] = useState({ name: g?.name ?? '', weight: String(g?.weight ?? 10), progress: String(g?.progress ?? 0), planned_pct: g?.planned_pct == null ? '' : String(g.planned_pct), planned_start: g?.planned_start ?? '', planned_end: g?.planned_end ?? '', actual_start: g?.actual_start ?? '', actual_end: g?.actual_end ?? '', budget: g?.budget ? String(g.budget) : '', notes: g?.notes ?? '' }),
    [tried, setTried] = useState(false)
  const f = (k) => ({ className: 'input', value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) }),
    num = (k) => parseAmount(v[k] || '0'),
    pctOk = (k) => num(k) !== null && num(k) >= 0 && num(k) <= 100
  const errors = { name: v.name.trim() ? '' : 'תנו שם לשלב', weight: num('weight') === null || num('weight') < 0 ? 'מספר חיובי' : '', progress: pctOk('progress') ? '' : 'בין 0 ל-100', planned_pct: pctOk('planned_pct') ? '' : 'בין 0 ל-100', budget: num('budget') === null || num('budget') < 0 ? 'הקלידו סכום' : '', planned_end: v.planned_start && v.planned_end && v.planned_end < v.planned_start ? 'הסיום לפני ההתחלה' : '' }
  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    const row = { name: v.name.trim(), weight: num('weight'), progress: num('progress'), planned_pct: v.planned_pct === '' ? null : num('planned_pct'), planned_start: v.planned_start || null, planned_end: v.planned_end || null, actual_start: v.actual_start || null, actual_end: v.actual_end || null, budget: v.budget ? num('budget') : null, notes: v.notes.trim() }
    if (g ? await edit('bud_stages', [g.id], changed(g, row), 'השלב עודכן') : await add('bud_stages', [{ ...row, id: newId(), project_id: project.id, sort: next, photos: [], created_at: stamp() }], 'השלב נוסף')) onClose()
  }
  const err = (k) => (tried ? errors[k] : '')
  return (
    <Dialog title={g ? g.name : 'שלב חדש'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog__body">
          <div className="grid2">
            <Field label="שם השלב" error={err('name')}>
              <input data-focus {...f('name')} />
            </Field>
            <Field label="משקל" error={err('weight')} hint="החלק היחסי של השלב מכלל הבנייה">
              <input inputMode="decimal" {...f('weight')} />
            </Field>
            <Field label="ביצוע בפועל (%)" error={err('progress')}>
              <input inputMode="numeric" {...f('progress')} />
            </Field>
            <Field label="ביצוע מתוכנן להיום (%)" error={err('planned_pct')} hint="ריק = לפי התאריכים">
              <input inputMode="numeric" {...f('planned_pct')} />
            </Field>
            <Field label="התחלה מתוכננת">
              <DateField value={v.planned_start} onChange={(x) => setV({ ...v, planned_start: x })} to={v.planned_end} />
            </Field>
            <Field label="סיום מתוכנן" error={err('planned_end')}>
              <DateField value={v.planned_end} onChange={(x) => setV({ ...v, planned_end: x })} from={v.planned_start} />
            </Field>
            <Field label="התחלה בפועל">
              <DateField value={v.actual_start} onChange={(x) => setV({ ...v, actual_start: x })} to={v.actual_end} />
            </Field>
            <Field label="סיום בפועל">
              <DateField value={v.actual_end} onChange={(x) => setV({ ...v, actual_end: x })} from={v.actual_start} />
            </Field>
            <Field label="תקציב השלב" error={err('budget')}>
              <AmountInput value={v.budget} onChange={(x) => setV({ ...v, budget: x })} />
            </Field>
            <Field label="הערות" wide>
              <textarea rows={2} {...f('notes')} />
            </Field>
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn btn--main">{g ? 'שמירת השינויים' : 'הוספת השלב'}</button>
        </div>
      </form>
    </Dialog>
  )
}
