import { BadgeCheck, MessageCircle, Phone } from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { financeContacts, financeDocs, insert, patch, remove } from '../lib/backend.js'
import { autoAdd, bookOf, checkPhone, fillKey, fillPlan, isMobile, phoneKey, phonesOf, telHref } from '../lib/contacts.js'
import { normalizePhone } from '../lib/format.js'
import { remember, remembered } from '../lib/remember.js'
import { newId, stamp, useStore } from '../lib/store.jsx'

/* What the finance system knows about the suppliers, for the whole app. Whichever way a supplier got here (typed, imported,
   or made while adding an expense) the details that are missing are filled in from there right away, with "undo".
   And a supplier that was approved or paid there is added here by itself, so the two lists never part. */
const Ctx = createContext(null)
export const useBooks = () => useContext(Ctx)

export function Books({ children }) {
  const { db, state, work } = useStore(),
    [dir, setDir] = useState(null),
    [docs, setDocs] = useState([]),
    busy = useRef(false),
    tried = useRef(new Set()) // a write that failed is not repeated until the page is loaded again
  useEffect(() => {
    let last = 0
    const read = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 60_000) return
      last = Date.now()
      financeDocs().then(setDocs, () => {})
      financeContacts().then(setDir, () => {}) // no access to the finance system: nothing to say
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [])
  useEffect(() => {
    if (!dir || state !== 'ready' || busy.current) return
    const add = autoAdd(dir, db.bud_suppliers, new Set([...remembered(), ...tried.current]), () => ({ id: newId(), created_at: stamp() }))
    if (add.rows.length) {
      busy.current = true
      add.ids.forEach((k) => tried.current.add(k))
      const made = []
      void work(
        async () => {
          for (const r of add.rows)
            await insert('bud_suppliers', [r]).then(
              () => made.push(r),
              (e) => {
                if (e.code !== '23505') throw e // somebody else's screen added it a moment ago
              },
            )
        },
        add.rows.length === 1 ? `${add.rows[0].name} נוסף לספקים מהנהלת החשבונות` : `${add.rows.length} ספקים נוספו מהנהלת החשבונות`,
        async () => {
          remember(add.ids) // taken back by a person: it is not added again by itself
          await remove('bud_suppliers', made.map((r) => r.id))
        },
        { art: 'received' },
      ).then(() => {
        busy.current = false
      })
      return
    }
    const plan = fillPlan(dir, db.bud_suppliers, new Set([...remembered(), ...tried.current]), db.bud_expenses)
    if (!plan.length) return
    const keys = plan.flatMap(({ s, c }) => Object.keys(c).map((k) => fillKey(s, k))),
      told = plan.filter(({ c }) => c.phone || c.email || c.vat_id).length
    busy.current = true
    keys.forEach((k) => tried.current.add(k))
    void work(
      async () => {
        for (const { s, c } of plan) await patch('bud_suppliers', [s.id], c)
      },
      told ? (told === 1 ? `הפרטים של ${plan.find(({ c }) => c.phone || c.email || c.vat_id).s.name} הושלמו מהנהלת החשבונות` : `הושלמו פרטים של ${told} ספקים מהנהלת החשבונות`) : '',
      async () => {
        for (const { s, c } of plan) await patch('bud_suppliers', [s.id], Object.fromEntries(Object.keys(c).map((k) => [k, s[k] ?? null])))
      },
    ).then((ok) => {
      busy.current = false
      if (ok) remember(keys)
    })
  }, [dir, db.bud_suppliers, db.bud_expenses, state, work])
  const value = useMemo(() => dir && { dir, docs, of: (s) => bookOf(s, dir) }, [dir, docs])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/* call, and WhatsApp when it is a mobile. Two numbers in one field are two buttons */
export function Reach({ name, phone }) {
  return phonesOf(phone).map((p) => (
    <span key={phoneKey(p)} className="reach">
      <a className="icon" href={telHref(p)} aria-label={`חיוג אל ${name}, ${p}`} title={`חיוג אל ${p}`}>
        <Phone size={16} aria-hidden />
      </a>
      {isMobile(p) && (
        <a className="icon wa" href={`https://wa.me/${normalizePhone(p)}`} target="_blank" rel="noopener noreferrer" aria-label={`וואטסאפ אל ${name}, ${p}`} title={`וואטסאפ אל ${p}`}>
          <MessageCircle size={17} aria-hidden />
        </a>
      )}
    </span>
  ))
}

/* is this the number the finance system has */
export function PhoneCheck({ s, onUse }) {
  const books = useBooks(),
    check = books && checkPhone(s, books.of(s))
  if (!check) return null
  if (check.same)
    return (
      <span className="known" title="אותו מספר רשום גם בהנהלת החשבונות">
        <BadgeCheck size={15} aria-hidden />
        <span className="sr">אותו מספר רשום גם בהנהלת החשבונות</span>
      </span>
    )
  return (
    <button type="button" className="othernum" onClick={() => onUse(check.other)} title="להחליף במספר שבהנהלת החשבונות">
      בהנהלת החשבונות: <span dir="ltr">{check.other}</span>
    </button>
  )
}
