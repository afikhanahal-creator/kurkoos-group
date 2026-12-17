import { FileSpreadsheet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { insert, remove } from '../lib/backend.js'
import { OTHER_GROUP } from '../lib/categories.js'
import { lineTotal, round2, sum } from '../lib/calc.js'
import { downloadBudget, downloadTemplate, fileRows, lineNotes } from '../lib/excel.js'
import { money } from '../lib/format.js'
import { readItems } from '../lib/import.js'
import { compare } from '../lib/plan.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { useOptions } from './ExpenseForm.jsx'
import { Dialog, Field, FilePick, Segments } from './Ui.jsx'

export function ImportDialog({ project, stats, onClose }) {
  const { db, today, add, work, toast } = useStore(),
    options = useOptions(),
    failed = () => toast('הקובץ לא נוצר. נסו שוב.', { bad: true })
  const [lines, setLines] = useState(null),
    [skipped, setSkipped] = useState([]),
    [problem, setProblem] = useState(''),
    [mode, setMode] = useState('update'),
    [busy, setBusy] = useState(false),
    [file, setFile] = useState(null)
  const known = new Map(db.bud_categories.map((c) => [c.name, c.id])),
    suppliers = new Map(db.bud_suppliers.map((x) => [x.name, x.id])),
    had = stats.lines.length > 0
  const rows = useMemo(() => {
      if (!lines) return []
      const units = new Map(stats.units.map((u) => [u.id, u])),
        names = new Map(db.bud_suppliers.map((x) => [x.id, x.name]))
      const here = stats.rows.map((r) => ({ name: r.name, lines: r.lines.map((l) => ({ ...l, total: lineTotal(l, units), supplier: names.get(l.supplier_id) ?? '', notes: lineNotes(l, units.get(l.unit_id)) })) }))
      return compare(here, lines, mode)
    }, [lines, mode, stats, db]),
    moving = rows.filter((r) => r.kind !== 'same'),
    after = round2(stats.allocated + sum(rows, (r) => r.now - r.was))
  const read = async (f) => {
    setProblem('')
    setLines(null)
    if (!f) return
    try {
      const { lines: got, skipped: left } = readItems(await fileRows(f))
      setSkipped(left)
      if (got.length) setLines(got.map((l) => (known.has(l.raw) ? { ...l, category: l.raw } : l)))
      else setProblem('לא נמצאו בקובץ קטגוריות עם סכומים. צריך עמודה של קטגוריה ועמודה של סכום בגיליון הראשון של הקובץ.')
    } catch {
      setProblem('הקובץ לא נפתח. שמרו אותו כ-xlsx או csv ונסו שוב.')
    }
  }
  const save = async () => {
    if (!moving.length || busy) return
    setBusy(true)
    const groupOf = new Map(lines.map((l) => [l.category, l.group]))
    const fresh = moving.filter((r) => !known.has(r.name)).map((r) => ({ id: newId(), name: r.name, group_name: groupOf.get(r.name) || OTHER_GROUP, sort: 9000, created_at: stamp() }))
    const ids = new Map([...known, ...fresh.map((c) => [c.name, c.id])])
    const into = moving.flatMap((r) =>
      r.add.map((l) => ({
        id: newId(), project_id: project.id, category_id: ids.get(r.name), unit_id: null, supplier_id: suppliers.get(l.supplier) ?? null, amount: l.amount, planned_date: l.planned_date, title: l.title,
        qty: l.qty, uom: l.uom, unit_price: l.unit_price, notes: [l.notes, l.supplier && !suppliers.has(l.supplier) && `ספק: ${l.supplier}`].filter(Boolean).join('. '), created_at: stamp(),
      })),
    )
    const drop = new Set(moving.flatMap((r) => r.drop.map((l) => l.id))),
      gone = db.bud_lines.filter((l) => drop.has(l.id)) // as they are stored, so they can come back exactly
    /* the new lines go in first; if the old ones cannot leave, the new ones are taken out again */
    const swap = async (into, out) => {
      if (into.length) await insert('bud_lines', into)
      if (out.length)
        try {
          await remove(
            'bud_lines',
            out.map((l) => l.id),
          )
        } catch (e) {
          if (into.length) await remove('bud_lines', into.map((l) => l.id))
          throw e
        }
    }
    const ok =
      (!fresh.length || (await add('bud_categories', fresh))) &&
      (await work(
        () => swap(into, gone),
        `התקציב עודכן ב${moving.length === 1 ? 'קטגוריה אחת' : `-${moving.length} קטגוריות`}`,
        () => swap(gone, into),
        { art: 'received', big: true },
      ))
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title="ייבוא תקציב מאקסל" onClose={onClose}>
      <div className="dialog__body">
        <p>מורידים קובץ, ממלאים סכומים באקסל וטוענים אותו כאן. מתאים גם קובץ שלכם, עם עמודת קטגוריה ועמודת סכום.</p>
        <div className="row">
          <button className="btn btn--s" onClick={() => void downloadTemplate(options.categories, project).catch(failed)}>
            <FileSpreadsheet size={17} aria-hidden />
            תבנית ריקה
          </button>
          {had && (
            <button className="btn btn--s" onClick={() => void downloadBudget(db, project, stats, today).catch(failed)}>
              <FileSpreadsheet size={17} aria-hidden />
              התקציב הנוכחי, לעריכה
            </button>
          )}
        </div>
        <Field label="קובץ">
          <FilePick
            label="קובץ אקסל"
            accept=".xlsx,.csv"
            file={file}
            onPick={(f) => {
              setFile(f)
              void read(f)
            }}
          />
        </Field>
        {problem && (
          <p className="red" role="alert">
            {problem}
          </p>
        )}
        {lines && (
          <>
            {had && (
              <div className="field">
                <span>מה לעשות עם התקציב הקיים</span>
                <Segments
                  label="מה לעשות עם התקציב הקיים"
                  value={mode}
                  onChange={setMode}
                  options={[
                    ['update', 'עדכון'],
                    ['replace', 'החלפה'],
                    ['add', 'הוספה'],
                  ]}
                />
                <small>{{ update: 'ישתנה רק מה ששונה בקובץ. קטגוריות שלא בקובץ יישארו.', replace: 'התקציב יהיה בדיוק כמו הקובץ. מה שלא בקובץ יירד מהתקציב.', add: 'הסכומים בקובץ יתווספו למה שכבר קיים.' }[mode]}</small>
              </div>
            )}
            {skipped.length > 0 && <p className="notice">שורות שהסכום בהן לא ברור ולא ייטענו: {skipped.join(', ')}</p>}
            <p aria-live="polite">
              <b>{!moving.length ? 'הקובץ זהה לתקציב הקיים. אין מה לעדכן.' : moving.length === 1 ? 'קטגוריה אחת משתנה. ' : `${moving.length} קטגוריות משתנות. `}</b>
              {moving.length > 0 && (
                <>
                  סך הכול בתקציב: {had && `${money(stats.allocated)} ← `}
                  <b className="num">{money(after)}</b>
                  {project.budget > 0 && after > project.budget + 0.5 && <span className="red"> ({money(after - project.budget)} מעל תקציב הפרויקט)</span>}
                </>
              )}
            </p>
            {moving.length > 0 && (
              <table className="table">
                <thead>
                  <tr>
                    <th>קטגוריה</th>
                    {had && <th className="n">היום</th>}
                    <th className="n">אחרי הטעינה</th>
                  </tr>
                </thead>
                <tbody>
                  {moving.map((r) => (
                    <tr key={r.name}>
                      <td>
                        {r.name} {r.add.length > 1 && <small className="muted">{r.add.length} שורות </small>}
                        {!known.has(r.name) && <span className="tag">קטגוריה חדשה</span>}
                      </td>
                      {had && <td className="n num">{r.was ? money(r.was) : ''}</td>}
                      <td className={`n num${r.kind === 'gone' ? ' red' : ' strong'}`}>{r.kind === 'gone' ? 'יורד' : money(r.now)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
        <button className="btn btn--main" disabled={!moving.length || busy} onClick={() => void save()}>
          {busy ? 'טוען…' : 'טעינה לתקציב'}
        </button>
      </div>
    </Dialog>
  )
}
