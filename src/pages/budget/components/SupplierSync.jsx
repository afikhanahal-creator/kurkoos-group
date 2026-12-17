import { useEffect, useMemo, useState } from 'react'
import { explain, financeContacts, insert, patch, remove } from '../lib/backend.js'
import { downloadSupplierTemplate, fileRows } from '../lib/excel.js'
import { remember, remembered } from '../lib/remember.js'
import { applySync, planSync, readSuppliers } from '../lib/suppliers.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { useBooks } from './Books.jsx'
import { Dialog, FilePick, Segments, Select } from './Ui.jsx'

/* "ייבוא ספקים", from the finance system or from a file of the accounting program: every run adds only who is missing here.
   Same company number or same name = the same supplier; a similar name is asked about */
export function SupplierSync({ onClose }) {
  const { db, work, toast } = useStore(),
    [source, setSource] = useState('finance'),
    [file, setFile] = useState(null),
    [lists, setLists] = useState({}),
    [problems, setProblems] = useState({}),
    [off, setOff] = useState(remembered),
    [answer, setAnswer] = useState({}),
    [busy, setBusy] = useState(false),
    books = useBooks()
  const isFile = source === 'file',
    list = lists[source],
    problem = problems[source]
  const plan = useMemo(() => list && { ...planSync(list, db.bud_suppliers, { skip: remembered(), file: isFile }), total: list.length }, [list, db.bud_suppliers, isFile])
  useEffect(() => {
    financeContacts().then(({ list: l }) => setLists((o) => ({ ...o, finance: l })), (e) => setProblems((o) => ({ ...o, finance: explain(e) })))
  }, [])
  const fresh0 = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('file:'))) // the rows of the last file have the same ids
  const read = async (f) => {
    setFile(f)
    setLists((o) => ({ ...o, file: undefined }))
    setProblems((o) => ({ ...o, file: '' }))
    setAnswer(fresh0)
    setOff((o) => new Set([...o].filter((k) => !k.startsWith('file:'))))
    if (!f) return
    try {
      const rows = readSuppliers(await fileRows(f))
      if (rows.length) setLists((o) => ({ ...o, file: rows }))
      else setProblems((o) => ({ ...o, file: 'לא נמצאו ספקים בקובץ. צריך שורת כותרות עם עמודה בשם ״שם ספק״ או ״שם חשבון״ בגיליון הראשון.' }))
    } catch (e) {
      setProblems((o) => ({ ...o, file: e.message === 'old xls' ? 'זה קובץ אקסל מסוג ישן. פתחו אותו באקסל, שמרו בשם כ-xlsx ונסו שוב.' : 'הקובץ לא נפתח. שמרו אותו כ-xlsx או csv ונסו שוב.' }))
    }
  }
  const todo = plan && applySync(plan, db.bud_suppliers, { off, answer, make: () => ({ id: newId(), created_at: stamp() }) }),
    adds = todo?.rows.length ?? 0,
    fills = todo?.changes.length ?? 0,
    was = remembered(),
    choice = !isFile && !!plan?.fresh.some((f) => off.has(f.id) !== was.has(f.id)),
    aliases = !isFile && !!todo?.skip.some((id) => !was.has(id))
  const go = async () => {
    const keep = () => !isFile && remember(todo.skip, plan.fresh.filter((f) => !off.has(f.id)).map((f) => f.id))
    if (!adds && !fills) {
      keep()
      toast('הבחירה נשמרה', { art: 'save' })
      onClose()
      return
    }
    setBusy(true)
    const ok = await work(
      async () => {
        if (adds) await insert('bud_suppliers', todo.rows)
        for (const { s, c } of todo.changes) await patch('bud_suppliers', [s.id], c)
      },
      [adds && (adds === 1 ? 'נוסף ספק אחד' : `נוספו ${adds} ספקים`), fills && (fills === 1 ? 'ספק קיים אחד עודכן' : `${fills} ספקים קיימים עודכנו`)].filter(Boolean).join(', '),
      async () => {
        if (adds) await remove('bud_suppliers', todo.rows.map((r) => r.id))
        for (const { s, c } of todo.changes) await patch('bud_suppliers', [s.id], Object.fromEntries(Object.keys(c).map((k) => [k, s[k] ?? null])))
      },
      { art: 'received', big: true },
    )
    setBusy(false)
    if (ok) {
      keep()
      onClose()
    }
  }
  const none = !!plan && plan.fresh.every((f) => off.has(f.id))
  const details = (f) => {
    const known = f.phone || !isFile ? null : books?.of({ ...f, fin_supplier_id: null })
    return [f.vat_id && `ח״פ ${f.vat_id}`, f.phone || (known?.phone && `${known.phone} (מהנהלת החשבונות)`) || 'בלי טלפון'].filter(Boolean).join(', ')
  }
  return (
    <Dialog title="ייבוא ספקים" wide onClose={onClose}>
      <div className="dialog__body">
        <Segments
          label="מאיפה לייבא"
          value={source}
          onChange={setSource}
          options={[
            ['finance', 'מהנהלת החשבונות'],
            ['file', 'מקובץ אקסל'],
          ]}
        />
        {isFile && (
          <>
            <p className="muted small">
              רשימת ספקים שהורדתם מתוכנת הנהלת החשבונות, xlsx או csv. מי שכבר כאן לא ייכנס שוב. אין קובץ?{' '}
              <button className="linkish" style={{ textDecoration: 'underline', display: 'inline' }} onClick={() => void downloadSupplierTemplate().catch(() => toast('התבנית לא נוצרה. נסו שוב.', { bad: true }))}>
                הורדת תבנית
              </button>
            </p>
            <FilePick label="קובץ ספקים" accept=".xlsx,.xls,.csv,.txt" file={file} onPick={(f) => void read(f)} />
          </>
        )}
        {problem ? (
          <p className="red" role="alert">
            {problem}
          </p>
        ) : !plan ? (
          (!isFile || file) && <p role="status">סורק את הספקים…</p>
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
                <b className="num">{plan.ask.length}</b> לבדיקה
              </span>
              {plan.twice > 0 && (
                <span>
                  <b className="num">{plan.twice}</b> כפולים ברשימה, ייכנסו פעם אחת
                </span>
              )}
            </div>
            {plan.ask.length > 0 && (
              <section className="stack stack--s">
                <h3>האם זה אותו ספק?</h3>
                <p className="muted small">השם דומה, אבל לא זהה. מי שלא תענו עליו לא ייכנס, ותישאלו שוב בפעם הבאה.</p>
                <ul className="askrows">
                  {plan.ask.map(({ from: f, near }) => (
                    <li key={f.id}>
                      <div className="grow">
                        <b>{f.name}</b>
                        <div className="muted small">{details(f)}</div>
                      </div>
                      <Select label={f.name} placeholder="בחירה" value={answer[f.id] ?? null} onChange={(x) => setAnswer((o) => ({ ...o, [f.id]: x }))} options={[...near.map((n) => ({ id: n.id, name: `זה ${n.name}${n.id.startsWith('new:') ? ' (מהרשימה הזו)' : ''}` })), { id: 'new', name: 'ספק אחר, להוסיף' }]} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {plan.fresh.length > 0 && (
              <section className="stack stack--s">
                <div className="row row--between">
                  <h3>ספקים חדשים</h3>
                  <button className="btn btn--s" onClick={() => setOff((o) => (none ? new Set([...o].filter((x) => !plan.fresh.some((f) => f.id === x))) : new Set([...o, ...plan.fresh.map((f) => f.id)])))}>
                    {none ? 'סימון הכל' : 'ניקוי הסימון'}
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
            {!plan.fresh.length && !plan.ask.length && <p>כל הספקים שברשימה כבר נמצאים כאן.</p>}
            {fills > 0 && <p className="muted small">{fills === 1 ? 'לספק קיים אחד' : `ל-${fills} ספקים קיימים`} יושלמו פרטים שחסרים, כמו ח״פ וטלפון. מה שכבר כתוב לא ישתנה.</p>}
          </>
        )}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          {adds || fills || choice || aliases ? 'ביטול' : 'סגירה'}
        </button>
        {(adds > 0 || fills > 0 || choice || aliases) && (
          <button className="btn btn--main" disabled={busy} onClick={() => void go()}>
            {busy ? 'מייבא…' : adds ? (adds === 1 ? 'הוספת ספק אחד' : `הוספת ${adds} ספקים`) : fills ? (fills === 1 ? 'עדכון ספק אחד' : `עדכון ${fills} ספקים`) : 'שמירת הבחירה'}
          </button>
        )}
      </div>
    </Dialog>
  )
}
