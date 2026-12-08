/* Quotes and work accounts (הצעות מחיר וחשבונות עבודה), merged from the HYW Smart Quote app on 2026-12-08.
   Staff screens: /admin/quotes/... (signed in, site staff only; the server checks it on every call).
   Customer screen: /q/<token> (a share link, no sign-in).
   It is its own page of the site (quotes-app.html), like the finance system, so it loads none of the public site's code. */
import { ChevronLeft, FilePlus2, FolderOpen, LoaderCircle, ScanText, Settings } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../lib/useAuth.js'
import { get, messageOf } from './lib/client.js'
import { blankDoc, DOC_TYPES } from './lib/model.js'
import { Q } from './lib/paths.js'
import { DocumentRow } from './components/document-row.jsx'
import { DocumentsBrowser } from './components/documents-browser.jsx'
import { OwnerEditor } from './components/owner-editor.jsx'
import { ScanReview } from './components/scan-review.jsx'
import { ScanUpload } from './components/scan-upload.jsx'
import { SettingsForm } from './components/settings-form.jsx'
import { SharedEditor } from './components/shared-editor.jsx'
import { SharedView } from './components/shared-view.jsx'
import { StoredImage } from './components/stored-image.jsx'
import { TopBar } from './components/top-bar.jsx'
import { Button, buttonClass, Field, Toaster } from './components/ui.jsx'
import { UnlockForm } from './components/unlock-form.jsx'
import './quotes.css'

/** Loads what a screen needs, and shows a plain message while it waits or when it fails. */
function useLoad(load, deps) {
  const [state, setState] = useState({ data: null, error: null })
  useEffect(() => {
    let current = true
    setState({ data: null, error: null })
    load().then(
      (data) => current && setState({ data, error: null }),
      (error) => current && setState({ data: null, error }),
    )
    return () => {
      current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

function Waiting() {
  return (
    <main className="grid min-h-dvh place-items-center text-soft" role="status">
      <span className="flex items-center gap-2">
        <LoaderCircle className="spin size-6" aria-hidden />
        טוען
      </span>
    </main>
  )
}

function Problem({ error, title = 'משהו השתבש' }) {
  const notFound = error?.status === 404
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-bold text-navy">{notFound ? 'הדף לא נמצא' : title}</h1>
      <p className="mt-2 mb-6 text-soft">{notFound ? 'ייתכן שהמסמך נמחק או שהקישור בוטל.' : messageOf(error)}</p>
      {!notFound && <Button onClick={() => window.location.reload()}>ניסיון נוסף</Button>}
    </main>
  )
}

// ---- Staff screens ---------------------------------------------------------------------------------------------------

function Home() {
  const { data, error } = useLoad(() => get('home'), [])
  if (error) return <Problem error={error} />
  if (!data) return <Waiting />
  const { businessName, tagline, logoId } = data.settings.branding
  const recent = data.recent
  return (
    <main className="mx-auto max-w-4xl px-4 pt-6 pb-16 sm:px-6 sm:pt-12">
      <a href="/admin" className="mb-4 inline-flex min-h-11 items-center gap-1 font-semibold text-steel hover:underline">
        <ChevronLeft className="size-5 rotate-180" aria-hidden />
        לניהול האתר
      </a>
      <header className="mb-6 flex items-center justify-between gap-4 sm:mb-9">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold text-navy sm:text-3xl">הצעות מחיר</h1>
          <p className="text-soft">{[businessName, tagline].filter(Boolean).join(' · ')}</p>
        </div>
        {logoId && <StoredImage id={logoId} className="h-16 w-auto max-w-32 object-contain mix-blend-multiply sm:h-20" />}
      </header>

      <nav aria-label="פעולות ראשיות" className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <Link
          to={Q('/documents/new')}
          className="group flex min-h-32 items-center gap-5 rounded-2xl bg-navy p-6 text-white transition-colors hover:bg-navy-deep sm:min-h-44 sm:flex-col sm:items-start sm:justify-between"
        >
          <FilePlus2 className="size-11 shrink-0" strokeWidth={1.6} aria-hidden />
          <span>
            <span className="block text-2xl font-bold">הצעת מחיר חדשה</span>
            <span className="text-white/80">ממלאים פרטים ועבודות, ושולחים</span>
          </span>
        </Link>
        <Link
          to={Q('/scan')}
          className="group flex min-h-32 items-center gap-5 rounded-2xl bg-steel p-6 text-white transition-colors hover:bg-[#105572] sm:min-h-44 sm:flex-col sm:items-start sm:justify-between"
        >
          <ScanText className="size-11 shrink-0" strokeWidth={1.6} aria-hidden />
          <span>
            <span className="block text-2xl font-bold">סריקת מסמך בכתב יד</span>
            <span className="text-white/90">מצלמים את הדף ומקבלים הצעה מוכנה לעריכה</span>
          </span>
        </Link>
        {[
          { to: Q('/documents'), label: 'המסמכים', Icon: FolderOpen },
          { to: Q('/settings'), label: 'פרטי החברה והמיתוג', Icon: Settings },
        ].map(({ to, label, Icon }) => (
          <Link
            key={to}
            to={to}
            className="panel flex min-h-20 items-center gap-4 px-6 text-lg font-bold text-navy transition-colors hover:border-navy"
          >
            <Icon className="size-7 shrink-0 text-steel" strokeWidth={1.7} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>

      <section className="mt-9" aria-labelledby="recent">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 id="recent" className="text-xl font-bold">
            מסמכים אחרונים
          </h2>
          {recent.length > 0 && (
            <Link to={Q('/documents')} className="inline-flex min-h-11 items-center font-semibold text-steel hover:underline">
              לכל המסמכים
              <ChevronLeft className="size-5" aria-hidden />
            </Link>
          )}
        </div>
        {recent.length ? (
          <ul className="panel divide-y divide-rule overflow-hidden">
            {recent.map((doc) => (
              <li key={doc.id}>
                <DocumentRow doc={doc} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel px-6 py-8 text-center text-soft">עוד אין מסמכים. ההצעה הראשונה תופיע כאן.</p>
        )}
      </section>
    </main>
  )
}

function Documents() {
  const { data, error } = useLoad(() => get('documents'), [])
  return (
    <>
      <TopBar title="המסמכים" />
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        {error ? (
          <p className="text-bad">{messageOf(error)}</p>
        ) : data ? (
          <DocumentsBrowser initial={data} />
        ) : (
          <p className="text-soft">טוען</p>
        )}
      </main>
    </>
  )
}

function NewDocument() {
  const [params] = useSearchParams()
  const type = params.get('type') === 'work_account' ? 'work_account' : 'quote'
  const { data, error } = useLoad(() => get('settings'), [])
  if (error) return <Problem error={error} />
  if (!data) return <Waiting />
  return (
    <OwnerEditor
      key={type}
      doc={null}
      type={type}
      blank={blankDoc(data.settings, type)}
      branding={data.settings.branding}
      heading={DOC_TYPES[type].newLabel}
    />
  )
}

function Document() {
  const { id } = useParams()
  const location = useLocation()
  const { data, error } = useLoad(() => get('document', { id }), [id, location.key])
  if (error) return <Problem error={error} />
  if (!data) return <Waiting />
  return <OwnerEditor key={data.id} doc={data} type={data.type} blank={data.data} branding={data.branding} heading="" />
}

function Scan() {
  const { data, error } = useLoad(() => get('open-scans'), [])
  return (
    <>
      <TopBar title="סריקת כתב יד" />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
        {error ? (
          <p className="text-bad">{messageOf(error)}</p>
        ) : data ? (
          <ScanUpload ocrReady={data.ocrReady} open={data.open} />
        ) : (
          <p className="text-soft">טוען</p>
        )}
      </main>
    </>
  )
}

function ScanPage() {
  const { id } = useParams()
  const { data, error } = useLoad(async () => {
    const [scan, { settings, ocrReady }] = await Promise.all([get('scan', { id }), get('settings')])
    return { scan, settings, ocrReady }
  }, [id])
  if (error) return <Problem error={error} />
  if (!data) return <Waiting />
  if (data.scan.documentId) return <Navigate replace to={Q(`/documents/${data.scan.documentId}`)} />
  if (!data.scan.pages.length) return <Navigate replace to={Q('/scan')} />
  return <ScanReview scan={data.scan} settings={data.settings} ocrReady={data.ocrReady} />
}

function SettingsPage() {
  const { data, error } = useLoad(() => get('settings'), [])
  if (error) return <Problem error={error} />
  if (!data) return <Waiting />
  return <SettingsForm initial={data.settings} />
}

function SignIn({ notStaff = false }) {
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState(notStaff ? 'אין גישה: צריך להתחבר מחדש, או שהחשבון אינו ברשימת צוות האתר.' : '')
  const [busy, setBusy] = useState(false)
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <h1 className="text-2xl font-bold text-navy">הצעות מחיר · קבוצת קורקוס</h1>
      <p className="mt-1 mb-6 text-soft">כניסה עם החשבון של ניהול האתר.</p>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!supabase) return setError('החיבור למערכת לא הוגדר.')
          setBusy(true)
          setError('')
          const { error: failed } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password })
          if (failed) setError('הדוא״ל או הסיסמה אינם נכונים.')
          setBusy(false)
        }}
      >
        <Field label="דוא״ל">
          <input
            className="input text-left"
            dir="ltr"
            type="email"
            autoComplete="username"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </Field>
        <Field label="סיסמה">
          <input
            className="input text-left"
            dir="ltr"
            type="password"
            autoComplete="current-password"
            required
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </Field>
        {error && (
          <p role="alert" className="font-semibold text-bad">
            {error}
          </p>
        )}
        <Button type="submit" busy={busy} className="w-full">
          כניסה
        </Button>
        <a href="/admin" className={buttonClass('quiet', 'w-full')}>
          לניהול האתר
        </a>
      </form>
    </main>
  )
}

function Staff() {
  const session = useAuth()
  const [refused, setRefused] = useState(false)
  useEffect(() => {
    const out = () => setRefused(true)
    window.addEventListener('quotes:signed-out', out)
    return () => window.removeEventListener('quotes:signed-out', out)
  }, [])
  useEffect(() => setRefused(false), [session?.user?.id])
  if (session === undefined) return <Waiting />
  if (session === null) return <SignIn />
  if (refused) return <SignIn notStaff />
  return (
    <Routes>
      <Route path={Q()} element={<Home />} />
      <Route path={Q('/documents')} element={<Documents />} />
      <Route path={Q('/documents/new')} element={<NewDocument />} />
      <Route path={Q('/documents/:id')} element={<Document />} />
      <Route path={Q('/scan')} element={<Scan />} />
      <Route path={Q('/scan/:id')} element={<ScanPage />} />
      <Route path={Q('/settings')} element={<SettingsPage />} />
      <Route path="*" element={<Navigate replace to={Q()} />} />
    </Routes>
  )
}

// ---- Customer screen -------------------------------------------------------------------------------------------------

function Shared() {
  const { token } = useParams()
  const { data, error } = useLoad(() => get('shared', { token }), [token])
  useEffect(() => {
    if (data?.title) document.title = data.title
  }, [data])
  if (error) return <Problem error={error} />
  if (!data) return <Waiting />
  if (data.locked) return <UnlockForm token={token} />
  return data.permission === 'edit' ? (
    <SharedEditor
      token={token}
      title={data.title}
      number={data.number}
      rev={data.rev}
      data={data.data}
      branding={data.branding}
      assets={data.assets}
    />
  ) : (
    <SharedView
      token={token}
      title={data.title}
      view={{ number: data.number, data: data.data, branding: data.branding, assets: data.assets }}
    />
  )
}

export default function QuotesApp() {
  useEffect(() => {
    document.documentElement.lang = 'he'
    document.documentElement.dir = 'rtl'
  }, [])
  return (
    <div className="min-h-dvh bg-ground text-ink">
      <Routes>
        <Route path="/q/:token" element={<Shared />} />
        <Route path="*" element={<Staff />} />
      </Routes>
      <Toaster />
    </div>
  )
}
