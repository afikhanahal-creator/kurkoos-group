import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSession } from './session.js'
import { useFinance } from './FinanceApp.jsx'
import * as api from './api.js'
import { ROLE, ago, date, money, nameOf, thisMonth } from './format.js'
import { Card, Empty, Field, Icon, InfoTip, Modal, MoreMenu, Pill, Toggle, useAsync, askConfirm } from './ui.jsx'
import Select from './Select.jsx'
import { CompanyMark, reportOf } from './CompanySettings.jsx'

const ROLE_DESC = {
  admin: 'הכול: הגדרות, משתמשים, חיבורים, אינטגרציות, מסמכים וייצוא',
  finance_manager: 'מסמכים, בדיקה ואישור, דוחות, ייצוא, ספקים, פרויקטים וכללים',
  employee: 'מעלה מסמכים, מחבר תיבות, ורואה רק את המסמכים שהביא',
  accountant: 'צפייה במסמכים מאושרים, דוחות, הורדות והיסטוריית ייצוא. בלי גישה לניהול',
}

const ROLE_TONE = { admin: 'done', finance_manager: 'ok', employee: 'muted', accountant: 'info' }
const TABS = [['members', 'חברי ארגון'], ['security', 'כניסות ואבטחה'], ['companies', 'חברות'], ['usage', 'שימוש']]
const EV = { signed_in: 'כניסה', failed: 'ניסיון כניסה שנכשל', mfa_enrolled: 'הוגדר אימות דו-שלבי', mfa_verified: 'אימות דו-שלבי', mfa_failed: 'קוד אימות שגוי', mfa_removed: 'הוסר אימות דו-שלבי', signed_out_all: 'יציאה מכל המכשירים', sessions_ended: 'נותק מכל המכשירים ע״י מנהל', blocked: 'נחסם', unblocked: 'הופעל מחדש', idle_timeout: 'נותק אחרי חוסר פעילות' }
const EV_TONE = { failed: 'attn', mfa_failed: 'attn', blocked: 'attn', sessions_ended: 'warn', idle_timeout: 'muted', signed_in: 'ok', mfa_enrolled: 'ok', mfa_verified: 'ok' }
const initials = (m) => (m.full_name || m.email || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()

const ROLE_PICK = [
  ['accountant', 'רואה חשבון', 'רואה מסמכים מאושרים ודוחות, ומוריד חבילות. לא משנה כלום.'],
  ['employee', 'חבר/ת צוות', 'מעלה קבלות, מחבר תיבה וטלפון, ורואה רק את מה שהביא.'],
  ['finance_manager', 'מנהל/ת כספים', 'בודק, מתקן ומאשר מסמכים, ומייצא לרו״ח.'],
  ['admin', 'מנהל מערכת', 'הכול, כולל משתמשים, חיבורים והגדרות.'],
]
/* The companies of the group as cards: the company's own logo (or its initial until one is uploaded), who works on it,
   how much it holds, who its accountant is and which accounting software its documents go to. The card opens the company. */
function CompaniesGrid() {
  const { members, businesses, mailboxes, documents, can, go } = useFinance()
  // what a company's documents go to: a direct connection (fin_integrations), or an intake address of a software, which is an
  // automatic delivery whose name carries the software's tag ("[costapp] CostApp") — the same reading as the connections screen
  const soft = useAsync(() => Promise.all([api.loadIntegrations().catch(() => []), api.loadOutbound().catch(() => [])]).then(([direct, routes]) => [
    ...(direct || []).filter((i) => i.enabled && !['file', 'hashavshevet'].includes(i.provider)),
    ...(routes || []).filter((o) => o.enabled && o.kind === 'email' && /^\[[a-z0-9_]+\]\s*/.test(o.name || '')).map((o) => ({ business_id: o.business_id, name: o.name.replace(/^\[[a-z0-9_]+\]\s*/, '') })),
  ]), [])
  const manage = can('manage')
  if (!businesses.length) return <Empty title="עוד אין חברות" icon="company" action={<button type="button" className="fin-btn fin-btn--primary" onClick={() => go('/companies')}>הוספת חברה</button>}>החברות בקבוצה, עם ח.פ ומייל של רו״ח.</Empty>
  const softwareOf = (b) => { const l = soft.data || []; return l.find((i) => i.business_id === b.id) || l.find((i) => !i.business_id) }
  const many = (n, one, more) => (n === 1 ? one : more)
  return (
    <ul className="fin-cogrid">
      {businesses.map((b) => {
        const people = members.filter((m) => m.active && (!m.business_ids?.length || m.business_ids.includes(b.id))).length
        const boxes = mailboxes.filter((x) => x.business_id === b.id && x.status !== 'revoked').length
        const docs = documents.filter((d) => d.business_id === b.id && !['rejected', 'duplicate'].includes(d.status)).length
        const sw = softwareOf(b); const logo = reportOf(b).logo; const off = b.active === false
        return (
          <li key={b.id} className={`fin-cocard ${off ? 'is-off' : ''}`}>
            <button type="button" className="fin-cocard__open" onClick={() => go(`/companies/${b.id}`)} aria-label={`פתיחת ${b.name}`}>
              <span className="fin-cocard__top">
                <span className={`fin-cocard__logo ${logo ? '' : 'is-empty'}`}><CompanyMark b={b} size={64} /></span>
                <span className="fin-cocard__name"><strong>{b.name}</strong><small>{b.vat_id ? <>ח.פ <bdi>{b.vat_id}</bdi></> : 'בלי ח.פ'}</small></span>
                <Pill tone={off ? 'muted' : 'ok'}>{off ? 'בארכיון' : 'פעילה'}</Pill>
              </span>
              <span className="fin-cocard__figs">
                <span><b>{people.toLocaleString('he-IL')}</b><small>{many(people, 'משתמש', 'משתמשים')}</small></span>
                <span><b>{boxes.toLocaleString('he-IL')}</b><small>{many(boxes, 'תיבת מייל', 'תיבות מייל')}</small></span>
                <span><b>{docs.toLocaleString('he-IL')}</b><small>{many(docs, 'מסמך', 'מסמכים')}</small></span>
              </span>
              <span className="fin-cocard__facts">
                <span><Icon name="users" size={15} /><small>רו״ח</small><em>{b.accountant_name || b.accountant_email ? <>{b.accountant_name}{b.accountant_name && b.accountant_email ? ' · ' : ''}{b.accountant_email && <bdi dir="ltr">{b.accountant_email}</bdi>}</> : 'עוד לא הוגדר'}</em></span>
                <span><Icon name="plug" size={15} /><small>תוכנה</small><em>{sw ? sw.name : 'ייצוא קבצים'}</em></span>
              </span>
            </button>
            {manage && !logo && <button type="button" className="fin-link fin-cocard__addlogo" onClick={() => go('/settings?tab=companies')}>הוספת לוגו</button>}
          </li>
        )
      })}
      {manage && (
        <li className="fin-cocard fin-cocard--add">
          <button type="button" className="fin-cocard__open" onClick={() => go('/companies')}>
            <span className="fin-cocard__plus" aria-hidden="true"><Icon name="plus" size={24} /></span>
            <strong>הוספת חברה</strong>
            <small>שם, ח.פ, לוגו ורואה החשבון של החברה</small>
          </button>
        </li>
      )}
    </ul>
  )
}

function RolePick({ value, onChange }) {
  return (
    <fieldset className="fin-field fin-field--wide fin-rolepick"><legend className="fin-field__label">תפקיד</legend>
      {ROLE_PICK.map(([k, title, desc]) => (
        <label key={k} className={`fin-rolecard ${value === k ? 'is-on' : ''}`}>
          <input type="radio" name="fin-role" value={k} checked={value === k} onChange={() => onChange(k)} />
          <span><strong>{title}</strong><small>{desc}</small></span>
        </label>
      ))}
    </fieldset>
  )
}
function InviteGuide({ onClose, onInvite }) {
  return (
    <Modal title="הזמנת רו״ח או חבר צוות, שלב אחרי שלב" onClose={onClose} footer={<><button type="button" className="fin-btn fin-btn--primary" onClick={onInvite}>להזמנה</button><button type="button" className="fin-btn fin-btn--ghost" onClick={onClose}>סגירה</button></>}>
      <ol className="fin-guide__steps fin-guide__steps--modal">
        <li><strong>בוחרים תפקיד.</strong> רו״ח רואה רק מסמכים מאושרים ודוחות. חבר צוות מעלה קבלות ורואה רק את שלו. מנהל כספים מאשר ומייצא.</li>
        <li><strong>מגבילים לחברות</strong> (לא חובה). רו״ח של חברה אחת יראה רק אותה. ההגבלה נאכפת במסד הנתונים, לא רק במסך.</li>
        <li><strong>שולחים.</strong> המוזמן מקבל מייל עם קישור להגדרת סיסמה, ומופיע כאן כ"ממתין להצטרפות" עד הכניסה הראשונה.</li>
        <li><strong>עדיין לא נכנס?</strong> בתפריט שליד השם: "שליחת ההזמנה שוב".</li>
        <li><strong>מישהו עזב?</strong> משביתים אותו. ההיסטוריה שלו נשארת ביומן, והגישה נחסמת מיד.</li>
      </ol>
    </Modal>
  )
}

function Usage() {
  const { documents, mailboxes } = useFinance()
  const usage = useAsync(() => api.storageUsage(), [])
  const runs = useAsync(() => api.loadAgentRuns(500), [])
  const phones = useAsync(() => api.loadWhatsappSenders(), [])
  const clouds = useAsync(() => api.loadCloudTargets(), [])
  const month = thisMonth()
  const docsMonth = documents.filter((d) => String(d.created_at || '').slice(0, 7) === month)
  const reads = (runs.data || []).filter((r) => r.agent === 'ocr' && String(r.started_at).slice(0, 7) === month).reduce((a, r) => a + (r.processed || 0), 0)
  const quota = Number(usage.data?.quota_bytes) || 1024 ** 3
  const pct = usage.data ? (usage.data.storage_bytes / quota) * 100 : null
  const fin = usage.data?.buckets?.['finance-docs'] || 0
  return (
    <div className="fin-stack">
      <section className="fin-org-panel">
        <h3>אחסון</h3>
        {pct === null ? <p className="fin-muted">{usage.loading ? 'טוען…' : 'נתוני האחסון לא זמינים.'}</p> : (
          <>
            <div className="fin-org-stat"><strong>{pct.toFixed(1)}%</strong><span>מ-{Math.round(quota / 1024 ** 3)}GB של הארגון</span></div>
            <div className={`fin-meter ${pct >= 75 ? 'is-bad' : pct >= 60 ? 'is-warn' : ''}`} role="meter" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="שימוש באחסון"><span style={{ width: `${Math.min(100, pct)}%` }} /></div>
            <p className="fin-muted fin-small">מסמכי הכספים תופסים {(fin / 1024 ** 2).toFixed(1)}MB. המכסה משותפת לכל האתר, ולכן קליטת מסמכים נעצרת ב-75%.</p>
          </>
        )}
      </section>
      <section className="fin-org-panel">
        <h3>החודש</h3>
        <dl className="fin-org-grid">
          <div><dt>מסמכים שנקלטו</dt><dd>{docsMonth.length}</dd></div>
          <div><dt>קריאות AI</dt><dd>{reads}</dd></div>
          <div><dt>סכום המסמכים</dt><dd>{money(docsMonth.filter((d) => !['rejected', 'duplicate'].includes(d.status)).reduce((a, d) => a + Number(d.total_amount || 0), 0))}</dd></div>
          <div><dt>תיבות מייל</dt><dd>{mailboxes.filter((m) => m.status !== 'revoked').length}</dd></div>
          <div><dt>טלפונים סורקים</dt><dd>{(phones.data || []).filter((p) => p.active).length}</dd></div>
          <div><dt>חיבורי ענן</dt><dd>{(clouds.data || []).filter((c) => c.status !== 'revoked').length}</dd></div>
        </dl>
        <p className="fin-muted fin-small">המערכת פנימית ואין בה חיוב לפי משתמש. העלות היחידה שמשתנה היא קריאות ה-AI, לפי המפתח של Anthropic.</p>
      </section>
    </div>
  )
}

/* every sign-in, failed attempt, second step and block, newest first; the figures a security review asks for */
function SecurityTab({ members, seen }) {
  const events = useAsync(() => api.loadLoginEvents(300), [])
  const [kind, setKind] = useState('')
  const list = (events.data || []).filter((e) => !kind || (kind === 'bad' ? ['failed', 'mfa_failed', 'blocked'].includes(e.kind) : e.kind === kind))
  const day = Date.now() - 86400_000; const month = Date.now() - 30 * 86400_000
  const all = events.data || []
  const stale = members.filter((m) => m.active && seen[m.user_id]?.last_sign_in_at && new Date(seen[m.user_id].last_sign_in_at).getTime() < month)
  const stats = [
    ['כניסות ב-24 שעות', all.filter((e) => e.kind === 'signed_in' && new Date(e.at).getTime() > day).length],
    ['ניסיונות שנכשלו ב-24 שעות', all.filter((e) => e.kind === 'failed' && new Date(e.at).getTime() > day).length, 'attn'],
    ['מחוברים עכשיו', members.filter((m) => seen[m.user_id]?.sessions > 0).length],
    ['עם אימות דו-שלבי', `${members.filter((m) => seen[m.user_id]?.mfa).length}/${members.filter((m) => m.active).length}`],
    ['חסומים', members.filter((m) => !m.active).length],
    ['לא נכנסו 30 יום', stale.length, stale.length ? 'warn' : ''],
  ]
  const who = (e) => members.find((m) => m.user_id === e.user_id)?.full_name || e.email || '—'
  const dev = (ua) => { ua = ua || ''; const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''; const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ''; return [br, os].filter(Boolean).join(' · ') }
  return (
    <div className="fin-stack">
      <div className="fin-org-stats">{stats.map(([l, v, t]) => <div key={l} className={`fin-org-stat ${t ? `is-${t}` : ''}`}><strong>{v}</strong><span>{l}</span></div>)}</div>
      {stale.length > 0 && <p className="fin-note fin-note--warn"><Icon name="alert" size={16} /> לא נכנסו 30 יום: {stale.map((m) => m.full_name || m.email).join(', ')}. שקלו לחסום חשבונות שלא בשימוש.</p>}
      <div className="fin-filters">
        <Select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="סוג אירוע"><option value="">כל האירועים</option><option value="bad">כשלונות וחסימות</option>{Object.entries(EV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      </div>
      {events.loading ? <p className="fin-muted">טוען…</p> : !list.length ? <Empty title="אין אירועים" icon="shield">כל כניסה, ניסיון שנכשל וחסימה יירשמו כאן.</Empty> : (
        <div className="fin-table-wrap">
          <table className="fin-table fin-table--log">
            <thead><tr><th>מתי</th><th>אירוע</th><th>מי</th><th className="fin-col-md">מכשיר</th><th className="fin-col-lg">IP</th></tr></thead>
            <tbody>{list.map((e) => (
              <tr key={e.id} className={['failed', 'mfa_failed', 'blocked'].includes(e.kind) ? 'is-err' : ''}>
                <td data-label="מתי"><span className="fin-nowrap">{ago(e.at)}</span></td>
                <td data-label="אירוע"><Pill tone={EV_TONE[e.kind] || 'muted'}>{EV[e.kind] || e.kind}</Pill>{e.new_device && <span className="fin-acc__sub"> מכשיר חדש</span>}</td>
                <td data-label="מי" className="fin-td-main">{who(e)}</td>
                <td data-label="מכשיר" className="fin-col-md">{dev(e.user_agent) || '—'}</td>
                <td data-label="IP" className="fin-col-lg fin-ltr">{e.ip || '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default function Users() {
  const { members, businesses, mailboxes, documents, reload, go } = useFinance()
  const me = useSession()
  const [params, setParams] = useSearchParams()
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'members'
  const meta = useAsync(() => api.callServer('members-meta').catch(() => ({ users: [] })), [members.length])
  const [invite, setInvite] = useState(null)
  const [edit, setEdit] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [term, setTerm] = useState('')
  const [role, setRole] = useState('')
  const [sort, setSort] = useState('name')
  const [guide, setGuide] = useState(false)
  const newInvite = () => { setGuide(false); setInvite({ email: '', full_name: '', role: 'accountant', business_ids: null }) }
  const admins = members.filter((m) => m.role === 'admin' && m.active).length
  const seen = useMemo(() => Object.fromEntries((meta.data?.users || []).map((u) => [u.id, u])), [meta.data])
  const pendingOf = (m) => meta.data && seen[m.user_id] && !seen[m.user_id].last_sign_in_at
  const pending = members.filter((m) => m.active && pendingOf(m)).length
  const shown = members
    .filter((m) => (!role || m.role === role) && (!term.trim() || `${m.full_name || ''} ${m.email}`.toLowerCase().includes(term.trim().toLowerCase())))
    .sort((a, b) => (sort === 'name' ? (a.full_name || a.email).localeCompare(b.full_name || b.email, 'he') : String(b.created_at).localeCompare(String(a.created_at))))

  const send = async (e) => {
    e.preventDefault(); setBusy(true); setMsg('')
    try { const r = await api.callServer('invite', invite); setInvite(null); setMsg(inviteSaid(r, invite.email)); reload() } catch (e2) { setMsg(e2.message) } finally { setBusy(false) }
  }
  const resend = async (m) => {
    setMsg('')
    try { const r = await api.callServer('invite', { email: m.email, full_name: m.full_name || '', role: m.role, business_ids: m.business_ids }); setMsg(inviteSaid(r, m.email, true)) } catch (e) { setMsg(e.message) }
  }
  const save = async (e) => {
    e.preventDefault()
    if (edit.user_id === me?.id && edit.role !== 'admin' && admins <= 1) { setMsg('אי אפשר להוריד את מנהל המערכת האחרון'); return }
    try {
      await api.updateMember(edit.user_id, { role: edit.role, full_name: edit.full_name || null, business_ids: edit.business_ids?.length ? edit.business_ids : null, active: edit.active, sole_approver: !!edit.sole_approver })
      setEdit(null); reload()
    } catch (e2) { setMsg(e2.message) }
  }
  // blocking goes through the server: the auth server refuses the sign-in and every open session ends now
  const setActive = async (m, active) => {
    if (m.user_id === me?.id) return
    if (!active && !(await askConfirm({ text: `לחסום את ${m.full_name || m.email}? הכניסה תיחסם וכל החיבורים הפתוחים שלו יינתקו עכשיו. ההיסטוריה נשמרת.`, ok: 'חסימה', danger: true }))) return
    try { const r = await api.callServer('member-block', { user_id: m.user_id, blocked: !active }); setMsg(active ? `${m.email} הופעל מחדש` : `${m.email} נחסם${r.sessions_ended ? `, ${r.sessions_ended} חיבורים נותקו` : ''}`); reload(); meta.reload() } catch (e) { setMsg(e.message) }
  }
  const endSessions = async (m) => {
    if (!(await askConfirm({ text: `לנתק את ${m.full_name || m.email} מכל המכשירים? הוא יצטרך להתחבר שוב.`, ok: 'ניתוק', danger: true }))) return
    try { const r = await api.callServer('member-end-sessions', { user_id: m.user_id }); setMsg(`${r.sessions_ended === 1 ? 'חיבור אחד נותק' : `${r.sessions_ended} חיבורים נותקו`}`); meta.reload() } catch (e) { setMsg(e.message) }
  }
  // a new phone or a deleted app: the person's authenticator is removed and they set it up again at the next sign-in
  const resetMfa = async (m) => {
    if (!(await askConfirm({ text: `לאפס את האימות הדו-שלבי של ${m.full_name || m.email}? האפליקציה הקיימת תפסיק לעבוד, החיבורים שלו יתנתקו, ובכניסה הבאה הוא יגדיר את האפליקציה מחדש.`, ok: 'איפוס', danger: true }))) return
    try { await api.callServer('member-mfa-reset', { user_id: m.user_id }); setMsg(`האימות הדו-שלבי של ${m.email} אופס. בכניסה הבאה הוא יגדיר אותו מחדש.`); meta.reload() } catch (e) { setMsg(e.message) }
  }
  const BizPick = ({ value, onChange }) => (
    <fieldset className="fin-field fin-field--wide fin-checkset"><legend className="fin-field__label">גישה לחברות</legend>
      <label className="fin-check"><input type="checkbox" checked={!value?.length} onChange={(e) => onChange(e.target.checked ? null : [])} /> כל החברות</label>
      {value && businesses.map((b) => <label key={b.id} className="fin-check"><input type="checkbox" checked={value.includes(b.id)} onChange={(e) => onChange(e.target.checked ? [...value, b.id] : value.filter((x) => x !== b.id))} /> {b.name}</label>)}
    </fieldset>
  )

  return (
    <div className="fin-stack fin-narrow">
      <div className="fin-titlerow">
        <h2 className="fin-pagehead__title">הארגון</h2>
        <InfoTip label="על ההרשאות">ההרשאות נאכפות במסד הנתונים עצמו: כל משתמש רואה רק את מה שהתפקיד והחברות שלו מתירים. משתמשים שאינם מנהלי מערכת לא יכולים לערוך את תוכן האתר.</InfoTip>
      </div>
      <div className="fin-seg fin-seg--wide" role="tablist" aria-label="חלקי הארגון">
        {TABS.map(([k, v]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setParams(k === 'members' ? {} : { tab: k }, { replace: true })}>{v}</button>)}
      </div>
      {msg && <p className="fin-note" role="status">{msg}</p>}

      {tab === 'members' && members.length <= 1 && (
        <div className="fin-hero-empty">
          <span className="fin-hero-empty__icon" aria-hidden="true"><Icon name="users" size={44} /></span>
          <h3>הזמינו את רואה החשבון או את חברי הצוות</h3>
          <p>תנו גישה לרו״ח או לאנשי הצוות. הם יקבלו הזמנה במייל, וכל אחד יראה רק את מה שהתפקיד שלו מתיר.</p>
          <button type="button" className="fin-btn fin-btn--primary fin-btn--wide" onClick={newInvite}>הזמנה</button>
          <button type="button" className="fin-link" onClick={() => setGuide(true)}>מדריך שלב אחרי שלב <Icon name="next" size={15} /></button>
        </div>
      )}
      {tab === 'members' && members.length > 1 && (
        <>
          <h3 className="fin-org-name">קבוצת קורקוס</h3>
          <div className="fin-org-stats">
            <div className="fin-org-stat"><Icon name="users" size={20} /><strong>{members.filter((m) => m.active).length}</strong><span>משתמשים פעילים</span></div>
            <div className="fin-org-stat"><Icon name="mail" size={20} /><strong>{meta.data ? pending : '…'}</strong><span>{pending === 1 ? 'הזמנה ממתינה' : 'הזמנות ממתינות'}</span></div>
          </div>
          <div className="fin-org-tools">
            <label className="fin-search"><Icon name="search" size={18} /><input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="חיפוש שם או מייל" aria-label="חיפוש לפי שם או אימייל" /></label>
            <Select className="fin-select" value={role} onChange={(e) => setRole(e.target.value)} aria-label="סינון לפי תפקיד"><option value="">כל התפקידים</option>{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            <button type="button" className="fin-icon-btn" onClick={() => setSort(sort === 'name' ? 'new' : 'name')} title={sort === 'name' ? 'ממוין לפי שם' : 'ממוין לפי הצטרפות'} aria-label={sort === 'name' ? 'מיון לפי הצטרפות' : 'מיון לפי שם'}><Icon name="sort" size={19} /></button>
          </div>
          <button type="button" className="fin-btn fin-btn--primary fin-btn--block-sm fin-users__add" onClick={newInvite}><Icon name="plus" size={18} /> הוספת רו״ח או חבר צוות</button>
          <div className="fin-section-head"><h3>חברי ארגון <span className="fin-count">{shown.length}</span></h3><button type="button" className="fin-link" onClick={() => setGuide(true)}>מדריך הזמנה</button></div>
          {!shown.length ? <Empty title="אין משתמשים שמתאימים לחיפוש" icon="users">נסו מילה אחרת או הסירו את הסינון.</Empty> : (
            <ul className="fin-member-list">
              {shown.map((m) => {
                const wait = pendingOf(m)
                return (
                  <li key={m.user_id} className="fin-member">
                    <button type="button" className="fin-member__main" onClick={() => setEdit({ ...m })} aria-label={`עריכת ${m.full_name || m.email}`}>
                      <span className="fin-avatar" aria-hidden="true">{initials(m)}</span>
                      <span className="fin-member__who"><strong>{m.full_name || m.email}{m.user_id === me?.id ? ' (את/ה)' : ''}</strong><small dir="ltr">{m.email}</small></span>
                    </button>
                    <div className="fin-member__foot">
                      <Pill tone={ROLE_TONE[m.role]}>{ROLE[m.role]}</Pill>
                      {m.sole_approver && <Pill tone="ok" title="האישור שלו מספיק לבד, גם מעל סף האישור הכפול">מאשר יחיד</Pill>}
                      <span className="fin-acc__sub">{m.business_ids?.length ? m.business_ids.map((b) => nameOf(businesses, b)).join(', ') : 'כל החברות'}</span>
                      <span className="fin-grow" />
                      {seen[m.user_id]?.mfa && <Pill tone="ok" title="אימות דו-שלבי פעיל"><Icon name="shield" size={12} /> 2FA</Pill>}
                      {seen[m.user_id]?.sessions > 0 && m.active && <span className="fin-acc__sub" title="חיבורים פתוחים">{seen[m.user_id].sessions === 1 ? 'מכשיר אחד מחובר' : `${seen[m.user_id].sessions} מכשירים מחוברים`}</span>}
                      {!m.active ? <Pill tone="attn">חסום</Pill> : wait ? <Pill tone="warn">ממתין להצטרפות</Pill> : <Pill tone="ok">פעיל</Pill>}
                      <MoreMenu label={`פעולות עבור ${m.email}`} items={[
                        { label: 'עריכה', onClick: () => setEdit({ ...m }) },
                        wait && m.active && { label: 'שליחת ההזמנה שוב', onClick: () => resend(m) },
                        m.user_id !== me?.id && seen[m.user_id]?.sessions > 0 && { label: 'ניתוק מכל המכשירים', onClick: () => endSessions(m) },
                        m.user_id !== me?.id && seen[m.user_id]?.mfa && { label: 'איפוס אימות דו-שלבי', onClick: () => resetMfa(m) },
                        m.user_id !== me?.id && { label: m.active ? 'חסימה' : 'הפעלה מחדש', onClick: () => setActive(m, !m.active), danger: m.active },
                      ]} />
                    </div>
                    {seen[m.user_id]?.last_sign_in_at && <small className="fin-member__seen">כניסה אחרונה {ago(seen[m.user_id].last_sign_in_at)} · הצטרף {date(m.created_at)}</small>}
                  </li>
                )
              })}
            </ul>
          )}
          <details className="fin-disclosure">
            <summary>מה כל תפקיד יכול</summary>
            <ul className="fin-kv">{Object.entries(ROLE).map(([k, v]) => <li key={k}><span>{v}</span><strong className="fin-kv__text">{ROLE_DESC[k]}</strong></li>)}</ul>
          </details>
        </>
      )}

      {tab === 'security' && <SecurityTab members={members} seen={seen} />}

      {tab === 'companies' && <CompaniesGrid />}

      {tab === 'usage' && <Usage />}
      {guide && <InviteGuide onClose={() => setGuide(false)} onInvite={newInvite} />}

      {invite && (
        <Modal title="הוספת רו״ח או חבר צוות" onClose={() => setInvite(null)} footer={<><button type="submit" form="fin-invite" className="fin-btn fin-btn--primary" disabled={busy}>{busy ? 'שולח…' : 'שליחת הזמנה'}</button><button type="button" className="fin-btn" onClick={() => setInvite(null)}>ביטול</button></>}>
          <form id="fin-invite" className="fin-form__grid" onSubmit={send}>
            <Field label="אימייל" wide><input type="email" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} dir="ltr" /></Field>
            <Field label="שם"><input value={invite.full_name} onChange={(e) => setInvite({ ...invite, full_name: e.target.value })} /></Field>
            <RolePick value={invite.role} onChange={(r) => setInvite({ ...invite, role: r })} />
            {BizPick({ value: invite.business_ids, onChange: (v) => setInvite({ ...invite, business_ids: v }) })}
          </form>
          <p className="fin-muted">המשתמש יקבל מייל עם קישור להגדרת סיסמה.</p>
        </Modal>
      )}
      {edit && (
        <Modal title={edit.full_name || edit.email} onClose={() => setEdit(null)} footer={<><button type="submit" form="fin-member" className="fin-btn fin-btn--primary">שמירה</button><button type="button" className="fin-btn" onClick={() => setEdit(null)}>ביטול</button></>}>
          <form id="fin-member" className="fin-form__grid" onSubmit={save}>
            <Field label="שם"><input value={edit.full_name || ''} onChange={(e) => setEdit({ ...edit, full_name: e.target.value })} /></Field>
            <Field label="תפקיד" hint={ROLE_DESC[edit.role]}><Select value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            {BizPick({ value: edit.business_ids, onChange: (v) => setEdit({ ...edit, business_ids: v }) })}
            {['admin', 'finance_manager'].includes(edit.role) && (
              <div className="fin-field fin-field--wide fin-field--row">
                <span className="fin-field__label">מאשר יחיד<small className="fin-field__hint">למנכ״ל: האישור שלו סוגר את המסמך לבד, גם מסמך מעל סף האישור הכפול, וגם מסמך שמישהו אחר כבר חתם עליו ראשון</small></span>
                <Toggle checked={!!edit.sole_approver} onChange={(v) => setEdit({ ...edit, sole_approver: v })} label="מאשר יחיד" />
              </div>
            )}
            <div className="fin-field fin-field--wide fin-field--row"><span className="fin-field__label">משתמש פעיל</span><Toggle checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label="משתמש פעיל" disabled={edit.user_id === me?.id} /></div>
          </form>
        </Modal>
      )}
    </div>
  )
}

/* what really happened with the invitation mail, in words (a mail that didn't go out is never reported as sent) */
function inviteSaid(r, email, again = false) {
  if (!r?.emailed) return `${email} נוסף, אבל המייל לא נשלח${r?.mail_error ? `: ${r.mail_error}` : ''}`
  if (r.existing) return `${email} נוסף. כבר יש לו חשבון, ונשלח אליו מייל שהוא יכול להיכנס עם הסיסמה שלו`
  return again ? `ההזמנה נשלחה שוב ל-${email}` : `נשלחה הזמנה ל-${email}`
}
