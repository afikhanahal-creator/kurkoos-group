import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, ChevronLeft, FilePlus2, FolderOpen, ScanText, Settings } from 'lucide-react'
import { Link, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { hasSupabase, supabase } from '../../lib/supabase.js'
import { useAuth } from '../../lib/useAuth.js'
import { DocumentRow } from './components/DocumentRow.jsx'
import { DocumentsBrowser } from './components/DocumentsBrowser.jsx'
import { OwnerEditor } from './components/OwnerEditor.jsx'
import { ScanReview } from './components/ScanReview.jsx'
import { ScanUpload } from './components/ScanUpload.jsx'
import { SettingsForm } from './components/SettingsForm.jsx'
import { TopBar } from './components/TopBar.jsx'
import { Button, buttonClass, Field } from './components/ui.jsx'
import { api, messageOf } from './lib/client.js'
import { useAssets } from './lib/files.js'
import { blankDoc, DOC_TYPES } from './lib/model.js'

/** Loads what a screen needs, then shows it. A failure says what happened and offers another try. */
function Load({ paths, title, children }) {
  const key = paths.join('\n')
  const [state, setState] = useState({})
  const load = useCallback(() => {
    let live = true
    setState({ key })
    Promise.all(key.split('\n').map((p) => api(p))).then((data) => live && setState({ key, data }), (error) => live && setState({ key, error: messageOf(error) }))
    return () => { live = false }
  }, [key])
  useEffect(load, [load])
  if (state.key === key && state.data) return children(...state.data)
  return (
    <>
      {title && <TopBar title={title} />}
      <main className="mx-auto max-w-xl px-4 py-12 text-center" role="status">
        {state.error ? (
          <>
            <p className="mb-5 text-lg text-bad">{state.error}</p>
            <Button onClick={load}>ניסיון נוסף</Button>
          </>
        ) : (
          <p className="text-soft">טוען</p>
        )}
      </main>
    </>
  )
}

function Home({ settings, recent }) {
  const { businessName, tagline, logoId } = settings.branding
  const pictures = useAssets(settings.branding)
  return (
    <main className="mx-auto max-w-4xl px-4 pt-4 pb-16 sm:px-6 sm:pt-8">
      <a href="/admin" className="mb-4 inline-flex min-h-11 items-center gap-1.5 font-semibold text-steel hover:underline">
        <ArrowRight className="size-5" aria-hidden />
        למערכת הניהול של קבוצת קורקוס
      </a>
      <header className="mb-6 flex items-center justify-between gap-4 sm:mb-9">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-navy sm:text-3xl">הצעות מחיר</h1>
          <p className="truncate text-soft">{[businessName, tagline].filter(Boolean).join(', ')}</p>
        </div>
        {logoId && pictures[logoId] && <img src={pictures[logoId]} alt="" className="h-16 w-auto max-w-32 object-contain mix-blend-multiply sm:h-20" />}
      </header>

      <nav aria-label="פעולות ראשיות" className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <Link to="/documents/new" className="flex min-h-32 items-center gap-5 rounded-2xl bg-navy p-6 text-white transition-colors hover:bg-navy-deep sm:min-h-44 sm:flex-col sm:items-start sm:justify-between">
          <FilePlus2 className="size-11 shrink-0" strokeWidth={1.6} aria-hidden />
          <span>
            <span className="block text-2xl font-bold">הצעת מחיר חדשה</span>
            <span className="text-white/80">ממלאים פרטים ועבודות, ושולחים</span>
          </span>
        </Link>
        <Link to="/scan" className="flex min-h-32 items-center gap-5 rounded-2xl bg-steel p-6 text-white transition-colors hover:bg-steel-deep sm:min-h-44 sm:flex-col sm:items-start sm:justify-between">
          <ScanText className="size-11 shrink-0" strokeWidth={1.6} aria-hidden />
          <span>
            <span className="block text-2xl font-bold">סריקת מסמך בכתב יד</span>
            <span className="text-white/90">מצלמים את הדף ומקבלים הצעה מוכנה לעריכה</span>
          </span>
        </Link>
        {[
          { to: '/documents', label: 'המסמכים שלי', Icon: FolderOpen },
          { to: '/settings', label: 'הגדרות העסק והמיתוג', Icon: Settings },
        ].map(({ to, label, Icon }) => (
          <Link key={to} to={to} className="panel flex min-h-20 items-center gap-4 px-6 text-lg font-bold text-navy transition-colors hover:border-navy">
            <Icon className="size-7 shrink-0 text-steel" strokeWidth={1.7} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>

      <section className="mt-9" aria-labelledby="recent">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 id="recent" className="text-xl font-bold">מסמכים אחרונים</h2>
          {recent.length > 0 && (
            <Link to="/documents" className="inline-flex min-h-11 items-center font-semibold text-steel hover:underline">
              לכל המסמכים
              <ChevronLeft className="size-5" aria-hidden />
            </Link>
          )}
        </div>
        {recent.length ? (
          <ul className="panel divide-y divide-rule overflow-hidden">
            {recent.map((doc) => (
              <li key={doc.id}><DocumentRow doc={doc} /></li>
            ))}
          </ul>
        ) : (
          <p className="panel px-6 py-8 text-center text-soft">עוד אין מסמכים. ההצעה הראשונה תופיע כאן.</p>
        )}
      </section>
    </main>
  )
}

function NewDocument() {
  const [params] = useSearchParams()
  const type = params.get('type') === 'work_account' ? 'work_account' : 'quote'
  return (
    <Load key={type} paths={['/settings']} title={DOC_TYPES[type].newLabel}>
      {(settings) => <OwnerEditor doc={null} type={type} blank={blankDoc(settings, type)} branding={settings.branding} heading={DOC_TYPES[type].newLabel} />}
    </Load>
  )
}

function EditDocument() {
  const { id } = useParams()
  return (
    <Load key={id} paths={[`/documents/${id}`]} title="עריכת מסמך">
      {(doc) => <OwnerEditor doc={doc} type={doc.type} blank={doc.data} branding={doc.branding} heading="" />}
    </Load>
  )
}

function Review() {
  const { id } = useParams()
  return (
    <Load key={id} paths={[`/scans/${id}`, '/settings']} title="סריקת כתב יד">
      {(scan, settings) =>
        scan.documentId ? (
          <>
            <TopBar title="סריקת כתב יד" />
            <main className="mx-auto max-w-xl px-4 py-12 text-center">
              <p className="mb-5 text-lg">מהסריקה הזו כבר נוצר מסמך.</p>
              <Link to={`/documents/${scan.documentId}`} className={buttonClass('primary')}>פתיחת המסמך</Link>
            </main>
          </>
        ) : (
          <ScanReview scan={scan} settings={settings} ocrReady={scan.ocrReady} />
        )
      }
    </Load>
  )
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <h1 className="text-2xl font-bold text-navy">הצעות מחיר</h1>
      <p className="mt-1 mb-6 text-soft">נכנסים עם אותו משתמש של מערכת הניהול של קבוצת קורקוס.</p>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError('')
          const { error: failed } = await supabase.auth.signInWithPassword({ email, password })
          if (failed) setError(failed.status === 400 ? 'האימייל או הסיסמה אינם נכונים.' : 'הכניסה לא הצליחה. אפשר לנסות שוב.')
          setBusy(false)
        }}
      >
        <Field label="אימייל">
          <input className="input text-left" dir="ltr" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="סיסמה">
          <input className="input text-left" dir="ltr" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <p role="alert" className="font-semibold text-bad">{error}</p>}
        <Button type="submit" busy={busy} className="w-full">כניסה</Button>
      </form>
    </main>
  )
}

const Message = ({ children }) => <main className="mx-auto max-w-xl px-4 py-16 text-center text-lg" role="status">{children}</main>

export default function QuotesApp() {
  const session = useAuth()
  const { pathname } = useLocation()
  // A new screen starts at its top. The braces matter: in new browsers scrollTo returns a promise.
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const user = session?.user?.id
  const [staff, setStaff] = useState({})
  useEffect(() => {
    if (!user) return
    // The server checks this on every call; here it only decides what to show.
    supabase.rpc('is_site_staff').then(({ data, error }) => setStaff({ user, ok: !!error || data === true }))
  }, [user])
  if (!hasSupabase) return <Message>המערכת לא מחוברת למסד הנתונים.</Message>
  if (session === undefined) return <Message>טוען</Message>
  if (!session) return <SignIn />
  if (staff.user !== user) return <Message>טוען</Message>
  if (!staff.ok) return <Message>לחשבון הזה אין הרשאה להצעות המחיר. מנהל האתר יכול להוסיף אותו לרשימת הצוות.</Message>
  return (
    <Routes>
      <Route index element={<Load paths={['/settings', '/documents?limit=5']}>{(settings, recent) => <Home settings={settings} recent={recent} />}</Load>} />
      <Route
        path="documents"
        element={
          <Load paths={['/documents']} title="המסמכים שלי">
            {(docs) => (
              <>
                <TopBar title="המסמכים שלי" />
                <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6"><DocumentsBrowser initial={docs} /></main>
              </>
            )}
          </Load>
        }
      />
      <Route path="documents/new" element={<NewDocument />} />
      <Route path="documents/:id" element={<EditDocument />} />
      <Route
        path="scan"
        element={
          <Load paths={['/scans']} title="סריקת כתב יד">
            {({ ocrReady, open }) => (
              <>
                <TopBar title="סריקת כתב יד" />
                <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6"><ScanUpload ocrReady={ocrReady} open={open} /></main>
              </>
            )}
          </Load>
        }
      />
      <Route path="scan/:id" element={<Review />} />
      <Route path="settings" element={<Load paths={['/settings']} title="הגדרות העסק והמיתוג">{(settings) => <SettingsForm initial={settings} />}</Load>} />
      <Route path="*" element={<Message><p className="mb-5">העמוד לא נמצא.</p><Link to="/" className={buttonClass('primary')}>למסך הראשי</Link></Message>} />
    </Routes>
  )
}
