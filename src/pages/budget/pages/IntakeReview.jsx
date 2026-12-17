import { AlertTriangle, ArrowRight, Ban, CalendarCheck, CalendarClock, Check, ChevronLeft, ChevronRight, CircleAlert, CopyX, Eye, FileStack, ScanText, Scissors, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useBooks } from '../components/Books.jsx'
import { DateField } from '../components/DateField.jsx'
import { Paper } from '../components/DocView.jsx'
import { ExpenseLine } from '../components/DocRead.jsx'
import { useCreate, useOptions } from '../components/ExpenseForm.jsx'
import { ProjectPick } from '../components/ProjectPick.jsx'
import { AmountInput, Dialog, Empty, Field, parseAmount, Picker, Segments } from '../components/Ui.jsx'
import { commitIntake, docBlob, explain, patch, places, takenIn, undoIntake } from '../lib/backend.js'
import { basis, projectStats, round2, splitVat, vatRateFor } from '../lib/calc.js'
import { financeIds } from '../lib/control.js'
import { money, moneyExact, showDate } from '../lib/format.js'
import { byProject, commitRows, DUP, KIND, pagesText, paidBy, review, SAY, totals } from '../lib/intake.js'
import { correct, divide, join, open, retry, setProject, take, useRun } from '../lib/intakeRun.js'
import { payChange } from '../lib/docs.js'
import { remember, WHY } from '../lib/places.js'
import { Link } from '../lib/nav.jsx'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { DropPapers, faultOf, filesText, Progress, when } from './Intake.jsx'

const LEVEL = { ok: ['good', 'תקין', Check], care: ['near', 'נדרש אימות', CircleAlert], bad: ['bad', 'לא ייקלט', AlertTriangle], busy: ['idle', 'בקריאה', ScanText], done: ['good', 'נקלט', Check], skip: ['idle', 'לא לקלוט', Ban] }
const levelOf = (r) => (r.dup && r.level === 'bad' ? ['bad', 'חשד לכפילות', CopyX] : LEVEL[r.level])
const State = ({ r }) => {
  const [tone, text, Icon] = levelOf(r)
  return (
    <span className={`state state--${tone}`}>
      <Icon size={15} aria-hidden className={r.level === 'busy' ? 'docread__scan' : undefined} /> {text}
    </span>
  )
}
const whyOf = (r) => [...(r.dup ? [DUP[r.dup.why]] : []), ...r.needs.map((k) => SAY[k]), ...r.cares.map((k) => SAY[k])]
const UNCLEAR = { total_amount: 'הסכום', vat_amount: 'המע״מ', supplier_name: 'שם הספק', doc_number: 'מספר החשבונית', issue_date: 'התאריך' }
const papers = (n) => (n === 1 ? 'מסמך אחד' : `${n} מסמכים`)
const costs = (n) => (n === 1 ? 'הוצאה אחת' : `${n} הוצאות`)

export default function IntakeReview() {
  const { id } = useParams(),
    { db, today, toast, work, confirm } = useStore(),
    { open: at, job } = useRun(),
    books = useBooks(),
    options = useOptions()
  const [missing, setMissing] = useState(''),
    [hashes, setHashes] = useState(new Map()),
    [only, setOnly] = useState('all'),
    [seen, setSeen] = useState(null), // the document that is open
    [busy, setBusy] = useState(false),
    [sure, setSure] = useState(false)
  const [known, setKnown] = useState([]),
    [pay, setPay] = useState('doc')
  const here = at?.intake.id === id ? at : null,
    running = job?.id === id && job.phase !== 'done'
  useEffect(() => {
    setMissing('')
    open(id).then(
      (ok) => ok || setMissing('הקליטה הזו לא נמצאה.'),
      (e) => setMissing(explain(e)),
    )
  }, [id])
  useEffect(() => {
    places().then(setKnown, () => {}) // without it there is only less to propose
  }, [id])
  const memory = useMemo(() => remember(known, db.bud_expenses), [known, db.bud_expenses]),
    whole = here?.intake.project_id ?? ''
  const prints = here?.docs.map((d) => d.hash).filter(Boolean).sort().join(' ')
  useEffect(() => {
    if (prints) takenIn(prints.split(' ')).then(setHashes, () => {})
  }, [prints])
  const rows = useMemo(() => (here ? review(here.docs, db, today, { hashes, memory, project: whole }).filter((r) => r.level !== 'joined') : []), [here, db, today, hashes, memory, whole])

  if (missing)
    return (
      <Empty title={missing}>
        <Link className="btn" href="/intake">
          לכל הקליטות
        </Link>
      </Empty>
    )
  if (!here) return <div className="skeleton" role="status" aria-label="טוען" />

  const { intake, docs } = here,
    of = (...l) => rows.filter((r) => l.includes(r.level)),
    ready = of('ok'),
    care = of('care'),
    bad = of('bad'),
    wait = of('busy'),
    done = of('done'),
    skip = of('skip'),
    counted = rows.filter((r) => ['ok', 'care', 'done'].includes(r.level)),
    all = totals(counted),
    sum = totals(ready),
    blanks = intake.files[0]?.each ? intake.files.reduce((n, f) => n + f.pages, 0) - intake.pages : 0,
    stored = docs.filter((d) => d.state !== 'joined').reduce((n, d) => n + d.pages.length, 0),
    cut = !running && intake.status === 'open' && stored < intake.pages,
    shown = only === 'all' ? rows : of(only),
    ended = !running && rows.length > 0 && !ready.length && !care.length && !bad.length && !wait.length && !cut
  const act = async (f, said) => {
    setBusy(true)
    try {
      await f()
      if (said) toast(said, { art: 'save' })
      return true
    } catch (e) {
      toast(faultOf(e), { bad: true })
      return false
    } finally {
      setBusy(false)
    }
  }
  const save = (doc, change) => act(() => correct(doc, change))
  /* a category chosen for one paper is right for the others of that supplier that have none */
  const setCategory = async (r, category_id) => {
    const same = !category_id || !r.d.who ? [] : rows.filter((o) => o !== r && (o.needs.includes('category') || o.cares.includes('kind')) && o.d.who === r.d.who && (r.d.who !== 'new' || o.d.from.name === r.d.from.name))
    if (!(await save(r.doc, { category_id }))) return
    for (const o of same) await save(o.doc, { category_id })
    if (same.length) toast(`הקטגוריה הוחלה על עוד ${papers(same.length)} של הספק`, { art: 'save' })
  }
  /* who the supplier is, answered once for every paper with that name */
  const setWho = async (r, who) => {
    const same = rows.filter((o) => o !== r && o.needs.includes('who') && o.d.from.name === r.d.from.name)
    if (!(await save(r.doc, { who }))) return
    for (const o of same) await save(o.doc, { who })
  }
  const lost = rows.filter((r) => r.needs.includes('project')),
    partly = !whole && lost.length > 0 && rows.some((r) => r.d.project_id && r.level !== 'skip'), // some say their project on the paper: a choice is for the rest
    groups = byProject(ready),
    homes = byProject(done.map((r) => ({ ...r, d: { ...r.d, project_id: db.bud_expenses.find((e) => e.id === r.doc.id)?.project_id ?? null } }))).filter(([p]) => p),
    titleOf = (p) => db.bud_projects.find((x) => x.id === p)?.name ?? '',
    each = !whole || rows.some((r) => r.level !== 'skip' && r.d.project_id !== whole) // the table says the project of every paper
  const choose = (p) =>
    act(async () => {
      if (!partly || p === 'mixed') return setProject(id, p === 'mixed' ? null : p)
      for (let i = 0; i < lost.length; i += 6) await Promise.all(lost.slice(i, i + 6).map((r) => correct(r.doc, { project: p })))
      toast(`${papers(lost.length)} שויכו לפרויקט ${titleOf(p)}`, { art: 'save' })
    })
  const toProject = () => document.getElementById('assign')?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  const commit = async () => {
    setBusy(true)
    const set = commitRows(ready, { db, pay, today, now: stamp(), make: newId, books: books?.docs ?? [], used: financeIds(db.bud_expenses) })
    const ok = await work(
      async () => {
        // each project is all or nothing. What is in stays in, and pressing again goes on with the rest
        let fresh = set.suppliers
        for (const [p] of groups) {
          const costsOf = set.expenses.filter((e) => e.project_id === p),
            mine = fresh.filter((s) => costsOf.some((e) => e.supplier_id === s.id))
          await commitIntake(id, p, mine, costsOf)
          fresh = fresh.filter((s) => !mine.includes(s))
        }
        if (rows.length > ready.length + done.length) await setProject(id, whole || null) // what waits is not of the last project that was written
        for (const [s, c] of set.fills) await patch('bud_suppliers', [s], c).catch(() => {}) // the expenses are in; a phone can be filled in later
        await open(id)
      },
      groups.length === 1 ? `${costs(ready.length)} נקלטו לפרויקט ${titleOf(groups[0][0])}` : `${costs(ready.length)} נקלטו ל-${groups.length} פרויקטים`,
      undefined,
      { art: 'received', big: true },
    )
    if (!ok) await open(id).catch(() => {})
    setBusy(false)
    if (ok) {
      setSure(false)
      setOnly('all')
      window.scrollTo({ top: 0 })
    }
  }
  const undo = async () =>
    (await confirm({ title: 'ביטול הקליטה', body: `${costs(done.length)} יימחקו מהפרויקט, גם אם ערכתם אותן מאז. המסמכים נשארים כאן, ואפשר לקלוט אותם שוב.`, action: 'ביטול הקליטה', no: 'להשאיר' })) &&
    work(
      async () => {
        await undoIntake(id)
        await open(id)
      },
      'הקליטה בוטלה. המסמכים והתיקונים נשמרו, ואפשר לבחור פרויקט אחר.',
      undefined,
      { art: 'undo' },
    )
  const order = [...bad, ...care],
    current = rows.find((r) => r.doc.id === seen)
  const next = () => {
    const i = order.findIndex((r) => r.doc.id === seen),
      to = order.filter((r) => r.doc.id !== seen)[i < 0 ? 0 : i] ?? order.find((r) => r.doc.id !== seen)
    setSeen(to?.doc.id ?? null)
  }
  return (
    <div className="stack intake">
      <header className="head" style={{ margin: 0 }}>
        <div>
          <Link className="back" href="/intake">
            <ArrowRight size={17} aria-hidden /> כל הקליטות
          </Link>
          <h1>
            <bdi>{filesText(intake.files)}</bdi>
          </h1>
          <p className="muted">
            {intake.pages === 1 ? 'עמוד אחד' : `${intake.pages} עמודים`}, הועלה <span className="num">{when(intake.created_at)}</span>
            {!running && blanks > 0 && (blanks === 1 ? ', עמוד ריק אחד דולג' : `, ${blanks} עמודים ריקים דולגו`)}
            {intake.actor && (
              <>
                {' '}
                על ידי <bdi>{intake.actor.split('@')[0]}</bdi>
              </>
            )}
          </p>
        </div>
      </header>

      {running && <Progress {...job} />}
      {!running && wait.length > 0 && <Progress phase="read" done={rows.length - wait.length} total={rows.length} />}
      {job?.id === id && job.note === 'split' && (
        <p className="notice">לא הצלחנו לבדוק אילו חשבוניות נמשכות על כמה עמודים, ולכן כל עמוד הוא מסמך נפרד. אפשר לחבר עמודים מתוך המסמך עצמו.</p>
      )}
      {cut && (
        <section className="stack">
          <p className="notice">ההעלאה נקטעה: {intake.pages - stored} עמודים עוד לא נשמרו. בחרו שוב את אותו קובץ, ורק מה שחסר יושלם.</p>
          <DropPapers title="בחרו שוב את הקובץ" text={filesText(intake.files)} go="השלמת ההעלאה" busy={busy} onGo={(files) => act(() => take(files, { into: intake, newId }))} />
        </section>
      )}

      {done.length > 0 && (
        <section className="gap gap--good">
          <span className="gap__icon">
            <Check size={26} aria-hidden />
          </span>
          <div>
            <h2>
              {costs(done.length)} נקלטו{homes.length === 1 ? ` לפרויקט ${titleOf(homes[0][0])}` : homes.length ? ` ל-${homes.length} פרויקטים` : ''}
            </h2>
            <p>
              <span className="num">{moneyExact(totals(done).gross)}</span> כולל מע״מ. כל חשבונית צמודה להוצאה שלה.
            </p>
          </div>
          <div className="gap__do">
            {homes.map(([p, list]) => (
              <Link key={p} className={homes.length === 1 ? 'btn btn--main gap__all' : 'btn gap__all'} href={`/projects/${p}?tab=expenses`}>
                {homes.length === 1 ? 'לטבלת ההוצאות' : `${titleOf(p)} (${list.length})`}
              </Link>
            ))}
            <button className="btn gap__all" onClick={() => void undo()}>
              <Undo2 size={18} aria-hidden /> ביטול הקליטה
            </button>
          </div>
        </section>
      )}

      {rows.length > 0 && (
        <>
          <section className="sums" aria-label="סיכום">
            <div>
              <small>סה״כ כולל מע״מ{bad.length > 0 && ', בלי כפילויות ותקלות'}</small>
              <b className="num">{money(all.gross)}</b>
            </div>
            <div>
              <small>לפני מע״מ</small>
              <b className="num">{money(all.net)}</b>
            </div>
            <div>
              <small>מע״מ</small>
              <b className="num">{money(all.vat)}</b>
            </div>
          </section>
          <div className="tones tones--pick" role="group" aria-label="סינון לפי מצב">
            {[
              ['all', 'idle', rows.length, 'כל המסמכים'],
              [ready.length || !done.length ? 'ok' : 'done', 'good', ready.length || done.length, ready.length || !done.length ? 'תקינים' : 'נקלטו'],
              ['care', 'near', care.length, 'לאימות'],
              ['bad', 'bad', bad.length, 'כפילויות ותקלות'],
            ].map(([k, tone, n, text]) => (
              <button key={tone} className={`tone tone--${tone}`} aria-pressed={only === k} disabled={!n} onClick={() => setOnly(only === k ? 'all' : k)}>
                <b>{n}</b>
                <span>{text}</span>
              </button>
            ))}
          </div>

          {!running && !wait.length && ready.length + care.length + bad.length > 0 && (
            <div className="nextup">
              {order.length > 0 && (
                <button className={lost.length > 3 ? 'btn' : 'btn btn--main'} onClick={() => setSeen(order[0].doc.id)}>
                  <Eye size={18} aria-hidden /> {order.length === 1 ? 'בדיקת המסמך שמחכה' : `בדיקה אחד אחד (${order.length})`}
                </button>
              )}
              <button className={order.length && lost.length <= 3 ? 'btn' : 'btn btn--main'} onClick={toProject}>
                {lost.length ? 'לבחירת פרויקט' : 'לאישור הקליטה'}
              </button>
            </div>
          )}

          <section className="sheet">
            <div className="scroll">
              <table className="table cards takes__table">
                <thead>
                  <tr>
                    <th>מצב</th>
                    <th>ספק</th>
                    <th>מסמך</th>
                    <th>{each ? 'קטגוריה ופרויקט' : 'קטגוריה'}</th>
                    <th className="n">לפני מע״מ</th>
                    <th className="n">מע״מ</th>
                    <th className="n">סה״כ</th>
                    <th>
                      <span className="sr">פתיחה</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(shown.length ? shown : rows).map((r) => (
                    <tr key={r.doc.id} className={r.level === 'skip' ? 'is-off' : ''}>
                      <td style={{ order: 2 }} className="full">
                        <State r={r} />
                        {['care', 'bad'].includes(r.level) && <div className="small why">{whyOf(r).slice(0, 2).join(', ')}</div>}
                      </td>
                      <td style={{ order: 1 }} className="strong">
                        <button className="linkish" onClick={() => setSeen(r.doc.id)}>
                          {nameOf(r, db) || (r.level === 'busy' ? 'עוד לא נקרא' : 'ספק לא ידוע')}
                        </button>
                        {r.d.who === 'new' && r.level !== 'busy' && <div className="muted small">ספק חדש</div>}
                      </td>
                      <td style={{ order: 4 }} className="full">
                        {[KIND[r.d.kind], showDate(r.d.date)].filter(Boolean).join(', ')}
                        <div className="muted small">
                          {r.d.invoice_no && (
                            <>
                              מס׳ <bdi>{r.d.invoice_no}</bdi>,{' '}
                            </>
                          )}
                          {pagesText(r.doc.pages)}
                        </div>
                        {r.doc.state === 'read' && <PayDay d={r.d} pay={r.level === 'done' ? 'doc' : pay} />}
                      </td>
                      <td style={{ order: 5 }} className="full">
                        {['ok', 'care', 'bad'].includes(r.level) && r.doc.state === 'read' ? (
                          <>
                            <Picker small label="קטגוריה" placeholder="בחירת קטגוריה" value={r.d.category_id} options={options.categories} onPick={(c) => void setCategory(r, c)} />
                            {r.d.notes && <div className="small takes__what">{r.d.notes}</div>}
                          </>
                        ) : (
                          options.categories.find((c) => c.id === r.d.category_id)?.name
                        )}
                        {each && r.doc.state === 'read' && r.level !== 'skip' && <Home r={r} save={save} />}
                      </td>
                      <td className="n num end" data-l="לפני מע״מ" style={{ order: 6 }}>
                        {r.d.net != null && moneyExact(r.d.net)}
                      </td>
                      <td className="n num" data-l="מע״מ" style={{ order: 5 }}>
                        {r.d.vat != null && moneyExact(r.d.vat)}
                      </td>
                      <td className="n num strong end" style={{ order: 1 }}>
                        {r.d.gross != null && moneyExact(r.d.gross)}
                      </td>
                      <td className="end full" style={{ order: 8 }}>
                        <button className="btn btn--s seedoc" onClick={() => setSeen(r.doc.id)}>
                          <Eye size={16} aria-hidden /> {['care', 'bad'].includes(r.level) ? 'בדיקה' : 'צפייה'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {!ended && rows.length > 0 && !running && !wait.length && (
        <section className="assign" aria-labelledby="assign">
          <h2 id="assign">{partly ? (lost.length === 1 ? 'לאיזה פרויקט שייך המסמך שנשאר?' : `לאיזה פרויקט שייכים ${lost.length} המסמכים שנשארו?`) : lost.length ? 'לאיזה פרויקט לשייך את ההוצאות?' : 'לאן ההוצאות נכנסות'}</h2>
          {partly && <p className="small">בשאר המסמכים הפרויקט כבר זוהה, והבחירה כאן לא תשנה אותו.</p>}
          <ProjectPick labelledby="assign" value={whole || (lost.length ? '' : 'mixed')} onChange={(p) => void choose(p)} disabled={busy} />
          {whole && each && <p className="small">מסמכים ששייכתם לפרויקט אחר נשארים בו.</p>}
          <div className="assign__pay">
            <span>האם שולמו?</span>
            <Segments label="האם שולמו" value={pay} onChange={setPay} options={[['doc', 'לפי המסמך'], ['paid', 'הכול שולם'], ['open', 'עוד לא שולם']]} />
          </div>
          <div className="assign__go">
            <p>
              {ready.length ? (
                <>
                  {costs(ready.length)} מוכנות{groups.length > 1 && ` ל-${groups.length} פרויקטים`}, <b className="num">{moneyExact(sum.gross)}</b> כולל מע״מ.
                </>
              ) : (
                'עוד אין מסמכים שמוכנים לקליטה.'
              )}
              {care.length + bad.length > 0 && <> {papers(care.length + bad.length)} מחכים לבדיקה ולא ייקלטו לפני שתאשרו אותם.</>}
            </p>
            <button className="btn btn--main" disabled={!ready.length || busy} onClick={() => setSure(true)}>
              {!ready.length && lost.length ? 'בחרו פרויקט' : 'המשך לאישור'}
            </button>
          </div>
        </section>
      )}
      {skip.length > 0 && ended && !done.length && <p className="notice">כל המסמכים סומנו שלא לקלוט. פותחים מסמך כדי להחזיר אותו.</p>}

      {sure && <Sure pay={pay} rows={ready} sum={sum} rest={care.length + bad.length} groups={groups} busy={busy} onClose={() => setSure(false)} onGo={commit} />}
      {current && (
        <Check1
          key={current.doc.id + current.doc.doc_path}
          r={current}
          rows={rows}
          busy={busy}
          act={act}
          save={save}
          setCategory={setCategory}
          setWho={setWho}
          go={setSeen}
          next={next}
          left={order.filter((r) => r !== current).length}
          onClose={() => setSeen(null)}
        />
      )}
    </div>
  )
}
/* the project of one paper, and how it is known */
function Home({ r, save }) {
  const { db } = useStore(),
    create = useCreate(),
    { d, doc } = r,
    name = db.bud_projects.find((p) => p.id === d.home?.id)?.name
  return (
    <div className="home">
      <Picker small label="פרויקט" placeholder="בחירת פרויקט" value={d.project_id} options={db.bud_projects.filter((p) => p.status === 'active' || p.id === d.project_id).map((p) => ({ id: p.id, name: p.name }))} onPick={(project) => project && void save(doc, { project })} onCreate={create.project} />
      {d.home && d.home.id === d.project_id && !doc.edits.project && <small className="muted">{WHY[d.home.why]}</small>}
      {d.home && d.home.id !== d.project_id && !doc.edits.project && (
        <button type="button" className="linkish small" onClick={() => void save(doc, { project: d.home.id })}>
          אולי {name}? {WHY[d.home.why]}
        </button>
      )}
    </div>
  )
}
/* when the money leaves: what goes into the calendar */
const PayDay = ({ d, pay }) =>
  paidBy(d, pay) ? (
    <div className="small payday payday--paid">
      <CalendarCheck size={15} aria-hidden /> שולם {showDate(d.paid_date)}
    </div>
  ) : d.due_date ? (
    <div className="small payday">
      <CalendarClock size={15} aria-hidden /> לתשלום {showDate(d.due_date)}
    </div>
  ) : (
    <div className="small payday payday--none">
      <CalendarClock size={15} aria-hidden /> בלי מועד תשלום
    </div>
  )
const nameOf = (r, db) => db.bud_suppliers.find((s) => s.id === r.d.who)?.name ?? r.d.from.name

/* the last look: what is about to be written, and where */
function Sure({ rows, pay, sum, rest, groups, busy, onClose, onGo }) {
  const { db, today } = useStore(),
    fresh = new Set(rows.filter((r) => r.d.who === 'new').map((r) => r.d.from.name)).size,
    dated = rows.filter((r) => paidBy(r.d, pay) || r.d.due_date).length,
    into = groups.map(([id, list]) => {
      const p = db.bud_projects.find((x) => x.id === id),
        s = projectStats(db, p, today),
        value = basis(p)
      return { p, list, budget: s.budget, after: round2(s.left - list.reduce((n, r) => n + value(r.d), 0)) }
    }),
    one = into.length === 1
  return (
    <Dialog title="אישור הקליטה" onClose={onClose}>
      <div className="dialog__body">
        <p className="sure">
          {rows.length === 1 ? 'ההוצאה תשויך' : `כל ${rows.length} ההוצאות ישויכו`} {one ? 'לפרויקט ' : `ל-${into.length} פרויקטים`}
          {one && <b>{into[0].p.name}</b>}
        </p>
        {!one && (
          <ul className="sure__to">
            {into.map(({ p, list }) => (
              <li key={p.id}>
                <b>{p.name}</b>
                <span>{costs(list.length)}</span>
                <span className="num strong">{moneyExact(totals(list).gross)}</span>
              </li>
            ))}
          </ul>
        )}
        <dl className="sums sums--in">
          <div>
            <dt>סה״כ כולל מע״מ</dt>
            <dd className="num">{moneyExact(sum.gross)}</dd>
          </div>
          <div>
            <dt>לפני מע״מ</dt>
            <dd className="num">{moneyExact(sum.net)}</dd>
          </div>
          <div>
            <dt>מע״מ</dt>
            <dd className="num">{moneyExact(sum.vat)}</dd>
          </div>
        </dl>
        <ul className="sure__list">
          {into.map(
            ({ p, budget, after }) =>
              budget > 0 && (
                <li key={p.id} className={after < 0 ? 'red' : ''}>
                  {after < 0 ? <AlertTriangle size={18} aria-hidden /> : <Check size={18} aria-hidden />}
                  <span>
                    {after < 0 ? `אחרי הקליטה ${one ? 'הפרויקט' : p.name} יחרוג ב-` : `אחרי הקליטה יישארו בתקציב ${one ? '' : `של ${p.name} `}`}
                    <b className="num">{money(Math.abs(after))}</b>
                  </span>
                </li>
              ),
          )}
          <li>
            <CalendarCheck size={18} aria-hidden /> {dated === rows.length ? 'מועדי התשלום ייכנסו ללוח השנה ולהוצאות' : dated ? `${dated} מועדי תשלום ייכנסו ללוח השנה ולהוצאות` : 'לא זוהו מועדי תשלום'}
          </li>
          {dated < rows.length && (
            <li>
              <CircleAlert size={18} aria-hidden /> {rows.length - dated === 1 ? 'הוצאה אחת בלי מועד תשלום. היא תופיע בלוח כשתוסיפו תאריך' : `${rows.length - dated} הוצאות בלי מועד תשלום. הן יופיעו בלוח כשתוסיפו תאריך`}
            </li>
          )}
          {fresh > 0 && (
            <li>
              <Check size={18} aria-hidden /> {fresh === 1 ? 'ספק חדש אחד ייכנס' : `${fresh} ספקים חדשים ייכנסו`} לרשימת הספקים
            </li>
          )}
          <li>
            <Check size={18} aria-hidden /> כל חשבונית מקורית תישמר ליד ההוצאה שלה
          </li>
          {rest > 0 && (
            <li>
              <CircleAlert size={18} aria-hidden /> {papers(rest)} לא ייקלטו עכשיו ויחכו כאן לבדיקה
            </li>
          )}
        </ul>
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose} disabled={busy}>
          חזרה
        </button>
        <button className="btn btn--main" onClick={() => void onGo()} disabled={busy}>
          {busy ? 'קולט…' : rows.length === 1 ? 'קליטת ההוצאה לפרויקט' : one ? 'קליטת כל ההוצאות לפרויקט' : 'קליטת כל ההוצאות'}
        </button>
      </div>
    </Dialog>
  )
}

/* one document: the paper beside what was read from it */
function Check1({ r, rows, busy, act, save, setCategory, setWho, go, next, left, onClose }) {
  const { db, edit } = useStore(),
    options = useOptions(),
    { doc, d, dup } = r,
    e = doc.edits,
    fixed = doc.state === 'done' || r.level === 'skip',
    reads = doc.state === 'read' || (doc.state === 'failed' && e.net != null)
  const text = (n) => (n == null ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 2 }))
  const [gross, setGross] = useState(text(d.gross)),
    [vat, setVat] = useState(text(d.vat)),
    [no, setNo] = useState(d.invoice_no),
    [notes, setNotes] = useState(d.notes)
  useEffect(() => {
    setGross(text(d.gross))
    setVat(text(d.vat))
  }, [d.gross, d.vat])
  const i = rows.indexOf(r),
    before = rows[i - 1],
    after = rows[i + 1],
    s = db.bud_suppliers.find((x) => x.id === d.who)
  const saveGross = () => {
    const n = parseAmount(gross)
    if (n === null || n === d.gross) return setGross(text(d.gross))
    const rate = d.gross != null ? d.vat_rate : vatRateFor(d.date || '9999'),
      x = rate ? splitVat(n, 'incl', rate) : { net: n, vat: 0 }
    void save(doc, { net: x.net, vat: x.vat, gross: n })
  }
  const saveVat = () => {
    const n = vat.trim() === '' ? 0 : parseAmount(vat)
    if (n === null || n === d.vat || d.gross == null || Math.abs(n) > Math.abs(d.gross)) return setVat(text(d.vat))
    void save(doc, { net: round2(d.gross - n), vat: n, gross: d.gross })
  }
  const why = e.category_id === undefined && doc.reading?.category_why && doc.reading.category === options.categories.find((c) => c.id === d.category_id)?.name ? `לפי: ${doc.reading.category_why}` : undefined
  const error = (...k) => r.needs.filter((x) => k.includes(x)).map((x) => SAY[x])[0]
  const attach = async () => {
    const x = dup.e
    if (!(await edit('bud_expenses', [x.id], { doc_path: doc.doc_path, ...(!x.invoice_no && d.invoice_no && { invoice_no: d.invoice_no }), ...payChange(x, d) }, 'המסמך צורף להוצאה הרשומה'))) return
    if (await save(doc, { skip: true })) next()
  }
  const main = r.level === 'ok' || fixed ? null : dup || r.needs.length ? null : 'בדקתי, תקין'
  return (
    <Dialog title={nameOf(r, db) || 'מסמך'} onClose={onClose} wide>
      <div className="dialog__body duo">
        <Paper id={doc.doc_path} get={() => docBlob(doc.doc_path)} />
        <div className="duo__side">
          <div className="row duo__state">
            <State r={r} />
            <span className="muted small">{[KIND[d.kind], pagesText(doc.pages)].filter(Boolean).join(', ')}</span>
          </div>
          {!fixed && dup && (
            <div className="twin twin--in">
              <CopyX size={20} aria-hidden />
              <div className="grow">
                <b>{DUP[dup.why]}</b>
                <div>
                  {dup.e ? (
                    <ExpenseLine e={dup.e} />
                  ) : (
                    <button className="linkish" onClick={() => go(dup.row.doc.id)}>
                      {pagesText(dup.row.doc.pages)} בקליטה הזו, {moneyExact(dup.row.d.gross)}
                    </button>
                  )}
                </div>
              </div>
              <div className="twin__do">
                {dup.e && !dup.e.doc_path && (
                  <button className="btn btn--s btn--main" disabled={busy} onClick={() => void attach()}>
                    {payChange(dup.e, d).status ? 'לצרף ולסמן ששולמה' : 'לצרף אליה את המסמך'}
                  </button>
                )}
                <button className="btn btn--s" disabled={busy} onClick={() => void save(doc, { skip: true }).then((ok) => ok && next())}>
                  כפילות, לא לקלוט
                </button>
                <button className="btn btn--s" disabled={busy} onClick={() => void save(doc, { alone: true })}>
                  זו הוצאה אחרת
                </button>
              </div>
            </div>
          )}
          {!fixed && doc.state === 'failed' && (
            <div className="twin twin--in">
              <AlertTriangle size={20} aria-hidden />
              <span className="grow">{doc.error === 'off' ? 'קריאת חשבוניות עוד לא הופעלה בשרת.' : 'המסמך לא נקרא.'} אפשר לנסות שוב, או למלא את הסכום ידנית.</span>
              <button className="btn btn--s btn--main" disabled={busy} onClick={() => void act(() => retry([doc]))}>
                קריאה חוזרת
              </button>
            </div>
          )}
          {!fixed && r.cares.length > 0 && (
            <ul className="cares">
              {r.cares.map((k) => (
                <li key={k}>
                  <CircleAlert size={17} aria-hidden /> {k === 'unclear' && doc.reading?.unclear?.length ? `לא ברור במסמך: ${doc.reading.unclear.map((f) => UNCLEAR[f]).filter(Boolean).join(', ')}` : SAY[k]}
                  {k === 'place' && `: ${db.bud_projects.find((p) => p.id === d.home.id)?.name}`}
                  {k === 'sum' && `: כתוב ${moneyExact(doc.reading.net)} ועוד ${moneyExact(doc.reading.vat)} מע״מ, וסה״כ ${moneyExact(doc.reading.gross)}`}
                </li>
              ))}
            </ul>
          )}
          {doc.reading?.items?.length > 0 && (
            <section className="bought">
              <h3>על מה ההוצאה</h3>
              <ul>
                {doc.reading.items.map((x, n) => (
                  <li key={n}>
                    <span>{x.what}</span>
                    {x.sum != null && <b className="num">{moneyExact(x.sum)}</b>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <fieldset className="duo__form" disabled={fixed}>
            <Field label="ספק" wide error={error('who', 'supplier')}>
              <Picker
                label="ספק"
                placeholder={d.from.name ? `במסמך: ${d.from.name}` : 'בחירת ספק'}
                value={d.who}
                options={[...(d.who === 'new' || d.near.length ? [{ id: 'new', name: d.from.name, note: 'ספק חדש' }] : []), ...[...options.suppliers].sort((a, b) => d.near.some((n) => n.id === b.id) - d.near.some((n) => n.id === a.id))]}
                onPick={(who) => who && void setWho(r, who)}
                onCreate={async (name) => ((await save(doc, { who: 'new', from: { ...e.from, name } })) ? 'new' : null)}
              />
            </Field>
            {!fixed && r.needs.includes('who') && (
              <div className="wide near">
                {d.near.slice(0, 3).map((n) => (
                  <button key={n.id} type="button" className="btn btn--s" disabled={busy} onClick={() => void setWho(r, n.id)}>
                    זה {n.name}
                  </button>
                ))}
                {d.from.name && (
                  <button type="button" className="btn btn--s" disabled={busy} onClick={() => void setWho(r, 'new')}>
                    ספק חדש: {d.from.name}
                  </button>
                )}
              </div>
            )}
            {(d.from.vat_id || d.from.phone) && (
              <p className="small muted wide duo__from">
                {s ? 'במסמך' : 'יישמר עם הספק'}: {[d.from.vat_id && `ח״פ ${d.from.vat_id}`, d.from.phone && `טלפון ${d.from.phone}`].filter(Boolean).join(', ')}
              </p>
            )}
            <div className="field wide">
              <span>פרויקט</span>
              {fixed ? <b>{db.bud_projects.find((p) => p.id === (db.bud_expenses.find((x) => x.id === doc.id)?.project_id ?? d.project_id))?.name ?? ''}</b> : <Home r={r} save={save} />}
              {error('project') && (
                <small className="err" role="alert">
                  {error('project')}
                </small>
              )}
            </div>
            <Field label="קטגוריה" wide error={error('category')} hint={why}>
              <Picker label="קטגוריה" placeholder="בחירת קטגוריה" value={d.category_id} options={options.categories} onPick={(c) => void setCategory(r, c)} />
            </Field>
            {!fixed && d.kinds && (
              <div className="wide near">
                {d.kinds.map((k) => (
                  <button key={k} type="button" className="btn btn--s" disabled={busy} onClick={() => void setCategory(r, k)}>
                    {options.categories.find((c) => c.id === k)?.name}
                  </button>
                ))}
              </div>
            )}
            <Field label="סה״כ כולל מע״מ" error={error('amount', 'foreign')}>
              <AmountInput value={gross} onChange={setGross} label="סה״כ כולל מע״מ" onDone={(ok) => (ok ? saveGross() : setGross(text(d.gross)))} />
            </Field>
            <Field label={d.vat_rate ? `מע״מ ${d.vat_rate}%` : 'מע״מ'} hint={d.net != null ? `לפני מע״מ ${moneyExact(d.net)}` : undefined}>
              <AmountInput value={vat} onChange={setVat} label="מע״מ" onDone={(ok) => (ok ? saveVat() : setVat(text(d.vat)))} />
            </Field>
            <Field label="תאריך" error={error('date')}>
              <DateField value={d.date} onChange={(date) => void save(doc, { date: date ?? '' })} />
            </Field>
            {d.paid ? (
              <Field label="תאריך התשלום">
                <DateField value={d.paid_date} onChange={(x) => void save(doc, { paid: true, paid_date: x ?? '' })} />
              </Field>
            ) : (
              <Field label="מועד תשלום" hint={d.terms ? `חושב לפי ${d.terms}` : undefined}>
                <DateField value={d.due_date} onChange={(due_date) => void save(doc, { due_date: due_date ?? '' })} />
              </Field>
            )}
            <Field label="מספר חשבונית">
              <input className="input" value={no} onChange={(x) => setNo(x.target.value)} onBlur={() => no !== d.invoice_no && void save(doc, { invoice_no: no.trim() })} />
            </Field>
            <Field label="מצב">
              <Segments label="מצב" value={d.paid ? 'paid' : 'open'} onChange={(v) => void save(doc, { paid: v === 'paid' })} options={[['open', 'לתשלום'], ['paid', 'שולם']]} />
            </Field>
            <Field label="תיאור" wide>
              <input className="input" value={notes} onChange={(x) => setNotes(x.target.value)} onBlur={() => notes !== d.notes && void save(doc, { notes: notes.trim() })} />
            </Field>
          </fieldset>
          {!fixed && reads && (
            <div className="duo__more">
              {before && ['read', 'failed'].includes(before.doc.state) && (
                <button className="btn btn--s" disabled={busy} onClick={() => void act(() => join(before.doc, doc), 'העמודים חוברו, והמסמך נקרא שוב').then((ok) => ok && go(before.doc.id))}>
                  <FileStack size={16} aria-hidden /> המשך של המסמך הקודם
                </button>
              )}
              {doc.pages.length > 1 && (
                <button className="btn btn--s" disabled={busy} onClick={() => void act(() => divide(doc, newId), 'המסמך חולק, וכל עמוד נקרא בנפרד').then((ok) => ok && onClose())}>
                  <Scissors size={16} aria-hidden /> כל עמוד הוא חשבונית נפרדת
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="dialog__foot">
        {doc.state !== 'done' && (
          <button className="btn duo__skip" disabled={busy} onClick={() => void save(doc, { skip: !e.skip })}>
            {e.skip ? 'להחזיר לקליטה' : 'לא לקלוט'}
          </button>
        )}
        <span className="grow" />
        <button className="icon" aria-label="המסמך הקודם" disabled={!before} onClick={() => go(before.doc.id)}>
          <ChevronRight size={22} />
        </button>
        <span className="num muted duo__at">
          {i + 1} מתוך {rows.length}
        </span>
        <button className="icon" aria-label="המסמך הבא" disabled={!after} onClick={() => go(after.doc.id)}>
          <ChevronLeft size={22} />
        </button>
        <button
          className="btn btn--main"
          disabled={busy}
          onClick={async () => {
            if (main && !(await save(doc, { checked: true }))) return
            next()
          }}
        >
          {main ?? (left ? 'לבדיקה הבאה' : 'סיום')}
        </button>
      </div>
    </Dialog>
  )
}
