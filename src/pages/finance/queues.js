// The work queues, defined once. A number on one screen that leads to another screen (a sidebar badge, a line on the
// control center, a tab of the documents list, a page of its own) counts with the predicate here, and the screen it
// opens lists with the same predicate, so the two can never disagree. Before this file, "new invoices" had four rules
// (sidebar, control center, list tab, its page) and the control center's "problems" counted differently from the list
// it opened. scripts/finance-e2e (CONSIST) clicks every such number and compares it with what the screen behind it shows.
import { hasError, issuesOf, readyNow } from './format.js'

const WEEK = 7 * 86400_000
const OPEN = ['processing', 'review', 'failed', 'duplicate']

/* the reading is not sure of the amounts: they do not add up, the VAT rate does not fit the date, a second reading
   disagreed, or the confidence of a sum is low. A person confirms them before the document counts as checked. */
const NUM_CODES = ['sum', 'vat_rate', 'ai_disagree', 'unsure_amount']
const NUM_FIELDS = ['total_amount', 'vat_amount', 'amount_before_vat']
export const unsureNumbers = (d) => ['review', 'duplicate'].includes(d.status) && (
  issuesOf(d).some((i) => NUM_CODES.includes(i.code) || (i.level === 'error' && NUM_FIELDS.includes(i.field)))
  || NUM_FIELDS.some((k) => d[k] !== null && d[k] !== undefined && Number(d.field_confidence?.[k] ?? 1) < 0.7))

/* what a report cannot count properly yet ("השלמת פרטים") */
export const missing = (d) => {
  const m = []
  if (!d.supplier_name) m.push('supplier_name')
  if (!d.doc_type || d.doc_type === 'other') m.push('doc_type')
  if (!d.business_id) m.push('business_id')
  if (!d.issue_date) m.push('issue_date')
  if (d.total_amount == null || d.total_amount === '') m.push('total_amount')
  if (!d.doc_number) m.push('doc_number')
  return m
}

export const Q = {
  /* came into the system in the last seven days and not approved yet */
  fresh: (d, now = Date.now()) => now - new Date(d.created_at).getTime() < WEEK && OPEN.includes(d.status),
  /* read, waiting for a person */
  pending: (d) => d.status === 'review',
  incomplete: (d) => d.status === 'review' && missing(d).length > 0,
  numbers: unsureNumbers,
  /* not read, a suspected copy, still being read, or read with an error */
  problems: (d) => ['failed', 'duplicate', 'processing'].includes(d.status) || (d.status === 'review' && hasError(d)),
  unassigned: (d) => !d.business_id && !['rejected', 'archived', 'duplicate', 'processing', 'failed'].includes(d.status),
  ready: (d, period) => readyNow(d, period),
  /* an invoice one of our companies issued to someone outside the group: money in, kept apart, never an expense */
  income: (d) => d.status === 'archived' && issuesOf(d).some((i) => i.code === 'issued_by_group'),
}
