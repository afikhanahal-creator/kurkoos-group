// Agents 4b + 6: identifies the supplier, then suggests company, category and project, each with a confidence.
// A value is filled only above the administrator's threshold; below it the document carries a suggestion for a person.
//
// Priority (high to low), so a weak signal never overrides a strong one:
//   company:  the recipient registration number printed on the document (exact match, 1.0) › recipient_company rule
//             › sender_company / supplier_company rule › approved history of this supplier › mailbox (suggestion only)
//   category: supplier_category / keyword_category rule › supplier default › approved history › Claude › category keywords
//   project:  project code printed on the document › supplier_project / keyword_project rule › supplier default (only if the
//             supplier works on one project) › approved history (only if one project) › project keywords (suggestion only)
// Conflicts between strong signals are flagged for review, never resolved silently.
import { sb, one, insert, patch, q, rpc } from './db.js'
import { aliasMap, isPerson, issuedByGroup, matchInText, matchRecipient, sameId } from './recipient.js'
import { categoryFromHints } from '../../src/pages/finance/categoryHints.js'

// the database's fin_norm() is the one normalizer, so a lookup here matches the unique index there
const norm = async (t) => (await rpc('fin_norm', { t: String(t || '') }).catch(() => null)) || ''
const like = (a, b) => !!a && !!b && String(a).toLowerCase().includes(String(b).toLowerCase())
const digits = (s) => String(s || '').replace(/\D/g, '') || null
/** the Meta ad account a receipt is for: "Account ID: 1895193714805232" / "מזהה חשבון: …" → the digits, else null */
export const metaAccountId = (t) => (String(t || '').match(/(?:Account\s*ID|מזהה\s*(?:ה)?חשבון)\s*[:：#]?\s*(\d{10,20})/i) || [])[1] || null

export async function settings() {
  const rows = (await sb('fin_settings?select=key,value')) || []
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  return {
    supplierMode: s.supplier_mode || 'controlled',
    supplierThreshold: Number(s.supplier_auto_threshold ?? 0.92),
    categoryThreshold: Number(s.category_auto_threshold ?? 0.85),
    projectThreshold: Number(s.project_auto_threshold ?? 0.9),
    secondApprovalAmount: Number(s.second_approval_amount ?? 0) || null,
    metaAccounts: s.meta_ad_accounts && typeof s.meta_ad_accounts === 'object' ? s.meta_ad_accounts : {},
  }
}

/* Step 4: find the supplier. Exact ID, then normalized name, then email domain / website. Never creates a duplicate. */
export async function identifySupplier(x, { fromEmail, cfg, documentId }) {
  const vat = digits(x.supplier_vat_id)
  const name = x.supplier_name || ''
  const domain = (String(x.supplier_email || fromEmail || '').match(/@([\w.-]+)/) || [])[1] || null
  const site = String(x.supplier_website || '').replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0] || null
  let s = null; let how = null
  if (vat) { s = await one(`fin_suppliers?or=(vat_id.eq.${vat},vat_number.eq.${vat})&status=neq.archived&select=*`); if (s) how = 'id' }
  const nn = name ? await norm(name) : ''
  if (!s && nn) { s = await one(`fin_suppliers?normalized_name=eq.${q(nn)}&status=neq.archived&select=*`); if (s) how = 'name' }
  if (!s && domain && !/gmail|outlook|hotmail|yahoo|walla|kurkoos/.test(domain)) { s = await one(`fin_suppliers?email_domain=eq.${q(domain)}&status=neq.archived&select=*`); if (s) how = 'domain' }
  if (!s && site) { s = await one(`fin_suppliers?website=ilike.*${q(site)}*&status=neq.archived&select=*`); if (s) how = 'website' }
  if (s) {
    // a name match with a different printed ID is not the same supplier: flag it
    const conflict = how !== 'id' && vat && s.vat_id && s.vat_id !== vat
    return { supplier: conflict ? null : s, match: how, confidence: how === 'id' ? 1 : how === 'name' ? 0.9 : 0.75, conflict: conflict ? s : null }
  }
  if (!name) return { supplier: null, match: null, confidence: 0 }
  const fc = x.field_confidence || {}
  const conf = Math.min(fc.supplier_name ?? 0.5, vat ? (fc.supplier_vat_id ?? 0.5) : 0.6)
  const auto = cfg.supplierMode === 'automatic' && conf >= cfg.supplierThreshold && !!vat
  const row = {
    name: name.slice(0, 200), vat_id: vat, email_domain: domain, email: x.supplier_email || null, phone: x.supplier_phone || null,
    address: x.supplier_address || null, website: x.supplier_website || null, default_category: null,
    status: auto ? 'active' : 'pending', suggested_from: documentId || null, match_confidence: Math.round(conf * 100) / 100,
  }
  let isNew = true
  const created = await insert('fin_suppliers', row).catch(async (e) => { isNew = false; return e.code === '23505' ? one(`fin_suppliers?normalized_name=eq.${q(nn)}&select=*`) : null })
  return { supplier: created, match: isNew ? 'new' : 'name', created: isNew && !!created, pending: created?.status === 'pending', confidence: conf }
}

export async function assign({ fields, x, mailbox, fromEmail, text, supplier, cfg, documentId, fileName = '' }) {
  const out = { business_id: null, project_id: null, category: null }
  const sug = {}
  const issues = []
  const hits = []
  const votes = []   // every company signal, to see whether independent sources agree
  const consider = (k, value, conf, source, reason, ruleId) => {  // ruleId: which rule proposed it, for the execution history
    if (!value) return
    if (k === 'business_id') votes.push({ value, conf, source, reason })
    const cur = sug[k]
    if (cur && cur.confidence >= conf) {
      if (cur.value !== value && conf >= 0.95 && cur.confidence >= 0.95) issues.push({ level: 'error', code: `${k}_conflict`, field: k, message: `שני מקורות ודאיים סותרים: ${cur.reason} מול ${reason}` })
      if (ruleId) hits.push({ rule_id: ruleId, key: k, outcome: 'overridden', detail: `נדחה מפני ${cur.reason}` })
      return
    }
    if (cur && cur.value !== value && cur.confidence >= 0.95 && conf >= 0.95) issues.push({ level: 'error', code: `${k}_conflict`, field: k, message: `שני מקורות ודאיים סותרים: ${cur.reason} מול ${reason}` })
    if (cur?.ruleId) { const h = hits.find((x) => x.rule_id === cur.ruleId && x.key === k); if (h) { h.outcome = 'overridden'; h.detail = `נדחה מפני ${reason}` } }
    sug[k] = { value, confidence: Math.round(conf * 100) / 100, source, reason, ...(ruleId ? { ruleId } : {}) }
    if (ruleId) hits.push({ rule_id: ruleId, key: k, outcome: 'suggested', detail: reason })
  }
  const hay = [x.project_hint, x.description, fields.description, text, fields.email_subject].filter(Boolean).join(' ')

  // ---- company: the printed recipient ID is the strongest signal there is ----
  const custVat = digits(x.customer_vat_id)
  const companies = (await sb('fin_businesses?select=id,name,commercial_name,name_en,address,vat_id,reg_number,active')) || []
  // the owner's personal ID printed next to a company's name ("אפיק הנחל … ת.ז. 059591412": twelve קורל-תל invoices, every one
  // assigned to Afik by hand, owner 2026-12-18): the company the paper names wins, the ID only backs it
  const namedCo = x.customer_name ? matchRecipient(x.customer_name, companies.filter((c) => c.active !== false)) : null
  if (custVat) {
    const b = companies.find((c) => sameId(c.vat_id, custVat) || sameId(c.reg_number, custVat))
    const named = namedCo && companies.find((c) => c.id === namedCo.id)
    if (b && isPerson(b) && named && named.id !== b.id && !isPerson(named)) consider('business_id', b.id, 0.6, 'document', `ת.ז. של ${b.name} מודפסת על מסמך של ${named.name}`)
    else if (b) consider('business_id', b.id, 1, 'document', `ח.פ הנמען במסמך (${b.name})`)
    else issues.push({ level: 'warn', code: 'unknown_recipient', field: 'business_id', message: `ח.פ הנמען ${custVat} לא שייך לאף חברה בקבוצה` })
  }

  // the recipient's name as printed (owner, 2026-12-16: "the company is printed on every receipt, fill it in, we only approve"):
  // the company's own words in any spelling, or a printed name people already assigned to one company. recipient.js, tested.
  if (x.customer_name) {
    const seen = (await sb('fin_documents?select=business_id,cust:extraction->>customer_name&business_id=not.is.null&or=(status.in.(approved,sent),business_source.eq.manual)&order=updated_at.desc&limit=800').catch(() => [])) || []
    const m = matchRecipient(x.customer_name, companies.filter((c) => c.active !== false), aliasMap(seen))
    if (m) consider('business_id', m.id, m.confidence, m.source, m.reason)
  }
  // the reading itself says which group company the paper is addressed to (it gets the list): a handwritten "לכבוד", a name
  // in the body or a stamp, in any spelling. Certain when it is one of ours and not the issuer.
  if (x.recipient_company) {
    const active = companies.filter((c) => c.active !== false)
    const first = String(x.recipient_company).split(' / ')[0]
    const exact = active.find((c) => [c.name, c.commercial_name, c.name_en].filter(Boolean).some((n) => n.trim() === first.trim()))
    const m = exact ? { id: exact.id } : matchRecipient(first, active)
    const co = m && active.find((c) => c.id === m.id)
    const issuer = digits(x.supplier_vat_id)
    if (co && !(issuer && (sameId(co.vat_id, issuer) || sameId(co.reg_number, issuer)))) consider('business_id', co.id, 0.96, 'document', `הנמען במסמך: ${co.name}`)
  }
  // no recipient line (a Meta receipt names the ad account, an email names the project company): the company named in the
  // document itself, never inside the supplier's own name. Likely: assigned, with a note to look.
  {
    const t = matchInText([x.customer_name, x.description, x.project_hint, fields.email_subject, text].filter(Boolean).join('\n'), companies.filter((c) => c.active !== false), [x.supplier_name, supplier?.name, fields.supplier_name].filter(Boolean).join(' '))
    if (t) consider('business_id', t.id, t.confidence, t.source, t.reason)
  }
  const nameKey = (t) => String(t || '').replace(/["'״׳`]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ')
  const custAddr = nameKey(x.customer_address)
  if (custAddr && custAddr.length > 5) {
    const hit = companies.filter((c) => c.active !== false && c.address && nameKey(c.address).length > 5 && (custAddr.includes(nameKey(c.address)) || nameKey(c.address).includes(custAddr)))
    if (hit.length === 1) consider('business_id', hit[0].id, 0.7, 'address', `כתובת הנמען במסמך (${hit[0].name})`)
  }

  const rules = (await sb('fin_rules?enabled=eq.true&select=*&order=priority.asc')) || []
  for (const r of rules) {
    const m = r.match || {}; const a = r.action || {}
    const supplierHit = (m.supplier_id && supplier?.id === m.supplier_id) || (m.supplier_name && like(fields.supplier_name, m.supplier_name))
    switch (r.kind) {
      case 'recipient_company': if (custVat && m.reg_number && sameId(m.reg_number, custVat)) consider('business_id', a.business_id, 0.99, 'rule', `כלל: ${r.name}`, r.id); break
      case 'sender_company': if (m.sender && like(fromEmail, m.sender)) consider('business_id', a.business_id, 0.9, 'rule', `כלל: ${r.name}`, r.id); break
      case 'supplier_company': if (supplierHit) consider('business_id', a.business_id, 0.9, 'rule', `כלל: ${r.name}`, r.id); break
      case 'supplier_category': if (supplierHit) consider('category', a.category, 0.97, 'rule', `כלל: ${r.name}`, r.id); break
      case 'keyword_category': if (m.keyword && like(hay, m.keyword)) consider('category', a.category, 0.9, 'rule', `כלל: ${r.name}`, r.id); break
      case 'supplier_project': if (supplierHit) consider('project_id', a.project_id, 0.9, 'rule', `כלל: ${r.name}`, r.id); break
      case 'keyword_project': if (m.keyword && like(hay, m.keyword)) consider('project_id', a.project_id, 0.9, 'rule', `כלל: ${r.name}`, r.id); break
      case 'project_code': if (m.code && like(hay, m.code)) consider('project_id', a.project_id, 0.97, 'rule', `כלל: ${r.name}`, r.id); break
      case 'missing_vat_flag': if (!fields.supplier_vat_id) { issues.push({ level: 'warn', code: 'rule_missing_vat', field: 'supplier_vat_id', message: `כלל: ${r.name}` }); hits.push({ rule_id: r.id, outcome: 'flagged', detail: 'חסר מספר עוסק' }) } break
      case 'amount_approval': if (Math.abs(Number(fields.total_amount) || 0) >= Number(m.min_amount || Infinity)) { fields.requires_second_approval = true; hits.push({ rule_id: r.id, outcome: 'flagged', detail: `סכום ${fields.total_amount} דורש שני מאשרים` }) } break
      default: break
    }
  }

  // ---- a Meta ads receipt names its ad account ("Your Meta ads receipt (Account ID: 1895193714805232)"), and every ad account
  // belongs to one company (owner, 2026-12-20: "the Meta receipt always lands, tied to every campaign"). The map is
  // fin_settings.meta_ad_accounts { account id: company id }; an account not in it is learned from documents of that account a
  // person assigned. Meta's receipts carry no recipient, and the supplier's history (every company advertises) must not decide.
  const acct = metaAccountId([fields.email_subject, fileName, x.notes, text].filter(Boolean).join(' \n '))
  if (acct) {
    let biz = (cfg.metaAccounts || {})[acct] || null; let why = `חשבון המודעות ${acct}`
    if (!biz) {
      const past = (await sb(`fin_documents?email_subject=ilike.${encodeURIComponent(`*${acct}*`)}&business_id=not.is.null&or=(status.in.(approved,sent),business_source.eq.manual)&status=not.in.(rejected,duplicate,archived)&select=business_id&limit=30`)) || []
      const ids = [...new Set(past.map((r) => r.business_id))]
      if (ids.length === 1) { biz = ids[0]; why = `חשבון המודעות ${acct} (${past.length} מסמכים שאדם שייך)` }
    }
    const co = biz && companies.find((c) => c.id === biz && c.active !== false)
    if (co) consider('business_id', co.id, 0.97, 'document', `${why}: ${co.name}`)
  }

  // ---- supplier defaults and what people approved before (learning, never changing approved records) ----
  if (supplier && supplier.status !== 'pending') {
    // approved documents, and documents whose company a person set by hand (a correction teaches the next document)
    const past = (await sb(`fin_documents?supplier_id=eq.${supplier.id}&or=(status.in.(approved,sent),business_source.eq.manual)&status=not.in.(rejected,duplicate,archived)&select=business_id,project_id,category&order=updated_at.desc&limit=30`)) || []
    const best = (k) => {
      const c = {}; let had = 0
      for (const p of past) if (p[k]) { c[p[k]] = (c[p[k]] || 0) + 1; had++ }
      const [v, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || []
      return v ? { v, n, of: had, share: n / had, distinct: Object.keys(c).length } : null
    }
    if (supplier.default_category) consider('category', supplier.default_category, 0.95, 'supplier', `ברירת המחדל של ${supplier.name}`)
    // what people decided for this supplier teaches the next document (owner, 2026-12-20: "I check and correct you"):
    // two or more of its documents, all in one category → that category, above anything the reading guesses
    const hc = best('category'); if (hc) consider('category', hc.v, hc.n >= 2 && hc.share === 1 ? 0.95 : Math.min(0.9, 0.5 + hc.share * 0.45 * Math.min(1, hc.n / 3)), 'history', `${hc.n} מתוך ${hc.of} המסמכים של הספק שאדם אישר`)
    if (supplier.default_business_id) consider('business_id', supplier.default_business_id, 0.85, 'supplier', `ברירת המחדל של ${supplier.name}`)
    // a supplier who works on several projects never decides the project by name alone
    const hp = best('project_id')
    const multi = hp && hp.distinct > 1
    if (supplier.default_project_id && !multi) consider('project_id', supplier.default_project_id, 0.9, 'supplier', `ברירת המחדל של ${supplier.name}`)
    else if (supplier.default_project_id) consider('project_id', supplier.default_project_id, 0.6, 'supplier', `ברירת מחדל, אבל הספק עובד בכמה פרויקטים`)
    if (hp && !multi) consider('project_id', hp.v, Math.min(0.92, 0.5 + 0.42 * Math.min(1, hp.n / 3)), 'history', `כל ${hp.n} המסמכים המאושרים של הספק`)
  }

  // ---- the company of this supplier's earlier documents that a person approved or assigned (also for a supplier that
  // still waits for approval): a learning signal, never enough alone to assign (see the levels below) ----
  if (supplier?.id) {
    const hist = (await sb(`fin_documents?supplier_id=eq.${supplier.id}&business_id=not.is.null&or=(status.in.(approved,sent),business_source.eq.manual)&status=not.in.(rejected,duplicate,archived)${documentId ? `&id=neq.${documentId}` : ''}&select=business_id&order=updated_at.desc&limit=30`)) || []
    const c = {}
    for (const h of hist) c[h.business_id] = (c[h.business_id] || 0) + 1
    const [v, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || []
    if (v) consider('business_id', v, Math.min(0.88, 0.5 + (n / hist.length) * 0.4 * Math.min(1, n / 3) + (n / hist.length === 1 ? 0.15 : 0)), 'history', `${n} מתוך ${hist.length} המסמכים של הספק שאדם שייך`)
  }

  // ---- what is printed on the document ----
  const projects = (await sb('fin_projects?status=in.(planning,active)&archived_at=is.null&select=id,name,code,keywords,business_id')) || []
  for (const p of projects) {
    if (p.code && p.code.length > 2 && like(hay, p.code)) consider('project_id', p.id, 0.96, 'document', `קוד הפרויקט ${p.code} מופיע במסמך`)
    else if ([p.name, ...(p.keywords || [])].filter((w) => w && w.length > 2).some((w) => like(hay, w))) consider('project_id', p.id, 0.7, 'document', `"${p.name}" מופיע במסמך`)
  }
  const cats = (await sb('fin_categories?active=eq.true&select=name,keywords')) || []
  const aiCatConf = (x.field_confidence || {}).category ?? 0.6
  if (x.category && cats.some((c) => c.name === x.category)) consider('category', x.category, Math.min(0.9, aiCatConf), 'ai', `Claude (${Math.round(aiCatConf * 100)}%)`)
  for (const c of cats) if ((c.keywords || []).some((k) => k && k.length > 2 && like(hay, k))) consider('category', c.name, 0.65, 'keywords', `מילת מפתח של "${c.name}"`)
  // what the document IS: a garage is vehicles, a print shop is printing, a supermarket is refreshments (categoryHints.js).
  // The supplier's name and the items decide; a category the document can never be (a garage is never building materials)
  // is dropped when only the reading or a keyword proposed it.
  const items = [x.description, fields.description, ...(Array.isArray(x.understanding?.line_items) ? x.understanding.line_items.map((r) => r?.description) : [])].filter(Boolean).join(' \n ')
  const byKind = categoryFromHints({ supplier: [x.supplier_name, x.supplier_trading_name, supplier?.name, supplier?.trading_name].filter(Boolean).join(' \n '), items }, cats, x.category ? { category: x.category } : null)
  if (byKind?.category) {
    if (sug.category && ['ai', 'keywords'].includes(sug.category.source) && byKind.ruled_out.includes(sug.category.value)) delete sug.category
    consider('category', byKind.category, byKind.confidence, 'document', byKind.reason)
  } else if (byKind && !byKind.category && sug.category && ['ai', 'keywords'].includes(sug.category.source)) {
    sug.category.confidence = Math.min(sug.category.confidence, 0.8)
  }
  if (mailbox?.business_id) consider('business_id', mailbox.business_id, 0.6, 'mailbox', `התיבה ${mailbox.email || ''}`)

  // a project of company B with a document of company A is a conflict
  const proj = sug.project_id && projects.find((p) => p.id === sug.project_id.value)
  if (proj?.business_id && sug.business_id && proj.business_id !== sug.business_id.value) {
    issues.push({ level: 'warn', code: 'project_company', field: 'project_id', message: 'הפרויקט המוצע שייך לחברה אחרת מזו שבמסמך' })
    sug.project_id.confidence = Math.min(sug.project_id.confidence, 0.5)
  }

  // ---- company: three levels. Certain (0.95+): assigned. Likely (0.85+): assigned and flagged for a look.
  // Below: not assigned, the document waits in "ממתין לשיוך". The supplier's history, the supplier default or the mailbox
  // alone never assign a company; they count only when another, independent signal points to the same company.
  if (sug.business_id) {
    const weak = ['history', 'supplier', 'mailbox']
    const top = sug.business_id
    const agree = new Set(votes.filter((v) => v.value === top.value && v.conf >= 0.6).map((v) => (weak.includes(v.source) ? 'weak:' + v.source : v.source)))
    const independent = [...agree].filter((s2) => !s2.startsWith('weak:')).length + (([...agree].some((s2) => s2.startsWith('weak:'))) ? 1 : 0)
    if (weak.includes(top.source) && independent < 2) top.confidence = Math.min(top.confidence, 0.84)
    else if (independent >= 2 && top.confidence < 0.95) top.confidence = Math.max(top.confidence, 0.9)
    top.level = top.confidence >= 0.95 ? 'certain' : top.confidence >= 0.85 ? 'likely' : 'unsure'
  }
  if (sug.business_id?.level === 'certain') { out.business_id = sug.business_id.value; out.business_source = 'auto' }
  else if (sug.business_id?.level === 'likely') {
    out.business_id = sug.business_id.value; out.business_source = 'auto_likely'
    issues.push({ level: 'warn', code: 'company_check', field: 'business_id', message: `החברה שויכה בסבירות גבוהה (${sug.business_id.reason}). בדקו שהיא נכונה` })
  } else if (!sug.business_id) issues.push({ level: 'warn', code: 'no_company', field: 'business_id', message: 'לא זוהתה חברה נמענת. המסמך ממתין לשיוך' })
  else issues.push({ level: 'warn', code: 'company_suggested', field: 'business_id', message: `ממתין לשיוך: הצעה בלבד (${sug.business_id.reason})` })
  if (sug.category && sug.category.confidence >= cfg.categoryThreshold) out.category = sug.category.value
  if (sug.project_id && sug.project_id.confidence >= cfg.projectThreshold) out.project_id = sug.project_id.value
  if (cfg.secondApprovalAmount && Math.abs(Number(fields.total_amount) || 0) >= cfg.secondApprovalAmount) fields.requires_second_approval = true

  // a hit is "applied" only when this rule's own value was filled in
  for (const h of hits) if (h.outcome === 'suggested' && h.key && sug[h.key]?.ruleId === h.rule_id && out[h.key] === sug[h.key].value) h.outcome = 'applied'
  for (const k of Object.keys(sug)) delete sug[k].ruleId
  const counted = new Set()
  for (const h of hits) {
    if (documentId) await insert('fin_rule_hits', { rule_id: h.rule_id, document_id: documentId, outcome: h.outcome, detail: h.detail }, 'return=minimal').catch(() => {})
    const r = rules.find((y) => y.id === h.rule_id)
    if (r && !counted.has(r.id)) { counted.add(r.id); await patch(`fin_rules?id=eq.${r.id}`, { hits: (r.hits || 0) + 1, last_hit_at: new Date().toISOString() }).catch(() => {}) }
  }
  // an invoice our own company issued to someone outside the group: money in, kept apart from the expenses
  const issued = issuedByGroup(x, companies)
  if (issued) {
    out.business_id = issued.id; out.business_source = 'auto'; out.flow = 'income'
    for (let i = issues.length - 1; i >= 0; i--) if (['no_company', 'company_suggested', 'company_check', 'unknown_recipient', 'business_id_conflict'].includes(issues[i].code)) issues.splice(i, 1)
    issues.push({ level: 'info', code: 'issued_by_group', field: 'business_id', message: `חשבונית ש${issued.name} הוציאה ל${issued.to}: הכנסה, לא הוצאה. נשמרה בנפרד ולא נספרת בהוצאות` })
  }
  return { ...out, suggestions: sug, issues, pendingHits: documentId ? [] : hits }
}

export async function flushHits(documentId, hits, rulesSeen) {
  for (const h of hits || []) await insert('fin_rule_hits', { rule_id: h.rule_id, document_id: documentId, outcome: h.outcome, detail: h.detail }, 'return=minimal').catch(() => {})
  return rulesSeen
}
