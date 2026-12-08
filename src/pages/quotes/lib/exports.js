import { fileName } from './documentHtml.js'
import { docRef, DOC_TYPES } from './model.js'

/* The two files a document turns into. The libraries that make them load only when a file is asked for.
   `doc` has type, number, data and branding; `assets` gives the addresses of its pictures. */
const nameOf = (doc, ext) => fileName(DOC_TYPES[doc.type].label, docRef(doc.number, doc.data), doc.data.internal ? 'פנימי' : doc.data.clientName, ext)

export async function pdfFile(doc, assets) {
  const { renderPdf } = await import('./pdf.js')
  return new File([await renderPdf({ number: doc.number, data: doc.data, branding: doc.branding, assets })], nameOf(doc, 'pdf'), { type: 'application/pdf' })
}

export async function wordFile(doc, assets) {
  const { renderWord } = await import('./word.js')
  const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  return new File([await renderWord({ number: doc.number, data: doc.data, branding: doc.branding, assets })], nameOf(doc, 'docx'), { type })
}
