import { createPortal } from 'react-dom'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as api from './backend.js'
import { groupBy } from './calc.js'
import { israelToday } from './format.js'
import { emptyDB, TABLES } from './types.js'

export const newId = () => crypto.randomUUID()
export const stamp = () => new Date().toISOString()
/* only what this person changed is sent, so a form that stayed open does not undo the work of someone else */
export const changed = (was, now) => Object.fromEntries(Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k])))
const Ctx = createContext(null)
export const useStore = () => {
  const s = useContext(Ctx)
  if (!s) throw new Error('no store')
  return s
}

/* what disappears together with a row, so "undo" can bring all of it back */
function withChildren(db, t, ids) {
  const gone = new Set(ids),
    out = { [t]: db[t].filter((r) => gone.has(r.id)) }
  const of = (c) => {
    out[c] = db[c].filter((r) => gone.has(r.project_id ?? ''))
  }
  if (t === 'bud_projects') {
    of('bud_units')
    of('bud_lines')
    of('bud_expenses')
    of('bud_reminders')
    of('bud_shares')
    of('bud_controls')
    of('bud_stages')
    of('bud_baselines')
  }
  if (t === 'bud_units') {
    out.bud_lines = db.bud_lines.filter((l) => gone.has(l.unit_id ?? ''))
    out.bud_expenses = db.bud_expenses.filter((e) => gone.has(e.unit_id ?? ''))
  }
  if (t === 'bud_suppliers') {
    out.bud_lines = db.bud_lines.filter((l) => gone.has(l.supplier_id ?? ''))
    out.bud_expenses = db.bud_expenses.filter((e) => gone.has(e.supplier_id ?? ''))
  }
  return out
}

export function StoreProvider({ children }) {
  const [db, setDb] = useState(emptyDB),
    [state, setState] = useState('loading'),
    [error, setError] = useState('')
  const [toasts, setToasts] = useState([]),
    [ask, setAsk] = useState(null),
    [today, setToday] = useState(israelToday)
  const ref = useRef(db)
  ref.current = db
  const n = useRef(0),
    tray = useRef(null),
    writes = useRef(0),
    ready = useRef(false),
    [host, setHost] = useState(null)
  /* messages live inside the dialog that is open now: whatever is outside it cannot be clicked or read aloud */
  useEffect(() => {
    const find = () => setTimeout(() => setHost([...document.querySelectorAll('dialog[open]')].pop() ?? document.body))
    find()
    window.addEventListener('dialogs', find)
    return () => window.removeEventListener('dialogs', find)
  }, [ask])
  useEffect(() => {
    const t = tray.current
    if (t?.isConnected && t.showPopover && !t.matches(':popover-open')) t.showPopover()
  }, [toasts, host])
  const toast = useCallback((text, o = {}) => {
    const id = ++n.current
    setToasts((l) => [...l.slice(-1), { id, text, ...o }])
    setTimeout(() => setToasts((l) => l.filter((t) => t.id !== id)), o.undo ? 10_000 : o.bad ? 8000 : 3500)
  }, [])
  const reload = useCallback(async () => {
    try {
      let w, fresh
      do {
        w = writes.current
        fresh = await api.load()
      } while (w !== writes.current) // something was saved while loading: that answer is already old
      setDb(fresh)
      setToday(israelToday())
      ready.current = true
      setState('ready')
    } catch (e) {
      if (ready.current) toast('הנתונים לא התרעננו. בדקו את החיבור וטענו את הדף מחדש.', { bad: true })
      else {
        setError(api.explain(e))
        setState('error')
      }
    }
  }, [toast])
  useEffect(() => {
    void reload()
    let last = Date.now() // someone else may have worked meanwhile, and the day may have changed
    const back = () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 30_000) {
        last = Date.now()
        void reload()
      }
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [reload])
  const value = useMemo(() => {
    const run = async (f, said, undo) => {
      writes.current++
      try {
        await f()
        writes.current++
        if (said) toast(said, { undo })
        return true
      } catch (e) {
        writes.current++
        toast(api.explain(e), { bad: true })
        void reload()
        return false
      }
    }
    const work = (f, said, undo) =>
      run(
        async () => {
          await f()
          writes.current++
          await reload()
        },
        said,
        undo && (() => void work(undo, 'הוחזר')),
      )
    /* a deleted project or unit returns with what was inside it; rows that only lost the link get the link back and nothing else */
    const putBack = async (t, rows) => {
      const link = t === 'bud_units' ? 'unit_id' : t === 'bud_suppliers' ? 'supplier_id' : null
      for (const x of TABLES) if (rows[x]?.length && (!link || x === t || (t === 'bud_units' && x === 'bud_lines'))) await api.upsert(x, rows[x])
      if (!link) return
      if (t === 'bud_suppliers')
        for (const [id, rs] of groupBy(rows.bud_lines ?? [], (r) => r[link]))
          await api.patch(
            'bud_lines',
            rs.map((r) => r.id),
            { [link]: id },
          )
      for (const [id, rs] of groupBy(rows.bud_expenses ?? [], (r) => r[link]))
        await api.patch(
          'bud_expenses',
          rs.map((r) => r.id),
          { [link]: id },
        )
    }
    return {
      db,
      today,
      state,
      error,
      reload,
      toast,
      confirm: (a) => new Promise((resolve) => setAsk({ ...a, resolve })),
      add: (t, rows, said) =>
        run(async () => {
          await api.insert(t, rows)
          setDb((d) => ({ ...d, [t]: [...d[t], ...rows] }))
        }, said),
      edit: (t, ids, change, said) => {
        const set = new Set(ids)
        if (!Object.keys(change).length) {
          if (said) toast(said)
          return Promise.resolve(true)
        }
        return run(async () => {
          await api.patch(t, ids, change)
          setDb((d) => ({ ...d, [t]: d[t].map((r) => (set.has(r.id) ? { ...r, ...change } : r)) }))
        }, said)
      },
      del: (t, ids, said) => {
        let kept = withChildren(ref.current, t, ids)
        return work(
          async () => {
            if (t === 'bud_projects' || t === 'bud_units' || t === 'bud_suppliers') kept = withChildren(await api.load(), t, ids) // others may have added to it
            await api.remove(t, ids)
          },
          said,
          () => putBack(t, kept),
        )
      },
      merge: (t, from, into, said) => work(() => api.merge(t, from, into), said),
      replace: (old, rows, said) =>
        work(
          () => api.replaceExpenses(old, rows),
          said,
          () => api.replaceExpenses(rows, old),
        ),
      work,
      restore: (b) => work(() => api.restoreAll(b), 'הנתונים נטענו'),
    }
  }, [db, today, state, error, reload, toast])
  const answer = (yes) => {
    ask?.resolve(yes)
    setAsk(null)
  }
  return (
    <Ctx.Provider value={value}>
      {children}
      {ask && (
        <dialog
          className="dialog dialog--ask"
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onCancel={(e) => {
            e.preventDefault()
            answer(false)
          }}
          aria-labelledby="ask-title"
        >
          <h2 id="ask-title">{ask.title}</h2>
          <p>{ask.body}</p>
          <div className="row row--end">
            <button className="btn" autoFocus onClick={() => answer(false)}>
              ביטול
            </button>
            <button className="btn btn--danger" onClick={() => answer(true)}>
              {ask.action}
            </button>
          </div>
        </dialog>
      )}
      {host &&
        toasts.length > 0 &&
        createPortal(
          <div ref={tray} popover="manual" className="toasts" role="status" aria-live="polite">
            {toasts.map((t) => (
              <div key={t.id} className={`toast${t.bad ? ' toast--bad' : ''}`}>
                <span>{t.text}</span>
                {t.undo && (
                  <button
                    onClick={() => {
                      setToasts((l) => l.filter((x) => x.id !== t.id))
                      t.undo()
                    }}
                  >
                    ביטול הפעולה
                  </button>
                )}
              </div>
            ))}
          </div>,
          host,
        )}
    </Ctx.Provider>
  )
}
