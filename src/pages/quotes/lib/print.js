import { FONTS } from './model.js'
import { bodyHtml, documentCss, footerText, letterheadHtml } from './document-html.js'

/**
 * The browser's own print dialog, from the same template as the screen and the server's PDF. A fallback for when the
 * server's PDF cannot be made (the person picks "Save as PDF" there). The letterhead is in a table header, so it repeats
 * on every printed page.
 */
export async function printDocument(view, title) {
  const { family, file } = FONTS[view.branding.font]
  const faces = ['hebrew', 'latin']
    .flatMap((subset) =>
      [400, 600, 700].map(
        (w) =>
          `@font-face{font-family:"${family}";font-weight:${w};src:url("/quotes/fonts/${file}-${subset}-${w}-normal.woff2") format("woff2");unicode-range:${subset === 'hebrew' ? 'U+0590-05FF,U+200C-2010,U+20AA,U+FB1D-FB4F' : 'U+0000-00FF,U+2011-206F,U+20AC,U+2122'}}`,
      ),
    )
    .join('\n')
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none'
  document.body.append(frame)
  const doc = frame.contentDocument
  doc.open()
  doc.write(`<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title>
    <style>${faces}${documentCss(view.branding)}
      @page { size: A4; margin: 10mm 14mm 14mm; }
      html, body { margin: 0; }
      table.print { width: 100%; border-collapse: collapse; }
      table.print > thead > tr > td { padding-bottom: 6mm; }
      table.print > tfoot > tr > td { padding-top: 6mm; }
    </style></head><body>
    <table class="print"><thead><tr><td>${letterheadHtml(view)}</td></tr></thead>
    <tfoot><tr><td><div class="pagefoot"><span>${esc(footerText(view.branding))}</span></div></td></tr></tfoot>
    <tbody><tr><td><div class="sheet">${bodyHtml(view)}</div></td></tr></tbody></table></body></html>`)
  doc.close()
  await doc.fonts?.ready
  await Promise.all([...doc.images].map((img) => (img.complete ? null : new Promise((r) => (img.onload = img.onerror = r)))))
  frame.contentWindow.focus()
  frame.contentWindow.print()
  setTimeout(() => frame.remove(), 60_000)
}
