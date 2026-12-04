import { useMemo } from 'react'
import { Icon, Pill } from './ui.jsx'
import { money, nameOf } from './format.js'
import { REL_LABEL, claimCheck, factSummary, kindLabel, kindOf, linesCheck, moneyRole, nextSteps, relationsOf, understandingOf } from './understand.js'

/* "הבנת המסמך": the document explained in words, before its fields. What it is and what it does to the books, a short
   summary, the money (a contractor's claim broken down), the rows of its table checked against the total, the
   documents it relates to and why, what the reader noticed, and what to do next. Nothing here changes the document:
   a step opens a field, another document or a screen, and the person decides. Long parts fold (a phone first). */
const ROLE = {
  expense: ['הוצאה', 'ok'], proof: ['אישור תשלום: לא נספר כהוצאה שנייה', 'info'], credit: ['זיכוי: מקטין הוצאה', 'info'],
  claim: ['דרישת תשלום: חוב, לא חשבונית מס', 'warn'], offer: ['הצעה או הזמנה: לא הוצאה', 'muted'], record: ['תיעוד: בלי סכום לתשלום', 'muted'],
  admin: ['אישור או טופס', 'muted'], other: ['מסמך', 'muted'],
}
const LINE_STATE = {
  ok: ['השורות מסתכמות לסכום המסמך', 'ok'], line_math: ['השורות מסתכמות, אבל בשורה מסוימת הכמות כפול המחיר לא שווה לסה״כ', 'warn'],
  mismatch: null, partial: null, no_total: ['אין סכום במסמך להשוות אליו', 'muted'],
}

export default function Understanding({ doc, documents = [], businesses = [], projects = [], onStep, onOpen }) {
  const u = understandingOf(doc)
  const k = kindOf(doc)
  const role = moneyRole(k)
  const lines = useMemo(() => linesCheck(doc), [doc])
  const claim = useMemo(() => claimCheck(doc), [doc])
  const relations = useMemo(() => relationsOf(doc, documents), [doc, documents])
  const steps = useMemo(() => nextSteps(doc, { relations, lines, claim }), [doc, relations, lines, claim])
  const company = doc.business_id ? nameOf(businesses, doc.business_id) : ''
  const project = doc.project_id ? nameOf(projects, doc.project_id) : ''
  const summary = u?.summary ? String(u.summary).split(/\n+/).map((s) => s.trim()).filter(Boolean) : factSummary(doc, { company, project })
  const cur = doc.currency || 'ILS'
  const [roleText, roleTone] = ROLE[role] || ROLE.other
  const conf = Number(u?.kind_confidence)
  const items = Array.isArray(u?.line_items) ? u.line_items : []
  const lineNote = lines.state === 'mismatch' ? [`סכום השורות ${money(lines.sum, cur)} לא שווה ל${lines.basis === 'total' ? 'סכום הכולל' : 'סכום לפני מע״מ'} ${money(lines.target, cur)} (הפרש ${money(lines.diff, cur)})`, 'warn']
    : lines.state === 'partial' ? [`ב-${lines.missing} שורות לא נקרא סה״כ, לכן אי אפשר לבדוק את הסכום`, 'warn'] : LINE_STATE[lines.state]

  return (
    <section className="fin-und" aria-label="הבנת המסמך">
      <header className="fin-und__head">
        <div className="fin-und__kind">
          <strong>{kindLabel(k)}</strong>
          <Pill tone={roleTone}>{roleText}</Pill>
          {Number.isFinite(conf) && conf < 0.75 && <Pill tone="warn" title="הקורא לא בטוח בסוג המסמך">סוג לא ודאי</Pill>}
        </div>
        {u?.purpose && <p className="fin-und__purpose">{u.purpose}</p>}
      </header>

      <div className="fin-und__summary">
        <span className="fin-und__label"><Icon name="sparkle" size={14} /> {u?.summary ? 'סיכום מהמסמך' : 'סיכום מהפרטים שנקראו'}</span>
        <ul>{summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
      </div>

      {claim && (
        <details className="fin-und__part" open>
          <summary>חשבון לפי חוזה{claim.problems.length ? <Pill tone="warn">לבדיקה</Pill> : null}</summary>
          <dl className="fin-und__claim">
            {[['ערך החוזה', claim.contract], ['חשבונות קודמים', claim.before], ['שולם עד כה', claim.paid], ['החשבון הזה', claim.now], ['מצטבר עד היום', claim.cumulative], ['עיכבון', claim.retention], ['קיזוז מקדמה', claim.advance], ['לתשלום עכשיו', claim.due], ['יתרת חוזה', claim.contractLeft]]
              .filter(([, v]) => v !== null && v !== undefined)
              .map(([l, v]) => <div key={l} className={l === 'לתשלום עכשיו' ? 'is-key' : ''}><dt>{l}</dt><dd>{money(v, cur)}</dd></div>)}
          </dl>
          {claim.problems.map((p) => <p key={p} className="fin-und__warn"><Icon name="alert" size={14} /> {p}</p>)}
          <p className="fin-und__hint">כל סכום כפי שהודפס. סכום שלא מופיע במסמך לא מחושב ולא מוצג.</p>
        </details>
      )}

      {items.length > 0 && (
        <details className="fin-und__part" open={items.length <= 6}>
          <summary>שורות המסמך <span className="fin-und__count">{items.length}</span>{lines.state === 'mismatch' || lines.state === 'partial' ? <Pill tone="warn">לא מסתכם</Pill> : lines.state === 'ok' ? <Pill tone="ok">מסתכם</Pill> : null}</summary>
          <div className="fin-und__table" role="region" aria-label="שורות המסמך" tabIndex={0}>
            <table>
              <thead><tr><th>תיאור</th><th>כמות</th><th>מחיר</th><th>סה״כ</th></tr></thead>
              <tbody>{items.map((l, i) => (
                <tr key={i} className={lines.badLines?.includes(i) ? 'is-bad' : ''}>
                  <td>{l.description || '—'}{l.page ? <small> · עמ׳ {l.page}</small> : null}</td>
                  <td className="fin-num">{l.quantity ?? '—'}{l.unit ? ` ${l.unit}` : ''}</td>
                  <td className="fin-num">{l.unit_price != null ? money(l.unit_price, cur) : '—'}</td>
                  <td className="fin-num">{l.total != null ? money(l.total, cur) : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {lineNote && <p className={`fin-und__line is-${lineNote[1]}`}><Icon name={lineNote[1] === 'ok' ? 'check' : 'alert'} size={14} /> {lineNote[0]}</p>}
        </details>
      )}

      {relations.length > 0 && (
        <details className="fin-und__part" open>
          <summary>מסמכים קשורים <span className="fin-und__count">{relations.length}</span></summary>
          <ul className="fin-und__rels">
            {relations.map((r) => (
              <li key={r.id}>
                <button type="button" className="fin-und__rel" onClick={() => onOpen?.(r.id)}>
                  <span className="fin-und__rel-what">{REL_LABEL[r.rel]} <b>{kindLabel(kindOf(r.doc))} {r.doc.doc_number || ''}</b></span>
                  <span className="fin-und__rel-sum">{r.doc.total_amount != null ? money(r.doc.total_amount, r.doc.currency || 'ILS') : ''}</span>
                </button>
                <span className="fin-und__why">{r.reasons.join(' · ')}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {((u?.findings || []).length > 0 || (u?.missing || []).length > 0 || u?.payment_terms || u?.payment_evidence) && (
        <details className="fin-und__part" open>
          <summary>מה עוד כתוב במסמך</summary>
          <ul className="fin-und__notes">
            {u?.payment_terms && <li><Icon name="clock" size={14} /> תנאי תשלום: {u.payment_terms}</li>}
            {u?.payment_evidence && <li><Icon name="check" size={14} /> {u.payment_status === 'paid' ? 'שולם' : u.payment_status === 'partial' ? 'שולם חלקית' : 'מצב תשלום'}: "{u.payment_evidence}"</li>}
            {(u?.findings || []).map((f, i) => <li key={`f${i}`} className={f.level === 'warn' ? 'is-warn' : ''}><Icon name={f.level === 'warn' ? 'alert' : 'info'} size={14} /> {f.text}</li>)}
            {(u?.missing || []).map((m, i) => <li key={`m${i}`} className="is-warn"><Icon name="alert" size={14} /> חסר במסמך: {m}</li>)}
          </ul>
        </details>
      )}

      {steps.length > 0 && (
        <div className="fin-und__steps">
          <span className="fin-und__label">מה כדאי לעשות</span>
          <ul>
            {steps.map((s) => (
              <li key={s.key}>
                <span><strong>{s.label}</strong><small>{s.why}</small></span>
                {onStep && ['company', 'project', 'lines', 'claim', 'approve', 'export', 'duplicate'].includes(s.key) && (
                  <button type="button" className="fin-btn fin-btn--sm" onClick={() => onStep(s.key)}>{s.key === 'approve' ? 'לאישור' : s.key === 'export' ? 'לשליחה' : 'פתיחה'}</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!u && <p className="fin-und__hint">המסמך נקרא לפני שנוספה הקריאה המעמיקה. "קריאה מחדש" תוסיף שורות, סיכום וקשרים.</p>}
    </section>
  )
}
