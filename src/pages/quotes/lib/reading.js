import { z } from 'zod'

/** What one engine reports for one photographed page. Values are what is WRITTEN, never what "should" be there. */
const confidence = z.enum(['high', 'medium', 'low'])

const textField = z.object({ value: z.string().nullable(), confidence })
const numberField = z.object({ value: z.number().nullable(), confidence })

export const pageReadingSchema = z.object({
  client_name: textField.describe('The name written after לכבוד'),
  date: z.object({
    iso: z.string().nullable().describe('The handwritten date as YYYY-MM-DD. Israeli order: day/month/year.'),
    confidence,
  }),
  subject: textField.describe('The text written after הנדון'),
  rows: z
    .array(
      z.object({
        kind: z.enum(['item', 'heading', 'note']),
        text: z.string(),
        text_confidence: confidence,
        quantity: numberField,
        unit_price: numberField,
        written_total: numberField,
        position: z.number().describe('Vertical centre of the row on image 1, from 0 (top edge) to 1000 (bottom edge)'),
      }),
    )
    .describe('Everything written in the body of the page, top to bottom'),
  page_total: numberField.describe('The sum written for this page alone, often circled or boxed'),
  document_total: numberField.describe('The grand total of all pages, only if it is written on this page'),
  total_is_before_vat: z.boolean().describe('True only if the page itself says the total is before VAT (לפני מע"מ)'),
})

export const READING_PROMPT = `You are transcribing one page of a handwritten Hebrew price quote by an Israeli building contractor (construction, finishing, electrical, plumbing and infrastructure work). The result becomes a quote sent to a customer, so one wrong digit can cost thousands of shekels. A person checks your transcription against the photo. They need to know exactly what is written and where you are unsure.

Images: image 1 is the original photo of the whole page. The other images are enlarged, cleaned strips of the same page from top to bottom, overlapping slightly. Use them to read details; do not report a row twice because it appears in two strips.

Report what is written, not what makes sense:
- Read each number from its ink. Do not calculate a number, and do not change one so that the arithmetic works. If quantity x price does not equal the written total, report all three as written.
- If a number is missing, use null with high confidence. If it is there but you cannot read it, use null with low confidence.
- Confidence is about the ink: "high" only if you would bet money on every character; "medium" if another reading is possible; "low" if you are guessing.

Layout of these pages:
- The printed letterhead (business name, phone, e-mail, logo) and a page number in the corner are not rows.
- Work rows usually read right to left as: description, quantity, x, unit price, =, total. A row may run over two or three lines; join them into one row, including words squeezed above the line.
- A row may have only "price = total" with no quantity. Then quantity is null and unit_price is the price.
- Specifications such as 3x25A, 3x1.5, 63A, "3 פזות" or "10 שקעים" belong to the description. They are not the quantity.
- A trailing "00" is often written as two joined loops that can look like "n" or "ח". Small zeros can look like dots.
- Short underlined words in the right margin (for example גג, קומה א, קרקע, מרתף, כללי) are headings of the rows beside and below them. Report each as a "heading" row just before its first item.
- Text that explains terms or counting rules without a price is a "note" row. Keep its wording and keep each separate statement as its own row.
- Lines that only add up pages (סיכום, דף 1, דף 2) are not rows. Do not include them in rows; the grand total goes in document_total.
- Skip crossed-out text.

Transcribe the Hebrew as written, in normal spelling. Typical vocabulary: יציקה, בטון, ברזל, טפסנות, בלוקים, קיר תומך, חפירה, מילוי, איטום, ביטומן, טיח, שפכטל, צבע, גבס, ריצוף, חיפוי, אריחים, פנלים, אינסטלציה, ביוב, ניקוז, מים חמים, מרזבים, אלומיניום, מעקה, פיתוח, ריצוף חוץ, מ"ר, מ"א, קומפלט, פאושל, הזנה, מפסק פקט, משאבת חום, חימום רצפה, קו פיקוד, הכנה, מערכת סולרית, צינור, קוברה, שקע נפרד, יחידת מיזוג, חוטים 1.5, נקודה, טרמוסטט, מרכזיית חימום רצפה, רכב, שלוש פזות, ארון תקשורת, לוח ראשי, לוחות חשמל, חיבור, בקרים, השחלת קווי תאורה, תריסים, ספוטים, תקרה מונמכת, גבס. Use it to resolve unclear letters, but mark the text "medium" or "low" when you relied on it.`
