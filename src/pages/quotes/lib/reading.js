import { similarity } from './similarity.js'

/** What one reading reports for one photographed page. Values are what is WRITTEN, never what "should" be there. */
const object = (properties, description) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties, ...(description ? { description } : {}) })
const confidence = { type: 'string', enum: ['high', 'medium', 'low'] }
const textField = (description) => object({ value: { type: ['string', 'null'] }, confidence }, description)
const numberField = (description) => object({ value: { type: ['number', 'null'] }, confidence }, description)

export const PAGE_READING_SCHEMA = object({
  client_name: textField('The name written after לכבוד'),
  date: object({ iso: { type: ['string', 'null'], description: 'The handwritten date as YYYY-MM-DD. Israeli order: day/month/year.' }, confidence }),
  subject: textField('The text written after הנדון'),
  rows: {
    type: 'array',
    description: 'Everything written in the body of the page, top to bottom',
    items: object({
      kind: { type: 'string', enum: ['item', 'heading', 'note'] },
      text: { type: 'string' },
      text_confidence: confidence,
      quantity: numberField(),
      unit_price: numberField(),
      written_total: numberField(),
      position: { type: 'number', description: 'The y coordinate of the row on image 1, which is exactly 1000 pixels high: the middle of its first written line, from 0 (top edge) to 1000 (bottom edge)' },
    }),
  },
  page_total: numberField('The sum written for this page alone, often circled or boxed'),
  document_total: numberField('The grand total of all pages, only if it is written on this page'),
  page_sums: {
    type: 'array',
    description: 'The list that adds up the pages, if it is written on this page (for example: דף 1 19650). Empty when there is none.',
    items: object({ page: { type: 'integer' }, value: { type: ['number', 'null'] } }),
  },
  total_is_before_vat: { type: 'boolean', description: 'True only if the page itself says the total is before VAT (לפני מע"מ)' },
})

export const READING_PROMPT = `You are transcribing one page of a handwritten Hebrew price quote by an Israeli electrician. The result becomes a quote sent to a customer, so one wrong digit can cost thousands of shekels. A person checks your transcription against the photo. They need to know exactly what is written and where you are unsure.

Images: image 1 is the whole page, small. Use it for the layout and for the position of each row. The other images are enlarged strips of the same page from top to bottom, overlapping slightly. Read the text and the numbers from them; do not report a row twice because it appears in two strips.

Report what is written, not what makes sense:
- Read each number from its ink. Do not calculate a number, and do not change one so that the arithmetic works. If quantity x price does not equal the written total, report all three as written.
- If a number is missing, use null with high confidence. If it is there but you cannot read it, use null with low confidence.
- Confidence is about the ink: "high" only if you would bet money on every character; "medium" if another reading is possible; "low" if you are guessing.

Layout of these pages:
- The printed letterhead (business name, phone, e-mail, logo) and a page number in the corner are not rows.
- Work rows usually read right to left as: description, quantity, x, unit price, =, total. A row may run over two or three lines; join them into one row, including words squeezed above the line.
- A row may have only "price = total" with no quantity. Then quantity is null and unit_price is the price.
- Specifications such as 3x25A, 3x1.5, 63A, "3 פזות" or "10 שקעים" belong to the description. They are not the quantity.
- Zeros are the most common mistake. At the end of a number two or three zeros are often joined into one wavy stroke, and the last zero may stay open, so it looks like "n", "ח", "ר" or "כ". Every bump is a zero: 65 followed by a double bump is 6500, not 650. Count the bumps in the strip, and compare with how the same writer wrote other round numbers on this page. If the count is not certain, the confidence is "medium".
- A price is usually written twice in a row, once before the "=" and once after it. Read each one separately.
- A 3 may look like ד or ב, a 4 like ץ, a 1 like a short line.
- Wire sizes inside a description (חוטים 1.5, חוטים 2.5, 3x1.5) are easy to misread and matter as much as a price. In small writing "1,5" is a slanted 1, a comma and a 5 whose top stroke floats apart from it, and the pieces together can look like "2.5". A real 2 has a round top and a flat base, as in the quantities and prices of this page: compare with them before you write 2.5. Both sizes exist, so the ink decides. If it does not, write the more likely one with "low" confidence.
- Short underlined words in the right margin (for example גג, קומה א, קרקע, מרתף, כללי) are headings of the rows beside and below them. Report each as a "heading" row just before its first item.
- Text that explains terms or counting rules without a price is a "note" row. Keep its wording and keep each separate statement as its own row.
- Lines that only add up pages (סיכום, דף 1, דף 2) are not rows. Put each of them in page_sums, and the grand total in document_total. page_total is only the sum of this page's own rows, never the grand total.
- Each heading is written on this page. Do not guess a floor name from the kind of work; if the word in the margin is unclear, give your best reading with "low" confidence.
- The words beside the grand total (סה"כ לפני מע"מ, סה"כ) are its label, not a row and not a note.
- A number can open a row: "410 נקודות כללי - 200 לפי סטנדרט = 210 נקודות". Digits at the start of a row may look like letters (410 like סה"כ or סוף).
- Skip crossed-out text.

Letters: this is cursive Hebrew, sometimes by someone whose first language is not Hebrew. ר can look like כ or פ, ד like צ or 3, ג like E, and a final letter may be missing. Read the whole word and the whole row before you decide: the row must describe real electrical work. Do not output a string of letters that is not a word when a real word fits the ink. The opposite mistake is worse: do not replace a word you cannot read with another one that only suits the subject. Every word you write must match the ink in its length, its tall letters (ל) and its letters that go below the line (ק ן ף ץ). When none does, write the closest one with "low" confidence.

Transcribe the Hebrew as written, in normal spelling. Typical vocabulary: הזנה, מפסק פוקט, משאבת חום, חימום רצפה, קו פיקוד, הכנה, מערכת סולארית, צינור, קוברה, שקע נפרד, יחידת מיזוג, חוטים, נקודה, טרמוסטט, צינור לחיישן ברצפה, חימום מים גז, מרכזיית חימום רצפה, רכב, שלוש פזות, ארון תקשורת, לוח ראשי, לוחות חשמל, חיבור, בקרים, השחלת קווי תאורה, תריסים, ספוטים, תקרה מונמכת, גבס, הגדלת חיבור, הגדלת לוחות, חשמל חכם, מפסקים מקומיים, הפרש צנרת וחוטים, העברת צנרת, חציבה ברצפה, ריכוז תקשורת, מדרגות, מטבח, מטבח נוסף, מחמם מים, הפרש נקודות, חצי נקודה, נקודות משורשרות, שקע צמוד, קופסה, ספירה תיערך, תוספות מעל סטנדרט. Use it to resolve unclear letters, but mark the text "medium" or "low" when you relied on it.`

/* ---------- what people corrected ----------
   The text of a document's row against what was read for it. Only descriptions of work: no names, no prices. */
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 160)

/** docs: [{ scan_id, lines }], newest first. pages: [{ scan_id, rows }], as they were read. */
export function learnFrom(docs, pages) {
  const read = new Map(pages.flatMap((p) => (p.rows ?? []).map((r) => [`${p.scan_id}/${r.id}`, clean(r.text)])))
  const corrections = new Map()
  const phrases = new Set()
  for (const doc of docs) {
    for (const line of doc.lines ?? []) {
      const was = read.get(`${doc.scan_id}/${line.id}`)
      const now = clean(line.text)
      if (line.kind !== 'item' || !was || !now) continue
      phrases.add(now)
      // a row that was written anew says nothing about the handwriting
      if (was !== now && similarity(was, now) >= 0.5 && !corrections.has(was)) corrections.set(was, now)
    }
  }
  return { corrections: [...corrections].slice(0, 25), phrases: [...phrases].slice(0, 40) }
}

/** Added to the prompt of the first reading and of the third look. The second reading works without it, so that what was
 *  written on an earlier page cannot win over the ink of this one without anyone noticing. */
export function learnedPrompt({ corrections, phrases }) {
  if (!phrases.length) return ''
  return `

Earlier pages, for reference only. They were checked by a person, and are probably by the same writer. They show which words this writer uses and which mistakes were made when reading them. This page is another job: a row here may say something else, so copy nothing from them that the ink does not show.
${corrections.length ? `Read wrongly, then corrected by the person:
${corrections.map(([was, now]) => `${JSON.stringify(was)} was really ${JSON.stringify(now)}`).join('\n')}
` : ''}Descriptions on earlier pages:
${phrases.map((p) => JSON.stringify(p)).join('\n')}`
}

/* ---------- the third look ----------
   After two readings, the same page is looked at again row by row. The numbers of the first two are not shown to it,
   so it cannot simply agree; numbers come back as the characters on the paper, which makes it count every zero. */
const ink = (description) => ({ type: ['string', 'null'], description })
const inkNumbers = {
  quantity: ink('The digits of the quantity, or null if none is written. "?" if unreadable.'),
  unit_price: ink('The digits of the price before the "=", every zero included, or null if none is written. "?" if unreadable.'),
  written_total: ink('The digits after the "=", every zero included, or null if none is written. "?" if unreadable.'),
}

export const CHECK_SCHEMA = object({
  rows: {
    type: 'array',
    description: 'One entry for every row of the list, in the same order',
    items: object({
      row: { type: 'integer', description: 'The number of the row in the list' },
      found: { type: 'boolean', description: 'False if the page has no such row, or if it is part of another row in the list' },
      text: { type: 'string', description: 'The description as you read it on the page' },
      ...inkNumbers,
    }),
  },
  missing: {
    type: 'array',
    description: 'Rows with a price that are on the page and not in the list. Usually empty.',
    items: object({ after_row: { type: 'integer', description: 'The number of the row above it, 0 if it is the first' }, text: { type: 'string' }, ...inkNumbers }),
  },
  page_total: ink('The digits of the sum written for this page alone, or null'),
})

/** rows: [[description, another reading of it or null], ...] */
export const checkPrompt = (rows, learned = '') => `${READING_PROMPT}${learned}

This is a second look at a page that was already transcribed. Below is the list of its rows, so you can find each one. The descriptions may contain mistakes, and where two readings differed both are given. Go to each row on the enlarged strips and read it again from the ink: the description, and each number digit by digit, counting every zero. Answer in the format of the second look: numbers as strings of digits, without commas.

Rows:
${rows.map(([text, other], i) => `${i + 1}. ${JSON.stringify(text)}${other ? ` or ${JSON.stringify(other)}` : ''}`).join('\n')}`