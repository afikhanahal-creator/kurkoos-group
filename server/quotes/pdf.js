// A real A4 PDF of a document: selectable text, embedded fonts, the letterhead and page numbers on every page.
// Ported from HYW Smart Quote (src/server/pdf.ts). The page is laid out by the same template as the screen
// (src/pages/quotes/lib/document-html.js), so what is seen is what gets sent.
//
// Chromium: on Vercel, the slim package (@sparticuz/chromium-min) downloads its browser pack once per cold start into /tmp,
// so the site's function stays small (CLAUDE.md, deploy size). QUOTES_CHROMIUM_PACK can point to another copy of the pack.
// Elsewhere CHROME_PATH, or an installed Chrome / Edge / Chromium, is used.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { FONTS } from '../../src/pages/quotes/lib/model.js'
import { bodyHtml, documentCss, footerText, letterheadHtml } from '../../src/pages/quotes/lib/document-html.js'

const PACK = () => process.env.QUOTES_CHROMIUM_PACK || 'https://github.com/Sparticuz/chromium/releases/download/v158.0.1/chromium-v158.0.1-pack.x64.tar'

const BROWSERS = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
]

async function launch() {
  const { launch } = await import('puppeteer-core')
  const local = BROWSERS.find((p) => p && existsSync(p))
  if (local && !process.env.VERCEL) return launch({ executablePath: local, headless: true })
  const chromium = (await import('@sparticuz/chromium-min')).default
  return launch({ executablePath: await chromium.executablePath(PACK()), args: chromium.args, headless: 'shell' })
}

const store = globalThis
async function browser() {
  const existing = await store.__quotesBrowser?.catch(() => undefined)
  if (existing?.connected) return existing
  store.__quotesBrowser = launch()
  return store.__quotesBrowser
}

const HEBREW = 'U+0307-0308,U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F'
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212,U+2215'
const fontCache = new Map()

/** The font files are in public/quotes/fonts (vercel.json includes them in the function); the site serves them too. */
async function fontFile(name, origin) {
  try {
    return await readFile(path.join(process.cwd(), 'public', 'quotes', 'fonts', name))
  } catch {
    const r = await fetch(`${origin}/quotes/fonts/${name}`)
    if (!r.ok) throw new Error(`font ${name}: ${r.status}`)
    return Buffer.from(await r.arrayBuffer())
  }
}

function fontCss(key, origin) {
  let css = fontCache.get(key)
  if (!css) {
    css = (async () => {
      const { family, file } = FONTS[key]
      const faces = await Promise.all(['hebrew', 'latin'].flatMap((subset) => [400, 600, 700].map(async (weight) => {
        const data = await fontFile(`${file}-${subset}-${weight}-normal.woff2`, origin)
        return `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff2;base64,${data.toString('base64')}) format("woff2");unicode-range:${subset === 'hebrew' ? HEBREW : LATIN}}`
      })))
      return faces.join('\n')
    })()
    css.catch(() => fontCache.delete(key))
    fontCache.set(key, css)
  }
  return css
}

/** view: { number, data, branding, assets } with the pictures as data: URLs. */
export async function renderPdf(view, origin) {
  const fonts = await fontCss(view.branding.font, origin)
  const css = documentCss(view.branding)
  const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const context = await (await browser()).createBrowserContext()
  try {
    const page = await context.newPage()
    await page.setJavaScriptEnabled(false)
    await page.setRequestInterception(true)
    // nothing is fetched from anywhere: fonts and pictures are already inside the page
    page.on('request', (r) => void (r.url().startsWith('data:') || r.url() === 'about:blank' ? r.continue() : r.abort()))
    await page.setContent(
      `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>${escape(view.data.title)} ${view.number ?? ''}</title>
       <style>${fonts}${css} html,body{margin:0;padding:0}</style></head><body><div class="sheet">${bodyHtml(view)}</div></body></html>`,
      { waitUntil: 'load' },
    )
    const frame = 'width:100%;padding:0 14mm;box-sizing:border-box;margin:0;'
    return await page.pdf({
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      margin: { top: '46mm', bottom: '20mm', left: '14mm', right: '14mm' },
      headerTemplate: `<style>${fonts}${css} #header{padding:0!important}</style><div style="${frame}padding-top:9mm">${letterheadHtml(view)}</div>`,
      footerTemplate: `<style>${fonts}${css} #footer{padding:0!important}</style><div style="${frame}padding-bottom:8mm"><div class="pagefoot"><span>${escape(footerText(view.branding))}</span><span>עמוד <span class="pageNumber"></span> מתוך <span class="totalPages"></span></span></div></div>`,
    })
  } finally {
    await context.close().catch(() => {})
  }
}
