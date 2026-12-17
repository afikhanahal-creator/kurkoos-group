import { supabase } from '../../../lib/supabase.js'
import { directory } from './contacts.js'
import { emptyDB, TABLES } from './types.js'

export class DataError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}
/* what happened and what to do, for people */
export function explain(e) {
  const code = e instanceof DataError ? e.code : ''
  if (code === 'read') return e.message
  if (e instanceof DataError && e.message.includes('bud_expenses_fin_once')) return 'אחת החשבוניות כבר נוספה על ידי מישהו אחר. טענו את הדף מחדש ובדקו.'
  if (code === 'P0409') return 'מישהו שינה את ההוצאה בינתיים. הנתונים רועננו, נסו שוב.'
  if (code === '23505') return 'השם הזה כבר קיים. בחרו שם אחר.'
  if (code === '23503') return 'אי אפשר למחוק: יש רשומות שמשתמשות בזה.'
  if (code === '42501') return 'לחשבון הזה אין הרשאה לשינוי.'
  if (code === 'PGRST205' || code === '42P01' || code === 'PGRST204' || code === '42703') return 'טבלאות התקציב עוד לא עודכנו ב-Supabase. מנהל המערכת צריך להריץ את supabase/budget.sql.'
  if (code === '23514') return 'אחד הערכים לא תקין. בדקו סכומים ותאריכים.'
  return 'השמירה לא הצליחה. בדקו את החיבור ונסו שוב.'
}
const ok = (r) => {
  if (r.error) throw new DataError(r.error.code ?? '', r.error.message)
  return r.data
}
export async function load() {
  const db = emptyDB()
  await Promise.all(
    TABLES.map(async (t) => {
      const all = []
      for (let from = 0; ; from += 1000) {
        // the API answers at most 1,000 rows at a time
        const page = ok(
          await supabase
            .from(t)
            .select('*')
            .order('id')
            .range(from, from + 999),
        )
        all.push(...page)
        if (page.length < 1000) break
      }
      if (t !== 'bud_settings' || all.length) db[t] = all
    }),
  )
  return db
}
export async function insert(table, rows) {
  ok(await supabase.from(table).insert(rows, { defaultToNull: false })) // a field that is not there gets the default of its column
}
export async function upsert(table, rows) {
  const ignoreDuplicates = table === 'bud_baselines' // a locked budget is never written over
  for (let i = 0; i < rows.length; i += 500) ok(await supabase.from(table).upsert(rows.slice(i, i + 500), { defaultToNull: false, ignoreDuplicates }))
}
/* only the changed fields go out, so two people editing different things do not erase each other */
export async function patch(table, ids, change) {
  let hit = 0 // the ids travel in the address, which has a limit, so 100 at a time
  for (let i = 0; i < ids.length; i += 100)
    hit += ok(
      await supabase
        .from(table)
        .update(change)
        .in('id', ids.slice(i, i + 100))
        .select('id'),
    ).length
  if (hit !== ids.length) throw new DataError('42501', 'not updated')
}
export async function remove(table, ids) {
  for (let i = 0; i < ids.length; i += 100)
    ok(
      await supabase
        .from(table)
        .delete()
        .in('id', ids.slice(i, i + 100)),
    )
}
export async function merge(table, from, into) {
  ok(await supabase.rpc('bud_merge', { p_kind: table, p_from: from, p_into: into }))
}
export async function replaceExpenses(old, rows) {
  ok(await supabase.rpc('bud_replace_expenses', { p_old: old, p_add: rows }))
}
export async function restoreAll(b) {
  const data = { ...emptyDB(), bud_settings: [], ...b, bud_shares: [] }
  ok(await supabase.rpc('bud_restore', { p: data }))
}

/* a photo becomes a 1,600px WebP before it is stored: the storage of the project is limited */
async function shrink(file) {
  if (file.type === 'application/pdf') return { body: file, ext: 'pdf' }
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1600 / Math.max(img.width, img.height)),
    c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  const body = await new Promise((r) => c.toBlob(r, 'image/webp', 0.75))
  if (body?.type === 'image/webp') return { body, ext: 'webp' }
  const jpg = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8)) // a browser that cannot write WebP
  if (!jpg) throw new Error('image')
  return { body: jpg, ext: 'jpg' }
}
export async function uploadDoc(file) {
  const { body, ext } = await shrink(file)
  if (body.size > 4 * 1024 * 1024) throw new DataError('size', 'too big')
  const name = `${crypto.randomUUID()}.${ext}`
  ok(await supabase.storage.from('budget-docs').upload(name, body, { contentType: body.type || 'application/pdf', cacheControl: '31536000' }))
  return name
}
const READ_FAILED = {
  size: 'הקובץ גדול מכדי לקרוא אותו. הוא יצורף, והפרטים ימולאו ידנית.',
  type: 'אפשר לקרוא PDF או תמונה. בחרו קובץ אחר, או מלאו את הפרטים ידנית.',
  off: 'קריאת חשבוניות עוד לא הופעלה בשרת. מלאו את הפרטים ידנית.',
  late: 'הקריאה לקחה יותר מדי זמן. נסו שוב, או מלאו את הפרטים ידנית.',
}
/* an invoice -> who it is from, its number, date and sums. Nothing is stored by this */
export async function readDoc(file) {
  const fail = (code) => new DataError('read', READ_FAILED[code] ?? 'לא הצלחנו לקרוא את המסמך. אפשר לנסות שוב, או למלא את הפרטים ידנית.')
  const { body } = await shrink(file).catch(() => {
    throw fail('type')
  })
  if (body.size > 3_200_000) throw fail('size')
  const data = await new Promise((yes, no) => {
    const r = new FileReader()
    r.onload = () => yes(String(r.result).split(',')[1])
    r.onerror = no
    r.readAsDataURL(body)
  })
  const { data: auth } = await supabase.auth.getSession()
  const r = await fetch('/api/budget?action=read', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.session?.access_token}` }, body: JSON.stringify({ data }) }).catch(() => null)
  const answer = await r?.json().catch(() => null)
  if (!r?.ok || !answer?.supplier) throw fail(answer?.error)
  return answer
}
/* the history of a project, newest first */
export async function history(project, before) {
  let q = supabase.from('bud_log').select('id,at,actor,table_name,row_id,action,change').eq('project_id', project).order('id', { ascending: false }).limit(60)
  if (before) q = q.lt('id', before)
  return ok(await q)
}
export async function docLink(path) {
  return ok(await supabase.storage.from('budget-docs').createSignedUrl(path, 300)).signedUrl
}
/* the document itself stays in the finance system, which also decides who may open it */
export async function financeFile(id) {
  const [d] = ok(await supabase.from('fin_documents').select('file_path').eq('id', id))
  if (!d?.file_path) throw new DataError('read', 'המסמך נמצא בהנהלת החשבונות, ולחשבון הזה אין גישה אליו.')
  return ok(await supabase.storage.from('finance-docs').createSignedUrl(d.file_path, 300)).signedUrl
}

export const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')

/* expense documents of the finance system: approved, and those that still wait there for a person. Its own access rules decide what this person sees. */
export async function financeDocs() {
  const all = []
  for (let from = 0; ; from += 1000) {
    const page = ok(
      await supabase
        .from('fin_documents')
        .select('id,status,duplicate_of,supplier_id,doc_type,supplier_name,supplier_vat_id,doc_number,issue_date,due_date,payment_date,amount_before_vat,vat_amount,total_amount,category,description,paid')
        .in('status', ['approved', 'sent', 'review'])
        .in('doc_type', ['invoice', 'invoice_receipt', 'supplier_bill', 'credit'])
        .eq('currency', 'ILS')
        .not('total_amount', 'is', null)
        .order('issue_date', { ascending: false })
        .order('id')
        .range(from, from + 999),
    )
    all.push(...page)
    if (page.length < 1000) return all
  }
}
const every = async (ask) => {
  const all = []
  for (let from = 0; ; from += 1000) {
    const page = ok(await ask().order('id').range(from, from + 999))
    all.push(...page)
    if (page.length < 1000) return all
  }
}
/* every supplier of the finance system with the best way to reach it: its card, and then the phone and mail printed on its approved invoices */
export async function financeContacts() {
  const [suppliers, docs, companies] = await Promise.all([
    every(() => supabase.from('fin_suppliers').select('id,name,vat_id,vat_number,phone,email,address,website,contact_person').or('status.is.null,status.neq.archived')),
    every(() => supabase.from('fin_documents').select('id,supplier_id,supplier_name,supplier_vat_id,date:issue_date,mail:supplier_email,phone:extraction->>supplier_phone').in('status', ['approved', 'sent'])).catch(() => []),
    every(() => supabase.from('fin_businesses').select('id,name,vat_id,phone,email')).catch(() => []),
  ])
  const dir = directory(suppliers, docs, companies)
  dir.list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'he'))
  return dir
}
