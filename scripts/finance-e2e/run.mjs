import crypto from 'node:crypto'
// End-to-end acceptance test of KURKOOS FINANCE AI against the local stack (stack.sh + services.sh).
// Real database (RLS, triggers), real auth, real file storage, the real server code and the real UI in Chromium.
// Gmail and Claude are local stand-ins (fakes.mjs): the flow is real, the AI's reading quality is not tested here.
// Writes screenshots and results.json to $OUT.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import { execSync } from 'node:child_process'
import { ANON, SERVICE } from './keys.mjs'
const require = createRequire(import.meta.url)
const { chromium, devices } = require('playwright')

const OUT = process.env.OUT || '/var/tmp/fin-shots'
const APP = 'http://127.0.0.1:5180/admin/finance'
const SB = 'http://127.0.0.1:54321'
const FAKES = 'http://127.0.0.1:54400'
const FIX = '/var/tmp/finfix'
const meta = JSON.parse(fs.readFileSync(`${FIX}/meta.json`, 'utf8'))
fs.mkdirSync(OUT, { recursive: true })
for (const f of fs.readdirSync(OUT)) fs.rmSync(`${OUT}/${f}`, { recursive: true })

const results = []
const consoleErrors = []
function record(id, name, expected, actual, pass, shots = []) {
  results.push({ id, name, expected, actual, pass: !!pass, shots })
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id} ${name}\n      expected: ${expected}\n      actual:   ${actual}`)
}
const sql = (q) => execSync(`psql -At -h 127.0.0.1 -p 54329 -U postgres -c ${JSON.stringify(q)}`, { encoding: 'utf8' }).trim()
// a clean start for the morning report: no scheduled reports left over from an earlier run
try { sql("update fin_automations set config = config - 'reports' - 'templates' where key='morning_report'"); sql("delete from fin_settings where key like 'report_sent:%'") } catch { /* the tables are created further down on a first run */ }
const rest = async (path, token, init = {}) => {
  const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) } })
  const t = await r.text(); let d; try { d = JSON.parse(t) } catch { d = t }
  return { status: r.status, data: d }
}
const admin = (path, body) => fetch(`${SB}/auth/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json())
const login = async (email, password) => (await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }).then((r) => r.json())).access_token
const api = async (token, body) => { const r = await fetch('http://127.0.0.1:5180/api/finance', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json().catch(() => ({})) } }

// the reporting period "ready for the accountant" means (src/pages/finance/format.js), for the SQL of the checks below
const fmt = await import('../../src/pages/finance/format.js')
const nowPeriod = () => fmt.reportPeriod(fmt.periodKindOf(JSON.parse(sql("select coalesce(json_agg(json_build_object('active', active, 'archived_at', archived_at, 'report_settings', report_settings)), '[]') from fin_businesses") || '[]')))
const inNowPeriod = () => { const p = nowPeriod(); return `coalesce(issue_date, (email_date)::date, created_at::date) between '${p.from}' and '${p.to}'` }

// ---------- fresh state ----------
execSync(`psql -q -h 127.0.0.1 -p 54329 -U postgres -f ${new URL('./reset.sql', import.meta.url).pathname}`)
const fx = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8')); fx.mailboxes['broken@kurkoos.test'].failing = true; fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx, null, 1))
await fetch(`${FAKES}/__reset`)
// the archive scenarios below test the one-way rules (a file moved or renamed in Drive returns to its place); the
// two-way rules have their own scenario (SYNC2), which turns them on
sql("insert into fin_settings (key, value) values ('drive_two_way', 'false') on conflict (key) do update set value = 'false'")
await admin('admin/users', { email: 'admin@kurkoos.test', password: 'Passw0rd!x', email_confirm: true, user_metadata: { full_name: 'שלומי קורקוס' } })

// a UTF-8 locale: without it Chromium on Linux saves a download with a Hebrew name as "download"
const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'he-IL', acceptDownloads: true })
const page = await ctx.newPage()
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`))
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|websocket|realtime|Failed to load resource/i.test(m.text())) consoleErrors.push(m.text()) })
page.on('dialog', (d) => d.accept())
const shot = async (name, p = page) => { await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/${name}.png` }); return `${name}.png` }
const go = async (path, p = page) => { await p.goto(`${APP}${path}`); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(500) }
// waits for the dialog to close (a save can take longer than a fixed pause); a dialog that stays open (a validation error) goes on after 5 s
const modalSave = async (p = page) => { await p.locator('.fin-modal__foot .fin-btn--primary').first().click(); await p.waitForTimeout(900); await p.waitForSelector('.fin-modal', { state: 'detached', timeout: 5000 }).catch(() => {}) }
const lbl = (re, p = page) => p.getByLabel(re).first()
const waitProcessed = async (names) => { for (let i = 0; i < 40; i++) { if (sql(`select count(*) from fin_documents where file_name in (${names.map((n) => `'${n}'`).join(',')}) and status <> 'processing'`) === String(names.length)) return true; await page.waitForTimeout(500) } return false }
const nav = async (label) => {
  await page.waitForSelector('.fin__nav', { timeout: 30000 }).catch(() => {})   // the shell first: a reload takes a moment
  const it = page.locator('.fin__nav-item', { hasText: label }).first()
  if (!(await it.isVisible())) { const more = page.locator('.fin__nav-group.is-folded', { has: page.locator('.fin__nav-item', { hasText: label }) }).locator('.fin__nav-more').first(); if (await more.isVisible()) await more.click() }
  await it.click(); await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(500)
}

// ---------- T0: sign in, first admin ----------
await go('')
await page.fill('input[type=email]', 'admin@kurkoos.test'); await page.fill('input[type=password]', 'Passw0rd!x')
await page.click('button[type=submit]')
await page.getByRole('button', { name: 'אני מנהל/ת המערכת' }).click()
await page.waitForSelector('.fin__nav')
const navCount = await page.locator('.fin__nav-item').count()
const t0Shot = await shot('00-dashboard-empty')
await nav('הארגון ומשתמשים'); await page.waitForTimeout(600)
const heroTitle = await page.locator('.fin-hero-empty h3').innerText().catch(() => '')
const heroShot = await shot('66-team-empty')
await page.getByRole('button', { name: /מדריך שלב אחרי שלב/ }).click(); await page.waitForTimeout(300)
const guideSteps = await page.locator('.fin-modal .fin-guide__steps li').count()
const teamGuideShot = await shot('67-team-guide')
await page.getByRole('button', { name: 'להזמנה' }).click(); await page.waitForTimeout(300)
const roleCards = await page.locator('.fin-modal .fin-rolecard').count()
const roleDefault = await page.locator('.fin-modal .fin-rolecard.is-on').innerText()
const inviteShot = await shot('68-team-invite')
await page.locator('.fin-modal__foot .fin-btn', { hasText: 'ביטול' }).click()
record('TEAM', 'הזמנת רו״ח או צוות: מצב ריק ומדריך', 'כשבארגון רק המנהל: מסך הזמנה עם מדריך שלב אחרי שלב; טופס ההזמנה בוחר תפקיד בכרטיסים, וברירת המחדל היא רו״ח', `כותרת: "${heroTitle}"; שלבים: ${guideSteps}; כרטיסי תפקיד: ${roleCards}; ברירת מחדל: ${roleDefault.split('\n')[0]}`,
  /רואה החשבון/.test(heroTitle) && guideSteps === 5 && roleCards === 4 && /רואה חשבון/.test(roleDefault), [heroShot, teamGuideShot, inviteShot])
await nav('היסטוריית ייצוא'); await page.waitForTimeout(500)
const expEmpty = { art: await page.locator('.fin-firstexp__art').count(), steps: await page.locator('.fin-firstexp__steps li').count() }
await page.getByRole('button', { name: 'מדריך שלב אחרי שלב' }).click(); await page.waitForTimeout(200)
expEmpty.guide = await page.locator('.fin-firstexp__guide li').count()
const expEmptyShot = await shot('72-export-history-empty')
await page.getByRole('button', { name: 'בחירת מסמכים לשליחה' }).click(); await page.waitForTimeout(500)
expEmpty.to = new URL(page.url()).pathname.replace('/admin/finance', '')
record('EXP0', 'היסטוריית ייצוא ריקה: הסבר ודרך להתחיל', 'איור, 4 שלבים, מדריך מפורט, וכפתור שמוביל למסך השליחה לרו״ח', JSON.stringify(expEmpty), expEmpty.art === 1 && expEmpty.steps === 4 && expEmpty.guide === 4 && expEmpty.to === '/send', [expEmptyShot])
await nav('מרכז בקרה')
record('T0', 'כניסה והגדרת מנהל ראשון', 'המשתמש הראשון נהיה מנהל ורואה 32 פריטי תפריט (הקבוצות "קליטה" ו"מתקדם" מקופלות עד שנכנסים אליהן)', `${navCount} פריטי תפריט, תפקיד ${sql("select role from fin_members")}`, navCount === 32, [t0Shot])

// ---------- setup through the UI: companies, project ----------
await nav('חברות')
await page.locator('tbody tr').first().click(); await page.waitForTimeout(700)
await page.getByRole('button', { name: 'עריכה', exact: true }).click()
await lbl(/^מספר עוסק במע״מ/).fill(meta.IDS.kurkoos)
await lbl(/^מייל רו״ח/).fill('cpa@accountants.test')
await modalSave()
await nav('חברות')
await page.getByRole('button', { name: 'הוסף חברה' }).first().click()
await lbl(/^שם משפטי/).fill('קורקוס ביצוע')
await lbl(/^מספר עוסק במע״מ/).fill(meta.IDS.execution)
await modalSave()
await nav('חברות')
const companiesShot = await shot('01-companies')
await nav('פרויקטים')
await page.getByRole('button', { name: 'הוסף פרויקט' }).first().click()
await lbl(/^שם הפרויקט/).fill('מוהליבר 17')
await lbl(/^קוד פנימי/).fill('MOH-17')
await lbl(/^חברה משפטית/).selectOption({ label: 'קורקוס גרופ' })
await lbl(/^כתובת הפרויקט/).fill('מוהליבר 17, תל אביב')
await lbl(/^מילות זיהוי/).fill('מוהליבר')
await modalSave()
await nav('פרויקטים')
const projectsShot = await shot('02-projects')
record('S1', 'הקמת חברות ופרויקט מהממשק', 'שתי חברות עם ח.פ, פרויקט עם קוד ומילת מפתח', `${sql('select count(*) from fin_businesses where vat_id is not null')} חברות עם ח.פ, פרויקט: ${sql("select name||' '||code from fin_projects")}`, sql('select count(*) from fin_businesses where vat_id is not null') === '2' && sql('select count(*) from fin_projects') === '1', [companiesShot, projectsShot])

// ---------- T1: connect Gmail (OAuth round trip) ----------
await nav('חשבונות אימייל')
await page.getByRole('button', { name: 'חיבור Gmail' }).click()
await page.getByRole('button', { name: /המשך ל-Gmail/ }).click()
await page.waitForURL(/mailboxes\?connected=|mailboxes$/, { timeout: 15000 }); await page.waitForTimeout(800)
const t1 = sql("select email||'|'||status||'|'||(select count(*) from fin_mailbox_secrets) from fin_mailboxes")
record('T1', 'חיבור חשבון Gmail', 'זרימת OAuth מלאה: התיבה נשמרת מחוברת, הטוקן נשמר בטבלת הסודות בלבד', t1, t1 === 'invoices@kurkoos.test|active|1', [await shot('03-mailbox-connected')])
const anonSecrets = await rest('fin_mailbox_secrets?select=*', await login('admin@kurkoos.test', 'Passw0rd!x'))
record('SEC1', 'טוקן OAuth לא נגיש לדפדפן', 'גם מנהל מחובר לא יכול לקרוא את טבלת הסודות', `HTTP ${anonSecrets.status}`, anonSecrets.status === 401 || anonSecrets.status === 403 || (Array.isArray(anonSecrets.data) && anonSecrets.data.length === 0))

// ---------- T2 + T3: scan, find invoices, download originals ----------
await page.getByRole('button', { name: 'סנכרון כל החשבונות עכשיו' }).click()
await page.waitForSelector('.fin-note', { timeout: 60000 }); await page.waitForTimeout(800)
const scanMsg = await page.locator('.fin-note').first().innerText()
const docs = sql("select string_agg(coalesce(supplier_name,'?')||':'||status||':'||source, ', ' order by email_date) from fin_documents")
const files = sql("select count(*) from storage.objects where bucket_id='finance-docs'")
record('T2', 'סריקת התיבה וזיהוי חשבוניות', 'נמצאות חשבוניות גם כשהנושא לא אומר "חשבונית" (Bezeq statement) וגם קבלה בגוף המייל; הניוזלטר מדולג', `${scanMsg} → ${docs}`, /בזק/.test(docs) && /פז/.test(docs) && /טמבור/.test(docs) && !/קטלוג/.test(docs), [await shot('04-scan-result')])
const dupPdf = sql("select count(*) from fin_documents where file_name='tambour-4521.pdf'")
const skippedLog = sql("select details->>'not_financial' from fin_agent_runs where agent='collector' order by started_at desc limit 1")
record('T3', 'הורדת הקובץ המקורי', 'כל מסמך כספי נשמר בדלי הפרטי; אותו PDF שהגיע פעמיים נשמר פעם אחת; הדילוג על הניוזלטר נרשם', `${files} קבצים בדלי, tambour-4521.pdf ${dupPdf} פעם; דולגו: ${skippedLog}`, Number(files) >= 4 && dupPdf === '1' && /קטלוג/.test(skippedLog || ''))
const failedNow = sql("select status||':'||attempts from fin_documents where supplier_name is null or file_name='electra-778.pdf'")

// ---------- T4 + T5: extraction shown in the dashboard ----------
await nav('כל המסמכים')
const listShot = await shot('05-documents')
const row = page.locator('tbody tr', { hasText: 'טמבור' }).filter({ hasNotText: 'העתק' }).first()
await row.click(); await page.waitForSelector('.fin-panel'); await page.waitForTimeout(1500)
const field = (p, label) => p.locator('.fin-panel .fin-field').filter({ has: p.locator('.fin-field__label', { hasText: new RegExp(`^${label}`) }) }).first()
const val = async (label) => field(page, label).locator('input, select').first().inputValue()
const got = { supplier: await val('ספק'), number: await val('מספר מסמך'), date: await val('תאריך'), vat: await val('מע״מ'), total: await val('סה״כ') }
const panelShot = await shot('06-review-tambour')
record('T4', 'חילוץ ספק, מספר, תאריך, מע״מ וסה״כ', `טמבור · 4521 · ${meta.D.tambour} · 549.15 · 3600`, `${got.supplier} · ${got.number} · ${got.date} · ${got.vat} · ${got.total}`, got.supplier.includes('טמבור') && got.number === '4521' && got.date === meta.D.tambour && Number(got.vat) === 549.15 && Number(got.total) === 3600, [panelShot])
const sugg = await page.locator('.fin-suggest', { hasText: 'מוהליבר 17' }).count()
await page.getByRole('tab', { name: /בקרה/ }).click(); await page.waitForTimeout(300)
const checksShot = await shot('07-review-checks')
await page.getByRole('tab', { name: 'פרטים' }).click()
record('A6', 'הצעת פרויקט לפי מילת מפתח, בלי שיוך אוטומטי', 'מוצעת "מוהליבר 17" אבל השדה נשאר ריק עד שאדם מחיל', `הצעות: ${sugg}, project_id: ${sql("select coalesce(project_id::text,'ריק') from fin_documents where file_name='tambour-4521.pdf'")}`, sugg === 1 && sql("select project_id is null from fin_documents where file_name='tambour-4521.pdf'") === 't', [checksShot])
await page.keyboard.press('Escape'); await page.waitForTimeout(400)
await nav('מרכז בקרה')
const tile = async (k) => Number((await page.locator(`.fin-tile[data-k="${k}"] .fin-tile__value`).innerText()).trim())
const homeNums = { fresh: await tile('fresh'), review: await tile('review'), ready: await tile('ready') }
const homeWant = { fresh: Number(sql("select count(*) from fin_documents where created_at > now() - interval '7 days' and status in ('review','processing','failed')")), review: Number(sql("select count(*) from fin_documents where status='review'")), ready: Number(sql(`select count(*) from fin_documents where status='approved' and exported_at is null and ${inNowPeriod()}`)) }
const recentRows = await page.locator('.fin-recent li').count()
const sources = (await page.locator('.fin-sources').innerText()).replace(/\s+/g, ' ')
const homeShot = await shot('05-home')
record('T5', 'המסמכים מופיעים במרכז הבקרה', 'המספרים (חדשים, לבדיקה, מוכנים לרו״ח) מחושבים מהרשומות; המסמכים האחרונים מופיעים; מצב האיסוף מראה את התיבה המחוברת', `במסך: ${JSON.stringify(homeNums)}; במסד: ${JSON.stringify(homeWant)}; אחרונים: ${recentRows}; איסוף: ${sources.slice(0, 80)}`, JSON.stringify(homeNums) === JSON.stringify(homeWant) && recentRows > 0 && /invoices@kurkoos\.test/.test(sources), [homeShot])

// ---------- T6: an uploaded duplicate ----------
await nav('כל המסמכים')
await page.getByRole('button', { name: 'הוספת מסמכים' }).click()
await page.locator('[data-testid=upload-input]').setInputFiles(`${FIX}/tambour-4521.pdf`)
await page.waitForSelector('.fin-drop__msg', { timeout: 20000 })
const dupMsg = await page.locator('.fin-drop__msg').innerText()
// an email copy of the same invoice (another file, the same supplier and number) is not a second document: it joins the original
const copyStatus = sql("select count(*) from fin_documents where file_name='tambour-4521-copy.pdf'")
const copyJoined = sql("select count(*) from fin_document_attachments a join fin_documents d on d.id=a.document_id where a.file_name='tambour-4521-copy.pdf' and d.file_name='tambour-4521.pdf' and a.note like 'אותו מסמך הגיע גם%'")
record('T6', 'זיהוי כפילות במסמך שמועלה', 'העלאת אותו PDF נחסמת כ"כפילות"; עותק אחר במייל עם אותו ספק ומספר לא נהיה מסמך שני, הוא מצורף למקור', `העלאה: "${dupMsg}"; העתק: ${copyStatus} מסמכים, מצורף למקור: ${copyJoined}`, /כפילות/.test(dupMsg) && copyStatus === '0' && copyJoined === '1', [await shot('09-upload-duplicate')])

// upload a real new receipt (photo) for the correction test
await page.locator('[data-testid=upload-input]').setInputFiles(`${FIX}/ace-receipt.png`)
await page.waitForFunction(() => /הועלו|שגיאה|error|נכשל/i.test(document.querySelector('.fin-drop__msg')?.textContent || ''), null, { timeout: 20000 })
const uploadMsg = await page.locator('.fin-drop__msg').innerText()
record('UP', 'העלאת צילום קבלה', 'הקובץ עולה ונקרא ע״י הסוכנים', uploadMsg, /הועלו/.test(uploadMsg))
for (let i = 0; i < 20 && sql("select status from fin_documents where file_name='ace-receipt.png'") === 'processing'; i++) await page.waitForTimeout(500)
await page.reload(); await page.waitForTimeout(1200)

// ---------- T7: correct extracted data (audit) ----------
await page.locator('tbody tr', { hasText: 'ACE' }).first().click(); await page.waitForSelector('.fin-panel'); await page.waitForTimeout(1200)
const aceBefore = sql("select total_amount||'|'||(select count(*) from jsonb_array_elements(issues) i where i->>'code' in ('sum','low_confidence')) from fin_documents where file_name='ace-receipt.png'")
const flaggedShot = await shot('10-review-flagged')
const totalInput = field(page, 'סה״כ').locator('input')
await totalInput.fill('236')
await field(page, 'חברה').locator('select').selectOption({ label: 'קורקוס גרופ' })
await page.getByRole('button', { name: 'שמירה', exact: true }).click(); await page.waitForTimeout(900)
const audit = sql("select action||':'||(changes->'total_amount'->>'from')||'→'||(changes->'total_amount'->>'to')||':'||user_email from fin_audit where entity='document' and action='updated' and changes ? 'total_amount' order by at desc limit 1")
await page.getByRole('tab', { name: 'היסטוריה' }).click(); await page.waitForTimeout(600)
record('T7', 'תיקון ידני של נתון שחולץ', 'הסכום השגוי (263, ודאות נמוכה, חשבון לא מסתדר) מסומן; התיקון ל-236 נשמר ונרשם ביומן עם המשתמש', `לפני: ${aceBefore}; יומן: ${audit}`, aceBefore.startsWith('263') && /263(\.00)?→236(\.00)?:admin@kurkoos\.test/.test(audit), [flaggedShot, await shot('11-history')])
await page.keyboard.press('Escape'); await page.waitForTimeout(300)

// ---------- T8 + T9: assign company + project, approve ----------
await page.locator('tbody tr', { hasText: 'טמבור' }).filter({ hasNotText: 'העתק' }).first().click(); await page.waitForSelector('.fin-panel'); await page.waitForTimeout(1200)
await page.locator('.fin-suggest', { hasText: 'מוהליבר 17' }).getByRole('button', { name: 'החלה' }).click()
await field(page, 'חברה').locator('select').selectOption({ label: 'קורקוס גרופ' })
const assignShot = await shot('12-assign')
await page.getByRole('button', { name: 'שמירה ואישור', exact: true }).click(); await page.waitForTimeout(1000)
const t8err = await page.locator('.fin-panel .fin-error').innerText().catch(() => '')
const t8 = sql("select (select name from fin_businesses where id=business_id)||'|'||(select name from fin_projects where id=project_id)||'|'||status||'|'||coalesce(approved_by::text,'') from fin_documents where file_name='tambour-4521.pdf'")
record('T8', 'שיוך לחברה ולפרויקט', 'קורקוס גרופ + מוהליבר 17', `${t8.split('|').slice(0, 2).join(' + ')}${t8err ? ` (שגיאה: ${t8err})` : ''}`, t8.startsWith('קורקוס גרופ|מוהליבר 17'), [assignShot])
record('T9', 'אישור המסמך', 'סטטוס מאושר, נרשם מי אישר', `${t8.split('|')[2]}, אושר ע״י ${t8.split('|')[3] ? 'admin' : '—'}; יומן: ${sql("select count(*) from fin_audit where action='approved'")}`, t8.split('|')[2] === 'approved' && !!t8.split('|')[3], [await shot('13-approved')])
await page.keyboard.press('Escape'); await page.waitForTimeout(300)
// approve two more for the export, from the pending list in bulk
await nav('ממתינים לבדיקה')
for (const name of ['בזק', 'ACE']) await page.locator('tbody tr', { hasText: name }).first().locator('input[type=checkbox]').check()
await page.locator('.fin-bulk').getByRole('button', { name: 'אישור' }).click(); await page.waitForTimeout(400)
await page.locator('.fin-modal__foot .fin-btn--primary').click(); await page.waitForTimeout(1200)
const bulkNote = await page.locator('.fin-note').first().innerText().catch(() => '')
// an unapproved document cannot be exported, even by calling the database directly
const adminToken = await login('admin@kurkoos.test', 'Passw0rd!x')
const unapprovedId = sql("select id from fin_documents where status='review' limit 1")
const sneaky = await rest('rpc/fin_record_export', adminToken, { method: 'POST', body: JSON.stringify({ p_ids: [unapprovedId], p_business_id: null, p_period: null, p_format: 'zip', p_destination: 'download' }) })
record('R1', 'אין ייצוא של מסמך שלא אושר', 'מסד הנתונים דוחה ייצוא של מסמך במצב "ממתין"', `HTTP ${sneaky.status}: ${sneaky.data?.message || ''}`, sneaky.status >= 400 && /not approved/.test(sneaky.data?.message || ''))

// ---------- T10 + T11: export and history ----------
await nav('תוכנת הנהלת חשבונות')
const period = meta.D.tambour.slice(0, 7)
await page.locator('.fin-wizard').getByLabel('תקופה חשבונאית').selectOption(period); await page.waitForTimeout(400)
const wizardShot = await shot('14-export-wizard')
await page.getByRole('button', { name: 'המשך לאישור הייצוא' }).click()
const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('button', { name: 'אני מאשר/ת את הייצוא' }).click()])
const zipPath = `${OUT}/export.zip`; await download.saveAs(zipPath)
const listing = execSync(`python3 -c "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip());print('\\n'.join(z.namelist()))" ${zipPath}`, { encoding: 'utf8' })
await page.waitForTimeout(800)
const exported = sql("select string_agg(status,',') from fin_documents where export_id is not null")
record('T10', 'ייצוא המסמך המאושר עם המטא-דאטה', 'ZIP תקין: Excel, CSV, metadata.json והקבצים המקוריים; המסמכים מסומנים "יוצא"', `${listing.split('\n').filter(Boolean).slice(1).join(' | ')} · סטטוס: ${exported}`, /^None/.test(listing) && /metadata\.json/.test(listing) && /\.xls/.test(listing) && /מסמכים\/.*\.pdf/.test(listing) && /^sent(,sent)*$/.test(exported), [wizardShot, await shot('15-export-done')])
await nav('היסטוריית ייצוא')
const histRow = await page.locator('tbody tr').first().innerText().catch(() => '')
record('T11', 'הייצוא מופיע בהיסטוריה', 'שורה עם תאריך, חברה, מספר מסמכים, סכום, פורמט ומשתמש', histRow.replace(/\s+/g, ' ').slice(0, 160), /ZIP/.test(histRow) && /admin@kurkoos\.test/.test(histRow), [await shot('16-export-history')])
const again = await rest('rpc/fin_record_export', adminToken, { method: 'POST', body: JSON.stringify({ p_ids: sql('select string_agg(id::text, \',\') from fin_documents where export_id is not null').split(','), p_business_id: null, p_period: period, p_format: 'zip', p_destination: 'download' }) })
record('R2', 'מניעת ייצוא כפול', 'ייצוא חוזר בלי אישור מפורש נדחה', `HTTP ${again.status}: ${again.data?.message || ''}`, again.status >= 400 && /ALREADY_EXPORTED/.test(again.data?.message || ''))
// changing an exported document sends it back to review
await rest(`fin_documents?file_name=eq.tambour-4521.pdf`, adminToken, { method: 'PATCH', body: JSON.stringify({ total_amount: 3700 }) })
const backToReview = sql("select status from fin_documents where file_name='tambour-4521.pdf'")
await rest(`fin_documents?file_name=eq.tambour-4521.pdf`, adminToken, { method: 'PATCH', body: JSON.stringify({ total_amount: 3600 }) })
const aiTouch = (() => { try { sql("update fin_documents set total_amount=1 where status='sent' and file_name='bezeq-oct.pdf'"); return 'allowed' } catch (e) { return /cannot be changed automatically/.test(String(e.stderr || e.message)) ? 'blocked' : String(e.message).slice(0, 80) } })()
record('R3', 'מסמך מאושר לא משתנה בשקט', 'תיקון אנושי של סכום במסמך שיוצא מחזיר אותו לבדיקה; שינוי אוטומטי (בלי משתמש) נחסם', `עריכה ידנית → ${backToReview}; שינוי אוטומטי → ${aiTouch}`, backToReview === 'review' && aiTouch === 'blocked')


// =================== MASTER DATA & SMART MANAGEMENT (spec tests A–H) ===================
// TEST A: category
await nav('קטגוריות')
await page.getByRole('button', { name: 'הוסף קטגוריה' }).first().click()
await lbl(/^שם בעברית/).fill('פרסום ושיווק')
await lbl(/^שם באנגלית/).fill('Advertising & marketing')
await modalSave()
const catId = sql("select id from fin_categories where name='פרסום ושיווק'")
await page.getByRole('button', { name: 'עריכה', exact: true }).click()
await lbl(/^קוד חשבונאי/).fill('6100')
await modalSave()
await nav('קטגוריות')
await page.getByRole('button', { name: 'הוסף קטגוריה' }).first().click()
await lbl(/^שם בעברית/).fill('פרסום ושיווק')
await page.locator('.fin-modal__foot .fin-btn--primary').first().click(); await page.waitForTimeout(500)
const catDupUi = await page.locator('.fin-callout').count()
await page.keyboard.press('Escape'); await page.waitForTimeout(300)
const catListShot = await shot('30-categories')
record('A', 'יצירת קטגוריה "פרסום ושיווק"', 'נשמרת במסד, מופיעה ברשימה, ניתנת לעריכה (קוד 6100), כפילות נחסמת', `db: ${sql("select count(*) from fin_categories where name='פרסום ושיווק'")} / קוד ${sql("select max(accounting_code) from fin_categories where name='פרסום ושיווק'")}; ברשימה: ${await page.locator('tbody tr', { hasText: 'פרסום ושיווק' }).count()}; אזהרת כפילות: ${catDupUi}`, sql("select count(*) from fin_categories where name='פרסום ושיווק'") === '1' && sql(`select accounting_code from fin_categories where id='${catId}'`) === '6100' && catDupUi === 1, [catListShot])

// TEST B: supplier
await nav('ספקים')
await page.getByRole('button', { name: 'הוסף ספק' }).first().click()
await lbl(/^שם משפטי/).fill('Meta Platforms Ireland Ltd')
await lbl(/^ח\.פ \/ ע\.מ/).fill(meta.IDS.meta)
await lbl(/^סוג ספק/).selectOption('תוכנה ומנויים')
await lbl(/^אתר/).fill('www.facebook.com')
await modalSave()
const metaId = sql(`select id from fin_suppliers where vat_id='${meta.IDS.meta}'`)
await nav('ספקים')
await page.getByRole('button', { name: 'הוסף ספק' }).first().click()
await lbl(/^שם משפטי/).fill('מטא ישראל')
await lbl(/^ח\.פ \/ ע\.מ/).fill(meta.IDS.meta)
await page.locator('.fin-modal__foot .fin-btn--primary').first().click(); await page.waitForTimeout(500)
const supDupMsg = await page.locator('.fin-modal .fin-error').innerText().catch(() => '')
const badId = await (async () => { await lbl(/^ח\.פ \/ ע\.מ/).fill('123456789'); await page.locator('.fin-modal__foot .fin-btn--primary').first().click(); await page.waitForTimeout(300); return page.locator('.fin-field__hint--error').first().innerText().catch(() => '') })()
await page.keyboard.press('Escape'); await page.waitForTimeout(300)
await page.locator('.fin-search input').fill('Meta'); await page.waitForTimeout(300)
const supSearch = await page.locator('tbody tr').count()
const supSearchShot = await shot('31-suppliers-search')
await page.locator('.fin-search input').fill('')

// rules: Meta → advertising; a weaker rule that tries to send Meta to the other company (must lose to the printed registration number)
await nav('כללים ואוטומציה')
for (const [name, kind, field, value] of [['Meta ← פרסום ושיווק', 'supplier_category', /^פעולה: קטגוריה/, 'פרסום ושיווק'], ['Meta ← קורקוס ביצוע', 'supplier_company', /^פעולה: חברה/, 'קורקוס ביצוע']]) {
  await page.getByRole('button', { name: 'כלל חדש' }).click()
  await lbl(/^שם הכלל/).fill(name)
  await lbl(/^סוג/).selectOption(kind)
  await lbl(/^תנאי: הספק/).selectOption({ label: 'Meta Platforms Ireland Ltd' })
  await lbl(field).selectOption({ label: value })
  await modalSave()
}
const rulesShot = await shot('32-rules')

// TEST D: project with a code and a budget
await nav('פרויקטים')
await page.getByRole('button', { name: 'הוסף פרויקט' }).first().click()
await lbl(/^שם הפרויקט/).fill('בן גוריון 17 — יהוד')
await lbl(/^קוד פנימי/).fill('BG-17')
await lbl(/^חברה משפטית/).selectOption({ label: 'קורקוס גרופ' })
await lbl(/^כתובת הפרויקט/).fill('בן גוריון 17, יהוד')
await lbl(/^תקציב/).fill('100000')
await modalSave()
const bgId = sql("select id from fin_projects where code='BG-17'")

// upload three invoices: advertising (known supplier), office equipment (unknown supplier), construction materials with a project code
await nav('כל המסמכים')
await page.getByRole('button', { name: 'הוספת מסמכים' }).click()
await page.locator('[data-testid=upload-input]').setInputFiles([`${FIX}/meta-ads.pdf`, `${FIX}/office-depot.pdf`, `${FIX}/benguryon-blocks.pdf`])
await page.waitForFunction(() => /הועלו/.test(document.querySelector('.fin-drop__msg')?.textContent || ''), null, { timeout: 30000 })
await waitProcessed(['meta-ads.pdf', 'office-depot.pdf', 'benguryon-blocks.pdf'])
await page.reload(); await page.waitForTimeout(1200)

await page.goto(`${APP}/suppliers/${metaId}`); await page.waitForTimeout(1200)
const metaProfileDocs = await page.locator('.fin-dlist__row').count()
const supplierProfileShot = await shot('33-supplier-profile')
record('B', 'יצירת ספק עם ח.פ', 'נשמר; ח.פ כפול נחסם; ח.פ לא תקין נדחה; נמצא בחיפוש; הפרופיל מציג את המסמכים שלו', `db: ${sql(`select count(*) from fin_suppliers where vat_id='${meta.IDS.meta}'`)}; כפילות: "${supDupMsg}"; ח.פ שגוי: "${badId}"; חיפוש: ${supSearch} שורות; מסמכים בפרופיל: ${metaProfileDocs}`, sql(`select count(*) from fin_suppliers where vat_id='${meta.IDS.meta}'`) === '1' && /כפילות/.test(supDupMsg) && /ביקורת/.test(badId) && supSearch === 1 && metaProfileDocs === 1, [supSearchShot, supplierProfileShot])

const metaDoc = sql("select (select name from fin_businesses where id=business_id)||'|'||coalesce(category,'-')||'|'||(suggestions->'category'->>'confidence') from fin_documents where file_name='meta-ads.pdf'")
const hitsLog = sql("select string_agg(r.name||':'||h.outcome, ', ' order by r.name) from fin_rule_hits h join fin_rules r on r.id=h.rule_id")
record('RULES', 'מנוע כללים: עדיפות וסדר הכרעה', 'כלל ספק←קטגוריה מוחל; כלל ספק←חברה נדחה מפני ח.פ הנמען המודפס (התאמה מדויקת גוברת); כל הפעלה נרשמת', `מסמך Meta: ${metaDoc}; יומן כללים: ${hitsLog}`, metaDoc.startsWith('קורקוס גרופ|פרסום ושיווק') && /פרסום ושיווק:applied/.test(hitsLog) && /קורקוס ביצוע:overridden/.test(hitsLog), [rulesShot])

// TEST C: unknown supplier → suggestion → approval
const officeSup = sql("select s.status||'|'||coalesce(s.email,'-')||'|'||coalesce(s.phone,'-')||'|'||(d.supplier_id=s.id) from fin_documents d join fin_suppliers s on s.id=d.supplier_id where d.file_name='office-depot.pdf'")
const officeSupId = sql("select supplier_id from fin_documents where file_name='office-depot.pdf'")
await nav('ספקים')
const pendingBanner = await page.locator('.fin-attention').innerText().catch(() => '')
const officeDoc0 = sql("select id from fin_documents where file_name='office-depot.pdf'")
await page.goto(`${APP}/documents/${officeDoc0}`); await page.waitForSelector('.fin-panel'); await page.waitForTimeout(900)
const callout = page.locator('.fin-newsup')
await callout.scrollIntoViewIfNeeded().catch(() => {})
const calloutText = (await callout.innerText().catch(() => '')).replace(/\s+/g, ' ')
const calloutShot = await shot('34a-new-supplier-callout')
record('C2', 'ספק חדש בולט בפאנל המסמך', 'כרטיס "ספק חדש, צריך אישור" עם הסבר וכפתור אישור, לא רק תגית קטנה', calloutText, /ספק חדש, צריך אישור/.test(calloutText) && /אישור הספק/.test(calloutText), [calloutShot])
await page.goto(`${APP}/suppliers/${officeSupId}`); await page.waitForTimeout(1000)
const pendingShot = await shot('34-supplier-pending')
await page.getByRole('button', { name: 'אישור הספק' }).click(); await page.waitForTimeout(900)
record('C', 'יצירת ספק אוטומטית מחשבונית של ספק לא מוכר', 'הסוכן לא מצא ספק, יצר הצעה ממתינה עם הפרטים מהחשבונית (מייל, טלפון) וקישר אליה את החשבונית; מנהל מאשר', `לפני: ${officeSup}; באנר: "${pendingBanner.replace(/\s+/g, ' ')}"; אחרי אישור: ${sql(`select status||' ע״י '||coalesce((select email from fin_members where user_id=approved_by),'-') from fin_suppliers where id='${officeSupId}'`)}`, officeSup.startsWith('pending|billing@officedepot.test|03-5551234|t') && sql(`select status from fin_suppliers where id='${officeSupId}'`) === 'active', [pendingShot, await shot('35-supplier-approved')])

// TEST F: classification of three invoices
const cls = ['meta-ads.pdf', 'office-depot.pdf', 'benguryon-blocks.pdf'].map((f) => sql(`select '${f}: '||coalesce(category,'(הצעה) '||(suggestions->'category'->>'value'))||' '||round(((suggestions->'category'->>'confidence')::numeric)*100)||'% ('||(suggestions->'category'->>'source')||')' from fin_documents where file_name='${f}'`))
record('F', 'סיווג קטגוריה ע״י AI', 'פרסום ושיווק / ציוד משרדי / חומרי בניין, עם ודאות; שיוך אוטומטי רק מעל הסף (85%)', cls.join(' · '), /meta-ads.pdf: פרסום ושיווק/.test(cls[0]) && /office-depot.pdf: ציוד משרדי/.test(cls[1]) && /benguryon-blocks.pdf: חומרי בניין/.test(cls[2]))

// TEST D (cont.): the project page
const bgDoc = sql(`select (project_id='${bgId}')||'|'||(suggestions->'project_id'->>'reason') from fin_documents where file_name='benguryon-blocks.pdf'`)
await page.goto(`${APP}/projects/${bgId}`); await page.waitForTimeout(1200)
const bgLedger = (await page.locator('.fin-ledger').innerText()).replace(/\s+/g, ' ')
const projectShot = await shot('36-project-overview')
await nav('דוחות'); await page.getByRole('tab', { name: 'לפי פרויקט' }).click(); await page.waitForTimeout(400)
const projReport = (await page.locator('.fin-table tbody').innerText()).replace(/\s+/g, ' ')
record('D', 'פרויקט "בן גוריון 17 — יהוד"', 'משויך לחברה; החשבונית עם הקוד BG-17 משויכת אליו; עמוד פיננסי עם תקציב מול ביצוע; הדוח מחשב נכון', `מסמך: ${bgDoc}; עמוד: ${bgLedger.slice(0, 140)}; דוח: ${projReport.slice(0, 120)}`, bgDoc.startsWith('true') && /11,800/.test(bgLedger) && /12%/.test(bgLedger) && /בן גוריון 17 — יהוד.*11,800/.test(projReport), [projectShot])

// split across projects, reconciled to the invoice total
const officeDocId = sql("select id from fin_documents where file_name='office-depot.pdf'")
const mohId = sql("select id from fin_projects where code='MOH-17'")
const bad = await rest('rpc/fin_set_allocations', adminToken, { method: 'POST', body: JSON.stringify({ p_document: officeDocId, p_rows: [{ project_id: bgId, amount: 1000 }, { project_id: mohId, amount: 1000 }] }) })
await page.goto(`${APP}/documents/${officeDocId}`); await page.waitForTimeout(1500)
await page.getByRole('button', { name: 'פיצול החשבונית בין כמה פרויקטים' }).click()
await page.getByLabel('פרויקט 1').selectOption(bgId); await page.getByLabel('סכום 1').fill('1500')
await page.getByLabel('פרויקט 2').selectOption(mohId); await page.getByLabel('סכום 2').fill('1450')
await page.getByRole('button', { name: 'שמירת הפיצול' }).click(); await page.waitForTimeout(900)
const splitShot = await shot('37-split')
await page.keyboard.press('Escape')
record('SPLIT', 'פיצול חשבונית בין פרויקטים', 'פיצול שלא מתאזן נדחה; 1,500 + 1,450 = 2,950 נשמר; המקור לא משתנה', `לא מאוזן: ${bad.status} ${(bad.data?.message || '').slice(0, 40)}; נשמר: ${sql(`select string_agg(amount::text, ' + ') from fin_document_allocations where document_id='${officeDocId}'`)}; סה״כ החשבונית ${sql(`select total_amount from fin_documents where id='${officeDocId}'`)}`, bad.status >= 400 && /SPLIT_TOTAL/.test(bad.data?.message || '') && sql(`select sum(amount) from fin_document_allocations where document_id='${officeDocId}'`) === '2950.00', [splitShot])

// TEST H: four new entities, one invoice, every view
await nav('חברות'); await page.getByRole('button', { name: 'הוסף חברה' }).first().click()
await lbl(/^שם משפטי/).fill('הנרייטה סולד 22 בע״מ'); await lbl(/^מספר עוסק במע״מ/).fill(meta.IDS.henrietta); await modalSave()
await nav('פרויקטים'); await page.getByRole('button', { name: 'הוסף פרויקט' }).first().click()
await lbl(/^שם הפרויקט/).fill('הנרייטה סולד 22–24 — הוד השרון'); await lbl(/^קוד פנימי/).fill('HS-22'); await lbl(/^חברה משפטית/).selectOption({ label: 'הנרייטה סולד 22 בע״מ' }); await modalSave()
await nav('קטגוריות'); await page.getByRole('button', { name: 'הוסף קטגוריה' }).first().click()
await lbl(/^שם בעברית/).fill('ייעוץ הנדסי'); await lbl(/^קטגוריית אב/).selectOption({ label: 'שירותים מקצועיים' }); await modalSave()
await nav('ספקים'); await page.getByRole('button', { name: 'הוסף ספק' }).first().click()
await lbl(/^שם משפטי/).fill('סולל בונה תשתיות'); await lbl(/^ח\.פ \/ ע\.מ/).fill(meta.IDS.soleh); await modalSave()
await nav('כל המסמכים'); await page.getByRole('button', { name: 'הוספת מסמכים' }).click()
await page.locator('[data-testid=upload-input]').setInputFiles(`${FIX}/soleh-boneh.pdf`)
await waitProcessed(['soleh-boneh.pdf']); await page.reload(); await page.waitForTimeout(1200)
const hDocId = sql("select id from fin_documents where file_name='soleh-boneh.pdf'")
await page.goto(`${APP}/documents/${hDocId}`); await page.waitForTimeout(1500)
await field(page, 'קטגוריה').locator('select').selectOption({ label: '— ייעוץ הנדסי' })
const hReviewShot = await shot('38-h-review')
await page.getByRole('button', { name: /שמירה ואישור/ }).click(); await page.waitForTimeout(1200)
const hRel = sql(`select (select name from fin_suppliers where id=supplier_id)||'|'||(select name from fin_businesses where id=business_id)||'|'||(select name from fin_projects where id=project_id)||'|'||category||'|'||status from fin_documents where id='${hDocId}'`)
const views = {}
for (const [k, path] of [['ספק', `/suppliers/${sql("select id from fin_suppliers where name='סולל בונה תשתיות'")}`], ['פרויקט', `/projects/${sql("select id from fin_projects where code='HS-22'")}`], ['חברה', `/companies/${sql("select id from fin_businesses where name='הנרייטה סולד 22 בע״מ'")}`], ['קטגוריה', `/categories/${sql("select id from fin_categories where name='ייעוץ הנדסי'")}`]]) {
  await page.goto(`${APP}${path}`); await page.waitForTimeout(1000)
  views[k] = /23,600/.test(await page.locator('.fin-ledger').innerText()) && (await page.locator('.fin-dlist__row').count()) === 1
}
const hCompanyShot = await shot('39-h-company')
record('H', 'קצה לקצה: ספק, קטגוריה, חברה ופרויקט חדשים + חשבונית', 'החשבונית מזוהה לספק (ח.פ), לחברה (ח.פ הנמען), לפרויקט (קוד HS-22), משויכת לקטגוריה ומאושרת; מופיעה בכל ארבעת העמודים', `${hRel}; תצוגות: ${JSON.stringify(views)}`, hRel === 'סולל בונה תשתיות|הנרייטה סולד 22 בע״מ|הנרייטה סולד 22–24 — הוד השרון|ייעוץ הנדסי|approved' && Object.values(views).every(Boolean), [hReviewShot, hCompanyShot])

// ---------- T14: failed sync logged and retried; failed OCR retried ----------
await fetch(`${FAKES}/__next_account?email=broken@kurkoos.test`)
await nav('חשבונות אימייל')
await page.getByRole('button', { name: 'חיבור Gmail' }).click()
await page.getByRole('button', { name: /המשך ל-Gmail/ }).click()
await page.waitForSelector('text=broken@kurkoos.test', { timeout: 15000 }); await page.waitForTimeout(800)
await fetch(`${FAKES}/__next_account?email=`)
const brokenId = sql("select id from fin_mailboxes where email='broken@kurkoos.test'")
const r1 = await api(adminToken, { action: 'sync', mailbox_id: brokenId })
const r2 = await api(adminToken, { action: 'sync', mailbox_id: brokenId })
const fx2 = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8')); fx2.mailboxes['broken@kurkoos.test'].failing = false; fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx2, null, 1))
const r3 = await api(adminToken, { action: 'sync', mailbox_id: brokenId })
const syncLog = sql(`select string_agg(attempt||':'||coalesce(left(error,30),'ok'), ' | ' order by started_at) from fin_sync_runs where mailbox_id='${brokenId}'`)
await page.reload(); await page.waitForTimeout(1200)
await page.locator('.fin-disclosure summary').first().click().catch(() => {})
const brokenShot = await shot('17-mailboxes-log')
const ocrBefore = failedNow
const retry = await api(adminToken, { action: 'retry-failed' })
const ocrAfter = sql("select status||':'||attempts from fin_documents where file_name='electra-778.pdf'")
record('T14', 'סנכרון שנכשל נרשם ומנוסה שוב', 'תקלה בספק נרשמת עם מספר ניסיון, הניסיון הבא מצליח; מסמך שהקריאה שלו נכשלה נקרא בניסיון חוזר', `סנכרון: ${syncLog}; מסמך: ${ocrBefore} → ${ocrAfter} (${JSON.stringify(retry.data)})`, /^1:.*\| 2:.*\| 3:ok$/.test(syncLog) && r1.data.results?.[0]?.error && r3.data.results?.[0]?.error === null && /failed:1/.test(ocrBefore) && /^(review|duplicate):2$/.test(ocrAfter), [brokenShot])
const electraIssues = sql("select string_agg(i->>'code', ',') from fin_documents, jsonb_array_elements(issues) i where file_name='electra-778.pdf'")
const electraBiz = sql("select (select name from fin_businesses where id=business_id) from fin_documents where file_name='electra-778.pdf'")
record('A5', 'בקרה: סכום חריג ושיוך חברה לפי ח.פ הלקוח', 'חשבונית של 59,000 ₪ מסומנת "סכום מעל"; משויכת ל"קורקוס ביצוע" לפי הח.פ שבמסמך', `בעיות: ${electraIssues}; חברה: ${electraBiz}`, /large_amount/.test(electraIssues || '') && electraBiz === 'קורקוס ביצוע')


// dual approval above the threshold, and company separation (TEST E)
await api(adminToken, { action: 'invite', email: 'fm-exec@kurkoos.test', role: 'finance_manager', full_name: 'מנהלת כספים ביצוע', business_ids: [sql("select id from fin_businesses where name='קורקוס ביצוע'")] })
const fmId = sql("select user_id from fin_members where email='fm-exec@kurkoos.test'")
execSync(`curl -s -X PUT ${SB}/auth/v1/admin/users/${fmId} -H "apikey: ${SERVICE}" -H "Authorization: Bearer ${SERVICE}" -H 'Content-Type: application/json' -d '{"password":"FmExec!xx1","email_confirm":true}'`)
const fmToken = await login('fm-exec@kurkoos.test', 'FmExec!xx1')
const electraId = sql("select id from fin_documents where file_name='electra-778.pdf'")
// a bypass attempt: switching the flag off while approving. The database computes the flag itself.
const first = await rest(`fin_documents?id=eq.${electraId}`, adminToken, { method: 'PATCH', body: JSON.stringify({ status: 'approved', requires_second_approval: false }) })
const afterFirst = sql(`select status||'|'||(first_approved_by is not null)||'|'||requires_second_approval from fin_documents where id='${electraId}'`)
const approvedAtAfterFirst = sql(`select coalesce(approved_at::text, 'null') from fin_documents where id='${electraId}'`)
// a second bypass: claiming someone else signed first
const again2 = await rest(`fin_documents?id=eq.${electraId}`, adminToken, { method: 'PATCH', body: JSON.stringify({ status: 'approved', first_approved_by: fmId }) })
const second = await rest(`fin_documents?id=eq.${electraId}`, fmToken, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) })
record('DUAL', 'אישור כפול לסכום גבוה (כולל ניסיונות עקיפה)', 'חשבונית 59,000 ₪: ניסיון לכבות את הדגל נכשל, חתימה ראשונה נרשמת בלי approved_at; ניסיון "לחתום בשם מישהו אחר" נחסם; מאשר שני מאשר', `אחרי ראשון: ${afterFirst}, approved_at=${approvedAtAfterFirst}; אותו מאשר שוב: ${again2.status} ${(again2.data?.message || '').slice(0, 30)}; מאשר שני: ${second.status} → ${sql(`select status from fin_documents where id='${electraId}'`)}`, afterFirst === 'review|true|true' && approvedAtAfterFirst === 'null' && again2.status >= 400 && /SECOND_APPROVAL/.test(again2.data?.message || '') && sql(`select status from fin_documents where id='${electraId}'`) === 'approved')
// a sole approver (the CEO, owner 2026-12-03): his approval closes a document above the threshold alone. Only an admin
// can name one: a finance manager who marks himself changes nothing.
const execBiz = sql("select id from fin_businesses where name='קורקוס ביצוע'")
const bigId = sql(`insert into fin_documents (status, source, business_id, supplier_name, total_amount, file_name, file_hash) values ('review', 'upload', '${execBiz}', 'קבלן שלד', 414795, 'sole-big.pdf', 'sole-${Date.now()}') returning id`).split('\n')[0]
const selfMark = await rest(`fin_members?user_id=eq.${fmId}`, fmToken, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ sole_approver: true }) })
const selfMarked = sql(`select sole_approver from fin_members where user_id='${fmId}'`)
await rest(`fin_members?user_id=eq.${fmId}`, adminToken, { method: 'PATCH', body: JSON.stringify({ sole_approver: true }) })
const sole = await rest(`fin_documents?id=eq.${bigId}`, fmToken, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) })
const soleAfter = sql(`select status||'|'||requires_second_approval||'|'||(approved_by='${fmId}')||'|'||(first_approved_by is null) from fin_documents where id='${bigId}'`)
const soleAudit = sql(`select count(*) from fin_audit where entity_id='${bigId}' and action='sole_approval'`)
await rest(`fin_members?user_id=eq.${fmId}`, adminToken, { method: 'PATCH', body: JSON.stringify({ sole_approver: false }) })
// the test document leaves no trace in the counts of the scenarios after this one
sql(`set session_replication_role = replica; delete from fin_audit where entity_id='${bigId}'; delete from fin_documents where id='${bigId}'`)
record('SOLE', 'מאשר יחיד (המנכ״ל) מאשר לבד מעל הסף', 'מנהלת כספים שמסמנת את עצמה כמאשרת יחידה לא משנה כלום (רק מנהל מערכת); אחרי שמנהל המערכת מסמן אותה, מסמך של 414,795 ₪ נסגר באישור אחד שלה, בלי חתימה ראשונה, ונרשם ביומן "sole_approval"',
  `סימון עצמי: ${selfMark.status}, בבסיס ${selfMarked}; אישור: ${sole.status} → ${soleAfter}; יומן: ${soleAudit}`,
  selfMarked === 'f' && sole.status < 300 && soleAfter === 'approved|true|true|true' && soleAudit === '1')
const solehId = sql("select id from fin_documents where file_name='soleh-boneh.pdf'")
await rest(`fin_documents?id=eq.${solehId}`, adminToken, { method: 'PATCH', body: JSON.stringify({ category_id: sql("select id from fin_categories where name='שירותים מקצועיים'") }) })
const solehAfter = sql(`select status||'|'||coalesce(approved_by::text,'null') from fin_documents where id='${solehId}'`)
record('REV', 'שינוי קטגוריה במסמך מאושר', 'החזרה לבדיקה וניקוי החתימה (שינוי קטגוריה נחשב שינוי מהותי)', solehAfter, solehAfter === 'review|null')
const fmDocs = await rest('fin_documents?select=file_name', fmToken)
const fmCompanies = await rest('fin_businesses?select=name', fmToken)
const sep = sql("select string_agg(b.name||':'||coalesce(round(sum_total)::text,'0'), ', ' order by b.name) from fin_businesses b left join lateral (select sum(total_amount) sum_total from fin_documents d where d.business_id=b.id and d.status not in ('rejected','duplicate','failed','archived')) x on true")
record('E', 'כמה חברות: הפרדה מלאה', 'כל חברה עם מספר רישום משלה; כל חשבונית שויכה לחברה לפי ח.פ הנמען; מנהלת כספים של "קורקוס ביצוע" רואה רק את המסמכים והחברה שלה', `סכומים לפי חברה: ${sep}; מנהלת הביצוע רואה: ${(fmDocs.data || []).map((d) => d.file_name).join(', ')} / חברות: ${(fmCompanies.data || []).map((b) => b.name).join(', ')}`, sql("select count(distinct vat_id) from fin_businesses") === '3' && sql("select (select name from fin_businesses where id=business_id) from fin_documents where file_name='electra-778.pdf'") === 'קורקוס ביצוע' && Array.isArray(fmDocs.data) && fmDocs.data.length >= 1 && fmDocs.data.every((d) => d.file_name === 'electra-778.pdf') && (fmCompanies.data || []).length === 1)


// =================== EMAIL ACCOUNTS, MOBILE SCANNERS, CLOUD SYNC ===================
// OLD RECEIPTS: the first scan reads 90 days; an invoice from 150 days ago arrives only after "old receipts"
await nav('חשבונות אימייל')
const oldBefore = sql("select count(*) from fin_documents where file_name='old-invoice.pdf'")
const periodBefore = (await page.locator('.fin-period').innerText()).replace(/\s+/g, ' ')
const accountsShot = await shot('50-email-accounts')
await nav('מרכז בקרה')
await page.locator('.fin-chiplink', { hasText: 'קבלות ישנות' }).click(); await page.waitForSelector('.fin-scan, .fin-scanlist'); await page.waitForTimeout(600)
// several accounts: a table, one account opens at a time
if (!(await page.locator('.fin-scan', { hasText: 'invoices@kurkoos.test' }).count())) await page.locator('.fin-scanrow', { hasText: 'invoices@kurkoos.test' }).click()
const chipLanded = page.url().endsWith('/scans')
// the scan management screen: start a scan of a year on invoices@; the open screen moves it on, week after week
await page.locator('.fin-scan', { hasText: 'invoices@kurkoos.test' }).getByRole('button', { name: /התחלת סריקה|סריקה של תקופה חדשה/ }).click(); await page.waitForSelector('.fin-modal')
await page.locator('.fin-modal .fin-seg button', { hasText: 'שנה' }).first().click()
const oldModalShot = await shot('51-old-receipts')
await page.locator('.fin-modal__foot .fin-btn--primary').click()
await page.locator('.fin-scan', { hasText: 'invoices@kurkoos.test' }).locator('.fin-pill', { hasText: 'הסריקה הושלמה' }).waitFor({ timeout: 180000 })
const histStats = (await page.locator('.fin-scan', { hasText: 'invoices@kurkoos.test' }).locator('.fin-scan__stats').innerText()).replace(/\s+/g, ' ')
const histPct = await page.locator('.fin-scan', { hasText: 'invoices@kurkoos.test' }).locator('.fin-scan__pct').innerText()
const histShot = await shot('51b-history-scan-done')
await nav('חשבונות אימייל'); await page.waitForTimeout(800)
const oldAfter = sql("select count(*)||'|'||coalesce((select source from fin_documents where file_name='old-invoice.pdf'),'-') from fin_documents where file_name='old-invoice.pdf'")
const boxState = sql("select sync_from||'|'||backfill_pending from fin_mailboxes where email='invoices@kurkoos.test'")
const periodAfter = (await page.locator('.fin-period').innerText()).replace(/\s+/g, ' ')
const gapQuery = (await fetch(`${FAKES}/__log`).then((r) => r.json())).gmailQueries.filter((q2) => /before:/.test(q2)).length
record('OLD', 'קבלות ישנות: סריקה רטרואקטיבית', 'חשבונית מלפני 150 יום לא נאספת בסריקה הראשונה (90 יום); אחרי "קבלות ישנות ← שנה" היא נאספת, התקופה מתעדכנת, ומיילים שכבר נקראו לא נקראים שוב. מסך ניהול הסריקות מראה התקדמות עד 100% ו"הסריקה הושלמה" רק אחרי בקרת השלמות', `לפני: ${oldBefore} (${periodBefore}); אחרי: ${oldAfter} (${periodAfter}); תיבה: ${boxState}; שאילתות פער: ${gapQuery}; חלון: ${histPct} ${histStats}`, chipLanded && oldBefore === '0' && oldAfter === '1|gmail' && /\|false$/.test(boxState) && periodBefore !== periodAfter && gapQuery >= 1 && histPct === '100%' && /[1-9]\d*\s*חשבוניות/.test(histStats) && /הודעות שנבדקו\s*[1-9]/.test(histStats), [accountsShot, oldModalShot, histShot])

// MOBILE SCANNERS: register a phone in the UI, then Green API posts messages to the webhook
await nav('מספרי WhatsApp')
const scannersEmpty = await shot('52-scanners-empty')
await page.getByRole('button', { name: 'הוספת טלפון' }).click()
await lbl(/^מספר הנייד/).fill('12')
await page.locator('.fin-modal__foot .fin-btn--primary').click(); await page.waitForTimeout(300)
const badPhone = await page.locator('.fin-modal .fin-field__hint').first().innerText()
await lbl(/^מספר הנייד/).fill('054-304-9491')
await lbl(/^שם/).fill('הטלפון של שלומי')
await modalSave()
const waRow = sql("select phone||'|'||active from fin_whatsapp_senders")
const hook = (body, tok = 'test-wa-hook') => fetch('http://127.0.0.1:5180/api/finance-whatsapp', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => ({})) }))
const imgMsg = (id, phone, file = 'wa-receipt.png') => ({ typeWebhook: 'incomingMessageReceived', idMessage: id, senderData: { chatId: `${phone}@c.us`, sender: `${phone}@c.us` }, messageData: { typeMessage: 'imageMessage', fileMessageData: { downloadUrl: `${FAKES}/green/file/${file}`, fileName: file, mimeType: 'image/png', caption: 'ארוחה עם יזמים' } } })
const w1 = await hook(imgMsg('wa-1', '972543049491'))
const w1again = await hook(imgMsg('wa-1', '972543049491'))
const w2 = await hook(imgMsg('wa-2', '972543049491'))
const w3 = await hook(imgMsg('wa-3', '972529999999'))
const w4 = await hook(imgMsg('wa-4', '972543049491'), 'wrong-token')
const w5 = await hook({ typeWebhook: 'incomingMessageReceived', idMessage: 'wa-5', senderData: { chatId: '972543049491@c.us' }, messageData: { typeMessage: 'textMessage', textMessageData: { textMessage: 'שלום' } } })
const waDoc = sql("select source||'|'||status||'|'||coalesce(supplier_name,'-')||'|'||total_amount||'|'||(created_by is not null) from fin_documents where file_name='wa-receipt.png'")
const waLog = (await fetch(`${FAKES}/__log`).then((r) => r.json())).wa
// a number that is not registered leaves no trace: not a row, not a phone number
const waStranger = sql("select count(*) from fin_whatsapp_inbox where phone like '%529999999' or outcome='refused_unknown_number'")
await page.reload(); await page.waitForTimeout(1200)
const scannersShot = await shot('53-scanners')
record('WA', 'סורקים ניידים (WhatsApp)', 'מספר לא תקין נדחה בטופס; מספר רשום שולח צילום ← נכנס למערכת ונקרא, והשולח מקבל אישור; אותה הודעה פעמיים לא נכפלת; אותו קובץ שוב ← "כבר במערכת"; מספר לא רשום נדחה בלי שום הודעה אליו ובלי שום רישום (לקוחות כותבים לאותו מספר); טוקן שגוי ← 401; הודעת טקסט נרשמת ולא נענית', `טופס: "${badPhone}"; רשום: ${waRow}; מסמך: ${waDoc}; תוצאות: ${[w1, w1again, w2, w3, w4, w5].map((w) => w.data.outcome || (w.data.repeat ? 'repeat' : w.status)).join(', ')}; תשובות: ${waLog.map((m) => m.message.slice(0, 18)).join(' / ')}; שורות של מספר לא רשום: ${waStranger}`,
  /לא תקין/.test(badPhone) && waRow === '972543049491|true' && /^whatsapp\|review\|קפה לנדוור\|295\.00\|true$/.test(waDoc) && w1.data.outcome === 'imported' && w1again.data.repeat && w2.data.outcome === 'duplicate' && w3.data.outcome === 'refused_unknown_number' && waStranger === '0' && w4.status === 401 && w5.data.outcome === 'unsupported' && waLog.some((m) => /נקלטה במערכת בהצלחה/.test(m.message) && /ספק: קפה לנדוור/.test(m.message) && /295/.test(m.message)) && !waLog.some((m) => /לא רשום|שלחו צילום/.test(m.message)), [scannersEmpty, scannersShot])

// CLOUD: Google Drive and Dropbox, through the real OAuth round trip and the real upload code
await fetch(`${FAKES}/__next_account?email=office@kurkoos.test`)
await nav('סנכרון לענן')
const cloudEmpty = await shot('54-cloud-empty')
await page.getByRole('button', { name: 'חיבור Google Drive' }).click()
await page.waitForSelector('text=מחובר', { timeout: 15000 }); await page.waitForTimeout(600)
await fetch(`${FAKES}/__next_account?email=`)
await page.getByRole('button', { name: 'חיבור Dropbox' }).click()
await page.waitForTimeout(2500)
const targets = sql("select string_agg(provider||':'||account_email||':'||status, ', ' order by provider) from fin_cloud_targets")
const eligible = Number(sql("select count(*) from fin_documents where status in ('approved','sent') and file_path is not null"))
// Drive is the archive: every document that was read goes up (in review too), not only the approved ones
const gEligible = Number(sql("select count(*) from fin_documents where status in ('review','approved','sent') and file_path is not null and doc_type in ('invoice','invoice_receipt','receipt','credit','supplier_bill') and (file_mime='application/pdf' or file_mime like 'image/%' or file_mime like 'text/%')"))
const gSkipped = Number(sql("select count(*) from fin_documents where status in ('review','approved','sent') and file_path is not null and not (doc_type in ('invoice','invoice_receipt','receipt','credit','supplier_bill') and (file_mime='application/pdf' or file_mime like 'image/%' or file_mime like 'text/%'))"))
for (const t of ['Google Drive', 'Dropbox']) { await page.locator('.fin-cloud-card', { hasText: t }).getByRole('button', { name: 'סנכרון עכשיו' }).click(); await page.waitForTimeout(1500) }
const cFirst = sql("select string_agg(provider||'='||files_synced, ', ' order by provider) from fin_cloud_targets")
for (const t of ['Google Drive', 'Dropbox']) { await page.locator('.fin-cloud-card', { hasText: t }).getByRole('button', { name: 'סנכרון עכשיו' }).click(); await page.waitForTimeout(1200) }
const cSecond = sql("select string_agg(provider||'='||files_synced, ', ' order by provider) from fin_cloud_targets")
const cl = await fetch(`${FAKES}/__log`).then((r) => r.json())
const cloudShot = await shot('55-cloud-connected')
const gVerified = sql("select count(*) from fin_drive_files f join fin_cloud_targets t on t.id=f.target_id and t.provider='gdrive' where f.status='verified'")
const MONTHS_RE = '(ינואר|פברואר|מרץ|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)'
const archRe = new RegExp(`^/ארכיון מסמכים עסקי/[^/]+/(20\\d\\d/\\d\\d - ${MONTHS_RE}|ללא תאריך)/[^/]+\\.(pdf|png|jpg|tif|tiff)$`)
const driveUploads = cl.drive.filter((x) => !/^(patch|trash|delete):/.test(x))
record('CLOUD', 'סנכרון לענן: Google Drive כארכיון, Dropbox כהעתק', `שני החשבונות מתחברים ב-OAuth; ל-Drive עולות רק חשבוניות וקבלות: ${gEligible} (גם לפני אישור; מייל שהוא עצמו הקבלה עולה כ-PDF), ו-${gSkipped} מסמכים אחרים (אישור הזמנה, אישור תשלום, הצעת מחיר) לא עולים; לתיקיות "ארכיון מסמכים עסקי/<חברה>/<שנה>/<MM - חודש>", וכולם מאומתים; ל-Dropbox ${eligible} המאושרים; סנכרון שני לא מעתיק שוב`, `חשבונות: ${targets}; אחרי סנכרון ראשון: ${cFirst}; אחרי שני: ${cSecond}; מאומתים: ${gVerified}; Drive: ${driveUploads.slice(0, 2).join(' | ')}; Dropbox: ${cl.dropbox.slice(0, 1).join('')}`,
  targets === 'dropbox:office@kurkoos.test:active, gdrive:office@kurkoos.test:active' && cFirst === `dropbox=${eligible}, gdrive=${gEligible}` && cSecond === cFirst && Number(gVerified) === gEligible && driveUploads.length === gEligible && cl.dropbox.length === eligible && driveUploads.every((x) => archRe.test(x)) && cl.dropbox.every((x) => /\/20\d\d\/\d\d [א-ת]+\//.test(x)), [cloudEmpty, cloudShot])

// ---- Drive: a real connection test, "save to Drive" for chosen documents, links back, no second copy ----
await page.locator('.fin-cloud-card', { hasText: 'Google Drive' }).getByRole('button', { name: 'בדיקת חיבור' }).click()
await page.waitForSelector('.fin-cloud-card >> text=הבדיקה עברה', { timeout: 15000 }).catch(() => {})
const testMsg = await page.locator('.fin-cloud-card', { hasText: 'Google Drive' }).locator('[role=status]').innerText().catch(() => '')
const testRow = sql("select last_test_ok||'|'||(last_test_link is not null) from fin_cloud_targets where provider='gdrive'")
const clT = await fetch(`${FAKES}/__log`).then((r) => r.json())
const testFile = clT.drive.find((x) => x.includes('/בדיקת חיבור/')) || ''
const driveTarget = sql("select id from fin_cloud_targets where provider='gdrive'")
const reviewDoc = sql("select id from fin_documents where status='review' and file_path is not null order by created_at limit 1")
const saved1 = await api(adminToken, { action: 'cloud-save', ids: [reviewDoc], target_id: driveTarget })
const saved2 = await api(adminToken, { action: 'cloud-save', ids: [reviewDoc], target_id: driveTarget })
const linkRow = sql(`select coalesce(web_link,'')||'|'||coalesce(organized_name,'') from fin_drive_files where target_id='${driveTarget}' and document_id='${reviewDoc}'`)
const dbxId = sql("select id from fin_cloud_targets where provider='dropbox'")
const dbxSecret = sql(`select refresh_token from fin_cloud_secrets where target_id='${dbxId}'`)
sql(`update fin_cloud_secrets set access_token=null, expires_at=null, refresh_token='revoked-token' where target_id='${dbxId}'`)
const brokenTest = await api(adminToken, { action: 'cloud-test', target_id: dbxId })
const brokenState = sql(`select status from fin_cloud_targets where id='${dbxId}'`)
sql(`update fin_cloud_secrets set refresh_token='${dbxSecret}' where target_id='${dbxId}'`); sql(`update fin_cloud_targets set status='active', last_error=null where id='${dbxId}'`)
await page.reload(); await page.waitForTimeout(1200)
const driveShot = await shot('55b-cloud-tested')
record('DRIVE', 'Google Drive: בדיקת חיבור אמיתית ושמירה ידנית', 'הבדיקה מתחברת, יוצרת תיקייה, מעלה קובץ ומוצאת אותו; "שמירה בדרייב" מעתיקה מסמך שעוד לא אושר, שומרת קישור, ולחיצה שנייה לא מעתיקה שוב; חיבור שבור מדווח כשלון ולא הצלחה',
  `הודעה: "${testMsg}"; שורה: ${testRow}; קובץ בדיקה: ${testFile}; שמירה 1: ${JSON.stringify(saved1.data.results?.[0] || saved1.data)}; שמירה 2: ${saved2.data.results?.[0]?.already}; קישור: ${linkRow}; חיבור שבור: ${brokenTest.data.ok}/${brokenState}/${String(brokenTest.data.error || '').slice(0, 60)}`,
  /הבדיקה עברה/.test(testMsg) && testRow === 'true|true' && /^\/ארכיון מסמכים עסקי\/בדיקת חיבור\/בדיקה_.*\.txt$/.test(testFile) && saved1.data.results?.[0]?.ok === true && /^https:\/\/drive\.test\/file\//.test(saved1.data.results[0].link) && /\/20\d\d\/\d\d - [א-ת]+$/.test(saved1.data.results[0].path) && saved2.data.results?.[0]?.already === true && /^https:\/\/drive\.test\/file\/.+\|20\d\d-\d\d-\d\d_/.test(linkRow) && brokenTest.data.ok === false && brokenState === 'error' && !!brokenTest.data.error,
  [driveShot])

// ARCHIVE: the Drive archive end to end (docs/finance/DRIVE-ARCHIVE-PLAN.md, conditions 2–11, 14, 15)
{
  const dget = async (qs = '') => (await fetch(`${FAKES}/__drive${qs}`).then((r) => r.json())).items
  const run = (body = {}) => api(adminToken, { action: 'drive-run', target_id: driveTarget, ...body })
  const row = (id) => sql(`select status||'|'||coalesce(attempts,0)||'|'||coalesce(organized_name,'')||'|'||coalesce(folder_path,'')||'|'||coalesce(verify_status,'') from fin_drive_files where target_id='${driveTarget}' and document_id='${id}'`)
  const copies = async (id) => (await dget()).filter((f) => f.appProperties?.kd === id && !f.trashed).length
  await run()   // the queue starts empty, so each step below acts on the document it names
  // this scenario changes documents on purpose (company, details, type); they are put back at its end so later scenarios see them as they were
  sql('drop table if exists _archive_backup; create table _archive_backup as select id, supplier_name, supplier_id, doc_number, issue_date, total_amount, accounting_period, doc_type, business_id from fin_documents')
  // folders: the main folder, a folder per company, years and "MM - month", each once, kept by its Drive id
  const items0 = await dget()
  const folderPaths = items0.filter((f) => f.mimeType.endsWith('folder')).map((f) => f.path)
  const dupFolders = folderPaths.length - new Set(folderPaths).size
  const keys = sql(`select string_agg(key, ' ' order by key) from fin_drive_folders where target_id='${driveTarget}'`)
  const companyNames = sql("select string_agg(name, '|') from fin_businesses").split('|')
  const companyFolders = folderPaths.filter((x) => /^\/ארכיון מסמכים עסקי\/[^/]+$/.test(x) && !x.endsWith('/בדיקת חיבור')).map((x) => x.split('/')[2])
  // a document with a random file name gets a name from what it says; its company decides the folder
  const named = sql(`select d.file_name||'|'||f.organized_name||'|'||f.folder_path||'|'||coalesce(b.name,'')||'|'||coalesce(f.verify_status,'') from fin_drive_files f join fin_documents d on d.id=f.document_id left join fin_businesses b on b.id=d.business_id where f.target_id='${driveTarget}' and f.status='verified' and d.doc_number is not null and d.total_amount is not null and d.issue_date is not null and d.business_id is not null order by d.created_at limit 1`).split('|')
  // duplicates found when the mail was read: a row that points at the original, no second file in Drive
  const dupRows = sql(`select count(*)||'|'||count(*) filter (where f.status='duplicate') from fin_drive_files f join fin_documents d on d.id=f.document_id where f.target_id='${driveTarget}' and d.status='duplicate'`)
  const dupDoc = sql("select id from fin_documents where status='duplicate' limit 1")
  const dupInDrive = dupDoc ? await copies(dupDoc) : 0
  // a network error (503) on upload: the row waits and is retried; the second try is verified; one copy only
  // two archived documents start over: their files leave Drive and their rows leave the archive, so each is uploaded afresh
  const fresh = sql(`select f.document_id from fin_drive_files f join fin_documents d on d.id=f.document_id where f.target_id='${driveTarget}' and f.status='verified' and d.status='review' order by f.created_at desc limit 3`).split('\n').filter(Boolean)
  const restart = async (id) => { await dget(`?remove=${id}`); sql(`delete from fin_drive_files where target_id='${driveTarget}' and document_id='${id}'`) }
  await restart(fresh[0])
  await fetch(`${FAKES}/__drive?upload503=1`)
  await run({ max: 1 })
  const after503 = row(fresh[0])
  sql(`update fin_drive_files set next_try_at=now() where document_id='${fresh[0]}'`)
  await run({ max: 1 })
  const retried = row(fresh[0]); const copies503 = await copies(fresh[0])
  // the answer of an upload is lost (the file was saved, the reply was 500): the retry finds that file, no second copy
  await restart(fresh[1])
  await fetch(`${FAKES}/__drive?lose=1`)
  await run({ max: 1 })
  const afterLost = row(fresh[1])
  sql(`update fin_drive_files set next_try_at=now() where document_id='${fresh[1]}'`)
  await run({ max: 1 })
  const recovered = row(fresh[1]); const copiesLost = await copies(fresh[1])
  // stopped in the middle (the run died while uploading): its lease runs out and the next run finishes, with no second copy
  const mid = sql(`select document_id from fin_drive_files where target_id='${driveTarget}' and status='verified' order by created_at limit 1`)
  sql(`update fin_drive_files set status='uploading', locked_until=now() - interval '1 minute' where document_id='${mid}'`)
  await run()
  const resumed = row(mid).split('|')[0]; const copiesMid = await copies(mid)
  // a correction of the company: the archive's own file moves to the other company's folder (moved, not copied)
  const moveDoc = sql(`select f.document_id from fin_drive_files f join fin_documents d on d.id=f.document_id where f.target_id='${driveTarget}' and f.status='verified' and d.status='review' and d.project_id is null and f.document_id not in ('${fresh.join("','")}') order by d.created_at desc limit 1`)
  const other = sql(`select id||'|'||name from fin_businesses where id is distinct from (select business_id from fin_documents where id='${moveDoc}') order by sort desc, name desc limit 1`).split('|')
  sql(`update fin_documents set business_id='${other[0]}' where id='${moveDoc}'`)
  const queuedAfterFix = row(moveDoc).split('|')[0]
  await run()
  const moved = row(moveDoc); const copiesMoved = await copies(moveDoc)
  // a person renames the copy: Drive gets the name, and the next run keeps it
  const ren = await api(adminToken, { action: 'drive-rename', target_id: driveTarget, document_id: moveDoc, name: 'חוזה שכירות מחסן' })
  sql(`update fin_drive_files set status='queued' where document_id='${moveDoc}'`); await run()
  const renamed = row(moveDoc).split('|')[2]; const renamedInDrive = (await dget()).find((f) => f.appProperties?.kd === moveDoc)?.name
  // a document with little to go on: no date, supplier or number on it — no date made up, an id keeps the name unique
  const thin = fresh[0]
  sql(`update fin_documents set issue_date=null, supplier_name=null, supplier_id=null, doc_number=null, total_amount=null, accounting_period=null where id='${thin}'`)
  await run()
  const thinName = row(thin).split('|')[2]
  // only invoices and receipts: a document that turns out to be a quote leaves the archive (its copy goes to the Drive trash,
  // never erased); when it is an invoice again it comes back. An email body (HTML) never goes up.
  const wd = fresh[2]
  sql(`update fin_documents set doc_type='quote' where id='${wd}'`); await run()
  const wdRow = row(wd).split('|')[0]; const wdTrashed = (await dget()).filter((f) => f.appProperties?.kd === wd).every((f) => f.trashed)
  sql(`update fin_documents set doc_type='invoice' where id='${wd}'`); await run()
  const wdBack = row(wd).split('|')[0]; const wdLive = await copies(wd)
  const htmlInDrive = (await dget()).filter((f) => !f.mimeType.endsWith('folder') && /\.html?$/i.test(f.name) && !f.trashed && !f.path.includes('/בדיקת חיבור/')).length
  // an email that is itself the receipt: it is in Drive as a PDF (made by Drive from the email), the temporary document is gone
  const bodyRows = sql(`select count(*)||'|'||count(*) filter (where f.organized_name ~ '\\.pdf$' and f.rendition_path is not null and f.status='verified') from fin_drive_files f join fin_documents d on d.id=f.document_id where f.target_id='${driveTarget}' and d.file_mime like 'text/%' and f.status not in ('withdrawn','duplicate')`)
  const tempDocs = (await dget()).filter((f) => /^kurkoos-convert-/.test(f.name)).length
  const { bodyReceipt } = await import('../../server/finance/pipeline.js')
  const metaRule = [bodyReceipt('payment_confirmation', 'text/html', 'הקבלה שלך על מודעות Meta (מזהה החשבון: 1130143728423686)'), bodyReceipt('payment_confirmation', 'text/html', 'Your Meta ads receipt'), bodyReceipt('payment_confirmation', 'application/pdf', 'הקבלה שלך'), bodyReceipt('payment_confirmation', 'text/html', 'אישור העברה בנקאית'), bodyReceipt('invoice', 'text/html', 'הקבלה שלך')].join(',')
  // a supplier name with quotes stays readable (בע"מ → בעמ, not בע-מ)
  const quoted = sql(`select count(*) from fin_drive_files where target_id='${driveTarget}' and organized_name ~ 'בע-מ'`)
  // two runs at the same time: one works, the other sees the lock; every document still has exactly one file
  sql(`update fin_drive_files set status='queued', next_try_at=null where target_id='${driveTarget}' and status='verified'`)
  const [p1, p2] = await Promise.all([run(), run()])
  const busy = [p1, p2].filter((r) => r.data.results?.[0]?.busy).length
  const kd = (await dget()).filter((f) => f.appProperties?.kd && !f.trashed).map((f) => f.appProperties.kd)
  const doubleFiles = kd.length - new Set(kd).size
  // the reconciliation agent: a file removed and a file put in the trash are found, restored from our storage and verified
  // again, in one check; the report says so, and "completed" only because nothing is left
  const allVerified = () => sql(`select document_id from fin_drive_files where target_id='${driveTarget}' and status='verified' order by created_at`).split('\n').filter(Boolean)
  const [gone, binned, movedDoc, renamedDoc, changedDoc] = allVerified().filter((x) => x !== moveDoc)
  await dget(`?remove=${gone}`); await dget(`?trash=${binned}`)
  const reconcile = async () => { for (let i = 0; i < 8; i++) { const r = await api(adminToken, { action: 'drive-reconcile', target_id: driveTarget }); const x = r.data.results?.find((y) => y.target === driveTarget) || {}; if (x.status && x.status !== 'running') return x } return {} }
  const recRes = await reconcile()
  const flagged = sql(`select string_agg(status, ',' order by status) from fin_drive_files where document_id in ('${gone}','${binned}') and target_id='${driveTarget}'`)
  const restoredCopies = `${await copies(gone)}${await copies(binned)}`
  const ov = await api(adminToken, { action: 'drive-overview' })
  const card = ov.data.targets?.find((t) => t.id === driveTarget) || {}
  const back = row(gone).split('|')[0]
  // moved to a wrong folder, renamed, and changed in Drive by a person: found, put back, verified
  const rightFolder = sql(`select drive_folder_id||'|'||organized_name from fin_drive_files where target_id='${driveTarget}' and document_id='${movedDoc}'`).split('|')[0]
  const rightName = sql(`select organized_name from fin_drive_files where target_id='${driveTarget}' and document_id='${renamedDoc}'`)
  await dget(`?move=${movedDoc}`); await dget(`?rename=${renamedDoc}`); await dget(`?change=${changedDoc}`)
  const rec2Res = await reconcile()
  const itemsFix = await dget()
  const fixedFolder = itemsFix.find((f) => f.appProperties?.kd === movedDoc && !f.trashed)?.parents?.[0] === rightFolder
  const fixedName = itemsFix.find((f) => f.appProperties?.kd === renamedDoc && !f.trashed)?.name === rightName
  const changedCopies = await copies(changedDoc)
  // Drive gives no md5 for a file: it is downloaded and its SHA-256 compared
  await restart(fresh[0]); await fetch(`${FAKES}/__drive?nomd5=1`); await run()
  const shaCheck = row(fresh[0]).split('|')[4]
  // Google asks to slow down (403 rate limit): not a failure of the document; it waits and then goes up
  await restart(fresh[1]); await fetch(`${FAKES}/__drive?rate403=1`); await run()
  const rateRow = row(fresh[1]).split('|').slice(0, 2).join('/')
  sql(`update fin_drive_files set next_try_at=now() where document_id='${fresh[1]}'`); await run()
  const rateAfter = row(fresh[1]).split('|')[0]
  // the access token ran out: it is refreshed and the upload goes on
  await restart(fresh[0]); sql(`update fin_cloud_secrets set access_token='stale', expires_at=now() - interval '1 hour' where target_id='${driveTarget}'`); await run()
  const afterExpiry = row(fresh[0]).split('|')[0]
  // paused: nothing is uploaded; resumed: it goes on
  await restart(fresh[1]); await api(adminToken, { action: 'drive-pause', target_id: driveTarget, paused: true }); await run()
  const whilePaused = sql(`select coalesce((select status from fin_drive_files where target_id='${driveTarget}' and document_id='${fresh[1]}'), 'none')`)
  await api(adminToken, { action: 'drive-pause', target_id: driveTarget, paused: false }); await run()
  const afterResume = row(fresh[1]).split('|')[0]
  // a person takes a document out: its copy goes to the Drive trash, and no check brings it back
  await api(adminToken, { action: 'drive-exclude', target_id: driveTarget, ids: [fresh[1]] }); await run()
  const excluded = row(fresh[1]).split('|')[0]; const excludedLive = await copies(fresh[1])
  // a big archive: 1,200 more files in Drive that the system does not know. Every page is listed, they are reported as
  // exceptions, nothing is deleted
  const tagK = driveTarget.slice(0, 8)
  await dget(`?seed=1200&kt=${tagK}`)
  const rec3Res = await reconcile()
  const pagesRow = sql(`select pages||'|'||listed||'|'||status from fin_drive_reconciles where target_id='${driveTarget}' order by started_at desc limit 1`)
  const stillThere = (await dget()).filter((f) => /^unknown-\d+\.pdf$/.test(f.name) && !f.trashed).length
  await dget('?unseed=1')
  // reconnecting the same Google account: the same connection and archive, a check starts, and nothing is uploaded again
  const connectChecksBefore = Number(sql(`select count(*) from fin_drive_reconciles where target_id='${driveTarget}' and trigger='connect'`))
  const uploadsBefore = (await fetch(`${FAKES}/__log`).then((r) => r.json())).drive.filter((x) => !/^(patch|trash|delete):/.test(x)).length
  await fetch(`${FAKES}/__next_account?email=office@kurkoos.test`)
  await go('/drive'); await page.waitForSelector('.fin-drive', { timeout: 20000 })
  const archShot = await shot('121-drive-archive')
  await page.getByRole('button', { name: /חיבור מחדש ובדיקת כל המסמכים/ }).click()
  await page.waitForSelector('text=חובר', { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1500)
  await fetch(`${FAKES}/__next_account?email=`)
  await reconcile()
  const afterReconnect = sql(`select (select count(*) from fin_cloud_targets where provider='gdrive')||'|'||(select id from fin_cloud_targets where provider='gdrive' limit 1)||'|'||(select count(*) from fin_drive_reconciles where target_id='${driveTarget}' and trigger='connect')`)
  const connectChecks = Number(sql(`select count(*) from fin_drive_reconciles where target_id='${driveTarget}' and trigger='connect'`))
  const uploadsAfter = (await fetch(`${FAKES}/__log`).then((r) => r.json())).drive.filter((x) => !/^(patch|trash|delete):/.test(x)).length
  await page.reload(); await page.waitForSelector('.fin-drive', { timeout: 20000 }); await page.waitForTimeout(1200)
  const reportShot = await shot('122-drive-after-reconnect')
  // the promise: every row that says "verified" has exactly one live file in Drive with its id, name and folder; and both upload
  // kinds were used (multipart and resumable)
  const live = new Map((await dget()).filter((f) => f.appProperties?.kd && !f.trashed).map((f) => [f.id, f]))
  const claims = sql(`select drive_file_id||'|'||organized_name||'|'||drive_folder_id from fin_drive_files where target_id='${driveTarget}' and status='verified'`).split('\n').filter(Boolean).map((x) => x.split('|'))
  const falseClaims = claims.filter(([id, name, folder]) => { const f = live.get(id); return !f || f.name !== name || f.parents[0] !== folder }).length
  const kinds = (await dget()).filter((f) => f.appProperties?.kd)
  const resumableUsed = kinds.filter((f) => f.resumable).length; const multipartUsed = kinds.filter((f) => !f.resumable).length
  sql("update fin_documents d set supplier_name=b.supplier_name, supplier_id=b.supplier_id, doc_number=b.doc_number, issue_date=b.issue_date, total_amount=b.total_amount, accounting_period=b.accounting_period, doc_type=b.doc_type, business_id=b.business_id from _archive_backup b where d.id=b.id and d.status='review' and (d.supplier_name, d.supplier_id, d.doc_number, d.issue_date, d.total_amount, d.doc_type, d.business_id) is distinct from (b.supplier_name, b.supplier_id, b.doc_number, b.issue_date, b.total_amount, b.doc_type, b.business_id); drop table _archive_backup")
  await api(adminToken, { action: 'drive-exclude', target_id: driveTarget, ids: [fresh[1]], excluded: false }); await run()
  record('ARCHIVE', 'ארכיון Google Drive: תיקיות, שמות, ניסיון חוזר, העברה, בקרת שלמות',
    'תיקייה ראשית ותיקייה לכל חברה, שנה וחודש (כל אחת פעם אחת, לפי מזהה); שם לפי תוכן החשבונית ובתיקיית החברה שלה; כפילות לא מועלית; 503 ← ניסיון חוזר ומאומת; תשובה שאבדה ← אותו קובץ ולא עותק; ריצה שנקטעה ← ממשיכה; תיקון חברה ← הקובץ עובר תיקייה; שינוי שם נשמר; מסמך דל ← בלי תאריך מומצא; שתי ריצות במקביל ← קובץ אחד לכל מסמך; סוכן הבדיקה מוצא קובץ שנמחק ושנזרק לפח ומשחזר אותם לבד; קובץ שהוזז לתיקייה אחרת, ששמו שונה או שתוכנו שונה מתוקן; בלי md5 ← הורדה והשוואת SHA-256; האטה של Google (403) לא נספרת ככשל; טוקן שפג מתחדש; השהיה והמשך; מסמך שהוצא לא חוזר; 1,200 קבצים לא מוכרים נסרקים בעמודים ומדווחים בלי למחוק; חיבור מחדש לא מעלה שוב; כל "מאומת" קיים באמת ב-Drive; העלאה רגילה ו-resumable; רק חשבוניות וקבלות (PDF או תמונה): מסמך שהתברר כהצעת מחיר עובר לפח של Drive וחוזר כשהוא שוב חשבונית; אין גוף מייל (HTML) ב-Drive',
    `תיקיות כפולות: ${dupFolders}; חברות: ${companyFolders.join(', ')}; מפתחות: ${keys.split(' ').length}; שם: ${named[0]} → ${named[1]} (${named[2]}, ${named[3]}, ${named[4]}); כפילויות: ${dupRows}, ב-Drive: ${dupInDrive}; 503: ${after503.split('|').slice(0, 2).join('/')} → ${retried.split('|')[0]} (${copies503} עותקים); תשובה שאבדה: ${afterLost.split('|').slice(0, 2).join('/')} → ${recovered.split('|')[0]} (${copiesLost}); נקטע: ${resumed} (${copiesMid}); תיקון: ${queuedAfterFix} → ${moved.split('|')[3]} (${copiesMoved}); שם ידני: ${ren.status} ${renamed} / ${renamedInDrive}; דל: ${thinName}; במקביל: נעול ${busy}, קבצים כפולים ${doubleFiles}; בדיקה: חסרים ${recRes.missing}, שוחזרו ${recRes.restored}, ${recRes.status}, ${flagged}, עותקים ${restoredCopies}; מסך: ${JSON.stringify(card.counts || {})}; תיקייה/שם/תוכן: ${rec2Res.wrong_folder}/${rec2Res.wrong_name}/${rec2Res.changed} → תוקנו ${rec2Res.corrected}, שוחזרו ${rec2Res.restored}, ${fixedFolder}/${fixedName}/${changedCopies}; בלי md5: ${shaCheck}; האטה: ${rateRow} → ${rateAfter}; טוקן שפג: ${afterExpiry}; מושהה: ${whilePaused} → ${afterResume}; הוצא: ${excluded} (${excludedLive}); 1,200 לא מוכרים: ${pagesRow}, חריגים ${rec3Res.orphans}, נשארו ${stillThere}; חיבור מחדש: ${afterReconnect}, העלאות ${uploadsBefore}→${uploadsAfter}; טענות שווא: ${falseClaims} מתוך ${claims.length}; resumable/multipart: ${resumableUsed}/${multipartUsed}; הצעת מחיר: ${wdRow}, לפח ${wdTrashed} → חשבונית: ${wdBack} (${wdLive}); HTML ב-Drive: ${htmlInDrive}; קבלות-מייל כ-PDF: ${bodyRows}, מסמכים זמניים: ${tempDocs}; כלל קבלת מייל: ${metaRule}; "בע-מ": ${quoted}`,
    dupFolders === 0 && companyFolders.length >= 1 && companyFolders.every((c) => companyNames.includes(c) || c === 'מסמכים ללא שיוך')
      && named[1] !== named[0] && /^20\d\d-\d\d-\d\d_[^_]+_[^_]+_[^_]+_-?[\d.]+-(שח|USD|EUR)\.[a-z]+$/.test(named[1]) && named[2].split('/')[2] === named[3] && named[4] === 'md5'
      && (!dupDoc || (/^(\d+)\|\1$/.test(dupRows) && dupInDrive === 0))
      && /^queued\|1$/.test(after503.split('|').slice(0, 2).join('|')) && retried.startsWith('verified|') && copies503 === 1
      && /^queued\|1$/.test(afterLost.split('|').slice(0, 2).join('|')) && recovered.startsWith('verified|') && copiesLost === 1
      && resumed === 'verified' && copiesMid === 1
      && queuedAfterFix === 'queued' && moved.startsWith('verified|') && moved.split('|')[3].split('/')[2] === other[1] && copiesMoved === 1
      && ren.status === 200 && /^חוזה-שכירות-מחסן\./.test(renamed) && renamedInDrive === renamed
      && !/^20\d\d-/.test(thinName) && /_id-[0-9a-f]{8}\./.test(thinName)
      && busy >= 1 && doubleFiles === 0
      && recRes.missing === 2 && recRes.restored === 2 && recRes.status === 'completed' && flagged === 'verified,verified' && restoredCopies === '11' && card.counts?.needs_review === 0 && back === 'verified'
      && rec2Res.wrong_folder === 1 && rec2Res.wrong_name === 1 && rec2Res.changed === 1 && rec2Res.corrected === 2 && rec2Res.restored === 1 && fixedFolder && fixedName && changedCopies === 1 && rec2Res.status === 'completed'
      && shaCheck === 'sha256' && rateRow === 'queued/0' && rateAfter === 'verified' && afterExpiry === 'verified'
      && ['none', 'queued'].includes(whilePaused) && afterResume === 'verified' && excluded === 'withdrawn' && excludedLive === 0
      && Number(pagesRow.split('|')[0]) >= 2 && Number(pagesRow.split('|')[1]) >= 1200 && rec3Res.orphans === 1200 && stillThere === 1200
      && new RegExp(`^1\\|${driveTarget}\\|[1-9]\\d*$`).test(afterReconnect) && connectChecks > connectChecksBefore && uploadsAfter === uploadsBefore && falseClaims === 0 && claims.length > 5 && resumableUsed >= 1 && multipartUsed >= 1
      && wdRow === 'withdrawn' && wdTrashed && wdBack === 'verified' && wdLive === 1 && htmlInDrive === 0 && quoted === '0'
      && /^(\d+)\|\1$/.test(bodyRows) && tempDocs === 0 && metaRule === 'true,true,false,false,false',
    [archShot, reportShot])
}

// =================== ACCOUNTING SOFTWARE ===================
await nav('תוכנת הנהלת חשבונות')
const swAll = await page.locator('.fin-app-card').count()
await page.getByPlaceholder('חיפוש תוכנת הנהלת חשבונות').fill('icount'); await page.waitForTimeout(200)
const swOne = await page.locator('.fin-app-card').count()
await page.getByPlaceholder('חיפוש תוכנת הנהלת חשבונות').fill('אין כזאת'); await page.waitForTimeout(200)
const swNone = await page.locator('.fin-empty').count()
await page.getByPlaceholder('חיפוש תוכנת הנהלת חשבונות').fill(''); await page.waitForTimeout(200)
const swShot = await shot('56-accounting-software')
const bizExec = sql("select id from fin_businesses where name='קורקוס ביצוע'")
const swStates = await page.locator('.fin-app-card .fin-pill').allInnerTexts()
// Morning: wrong keys are refused by the sign-in itself, and the card says so; the right keys make it "connected"
const mCard = page.locator('.fin-app-card', { hasText: 'Morning' })
await mCard.getByRole('button', { name: 'חיבור' }).click(); await page.waitForSelector('.fin-modal')
await page.locator('.fin-prov__mode button', { hasText: 'מפתחות API' }).click()
await page.locator('.fin-modal select').first().selectOption(bizExec)
await page.locator('.fin-modal input[type=password]').nth(0).fill('wrong-id'); await page.locator('.fin-modal input[type=password]').nth(1).fill('wrong-secret')
const swModalShot = await shot('57-connect-morning')
await page.locator('.fin-modal__foot .fin-btn--primary').click(); await page.waitForSelector('.fin-modal .fin-error', { timeout: 15000 }).catch(() => {})
const mBadErr = await page.locator('.fin-modal .fin-error').innerText().catch(() => '')
const mBad = sql("select status from fin_integrations where provider='morning'")
await page.locator('.fin-modal__foot .fin-btn--ghost').click(); await page.reload(); await page.waitForTimeout(900)
const mBadPill = await page.locator('.fin-app-card', { hasText: 'Morning' }).locator('.fin-pill').first().innerText()
const mRow = sql("select id from fin_integrations where provider='morning'")
await api(adminToken, { action: 'integration-save', id: mRow, provider: 'morning', name: 'Morning', business_id: bizExec, config: {}, secret: { client_id: 'morning-test-id', client_secret: 'morning-test-secret' }, enabled: true })
const mGood = await api(adminToken, { action: 'integration-test', id: mRow })
// CostApp: an intake address for one company; from then on an approved document of that company is mailed there with its file
await page.reload(); await page.waitForTimeout(900)
const cCard = page.locator('.fin-app-card', { hasText: 'CostApp' })
await cCard.getByRole('button', { name: 'חיבור' }).click(); await page.waitForSelector('.fin-modal')
await page.locator('.fin-modal__foot .fin-btn--primary').click(); await page.waitForTimeout(300)
const cNeedsCompany = await page.locator('.fin-modal .fin-error').innerText().catch(() => '')
await page.locator('.fin-modal select').first().selectOption(bizExec); await page.locator('.fin-modal input[type=email]').fill('kurkoos-bitzua@intake.costapp.test')
await page.locator('.fin-modal__foot .fin-btn--primary').click(); await page.waitForSelector('.fin-modal', { state: 'detached', timeout: 10000 }).catch(() => {})
const cRow = sql("select kind||'|'||target||'|'||array_to_string(events, ',')||'|'||(business_id='" + bizExec + "')||'|'||enabled from fin_outbound where name like '[costapp]%'")
await page.waitForTimeout(600)
const cPill = await page.locator('.fin-app-card', { hasText: 'CostApp' }).locator('.fin-pill').first().innerText()
await page.locator('.fin-app-card', { hasText: 'CostApp' }).getByRole('button', { name: 'ניהול החיבור' }).click(); await page.waitForSelector('.fin-prov__caps')
const capRows = await page.locator('.fin-prov__caps tr').count()
const swProvShot = await shot('59-accounting-provider')
await page.locator('.fin-modal__foot .fin-btn--ghost').click()
sql("delete from fin_outbound where name like '[costapp]%'")
const morning = sql("select provider||'|'||status||'|'||enabled from fin_integrations where provider='morning'")
const morningSecret = sql("select count(*) from fin_integration_secrets s join fin_integrations i on i.id=s.integration_id where i.provider='morning'")
const swSecond = await api(adminToken, { action: 'integration-save', provider: 'icount', name: 'iCount', business_id: bizExec, enabled: true })
const otherBiz = await api(adminToken, { action: 'integration-save', provider: 'icount', name: 'iCount', business_id: sql("select id from fin_businesses where name='קורקוס גרופ'"), enabled: true })
const allBiz = await api(adminToken, { action: 'integration-save', provider: 'rivhit', name: 'רווחית', business_id: null, enabled: true })
const secretRead = await rest('fin_integration_secrets?select=*', adminToken)
await page.reload(); await page.waitForTimeout(1000)
const swAfterShot = await shot('58-accounting-connected')
record('SW', 'חיבור תוכנת הנהלת חשבונות', 'הרשימה מציגה לכל תוכנה מצב אמיתי; מפתחות שגויים של Morning נדחים בהתחברות עצמה והכרטיס מציג שגיאה, מפתחות נכונים מאושרים; CostApp מתחבר בכתובת קליטה לחברה אחת (בלי חברה נחסם) ויוצר שליחה אוטומטית של מסמכים מאושרים; מפתחות לא נקראים מהדפדפן; תוכנה שנייה לאותה חברה נחסמת',
  `כרטיסים: ${swAll}, חיפוש icount: ${swOne}, ללא תוצאה: ${swNone}; מצבים: ${[...new Set(swStates)].join('/')}; Morning שגוי: ${mBad} "${mBadErr.slice(0, 60)}" כרטיס "${mBadPill}"; נכון: ${mGood.data.ok}; Morning: ${morning}, מפתחות: ${morningSecret}; CostApp בלי חברה: "${cNeedsCompany.slice(0, 30)}", שורה: ${cRow}, כרטיס "${cPill}", יכולות: ${capRows}; שנייה לאותה חברה: ${swSecond.status}; לחברה אחרת: ${otherBiz.status}; לכל החברות: ${allBiz.status}; קריאת מפתחות: ${secretRead.status}`,
  swAll === 17 && swOne === 1 && swNone === 1 && swStates.includes('זמין') && swStates.includes('נדרש חיבור') && swStates.includes('בקרוב') && !swStates.includes('מחובר')
  && mBad === 'error' && /Morning דחה/.test(mBadErr) && mBadPill === 'שגיאת חיבור' && mGood.data.ok === true && morning === 'morning|ready|true' && morningSecret === '1'
  && /בוחרים חברה/.test(cNeedsCompany) && cRow === 'email|kurkoos-bitzua@intake.costapp.test|document.approved|true|true' && cPill === 'מחובר' && capRows === 6
  && swSecond.status === 409 && otherBiz.status === 200 && allBiz.status === 409 && (secretRead.status >= 400 || (Array.isArray(secretRead.data) && !secretRead.data.length)), [swShot, swModalShot, swProvShot, swAfterShot])

// =================== AUTOMATIC DELIVERY ===================
await fetch(`${FAKES}/__reset_hooks`).catch(() => {})
await nav('שליחה אוטומטית')
const delEmptyShot = await shot('59-delivery-empty')
await page.getByRole('button', { name: 'חיבור webhook' }).click(); await page.waitForTimeout(300)
await page.locator('.fin-modal input[type=url]').fill('ftp://bad.example/x')
await modalSave()
const badUrlMsg = await page.locator('.fin-modal .fin-field__hint').first().innerText()
await page.locator('.fin-modal input[type=url]').fill(`${FAKES}/hook`)
await modalSave(); await page.waitForTimeout(400)
const hookSecret = await page.locator('.fin-secret input').inputValue()
const secretShot = await shot('60-webhook-secret')
await page.getByRole('button', { name: 'שמרתי את הסוד' }).click()
await page.getByRole('button', { name: 'הוספת מייל לייצוא אוטומטי' }).click(); await page.waitForTimeout(300)
await page.locator('.fin-modal input[type=email]').fill('cpa@accountants.test')
await page.locator('.fin-modal .fin-check', { hasText: 'מסמך נדחה' }).locator('input').check()
await modalSave(); await page.waitForTimeout(400)
const retryHook = await api(adminToken, { action: 'outbound-save', kind: 'webhook', target: `${FAKES}/hook?fail=2`, events: ['document.rejected'] })
const secretsVisible = await rest('fin_outbound_secrets?select=*', adminToken)
// the test ping from the menu
await page.locator('.fin-out-list li', { hasText: `${FAKES}/hook` }).first().locator('.fin-more button').first().click()
await page.getByRole('menuitem', { name: 'שליחת בדיקה' }).click().catch(async () => { await page.locator('.fin-more__pop button', { hasText: 'שליחת בדיקה' }).click() })
await page.waitForTimeout(1200)
const pingMsg = await page.locator('.fin-note').first().innerText().catch(() => '')
// an event: a manager rejects a document, the client asks the server to deliver
const rejId = sql("select id from fin_documents where status='review' and file_path is not null and project_id is null and total_amount < 1000 and file_name not in ('wa-receipt.png') and file_name not like 'cafe-dup-%' order by created_at desc limit 1")
const rej = await rest(`fin_documents?id=eq.${rejId}`, adminToken, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'rejected' }) })
const queued = sql(`select count(*) from fin_outbound_queue where document_id='${rejId}'`)
const f1 = await api(adminToken, { action: 'outbound-flush' })
sql(`update fin_outbound_queue set next_at = now() where done_at is null`)
const f2 = await api(adminToken, { action: 'outbound-flush' })
sql(`update fin_outbound_queue set next_at = now() where done_at is null`)
const f3 = await api(adminToken, { action: 'outbound-flush' })
const f4 = await api(adminToken, { action: 'outbound-flush' })
const lg = await fetch(`${FAKES}/__log`).then((r) => r.json())
const main = lg.hooks.find((h) => h.query === '' && h.event === 'document.rejected')
let sigOk = false; let payload = {}
if (main) {
  const { t, v1 } = Object.fromEntries(main.signature.split(',').map((x) => x.split('=')))
  sigOk = crypto.createHmac('sha256', hookSecret).update(`${t}.${main.raw}`).digest('hex') === v1
  payload = JSON.parse(main.raw)
}
const retried = lg.hooks.filter((h) => h.query === '?fail=2' && h.event === 'document.rejected').map((h) => h.status).join(',')
const sameDelivery = new Set(lg.hooks.filter((h) => h.query === '?fail=2' && h.event === 'document.rejected').map((h) => h.delivery)).size
const mail = lg.emails.find((e) => (e.to || []).includes('cpa@accountants.test') && /נדחה/.test(e.subject))
const queueState = sql(`select string_agg(attempts||':'||(done_at is not null)||':'||coalesce(last_error,'-'), ' | ' order by id) from fin_outbound_queue where document_id='${rejId}'`)
await page.reload(); await page.waitForTimeout(1000)
await page.locator('.fin-disclosure summary', { hasText: 'יומן משלוחים' }).click().catch(() => {})
const delShot = await shot('61-delivery')
await page.locator('.fin-guide summary').click(); await page.waitForTimeout(300)
const guideShot = await shot('62-webhook-guide')
let outChecks = {}
record('OUT', 'שליחה אוטומטית: webhook ומייל', 'כתובת לא https נדחית; הסוד מוצג פעם אחת ולא נגיש מהדפדפן; בדיקת חיבור עונה 200; דחיית מסמך נשלחת ל-webhook עם חתימה תקינה ונתוני המסמך, ולמייל עם הקובץ מצורף; יעד שנכשל מקבל ניסיון חוזר עם אותו מזהה משלוח ומצליח בשלישי',
  `כתובת שגויה: "${badUrlMsg}"; סודות מהדפדפן: ${secretsVisible.status}/${Array.isArray(secretsVisible.data) ? secretsVisible.data.length : '-'}; בדיקה: "${pingMsg}"; בתור: ${queued}; סבבים: ${[f1, f2, f3, f4].map((f) => `${f.data.sent}/${f.data.failed}`).join(' ')}; חתימה: ${sigOk}; אירוע: ${payload.event} ${payload.data?.supplier?.name || ''} ${payload.data?.file_url ? 'עם קישור' : 'בלי קישור'}; ניסיונות חוזרים: ${retried} (מזהים: ${sameDelivery}); מייל: ${mail ? `${mail.subject} · ${mail.attachments.length} קבצים` : 'לא נשלח'}; תור: ${queueState}`,
  (outChecks = { https: /https/.test(badUrlMsg), secrets: secretsVisible.status >= 400 || (Array.isArray(secretsVisible.data) && !secretsVisible.data.length), ping: /200/.test(pingMsg), rej: rej.status < 300, queued: queued === '3', sigOk, ev: payload.event === 'document.rejected', id: payload.data?.id === rejId, url: !!payload.data?.file_url, retried: retried === '500,500,200', same: sameDelivery === 1, mail: mail?.attachments?.length === 1 && mail.attachments[0].bytes > 100, queue: !/false/.test(queueState), hook: retryHook.status === 200 }) && /https/.test(badUrlMsg) && (secretsVisible.status >= 400 || (Array.isArray(secretsVisible.data) && !secretsVisible.data.length)) && /200/.test(pingMsg) && rej.status < 300 && queued === '3' && sigOk && payload.event === 'document.rejected' && payload.data?.id === rejId && !!payload.data?.file_url && retried === '500,500,200' && sameDelivery === 1 && mail?.attachments?.length === 1 && mail.attachments[0].bytes > 100 && !/false/.test(queueState) && retryHook.status === 200,
  [delEmptyShot, secretShot, delShot, guideShot])
if (!results.at(-1).pass) console.log('OUT checks', JSON.stringify(outChecks))

// =================== THE COLLECTION ENGINE ===================
// CAP: a phone photo of a receipt — prepared on the device, read, cross-checked, and attached to a project
await nav('מרכז בקרה')
await page.locator('.fin-action', { hasText: 'צילום או העלאת קבלה' }).click(); await page.waitForSelector('.fin-capture__start')
const capStartShot = await shot('80-capture-start')
const logC0 = await fetch(`${FAKES}/__log`).then((r) => r.json())
await page.locator('[data-testid=capture-file]').setInputFiles(`${FIX}/receipt-photo.jpg`)
await page.waitForSelector('.fin-capture__result', { timeout: 60000 }); await page.waitForTimeout(400)
const capHead = (await page.locator('.fin-capture__head').innerText()).replace(/\s+/g, ' ')
const capFacts = (await page.locator('.fin-capture__facts').innerText()).replace(/\s+/g, ' ')
const capCheck = await page.locator('.fin-capture__check').innerText().catch(() => '')
const capWarn = await page.locator('.fin-capture__warn').innerText().catch(() => '')
const capShot = await shot('81-capture-result')
const logC1 = await fetch(`${FAKES}/__log`).then((r) => r.json())
const capRow = sql(`select file_mime||'|'||file_size||'|'||status||'|'||supplier_name||'|'||total_amount||'|'||vat_amount||'|'||doc_number||'|'||issue_date||'|'||(extraction->'verification'->'disagree')::text||'|'||coalesce(quality->>'blurry','-')||'|'||ai_calls||'|'||(ai_tokens_in>0) from fin_documents where supplier_vat_id='${meta.IDS.hasharon}'`).split('|')
const origSize = fs.statSync(`${FIX}/receipt-photo.jpg`).size
const capOrig = sql(`select count(*) from fin_document_attachments a join fin_documents d on d.id = a.document_id where d.supplier_vat_id='${meta.IDS.hasharon}' and a.note like 'הצילום המקורי%'`)
await page.locator('.fin-modal').getByLabel(/^פרויקט/).first().selectOption({ label: 'מוהליבר 17' })
await page.locator('.fin-modal').getByLabel(/^קטגוריה/).first().selectOption({ label: 'חומרי בניין' })
await page.locator('.fin-modal__foot .fin-btn--primary').click()
await page.waitForSelector('.fin-modal', { state: 'detached', timeout: 15000 }).catch(() => {})
const capSaved = sql(`select coalesce((select name from fin_projects where id=d.project_id),'-')||'|'||coalesce(d.category,'-')||'|'||d.status from fin_documents d where supplier_vat_id='${meta.IDS.hasharon}'`)
record('CAP', 'צילום קבלה: הכנה, קריאה, אימות ושיוך', 'התמונה (2400×3200) נחתכת ומיושרת במכשיר לגיליון בלבד (1372×569 JPEG) לפני ההעלאה, והצילום המקורי נשמר כקובץ מצורף; הסוכנים קוראים ספק, מספר, תאריך, לפני מע״מ, מע״מ וסה״כ; צילום מטושטש מקבל קריאה שנייה לאימות ואזהרה; משייכים לפרויקט ולקטגוריה ונשמר כהוצאה לבדיקה',
  `יושרה ונחתכה: ${logC1.claudeDims.includes('1372x569')}, מקור שמור: ${capOrig}, ${capRow[0]} ${Math.round(capRow[1] / 1024)}KB (המקור ${Math.round(origSize / 1024)}KB); במסך: "${capHead}" · ${capFacts}; קריאה שנייה: ${(logC1.verifyCalls || 0) - (logC0.verifyCalls || 0)}, אי-הסכמות: ${capRow[8]}; "${capCheck}"; אזהרה: "${capWarn.replace(/\s+/g, ' ')}"; קריאות AI: ${capRow[10]}, טוקנים: ${capRow[11]}; אחרי שמירה: ${capSaved}`,
  logC1.claudeDims.includes('1372x569') && capOrig === '1' && capRow[0] === 'image/jpeg' && capRow[2] === 'review' && capRow[3] === 'חומרי בניין השרון' && capRow[4] === '755.20' && capRow[5] === '115.20' && capRow[6] === '24-7781' && capRow[8] === '[]' && capRow[9] === 'true' && Number(capRow[10]) >= 2 && Number(capRow[10]) <= 4 && capRow[11] === 'true'
    && (logC1.verifyCalls || 0) - (logC0.verifyCalls || 0) === 1 && /755/.test(capHead) && /24-7781/.test(capFacts) && /תואמים/.test(capCheck) && /מטושטש/.test(capWarn) && capSaved === 'מוהליבר 17|חומרי בניין|review',
  [capStartShot, capShot])

// XVAL: the ACE receipt was misread as 263; the second reading saw 236 — the disagreement is kept and flagged
const aceVer = JSON.parse(sql("select coalesce((extraction->'verification'->'disagree')::text,'[]') from fin_documents where file_name='ace-receipt.png'") || '[]')
const aceTotal = aceVer.find((d) => d.field === 'total_amount')
record('XVAL', 'אימות בשתי קריאות (שכבה 3)', 'כשהחשבון לא נסגר או שהוודאות נמוכה, קריאה שנייה ממוקדת של השדות הקריטיים; כשהן לא מסכימות, שני הערכים נשמרים והשדה מסומן לבדיקה', `אי-הסכמה: ${JSON.stringify(aceVer)}`, aceTotal && Number(aceTotal.first) === 263 && Number(aceTotal.second) === 236)

// DUPX: the WhatsApp café receipt arrives again by email — with its number (certain) and without (suspected)
const waDocId = sql("select id from fin_documents where file_name='wa-receipt.png'")
await nav('כל המסמכים')
await page.getByRole('button', { name: 'הוספת מסמכים' }).click()
await page.locator('[data-testid=upload-input]').setInputFiles([`${FIX}/cafe-dup-exact.pdf`, `${FIX}/cafe-dup-fuzzy.pdf`, `${FIX}/cafe-second.pdf`])
await page.waitForFunction(() => /הועלו/.test(document.querySelector('.fin-drop__msg')?.textContent || ''), null, { timeout: 30000 })
for (let i = 0; i < 40 && sql("select count(*) from fin_documents where (file_name like 'cafe-dup-%' or file_name='cafe-second.pdf') and status='processing'") !== '0'; i++) await page.waitForTimeout(500)
const secondCafe = sql("select status||'|'||coalesce(duplicate_state,'-') from fin_documents where file_name='cafe-second.pdf'")
const dupExact = sql("select status||'|'||coalesce(duplicate_of::text,'-')||'|'||coalesce(duplicate_state,'-') from fin_documents where file_name='cafe-dup-exact.pdf'").split('|')
const fuzzyId = sql("select id from fin_documents where file_name='cafe-dup-fuzzy.pdf'")
const dupFuzzy = sql(`select status||'|'||coalesce(duplicate_of::text,'-')||'|'||coalesce(duplicate_state,'-') from fin_documents where id='${fuzzyId}'`).split('|')
await page.goto(`${APP}/documents/${fuzzyId}`); await page.waitForSelector('.fin-panel'); await page.waitForTimeout(800)
const bannerText = await page.locator('.fin-panel__banner.is-warn').innerText().catch(() => '')
const dupBannerShot = await shot('82-duplicate-suspected')
await page.locator('.fin-panel__banner.is-warn').getByRole('button', { name: 'זה כפול' }).click(); await page.waitForTimeout(800)
const dupAfter = sql(`select status||'|'||duplicate_state from fin_documents where id='${fuzzyId}'`)
const dupAudit = sql(`select count(*) from fin_audit where action='duplicate_confirmed' and entity_id='${fuzzyId}'`)
await page.keyboard.press('Escape'); await page.waitForTimeout(300)
record('DUPX', 'כפילות בין מקורות: ודאית וחשודה', 'אותה קבלה מ-WhatsApp ובמייל: עם אותו מספר היא נסגרת ככפולה ומקושרת למקור; בלי מספר (אותו ספק, סכום ותאריך) היא נשארת לבדיקה עם קישור למקור, ואדם מאשר "זה כפול"; קבלה אחרת של אותו בית קפה, באותו סכום ובמספר אחר, לא מסומנת',
  `ודאית: ${dupExact.join('/')}; חשודה: ${dupFuzzy.join('/')}; קבלה אחרת (מספר שונה): ${secondCafe}; באנר: "${bannerText.replace(/\s+/g, ' ').slice(0, 80)}"; אחרי החלטה: ${dupAfter}, יומן: ${dupAudit}`,
  secondCafe === 'review|-' && dupExact[0] === 'duplicate' && dupExact[1] === waDocId && dupExact[2] === 'confirmed' && dupFuzzy[0] === 'review' && dupFuzzy[1] === waDocId && dupFuzzy[2] === 'suspected' && /קפה לנדוור/.test(bannerText) && dupAfter === 'duplicate|confirmed' && dupAudit === '1', [dupBannerShot])

// REC: a document stuck "in processing" (the function died) is recovered; a failed reading waits for its backoff, then succeeds
const pl = await import('../../server/finance/pipeline.js')
const toNight = Math.round((pl.nextNight() - Date.now()) / 60000)
const back = { a1: Math.round((new Date(pl.nextRetry(1)) - Date.now()) / 60000), a2: Math.round((new Date(pl.nextRetry(2)) - Date.now()) / 60000), a3: pl.nextRetry(3), night: new Date(pl.nextRetry(1)).toISOString().slice(11, 16) }
const stuckId = sql("select id from fin_documents where file_name='bezeq-oct.pdf'")
sql(`update fin_documents set status='processing', stage='ocr', stage_at=now() - interval '30 minutes' where id='${stuckId}'`)
if (!(await page.locator('[data-testid=upload-input]').count())) await page.getByRole('button', { name: 'הוספת מסמכים' }).click()
await page.locator('[data-testid=upload-input]').setInputFiles(`${FIX}/flaky.pdf`)
// the reading fails three times with backoff inside one attempt (1 s + 3 s), then the document is marked failed
for (let i = 0; i < 80 && sql("select coalesce((select status from fin_documents where file_name='flaky.pdf'),'none')") !== 'failed'; i++) await page.waitForTimeout(500)
const flaky1 = sql("select status||'|'||attempts||'|'||coalesce(stage,'-')||'|'||round(extract(epoch from (next_retry_at - now()))/60) from fin_documents where file_name='flaky.pdf'").split('|')
const tick1 = await api(adminToken, { action: 'tick', force: true })
const afterTick1 = { stuck: sql(`select status from fin_documents where id='${stuckId}'`), flaky: sql("select status||'|'||attempts from fin_documents where file_name='flaky.pdf'") }
sql("update fin_documents set next_retry_at = now() - interval '1 minute' where file_name='flaky.pdf'")
const tick2 = await api(adminToken, { action: 'tick', force: true })
const flaky2 = sql("select status||'|'||attempts||'|'||coalesce(stage,'-')||'|'||coalesce(next_retry_at::text,'-')||'|'||supplier_name from fin_documents where file_name='flaky.pdf'").split('|')
// the lock: two ticks right after each other — the second one finds the engine busy
const tickA = await api(adminToken, { action: 'tick' })
const tickBusy = await api(adminToken, { action: 'tick' })
record('REC', 'התאוששות וניסיונות חוזרים', 'מסמך שנתקע "בעיבוד" (פונקציה שנפלה) נקרא מחדש; קריאה שנכשלה מחכה לסריקת הלילה (לא במהלך היום), ואחרי 3 ניסיונות עוצרת לטיפול ידני; בלילה היא מצליחה; שתי ריצות לא רצות במקביל',
  `ניסיון חוזר: ${back.night} UTC (בעוד ${back.a1} דק׳, הלילה הבא), אחרי 3: ${back.a3}; ראשון: ${flaky1.join('/')}; טיק 1: ${JSON.stringify(tick1.data.retry)} → תקוע: ${afterTick1.stuck}, נכשל: ${afterTick1.flaky}; טיק 2: ${JSON.stringify(tick2.data.retry)} → ${flaky2.join('/')}; טיק נוסף מיד: ${JSON.stringify(tickBusy.data)}`,
  back.night === '00:22' && Math.abs(back.a1 - (toNight - 1)) <= 1 && back.a2 === back.a1 && back.a3 === null && flaky1[0] === 'failed' && flaky1[1] === '1' && flaky1[2] === 'failed' && Number(flaky1[3]) >= Math.min(59, toNight - 3) && tick1.data.retry?.unstuck === 1 && afterTick1.stuck === 'review' && afterTick1.flaky === 'failed|1'
    && flaky2[0] === 'review' && flaky2[1] === '2' && flaky2[3] === '-' && flaky2[4] === 'גרניט הנדסה' && tickBusy.data.skipped === 'busy' && !!tickA.data)

// SCHED: the night collection runs inside 00:00–05:00 in Israel, the report around 07:00
const vj = JSON.parse(fs.readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'))
const cronOf = (q) => vj.crons.find((c) => c.path.includes(q))?.schedule || ''
const ilHour = (cronExpr, offset) => { const [m, h] = cronExpr.split(' ').map(Number); return (h + offset) % 24 + m / 60 }
const night = cronOf('action=cron'); const morn = cronOf('action=morning')
record('SCHED', 'תזמון: איסוף לילה ודוח בוקר', 'איסוף הלילה בין 00:00 ל-05:00 בשעון ישראל (חורף וקיץ), דוח הבוקר סביב 07:00, ואיסוף קצר במהלך היום כשפותחים את המערכת',
  `לילה: ${night} UTC = ${ilHour(night, 2).toFixed(2)} בחורף / ${ilHour(night, 3).toFixed(2)} בקיץ; בוקר: ${morn} UTC = ${ilHour(morn, 2).toFixed(2)} / ${ilHour(morn, 3).toFixed(2)}`,
  [2, 3].every((o) => ilHour(night, o) < 5) && ilHour(morn, 2) >= 6.5 && ilHour(morn, 3) <= 8)

// NOCOST: opening and browsing the app, and the morning report, never scan mail or call the AI
const cost0 = await fetch(`${FAKES}/__log`).then((r) => r.json())
for (const path of ['', '/documents', '/connections', '/agents']) { await page.goto(`${APP}${path}`); await page.waitForTimeout(700) }
const ctxFresh = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'he-IL' }); const pFresh = await ctxFresh.newPage()
await pFresh.goto(APP); await pFresh.fill('input[type=email]', 'admin@kurkoos.test'); await pFresh.fill('input[type=password]', 'Passw0rd!x'); await pFresh.click('button[type=submit]'); await pFresh.waitForSelector('.fin__main'); await pFresh.waitForTimeout(2500); await ctxFresh.close()
const morningNoCost = await fetch('http://127.0.0.1:5180/api/finance?action=morning', { headers: { Authorization: 'Bearer test-cron' } }).then((r) => r.json())
const cost1 = await fetch(`${FAKES}/__log`).then((r) => r.json())
const dayRuns = sql("select count(*) from fin_sync_runs where trigger not in ('cron','manual','backfill')")
record('NOCOST', 'מנוע חסכוני: סריקה רק בלילה', 'כניסה למערכת, מעבר בין מסכים ודוח הבוקר לא סורקים מייל ולא קוראים ל-AI; אין סריקות "במהלך היום"', `Gmail: ${cost0.gmailCalls}→${cost1.gmailCalls}; Claude: ${cost0.claudeCalls}→${cost1.claudeCalls}; דוח בוקר: ${(morningNoCost.results || []).map((r) => r.key).join(',')}; סריקות יום: ${dayRuns}`,
  cost1.gmailCalls === cost0.gmailCalls && cost1.claudeCalls === cost0.claudeCalls && (morningNoCost.results || []).length === 1 && dayRuns === '0')

// ENGSTAT: the monitoring panel shows real state
await nav('סוכני AI'); await page.waitForTimeout(1000)
const engAgents = (await page.locator('.fin-engine__agents').innerText()).replace(/\s+/g, ' ')
const engFacts = (await page.locator('.fin-engine__facts').innerText()).replace(/\s+/g, ' ')
const engAi = await page.locator('.fin-engine .fin-muted').innerText()
const engShot = await shot('83-engine-status')
record('ENGSTAT', 'מצב המנוע', '"פעיל" רק כשהסוכן עבד באמת: מייל נסרק, WhatsApp קיבל הודעה, הקריאה עבדה; זמני הריצות הבאות; מספרי היום; שימוש ב-AI החודש', `${engAgents.slice(0, 160)} | ${engFacts.slice(0, 120)} | ${engAi}`,
  (engAgents.match(/פעיל/g) || []).length === 3 && /איסוף הלילה הבא/.test(engFacts) && /טוקנים/.test(engAi) && /קריאה שנייה/.test(engAi), [engShot])

// ---------- the daily cron run ----------
const cron = await fetch('http://127.0.0.1:5180/api/finance?action=cron', { headers: { Authorization: 'Bearer test-cron' } }).then((r) => r.json())
const cronBad = await fetch('http://127.0.0.1:5180/api/finance?action=cron').then((r) => r.status)
const morningRun = await fetch('http://127.0.0.1:5180/api/finance?action=morning', { headers: { Authorization: 'Bearer test-cron' } }).then((r) => r.json())
const mails = await fetch(`${FAKES}/__log`).then((r) => r.json())
const summary = JSON.parse(sql("select data::text from fin_summaries order by created_at desc limit 1") || '{}')
const want24 = Number(sql("select count(*) from fin_documents where created_at > now() - interval '24 hours'"))
record('A7', 'ריצת הלילה ודוח הבוקר', 'ה-cron של הלילה אוסף, מנסה שוב ומשחזר; ה-cron של הבוקר שומר דוח ושולח מייל "דוח בוקר" עם מה שבאמת נשמר (מייל, WhatsApp, לבדיקה, כפילויות, תקלות); בלי הסוד שניהם נדחים', `לילה: ${(cron.results || []).map((r) => `${r.key}:${r.status}`).join(', ')}; בוקר: ${(morningRun.results || []).map((r) => `${r.key}:${r.status || (r.retry ? 'tick' : '')}`).join(', ')}; דוח: נאספו ${summary.collected} (במסד ${want24}), מייל ${summary.by_email}, WhatsApp ${summary.by_whatsapp}, לבדיקה ${summary.review}, חשודים ככפולים ${summary.suspected_duplicates}; מיילים: ${mails.emails.map((m) => m.subject).join(' / ')}; בלי סוד: ${cronBad}`, (cron.results || []).find((r) => r.key === 'daily_scan')?.status === 'ok' && !(cron.results || []).some((r) => r.key === 'daily_summary') && (morningRun.results || []).find((r) => r.key === 'morning_report')?.status === 'ok' && summary.collected === want24 && summary.by_whatsapp >= 1 && summary.by_email >= 1 && mails.emails.some((m) => /דוח בוקר/.test(m.subject)) && cronBad === 401)
// the morning report's look: sent as "Kurkoos Finance" (never the site's "Kurkoos Leads"), "ready" counts the reporting period
{
  const mail = [...mails.emails].reverse().find((m) => /דוח בוקר/.test(m.subject || ''))
  const p = nowPeriod()
  const wantReady = Number(sql(`select count(*) from fin_documents where status='approved' and exported_at is null and ${inNowPeriod()}`))
  const html = mail?.html || ''
  fs.writeFileSync(`${OUT}/morning-report.html`, html)
  const mp = await ctx.newPage(); await mp.setViewportSize({ width: 390, height: 900 }); await mp.setContent(html); const mailShot = await shot('18b-morning-report', mp)
  const over = await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth); await mp.close()
  record('MAILREP', 'דוח הבוקר במייל: מקצועי ולפי תקופת הדיווח', `נשלח מ-"Kurkoos Finance"; טבלה לפי חברה (לבדיקה, מוכנים, סכום) שמסתכמת לאותם מספרים; כותרת עם "לבדיקה" ו"מוכנים לרו״ח (${p.label})"; "מוכנים לרו״ח" = המאושרים של התקופה; כרטיסים וכפתורים לבדיקה ולדוח; מימין לשמאל, בלי גלילה לצד בטלפון`,
    `מאת: ${mail?.from}; נושא: ${mail?.subject}; מוכנים: ${summary.ready_to_export} (במסד ${wantReady}); תקופה: ${summary.period?.label}; לפי חברה: ${JSON.stringify(summary.by_company || [])}; dir: ${/<html dir="rtl"/.test(html)}; כפתורים: ${(html.match(/admin\/finance\/(pending|report)/g) || []).length}; טלפון: ${over}`,
    !!mail && /^Kurkoos Finance </.test(mail.from || '') && !/Leads/.test(mail.from || '') && summary.ready_to_export === wantReady && summary.period?.label === p.label && mail.subject.includes(`מוכנים לרו״ח (${p.label})`) && /<html dir="rtl"/.test(html) && /admin\/finance\/pending/.test(html) && /admin\/finance\/report/.test(html) && /לפי חברה/.test(html) && (summary.by_company || []).reduce((a, c) => a + c.ready, 0) === wantReady && (summary.by_company || []).reduce((a, c) => a + c.review, 0) === summary.review && over <= 0, [mailShot])
}
await nav('סוכני AI')
const agentsShot = await shot('18-agents')
await nav('כללים ואוטומציה')
const autoShot = await shot('19-automations')
await nav('דוחות')
const reportsShot = await shot('20-reports')
await page.getByRole('tab', { name: 'לפי פרויקט' }).click(); await page.waitForTimeout(400)
const projRep = await page.locator('.fin-table tbody').innerText()
record('REP', 'דוחות מחושבים מהרשומות', 'דוח לפי פרויקט מציג את מוהליבר 17 עם 3,600 ₪', projRep.replace(/\s+/g, ' ').slice(0, 120), /מוהליבר 17/.test(projRep) && /3,600/.test(projRep), [reportsShot, await shot('21-report-project')])
await nav('ניהול נתונים'); const dataShot = await shot('22-data')
await nav('הגדרות'); const settingsShot = await shot('23-settings')

// ---------- T13: roles and access ----------
await nav('הארגון ומשתמשים')
await page.getByRole('button', { name: /^(הזמנה|הוספת רו״ח או חבר צוות)$/ }).first().click()
await page.locator('.fin-modal').getByLabel('אימייל', { exact: true }).fill('cpa@accountants.test')
await page.locator('.fin-modal').getByLabel('שם', { exact: true }).fill('רו״ח דנה לוי')
await page.locator('.fin-modal .fin-rolecard', { hasText: 'רואה חשבון' }).click()
await page.getByRole('button', { name: 'שליחת הזמנה' }).click(); await page.waitForTimeout(1500)
const inviteNote = await page.locator('.fin-note').first().innerText().catch(() => '')
const usersShot = await shot('24-users')
const smtp = (await fetch(`${FAKES}/__log`).then((r) => r.json())).smtp
const invMails = (await fetch(`${FAKES}/__log`).then((r) => r.json())).emails.filter((m) => /הוזמנתם ל-Kurkoos Finance/.test(m.subject || ''))
const invMail = invMails.find((m) => [].concat(m.to).includes('cpa@accountants.test'))
const invLink = /href="([^"]+\/verify\?[^"]+)"/.exec(invMail?.html || '')?.[1]?.replace(/&amp;/g, '&')
const invHop = invLink ? await fetch(invLink, { redirect: 'manual' }) : null
const invTo = invHop?.headers.get('location') || ''
const accId = sql("select user_id from fin_members where email='cpa@accountants.test'")
execSync(`curl -s -X PUT ${SB}/auth/v1/admin/users/${accId} -H "apikey: ${SERVICE}" -H "Authorization: Bearer ${SERVICE}" -H 'Content-Type: application/json' -d '{"password":"Acc0untant!x","email_confirm":true}'`)
// an employee too (created as an account, then invited: the "already has an account" path)
await admin('admin/users', { email: 'worker@kurkoos.test', password: 'W0rker!xx', email_confirm: true })
const inv2 = await api(adminToken, { action: 'invite', email: 'worker@kurkoos.test', role: 'employee', full_name: 'עובד שטח' })
const accToken = await login('cpa@accountants.test', 'Acc0untant!x')
const empToken = await login('worker@kurkoos.test', 'W0rker!xx')
// WACHECK: the connection check reads the provider's own state; turning the reception on writes the webhook there, and
// refuses to take over a webhook that points elsewhere unless told to
{
  await fetch(`${FAKES}/__green?reset=1`)
  const c1 = (await api(adminToken, { action: 'whatsapp-check' })).data
  const step = (c, k) => c.steps?.find((x) => x.key === k)
  await fetch(`${FAKES}/__green?webhook=${encodeURIComponent('https://other.example/hook')}`)
  const taken = await api(adminToken, { action: 'whatsapp-setup' })
  const on = await api(adminToken, { action: 'whatsapp-setup', force: true })
  const set = (await fetch(`${FAKES}/__log`).then((r) => r.json())).greenSettings || {}
  const c2 = (await api(adminToken, { action: 'whatsapp-check' })).data
  await fetch(`${FAKES}/__green?state=notAuthorized`)
  const c3 = (await api(adminToken, { action: 'whatsapp-check' })).data
  await fetch(`${FAKES}/__green?state=`)
  const empCheck = await api(empToken, { action: 'whatsapp-check' })
  const empSetup = await api(empToken, { action: 'whatsapp-setup' })
  await go('/scanners'); await page.getByRole('button', { name: 'בדיקת החיבור' }).click(); await page.waitForSelector('.fin-wacheck__steps li', { timeout: 15000 }).catch(() => {})
  const uiSteps = await page.locator('.fin-wacheck__steps li').count()
  const uiOk = await page.locator('.fin-wacheck.is-ok').count()
  const wcShot = await shot('54-whatsapp-check')
  record('WACHECK', 'בדיקת החיבור ל-WhatsApp והפעלה בלחיצה',
    'הבדיקה קוראת את מצב המכשיר וההגדרות מהספק; לפני ההפעלה שלב ההודעות הנכנסות חסר; הפעלה לא דורסת כתובת של מערכת אחרת בלי אישור; אחריה הכול תקין; מכשיר מנותק מסומן; עובד לא בודק ולא מפעיל',
    `לפני: webhook ${step(c1, 'webhook')?.ok}, אפשר להפעיל ${c1.can_setup}; כתובת אחרת: ${taken.status}; הפעלה: ${on.status}, נשמר ${set.webhookUrl} / ${set.incomingWebhook} / טוקן ${set.webhookUrlToken === 'test-wa-hook'}; אחרי: ${c2.ok}; מנותק: phone ${step(c3, 'phone')?.ok}; עובד: ${empCheck.status},${empSetup.status}; מסך: ${uiSteps} שלבים, תקין ${uiOk}`,
    step(c1, 'webhook')?.ok === false && c1.can_setup === true && step(c1, 'phone')?.ok === true && taken.status === 409 && on.status === 200 && /\/api\/finance-whatsapp$/.test(set.webhookUrl || '') && set.incomingWebhook === 'yes' && set.webhookUrlToken === 'test-wa-hook'
      && c2.ok === true && step(c3, 'phone')?.ok === false && c3.ok === false && empCheck.status === 403 && empSetup.status === 403 && uiSteps === 7 && uiOk === 1, [wcShot])
}
const accDocs = await rest('fin_documents?select=status', accToken)
const accEdit = await rest(`fin_documents?status=eq.sent`, accToken, { method: 'PATCH', body: JSON.stringify({ notes: 'x' }) })
const accLeads = await rest('leads?select=id', accToken)
const accSite = await rest('projects?id=eq.00000000-0000-0000-0000-000000000000', accToken, { method: 'PATCH', body: JSON.stringify({ title: 'x' }) })
const empDocs = await rest('fin_documents?select=id', empToken)
const empApprove = await rest(`fin_documents?id=eq.${unapprovedId}`, empToken, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) })
const accApi = await api(accToken, { action: 'sync' })
const strangerToken = await (async () => { await admin('admin/users', { email: 'stranger@else.test', password: 'Str4nger!x', email_confirm: true }); return login('stranger@else.test', 'Str4nger!x') })()
const strangerDocs = await rest('fin_documents?select=id', strangerToken)
const accFiles = await fetch(`${SB}/storage/v1/object/finance-docs/${sql("select file_path from fin_documents where status='review' and file_path is not null limit 1")}`, { headers: { apikey: ANON, Authorization: `Bearer ${accToken}` } }).then((r) => r.status)
const t13 = {
  accountantSees: [...new Set((accDocs.data || []).map((d) => d.status))].join(',') || '—',
  accountantEdit: Array.isArray(accEdit.data) ? `${accEdit.data.length} שורות` : accEdit.status,
  accountantLeads: Array.isArray(accLeads.data) ? `${accLeads.data.length} שורות` : accLeads.status,
  accountantSiteWrite: accSite.status,
  accountantApi: accApi.status,
  accountantPrivateFile: accFiles,
  employeeSees: Array.isArray(empDocs.data) ? empDocs.data.length : empDocs.status,
  employeeApprove: Array.isArray(empApprove.data) ? `${empApprove.data.length} שורות` : empApprove.status,
  strangerSees: Array.isArray(strangerDocs.data) ? strangerDocs.data.length : strangerDocs.status,
}
const t13pass = ['sent', 'approved', 'approved,sent', 'sent,approved'].includes(t13.accountantSees)
record('T13', 'משתמשים לא מורשים לא ניגשים לרשומות', 'רו״ח רואה רק מאושרים/מיוצאים, לא עורך, לא רואה לידים, לא קורא קבצים של מסמכים לא מאושרים; עובד רואה רק את שלו ולא מאשר; משתמש זר לא רואה כלום',
  JSON.stringify(t13), t13pass && t13.accountantEdit === '0 שורות' && t13.accountantLeads === '0 שורות' && t13.accountantApi === 403 && t13.accountantPrivateFile >= 400 && t13.employeeSees === 0 && t13.employeeApprove === '0 שורות' && t13.strangerSees === 0 && inv2.status === 200, [usersShot])
const addedMail = (await fetch(`${FAKES}/__log`).then((r) => r.json())).emails.find((m) => /נוספתם ל-Kurkoos Finance/.test(m.subject || '') && [].concat(m.to).includes('worker@kurkoos.test'))
record('INV', 'הזמנת משתמש במייל', 'המערכת שולחת את ההזמנה בעצמה (Resend, לא המייל המובנה של Supabase שמגיע רק לצוות הפרויקט): קישור כניסה אישי שמחבר ופותח את בחירת הסיסמה; למי שכבר יש חשבון נשלח "נוספתם" עם דף הכניסה', `${inviteNote}; מייל: ${invMail ? 'נשלח' : 'אין'}; קישור → ${invTo.replace(/access_token=[^&]+/, 'access_token=…').slice(0, 120)}; מי שכבר רשום: ${addedMail ? 'קיבל "נוספתם"' : 'לא קיבל'}; SMTP של Supabase: ${smtp.length}; תפקיד: ${sql("select role from fin_members where email='cpa@accountants.test'")}`, !!invMail && /dir="rtl"/.test(invMail.html || '') && /רואה|דנה/.test(invMail.html || '') && /access_token=/.test(invTo) && /type=invite/.test(invTo) && !!addedMail && sql("select role from fin_members where email='cpa@accountants.test'") === 'accountant')

// =================== SECURITY CHECKS ON THE NEW INTAKE PATHS ===================
{
  const ob = await import('../../server/finance/outbound.js')
  const wa = await import('../../server/finance/whatsapp.js')
  const urls = { http: await ob.checkUrl('http://example.com/h'), loop: await ob.checkUrl('https://127.0.0.1/h'), meta: await ob.checkUrl('https://169.254.169.254/latest'), local: await ob.checkUrl('https://localhost/h'), lan: await ob.checkUrl('https://192.168.1.4/h'), creds: await ob.checkUrl('https://u:p@example.com/h'), mapped: await ob.checkUrl('https://[::ffff:127.0.0.1]/h'), mapped10: await ob.checkUrl('https://[::ffff:a00:1]/h'), nat64: await ob.checkUrl('https://[64:ff9b::a9fe:a9fe]/h') }
  const media = { green: wa.mediaUrlOk('https://sw-media-out.greenapi.net/x.jpg'), evil: wa.mediaUrlOk('https://evil.example/x.jpg'), plain: wa.mediaUrlOk('http://sw-media-out.greenapi.net/x.jpg'), meta: wa.mediaUrlOk('https://169.254.169.254/') }
  const empPhoneOther = await rest('fin_whatsapp_senders', empToken, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ phone: '972541111111', user_id: sql("select user_id from fin_members where role='admin' limit 1") }) })
  const empCounter = await rest(`fin_whatsapp_senders?phone=eq.972543049491`, empToken, { method: 'PATCH', body: JSON.stringify({ docs_count: 999 }) })
  const pendingFn = await rest('rpc/fin_cloud_pending', adminToken, { method: 'POST', body: JSON.stringify({ p_target: sql("select id from fin_cloud_targets limit 1") }) })
  const ok = Object.values(urls).every(Boolean) && media.green && !media.evil && !media.plain && !media.meta && empPhoneOther.status >= 400 && empCounter.status >= 400 && pendingFn.status >= 400
  record('SEC5', 'הגנות בנתיבי הקליטה והשליחה החדשים', 'webhook רק ב-https ולא לכתובת פנימית (localhost, 127/192.168, metadata, וגם בצורת IPv6); קבצי WhatsApp רק משרתי Green API; עובד לא רושם טלפון בשם אחר ולא משנה מונים; פונקציית התור של הענן לא נגישה מהדפדפן',
    `כתובות: ${JSON.stringify(urls)}; מדיה: ${JSON.stringify(media)}; טלפון של אחר: ${empPhoneOther.status}; מונה: ${empCounter.status}; תור ענן: ${pendingFn.status}`, ok)
}

// =================== CONNECTIONS, DOCUMENT VIEWER, WHATSAPP SHARE, SEND CENTER ===================
await nav('חיבורים'); await page.waitForTimeout(900)
const connRows = await page.locator('.fin-conn').count()
const connText = (await page.locator('.fin-connlist').first().innerText()).replace(/\s+/g, ' ')
const connShot = await shot('73-connections')
record('CONN', 'מסך חיבורים: כל המקורות והיעדים במקום אחד', 'Gmail, Microsoft, WhatsApp, קריאת מסמכים, סריקה אוטומטית, ויעדים, כל אחד עם מצב ופעילות אחרונה', `${connRows} שורות; ${connText.slice(0, 160)}`,
  connRows >= 8 && /invoices@kurkoos\.test/.test(connText) && /טלפון אחד רשום|טלפונים רשומים/.test(connText) && /קריאת מסמכים/.test(connText), [connShot])

// the viewer: every page, zoom, fit to screen, the original file downloads intact
const vDoc = sql("select id||'|'||file_hash from fin_documents where file_mime='application/pdf' and status in ('review','approved') order by created_at limit 1").split('|')
await page.goto(`${APP}/documents/${vDoc[0]}`); await page.waitForSelector('.fin-viewer__page:not(.fin-viewer__page--skel)', { timeout: 20000 }); await page.waitForTimeout(400)
const pct0 = await page.locator('.fin-viewer__pct').innerText()
await page.getByRole('button', { name: 'הגדלה' }).click(); await page.waitForTimeout(200)
const pct1 = await page.locator('.fin-viewer__pct').innerText()
const vw1 = await page.locator('.fin-viewer__page').first().evaluate((el) => el.getBoundingClientRect().width)
await page.getByRole('button', { name: 'התאמה למסך' }).click(); await page.waitForTimeout(200)
const fitBox = await page.evaluate(() => { const p = document.querySelector('.fin-viewer__page').getBoundingClientRect(); const s = document.querySelector('.fin-viewer__scroll').getBoundingClientRect(); return p.height <= s.height && p.width <= s.width })
const viewerShot = await shot('74-viewer')
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'הורדה' }).click()])
const dlPath = await dl.path()
const dlHash = crypto.createHash('sha256').update(fs.readFileSync(dlPath)).digest('hex')
record('VIEW', 'תצוגת מסמך: זום, התאמה למסך והורדת המקור', 'הגדלה משנה את הגודל; "התאמה למסך" מכניסה עמוד שלם; הקובץ שיורד זהה לקובץ השמור (טביעת SHA-256)', `${pct0} → ${pct1} (${Math.round(vw1)}px); עמוד שלם בתצוגה: ${fitBox}; הורדה: ${dl.suggestedFilename()}, טביעה ${dlHash === vDoc[1] ? 'זהה' : 'שונה'}`,
  pct0 !== pct1 && fitBox && dlHash === vDoc[1], [viewerShot])

// share the same document on WhatsApp to a registered phone: Green API downloads the file, it must be the same file
await page.getByRole('button', { name: 'שיתוף' }).click(); await page.waitForSelector('.fin-modal'); await page.waitForTimeout(300)
const shareShot = await shot('75-share-whatsapp')
await page.locator('.fin-modal__foot .fin-btn--primary').click(); await page.waitForTimeout(1500)
const shareMsg = await page.locator('.fin-modal .fin-note').innerText().catch(() => '')
const waf = (await fetch(`${FAKES}/__log`).then((r) => r.json())).waFiles.slice(-1)[0] || {}
const shareAudit = sql(`select count(*) from fin_audit where action='shared_whatsapp' and entity_id='${vDoc[0]}'`)
await page.locator('.fin-modal__foot .fin-btn--ghost').click(); await page.keyboard.press('Escape'); await page.waitForTimeout(300)
const empShare = await api(empToken, { action: 'whatsapp-send-doc', document_id: vDoc[0], phone: '0543049491' })
record('SHARE', 'שיתוף מסמך בוואטסאפ', 'המסמך נשלח מה-WhatsApp של המשרד לטלפון רשום; הקובץ שהגיע זהה למקור; נרשם ביומן; עובד לא שולח מסמך שאינו שלו',
  `הודעה: "${shareMsg}"; אל: ${waf.to}; קובץ: ${waf.fileName} (${waf.bytes} bytes), טביעה ${waf.sha === vDoc[1] ? 'זהה' : 'שונה'}; יומן: ${shareAudit}; עובד: ${empShare.status}`,
  /נשלח בוואטסאפ/.test(shareMsg) && waf.to === '972543049491@c.us' && waf.sha === vDoc[1] && shareAudit === '1' && empShare.status === 403, [shareShot])

// the accountant delivery center: approved documents, unselect one, send, they become "sent"
// a second ready document: any one waiting for review without blocking errors, approved through the API like the button does
const toApprove = sql("select id from fin_documents d where status='review' and exported_at is null and coalesce(total_amount,0) < 50000 and not exists (select 1 from jsonb_array_elements(coalesce(d.issues,'[]'::jsonb)) i where i->>'level'='error') order by created_at limit 1")
const approveRes = toApprove ? await rest(`fin_documents?id=eq.${toApprove}`, adminToken, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'approved' }) }) : { status: 'none' }
const readyIds = sql("select string_agg(id::text, ',') from fin_documents where status='approved' and exported_at is null").split(',').filter(Boolean)
const readyNowCount = Number(sql(`select count(*) from fin_documents where status='approved' and exported_at is null and ${inNowPeriod()}`))   // what the menu badge counts
// the report and its sending are one screen: all periods, only what was not sent yet
await nav('דוח ושליחה לרו״ח'); await page.reload(); await page.waitForSelector('.fin-rep__when'); await page.waitForTimeout(800)
await page.locator('.fin-rep__period', { hasText: 'כל התקופות' }).click()
await page.locator('.fin-rep__chip', { hasText: 'טרם הועבר לרו״ח' }).click(); await page.waitForTimeout(500)
const listed = await page.locator('.fin-rep__list > li:not(.fin-rep__month)').count()
const badge = await page.locator('.fin__nav-item', { hasText: 'דוח ושליחה לרו״ח' }).locator('.fin__badge').innerText().catch(() => '0')
const sendCenterShot = await shot('76-send-center')
if (listed > 1) await page.locator('.fin-rep__list > li:not(.fin-rep__month) input[type=checkbox]').last().uncheck()
const barNow = (await page.locator('.fin-rep__bar').innerText()).replace(/\s+/g, ' ')
await page.locator('.fin-rep__bar').getByRole('button', { name: /שליחה במייל/ }).click(); await page.waitForSelector('.fin-modal'); await page.waitForTimeout(300)
const markOn = await page.locator('.fin-modal .fin-check', { hasText: 'נשלח לרו״ח' }).locator('input').isChecked().catch(() => false)
await page.locator('.fin-modal input[type=email]').fill('cpa@accountants.test')
await page.locator('.fin-modal__foot .fin-btn--primary').click()
await page.waitForSelector('.fin-modal', { state: 'detached', timeout: 30000 }).catch(() => {}); await page.waitForTimeout(1200)
const doneNote = await page.locator('.fin-sentcard').first().innerText().catch(() => '')
const expectSent = listed > 1 ? listed - 1 : listed
const nowSent = sql(`select count(*) from fin_documents where id in ('${readyIds.join("','")}') and status='sent' and exported_at is not null`)
const delivery = sql("select status||'|'||documents_count||'|'||coalesce(provider_id,'')||'|'||array_to_string(recipients, ',') from fin_deliveries order by created_at desc limit 1")
const historyRow = await page.locator('.fin-deliveries li').first().innerText().catch(() => '')
const sentCenterShot = await shot('77-send-center-sent')
record('SENDC', 'מרכז השליחה לרו״ח', 'מופיעים כל המסמכים המוכנים (גם בתג בתפריט); ביטול מסמך אחד מעדכן את הסיכום; אחרי שליחה רק המסמכים שנשלחו מסומנים "נשלח לרו״ח"; השליחה נרשמת עם מזהה משרת הדואר',
  `אישור נוסף: ${approveRes.status}; במסך: ${listed}, במסד: ${readyIds.length}, תג: ${badge}; סיכום: ${barNow.slice(0, 60)}; סימון ברירת מחדל: ${markOn}; הודעה: "${doneNote}"; סומנו: ${nowSent}/${expectSent}; משלוח: ${delivery}; היסטוריה: ${historyRow.replace(/\s+/g, ' ').slice(0, 70)}`,
  listed === readyIds.length && listed >= 2 && Number(badge) === readyNowCount && markOn && Number(nowSent) === expectSent && /^sent\|\d+\|.+\|cpa@accountants\.test$/.test(delivery) && /נמסר לשרת הדואר/.test(historyRow),
  [sendCenterShot, sentCenterShot])

// =================== DATE RANGE + SEND TO THE ACCOUNTANT ===================
// the range is the fixtures' own days (tambour = 6 days before they were made … electra = 3 days before), not fixed dates:
// fixed dates emptied the range on any day the fixtures were made later, and the send button stayed disabled
// in the first days of a month the fixtures share the 1st (fixture-day.mjs): the range then starts three days before it,
// so there are still two days inside it to preview
const RANGE = meta.D.tambour < meta.D.electra ? [meta.D.tambour, meta.D.electra] : [new Date(Date.parse(`${meta.D.electra}T12:00:00Z`) - 3 * 86400_000).toISOString().slice(0, 10), meta.D.electra]
const dayHe = (iso) => `${Number(iso.slice(8, 10))} ב${['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'][Number(iso.slice(5, 7)) - 1]}`
const auditBefore = Number(sql("select count(*) from fin_audit where action='sent_to_accountant'"))
await nav('כל המסמכים'); await page.waitForTimeout(600)
const totalRows = await page.locator('.fin-table tbody tr').count()
await page.locator('.fin-datechip__main').click(); await page.waitForSelector('.fin-cal'); await page.waitForTimeout(250)
const months = (await page.locator('.fin-cal__mname').allInnerTexts()).join(' | ')
await page.locator(`.fin-cal__day[data-date="${RANGE[0]}"]`).click()
const midTitle = await page.locator('.fin-cal__head strong').innerText()
await page.locator(`.fin-cal__day[data-date="${RANGE[1]}"]`).hover(); await page.waitForTimeout(150)
const preview = await page.locator('.fin-cal__day.is-in').count()
await page.locator(`.fin-cal__day[data-date="${RANGE[1]}"]`).click()
const calShot = await shot('69-date-range')
await page.getByRole('button', { name: 'החל', exact: true }).click(); await page.waitForTimeout(400)
const chip = await page.locator('.fin-datechip__main').innerText()
const inRange = await page.locator('.fin-table tbody tr').count()
const barCount = await page.locator('.fin-rangebar__text strong').innerText()
const expectRange = sql(`select count(*) from fin_documents where coalesce(issue_date, (email_date)::date, created_at::date) between '${RANGE[0]}' and '${RANGE[1]}' and status not in ('archived','rejected')`)
const rangeShot = await shot('70-range-summary')
await page.getByRole('button', { name: 'שליחה לרו״ח' }).first().click(); await page.waitForTimeout(300)
const prefilled = await page.locator('.fin-modal input[type=email]').inputValue()
await page.locator('.fin-modal input[type=email]').fill('cpa@accountants.test')
await page.locator('.fin-modal textarea').fill('שלום דנה, מצורפות החשבוניות של תחילת נובמבר.')
const sendShot = await shot('71-send-to-accountant')
await page.locator('.fin-modal__foot .fin-btn--primary').click()
await page.waitForSelector('.fin-modal', { state: 'detached', timeout: 30000 }).catch(() => {})
await page.waitForTimeout(500)
const sentNote = await page.locator('.fin-note').first().innerText().catch(() => '')
const lgS = await fetch(`${FAKES}/__log`).then((r) => r.json())
const mailS = [...lgS.emails].reverse().find((e) => /מסמכים לרו״ח/.test(e.subject || ''))
const withFiles = Number(sql(`select count(*) from fin_documents where coalesce(issue_date, (email_date)::date, created_at::date) between '${RANGE[0]}' and '${RANGE[1]}' and status not in ('archived','rejected','duplicate') and file_path is not null`))
const auditSend = String(Number(sql("select count(*) from fin_audit where action='sent_to_accountant'")) - auditBefore)
// clearing the chip restores the full list
await page.locator('.fin-datechip__x').click(); await page.waitForTimeout(300)
const cleared = await page.locator('.fin-table tbody tr').count()
// a person without approval rights cannot send
const empSend = await api(empToken, { action: 'send-to-accountant', ids: [sql("select id from fin_documents limit 1")], to: 'x@y.test' })
// the bound PDF (owner, 2026-12-21): every marked document in one file, a contents page and each document from a page of its own
const bundleIds = sql(`select string_agg(id::text, ',') from (select id from fin_documents where status not in ('archived','rejected','duplicate') and file_path is not null order by created_at limit 4) x`).split(',')
const bundled = await api(adminToken, { action: 'bundle-pdf', ids: bundleIds })
const bundleBytes = bundled.status === 200 ? Buffer.from(bundled.data.pdf, 'base64') : Buffer.alloc(0)
const { PDFDocument: PD } = createRequire(import.meta.url)('pdf-lib')
const bundlePages = bundleBytes.length ? (await PD.load(bundleBytes)).getPageCount() : 0
const bundleDl = await (async () => {
  await go('/documents'); await page.waitForTimeout(900)
  const boxes = page.locator('.fin-table tbody tr input[type=checkbox]')
  for (let i = 0; i < 3; i++) await boxes.nth(i).check()
  await page.locator('.fin-bulk').getByRole('button', { name: 'פעולות נוספות' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), page.getByRole('menuitem', { name: /קובץ PDF אחד/ }).click()])
  const name = dl ? dl.suggestedFilename() : ''
  await page.keyboard.press('Escape')
  return name
})()
const loose = await api(adminToken, { action: 'send-to-accountant', ids: bundleIds, to: 'cpa@accountants.test', bundle: false, period: 'בלי איגוד' })
const lgL = await fetch(`${FAKES}/__log`).then((r) => r.json())
const mailLoose = [...lgL.emails].reverse().find((e) => /בלי איגוד/.test(e.subject || ''))
record('BUNDLE', 'כל המסמכים המסומנים בקובץ PDF אחד', 'השליחה לרו״ח מצרפת קובץ PDF אחד (תוכן עניינים, וכל מסמך בעמוד משלו) עם Excel ו-CSV; אותו קובץ יורד מהסרגל של המסומנים; בלי איגוד, כל מקור מצורף בנפרד',
  `שליחה: ${mailS ? mailS.attachments.map((a) => a.filename.replace(/^.*\./, '')).join(',') : '-'}; הורדה מהשרת: ${bundled.status}, ${bundled.data?.included} מסמכים, ${bundlePages} עמודים; מהסרגל: "${bundleDl}"; בלי איגוד: ${mailLoose ? mailLoose.attachments.length : '-'} קבצים`,
  !!mailS && mailS.attachments.filter((a) => /\.pdf$/.test(a.filename) && /מסמכים-לרוח/.test(a.filename)).length === 1 && bundled.status === 200 && bundled.data.included >= 1 && bundlePages >= bundleIds.length + 1 && /\.pdf$/.test(bundleDl) && !!mailLoose && mailLoose.attachments.length === bundleIds.length + 2)
record('SEND', 'סינון לפי טווח תאריכים ושליחה לרו״ח', 'לוח שנה של שני חודשים: לחיצה ראשונה מתחילה, השנייה מסיימת, הטווח מוצג מראש בריחוף; "החל" מסנן את הרשימה; "שליחה לרו״ח" שולחת מייל אחד עם קובץ PDF מאוגד, Excel ו-CSV; ניקוי מחזיר הכול; עובד לא יכול לשלוח',
  `חודשים: ${months}; אחרי לחיצה ראשונה: "${midTitle}"; תצוגה מקדימה: ${preview} ימים; צ׳יפ: "${chip}"; שורות: ${inRange}/${totalRows} (צפוי ${expectRange}), בסרגל: "${barCount}"; נמען מוצע: "${prefilled}"; מייל: ${mailS ? `"${mailS.subject}" אל ${mailS.to}, ${mailS.attachments.length} קבצים (${mailS.attachments.filter((a) => /\.csv$/.test(a.filename)).length} CSV, ${mailS.attachments.filter((a) => /\.xlsx$/.test(a.filename)).length} Excel)` : 'לא נשלח'}; הודעה: "${sentNote}"; יומן: ${auditSend}; אחרי ניקוי: ${cleared}; עובד: ${empSend.status}`,
  months.split(' | ').length === 2 && /\?/.test(midTitle) && preview === 2 && new RegExp(`${dayHe(RANGE[0])}.*${dayHe(RANGE[1])}`).test(chip) && inRange === Number(expectRange) && inRange > 0 && inRange < totalRows && !!mailS && mailS.to.includes('cpa@accountants.test') && mailS.attachments.length >= 3 && mailS.attachments.length <= withFiles + 3 && mailS.attachments.some((a) => /מסמכים-לרוח.*\.pdf$/.test(a.filename)) && mailS.attachments[0].filename.endsWith('.xlsx') && mailS.attachments[1].filename.endsWith('.csv') && auditSend === '1' && cleared === totalRows && empSend.status === 403 && /נשלח/.test(sentNote),
  [calShot, rangeShot, sendShot])

// ORDER: "כל המסמכים" opens on what arrived last, like the control center (a paper dated last month that came in today
// used to sink between older documents, and looked missing)
{
  const newest = sql("select coalesce(supplier_name,file_name) from fin_documents where status not in ('archived','rejected') order by coalesce(email_date,created_at) desc, id desc limit 1")
  await go('/documents'); await page.waitForTimeout(1200)
  const firstRow = (await page.locator('tbody tr, .fin-dlist li, .fin-doccard').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
  const sortLabel = (await page.locator('.fin-docsort').innerText().catch(() => '')).replace(/\s+/g, ' ')
  record('ORDER', 'כל המסמכים מתחיל במה שהגיע אחרון', 'השורה הראשונה היא המסמך שהגיע אחרון (כמו במרכז הבקרה), והמיון כתוב: "התקבלו לאחרונה"', `האחרון שהגיע: ${newest}; שורה ראשונה: ${firstRow.slice(0, 80)}; מיון: ${sortLabel}`, !!newest && firstRow.includes(newest.slice(0, 12)) && /התקבלו לאחרונה/.test(sortLabel), [await shot('docs-order')])
}

// CONSIST: every number that leads to another screen matches what that screen shows (src/pages/finance/queues.js). The sidebar
// badges, the control center's lines and its latest documents, each clicked and compared with the list behind it.
{
  const rowsHere = async () => Number(await page.locator('[data-rows]').first().getAttribute('data-rows').catch(() => null) ?? 0)
  const out = []
  let ok = true
  // sidebar badges
  await go('/today'); await page.waitForTimeout(1200)
  for (const [label, path, read] of [['חשבוניות חדשות', '/new', rowsHere], ['ממתינים לבדיקה', '/pending', rowsHere], ['השלמת פרטים', '/complete', async () => Number(await page.locator('[data-queue]').first().getAttribute('data-queue').catch(() => '0'))]]) {
    const link = page.locator('.fin__nav a, .fin__nav button', { hasText: label }).first()
    const badge = Number((await link.locator('.fin__badge').innerText().catch(() => '0')).replace(/\D/g, '') || 0)
    await go(path); await page.waitForTimeout(900)
    const there = await read()
    out.push(`${label}: ${badge} → ${there}`); if (badge !== there) ok = false
    await go('/today'); await page.waitForTimeout(600)
  }
  // the control center's lines
  for (const sel of ['.fin-alertrow--warn', '.fin-alertrow:not(.fin-alertrow--warn)']) {
    const row = page.locator(sel).first()
    if (!(await row.count())) continue
    const said = Number(((await row.innerText()).match(/\d+/) || ['1'])[0])
    await row.click(); await page.waitForTimeout(1200)
    const there = await rowsHere()
    out.push(`${sel.includes('warn') ? 'סכומים לבדיקה' : 'דורשים טיפול'}: ${said} → ${there}`); if (said !== there) ok = false
    await go('/today'); await page.waitForTimeout(800)
  }
  // the latest documents: the same documents, in the same order, at the top of "all documents"
  const recent = (await page.locator('.fin-recent__main strong').allInnerTexts()).map((x) => x.trim()).filter(Boolean)
  await go('/documents'); await page.waitForTimeout(1200)
  const top = (await page.locator('tbody tr, .fin-dlist li, .fin-doccard').allInnerTexts()).slice(0, recent.length).map((x) => x.replace(/\s+/g, ' '))
  const sameOrder = recent.length > 0 && recent.every((n, i) => (top[i] || '').includes(n.slice(0, 12)))
  out.push(`אחרונים: ${sameOrder ? 'אותו סדר' : `שונה (${recent.slice(0, 3).join(', ')} / ${top.slice(0, 3).map((x) => x.slice(0, 20)).join(', ')})`}`); if (!sameOrder) ok = false
  record('CONSIST', 'כל מספר שמוביל למסך אחר תואם את מה שהמסך מציג', 'מונה בתפריט, שורה במרכז הבקרה והמסמכים האחרונים: אותו מספר ואותם מסמכים במסך שנפתח', out.join('; '), ok && out.length >= 5)
}

// CALENDAR: every date rule at every hour around every month change, the year change and both DST days (fake clock), and
// the "late invoice" rule. A date bug fails here, not in the managers' mail on the 1st of a month.
{
  const run = (f) => { try { return { ok: true, out: execSync(`node ${f}`, { cwd: new URL('../..', import.meta.url).pathname, encoding: 'utf8' }).trim().split('\n').pop() } } catch (e) { return { ok: false, out: String(e.stdout || e.message).trim().split('\n').slice(-3).join(' | ') } } }
  const cal = run('scripts/finance-calendar-tests.mjs'); const rec = run('scripts/finance-recurring-tests.mjs')
  record('CALENDAR', 'כללי התאריכים נכונים בכל שעה בכל מעבר חודש', 'היום והחודש לפי שעון ישראל, תקופות דיווח רציפות, ספק "מאחר" רק אחרי היום הרגיל שלו, מסמכי הבדיקה בתוך החודש: בכל שעה סביב כל מעבר חודש, מעבר שנה ושעון קיץ/חורף', `${cal.out}; ${rec.out}`, cal.ok && rec.ok)
}

// =================== ORGANIZATION ===================
await api(adminToken, { action: 'invite', email: 'pending@kurkoos.test', role: 'employee', full_name: 'מוזמן חדש' })
await nav('הארגון ומשתמשים'); await page.reload(); await page.waitForSelector('.fin-member'); await page.waitForTimeout(1200)
const orgCards = await page.locator('.fin-member').count()
const pendingCard = await page.locator('.fin-member', { hasText: 'pending@kurkoos.test' }).innerText().catch(() => '')
const pendingStat = (await page.locator('.fin-org-stat').nth(1).innerText()).replace(/\s+/g, ' ')
const orgShot = await shot('63-organization')
await page.getByPlaceholder('חיפוש שם או מייל').fill('דנה'); await page.waitForTimeout(200)
const orgSearch = await page.locator('.fin-member').count()
await page.getByPlaceholder('חיפוש שם או מייל').fill('')
await page.getByLabel('סינון לפי תפקיד').selectOption('employee'); await page.waitForTimeout(200)
const orgEmployees = await page.locator('.fin-member').count()
await page.getByLabel('סינון לפי תפקיד').selectOption('')
await page.getByRole('tab', { name: 'חברות' }).click(); await page.waitForTimeout(300)
const orgCompanies = await page.locator('.fin-cocard:not(.fin-cocard--add)').count()
const orgCompaniesShot = await shot('64-organization-companies')
await page.getByRole('tab', { name: 'שימוש' }).click(); await page.waitForTimeout(1200)
const usageText = (await page.locator('.fin-org-panel').first().innerText()).replace(/\s+/g, ' ')
const orgUsageShot = await shot('65-organization-usage')
const memberCount = Number(sql('select count(*) from fin_members'))
record('ORG', 'הארגון: חברים, חברות ושימוש', 'כל חבר מופיע בכרטיס עם תפקיד ומצב; הזמנה שלא התקבלה מסומנת "ממתין להצטרפות" ונספרת; חיפוש וסינון לפי תפקיד עובדים; לשונית החברות מראה את כל החברות; לשונית השימוש מראה את האחסון',
  `כרטיסים: ${orgCards}/${memberCount}; מוזמן: ${/ממתין להצטרפות/.test(pendingCard) ? 'ממתין להצטרפות' : pendingCard.slice(0, 40)}; ${pendingStat}; חיפוש "דנה": ${orgSearch}; עובדים: ${orgEmployees}; חברות: ${orgCompanies}; שימוש: ${usageText.slice(0, 60)}`,
  orgCards === memberCount && /ממתין להצטרפות/.test(pendingCard) && /^1 /.test(pendingStat) && orgSearch === 1 && orgEmployees === Number(sql("select count(*) from fin_members where role='employee'")) && orgCompanies === Number(sql('select count(*) from fin_businesses')) && /%/.test(usageText), [orgShot, orgCompaniesShot, orgUsageShot])

// accountant portal in the browser
const accCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'he-IL' })
const acc = await accCtx.newPage()
await acc.goto(APP); await acc.fill('input[type=email]', 'cpa@accountants.test'); await acc.fill('input[type=password]', 'Acc0untant!x'); await acc.click('button[type=submit]')
await acc.waitForSelector('.fin__nav'); await acc.waitForTimeout(1000)
const accNav = await acc.locator('.fin__nav-item').allInnerTexts()
const accShot = await shot('25-accountant-portal', acc)
await acc.goto(`${APP}/documents`); await acc.waitForTimeout(1200)
const accRows = await acc.locator('tbody tr').count()
const accDocsShot = await shot('26-accountant-documents', acc)
await acc.goto('http://127.0.0.1:5180/admin')
// the site admin is a heavy page: on a cold dev server it takes more than 2 s to draw anything, so wait for its text (up to 20 s)
await acc.waitForFunction(() => document.body.innerText.trim().length > 20 && !/טוען…/.test(document.body.innerText), null, { timeout: 20_000 }).catch(() => {})
const accAdminText = await acc.locator('body').innerText()
const siteApi = async (t) => (await fetch('http://127.0.0.1:5180/api/claude', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ input: 'x' }) })).status
const accClaude = await siteApi(accToken); const adminClaude = await siteApi(adminToken)
record('SEC2', 'משתמש כספים לא נכנס לניהול האתר', 'רו״ח שנכנס ל-/admin מקבל הפניה למערכת הכספים; קריאה ל-API של האתר נחסמת (403), למנהל היא לא נחסמת', `/admin: ${/מורשה למערכת הנהלת החשבונות בלבד/.test(accAdminText) ? 'הפניה' : accAdminText.slice(0, 60)}; /api/claude רו״ח=${accClaude}, מנהל=${adminClaude}`, /מורשה למערכת הנהלת החשבונות בלבד/.test(accAdminText) && accClaude === 403 && adminClaude !== 403, [await shot('26b-accountant-site-admin', acc)])
record('PORTAL', 'פורטל רואה החשבון', 'תפריט מצומצם (מרכז בקרה, מרכז המע״מ, ציות ומס, דוח לרואה החשבון, שאלות על הנתונים, מסמכים מאושרים, דוחות, היסטוריית ייצוא, הגדרות) ורק מסמכים מאושרים', `${accNav.join(' · ')} · ${accRows} מסמכים`, accNav.length === 9 && accNav.some((n) => /דוח לרואה החשבון/.test(n)) && accNav.some((n) => /ציות ומס/.test(n)) && accNav.some((n) => /מרכז המע״מ/.test(n)) && accNav.some((n) => /מסמכים מאושרים/.test(n)) && accRows === Number(sql("select count(*) from fin_documents where status in ('approved','sent')")), [accShot, accDocsShot])
await accCtx.close()

// ---------- T12: mobile ----------
const mob = await browser.newContext({ ...devices['iPhone 13'], locale: 'he-IL' })
const m = await mob.newPage()
m.on('pageerror', (e) => consoleErrors.push(`mobile pageerror: ${e.message}`))
await m.goto(APP); await m.fill('input[type=email]', 'admin@kurkoos.test'); await m.fill('input[type=password]', 'Passw0rd!x'); await m.click('button[type=submit]')
await m.waitForSelector('.fin__main'); await m.waitForTimeout(1200)
const overflow = async () => m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const mShots = []; const ov = {}
mShots.push(await shot('m1-dashboard', m)); ov.dashboard = await overflow()
await m.goto(`${APP}/documents`); await m.waitForTimeout(900)
await m.locator('.fin-datechip__main').tap(); await m.waitForSelector('.fin-cal'); await m.waitForTimeout(300)
const mCal = { sheet: await m.locator('.fin-cal.is-sheet').count(), months: await m.locator('.fin-cal__month').count(), dayH: Math.round(await m.locator('.fin-cal__day').first().evaluate((el) => el.getBoundingClientRect().height)) }
const mCalShot = await shot('m-calendar', m)
await m.locator('.fin-cal__preset', { hasText: 'החודש' }).first().tap(); await m.getByRole('button', { name: 'החל', exact: true }).tap(); await m.waitForTimeout(400)
mCal.applied = await m.locator('.fin-rangebar').count()
await m.locator('.fin-datechip__x').tap(); await m.waitForTimeout(300)
await m.goto(APP); await m.waitForTimeout(800)
await m.getByRole('button', { name: 'פתיחת התפריט' }).click(); await m.waitForTimeout(400); mShots.push(await shot('m2-menu', m))
const drawer = { email: await m.locator('.fin__drawer-head small').innerText().catch(() => ''), org: await m.locator('.fin__org').innerText().catch(() => ''), groups: (await m.locator('.fin__nav-label').allInnerTexts()).join('|') }
await m.locator('.fin__drawer-head button[aria-label="סגירת התפריט"]').click(); await m.waitForTimeout(400)
drawer.closed = !(await m.locator('.fin__side.is-open').count())
await m.getByRole('button', { name: 'פתיחת התפריט' }).click(); await m.waitForTimeout(400)
await m.locator('.fin__nav-item', { hasText: 'כל המסמכים' }).click(); await m.waitForTimeout(1000); mShots.push(await shot('m3-documents', m)); ov.documents = await overflow()
await m.locator('tbody tr .fin-cell-btn, .fin-doccard__open, .fin-dlist__open').first().click(); await m.waitForTimeout(1500); mShots.push(await shot('m4-review', m)); ov.review = await overflow()
await m.evaluate(() => document.querySelector('.fin-panel__body')?.scrollTo(0, 99999)); await m.waitForTimeout(300); mShots.push(await shot('m5-review-actions', m))
await m.keyboard.press('Escape')
await m.goto(`${APP}/mailboxes`); await m.waitForTimeout(1200); mShots.push(await shot('m6-mailboxes', m)); ov.mailboxes = await overflow()
await m.goto(`${APP}/integrations`); await m.waitForTimeout(1200); mShots.push(await shot('m7-export', m)); ov.export = await overflow()
await m.goto(`${APP}/reports`); await m.waitForTimeout(1200); mShots.push(await shot('m8-reports', m)); ov.reports = await overflow()
for (const [k, path] of [['suppliers', '/suppliers'], ['categories', '/categories'], ['projects', '/projects'], ['companies', '/companies'], ['email', '/mailboxes'], ['scanners', '/scanners'], ['cloud', '/cloud'], ['delivery', '/delivery'], ['org', '/users'], ['project_page', `/projects/${sql("select id from fin_projects where code='BG-17'")}`], ['supplier_page', `/suppliers/${sql("select id from fin_suppliers where name='סולל בונה תשתיות'")}`], ['control', '']]) {
  await m.goto(`${APP}${path}`); await m.waitForTimeout(1100); ov[k] = await overflow(); if (['suppliers', 'project_page', 'control', 'email', 'scanners', 'cloud', 'delivery', 'org'].includes(k)) mShots.push(await shot(`m-${k}`, m))
}
await m.goto(`${APP}/suppliers`); await m.waitForTimeout(900)
await m.locator('.fin-search input').fill('סולל'); await m.waitForTimeout(300)
const mSearch = await m.locator('tbody tr').count()
await m.getByRole('button', { name: 'הוסף ספק' }).first().click(); await m.waitForTimeout(400)
await m.getByLabel(/^שם משפטי/).first().fill('ספק מהטלפון'); mShots.push(await shot('m-supplier-form', m))
await m.locator('.fin-modal__foot .fin-btn--primary').first().click(); await m.waitForTimeout(1000)
const mForm = sql("select count(*) from fin_suppliers where name='ספק מהטלפון'")
record('G', 'מובייל: המסכים החדשים', 'אין גלילה אופקית, חיפוש עובד, טופס ספק נשמר מהטלפון', `גלילה: ${JSON.stringify(ov)}; חיפוש "סולל": ${mSearch}; טופס: ${mForm}`, Object.values(ov).every((v) => v <= 0) && mSearch === 1 && mForm === '1', mShots.slice(-9))
const smallTargets = await m.evaluate(() => [...document.querySelectorAll('.fin button, .fin a, .fin input, .fin select')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 24 && e.type !== 'checkbox').map((e) => e.className || e.tagName).slice(0, 5))
const dir = await m.evaluate(() => document.querySelector('.fin')?.getAttribute('dir'))
record('MCAL', 'לוח השנה בטלפון', 'נפתח כגיליון תחתון עם חודש אחד, ימים בגובה 44px לפחות, טווח מהיר מוחל', JSON.stringify(mCal), mCal.sheet === 1 && mCal.months === 1 && mCal.dayH >= 44 && mCal.applied === 1, [mCalShot])
record('DRAWER', 'תפריט מובייל: משתמש, ארגון וקבוצות', 'בראש התפריט: המשתמש עם כפתור סגירה וכרטיס הארגון; הקבוצות כוללות "קליטה"; הסגירה עובדת',
  `מייל: ${drawer.email}; ארגון: ${drawer.org.replace(/\s+/g, ' ')}; קבוצות: ${drawer.groups}; נסגר: ${drawer.closed}`,
  drawer.email === 'admin@kurkoos.test' && /קבוצת קורקוס/.test(drawer.org) && /קליטה/.test(drawer.groups) && drawer.closed, mShots.slice(1, 2))
record('T12', 'גרסת מובייל', 'אין גלילה אופקית בשום מסך, התפריט נפתח ונסגר, מסמך נפתח ומאושר מהטלפון, כיוון RTL', `גלילה אופקית (px): ${JSON.stringify(ov)} · dir=${dir} · כפתורים קטנים מ-24px: ${smallTargets.length}`, Object.values(ov).every((v) => v <= 0) && dir === 'rtl', mShots)
await mob.close()

// desktop: no page is wider than the screen
const deskOv = {}
for (const path of ['', '/documents', '/new', '/pending', '/companies', '/projects', '/suppliers', '/categories', '/reports', '/data', '/automations', '/agents', '/mailboxes', '/scanners', '/cloud', '/delivery', '/integrations', '/exports', '/users', '/settings', `/suppliers/${sql("select id from fin_suppliers order by created_at limit 1")}`, `/projects/${sql("select id from fin_projects order by created_at limit 1")}`, `/companies/${sql("select id from fin_businesses order by sort limit 1")}`, `/categories/${sql("select id from fin_categories where name='חומרי בניין'")}`]) {
  await go(path); deskOv[path || '/'] = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
}
await go('/documents'); await page.locator('tbody tr').first().locator('.fin-cell-btn').click(); await page.waitForTimeout(800)
deskOv.review = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
await page.keyboard.press('Escape')
record('DESK', 'מחשב: אין גלילה אופקית בכל המסכים ובעמודי הישויות', '0 בכל מסך', JSON.stringify(deskOv), Object.values(deskOv).every((v) => v <= 0))

// =================== v10: Excel/CSV of chosen documents, skipped files, activity log, monthly report, viewer ===================
await go('/documents')
await page.locator('.fin-table thead input[type=checkbox]').check(); await page.waitForTimeout(300)
const bulkShot = await shot('80-bulk-bar')
const pickedN = await page.locator('.fin-table tbody input[type=checkbox]:checked').count()
const [xDl] = await Promise.all([page.waitForEvent('download'), page.locator('.fin-bulk').getByRole('button', { name: 'Excel' }).click()])
const xPath = `${OUT}/export.xlsx`; await xDl.saveAs(xPath)
const xBuf = fs.readFileSync(xPath)
const xText = xBuf.toString('utf8')
const [cDl] = await Promise.all([page.waitForEvent('download'), page.locator('.fin-bulk').getByRole('button', { name: 'CSV' }).first().click()])
const cPath = `${OUT}/export.csv`; await cDl.saveAs(cPath)
const csvText = fs.readFileSync(cPath, 'utf8')
const csvLines = csvText.replace(/^﻿/, '').split('\r\n').filter(Boolean)
let xCheck = ''
try { xCheck = execSync(`python3 -c "import openpyxl,sys;wb=openpyxl.load_workbook(sys.argv[1]);ws=wb['מסמכים'];print(wb.sheetnames[0]=='מסמכים' and wb.sheetnames[-2:]==['לפי קטגוריה','לפי ספק'] and all(n not in ('סטטוס','מקור') for n in [c.value for c in ws[3]]), ws.sheet_view.rightToLeft, ws['A3'].value, type(ws['A4'].value).__name__, isinstance(ws['K4'].value,(int,float)), sum(1 for r in ws.iter_rows(min_row=4, values_only=True) if r[0] is not None and r[0]!='סה״כ בש״ח'))" ${xPath}`, { encoding: 'utf8' }).trim() } catch (e) { xCheck = `openpyxl: ${String(e.message).slice(0, 120)}` }
const logX = sql("select count(*) from fin_audit where action in ('exported_excel','exported_csv')")
record('XLSX', 'ייצוא מסמכים מסומנים ל-Excel ו-CSV', 'קובץ xlsx אמיתי (מימין לשמאל, כותרת, תאריכים ומספרים אמיתיים, טאב לכל חברה, סיכום לפי חברה, חודש, קטגוריה וספק, ומה מחכה לטיפול) וקובץ CSV ב-UTF-8 עם BOM; שורה לכל מסמך; כל הורדה נרשמת ביומן',
  `${pickedN} מסומנים; xlsx: ${xDl.suggestedFilename()} (${xBuf.length} בתים), ${xCheck}; csv: ${cDl.suggestedFilename()}, ${csvLines.length} שורות, BOM ${csvText.charCodeAt(0) === 0xFEFF}, כותרת "${csvLines[0].slice(0, 40)}"; ביומן: ${logX}`,
  xBuf.slice(0, 2).toString() === 'PK' && /rightToLeft="1"/.test(xText) && /\.xlsx$/.test(xDl.suggestedFilename()) && xCheck === `True True תאריך המסמך datetime True ${pickedN}` && /^קורקוס_.+\.xlsx$/.test(xDl.suggestedFilename()) && /\.csv$/.test(cDl.suggestedFilename()) && csvText.charCodeAt(0) === 0xFEFF && csvLines[0].startsWith('תאריך המסמך,ספק') && csvLines.length === pickedN + 2 && /^\d\d\/\d\d\/20\d\d,/.test(csvLines[1]) && Number(logX) >= 2,
  [bulkShot])
// EXPORTS: every Excel file as a file. The documents export (and the accountant's mail), the reports and the tax package
// in one look; every amount the system's own, a tab per company, totals in shekels equal to their rows, what needs a hand.
{
  let out = ''; let good = true
  try { out = execSync('node scripts/finance-export-tests.mjs', { cwd: new URL('../..', import.meta.url).pathname, encoding: 'utf8' }).trim().split('\n').pop() } catch (e) { good = false; out = String(e.stdout || e.message).trim().split('\n').slice(-4).join(' | ') }
  // and the file just downloaded: its total row is the sum of its shekel rows, to the agora
  let sums = ''
  try { sums = execSync(`python3 -c "import openpyxl,sys;ws=openpyxl.load_workbook(sys.argv[1])['מסמכים'];rows=[r for r in ws.iter_rows(min_row=4,values_only=True) if r[0] is not None and r[0]!='סה״כ בש״ח'];print(round(sum((r[10] or 0) for r in rows if r[11]=='ILS'),2))" ${xPath}`, { encoding: 'utf8' }).trim() } catch (e) { sums = String(e.message).slice(0, 80) }
  const stored = (xText.match(/SUMPRODUCT\(SUBTOTAL\(109,OFFSET\(K[^<]*<\/f><v>([^<]+)<\/v>/) || [])[1]
  record('EXPORTS', 'קובצי ה-Excel: מסודרים, טאב לכל חברה, כל מספר כמו במערכת', 'ייצוא המסמכים, המייל לרו״ח, הדוחות וחבילת המס באותו עיצוב; טאב לכל חברה; סכום כל טאב = סכום השורות שלו בשקלים; זיכוי שלילי; מטבע זר לא נוסף; רשימת "לטיפול" מהוותיק לחדש',
    `${out}; בקובץ שהורד: שורות ${sums}, שורת הסיכום ${stored}`, good && /0 failed/.test(out) && stored !== undefined && Math.abs(Number(sums) - Number(stored)) < 0.005)
}
await page.locator('.fin-bulk').getByRole('button', { name: 'ביטול' }).click()

// a quote in the newsletter email: read once, skipped (no financial record), listed; never read again
const skipRow = sql("select document_class||'|'||round(confidence*100)||'|'||file_name from fin_skipped where file_name='quote-hs22.pdf'")
const quoteDoc = sql("select count(*) from fin_documents where file_name='quote-hs22.pdf'")
await go('/activity'); await page.waitForTimeout(800)
await page.getByRole('tab', { name: /קבצים שדולגו/ }).click(); await page.waitForTimeout(400)
const skipShot = await shot('81-skipped-files')
// the nightly conductor: free rules before any paid reading, a short check for the unclear, a doubt waits for a person
const gateT = await import('../../server/finance/triage.js').then(({ gate }) => [
  gate({ name: 'חשבונית 778.pdf' }).verdict, gate({ name: 'הצעת מחיר HS-22.pdf' }).verdict, gate({ name: 'brochure.pdf' }).verdict,
  gate({ name: 'הצעת מחיר וחשבונית.pdf' }).verdict, gate({ name: 'scan001.pdf', from: 'Tambour <billing@tambour.test>' }, { supplierAddrs: new Set(['billing@tambour.test']) }).verdict,
  gate({ name: 'doc.pdf', from: 'news@garden.test' }, { noiseSenders: new Set(['news@garden.test']) }).verdict, gate({ name: 'scan001.pdf', subject: 'מסמך מצורף' }).verdict,
  gate({ name: 'לקבלה_מס_12.pdf' }).verdict, gate({ name: 'הצעה.pdf' }).verdict, gate({ name: 'Statement.pdf', subject: 'החשבון שלך לחודש אוקטובר' }).verdict,
].join(','))
const ruleSkips = sql("select count(*) from fin_skipped where reason like 'דולג בלי קריאה%'")
const conductorLog = sql("select coalesce(string_agg(details->>'conductor', ' ' order by started_at), '') from fin_agent_runs where agent='collector' and details ? 'conductor'")
record('MASTER', 'המנצח הלילי: כללים לפני קריאה בתשלום', 'שם של חשבונית או ספק מוכר נקרא; הצעת מחיר, ברושור או שולח שתמיד דולג מדולג בלי קריאה; "הצעת מחיר וחשבונית" נקרא; שם לא ברור עובר לבדיקה מקדימה; כל דילוג נרשם עם סיבה',
  `החלטות: ${gateT}; דולגו בכלל: ${ruleSkips}; ריצה: ${conductorLog}`,
  gateT === 'invoice,noise,noise,invoice,invoice,noise,unsure,invoice,noise,invoice' && Number(ruleSkips) >= 2 && /skipped_by_rule/.test(conductorLog))
const skipUi = await page.locator('.fin-table tbody tr', { hasText: 'quote-hs22.pdf' }).innerText().catch(() => '')
const relevance = await import('../../server/finance/extract.js').then((m) => [m.relevanceOf({ is_financial_document: true, document_class: 'tax_invoice', relevance_confidence: 0.95 }).verdict, m.relevanceOf({ is_financial_document: false, document_class: 'quote', relevance_confidence: 0.93 }).verdict, m.relevanceOf({ is_financial_document: false, document_class: 'purchase_order', relevance_confidence: 0.6 }).verdict, m.relevanceOf({ is_financial_document: false }).verdict, m.relevanceOf({ is_financial_document: true, document_class: 'contract', relevance_confidence: 0.9 }).verdict].join(','))
record('CLASSIFY', 'הבחנה בין חשבוניות וקבלות למסמכים אחרים', 'הצעת מחיר במייל נקראת, מזוהה בוודאות ולא נשמרת כרשומה כספית; היא מופיעה ב"קבצים שדולגו"; תשובה לא בטוחה נשמרת לבדיקה ולא מדולגת',
  `דולג: ${skipRow}; רשומות: ${quoteDoc}; במסך: "${skipUi.replace(/\s+/g, ' ')}"; החלטות (חשבונית, הצעה בטוחה, הזמנה לא בטוחה, ישן לא כספי, חוזה שסומן כספי): ${relevance}`,
  /^quote\|(93|100)\|quote-hs22\.pdf$/.test(skipRow) && quoteDoc === '0' && /הצעת מחיר/.test(skipUi) && relevance === 'keep,skip,unsure,skip,unsure', [skipShot])

// activity log: exports, Drive saves and connection tests are there, with who and when
await page.getByRole('tab', { name: /פעולות/ }).click(); await page.waitForTimeout(300)
const logRows = await page.locator('.fin-table--log tbody tr').allInnerTexts()
const logShot = await shot('82-activity-log')
await page.locator('select[aria-label="סוג פעולה"]').selectOption('out'); await page.waitForTimeout(300)
const outRows = await page.locator('.fin-table--log tbody tr').allInnerTexts()
record('ACTIVITY', 'יומן פעילות', 'כל הפעולות במקום אחד: קליטה, ייצוא Excel/CSV, שמירה בענן, בדיקת חיבור; סינון לפי סוג',
  `${logRows.length} שורות; ייצוא/ענן: ${outRows.length}; לדוגמה: ${outRows.slice(0, 3).map((r) => r.replace(/\s+/g, ' ')).join(' | ')}`,
  logRows.length > 10 && outRows.length >= 3 && outRows.some((r) => /Excel/.test(r)) && outRows.some((r) => /נשמר בענן/.test(r)) && logRows.some((r) => /בדיקת חיבור עברה/.test(r)) && outRows.every((r) => !/מסמך נקלט/.test(r)), [logShot])

// monthly report: pick the month, see the summary, download the preview, send with the Excel attached
await go('/send'); await page.waitForSelector('.fin-rep__when'); await page.waitForTimeout(500)
const thisMonthKey = new Date().toISOString().slice(0, 7)
// the old address opens the merged screen; "החודש" in one tap, the documents still waiting let in, only what was not sent
await page.locator('.fin-rep__period', { hasText: /^החודש/ }).filter({ hasNotText: 'שעבר' }).click(); await page.waitForTimeout(300)
await page.locator('.fin-rep__ready').getByText('לכלול אותם בכל זאת').click().catch(() => {})
await page.locator('.fin-rep__chip', { hasText: 'טרם הועבר לרו״ח' }).click(); await page.waitForTimeout(500)
// the fixtures are dated a few days back: in the first days of a month they all belong to the month before, so the
// test moves on to the reporting period, then the previous one, until the documents are there (it used to fail every 1st)
for (const label of ['תקופת הדיווח', 'התקופה הקודמת']) {
  if (await page.locator('.fin-rep__list > li:not(.fin-rep__month)').count()) break
  await page.locator('.fin-rep__period', { hasText: label }).first().click(); await page.waitForTimeout(500)
  await page.locator('.fin-rep__ready').getByText('לכלול אותם בכל זאת').click().catch(() => {}); await page.waitForTimeout(300)
}
const mRows = await page.locator('.fin-rep__list > li:not(.fin-rep__month)').count()
const mPrev = await page.locator('.fin-rep__summary').innerText().catch(() => '')
const expectMonth = String(mRows)
const monthShot = await shot('83-monthly-report')
await page.locator('.fin-rep__bar').getByRole('button', { name: /שליחה במייל/ }).click(); await page.waitForTimeout(300)
await page.locator('.fin-modal input[type=email]').fill('cpa@accountants.test')
await page.locator('.fin-modal__foot .fin-btn--primary').click()
await page.waitForSelector('.fin-modal', { state: 'detached', timeout: 30000 }).catch(() => {})
const lgM = await fetch(`${FAKES}/__log`).then((r) => r.json())
const mailM = [...lgM.emails].reverse().find((e) => /מסמכים לרו״ח/.test(e.subject || ''))
record('MONTHLY', 'דוח חודשי לרו״ח', 'בוחרים חודש, רואים מספר מסמכים, לפני מע״מ, מע״מ וסה״כ, ושולחים מייל עם Excel, CSV והקבצים',
  `תצוגה: ${mPrev.replace(/\s+/g, ' ')} (צפוי ${expectMonth} מסמכים); מייל: ${mailM ? `"${mailM.subject}", ${mailM.attachments.map((a) => a.filename.split('.').pop()).join(',')}` : 'לא נשלח'}`,
  Number(expectMonth) > 0 && new RegExp(`מסמכים\\s*${expectMonth}\\b`).test(mPrev.replace(/\n/g, ' ')) && /מע״מ/.test(mPrev) && !!mailM && /נובמבר|דצמבר|ינואר|פברואר|מרץ|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר/.test(mailM.subject) && mailM.attachments[0].filename.endsWith('.xlsx'), [monthShot])

// the viewer: rotate, page counter, save to Drive from the document
await go('/documents'); await page.locator('tbody tr').first().locator('.fin-cell-btn').click(); await page.waitForTimeout(1500)
const frame0 = await page.locator('.fin-viewer__frame').first().boundingBox().catch(() => null)
await page.getByRole('button', { name: 'סיבוב' }).click(); await page.waitForTimeout(500)
const frame1 = await page.locator('.fin-viewer__frame').first().boundingBox().catch(() => null)
const turned = await page.locator('.fin-viewer__frame img').first().evaluate((e) => e.style.transform).catch(() => '')
await page.getByRole('button', { name: 'שמירה בדרייב' }).click(); await page.waitForTimeout(1500)
const vToast = await page.locator('.fin-viewer__toast').innerText().catch(() => '')
const vLink = await page.locator('.fin-viewer__toast a').getAttribute('href').catch(() => '')
const viewerShot10 = await shot('84-viewer-rotate-drive')
await page.getByRole('button', { name: 'שיתוף' }).first().click(); await page.waitForTimeout(400)
const shareTabs = await page.locator('.fin-share__seg [role=tab]').allInnerTexts()
await page.getByRole('tab', { name: /מייל/ }).click(); await page.waitForTimeout(200)
await page.locator('.fin-modal input[type=email]').fill('partner@example.test')
await page.locator('.fin-modal__foot .fin-btn--primary').click(); await page.waitForTimeout(1500)
const shareMsg10 = await page.locator('.fin-modal [role=status]').innerText().catch(() => '')
const lgV = await fetch(`${FAKES}/__log`).then((r) => r.json())
const shareMail = [...lgV.emails].reverse().find((e) => (e.to || []).includes('partner@example.test'))
const shareShot10 = await shot('85-share-email')
await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
record('VIEWER2', 'תצוגת המסמך: סיבוב, שמירה בדרייב, שיתוף במייל', 'סיבוב ב-90° מחליף את מידות המסגרת; "שמירה בדרייב" מראה הודעה עם קישור רק אחרי שהשרת אישר; שיתוף במייל שולח את הקובץ עם Excel',
  `מסגרת: ${frame0 ? `${Math.round(frame0.width)}x${Math.round(frame0.height)}` : '-'} → ${frame1 ? `${Math.round(frame1.width)}x${Math.round(frame1.height)}` : '-'} (${turned}); דרייב: "${vToast.replace(/\s+/g, ' ')}" ${vLink}; לשוניות: ${shareTabs.join('/')}; מייל: "${shareMsg10}" ${shareMail ? `${shareMail.attachments.length} קבצים` : 'לא נשלח'}`,
  !!frame0 && !!frame1 && Math.abs(frame0.width - frame1.width) < 2 && Math.abs(frame0.height - frame1.height) > 20 && /rotate\(90deg\)/.test(turned) && /(נשמר ב-Google Drive|כבר שמור)/.test(vToast) && /^https:\/\/drive\.test\/file\//.test(vLink || '') && shareTabs.length === 2 && /נשלח במייל/.test(shareMsg10) && !!shareMail && shareMail.attachments.some((a) => a.filename.endsWith('.xlsx')),
  [viewerShot10, shareShot10])

const empSave = await api(empToken, { action: 'cloud-save', ids: [sql("select id from fin_documents where file_path is not null limit 1")] })
const empTest = await api(empToken, { action: 'cloud-test', target_id: sql("select id from fin_cloud_targets where provider='gdrive'") })
const empLog = await rest('rpc/fin_log', empToken, { method: 'POST', body: JSON.stringify({ p_action: 'deleted', p_details: {} }) })
const empDrive = await Promise.all(['drive-overview', 'drive-run', 'drive-rename', 'drive-settings'].map((a) => api(empToken, { action: a, target_id: sql("select id from fin_cloud_targets where provider='gdrive'") }).then((r) => r.status)))
const empDriveRows = await rest('fin_drive_files?select=document_id', empToken)
record('SEC-V10', 'הרשאות בפעולות החדשות', 'עובד לא שומר לענן, לא מריץ בדיקת חיבור ולא נוגע בארכיון ה-Drive (לא רואה ולא מריץ); היומן מקבל רק פעולות ייצוא מותרות', `שמירה: ${empSave.status}; בדיקה: ${empTest.status}; ארכיון: ${empDrive.join(',')}, שורות: ${JSON.stringify(empDriveRows.data).slice(0, 20)}; פעולה אסורה ביומן: ${empLog.status}`,
  empSave.status === 403 && empTest.status === 403 && empDrive.every((x) => x === 403) && Array.isArray(empDriveRows.data) && empDriveRows.data.length === 0 && empLog.status >= 400)

// COVER: a mailbox that no scan covers gets a year of history by itself (the night run and a new connection do this), once
{
  sql("insert into fin_mailboxes (provider, email, status, connected_by) values ('gmail', 'cover@kurkoos.test', 'active', (select user_id from fin_members where email = 'admin@kurkoos.test')) on conflict do nothing")
  sql("insert into fin_mailbox_secrets (mailbox_id, refresh_token) select id, 'rt-cover@kurkoos.test' from fin_mailboxes where email = 'cover@kurkoos.test' on conflict do nothing")
  const cid = sql("select id from fin_mailboxes where email='cover@kurkoos.test'")
  const c1 = await api(adminToken, { action: 'scan-coverage' })
  const mine1 = c1.data.results?.find((r) => r.mailbox === 'cover@kurkoos.test') || {}
  const job = sql(`select status||'|'||(current_date - date_from)||'|'||(select count(*) from fin_scan_segments s where s.job_id=j.id) from fin_scan_jobs j where mailbox_id='${cid}'`)
  const c2 = await api(adminToken, { action: 'scan-coverage' })
  const mine2 = c2.data.results?.find((r) => r.mailbox === 'cover@kurkoos.test') || {}
  const jobs = sql(`select count(*) from fin_scan_jobs where mailbox_id='${cid}'`)
  const empCover = await api(empToken, { action: 'scan-coverage' })
  sql(`delete from fin_mailboxes where id='${cid}'`)
  record('COVER', 'תיבה חדשה: שנה אחורה לבד',
    'לתיבה שאף סריקה לא מכסה נפתחת סריקה של שנה (לפי שבועות), פעם אחת בלבד; עובד לא מפעיל',
    `ראשונה: ${JSON.stringify(mine1).slice(0, 90)}; סריקה: ${job}; שנייה: ${mine2.reason || JSON.stringify(mine2).slice(0, 60)}; סריקות: ${jobs}; עובד: ${empCover.status}`,
    mine1.started === true && /^(queued|running)\|36[5-7]\|5[2-4]$/.test(job) && mine2.started === false && mine2.reason === 'active' && jobs === '1' && empCover.status === 403)
}

// V14: fixed expenses, completing missing details, the bar's tip, a month's documents from the report, a supplier's history
{
  const rpc = (fn, token, body) => rest(`rpc/${fn}`, token, { method: 'POST', body: JSON.stringify(body) })
  // one invoice is marked as fixed: every document of that supplier (in that company) is classified, and so is the next one
  const fx = sql("select d.id||'|'||d.supplier_name||'|'||d.business_id from fin_documents d where d.status='review' and d.supplier_name is not null and d.business_id is not null and d.total_amount is not null order by d.created_at limit 1").split('|')
  const empMark = await rpc('fin_recurring_mark', empToken, { p_document: fx[0], p_on: true })
  const marked = await rpc('fin_recurring_mark', adminToken, { p_document: fx[0], p_on: true })
  const recId = marked.data?.id
  const classified = sql(`select count(*) filter (where recurring_id='${recId}')||'/'||count(*) from fin_documents where business_id='${fx[2]}' and lower(supplier_name)=lower('${fx[1].replace(/'/g, "''")}')`)
  sql(`insert into fin_documents (supplier_name, business_id, status, doc_type, doc_number, issue_date, total_amount, source) select supplier_name, business_id, 'review', doc_type, 'FX-NEXT-MONTH', current_date, total_amount, 'upload' from fin_documents where id='${fx[0]}'`)
  const nextOne = sql("select (recurring_id is not null)::text from fin_documents where doc_number='FX-NEXT-MONTH'")
  // one document is taken out of the fixed expense by a person, and stays out
  const offDoc = sql("select id from fin_documents where doc_number='FX-NEXT-MONTH'")
  await rpc('fin_recurring_mark', adminToken, { p_document: offDoc, p_on: false })
  sql(`update fin_documents set supplier_name=supplier_name where id='${offDoc}'`)
  const stayedOff = sql(`select (recurring_id is null)::text from fin_documents where id='${offDoc}'`)
  await go('/fixed'); await page.waitForSelector('.fin-fixed, .fin-empty', { timeout: 15000 }); await page.waitForTimeout(600)
  const fixedRow = await page.locator('.fin-fixed tbody tr', { hasText: fx[1] }).count()
  const fixedShot = await shot('123-fixed-expenses')
  await page.reload(); await page.waitForTimeout(800)
  // the document panel shows it and can mark it
  await go(`/documents/${fx[0]}`); await page.waitForTimeout(1200)
  const panelBtn = await page.locator('.fin-fixedbtn').getAttribute('aria-pressed').catch(() => null)
  // completing missing details: a document without a company and a number is completed next to its file
  const cp = sql("select d.id from fin_documents d where d.status='review' and d.project_id is null and d.supplier_name is not null and d.issue_date is not null and d.total_amount is not null and d.doc_type <> 'other' and d.id <> '" + fx[0] + "' order by d.created_at desc limit 1")
  const cpBiz = sql(`select coalesce(business_id::text,'') from fin_documents where id='${cp}'`)
  sql(`update fin_documents set business_id=null, doc_number=null where id='${cp}'`)
  await go('/complete'); await page.waitForSelector('.fin-comp', { timeout: 15000 })
  const badge = await page.locator('.fin__nav a', { hasText: 'השלמת פרטים' }).locator('.fin__badge').innerText().catch(() => '0')
  // bring this document to the screen (the queue is newest first; move until it is the one shown)
  for (let i = 0; i < 40; i++) { if (sql(`select count(*) from fin_documents where id='${cp}' and business_id is not null and doc_number is not null`) === '1') break
    const steps = await page.locator('.fin-comp__stephead').allInnerTexts()
    const mine = await page.evaluate(() => document.querySelector('.fin-comp__side header strong')?.textContent || '')
    const isMine = sql(`select supplier_name from fin_documents where id='${cp}'`) === mine && steps.some((x) => /חברה/.test(x)) && steps.some((x) => /מספר/.test(x))
    if (!isMine) { await page.getByRole('button', { name: /דילוג למסמך הבא|המסמך הבא/ }).click(); await page.waitForTimeout(350); continue }
    await page.locator('.fin-comp__stephead', { hasText: 'חסר שיוך לחברה' }).click(); await page.locator('.fin-comp__choices .fin-btn').first().click(); await page.waitForTimeout(900)
    await page.locator('.fin-comp__stephead', { hasText: 'חסר מספר מסמך' }).click(); await page.fill('.fin-comp__form input', 'CMP-7781'); await page.locator('.fin-comp__form button[type=submit]').click(); await page.waitForTimeout(900)
  }
  const completed = sql(`select (business_id is not null)::text||'|'||coalesce(doc_number,'') from fin_documents where id='${cp}'`)
  const compShot = await shot('124-complete-details')
  if (cpBiz) sql(`update fin_documents set business_id='${cpBiz}' where id='${cp}' and status='review'`)
  // the monthly chart: the bar under the pointer says how much and how many documents; the number opens the month's list
  await go(''); await page.waitForSelector('.fin-x-trend__col', { timeout: 15000 }); await page.waitForTimeout(600)
  const bar = page.locator('.fin-x-trend__col').last()
  await bar.hover(); await page.waitForTimeout(300)
  const tip = await page.locator('.fin-x-tip').first().innerText().catch(() => '')
  const tipShot = await shot('125-bar-tip')
  await page.locator('.fin-x-monthsum__docs').click(); await page.waitForTimeout(1200)
  const monthList = `${page.url().includes('/documents?ids=1')}|${await page.locator('.fin-onlybar').innerText().catch(() => '')}`
  // reports: documents per month with the number on the bar; a month opens its documents oldest first
  await go('/reports'); await page.getByRole('tab', { name: 'לפי חודש' }).click().catch(() => {}); await page.waitForSelector('.fin-rchart', { timeout: 15000 })
  await page.locator('.fin-rchart__head').getByRole('button', { name: 'מספר מסמכים' }).click(); await page.waitForTimeout(300)
  await page.locator('.fin-rchart__col:not(.is-zero)').last().hover(); await page.waitForTimeout(250)
  const tipText = await page.locator('.fin-rtip').innerText().catch(() => '')
  const counted = /מסמכים[\s\S]*סה״כ[\s\S]*מע״מ/.test(tipText) ? (await page.locator('.fin-rchart__col:not(.is-zero) .fin-rchart__n').allInnerTexts()).join(',') : `אין כרטיס ריחוף (${tipText.slice(0, 40)})`
  const repShot = await shot('126-report-month-counts')
  await page.locator('.fin-rchart__col:not(.is-zero)').last().click(); await page.waitForTimeout(1500)
  const chrono = await page.evaluate(() => { const th = [...document.querySelectorAll('th[aria-sort]')].find((x) => x.getAttribute('aria-sort') !== 'none'); return th ? `${th.innerText.replace(/[▲▼]/g, '').trim()}:${th.getAttribute('aria-sort')}` : 'list' })
  const listUrl = page.url().includes('/documents?ids=1')
  // a supplier's history from a document row
  await go('/documents'); await page.waitForTimeout(900)
  const tableBtn = page.getByRole('button', { name: 'טבלה' }); if (await tableBtn.count()) { await tableBtn.first().click(); await page.waitForTimeout(500) }
  await page.locator('.fin-suphist').first().click(); await page.waitForTimeout(1200)
  const hist = /\/suppliers\/[0-9a-f-]{36}|\/documents\?ids=1/.test(page.url())
  // stopping the fixed expense unmarks its documents (they stay in the system)
  const stopped = await rpc('fin_recurring_set', adminToken, { p_id: recId, p_active: false })
  const afterStop = sql(`select count(*) from fin_documents where recurring_id='${recId}'`)
  sql("delete from fin_documents where doc_number='FX-NEXT-MONTH'")
  record('V14', 'הוצאות קבועות, השלמת פרטים, מספרים על הגרף, מסמכי החודש מהדוח, היסטוריית ספק',
    'סימון חשבונית כהוצאה קבועה מסווג את כל מסמכי הספק, וגם את הבא שמגיע; עובד לא מסמן; מסמך שהוצא נשאר בחוץ; המסך מציג את ההוצאה; במסמך יש כפתור; "השלמת פרטים" משלים חברה ומספר מול המסמך; ריחוף על עמודה מציג סכום ומספר מסמכים; מספר המסמכים פותח את רשימת החודש; בדוחות יש מספר מסמכים לכל חודש, ולחיצה פותחת אותם לפי תאריך עולה; מהשורה מגיעים להיסטוריית הספק; הפסקה מבטלת את הסימון',
    `עובד: ${empMark.status}; סימון: ${marked.status}, סווגו ${classified}; הבא: ${nextOne}; הוצא: ${stayedOff}; במסך: ${fixedRow}; כפתור: ${panelBtn}; תג השלמה: ${badge}; הושלם: ${completed}; ריחוף: "${tip}"; רשימת חודש: ${monthList.slice(0, 60)}; ספירה בדוח: ${counted}; מיון: ${chrono}, ${listUrl}; היסטוריה: ${hist}; הפסקה: ${stopped.status}, נשארו ${afterStop}`,
    empMark.status >= 400 && marked.status === 200 && !!recId && /^(\d+)\/\1$/.test(classified) && nextOne === 'true' && stayedOff === 'true' && fixedRow === 1 && panelBtn === 'true'
      && Number(badge) >= 1 && completed === 'true|CMP-7781' && /₪|\d/.test(tip) && /מסמכ/.test(tip) && monthList.startsWith('true|') && /\d/.test(counted) && listUrl && (chrono === 'list' || /ascending/.test(chrono)) && hist && stopped.status === 200 && afterStop === '0',
    [fixedShot, compShot, tipShot, repShot])
}

// the daily work screen shows the month's spend, VAT and six months
await go('/today'); await page.waitForTimeout(600)
const spendTxt = await page.locator('.fin-spend').innerText().catch(() => '')
const bars = await page.locator('.fin-spend__chart span').count()
const homeShot10 = await shot('86-home-spend')
record('HOME2', 'מרכז הבקרה: הוצאות החודש', 'הוצאות החודש, מע״מ, מתחילת השנה ושישה חודשים בגרף, מחושב מהרשומות',
  `${spendTxt.replace(/\s+/g, ' ').slice(0, 160)}; עמודות: ${bars}`, /הוצאות/.test(spendTxt) && /מע״מ החודש/.test(spendTxt) && /מתחילת/.test(spendTxt) && bars === 6, [homeShot10])

// =================== v11: a group of companies, the executive overview, the assistant ===================
const H11 = JSON.parse(fs.readFileSync(`${FIX}/meta.json`, 'utf8'))
const coIns = async (row) => (await rest('fin_businesses', adminToken, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) })).data?.[0]
const raita = await coIns({ name: 'ראיתה חברה לבניין', vat_id: H11.IDS.raita, address: 'הרצל 10, רחובות' })
const ronir = await coIns({ name: 'רוניר', vat_id: H11.IDS.ronir })
const afik = await coIns({ name: 'אפיק הנחל' })
const renamed = await rest(`fin_businesses?id=eq.${afik?.id}`, adminToken, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name: 'אפיק הנחל בע״מ' }) })
const empCo = await rest('fin_businesses', empToken, { method: 'POST', body: JSON.stringify({ name: 'חברה של עובד' }) })
await go('/companies'); await page.waitForTimeout(800)
const coList = await page.locator('.fin-table tbody, .fin-cards, main11').first().innerText().catch(() => '')
const coShot = await shot('90-companies')
record('CO', 'ניהול חברות: הוספה ועריכה בלי קוד', 'מנהל מוסיף את ראיתה, רוניר ואפיק הנחל ומשנה שם; הן מופיעות ברשימה; עובד לא יכול להוסיף חברה',
  `נוספו: ${[raita?.name, ronir?.name, afik?.name].join(', ')}; שם חדש: ${renamed.data?.[0]?.name}; עובד: ${empCo.status}`,
  !!raita?.id && !!ronir?.id && renamed.data?.[0]?.name === 'אפיק הנחל בע״מ' && /ראיתה חברה לבניין/.test(coList) && /רוניר/.test(coList) && /אפיק הנחל בע״מ/.test(coList) && empCo.status >= 400, [coShot])

// the engine: the printed company ID or the company's own name printed on the paper is certain (owner, 2026-12-16: "the company is
// printed on the receipt, fill it in"), anything else waits
await go('/documents')
await page.getByRole('button', { name: 'הוספת מסמכים' }).click()
await page.locator('[data-testid=upload-input]').setInputFiles([`${FIX}/ronir-inv.pdf`, `${FIX}/raita-inv.pdf`, `${FIX}/cast-1.pdf`])
await page.waitForFunction(() => /הועלו/.test(document.querySelector('.fin-drop__msg')?.textContent || ''), null, { timeout: 30000 }).catch(() => {})
await waitProcessed(['ronir-inv.pdf', 'raita-inv.pdf', 'cast-1.pdf'])
const asg = (f) => sql(`select coalesce(b.name,'-')||'|'||coalesce(d.business_source,'-')||'|'||coalesce((select string_agg(i->>'code', ',') from jsonb_array_elements(d.issues) i where i->>'code' in ('company_check','no_company','company_suggested')),'-') from fin_documents d left join fin_businesses b on b.id=d.business_id where d.file_name='${f}'`)
const aRonir = asg('ronir-inv.pdf'); const aRaita = asg('raita-inv.pdf'); const aCast = asg('cast-1.pdf')
await page.reload(); await page.waitForTimeout(800)
await go('/documents?status=unassigned'); await page.waitForTimeout(800)
const unassignedRows = await page.locator('.fin-table tbody tr').allInnerTexts()
const unShot = await shot('91-waiting-for-company')
// a person assigns it: the correction is recorded as "manual" and teaches the next document from that supplier
await page.locator('.fin-table tbody tr', { hasText: 'יציקות גליל' }).locator('input[type=checkbox]').check()
await page.locator('.fin-bulk select[aria-label="שיוך לחברה"]').selectOption(ronir.id); await page.waitForTimeout(300)
await page.locator('.fin-modal__foot .fin-btn').first().click(); await page.waitForTimeout(1200)
const corrected = asg('cast-1.pdf')
const auditCorr = sql(`select count(*) from fin_audit a join fin_documents d on a.entity_id=d.id::text where d.file_name='cast-1.pdf' and a.action='updated' and a.changes ? 'business_id'`)
await go('/documents')
await page.getByRole('button', { name: 'הוספת מסמכים' }).click()
await page.locator('[data-testid=upload-input]').setInputFiles([`${FIX}/cast-2.pdf`, `${FIX}/ronir-receipt.pdf`])
await page.waitForFunction(() => /הועלו/.test(document.querySelector('.fin-drop__msg')?.textContent || ''), null, { timeout: 30000 }).catch(() => {})
await waitProcessed(['cast-2.pdf', 'ronir-receipt.pdf'])
const learned = sql(`select coalesce(business_id::text,'-')||'|'||coalesce(suggestions->'business_id'->>'value','-')||'|'||coalesce(suggestions->'business_id'->>'confidence','-') from fin_documents where file_name='cast-2.pdf'`)
record('ASSIGN', 'שיוך חשבוניות לחברות בשלוש רמות', 'ח.פ הנמען: שיוך ודאי; שם החברה מודפס על המסמך (בכל כתיב): שיוך ודאי, בלי לבחור ידנית; חברה לא מוכרת: "ממתין לשיוך"; תיקון ידני נרשם ומלמד, אבל ספק לבד לא משייך אוטומטית',
  `רוניר (ח.פ): ${aRonir}; ראיתה (שם): ${aRaita}; לא מוכרת: ${aCast}; בלשונית: ${unassignedRows.length} שורות; אחרי תיקון: ${corrected} (ביומן ${auditCorr}); מסמך הבא של הספק: ${learned}`,
  aRonir === 'רוניר|auto|-' && aRaita === 'ראיתה חברה לבניין|auto|-' && /^-\|-\|(no_company|company_suggested)$/.test(aCast) && unassignedRows.some((r) => /יציקות גליל/.test(r)) && corrected.startsWith('רוניר|manual') && Number(auditCorr) >= 1 && learned.startsWith(`-|${ronir.id}|`) && Number(learned.split('|')[2]) <= 0.84,
  [unShot])

// the overview: the receipt that pays the Ronir invoice is not a second expense
await go(''); await page.waitForTimeout(1500)
const thisMonth11 = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).slice(0, 7)
const naive = Number(sql(`select coalesce(sum(case when doc_type='credit' then -abs(total_amount) else abs(total_amount) end),0) from fin_documents where status not in ('rejected','duplicate','failed','processing','archived') and (status in ('approved','sent') or doc_type not in ('quote','proforma','payment_confirmation')) and coalesce(currency,'ILS')='ILS' and to_char(coalesce(issue_date, (email_date at time zone 'Asia/Jerusalem')::date, (created_at at time zone 'Asia/Jerusalem')::date),'YYYY-MM')='${thisMonth11}'`))
const heroTxt = await page.locator('.fin-x-big').innerText().catch(() => '')
const hero = Number(heroTxt.replace(/[^\d.\-]/g, ''))
const kpiTxt = await page.locator('.fin-x-kpis').innerText().catch(() => '')
const coRows = await page.locator('.fin-x-rows li').allInnerTexts()
const xShot = await shot('92-executive-overview')
// one company's picture: its tab filters every number on the screen; the address keeps the choice
await page.locator('.fin-x-cos button', { hasText: 'רוניר' }).click(); await page.waitForTimeout(800)
const coPage = page.url()
const ronirHero = Number((await page.locator('.fin-x-big').innerText()).replace(/[^\d.\-]/g, ''))
const ronirExpect = Number(sql(`select coalesce(sum(case when doc_type='credit' then -abs(total_amount) else abs(total_amount) end),0) from fin_documents where business_id='${ronir.id}' and status not in ('rejected','duplicate','failed','processing','archived') and (status in ('approved','sent') or doc_type not in ('quote','proforma','payment_confirmation')) and coalesce(currency,'ILS')='ILS' and to_char(coalesce(issue_date, (email_date at time zone 'Asia/Jerusalem')::date, (created_at at time zone 'Asia/Jerusalem')::date),'YYYY-MM')='${thisMonth11}'`)) - 1180
const coCard = await page.locator('.fin-x-company').innerText().catch(() => '')
const coDashShot = await shot('93-company-picture')
await page.reload(); await page.waitForTimeout(1200)
const keptAfterReload = await page.locator('.fin-x-cos button.is-on').innerText().catch(() => '')
await page.locator('.fin-x-cos button', { hasText: 'כל הקבוצה' }).click(); await page.waitForTimeout(500)
const backToGroup = Number((await page.locator('.fin-x-big').innerText()).replace(/[^\d.\-]/g, ''))
record('EXEC', 'סקירה פיננסית למנכ״ל', 'נפתחת ראשונה; סכום החודש שווה לחישוב ישיר מהמסד פחות קבלה שמשלמת חשבונית קיימת (1,180 ₪); חשבוניות, קבלות, מע״מ, ממתינים; בחירת חברה מסננת את כל המספרים לחברה אחת, נשמרת בכתובת, ו"כל הקבוצה" מחזירה',
  `על המסך: ${heroTxt}; ישיר מהמסד: ${naive.toFixed(2)} − 1,180 = ${(naive - 1180).toFixed(2)}; מדדים: ${kpiTxt.replace(/\s+/g, ' ').slice(0, 160)}; חברות: ${coRows.map((r) => r.split('\n')[0]).join(', ')}; רוניר: ${ronirHero} (צפוי ${ronirExpect}), כרטיס: "${coCard.replace(/\s+/g, ' ').slice(0, 80)}", אחרי רענון: ${keptAfterReload.split('\n')[0]}, חזרה לקבוצה: ${backToGroup}`,
  Math.abs(hero - (naive - 1180)) < 0.01 && /קבלות/.test(kpiTxt) && /מהן אישור לחשבונית/.test(kpiTxt) && coRows.some((r) => /רוניר/.test(r)) && coRows.some((r) => /ממתין לשיוך/.test(r)) && coPage.includes(`company=${ronir.id}`) && Math.abs(ronirHero - ronirExpect) < 0.01 && /רוניר/.test(coCard) && /מהוצאות הקבוצה/.test(coCard) && /רוניר/.test(keptAfterReload) && Math.abs(backToGroup - hero) < 0.01,
  [xShot, coDashShot])

// UND: the document understood. The Ronir invoice tells what it is, sums its rows against the total, says the receipt R-77
// pays it and why (the receipt prints MT-301), and suggests steps that only navigate; the electra bill breaks the contract
// down. Same on a phone, with nothing wider than the screen. The rules themselves: scripts/finance-understand-tests.mjs.
{
  const run = (f) => { try { return { ok: true, out: execSync(`node ${f}`, { cwd: new URL('../..', import.meta.url).pathname, encoding: 'utf8' }).trim().split('\n').pop() } } catch (e) { return { ok: false, out: String(e.stdout || e.message).trim().split('\n').slice(-3).join(' | ') } } }
  const rules = run('scripts/finance-understand-tests.mjs')
  const invId = sql("select id from fin_documents where file_name='ronir-inv.pdf'"); const rcId = sql("select id from fin_documents where file_name='ronir-receipt.pdf'")
  const stored = sql(`select coalesce(extraction->'understanding'->>'kind','-')||'|'||jsonb_array_length(coalesce(extraction->'understanding'->'line_items','[]'::jsonb)) from fin_documents where id='${invId}'`)
  await go(`/documents/${invId}`); await page.waitForTimeout(1200)
  const strip = await page.locator('.fin-und-strip').innerText().catch(() => '')
  await page.locator('.fin-und-strip').click(); await page.waitForTimeout(500)
  const und = await page.locator('.fin-und').innerText().catch(() => '')
  const undShot = await shot('92b-understanding')
  const relOk = /שולם, לפי/.test(und) && /R-77/.test(und) && /מפנה למספר MT-301/.test(und)
  await page.locator('.fin-und__rel', { hasText: 'R-77' }).click(); await page.waitForTimeout(1000)
  const toReceipt = page.url().endsWith(`/documents/${rcId}`)
  await page.locator('.fin-panel').getByRole('tab', { name: 'הבנת המסמך' }).click().catch(() => {}); await page.waitForTimeout(400)
  const rcUnd = await page.locator('.fin-und').innerText().catch(() => '')
  const elId = sql("select id from fin_documents where file_name='electra-778.pdf'")
  await go(`/documents/${elId}`); await page.waitForTimeout(1200)
  await page.locator('.fin-panel').getByRole('tab', { name: 'הבנת המסמך' }).click(); await page.waitForTimeout(400)
  const el = await page.locator('.fin-und').innerText().catch(() => '')
  const elShot = await shot('92c-understanding-claim')
  await page.setViewportSize({ width: 390, height: 844 })
  await go(`/documents/${invId}`); await page.waitForTimeout(1200)
  await page.locator('.fin-panel').getByRole('tab', { name: 'הבנת המסמך' }).click(); await page.waitForTimeout(400)
  const wide = await page.evaluate(() => [...document.querySelectorAll('.fin-und, .fin-und *')].filter((n) => !n.closest('.fin-und__table')).some((n) => n.getBoundingClientRect().right > window.innerWidth + 1 || n.getBoundingClientRect().left < -1))
  const phoneShot = await shot('92d-understanding-phone')
  await page.setViewportSize({ width: 1440, height: 900 })
  // nothing was changed by opening it: the steps only navigate
  const untouched = sql(`select status from fin_documents where id='${invId}'`)
  record('UND', 'הבנת המסמך: מה המסמך, השורות, הקשרים והצעדים', 'חשבונית רוניר: סוג המסמך ותפקידו, סיכום, שורות שמסתכמות לסכום, "שולם לפי קבלה R-77" עם הסיבה (הקבלה מפנה ל-MT-301), צעדים שרק מנווטים; הקבלה מאשרת תשלום של החשבונית; חשבון אלקטרה מפרק את החוזה; בטלפון אין דבר רחב מהמסך; כללי ההבנה עוברים',
    `נשמר: ${stored}; פס: ${strip.replace(/\s+/g, ' ').slice(0, 80)}; קשר: ${relOk}; לקבלה: ${toReceipt}; הקבלה: ${/מאשר תשלום של/.test(rcUnd)}; חוזה: ${/יתרת חוזה/.test(el) && /100,000/.test(el)}; טלפון רחב: ${wide}; סטטוס: ${untouched}; ${rules.out}`,
    rules.ok && stored === 'tax_invoice|1' && /חשבונית מס/.test(strip) && /קורות פלדה/.test(und) && /מסתכם/.test(und) && /רכישת קורות פלדה/.test(und) && relOk && toReceipt && /מאשר תשלום של/.test(rcUnd) && /חשבון לפי חוזה/.test(el) && /יתרת חוזה/.test(el) && /100,000/.test(el) && !wide && untouched !== 'approved',
    [undShot, elShot, phoneShot])
}

// the assistant: answers computed from the database, the same number as the overview
await go('/assistant'); await page.waitForTimeout(600)
await page.getByRole('button', { name: 'שליחה: כמה הוצאנו החודש בכל החברות?', exact: true }).click()
await page.waitForSelector('.fin-chat__value', { timeout: 20000 })
const a1 = await page.locator('.fin-chat__bubble.is-ai').first().innerText()
const a1Value = await page.locator('.fin-chat__value').first().innerText()
await page.locator('.fin-chat__composer textarea').fill('כמה מסמכים עדיין לא שויכו?'); await page.locator('.fin-chat__composer button[type=submit]').click()
await page.waitForFunction(() => document.querySelectorAll('.fin-chat__bubble.is-ai .fin-chat__answer').length >= 2, null, { timeout: 20000 }).catch(() => {})
const a2 = await page.locator('.fin-chat__bubble.is-ai').last().innerText()
const unassignedNow = sql("select count(*) from fin_documents where business_id is null and status not in ('rejected','archived','duplicate','failed','processing')")
const askShot = await shot('94-assistant')
await page.locator('.fin-chat__bubble.is-ai').last().getByRole('button', { name: /^פתיחת/ }).click(); await page.waitForTimeout(800)
const openedRows = await page.locator('.fin-table tbody tr').count()
const openedBar = await page.locator('.fin-onlybar').innerText().catch(() => '')
const askAudit = sql("select count(*) from fin_audit where entity='assistant' and action='asked'")
const empAsk = await api(empToken, { action: 'ask', question: 'כמה הוצאנו החודש בכל החברות?' })
const a1Num = Number(a1Value.replace(/[^\d.\-]/g, ''))
record('ASK', 'עוזר פיננסי שעונה מהנתונים', 'השאלה הופכת לשאילתה, המספר מחושב בשרת ושווה למספר בסקירה; כל תשובה עם תקופה והיקף; "פתיחת המסמכים" מציגה בדיוק את המסמכים שבחישוב; עובד לא יכול לשאול',
  `תשובה 1: ${a1.replace(/\s+/g, ' ').slice(0, 140)} (מספר ${a1Num}, בסקירה ${hero}); תשובה 2: ${a2.replace(/\s+/g, ' ').slice(0, 80)} (במסד ${unassignedNow}); נפתחו ${openedRows} מסמכים ("${openedBar.replace(/\s+/g, ' ').slice(0, 60)}"); ביומן ${askAudit}; עובד: ${empAsk.status}`,
  Math.abs(a1Num - hero) < 0.01 && /החודש|נובמבר|דצמבר|ינואר/.test(a1) && (unassignedNow === '1' ? /מסמך אחד בלי חברה/ : new RegExp(`${unassignedNow} מסמכים בלי חברה`)).test(a2) && openedRows === Number(unassignedNow) && Number(askAudit) >= 2 && empAsk.status === 403,
  [askShot])

// permissions between companies: an accountant limited to Ronir sees only Ronir, in the database and in the answers
sql(`update fin_members set business_ids = array['${ronir.id}']::uuid[] where email='cpa@accountants.test'`)
sql(`update fin_documents set status='approved' where file_name in ('ronir-inv.pdf','raita-inv.pdf')`)
const accDocs11 = await rest('fin_documents?select=business_id', accToken)
const accAsk = await api(accToken, { action: 'ask', question: 'איזו חברה הוציאה הכי הרבה מתחילת השנה?' })
sql("update fin_members set business_ids = null where email='cpa@accountants.test'")
const accCos = [...new Set((accDocs11.data || []).map((d) => d.business_id))]
record('SEC-CO', 'הפרדה בין חברות', 'משתמש שמורשה לחברה אחת רואה רק את המסמכים שלה, וגם העוזר עונה רק עליה',
  `מסמכים: ${(accDocs11.data || []).length} מחברות ${accCos.length}; עוזר: ${(accAsk.data.rows || []).map((r) => r.label).join(', ')}`,
  (accDocs11.data || []).length >= 1 && accCos.length === 1 && accCos[0] === ronir.id && (accAsk.data.rows || []).every((r) => r.label === 'רוניר'))

// phones: the overview and the tab bar
const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'he-IL', hasTouch: true, isMobile: true })
const pp = await ph.newPage()
await pp.goto(APP); await pp.fill('input[type=email]', 'admin@kurkoos.test'); await pp.fill('input[type=password]', 'Passw0rd!x'); await pp.click('button[type=submit]')
await pp.waitForSelector('.fin-x-big', { timeout: 20000 }).catch(() => {}); await pp.waitForTimeout(800)
const phOv = await pp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const tabs = await pp.locator('.fin-tabbar > *').count()
const tabVisible = await pp.locator('.fin-tabbar').isVisible()
const phShot = await shot('95-phone-overview', pp)
await pp.locator('.fin-tabbar').getByRole('link', { name: 'מסמכים' }).click(); await pp.waitForTimeout(1000)
const phDocs = pp.url().endsWith('/documents')
const lastRowCovered = await pp.evaluate(() => { const bar = document.querySelector('.fin-tabbar')?.getBoundingClientRect(); window.scrollTo(0, document.body.scrollHeight); const main11 = document.querySelector('.fin__content'); const pad = parseFloat(getComputedStyle(main11).paddingBottom); return { pad, bar: bar?.height } })
await pp.locator('.fin-tabbar__add').click(); await pp.waitForTimeout(500)
const capOpen = await pp.locator('.fin-modal').isVisible().catch(() => false)
const phShot2 = await shot('96-phone-capture', pp)
await ph.close()
record('MOBILE11', 'טלפון: סקירה וסרגל ניווט תחתון', 'אין גלילה אופקית; סרגל תחתון עם סקירה, מסמכים, צילום, דוחות, עוד; התוכן לא מוסתר מאחוריו; כפתור המצלמה פותח צילום קבלה',
  `גלילה: ${phOv}px; פריטים: ${tabs}; מסמכים: ${phDocs}; ריווח תחתון ${lastRowCovered.pad}px מול סרגל ${Math.round(lastRowCovered.bar)}px; צילום: ${capOpen}`,
  phOv <= 0 && tabVisible && tabs === 5 && phDocs && lastRowCovered.pad >= lastRowCovered.bar && capOpen, [phShot, phShot2])

// =================== analytics never sees the finance system ===================
{
  const ga = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'he-IL' })
  const gp = await ga.newPage()
  const hits = []
  await gp.route(/google-analytics\.com|googletagmanager\.com|facebook\.net|connect\.facebook|doubleclick/, (route) => { hits.push({ url: route.request().url(), at: gp.url() }); route.fulfill({ status: 204, body: '' }) })
  await gp.goto('http://127.0.0.1:5180/'); await gp.waitForTimeout(1500)
  const onPublic = hits.length
  // into the finance system without a page load, as a person clicking a link would
  await gp.evaluate(() => { history.pushState({}, '', '/admin/finance'); dispatchEvent(new PopStateEvent('popstate')) }); await gp.waitForTimeout(1200)
  await gp.fill('input[type=email]', 'admin@kurkoos.test').catch(() => {}); await gp.fill('input[type=password]', 'Passw0rd!x').catch(() => {}); await gp.click('button[type=submit]').catch(() => {})
  await gp.waitForTimeout(2500)
  const flag = await gp.evaluate(() => Object.keys(window).filter((k) => k.startsWith('ga-disable-')).map((k) => window[k]))
  const robots = await gp.evaluate(() => document.querySelector('meta[name="robots"]')?.content || '')
  const inFinance = hits.filter((h) => /\/admin/.test(h.at) && /collect|\/g\/|tr\?/.test(h.url))
  const vj = JSON.parse(fs.readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'))
  const adminHeaders = Object.fromEntries((vj.headers.find((h) => h.source === '/admin(.*)')?.headers || []).map((h) => [h.key, h.value]))
  const robotsTxt = fs.readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8')
  await ga.close()
  record('GA-SEP', 'הפרדת אנליטיקה: מערכת הכספים לא נמדדת', 'מעבר מעמוד ציבורי למערכת הכספים בלי טעינת עמוד: הדגל ga-disable דולק, אף בקשת מדידה לא יוצאת ממערכת הכספים, meta robots=noindex, השרת שולח X-Robots-Tag ו-Referrer-Policy: no-referrer, ו-robots.txt חוסם /admin',
    `בקשות מדידה בעמוד הציבורי: ${onPublic}; ממערכת הכספים: ${inFinance.length}; דגל: ${JSON.stringify(flag)}; meta: "${robots}"; כותרות: ${JSON.stringify(adminHeaders)}`,
    inFinance.length === 0 && flag.length > 0 && flag.every((x) => x === true) && /noindex/.test(robots) && /noindex/.test(adminHeaders['X-Robots-Tag'] || '') && adminHeaders['Referrer-Policy'] === 'no-referrer' && /Disallow: \/admin/.test(robotsTxt))
}

// =================== the guardian: nothing is missed ===================
// A document that failed for lack of Claude credit is read again as soon as the service answers, without using up its
// attempts; a waiting document missing its company or category gets them from the supplier's unanimous history; a mailbox
// that stopped is reported to the managers once, not again within the day, and once more when it is solved.
{
  const tick = async () => (await fetch('http://127.0.0.1:5180/api/finance?action=scan-tick', { headers: { Authorization: 'Bearer test-cron' } }).then((r) => r.json()).catch((e) => ({ error: String(e) }))).guardian
  const unthrottle = () => sql("update fin_settings set value = (case when jsonb_typeof(value) = 'string' then (value #>> '{}')::jsonb else value end) - 'at' where key='guardian_state'")
  sql("delete from fin_settings where key='guardian_state'")
  const emailsBefore = (await fetch(`${FAKES}/__log`).then((r) => r.json())).emails.length
  // 1. no credit: two attempts already used, parked for tomorrow night
  const victim = sql("select id from fin_documents where status='review' and file_path is not null and file_mime='application/pdf' and supplier_id is not null order by created_at limit 1")
  sql(`update fin_documents set status='failed', failures=2, attempts=2, next_retry_at=now()+interval '14 hours', issues='[{"level":"error","code":"ocr_failed","message":"הקריאה נכשלה (ניסיון 2): אין יתרה בחשבון Claude (Anthropic). מנהל המערכת מוסיף קרדיט ב-console.anthropic.com"}]'::jsonb where id='${victim}'`)
  // 2. a waiting document whose supplier's approved documents all share one company and one category, with both cleared
  const fillable = sql("select d.id||'|'||d.supplier_id from fin_documents d where d.status='review' and d.supplier_id is not null and d.id <> '" + victim + "' and exists (select 1 from fin_documents a where a.supplier_id=d.supplier_id and a.status in ('approved','sent') and a.business_id is not null and a.category is not null) and (select count(distinct a.business_id)||'-'||count(distinct a.category) from fin_documents a where a.supplier_id=d.supplier_id and a.status in ('approved','sent'))='1-1' and not exists (select 1 from fin_documents a where a.supplier_id=d.supplier_id and a.status in ('approved','sent') and (a.business_id is null or a.category is null)) limit 1")
  const [fillId, fillSup] = fillable.split('|')
  const want = fillId ? sql(`select business_id||'|'||category from fin_documents where supplier_id='${fillSup}' and status in ('approved','sent') limit 1`) : ''
  if (fillId) sql(`update fin_documents set business_id=null, category=null, category_id=null where id='${fillId}'`)
  // 3. a mailbox in error
  const box = sql("select id from fin_mailboxes where status <> 'revoked' order by created_at limit 1")
  const boxWas = sql(`select status||'|'||coalesce(last_error,'') from fin_mailboxes where id='${box}'`)
  sql(`update fin_mailboxes set status='error', last_error='invalid_grant' where id='${box}'`)
  const g1 = await tick()
  const v1 = sql(`select status||'|'||failures||'|'||coalesce(business_id::text,'')||'|'||coalesce(category,'') from fin_documents where id='${victim}'`)
  const f1 = fillId ? sql(`select coalesce(business_id::text,'')||'|'||coalesce(category,'') from fin_documents where id='${fillId}'`) : ''
  const mails1 = (await fetch(`${FAKES}/__log`).then((r) => r.json())).emails.slice(emailsBefore)
  const run1 = sql("select agent||'|'||trigger||'|'||status from fin_agent_runs where trigger='guardian' order by started_at desc limit 1")
  // the same problem twenty minutes later: no second message
  unthrottle(); await tick()
  const mails2 = (await fetch(`${FAKES}/__log`).then((r) => r.json())).emails.slice(emailsBefore)
  // solved: one message that says so
  sql(`update fin_mailboxes set status='${boxWas.split('|')[0]}', last_error=${boxWas.split('|')[1] ? `'${boxWas.split('|')[1].replace(/'/g, "''")}'` : 'null'}, last_success_at=now() where id='${box}'`)
  unthrottle(); await tick()
  const mails3 = (await fetch(`${FAKES}/__log`).then((r) => r.json())).emails.slice(emailsBefore)
  const guardMails = mails1.filter((m) => /דורש טיפול/.test(m.subject || ''))
  record('GUARD', 'סוכן הבקרה: לא מפספסים כלום', 'מסמך שנכשל כי לא הייתה יתרה, עם שני ניסיונות ותאריך ללילה הבא, נקרא מחדש בהרצה הבאה ולא נשאר "נכשל"; מסמך לאישור בלי חברה וקטגוריה מקבל אותן מההיסטוריה של הספק; תיבה בשגיאה נשלחת למנהלים במייל פעם אחת, לא שוב באותו יום, והודעה כשהיא נפתרת; הרצה נרשמת ביומן הסוכנים',
    `נכשל: ${v1}; השלמה: ${f1} (מצופה ${want}); מיילים: ${mails1.length}/${mails2.length}/${mails3.length} ${guardMails.map((m) => m.subject).join(',')}; ריצה: ${run1}; תוצאה: ${JSON.stringify(g1 || {}).slice(0, 220)}`,
    !/^failed/.test(v1) && Number(v1.split('|')[1]) < 2 && (!fillId || f1 === want) && guardMails.length === 1 && mails2.length === mails1.length && mails3.length === mails2.length + 1 && /^validation\|guardian\|/.test(run1))
}

// =================== the sign-in screen: the film and the live demonstration on its story side ===================
{
  const fc = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'he-IL' }); await fc.addInitScript(() => { window.__finExplainer = true }); const fp = await fc.newPage()
  const errs = []; fp.on('pageerror', (e) => errs.push(e.message))
  await fp.goto(APP); await fp.waitForSelector('.fin-auth__film', { timeout: 15000 }); await fp.waitForTimeout(2600)
  const d = await fp.evaluate(() => { const r = (q) => document.querySelector(q)?.getBoundingClientRect(); const film = r('.fin-auth__film'), app = r('.fin-auth__app'), inner = r('.fin-auth__story-in'); const v = document.querySelector('.fin-auth__film video')
    return { live: !!document.querySelector('.fin-auth__film.is-live'), playing: v && !v.paused, muted: v?.muted, filmIn: film && film.top >= 0 && film.bottom <= innerHeight, appIn: app && app.bottom <= innerHeight, innerIn: inner && inner.bottom <= innerHeight + 1, rows: document.querySelectorAll('.fin-auth__row').length, over: document.documentElement.scrollWidth - innerWidth, tour: !!document.querySelector('.fin-tour') } })
  const deskShot = await shot('96-sign-in-film', fp)
  await fp.locator('.fin-auth__film').click(); await fp.waitForSelector('.fin-tour video', { timeout: 10000 }); await fp.waitForTimeout(1200)
  const m = await fp.evaluate(() => ({ t: document.querySelector('#fin-tour-title')?.textContent, back: document.querySelector('.fin-tour__foot .fin-btn--primary')?.textContent, playing: !document.querySelector('.fin-tour video').paused }))
  await fp.keyboard.press('Escape'); await fp.waitForTimeout(300)
  const closed = await fp.locator('.fin-tour').count(); const formOk = await fp.locator('input[type=email]').isVisible()
  await fc.close()
  const mc = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL' }); await mc.addInitScript(() => { window.__finExplainer = true }); const mp = await mc.newPage()
  await mp.goto(APP); await mp.waitForSelector('.fin-auth__film-pill', { timeout: 15000 }); await mp.waitForTimeout(800)
  const ph = await mp.evaluate(() => { const pill = document.querySelector('.fin-auth__film-pill').getBoundingClientRect(); const email = document.querySelector('input[type=email]').getBoundingClientRect(); const v = document.querySelector('.fin-auth__film video'); return { pillH: Math.round(pill.height), emailIn: email.bottom <= innerHeight, filmLoaded: !!(v && v.currentSrc), over: document.documentElement.scrollWidth - innerWidth } })
  const phoneShot = await shot('96-sign-in-film-phone', mp)
  await mp.locator('.fin-auth__film-pill').tap(); await mp.waitForSelector('.fin-tour video', { timeout: 10000 })
  const phOpen = await mp.locator('.fin-tour').count()
  await mc.close()
  record('FILM', 'מסך הכניסה: סרטון ההסבר וההדגמה החיה', 'במחשב: לפני כניסה הסרטון מתנגן מושתק בכרטיס בצד הסיפור, כרטיס הסרטון וחלון ההדגמה (3 שורות בחודש) בתוך המסך גם ב-1280×720, בלי גלילה לצדדים; לחיצה פותחת את הסרטון עם קול, כותרת "היכרות עם המערכת" וכפתור "חזרה למסך הכניסה"; Escape סוגר והטופס במקומו. בטלפון: כפתור "צפו בסרטון ההסבר" בגובה 44 לפחות, הסרטון לא נטען עד שמבקשים, שדה המייל בתוך המסך, ולחיצה פותחת את הסרטון',
    `מחשב: ${JSON.stringify(d)}; חלון: ${JSON.stringify(m)}; נסגר ${closed === 0}, טופס ${formOk}; טלפון: ${JSON.stringify(ph)}, נפתח ${phOpen}; שגיאות: ${errs.join('|') || 'אין'}`,
    d.live && d.playing && d.muted && d.filmIn && d.appIn && d.innerIn && d.rows === 3 && d.over <= 0 && !d.tour && m.t === 'היכרות עם המערכת' && m.back === 'חזרה למסך הכניסה' && m.playing && closed === 0 && formOk
      && ph.pillH >= 44 && ph.emailIn && !ph.filmLoaded && ph.over <= 0 && phOpen === 1 && !errs.length, [deskShot, phoneShot])
}

// =================== the explainer video: after a sign-in and after a sign-out ===================
{
  const want = (c) => c.addInitScript(() => { window.__finExplainer = true })   // automated browsers do not get it unless they ask
  const ex = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'he-IL' }); await want(ex); const ep = await ex.newPage()
  await ep.goto(APP); await ep.waitForSelector('input[type=email]', { timeout: 15000 })
  const beforeLogin = await ep.locator('.fin-tour').count()
  await ep.fill('input[type=email]', 'admin@kurkoos.test'); await ep.fill('input[type=password]', 'Passw0rd!x'); await ep.click('button[type=submit]')
  await ep.waitForSelector('.fin-tour video', { timeout: 20000 }); await ep.waitForTimeout(1500)
  const v = await ep.evaluate(async () => { const x = document.querySelector('.fin-tour video'); const r = await fetch(x.currentSrc || x.src, { method: 'HEAD' }).catch(() => ({ status: 0, headers: new Headers() })); return { src: x.currentSrc || x.src, w: x.videoWidth, dur: Math.round(x.duration || 0), muted: x.muted, soundBtn: !!document.querySelector('.fin-tour__sound'), playing: !x.paused, controls: x.controls, status: r.status, type: r.headers.get('content-type'), focus: document.activeElement?.textContent?.trim() } })
  const skipBox = await ep.locator('.fin-tour__skip').boundingBox()
  // the file itself: picture and a sound track
  const streams = execSync(`ffprobe -v error -show_entries stream=codec_type -of csv=p=0 ${v.src}`, { encoding: 'utf8' }).trim().split('\n').sort().join('+')
  const inShot = await shot('96a-explainer-after-sign-in', ep)
  await ep.locator('.fin-tour__skip').click(); await ep.waitForTimeout(400)
  const afterSkip = await ep.locator('.fin-tour').count(); const appUp = await ep.locator('.fin__side').count()
  // a page that opens already signed in shows nothing
  await ep.reload(); await ep.waitForSelector('.fin__side', { timeout: 20000 }); await ep.waitForTimeout(800)
  const onReload = await ep.locator('.fin-tour').count()
  // sign-out: the video over the sign-in screen, Escape closes it and the form is there
  await ep.locator('.fin-profile__btn').click(); await ep.waitForTimeout(300); await ep.getByRole('menuitem', { name: 'התנתקות' }).click()
  await ep.waitForSelector('.fin-tour video', { timeout: 15000 }); await ep.waitForTimeout(600)
  const outTitle = await ep.locator('#fin-tour-title').innerText(); const formUnder = await ep.locator('input[type=email]').count()
  const outShot = await shot('96b-explainer-after-sign-out', ep)
  await ep.keyboard.press('Escape'); await ep.waitForTimeout(400)
  const afterEsc = await ep.locator('.fin-tour').count()
  await ex.close()
  // a phone: the window fills the screen, nothing is cut, the buttons are full size
  const px = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL' }); await want(px); const pp = await px.newPage()
  await pp.goto(APP); await pp.waitForSelector('input[type=email]', { timeout: 15000 })
  await pp.fill('input[type=email]', 'admin@kurkoos.test'); await pp.fill('input[type=password]', 'Passw0rd!x'); await pp.click('button[type=submit]')
  await pp.waitForSelector('.fin-tour video', { timeout: 20000 }); await pp.waitForTimeout(1500)
  const ph = await pp.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(); const vid = b('.fin-tour video'), skip = b('.fin-tour__skip'), go = b('.fin-tour__foot .fin-btn'); return { over: document.documentElement.scrollWidth - window.innerWidth, vidW: Math.round(vid.width), vidIn: vid.left >= 0 && vid.right <= window.innerWidth + 1 && vid.bottom <= window.innerHeight, skipH: Math.round(skip.height), goH: Math.round(go.height), goIn: go.bottom <= window.innerHeight + 1 } })
  const phoneShot = await shot('96c-explainer-phone', pp)
  await pp.locator('.fin-tour__foot .fin-btn').click(); await pp.waitForTimeout(400)
  const phoneClosed = await pp.locator('.fin-tour').count()
  await px.close()
  record('EXPLAINER', 'סרטון ההסבר אחרי כניסה ואחרי יציאה', 'לפני כניסה אין סרטון; אחרי כניסה נפתח חלון עם הסרטון (קובץ וידאו עם פס קול שנטען, HD ‏1920 רוחב, דקה עד שתיים, מתנגן עם קול או, אם הדפדפן חוסם, מושתק עם כפתור "הפעלת קול", עם פקדים), הפוקוס על "דילוג" בגובה 44 לפחות; דילוג סוגר והמערכת פתוחה; רענון לא מציג אותו שוב; התנתקות מציגה אותו מעל מסך הכניסה ו-Escape סוגר; בטלפון החלון ממלא את המסך בלי גלילה לצדדים והכפתורים בגודל מלא',
    `לפני: ${beforeLogin}; וידאו: ${JSON.stringify(v)}; קובץ: ${streams}; דילוג: ${Math.round(skipBox?.height || 0)}px; אחרי דילוג: ${afterSkip}, מערכת ${appUp}; רענון: ${onReload}; יציאה: "${outTitle}", טופס ${formUnder}; אחרי Escape: ${afterEsc}; טלפון: ${JSON.stringify(ph)}, נסגר ${phoneClosed === 0}`,
    beforeLogin === 0 && /res\.cloudinary\.com\/.+\/finance-explainer\.mp4$/.test(v.src) && v.status === 200 && /video\/mp4/.test(v.type || '') && v.w === 1920 && v.dur >= 50 && v.dur <= 120 && streams === 'audio+video' && v.playing && (!v.muted || v.soundBtn) && v.controls && /דילוג/.test(v.focus || '') && (skipBox?.height || 0) >= 44
      && afterSkip === 0 && appUp === 1 && onReload === 0 && /יצאתם/.test(outTitle) && formUnder === 1 && afterEsc === 0
      && ph.over <= 0 && ph.vidW >= 380 && ph.vidIn && ph.skipH >= 44 && ph.goH >= 44 && ph.goIn && phoneClosed === 0, [inShot, outShot, phoneShot])
}

// =================== v12: sign-in security ===================
{
  const totp = (secret) => execSync(`python3 -c "import hmac,hashlib,base64,struct,time,sys;s=sys.argv[1];k=base64.b32decode(s.upper()+'='*(-len(s)%8));c=int(time.time()//30);h=hmac.new(k,struct.pack('>Q',c),hashlib.sha1).digest();o=h[-1]&15;print(str((struct.unpack('>I',h[o:o+4])[0]&0x7fffffff)%1000000).zfill(6))" ${secret}`, { encoding: 'utf8' }).trim()
  // 1. a failed sign-in is recorded (email and time only), the screen explains, and the password can be shown
  const sx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'he-IL' }); const sp = await sx.newPage()
  await sp.goto(APP); await sp.fill('input[type=email]', 'admin@kurkoos.test'); await sp.fill('input[type=password]', 'wrong-password')
  await sp.getByRole('button', { name: 'הצגת הסיסמה' }).click(); const shownType = await sp.locator('input[autocomplete="current-password"]').getAttribute('type')
  await sp.click('button[type=submit]'); await sp.waitForTimeout(1200)
  const failMsg = await sp.locator('.fin-login [role=alert]').innerText().catch(() => '')
  const failRow = sql("select count(*) from fin_login_events where kind='failed' and email='admin@kurkoos.test'")
  const loginShot = await shot('97-login')
  // 2. MFA becomes mandatory for admins: the admin is stopped at the second step, the database refuses data, the UI enrols
  sql(`update fin_settings set value='["admin","finance_manager"]' where key='mfa_required_roles'`)
  await sp.fill('input[autocomplete="current-password"]', 'Passw0rd!x'); await sp.click('button[type=submit]')
  await sp.waitForSelector('text=אימות דו-שלבי', { timeout: 15000 }); await sp.waitForTimeout(400)
  const aal1Token = await sp.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('sb-') && x.endsWith('-auth-token')); return k ? JSON.parse(localStorage.getItem(k)).access_token : null })
  const refusedDb = await rest('fin_documents?select=id&limit=1', aal1Token)
  const refusedApi = await api(aal1Token, { action: 'status' }).then(() => api(aal1Token, { action: 'members-meta' }))
  const mfaShot = await shot('98-mfa-required')
  await sp.getByRole('button', { name: 'הגדרת אפליקציית אימות' }).click(); await sp.waitForSelector('.fin-login__qr', { timeout: 15000 })
  await sp.locator('summary', { hasText: 'אי אפשר לסרוק' }).click(); const secret = (await sp.locator('.fin-login__secret').innerText()).trim()
  await sp.fill('.fin-login__code', '000000'); await sp.click('button[type=submit]'); await sp.waitForTimeout(800)
  const badCode = await sp.locator('.fin-login [role=alert]').innerText().catch(() => '')
  await sp.fill('.fin-login__code', totp(secret)); await sp.click('button[type=submit]')
  await sp.waitForSelector('.fin-x-big, .fin__nav', { timeout: 30000 }); await sp.waitForTimeout(800)
  const aal2Token = await sp.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('sb-') && x.endsWith('-auth-token')); return k ? JSON.parse(localStorage.getItem(k)).access_token : null })
  const aal = JSON.parse(Buffer.from(aal2Token.split('.')[1], 'base64url').toString()).aal
  const okDb = await rest('fin_documents?select=id&limit=1', aal2Token)
  const enrolled = sql("select count(*) from auth.mfa_factors f join auth.users u on u.id=f.user_id where u.email='admin@kurkoos.test' and f.status='verified'")
  const events = sql("select string_agg(kind, ',' order by at) from fin_login_events where email='admin@kurkoos.test' and kind in ('mfa_failed','mfa_enrolled','signed_in')")
  record('MFA', 'אימות דו-שלבי חובה למנהלים', 'ניסיון כושל נרשם ומוסבר; כשהתפקיד דורש, אחרי הסיסמה המסד וה-API מסרבים (aal1) עד שהאפליקציה מוגדרת; קוד שגוי נדחה; אחרי קוד נכון הטוקן aal2 והנתונים נפתחים; הכול ביומן הכניסות',
    `סיסמה גלויה: ${shownType}; כשלון: "${failMsg}" (${failRow} ביומן); לפני: מסד ${refusedDb.status}/${Array.isArray(refusedDb.data) ? refusedDb.data.length : '-'}, API ${refusedApi.status} ${refusedApi.data.code || ''}; קוד שגוי: "${badCode.slice(0, 40)}"; אחרי: aal=${aal}, מסד ${okDb.status}/${okDb.data.length}, גורמים ${enrolled}; אירועים: ${events}`,
    shownType === 'text' && /שגויים/.test(failMsg) && Number(failRow) >= 1 && Array.isArray(refusedDb.data) && refusedDb.data.length === 0 && refusedApi.status === 403 && refusedApi.data.code === 'MFA_REQUIRED' && /שגוי/.test(badCode) && aal === 'aal2' && okDb.data.length === 1 && enrolled === '1' && /mfa_failed/.test(events) && /mfa_enrolled/.test(events),
    [loginShot, mfaShot])

  // 3. blocking ends the sessions now; the blocked person cannot sign in; an employee cannot block; unblocking restores
  const wx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'he-IL' }); const wp = await wx.newPage()
  await wp.goto(APP); await wp.fill('input[type=email]', 'worker@kurkoos.test'); await wp.fill('input[type=password]', 'W0rker!xx'); await wp.click('button[type=submit]'); await wp.waitForSelector('.fin__nav', { timeout: 20000 })
  const workerId = sql("select user_id from fin_members where email='worker@kurkoos.test'")
  const sessBefore = Number(sql(`select count(*) from auth.sessions where user_id='${workerId}'`))
  const empBlock = await api(empToken, { action: 'member-block', user_id: workerId, blocked: true })
  const adminBlock = await api(aal2Token, { action: 'member-block', user_id: workerId, blocked: true })
  const sessAfter = Number(sql(`select count(*) from auth.sessions where user_id='${workerId}'`))
  await wp.reload(); await wp.waitForTimeout(2500)
  const kicked = await wp.locator('.fin-login input[type=email]').count()
  await wp.fill('input[type=email]', 'worker@kurkoos.test').catch(() => {}); await wp.fill('input[type=password]', 'W0rker!xx').catch(() => {}); await wp.click('button[type=submit]').catch(() => {}); await wp.waitForTimeout(1200)
  const blockedMsg = await wp.locator('.fin-login [role=alert]').innerText().catch(() => '')
  const unblock = await api(aal2Token, { action: 'member-block', user_id: workerId, blocked: false })
  const selfBlock = await api(aal2Token, { action: 'member-block', user_id: sql("select user_id from fin_members where email='admin@kurkoos.test'"), blocked: true })
  await wx.close()
  record('BLOCK', 'חסימת משתמש וניתוק מכל המכשירים', 'מנהל חוסם עובד: כל החיבורים שלו נמחקים מיד, הדף שלו חוזר למסך הכניסה והכניסה נדחית כחסומה; עובד לא יכול לחסום; מנהל לא חוסם את עצמו; ביטול החסימה מחזיר',
    `חיבורים: ${sessBefore} → ${sessAfter} (נותקו ${adminBlock.data.sessions_ended}); עובד מנסה: ${empBlock.status}; נזרק למסך כניסה: ${kicked === 1}; הודעה: "${blockedMsg}"; ביטול: ${unblock.status}; עצמי: ${selfBlock.status}`,
    sessBefore >= 1 && sessAfter === 0 && adminBlock.data.sessions_ended >= 1 && empBlock.status === 403 && kicked === 1 && /חסום/.test(blockedMsg) && unblock.status === 200 && selfBlock.status === 400)

  // 4. the users screen: sign-ins and security tab, "sign out everywhere", the my-security card, the idle sign-out
  await sp.goto(`${APP}/users?tab=security`); await sp.waitForTimeout(1500)
  const secTab = await sp.locator('.fin-org-stats').innerText().catch(() => '')
  const secRows = await sp.locator('.fin-table--log tbody tr').count()
  const secShot = await shot('99-security-tab', sp)
  await sp.goto(`${APP}/settings`); await sp.waitForTimeout(1200)
  const mine = await sp.locator('.fin-mysec').innerText().catch(() => '')
  const mineShot = await shot('99b-my-security', sp)
  sql("update fin_settings set value='1' where key='idle_minutes'")
  await sp.reload(); await sp.waitForTimeout(1500)
  const t0 = Date.now(); let idleBar = false; let signedOut = false
  while (Date.now() - t0 < 90_000) { await sp.waitForTimeout(3000); if (!idleBar && await sp.locator('.fin-idlebar').count()) idleBar = true; if (await sp.locator('.fin-login input[type=email]').count()) { signedOut = true; break } }
  const idleEv = sql("select count(*) from fin_login_events where kind='idle_timeout' and email='admin@kurkoos.test'")
  sql("update fin_settings set value='30' where key='idle_minutes'"); sql(`update fin_settings set value='[]' where key='mfa_required_roles'`)
  await sx.close()
  record('IDLE', 'מסך האבטחה, האבטחה שלי וניתוק אחרי חוסר פעילות', 'לשונית "כניסות ואבטחה" עם מספרים ויומן; כרטיס "האבטחה שלי" עם אימות דו-שלבי פעיל; אחרי זמן ההגדרה בלי פעילות מופיעה אזהרה ואז המערכת מתנתקת, והניתוק נרשם',
    `לשונית: ${secTab.replace(/\s+/g, ' ').slice(0, 120)}, ${secRows} שורות; שלי: ${/אימות דו-שלבי פעיל/.test(mine)}; אזהרה: ${idleBar}; נותק אחרי ${Math.round((Date.now() - t0) / 1000)} שניות: ${signedOut}; ביומן: ${idleEv}`,
    /כניסות ב-24 שעות/.test(secTab) && secRows >= 3 && /אימות דו-שלבי פעיל/.test(mine) && idleBar && signedOut && Number(idleEv) >= 1, [secShot, mineShot])
}

// =================== v13: welcome, company settings, numbers to check, WhatsApp, attachments, profile menu ===================
{
  // 1. a new member sees the two-step welcome once: name and phone, then the inbox
  sql("update fin_settings set value='true' where key='onboarding_enabled'")
  const newEmail = 'newcomer@kurkoos.test'
  await admin('admin/users', { email: newEmail, password: 'N3wcomer!xx', email_confirm: true })
  const newId = sql(`select id from auth.users where email='${newEmail}'`)
  sql(`insert into fin_members (user_id, email, full_name, role, active) values ('${newId}', '${newEmail}', 'נועה כהן', 'employee', true) on conflict (user_id) do update set onboarded_at = null`)
  const ox = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'he-IL' }); const op = await ox.newPage()
  await op.goto(APP); await op.fill('input[type=email]', newEmail); await op.fill('input[autocomplete="current-password"]', 'N3wcomer!xx'); await op.click('button[type=submit]')
  await op.waitForSelector('.fin-onb', { timeout: 20000 }).catch(() => {})
  const step1 = await op.locator('.fin-onb h1').innerText().catch(() => '')
  const onbShot1 = await shot('101-welcome-1', op)
  await op.locator('.fin-onb input[type=tel]').fill('050-7777123'); await op.locator('.fin-onb button[type=submit]').click(); await op.waitForTimeout(900)
  const step2 = await op.locator('.fin-onb h1').innerText().catch(() => '')
  const onbShot2 = await shot('102-welcome-2', op)
  await op.getByRole('button', { name: 'לא עכשיו' }).click(); await op.waitForSelector('.fin__nav', { timeout: 20000 }).catch(() => {})
  const inApp = await op.locator('.fin__nav').count()
  const phoneRow = sql(`select phone||'|'||(user_id='${newId}') from fin_whatsapp_senders where phone='972507777123'`)
  const onboarded = sql(`select (onboarded_at is not null) from fin_members where user_id='${newId}'`)
  await op.reload(); await op.waitForTimeout(1500); const again = await op.locator('.fin-onb').count()
  await ox.close(); sql("update fin_settings set value='false' where key='onboarding_enabled'")
  record('ONBOARD', 'ברוכים הבאים: שני שלבים בכניסה הראשונה', 'שלב 1 עם השם והטלפון ל-WhatsApp (נרשם כמספר מחובר), שלב 2 חיבור תיבת המייל או "לא עכשיו"; אחרי הסיום נכנסים למערכת והמסך לא חוזר',
    `שלב 1: "${step1}"; שלב 2: "${step2}"; טלפון: ${phoneRow}; סומן: ${onboarded}; במערכת: ${inApp}; חוזר אחרי רענון: ${again}`,
    /נעים להכיר, נועה/.test(step1) && /לאסוף חשבוניות מהמייל/.test(step2) && phoneRow === '972507777123|true' && onboarded === 't' && inApp === 1 && again === 0, [onbShot1, onbShot2])

  // 2. company settings: tabs per company, saved and used by the VAT report
  await go('/settings?tab=companies'); await page.waitForTimeout(800)
  // the security steps above may have ended this window's session (the app then returns to the sign-in screen): sign in again
  if (await page.locator('.fin-auth input[type=email]').count()) {
    await page.fill('input[type=email]', 'admin@kurkoos.test'); await page.fill('input[type=password]', 'Passw0rd!x'); await page.click('button[type=submit]')
    await page.waitForSelector('.fin__main', { timeout: 20000 }).catch(() => {}); await go('/settings?tab=companies'); await page.waitForTimeout(800)
  }
  if (!(await page.locator('.fin-cset__pick').count())) { await shot('103-cset-missing'); console.log('CSET page:', page.url(), (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300)) }
  await page.locator('.fin-cset__pick button', { hasText: 'רוניר' }).click(); await page.waitForTimeout(300)
  await page.locator('.fin-cset__tabs button', { hasText: 'דיווח ומע״מ' }).click(); await page.waitForTimeout(200)
  await page.locator('.fin-cset select').nth(1).selectOption('bimonthly'); await page.waitForTimeout(200)
  await page.locator('.fin-cset__tabs button', { hasText: 'רואה החשבון' }).click()
  await page.locator('.fin-cset input[type=email]').first().fill('ronir-cpa@accountants.test')
  const csetShot = await shot('103-company-settings')
  await page.getByRole('button', { name: 'שמירת השינויים' }).click(); await page.waitForTimeout(1000)
  const saved = sql(`select report_settings->>'vat_period'||'|'||coalesce(accountant_email,'') from fin_businesses where name='רוניר'`)
  await go(`/reports?company=${sql("select id from fin_businesses where name='רוניר'")}`); await page.waitForTimeout(600)
  await page.getByRole('tab', { name: 'סיכום מע״מ' }).click(); await page.waitForTimeout(500)
  const vatHead = await page.locator('.fin-table thead').first().innerText().catch(() => '')
  const vatRow = await page.locator('.fin-table tbody tr').first().innerText().catch(() => '')
  record('CSET', 'הגדרות לכל חברה ודוח מע״מ לפי תקופת הדיווח', 'לשוניות פרטים / דיווח ומע״מ / רואה החשבון / מקורות; שמירה למסד; דוח המע״מ של חברה שמדווחת דו-חודשי מקובץ בזוגות חודשים',
    `נשמר: ${saved}; כותרת: ${vatHead.replace(/\s+/g, ' ').slice(0, 60)}; שורה: ${vatRow.replace(/\s+/g, ' ').slice(0, 40)}`,
    saved === 'bimonthly|ronir-cpa@accountants.test' && /דו-חודשי/.test(vatHead) && /–/.test(vatRow), [csetShot])

  // 3. numbers to check: a document whose sums do not add up is listed, and the home screen points at it
  const numId = sql("select id from fin_documents where status='review' and file_path is not null order by created_at limit 1")
  sql(`update fin_documents set issues = coalesce(issues,'[]'::jsonb) || '[{"level":"error","code":"sum","field":"total_amount","message":"לפני מע״מ ועוד מע״מ אינם שווים לסה״כ"}]'::jsonb where id='${numId}'`)
  await go('/documents?status=numbers'); await page.waitForTimeout(800)
  const numRows = await page.locator('.fin-table tbody tr, .fin-doccard, .fin-dlist__row').count()
  const numShot = await shot('104-numbers-to-check')
  await go('/today'); await page.waitForTimeout(600)
  const homeNums = await page.locator('.fin-alertrow--warn').innerText().catch(() => '')
  record('NUMS', 'מסמכים שהמערכת לא בטוחה בסכומים שלהם', 'לשונית "מספרים לבדיקה" מראה מסמך שהסכומים בו לא מסתדרים; מרכז הבקרה מפנה אליה', `שורות: ${numRows}; בבית: "${homeNums}"`, numRows >= 1 && /אשרו את המספרים/.test(homeNums), [numShot])

  // 4. the WhatsApp screen: office number, stats, the receipts handed in by hand; the top-bar chip.
  // A number that is not registered is never logged now; a row an older version logged for one stays off the screen, and uncounted
  sql("insert into fin_whatsapp_inbox (message_id, phone, kind, outcome) values ('e2e-stranger-1', '972509916480', 'text', 'refused_unknown_number')")
  await go('/scanners'); await page.waitForTimeout(1200)
  const waStrangers = `${await page.locator('.fin-wa__log li', { hasText: 'מספר לא רשום' }).count()}/${await page.locator('.fin-wa__log').getByText('991-6480').count()}/${await page.locator('.fin-wa__log li').count()}`
  const waOffice = await page.locator('.fin-wa__office').innerText().catch(() => '')
  const waStats = await page.locator('.fin-wa__stats').innerText().catch(() => '')
  const waUnknown = await page.locator('.fin-wa__unknown').count() + await page.getByText('מספר לא רשום', { exact: false }).count()
  // the receipts handed in by hand: listed with the document itself, opened large in one tap, closed again
  const handRows = await page.locator('.fin-hand__list > li').count()
  await page.locator('.fin-hand__list > li').first().getByRole('button', { name: 'הגדלה' }).click().catch(() => {}); await page.waitForTimeout(900)
  const handBig = await page.locator('.fin-hand__big').count()
  const handShot = await shot('105b-hand-receipt-large')
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  const waShot = await shot('105-whatsapp-numbers')
  await page.locator('.fin-wachip__btn').click(); await page.waitForTimeout(300)
  const chipPop = await page.locator('.fin-wachip__pop').innerText().catch(() => '')
  const chipShot = await shot('106-whatsapp-chip')
  await page.keyboard.press('Escape')
  record('WA2', 'מספרים מחוברים ב-WhatsApp', 'מספר המשרד עם העתקה ופתיחת שיחה, מספרים מסכמים; מספר לא רשום לא נרשם, לא נספר ולא מוצג, וגם שורה ישנה שנרשמה לפני כן לא מוצגת; הקבלות שהועלו ידנית מוצגות עם המסמך עצמו ונפתחות בהגדלה; בפס העליון המספר עם הסבר וקישור לניהול',
    `משרד: ${waOffice.replace(/\s+/g, ' ').slice(0, 70)}; סיכום: ${waStats.replace(/\s+/g, ' ')}; לא רשומים: ${waUnknown}; ברשימה (שורות "לא רשום"/המספר הזר/כל השורות): ${waStrangers}; קבלות ידניות: ${handRows}, בהגדלה: ${handBig}; חלונית: ${chipPop.replace(/\s+/g, ' ').slice(0, 60)}`,
    /972 50-123-4567|\+972/.test(waOffice) && /מספרים פעילים/.test(waStats) && !/לא רשומים/.test(waStats) && waUnknown === 0 && /^0\/0\/[1-9]\d*$/.test(waStrangers) && handRows >= 1 && handBig === 1 && /ניהול מספרים מחוברים/.test(chipPop), [waShot, handShot, chipShot])

  // 5. a document: attachment file and a linked document, paid state, open in a new window, delete for a finance manager
  const ronirInv = sql("select id from fin_documents where file_name='ronir-inv.pdf'")
  await go(`/documents/${ronirInv}`); await page.waitForTimeout(1500)
  const paidPill = await page.locator('.fin-panel__meta').innerText().catch(() => '')
  await page.locator('[data-testid=attach-input]').setInputFiles(`${FIX}/brochure.pdf`); await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'קישור מסמך קיים' }).click(); await page.waitForTimeout(200)
  await page.locator('.fin-attach__link select').selectOption(sql("select id from fin_documents where file_name='ronir-receipt.pdf'")); await page.getByRole('button', { name: 'קישור', exact: true }).click(); await page.waitForTimeout(1000)
  const attRows = await page.locator('.fin-attach__list li').allInnerTexts()
  const attShot = await shot('107-attachments')
  // the window opens with the file's own address; whether the browser can draw a PDF there is the browser's part
  // (headless Chromium has no PDF viewer and leaves the window blank), so the link itself is checked: it is the file, and it loads
  const openLink = page.locator('.fin-viewer__bar a[aria-label="פתיחה בחלון חדש"]')
  const linkFile = await openLink.evaluate(async (a) => { try { const r = await fetch(a.href); const b = await r.blob(); return a.target === '_blank' && r.ok && b.size > 0 ? a.href : '' } catch { return '' } }).catch(() => '')
  const [popup] = await Promise.all([page.waitForEvent('popup', { timeout: 8000 }).catch(() => null), openLink.click()])
  const popupUrl = popup ? linkFile : ''
  if (popup) await popup.close()
  const attAudit = sql(`select count(*) from fin_audit where entity_id='${ronirInv}' and action='attachment_added'`)
  const empAtt = await rest(`fin_document_attachments?document_id=eq.${ronirInv}&select=id`, empToken)
  await page.keyboard.press('Escape')
  record('ATTACH', 'מסמך: נספחים, סטטוס תשלום, פתיחה בחלון גדול', 'סטטוס "שולם" כשיש קבלה מתאימה; נספח קובץ וקישור למסמך אחר נשמרים ונרשמים בהיסטוריה; פתיחה בחלון חדש של הדפדפן; עובד שלא רואה את המסמך לא רואה את הנספחים',
    `סטטוס: ${paidPill.replace(/\s+/g, ' ').slice(0, 60)}; נספחים: ${attRows.map((r) => r.split('\n')[0]).join(' | ')}; חלון: ${popupUrl.slice(0, 30)}; בהיסטוריה: ${attAudit}; עובד: ${Array.isArray(empAtt.data) ? empAtt.data.length : empAtt.status}`,
    /שולם/.test(paidPill) && attRows.length === 2 && attRows.some((r) => /brochure\.pdf/.test(r)) && attRows.some((r) => /מתכת הצפון/.test(r)) && /^blob:/.test(popupUrl) && attAudit === '2' && Array.isArray(empAtt.data) && empAtt.data.length === 0, [attShot])

  // 6. the profile menu and the upload window
  await go(''); await page.waitForTimeout(800)
  await page.locator('.fin-profile__btn').click(); await page.waitForTimeout(300)
  const menu = await page.locator('.fin-profile__pop').innerText().catch(() => '')
  const menuShot = await shot('108-profile-menu')
  await page.keyboard.press('Escape')
  await page.locator('.fin__upload').click(); await page.waitForTimeout(400)
  const upModal = await page.locator('.fin-modal').innerText().catch(() => '')
  const upShot = await shot('109-upload-window')
  await page.keyboard.press('Escape')
  const xActs = await page.locator('.fin-x-acts').innerText().catch(() => '')
  const xFeed = await page.locator('.fin-x-feed li').count()
  const xShot = await shot('110-overview-v13')
  record('PROFILE', 'תפריט פרופיל, חלון העלאה וסקירה משופרת', 'התפריט: הפרופיל שלי, הגדרות, חברות ודיווח, משתמשים, חיבורים, מראה בהיר/כהה, התנתקות, בלי חיובים; כפתור "העלאת מסמכים" פותח חלון; בסקירה שלושה כרטיסי פעולה ופעילות אחרונה',
    `תפריט: ${menu.replace(/\s+/g, ' ')}; חלון: ${upModal.replace(/\s+/g, ' ').slice(0, 50)}; כרטיסים: ${xActs.replace(/\s+/g, ' ').slice(0, 80)}; פעילות: ${xFeed}`,
    /הפרופיל שלי/.test(menu) && /חברות ודיווח/.test(menu) && /התנתקות/.test(menu) && /כהה/.test(menu) && !/חיוב|מנוי/.test(menu) && /העלאת מסמכים/.test(upModal) && /מוכן לרו״ח/.test(xActs) && /לבדיקה/.test(xActs) && xFeed >= 3, [menuShot, upShot, xShot])

  // 7. the sign-in screen
  const lx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'he-IL' }); const lp = await lx.newPage()
  await lp.goto(APP); await lp.waitForSelector('.fin-auth', { timeout: 20000 }).catch(() => {})
  const authTxt = await lp.locator('.fin-auth').innerText().catch(() => '')
  const authShot = await shot('111-sign-in', lp)
  await lp.setViewportSize({ width: 390, height: 844 }); await lp.waitForTimeout(300)
  const authOv = await lp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  const authShotM = await shot('112-sign-in-phone', lp)
  await lx.close()
  record('AUTHUI', 'מסך הכניסה', 'שני חלקים: הטופס והסיפור של המערכת; שכחתי סיסמה; בטלפון טור אחד בלי גלילה אופקית', `${authTxt.replace(/\s+/g, ' ').slice(0, 120)}; גלילה בטלפון: ${authOv}`,
    /ברוכים הבאים ל-Kurkoos Finance/.test(authTxt) && /שכחתי את הסיסמה/.test(authTxt) && /מפסיקים לרדוף אחרי חשבוניות/.test(authTxt) && authOv <= 0, [authShot, authShotM])

  // 8. moments: an upload flies into the inbox, a download drops into the tray, each ends with a toast; reduced motion keeps only the toast
  const pdfOf = (tag) => ({ name: `moment-${tag}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from(`%PDF-1.4\n% moment ${tag} ${Date.now()}\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`) })
  await go(''); await page.waitForTimeout(800)
  await page.locator('.fin__upload').click(); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-input]').setInputFiles(pdfOf('a'))
  await page.locator('.fin-modal [data-testid=upload-go]').click()
  let chips = 0
  for (let i = 0; i < 40 && !chips; i++) { chips = await page.locator('.fin-moment__chip').count(); if (!chips) await page.waitForTimeout(50) }
  const flyShot = await shot('113-moment-upload')
  await page.waitForTimeout(900)
  const upToast = await page.locator('#fin-toasts').innerText().catch(() => '')
  const leftover = await page.locator('.fin-moment__chip').count()
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  await go(`/documents/${ronirInv}`); await page.waitForTimeout(1500)
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.locator('.fin-viewer__bar a[aria-label="הורדה"]').click()])
  await page.waitForTimeout(250)
  const dlToast = await page.locator('#fin-toasts').innerText().catch(() => '')
  const dlShot = await shot('114-moment-download')
  await page.keyboard.press('Escape')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await go(''); await page.waitForTimeout(800)
  await page.locator('.fin__upload').click(); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-input]').setInputFiles(pdfOf('b'))
  await page.locator('.fin-modal [data-testid=upload-go]').click()
  let calmChips = 0; let calmToast = ''
  for (let i = 0; i < 40 && !/התקבל/.test(calmToast); i++) { calmChips += await page.locator('.fin-moment__chip').count(); calmToast = await page.locator('#fin-toasts').innerText().catch(() => ''); await page.waitForTimeout(50) }
  await page.keyboard.press('Escape'); await page.emulateMedia({ reducedMotion: null })
  record('MOMENTS', 'רגעים: העלאה, הורדה ושליחה', 'בהעלאה המסמך עף אל "חשבוניות חדשות" ונעלם בסוף; בהורדה הקובץ יורד והודעה אומרת מה ירד; כל רגע נגמר בהודעה כתובה; במצב "הפחתת תנועה" רק ההודעה, בלי תנועה',
    `עף: ${chips} ונשארו ${leftover}; הודעה: ${upToast.replace(/\s+/g, ' ').slice(0, 70)}; הורדה: ${dl ? dl.suggestedFilename() : 'לא ירד'}, ${dlToast.replace(/\s+/g, ' ').slice(0, 50)}; הפחתת תנועה: ${calmChips} תנועות, ${calmToast.replace(/\s+/g, ' ').slice(0, 40)}`,
    chips > 0 && leftover === 0 && /המסמך התקבל/.test(upToast) && /moment-a\.pdf/.test(upToast) && !!dl && /הקובץ הורד/.test(dlToast) && calmChips === 0 && /התקבל/.test(calmToast), [flyShot, dlShot])
}

// FORMATS: an email with a ZIP (an invoice and a newsletter inside), a Word invoice, an Excel payment demand and a scanned
// TIFF sent as octet-stream. Added to the fake mailbox here, at the end, so no earlier count changes.
{
  const { zipOf, docxOf, xlsxOf, tiffOf } = await import('./formats.mjs')
  await page.setContent('<div dir="rtl" style="font:16px sans-serif;padding:40px"><h1>זיפ מים בע״מ</h1><p>חשבונית מס 9901</p><p>מים לאתר, אוקטובר</p><p>סה״כ לתשלום 472.00</p></div>')
  const zipPdf = await page.pdf({ format: 'A4' })
  await page.setContent('<div style="font:16px sans-serif;padding:40px"><h1>Autumn newsletter</h1><p>New products</p></div>')
  const newsPdf = await page.pdf({ format: 'A4' })
  fs.writeFileSync(`${FIX}/bundle.zip`, zipOf([{ name: 'docs/zip-inv.pdf', data: zipPdf }, { name: 'newsletter.pdf', data: newsPdf }]))
  fs.writeFileSync(`${FIX}/scan_0099.docx`, docxOf(['דוקס הנדסה בע״מ', 'חשבונית מס 5512', 'תכנון קונסטרוקציה', 'סה״כ 1,180.00']))
  fs.writeFileSync(`${FIX}/bill.xlsx`, xlsxOf([['דרישת תשלום', 'אקסל שירותים'], ['מספר', 'DT-77'], ['סה״כ', 2360]]))
  fs.writeFileSync(`${FIX}/fax-0012.tif`, tiffOf(400, 560))
  const hashOf = (b) => crypto.createHash('sha256').update(b).digest('hex')
  const fx = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8'))
  const saved = JSON.stringify(fx)
  const base = fx.answers[Object.keys(fx.answers)[0]]
  const ans = (o) => ({ ...base, supplier_vat_id: '', customer_name: '', customer_vat_id: '', category: 'אחר', vat_rate: 18, ...o })
  fx.answers[hashOf(zipPdf)] = ans({ supplier_name: 'זיפ מים בע״מ', doc_number: '9901', issue_date: new Date().toISOString().slice(0, 10), amount_before_vat: 400, vat_amount: 72, total_amount: 472, description: 'מים לאתר' })
  fx.textAnswers['דוקס הנדסה'] = ans({ supplier_name: 'דוקס הנדסה בע״מ', doc_number: '5512', issue_date: new Date().toISOString().slice(0, 10), amount_before_vat: 1000, vat_amount: 180, total_amount: 1180, description: 'תכנון קונסטרוקציה' })
  fx.textAnswers['אקסל שירותים'] = ans({ doc_type: 'supplier_bill', document_class: 'payment_demand', supplier_name: 'אקסל שירותים', doc_number: 'DT-77', issue_date: new Date().toISOString().slice(0, 10), amount_before_vat: 2000, vat_amount: 360, total_amount: 2360, description: 'דרישת תשלום' })
  fx.dimAnswers['400x560'] = ans({ supplier_name: 'פקס הדפסות', doc_number: 'FX-12', issue_date: new Date().toISOString().slice(0, 10), amount_before_vat: 100, vat_amount: 18, total_amount: 118, description: 'הדפסות' })
  fx.mailboxes['invoices@kurkoos.test'].messages.push({ id: 'm20', date: new Date(Date.now() - 3600_000).toISOString(), subject: 'מסמכים', from: 'משרד <office@formats.test>', text: 'מצורפים', files: ['bundle.zip', 'scan_0099.docx', 'bill.xlsx', 'fax-0012.tif'] })
  fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx, null, 1))
  await fetch(`${FAKES}/__reset`).catch(() => {})
  const boxId = sql("select id from fin_mailboxes where email='invoices@kurkoos.test'")
  const sync = await api(await login('admin@kurkoos.test', 'Passw0rd!x'), { action: 'sync', mailbox_id: boxId })   // a fresh token: the first one has expired by now
  const got = sql("select string_agg(file_name||'='||coalesce(supplier_name,'-')||'='||split_part(file_mime,'/',2), ' | ' order by file_name) from fin_documents where email_message_id='m20'")
  const skipped = sql("select string_agg(file_name, ' | ') from fin_skipped where email_subject='מסמכים'")
  const flog = await fetch(`${FAKES}/__log`).then((r) => r.json())
  const cost = sql("select coalesce(max((details->>'cost_usd')::numeric), 0) from fin_agent_runs where agent='ocr' and started_at > now() - interval '5 minutes'")
  fs.writeFileSync(`${FIX}/fixtures.json`, saved)
  await go('/documents'); await page.waitForTimeout(900)
  const fmtShot = await shot('118-formats')
  record('FORMATS', 'ZIP, Word, Excel ו-TIFF מהמייל', 'בתוך ZIP: החשבונית נקלטת והניוזלטר מדולג בלי קריאה; Word ו-Excel נקראים כטקסט; TIFF שהגיע כ-octet-stream מזוהה לפי השם והופך לתמונה; כל קריאה של תוכן ממייל מסומנת כ"מידע ולא הוראות"; העלות נרשמת',
    `נקלטו: ${got || '—'}; דולגו: ${skipped || '—'}; עם הגנה: ${flog.guarded || 0}, בלי: ${flog.unguarded || 0}; עם רשימת החברות: ${flog.groupListed || 0}/${flog.readings || 0}; עלות: $${cost}; סנכרון: ${JSON.stringify(sync).slice(0, 80)}`,
    /bundle\.zip › zip-inv\.pdf=זיפ מים/.test(got || '') && /scan_0099\.docx=דוקס הנדסה בע״מ=vnd\.openxmlformats-officedocument\.wordprocessingml\.document/.test(got || '') && /bill\.xlsx=אקסל שירותים/.test(got || '') && /fax-0012\.tif=פקס הדפסות=tiff/.test(got || '') && /newsletter\.pdf/.test(skipped || '') && (flog.guarded || 0) >= 4 && !(flog.unguarded || 0) && (flog.readings || 0) > 0 && flog.groupListed === flog.readings && Number(cost) > 0,
    [fmtShot])
}

// WHO: a document waiting without a company is asked who it is for (owner, 2026-12-30: four handwritten invoices with the
// company written clearly on them waited without one). Only the company changes; a value a person corrected stays; an unsure
// answer assigns nothing; each document is asked once.
{
  const src = sql("select string_agg(id::text, ',' order by created_at) from (select distinct on (file_hash) id, created_at from fin_documents where file_hash is not null and file_mime like 'image/%' order by file_hash, created_at limit 2) t").split(',')
  const ronir = sql("select id from fin_businesses where name='רוניר'")
  const clone = (id, tag) => sql(`insert into fin_documents select (jsonb_populate_record(null::fin_documents, to_jsonb(d) || jsonb_build_object('id', gen_random_uuid(), 'file_hash', d.file_hash || '-${tag}', 'status', 'review', 'business_id', null, 'business_source', null, 'project_id', null, 'total_amount', 4321, 'created_at', now(), 'updated_at', now(), 'extraction', coalesce(d.extraction, '{}'::jsonb) - 'company_heal', 'issues', '[{"level":"warn","code":"no_company","field":"business_id","message":"x"}]'::jsonb, 'duplicate_of', null, 'duplicate_state', null, 'flow', null))).* from fin_documents d where id='${id}' returning id`).split('\n')[0]
  const sure = clone(src[0], 'who1'); const unsure = clone(src[1], 'who2')
  // one asked before the suggestion existed: its stored answer becomes a suggestion with no new question
  const old = clone(src[0], 'who3'); sql(`update fin_documents set extraction = extraction || '{"company_heal":{"answer":"רוניר","evidence":"לכבוד רוניר","confidence":0.6,"assigned":false}}'::jsonb where id='${old}'`)
  const hashOf = (id) => sql(`select file_hash from fin_documents where id='${id}'`)
  await fetch(`${FAKES}/__who`, { method: 'POST', body: JSON.stringify({ hash: hashOf(src[0]), answer: { recipient_company: 'רוניר', evidence: 'לכבוד: רוניר (בכתב יד)', confidence: 0.95 } }) })
  await fetch(`${FAKES}/__who`, { method: 'POST', body: JSON.stringify({ hash: hashOf(src[1]), answer: { recipient_company: 'רוניר', evidence: 'רו...', confidence: 0.4 } }) })
  const before = (await fetch(`${FAKES}/__log`).then((r) => r.json())).whoCalls || 0
  const whoTok = await login('admin@kurkoos.test', 'Passw0rd!x')   // a fresh token: the run is long
  const t1 = await api(whoTok, { action: 'heal-companies' })
  const row = (id) => sql(`select coalesce(business_id::text,'-')||'|'||coalesce(business_source,'-')||'|'||total_amount::int||'|'||coalesce(extraction->'company_heal'->>'confidence','-')||'|'||(select count(*) from fin_audit where entity_id='${id}' and action='company_from_document')||'|'||(issues::text like '%company_check%') from fin_documents where id='${id}'`)
  const a = row(sure); const b = row(unsure)
  const sugOf = (id) => sql(`select coalesce(suggestions->'business_id'->>'value','-')||'|'||coalesce(suggestions->'business_id'->>'reason','-')||'|'||coalesce(business_id::text,'-') from fin_documents where id='${id}'`)
  const bs = sugOf(unsure); const os = sugOf(old)
  const mid = (await fetch(`${FAKES}/__log`).then((r) => r.json())).whoCalls || 0
  await api(whoTok, { action: 'heal-companies' })
  const fl = await fetch(`${FAKES}/__log`).then((r) => r.json())
  const askedAgain = sql(`select count(*) from fin_documents where id in ('${sure}','${unsure}') and extraction->'company_heal' is not null`)
  sql(`delete from fin_audit where entity_id in ('${sure}','${unsure}','${old}'); delete from fin_documents where id in ('${sure}','${unsure}','${old}')`)
  record('WHO', 'מסמך בלי חברה: המערכת שואלת לבד למי הוא מיועד', 'מסמך שמחכה בלי חברה ועליו כתוב "לכבוד רוניר" (גם בכתב יד) משויך לרוניר לבד, עם הערה לבדוק ורישום ביומן; סכום שאדם תיקן לא משתנה; חברה שנקראה מהמסמך (מ-50%) נכנסת לשדה עם הערה לבדוק, גם במסמך שנשאל לפני כן ובלי שאלה חדשה; תשובה חלשה יותר רק מציעה בקצרה; כל מסמך נשאל פעם אחת; השאלה כוללת את רשימת החברות',
    `בטוח: ${a}; לא בטוח: ${b}; הצעה: ${bs}; שנשאל קודם: ${os}; שאלות בסבב: ${mid - before}; בסבב השני: ${(fl.whoCalls || 0) - mid}; סומנו: ${askedAgain}; בלי רשימה: ${fl.whoUnlisted || 0}; סבב: ${t1.status} ${JSON.stringify(t1.data)}`,
    a === `${ronir}|auto_likely|4321|0.95|1|true` && b.startsWith('-|-|4321|0.4|0|') && mid - before >= 2 && (fl.whoCalls || 0) - mid <= 4 && askedAgain === '2' && bs === `${ronir}|כתוב "רו..."|-` && os === `${ronir}|כתוב "לכבוד רוניר"|${ronir}` && !(fl.whoUnlisted || 0))
}

// INTAKE: what gets in from mail. The night of 2026-11-14 one unsolicited email (an investment offer with seven PDFs)
// opened two documents that "waited for confirmation" and were copied to Drive. The rule now: a file becomes a document
// only on positive evidence that it is an expense document.
//   A. the same kind of email: one file a sure "no", one a hesitant "no", one a hesitant "yes" → nothing gets in
//   B. a single file with a hesitant "yes" → waits for a person, is NOT queued for Drive; "yes, read it" makes it an invoice
//   C. a file named like an invoice whose full reading says "a purchase order, not sure" → skipped, not kept "for review"
{
  const mk = async (html) => { await page.setContent(`<div style="font:16px sans-serif;padding:40px">${html}</div>`); return page.pdf({ format: 'A4' }) }
  const files = {
    'NG_Overview_Tier_1.pdf': await mk('<h1>150-Acre Portfolio Overview</h1><p>Confidential investor summary</p>'),
    '3. NG_3_Acre_635K_Investor_Land_Valuation.pdf': await mk('<h1>Investor Land Valuation</h1><p>3 acres, appraised at $635,000</p>'),
    '4.NG_50K_First_Domino_635K_Closing.pdf': await mk('<h1>First Domino</h1><p>$50,000 bridge financing toward a $635,000 closing</p>'),
    'scan_7741.pdf': await mk('<div dir="rtl"><h1>נגריית האלון</h1><p>חשבונית מס 7741</p><p>ארונות למשרד</p><p>סה״כ לתשלום 2,360.00</p></div>'),
    'חשבונית_הזמנה_55.pdf': await mk('<div dir="rtl"><h1>הזמנת רכש 55</h1><p>ברזל לאתר</p><p>סה״כ 9,000</p></div>'),
  }
  for (const [n, b] of Object.entries(files)) fs.writeFileSync(`${FIX}/${n}`, b)
  const hashOf = (b) => crypto.createHash('sha256').update(b).digest('hex')
  const fx = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8'))
  const saved = JSON.stringify(fx)
  const base = fx.answers[Object.keys(fx.answers)[0]]
  const ans = (o) => ({ ...base, supplier_vat_id: '', customer_name: '', customer_vat_id: '', category: 'אחר', vat_rate: 18, ...o })
  const no = (o) => ans({ is_financial_document: false, document_class: 'other', doc_type: 'other', supplier_name: '', doc_number: '', amount_before_vat: null, vat_amount: null, total_amount: null, ...o })
  fx.answers[hashOf(files['NG_Overview_Tier_1.pdf'])] = no({ document_class: 'marketing', relevance_confidence: 0.96 })
  fx.answers[hashOf(files['3. NG_3_Acre_635K_Investor_Land_Valuation.pdf'])] = no({ relevance_confidence: 0.6 })                                   // a hesitant no
  fx.answers[hashOf(files['4.NG_50K_First_Domino_635K_Closing.pdf'])] = no({ is_financial_document: true, relevance_confidence: 0.5 })            // a hesitant yes
  fx.answers[hashOf(files['scan_7741.pdf'])] = ans({ is_financial_document: true, document_class: 'tax_invoice', relevance_confidence: 0.5, supplier_name: 'נגריית האלון', doc_number: '7741', issue_date: new Date().toISOString().slice(0, 10), amount_before_vat: 2000, vat_amount: 360, total_amount: 2360, description: 'ארונות למשרד' })
  fx.answers[hashOf(files['חשבונית_הזמנה_55.pdf'])] = no({ document_class: 'purchase_order', doc_type: 'other', relevance_confidence: 0.6, supplier_name: 'ברזל הדרום', total_amount: 9000 })
  const when = (h) => new Date(Date.now() - h * 3600_000).toISOString()
  fx.mailboxes['invoices@kurkoos.test'].messages.push(
    { id: 'm30', date: when(3), subject: 'Confidential Land Investment Opportunity | $50K Bridge Financing', from: 'Nick Sample <nick@invest.test>', text: 'Dear Sir, a confidential opportunity.', files: ['NG_Overview_Tier_1.pdf', '3. NG_3_Acre_635K_Investor_Land_Valuation.pdf', '4.NG_50K_First_Domino_635K_Closing.pdf'] },
    { id: 'm31', date: when(2), subject: 'מסמך מצורף', from: 'דן <dan@alon.test>', text: 'מצורף', files: ['scan_7741.pdf'] },
    { id: 'm32', date: when(1), subject: 'מסמך', from: 'רכש <orders@south.test>', text: 'מצורף', files: ['חשבונית_הזמנה_55.pdf'] })
  fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx, null, 1))
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x')
  const boxId = sql("select id from fin_mailboxes where email='invoices@kurkoos.test'")
  await api(tok, { action: 'sync', mailbox_id: boxId })
  const inA = sql("select count(*) from fin_documents where email_message_id='m30'")
  const skA = sql("select coalesce(string_agg(left(file_name, 12)||'='||left(reason, 80), ' | ' order by file_name), '') from fin_skipped where email_subject like 'Confidential Land%'")
  const docB = sql("select id||'|'||status||'|'||doc_type||'|'||(issues::text like '%needs_confirmation%') from fin_documents where email_message_id='m31'").split('|')
  const inC = sql("select count(*) from fin_documents where email_message_id='m32'")
  const skC = sql("select coalesce(max(document_class||': '||reason), '') from fin_skipped where file_name='חשבונית_הזמנה_55.pdf'")
  // the cloud agent runs: the waiting document must not be queued or uploaded
  const tgt = sql("select coalesce((select id::text from fin_cloud_targets where provider='gdrive' and status='active' order by created_at limit 1), '')")
  if (tgt) { await api(tok, { action: 'drive-reconcile', target_id: tgt }); await api(tok, { action: 'drive-run', target_id: tgt }) }
  const queuedB = docB[0] ? sql(`select count(*) from fin_drive_files where document_id='${docB[0]}'`) : '?'
  const eligB = docB[0] ? sql(`select public.fin_drive_eligible(status, doc_type, file_mime, file_path) from fin_documents where id='${docB[0]}'`) : '?'
  await go(`/documents/${docB[0]}`); await page.waitForTimeout(900)
  const askText = await page.locator('.fin-panel__confirm').innerText().catch(() => '')
  const askShot = await shot('119-intake-waits')
  // a person says "yes, it is an invoice": now it is read and becomes an invoice like any other
  await page.locator('.fin-panel__confirm').getByRole('button', { name: /כן, זו חשבונית/ }).click().catch(() => {})
  let after = ''
  for (let i = 0; i < 30 && !/נגריית האלון/.test(after); i++) { await page.waitForTimeout(500); after = sql(`select coalesce(supplier_name,'-')||'|'||doc_type||'|'||(issues::text like '%needs_confirmation%')||'|'||public.fin_drive_eligible(status, doc_type, file_mime, file_path) from fin_documents where id='${docB[0]}'`) }
  fs.writeFileSync(`${FIX}/fixtures.json`, saved)
  const runLog = sql("select coalesce((select details->>'conductor' from fin_agent_runs where agent='collector' and details ? 'conductor' order by started_at desc limit 1), '')")
  record('INTAKE', 'מה נכנס מהמייל: רק מסמך שיש ראיה שהוא חשבונית או קבלה', 'מייל של הצעת השקעה עם שלושה קבצים (לא בטוח, נוטה ללא, נוטה לכן): אף קובץ לא נהיה מסמך וכולם ברשימת הדילוגים עם סיבה; קובץ יחיד שהמערכת מהססת לגביו ממתין לאישור של אדם, לא נכנס לתור של Drive ולא מועלה, ואחרי "כן, זו חשבונית" נקרא ונהיה חשבונית; קובץ בשם של חשבונית שהקריאה המלאה אומרת שהוא הזמנת רכש מדולג',
    `מייל ההשקעה: ${inA} מסמכים, דולגו: ${skA}; קובץ יחיד: ${docB.slice(1).join(',')}, מתאים ל-Drive: ${eligB}, שורות בתור: ${queuedB}${tgt ? '' : ' (אין חיבור פעיל)'}; במסך: "${askText.replace(/\s+/g, ' ').slice(0, 60)}"; אחרי אישור: ${after}; הזמנת רכש: ${inC} מסמכים, ${skC}; ריצה: ${runLog}`,
    inA === '0' && (skA.match(/=/g) || []).length === 3 && /שאר הקבצים במייל/.test(skA) && /כנראה/.test(skA)
      && docB[1] === 'review' && docB[2] === 'other' && docB[3] === 'true' && eligB === 'f' && queuedB === '0' && /האם זו חשבונית או קבלה/.test(askText)
      && /^נגריית האלון\|invoice\|false\|true$/.test(after) && inC === '0' && /purchase_order/.test(skC) && /skipped_with_email/.test(runLog),
    [askShot])
}

// REPORT2: the merged report screen, the things that make it quick: the pencil opens the document over the report and an
// approval there lets it in at once; documents of two companies give "a sheet per company" and the Excel has a tab for
// each; the large calendar picks a range in two taps. And on the documents screen, the marked documents print in one job.
{
  sql(`delete from fin_documents where supplier_name like 'ZZ-R2%'`)
  const [b1, b2] = sql('select string_agg(id::text, \',\' order by sort) from (select id, sort from fin_businesses order by sort limit 2) x').split(',')
  const day = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10)
  const mk = (name, o) => sql(`insert into fin_documents (status, source, supplier_name, supplier_vat_id, doc_type, doc_number, currency, issue_date, business_id, category, amount_before_vat, vat_amount, total_amount, confidence, file_path, file_name, file_mime) values ('${o.status || 'approved'}','upload','${name}','514000017','invoice','${o.num}','ILS','${day}','${o.biz}','חומרי בניין', 100, 18, 118, 0.95, ${o.file ? `'${o.file}'` : 'null'}, ${o.file ? `'${o.file.split('/').pop()}'` : 'null'}, ${o.file ? `'${o.mime}'` : 'null'}) returning id`).split('\n')[0]
  const files = sql("select string_agg(file_path||'|'||file_mime, ',') from (select file_path, file_mime from fin_documents where file_path is not null and file_mime in ('application/pdf','image/png','image/jpeg') and supplier_name not like 'ZZ-%' order by created_at limit 2) x").split(',').map((x) => x.split('|'))
  const A = mk('ZZ-R2 ראשון', { num: 'R2-1', biz: b1, file: files[0]?.[0], mime: files[0]?.[1] })
  const B = mk('ZZ-R2 שני', { num: 'R2-2', biz: b2, file: files[1]?.[0], mime: files[1]?.[1] })
  const W = mk('ZZ-R2 ממתין', { num: 'R2-3', biz: b1, status: 'review' })
  // a document is approved by a person (the database refuses an insert that says "approved" by itself)
  const tokR2 = await login('admin@kurkoos.test', 'Passw0rd!x')   // a fresh login: the one from the start of the run has expired
  for (const id of [A, B]) await rest(`fin_documents?id=eq.${id}`, tokR2, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'approved' }) })
  await page.setViewportSize({ width: 1440, height: 900 })
  await go('/report'); await page.waitForSelector('.fin-rep__when', { timeout: 15000 })
  // the large calendar: a range in two taps
  await page.locator('.fin-rep__period--range .fin-datechip__main').click(); await page.waitForSelector('.fin-cal')
  const dayBox = await page.locator(`.fin-cal__day[data-date="${day}"]`).boundingBox()
  await page.locator(`.fin-cal__day[data-date="${day}"]`).click(); await page.locator(`.fin-cal__day[data-date="${day}"]`).click()
  const calShot = await shot('139b-report-calendar')
  await page.getByRole('button', { name: 'החל', exact: true }).click(); await page.waitForTimeout(400)
  await page.fill('.fin-rep__search input', 'ZZ-R2'); await page.waitForTimeout(500)
  const before = await page.locator('.fin-rep__list > li:not(.fin-rep__month)').count()
  const split = await page.locator('.fin-rep__split').count()
  // the pencil: the document opens over the report, approved there, it joins the list
  await page.locator('.fin-rep__ready').getByRole('button', { name: /לבדיקה ואישור/ }).click(); await page.waitForSelector('.fin-panel', { timeout: 10000 })
  const panelFor = await page.locator('.fin-panel').innerText().catch(() => '')
  await rest(`fin_documents?id=eq.${W}`, tokR2, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'approved' }) })
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('fin:docs-changed', { detail: {} })))
  await page.reload(); await page.waitForSelector('.fin-rep__when')
  await page.locator('.fin-rep__period', { hasText: 'כל התקופות' }).click(); await page.fill('.fin-rep__search input', 'ZZ-R2'); await page.waitForTimeout(600)
  const after = await page.locator('.fin-rep__list > li:not(.fin-rep__month)').count()
  const pencils = await page.locator('.fin-rep__edit').count()
  const repShot = await shot('139c-report-merged')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /הפקת דוח/ }).click()])
  const xl = `${OUT}/report-by-company.xlsx`; await dl.saveAs(xl)
  const tabs = [...execSync(`unzip -p ${xl} xl/workbook.xml`, { encoding: 'utf8' }).matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1])
  const names = sql(`select string_agg(name, '|' order by sort) from (select name, sort from fin_businesses where id in ('${b1}','${b2}')) x`).split('|')
  // bulk print on the documents screen: one print job, every page of the two files
  await go('/documents'); await page.fill('input[type=search], .fin-search input', 'ZZ-R2').catch(() => {}); await page.waitForTimeout(900)
  for (const r of await page.locator('tbody tr input[type=checkbox]').all()) await r.check()
  await page.locator('.fin-bulk').getByRole('button', { name: /הדפסת/ }).click()
  let frame = null
  for (let i = 0; i < 40 && !frame; i++) { await page.waitForTimeout(500); frame = await page.evaluate(() => { const f = [...document.querySelectorAll('iframe[srcdoc]')].pop(); return f && /הדפסת מסמכים/.test(f.srcdoc) ? { imgs: (f.srcdoc.match(/<img /g) || []).length, breaks: /break-after:page/.test(f.srcdoc) } : null }) }
  const printNote = await page.locator('.fin-note, [role="status"]').filter({ hasText: 'חלון ההדפסה' }).first().innerText().catch(() => '')
  const printLog = sql("select count(*) from fin_audit where action='printed'")
  sql(`delete from fin_documents where supplier_name like 'ZZ-R2%'`)
  record('REPORT2', 'דוח ושליחה לרו״ח: עיפרון, גיליון לכל חברה, לוח שנה גדול; הדפסה מרובה', 'לוח שנה עם ימים בגודל 42px ומעלה וטווח בשתי לחיצות; מסמך שממתין נפתח מעל הדוח ("לבדיקה ואישור"), ואחרי אישור נכנס (2 → 3); עיפרון בכל שורה; שתי חברות → "גיליון לכל חברה" וגיליון בשם כל חברה ב-Excel; במסמכים: שני מסמכים מסומנים → "הדפסה" פותחת עבודת הדפסה אחת עם כל העמודים, נרשם ביומן',
    `יום בלוח: ${dayBox ? Math.round(dayBox.height) : '?'}px; לפני: ${before}, אחרי אישור: ${after}; עפרונות: ${pencils}; חלונית: ${/ZZ-R2 ממתין/.test(panelFor)}; גיליון לכל חברה: ${split}; גיליונות: ${tabs.join(' | ')}; הדפסה: ${JSON.stringify(frame)}, "${printNote.slice(0, 50)}", ביומן ${printLog}`,
    dayBox && dayBox.height >= 42 && before === 2 && after === 3 && pencils === 3 && /ZZ-R2 ממתין/.test(panelFor) && split === 1 && names.every((nm) => tabs.some((t) => nm.startsWith(t.replace(/&quot;/g, '"').slice(0, 20)))) && tabs.length >= 6
      && frame && frame.imgs >= 2 && frame.breaks && Number(printLog) >= 1, [calShot, repShot])
}

// SCANLIST: several connected accounts read as a table: one line per account (status, documents, waiting, not processed),
// a click opens that account's card (one at a time), "חיבור חשבון נוסף" leads to connecting another, and a phone has no
// sideways scroll.
{
  await page.setViewportSize({ width: 1440, height: 900 })
  await go('/scans'); await page.waitForSelector('.fin-scanlist', { timeout: 15000 })
  const boxes = Number(sql("select count(*) from fin_mailboxes where status <> 'revoked'"))
  const lines = await page.locator('.fin-scanrow').count()
  const cardsClosed = await page.locator('.fin-scan').count()
  await page.locator('.fin-scanrow').first().click(); await page.waitForTimeout(300)
  const oneOpen = await page.locator('.fin-scan').count()
  await page.locator('.fin-scanrow').nth(1).click(); await page.waitForTimeout(300)
  const stillOne = await page.locator('.fin-scan').count()
  const expanded = await page.locator('.fin-scanrow[aria-expanded="true"]').count()
  const listShot = await shot('139d-scan-accounts')
  await page.getByRole('button', { name: 'חיבור חשבון נוסף' }).click(); await page.waitForTimeout(500)
  const to = new URL(page.url()).pathname.replace('/admin/finance', '')
  await page.setViewportSize({ width: 390, height: 844 }); await go('/scans'); await page.waitForSelector('.fin-scanlist')
  const phoneOv = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await page.setViewportSize({ width: 1440, height: 900 })
  record('SCANLIST', 'ניהול סריקות עם כמה חשבונות', 'שורה לכל חשבון מחובר, הכרטיסים סגורים; לחיצה פותחת כרטיס אחד בכל פעם; "חיבור חשבון נוסף" מוביל לחשבונות האימייל; בטלפון אין גלילה לצד',
    `חשבונות: ${boxes}, שורות: ${lines}; כרטיסים פתוחים: ${cardsClosed} → ${oneOpen} → ${stillOne} (מורחבים ${expanded}); חיבור: ${to}; טלפון: ${phoneOv}`,
    lines === boxes && lines > 1 && cardsClosed === 0 && oneOpen === 1 && stillOne === 1 && expanded === 1 && to === '/mailboxes' && phoneOv <= 0, [listShot])
}

// PERIOD: "ready for the accountant" is the current VAT reporting period (two months: November–December, January–February…),
// not every approved document ever. The tab, its count, the home tile and the menu badge agree; an approved document of
// an earlier period is not lost: a note counts it and one tap shows that period.
{
  sql(`delete from fin_documents where supplier_name like 'ZZ-PER%'`)
  const p = nowPeriod(); const prev = fmt.reportPeriod(p.kind, -1)
  const tokP = await login('admin@kurkoos.test', 'Passw0rd!x')
  const mk = (name, day) => sql(`insert into fin_documents (status, source, supplier_name, doc_type, doc_number, currency, issue_date, total_amount, amount_before_vat, vat_amount) values ('review','upload','${name}','invoice','${name.slice(-2)}','ILS','${day}', 118, 100, 18) returning id`).split('\n')[0]
  const nowId = mk('ZZ-PER עכשיו-1', p.from); const oldId = mk('ZZ-PER קודם-2', prev.from)
  for (const id of [nowId, oldId]) await rest(`fin_documents?id=eq.${id}`, tokP, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'approved' }) })
  const want = Number(sql(`select count(*) from fin_documents where status='approved' and exported_at is null and ${inNowPeriod()}`))
  await page.setViewportSize({ width: 1440, height: 900 })
  await go('/documents?status=approved'); await page.waitForSelector('.fin-periodbar', { timeout: 15000 })
  const label = (await page.locator('.fin-periodbar__nav strong').innerText()).trim()
  const tabCount = Number((await page.locator('.fin-tab', { hasText: 'מוכנים לרו״ח' }).locator('em').innerText()).trim())
  const hasNow = await page.locator('tbody tr', { hasText: 'ZZ-PER עכשיו' }).count()
  const hasOld = await page.locator('tbody tr', { hasText: 'ZZ-PER קודם' }).count()
  const older = await page.locator('.fin-periodbar__older').innerText().catch(() => '')
  const perShot = await shot('139e-ready-period')
  await page.locator('.fin-periodbar__older').getByRole('button', { name: 'הצגה' }).click(); await page.waitForTimeout(500)
  const prevLabel = (await page.locator('.fin-periodbar__nav strong').innerText()).trim()
  const oldShown = await page.locator('tbody tr', { hasText: 'ZZ-PER קודם' }).count()
  const badge = Number(await page.locator('.fin__nav-item', { hasText: 'דוח ושליחה לרו״ח' }).locator('.fin__badge').innerText().catch(() => '0'))
  await go('/today'); await page.waitForSelector('.fin-tile[data-k="ready"]', { timeout: 10000 }).catch(() => {})
  const tile = Number((await page.locator('.fin-tile[data-k="ready"] .fin-tile__value').innerText().catch(() => '-1')).trim())
  sql(`delete from fin_documents where supplier_name like 'ZZ-PER%'`)
  record('PERIOD', '"מוכנים לרו״ח" לפי תקופת הדיווח', `התקופה: ${p.label}; בלשונית רק המסמך מהתקופה; המספר בלשונית, בתפריט ובמרכז הבקרה = המאושרים של התקופה; הודעה על מאושר מתקופה קודמת ו"הצגה" עוברת ל${prev.label}`,
    `תווית: ${label}; בלשונית: עכשיו ${hasNow}, קודם ${hasOld}; ספירה: לשונית ${tabCount}, תפריט ${badge}, מרכז בקרה ${tile}, במסד ${want}; הודעה: "${older.replace(/\s+/g, ' ').slice(0, 70)}"; אחרי "הצגה": ${prevLabel}, ${oldShown}`,
    label === p.label && hasNow === 1 && hasOld === 0 && tabCount === want && badge === want && tile === want && /מתקופה קודמת|מתקופות קודמות/.test(older) && prevLabel === prev.label && oldShown === 1, [perShot])
}

// MANUALDUP: a document uploaded by hand during the day must not come in again with the night's mail scan. The same
// receipt (another file: the supplier's email copy) with its number written differently ("02/130603" on the paper,
// "130603" in the email) joins the document already there as an attachment: no second document, nothing in the lists,
// its fingerprint skipped next time. The very same file is skipped before it is read. Another receipt of the same
// supplier and sum with another number is a new document (two coffees on one day are two purchases).
{
  const mk = async (html) => { await page.setContent(`<div dir="rtl" style="font:16px sans-serif;padding:40px">${html}</div>`); return page.pdf({ format: 'A4' }) }
  const today = new Date().toISOString().slice(0, 10)
  const tag = String(Date.now()).slice(-6)
  const files = {
    [`coffee-order-${tag}.pdf`]: await mk(`<h1>המרכז הארצי לקפה</h1><p>הזמנה 02/130603</p><p>סה״כ 310.00</p><p>${tag}</p>`),
    [`invoice-130603-${tag}.pdf`]: await mk(`<h1>המרכז הארצי לקפה בע״מ</h1><p>חשבונית מס קבלה 130603</p><p>לתשלום 310.00 ₪</p><p>${tag}</p>`),
    [`invoice-130604-${tag}.pdf`]: await mk(`<h1>המרכז הארצי לקפה בע״מ</h1><p>חשבונית מס קבלה 130604</p><p>לתשלום 310.00 ₪</p><p>${tag}</p>`),
  }
  const [manualName, mailName, otherName] = Object.keys(files)
  for (const [n, b] of Object.entries(files)) fs.writeFileSync(`${FIX}/${n}`, b)
  const hashOf = (b) => crypto.createHash('sha256').update(b).digest('hex')
  const fx = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8'))
  const saved = JSON.stringify(fx)
  const base = fx.answers[Object.keys(fx.answers)[0]]
  const vatId = '302572714'
  const ans = (o) => ({ ...base, is_financial_document: true, document_class: 'tax_invoice_receipt', relevance_confidence: 0.97, doc_type: 'invoice_receipt', supplier_name: 'המרכז הארצי לקפה', supplier_vat_id: vatId, customer_name: '', customer_vat_id: '', category: 'כיבוד', vat_rate: 18, issue_date: today, amount_before_vat: 262.71, vat_amount: 47.29, total_amount: 310, description: 'קפה למשרד', ...o })
  fx.answers[hashOf(files[manualName])] = ans({ doc_number: '02/130603' })
  fx.answers[hashOf(files[mailName])] = ans({ doc_number: '130603' })
  fx.answers[hashOf(files[otherName])] = ans({ doc_number: '130604' })
  const when = (h) => new Date(Date.now() - h * 3600_000).toISOString()
  fx.mailboxes['invoices@kurkoos.test'].messages.push(
    { id: `md1-${tag}`, date: when(0.3), subject: 'חשבונית מס קבלה 130603', from: 'המרכז הארצי לקפה <billing@coffee.test>', text: 'מצורפת חשבונית', files: [mailName] },
    { id: `md2-${tag}`, date: when(0.2), subject: 'ההזמנה שלכם', from: 'המרכז הארצי לקפה <billing@coffee.test>', text: 'מצורף', files: [manualName] },
    { id: `md3-${tag}`, date: when(0.1), subject: 'חשבונית מס קבלה 130604', from: 'המרכז הארצי לקפה <billing@coffee.test>', text: 'מצורפת חשבונית', files: [otherName] })
  // by day: the paper uploaded by hand (the mail does not exist yet in the box's view: the fixtures are written after)
  await page.setViewportSize({ width: 1440, height: 900 })
  await go('/documents')
  await page.getByRole('button', { name: 'הוספת מסמכים' }).click()
  fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx, null, 1))
  await page.locator('[data-testid=upload-input]').setInputFiles(`${FIX}/${manualName}`)
  let manual = ''
  for (let i = 0; i < 40 && !/^review/.test(manual); i++) { await page.waitForTimeout(500); manual = sql(`select status||'|'||coalesce(doc_number,'')||'|'||id from fin_documents where file_name='${manualName}'`) }
  const manualId = manual.split('|')[2]
  // by night: the mail scan
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x')
  const boxId = sql("select id from fin_mailboxes where email='invoices@kurkoos.test'")
  await api(tok, { action: 'sync', mailbox_id: boxId })
  const fromMail = sql(`select count(*) from fin_documents where email_message_id='md1-${tag}'`)
  const sameFile = sql(`select count(*) from fin_documents where email_message_id='md2-${tag}'`)
  const other = sql(`select coalesce(max(status||'|'||doc_number), '') from fin_documents where email_message_id='md3-${tag}'`)
  const attached = manualId ? sql(`select count(*) from fin_document_attachments where document_id='${manualId}' and note like 'אותו מסמך הגיע גם במייל%'`) : '?'
  const skipped = sql(`select count(*) from fin_skipped where file_name='${mailName}' and document_class='duplicate'`)
  const logged = manualId ? sql(`select count(*) from fin_audit where entity_id='${manualId}' and action='duplicate_absorbed'`) : '?'
  const docsOfSupplier = sql(`select count(*) from fin_documents where supplier_vat_id='${vatId}' and status not in ('rejected','archived') and (file_name like '%${tag}%')`)
  // the next scan sees the same email again: nothing is read, nothing is added
  await api(tok, { action: 'sync', mailbox_id: boxId })
  const docsAfter = sql(`select count(*) from fin_documents where supplier_vat_id='${vatId}' and status not in ('rejected','archived') and (file_name like '%${tag}%')`)
  const attachedAfter = manualId ? sql(`select count(*) from fin_document_attachments where document_id='${manualId}' and note like 'אותו מסמך הגיע גם במייל%'`) : '?'
  // the email from the screenshot (2026-11-18): no file, only "לצפייה במסמך לחץ כאן". (a) the link opens a viewer page
  // with the very file uploaded by hand inside it: the file is fetched, found to be the same, nothing comes in.
  // (b) the link is dead, the email names the number without the prefix and with no sum: it joins the document.
  const fx2 = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8'))
  fx2.textAnswers = { ...(fx2.textAnswers || {}), [`ריווחית-${tag}`]: ans({ document_class: 'tax_invoice_receipt', doc_type: 'invoice_receipt', supplier_vat_id: '', doc_number: '130603', issue_date: null, amount_before_vat: null, vat_amount: null, total_amount: null }) }
  const mailBody = (href) => `<div dir="rtl"><p>שלום אפיק הנחל בע״מ,</p><p>מצורף לדואר אלקטרוני זה קישור למסמך חשבונית מס קבלה מספר 130603</p><a href="${href}" style="background:#f90;color:#fff;padding:8px">לצפייה במסמך לחץ כאן</a><p>בכבוד רב, המרכז הארצי לקפה</p><p>ריווחית-${tag}</p></div>`
  fx2.mailboxes['invoices@kurkoos.test'].messages.push(
    { id: `md4-${tag}`, date: when(0.05), subject: 'המרכז הארצי לקפה - חשבונית מס קבלה מספר 130603', from: 'המרכז הארצי לקפה <docs@rivhit.test>', text: '', html: mailBody(`${FAKES}/viewer/${encodeURIComponent(manualName)}`), files: [] },
    { id: `md5-${tag}`, date: when(0.04), subject: 'המרכז הארצי לקפה - חשבונית מס קבלה מספר 130603 (תזכורת)', from: 'המרכז הארצי לקפה <docs@rivhit.test>', text: '', html: mailBody(`${FAKES}/gone-${tag}.pdf`), files: [] })
  fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx2, null, 1))
  await api(tok, { action: 'sync', mailbox_id: boxId })
  const viaLink = sql(`select count(*) from fin_documents where email_message_id='md4-${tag}'`)
  const deadLink = sql(`select count(*) from fin_documents where email_message_id='md5-${tag}'`)
  const joinedAll = manualId ? sql(`select count(*) from fin_document_attachments where document_id='${manualId}' and note like 'אותו מסמך הגיע גם במייל%'`) : '?'
  // the night sweep: an email document that came in before this rule (the one in the screenshot) joins the original
  process.env.SUPABASE_URL = SB; process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE
  const pl = await import('../../server/finance/pipeline.js'); const dbm2 = await import('../../server/finance/db.js')
  await dbm2.upload(`e2e/old-link-${tag}.html`, Buffer.from(mailBody('https://x.example/doc')), 'text/html')
  const supId = sql(`select coalesce(supplier_id::text, '') from fin_documents where id='${manualId}'`)
  const oldId = sql(`insert into fin_documents (status, source, supplier_name, supplier_id, doc_type, currency, doc_number, file_path, file_name, file_mime, file_size, file_hash, email_from) values ('review','gmail','המרכז הארצי לקפה',${supId ? `'${supId}'` : 'null'},'invoice_receipt','ILS','130603','e2e/old-link-${tag}.html','old.html','text/html',300,'oldlink${tag}','docs@rivhit.test') returning id`).split('\n')[0]
  const swept = await pl.sweepEmailDuplicates()
  const oldLeft = sql(`select count(*) from fin_documents where id='${oldId}'`)
  const joinedSweep = manualId ? sql(`select count(*) from fin_document_attachments where document_id='${manualId}' and note like 'אותו מסמך הגיע גם במייל%'`) : '?'
  // the panel of the hand-uploaded document shows the email copy among its attachments
  await go(`/documents/${manualId}`); await page.waitForTimeout(1200)
  await page.locator('.fin-attach').scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(600)
  const panelText = await page.locator('.fin-attach').innerText().catch(() => '')
  const panelShot = await shot('119k-manual-dup-absorbed')
  fs.writeFileSync(`${FIX}/fixtures.json`, saved)
  // the scenario leaves the system as it found it (later scenarios pick "the newest documents")
  sql(`delete from fin_documents where file_name like '%${tag}%' or email_message_id like 'md_-${tag}'`)
  record('MANUALDUP', 'מסמך שהועלה ידנית לא נכנס שוב בסריקת הלילה', 'מייל שרק מקשר למסמך ("לצפייה במסמך לחץ כאן"): המסמך עצמו מורד מהקישור (גם מתוך עמוד צפייה) ונמצא זהה, לא נוצר כלום; קישור מת ובלי סכום: מצורף למסמך הקיים; מסמך כזה שכבר נכנס בעבר מצורף בניקוי הלילה. קבלה שהועלתה ביד ("02/130603"), ובלילה אותה קבלה במייל כקובץ אחר עם המספר "130603": לא נוצר מסמך שני, הקובץ מהמייל מצורף למסמך הקיים, טביעת האצבע שלו ברשימת הדילוגים והשינוי ביומן; אותו קובץ בדיוק במייל מדולג לפני קריאה; סריקה נוספת לא מוסיפה כלום; קבלה אחרת של אותו ספק ואותו סכום עם מספר אחר נכנסת כמסמך חדש',
    `ידני: ${manual.split('|').slice(0, 2).join(',')}; מהמייל (קובץ אחר): ${fromMail} מסמכים; אותו קובץ: ${sameFile}; צורף: ${attached} (אחרי סריקה נוספת: ${attachedAfter}); דילוג: ${skipped}; ביומן: ${logged}; מספר אחר: ${other || 'אין'}; מסמכים של הספק: ${docsOfSupplier} → ${docsAfter}; מייל עם קישור לעמוד צפייה: ${viaLink} מסמכים; קישור מת בלי סכום: ${deadLink} מסמכים, צורף (סה״כ ${joinedAll}); ניקוי הלילה: ${JSON.stringify(swept)}, נשאר: ${oldLeft}, צורף (סה״כ ${joinedSweep})`,
    /^review\|02\/130603/.test(manual) && fromMail === '0' && sameFile === '0' && attached === '1' && attachedAfter === '1' && skipped === '1' && logged === '1' && /^review\|130604$/.test(other) && docsOfSupplier === '2' && docsAfter === '2' && /הגיע גם במייל/.test(panelText)
      && viaLink === '0' && deadLink === '0' && joinedAll === '2' && swept.joined >= 1 && oldLeft === '0' && joinedSweep === '3',
    [panelShot])
}

// QUICK: a new invoice in a connected mailbox is in the system minutes after it arrives (the 15-minute check), not the
// next morning; the night stays as the double check. Mail already read is not read again (no new reading is paid for).
{
  const tag = String(Date.now()).slice(-6)
  const mk = async (html) => { await page.setContent(`<div dir="rtl" style="font:16px sans-serif;padding:40px">${html}</div>`); return page.pdf({ format: 'A4' }) }
  const name = `quick-${tag}.pdf`; const buf = await mk(`<h1>מוסך השרון</h1><p>חשבונית מס ${tag}</p><p>סה״כ 590.00</p>`)
  fs.writeFileSync(`${FIX}/${name}`, buf)
  const fx = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8')); const saved = JSON.stringify(fx)
  const base = fx.answers[Object.keys(fx.answers)[0]]
  fx.answers[crypto.createHash('sha256').update(buf).digest('hex')] = { ...base, is_financial_document: true, document_class: 'tax_invoice', relevance_confidence: 0.97, doc_type: 'invoice', supplier_name: 'מוסך השרון', supplier_vat_id: '', doc_number: tag, issue_date: new Date().toISOString().slice(0, 10), amount_before_vat: 500, vat_amount: 90, total_amount: 590, category: 'רכב' }
  fx.mailboxes['invoices@kurkoos.test'].messages.push({ id: `mq-${tag}`, date: new Date(Date.now() - 60_000).toISOString(), subject: `חשבונית ${tag}`, from: 'מוסך השרון <office@garage.test>', text: 'מצורפת חשבונית', files: [name] })
  fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx, null, 1))
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x')
  const reads = () => Number(sql('select coalesce(sum(ai_calls), 0) from fin_documents')) + Number(sql('select count(*) from fin_skipped'))
  const readsBefore = reads()
  const t1 = await api(tok, { action: 'tick', collect: true })
  const got = sql(`select count(*)||'|'||coalesce(max(status),'') from fin_documents where email_message_id='mq-${tag}'`)
  const readsMid = reads()
  // the next check: nothing new, nothing read again
  await api(tok, { action: 'tick', collect: true })
  const readsAfter = reads()
  const again = sql(`select count(*) from fin_documents where email_message_id='mq-${tag}'`)
  fs.writeFileSync(`${FIX}/fixtures.json`, saved)
  sql(`delete from fin_documents where email_message_id='mq-${tag}'`)
  record('QUICK', 'חשבונית חדשה בתיבה מחוברת נכנסת תוך דקות', 'בדיקת התיבות (כל 15 דקות) מכניסה חשבונית שהגיעה עכשיו, נקראת ומחכה לבדיקה; בדיקה נוספת לא קוראת שוב מה שכבר נקרא',
    `ריצה: ${JSON.stringify(t1.data?.collect)}; המסמך: ${got}; קריאות: ${readsMid - readsBefore}, בבדיקה הבאה: ${readsAfter - readsMid}; פעמיים: ${again}`,
    /^1\|review$/.test(got) && readsMid - readsBefore >= 1 && readsAfter === readsMid && again === '1' && t1.data?.collect?.imported >= 1)
}

// MAILTHUMB: a receipt that is the body of an email (Meta ads, online services) has no file of its own. It must still
// be seen: as a whole page in the smallest icon (it used to be hidden there), in the hover card and in the control center.
{
  const measure = (m) => { const f = m.querySelector('iframe'); if (!f) return 'none'; const r = m.getBoundingClientRect(); const fr = f.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}|${Math.round(fr.width)}|${f.style.width}|${f.getAttribute('sandbox')}` }
  await page.setViewportSize({ width: 1440, height: 900 })
  await go('/receipts'); await page.waitForTimeout(1500)
  const row = page.locator('.fin-table tbody tr', { hasText: 'פז חברת נפט' }).first()
  await row.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(1500)
  const small = await row.locator('.fin-thumb__mail').evaluate(measure).catch(() => 'none')
  await row.locator('.fin-receipts__pic').hover().catch(() => {}); await page.waitForTimeout(1500)
  const big = await page.locator('.fin-peek__pop .fin-thumb__mail').evaluate(measure).catch(() => 'none')
  const mtShot = await shot('119b-mail-thumb')
  await page.mouse.move(5, 5)
  const hidden = await page.evaluate(() => { const probe = document.createElement('div'); probe.className = 'fin-recent'; probe.innerHTML = '<div class="fin-thumb"><span class="fin-thumb__mail"></span></div>'; document.querySelector('.fin').appendChild(probe); const d = getComputedStyle(probe.querySelector('.fin-thumb__mail')).display; probe.remove(); return d })
  const [sBox, sFrame, sCss, sSand] = small.split('|'); const [bBox, bFrame] = big.split('|')
  record('MAILTHUMB', 'קבלה שהיא גוף של מייל נראית גם באייקון הקטן וגם בריחוף', 'המייל מצויר כעמוד שלם ברוחב 640 ומוקטן לגודל התיבה: באייקון של הרשימה, בכרטיס הריחוף וברשימת "מסמכים אחרונים"; המסגרת סגורה (בלי סקריפטים)',
    `אייקון: ${sBox}, רוחב המסגרת על המסך ${sFrame}, רוחב העמוד ${sCss}, sandbox "${sSand}"; ריחוף: ${bBox}, מסגרת ${bFrame}; ברשימת האחרונים: ${hidden}`,
    /^\d+x\d+$/.test(sBox || '') && Number(sFrame) > 20 && Number(sFrame) <= Number(sBox.split('x')[0]) + 1 && sCss === '640px' && sSand === '' && Number(bFrame) > 300 && Number(bFrame) <= Number((bBox || '0').split('x')[0]) + 1 && hidden !== 'none',
    [mtShot])
}

// HOVERPIC: every list of documents shows the document's small picture, and hovering it opens the large preview, so a
// document can be looked at before it is opened: all documents (table and list), new, pending, VAT, the accountant
// report and Google Drive.
{
  await page.setViewportSize({ width: 1440, height: 900 })
  const seen = []
  const probe = async (label, path, pre) => {
    await go(path); await page.waitForTimeout(1500); if (pre) await pre()
    const pics = page.locator('.fin-docpic'); const n = await pics.count(); let pop = 0
    if (n) { await pics.first().scrollIntoViewIfNeeded().catch(() => {}); await pics.first().hover().catch(() => {}); await page.waitForTimeout(700); pop = await page.locator('.fin-peek__pop .fin-thumb').count() }
    await page.mouse.move(2, 2)
    seen.push(`${label} ${n}/${pop}`)
  }
  await probe('כל המסמכים', '/documents')
  const hpShot = await shot('119c-hover-pic')
  await probe('רשימה', '/documents', async () => { await page.locator('button[title="רשימה"]').click().catch(() => {}); await page.waitForTimeout(600) })
  await page.locator('button[title="טבלה"]').click().catch(() => {}); await page.waitForTimeout(300)   // back to the table, as the later scenarios expect
  await probe('חדשות', '/new'); await probe('ממתינים', '/pending'); await probe('מע״מ', '/vat'); await probe('דוח לרו״ח', '/report', async () => { await page.locator('.fin-rep__period', { hasText: 'כל התקופות' }).click().catch(() => {}); await page.waitForTimeout(800) })
  await probe('Drive', '/drive', async () => { await page.getByRole('button', { name: /כל הקבצים/ }).first().click().catch(() => {}); await page.waitForTimeout(1200) })
  record('HOVERPIC', 'תמונה קטנה של המסמך וריחוף בכל רשימות המסמכים', 'בכל המסמכים, חשבוניות חדשות, ממתינים לבדיקה, מרכז המע״מ, דוח לרואה החשבון ו-Google Drive: בכל שורה תמונה קטנה של המסמך, ובריחוף מעליה נפתחת תצוגה מקדימה גדולה',
    `מסך תמונות/ריחוף: ${seen.join('; ')}`,
    seen.length === 7 && seen.every((x) => /\s[1-9]\d*\/1$/.test(x)), [hpShot])
}

// SCAN: the scan engine on a big mailbox and on invoices@ side by side. 1,502 messages (1,200 of them in one week, i.e.
// three pages of 500), a 503 on listing, a message that fails once and then works, a damaged TIFF, the same invoice that
// already came to invoices@, stop and resume, a message the first pass "missed", and the completeness rule: done only
// when nothing is left; a person can mark a message that cannot be read as checked.
{
  const fx = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8')); const saved = JSON.stringify(fx)
  const now = Date.now(); const DAYMS = 86400_000; const iso = (t) => new Date(t).toISOString()
  fs.writeFileSync(`${FIX}/broken-scan.tif`, Buffer.concat([Buffer.from([0x49, 0x49, 0x2a, 0x00, 0xff, 0xff, 0xff, 0x7f]), crypto.randomBytes(30000)]))
  fx.mailboxes['big@kurkoos.test'] = {
    failListOnce: true,
    failGet: { 'syn-a-17': 4 },
    synthetic: { count: 300, from: iso(now - 100 * DAYMS), to: iso(now - 30 * DAYMS), dense: { count: 1200, from: iso(now - 18 * DAYMS), to: iso(now - 14 * DAYMS) } },
    messages: [
      { id: 'b1', date: iso(now - 40 * DAYMS), subject: 'חשבונית מס 4521 - טמבור', from: 'טמבור <billing@tambour.test>', text: 'מצורפת', files: ['tambour-4521.pdf'] },
      { id: 'b2', date: iso(now - 25 * DAYMS), subject: 'סריקה', from: 'סורק <scanner@kurkoos.test>', text: 'מסמך', files: ['broken-scan.tif'] },
    ],
  }
  fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx, null, 1))
  await fetch(`${FAKES}/__reset`).catch(() => {})
  sql("insert into fin_mailboxes (provider, email, status, connected_by) values ('gmail', 'big@kurkoos.test', 'active', (select user_id from fin_members where email = 'admin@kurkoos.test')) on conflict do nothing")
  sql("insert into fin_mailbox_secrets (mailbox_id, refresh_token) select id, 'rt-big@kurkoos.test' from fin_mailboxes where email = 'big@kurkoos.test' on conflict do nothing")
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x')
  const bigId = sql("select id from fin_mailboxes where email = 'big@kurkoos.test'")
  const invId = sql("select id from fin_mailboxes where email = 'invoices@kurkoos.test'")
  const tambourBefore = sql("select count(*) from fin_documents where file_hash = (select file_hash from fin_documents where file_name = 'tambour-4521.pdf' limit 1)")
  // weeks are counted from this day: the edges nearest the dense days fall 19 and 12 days back, at midnight, so the
  // dense days (18 to 14 back) are inside one week whatever hour the suite runs at
  const fromDay = iso(now - 110 * DAYMS).slice(0, 10)
  const st1 = await api(tok, { action: 'scan-start', mailbox_id: bigId, from: fromDay })
  const st2 = await api(tok, { action: 'scan-start', mailbox_id: invId, from: fromDay })
  const twice = await api(tok, { action: 'scan-start', mailbox_id: bigId, from: fromDay })
  const bigJob = st1.data?.job?.id
  // one small step serves both mailboxes
  const r1 = await api(tok, { action: 'scan-run', max_segments: 2, max_messages: 40 })
  const served = new Set((r1.data?.segments || []).map((x) => x.mailbox)).size
  // stop: a run moves nothing of this mailbox; resume goes on from the same point
  await api(tok, { action: 'scan-control', job_id: bigJob, op: 'pause' })
  const itemsAtPause = sql(`select count(*) from fin_scan_items where mailbox_id = '${bigId}'`)
  await api(tok, { action: 'scan-run', max_segments: 4 })
  const itemsAfterPausedRun = sql(`select count(*) from fin_scan_items where mailbox_id = '${bigId}'`)
  const resumed = await api(tok, { action: 'scan-control', job_id: bigJob, op: 'resume' })
  if (r1.status !== 200 || resumed.status !== 200) throw new Error(`SCAN: scan-run answered ${r1.status}, resume answered ${resumed.status} ${JSON.stringify(resumed.data).slice(0, 200)}`)
  // steps of at most 450 messages: the dense week (3 pages) stops inside a page and resumes from its checkpoint
  let missedPlanted = false; let midPage = 0; let steps = 0
  for (; steps < 60; steps++) {
    const job = sql(`select status || '|' || phase from fin_scan_jobs where id = '${bigJob}'`)
    if (/^(done|incomplete)/.test(job)) break
    if (job.endsWith('|verify') && !missedPlanted) {
      // a message the first pass "did not see": the completeness pass must find it and check it
      sql(`delete from fin_scan_items where mailbox_id = '${bigId}' and message_id = 'syn-d-10'`); sql(`delete from fin_mail_seen where mailbox_id = '${bigId}' and message_id = 'syn-d-10'`)
      missedPlanted = true
    }
    const r = await api(tok, { action: 'scan-run', max_segments: 3, max_messages: 450 })
    if (sql(`select count(*) from fin_scan_segments where job_id = '${bigJob}' and page_token is not null and last_message_id is not null`) !== '0') midPage++
    if (!(r.data?.segments || []).length) sql("update fin_scan_segments set next_try_at = now() where status = 'retry'")   // the retry waits 15 minutes; the test does not
  }
  const jobBefore = sql(`select status || '|' || coalesce(report::text, '') from fin_scan_jobs where id = '${bigJob}'`)
  const dense = sql(`select pages || '|' || listed || '|' || (processed + already) from fin_scan_segments where job_id = '${bigJob}' and phase = 'scan' order by listed desc limit 1`)
  const retried = sql(`select status || '|' || attempts from fin_scan_items where mailbox_id = '${bigId}' and message_id = 'syn-a-17'`)
  const items = sql(`select string_agg(status || ':' || n, ' ') from (select status, count(*) n from fin_scan_items where mailbox_id = '${bigId}' group by 1 order by 1) x`)
  const tambourAfter = sql("select count(*) from fin_documents where file_hash = (select file_hash from fin_documents where file_name = 'tambour-4521.pdf' limit 1)")
  const flog = await fetch(`${FAKES}/__log`).then((r) => r.json())
  // the screen: the scan is not complete until the unreadable file is decided by a person
  await go('/scans'); await page.waitForTimeout(1500)
  if (!(await page.locator('.fin-scan', { hasText: 'big@kurkoos.test' }).count())) await page.locator('.fin-scanrow', { hasText: 'big@kurkoos.test' }).click()
  const card = page.locator('.fin-scan', { hasText: 'big@kurkoos.test' })
  const pillBefore = await card.locator('.fin-pill').first().innerText().catch(() => '')
  await card.getByRole('button', { name: /הודעות שלא עובדו/ }).click(); await page.waitForTimeout(400)
  const scanShot = await shot('119-scan-incomplete')
  await card.getByRole('button', { name: 'סימון כנבדק' }).first().click(); await page.waitForTimeout(1500)
  const pillAfter = await page.locator('.fin-scan', { hasText: 'big@kurkoos.test' }).locator('.fin-pill').first().innerText().catch(() => '')
  const jobAfter = sql(`select status from fin_scan_jobs where id = '${bigJob}'`)
  const invJob = sql(`select status from fin_scan_jobs where id = '${st2.data?.job?.id}'`)
  const scanDoneShot = await shot('120-scan-done')
  const rep = JSON.parse(sql(`select report::text from fin_scan_jobs where id = '${bigJob}'`) || '{}')
  fs.writeFileSync(`${FIX}/fixtures.json`, saved)
  record('SCAN', 'סריקה עם בקרת שלמות: עמודים, עצירה והמשך, שתי תיבות, ניסיון חוזר, השלמה',
    '1,502 הודעות נבדקות כולן (שבוע של יותר מ-1,000 בשלושה עמודים, עם עצירה באמצע עמוד והמשך מאותה נקודה); 503 ברשימה וכשל זמני בהודעה מטופלים בניסיון חוזר; סריקה שנייה לאותה תיבה נחסמת; עצירה עוצרת; שתי תיבות מתקדמות יחד; אותה חשבונית מתיבה שנייה לא נשמרת פעמיים; בקרת השלמות מוצאת הודעה שלא נבדקה; קובץ פגום משאיר "אינה מלאה" עד שאדם מחליט, ואז "הושלמה"',
    `שירת ${served} תיבות; כפולה: ${twice.status}; בעצירה: ${itemsAtPause}→${itemsAfterPausedRun}; צעדים: ${steps}, אמצע עמוד: ${midPage}; שבוע צפוף: ${dense}; ניסיון חוזר: ${retried}; פריטים: ${items}; 503: ${flog.gmail503 || 0}; טמבור: ${tambourBefore}→${tambourAfter}; לפני: ${jobBefore.split('|')[0]} (${pillBefore}); אחרי: ${jobAfter} (${pillAfter}); invoices@: ${invJob}; דוח: נמצאו ${rep.listed}, נבדקו ${rep.checked}, נמצאו בהשלמה ${rep.missed_found}`,
    st1.status === 200 && st2.status === 200 && twice.status === 409 && served === 2 && itemsAtPause === itemsAfterPausedRun && midPage > 0 && /^3\|(\d+)\|\1$/.test(dense) && Number(dense.split('|')[1]) > 1000 && retried === 'done|2'
      && /done:1501/.test(items || '') && (flog.gmail503 || 0) >= 1 && tambourBefore === tambourAfter && /^incomplete/.test(jobBefore) && /אינה מלאה/.test(pillBefore)
      && jobAfter === 'done' && /הושלמה/.test(pillAfter) && invJob === 'done' && rep.listed === 1502 && rep.checked === 1502 && rep.missed_found >= 1,
    [scanShot, scanDoneShot])
}

// dark mode screenshot
await page.goto(`${APP}/documents`); await page.waitForTimeout(500)
await page.getByRole('button', { name: 'מצב כהה' }).click(); await page.waitForTimeout(500)
await shot('27-dark')
await page.getByRole('button', { name: 'מצב בהיר' }).click()

// NIGHT: the night's collection, once at night and once before morning. Every active mailbox gets one pass over its
// last three days through the scan engine (no second pass of its own); a message that was never read is found and
// read; the morning pass is the second look; the history scan stays the headline of the scans screen.
{
  // fresh tokens: the ones from the start of the run expired an hour in
  const tokA = await login('admin@kurkoos.test', 'Passw0rd!x'); const tokE = await login('worker@kurkoos.test', 'W0rker!xx')
  const inv = sql("select id from fin_mailboxes where email='invoices@kurkoos.test'")
  sql("update fin_scan_jobs set status='cancelled' where status in ('queued','running','paused')")
  // a message of the last days that the daily collection is taken to have missed: no trace of it anywhere
  const lost = sql(`select message_id from fin_scan_items where mailbox_id='${inv}' and status='done' and email_date > now() - interval '3 days' order by email_date desc limit 1`)
  if (lost) { sql(`delete from fin_scan_items where mailbox_id='${inv}' and message_id='${lost}'`); sql(`delete from fin_mail_seen where mailbox_id='${inv}' and message_id='${lost}'`) }
  const n1 = await api(tokA, { action: 'scan-night-check' })
  const started = (n1.data.results || []).filter((r) => r.started).length
  const active = sql("select count(*) from fin_mailboxes where status='active'")
  const range = sql(`select (date_to - date_from)::text from fin_scan_jobs where mailbox_id='${inv}' order by created_at desc limit 1`)
  const n2 = await api(tokA, { action: 'scan-night-check' })
  const again = (n2.data.results || []).every((r) => r.started === false)
  for (let i = 0; i < 40; i++) { const r = await api(tokA, { action: 'scan-run', max_segments: 6 }); if (!r.data?.more) break; if (!(r.data?.segments || []).length) sql("update fin_scan_segments set next_try_at = now() where status = 'retry'") }
  const jobEnd = sql(`select status from fin_scan_jobs where mailbox_id='${inv}' order by created_at desc limit 1`)
  const back = lost ? sql(`select count(*) from fin_scan_items where mailbox_id='${inv}' and message_id='${lost}'`) : 'no-recent-message'
  const ov = (await api(tokA, { action: 'scan-overview' })).data.mailboxes?.find((m) => m.mailbox.id === inv) || {}
  const headDays = ov.job ? Math.round((Date.parse(ov.job.date_to) - Date.parse(ov.job.date_from)) / 86400000) : -1
  const phases = sql(`select string_agg(distinct phase, ',') from fin_scan_segments where job_id=(select id from fin_scan_jobs where mailbox_id='${inv}' order by created_at desc limit 1)`)
  const m1 = await api(tokA, { action: 'scan-night-check', pass: 2 })
  for (let i = 0; i < 40; i++) { const r = await api(tokA, { action: 'scan-run', max_segments: 6 }); if (!r.data?.more) break }
  const ov2 = (await api(tokA, { action: 'scan-overview' })).data.mailboxes?.find((m) => m.mailbox.id === inv) || {}
  const empNight = await api(tokE, { action: 'scan-night-check' })
  record('NIGHT', 'בדיקת השלמות הלילית דרך מנוע הסריקה', 'לכל תיבה פעילה נפתח מעבר אחד על שלושת הימים האחרונים (בלי מעבר שני משלו); הפעלה שנייה באמצע לא פותחת כפולה; הודעה שלא נקראה אף פעם נמצאת ונקראת; מעבר הבוקר הוא המבט השני; במסך הסריקות הכותרת נשארת סריקת ההיסטוריה; עובד לא מפעיל',
    `נפתחו: ${started} מתוך ${active} תיבות, טווח ${range} ימים; שנייה: ${again ? 'לא נפתחה' : 'נפתחה'}; סוף: ${jobEnd}; ההודעה שנמחקה חזרה: ${back}; כותרת המסך: סריקה של ${headDays} ימים; שלבים: ${phases}; מעבר לילה: ${JSON.stringify(ov.check || null).slice(0, 120)}; מעבר בוקר: נפתח ${(m1.data.results || []).filter((r) => r.started).length}, pass ${ov2.check?.pass}; עובד: ${empNight.status}`,
    started === Number(active) && started > 0 && range === '3' && again && ['done', 'incomplete'].includes(jobEnd) && (back === '1' || back === 'no-recent-message') && headDays > 7 && !!ov.check && ov.check.pass === 1 && phases === 'scan' && ov2.check?.pass === 2 && empNight.status === 403)
}

// MERGE: two documents are merged by a person. The dialog opens from two checked rows; keeping one closes the other as
// its duplicate and moves a missing detail over; an approved document is never the one that is closed; an employee cannot.
{
  const tokA = await login('admin@kurkoos.test', 'Passw0rd!x'); const tokE = await login('worker@kurkoos.test', 'W0rker!xx')
  await go('/documents')
  const boxes = page.locator('.fin-table tbody tr input[type=checkbox]')
  await boxes.nth(0).check(); await boxes.nth(1).check(); await page.waitForTimeout(300)
  await page.locator('.fin-bulk').getByRole('button', { name: 'מיזוג' }).click(); await page.waitForSelector('.fin-merge__card', { timeout: 10000 }).catch(() => {})
  const cards = await page.locator('.fin-merge__card').count()
  const diffs = await page.locator('.fin-merge__card .is-diff').count()
  const mergeShot = await shot('121-merge-dialog')
  await page.locator('.fin-modal__foot').getByRole('button', { name: 'סגירה' }).click(); await page.waitForTimeout(300)
  await page.locator('.fin-bulk').getByRole('button', { name: 'ביטול' }).click().catch(() => {})
  const [keepId, dropId] = sql("select string_agg(id::text, ',') from (select id from fin_documents where status='review' and project_id is null order by created_at desc limit 2) x").split(',')
  const projId = sql('select id from fin_projects order by created_at limit 1')
  sql(`update fin_documents set project_id='${projId}', business_id=(select business_id from fin_projects where id='${projId}') where id='${dropId}'`)
  const approvedId = sql("select id from fin_documents where status in ('approved','sent') limit 1")
  const emp = await api(tokE, { action: 'merge-docs', keep_id: keepId, drop_id: dropId })
  const same = await api(tokA, { action: 'merge-docs', keep_id: keepId, drop_id: keepId })
  const lockedDrop = approvedId ? await api(tokA, { action: 'merge-docs', keep_id: keepId, drop_id: approvedId }) : { status: 409 }
  const done = await api(tokA, { action: 'merge-docs', keep_id: keepId, drop_id: dropId })
  const after = sql(`select (select status||'|'||duplicate_state||'|'||(duplicate_of='${keepId}') from fin_documents where id='${dropId}')||' ; '||(select status||'|'||(project_id='${projId}') from fin_documents where id='${keepId}')`)
  const logged = sql(`select count(*) from fin_audit where action='merged_documents' and entity_id='${keepId}'`)
  record('MERGE', 'מיזוג שני מסמכים', 'שני מסמכים מסומנים פותחים חלון השוואה עם סימון ההבדלים; "להשאיר" סוגר את השני ככפול ומעביר פרט חסר (פרויקט) למסמך שנשאר; מסמך מאושר לא נסגר; אותו מסמך פעמיים נדחה; עובד לא ממזג; נרשם ביומן',
    `חלון: ${cards} מסמכים, ${diffs} הבדלים; עובד: ${emp.status}; אותו מסמך: ${same.status}; מאושר: ${lockedDrop.status}; מיזוג: ${done.status}, הועבר ${JSON.stringify(done.data.filled)}; אחרי: ${after}; יומן: ${logged}`,
    cards === 2 && diffs > 0 && emp.status === 403 && same.status === 400 && lockedDrop.status === 409 && done.status === 200 && (done.data.filled || []).includes('project_id') && after === 'duplicate|confirmed|true ; review|true' && logged === '1', [mergeShot])
}

// DRAGMERGE: in the card view one document is dragged onto another. Nothing is merged by the drop itself: the comparison
// window opens and the person decides. ATTACH: a record with no file says so, and the file can be added from the document.
{
  await go('/documents')
  await page.locator('button[title="כרטיסים"]').click(); await page.waitForSelector('.fin-doccard', { timeout: 10000 }).catch(() => {})
  const before = sql("select count(*) from fin_documents where status='duplicate'")
  const src = page.locator('.fin-doccard').nth(0); const dst = page.locator('.fin-doccard').nth(1)
  const a = await src.boundingBox(); const b = await dst.boundingBox()
  await page.mouse.move(a.x + a.width / 2, a.y + 60); await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2 - 20, a.y + 70, { steps: 4 }); await page.mouse.move(b.x + b.width / 2, b.y + 80, { steps: 12 }); await page.waitForTimeout(300)
  const hint = await page.locator('.fin-draghint').count(); const target = await page.locator('.fin-doccard.is-droptarget').count()
  const dragShot = await shot('122-drag-merge')
  await page.mouse.up(); await page.waitForSelector('.fin-merge__card', { timeout: 8000 }).catch(() => {})
  const cards = await page.locator('.fin-merge__card').count()
  const untouched = sql("select count(*) from fin_documents where status='duplicate'") === before
  await page.locator('.fin-modal__foot').getByRole('button', { name: 'סגירה' }).click().catch(() => {}); await page.waitForTimeout(300)
  await page.locator('button[title="טבלה"]').click().catch(() => {})
  record('DRAGMERGE', 'גרירת מסמך על מסמך אחר בתצוגת הכרטיסים', 'בזמן הגרירה מופיע הסבר והכרטיס שמתחת מסומן כיעד; השחרור פותח את חלון ההשוואה ושום דבר לא מתמזג לפני אישור',
    `הסבר: ${hint}; יעד מסומן: ${target}; חלון: ${cards} מסמכים; בלי שינוי לפני אישור: ${untouched}`, hint === 1 && target === 1 && cards === 2 && untouched, [dragShot])

  sql("insert into fin_documents (status, source, supplier_name, doc_type, doc_number, issue_date, currency, total_amount, description, issues) values ('review','upload','Meta Platforms, Inc.','receipt','E2E-NOFILE-1', current_date - 20, 'ILS', 500, 'חיוב לפי יומן החיובים. קובץ הקבלה חסר.', '[{\"code\":\"missing_file\",\"message\":\"חסר קובץ\"}]'::jsonb)")
  const nf = sql("select id from fin_documents where doc_number='E2E-NOFILE-1'")
  await go(`/documents/${nf}`); await page.waitForSelector('.fin-nofile', { timeout: 10000 }).catch(() => {})
  const said = await page.locator('.fin-nofile').count()
  const nofileShot = await shot('123-no-file')
  const bytes = Buffer.concat([fs.readFileSync(`${FIX}/meta-ads.pdf`), Buffer.from(`\n%e2e ${Date.now()}\n`)])
  await page.locator('.fin-nofile input[type=file]').setInputFiles({ name: 'meta-receipt-oct.pdf', mimeType: 'application/pdf', buffer: bytes })
  await page.waitForFunction(() => !document.querySelector('.fin-nofile'), null, { timeout: 20000 }).catch(() => {})
  const row = sql(`select (file_path is not null)||'|'||coalesce(file_name,'')||'|'||total_amount||'|'||doc_number||'|'||(issues::text like '%missing_file%') from fin_documents where id='${nf}'`)
  const attachedShot = await shot('124-file-attached')
  record('ATTACH', 'רשומה בלי קובץ: הודעה ברורה וצירוף הקובץ', 'מסמך בלי קובץ מציג "לרשומה הזו אין קובץ" במקום תצוגה ריקה; צירוף קובץ מקשר אותו לרשומה, הפרטים הרשומים נשארים והסימון "חסר קובץ" יורד',
    `הודעה: ${said}; אחרי צירוף: ${row}`, said === 1 && row === 'true|meta-receipt-oct.pdf|500.00|E2E-NOFILE-1|false', [nofileShot, attachedShot])
}

// RECEIPTS: the "קבלות וחשבוניות" screen of documents handed in by people; the automatic WhatsApp messages can be turned
// off (the document is still taken in); an approved WhatsApp document tells its sender once.
{
  const tokA = await login('admin@kurkoos.test', 'Passw0rd!x'); const tokE = await login('worker@kurkoos.test', 'W0rker!xx')
  const sentNow = async () => (await fetch(`${FAKES}/__log`).then((r) => r.json())).wa.length
  const n0 = await sentNow()
  const off = await api(tokA, { action: 'whatsapp-replies', on: false })
  const quiet = await hook(imgMsg('wa-quiet-1', '972543049491'))
  const n1 = await sentNow()
  const on = await api(tokA, { action: 'whatsapp-replies', on: true })
  const loud = await hook(imgMsg('wa-loud-1', '972543049491'))
  const n2 = await sentNow()
  const empSwitch = await api(tokE, { action: 'whatsapp-replies', on: false })
  const waId = sql("select id from fin_documents where source='whatsapp' order by created_at limit 1")
  sql(`update fin_documents set issues='[]'::jsonb where id='${waId}' and status='review'`)
  const early = await api(tokA, { action: 'whatsapp-approved', document_id: waId })
  await rest(`fin_documents?id=eq.${waId}`, tokA, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) })
  const st = sql(`select status from fin_documents where id='${waId}'`)
  const first = await api(tokA, { action: 'whatsapp-approved', document_id: waId })
  const second = await api(tokA, { action: 'whatsapp-approved', document_id: waId })
  const lastMsg = ((await fetch(`${FAKES}/__log`).then((r) => r.json())).wa.slice(-1)[0] || {}).message || ''
  const driveMap = await api(tokA, { action: 'receipts-drive' })
  // the address that had the office number before still gets every message, with its own token
  const passed = (await fetch(`${FAKES}/__log`).then((r) => r.json())).hooks.filter((h) => h.query === '?wa=1')
  const passedQuiet = passed.find((h) => /wa-quiet-1/.test(h.raw))
  const fwdStep = (await api(tokA, { action: 'whatsapp-check' })).data.steps?.find((x) => x.key === 'forward')
  await go('/receipts'); await page.waitForSelector('.fin-receipts__table', { timeout: 15000 }).catch(() => {})
  const figs = await page.locator('.fin-receipts__figs > *').count()
  const rowsAll = await page.locator('.fin-receipts__table tbody tr').count()
  await page.locator('.fin-receipts__bar .fin-seg').getByRole('button', { name: 'WhatsApp' }).click(); await page.waitForTimeout(300)
  const rowsWa = await page.locator('.fin-receipts__table tbody tr').count()
  const pills = (await page.locator('.fin-receipts__table tbody tr .fin-pill').allInnerTexts()).join(',')
  const recShot = await shot('125-receipts')
  await page.locator('.fin-receipts__table tbody tr').first().click(); await page.waitForTimeout(1200)
  const opened = /\/documents\//.test(page.url())
  record('RECEIPTS', 'קבלות וחשבוניות: מסך, הודעות אוטומטיות והודעת אישור', 'המסך מציג חמישה מספרים ואת המסמכים שהגיעו ב-WhatsApp ובהעלאה, עם סטטוס לכל אחד, ושורה פותחת את המסמך; כשההודעות כבויות לא נשלחת הודעה והודעה נכנסת עדיין נרשמת; כשהן פועלות נשלחת; עובד לא משנה את ההגדרה; מסמך שאושר שולח לשולח הודעה אחת בלבד, ומסמך שלא אושר לא שולח; כל הודעה נכנסת מועברת גם לכתובת של המערכת הקודמת',
    `כיבוי: ${off.status}, הודעה נכנסת ${quiet.data.outcome}, נשלחו ${n1 - n0}; הפעלה: ${on.status}, ${loud.data.outcome}, נשלחו ${n2 - n1}; עובד: ${empSwitch.status}; לפני אישור: ${early.data.reason}; סטטוס: ${st}; אישור: ${first.data.reason}, שוב: ${second.data.reason}; הודעה: ${lastMsg.slice(0, 40)}; Drive: ${driveMap.status}/${typeof driveMap.data.files}; מסך: ${figs} מספרים, ${rowsAll} שורות, WhatsApp ${rowsWa}, סטטוסים ${pills}; נפתח: ${opened}; העברה למערכת הקודמת: ${passed.length} הודעות, עם הטוקן שלה ${passedQuiet?.auth === 'Bearer test-other-system'}, שלב בבדיקה ${fwdStep?.ok}`,
    off.status === 200 && quiet.data.outcome === 'duplicate' && n1 === n0 && on.status === 200 && n2 === n1 + 1 && empSwitch.status === 403 && early.data.reason === 'not_applicable' && st === 'approved' && first.data.reason === 'sent' && second.data.reason === 'already' && /המסמך אושר ונשמר/.test(lastMsg) && driveMap.status === 200 && typeof driveMap.data.files === 'object' && figs === 5 && rowsAll >= rowsWa && rowsWa >= 1 && /אושר|נשמר ב-Drive/.test(pills) && opened && passed.length >= 2 && passedQuiet?.auth === 'Bearer test-other-system' && fwdStep?.ok === true, [recShot])
}

// OFFICE: a receipt sent FROM the office phone. Only the note-to-self chat and a chat with a registered phone count;
// a file the office sends to anybody else, and plain text, leave no trace.
{
  const own = '972501234567'
  const outMsg = (id, to, text) => ({ typeWebhook: 'outgoingMessageReceived', idMessage: id, instanceData: { idInstance: 1101, wid: `${own}@c.us`, typeInstance: 'whatsapp' }, senderData: { chatId: `${to}@c.us`, sender: `${own}@c.us` }, messageData: text ? { typeMessage: 'textMessage', textMessageData: { textMessage: text } } : { typeMessage: 'imageMessage', fileMessageData: { downloadUrl: `${FAKES}/green/file/wa-receipt.png`, fileName: 'x.jpg', mimeType: 'image/png', caption: '' } } })
  const rowsBefore = sql('select count(*) from fin_whatsapp_inbox')
  const toSelf = await hook(outMsg('out-self-1', own))
  const toScanner = await hook(outMsg('out-scan-1', '972543049491'))
  const toClient = await hook(outMsg('out-client-1', '972521112222'))
  const textSelf = await hook(outMsg('out-self-2', own, 'תזכורת'))
  const apiEcho = await hook({ ...outMsg('out-api-1', own), typeWebhook: 'outgoingAPIMessageReceived' })
  const rowsAfter = sql('select count(*) from fin_whatsapp_inbox')
  const officeStep = (await api(await login('admin@kurkoos.test', 'Passw0rd!x'), { action: 'whatsapp-check' })).data.steps?.find((x) => x.key === 'office')
  record('OFFICE', 'קבלה שנשלחת מהטלפון של המשרד', 'תמונה שהטלפון של המשרד שולח לעצמו או לטלפון רשום נקלטת (כאן: אותו קובץ כבר במערכת); תמונה שנשלחת ללקוח, הודעת טקסט והודעות שהמערכת עצמה שלחה לא נרשמות בכלל; בדיקת החיבור מציגה את השלב',
    `לעצמי: ${toSelf.data.outcome}; לטלפון רשום: ${toScanner.data.outcome}; ללקוח: ${toClient.data.ignored}; טקסט: ${textSelf.data.ignored}; הודעת מערכת: ${apiEcho.data.ignored}; שורות ביומן: ${Number(rowsAfter) - Number(rowsBefore)}; שלב: ${officeStep?.ok}`,
    toSelf.data.outcome === 'duplicate' && toScanner.data.outcome === 'duplicate' && toClient.data.ignored === 'office_chat' && textSelf.data.ignored === 'office_chat' && apiEcho.data.ignored === 'outgoingAPIMessageReceived' && Number(rowsAfter) - Number(rowsBefore) === 2 && officeStep?.ok === true)
}

// LINKED: an email that only points at the document. The links are read from the stored email; a link that is not in
// the email is refused; an internal address is not opened; a web page is handed back to the person; a file that is
// already in the system is refused as a duplicate.
{
  process.env.SUPABASE_URL = SB; process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE
  const lk = await import('../../server/finance/linked.js'); const dbm = await import('../../server/finance/db.js')
  const html = `<p>שלום</p><a href="${FAKES}/green/file/wa-receipt.png">לחץ כאן לצפייה במסמך</a> <a href="${FAKES}/__log">לצפייה בעמוד המסמך</a> <a href="https://mail.example/unsubscribe">להסרה</a> <a href="https://get.adobe.com/reader">מכאן</a>`
  await dbm.upload('e2e/linked-mail.html', Buffer.from(html), 'text/html')
  const id = sql("insert into fin_documents (status, source, supplier_name, doc_type, currency, file_path, file_name, file_mime, file_size) values ('review','gmail','ספק קישור','receipt','ILS','e2e/linked-mail.html','mail.html','text/html',300) returning id").split('\n')[0]
  const links = (await lk.listLinks(id)).links
  delete process.env.FINANCE_ALLOW_PRIVATE_WEBHOOKS
  const internal = await lk.fetchLinked(id, links[0]?.url)
  process.env.FINANCE_ALLOW_PRIVATE_WEBHOOKS = '1'
  const page2 = await lk.fetchLinked(id, links[1]?.url)
  const dupErr = await lk.fetchLinked(id, links[0]?.url).then(() => null, (e) => e)
  const foreign = await lk.fetchLinked(id, 'https://elsewhere.example/doc.pdf').then(() => null, (e) => e)
  delete process.env.FINANCE_ALLOW_PRIVATE_WEBHOOKS
  const still = sql(`select file_mime from fin_documents where id='${id}'`)
  await go(`/documents/${id}`); await page.waitForSelector('.fin-linked', { timeout: 15000 }).catch(() => {})
  const bar = await page.locator('.fin-linked').count(); const btns = await page.locator('.fin-linked__acts .fin-btn').count()
  const linkedShot = await shot('127-linked-document')
  sql(`delete from fin_documents where id='${id}'`)
  record('LINKED', 'מייל שמפנה למסמך: הורדה מהקישור או העלאת המסמך עצמו', 'מהמייל נקראים רק קישורים למסמך (לא "הסרה" ולא Adobe); כתובת פנימית לא נפתחת מהשרת; קישור שפותח עמוד מוחזר לפתיחה ידנית; קובץ שכבר במערכת נדחה ככפול; קישור שלא מופיע במייל נדחה; המסמך לא משתנה באף אחד מהמקרים; מתחת למייל מופיעים כפתורי ההורדה וההעלאה',
    `קישורים: ${links.length} (${links.map((l) => l.text).join(' | ')}); פנימית: ${internal.fetched}/${internal.reason}; עמוד: ${page2.fetched}/${!!page2.open}; כפול: ${dupErr?.status}; זר: ${foreign?.status}; נשאר: ${still}; במסך: ${bar} אזור, ${btns} כפתורים`,
    links.length === 2 && /wa-receipt/.test(links[0].url) && internal.fetched === false && /פנימית/.test(internal.reason) && page2.fetched === false && !!page2.open && dupErr?.status === 409 && foreign?.status === 400 && still === 'text/html' && bar === 1 && btns === 3, [linkedShot])
}

// DRIVEDEL: a deletion in the system is a deletion in Drive. The archive's copy of a deleted document goes to the Drive
// trash at the moment of deletion; a copy whose document vanished some other way is trashed by the next check.
{
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x'); const tokE = await login('worker@kurkoos.test', 'W0rker!xx')
  const items = async () => (await fetch(`${FAKES}/__drive`).then((r) => r.json())).items
  const liveOf = async (id) => (await items()).filter((f) => f.appProperties?.kd === id && !f.trashed).length
  // the archive is brought in line with the stand-in Drive first (earlier scenarios empty it): missing copies are restored
  const tgt = sql("select id from fin_cloud_targets where provider='gdrive' and status='active' order by created_at limit 1")
  const liveIds = async () => new Set((await items()).filter((f) => f.appProperties?.kd && !f.trashed).map((f) => f.appProperties.kd))
  const verified = () => sql(`select coalesce(string_agg(f.document_id::text, ','), '') from fin_drive_files f join fin_documents d on d.id=f.document_id where f.target_id='${tgt}' and f.status='verified' and d.status='review'`).split(',').filter(Boolean)
  let cands = []
  for (let i = 0; i < 12 && cands.length < 2; i++) { await api(tok, { action: 'drive-reconcile', target_id: tgt }); await api(tok, { action: 'drive-run', target_id: tgt }); const live = await liveIds(); cands = verified().filter((id) => live.has(id)) }
  const docA = cands[0]
  const pick = () => String(cands[1] || '')
  const beforeA = await liveOf(docA)
  const emp = await api(tokE, { action: 'drive-forget', ids: [docA] })
  const stillA = await liveOf(docA)
  const forget = await api(tok, { action: 'drive-forget', ids: [docA] })
  const afterA = await liveOf(docA)
  sql(`delete from fin_documents where id='${docA}'`)
  // a document removed behind the system's back: its copy is found by the check against Drive
  const [docB] = pick().split('|')
  const beforeB = await liveOf(docB)
  sql(`delete from fin_documents where id='${docB}'`)
  await api(tok, { action: 'drive-reconcile', target_id: tgt })
  for (let i = 0; i < 12 && (await liveOf(docB)) > 0; i++) { await api(tok, { action: 'drive-reconcile', target_id: tgt }); await new Promise((r) => setTimeout(r, 800)) }
  const afterB = await liveOf(docB)
  record('DRIVEDEL', 'מחיקת מסמך מוחקת גם את העותק ב-Drive', 'לפני מחיקה העותק של המסמך ב-Drive עובר לפח של Drive; עובד לא יכול להעביר לפח מסמך שאינו שלו; עותק של מסמך שנמחק בלי לעבור דרך המערכת נמצא בבדיקה מול Drive ועובר לפח',
    `מסמך א׳: ${beforeA} עותק → עובד ${emp.status}/${emp.data.trashed} (נשאר ${stillA}) → מנהל ${forget.status}/${forget.data.trashed} → ${afterA}; מסמך ב׳: ${beforeB} → אחרי בדיקה ${afterB}`,
    !!docA && !!docB && beforeA === 1 && emp.data.trashed === 0 && stillA === 1 && forget.status === 200 && forget.data.trashed === 1 && afterA === 0 && beforeB === 1 && afterB === 0)
}

// PLACEHOLDER: a charge entered without its paper waits for it. When the paper arrives (same supplier, same total, the
// same day ±1) it takes the record's place and inherits what was set on it; a charge of another day is left alone.
{
  process.env.SUPABASE_URL = SB; process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE
  const plx = await import('../../server/finance/pipeline.js')
  const supId = sql("select id from fin_suppliers order by created_at limit 1")
  const bizId = sql('select id from fin_businesses order by created_at limit 1')
  const ins = (extra) => sql(`insert into fin_documents (status, source, supplier_id, supplier_name, doc_type, currency, ${Object.keys(extra).join(', ')}) values ('review','upload','${supId}','ספק בדיקה','receipt','ILS', ${Object.values(extra).join(', ')}) returning id`).split('\n')[0]
  const ph = ins({ doc_number: "'PH-TXN-1'", issue_date: "'2026-10-16'", total_amount: 500, business_id: `'${bizId}'`, notes: "'חיוב מיומן החיובים'" })
  const other = ins({ doc_number: "'PH-TXN-2'", issue_date: "'2026-10-24'", total_amount: 500 })
  const paper = ins({ doc_number: "'RCPT-778'", issue_date: "'2026-10-17'", total_amount: 500, file_path: "'uploads/e2e/ph-paper.pdf'", file_name: "'receipt.pdf'", file_mime: "'application/pdf'", duplicate_of: `'${ph}'`, duplicate_state: "'suspected'" })
  const row = JSON.parse(sql(`select row_to_json(d) from fin_documents d where id='${paper}'`))
  const done = await plx.settlePlaceholder(row)
  const again = await plx.settlePlaceholder(JSON.parse(sql(`select row_to_json(d) from fin_documents d where id='${paper}'`)))
  const after = sql(`select (select status||'|'||duplicate_state||'|'||(duplicate_of='${paper}') from fin_documents where id='${ph}')||' ; '||(select status||'|'||coalesce(duplicate_state,'-')||'|'||(business_id='${bizId}')||'|'||coalesce(notes,'-') from fin_documents where id='${paper}')||' ; '||(select status from fin_documents where id='${other}')`)
  const logged = sql(`select count(*) from fin_audit where action='file_arrived_for_record' and entity_id='${paper}'`)
  sql(`delete from fin_documents where id in ('${ph}','${other}','${paper}')`)
  record('PLACEHOLDER', 'קובץ שמגיע לרשומה שחיכתה לו', 'רשומה שנרשמה בלי קובץ נסגרת ככפולה של המסמך שהגיע עם הקובץ (אותו ספק, אותו סכום, יום ±1); החברה וההערה שנקבעו עליה עוברות למסמך; החשד לכפילות מול הרשומה מוסר; חיוב של יום אחר לא נוגעים בו; פעם שנייה לא עושה כלום; נרשם ביומן',
    `הוחלפה: ${done?.record === ph}; שוב: ${again === null}; אחרי: ${after}; יומן: ${logged}`,
    done?.record === ph && again === null && after === `duplicate|confirmed|true ; review|-|true|חיוב מיומן החיובים ; review` && logged === '1')
}

// PAYDUP: one charge, two papers. A payment service's receipt for a payment whose supplier receipt is already in the
// system is a suspected duplicate; the supplier's own second receipt with another number is a separate purchase.
{
  process.env.SUPABASE_URL = SB; process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE
  const plx = await import('../../server/finance/pipeline.js')
  const base = JSON.parse(sql("select row_to_json(d) from (select id, extraction, supplier_name, supplier_vat_id, doc_type, issue_date, total_amount, amount_before_vat, vat_amount, currency, email_from from fin_documents where source='gmail' and supplier_id is not null and supplier_vat_id is not null and issue_date is not null and total_amount > 0 and status='review' and coalesce(email_from,'') !~* 'paypal' order by created_at limit 1) d") || 'null')
  const x = { ...(base?.extraction || {}), supplier_name: base?.supplier_name, supplier_vat_id: base?.supplier_vat_id, doc_type: 'receipt', doc_number: 'PP-7H4063P0605481J', issue_date: base?.issue_date, total_amount: Number(base?.total_amount), amount_before_vat: Number(base?.amount_before_vat), vat_amount: Number(base?.vat_amount), currency: base?.currency || 'ILS' }
  const viaService = base ? await plx.analyze(x, { fromEmail: 'PayPal <service@paypal.co.il>', subject: 'הקבלה שלך עבור התשלום' }) : {}
  const viaSupplier = base ? await plx.analyze(x, { fromEmail: base.email_from || 'billing@supplier.test', subject: 'קבלה' }) : {}
  record('PAYDUP', 'אותו חיוב בשתי קבלות (שירות תשלומים וספק)', 'קבלה של שירות תשלומים על סכום ותאריך שכבר יש עליהם קבלה מהספק מסומנת "חשד לכפילות" ומקושרת למקור; קבלה נוספת מהספק עצמו עם מספר אחר היא רכישה נפרדת',
    `בסיס: ${base?.supplier_name} ${base?.total_amount} ${base?.issue_date}; דרך שירות תשלומים: ${viaService.duplicate_state}/${viaService.duplicate_of === base?.id}; מהספק: ${viaSupplier.duplicate_state}`,
    !!base && viaService.duplicate_state === 'suspected' && viaService.duplicate_of === base.id && viaSupplier.duplicate_state == null)
}

// DELSYNC: one deletion for the whole system. A document deleted on one screen leaves every other screen (also in another
// open tab, without a refresh), the database, storage and Drive; the deletion is checked, repeatable and touches nothing
// else. A document moved to the archive is on no screen but the archive tab. What a deletion left in storage is swept.
{
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x'); const tokE = await login('worker@kurkoos.test', 'W0rker!xx')
  const put = (path) => fetch(`${SB}/storage/v1/object/finance-docs/${path}`, { method: 'POST', headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/pdf', 'x-upsert': 'true' }, body: Buffer.from('%PDF-1.4 delsync') }).then((r) => r.ok)
  const objects = (like) => Number(sql(`select count(*) from storage.objects where bucket_id='finance-docs' and name like '${like}'`))
  const stamp = Date.now().toString(36)
  const fx = `e2e/delsync-${stamp}-x.pdf`; const fa = `e2e/delsync-${stamp}-att.pdf`; const fo = `e2e/delsync-${stamp}-orphan.pdf`
  const up = [await put(fx), await put(fa), await put(fo)]
  const one = (name, extra = {}) => sql(`insert into fin_documents (status, source, supplier_name, doc_type, currency, total_amount, issue_date, ${Object.keys(extra).join(', ') || 'notes'}) values ('review','upload','${name}','receipt','ILS', 77, current_date, ${Object.values(extra).join(', ') || "'-'"}) returning id`).split('\n')[0]
  const X = one('ZZ-DELSYNC-X', { file_path: `'${fx}'`, file_name: "'x.pdf'", file_mime: "'application/pdf'", file_hash: `'delsync-${stamp}'` })
  const Y = one('ZZ-DELSYNC-Y', { duplicate_of: `'${X}'` })
  const Z = one('ZZ-DELSYNC-Z'); sql(`update fin_documents set status='archived', archived_at=now() where id='${Z}'`)
  sql(`insert into fin_document_attachments (document_id, kind, file_path, file_name) values ('${X}','file','${fa}','att.pdf')`)
  const total0 = Number(sql('select count(*) from fin_documents'))
  // two open tabs of the same person: the documents list, and the receipts screen
  const has = async (p, name) => (await p.locator(`text=${name}`).count()) > 0
  await go('/documents'); await page.fill('input[type=search], .fin-search input', 'ZZ-DELSYNC').catch(() => {}); await page.waitForTimeout(900)
  const p2 = await ctx.newPage(); await go('/receipts', p2)
  const seen = { docsX: await has(page, 'ZZ-DELSYNC-X'), docsZ: await has(page, 'ZZ-DELSYNC-Z'), recX: await has(p2, 'ZZ-DELSYNC-X'), recZ: await has(p2, 'ZZ-DELSYNC-Z') }
  await go('/', p2); const homeZ = await has(p2, 'ZZ-DELSYNC-Z')
  await go('/documents?status=archived', p2); const archiveZ = await has(p2, 'ZZ-DELSYNC-Z')
  await go('/receipts', p2)
  // an employee may not delete; the answer says so and nothing changes
  const emp = await api(tokE, { action: 'documents-delete', ids: [Y] })
  // the deletion itself, from the receipts screen
  // (through the large view that the receipt's name opens: the receipt is shown, and deleted from there)
  await p2.locator('button[aria-label="הצגת ZZ-DELSYNC-X"]').first().click(); await p2.waitForSelector('.fin-receipts__view')
  const viewShown = await p2.locator('.fin-receipts__view .fin-viewer, .fin-receipts__view .fin-error').count()
  await p2.locator('.fin-modal__foot .fin-btn--danger').first().click(); await p2.waitForTimeout(400); await p2.locator('.fin-modal .fin-btn--danger').last().click()
  // the list, not the whole page: the "deleted" toast names the document, and stays while the pointer rests on it
  const inList = () => !(document.querySelector('.fin__content') || document.querySelector('.fin__main')).innerText.includes('ZZ-DELSYNC-X')
  await p2.waitForFunction(inList, null, { timeout: 15000 }).catch(() => {})
  const goneHere = await p2.evaluate(inList)
  // the other tab was not touched: the list there drops the document by itself
  await page.waitForFunction(() => !document.body.innerText.includes('ZZ-DELSYNC-X'), null, { timeout: 8000 }).catch(() => {})
  const goneThere = !(await has(page, 'ZZ-DELSYNC-X'))
  await page.reload(); await page.waitForLoadState('networkidle').catch(() => {}); await page.fill('input[type=search], .fin-search input', 'ZZ-DELSYNC').catch(() => {}); await page.waitForTimeout(900)
  const afterReload = { x: await has(page, 'ZZ-DELSYNC-X'), y: await has(page, 'ZZ-DELSYNC-Y') }
  const delShot = await shot('128-delete-everywhere')
  const db = sql(`select (select count(*) from fin_documents where id='${X}')||'|'||(select count(*) from fin_document_attachments where document_id='${X}')||'|'||(select count(*) from fin_drive_files where document_id='${X}')||'|'||(select coalesce(duplicate_of::text,'null') from fin_documents where id='${Y}')||'|'||(select count(*) from fin_skipped where file_hash='delsync-${stamp}' and document_class='deleted')||'|'||(select count(*) from fin_audit where entity_id='${X}' and action='deleted_everywhere')`)
  const filesLeft = objects(`e2e/delsync-${stamp}-x.pdf`) + objects(`e2e/delsync-${stamp}-att.pdf`)
  // again, and with an id that never existed: a success that changes nothing
  const again = await api(tok, { action: 'documents-delete', ids: [X, '00000000-0000-4000-8000-000000000001'] })
  const total1 = Number(sql('select count(*) from fin_documents'))
  // the sweep: a file no row points at goes (once it is old enough); nothing a row points at is touched
  sql(`update storage.objects set created_at = now() - interval '3 days' where bucket_id='finance-docs' and name='${fo}'`)
  const usedBefore = Number(sql("select count(*) from storage.objects o where bucket_id='finance-docs' and exists (select 1 from fin_documents d where d.file_path=o.name)"))
  const dry = await api(tok, { action: 'documents-sweep', dry: true })
  const swept = await api(tok, { action: 'documents-sweep' })
  const usedAfter = Number(sql("select count(*) from storage.objects o where bucket_id='finance-docs' and exists (select 1 from fin_documents d where d.file_path=o.name)"))
  const orphanLeft = objects(fo)
  // Drive: a saved document is saved once, and its copy goes when the document is deleted
  const items = async () => (await fetch(`${FAKES}/__drive`).then((r) => r.json())).items
  const liveOf = async (id) => (await items()).filter((f) => f.appProperties?.kd === id && !f.trashed).length
  const tgt = sql("select id from fin_cloud_targets where provider='gdrive' and status='active' order by created_at limit 1")
  let D = ''
  for (let i = 0; i < 12 && !D; i++) { await api(tok, { action: 'drive-reconcile', target_id: tgt }); await api(tok, { action: 'drive-run', target_id: tgt }); const live = new Set((await items()).filter((f) => f.appProperties?.kd && !f.trashed).map((f) => f.appProperties.kd)); D = sql(`select coalesce(string_agg(f.document_id::text, ','), '') from fin_drive_files f join fin_documents d on d.id=f.document_id where f.target_id='${tgt}' and f.status='verified' and d.status='review'`).split(',').filter((id) => live.has(id))[0] || '' }
  const saveAgain = D ? await api(tok, { action: 'cloud-save', ids: [D] }) : { data: {} }
  const copies0 = D ? await liveOf(D) : -1
  const delD = D ? await api(tok, { action: 'documents-delete', ids: [D] }) : { data: {} }
  const copies1 = D ? await liveOf(D) : -1
  const rowsD = D ? sql(`select (select count(*) from fin_documents where id='${D}')||'|'||(select count(*) from fin_drive_files where document_id='${D}')`) : ''
  await p2.close()
  sql(`delete from fin_documents where id in ('${Y}','${Z}')`)
  record('DELSYNC', 'מחיקה אחת לכל המערכת', 'מסמך שנמחק במסך אחד נעלם מכל מסך אחר (גם בלשונית פתוחה אחרת, בלי רענון), מבסיס הנתונים, מהאחסון ומ-Drive; מחיקה חוזרת מצליחה ולא משנה דבר; עובד לא מוחק; מסמך בארכיון מופיע רק בלשונית הארכיון; קובץ שנשאר בלי מסמך מנוקה, וקובץ של מסמך קיים לא נוגעים בו',
    `העלאות: ${up.join('/')}; לפני: ${JSON.stringify(seen)}, בית Z: ${homeZ}, ארכיון Z: ${archiveZ}; עובד: ${emp.status}; תצוגה גדולה: ${viewShown}; נעלם כאן: ${goneHere}, בלשונית השנייה: ${goneThere}; אחרי רענון: ${JSON.stringify(afterReload)}; בסיס נתונים: ${db}; קבצים שנשארו: ${filesLeft}; שוב: ${again.status}/${JSON.stringify((again.data.results || []).map((r) => [r.ok, !!r.already]))}; מסמכים: ${total0}→${total1}; ניקוי: יבש ${dry.data.orphans}/${dry.data.removed}, אמיתי ${swept.data.removed}, יתום נשאר ${orphanLeft}, קבצי מסמכים ${usedBefore}→${usedAfter}; Drive: שמירה חוזרת ${saveAgain.data.results?.[0]?.ok}/${saveAgain.data.results?.[0]?.already}, עותקים ${copies0}→${copies1}, ${delD.data.results?.[0]?.drive}, שורות ${rowsD}`,
    up.every(Boolean) && seen.docsX && !seen.docsZ && seen.recX && !seen.recZ && !homeZ && archiveZ && emp.status === 403 && viewShown === 1 && goneHere && goneThere && !afterReload.x && afterReload.y
    && db === '0|0|0|null|1|1' && filesLeft === 0 && again.status === 200 && (again.data.results || []).every((r) => r.ok && r.already) && total1 === total0 - 1
    && dry.data.orphans >= 1 && dry.data.removed === 0 && swept.data.removed >= 1 && orphanLeft === 0 && usedBefore === usedAfter
    && !!D && saveAgain.data.results?.[0]?.ok === true && saveAgain.data.results?.[0]?.already === true && copies0 === 1 && copies1 === 0 && delD.data.results?.[0]?.drive === 'trashed' && rowsD === '0|0', [delShot])
}

// DRIVEMGR: the Drive screen is a file manager, and what is done in it is done in Drive. A document assigned to a company
// and a month through the sheet is moved to that folder in Drive; a row dragged onto a company moves there; a deletion
// sends the copy to the Drive trash; on a phone the same actions are in a sheet and nothing runs off the screen.
{
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x')
  const tgt = sql("select id from fin_cloud_targets where provider='gdrive' and status='active' order by created_at limit 1")
  const items = async () => (await fetch(`${FAKES}/__drive`).then((r) => r.json())).items
  const whereIs = async (id) => { const all = await items(); const f = all.find((x) => x.appProperties?.kd === id && !x.trashed); if (!f) return ''; const names = []; let p = f.parents?.[0]; while (p) { const d = all.find((x) => x.id === p); if (!d) break; names.unshift(d.name); p = d.parents?.[0] } return names.slice(1).join('/') }
  // where the file really is: its parent in Drive is the folder the archive row names, and that folder's key says
  // which company and month it stands for (names can repeat after earlier scenarios; keys cannot)
  const placed = async (id) => { const f = (await items()).find((x) => x.appProperties?.kd === id && !x.trashed); const [folder, key] = sql(`select drive_folder_id||'|'||folder_key from fin_drive_files where document_id='${id}' and target_id='${tgt}'`).split('|'); return f && f.parents?.[0] === folder ? key : `לא בתיקייה (${f?.parents?.[0]} / ${folder})` }
  for (let i = 0; i < 8; i++) { await api(tok, { action: 'drive-reconcile', target_id: tgt }); const r = await api(tok, { action: 'drive-run', target_id: tgt }); if (!(r.data.results?.[0]?.verified)) break }
  const live = new Set((await items()).filter((f) => f.appProperties?.kd && !f.trashed).map((f) => f.appProperties.kd))
  const cand = sql(`select coalesce(string_agg(f.document_id::text||'|'||f.organized_name, E'\n'), '') from fin_drive_files f join fin_documents d on d.id=f.document_id where f.target_id='${tgt}' and f.status='verified' and d.status='review'`).split('\n').filter(Boolean).map((x) => x.split('|')).filter(([id]) => live.has(id))
  const [A, nameA] = cand[0] || []; const [B2, nameB] = cand[1] || []; const [C, nameC] = cand[2] || []
  const biz = sql(`select id||'|'||name from fin_businesses where id <> coalesce((select business_id from fin_documents where id='${A}'), '00000000-0000-0000-0000-000000000000') order by name limit 1`).split('|')
  const biz2 = sql(`select id||'|'||name from fin_businesses where id <> coalesce((select business_id from fin_documents where id='${B2}'), '00000000-0000-0000-0000-000000000000') and id <> '${biz[0]}' order by name limit 1`).split('|')
  const beforeA = await whereIs(A)
  await go('/drive'); await page.waitForSelector('.fin-dm__folder', { timeout: 20000 })
  const rootFolders = await page.locator('.fin-dm__folder').count()
  await page.locator('.fin-dm__folder').first().click(); await page.waitForTimeout(400)
  const crumbs = await page.locator('.fin-dm__crumb').count()
  await page.locator('.fin-dm__view', { hasText: 'כל הקבצים' }).click(); await page.waitForSelector('.fin-dm__row:not(.is-head)')
  await page.fill('.fin-dm__search input', nameA); await page.waitForTimeout(500)
  const found = await page.locator('.fin-dm__row:not(.is-head)').count()
  // the sheet: a company and an accounting month
  await page.locator('.fin-dm__row:not(.is-head) .fin-dm__more').first().click()
  const menuItems = await page.locator('.fin-dm__menu [role=menuitem]').count()
  await page.locator('.fin-dm__menu button', { hasText: 'שינוי חברה או חודש' }).click(); await page.waitForSelector('.fin-modal')
  const sel = page.locator('.fin-modal select')
  await sel.nth(0).selectOption(biz[0]); await sel.nth(1).selectOption('2025'); await sel.nth(2).selectOption('03')
  const sheetShot = await shot('129-drive-manager-assign')
  await page.locator('.fin-modal__foot .fin-btn--primary').click()
  await page.waitForSelector('.fin-dm__note.is-ok, .fin-dm__note.is-bad, .fin-dm__note.is-warn', { timeout: 60000 }).catch(() => {})
  const noteA = await page.locator('.fin-dm__note').first().innerText().catch(() => '')
  const afterA = await whereIs(A); const keyA = await placed(A)
  const dbA = sql(`select (business_id='${biz[0]}')||'|'||accounting_period||'|'||business_source||'|'||(select status from fin_drive_files where document_id='${A}') from fin_documents where id='${A}'`)
  // a row dragged onto a company in the side list
  await page.fill('.fin-dm__search input', nameB); await page.waitForTimeout(600)
  const beforeB = await whereIs(B2)
  const foundB = await page.locator('.fin-dm__row:not(.is-head)').count()
  { // the browser's own drag events, one after another (the selection is carried by the page, as in a real drag)
    const dt = await page.evaluateHandle(() => new DataTransfer())
    const row = page.locator('.fin-dm__row:not(.is-head)').first(); const onto = page.locator('.fin-dm__cobtn', { hasText: biz2[1] }).first()
    await row.dispatchEvent('dragstart', { dataTransfer: dt }, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(200)
    await onto.dispatchEvent('dragover', { dataTransfer: dt }, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(200)
    var overShown = await page.locator('.fin-dm__cobtn.is-over').count()
    await onto.dispatchEvent('drop', { dataTransfer: dt }, { timeout: 10000 }).catch(() => {})
  }
  await page.waitForFunction((b) => /הועבר/.test(document.querySelector('.fin-dm__note')?.textContent || '') && document.querySelector('.fin-dm__note')?.textContent.includes(b), biz2[1], { timeout: 60000 }).catch(() => {})
  const noteB = await page.locator('.fin-dm__note').first().innerText().catch(() => '')
  const afterB = await whereIs(B2); const keyB = await placed(B2)
  const dbB = sql(`select (business_id='${biz2[0]}') from fin_documents where id='${B2}'`)
  const mgrShot = await shot('130-drive-manager')
  // the same on a phone: the actions open in a sheet, the deletion reaches the Drive trash, nothing runs off the screen
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL', hasTouch: true, isMobile: true })
  const m = await mctx.newPage()
  await m.goto(APP); await m.fill('input[type=email]', 'admin@kurkoos.test'); await m.fill('input[type=password]', 'Passw0rd!x'); await m.click('button[type=submit]'); await m.waitForSelector('.fin__main')
  await go('/drive', m); await m.waitForSelector('.fin-dm__folder', { timeout: 20000 })
  await m.locator('.fin-dm__view', { hasText: 'כל הקבצים' }).tap(); await m.waitForSelector('.fin-dm__row:not(.is-head)')
  await m.fill('.fin-dm__search input', nameC); await m.waitForTimeout(600)
  const small = await m.evaluate(() => [...document.querySelectorAll('.fin-dm__more, .fin-dm__view, .fin-dm__top .fin-btn, .fin-dm__pick')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44) }).length)
  const sideways = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await m.locator('.fin-dm__row:not(.is-head) .fin-dm__more').first().tap(); await m.waitForSelector('.fin-dm__menu')
  const sheetBox = await m.locator('.fin-dm__menu').boundingBox()
  const mShot = await shot('131-drive-manager-phone', m)
  const copiesC = (await items()).filter((f) => f.appProperties?.kd === C && !f.trashed).length
  await m.locator('.fin-dm__menu button', { hasText: 'מחיקה' }).tap(); await m.locator('.fin-modal .fin-btn--danger').last().tap()
  await m.waitForSelector('.fin-dm__note.is-ok, .fin-dm__note.is-bad, .fin-dm__note.is-warn', { timeout: 60000 }).catch(() => {})
  const noteC = await m.locator('.fin-dm__note').first().innerText().catch(() => '')
  const goneC = sql(`select count(*) from fin_documents where id='${C}'`) + '|' + (await items()).filter((f) => f.appProperties?.kd === C && !f.trashed).length
  await mctx.close()
  record('DRIVEMGR', 'ניהול הקבצים ב-Google Drive מתוך המערכת', 'שיוך לחברה ולחודש חשבונאי מעביר את הקובץ לתיקייה הזו ב-Drive, וההודעה מופיעה אחרי ש-Drive אישר; גרירת שורה על חברה מעבירה אותה; מחיקה בנייד מעבירה את העותק לפח של Drive; בנייד הפעולות נפתחות בגיליון תחתון, הכפתורים 44 פיקסלים ואין גלילה לצדדים',
    `תיקיות: ${rootFolders}, פירורי לחם: ${crumbs}, נמצא בחיפוש: ${found}, פעולות בתפריט: ${menuItems}; א׳: ${beforeA} → ${afterA} [${keyA === `b:${biz[0]}/2025/03`}] (${dbA}) "${noteA.slice(0, 60)}"; ב׳ בגרירה (נמצא ${foundB}, יעד מסומן ${overShown}): ${beforeB} → ${afterB} [${keyB.startsWith(`b:${biz2[0]}/`)}] (${dbB}) "${noteB.slice(0, 50)}"; נייד: קטנים ${small}, גלילה ${sideways}, גיליון ברוחב ${Math.round(sheetBox?.width || 0)}; מחיקה: ${copiesC} → ${goneC} "${noteC.slice(0, 50)}"`,
    !!A && !!B2 && !!C && rootFolders >= 2 && crumbs === 2 && found === 1 && menuItems >= 8
    && keyA === `b:${biz[0]}/2025/03` && afterA !== beforeA && dbA === 'true|2025-03|manual|verified' && /הועבר/.test(noteA)
    && foundB === 1 && overShown === 1 && keyB.startsWith(`b:${biz2[0]}/`) && afterB !== beforeB && dbB === 't' && /הועבר/.test(noteB)
    && small === 0 && sideways <= 0 && Math.round(sheetBox?.width || 0) === 390 && copiesC === 1 && goneC === '0|0' && /נמחק/.test(noteC), [sheetShot, mgrShot, mShot])
}

// VAT: one service decides, for every document, whether its VAT may be offset and what is missing; the nightly agent
// records only what changed; the screen and the document panel show the same answer.
{
  const { assessVat, auditVat } = await import('../../src/pages/finance/vatRules.js')
  const cats = [{ name: 'אחר', vat_deductible_pct: 100 }, { name: 'רכב ודלק', vat_deductible_pct: 66.67 }, { name: 'כיבוד ואירוח', vat_deductible_pct: 0 }]
  const D = (o) => ({ status: 'approved', currency: 'ILS', business_id: 'b1', created_at: '2026-11-10', category: 'אחר', ...o })
  const docs = [
    D({ id: 'ok18', doc_type: 'invoice_receipt', total_amount: 295, amount_before_vat: 250, vat_amount: 45, supplier_id: 's', supplier_vat_id: '514920271', issue_date: '2026-05-10' }),
    D({ id: 'old17', doc_type: 'invoice', total_amount: 1170, amount_before_vat: 1000, vat_amount: 170, supplier_id: 'o', supplier_vat_id: '511111111', issue_date: '2024-11-02' }),
    D({ id: 'novat', doc_type: 'invoice', total_amount: 800, amount_before_vat: 800, vat_amount: 0, supplier_id: 'p', supplier_vat_id: '011111115', issue_date: '2026-09-02' }),
    D({ id: 'rcpt', doc_type: 'receipt', total_amount: 590, supplier_id: 'r', supplier_vat_id: '511111116', supplier_name: 'ספק בלי חשבונית', issue_date: '2026-09-02' }),
    D({ id: 'car', doc_type: 'invoice', total_amount: 590, amount_before_vat: 500, vat_amount: 90, supplier_id: 'c', supplier_vat_id: '511111112', issue_date: '2026-09-02', category: 'רכב ודלק' }),
    D({ id: 'food', doc_type: 'invoice_receipt', total_amount: 118, amount_before_vat: 100, vat_amount: 18, supplier_id: 'f', supplier_vat_id: '511111113', issue_date: '2026-09-02', category: 'כיבוד ואירוח' }),
    D({ id: 'crd', doc_type: 'credit', total_amount: 295, amount_before_vat: 250, vat_amount: 45, supplier_id: 's', supplier_vat_id: '514920271', issue_date: '2026-06-01' }),
    D({ id: 'crd0', doc_type: 'credit', total_amount: 100, amount_before_vat: 84.75, vat_amount: 15.25, supplier_id: 'zz', supplier_vat_id: '511111119', issue_date: '2026-06-01' }),
    D({ id: 'badsum', doc_type: 'invoice', total_amount: 1200, amount_before_vat: 1000, vat_amount: 180, supplier_id: 'x', supplier_vat_id: '511111114', issue_date: '2026-09-02' }),
    D({ id: 'unread', status: 'review', doc_type: 'invoice', total_amount: 590, supplier_id: 'u', supplier_vat_id: '511111117', issue_date: '2026-09-02' }),
    D({ id: 'dup', status: 'duplicate', doc_type: 'invoice', total_amount: 295, amount_before_vat: 250, vat_amount: 45, supplier_id: 's', supplier_vat_id: '514920271', issue_date: '2026-05-10' }),
    D({ id: 'big', doc_type: 'invoice', total_amount: 33984, amount_before_vat: 28800, vat_amount: 5184, supplier_id: 'k', supplier_vat_id: '512676289', issue_date: '2026-01-25', doc_number: 'Y2' }),
    D({ id: 'bigok', doc_type: 'invoice', total_amount: 14160, amount_before_vat: 12000, vat_amount: 2160, supplier_id: 'k2', supplier_vat_id: '512676280', issue_date: '2026-02-01', allocation_number: '123456789' }),
    D({ id: 'part', doc_type: 'receipt', total_amount: 2832, amount_before_vat: 2400, supplier_id: 'k', supplier_vat_id: '512676289', issue_date: '2026-10-10' }),
    D({ id: 'nobiz', business_id: null, doc_type: 'invoice', total_amount: 118, amount_before_vat: 100, vat_amount: 18, supplier_id: 'n', supplier_vat_id: '511111118', issue_date: '2026-09-02' }),
    D({ id: 'meta', doc_type: 'receipt', total_amount: 500, supplier_id: 'm', supplier_name: 'Meta Platforms, Inc.', issue_date: '2026-08-12' }),
    D({ id: 'muni', doc_type: 'supplier_bill', total_amount: 1929.6, supplier_id: 'h', supplier_name: 'עיריית הוד השרון', issue_date: '2026-07-27' }),
  ]
  const r = auditVat(docs, { categories: cats, today: '2026-11-14' })
  const A = Object.fromEntries(r.rows.map((x) => [x.doc.id, x.a])); const codes = (id) => A[id].needs.map((n) => n.code).join(',')
  const got = { ok18: `${A.ok18.cls}/${A.ok18.eligible}`, old17: `${A.old17.cls}/${A.old17.eligible}/${Math.round(A.old17.rate * 100)}`, novat: A.novat.cls, rcpt: `${A.rcpt.cls}/${A.rcpt.eligible}/${A.rcpt.potential}/${codes('rcpt')}`,
    car: `${A.car.cls}/${A.car.eligible}/${A.car.blocked}`, food: `${A.food.cls}/${A.food.eligible}/${A.food.blocked}`, crd: `${A.crd.cls}/${A.crd.eligible}/${A.crd.creditOf}`, crd0: `${A.crd0.cls}/${codes('crd0')}`,
    badsum: `${A.badsum.cls}/${A.badsum.eligible}/${codes('badsum')}`, unread: `${A.unread.cls}/${A.unread.eligible}/${codes('unread')}`, dup: A.dup.cls, big: `${A.big.cls}/${A.big.eligible}/${A.big.potential}/${codes('big')}`,
    bigok: `${A.bigok.cls}/${A.bigok.eligible}`, part: `${A.part.cls}/${A.part.paysInvoice}/${A.part.potential}`, nobiz: `${A.nobiz.eligible}/${codes('nobiz')}`, meta: `${A.meta.cls}/${A.meta.potential}`, muni: A.muni.cls }
  const want = { ok18: 'full/45', old17: 'full/170/17', novat: 'no_vat', rcpt: 'missing/0/90/tax_invoice', car: 'partial/60/30', food: 'none/0/18', crd: 'credit/-45/ok18', crd0: 'credit/credit_original',
    badsum: 'review/0/sum', unread: 'missing/0/vat', dup: 'duplicate', big: 'review/0/5184/allocation', bigok: 'full/2160', part: 'none/big/0', nobiz: '0/company', meta: 'review/0', muni: 'no_vat' }
  const wrong = Object.keys(want).filter((k) => got[k] !== want[k]).map((k) => `${k}: ${got[k]} (ציפינו ${want[k]})`)
  const changedAfterApproval = assessVat({ ...docs[0], vat_amount: 60 }, { categories: cats, today: '2026-11-14' })
  // the agent: a run records the state; a second run with nothing changed writes nothing; one changed document is recorded with before and after
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x'); const tokE = await login('worker@kurkoos.test', 'W0rker!xx')
  const run1 = await api(tok, { action: 'vat-audit' }); const run2 = await api(tok, { action: 'vat-audit' })
  const target = sql("select id from fin_documents where status='review' and doc_type in ('invoice','invoice_receipt') and vat_amount > 0 and total_amount is not null and amount_before_vat is not null and category is not null and exists (select 1 from fin_categories c where c.name = fin_documents.category and c.vat_deductible_pct > 0) and amount_before_vat < 5000 order by created_at, id limit 1")   // under every allocation threshold, so only the category decides (an invoice that also lacks an allocation number stays "review" whatever its category; the pick used to depend on row order)
  const before = sql(`select coalesce(category,'')||'|'||coalesce(category_id::text,'') from fin_documents where id='${target}'`).split('|')
  const zero = sql("select id||'|'||name from fin_categories where vat_deductible_pct = 0 order by name limit 1").split('|')
  sql(`update fin_documents set category='${zero[1]}', category_id='${zero[0]}' where id='${target}'`)
  const run3 = await api(tok, { action: 'vat-audit' })
  const logged = sql(`select count(*)||'|'||coalesce(max(changes->'previous'->>'cls'),'-')||'|'||coalesce(max(changes->'current'->>'cls'),'-') from fin_audit where action='vat_audited' and entity_id='${target}'`)
  sql(`update fin_documents set category=${before[0] ? `'${before[0]}'` : 'null'}, category_id=${before[1] ? `'${before[1]}'` : 'null'} where id='${target}'`)
  const emp = await api(tokE, { action: 'vat-audit' })
  await go('/vat'); await page.waitForSelector('.fin-vat__figs', { timeout: 15000 })
  const figs = await page.locator('.fin-vat__figs > div').count(); const queue = await page.locator('.fin-vat__item').count(); const lastLine = await page.locator('.fin-vat__last').innerText()
  const vatShot = await shot('132-vat-centre')
  await page.locator('.fin-vat__item').first().click(); await page.waitForSelector('.fin-vatnote', { timeout: 15000 }).catch(() => {})
  const note = await page.locator('.fin-vatnote:not(.fin-taxnote)').count()
  const noteShot = await shot('133-vat-in-document')
  record('VAT', 'סוכן המע״מ: סיווג כל מסמך, ביקורת לילית ומסך המע״מ', 'חשבונית 18% ו-17% מקוזזות; בלי מע״מ; קבלה בלי חשבונית מס לא מקוזזת ומוצגת כהערכה; קיזוז חלקי ואפס לפי קטגוריה; זיכוי מקושר ולא מקושר; סכומים שלא מסתכמים; חשבונית שלא נקראה; כפילות; מספר הקצאה נדרש, חסר וקיים; קבלה שהיא תשלום על חשבונית קיימת; בלי חברה; ספק זר; רשות. הסוכן רושם רק שינויים, עם לפני ואחרי; עובד לא מריץ; המסך והמסמך מציגים את אותה תשובה',
    `שגויים: ${wrong.length ? wrong.join(' ; ') : 'אין'}; שינוי אחרי אישור: ${changedAfterApproval.cls}/${changedAfterApproval.needs.map((n) => n.code)}; ריצות: ${run1.data.ok}/${run1.data.audited} → שנייה ${run2.data.changed} שינויים → אחרי שינוי קטגוריה ${run3.data.changed}; יומן: ${logged}; עובד: ${emp.status}; מסך: ${figs} מדדים, ${queue} בתור, "${lastLine.slice(0, 40)}"; במסמך: ${note}`,
    wrong.length === 0 && changedAfterApproval.cls === 'review' && run1.data.ok === true && run1.data.audited > 5 && run2.data.changed === 0 && run3.data.changed === 1 && /^[1-9]\d*\|/.test(logged) && /\|none$/.test(logged) && emp.status === 403
    && figs === 6 && queue >= 1 && /הביקורת האחרונה/.test(lastLine) && note === 1, [vatShot, noteShot])
}

// FAST: what a person does is on the screen at once. A deleted document leaves the list at the click, before the server
// answered; a deletion the server refuses comes back to the list and is said; many documents are deleted in one call and
// every one of them is really gone; a call without a real token is still refused (the member row is asked for early).
{
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x')
  const mk = (name) => sql(`insert into fin_documents (status, source, supplier_name, doc_type, currency, total_amount, issue_date) values ('review','upload','${name}','receipt','ILS', 55, current_date) returning id`).split('\n')[0]
  const A = mk('ZZ-FAST-A'); const C = mk('ZZ-FAST-C')
  const inDb = (id) => sql(`select count(*) from fin_documents where id='${id}'`) === '1'
  await go('/documents'); await page.fill('input[type=search], .fin-search input', 'ZZ-FAST').catch(() => {}); await page.waitForTimeout(900)
  const row = (name) => page.locator('tbody tr', { hasText: name })
  const before = (await row('ZZ-FAST-A').count()) === 1 && (await row('ZZ-FAST-C').count()) === 1
  // 1. the server's answer is held for 3 s: the row must be gone long before it
  let mode = 'hold'
  await page.route('**/api/finance', async (route) => {
    let b = {}; try { b = JSON.parse(route.request().postData() || '{}') } catch { /* not ours */ }
    if (b.action !== 'documents-delete') return route.continue()
    if (mode === 'hold') { await new Promise((r) => setTimeout(r, 3000)); return route.continue() }
    await new Promise((r) => setTimeout(r, 1200))
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: b.ids.map((id) => ({ id, ok: false, error: 'בדיקה: השרת סירב למחוק' })), deleted: 0, failed: b.ids.length, pending: 0 }) })
  })
  await row('ZZ-FAST-A').first().locator('.fin-icon-btn--danger').click(); await page.locator('.fin-modal .fin-btn--danger').click()
  await page.waitForTimeout(800)
  const goneAtOnce = (await row('ZZ-FAST-A').count()) === 0; const serverNotYet = inDb(A)
  await page.waitForTimeout(4200)
  const goneForGood = !inDb(A) && (await row('ZZ-FAST-A').count()) === 0
  // 2. a refused deletion: off the list at the click, back on it after the answer, with the reason
  mode = 'refuse'
  await row('ZZ-FAST-C').first().locator('.fin-icon-btn--danger').click(); await page.locator('.fin-modal .fin-btn--danger').click()
  await page.waitForTimeout(600)
  const hiddenWhileAsking = (await row('ZZ-FAST-C').count()) === 0
  await row('ZZ-FAST-C').first().waitFor({ timeout: 8000 }).catch(() => {})
  const cameBack = (await row('ZZ-FAST-C').count()) === 1 && inDb(C)
  const said = (await page.locator('text=השרת סירב למחוק').count()) > 0
  const fastShot = await shot('134-fast-refused-delete')
  await page.unroute('**/api/finance')
  // 3. twelve documents in one call
  const many = Array.from({ length: 12 }, (_, i) => mk(`ZZ-FAST-M${i}`))
  const t0 = Date.now(); const del = await api(tok, { action: 'documents-delete', ids: [...many, C] }); const ms = Date.now() - t0
  const left = Number(sql(`select count(*) from fin_documents where supplier_name like 'ZZ-FAST-%'`))
  const logged = Number(sql(`select count(*) from fin_audit where action='deleted_everywhere' and entity_id in (${many.map((x) => `'${x}'`).join(',')})`))
  // 4. no token, and a token that is not one
  const none = await api('', { action: 'documents-delete', ids: [A] }); const junk = await api('aaa.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDAifQ.zzz', { action: 'status' })
  record('FAST', 'מהירות: מחיקה שנראית מיד, מחיקה שסורבה חוזרת, מחיקה מרובה בקריאה אחת', 'השורה נעלמת לפני שהשרת עונה ונמחקת באמת; מחיקה שהשרת סירב לה חוזרת לרשימה עם הסיבה; 13 מסמכים נמחקים בקריאה אחת ונרשמים ביומן; קריאה בלי טוקן אמיתי נדחית',
    `לפני: ${before}; נעלמה מיד: ${goneAtOnce} (בשרת עדיין: ${serverNotYet}); נמחקה: ${goneForGood}; סירוב: הוסתרה ${hiddenWhileAsking}, חזרה ${cameBack}, נאמר ${said}; מרובה: ${del.data.deleted}/13 ב-${ms}ms, נשארו ${left}, ביומן ${logged}; בלי טוקן: ${none.status}/${junk.status}`,
    before && goneAtOnce && serverNotYet && goneForGood && hiddenWhileAsking && cameBack && said && del.data.deleted === 13 && left === 0 && logged === 12 && none.status === 401 && junk.status === 401, [fastShot])
}

// TAX: the compliance agent. Every document is checked against the rules registry by its own date, a doubt becomes a
// note (never a change), the nightly run writes what moved to the log with the rules' versions, the official sources are
// watched (a changed page marks its rules, a blocked page is said, nothing is applied by itself), the accountant's
// confirmation of a rule is kept, and the accountant's workbook holds every table.
{
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x'); const tokE = await login('worker@kurkoos.test', 'W0rker!xx')
  const biz = sql('select id from fin_businesses order by sort limit 1')
  // a clean start for the agent's own state (the settings table is not emptied between runs)
  sql("delete from fin_settings where key in ('tax_watch_state','tax_rules_confirmed','tax_audit_state','tax_audit_last')"); for (const id of ['vat_law_text', 'vat_rate_order', 'allocation_page']) await fetch(`${FAKES}/__taxwatch?id=${id}&mode=ok`)
  const mk = (name, o) => sql(`insert into fin_documents (status, source, supplier_name, supplier_vat_id, doc_type, doc_number, currency, issue_date, business_id, category, amount_before_vat, vat_amount, total_amount, description, confidence) values ('review','upload','${name}','514000009','${o.type || 'invoice'}','${o.num}','ILS','${o.day || '2026-09-10'}','${biz}','${o.cat || 'חומרי בניין'}', ${o.net}, ${o.vat}, ${o.total}, '${o.desc || ''}', 0.95) returning id`).split('\n')[0]
  const A = mk('ZZ-TAX-ALLOC', { num: 'TX-1', net: 30000, vat: 5400, total: 35400 })
  const B = mk('ZZ-TAX-RATE', { num: 'TX-2', net: 1000, vat: 150, total: 1150 })
  const C = mk('ZZ-TAX-FUEL', { num: 'TX-3', net: 300, vat: 54, total: 354, cat: 'אחר', desc: 'תדלוק רכב' })
  const D = mk('ZZ-TAX-OK', { num: 'TX-4', net: 1000, vat: 180, total: 1180 })
  const run1 = await api(tok, { action: 'tax-audit' })
  sql(`update fin_documents set vat_amount = 180, total_amount = 1180 where id='${B}'`)
  const run2 = await api(tok, { action: 'tax-audit' })
  const logged = sql(`select count(*) || '|' || coalesce(max(changes->'previous'->>'status'),'') || '>' || coalesce(max(changes->'current'->>'status'),'') || '|' || coalesce(max(changes->>'rules'),'') from fin_audit where action='tax_checked' and entity_id='${B}'`)
  sql(`update fin_documents set vat_amount = 150, total_amount = 1150 where id='${B}'`)
  const untouched = sql(`select amount_before_vat || '/' || vat_amount || '/' || total_amount || '/' || status from fin_documents where id='${A}'`)
  const emp = await api(tokE, { action: 'tax-audit' })
  // the screen
  await go('/compliance'); await page.waitForSelector('.fin-tax__figs', { timeout: 15000 })
  const figs = await page.locator('.fin-tax__figs > div').count()
  const qText = await page.locator('.fin-vat__queue').innerText().catch(() => '')
  const taxShot = await shot('135-compliance')
  // the accountant's workbook
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /חבילה לרו״ח/ }).click()])
  const bookPath = `${OUT}/tax-book.xlsx`; await dl.saveAs(bookPath)
  const sheets = execSync(`unzip -l ${bookPath} | grep -c "xl/worksheets/sheet"`, { encoding: 'utf8' }).trim()
  const bookHas = execSync(`unzip -p ${bookPath} xl/workbook.xml`, { encoding: 'utf8' })
  // the rules registry, and the accountant's confirmation of one rule
  await page.getByRole('tab', { name: /מאגר הכללים/ }).click(); await page.waitForSelector('.fin-tax__rule')
  const rules = await page.locator('.fin-tax__rule').count()
  const rateCard = page.locator('.fin-tax__rule[data-rule="vat_rate"]')
  const rateText = await rateCard.innerText()
  await rateCard.getByRole('button', { name: /אישור הכלל/ }).click(); await page.waitForTimeout(1500)
  const confirmedUi = /אושר על ידי רו״ח/.test(await page.locator('.fin-tax__rule[data-rule="vat_rate"]').innerText())
  const confirmedDb = sql(`select (value->'vat_rate'->>'by') from fin_settings where key='tax_rules_confirmed'`)
  const rulesShot = await shot('136-compliance-rules')
  // the watch: all read; then one page changes, one loses its value, one is blocked
  const w1 = await api(tok, { action: 'tax-watch' })
  await fetch(`${FAKES}/__taxwatch?id=vat_law_text&mode=changed`); await fetch(`${FAKES}/__taxwatch?id=vat_rate_order&mode=novalue`); await fetch(`${FAKES}/__taxwatch?id=allocation_page&mode=blocked`)
  const w2 = await api(tok, { action: 'tax-watch' })
  const st = (id) => w2.data.results.find((r) => r.id === id)?.status
  await go('/compliance'); await page.getByRole('tab', { name: /מעקב/ }).click(); await page.waitForSelector('.fin-tax__watch')
  const watchText = await page.locator('.fin-tax__watch').innerText()
  const watchShot = await shot('137-compliance-watch')
  await page.getByRole('tab', { name: /מאגר הכללים/ }).click()
  const rateMarked = /דורש בדיקה/.test(await page.locator('.fin-tax__rule[data-rule="vat_rate"]').innerText())
  const stillValue = sql(`select count(*) from fin_audit where action in ('tax_source_changed','tax_source_value_missing')`)
  const ackE = await api(tokE, { action: 'tax-watch-ack', id: 'vat_law_text' })
  const ack = await api(tok, { action: 'tax-watch-ack', id: 'vat_law_text' })
  // the pages return to what they were: still marked until a person says "checked", then everything reads clean again
  for (const id of ['vat_law_text', 'vat_rate_order', 'allocation_page']) await fetch(`${FAKES}/__taxwatch?id=${id}&mode=ok`)
  await api(tok, { action: 'tax-watch' })
  await api(tok, { action: 'tax-watch-ack', id: 'vat_law_text' }); await api(tok, { action: 'tax-watch-ack', id: 'vat_rate_order' }); const w3 = await api(tok, { action: 'tax-watch' })
  // inside a document: the note, with the allocation number and the rule behind it
  await go(`/documents/${A}`); await page.waitForSelector('.fin-taxnote', { timeout: 15000 })
  const note = await page.locator('.fin-taxnote').innerText()
  await page.locator('.fin-taxnote__more').click(); await page.waitForTimeout(400)
  const report = await page.locator('.fin-taxnote__report').innerText().catch(() => '')
  const noteShot = await shot('138-compliance-note')
  await go('/documents'); await page.fill('input[type=search], .fin-search input', 'ZZ-TAX').catch(() => {}); await page.waitForTimeout(900)
  const marks = await page.locator('tbody tr .fin-duppill.is-tax').count()
  sql(`delete from fin_documents where supplier_name like 'ZZ-TAX-%'`)
  record('TAX', 'סוכן הציות: בדיקת כל מסמך מול מאגר הכללים, הערות, מעקב אחרי המקורות וחבילה לרו״ח', 'ביקורת רושמת שינוי ביומן עם גרסאות הכללים ולא משנה מסמך; עובד נדחה; 8 מדדים; הערות על מספר הקצאה, שיעור מע״מ וקיזוז דלק; חוברת עם 10 גיליונות; 26 כללים עם מקור; אישור רו״ח נשמר; מעקב: עמוד שהשתנה, ערך שנעלם ועמוד חסום מסומנים, והכלל מסומן לבדיקה; אישור "בדקתי" רק למנהל; ההערה בתוך המסמך',
    `ריצות: ${run1.data.ok}/${run1.data.checked} → ${run2.data.changed} שינויים; יומן: ${logged.slice(0, 90)}; המסמך: ${untouched}; עובד: ${emp.status}; מדדים: ${figs}; תור: ${/מספר הקצאה/.test(qText)}/${/15\.0%/.test(qText)}/${/ביתר/.test(qText)}; גיליונות: ${sheets} ${/מע״מ תשומות/.test(bookHas)}; כללים: ${rules} ${/18%/.test(rateText)} ${/רשומות/.test(rateText)}; אישור: ${confirmedUi}/${confirmedDb}; מעקב: ${w1.data.unchanged}/10 → ${st('vat_law_text')},${st('vat_rate_order')},${st('allocation_page')}; מסך: ${/העמוד השתנה/.test(watchText)}/${/לא נקרא/.test(watchText)}; כלל מסומן: ${rateMarked}; יומן מקורות: ${stillValue}; בדקתי: עובד ${ackE.status}, מנהל ${ack.data.ok}; אחרי: ${w3.data.unchanged}; הערה: ${/מספר הקצאה/.test(note)} ${/גרסה/.test(report)}; סימון ברשימה: ${marks}`,
    run1.data.ok === true && run2.data.changed >= 1 && /^[1-9]\d*\|/.test(logged) && /vat_rate@2025-01/.test(logged) && untouched === '30000.00/5400.00/35400.00/review' && emp.status === 403 && figs === 8
    && /מספר הקצאה/.test(qText) && /15\.0%/.test(qText) && /ביתר/.test(qText) && Number(sheets) >= 10 && /כל המסמכים/.test(bookHas) && /מע״מ תשומות/.test(bookHas) && rules === 26 && /18%/.test(rateText) && /רשומות/.test(rateText) && confirmedUi && confirmedDb === 'admin@kurkoos.test'
    && w1.data.unchanged === 10 && st('vat_law_text') === 'changed' && st('vat_rate_order') === 'value_missing' && st('allocation_page') === 'unreachable' && /העמוד השתנה/.test(watchText) && /לא נקרא/.test(watchText) && rateMarked && Number(stillValue) >= 2
    && ackE.status === 403 && ack.data.ok === true && w3.data.unchanged === 10 && /מספר הקצאה/.test(note) && /גרסה/.test(report) && marks >= 2, [taxShot, rulesShot, watchShot, noteShot])
}

// REPORT: the report for the accountant. A person chooses documents (a filter, then "all shown"; or a selection made on
// the documents screen), sees the figures before making the file, and downloads a right-to-left Hebrew workbook with
// links to the originals, a CSV, and a page to print.
{
  sql(`delete from fin_documents where supplier_name like 'ZZ-REP%'`)   // what an interrupted run left behind
  const biz = sql('select id from fin_businesses order by sort limit 1')
  const mk = (name, o) => sql(`insert into fin_documents (status, source, supplier_name, supplier_vat_id, doc_type, doc_number, currency, issue_date, business_id, category, amount_before_vat, vat_amount, total_amount, description, confidence) values ('${o.status || 'approved'}','upload','${name}','514000009','${o.type || 'invoice'}','${o.num}','${o.cur || 'ILS'}','2026-08-10','${biz}','חומרי בניין', ${o.net ?? 'null'}, ${o.vat ?? 'null'}, ${o.total}, '${o.desc || ''}', 0.95) returning id`).split('\n')[0]
  const A = mk('ZZ-REP ספק ראשון', { num: 'RP-1', net: 1000, vat: 180, total: 1180, desc: 'צבע "לבן" & שפכטל' })
  const B = mk('ZZ-REP ספק ראשון', { num: 'RP-2', type: 'credit', net: 200, vat: 36, total: 236 })
  const Cc = mk('ZZ-REP Foreign Ltd', { num: 'RP-3', type: 'receipt', cur: 'USD', total: 50 })
  const D = mk('ZZ-REP ספק שני', { num: 'RP-4', net: 500, vat: 90, total: 590, status: 'review' })
  const tokRep = await login('admin@kurkoos.test', 'Passw0rd!x')
  for (const id of [A, B, Cc]) await rest(`fin_documents?id=eq.${id}`, tokRep, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'approved' }) })
  // the merged screen opens on last month with approved documents only: all periods, and the one waiting for review let in on purpose
  const openReport = async () => {
    await go('/report'); await page.waitForSelector('.fin-rep__when', { timeout: 15000 })
    await page.locator('.fin-rep__period', { hasText: 'כל התקופות' }).click()
    await page.fill('.fin-rep__search input', 'ZZ-REP'); await page.waitForTimeout(500)
  }
  await openReport()
  const approvedOnly = await page.locator('.fin-rep__list > li:not(.fin-rep__month)').count()
  const waitingNote = (await page.locator('.fin-rep__ready').innerText().catch(() => '')).replace(/\s+/g, ' ')
  await page.locator('.fin-rep__ready').getByText('לכלול אותם בכל זאת').click(); await page.waitForTimeout(400)
  const emptyBar = approvedOnly === 3 && /מסמך אחד בתקופה עוד לא אושר/.test(waitingNote) ? 1 : 0
  const shownRows = await page.locator('.fin-rep__list > li:not(.fin-rep__month)').count()
  const bar = `${(await page.locator('.fin-rep__bar').innerText()).replace(/[‎‏]/g, '').replace(/\s+/g, ' ')} ${(await page.locator('.fin-rep__summary').innerText()).replace(/[‎‏]/g, '').replace(/\s+/g, ' ')}`
  const repShot = await shot('139-accountant-report')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /הפקת דוח לרואה החשבון/ }).click()])
  const xl = `${OUT}/accountant-report.xlsx`; await dl.saveAs(xl); const fileName = dl.suggestedFilename()
  const part = (p) => execSync(`unzip -p ${xl} ${p}`, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const wbXml = part('xl/workbook.xml'); const s1 = part('xl/worksheets/sheet1.xml'); const s3 = part('xl/worksheets/sheet3.xml'); const rels = part('xl/worksheets/_rels/sheet1.xml.rels')
  const sheetNames = [...wbXml.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1])
  const rtl = [1, 2, 3, 4].every((i) => /<sheetView rightToLeft="1"/.test(part(`xl/worksheets/sheet${i}.xml`)))
  const linkTargets = [...rels.matchAll(/Target="([^"]+)"/g)].map((m) => m[1])
  const linkOk = linkTargets.length === 4 && [A, B, Cc, D].every((id) => linkTargets.some((t) => t.endsWith(`/admin/finance/documents/${id}`)))
  // a link from the file opens the document in the system
  await go(linkTargets.find((t) => t.endsWith(A)).replace(/^https?:\/\/[^/]+\/admin\/finance/, '')); const opened = await page.locator('.fin-panel, .fin-docpanel, [class*="panel"]').first().innerText().catch(() => '')
  await openReport(); await page.locator('.fin-rep__ready').getByText('לכלול אותם בכל זאת').click(); await page.waitForTimeout(400)
  const [cdl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV', exact: true }).click()])
  const csvPath = `${OUT}/accountant-report.csv`; await cdl.saveAs(csvPath); const csv = fs.readFileSync(csvPath, 'utf8')
  await page.getByRole('button', { name: /PDF/ }).click(); await page.waitForTimeout(600)
  const printFrame = await page.evaluate(() => { const f = [...document.querySelectorAll('iframe[srcdoc]')].pop(); return f ? /<html dir="rtl" lang="he">/.test(f.srcdoc) && /דוח הוצאות/.test(f.srcdoc) && /ZZ-REP ספק שני/.test(f.srcdoc) : false })
  // a selection made on the documents screen arrives ticked
  await go('/documents'); await page.fill('input[type=search], .fin-search input', 'ZZ-REP ספק ראשון').catch(() => {}); await page.waitForTimeout(900)
  for (const r of await page.locator('tbody tr input[type=checkbox]').all()) await r.check()
  await page.locator('.fin-bulk [aria-label="פעולות נוספות"]').click(); await page.getByText('דוח לרואה החשבון מהמסמכים שנבחרו').click(); await page.waitForSelector('.fin-rep__bar.is-on', { timeout: 10000 })
  const fromDocs = (await page.locator('.fin-rep__bar > header strong').innerText()).trim()
  const stored = await page.evaluate(() => sessionStorage.getItem('fin-report-ids'))
  const logged = sql("select count(*) from fin_audit where action='exported_excel' and changes->>'report'='accountant'")
  sql(`delete from fin_documents where supplier_name like 'ZZ-REP%'`)
  record('REPORT', 'דוח ושליחה לרו״ח: תקופה, מסמכים, סיכום, Excel מימין לשמאל, CSV ו-PDF', 'כברירת מחדל רק מאושרים (3) והודעה שמסמך אחד עוד לא אושר; "לכלול אותם בכל זאת" מציג 4, כולם מסומנים; הסיכום: 1,180 − 236 + 590 = 1,534 ₪ (הדולר לא בסכום), מע״מ 234, לקיזוז 234; קובץ עם שם לפי הפורמט, 3 גיליונות בעברית ורשימות מוסתרות, כולם RTL; כותרת ראשונה "ספק"; קישור לכל מסמך שנפתח במערכת; תווים מיוחדים נשמרים; CSV עם BOM; עמוד הדפסה RTL; בחירה ממסך המסמכים מגיעה מסומנת ואינה נשמרת בדפדפן; הפעולה ביומן',
    `ריק: ${emptyBar}; שורות: ${shownRows}; סרגל: ${bar.slice(0, 150)}; קובץ: ${fileName}; גיליונות: ${sheetNames.join(' | ')}; RTL: ${rtl}; A3: ${/<c r="A3"[^>]*>.*?<t[^>]*>ספק<\/t>/.test(s1)}; קישורים: ${linkTargets.length} ${linkOk}; נפתח: ${/ZZ-REP ספק ראשון/.test(opened)}; תווים: ${/צבע &quot;לבן&quot; &amp; שפכטל/.test(s1)}; בדיקות: ${/ZZ-REP/.test(s3)}; CSV: ${csv.charCodeAt(0) === 0xfeff} ${csv.trim().split('\r\n').length} שורות; הדפסה: ${printFrame}; מהמסמכים: ${fromDocs}; באחסון: ${stored}; יומן: ${logged}`,
    emptyBar === 1 && shownRows === 4 && /4 מסמכים נבחרו/.test(bar) && /1,534\.00/.test(bar) && /234\.00/.test(bar) && /דוח הוצאות/.test(bar) && /^דוח הוצאות – .+ – אוגוסט 2026\.xlsx$/.test(fileName)
    && sheetNames.join('|') === 'דוח הוצאות לרואה החשבון|סיכום הוצאות|מסמכים לבדיקה|רשימות' && rtl && /<c r="A3"[^>]*>.*?<t[^>]*>ספק<\/t>/.test(s1) && linkOk && /ZZ-REP ספק ראשון/.test(opened) && /צבע &quot;לבן&quot; &amp; שפכטל/.test(s1) && !/�|\?\?\?/.test(s1)
    && csv.charCodeAt(0) === 0xfeff && csv.trim().split('\r\n').length === 5 && printFrame && /^2 מסמכים נבחרו/.test(fromDocs) && stored === null && Number(logged) >= 1, [repShot])
}

// SYNC2: two-way sync with Google Drive. What a person does in Drive itself to the archive's files is followed by the
// system (a rename, a trashing, a restore, a move to a month folder, a move to a folder of their own), a file that
// vanished is put back, folders a person makes here exist in Drive, and nothing is followed when two-way sync is off.
{
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x'); const tokE = await login('worker@kurkoos.test', 'W0rker!xx')
  sql("insert into fin_settings (key, value) values ('drive_two_way', 'true') on conflict (key) do update set value = 'true'"); sql("delete from fin_settings where key = 'drive_sync_state'")
  const T = sql("select id from fin_cloud_targets where provider='gdrive' and status='active' order by created_at limit 1")
  const FN = `חוזים ${Date.now().toString(36)}`   // a folder name of this run only
  const drive = async () => (await (await fetch(`${FAKES}/__drive`)).json()).items
  const fileOf = async (doc, anyState = false) => (await drive()).find((f) => f.appProperties?.kd === doc && (anyState || !f.trashed))
  const rowOf = (doc) => sql(`select status || '|' || excluded || '|' || coalesce(organized_name,'') || '|' || coalesce(folder_key,'') || '|' || coalesce(folder_path,'') || '|' || coalesce(error,'') from fin_drive_files where target_id='${T}' and document_id='${doc}'`).split('|')
  const sync = async (extra = {}) => (await api(tok, { action: 'drive-sync', target_id: T, quick: true, ...extra })).data.from_drive[0]
  // a clean, verified archive to start from, and the first reading of Drive's change list
  for (let i = 0; i < 6; i++) { const r = await api(tok, { action: 'drive-reconcile', target_id: T }); if (r.data.results?.[0]?.status !== 'running') break }
  await api(tok, { action: 'drive-run', target_id: T })
  const first = await sync()
  const pick = (where, n) => sql(`select f.document_id from fin_drive_files f join fin_documents d on d.id = f.document_id where f.target_id='${T}' and f.status='verified' and ${where} order by f.document_id limit ${n}`).split('\n').filter(Boolean)
  const [dRename, dTrash, dMonth, dOwn, dGone, dFolder] = pick("d.status = 'review'", 6); const [dApproved] = pick("d.status in ('approved','sent')", 1)
  const enough = [dRename, dTrash, dMonth, dOwn, dGone, dFolder, dApproved].every(Boolean)
  // 1. renamed in Drive
  const nameBefore = rowOf(dRename)[2]
  await fetch(`${FAKES}/__drive?doc=${dRename}&rename_to=${encodeURIComponent('שם שנתתי ב-Drive.pdf')}`)
  // 2. trashed in Drive
  const trashedFileId = (await fileOf(dTrash)).id
  await fetch(`${FAKES}/__drive?trash=${dTrash}`)
  // 3. moved in Drive into another company's month folder (a document in review), and an approved one too
  const before3 = sql(`select coalesce(business_id::text,'') || '|' || coalesce(accounting_period,'') from fin_documents where id='${dMonth}'`)
  // a month folder that is really in Drive now: a row whose folder was removed in Drive by an earlier scenario is not a place a person can move a file to
  const liveFolders = new Set((await drive()).filter((f) => !f.trashed).map((f) => f.id))
  const dest = sql(`select key || '|' || drive_folder_id from fin_drive_folders where target_id='${T}' and key ~ '^b:[0-9a-f-]{36}/[0-9]{4}/[0-9]{2}$' and drive_folder_id <> (select drive_folder_id from fin_drive_files where target_id='${T}' and document_id='${dMonth}') and drive_folder_id <> (select drive_folder_id from fin_drive_files where target_id='${T}' and document_id='${dApproved}') order by key`).split('\n').map((l) => l.split('|')).find((l) => liveFolders.has(l[1])) || []
  const destBiz = dest[0].slice(2, 38); const destPeriod = `${dest[0].split('/')[1]}-${dest[0].split('/')[2]}`
  await fetch(`${FAKES}/__drive?doc=${dMonth}&move_to=${dest[1]}`); await fetch(`${FAKES}/__drive?doc=${dApproved}&move_to=${dest[1]}`)
  const beforeApproved = sql(`select coalesce(business_id::text,'') || '|' || coalesce(accounting_period,'') from fin_documents where id='${dApproved}'`)
  // 4. moved in Drive into a folder the person made there (the system never saw it)
  await fetch(`${FAKES}/__drive?doc=${dOwn}&move_to=${encodeURIComponent('תיקייה פרטית שלי')}&make=1`)
  // 5. deleted for good in Drive
  await fetch(`${FAKES}/__drive?remove=${dGone}`)
  const s1 = await sync()
  const r1 = rowOf(dRename); const r2 = rowOf(dTrash); const r3 = rowOf(dMonth); const r4 = rowOf(dOwn); const rA = rowOf(dApproved)
  const after3 = sql(`select coalesce(business_id::text,'') || '|' || coalesce(accounting_period,'') from fin_documents where id='${dMonth}'`)
  const afterApproved = sql(`select coalesce(business_id::text,'') || '|' || coalesce(accounting_period,'') from fin_documents where id='${dApproved}'`)
  const docStill = sql(`select count(*) from fin_documents where id='${dTrash}'`)
  await api(tok, { action: 'drive-run', target_id: T })
  const goneBack = !!(await fileOf(dGone)); const trashStays = !(await fileOf(dTrash)) && rowOf(dTrash)[0] === 'withdrawn'
  // the full check agrees with what was followed: nothing is "corrected" back
  let rec = null; for (let i = 0; i < 6; i++) { rec = (await api(tok, { action: 'drive-reconcile', target_id: T })).data.results?.[0]; if (rec?.status !== 'running') break }
  const kept = (await fileOf(dRename))?.name === 'שם שנתתי ב-Drive.pdf' && (await fileOf(dOwn))?.path.includes('תיקייה פרטית שלי') && (await fileOf(dMonth))?.parents[0] === dest[1]
  const s2 = await sync()
  // the screen: the trash, a restore from it, the activity of the renamed file, the accounts
  await go('/drive'); await page.waitForSelector('.fin-dm__view', { timeout: 20000 })
  const navViews = await page.locator('.fin-dm__view').allInnerTexts()
  await page.locator('.fin-dm__view', { hasText: 'אשפה' }).click(); await page.waitForSelector('.fin-dm__row:not(.is-head)')
  const trashRows = await page.locator('.fin-dm__row:not(.is-head)').count(); const trashText = await page.locator('.fin-dm__list').innerText()
  const syncShot = await shot('140-drive-trash')
  await page.locator('.fin-dm__row:not(.is-head) .fin-dm__more').first().click(); await page.locator('.fin-dm__menu button', { hasText: 'שחזור מהאשפה' }).click()
  await page.waitForSelector('.fin-dm__note.is-ok, .fin-dm__note.is-warn, .fin-dm__note.is-bad', { timeout: 60000 }).catch(() => {})
  const restoreNote = await page.locator('.fin-dm__note').first().innerText().catch(() => '')
  const restored = await fileOf(dTrash); const rBack = rowOf(dTrash)
  // a folder of the person's own, made on the screen: it exists in Drive; a document moved into it stays there with its company
  await page.locator('.fin-dm__view', { hasText: 'התיקייה שלי' }).click(); await page.waitForTimeout(400)
  await page.getByRole('button', { name: /תיקייה חדשה/ }).click(); await page.locator('.fin-modal input').fill(FN); await page.locator('.fin-modal .fin-btn--primary').click()
  await page.waitForFunction(() => /נוצרה ב-Google Drive/.test(document.querySelector('.fin-dm__note')?.textContent || ''), null, { timeout: 30000 }).catch(() => {})
  const madeInDrive = (await drive()).find((f) => f.name === FN && f.mimeType.includes('folder') && !f.trashed)
  const folderTile = await page.locator('.fin-dm__folder.is-manual', { hasText: FN }).count()
  const fkey = sql(`select key from fin_drive_folders where target_id='${T}' and name='${FN}' and key ~ 'm:[0-9a-f]+$' limit 1`)
  const bizBefore = sql(`select coalesce(business_id::text,'') from fin_documents where id='${dFolder}'`)
  const pin = await api(tok, { action: 'drive-pin', target_id: T, ids: [dFolder], folder: fkey })
  const inFolder = (await fileOf(dFolder))?.parents[0] === madeInDrive?.id; const bizAfter = sql(`select coalesce(business_id::text,'') from fin_documents where id='${dFolder}'`)
  const delFull = await api(tok, { action: 'drive-folder', target_id: T, op: 'delete', key: fkey })
  // inside the folder: a file uploaded here keeps its place from the first moment; the folder gets a star
  await page.locator('.fin-dm__folder.is-manual', { hasText: FN }).click(); await page.waitForSelector('[data-testid=drive-upload-here]', { state: 'attached', timeout: 10000 })
  const upFile = `${OUT}/upload-into-folder-${Date.now()}.pdf`; fs.writeFileSync(upFile, `%PDF-1.4\n% a file for the folder test ${Date.now()}\n`)
  await page.locator('[data-testid=drive-upload-here]').setInputFiles(upFile)
  await page.waitForFunction(() => /ייכנס לתיקייה/.test(document.querySelector('.fin-dm__note')?.textContent || ''), null, { timeout: 30000 }).catch(() => {})
  const upNote = await page.locator('.fin-dm__note').first().innerText().catch(() => '')
  const upPinned = sql(`select count(*) from fin_drive_folders p join fin_documents d on p.key = 'pin:' || d.id where p.target_id='${T}' and p.name='${fkey}' and d.file_name like 'upload-into-folder-%'`)
  await page.locator('.fin-dm__crumb').first().click(); await page.waitForTimeout(400)
  await page.locator('.fin-dm__folders > li', { hasText: FN }).locator('.fin-dm__star').click()
  await page.locator('.fin-dm__view', { hasText: 'מסומנים בכוכב' }).click(); await page.waitForTimeout(400)
  const starredFolder = await page.locator('.fin-dm__folder', { hasText: FN }).count()
  await page.locator('.fin-dm__folders > li', { hasText: FN }).locator('.fin-dm__star').click()
  sql(`delete from fin_documents where file_name like 'upload-into-folder-%'`)
  await fetch(`${FAKES}/__drive?folder_rename=${encodeURIComponent(FN)}&to=${encodeURIComponent(`${FN} חדש`)}`)
  const s3 = await sync(); const pathAfterRename = rowOf(dFolder)[4]
  const unpin = await api(tok, { action: 'drive-pin', target_id: T, ids: [dFolder], folder: null }); const backHome = /\d{4}\//.test(rowOf(dFolder)[4]) && !rowOf(dFolder)[4].includes(FN)
  const delEmpty = await api(tok, { action: 'drive-folder', target_id: T, op: 'delete', key: fkey }); const folderGone = !(await drive()).some((f) => f.id === madeInDrive?.id && !f.trashed)
  // activity and accounts
  await go('/drive'); await page.locator('.fin-dm__view', { hasText: 'כל הקבצים' }).click(); await page.fill('.fin-dm__search input', 'שם שנתתי'); await page.waitForTimeout(600)
  await page.locator('.fin-dm__name').first().click(); await page.waitForSelector('.fin-dm__history ol', { timeout: 10000 }).catch(() => {})
  const history = await page.locator('.fin-dm__history').innerText().catch(() => '')
  await page.fill('.fin-dm__search input', ''); await page.locator('.fin-dm__view', { hasText: 'חשבונות מחוברים' }).click(); await page.waitForSelector('.fin-dm__account', { timeout: 10000 }).catch(() => {})
  const accText = await page.locator('.fin-dm__accounts').innerText().catch(() => ''); const accShot = await shot('141-drive-accounts')
  await page.locator('.fin-dm__view', { hasText: 'שותפו איתי' }).click(); await page.waitForSelector('.fin-dm__sharedrow', { timeout: 10000 }).catch(() => {}); const sharedText = await page.locator('.fin-dm__sharedwrap').innerText().catch(() => '')
  // an immediate notice from Drive: the channel the system opened is called, and the change is followed without anybody pressing anything
  await go('/')   // away from the Drive screen, so its own once-a-minute reading is not what follows the change
  await fetch(`${FAKES}/__drive?doc=${dOwn}&rename_to=${encodeURIComponent('שם שהגיע בהתראה.pdf')}`)
  const ch = (await (await fetch(`${FAKES}/__drive_channel`)).json()).channel
  const hook = (token) => fetch('http://127.0.0.1:5180/api/finance-drive-hook', { method: 'POST', headers: { 'x-goog-channel-id': ch?.id || '', 'x-goog-channel-token': token, 'x-goog-resource-state': 'change' } })
  const badHook = await hook('not-the-token'); const goodHook = await hook(ch?.token || ''); const hookBody = await goodHook.json().catch(() => ({}))
  const pushedName = rowOf(dOwn)[2]
  // an employee may not sync or make folders
  const empSync = await api(tokE, { action: 'drive-sync', target_id: T }); const empFolder = await api(tokE, { action: 'drive-folder', target_id: T, op: 'create', name: 'x' })
  // two-way off: nothing is followed, and the full check puts the name back
  await api(tok, { action: 'drive-two-way', on: false })
  await fetch(`${FAKES}/__drive?doc=${dFolder}&rename_to=${encodeURIComponent('renamed-while-off.pdf')}`)
  const sOff = await sync(); const nameOff = rowOf(dFolder)[2]
  for (let i = 0; i < 6; i++) { const r = (await api(tok, { action: 'drive-reconcile', target_id: T })).data.results?.[0]; if (r?.status !== 'running') break }
  await api(tok, { action: 'drive-run', target_id: T })
  const putBack = (await fileOf(dFolder))?.name === nameOff
  // a second Google account: connected from the accounts view, kept apart from the first, then disconnected
  await fetch(`${FAKES}/__next_account?email=second@kurkoos.test`)
  await go('/drive'); await page.locator('.fin-dm__view', { hasText: 'חשבונות מחוברים' }).first().click(); await page.waitForSelector('.fin-dm__account', { timeout: 10000 }).catch(() => {})
  await page.getByRole('button', { name: /חיבור חשבון Google נוסף/ }).first().click()
  await page.waitForURL(/drive(\?|$)/, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1500)
  await fetch(`${FAKES}/__next_account?email=`)
  const twoTargets = sql("select string_agg(account_email, ',' order by created_at) from fin_cloud_targets where provider='gdrive' and status <> 'revoked'")
  const T2 = sql("select id from fin_cloud_targets where provider='gdrive' and account_email='second@kurkoos.test' limit 1")
  const acc2 = await api(tok, { action: 'drive-accounts' }); const mixed = sql(`select count(*) from fin_drive_files a join fin_drive_files b on a.drive_file_id = b.drive_file_id and a.target_id <> b.target_id where a.drive_file_id is not null`)
  if (T2) await api(tok, { action: 'cloud-disconnect', target_id: T2 })
  const afterDisconnect = sql("select count(*) from fin_cloud_targets where provider='gdrive' and status <> 'revoked'")
  const logged = sql(`select string_agg(distinct action, ',' order by action) from fin_drive_events where target_id='${T}' and action in ('renamed_in_drive','moved_in_drive','trashed_in_drive','restored_by_user','folder_created','folder_renamed_in_drive','folder_deleted','missing')`)
  record('SYNC2', 'סנכרון דו-כיווני עם Google Drive: שינויים שנעשו ב-Drive מתעדכנים במערכת', 'שינוי שם ב-Drive נשמר; קובץ שהועבר לפח ב-Drive יוצא לאשפה, המסמך נשאר ולא עולה שוב, ושחזור מחזיר את אותו קובץ; העברה לתיקיית חודש של חברה אחרת משנה חברה וחודש (מסמך מאושר רק נשאר במקומו); העברה לתיקייה פרטית נשמרת; קובץ שנמחק לצמיתות משוחזר; הבדיקה המלאה לא מחזירה כלום אחורה; תיקייה שנוצרת במסך קיימת ב-Drive, שינוי שמה ב-Drive מתעדכן, מחיקה רק כשהיא ריקה; היסטוריה, חשבונות ורשימת "שותפו איתי" (בהרשאה הרחבה); העלאה לתיקייה, כוכב לתיקייה, התראה מיידית מ-Drive, חשבון Google שני בנפרד; עובד נדחה; כשהסנכרון הדו-כיווני כבוי השם חוזר',
    `מספיק מסמכים: ${enough}; קריאה ראשונה: ${first.first}; אחרי שינויים: ${s1.renamed}/${s1.trashed}/${s1.moved}/${s1.missing} (שגיאה: ${s1.error}); שם: ${r1[2]} (היה ${nameBefore.slice(0, 20)}…); פח: ${r2[0]}|${r2[1]}|${r2[5]} מסמך קיים ${docStill} נשאר בפח ${trashStays}; חודש: ${before3} → ${after3} (יעד ${destBiz.slice(0, 8)}|${destPeriod}, תיקייה ${r3[3] === dest[0]}); מאושר: ${beforeApproved === afterApproved} ${rA[3]}; פרטית: ${r4[3]} ${r4[4].slice(-28)}; נעלם ושוחזר: ${goneBack}; בדיקה מלאה: ${rec?.status} תוקנו ${rec?.corrected} נשמר ${kept}; קריאה חוזרת: ${s2.renamed + s2.moved + s2.trashed}; תצוגות: ${navViews.length}; אשפה: ${trashRows} ${/בפח של Drive/.test(trashText)}; שחזור: "${restoreNote.slice(0, 40)}" ${rBack[0]} אותו קובץ ${restored?.id === trashedFileId}; תיקייה: ב-Drive ${!!madeInDrive} אריח ${folderTile} העברה ${pin.data.moved} בתיקייה ${inFolder} חברה ${bizBefore === bizAfter}; מחיקה מלאה: ${delFull.status}; שינוי שם ב-Drive: ${s3.folders} "${pathAfterRename.slice(-12)}"; חזרה: ${unpin.data.moved} ${backHome}; מחיקה ריקה: ${delEmpty.data.ok} ${folderGone}; היסטוריה: ${/השם שונה ב-Google Drive/.test(history)}; חשבונות: ${/office@kurkoos\.test/.test(accText)} ${/סנכרון דו-כיווני/.test(accText)} ${/כל ה-Drive של החשבון/.test(accText)} התראות ${/התראות מיידיות מ-Drive פעילות/.test(accText)}; שותפו: ${/חוזה שכירות משרד/.test(sharedText)} ${/לצפייה בלבד/.test(sharedText)}; העלאה לתיקייה: "${upNote.slice(0, 30)}" ${upPinned}; כוכב: ${starredFolder}; התראה: ${badHook.status}/${goodHook.status} ${hookBody.followed} "${pushedName}"; חשבון שני: ${twoTargets} כרטיסים ${acc2.data.accounts?.length} מעורב ${mixed} אחרי ניתוק ${afterDisconnect}; עובד: ${empSync.status}/${empFolder.status}; כבוי: ${sOff.renamed} "${nameOff.slice(0, 12)}" חזר ${putBack}; יומן: ${logged}`,
    enough && first.first === true && s1.renamed === 1 && s1.trashed === 1 && s1.moved === 3 && s1.missing === 1 && !s1.error && r1[2] === 'שם שנתתי ב-Drive.pdf' && r2[0] === 'withdrawn' && r2[1] === 'true' && /הועבר לפח ב-Google Drive/.test(r2[5]) && docStill === '1' && trashStays
    && after3 === `${destBiz}|${destPeriod}` && after3 !== before3 && beforeApproved === afterApproved && r3[3] === dest[0] && /תיקייה פרטית שלי/.test(r4[4]) && r4[3] === 'pin' && goneBack && rec?.status === 'completed' && !rec?.corrected && kept && s2.renamed + s2.moved + s2.trashed === 0
    && navViews.length === 11 && trashRows >= 1 && /בפח של Drive/.test(trashText) && /שוחזר/.test(restoreNote) && rBack[0] === 'verified' && restored?.id === trashedFileId
    && !!madeInDrive && folderTile === 1 && pin.data.moved === 1 && inFolder && bizBefore === bizAfter && delFull.status === 409 && s3.folders === 1 && pathAfterRename.endsWith(`${FN} חדש`) && unpin.data.moved === 1 && backHome && delEmpty.data.ok === true && folderGone
    && /השם שונה ב-Google Drive/.test(history) && /office@kurkoos\.test/.test(accText) && /סנכרון דו-כיווני/.test(accText) && /כל ה-Drive של החשבון/.test(accText) && /התראות מיידיות מ-Drive פעילות/.test(accText) && /חוזה שכירות משרד/.test(sharedText) && /לצפייה בלבד/.test(sharedText) && /ייכנס לתיקייה/.test(upNote) && upPinned === '1' && starredFolder === 1 && badHook.status === 401 && goodHook.status === 200 && hookBody.followed === 1 && pushedName === 'שם שהגיע בהתראה.pdf' && twoTargets === 'office@kurkoos.test,second@kurkoos.test' && acc2.data.accounts?.length === 2 && mixed === '0' && afterDisconnect === '1' && empSync.status === 403 && empFolder.status === 403
    && sOff.renamed === 0 && nameOff !== 'renamed-while-off.pdf' && putBack && ['renamed_in_drive', 'moved_in_drive', 'trashed_in_drive', 'restored_by_user', 'folder_created', 'folder_renamed_in_drive', 'folder_deleted', 'missing'].every((a) => String(logged).includes(a)), [syncShot, accShot])
}

// SCANCROP: a photographed receipt is made to look scanned. By WhatsApp (on the server): a real receipt on a dark table
// and a made-up one at an angle on wood are cut to the paper, straightened and whitened, and the photo as it was is kept
// as an attachment; a screenshot (a sheet that fills the picture) is left exactly as it was.
{
  await page.setViewportSize({ width: 1440, height: 900 })
  const tag = Date.now().toString(36)
  // bytes after the end of a JPEG are ignored by every reader: a new file (hash) each run, the same picture
  fs.writeFileSync(`${FIX}/sc-table-${tag}.jpg`, Buffer.concat([fs.readFileSync(new URL('./receipt-on-table.jpg', import.meta.url)), Buffer.from(tag)]))
  const receipt = `<div dir="rtl" style="width:420px;padding:30px;background:#fbfaf6;font:20px monospace;color:#222"><h2 style="text-align:center">קפה הבדיקה ${tag}</h2><p>חשבונית מס/קבלה 4471</p><p>הפוך גדול ×2 36.00</p><hr><p><b>סה״כ לתשלום 54.00</b></p>${'<p>.</p>'.repeat(5)}</div>`
  await page.setViewportSize({ width: 1200, height: 1600 })
  await page.setContent(`<body style="margin:0;height:1600px;display:grid;place-items:center;background:linear-gradient(135deg,#6b4a2f,#3e2a1a)"><div style="transform:perspective(900px) rotateX(18deg) rotateZ(-7deg)">${receipt}</div></body>`)
  fs.writeFileSync(`${FIX}/sc-wood-${tag}.jpg`, await page.screenshot({ type: 'jpeg', quality: 90 }))
  await page.setContent(`<body style="margin:0;background:#fff">${receipt.replace('קפה הבדיקה', 'צילום מסך')}</body>`)
  fs.writeFileSync(`${FIX}/sc-shot-${tag}.jpg`, await page.screenshot({ type: 'jpeg', quality: 90 }))
  await page.setViewportSize({ width: 1440, height: 900 })
  const msg = (id, file) => ({ typeWebhook: 'incomingMessageReceived', idMessage: id, senderData: { chatId: '972543049491@c.us', sender: '972543049491@c.us' }, messageData: { typeMessage: 'imageMessage', fileMessageData: { downloadUrl: `${FAKES}/green/file/${file}`, fileName: file, mimeType: 'image/jpeg' } } })
  const out = []
  // since #509 WhatsApp keeps expense documents only: these new pictures are read as a receipt for this check
  await fetch(`${FAKES}/__claude_receipt?on=1`)
  for (const k of ['table', 'wood', 'shot']) {
    const file = `sc-${k}-${tag}.jpg`
    const before = (await fetch(`${FAKES}/__log`).then((r) => r.json())).claudeDims || []
    const r = await hook(msg(`sc-${k}-${tag}`, file))
    const after = (await fetch(`${FAKES}/__log`).then((r) => r.json())).claudeDims || []
    const dims = after.slice(before.length).concat(after).find(Boolean) || '?'
    const id = r.data.document_id || ''
    const att = id ? sql(`select count(*) from fin_document_attachments where document_id='${id}' and note like 'הצילום המקורי%'`) : '?'
    const sizes = id ? sql(`select d.file_size||'/'||coalesce((select file_size from fin_document_attachments a where a.document_id=d.id and a.note like 'הצילום המקורי%' limit 1)::text, '-') from fin_documents d where d.id='${id}'`) : '?'
    out.push({ k, outcome: r.data.outcome, dims: after[after.length - 1] || dims, att, sizes })
  }
  await fetch(`${FAKES}/__claude_receipt?on=0`)
  const [t, w, s2] = out
  const wh = (d) => String(d).split('x').map(Number)
  record('SCANCROP', 'צילום קבלה נחתך ומיושר כמו סריקה', 'קבלה אמיתית על שולחן כהה וקבלה בזווית על עץ: נחתכות לנייר בלבד, מיושרות ומולבנות, והצילום המקורי נשמר כקובץ מצורף; צילום מסך שכולו דף נשאר כמו שהוא, בלי קובץ מקור נוסף',
    out.map((o) => `${o.k}: ${o.outcome}, נשלח לקריאה ${o.dims}, מקור ${o.att}, גודל ${o.sizes}`).join('; '),
    t.outcome === 'imported' && t.att === '1' && wh(t.dims)[0] < 1224 && w.outcome === 'imported' && w.att === '1' && wh(w.dims)[0] < 900 && wh(w.dims)[1] < 1300
      && s2.outcome === 'imported' && s2.att === '0' && s2.dims === '1200x1600')
}

// CROPEDIT: the crop button, like the document scanner in iPhone Notes. On a photo that came by WhatsApp: the editor
// opens with the corners on the paper, a corner is dragged (the magnifier shows), black and white is chosen, saved: the
// new picture is the document's file, the photo as it was is still the one attachment, the change is in the history and
// Google Drive gets the new picture. A bad path and an employee on someone else's document are refused.
{
  await page.setViewportSize({ width: 1440, height: 900 })
  const id = sql("select id from fin_documents where file_name like 'sc-table-%' order by created_at desc limit 1")
  const before = sql(`select file_path from fin_documents where id='${id}'`)
  const logged0 = Number(sql(`select count(*) from fin_audit where entity_id='${id}' and action='file_cropped'`))
  await go(`/documents/${id}`); await page.waitForTimeout(1500)
  await page.locator('.fin-viewer__crop').first().click()
  await page.waitForSelector('.fin-crop__handle', { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(600)
  const handles = await page.locator('.fin-crop__handle').count()
  const h = page.locator('.fin-crop__handle').nth(1); const bb = await h.boundingBox()
  let loupe = 0
  if (bb) {
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down()
    await page.mouse.move(bb.x + bb.width / 2 - 6, bb.y + bb.height / 2 + 4, { steps: 4 })
    loupe = await page.locator('.fin-crop__loupe').count()
    await page.mouse.up()
  }
  // keyboard: a corner moves with the arrows
  await page.locator('.fin-crop__handle').nth(0).focus(); await page.keyboard.press('ArrowRight')
  const editShot = await shot('119g-crop-corners')
  await page.locator('.fin-crop__txt.is-main').click(); await page.waitForTimeout(700)
  await page.getByRole('radio', { name: 'שחור-לבן' }).click(); await page.waitForTimeout(500)
  const resultShot = await shot('119h-crop-result')
  await page.locator('.fin-crop__txt.is-main').click()
  await page.waitForSelector('.fin-crop', { state: 'detached', timeout: 20000 }).catch(() => {})
  await page.waitForTimeout(800)
  const after = sql(`select file_path||'|'||file_mime from fin_documents where id='${id}'`).split('|')
  const originals = sql(`select count(*) from fin_document_attachments where document_id='${id}' and note like 'הצילום המקורי%'`)
  const logged = String(Number(sql(`select count(*) from fin_audit where entity_id='${id}' and action='file_cropped'`)) - logged0)
  const queued = sql(`select coalesce(string_agg(status, ','), '') from fin_drive_files where document_id='${id}'`)
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x')
  const bad = await api(tok, { action: 'crop-save', document_id: id, path: 'whatsapp/2026-11/x.jpg' })
  const other = sql("select id from fin_documents where created_by is distinct from (select id from auth.users where email='worker@kurkoos.test') and status='review' limit 1")
  const wTok = await login('worker@kurkoos.test', 'W0rker!xx').catch(() => null)
  const emp = wTok ? (await api(wTok, { action: 'crop-save', document_id: other, path: `uploads/2026-11/crop-${other.slice(0, 8)}-abc.jpg` })).status : 'אין עובד'
  record('CROPEDIT', 'כפתור חיתוך ויישור, כמו הסורק ב-Notes', 'העורך נפתח עם ארבע פינות על הנייר; גרירת פינה מציגה זכוכית מגדלת; החצים מזיזים פינה; שחור-לבן; שמירה הופכת את התמונה החדשה לקובץ המסמך, הצילום המקורי נשאר קובץ מצורף אחד, השינוי ביומן ו-Google Drive מקבל את החדשה; נתיב לא תקין ועובד על מסמך של אחר נדחים',
    `פינות: ${handles}, זכוכית מגדלת: ${loupe}; לפני: ${before.split('/').pop()}, אחרי: ${after[0].split('/').pop()} ${after[1]}; מקור: ${originals}; ביומן: ${logged}; Drive: ${queued || 'אין'}; נתיב לא תקין: ${bad.status}; עובד: ${emp}`,
    handles === 4 && loupe === 1 && /^uploads\/\d{4}-\d{2}\/crop-/.test(after[0]) && after[0] !== before && after[1] === 'image/jpeg' && originals === '1' && logged === '1' && !/verified/.test(queued) && bad.status === 400 && emp === 403,
    [editShot, resultShot])
}

// ECON: the economical reading. (1) a clean invoice is read by the small model only; (2) one whose small reading does
// not add up goes to the mid model, which reads it from the start; (3) over the day's cap a file from mail is kept and
// waits for the night, and a person's "read again" still reads it; (4) the agents screen shows the cost and the cap;
// (5) the checks themselves, case by case.
{
  await page.setViewportSize({ width: 1440, height: 900 })
  const { firstReadOk, slim } = await import('../../server/finance/extract.js')
  const today = new Date().toISOString().slice(0, 10)
  const good = { is_financial_document: true, document_class: 'tax_invoice', supplier_name: 'ספק', doc_number: '12', issue_date: today, amount_before_vat: 100, vat_amount: 18, total_amount: 118, currency: 'ILS', supplier_vat_id: '', field_confidence: { total_amount: 0.98, issue_date: 0.95, supplier_name: 0.95, doc_number: 0.95 } }
  const checks = [
    firstReadOk(good).ok,
    firstReadOk({ ...good, total_amount: 150 }).why.join(','),
    firstReadOk({ ...good, is_financial_document: false, document_class: 'quote' }).why.includes('not_financial'),
    firstReadOk({ ...good, supplier_vat_id: '123456789' }).why.join(','),
    firstReadOk({ ...good, supplier_vat_id: '514920271' }).ok,
    firstReadOk({ ...good, field_confidence: { ...good.field_confidence, total_amount: 0.6 } }).why.join(','),
    firstReadOk({ ...good, issue_date: '2015-01-01' }).why.join(','),
    firstReadOk({ ...good, doc_number: '' }).why.join(','),
    firstReadOk({ ...good, vat_amount: 25, total_amount: 125 }).why.join(','),
    slim('שלום\n\n\n\nמצורפת חשבונית' + ' '.repeat(50) + '\n'.repeat(5) + 'x'.repeat(500) + '\nOn Mon, 3 Nov 2026 at 10:00 Dan <d@x.test> wrote:\n' + 'ישן '.repeat(4000)).length < 700,
  ].join(' | ')
  const pdfOf = async (html) => { await page.setContent(`<div dir="rtl" style="font:18px sans-serif;padding:40px">${html}</div>`); return page.pdf({ format: 'A4' }) }
  const tag = Date.now().toString(36)
  const files = { [`חשבונית_${tag}_א.pdf`]: await pdfOf(`<h1>חשבונית מס ${tag}-1</h1><p>סה״כ 1,180</p>`), [`חשבונית_${tag}_ב.pdf`]: await pdfOf(`<h1>חשבונית מס ${tag}-2</h1><p>סה״כ 2,360</p>`), [`חשבונית_${tag}_ג.pdf`]: await pdfOf(`<h1>חשבונית מס ${tag}-3</h1><p>סה״כ 590</p>`) }
  const names = Object.keys(files)
  for (const [n, b] of Object.entries(files)) fs.writeFileSync(`${FIX}/${n}`, b)
  const hashOf = (b) => crypto.createHash('sha256').update(b).digest('hex')
  const fx = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8')); const saved = JSON.stringify(fx)
  const base = fx.answers[Object.keys(fx.answers)[0]]
  const ans = (o) => ({ ...base, is_financial_document: true, document_class: 'tax_invoice', relevance_confidence: 0.97, doc_type: 'invoice', supplier_vat_id: '', customer_name: '', customer_vat_id: '', category: 'אחר', vat_rate: 18, currency: 'ILS', issue_date: today, quality: { blurry: false, cropped: false }, field_confidence: { total_amount: 0.97, issue_date: 0.95, supplier_name: 0.95, doc_number: 0.95, vat_amount: 0.95 }, ...o })
  fx.answers[hashOf(files[names[0]])] = ans({ supplier_name: 'חסכון אחד בע״מ', doc_number: `${tag}-1`, amount_before_vat: 1000, vat_amount: 180, total_amount: 1180 })
  fx.answers[hashOf(files[names[1]])] = ans({ supplier_name: 'חסכון שתיים בע״מ', doc_number: `${tag}-2`, amount_before_vat: 2000, vat_amount: 360, total_amount: 2360 })
  fx.smallAnswers = { ...(fx.smallAnswers || {}), [hashOf(files[names[1]])]: ans({ supplier_name: 'חסכון שתיים בע״מ', doc_number: `${tag}-2`, amount_before_vat: 2000, vat_amount: 360, total_amount: 2630 }) }   // the small model misread the total
  fx.answers[hashOf(files[names[2]])] = ans({ supplier_name: 'חסכון שלוש בע״מ', doc_number: `${tag}-3`, amount_before_vat: 500, vat_amount: 90, total_amount: 590 })
  const when = (h) => new Date(Date.now() - h * 60_000).toISOString()
  fx.mailboxes['invoices@kurkoos.test'].messages.push(
    { id: `e1-${tag}`, date: when(30), subject: `חשבונית ${tag}-1`, from: 'חסכון <a@econ.test>', text: 'מצורף', files: [names[0]] },
    { id: `e2-${tag}`, date: when(20), subject: `חשבונית ${tag}-2`, from: 'חסכון <b@econ.test>', text: 'מצורף', files: [names[1]] })
  fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx, null, 1))
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x')
  const boxId = sql("select id from fin_mailboxes where email='invoices@kurkoos.test'")
  await api(tok, { action: 'sync', mailbox_id: boxId })
  const row = (n) => sql(`select coalesce(extraction->'reading'->>'tier','')||'|'||coalesce((extraction->'reading'->'why')::text,'')||'|'||ai_calls||'|'||coalesce(total_amount::text,'')||'|'||status from fin_documents where file_name='${n}'`).split('|')
  const r1 = row(names[0]); const r2 = row(names[1])
  // (3) the cap: none left for today
  sql("insert into fin_settings (key, value) values ('ai_budget', '{\"day_usd\": 0, \"month_usd\": 20}') on conflict (key) do update set value = excluded.value")
  await page.waitForTimeout(31_000)   // the spend is cached for 30 s in the server
  const fx2 = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8'))
  fx2.mailboxes['invoices@kurkoos.test'].messages.push({ id: `e3-${tag}`, date: when(5), subject: `חשבונית ${tag}-3`, from: 'חסכון <c@econ.test>', text: 'מצורף', files: [names[2]] })
  fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fx2, null, 1))
  await api(tok, { action: 'sync', mailbox_id: boxId })
  const r3 = sql(`select id||'|'||status||'|'||ai_calls||'|'||(issues::text like '%budget_wait%')||'|'||(next_retry_at is not null) from fin_documents where file_name='${names[2]}'`).split('|')
  const cost = await api(tok, { action: 'ai-cost' })
  await go('/agents'); await page.waitForTimeout(1500)
  const card = await page.locator('.fin-aicost').innerText().catch(() => '')
  const costShot = await shot('119f-ai-cost')
  // a person reads it now, whatever the cap
  const reread = await api(tok, { action: 'retry-doc', document_id: r3[0] })
  const r3b = sql(`select status||'|'||ai_calls||'|'||coalesce(total_amount::text,'') from fin_documents where id='${r3[0]}'`)
  const saveCap = await api(tok, { action: 'ai-budget-save', day_usd: 2, month_usd: 20 })
  const empTok = await login('worker@kurkoos.test', 'W0rker!xx').catch(() => null)
  const empSave = empTok ? (await api(empTok, { action: 'ai-budget-save', day_usd: 99, month_usd: 99 })).status : 'אין עובד'
  fs.writeFileSync(`${FIX}/fixtures.json`, saved)
  record('ECON', 'קריאה חסכונית: מודל קטן קודם, הגדול רק כשצריך, ותקציב', 'חשבונית נקייה נקראת רק במודל הקטן (קריאה אחת, ועוד קריאת ההבנה); כשסכומי הקריאה הקטנה לא מסתדרים המודל הגדול קורא מחדש והסכום שלו נשמר; מעל התקציב היומי מסמך מהמייל נשמר בלי קריאה ומחכה ללילה, ו"קריאה מחדש" של אדם קוראת אותו; מסך הסוכנים מראה עלות ותקציב; רק מנהל משנה תקציב; הבדיקות של הקריאה הקטנה',
    `בדיקות: ${checks}; נקייה: ${r1.join(',')}; לא מסתדרת: ${r2.join(',')}; מעל התקציב: ${r3.slice(1).join(',')}; אחרי קריאה ידנית: ${r3b}; עלות: ${JSON.stringify(cost.data).slice(0, 160)}; במסך: "${card.replace(/\s+/g, ' ').slice(0, 120)}"; שמירה: ${saveCap.status}, עובד: ${empSave}`,
    checks === 'true | sum_off | true | vat_id_invalid | true | unsure_total_amount | date_out_of_range | no_number | vat_rate_odd | true'
      && r1[0] === 'small' && r1[2] === '2' && r1[3] === '1180.00'
      && r2[0] === 'escalated' && /sum_off/.test(r2[1]) && r2[2] === '3' && r2[3] === '2360.00'
      && r3[1] === 'failed' && r3[2] === '0' && r3[3] === 'true' && r3[4] === 'true'
      && /^review\|[1-3]\|590\.00$/.test(r3b) && cost.status === 200 && cost.data.caps.day_usd === 0 && cost.data.waiting >= 1 && /עלות הקריאה/.test(card) && /ממתינים לתקציב/.test(card)
      && saveCap.status === 200 && empSave === 403, [costShot])
}

// MODALTYPE: typing in the second field of a dialog stays there. The dialog used to move the cursor back to its first
// field on every keystroke (its focus effect ran on each render), so a name typed into "add phone" went into the number.
{
  await page.setViewportSize({ width: 1440, height: 900 })
  await go('/scanners'); await page.waitForTimeout(1200)
  await page.getByRole('button', { name: /הוספת טלפון/ }).first().click(); await page.waitForTimeout(500)
  await page.locator('.fin-modal input[type=tel]').pressSequentially('0546753512', { delay: 20 })
  await page.locator('.fin-modal input').nth(1).click(); await page.keyboard.type('שלומי קורקוס', { delay: 25 })
  const vals = await page.locator('.fin-modal input').evaluateAll((els) => els.slice(0, 2).map((e) => e.value))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  record('MODALTYPE', 'הקלדה בחלון נשארת בשדה שבו מקלידים', 'בחלון "הוספת טלפון": המספר בשדה הראשון, השם המלא בשדה השני, בלי קפיצה חזרה לשדה הראשון',
    `מספר: "${vals[0]}"; שם: "${vals[1]}"`, vals[0] === '0546753512' && vals[1] === 'שלומי קורקוס')
}

// WAJOURNAL: nothing sent from a registered phone is lost. (1) WhatsApp's private ids: a sender as "…@lid" with the
// phone in another field is taken in; one with no phone anywhere is noted as "number hidden", and linking it to a
// registered phone takes its file in from the journal. (2) A file the live delivery never brought (it is only in the
// provider's journal) is taken in by the catch-up, once; a stranger's file in the journal leaves no trace.
{
  await page.setViewportSize({ width: 1440, height: 900 })
  const pic = async (name, text) => { await page.setContent(`<div dir="rtl" style="font:28px sans-serif;padding:40px;background:#fff">${text}</div>`); fs.writeFileSync(`${FIX}/${name}`, await page.screenshot({ type: 'png' })) }
  const tag = Date.now().toString(36)
  await pic('wa-lid-a.png', `קבלה ${tag} א׳`); await pic('wa-lid-b.png', `קבלה ${tag} ב׳`); await pic('wa-journal.png', `קבלה ${tag} ג׳`); await pic('wa-stranger.png', `קבלה ${tag} ד׳`)
  const msg = (id, sd, file) => ({ typeWebhook: 'incomingMessageReceived', idMessage: id, senderData: sd, messageData: { typeMessage: 'imageMessage', fileMessageData: { downloadUrl: `${FAKES}/green/file/${file}`, fileName: file, mimeType: 'image/png' } } })
  const reg = '972543049491'
  // private ids of this run only: the links a person makes are kept in fin_settings, which the reset keeps
  const lidA = `1${String(Date.now()).slice(-10)}1`; const lidB = `1${String(Date.now()).slice(-10)}2`
  // (1a) a private id with the phone in another field of the sender
  // since #509 WhatsApp keeps expense documents only: these new pictures are read as a receipt for this check
  await fetch(`${FAKES}/__claude_receipt?on=1`)
  const la = await hook(msg(`wl-a-${tag}`, { chatId: `${lidA}@lid`, sender: `${lidA}@lid`, senderName: 'יוגב', senderPhoneNumber: `${reg}@c.us` }, 'wa-lid-a.png'))
  // (1b) a private id and no phone anywhere
  const lb = await hook(msg(`wl-b-${tag}`, { chatId: `${lidB}@lid`, sender: `${lidB}@lid`, senderName: 'שלומי בדיקה' }, 'wa-lid-b.png'))
  const hiddenRow = sql(`select id||'|'||outcome||'|'||coalesce(detail,'') from fin_whatsapp_inbox where message_id='wl-b-${tag}'`).split('|')
  // the journal holds: the hidden-id message, one the webhook never brought from a registered phone, and a stranger's
  const jr = (id, chatId, file, extra = {}) => ({ type: 'incoming', idMessage: id, timestamp: Math.floor(Date.now() / 1000), typeMessage: 'imageMessage', chatId, senderId: chatId, senderName: '', fileName: file, mimeType: 'image/png', ...extra })
  await fetch(`${FAKES}/__green_journal`, { method: 'POST', body: JSON.stringify([
    jr(`wl-b-${tag}`, `${lidB}@lid`, 'wa-lid-b.png', { fileOnly: `${FAKES}/green/file/wa-lid-b.png` }),
    jr(`wj-${tag}`, `${reg}@c.us`, 'wa-journal.png', { downloadUrl: `${FAKES}/green/file/wa-journal.png` }),
    jr(`ws-${tag}`, '972529990000@c.us', 'wa-stranger.png', { downloadUrl: `${FAKES}/green/file/wa-stranger.png` }),
  ]) })
  const tok = await login('admin@kurkoos.test', 'Passw0rd!x')
  const c1 = await api(tok, { action: 'whatsapp-catchup' }); const c2 = await api(tok, { action: 'whatsapp-catchup' })
  const journalDoc = sql(`select count(*) from fin_whatsapp_inbox i join fin_documents d on d.id = i.document_id where i.message_id='wj-${tag}' and d.source='whatsapp'`)
  const strangerRows = sql(`select count(*) from fin_whatsapp_inbox where message_id='ws-${tag}' or phone='972529990000'`)
  // the screen: the hidden row with its control, linked to the registered phone
  await go('/scanners'); await page.waitForTimeout(1800)
  const hiddenUi = await page.locator('.fin-wa__log li', { hasText: 'WhatsApp הסתיר את המספר' }).first().innerText().catch(() => '')
  const waShot = await shot('119e-whatsapp-hidden')
  const link = await api(tok, { action: 'whatsapp-link-hidden', inbox_id: hiddenRow[0], phone: reg })
  const linkedDoc = sql(`select count(*) from fin_whatsapp_inbox i join fin_documents d on d.id = i.document_id where i.message_id='wl-b-${tag}'`)
  const mapped = sql("select value::text from fin_settings where key='whatsapp_lid_map'")
  // a later message from the same private id is now known
  await pic('wa-lid-c.png', `קבלה ${tag} ה׳`)
  const lc = await hook(msg(`wl-c-${tag}`, { chatId: `${lidB}@lid`, sender: `${lidB}@lid`, senderName: 'שלומי בדיקה' }, 'wa-lid-c.png'))
  await fetch(`${FAKES}/__green_journal`, { method: 'POST', body: '[]' })
  await fetch(`${FAKES}/__claude_receipt?on=0`)
  record('WAJOURNAL', 'WhatsApp: שום קובץ מטלפון רשום לא הולך לאיבוד', 'שולח עם מזהה פרטי (@lid) והמספר בשדה אחר נקלט; בלי מספר בכלל נרשם "WhatsApp הסתיר את המספר" עם שם השולח, ושיוך לטלפון רשום קולט את הקובץ מהיומן ומכאן כל הודעה ממנו; קובץ שרק ביומן של הספק נקלט פעם אחת; קובץ של זר לא משאיר שורה',
    `@lid עם מספר: ${la.data.outcome}; בלי מספר: ${lb.data.outcome}, שורה ${hiddenRow[1]} "${hiddenRow[2]}"; השלמה: ${JSON.stringify(c1.data)} ואז ${JSON.stringify(c2.data)}; מהיומן: ${journalDoc}; זר: ${strangerRows}; במסך: "${hiddenUi.replace(/\s+/g, ' ').slice(0, 80)}"; שיוך: ${JSON.stringify(link.data).slice(0, 80)}, מסמך ${linkedDoc}, מפה ${mapped}; הודעה הבאה: ${lc.data.outcome}`,
    la.data.outcome === 'imported' && lb.data.outcome === 'hidden_number' && hiddenRow[1] === 'hidden_number' && hiddenRow[2] === 'שלומי בדיקה'
      && c1.data.imported === 1 && c2.data.imported === 0 && journalDoc === '1' && strangerRows === '0' && /שלומי בדיקה/.test(hiddenUi)
      && link.data.linked === true && linkedDoc === '1' && mapped.includes(`"${lidB}": "${reg}"`) && lc.data.outcome === 'imported', [waShot])
}

// CATPICK: the category field. A document without a category whose supplier's earlier documents carry one gets that
// category chosen ahead of time (saved only with "שמירה"/"אישור"), the list marks the supplier's usual category and puts
// it first, and a category that is not on the list is added from the field itself.
{
  await page.setViewportSize({ width: 1440, height: 900 })
  // a name of this run only: the reset keeps categories, so a fixed name would already exist the next time
  const fresh = `ציוד צילום ${Date.now().toString(36).slice(-5)}`
  sql("delete from fin_documents where doc_number in ('CP-1', 'CP-2', 'CP-3') and supplier_name = 'נגריית הבדיקה בע״מ'")
  const cat = sql("select id||'|'||name from fin_categories where active is not false and name not like 'ציוד צילום%' order by sort desc limit 1").split('|')
  const sup = sql("insert into fin_suppliers (name) values ('נגריית הבדיקה בע״מ') on conflict do nothing returning id").split('\n').find((l) => /^[0-9a-f-]{36}$/.test(l)) || sql("select id from fin_suppliers where name='נגריית הבדיקה בע״מ'")
  const mk = (num, withCat) => sql(`insert into fin_documents (status, source, doc_type, supplier_id, supplier_name, doc_number, issue_date, total_amount, currency${withCat ? ', category_id' : ''}) values ('${withCat ? 'approved' : 'review'}', 'upload', 'invoice', '${sup}', 'נגריית הבדיקה בע״מ', '${num}', '2026-11-01', 1180, 'ILS'${withCat ? `, '${cat[0]}'` : ''}) returning id`).split('\n')[0]
  mk('CP-1', true); mk('CP-2', true); const target = mk('CP-3', false)
  await go(`/documents/${target}`); await page.waitForTimeout(1500)
  if (await page.locator('.fin-auth input[type=email]').count()) { await page.fill('input[type=email]', 'admin@kurkoos.test'); await page.fill('input[type=password]', 'Passw0rd!x'); await page.click('button[type=submit]'); await page.waitForSelector('.fin__main'); await go(`/documents/${target}`); await page.waitForTimeout(1500) }
  const note = await page.locator('.fin-autocat').innerText().catch(() => '')
  const shown = await page.locator('.fin-panel .fin-sel__value').filter({ hasText: cat[1] }).count()
  const savedBefore = sql(`select coalesce(category_id::text, '') from fin_documents where id='${target}'`)
  // the list: the supplier's category first, with its note
  const field = page.locator('.fin-panel label').filter({ has: page.locator('.fin-field__label', { hasText: /^קטגוריה/ }) }).locator('.fin-sel__btn').first()
  await field.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(400)
  const pop = page.locator('.fin-sel__pop').last()
  const first = await pop.locator('.fin-sel__opt').first().innerText().catch(() => '')
  const listShot = await shot('119d-category-list')
  // a new category, typed and added from the list
  await pop.locator('.fin-sel__search input').fill(fresh, { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(300)
  const createRow = await pop.locator('.fin-sel__create').innerText({ timeout: 5000 }).catch(async () => `(אין שורת הוספה; חלוניות פתוחות ${await page.locator('.fin-sel__pop').count()}, משתמש ${await page.locator('.fin__user, .fin__me').first().innerText().catch(() => '?')})`)
  await pop.locator('.fin-sel__create').click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(2500)
  const created = sql(`select count(*) from fin_categories where name='${fresh}'`)
  const pickedNow = await page.locator('.fin-panel .fin-sel__value').filter({ hasText: fresh }).count()
  await page.getByRole('button', { name: 'שמירה', exact: true }).click().catch(() => {}); await page.waitForTimeout(2000)
  const savedAfter = sql(`select coalesce(c.name, '') from fin_documents d left join fin_categories c on c.id = d.category_id where d.id='${target}'`)
  record('CATPICK', 'קטגוריה: בחירה מראש לפי הספק, סימון ברשימה והוספה מהשדה', 'מסמך בלי קטגוריה שלספק שלו יש מסמכים קודמים בקטגוריה: הקטגוריה נבחרת מראש עם הסבר ולא נשמרת עד שמירה; ברשימה היא ראשונה עם "2 מסמכים של הספק"; קטגוריה שלא ברשימה נוספת מהשדה ונשמרת במסמך',
    `מראש: "${note.replace(/\s+/g, ' ').slice(0, 90)}", בשדה ${shown}, במסד לפני שמירה "${savedBefore}"; ראשונה ברשימה: "${first.replace(/\s+/g, ' ')}"; שורת הוספה: "${createRow.replace(/\s+/g, ' ')}", נוצרה ${created}, נבחרה ${pickedNow}; אחרי שמירה: ${savedAfter}`,
    /נבחרה מראש/.test(note) && /2 מתוך 2 המסמכים/.test(note) && shown === 1 && savedBefore === '' && first.includes(cat[1]) && /2 מסמכים של הספק/.test(first)
      && createRow.includes(fresh) && created === '1' && pickedNow === 1 && savedAfter === fresh, [listShot])
}


// CATMERGE: several categories merged into one, with the numbers shown first. MARKET: the integrations marketplace.
{
  const ins = (n) => sql(`insert into fin_categories (name) values ('${n}') returning id`).split('\n')[0]
  const [ca, cb, cc] = ['מיזוג בדיקה א', 'מיזוג בדיקה ב', 'מיזוג בדיקה ג'].map(ins)
  const two = sql("select id||'|'||coalesce(category_id::text,'') from fin_documents where status='review' and total_amount is not null order by created_at limit 2").split('\n').map((x) => x.split('|'))
  for (const [id] of two) sql(`update fin_documents set category_id='${cb}' where id='${id}'`)
  await page.goto(`${APP}/categories`); await page.waitForSelector('.fin-catsum'); await page.waitForTimeout(800)
  const figs = (await page.locator('.fin-catsum').innerText()).replace(/\s+/g, ' ')
  const bars = await page.locator('.fin-catbar').count(); const dots = await page.locator('.fin-catdot').count()
  await page.getByRole('button', { name: 'מיזוג קטגוריות' }).click(); await page.waitForSelector('.fin-cmerge')
  const noPick = await page.getByRole('button', { name: 'בחרו לפחות שתי קטגוריות' }).isDisabled().catch(() => null)
  await page.fill('.fin-cmerge input[type=search]', 'מיזוג בדיקה'); await page.waitForTimeout(200)
  for (let i = 0; i < 3; i++) await page.locator('.fin-cmerge__list input[type=checkbox]').nth(i).check()
  await page.locator('.fin-cmerge__keep label', { hasText: 'מיזוג בדיקה א' }).locator('input').check(); await page.waitForTimeout(200)
  const plan = (await page.locator('.fin-cmerge .fin-bulklines').innerText()).replace(/\s+/g, ' ')
  const mergeShot = await shot('category-merge')
  await page.getByRole('button', { name: /מיזוג 2 קטגוריות לתוך/ }).click(); await page.waitForSelector('.fin-cmerge', { state: 'detached', timeout: 15000 }).catch(() => {}); await page.waitForTimeout(800)
  const moved = sql(`select count(*) from fin_documents where category_id='${ca}'`); const closed = sql(`select count(*) from fin_categories where id in ('${cb}','${cc}') and active=false`); const kept = sql(`select active from fin_categories where id='${ca}'`)
  const toast = (await page.locator('.fin-note').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
  for (const [id, old] of two) sql(`update fin_documents set category_id=${old ? `'${old}'` : 'null'} where id='${id}'`)
  sql(`delete from fin_categories where id in ('${ca}','${cb}','${cc}')`)
  record('CATMERGE', 'קטגוריות: מיזוג של כמה קטגוריות לאחת, עם המספרים לפני', 'מסך הקטגוריות מציג נתונים עם הקשר, נקודת צבע ופס היקף לכל קטגוריה; בחלון המיזוג בוחרים שלוש קטגוריות ואת זו שנשארת; מוצג כמה מסמכים יעברו; אחרי אישור שני המסמכים עוברים, שתי הקטגוריות בארכיון והשלישית פעילה',
    `נתונים: "${figs.slice(0, 120)}"; פסים ${bars}, נקודות ${dots}; בלי בחירה הכפתור חסום: ${noPick}; תוכנית: "${plan.slice(0, 160)}"; עברו ${moved}, נסגרו ${closed}, נשארת פעילה: ${kept}; הודעה: "${toast.slice(0, 90)}"`,
    /מכלל ההוצאות/.test(figs) && /הקטגוריות/.test(figs) && bars > 0 && dots > 0 && /2 מסמכים יעברו ל"מיזוג בדיקה א"/.test(plan) && /עוברת לארכיון/.test(plan) && moved === '2' && closed === '2' && kept === 't' && /מוזגו לתוך "מיזוג בדיקה א"/.test(toast), [mergeShot])

  await page.goto(`${APP}/integrations`); await page.waitForSelector('.fin-app-card'); await page.waitForTimeout(1500)
  const imgs = await page.evaluate(() => [...document.querySelectorAll('.fin-app-card img')].map((i) => i.complete && i.naturalWidth > 0))
  const tabs = (await page.locator('.fin-app-tabs button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '))
  const allCards = await page.locator('.fin-app-card').count()
  await page.locator('.fin-app-tabs button', { hasText: 'מחוברים' }).click(); await page.waitForTimeout(300)
  const linkedCards = await page.locator('.fin-app-card').count(); const linkedOn = await page.locator('.fin-app-card.is-on').count()
  const chips = linkedCards ? (await page.locator('.fin-prov__linked').first().innerText()).replace(/\s+/g, ' ') : ''
  await page.locator('.fin-app-tabs button', { hasText: 'הכול' }).click(); await page.waitForTimeout(300)
  const wizHints = await page.locator('.fin-steps .fin-hint').count()
  await page.locator('.fin-app-card', { hasText: 'Morning' }).first().locator('.fin-prov__acts button').first().click(); await page.waitForTimeout(400)
  await page.locator('.fin-prov__mode button', { hasText: 'מפתחות API' }).click().catch(() => {}); await page.waitForTimeout(300)
  const formHints = (await page.locator('#fin-prov-form').innerText().catch(() => '')).replace(/\s+/g, ' ')
  const marketShot = await shot('integrations-market')
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  record('MARKET', 'תוכנות הנהלת חשבונות: לוגואים, לשוניות, "מחוברים כעת" והסברים ליד השדות', 'לפחות 12 תוכנות עם לוגו שנטען; חמש לשוניות עם מספרים; בלשונית "מחוברים" רק תוכנות מחוברות, עם שם החברה ואופן החיבור; ארבעה הסברים באשף הייצוא; בטופס החיבור הסבר היכן מוצאים את המפתחות, שהם נשמרים מוצפנים, ומתי מסמנים סביבת ניסיון',
    `לוגואים ${imgs.filter(Boolean).length}/${imgs.length}; לשוניות: ${tabs.join(' | ')}; כרטיסים ${allCards}, מחוברים ${linkedCards} (מסומנים ${linkedOn}), "${chips}"; הסברים באשף ${wizHints}; טופס: "${formHints.slice(0, 200)}"`,
    imgs.length >= 12 && imgs.every(Boolean) && tabs.length === 5 && /מחוברים \d+/.test(tabs[1]) && linkedCards === linkedOn && (linkedCards === 0 || /API|מייל/.test(chips)) && wizHints >= 4 && /מוצפן/.test(formHints) && /סביבת הבדיקות/.test(formHints) && /החברה הזו|כל החברות|נבחרה/.test(formHints), [marketShot])
}

// DRIVEMENU: a folder has a menu of its own (right click and the three dots), and the inspector never covers its own text.
{
  await page.goto(`${APP}/drive`); await page.waitForSelector('.fin-dm__folder', { timeout: 20000 }); await page.waitForTimeout(600)
  await page.locator('.fin-dm__folder').first().click({ button: 'right' }); await page.waitForTimeout(300)
  const byRight = (await page.locator('.fin-dm__menu').innerText().catch(() => '')).replace(/\s+/g, ' ')
  const menuShot = await shot('drive-folder-menu')
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  const closed = await page.locator('.fin-dm__menu').count()
  await page.locator('.fin-dm__foldermore').first().click(); await page.waitForTimeout(300)
  const byDots = (await page.locator('.fin-dm__menu').innerText().catch(() => '')).replace(/\s+/g, ' ')
  await page.locator('.fin-dm__menu button', { hasText: 'פתיחה' }).click(); await page.waitForTimeout(500)
  const crumbs = (await page.locator('.fin-dm__crumbs, .fin-dm__crumb').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
  await page.locator('.fin-dm__side button, .fin-dm__view', { hasText: 'כל הקבצים' }).first().click(); await page.waitForTimeout(500)
  await page.locator('.fin-dm__name').first().click(); await page.waitForTimeout(1200)
  const gap = await page.evaluate(() => { const t = document.querySelector('.fin-dm__detailthumb')?.getBoundingClientRect(); const m = document.querySelector('.fin-dm__meta')?.getBoundingClientRect(); return t && m ? Math.round(m.top - t.bottom) : null })
  const nameW = await page.evaluate(() => Math.round(document.querySelector('.fin-dm__row:not(.is-head) > :nth-child(2)')?.getBoundingClientRect().width || 0))
  await page.locator('.fin-dm__detail header .fin-icon-btn').click().catch(() => {})
  record('DRIVEMENU', 'Google Drive: תפריט לתיקייה בלחיצה ימנית ובשלוש הנקודות, וחלונית מסמך בלי חפיפה', 'לחיצה ימנית על תיקייה פותחת תפריט עם פתיחה, הורדה, העברה וכוכב; Escape סוגר; שלוש הנקודות פותחות את אותו תפריט ו"פתיחה" נכנסת לתיקייה; בחלונית המסמך הפרטים מתחילים אחרי התצוגה המקדימה, ועמודת השם ברשימה נשארת קריאה',
    `ימנית: "${byRight.slice(0, 120)}"; אחרי Escape: ${closed}; נקודות: "${byDots.slice(0, 60)}"; אחרי פתיחה: "${crumbs.slice(0, 60)}"; רווח בין התצוגה לפרטים ${gap}px; רוחב עמודת השם ${nameW}px`,
    /פתיחה/.test(byRight) && /כוכב|הורדת/.test(byRight) && closed === 0 && /פתיחה/.test(byDots) && gap !== null && gap >= 0 && nameW >= 140, [menuShot])
}

// EXEC2: the overview's second generation. Filters narrow every figure, companies sort, every figure explains itself on hover.
{
  await page.goto(APP); await page.waitForSelector('.fin-x-big'); await page.waitForTimeout(600)
  await page.evaluate(() => { sessionStorage.removeItem('fin-x-cats'); sessionStorage.removeItem('fin-x-status') })
  await page.selectOption('.fin-x__controls select >> nth=0', '12m'); await page.waitForTimeout(600)
  const num = async () => Number((await page.locator('.fin-x-big').innerText()).replace(/[^\d.\-]/g, ''))
  const all = await num()
  const dbAll = Number(sql("select count(*) from fin_documents where status in ('approved','sent')"))
  const firstBy = async (v) => { await page.selectOption('.fin-x-sort select >> nth=0', v); await page.waitForTimeout(300); return (await page.locator('.fin-x-rows li').first().innerText()).split('\n')[0] }
  const high = await firstBy('high'); const low = await firstBy('low'); await firstBy('high')
  const shares = (await page.locator('.fin-x-rows__share').allInnerTexts()).map((x) => Number(x.replace('%', '')))
  await page.locator('.fin-x-rows button').first().hover(); await page.waitForTimeout(300)
  const tipTxt = (await page.locator('.fin-tip').innerText().catch(() => '')).replace(/\s+/g, ' ')
  const tipBox = await page.locator('.fin-tip').boundingBox().catch(() => null)
  await page.mouse.move(5, 5); await page.waitForTimeout(200)
  const segs = await page.locator('.fin-donut__seg').count(); const listed = await page.locator('.fin-x-donutwrap .fin-x-list li').count()
  const centre = (await page.locator('.fin-donut__center').innerText()).replace(/\s+/g, ' ')
  await page.locator('section[aria-label="לאן הכסף הולך"] .fin-seg button', { hasText: '%' }).click(); await page.waitForTimeout(200)
  const pctFirst = await page.locator('.fin-x-donutwrap .fin-x-list li strong').first().innerText()
  const lines = await page.locator('.fin-x-trends .fin-lines svg path').count()
  await page.locator('.fin-x-trends .fin-seg button', { hasText: 'לפי חברה' }).click(); await page.waitForTimeout(300)
  const linesCo = await page.locator('.fin-x-trends .fin-lines__legend li').count()
  const levels = await page.locator('.fin-x-ins__lvl').allInnerTexts()
  // a status filter: only approved documents; the headline follows, a chip shows it, "ניקוי הכול" brings everything back
  await page.selectOption('.fin-x__controls select[aria-label="מצב המסמכים"]', 'processed'); await page.waitForTimeout(600)
  const approved = await num(); const chips = (await page.locator('.fin-x-chips').innerText().catch(() => '')).replace(/\s+/g, ' ')
  await page.locator('.fin-x-filter summary').click(); const firstCat = (await page.locator('.fin-x-filter__pop label').first().innerText()).trim(); await page.locator('.fin-x-filter__pop input').first().check(); await page.waitForTimeout(500)
  const oneCat = await num(); const chips2 = (await page.locator('.fin-x-chips').innerText()).replace(/\s+/g, ' ')
  const exec2Shot = await shot('exec2-filters')
  await page.locator('.fin-x-chips .fin-link', { hasText: 'ניקוי הכול' }).click(); await page.waitForTimeout(600)
  const back = await num(); const chipsGone = await page.locator('.fin-x-chips').count()
  await page.selectOption('.fin-x__controls select >> nth=0', 'month'); await page.waitForTimeout(300)
  record('EXEC2', 'סקירה פיננסית: מסננים, מיון, ריחוף, טבעת קטגוריות, מגמות ותובנות', 'מיון החברות משנה את הסדר; אחוזי החברות מסתכמים ל-100; ריחוף מציג חלונית עם הסכום והמסמכים, בתוך המסך, בלי שורת השוואה לתקופה שלפני שהמערכת אספה; טבעת עם פלח לכל שורה והסכום במרכז; מעבר ל-% מציג אחוזים; גרף מגמות עם קו, ולפי חברה כמה קווים; לכל תובנה רמת חומרה; סינון "אושרו" מקטין את הסכום (כשיש מסמכים שלא אושרו), סינון קטגוריה מקטין עוד, שבבים מציגים את הסינון ו"ניקוי הכול" מחזיר',
    `הכול ${all}; מיון: גבוה "${high}", נמוך "${low}"; אחוזים ${shares.join('+')}=${shares.reduce((a, b) => a + b, 0)}; חלונית: "${tipTxt.slice(0, 110)}" ב-${tipBox ? Math.round(tipBox.x) : '—'}; טבעת ${segs} פלחים, ${listed} שורות, מרכז "${centre}", ב-% "${pctFirst}"; קווים ${lines}, לפי חברה ${linesCo}; רמות: ${[...new Set(levels.map((x) => x.trim()))].join('/')}; אושרו ${approved} (${dbAll} במסד), "${chips}"; קטגוריה "${firstCat}": ${oneCat}, "${chips2.slice(0, 60)}"; אחרי ניקוי ${back}, שבבים ${chipsGone}`,
    high !== low && Math.abs(shares.reduce((a, b) => a + b, 0) - 100) <= shares.length && /הוצאות בתקופה/.test(tipTxt) && !/אין בסיס להשוואה/.test(tipTxt) && /מסמכים/.test(tipTxt) && tipBox && tipBox.x >= 0 && tipBox.x + tipBox.width <= 1441
      && segs >= 2 && listed >= segs && /₪/.test(centre) && /%/.test(pctFirst) && lines >= 1 && linesCo >= 2 && levels.length >= 1 && levels.every((x) => /קריטי|דורש תשומת לב|לידיעה/.test(x))
      && approved <= all && /אושרו/.test(chips) && oneCat <= approved && chips2.includes(firstCat.slice(0, 8)) && Math.abs(back - all) < 0.01 && chipsGone === 0, [exec2Shot])
}

// MULTIBOX: several mailboxes. A company is chosen before connecting, the same account twice stays one mailbox, a reconnect goes to that address.
{
  { const fxm = JSON.parse(fs.readFileSync(`${FIX}/fixtures.json`, 'utf8')); fxm.mailboxes['second-box@kurkoos.test'] = { messages: [] }; fs.writeFileSync(`${FIX}/fixtures.json`, JSON.stringify(fxm, null, 1)) }
  await fetch(`${FAKES}/__next_account?email=second-box@kurkoos.test`)
  const boxes0 = Number(sql("select count(*) from fin_mailboxes where status<>'revoked'"))
  const bizPick = sql('select id||chr(124)||name from fin_businesses order by sort, name limit 1').split('|')
  await page.goto(`${APP}/mailboxes`); await page.waitForSelector('.fin-acc-sum'); await page.waitForTimeout(500)
  const sum0 = (await page.locator('.fin-acc-sum').innerText()).replace(/\s+/g, ' ')
  const cardSync = await page.locator('.fin-acc__acts .fin-btn').count()
  await page.getByRole('button', { name: 'חיבור Gmail' }).click(); await page.waitForTimeout(300)
  const dialog = (await page.locator('.fin-modal').innerText()).replace(/\s+/g, ' ')
  await page.locator('.fin-modal select').selectOption(bizPick[0])
  const multiShot = await shot('mailbox-connect')
  await page.getByRole('button', { name: /המשך ל-Gmail/ }).click()
  await page.waitForURL(/mailboxes/, { timeout: 15000 }); await page.waitForSelector('.fin-note'); await page.waitForTimeout(600)
  const msgNew = (await page.locator('.fin-note').first().innerText()).replace(/\s+/g, ' ')
  const row = sql("select business_id||chr(124)||status from fin_mailboxes where email='second-box@kurkoos.test'")
  const boxes1 = Number(sql("select count(*) from fin_mailboxes where status<>'revoked'"))
  // the same account again: no second mailbox, and the screen says so
  await page.getByRole('button', { name: 'חיבור Gmail' }).click(); await page.getByRole('button', { name: /המשך ל-Gmail/ }).click()
  await page.waitForURL(/mailboxes/, { timeout: 15000 }); await page.waitForSelector('.fin-note'); await page.waitForTimeout(600)
  const msgSame = (await page.locator('.fin-note').first().innerText()).replace(/\s+/g, ' ')
  const boxes2 = Number(sql("select count(*) from fin_mailboxes where status<>'revoked'"))
  // a mailbox in error is reconnected by its own address; signing in with another account is called out
  sql("update fin_mailboxes set status='error', last_error='ההרשאה פגה' where email='second-box@kurkoos.test'")
  await fetch(`${FAKES}/__next_account?email=`)
  await page.reload(); await page.waitForSelector('.fin-acc-sum'); await page.waitForTimeout(500)
  const sumErr = (await page.locator('.fin-acc-sum').innerText()).replace(/\s+/g, ' ')
  const firstCard = (await page.locator('.fin-acc').first().innerText()).replace(/\s+/g, ' ')
  await page.locator('.fin-acc', { hasText: 'second-box@kurkoos.test' }).getByRole('button', { name: 'חיבור מחדש' }).click()
  await page.waitForURL(/mailboxes/, { timeout: 15000 }); await page.waitForSelector('.fin-note'); await page.waitForTimeout(600)
  const fixed = sql("select status from fin_mailboxes where email='second-box@kurkoos.test'")
  const boxes3 = Number(sql("select count(*) from fin_mailboxes where status<>'revoked'"))
  sql("update fin_mailboxes set status='revoked' where email='second-box@kurkoos.test'")
  record('MULTIBOX', 'חיבור כמה תיבות מייל: חברה בזמן החיבור, בלי תיבה כפולה, חיבור מחדש לכתובת הנכונה', 'שורת סיכום וכפתור סנכרון בכל כרטיס; לפני המעבר לספק בוחרים חברה ורואים מה כבר מחובר; תיבה חדשה נשמרת עם החברה ומספר התיבות עולה באחת; אותו חשבון שוב: המספר לא משתנה וההודעה אומרת שההרשאה חודשה; תיבה בתקלה עולה לראש הרשימה ונספרת בסיכום, ו"חיבור מחדש" מחזיר אותה לפעילה בלי להוסיף תיבה',
    `סיכום: "${sum0.slice(0, 70)}"; כפתורים בכרטיסים ${cardSync}; חלון: "${dialog.slice(0, 110)}"; חדשה: "${msgNew.slice(0, 70)}", ${row.split('|')[1]}, חברה ${row.split('|')[0] === bizPick[0]}; תיבות ${boxes0}→${boxes1}→${boxes2}→${boxes3}; שוב: "${msgSame.slice(0, 70)}"; תקלה: "${sumErr.slice(0, 80)}", ראשונה "${firstCard.slice(0, 40)}"; אחרי חיבור מחדש: ${fixed}`,
    /תיב/.test(sum0) && cardSync >= 1 && /לאיזו חברה שייכת התיבה/.test(dialog) && /כבר מחוברות/.test(dialog) && /second-box@kurkoos\.test חוברה/.test(msgNew) && row === `${bizPick[0]}|active`
      && boxes1 === boxes0 + 1 && boxes2 === boxes1 && /כבר הייתה מחוברת/.test(msgSame) && /חיבור מחדש/.test(sumErr) && /second-box/.test(firstCard) && fixed === 'active' && boxes3 === boxes1, [multiShot])
}

// VVFIX: the bottom bar follows the real bottom edge when a phone browser leaves the layout viewport stale.
{
  const { bottomFix } = await import('../../src/pages/finance/viewportFix.js')
  const calc = [bottomFix(500, 844, 0), bottomFix(844, 844, 0), bottomFix(844, 500, 0), bottomFix(500, 600, 100), bottomFix(500, 300, 0, 2)]
  const phone = await browser.newContext({ ...devices['iPhone 13'], locale: 'he-IL' }); const pp2 = await phone.newPage()
  await pp2.goto(APP); await pp2.fill('input[type=email]', 'admin@kurkoos.test'); await pp2.fill('input[type=password]', 'Passw0rd!x'); await pp2.click('button[type=submit]'); await pp2.waitForSelector('.fin-tabbar'); await pp2.waitForTimeout(600)
  const rest = await pp2.evaluate(() => { const r = document.querySelector('.fin-tabbar').getBoundingClientRect(); return [Math.round(innerHeight - r.bottom), getComputedStyle(document.documentElement).getPropertyValue('--fin-vv-fix')] })
  // the stale state, as the browser reports it: the visual viewport is 300px taller than the layout viewport
  const moved = await pp2.evaluate(async () => {
    const before = document.querySelector('.fin-tabbar').getBoundingClientRect().bottom
    const vv = window.visualViewport; Object.defineProperty(vv, 'height', { configurable: true, get: () => window.innerHeight + 300 })
    vv.dispatchEvent(new Event('resize')); await new Promise((r) => setTimeout(r, 200))
    const after = document.querySelector('.fin-tabbar').getBoundingClientRect().bottom
    delete vv.height; vv.dispatchEvent(new Event('resize')); await new Promise((r) => setTimeout(r, 200))
    return [Math.round(after - before), Math.round(document.querySelector('.fin-tabbar').getBoundingClientRect().bottom - before)]
  })
  await phone.close()
  record('VVFIX', 'סרגל התחתון בטלפון נשאר בתחתית המסך', 'החישוב: פער שלילי מזיז, מקלדת פתוחה (פער חיובי) וזום לא מזיזים; במצב רגיל הסרגל צמוד לתחתית ואין תיקון; כשהדפדפן מדווח שהאזור הנראה גבוה ב-300 פיקסלים מהפריסה, הסרגל יורד 300 פיקסלים, וחוזר כשהמצב מתיישר',
    `חישוב: ${calc.join(', ')}; מנוחה: ${rest[0]}px מהתחתית, תיקון "${rest[1]}"; זז ${moved[0]}px, אחרי חזרה ${moved[1]}px`,
    calc.join(',') === '-344,0,0,-200,0' && rest[0] === 0 && !rest[1] && moved[0] === 300 && moved[1] === 0)
}

// REPORTS: scheduled reports. An admin sets days, hours and recipients; a due slot goes out once, by email and WhatsApp.
{
  const tk = await login('admin@kurkoos.test', 'Passw0rd!x')
  const fmTok = await login('fm-exec@kurkoos.test', 'FmExec!xx1')
  const logNow = async () => fetch(`${FAKES}/__log`).then((r) => r.json())
  const view0 = (await api(tk, { action: 'reports-view' })).data
  const fmSave = await api(fmTok, { action: 'reports', op: 'save', reports: [] })
  const meId = sql("select user_id from fin_members where email='admin@kurkoos.test'")
  const sender = sql("select id||'|'||phone from fin_whatsapp_senders where active order by created_at limit 1").split('|')
  const bizId = sql('select id from fin_businesses order by sort, name limit 1')
  const il = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date(Date.now() - 60_000)).map((x) => [x.type, x.value]))
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(il.weekday)
  const report = { id: 'e2erep', name: 'בדיקת הוצאות', template: 'expenses', period: 'this_month', companies: [bizId, '00000000-0000-0000-0000-000000000000'], tz: 'Asia/Jerusalem',
    slots: [{ id: 'now', day: dow, time: `${il.hour}:${il.minute}`, enabled: true }, { id: 'off', day: dow, time: `${il.hour}:${il.minute}`, enabled: true }, { id: 'bad', day: 9, time: '25:00' }, { id: 'other', day: (dow + 3) % 7, time: '09:30', enabled: true }],
    users: [meId, '00000000-0000-0000-0000-000000000000'], wa: [sender[0], '00000000-0000-0000-0000-000000000000'] }
  const saved = (await api(tk, { action: 'reports', op: 'save', reports: [report] })).data
  const kept = saved.reports?.[0] || {}
  const before = await logNow()
  const tick1 = (await api(tk, { action: 'reports', op: 'tick' })).data
  const tick2 = (await api(tk, { action: 'reports', op: 'tick' })).data
  const after = await logNow()
  const mails = after.emails.slice(before.emails.length); const was = after.wa.slice(before.wa.length)
  const test = (await api(tk, { action: 'reports', op: 'test', report: kept })).data
  const after2 = await logNow()
  const hist = (await api(tk, { action: 'reports-view', op: 'history' })).data.runs || []
  const sched = hist.find((h) => h.trigger === 'schedule' && h.report_id === 'e2erep')
  const opened = sched ? (await api(tk, { action: 'reports-view', op: 'open', id: sched.id })).data : {}
  // a period of chosen weekdays: the report names the days it covers and keeps only valid ones
  const daysPrev = (await api(tk, { action: 'reports-view', op: 'preview', report: { template: 'expenses', name: 'ימים נבחרים', period: 'days', days: [1, 2, 3, 9] } })).data
  const morningMails = after2.emails.length
  await fetch('http://127.0.0.1:5180/api/finance?action=morning', { headers: { Authorization: 'Bearer test-cron' } }).then((r) => r.json()).catch(() => null)
  const afterMorning = (await logNow()).emails.slice(morningMails).filter((m) => /דוח בוקר/.test(m.subject || '')).length
  await page.goto(`${APP}/automations`); await page.waitForSelector('.fin-rep'); await page.waitForTimeout(600)
  const cardText = (await page.locator('.fin-rep').first().innerText()).replace(/\s+/g, ' ')
  const kpis = await page.locator('.fin-auto-kpis .fin-kpi').count()
  const histRows = await page.locator('section:has(h3:text-is("היסטוריית שליחות")) tbody tr').count()
  await page.getByRole('button', { name: 'דוח חדש' }).click(); await page.waitForSelector('.fin-wiz')
  const steps = await page.locator('.fin-wiz li').count()
  await page.getByRole('button', { name: 'המשך' }).click(); await page.getByRole('button', { name: 'המשך' }).click()
  const week = await page.locator('.fin-week__day').count()
  await page.getByRole('button', { name: 'המשך' }).click(); await page.getByRole('button', { name: 'המשך' }).click()
  const blocked = await page.locator('.fin-note--warn[role=alert]').innerText().catch(() => '')
  const repShot = await shot('reports-wizard')
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  // back to the built-in morning report, so a second run of the suite starts the same way
  sql("update fin_automations set config = config - 'reports' - 'templates' where key='morning_report'"); sql("delete from fin_settings where key like 'report_sent:%'")
  record('REPORTS', 'דוחות מתוזמנים: ימים, שעות, נמענים, שליחה פעם אחת והיסטוריה', 'לפני הגדרה: דוח הבוקר המובנה; מנהל כספים לא שומר; נשמר רק מה שתקין (חברה, משתמש ומספר שקיימים, שעה כפולה ושעה שגויה נופלות); שעה שהגיעה: מייל אחד ווואטסאפ אחד למספר רשום, ובריצה שנייה כלום; בדיקה: רק למייל של המבקש; ההיסטוריה שומרת את הדוח; הקרון של הבוקר כבר לא שולח מייל; במסך: 5 נתוני מצב, כרטיס דוח, אשף 5 שלבים עם 7 ימים, ואי אפשר להמשיך בלי נמען',
    `לפני: configured=${view0.configured}, ${view0.reports?.[0]?.name}; מנהל כספים: ${fmSave.status}; נשמר: ${kept.slots?.length} שעות, ${kept.users?.length} משתמשים, ${kept.wa?.length} מספרים, חברות ${JSON.stringify(kept.companies?.length)}; ריצה 1: ${JSON.stringify((tick1.sent || []).map((x) => [x.sent, x.failed]))}, ריצה 2: ${(tick2.sent || []).length}; מיילים ${mails.length} ("${mails[0]?.subject}" אל ${mails[0]?.to}), וואטסאפ ${was.length} אל ${was[0]?.to}; בדיקה: ${test.sent}/${test.recipients}; היסטוריה: ${sched?.status} ${sched?.slot}, נפתח ${String(opened.html || '').length} תווים; בוקר: ${afterMorning}; ימים נבחרים: "${daysPrev.subject}"; מסך: ${kpis} נתונים, "${cardText.slice(0, 60)}", ${histRows} שורות, ${steps} שלבים, ${week} ימים, "${blocked}"`,
    view0.configured === false && view0.reports?.[0]?.template === 'morning' && fmSave.status === 403
      && kept.slots?.length === 2 && kept.users?.length === 1 && kept.wa?.length === 1 && kept.companies?.length === 1
      && (tick1.sent || []).length === 1 && tick1.sent[0].sent === 2 && tick1.sent[0].failed === 0 && (tick2.sent || []).length === 0
      && mails.length === 1 && /בדיקת הוצאות/.test(mails[0].subject) && String(mails[0].to).includes('admin@kurkoos.test') && /סך ההוצאות/.test(mails[0].html || '') && was.length === 1 && was[0].to === `${sender[1]}@c.us` && /בדיקת הוצאות/.test(was[0].message)
      && test.sent === 1 && test.recipients === 1 && sched?.status === 'ok' && String(opened.html || '').includes('בדיקת הוצאות') && afterMorning === 0
      && ['יום שני', 'יום שלישי', 'יום רביעי'].every((d) => (daysPrev.subject || '').includes(d)) && !/יום ראשון|יום חמישי/.test(daysPrev.subject || '')   // listed in date order: on a Monday the week before reads Tue, Wed, Mon
      && kpis === 5 && /בדיקת הוצאות/.test(cardText) && histRows >= 2 && steps === 5 && week === 7 && /נמען/.test(blocked), [repShot])
}

{
  // last, so the two new receipts change no count of an earlier scenario: one company and one category for a whole upload (owner, 2026-12-16): the choice wins, the paper is still checked
  await go(''); await page.waitForTimeout(600)
  await page.locator('.fin__upload').click(); await page.waitForTimeout(400)
  // the choice can wait until the files are picked: nothing goes up before "העלאה"
  await page.locator('.fin-modal [data-testid=upload-input]').setInputFiles([`${FIX}/batch-ads-1.pdf`, `${FIX}/batch-ads-2.pdf`])
  await page.waitForTimeout(600)
  const heldRows = await page.locator('.fin-modal .fin-drop__qlist li').count()
  const heldInDb = sql(`select count(*) from fin_documents where file_name in ('batch-ads-1.pdf','batch-ads-2.pdf')`)
  const heldGo = await page.locator('.fin-modal [data-testid=upload-go]').innerText().catch(() => '')
  const heldHead = await page.locator('.fin-modal .fin-drop__qhead').innerText().catch(() => '')
  // the company and the category are chosen now, with the files already in the list
  const heldOpen = await page.locator('.fin-upas__body').count()
  await page.getByLabel('חברה לכל הקבצים').selectOption({ label: 'קורקוס גרופ' }); await page.waitForTimeout(200)
  await page.getByLabel('קטגוריה לכל הקבצים').selectOption({ label: 'פרסום ושיווק' }); await page.waitForTimeout(200)
  const upasHead = await page.locator('.fin-upas__head').innerText().catch(() => '')
  const heldHead2 = await page.locator('.fin-modal .fin-drop__qhead').innerText().catch(() => '')
  const heldShot = await shot('109c-upload-held')
  await page.locator('.fin-modal [data-testid=upload-go]').click()
  await page.waitForFunction(() => /הועלו/.test(document.querySelector('.fin-modal .fin-drop__msg')?.textContent || ''), null, { timeout: 30000 }).catch(() => {})
  const upasMsg = await page.locator('.fin-modal .fin-drop__msg').innerText().catch(() => '')
  await waitProcessed(['batch-ads-1.pdf', 'batch-ads-2.pdf'])
  const bat = (f) => sql(`select coalesce(b.name,'-')||'|'||coalesce(d.category,'-')||'|'||coalesce(d.business_source,'-')||'|'||coalesce((select string_agg(i->>'code', ',') from jsonb_array_elements(d.issues) i where i->>'code' in ('upload_company_mismatch','no_company','company_check','company_suggested')),'-') from fin_documents d left join fin_businesses b on b.id=d.business_id where d.file_name='${f}'`)
  const b1 = bat('batch-ads-1.pdf'); const b2 = bat('batch-ads-2.pdf')
  const b2msg = sql(`select i->>'message' from fin_documents d, jsonb_array_elements(d.issues) i where d.file_name='batch-ads-2.pdf' and i->>'code'='upload_company_mismatch'`)
  await page.keyboard.press('Escape')
  // a second upload in a new window starts without the choice (it never carries over by accident)
  await page.locator('.fin__upload').click(); await page.waitForTimeout(400)
  const upasFresh = await page.locator('.fin-upas__head').innerText().catch(() => '')
  await page.keyboard.press('Escape')
  record('UPASSIGN', 'העלאה של הרבה קבלות: חברה וקטגוריה אחת לכולן', 'קבצים שנבחרו מחכים ברשימה ולא עולים עד "העלאה"; בזמן הזה בוחרים חברה וקטגוריה ורואים לאן ישויכו; כל הקבצים נשמרים איתן ועם מקור "ידני"; קבלה בלי נמען מקבלת את הבחירה בלי הערות; קבלה שהנמען המודפס עליה הוא חברה אחרת נשארת בחברה שנבחרה עם אזהרה שמציינת את שתיהן; חלון חדש מתחיל בלי בחירה',
    `ממתינים: ${heldRows} במסך, ${heldInDb} במסד, "${heldGo}", "${heldHead.replace(/\s+/g, ' ')}", בחירה פתוחה: ${heldOpen}, אחרי בחירה: "${heldHead2.replace(/\s+/g, ' ')}"; כותרת: ${upasHead.replace(/\s+/g, ' ')}; הודעה: ${upasMsg.replace(/\s+/g, ' ').slice(0, 60)}; 1: ${b1}; 2: ${b2}; אזהרה: ${b2msg.slice(0, 90)}; חלון חדש: ${upasFresh.replace(/\s+/g, ' ').slice(0, 40)}`,
    heldRows === 2 && heldInDb === '0' && /העלאת 2 הקבצים/.test(heldGo) && /2 קבצים מוכנים להעלאה/.test(heldHead) && heldOpen === 1 && /ישויכו ל: קורקוס גרופ · פרסום ושיווק/.test(heldHead2)
      && /קורקוס גרופ/.test(upasHead) && /פרסום ושיווק/.test(upasHead) && /שויכו ל/.test(upasMsg)
      && b1 === 'קורקוס גרופ|פרסום ושיווק|manual|-' && /^קורקוס גרופ\|פרסום ושיווק\|manual\|upload_company_mismatch$/.test(b2)
      && /קורקוס גרופ/.test(b2msg) && /מצביע על רוניר/.test(b2msg) && /שיוך אחד לכל הקבצים/.test(upasFresh), [heldShot])

}
// an invoice one of our companies issued to an outside customer: money in, kept apart, never an expense; a person can return it
{
  await go(''); await page.waitForTimeout(600)
  await page.locator('.fin__upload').click(); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-input]').setInputFiles([`${FIX}/ronir-sale.pdf`]); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-go]').click()
  await waitProcessed(['ronir-sale.pdf']); await page.keyboard.press('Escape')
  const sale = sql(`select d.status||'|'||coalesce(b.name,'-')||'|'||(d.issues @> '[{"code":"issued_by_group"}]')::text from fin_documents d left join fin_businesses b on b.id=d.business_id where d.file_name='ronir-sale.pdf'`)
  const saleId = sql(`select id from fin_documents where file_name='ronir-sale.pdf'`)
  await go('/documents?status=income'); await page.waitForTimeout(900)
  const incRows = await page.locator('.fin-table tbody tr, .fin-doclist > li').allInnerTexts()
  await go('/documents?status=review'); await page.waitForTimeout(700)
  const inReview = (await page.locator('.fin-table tbody tr, .fin-doclist > li').allInnerTexts()).some((r) => /RN-77/.test(r))
  await go(`/documents/${saleId}`); await page.waitForSelector('[data-testid=income-banner]', { timeout: 15000 }).catch(() => {})
  const banner = await page.locator('[data-testid=income-banner]').innerText().catch(() => '')
  const incShot = await shot('142-issued-invoice')
  await page.locator('[data-testid=income-banner] .fin-btn').click(); await page.waitForTimeout(1200)
  const back = sql(`select status||'|'||(issues @> '[{"code":"issued_by_group"}]')::text from fin_documents where id='${saleId}'`)
  await page.keyboard.press('Escape')
  record('ISSUED', 'חשבונית שהחברה שלנו הוציאה ללקוח: הכנסה, בנפרד מההוצאות', 'רוניר הוציאה חשבונית ללקוח מחוץ לקבוצה: המסמך משויך לרוניר, נשמר בנפרד (לשונית "חשבוניות שהוצאנו"), לא בתור לבדיקה ולא בהוצאות; בכרטיס הסבר, וכפתור שמחזיר אותו לבדיקה כהוצאה',
    `מצב: ${sale}; בלשונית: ${incRows.length} (${incRows.some((r) => /RN-77/.test(r))}); בתור לבדיקה: ${inReview}; בכרטיס: "${banner.replace(/\s+/g, ' ').slice(0, 90)}"; אחרי ההחזרה: ${back}`,
    /^archived\|רוניר[^|]*\|true$/.test(sale) && incRows.some((r) => /RN-77/.test(r)) && !inReview && /הכנסה ולא הוצאה/.test(banner) && back === 'review|false', [incShot])
}

// the document on the whole screen on a phone: a tap on it opens it, the size is kept, the key fields are edited under it
{
  const fd = sql("select id from fin_documents where status='review' and file_mime='application/pdf' and file_path is not null order by created_at desc limit 1")
  const fctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'he-IL', hasTouch: true, isMobile: true })
  const f = await fctx.newPage(); f.on('pageerror', (e) => consoleErrors.push(`focus: ${e.message}`))
  await f.goto(APP); await f.fill('input[type=email]', 'admin@kurkoos.test'); await f.fill('input[type=password]', 'Passw0rd!x'); await f.click('button[type=submit]'); await f.waitForSelector('.fin__main')
  await f.goto(`${APP}/documents/${fd}`); await f.waitForSelector('.fin-panel'); await f.waitForSelector('[data-testid=doc-focus-open]', { timeout: 20000 })
  await f.locator('[data-testid=doc-focus-open]').tap(); await f.waitForSelector('[data-testid=doc-focus]')
  await f.waitForSelector('[data-testid=doc-focus] .fin-viewer__page:not(.fin-viewer__page--skel), [data-testid=doc-focus] canvas, [data-testid=doc-focus] img', { timeout: 20000 }).catch(() => {})
  const box = await f.locator('[data-testid=doc-focus] .fin-focus__doc').boundingBox()
  const pct = f.locator('[data-testid=doc-focus] .fin-viewer__pct').first()
  const z0 = await pct.innerText(); await f.locator('[data-testid=doc-focus] [aria-label="הגדלה"]').first().tap(); await f.waitForTimeout(300); const z1 = await pct.innerText()
  // a double tap on the page: 200%, and back; two fingers apart: bigger
  const sc = f.locator('[data-testid=doc-focus] .fin-viewer__scroll'); const sb = await sc.boundingBox()
  const cx = Math.round(sb.x + sb.width / 2); const cy = Math.round(sb.y + sb.height / 3)
  await f.touchscreen.tap(cx, cy); await f.waitForTimeout(80); await f.touchscreen.tap(cx, cy); await f.waitForTimeout(500)
  const zDbl = await pct.innerText()
  await f.touchscreen.tap(cx, cy); await f.waitForTimeout(80); await f.touchscreen.tap(cx, cy); await f.waitForTimeout(500)
  const zBack = await pct.innerText()
  const cdp = await fctx.newCDPSession(f)
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) })
  await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]])
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [[cx - 40 - i * 15, cy], [cx + 40 + i * 15, cy]]); await f.waitForTimeout(30) }
  await touch('touchEnd', []); await f.waitForTimeout(600)
  const zPinch = await pct.innerText()
  // the ways to open it: the whole page fits the screen, "close" is 200%, "width" is 100%; the chosen one is marked
  await f.locator('.fin-focus__view[data-view=page]').tap(); await f.waitForTimeout(500)
  const pageFit = await f.evaluate(() => { const sc = document.querySelector('[data-testid=doc-focus] .fin-viewer__scroll'); const fr = sc?.querySelector('.fin-viewer__frame'); return !!fr && fr.getBoundingClientRect().height <= sc.getBoundingClientRect().height })
  const pageOn = await f.locator('.fin-focus__view[data-view=page]').getAttribute('aria-pressed')
  await f.locator('.fin-focus__view[data-view=close]').tap(); await f.waitForTimeout(400); const zClose = await pct.innerText()
  await f.locator('.fin-focus__view[data-view=width]').tap(); await f.waitForTimeout(400); const zWidth = await pct.innerText()
  const views = await f.locator('.fin-focus__view').count()
  await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]])
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [[cx - 40 - i * 15, cy], [cx + 40 + i * 15, cy]]); await f.waitForTimeout(30) }
  await touch('touchEnd', []); await f.waitForTimeout(600)
  const peekShot = await shot('140-focus-phone', f)
  await f.locator('[data-testid=doc-focus-sheet]').tap(); await f.waitForTimeout(400)
  const fields = await f.locator('[data-testid=doc-focus] .fin-field').count()
  const num = f.locator('[data-testid=doc-focus] .fin-field', { hasText: 'מספר מסמך' }).locator('input')
  const before = await num.inputValue(); await num.fill(`${before}-F`)
  const sideways = await f.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('[data-testid=doc-focus] *')].map((e) => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).position !== 'fixed' && !e.closest('.fin-focus__views, .fin-viewer__scroll, .fin-viewer__bar') ? Math.max(0, Math.round(r.right - innerWidth), Math.round(-r.left)) : 0 })))
  const openShot = await shot('141-focus-phone-fields', f)
  await f.locator('.fin-focus__acts .fin-btn', { hasText: 'שמירה' }).first().tap(); await f.waitForTimeout(1500)
  const saved = sql(`select doc_number from fin_documents where id='${fd}'`)
  await f.goBack(); await f.waitForTimeout(500)
  const closed = await f.locator('[data-testid=doc-focus]').count(); const panel = await f.locator('.fin-panel').count()
  await f.locator('[data-testid=doc-focus-open]').tap(); await f.waitForSelector('[data-testid=doc-focus]'); await f.waitForTimeout(800)
  const z2 = await f.locator('[data-testid=doc-focus] .fin-viewer__pct').first().innerText()
  sql(`update fin_documents set doc_number='${before.replace(/'/g, "''")}' where id='${fd}'`)
  await fctx.close()
  record('FOCUS', 'המסמך על כל המסך בטלפון, עם הפרטים לעריכה', 'לחיצה על המסמך פותחת אותו על כל המסך; כמה דרכי פתיחה (רוחב, כל העמוד, מקרוב, בחלון חדש, הורדה); הקשה כפולה עוברת ל-200% וחזרה; צביטה מגדילה; הגדלה נשמרת לפתיחה הבאה; הפרטים החשובים נערכים ונשמרים מתחת למסמך; "חזרה" של הטלפון סוגרת ומשאירה את המסמך פתוח; שום דבר לא גולש הצידה',
    `גובה המסמך: ${Math.round(box?.height || 0)}px; גודל: ${z0} → ${z1}, בפתיחה הבאה ${z2}; הקשה כפולה: ${zDbl}, שוב: ${zBack}; צביטה: ${zPinch}; דרכי פתיחה: ${views}, כל העמוד נכנס: ${pageFit} (${pageOn}), מקרוב ${zClose}, רוחב ${zWidth}; שדות: ${fields}; נשמר: ${saved}; אחרי חזרה: ${closed} חלונות, הפאנל ${panel}; גלישה: ${sideways}`,
    (box?.height || 0) > 500 && z1 !== z0 && zDbl === '200%' && zBack === '100%' && parseInt(zPinch, 10) > parseInt(zBack, 10) && z2 === zPinch && views >= 5 && pageFit && pageOn === 'true' && zClose === '200%' && zWidth === '100%' && fields >= 7 && saved === `${before}-F` && closed === 0 && panel === 1 && sideways <= 0, [peekShot, openShot])
}

// a company added later is recognized with nothing written in the code for it; a given name and its nickname are one person;
// an ID printed without its leading zero is the same ID; the owner's personal ID on a company's invoice doesn't move it (2026-12-18)
{
  sql(`insert into fin_businesses (name, commercial_name, name_en, vat_id) values ('ארגמן נכסים בע״מ', 'ארגמן נכסים בע״מ', 'Argaman Assets Ltd', '516555554'), ('שלומי קורקוס', 'שלומי קורקוס', 'Shlomi Kurkoos', '059591412')`)
  const files = ['newco-argaman.pdf', 'shlomo-loan.pdf', 'argaman-owner-id.pdf']
  await go(''); await page.waitForTimeout(600)
  await page.locator('.fin__upload').click(); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-input]').setInputFiles(files.map((f) => `${FIX}/${f}`)); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-go]').click()
  await waitProcessed(files); await page.keyboard.press('Escape')
  const got = (f) => sql(`select coalesce(b.name,'-')||'|'||coalesce(d.suggestions->'business_id'->>'source','-')||'|'||(d.issues @> '[{"code":"business_id_conflict"}]')::text from fin_documents d left join fin_businesses b on b.id=d.business_id where d.file_name='${f}'`)
  const [a, s2, o] = files.map(got)
  const sId = sql(`select id from fin_documents where file_name='shlomo-loan.pdf'`)
  await go(`/documents/${sId}`); await page.waitForTimeout(1200)
  const nameShot = await shot('143-company-by-name')
  await page.keyboard.press('Escape')
  record('NEWCO', 'חברה שנוספה עכשיו, שם חיבה ות.ז. בלי 0: משויכים לבד', 'חברה חדשה (ארגמן) מזוהה לפי השם המודפס בכתיב אחר; "שלמה קורקוס" עם ת.ז. 59591412 משויך לשלומי קורקוס; חשבונית לארגמן שעליה ת.ז. של שלומי נשארת בארגמן בלי סתירה',
    `ארגמן: ${a}; שלמה: ${s2}; ת.ז. של שלומי על חשבונית ארגמן: ${o}`,
    /^ארגמן נכסים בע״מ\|name\|false$/.test(a) && /^שלומי קורקוס\|document\|false$/.test(s2) && /^ארגמן נכסים בע״מ\|name\|false$/.test(o), [nameShot])
}

// what the document IS decides its category (owner, 2026-12-20: "a car is never building materials, printing goes to
// printing"): the reading said building materials for a garage and office supplies for a copy shop; both land right
{
  sql(`insert into fin_categories (name, vat_deductible_pct, sort) values ('הדפסות', 100, 12) on conflict (name) do update set active = true`)
  const files = ['garage-service.pdf', 'print-shop.pdf']
  await go(''); await page.waitForTimeout(600)
  await page.locator('.fin__upload').click(); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-input]').setInputFiles(files.map((f) => `${FIX}/${f}`)); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-go]').click()
  await waitProcessed(files); await page.keyboard.press('Escape')
  const got = (f) => sql(`select coalesce(d.category,'-')||'|'||coalesce(c.name,'-')||'|'||coalesce(d.suggestions->'category'->>'source','-')||'|'||coalesce(d.suggestions->'category'->>'reason','-') from fin_documents d left join fin_categories c on c.id=d.category_id where d.file_name='${f}'`)
  const [g, p2] = files.map(got)
  const gId = sql(`select id from fin_documents where file_name='garage-service.pdf'`)
  await go(`/documents/${gId}`); await page.waitForTimeout(1200)
  const catShot = await shot('145-category-by-kind')
  await page.keyboard.press('Escape')
  record('CATKIND', 'קטגוריה לפי מה שהמסמך הוא', 'חשבונית של מוסך נכנסת ל"רכב ודלק" גם כשהקריאה אמרה "חומרי בניין"; חשבונית של מכון העתקות נכנסת ל"הדפסות" ולא ל"ציוד משרדי"; ליד כל אחת הסיבה',
    `מוסך: ${g}; העתקות: ${p2}`,
    /^רכב ודלק\|רכב ודלק\|document\|שם הספק: מוסך/.test(g) && /^הדפסות\|הדפסות\|document\|שם הספק: העתקות/.test(p2), [catShot])
}

// a Meta ads receipt names its ad account, and the account belongs to one company (owner, 2026-12-20): Raita's account goes to
// Raita even though every earlier receipt of that supplier was another company's
{
  const raita = sql(`select id from fin_businesses where name like 'ראיתה%' limit 1`)
  sql(`insert into fin_settings (key, value) values ('meta_ad_accounts', '{"1895193714805232":"${raita}"}'::jsonb) on conflict (key) do update set value = excluded.value`)
  const f = 'Meta ads receipt (Account ID: 1895193714805232).pdf'
  await go(''); await page.waitForTimeout(600)
  await page.locator('.fin__upload').click(); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-input]').setInputFiles([`${FIX}/${f}`]); await page.waitForTimeout(400)
  await page.locator('.fin-modal [data-testid=upload-go]').click()
  await waitProcessed([f]); await page.keyboard.press('Escape')
  const got = sql(`select coalesce(b.name,'-')||'|'||coalesce(d.business_source,'-')||'|'||coalesce(d.suggestions->'business_id'->>'reason','-') from fin_documents d left join fin_businesses b on b.id=d.business_id where d.file_name='${f}'`)
  record('METAACCT', 'קבלת Meta משויכת לפי חשבון המודעות', 'קבלה של Meta בלי נמען, שמספר חשבון המודעות שלה שייך לראיתה, נכנסת לראיתה לבד, עם הסיבה',
    got, /^ראיתה[^|]*\|auto\|חשבון המודעות 1895193714805232/.test(got))
}

// no document window wider than a phone, in any state (owner, 2026-12-18: a document sent to the accountant slid sideways on an
// iPhone: its form grew past the screen), and the supplier's whole name shows in the header
{
  const ids = sql("select string_agg(id::text, ',') from (select distinct on (status) id from fin_documents order by status, created_at desc) x").split(',').filter(Boolean)
  const wctx = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'he-IL', hasTouch: true, isMobile: true })
  const w = await wctx.newPage(); w.on('pageerror', (e) => consoleErrors.push(`wide: ${e.message}`))
  await w.goto(APP); await w.fill('input[type=email]', 'admin@kurkoos.test'); await w.fill('input[type=password]', 'Passw0rd!x'); await w.click('button[type=submit]'); await w.waitForSelector('.fin__main')
  const wide = []
  let nameCut = ''
  for (const id of ids) {
    await w.goto(`${APP}/documents/${id}`); await w.waitForSelector('.fin-panel__split'); await w.waitForTimeout(900)
    const m = await w.evaluate(() => { const s = document.querySelector('.fin-panel__split'); const h = document.querySelector('.fin-panel__head h2'); const btn = h?.querySelector('.fin-suplink') || h
      return { sw: s.scrollWidth, cw: s.clientWidth, doc: document.scrollingElement.scrollWidth, vw: innerWidth, cut: btn ? btn.scrollWidth > btn.clientWidth + 1 : false } })
    if (m.sw > m.cw + 1 || m.doc > m.vw + 1) wide.push(`${sql(`select status from fin_documents where id='${id}'`)}: ${m.sw}/${m.cw}`)
    if (m.cut) nameCut += `${id.slice(0, 8)} `
  }
  const wideShot = await shot('144-phone-doc-width', w)
  await wctx.close()
  record('WIDE', 'חלון המסמך לא רחב מהטלפון, בכל מצב', 'בכל סטטוס של מסמך, במסך של 360px: שום חלק של החלון לא גולש הצידה, ושם הספק לא נחתך באמצע',
    `מסמכים: ${ids.length}; גולשים: ${wide.join(', ') || 'אין'}; שם חתוך: ${nameCut || 'אין'}`, ids.length >= 3 && !wide.length && !nameCut, [wideShot])
}

// who gets the WhatsApp notice of a document an owner sent by email (owner, 2026-12-25: "make sure Shlomi gets them exactly like
// Yaakov"): the "מספרי WhatsApp" screen shows it next to every number, and an admin turns it on or off there
{
  const tk = await login('admin@kurkoos.test', 'Passw0rd!x')
  const actives = sql("select string_agg(id::text, ',' order by created_at) from fin_whatsapp_senders where active").split(',').filter(Boolean)
  const first = (await api(tk, { action: 'mail-notice' })).data
  const set1 = (await api(tk, { action: 'mail-notice-set', senders: [actives[0], '00000000-0000-0000-0000-000000000000'] })).data
  const empSet = await api(await login('worker@kurkoos.test', 'W0rker!xx'), { action: 'mail-notice-set', senders: [] })   // fresh tokens: the run is long
  const fmSet = await api(await login('fm-exec@kurkoos.test', 'FmExec!xx1'), { action: 'mail-notice-set', senders: [] })
  const stored = sql("select value::text from fin_settings where key='owner_mail_notice'")
  await page.goto(`${APP}/scanners`); await page.waitForSelector('.fin-wa__notice'); await page.waitForTimeout(500)
  const onRows = await page.locator('.fin-wa__notice[aria-pressed="true"]').count()
  const offBtn = page.locator('.fin-wa__notice[aria-pressed="false"]:not([disabled])').first()
  const canTurnOn = await offBtn.count()
  if (canTurnOn) { await offBtn.click(); await page.waitForTimeout(1200) }
  const after = (await api(tk, { action: 'mail-notice' })).data
  const noticeShot = await shot('145-wa-notice', page)
  sql("delete from fin_settings where key='owner_mail_notice'")
  record('WANOTICE', 'מי מקבל הודעה על מסמך חדש מהמייל: בחירה ליד כל מספר', 'לפני בחירה: המספרים של המנהלים; מנהל קובע רשימה (מזהה לא קיים נזרק); עובד ומנהל כספים לא יכולים לשנות; במסך ליד כל מספר מצב ההודעה, ולחיצה מוסיפה מספר',
    `התחלה: ${first.explicit}/${first.senders?.length}; נשמר: ${JSON.stringify(set1)}; במסד: ${stored}; עובד: ${empSet.status}; מנהל כספים: ${fmSet.status}; במסך: ${onRows} מקבלים, הוספה: ${canTurnOn ? after.senders?.length : 'אין מספר נוסף'}`,
    first.explicit === false && set1.explicit === true && set1.senders?.length === 1 && set1.senders[0] === actives[0] && !/00000000/.test(stored) && empSet.status === 403 && fmSet.status === 403 && onRows === 1 && (!canTurnOn || (after.senders?.length === 2 && after.senders.includes(actives[0]))), [noticeShot])
}

record('UI', 'אין שגיאות JavaScript בדפדפן', '0 שגיאות', consoleErrors.length ? consoleErrors.slice(0, 5).join(' || ') : '0', consoleErrors.length === 0)
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ at: new Date().toISOString(), results, extra: { companiesShot, projectsShot, agentsShot, autoShot, dataShot, settingsShot } }, null, 1))
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed`)
await browser.close()
