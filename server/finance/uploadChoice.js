/* What a person chose for a whole upload (owner, 2026-12-16): one company, one category, maybe a project, for many
   receipts of the same company at once. The choice wins over what the reading suggests. The reading still looks at
   the paper: when the document itself points to another company of the group (its printed recipient ID, or its
   recipient's name), the document keeps the chosen company and gets a warning, so it is not approved unseen.
   Pure, tested in scripts/finance-upload-choice-tests.mjs. */

// what the reading would have said about the company if nobody had chosen one
const COMPANY_FINDINGS = new Set(['no_company', 'company_suggested', 'company_check'])
export const MISMATCH = 'upload_company_mismatch'

export function applyUploadChoice(fields, doc, companyName = () => '') {
  if (!doc) return fields
  if (doc.business_id) {
    const sug = fields.suggestions?.business_id
    fields.business_id = doc.business_id
    fields.business_source = doc.business_source || 'manual'
    let issues = (fields.issues || []).filter((i) => !COMPANY_FINDINGS.has(i.code) && i.code !== MISMATCH)
    // only a strong signal from the document itself counts; the supplier's history or a rule is not the paper
    const fromPaper = sug && ['document', 'name', 'address'].includes(sug.source)
    if (fromPaper && sug.value && sug.value !== doc.business_id && Number(sug.confidence) >= 0.7) {
      const chosen = companyName(doc.business_id) || 'החברה שנבחרה'
      const other = companyName(sug.value) || 'חברה אחרת'
      issues = [...issues, {
        level: 'warn', code: MISMATCH, field: 'business_id', value: doc.business_id, other: sug.value,
        message: `בהעלאה נבחרה ${chosen}, אבל המסמך מצביע על ${other} (${sug.reason || 'הנמען במסמך'}). בדקו לפני האישור`,
      }]
    }
    fields.issues = issues
  }
  // the first reading of an upload: the category and the project it was uploaded with win (a later "read again" may
  // change them, as before). The name is kept as saved; the database keeps the name and the id in step.
  const first = !doc.processed_at
  if (!first) return fields
  if (doc.category_id && doc.category) fields.category = doc.category
  if (doc.project_id) fields.project_id = doc.project_id
  fields.suggestions = { ...(fields.suggestions || {}), upload: { business_id: doc.business_id || null, category_id: doc.category_id || null, project_id: doc.project_id || null } }
  return fields
}

/* after a person edits the document: the warning stays while the company is still the one chosen at upload */
export function keepMismatch(issue, doc) {
  return issue?.code === MISMATCH && !!doc?.business_id && issue.value === doc.business_id
}
