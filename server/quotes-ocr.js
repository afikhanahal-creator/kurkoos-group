// Reading one photographed page of a handwritten quote with Claude.
// The key and the way to call the API are the finance system's own (ANTHROPIC_API_KEY, server/finance/http.js).
// A page is read twice, once from cleaned enlargements and once from enlargements of the photo itself, and then looked at
// a third time row by row. The smaller models lost zeros in this handwriting (2026-12-08), so all three use Opus.
import { env } from './finance/env.js'
import { claudePost, claudeText, FALLBACK_BETA } from './finance/http.js'
import { CHECK_SCHEMA, checkPrompt, PAGE_READING_SCHEMA, READING_PROMPT } from '../src/pages/quotes/lib/reading.js'

const MODELS = [process.env.QUOTES_MODEL_A || 'claude-opus-5-5', process.env.QUOTES_MODEL_B || 'claude-opus-5-5']
const LIMIT_MS = 52_000   // the function itself stops at 60 seconds

export const ocrReady = () => !!env.anthropicKey()

/** An error whose message is written for the person using the screen. */
export class ApiError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra }
}

/** images: the whole page at 1000 pixels high, then enlarged strips of it.
 *  learned: what people corrected on earlier pages (learnedPrompt).
 *  quick: less thinking, for a page that did not finish in time on the first try. */
export async function readPage({ images, slot, quick, learned = '' }) {
  const { engine, answer } = await askClaude({ model: MODELS[slot], images, text: READING_PROMPT + learned, schema: PAGE_READING_SCHEMA, quick })
  return { engine, reading: answer }
}

/** The third look at a page. rows: the descriptions found so far, without their numbers. */
export async function checkPage({ images, rows, quick, learned = '' }) {
  return (await askClaude({ model: MODELS[0], images, text: checkPrompt(rows, learned), schema: CHECK_SCHEMA, quick })).answer
}

async function askClaude({ model, images, text, schema, quick }) {
  if (!ocrReady()) throw new ApiError(503, 'זיהוי כתב היד לא הופעל: חסר מפתח Claude בשרת.')
  const signal = AbortSignal.timeout(LIMIT_MS)
  const image = (data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })
  try {
    const r = await claudePost({
      model,
      max_tokens: 16000,
      fallbacks: 'default',
      output_config: { effort: quick ? 'low' : 'medium', format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content: [...images.map(image), { type: 'text', text }] }],
    }, { beta: FALLBACK_BETA, tries: 2, signal })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) {
      console.error('quotes ocr', model, r.status, d?.error?.message)
      if (r.status === 401 || r.status === 403) throw new ApiError(502, 'מפתח Claude לא התקבל. צריך לבדוק אותו בהגדרות השרת.')
      if (r.status === 429 || r.status === 529) throw new ApiError(503, 'שירות הזיהוי עמוס או שנגמרה המכסה. אפשר לנסות שוב בעוד כמה דקות.')
      throw new Error(`claude ${r.status}`)
    }
    if (d.stop_reason !== 'end_turn') throw new Error(`stopped: ${d.stop_reason}`)
    const answer = JSON.parse(claudeText(d))
    if (!Array.isArray(answer.rows)) throw new Error('not a page reading')
    return { engine: d.model || model, answer }
  } catch (e) {
    if (e instanceof ApiError) throw e
    if (signal.aborted) throw new ApiError(504, 'הקריאה לא הסתיימה בזמן.', { timeout: true })
    console.error('quotes ocr', model, e.message)
    throw new ApiError(502, 'שירות הזיהוי לא הצליח לקרוא את העמוד. אפשר לנסות שוב או להקליד ידנית.')
  }
}