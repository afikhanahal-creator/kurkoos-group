import { useMemo, useState } from 'react'
import { useFinance } from './FinanceApp.jsx'
import { moments } from './moments.js'
import * as api from './api.js'
import { openIds } from './links.js'
import { money } from './format.js'
import { sayDocs } from './categorySuggest.js'
import { fillFrom, keeperOf, supplierGroups } from './supplierTidy.js'
import { Icon, Modal } from './ui.jsx'

/* "ספקים כפולים": suppliers that may be one record (the same company number, the same name, a name that reads alike),
   each group with its documents and money, "לא כפילות", and a merge that first shows what will happen. The merge moves
   every document and rule to the record that stays (fin_merge_suppliers), fills in details it was missing, and logs it. */
const SKIP_KEY = 'fin-sup-notdup'

export function SupplierMerge({ items, stats, onClose, onDone }) {
  const { reload } = useFinance()
  const [keepId, setKeepId] = useState(() => keeperOf(items, stats)?.id || items[0]?.id)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const keep = items.find((s) => s.id === keepId)
  const drops = items.filter((s) => s.id !== keepId)
  const moving = drops.reduce((a, s) => a + (stats[s.id]?.docs || 0), 0)
  const fill = keep ? fillFrom(keep, drops) : {}
  const LABEL = { vat_id: 'ח.פ', vat_number: 'מספר עוסק', trading_name: 'שם מסחרי', contact_person: 'איש קשר', phone: 'טלפון', email: 'אימייל', website: 'אתר', address: 'כתובת', default_category: 'קטגוריה קבועה', default_business_id: 'חברה קבועה', email_domain: 'דומיין מייל', supplier_type: 'סוג ספק' }
  const run = async () => {
    setBusy(true); setErr('')
    try {
      if (Object.keys(fill).length) await api.saveRow('fin_suppliers', { id: keep.id, ...fill })
      let n = 0
      for (const d of drops) n += Number(await api.mergeSuppliers(d.id, keep.id)) || 0
      await reload()
      moments.merge({ title: drops.length === 1 ? 'הספקים מוזגו' : `${drops.length + 1} ספקים מוזגו`, sub: `הכל נמצא עכשיו תחת "${keep.name}"${n ? ` · ${sayDocs(n)} ${n === 1 ? 'עבר' : 'עברו'}` : ''}` })
      onDone?.(`${drops.length === 1 ? `"${drops[0].name}" מוזג` : `${drops.length} ספקים מוזגו`} לתוך "${keep.name}": ${n ? `${sayDocs(n)} ${n === 1 ? 'עבר' : 'עברו'} אליו` : 'לא היו מסמכים להעביר'}`)
      onClose()
    } catch (e) { setErr(/only finance staff/.test(e.message) ? 'רק מנהל או מנהל כספים יכול למזג ספקים' : e.message); setBusy(false) }
  }
  return (
    <Modal title="מיזוג ספקים" onClose={onClose} wide footer={<>
      <button type="button" className="fin-btn fin-btn--primary" disabled={!keep || !drops.length || busy} onClick={run}>{busy ? 'ממזג…' : `מיזוג לתוך "${keep?.name || ''}"`}</button>
      <button type="button" className="fin-btn fin-btn--ghost" onClick={onClose}>ביטול</button>
    </>}>
      <fieldset className="fin-tidy__keep">
        <legend>איזה רישום נשאר?</legend>
        {items.map((s) => (
          <label key={s.id} className={s.id === keepId ? 'is-on' : ''}>
            <input type="radio" name="fin-sup-keep" checked={s.id === keepId} onChange={() => setKeepId(s.id)} />
            <strong>{s.name}</strong>
            <small>{s.vat_id ? `ח.פ ${s.vat_id}` : 'בלי ח.פ'} · {sayDocs(stats[s.id]?.docs || 0)} · {money(stats[s.id]?.total || 0)}</small>
            <small>{s.status === 'active' ? 'מאושר' : s.status === 'pending' ? 'ממתין לאישור' : 'בארכיון'}</small>
          </label>
        ))}
      </fieldset>
      {keep && (
        <div className="fin-callout" role="status">
          <strong>מה יקרה</strong>
          <ul>
            <li>{moving ? `${sayDocs(moving)} ${moving === 1 ? 'יעבור' : 'יעברו'} ל"${keep.name}", וגם הכללים של ${drops.length === 1 ? 'הספק' : 'הספקים'} שמתמזגים.` : 'אין מסמכים להעביר.'}</li>
            <li>{drops.length === 1 ? `הרישום "${drops[0].name}" יימחק.` : `${drops.length} הרישומים האחרים יימחקו.`} הפעולה נרשמת ביומן.</li>
            {Object.keys(fill).length > 0 && <li>פרטים שחסרים ב"{keep.name}" יושלמו: {Object.keys(fill).map((k) => LABEL[k]).join(', ')}.</li>}
          </ul>
        </div>
      )}
      {err && <p className="fin-error" role="alert">{err}</p>}
    </Modal>
  )
}

export default function SupplierTidy({ stats, onDone }) {
  const { suppliers, can, go } = useFinance()
  const [skipped, setSkipped] = useState(() => { try { return JSON.parse(localStorage.getItem(SKIP_KEY) || '[]') } catch { return [] } })
  const groups = useMemo(() => supplierGroups(suppliers, skipped), [suppliers, skipped])
  const [merge, setMerge] = useState(null)
  const [open, setOpen] = useState(true)
  if (!can('edit') || !groups.length) return null
  const skip = (ids) => { const next = [...skipped, ...ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b].sort().join('|')))].slice(-300); setSkipped(next); try { localStorage.setItem(SKIP_KEY, JSON.stringify(next)) } catch { /* a preference only */ } }
  const sure = groups.filter((g) => g.sure).length
  return (
    <section className="fin-tidy" aria-label="ספקים כפולים">
      <header className="fin-tidy__head">
        <span className="fin-tidy__icon" aria-hidden="true"><Icon name="copy" size={20} /></span>
        <div>
          <h3>{groups.length === 1 ? 'ספקים שנראים כמו אחד' : `${groups.length} קבוצות של ספקים שנראים כמו אחד`}</h3>
          <p>{sure ? `${sure === 1 ? 'אחת מהן כמעט בוודאות כפילות' : `${sure} מהן כמעט בוודאות כפילויות`}: אותו ח.פ או אותו שם. ` : ''}מיזוג מעביר את המסמכים לרישום אחד, ושואל לפני שמשהו משתנה.</p>
        </div>
        <button type="button" className="fin-btn fin-btn--sm fin-btn--ghost" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'הסתרה' : 'הצגה'}</button>
      </header>
      {open && (
        <ul className="fin-tidy__list">
          {groups.map(({ items, why, sure: isSure }) => (
            <li key={items.map((s) => s.id).join('-')} className="fin-tidy__pair">
              <span className="fin-tidy__parts">
                {items.map((s) => <span key={s.id} className="is-main"><b>{stats[s.id]?.docs || 0}</b> {s.name} <i>· {money(stats[s.id]?.total || 0)}</i></span>)}
                <i className={isSure ? 'fin-sup-sure' : ''}>{isSure ? `כמעט בוודאות: ${why.join(', ')}` : `${why.join(', ')}, כדאי לבדוק`}</i>
              </span>
              <span className="fin-tidy__acts">
                {items.some((s) => stats[s.id]?.docs) && <button type="button" className="fin-btn fin-btn--sm fin-btn--ghost" onClick={() => openIds(go, items.flatMap((s) => stats[s.id]?.ids || []), `המסמכים של ${items.map((s) => `"${s.name}"`).join(' ו-')}`)}>לצפות במסמכים</button>}
                <button type="button" className="fin-btn fin-btn--sm fin-btn--ghost" onClick={() => skip(items.map((s) => s.id))}>לא כפילות</button>
                <button type="button" className="fin-btn fin-btn--sm fin-btn--primary" onClick={() => setMerge(items)}>מיזוג</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {merge && <SupplierMerge items={merge} stats={stats} onClose={() => setMerge(null)} onDone={onDone} />}
    </section>
  )
}
