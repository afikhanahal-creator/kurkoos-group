import { useEffect, useState } from 'react'
import { explain, financeSuppliers, insert, patch, remove } from '../lib/backend.js'
import { missingDetails, planSync } from '../lib/suppliers.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { Dialog, Select } from './Ui.jsx'

/* "ייבוא ספקים": every run adds only who is missing here. Same company number or same name = the same supplier; a similar name is asked about */
export function SupplierSync({ onClose }) {
  const { db, work } = useStore(),
    [plan, setPlan] = useState(null),
    [problem, setProblem] = useState(''),
    [off, setOff] = useState(new Set()),
    [answer, setAnswer] = useState({}),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    financeSuppliers().then((list) => setPlan({ ...planSync(list, db.bud_suppliers), total: list.length }), (e) => setProblem(explain(e)))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = plan ? [...plan.fresh.filter((f) => !off.has(f.id)), ...plan.ask.filter((a) => answer[a.from.id] === 'new').map((a) => a.from)] : [],
    joins = plan ? [...plan.link, ...plan.ask.filter((a) => answer[a.from.id] && answer[a.from.id] !== 'new').map((a) => ({ from: a.from, into: a.near.find((n) => n.id === answer[a.from.id]) }))] : [],
    taken = joins.map((j) => j.into.id),
    twice = taken.length !== new Set(taken).size
  const go = async () => {
    setBusy(true)
    const rows = fresh.map((f) => ({ id: newId(), name: f.name, phone: f.phone, email: f.email, vat_id: f.vat_id, notes: '', trade: '', fin_supplier_id: f.id, created_at: stamp() })),
      changes = joins.map((j) => [j.into, missingDetails(j.from, j.into)])
    const ok = await work(
      async () => {
        if (rows.length) await insert('bud_suppliers', rows)
        for (const [s, c] of changes) await patch('bud_suppliers', [s.id], c)
      },
      [rows.length && `נוספו ${rows.length} ספקים`, changes.length && `${changes.length} ספקים קיימים חוברו להנהלת החשבונות`].filter(Boolean).join(', '),
      async () => {
        if (rows.length) await remove('bud_suppliers', rows.map((r) => r.id))
        for (const [s, c] of changes) await patch('bud_suppliers', [s.id], Object.fromEntries(Object.keys(c).map((k) => [k, s[k] ?? null])))
      },
    )
    setBusy(false)
    if (ok) onClose()
  }
  const details = (f) => [f.vat_id && `ח״פ ${f.vat_id}`, f.phone].filter(Boolean).join(', ')
  return (
    <Dialog title="ייבוא ספקים מהנהלת החשבונות" wide onClose={onClose}>
      <div className="dialog__body">
        {problem ? (
          <p className="red" role="alert">
            {problem}
          </p>
        ) : !plan ? (
          <p role="status">סורק את הספקים…</p>
        ) : !plan.total ? (
          <p>לא נמצאו ספקים בהנהלת החשבונות, או שלחשבון שלכם אין גישה אליה.</p>
        ) : (
          <>
            <div className="tallies">
              <span>
                <b className="num">{plan.total}</b> נסרקו
              </span>
              <span>
                <b className="num">{plan.here}</b> כבר כאן
              </span>
              <span>
                <b className="num">{plan.fresh.length}</b> חדשים
              </span>
              <span>
                <b className="num">{plan.ask.length}</b> דומים לקיימים
              </span>
            </div>
            {plan.ask.length > 0 && (
              <section className="stack stack--s">
                <h3>האם זה אותו ספק?</h3>
                <p className="muted small">השם דומה, אבל לא זהה. מי שלא תענו עליו לא ייכנס, ותישאלו שוב בייבוא הבא.</p>
                <ul className="askrows">
                  {plan.ask.map(({ from: f, near }) => (
                    <li key={f.id}>
                      <div className="grow">
                        <b>{f.name}</b>
                        <div className="muted small">{details(f)}</div>
                      </div>
                      <Select label={f.name} placeholder="בחירה" value={answer[f.id] ?? null} onChange={(x) => setAnswer((o) => ({ ...o, [f.id]: x }))} options={[...near.map((n) => ({ id: n.id, name: `זה ${n.name}` })), { id: 'new', name: 'ספק אחר, להוסיף' }]} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {plan.fresh.length > 0 && (
              <section className="stack stack--s">
                <div className="row row--between">
                  <h3>ספקים חדשים</h3>
                  <button className="btn btn--s" onClick={() => setOff(off.size ? new Set() : new Set(plan.fresh.map((f) => f.id)))}>
                    {off.size ? 'סימון הכל' : 'ניקוי הסימון'}
                  </button>
                </div>
                <ul className="pickgrid">
                  {plan.fresh.map((f) => (
                    <li key={f.id}>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={!off.has(f.id)}
                          onChange={() =>
                            setOff((s) => {
                              const n = new Set(s)
                              if (!n.delete(f.id)) n.add(f.id)
                              return n
                            })
                          }
                        />
                        <span className="grow">
                          <b>{f.name}</b>
                          <span className="muted small" style={{ display: 'block' }}>
                            {details(f)}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!plan.fresh.length && !plan.ask.length && <p>כל הספקים של הנהלת החשבונות כבר נמצאים כאן.{plan.link.length > 0 && ` ${plan.link.length} מהם יחוברו, וח״פ, טלפון ומייל שחסרים יושלמו.`}</p>}
            {twice && (
              <p className="red" role="alert">
                בחרתם אותו ספק לשתי חברות. אפשר לחבר רק אחת.
              </p>
            )}
          </>
        )}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          {fresh.length || joins.length ? 'ביטול' : 'סגירה'}
        </button>
        {(fresh.length > 0 || joins.length > 0) && (
          <button className="btn btn--main" disabled={busy || twice} onClick={() => void go()}>
            {busy ? 'מייבא…' : fresh.length ? `ייבוא ${fresh.length} ספקים` : `חיבור ${joins.length} ספקים`}
          </button>
        )}
      </div>
    </Dialog>
  )
}
