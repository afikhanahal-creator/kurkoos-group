import { Camera, Check, CircleDashed, FileText, Layers, ScanText, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ProjectPick } from '../components/ProjectPick.jsx'
import { Empty, Segments } from '../components/Ui.jsx'
import { explain, intakes } from '../lib/backend.js'
import { FAULT, take, useRun } from '../lib/intakeRun.js'
import { Link } from '../lib/nav.jsx'
import { newId, useStore } from '../lib/store.jsx'

const TYPES = 'application/pdf,image/jpeg,image/png,image/webp'
const size = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`)
export const when = (t) => new Date(t).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const filesText = (files) => (files.length === 1 ? files[0].name : `${files[0]?.name ?? ''} ועוד ${files.length - 1}`)

/* what went wrong, with the file it happened to */
export const faultOf = (e) => (FAULT[e?.code] ? `${e.name ? `${e.name}: ` : ''}${FAULT[e.code]}` : explain(e))

/* choosing the papers: files, several at once, or the camera again and again. Nothing starts before the button */
export function DropPapers({ onGo, busy, ask, project: first = '', go = 'התחלת הסריקה', title = 'כל החשבוניות, בפעם אחת', text = 'העלו PDF אחד עם כל הסריקות, או כמה קבצים ותמונות יחד. כל חשבונית תיקרא בנפרד.' }) {
  const [files, setFiles] = useState([]),
    [over, setOver] = useState(false),
    [project, setProject] = useState(first),
    [each, setEach] = useState('each'),
    pick = useRef(null),
    cam = useRef(null)
  const put = (list) => setFiles((had) => [...had, ...[...list].filter((f) => !had.some((h) => h.name === f.name && h.size === f.size && h.lastModified === f.lastModified))])
  const input = (ref, rest) => (
    <input
      ref={ref}
      type="file"
      className="sr"
      tabIndex={-1}
      aria-hidden
      {...rest}
      onChange={(e) => {
        put(e.target.files)
        e.target.value = ''
      }}
    />
  )
  return (
    <section
      className={`drop${over ? ' is-over' : ''}`}
      aria-label="העלאת חשבוניות"
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        put(e.dataTransfer.files)
      }}
    >
      {input(pick, { accept: TYPES, multiple: true })}
      {input(cam, { accept: 'image/*', capture: 'environment' })}
      {!files.length ? (
        <>
          <span className="drop__icon">
            <Layers size={30} aria-hidden />
          </span>
          <h2>{title}</h2>
          <p>{text}</p>
        </>
      ) : (
        <ul className="drop__files">
          {files.map((f, i) => (
            <li key={`${f.name}${f.lastModified}${i}`}>
              <FileText size={18} aria-hidden />
              <bdi className="clip">{f.name}</bdi>
              <span className="muted small num">{size(f.size)}</span>
              <button type="button" className="icon" aria-label={`הסרת ${f.name}`} onClick={() => setFiles(files.filter((x) => x !== f))}>
                <X size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {ask && files.length > 0 && (
        <div className="drop__where">
          <h3 id="where">לאיזה פרויקט שייכים המסמכים?</h3>
          <ProjectPick labelledby="where" value={project} onChange={setProject} disabled={busy} />
          {files.some((f) => /pdf$/i.test(f.type || f.name)) && (
            <div className="drop__each">
              <h3>איך בנוי הקובץ?</h3>
              <Segments label="איך בנוי הקובץ" value={each} onChange={setEach} options={[['each', 'כל עמוד הוא הוצאה'], ['guess', 'יש חשבוניות של כמה עמודים']]} />
              <small>{each === 'each' ? 'כל עמוד ייקרא בנפרד ויהפוך להוצאה משלו. עמודים ריקים מדולגים.' : 'המערכת תזהה אילו עמודים שייכים לאותה חשבונית.'}</small>
            </div>
          )}
        </div>
      )}
      <div className="drop__do">
        {files.length > 0 && (
          <button type="button" className="btn btn--main" disabled={busy || (ask && !project)} onClick={() => void onGo(files, project, each === 'each')}>
            <ScanText size={19} aria-hidden /> {ask && !project ? 'בחרו פרויקט כדי להתחיל' : go}
          </button>
        )}
        <button type="button" className={files.length ? 'btn' : 'btn btn--main'} disabled={busy} onClick={() => pick.current.click()}>
          <Upload size={19} aria-hidden /> {files.length ? 'עוד קבצים' : 'בחירת קבצים'}
        </button>
        <button type="button" className="btn drop__cam" disabled={busy} onClick={() => cam.current.click()}>
          <Camera size={19} aria-hidden /> {files.length ? 'עוד צילום' : 'צילום'}
        </button>
      </div>
      <small className="muted">PDF, JPG, PNG או WebP. עד 300 עמודים בפעם אחת. שום הוצאה לא נרשמת לפני שתאשרו.</small>
    </section>
  )
}

const PHASE = { open: 'פותח את הקבצים', split: 'מזהה איפה מתחילה כל חשבונית', store: 'מפריד ושומר כל חשבונית', read: 'קורא את החשבוניות' }
export function Progress({ phase, done, total }) {
  return (
    <div className="run" role="status">
      <div className="run__top">
        <ScanText size={20} className="docread__scan" aria-hidden />
        <b>{PHASE[phase]}</b>
        {total > 1 && (
          <span className="num">
            {Math.min(done, total)} מתוך {total}
          </span>
        )}
      </div>
      <div className="run__track">
        <i style={{ transform: `scaleX(${total ? Math.min(1, done / total) : 0})` }} />
      </div>
    </div>
  )
}

export default function Intake() {
  const { db, toast } = useStore(),
    { job } = useRun(),
    go = useNavigate(),
    [search] = useSearchParams(),
    project = search.get('project'),
    [list, setList] = useState(null),
    [problem, setProblem] = useState(''),
    running = job && job.phase !== 'done'
  useEffect(() => {
    intakes().then(setList, (e) => setProblem(explain(e)))
  }, [job?.phase])
  const start = async (files, where, each) => {
    try {
      await take(files, { newId, each, project: where === 'mixed' ? null : where, start: (id) => go(`/intake/${id}`) })
    } catch (e) {
      toast(faultOf(e), { bad: true })
    }
  }
  const names = new Map(db.bud_projects.map((p) => [p.id, p.name])),
    of = new Map(db.bud_expenses.map((e) => [e.id, e.project_id]))
  const where = (t) => {
    const at = new Set(t.docs.filter((d) => d.state === 'done').map((d) => of.get(d.id)).filter(Boolean))
    return at.size > 1 ? `${at.size} פרויקטים` : names.get([...at][0] ?? t.project_id)
  }
  return (
    <div className="stack">
      <header className="head" style={{ margin: 0 }}>
        <div>
          <h1>קליטת חשבוניות חכמה</h1>
          <p className="muted">מעלים, בוחרים פרויקט, בודקים מה נקרא ומאשרים.</p>
        </div>
      </header>
      {running ? <Progress {...job} /> : !problem && <DropPapers ask project={db.bud_projects.some((p) => p.id === project && p.status === 'active') ? project : ''} onGo={start} />}
      {running && job.phase !== 'open' && (
        <Link className="btn" href={`/intake/${job.id}`} style={{ justifySelf: 'start' }}>
          לקליטה שרצה עכשיו
        </Link>
      )}
      {problem && <p className="notice">{problem}</p>}
      {list && (
        <section className={list.length ? 'sheet' : 'sheet sheet--bare'}>
          <div className="sheet__head">
            <h2>קליטות קודמות</h2>
          </div>
          {list.length ? (
            <ul className="list takes">
              {list.map((t) => {
                const docs = t.docs.filter((d) => d.state !== 'joined'),
                  done = docs.filter((d) => d.state === 'done').length,
                  left = docs.filter((d) => d.state !== 'done' && !d.edits?.skip).length,
                  ended = t.status === 'done' || (docs.length > 0 && !left)
                return (
                  <li key={t.id}>
                    <Link href={`/intake/${t.id}`}>
                      <span className="takes__name">
                        <b>
                          <bdi>{filesText(t.files)}</bdi>
                        </b>
                        <small className="muted">
                          <span className="num">{when(t.created_at)}</span>
                          {t.actor && (
                            <>
                              , <bdi>{t.actor.split('@')[0]}</bdi>
                            </>
                          )}
                        </small>
                      </span>
                      <span className="takes__n">
                        {docs.length === 1 ? 'מסמך אחד' : `${docs.length} מסמכים`}, {t.pages === 1 ? 'עמוד אחד' : `${t.pages} עמודים`}
                        {where(t) && <small className="muted">{where(t)}</small>}
                      </span>
                      {ended ? (
                        <span className="state state--good">
                          <Check size={15} aria-hidden /> {done === 1 ? 'אחד נקלט' : `${done} נקלטו`}
                        </span>
                      ) : (
                        <span className="state state--near">
                          <CircleDashed size={15} aria-hidden /> {(left || t.pages) === 1 ? 'אחד מחכה' : `${left || t.pages} מחכים`}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <Empty title="עוד לא הועלו חשבוניות">
              <p>כל קליטה תישמר כאן, עם המסמכים המקוריים.</p>
            </Empty>
          )}
        </section>
      )}
    </div>
  )
}
