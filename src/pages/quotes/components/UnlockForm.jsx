import { useState } from 'react'
import { api, messageOf } from '../lib/client.js'
import { Button, Field } from './ui.jsx'

export function UnlockForm({ token, onOpen }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <h1 className="text-2xl font-bold text-navy">עריכת מסמך משותף</h1>
      <p className="mt-1 mb-6 text-soft">כדי לפתוח את המסמך צריך את קוד הגישה שקיבלת בנפרד.</p>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError('')
          try {
            await api(`/shared/${token}/unlock`, 'POST', { code })
            onOpen()
          } catch (err) {
            setError(messageOf(err))
            setBusy(false)
          }
        }}
      >
        <Field label="קוד גישה">
          <input
            className="input num text-center text-2xl tracking-[0.4em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </Field>
        {error && (
          <p role="alert" className="font-semibold text-bad">
            {error}
          </p>
        )}
        <Button type="submit" busy={busy} className="w-full">
          פתיחת המסמך
        </Button>
      </form>
    </main>
  )
}
