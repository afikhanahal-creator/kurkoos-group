import { createPortal } from 'react-dom'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { loadArt, Toasts } from '../components/Toasts.jsx'
import * as api from './backend.js'
import { groupBy } from './calc.js'
import { israelToday } from './format.js'
import { moment } from './moments.js'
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
  const drop = useCallback((id) => {
    setToasts((l) => l.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
    setTimeout(() => setToasts((l) => l.filter((t) => t.id !== id)), 200)
  }, [])
  /* a big one is shown in the middle for a moment, and what can be undone then stays as a small card */
  const toast = useCallback(
    (text, o = {}) => {
      const id = ++n.current,
        ms = o.undo ? 10_000 : o.bad ? 8000 : 3500,
        big = !!o.big && !o.bad
      setToasts((l) => [...l.filter((t) => !t.bad).slice(-1), { art: o.bad ? 'fail' : 'approve', ...o, id, text, ms, big }])
      if (big && o.undo) setTimeout(() => setToasts((l) => l.map((t) => (t.id === id ? { ...t, big: false } : t))), 2500)
      setTimeout(() => drop(id), big ? (o.undo ? 2500 + ms : 2700) : ms)
    },
    [drop],
  )
  useEffect(() => {
    if (state !== 'ready') return
    const t = setTimeout(() => loadArt().catch(() => {}), 1500)
    return () => clearTimeout(t)
  }, [state])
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
    const run = async (f, said, undo, look) => {
      writes.current++
      try {
        await f()
        writes.current++
        if (said) toast(said, { ...look, undo })
        return true
      } catch (e) {
        writes.current++
        toast(api.explain(e), { bad: true })
        void reload()
        return false
      }
    }
    const work = (f, said, undo, look = { art: 'save' }) =>
      run(
        async () => {
          await f()
          writes.current++
          await reload()
        },
        said,
        undo && (() => void work(undo, 'הוחזר', undefined, { art: 'undo' })),
        look,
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
        }, said, undefined, moment('add', t, rows)),
      edit: (t, ids, change, said, look = moment('edit', t, change)) => {
        const set = new Set(ids)
        if (!Object.keys(change).length) {
          if (said) toast(said, { art: 'save' })
          return Promise.resolve(true)
        }
        return run(async () => {
          await api.patch(t, ids, change)
          setDb((d) => ({ ...d, [t]: d[t].map((r) => (set.has(r.id) ? { ...r, ...change } : r)) }))
        }, said, undefined, look)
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
          moment('remove', t),
        )
      },
      merge: (t, from, into, said) => work(() => api.merge(t, from, into), said, undefined, moment('merge', t)),
      replace: (old, rows, said) =>
        work(
          () => api.replaceExpenses(old, rows),
          said,
          () => api.replaceExpenses(rows, old),
          moment('replace', 'bud_expenses', rows, old),
        ),
      work,
      restore: (b) => work(() => api.restoreAll(b), 'הנתונים נטענו', undefined, { art: 'received', big: true }),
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
            answer(null)
          }}
          aria-labelledby="ask-title"
        >
          <h2 id="ask-title">{ask.title}</h2>
          <p>{ask.body}</p>
          <div className="row row--end">
            <button className="btn" autoFocus onClick={() => answer(false)}>
              {ask.no ?? 'ביטול'}
            </button>
            <button className={ask.calm ? 'btn btn--main' : 'btn btn--danger'} onClick={() => answer(true)}>
              {ask.action}
            </button>
          </div>
        </dialog>
      )}
      {host && toasts.length > 0 && createPortal(<Toasts tray={tray} list={toasts} over={host !== document.body} drop={drop} />, host)}
    </Ctx.Provider>
  )
}
