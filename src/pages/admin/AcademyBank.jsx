import { useMemo, useState } from 'react'
import { EMPTY } from '../../lib/academy/bank.js'
import { QuestionEdit } from './AcademyEdit.jsx'
import { Questions } from './AcademyParts.jsx'

/* the question bank of the academy: what the student gets, by chapter and level. A question that is not whole can be kept as a draft only */
export default function Bank({ course, titles, save, approve, stats }) {
  const [f, setF] = useState({ n: 'all', lv: 'all', st: 'all' }), [q, setQ] = useState(null), [busy, setBusy] = useState(false), all = course.bank || [], of = useMemo(() => new Map((stats?.hard || []).map((h) => [h.id, h])), [stats])
  const put = async (x, ok, more = {}) => { setBusy(true); try { if (await save({ q: x, ...more }, ok)) { setQ(null); return true } } finally { setBusy(false) } return false }
  if (q) return <QuestionEdit first={q} titles={titles} all={all} busy={busy} save={put} onClose={() => setQ(null)} />
  return <div className="ap-stack"><Questions all={all} titles={titles} hard={of} busy={busy} f={f} setF={setF} onAll={async (ids) => { setBusy(true); await approve(ids); setBusy(false) }} onNew={() => setQ({ ...EMPTY.one, n: titles[0].n, lv: 1, k: 'one', st: 'draft' })} onOpen={setQ} onCopy={(x) => setQ({ ...x, id: '', st: 'draft' })} onState={(x, st) => put({ ...x, st }, st === 'on' ? 'אושרה. הסטודנטים יקבלו אותה בתרגול הבא' : st === 'draft' ? 'חזרה כטיוטה' : 'עברה לארכיון. התשובות של הסטודנטים נשמרו')} /></div>
}
