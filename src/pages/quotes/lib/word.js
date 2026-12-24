import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx'
import { asShown, docRef, FONTS, hasVatColumn, isHebrew, isNumbered } from './model.js'
import { footerText, NOTES } from './documentHtml.js'
import { computeTotals, finalLabel, formatDate, formatMoney, formatNumber, lineTotal, lineVat, lineWithVat } from './money.js'

const PAGE = { width: 11906, height: 16838 } // A4 in twentieths of a point
const SIDE = 800
const CONTENT = PAGE.width - SIDE * 2
const NONE = { style: BorderStyle.NONE, size: 0, color: 'auto' }
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE }

async function picture(src, maxW, maxH) {
  if (!src) return []
  const img = new Image()
  img.src = src
  const [data] = await Promise.all([fetch(src).then((r) => r.arrayBuffer()), img.decode()])
  const { naturalWidth: width, naturalHeight: height } = img
  const scale = Math.min(maxW / width, maxH / height)
  return [
    new ImageRun({
      type: 'png',
      data,
      transformation: { width: Math.round(width * scale), height: Math.round(height * scale) },
    }),
  ]
}

/** A native, editable Word file: real right-to-left paragraphs and tables, not a picture of the page. */
export async function renderWord(view) {
  const { number, data, branding: b, assets } = asShown(view)
  const images = { logo: assets[b.logoId], signature: assets[b.signatureId], stamp: assets[b.stampId] }
  const ref = docRef(number, data)
  const primary = b.primaryColor.slice(1)
  const accent = b.accentColor.slice(1)
  // the same light backgrounds as on the screen: a little of the colour on white
  const tint = (hex, part) => hex.match(/../g).map((h) => Math.round(255 + (parseInt(h, 16) - 255) * part).toString(16).padStart(2, '0')).join('')
  const soft = '5B6475'
  const rule = { style: BorderStyle.SINGLE, size: 4, color: 'DFE3EA' }
  const strong = { style: BorderStyle.SINGLE, size: 8, color: primary }

  // Hebrew runs are marked right-to-left; numbers, phones and e-mail stay left-to-right.
  const he = (text, s = {}) =>
    text
      .split(/\r?\n/)
      .map((part, i) => new TextRun({ text: part, rightToLeft: true, break: i ? 1 : 0, bold: s.bold, boldComplexScript: s.bold, size: s.size, sizeComplexScript: s.size, color: s.color }))
  const en = (text, s = {}) => new TextRun({ text, rightToLeft: false, bold: s.bold, boldComplexScript: s.bold, size: s.size, sizeComplexScript: s.size, color: s.color })
  // In a right-to-left paragraph Word reads START as the right edge and END as the left edge.
  const p = (children, o = {}) => new Paragraph({ bidirectional: true, alignment: AlignmentType.START, ...o, children })

  const cell = (children, width, o = {}) =>
    new TableCell({
      children,
      width: { size: width, type: WidthType.DXA },
      columnSpan: o.span,
      borders: o.borders ?? { top: NONE, left: NONE, right: NONE, bottom: rule },
      shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
      verticalAlign: o.align,
      margins: { top: o.top ?? 90, bottom: o.bottom ?? 90, left: 110, right: 110 },
    })

  const table = (columnWidths, rows, o = {}) =>
    new Table({
      visuallyRightToLeft: true,
      layout: TableLayoutType.FIXED,
      width: { size: columnWidths.reduce((x, y) => x + y, 0), type: WidthType.DXA },
      columnWidths,
      borders: NO_BORDERS,
      rows,
      ...o,
    })

  // Letterhead, repeated on every page
  const contact = []
  for (const part of [
    b.phone && [en(b.phone, { size: 17, color: soft })],
    b.email && [en(b.email, { size: 17, color: soft })],
    b.address && he(b.address, { size: 17, color: soft }),
    b.taxId && [...he('עוסק מורשה ', { size: 17, color: soft }), en(b.taxId, { size: 17, color: soft })],
  ]) {
    if (!part) continue
    if (contact.length) contact.push(...he('  |  ', { size: 17, color: soft }))
    contact.push(...part)
  }
  const headBorders = { top: NONE, left: NONE, right: NONE, bottom: strong }
  const letterhead = table(
    [CONTENT - 2600, 2600],
    [
      new TableRow({
        children: [
          cell(
            [
              p(he(b.businessName, { bold: true, size: 38, color: primary })),
              ...(b.tagline ? [p(he(b.tagline, { size: 20 }))] : []),
              ...(contact.length ? [p(contact, { spacing: { before: 60 } })] : []),
            ],
            CONTENT - 2600,
            { borders: headBorders, align: VerticalAlign.BOTTOM },
          ),
          cell([p(await picture(images.logo, 160, 88), { alignment: AlignmentType.END })], 2600, {
            borders: headBorders,
            align: VerticalAlign.BOTTOM,
          }),
        ],
      }),
    ],
  )

  // Client details
  const field = (label, value, isLtr = false) =>
    value.trim() ? [p([...he(`${label}: `, { color: soft }), ...(isLtr ? [en(value, { bold: true })] : he(value, { bold: true }))], { spacing: { after: 40 } })] : []

  // Work table
  const withVat = hasVatColumn(data)
  const numbers = withVat ? [700, 1450, 1450, 1300, 1550] : [900, 1650, 1750]
  const W = [CONTENT - numbers.reduce((x, y) => x + y, 0), ...numbers]
  const head = (text, width, alignment, more = []) =>
    cell([p([...he(text, { bold: true, size: 18, color: 'FFFFFF' }), ...more], { alignment })], width, {
      fill: primary,
      borders: { top: NONE, left: NONE, right: NONE, bottom: strong },
    })
  const wide = (children, o) => new TableRow({ cantSplit: true, children: [cell([children], CONTENT, { span: W.length, ...o })] })
  const noteFill = tint(accent, 0.07)
  const rows = data.lines
    .filter((l) => l.text.trim() || l.price !== null)
    .flatMap((line, i, all) => {
      if (line.kind === 'heading') return wide(p(he(line.text, { bold: true, size: 24, color: primary }), { keepNext: true }), { fill: tint(primary, 0.11) })
      if (line.kind === 'note') {
        const first = all[i - 1]?.kind !== 'note', last = all[i + 1]?.kind !== 'note'
        const box = { fill: noteFill, top: 30, bottom: last ? 110 : 30, borders: last ? undefined : { top: NONE, left: NONE, right: NONE, bottom: NONE } }
        if (first && last) return wide(p(he(line.text)), { ...box, top: 110 })
        return [
          ...(first ? [wide(p(he(NOTES, { bold: true, color: accent }), { keepNext: true }), { ...box, top: 110 })] : []),
          wide(p(he(`•  ${line.text}`), { indent: { start: 240, hanging: 240 } }), box),
        ]
      }
      const total = lineTotal(line)
      const num = (text, bold = false) => p(text ? [en(text, { bold })] : [], { alignment: AlignmentType.END })
      return new TableRow({
        cantSplit: true,
        children: [
          cell([p(he(line.text))], W[0]),
          cell([p(line.qty === null ? [] : [en(formatNumber(line.qty, 3))], { alignment: AlignmentType.CENTER })], W[1]),
          cell([num(line.price === null ? '' : formatMoney(line.price))], W[2]),
          cell([num(total === null ? '' : formatMoney(total), true)], W[3]),
          ...(withVat
            ? [cell([num(total === null ? '' : formatMoney(lineVat(line, data.vatRate)))], W[4]), cell([num(total === null ? '' : formatMoney(lineWithVat(line, data.vatRate)), true)], W[5])]
            : []),
        ],
      })
    })

  // Sums, at the left edge of the page under the totals column
  const totals = computeTotals(data)
  const S = [3000, 1900]
  const plain = { top: NONE, left: NONE, right: NONE, bottom: NONE }
  const sumRow = (label, amount, final = false) =>
    new TableRow({
      cantSplit: true,
      children: [
        cell([p(label, { keepNext: !final })], S[0], { borders: plain, fill: final ? primary : undefined }),
        cell([p([en(formatMoney(amount), final ? { bold: true, size: 25, color: 'FFFFFF' } : {})], { alignment: AlignmentType.END })], S[1], {
          borders: plain,
          fill: final ? primary : undefined,
        }),
      ],
    })
  const sums = table(
    S,
    [
      ...(data.vatMode === 'add' ? [sumRow(he('סה"כ לפני מע"מ'), totals.subtotal), sumRow([...he('מע"מ '), en(`${formatNumber(data.vatRate)}%`)], totals.vat)] : []),
      sumRow(he(finalLabel(data.vatMode), { bold: true, size: 23, color: 'FFFFFF' }), totals.total, true),
    ],
    { alignment: AlignmentType.END },
  )

  const section = (title, value, o = {}) => (value.trim() ? [p(he(title, { bold: true, color: o.color ?? primary }), { spacing: { before: 300, after: o.shading ? 0 : 40 }, keepNext: true, shading: o.shading }), p(he(value.trim()), { shading: o.shading })] : [])

  const half = Math.floor((CONTENT - 900) / 2)
  const signLine = { top: { style: BorderStyle.SINGLE, size: 6, color: '1D2330' }, left: NONE, right: NONE, bottom: NONE }
  const signs = data.showSignature
    ? [
        p([], { spacing: { before: 300 } }),
        table(
          [half, 900, half],
          [
            new TableRow({
              cantSplit: true,
              height: { value: 1100, rule: 'atLeast' },
              children: [
                cell([p([...(await picture(images.signature, 110, 64)), ...(await picture(images.stamp, 110, 64))], { keepNext: true })], half, { borders: plain, align: VerticalAlign.BOTTOM }),
                cell([p([])], 900, { borders: plain }),
                cell([p([])], half, { borders: plain }),
              ],
            }),
            new TableRow({
              cantSplit: true,
              children: [
                cell([p(he(b.businessName, { size: 18, color: soft }))], half, { borders: signLine }),
                cell([p([])], 900, { borders: plain }),
                cell([p(he('חתימת הלקוח ותאריך', { size: 18, color: soft }))], half, { borders: signLine }),
              ],
            }),
          ],
        ),
      ]
    : []

  const font = FONTS[b.font].word
  const doc = new Document({
    title: `${data.title} ${ref}`.trim(),
    creator: b.businessName,
    styles: {
      default: {
        document: {
          run: {
            font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
            size: 21,
            sizeComplexScript: 21,
            color: '1D2330',
            language: { value: 'en-US', bidirectional: 'he-IL' },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: PAGE,
            margin: { top: data.internal ? 900 : 2500, bottom: 1100, left: SIDE, right: SIDE, header: 500, footer: 450 },
          },
        },
        headers: data.internal ? undefined : { default: new Header({ children: [letterhead, p([])] }) },
        footers: {
          default: new Footer({
            children: [
              p(
                [
                  ...he(`${data.internal ? '' : `${footerText(b)}   |   `}עמוד `, { size: 16, color: soft }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, sizeComplexScript: 16, color: soft }),
                  ...he(' מתוך ', { size: 16, color: soft }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, sizeComplexScript: 16, color: soft }),
                ],
                { border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'DFE3EA', space: 6 } } },
              ),
            ],
          }),
        },
        children: [
          p(he(data.title, { bold: true, size: 36, color: primary }), { heading: HeadingLevel.HEADING_1, spacing: { after: 60 } }),
          p(
            [
              ...(ref ? [...(isNumbered(ref) ? he('מספר ', { color: soft }) : []), ...(isHebrew(ref) ? he(ref, { bold: true }) : [en(ref, { bold: true })]), ...he('     ', {})] : []),
              ...he('תאריך ', { color: soft }),
              en(formatDate(data.date), { bold: true }),
            ],
            { spacing: { after: 200 } },
          ),
          ...field('לכבוד', data.clientName),
          ...field('טלפון', data.clientPhone, true),
          ...field('כתובת הפרויקט', data.projectAddress),
          ...field('הנדון', data.subject),
          p([], { spacing: { after: 100 } }),
          table(W, [
            new TableRow({
              tableHeader: true,
              cantSplit: true,
              children: [
                head('תיאור העבודה', W[0], AlignmentType.START),
                head('כמות', W[1], AlignmentType.CENTER),
                head('מחיר ליחידה', W[2], AlignmentType.END),
                head(withVat ? 'לפני מע"מ' : 'סה"כ', W[3], AlignmentType.END),
                ...(withVat ? [head('מע"מ ', W[4], AlignmentType.END, [en(`${formatNumber(data.vatRate)}%`, { bold: true, size: 18, color: 'FFFFFF' })]), head('כולל מע"מ', W[5], AlignmentType.END)] : []),
              ],
            }),
            ...rows,
          ]),
          p([], { spacing: { after: 100 } }),
          sums,
          ...section(NOTES, data.notes, { color: accent, shading: { type: ShadingType.CLEAR, color: 'auto', fill: noteFill } }),
          ...section('תנאי תשלום', data.paymentTerms),
          ...signs,
        ],
      },
    ],
  })
  return Packer.toBlob(doc)
}
