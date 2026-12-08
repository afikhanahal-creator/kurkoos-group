import { api } from './client.js'
import { fileUrl } from './files.js'
import { BUILTIN_LOGO, todayIso } from './model.js'

const TABLES = ['settings', 'counters', 'documents', 'versions', 'scans', 'pages']
const base64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(new Error('הגיבוי לא הושלם. אפשר לנסות שוב.'))
  reader.readAsDataURL(blob)
})

/** One JSON file with every document, version and scan, and the pictures they use. All or nothing. */
export async function backupFile() {
  const tables = {}
  for (const table of TABLES) {
    tables[table] = []
    for (let from = 0; from !== null; ) {
      const part = await api(`/backup?table=${table}&from=${from}`)
      tables[table].push(...part.rows)
      from = part.next
    }
  }
  const brands = [...tables.settings.map((s) => s.settings.branding), ...tables.documents.map((d) => d.branding), ...tables.versions.map((v) => v.branding)]
  const ids = new Set([...brands.flatMap((b) => [b.logoId, b.signatureId, b.stampId]), ...tables.pages.flatMap((p) => [p.original_id, p.enhanced_id])])
  ids.delete(null)
  ids.delete(BUILTIN_LOGO)
  // written in parts, so a large archive does not have to exist twice in memory
  const parts = [`{"format":"kurkoos-quotes","version":1,"createdAt":"${new Date().toISOString()}","tables":${JSON.stringify(tables)},"files":{`]
  let first = true
  for (const id of ids) {
    parts.push(`${first ? '' : ','}"${id}":"${await base64(await (await fetch(await fileUrl(id))).blob())}"`)
    first = false
  }
  parts.push('}}')
  return new File(parts, `גיבוי הצעות מחיר ${todayIso()}.json`, { type: 'application/json' })
}
