// One way to save a file, for the whole content engine and the website admin.
// Why: a phone browser may silently drop a download that a script starts a few seconds after the tap, or from inside a frame,
// and a link with "download" to another site (Cloudinary, Supabase) opens the file and does not save it. Every screen then
// said "downloaded" with nothing on the device. So:
//   phone or tablet: the finished file waits in a small window, and a fresh tap saves or shares it.
//   computer: a normal download, from a link that is in the page, and the address stays alive for a minute.
// kcSave(blob, name) → 'sheet' (waits for a tap) or 'download'. Links with "download" anywhere pass here by themselves.
;(() => {
  if (window.kcSave) return
  const UA = navigator.userAgent
  const IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const PHONE = IOS || /Android/.test(UA)
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'application/zip': 'zip', 'application/pdf': 'pdf', 'text/csv': 'csv', 'application/json': 'json' }
  const clean = (n, type) => {
    let s = String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'kurkoos'
    const e = EXT[String(type).split(';')[0]]
    if (e && !/\.[a-z0-9]{2,5}$/i.test(s)) s += '.' + e
    return s
  }
  // the outermost page of ours: a frame may close, and may not be allowed to share
  const host = () => { let w = window; try { while (w.parent !== w && w.parent.location.origin === location.origin && w.parent.kcSave) w = w.parent } catch (e) { /* not ours */ } return w }

  const nativeClick = HTMLAnchorElement.prototype.click, nativeRevoke = URL.revokeObjectURL.bind(URL)
  const through = new WeakSet(), alive = new Map() // links that go straight to the browser; addresses still being read → was it asked to let go?
  const hold = (u) => { if (alive.has(u)) return; alive.set(u, false); setTimeout(() => { const gone = alive.get(u); alive.delete(u); if (gone) nativeRevoke(u) }, 60000) }
  const drop = (u) => { if (alive.has(u)) alive.set(u, true); else nativeRevoke(u) }
  URL.revokeObjectURL = drop
  function native(a) {
    const out = !a.isConnected
    if (/^blob:/.test(a.href)) hold(a.href)
    if (out) { a.style.display = 'none'; document.body.append(a) }
    through.add(a); try { nativeClick.call(a) } finally { through.delete(a); if (out) setTimeout(() => a.remove(), 1000) }
  }

  // ---------- the window on a phone
  let box = null, files = []
  const h = (s) => String(s).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
  const size = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB'
  const CSS = `#kcsf{position:fixed;inset:auto 0 0;margin:0 auto;width:100%;max-width:520px;max-height:92dvh;box-sizing:border-box;border:0;border-radius:20px 20px 0 0;padding:18px 18px calc(18px + env(safe-area-inset-bottom));background:#fff;color:#07293a;direction:rtl;text-align:right;font-family:inherit;font-size:16px;line-height:1.45;overflow:auto}
#kcsf::backdrop{background:rgba(4,18,26,.62)}#kcsf h2{margin:0 0 10px;font-size:21px;line-height:1.25;color:inherit}#kcsf p{margin:10px 0 0;font-size:15px;color:#3d5561}
#kcsf img,#kcsf video{display:block;max-width:100%;max-height:42dvh;margin:0 auto;border-radius:12px;-webkit-touch-callout:default;-webkit-user-select:auto;user-select:auto;pointer-events:auto}
#kcsf ul{margin:8px 0 0;padding:0;list-style:none;font-size:14px;color:#3d5561}#kcsf li{overflow-wrap:anywhere}
#kcsf .a{display:grid;gap:8px;margin-top:14px}#kcsf button,#kcsf a{box-sizing:border-box;display:flex;align-items:center;justify-content:center;min-height:50px;width:100%;padding:0 16px;border:1px solid #c5d3da;border-radius:12px;background:#fff;color:#07293a;font-family:inherit;font-size:17px!important;font-weight:700!important;line-height:1.2;text-decoration:none;cursor:pointer}
#kcsf .p{background:#07293a;border-color:#07293a;color:#fff}#kcsf :focus-visible{outline:3px solid #4a90b0;outline-offset:2px}`
  function sheet() {
    if (!box) {
      box = document.createElement('dialog'); box.id = 'kcsf'; box.setAttribute('aria-labelledby', 'kcsf-t'); document.body.append(box)
      box.addEventListener('close', () => { files.forEach((f) => { hold(f.url); drop(f.url) }); files = []; box.remove(); box = null })
      box.addEventListener('click', (e) => { if (e.target === box) box.close() })
    }
    const one = files.length === 1 ? files[0] : null, t = one ? one.file.type : '', pic = /^image\//.test(t), vid = /^video\//.test(t)
    let can = false; try { can = !!navigator.canShare && navigator.canShare({ files: files.map((f) => f.file) }) } catch (e) { /* no sharing here */ }
    const share = can ? `<button type="button" class="${IOS ? 'p' : ''}" data-s>${IOS ? (pic || vid ? 'שמירה לתמונות או שיתוף' : 'שמירה או שיתוף') : 'שיתוף'}</button>` : ''
    const down = files.map((f) => `<a href="${f.url}" download="${h(f.file.name)}" class="${IOS && can ? '' : 'p'}">${one ? (IOS ? 'הורדה לקבצים' : 'הורדה למכשיר') : 'הורדה: ' + h(f.file.name)}</a>`).join('')
    const hint = IOS ? (can ? (pic || vid ? `בחלון שנפתח בוחרים "${pic ? 'שמירת תמונה' : 'שמירת סרטון'}".` : 'בחלון שנפתח בוחרים "שמירה בקבצים".') : '') + (pic ? ' אפשר גם ללחוץ לחיצה ארוכה על התמונה ולשמור אותה.' : '') : ''
    box.innerHTML = `<style>${CSS}</style><h2 id="kcsf-t">${one ? 'הקובץ מוכן לשמירה' : files.length + ' קבצים מוכנים לשמירה'}</h2>${pic ? `<img src="${one.url}" alt="הקובץ שיישמר">` : vid ? `<video src="${one.url}" controls playsinline></video>` : ''}<ul>${files.map((f) => `<li><bdi>${h(f.file.name)}</bdi> · ${size(f.file.size)}</li>`).join('')}</ul>${hint ? `<p>${hint}</p>` : ''}<div class="a">${IOS ? share + down : down + share}<button type="button" data-x>סגירה</button></div><p role="status"></p>`
    const say = (m) => { const s = box && box.querySelector('[role=status]'); if (s) s.textContent = m }
    box.querySelector('[data-x]').onclick = () => box.close()
    box.querySelectorAll('a').forEach((a) => { a.onclick = (e) => { hold(a.href); e.stopPropagation(); say('ההורדה נשלחה לדפדפן. הקובץ אמור להופיע ב"הורדות".' + (IOS && can ? ' אם הוא לא שם, השתמשו בכפתור השמירה למעלה.' : '')) } })
    const s = box.querySelector('[data-s]')
    if (s) s.onclick = async () => {
      try { await navigator.share({ files: files.map((f) => f.file) }); if (box) box.close() } catch (e) {
        if (e && e.name !== 'AbortError') say('חלון השיתוף לא נפתח. ' + (pic ? 'לחצו לחיצה ארוכה על התמונה ושמרו אותה, או נסו הורדה לקבצים.' : 'נסו את כפתור ההורדה.'))
      }
    }
    if (!box.open) box.showModal()
  }

  window.kcSave = (blob, name) => {
    const w = host(); if (w !== window) return w.kcSave(blob, name)
    if (!blob || !blob.size) throw new Error('הקובץ ריק')
    const n = clean(name, blob.type)
    if (PHONE) { const file = new File([blob], n, { type: blob.type || 'application/octet-stream' }); files.push({ file, url: URL.createObjectURL(file) }); sheet(); return 'sheet' }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = n; native(a); drop(a.href); return 'download'
  }

  // ---------- every link with "download"
  const note = (m) => { try { (window.toast || window.alert)(m) } catch (e) { /* nowhere to say it */ } }
  const elsewhere = (u) => /^https?:/.test(u) && new URL(u).origin !== location.origin
  const needs = (a) => a.hasAttribute('download') && !through.has(a) && !a.closest('#kcsf') && !!a.href && (elsewhere(a.href) || (PHONE && /^(blob|data|https?):/.test(a.href)))
  // the file could not be read here: the two storages we use can send it as an attachment
  const attached = (u, n) => /^https:\/\/res\.cloudinary\.com\/[^/]+\/\w+\/upload\//.test(u) ? u.replace('/upload/', '/upload/fl_attachment/') : /\.supabase\.co\/storage\//.test(u) ? u + (u.includes('?') ? '&' : '?') + 'download=' + encodeURIComponent(n || '') : u
  async function take(u, name) {
    if (/^blob:/.test(u)) hold(u)
    const n = name || decodeURIComponent(u.split(/[?#]/)[0].split('/').pop() || '')
    try {
      const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status)
      window.kcSave(await r.blob(), /^blob:|^data:/.test(u) && !name ? '' : n)
    } catch (e) {
      console.warn('save file', e)
      if (elsewhere(u)) { const w = window.open(attached(u, n), '_blank'); if (w) return }
      note('הקובץ לא ירד. בדקו את החיבור ונסו שוב')
    }
  }
  HTMLAnchorElement.prototype.click = function () {
    if (through.has(this) || !this.hasAttribute('download') || !this.href) return nativeClick.call(this)
    if (needs(this)) { take(this.href, this.download); return undefined } // fetch of a blob: address holds it, even if it is revoked right after
    return native(this)
  }
  addEventListener('click', (e) => {
    const a = e.target && e.target.closest && e.target.closest('a[download]')
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || !needs(a)) return
    e.preventDefault(); take(a.href, a.download)
  }, true)
})()
