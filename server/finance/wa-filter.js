/* Which WhatsApp files enter the finance system (2026-12-09 — the office: "documents we send to Shlomi or Yaakov from the
   Afik Hanahal line that are not receipts, invoices or financial documents: filter them, don't flood them with messages and
   don't put them in the system").

   The office line is a working line: plans, price lists, contracts, photos of properties go out on it all day, also to
   the people registered here as scanners. So a file is taken in only when it looks like an expense document, by the same
   two gates the mailbox uses (triage.js: the file's name, then one short question to the small model), and once more by
   the full reading (a sure "not an invoice" is removed again).

   A file the office SENT is judged strictly: a hesitant answer that leans "no" is skipped. A file a scanner sent to the
   office was sent on purpose, so only a sure "no" skips it.
   Pure: no database, no network. */

/* before anything is stored. gate: the result of triage.gate(); triage: the result of triage.triage() or null (not asked,
   or it failed). Returns { keep: true } or { keep: false, cls, conf, reason } */
export function waDecision({ gate = null, triage = null, fromOffice = false } = {}) {
  if (gate?.verdict === 'noise') return { keep: false, cls: gate.cls || 'other', conf: 1, reason: `דולג בלי קריאה: ${gate.reason || 'שם הקובץ'}` }
  if (gate?.verdict === 'invoice') return { keep: true }
  if (!triage) return { keep: true }                       // the check could not run: the full reading decides
  if (triage.verdict === 'keep') return { keep: true }
  if (triage.verdict === 'skip') return { keep: false, cls: triage.cls || 'other', conf: triage.conf ?? null, reason: 'בדיקה מקדימה: לא חשבונית או קבלה' }
  if (triage.lean === 'yes') return { keep: true }
  if (fromOffice) return { keep: false, cls: triage.cls || 'other', conf: triage.conf ?? null, reason: 'בדיקה מקדימה: כנראה לא חשבונית או קבלה' }
  return { keep: true }
}

/* after the full reading: a document the reading called "not a financial document" (pipeline.analyze puts the issue
   not_financial on it only when the reading is sure) leaves the system again */
export function notFinancialAfterRead(doc) {
  return !!doc && Array.isArray(doc.issues) && doc.issues.some((i) => i?.code === 'not_financial')
}

/* the messages written back to the chat. A file the office sent went to someone else's chat (a client, a partner, a
   scanner): nothing is ever written there about it. A skipped file is never answered either. */
export const mayReply = ({ fromOffice = false } = {}) => !fromOffice
