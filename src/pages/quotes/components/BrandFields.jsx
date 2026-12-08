import { PenLine, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { messageOf } from '../lib/client.js'
import { uploadFile, useAssets } from '../lib/files.js'
import { cleanBrandImage } from '../lib/images.js'

import { FONTS } from '../lib/model.js'
import { SignaturePad } from './SignaturePad.jsx'
import { Button, buttonClass, Field, toast } from './ui.jsx'

const IMAGE_FIELD = { logo: 'logoId', signature: 'signatureId', stamp: 'stampId' }

/** Business details, logo, signature and design: the defaults in the settings screen, or of one document. */
export function BrandFields({ value: b, onChange: brand }) {
  const [busy, setBusy] = useState('')
  const [drawing, setDrawing] = useState(false)
  const pictures = useAssets(b)

  const upload = async (kind, file) => {
    if (!file) return
    setBusy(kind)
    try {
      const id = await uploadFile(await cleanBrandImage(file, kind))
      brand({ [IMAGE_FIELD[kind]]: id })
    } catch (error) {
      toast(messageOf(error), { bad: true })
    } finally {
      setBusy('')
    }
  }
  const textInput = (key, label, max, ltr = false, hint) => (
    <Field label={label} hint={hint}>
      <input className={`input ${ltr ? 'text-left' : ''}`} dir={ltr ? 'ltr' : undefined} maxLength={max} value={b[key]} onChange={(e) => brand({ [key]: e.target.value })} />
    </Field>
  )
  const imageInput = (kind, label, hint) => {
    const id = b[IMAGE_FIELD[kind]]
    return (
      <div className="flex items-center gap-4">
        <div className="grid h-24 w-28 shrink-0 place-items-center rounded-lg border border-rule bg-white p-2">
          {id ? <img src={pictures[id]} alt={label} className="h-20 w-24 object-contain" /> : <span className="text-sm text-soft">אין</span>}
        </div>
        <div className="min-w-0">
          <p className="font-semibold">{label}</p>
          <p className="text-[0.9375rem] text-soft">{hint}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <label className={buttonClass('secondary', 'min-h-11 cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-steel')}>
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

  return (
    <>
      <section className="panel space-y-4 p-5">
        <h2 className="text-xl font-bold">פרטי העסק</h2>
        {textInput('businessName', 'שם העסק', 120)}
        {textInput('tagline', 'תחום העיסוק', 160)}
        <div className="grid gap-4 sm:grid-cols-2">
          {textInput('phone', 'טלפון', 40, true)}
          {textInput('email', 'דוא״ל', 160, true)}
          {textInput('address', 'כתובת העסק', 240)}
          {textInput('taxId', 'מספר עוסק מורשה', 40, true)}
        </div>
        {textInput('footerText', 'שורה בתחתית כל עמוד', 240, false, 'אם ריק, מופיעים שם העסק והתחום.')}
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
              <input type="color" className="input h-12 cursor-pointer p-1" value={b[key]} onChange={(e) => brand({ [key]: e.target.value })} />
            </Field>
          ))}
          <Field label="צבע משני">
            <input type="color" className="input h-12 cursor-pointer p-1" value={b.accentColor} onChange={(e) => brand({ accentColor: e.target.value })} />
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
