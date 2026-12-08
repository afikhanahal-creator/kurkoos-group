// Reading a photographed handwritten page. Ported from HYW Smart Quote (src/server/ocr.ts), with plain fetch calls
// (the site has no SDKs on the server).
//
// Each page is read twice, independently: by Claude and by Gemini when both keys are set, or twice by the one that is.
// One reading runs per request, so each fits in the site function's 60 seconds; the screen sends the two side by side.
// Keys: ANTHROPIC_API_KEY, GEMINI_API_KEY (or GOOGLE_AI_KEY). Optional models: QUOTES_CLAUDE_MODEL, QUOTES_GEMINI_MODEL.
import { z } from 'zod'
import { pageReadingSchema, READING_PROMPT } from '../../src/pages/quotes/lib/reading.js'
import { ApiError } from './http.js'

const CLAUDE_MODEL = () => process.env.QUOTES_CLAUDE_MODEL || 'claude-sonnet-5-5'
const CLAUDE_EFFORT = () => process.env.QUOTES_CLAUDE_EFFORT || 'medium'
const GEMINI_MODEL = () => process.env.QUOTES_GEMINI_MODEL || 'gemini-3.8-flash'
const geminiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_KEY || ''
const TIMEOUT_MS = 54_000

const schema = (() => {
  const s = z.toJSONSchema(pageReadingSchema)
  delete s.$schema
  return s
})()

class EngineError extends Error {
  constructor(engine, status, message) {
    super(`${engine} ${status}: ${message}`)
    this.status = status
  }
}

const claude = {
  name: 'Claude',
  async read(images) {
    const r = await fetch(`${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`, {
      method: 'POST',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01',
        // if a safety filter declines by mistake, the API retries on a fallback model in the same call
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL(),
        max_tokens: 16000,
        fallbacks: 'default',
        output_config: { effort: CLAUDE_EFFORT(), format: { type: 'json_schema', schema } },
        messages: [{
          role: 'user',
          content: [
            ...images.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: data.toString('base64') } })),
            { type: 'text', text: READING_PROMPT },
          ],
        }],
      }),
    })
    const d = await r.json().catch(() => null)
    if (!r.ok) throw new EngineError('Claude', r.status, d?.error?.message || '')
    if (d.stop_reason !== 'end_turn') throw new EngineError('Claude', 0, `stopped early: ${d.stop_reason}`)
    const text = (d.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
    return pageReadingSchema.parse(JSON.parse(text))
  },
}

const gemini = {
  name: 'Gemini',
  async read(images) {
    const base = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com'
    const r = await fetch(`${base}/v1beta/models/${GEMINI_MODEL()}:generateContent`, {
      method: 'POST',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey() },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [...images.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data: data.toString('base64') } })), { text: READING_PROMPT }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
      }),
    })
    const d = await r.json().catch(() => null)
    if (!r.ok) throw new EngineError('Gemini', r.status, d?.error?.message || '')
    const text = (d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('')
    return pageReadingSchema.parse(JSON.parse(text))
  },
}

function configured() {
  const engines = []
  if (process.env.ANTHROPIC_API_KEY) engines.push(claude)
  if (geminiKey()) engines.push(gemini)
  return engines
}

export const ocrAvailable = () => configured().length > 0

/** The engine for a reading slot: two different engines when both are set, otherwise the same one twice. */
export function engineFor(slot) {
  const engines = configured()
  if (!engines.length) throw new ApiError(503, 'זיהוי כתב היד עדיין לא הופעל: חסר מפתח API בשרת.')
  return engines[slot % engines.length]
}

export async function readWith(engine, images) {
  try {
    return await engine.read(images)
  } catch (error) {
    console.error(`[quotes] ${engine.name} failed to read a page:`, error.message)
    if (error.name === 'TimeoutError') throw new ApiError(504, `${engine.name} לא סיים לקרוא את העמוד בזמן.`)
    if (error.status === 401 || error.status === 403) throw new ApiError(502, 'מפתח ה-API של שירות הזיהוי לא התקבל. צריך לבדוק אותו בהגדרות השרת.')
    if (error.status === 429 || error.status === 529) throw new ApiError(503, 'שירות הזיהוי עמוס או שנגמרה המכסה. אפשר לנסות שוב בעוד כמה דקות.')
    throw new ApiError(502, 'שירות הזיהוי לא הצליח לקרוא את העמוד. אפשר לנסות שוב או להקליד ידנית.')
  }
}
