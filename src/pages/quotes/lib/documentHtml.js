import { asShown, docRef, FONTS, hasVatColumn, isHebrew, isNumbered } from './model.js'
import { computeTotals, finalLabel, formatDate, formatMoney, formatNumber, lineTotal, lineVat, lineWithVat } from './money.js'

/**
 * The one template for the document. The live preview, the customer's link and the PDF all use it,
 * so what is seen on screen is what gets printed.
 */

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (s) => s.replace(/[&<>"']/g, (c) => ENTITIES[c])
const multiline = (s) => esc(s.trim()).replace(/\r?\n/g, '<br>')
const ltr = (s) => `<bdi dir="ltr" class="num">${esc(s)}</bdi>`

function image(id, assets, className, alt) {
  const src = id ? assets[id] : undefined
  return src ? `<img class="${className}" src="${esc(src)}" alt="${esc(alt)}">` : ''
}

export function documentCss(branding) {
  const family = `"${FONTS[branding.font].family}", "Arial Hebrew", Arial, sans-serif`
  return `
  .sheet, .letterhead, .pagefoot { font-family: ${family}; direction: rtl; text-align: right; color: #1d2330;
    --p: ${branding.primaryColor}; --a: ${branding.accentColor}; --rule: #dfe3ea; --soft: #5b6475;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; box-sizing: border-box; }
  .sheet *, .letterhead *, .pagefoot * { box-sizing: border-box; }
  .sheet { font-size: 13.5px; line-height: 1.5; }
  .sheet .num, .letterhead .num { unicode-bidi: isolate; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .letterhead { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px;
    padding-bottom: 12px; border-bottom: 2px solid var(--p); width: 100%; }
  .letterhead .name { font-size: 25px; font-weight: 700; line-height: 1.2; color: var(--p); }
  .letterhead .tagline { font-size: 13px; color: #1d2330; margin-top: 2px; }
  .letterhead .contact { font-size: 11.5px; color: var(--soft); margin-top: 6px; display: flex; flex-wrap: wrap; gap: 2px 14px; }
  .letterhead .logo { height: 92px; max-width: 220px; object-fit: contain; object-position: left bottom; display: block; flex: none; }
  .sheet .titlebar { display: flex; justify-content: space-between; align-items: baseline; gap: 24px; margin: 0 0 16px; }
  .sheet h1 { font-size: 24px; line-height: 1.25; font-weight: 700; color: var(--p); margin: 0; overflow-wrap: anywhere; }
  .sheet .meta { display: flex; gap: 20px; font-size: 13px; color: var(--soft); white-space: nowrap; }
  .sheet .meta b { color: #1d2330; font-weight: 600; }
  .sheet .client { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 28px; margin-bottom: 20px; }
  .sheet .client div { display: flex; gap: 8px; min-width: 0; }
  .sheet .client .wide { grid-column: 1 / -1; }
  .sheet .client .k { color: var(--soft); flex: none; }
  .sheet .client .v { font-weight: 600; min-width: 0; overflow-wrap: anywhere; }
  .sheet table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .sheet thead { display: table-header-group; }
  .sheet tr { break-inside: avoid; page-break-inside: avoid; }
  .sheet th { font-size: 12px; font-weight: 600; color: #fff; background: var(--p);
    padding: 8px 10px; text-align: right; }
  .sheet td { padding: 8px 10px; border-bottom: 1px solid var(--rule); vertical-align: top; overflow-wrap: anywhere; }
  .sheet th.n, .sheet td.n { text-align: left; }
  .sheet th.q, .sheet td.q { text-align: center; }
  .sheet td.total { font-weight: 600; }
  .sheet table.vat th, .sheet table.vat td { padding-inline: 7px; }
  .sheet tr.group { break-after: avoid; page-break-after: avoid; }
  .sheet tr.group td { font-size: 15.5px; font-weight: 700; color: var(--p); background: color-mix(in srgb, var(--p) 11%, white); border-bottom-color: color-mix(in srgb, var(--p) 30%, white); }
  .sheet tr.note td, .sheet .text.notes { background: color-mix(in srgb, var(--a) 7%, white); }
  .sheet tr.note td { padding: 3px 14px; border-bottom: 0; }
  .sheet tr.note.first td { padding-top: 10px; }
  .sheet tr.note.last td { padding-bottom: 11px; border-bottom: 1px solid var(--rule); }
  .sheet tr.note.title { break-after: avoid; page-break-after: avoid; }
  .sheet tr.note.title td { font-weight: 700; color: var(--a); }
  .sheet tr.note .point { display: flex; gap: 8px; }
  .sheet tr.note .point span:last-child { min-width: 0; }
  .sheet .empty td { color: var(--soft); text-align: center; padding: 28px; }
  .sheet .sums { width: 330px; margin: 18px auto 0 0; break-inside: avoid; }
  .sheet .sums div { display: flex; justify-content: space-between; gap: 16px; padding: 6px 14px; }
  .sheet .sums .final { background: var(--p); color: #fff; font-weight: 700; font-size: 16px; padding: 12px 14px; margin-top: 6px; border-radius: 4px; }
  .sheet .text { margin-top: 22px; break-inside: avoid; }
  .sheet .text h2 { font-size: 13.5px; font-weight: 700; color: var(--p); margin: 0 0 4px; }
  .sheet .text p { margin: 0; overflow-wrap: anywhere; }
  .sheet .text.notes { padding: 11px 14px 12px; border-radius: 4px; }
  .sheet .text.notes h2 { color: var(--a); }
  .sheet .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 64px; margin-top: 34px; break-inside: avoid; }
  .sheet .sign .space { height: 74px; display: flex; align-items: flex-end; gap: 12px; }
  .sheet .sign img { max-height: 72px; max-width: 46%; object-fit: contain; }
  .sheet .sign .label { border-top: 1px solid #1d2330; padding-top: 5px; font-size: 12px; color: var(--soft); }
  .pagefoot { width: 100%; display: flex; justify-content: space-between; gap: 24px; font-size: 10.5px; color: var(--soft);
    border-top: 1px solid var(--rule); padding-top: 7px; }
  `
}

export function letterheadHtml({ data, branding: b, assets }, edit) {
  if (data.internal) return ''
  const contact = [b.phone && ltr(b.phone), b.email && ltr(b.email), b.address && `<span>${esc(b.address)}</span>`, b.taxId && `<span>עוסק מורשה ${ltr(b.taxId)}</span>`].filter(Boolean)
  return `<div class="letterhead${edit?.brand ? ' brand" title="לוגו, פרטי העסק וחתימה' : ''}">
    <div>
      <div class="name">${esc(b.businessName)}</div>
      ${b.tagline ? `<div class="tagline">${esc(b.tagline)}</div>` : ''}
      ${contact.length ? `<div class="contact">${contact.join('')}</div>` : ''}
    </div>
    ${image(b.logoId, assets, 'logo', b.businessName)}
  </div>`
}

export const NOTES = 'הערות'

/** On the screen where the document is edited (lib/editInPlace.js): the name of the field, and what to write in it while it is empty. */
const spot = (edit, field, value = 'x', hint = '') => (edit ? ` data-f="${field}"${String(value ?? '').trim() ? '' : ` data-ph="${hint}"`}` : '')
const hintClass = (edit, value) => (edit && !String(value ?? '').trim() ? ' ph' : '')

function rowsHtml(data, edit) {
  const withVat = hasVatColumn(data)
  const all = `colspan="${withVat ? 6 : 4}"`
  const rows = data.lines.filter((l) => edit || l.text.trim() || l.price !== null)
  if (!rows.length) return `<tr class="empty"><td ${all}>כאן יופיע פירוט העבודות</td></tr>`
  return rows
    .map((line, i) => {
      const id = `data-line="${esc(line.id)}"`
      if (line.kind === 'heading') return `<tr class="group" ${id}><td ${all} class="${hintClass(edit, line.text)}"${spot(edit, 'text', line.text, 'כותרת, למשל: קומה א')}>${multiline(line.text)}</td></tr>`
      if (line.kind === 'note') {
        // notes that follow each other are one block with a title of its own
        const first = rows[i - 1]?.kind !== 'note', last = rows[i + 1]?.kind !== 'note'
        if (first && last) return `<tr class="note first last" ${id}><td ${all} class="${hintClass(edit, line.text)}"${spot(edit, 'text', line.text, 'הערה, ללא מחיר')}>${multiline(line.text)}</td></tr>`
        return `${first ? `<tr class="note title first"><td ${all}>${NOTES}</td></tr>` : ''}<tr class="note${last ? ' last' : ''}" ${id}><td ${all}><div class="point"><span>•</span><span class="${hintClass(edit, line.text)}"${spot(edit, 'text', line.text, 'הערה, ללא מחיר')}>${multiline(line.text)}</span></div></td></tr>`
      }
      const total = lineTotal(line)
      return `<tr ${id}>
        <td class="${hintClass(edit, line.text)}"${spot(edit, 'text', line.text, 'תיאור העבודה')}>${multiline(line.text)}</td>
        <td class="q"${spot(edit, 'qty')}>${line.qty === null ? '' : ltr(formatNumber(line.qty, 3))}</td>
        <td class="n${hintClass(edit, line.price)}"${spot(edit, 'price', line.price, '₪')}>${line.price === null ? '' : ltr(formatMoney(line.price))}</td>
        <td class="n total">${total === null ? '' : ltr(formatMoney(total))}</td>${withVat ? `
        <td class="n">${total === null ? '' : ltr(formatMoney(lineVat(line, data.vatRate)))}</td>
        <td class="n total">${total === null ? '' : ltr(formatMoney(lineWithVat(line, data.vatRate)))}</td>` : ''}
      </tr>`
    })
    .join('')
}

/** Everything under the letterhead. */
export function bodyHtml(view, edit = null) {
  const { number, data, branding, assets } = asShown(view)
  const totals = computeTotals(data)
  const ref = docRef(number, data)
  const withVat = hasVatColumn(data)
  const own = edit?.owner // a customer who may edit does not change the number
  const parties = edit && !data.internal
  const field = (key, label, hint, isLtr = false, wide = false) => {
    const value = data[key]
    return value.trim() || parties
      ? `<div${wide ? ' class="wide"' : ''}><span class="k">${label}</span><span class="v${hintClass(edit, value)}"${spot(edit, key, value, hint)}>${value.trim() ? (isLtr ? ltr(value) : esc(value)) : ''}</span></div>`
      : ''
  }
  const block = (key, title, hint, open, className = '') =>
    data[key].trim() || open ? `<div class="text${className}"><h2>${title}</h2><p class="${hintClass(edit, data[key])}"${spot(edit, key, data[key], hint)}>${multiline(data[key])}</p></div>` : ''
  const sign = `<div class="signs">
      <div class="sign${edit?.brand ? ' brand" title="חתימה וחותמת' : ''}"><div class="space">${image(branding.signatureId, assets, '', 'חתימה')}${image(branding.stampId, assets, '', 'חותמת')}</div>
        <div class="label">${esc(branding.businessName)}</div></div>
      <div class="sign"><div class="space"></div><div class="label">חתימת הלקוח ותאריך</div></div>
    </div>`
  return `
    <div class="titlebar">
      <h1 class="${hintClass(edit, data.title)}"${spot(edit, 'title', data.title, 'כותרת המסמך')}>${esc(data.title)}</h1>
      <div class="meta">${ref || own ? `<span>${!ref || isNumbered(ref) ? 'מספר ' : ''}<b${own ? ` class="${hintClass(edit, ref)}" title="אפשר לכתוב מספר אחר או שם"${spot(edit, 'ref', ref, 'לפי הסדר')}` : ''}>${isHebrew(ref) ? `<bdi>${esc(ref)}</bdi>` : ltr(ref)}</b></span>` : ''}<span>תאריך <b${spot(edit, 'date')}>${ltr(formatDate(data.date))}</b></span></div>
    </div>
    <div class="client">
      ${field('clientName', 'לכבוד', 'שם הלקוח')}
      ${field('clientPhone', 'טלפון', 'מספר', true)}
      ${field('projectAddress', 'כתובת הפרויקט', 'רחוב ועיר', false, true)}
      ${field('subject', 'הנדון', 'נושא העבודה', false, true)}
    </div>
    <table${withVat ? ' class="vat"' : ''}>
      <colgroup><col>${(withVat ? [46, 96, 96, 88, 104] : [64, 112, 120]).map((w) => `<col style="width:${w}px">`).join('')}</colgroup>
      <thead><tr><th>תיאור העבודה</th><th class="q">כמות</th><th class="n">מחיר ליחידה</th><th class="n">${withVat ? `לפני מע"מ</th><th class="n">מע"מ ${ltr(`${formatNumber(data.vatRate)}%`)}</th><th class="n">כולל מע"מ` : 'סה"כ'}</th></tr></thead>
      <tbody>${rowsHtml(data, edit)}</tbody>
    </table>
    <div class="sums">
      ${
        data.vatMode === 'add'
          ? `<div><span>סה"כ לפני מע"מ</span>${ltr(formatMoney(totals.subtotal))}</div>
             <div><span>מע"מ ${ltr(`${formatNumber(data.vatRate)}%`)}</span>${ltr(formatMoney(totals.vat))}</div>`
          : ''
      }
      <div class="final"><span>${finalLabel(data.vatMode)}</span>${ltr(formatMoney(totals.total))}</div>
    </div>
    ${block('notes', NOTES, 'לחיצה כאן מוסיפה הערות', edit, ' notes')}
    ${block('paymentTerms', 'תנאי תשלום', 'לחיצה כאן מוסיפה תנאי תשלום', parties)}
    ${data.showSignature ? sign : ''}`
}

/** The foot of one printed page. */
export function footerHtml(branding, page, pages) {
  return `<div class="pagefoot"><span>${esc(footerText(branding))}</span><span>עמוד ${ltr(String(page))} מתוך ${ltr(String(pages))}</span></div>`
}

export function footerText(branding) {
  return branding.footerText.trim() || [branding.businessName, branding.tagline].filter(Boolean).join(' · ')
}

/** The whole document as one tall A4 sheet, for the screen. edit: with the empty rows and fields too, so that they can be filled in. */
export function screenHtml(full, edit = null) {
  const view = asShown(full)
  const foot = footerText(view.branding)
  return `<style>${documentCss(view.branding)}
    .page { width: 794px; min-height: 1123px; padding: 45px 53px 36px; background: #fff; box-sizing: border-box; display: flex; flex-direction: column; }
    .page .sheet { flex: 1; padding: 22px 0 30px; }
  </style>
  <div class="page">${letterheadHtml(view, edit)}<div class="sheet">${bodyHtml(view, edit)}</div>
  ${foot ? `<div class="pagefoot"><span>${esc(foot)}</span></div>` : ''}</div>`
}

export function fileName(type, number, clientName, ext) {
  const clean = [type, String(number), clientName].filter(Boolean).join(' ')
  return `${clean
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .trim()
    .slice(0, 120)}.${ext}`
}
