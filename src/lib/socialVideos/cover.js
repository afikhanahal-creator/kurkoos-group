/* הורדת הקאבר כ-JPG, הפורמט שכל הרשתות מקבלות. */
import { coverFiles, coverName } from './core.js'

async function toJpg(url) {
  const r = await fetch(url)
  // קובץ שלא קיים מחזיר את עמוד האתר עם 200, ולכן בודקים שזו באמת תמונה
  if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) throw new Error(url)
  const pic = await createImageBitmap(await r.blob())
  const c = Object.assign(document.createElement('canvas'), { width: pic.width, height: pic.height })
  c.getContext('2d').drawImage(pic, 0, 0)
  const jpg = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.94))
  if (!jpg) throw new Error(url)
  return jpg
}

export async function downloadCover({ cover, title }) {
  let jpg = null
  for (const url of coverFiles(cover)) { jpg = await toJpg(url).catch(() => null); if (jpg) break }
  if (!jpg) throw new Error('הקאבר לא ירד. בודקים את החיבור לאינטרנט ומנסים שוב')
  const file = new File([jpg], coverName(title), { type: 'image/jpeg' })
  // באייפון הורדה רגילה נשמרת ב"קבצים". חלון השיתוף נותן "שמירת תמונה" לגלריה, ומשם בוחרים קאבר ברשתות
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return } catch (e) { if (e.name === 'AbortError') return }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
