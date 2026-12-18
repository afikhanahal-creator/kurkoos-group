import { useEffect, useMemo, useState } from 'react'
import { explain, financeContacts, financeDocs, insert, patch, remove } from '../lib/backend.js'
import { downloadSupplierTemplate, fileRows } from '../lib/excel.js'
import { financeIds } from '../lib/control.js'
import { docOf, matchDocs, sameNo, supplierOfDoc, payOf, tagChange, tagKey, twins } from '../lib/docs.js'
import { showDate } from '../lib/format.js'
import { remember, remembered } from '../lib/remember.js'
import { applySync, planSync, readSuppliers, supplierKey } from '../lib/suppliers.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { useBooks } from './Books.jsx'
import { DocPick, ExpenseLine, firstWho, useIntake, useReader, Who } from './DocRead.jsx'
import { useAddExpense } from './Shell.jsx'
import { Dialog, FilePick, Segments, Select } from './Ui.jsx'

/* "ייבוא ספקים", from the finance system or from a file of the accounting program: every run adds only who is missing here.
   Same company number or same name = the same supplier; a similar name is asked about */
export function SupplierSync({ onClose }) {
  const { db, today, work, toast } = useStore(),
    [source, setSource] = useState('finance'),
    [file, setFile] = useState(null),
    [lists, setLists] = useState({}),
    [problems, setProblems] = useState({}),
    [off, setOff] = useState(remembered),
    [answer, setAnswer] = useState({}),
    [docs, setDocs] = useState([]),
    [untag, setUntag] = useState(new Set()),
    [busy, setBusy] = useState(false),
    books = useBooks()
  const isFile = source === 'file',
    isDoc = source === 'doc',
    list = lists[source],
    problem = problems[source]
  const plan = useMemo(() => list && { ...planSync(list, db.bud_suppliers, { skip: remembered(), file: isFile }), total: list.length }, [list, db.bud_suppliers, isFile])
  useEffect(() => {
    financeContacts().then(({ list: l, extra }) => setLists((o) => ({ ...o, finance: [...l, ...onInvoices(extra)] })), (e) => setProblems((o) => ({ ...o, finance: explain(e) })))
    financeDocs().then(setDocs, () => {})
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
  const matches = useMemo(() => matchDocs(docs, db.bud_expenses, db.bud_suppliers, financeIds(db.bud_expenses), remembered()), [docs, db.bud_expenses, db.bud_suppliers]),
    tags = isFile ? [] : matches.filter((m) => !untag.has(m.d.id)),
    untagged = !isFile && untag.size > 0
  const todo = plan && applySync(plan, db.bud_suppliers, { off, answer, make: () => ({ id: newId(), created_at: stamp() }) }),
    adds = todo?.rows.length ?? 0,
    fills = todo?.changes.length ?? 0,
    was = remembered(),
    choice = !isFile && !!plan?.fresh.some((f) => off.has(f.id) !== was.has(f.id)),
    aliases = !isFile && !!todo?.skip.some((id) => !was.has(id))
  const go = async () => {
    const keep = () => !isFile && remember([...todo.skip, ...matches.filter((m) => untag.has(m.d.id)).map((m) => tagKey(m.d, m.e))], plan.fresh.filter((f) => !off.has(f.id)).map((f) => f.id))
    if (!adds && !fills && !tags.length) {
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
        for (const m of tags) await patch('bud_expenses', [m.e.id], tagChange(m, today))
      },
      [adds && (adds === 1 ? 'נוסף ספק אחד' : `נוספו ${adds} ספקים`), fills && (fills === 1 ? 'ספק קיים אחד עודכן' : `${fills} ספקים קיימים עודכנו`), tags.length && (tags.length === 1 ? 'מסמך אחד צורף להוצאה' : `${tags.length} מסמכים צורפו להוצאות`)].filter(Boolean).join(', '),
      async () => {
        for (const m of tags) await patch('bud_expenses', [m.e.id], { fin_document_id: null, invoice_no: m.e.invoice_no, status: m.e.status, paid_date: m.e.paid_date, due_date: m.e.due_date, approval: m.e.approval })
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
    return (
      <>
        {f.vat_id ? `ח״פ ${f.vat_id}` : 'בלי ח״פ'}, {f.phone ? <span dir="ltr">{f.phone}</span> : known?.phone ? `${known.phone} (מהנהלת החשבונות)` : 'בלי טלפון'}
        {!isFile && f.file && ', מחשבונית מאושרת, בלי כרטיס ספק'}
      </>
    )
  }
  return (
    <Dialog title="ייבוא וסנכרון ספקים" wide onClose={onClose}>
      <div className="dialog__body">
        <Segments
          label="מאיפה לייבא"
          value={source}
          onChange={setSource}
          options={[
            ['finance', 'מהנהלת החשבונות'],
            ['file', 'מקובץ אקסל'],
            ['doc', 'מחשבונית'],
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
        {isDoc ? (
          <FromInvoice docs={docs} onClose={onClose} />
        ) : problem ? (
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
            {!isFile && matches.length > 0 && (
              <section className="stack stack--s">
                <h3>מסמכים שמתאימים להוצאות קיימות</h3>
                <p className="muted small">אותו ספק ואותו סכום. המסמך יצורף להוצאה, בלי להוסיף הוצאה חדשה.</p>
                <ul className="pickrows">
                  {matches.map((m) => (
                    <li key={m.d.id}>
                      <label className="check grow">
                        <input
                          type="checkbox"
                          checked={!untag.has(m.d.id)}
                          onChange={() =>
                            setUntag((o) => {
                              const n = new Set(o)
                              if (!n.delete(m.d.id)) n.add(m.d.id)
                              return n
                            })
                          }
                        />
                        <span className="grow">
                          <b>{m.s.name}</b>, חשבונית {m.d.invoice_no || 'בלי מספר'} מ-{showDate(m.d.date)}
                          <span className="muted small" style={{ display: 'block' }}>
                            <ExpenseLine e={m.e} />
                            {m.d.waiting && '. החשבונית עוד ממתינה לאישור בהנהלת החשבונות'}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {fills > 0 && (
              <section className="stack stack--s">
                <h3>פרטים שיושלמו</h3>
                <p className="muted small">רק מה שחסר. מה שכבר כתוב לא ישתנה.</p>
                <ul className="pickgrid">
                  {todo.changes.map(({ s, c }) => (
                    <li key={s.id} className="filled">
                      <b>{s.name}</b>
                      <span className="muted small">{[c.vat_id && `ח״פ ${c.vat_id}`, c.phone && `טלפון ${c.phone}`, c.email, c.trade, c.notes && 'הערות'].filter(Boolean).join(', ') || 'חיבור לכרטיס הספק בהנהלת החשבונות'}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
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
          </>
        )}
      </div>
      {!isDoc && (
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          {adds || fills || tags.length || untagged || choice || aliases ? 'ביטול' : 'סגירה'}
        </button>
        {(adds > 0 || fills > 0 || tags.length > 0 || untagged || choice || aliases) && (
          <button className="btn btn--main" disabled={busy} onClick={() => void go()}>
            {busy ? 'מייבא…' : adds && tags.length ? `הוספת ${adds === 1 ? 'ספק' : `${adds} ספקים`} ו${tags.length === 1 ? 'צירוף מסמך' : `-${tags.length} מסמכים`}` : adds ? (adds === 1 ? 'הוספת ספק אחד' : `הוספת ${adds} ספקים`) : fills ? (fills === 1 ? 'עדכון ספק אחד' : `עדכון ${fills} ספקים`) : tags.length ? (tags.length === 1 ? 'צירוף מסמך אחד' : `צירוף ${tags.length} מסמכים`) : 'שמירת הבחירה'}
          </button>
        )}
      </div>
      )}
    </Dialog>
  )
}

/* who was paid by an approved invoice and has no supplier card in the finance system: offered too, with nothing to stay connected to */
const onInvoices = (extra) => extra.filter((x) => x.name?.trim()).map((x) => ({ ...x, id: `doc:${String(x.vat_id ?? '').replace(/\D/g, '') || supplierKey(x.name)}`, loose: true }))

/* one invoice: its supplier with the company number and phone, and the expense it belongs to */
function FromInvoice({ docs, onClose }) {
  const { db, today, toast } = useStore(),
    addExpense = useAddExpense(),
    intake = useIntake(),
    [who, setWho] = useState(null),
    [busy, setBusy] = useState(false),
    reader = useReader(null, (r) => setWho(r ? firstWho(r.supplier, db.bud_suppliers) : null)),
    r = reader.reading
  const match = r && who !== 'new' ? twins({ supplier_id: who, invoice_no: r.invoice_no, gross: r.gross == null ? 0 : (r.credit ? -1 : 1) * Math.abs(r.gross), date: r.date }, db.bud_expenses, { days: 45 })[0] : undefined
  const run = async (f) => {
    setBusy(true)
    const ok = (await intake.keepSupplier(r.supplier, who)) && (await f())
    setBusy(false)
    if (ok) onClose()
  }
  const supplierOnly = () =>
    run(() => {
      toast(who === 'new' ? 'הספק נוסף' : 'פרטי הספק נשמרו')
      return true
    })
  const attach = () =>
    run(() => {
      const used = financeIds(db.bud_expenses),
        book = docs.map(docOf).find((d) => !used.has(d.id) && sameNo(d.invoice_no, r.invoice_no) && Math.abs(d.gross - match.e.gross) <= 1 && supplierOfDoc(d, db.bud_suppliers)?.id === who)
      return intake.attach(reader.file, match.e, { invoice_no: r.invoice_no, fin_document_id: match.e.split_group ? null : book?.id, pay: payOf(r, today) })
    })
  return (
    <>
      <p className="muted">צלמו או העלו חשבונית. הח״פ, הטלפון, המייל והסכום ייקראו ממנה, והיא תצורף להוצאה המתאימה.</p>
      <DocPick reader={reader} text="בחירת חשבונית, PDF או תמונה">
        {r && <Who from={r.supplier} value={who} onChange={setWho} />}
        {match && (
          <p>
            {match.number ? 'החשבונית כבר רשומה: ' : 'נמצאה הוצאה מתאימה: '}
            <ExpenseLine e={match.e} />
            {match.e.doc_path && '. כבר מצורף אליה מסמך'}
          </p>
        )}
      </DocPick>
      {r && (
        <div className="row">
          {match && !match.e.doc_path && (
            <button className="btn btn--main" disabled={busy} onClick={() => void attach()}>
              צירוף להוצאה הזו
            </button>
          )}
          <button
            className={match ? 'btn' : 'btn btn--main'}
            disabled={busy}
            onClick={() => {
              onClose()
              addExpense({ scan: { file: reader.file, reading: r } })
            }}
          >
            הוצאה חדשה עם הפרטים
          </button>
          {who && (
            <button className="btn" disabled={busy} onClick={() => void supplierOnly()}>
              רק פרטי הספק
            </button>
          )}
        </div>
      )}
    </>
  )
}
