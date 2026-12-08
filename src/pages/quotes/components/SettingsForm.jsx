import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, messageOf, saveToDevice } from '../lib/client.js'
import { newLine, todayIso } from '../lib/model.js'
import { backupFile } from '../lib/backup.js'
import { useAssets } from '../lib/files.js'
import { BrandFields } from './BrandFields.jsx'
import { VatPicker } from './DocForm.jsx'
import { DocPreview } from './DocPreview.jsx'
import { TopBar } from './TopBar.jsx'
import { Button, Field, GrowingTextarea, toast } from './ui.jsx'

const sample = (s) => ({
  title: s.defaultTitle || 'הצעת מחיר',
  date: todayIso(),
  clientName: 'לקוח לדוגמה',
  clientPhone: '',
  projectAddress: '',
  subject: 'כך ייראו המסמכים החדשים',
  lines: [
    { ...newLine('heading', 'נקודות חשמל'), id: 'a' },
    { ...newLine('item', 'נקודת חשמל לדוגמה'), id: 'b', qty: 4, price: 250 },
    { ...newLine('item', 'שקע לדוגמה'), id: 'c', qty: 2, price: 180 },
  ],
  vatMode: s.vatMode,
  vatRate: s.vatRate,
  notes: '',
  paymentTerms: s.paymentTerms,
  showSignature: true,
})

export function SettingsForm({ initial }) {
  const [saved, setSaved] = useState(initial)
  const [settings, setSettings] = useState(initial)
  const [busy, setBusy] = useState('')
  const dirty = JSON.stringify(saved) !== JSON.stringify(settings)
  const set = (change) => setSettings((s) => ({ ...s, ...change }))
  const brand = (change) => setSettings((s) => ({ ...s, branding: { ...s.branding, ...change } }))
  const b = settings.branding
  const assets = useAssets(b)

  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = async () => {
    setBusy('save')
    try {
      await api('/settings', 'PUT', settings)
      setSaved(settings)
      toast('הפרטים נשמרו. הם יופיעו בכל מסמך חדש.')
    } catch (error) {
      toast(messageOf(error), { bad: true })
    } finally {
      setBusy('')
    }
  }

  const saveButton = (
    <Button busy={busy === 'save'} disabled={!dirty} onClick={save}>
      {dirty ? 'שמירת השינויים' : 'הכול שמור'}
    </Button>
  )

  return (
    <>
      <TopBar title="הגדרות העסק והמיתוג">
        <div className="hidden sm:block">{saveButton}</div>
      </TopBar>
      <main className="mx-auto max-w-7xl gap-8 px-4 pt-5 pb-28 sm:px-6 lg:grid lg:grid-cols-2">
        <div className="space-y-5">
          <BrandFields value={b} onChange={brand} />

          <section className="panel space-y-4 p-5">
            <h2 className="text-xl font-bold">ברירות מחדל להצעה חדשה</h2>
            <Field label="כותרת המסמך">
              <input className="input" maxLength={120} value={settings.defaultTitle} onChange={(e) => set({ defaultTitle: e.target.value })} />
            </Field>
            <Field label="תנאי תשלום קבועים" hint="אפשר לשנות אותם בכל הצעה בנפרד.">
              <GrowingTextarea className="min-h-24" maxLength={4000} value={settings.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })} />
            </Field>
            <VatPicker mode={settings.vatMode} rate={settings.vatRate} onChange={set} />
          </section>

          <section className="panel space-y-3 p-5">
            <h2 className="text-xl font-bold">גיבוי</h2>
            <p>המסמכים נשמרים בענן של קבוצת קורקוס. אפשר להוריד קובץ אחד עם כל המסמכים, הגרסאות והצילומים ולשמור אותו במקום נוסף.</p>
            <Button
              variant="secondary"
              busy={busy === 'backup'}
              onClick={async () => {
                setBusy('backup')
                try {
                  saveToDevice(await backupFile())
                } catch (error) {
                  toast(messageOf(error), { bad: true })
                } finally {
                  setBusy('')
                }
              }}
            >
              <Download className="size-5" aria-hidden />
              הורדת גיבוי מלא
            </Button>
          </section>
        </div>
        <div className="mt-6 lg:sticky lg:top-20 lg:mt-0 lg:self-start">
          <p className="mb-2 text-[0.9375rem] text-soft">תצוגה של מסמך חדש. מסמכים קיימים לא משתנים, אלא אם בוחרים בהם &quot;עדכון למיתוג הנוכחי&quot;.</p>
          <div className="lg:max-h-[calc(100dvh-9rem)] lg:overflow-y-auto lg:pb-6">
            <DocPreview view={{ number: 1001, data: sample(settings), branding: b, assets }} />
          </div>
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-white p-3 sm:hidden [&>button]:w-full">{saveButton}</div>
    </>
  )
}
