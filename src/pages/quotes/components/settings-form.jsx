import { Download, PenLine, Trash2, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fetchFile, messageOf, post, saveToDevice, toBase64 } from '../lib/client.js'
import { cleanBrandImage } from '../lib/images.js'
import { useAssets } from '../lib/use-assets.js'
import { StoredImage } from './stored-image.jsx'
import { FONTS, legalVatRate, newLine, todayIso } from '../lib/model.js'
import { VatPicker } from './doc-form.jsx'
import { DocPreview } from './doc-preview.jsx'
import { SignaturePad } from './signature-pad.jsx'
import { TopBar } from './top-bar.jsx'
import { Button, buttonClass, Field, GrowingTextarea, toast } from './ui.jsx'
const IMAGE_FIELD = { logo: 'logoId', signature: 'signatureId', stamp: 'stampId' }

const sample = (s) => ({
  title: s.defaultTitle || 'הצעת מחיר',
  date: todayIso(),
  clientName: 'לקוח לדוגמה',
  clientPhone: '',
  projectAddress: '',
  subject: 'כך ייראו המסמכים החדשים',
  lines: [
    { ...newLine('heading', 'עבודות שלד'), id: 'a' },
    { ...newLine('item', 'יציקת תקרה לדוגמה'), id: 'b', qty: 120, price: 250 },
    { ...newLine('item', 'קיר בלוקים לדוגמה'), id: 'c', qty: 40, price: 180 },
  ],
  vatMode: s.vatMode,
  vatRate: legalVatRate(todayIso()),
  notes: '',
  paymentTerms: s.paymentTerms,
  showSignature: true,
})

export function SettingsForm({ initial }) {
  const [saved, setSaved] = useState(initial)
  const [settings, setSettings] = useState(initial)
  const [busy, setBusy] = useState('')
  const [drawing, setDrawing] = useState(false)
  const dirty = JSON.stringify(saved) !== JSON.stringify(settings)
  const set = (change) => setSettings((s) => ({ ...s, ...change }))
  const brand = (change) => setSettings((s) => ({ ...s, branding: { ...s.branding, ...change } }))
  const b = settings.branding

  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const upload = async (kind, file) => {
    if (!file) return
    setBusy(kind)
    try {
      // re-drawn here as a clean PNG; a signature or stamp loses its paper
      const png = await cleanBrandImage(file, kind)
      const { id } = await post('brand-image', { b64: await toBase64(png) })
      brand({ [IMAGE_FIELD[kind]]: id })
    } catch (error) {
      toast(messageOf(error), { bad: true })
    } finally {
      setBusy('')
    }
  }
  const save = async () => {
    setBusy('save')
    try {
      const stored = await post('save-settings', { settings })
      setSettings(stored)
      setSaved(stored)
      toast('הפרטים נשמרו. הם יופיעו בכל מסמך חדש.')
    } catch (error) {
      toast(messageOf(error), { bad: true })
    } finally {
      setBusy('')
    }
  }

  const textInput = (key, label, max, ltr = false, hint) => (
    <Field label={label} hint={hint}>
      <input
        className={`input ${ltr ? 'text-left' : ''}`}
        dir={ltr ? 'ltr' : undefined}
        maxLength={max}
        value={b[key]}
        onChange={(e) => brand({ [key]: e.target.value })}
      />
    </Field>
  )
  const imageInput = (kind, label, hint) => {
    const id = b[IMAGE_FIELD[kind]]
    return (
      <div className="flex items-center gap-4">
        <div className="grid h-24 w-28 shrink-0 place-items-center rounded-lg border border-rule bg-white p-2">
          {id ? <StoredImage id={id} alt={label} className="h-20 w-24 object-contain" /> : <span className="text-sm text-soft">אין</span>}
        </div>
        <div className="min-w-0">
          <p className="font-semibold">{label}</p>
          <p className="text-[0.9375rem] text-soft">{hint}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <label
              className={buttonClass('secondary', 'min-h-11 cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-steel')}
            >
              <Upload className="size-5" aria-hidden />
              {busy === kind ? 'מעלה' : id ? 'החלפה' : 'העלאה'}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={busy !== ''}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  void upload(kind, file)
                }}
              />
            </label>
            {kind === 'signature' && (
              <Button variant="secondary" className="min-h-11" onClick={() => setDrawing(true)}>
                <PenLine className="size-5" aria-hidden />
                ציור חתימה
              </Button>
            )}
            {id && (
              <Button variant="quiet" className="min-h-11 text-bad!" onClick={() => brand({ [IMAGE_FIELD[kind]]: null })}>
                <Trash2 className="size-5" aria-hidden />
                הסרה
              </Button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const assets = useAssets(b)
  const saveButton = (
    <Button busy={busy === 'save'} disabled={!dirty} onClick={save}>
      {dirty ? 'שמירת השינויים' : 'הכול שמור'}
    </Button>
  )

  return (
    <>
      <TopBar title="פרטי החברה והמיתוג">
        <div className="hidden sm:block">{saveButton}</div>
      </TopBar>
      <main className="mx-auto max-w-7xl gap-8 px-4 pt-5 pb-28 sm:px-6 lg:grid lg:grid-cols-2">
        <div className="space-y-5">
          <section className="panel space-y-4 p-5">
            <h2 className="text-xl font-bold">פרטי החברה</h2>
            {textInput('businessName', 'שם החברה', 120)}
            {textInput('tagline', 'תחום העיסוק', 160)}
            <div className="grid gap-4 sm:grid-cols-2">
              {textInput('phone', 'טלפון', 40, true)}
              {textInput('email', 'דוא״ל', 160, true)}
              {textInput('address', 'כתובת', 240)}
              <div className="grid grid-cols-[8.5rem_1fr] gap-2">
                <Field label="סוג הרישום">
                  <select className="input" value={b.taxLabel} onChange={(e) => brand({ taxLabel: e.target.value })}>
                    <option value="ח.פ.">ח.פ.</option>
                    <option value="עוסק מורשה">עוסק מורשה</option>
                  </select>
                </Field>
                {textInput('taxId', 'מספר', 40, true)}
              </div>
            </div>
          </section>

          <section className="panel space-y-5 p-5">
            <h2 className="text-xl font-bold">לוגו, חתימה וחותמת</h2>
            {imageInput('logo', 'לוגו', 'מופיע בראש כל עמוד.')}
            {imageInput('signature', 'חתימה', 'מציירים באצבע או מצלמים חתימה על נייר לבן.')}
            {imageInput('stamp', 'חותמת', 'מצלמים את החותמת על נייר לבן. הרקע מוסר לבד.')}
          </section>

          <section className="panel space-y-4 p-5">
            <h2 className="text-xl font-bold">עיצוב</h2>
            <div className="grid grid-cols-2 gap-4">
              {[['primaryColor', 'צבע ראשי']].map(([key, label]) => (
                <Field key={key} label={label}>
                  <input
                    type="color"
                    className="input h-12 cursor-pointer p-1"
                    value={b[key]}
                    onChange={(e) => brand({ [key]: e.target.value })}
                  />
                </Field>
              ))}
              <Field label="צבע משני">
                <input
                  type="color"
                  className="input h-12 cursor-pointer p-1"
                  value={b.accentColor}
                  onChange={(e) => brand({ accentColor: e.target.value })}
                />
              </Field>
            </div>
            <Field label="גופן">
              <select className="input" value={b.font} onChange={(e) => brand({ font: e.target.value })}>
                {Object.entries(FONTS).map(([key, f]) => (
                  <option key={key} value={key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </Field>
          </section>

          <section className="panel space-y-4 p-5">
            <h2 className="text-xl font-bold">ברירות מחדל להצעה חדשה</h2>
            <Field label="כותרת המסמך">
              <input
                className="input"
                maxLength={120}
                value={settings.defaultTitle}
                onChange={(e) => set({ defaultTitle: e.target.value })}
              />
            </Field>
            <Field label="תנאי תשלום קבועים" hint="אפשר לשנות אותם בכל הצעה בנפרד.">
              <GrowingTextarea
                className="min-h-24"
                maxLength={4000}
                value={settings.paymentTerms}
                onChange={(e) => set({ paymentTerms: e.target.value })}
              />
            </Field>
            {textInput('footerText', 'שורה בתחתית כל עמוד', 240, false, 'אם ריק, מופיעים שם העסק והתחום.')}
            <VatPicker
              mode={settings.vatMode}
              rate={legalVatRate(todayIso())}
              fixedRate
              onChange={({ vatMode }) => vatMode && set({ vatMode })}
            />
          </section>

          <section className="panel space-y-3 p-5">
            <h2 className="text-xl font-bold">גיבוי</h2>
            <p>המסמכים נשמרים במסד הנתונים של האתר. אפשר להוריד עותק מלא שלהם, עם הצילומים והמיתוג, לשמירה במקום נוסף.</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                busy={busy === 'backup'}
                onClick={async () => {
                  setBusy('backup')
                  try {
                    saveToDevice(await fetchFile('backup'))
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
            </div>
          </section>
        </div>
        <div className="mt-6 lg:sticky lg:top-20 lg:mt-0 lg:self-start">
          <p className="mb-2 text-[0.9375rem] text-soft">
            תצוגה של מסמך חדש. מסמכים קיימים לא משתנים, אלא אם בוחרים בהם &quot;עדכון למיתוג הנוכחי&quot;.
          </p>
          <div className="lg:max-h-[calc(100dvh-9rem)] lg:overflow-y-auto lg:pb-6">
            <DocPreview view={{ number: 1001, data: sample(settings), branding: b, assets }} />
          </div>
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-white p-3 sm:hidden [&>button]:w-full">{saveButton}</div>
      {drawing && (
        <SignaturePad
          onClose={() => setDrawing(false)}
          onDone={(blob) => {
            setDrawing(false)
            void upload('signature', blob)
          }}
        />
      )}
    </>
  )
}
