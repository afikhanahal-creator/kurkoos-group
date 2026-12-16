import { useState } from 'react'
import { insert, remove } from '../lib/backend.js'
import { OTHER_GROUP } from '../lib/categories.js'
import { sum } from '../lib/calc.js'
import { downloadTemplate, sheetRows } from '../lib/excel.js'
import { money } from '../lib/format.js'
import { parseCsv, readItems } from '../lib/import.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { useOptions } from './ExpenseForm.jsx'
import { Dialog, Field, FilePick, Segments } from './Ui.jsx'

export function ImportDialog({ project, onClose }) {
  const { db, add, work, toast } = useStore(),
    options = useOptions()
  const [items, setItems] = useState(null),
    [skipped, setSkipped] = useState([]),
    [problem, setProblem] = useState(''),
    [mode, setMode] = useState('replace'),
    [busy, setBusy] = useState(false),
    [file, setFile] = useState(null)
  const old = db.bud_lines.filter((l) => l.project_id === project.id),
    known = new Map(db.bud_categories.map((c) => [c.name, c.id]))
  const read = async (f) => {
    setProblem('')
    setItems(null)
    if (!f) return
    try {
      const { items: got, skipped: left } = readItems(/\.csv$/i.test(f.name) ? parseCsv(await f.text()) : await sheetRows(await f.arrayBuffer()))
      setSkipped(left)
      if (got.length) setItems(got)
      else setProblem('לא נמצאו בקובץ קטגוריות עם סכומים. צריך עמודה של קטגוריה ועמודה של סכום בגיליון הראשון.')
    } catch {
      setProblem('הקובץ לא נפתח. שמרו אותו כ-xlsx או csv ונסו שוב.')
    }
  }
  const save = async () => {
    if (!items) return
    setBusy(true)
    const fresh = items.filter((i) => !known.has(i.name)).map((i) => ({ id: newId(), name: i.name, group_name: OTHER_GROUP, sort: 9000, created_at: stamp() }))
    const ids = new Map([...known, ...fresh.map((c) => [c.name, c.id])])
    const lines = items.map((i) => ({
      id: newId(),
      project_id: project.id,
      category_id: ids.get(i.name),
      unit_id: null,
      supplier_id: null,
      amount: i.amount,
      planned_date: null,
      notes: i.notes,
      created_at: stamp(),
    }))
    const gone = mode === 'replace' ? old : []
    /* the new lines go in first; if the old ones cannot leave, the new ones are taken out again */
    const swap = async (into, out) => {
      await insert('bud_lines', into)
      if (out.length)
        try {
          await remove(
            'bud_lines',
            out.map((l) => l.id),
          )
        } catch (e) {
          await remove(
            'bud_lines',
            into.map((l) => l.id),
          )
          throw e
        }
    }
    const ok =
      (!fresh.length || (await add('bud_categories', fresh))) &&
      (await work(
        () => swap(lines, gone),
        gone.length ? `נטענו ${lines.length} סעיפים במקום ${gone.length} הקודמים` : `נטענו ${lines.length} סעיפים`,
        () =>
          gone.length
            ? swap(gone, lines)
            : remove(
                'bud_lines',
                lines.map((l) => l.id),
              ),
      ))
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title="ייבוא תקציב מאקסל" onClose={onClose}>
      <div className="dialog__body">
        <p>
          קובץ עם עמודה של קטגוריה ועמודה של סכום. אפשר להוריד{' '}
          <button
            className="linkish"
            style={{ textDecoration: 'underline', display: 'inline' }}
            onClick={() => void downloadTemplate(options.categories.map((c) => c.name)).catch(() => toast('התבנית לא נוצרה. נסו שוב.', { bad: true }))}
          >
            תבנית מוכנה עם כל הקטגוריות
          </button>
          .
        </p>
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
        {items && (
          <>
            <div className="row row--between">
              <b>
                {items.length} סעיפים, {money(sum(items, (i) => i.amount))}
              </b>
              {old.length > 0 && (
                <Segments
                  label="מה לעשות עם הפילוח הקיים"
                  value={mode}
                  onChange={setMode}
                  options={[
                    ['replace', 'במקום הקיים'],
                    ['add', 'בנוסף לקיים'],
                  ]}
                />
              )}
            </div>
            {skipped.length > 0 && <p className="notice">שורות שהסכום בהן לא ברור ולא ייטענו: {skipped.join(', ')}</p>}
            <table className="table">
              <thead>
                <tr>
                  <th>קטגוריה</th>
                  <th className="n">סכום</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.name}>
                    <td>
                      {i.name}
                      {!known.has(i.name) && (
                        <>
                          {' '}
                          <span className="tag">חדשה</span>
                        </>
                      )}
                    </td>
                    <td className="n num">{money(i.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
        <button className="btn btn--main" disabled={!items || busy} onClick={() => void save()}>
          {busy ? 'טוען…' : 'טעינה לתקציב'}
        </button>
      </div>
    </Dialog>
  )
}
