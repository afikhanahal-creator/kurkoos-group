import { useMemo, useState } from 'react'
import { useFinance } from './FinanceApp.jsx'
import Select from './Select.jsx'
import { Icon, UploadZone } from './ui.jsx'

/* "העלאת מסמכים" with one company and one category for every file in the upload (owner, 2026-12-16: many receipts of
   one company at once, catalogued safely). Both are optional; what is chosen wins over what the reading suggests, and
   the reading still checks the paper: a document whose printed recipient is another company is flagged on the document
   (server/finance/uploadChoice.js), never moved silently. The choice lives only while the window is open. */
export default function UploadAssign({ onDone }) {
  const { businesses = [], categories = [], projects = [] } = useFinance()
  const [open, setOpen] = useState(false)
  const [waiting, setWaiting] = useState(0)   // files picked, not uploaded yet
  const [biz, setBiz] = useState('')
  const [cat, setCat] = useState('')
  const [proj, setProj] = useState('')
  const live = (l) => l.filter((x) => x.active !== false && !x.archived_at)
  const companies = useMemo(() => live(businesses).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.name).localeCompare(String(b.name), 'he')), [businesses])
  const cats = useMemo(() => live(categories).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'he')), [categories])
  const projs = useMemo(() => live(projects).filter((p) => p.business_id === biz), [projects, biz])
  const company = companies.find((b) => b.id === biz)
  const category = cats.find((c) => c.id === cat)
  const project = projs.find((p) => p.id === proj)
  const label = [company?.name, project?.name, category?.name].filter(Boolean).join(' · ')
  const clear = () => { setBiz(''); setCat(''); setProj('') }

  return (
    <div className="fin-upas">
      <section className={`fin-upas__box ${label ? 'is-set' : ''}`} aria-label="שיוך לכל הקבצים">
        <button type="button" className="fin-upas__head" aria-expanded={open || !!label} onClick={() => setOpen((v) => !v)}>
          <span className="fin-upas__icon"><Icon name={label ? 'check' : 'tag'} size={18} /></span>
          <span className="fin-upas__title">
            <strong>{label ? 'כל הקבצים בהעלאה הזו ישויכו ל:' : 'שיוך אחד לכל הקבצים'}</strong>
            <small>{label ? <bdi>{label}</bdi> : waiting ? 'אפשר לבחור עכשיו, לפני ההעלאה. בלי בחירה, כל מסמך ישויך לפי מה שכתוב בו' : 'לא חובה. מתאים כשמעלים הרבה קבלות של אותה חברה'}</small>
          </span>
          {!label && <span className={`fin-upas__chev ${open ? "is-open" : ""}`}><Icon name="chev" size={18} /></span>}
        </button>
        {(open || label) && (
          <div className="fin-upas__body">
            <label className="fin-upas__field"><span>חברה</span>
              <Select className="fin-select" value={biz} onChange={(e) => { setBiz(e.target.value); setProj('') }} aria-label="חברה לכל הקבצים">
                <option value="">לפי המסמך (זיהוי אוטומטי)</option>
                {companies.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </label>
            {biz && projs.length > 0 && (
              <label className="fin-upas__field"><span>פרויקט</span>
                <Select className="fin-select" value={proj} onChange={(e) => setProj(e.target.value)} aria-label="פרויקט לכל הקבצים">
                  <option value="">בלי פרויקט</option>
                  {projs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </label>
            )}
            <label className="fin-upas__field"><span>קטגוריה</span>
              <Select className="fin-select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="קטגוריה לכל הקבצים" searchable={cats.length > 8}>
                <option value="">לפי המסמך (זיהוי אוטומטי)</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </label>
            {label && (
              <p className="fin-upas__note">
                <Icon name="shield" size={15} />
                <span>הבחירה גוברת על הזיהוי האוטומטי. מסמך שמופיעה עליו חברה אחרת יקבל אזהרה, כדי שתבדקו אותו לפני האישור.</span>
                <button type="button" className="fin-link" onClick={clear}>ביטול השיוך</button>
              </p>
            )}
          </div>
        )}
      </section>
      <UploadZone hold businessId={biz || undefined} projectId={proj || undefined} categoryId={cat || undefined} assignedTo={label} onDone={onDone} onQueue={(n) => { setWaiting(n); if (n) setOpen(true) }} />
    </div>
  )
}
