// Kurkoos post studio: gallery + layer editor. Runs as a claude.ai artifact and inside the site engine (bridge.js supplies the same db/assets/downloads).
{
const $ = (i) => document.getElementById(i), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const PAL = ['#07293a', '#105572', '#8fb6c8', '#e7eef1', '#f7f8fa', '#a90b0c'], PN = ['כחול לילה', 'טורקיז', 'תכלת', 'בהיר', 'נייר', 'אדום']
const F = [['all', 'הכול'], ['new', 'ממתינים'], ['ok', 'אושרו'], ['fix', 'לתיקון'], ['ed', 'נערכו']], LB = { ok: 'אושר', fix: 'לתיקון' }
const SETS = { new: 'חדשים', base: 'הסדרה המרכזית', org: '36 הראשונים' }, MON = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
let D = [], IMG = {}, S = {}, E = {}, f = 'all', cur = null, db = null, assets = null, dl = null
let sel = null, hist = [], hi = 0, tab = 'design', timer = 0, scale = 1, libOpen = null, dirty = null
const day = (d) => d ? d.split('-').map(Number).reverse().join('.') : 'ללא תאריך'
const post = (id) => { const d = D.find((x) => x.id == id), e = E[id]; return d ? { ...d, ...(e || {}), id: d.id } : e ? { cat: 'עותק', date: '', idea: '', name: '', ...e, id } : null }
const all = () => [...D.map((d) => post(d.id)), ...Object.keys(E).filter((k) => k[0] == 'c').map(post)].sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1)
const stt = (p) => S[p.id]?.status || 'new'
const hit = (p, k) => k == 'all' || (k == 'ed' ? !!E[p.id] : stt(p) == k)
const list = () => { const q = $('q').value.trim(), c = $('cat').value, s = $('set').value, m = $('mon').value; return all().filter((p) => hit(p, f) && (!c || p.cat == c) && (!s || p.set == s) && (!m || (p.date || '').startsWith(m)) && (!q || (p.head + ' ' + p.cap + ' ' + p.cat).includes(q))) }
const art = (p) => `<div class="p" style="background:${esc(p.bg)}">${p.html}</div>`

function draw() {
  const A = all()
  $('nav').innerHTML = F.map(([k, l]) => `<button id="f-${k}" aria-pressed="${f == k}">${l} ${A.filter((p) => hit(p, k)).length}</button>`).join('')
  F.forEach(([k]) => { $('f-' + k).onclick = () => { f = k; draw() } })
  const L = list()
  $('g').innerHTML = L.map((p) => `<button class="c" data-i="${esc(p.id)}"><span class="tw">${art(p)}</span><b>${esc(p.head)}</b><span>${day(p.date)} · ${esc(p.cat)}</span>${LB[stt(p)] ? `<i class="${stt(p)}">${LB[stt(p)]}</i>` : p.chk ? '<i class="fix">לבדוק לפני פרסום</i>' : ''}</button>`).join('') || '<p>אין פוסטים בסינון הזה.</p>'
  $('g').querySelectorAll('.c').forEach((b) => { b.onclick = () => open(b.dataset.i) })
  fitG()
}
const fitG = () => { const t = $('g').querySelector('.c'); if (t) $('g').style.setProperty('--s', t.clientWidth / 1080) }
const roG = new ResizeObserver(fitG); roG.observe($('g'))

// ---------- editor shell
function open(id) {
  if (cur) flush()
  const p = post(id); if (!p) return
  cur = p; sel = null; hist = [{ html: p.html, bg: p.bg }]; hi = 0; libOpen = null
  $('ed').innerHTML = `<div class="top"><button id="x">סגירה</button><button id="pv" aria-label="הפוסט הקודם">הקודם</button><button id="nx" aria-label="הפוסט הבא">הבא</button><button id="un">ביטול פעולה</button><button id="re">ביצוע שוב</button><span class="sp"></span><span id="sv" role="status"></span><button id="dn" class="go">הורדת תמונה</button></div>
  <div class="main"><div class="st" id="st"><div class="fr" id="fr"><div class="p" id="cv"></div><div id="box" hidden><i class="ro" title="סיבוב"></i><i class="se" title="הגדלה"></i></div></div></div><div class="side" id="sd"></div></div>`
  $('ed').hidden = false; document.body.style.overflow = 'hidden'
  $('x').onclick = close; $('pv').onclick = () => step(-1); $('nx').onclick = () => step(1)
  $('un').onclick = () => jump(-1); $('re').onclick = () => jump(1); $('dn').onclick = download
  $('fr').onpointerdown = down; $('st').onpointerdown = (e) => { if (e.target == $('st')) pick(null) }
  $('box').querySelector('.se').onpointerdown = (e) => knob(e, 'scale'); $('box').querySelector('.ro').onpointerdown = (e) => knob(e, 'rotate')
  paint(); fit(); roS.disconnect(); roS.observe($('st')); $('x').focus()
}
const roS = new ResizeObserver(() => { if (cur) fit() })
function fit() { const b = $('st'); if (!b) return; scale = Math.max(.1, Math.min((b.clientWidth - 40) / 1080, (b.clientHeight - 56) / 1350)); const r = $('fr'); r.style.width = 1080 * scale + 'px'; r.style.height = 1350 * scale + 'px'; r.style.setProperty('--s', scale); frame() }
function close() { flush(); cur = null; sel = null; $('ed').hidden = true; $('ed').innerHTML = ''; document.body.style.overflow = ''; draw() }
function step(k) { const L = list().map((p) => String(p.id)), i = L.indexOf(String(cur.id)); if (L.length) open(L[(Math.max(i, 0) + k + L.length) % L.length]) }
function next(id) { const L = all().filter((p) => String(p.id) == id || (stt(p) == 'new' && (!$('set').value || p.set == $('set').value) && (!$('cat').value || p.cat == $('cat').value) && (!$('mon').value || (p.date || '').startsWith($('mon').value)))).map((p) => String(p.id)), i = L.indexOf(id), n = L[i + 1] || L[0]; if (n && n != id) { open(n); say('אושר. זה הבא שממתין') } else side() }
function paint() { const h = hist[hi], c = $('cv'); c.innerHTML = h.html; c.style.background = h.bg; sel = null; frame(); side(); $('un').disabled = hi == 0; $('re').disabled = hi >= hist.length - 1 }
function jump(k) { if (!hist[hi + k]) return; hi += k; paint(); mark() }
function commit() { const s = { html: $('cv').innerHTML, bg: $('cv').style.background }; if (s.html == hist[hi].html && s.bg == hist[hi].bg) return; hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 80) hist.shift(); hi = hist.length - 1; $('un').disabled = false; $('re').disabled = true; mark() }
const say = (t) => { if ($('sv')) $('sv').textContent = t }
function mark() { const h = hist[hi]; cur.html = h.html; cur.bg = h.bg; dirty = snap(cur); say('שומר…'); clearTimeout(timer); timer = setTimeout(flush, 1200) }
function snap(p) { const o = { html: p.html, bg: p.bg, cap: p.cap, tags: p.tags, head: p.head, at: new Date().toISOString() }; if (String(p.id)[0] == 'c') Object.assign(o, { cat: p.cat, date: p.date || '', name: p.name || '', idea: p.idea || '', cta: p.cta || '' }); return [String(p.id), o] }
async function flush() {
  clearTimeout(timer); if (!dirty) return
  const [id, o] = dirty; dirty = null; E[id] = o
  try { await put('stackedits', id, o); say('נשמר') } catch (e) { say('השמירה נכשלה'); if (!dirty) dirty = [id, o] }
}
async function put(col, id, o) {
  if (db) { const r = db.collection(col).doc('p' + id); return o ? r.set(o) : r.delete() }
  const k = 'kurkoos-' + col, m = JSON.parse(localStorage.getItem(k) || '{}'); if (o) m[id] = o; else delete m[id]; localStorage.setItem(k, JSON.stringify(m))
}

// ---------- layers
const isSvg = (u) => u instanceof SVGElement
const kids = (u) => [...u.children].filter((c) => c.tagName == 'DIV')
const text = (u) => isSvg(u) ? (u.tagName == 'text' ? u.textContent : '') : (u.tagName == 'DIV' && !kids(u).length ? (u.innerText || '') : '')
const pic = (u) => !isSvg(u) && (u.tagName == 'IMG' || /url\(/.test(u.style.backgroundImage))
const veil = (u) => !isSvg(u) && !text(u).trim() && /gradient/.test(u.style.backgroundImage)
function unit(el) {
  const c = $('cv'); let u = el
  while (u && u != c) {
    const p = u.parentNode
    if (p == c) return u.tagName.toLowerCase() == 'svg' ? null : u
    if (p.parentNode == c && p.tagName.toLowerCase() == 'svg') return /^(defs|clipPath)$/.test(u.tagName) ? null : u
    if (u.tagName == 'DIV' && !isSvg(u)) return u
    u = p
  }
  return null
}
function layers() { const o = []; [...$('cv').children].forEach((x) => { if (x.tagName.toLowerCase() == 'svg') [...x.children].forEach((y) => { if (!/^(defs|clipPath)$/.test(y.tagName)) o.push(y) }); else { o.push(x); kids(x).forEach((y) => o.push(y)) } }); return o }
const nameOf = (u) => text(u).trim().replace(/\s+/g, ' ').slice(0, 34) || (u.tagName == 'IMG' ? 'לוגו' : pic(u) ? 'תמונה' : veil(u) ? 'הצללה' : !isSvg(u) ? 'מלבן' : u.tagName == 'path' && u.getAttribute('fill') == null ? 'קו' : 'צורה')
const num = (s, i = 0, d = 0) => { const v = parseFloat(String(s || '').split(' ')[i]); return isNaN(v) ? d : v }
const pos = (u) => [num(u.style.translate), num(u.style.translate, 1)]
const move = (u, x, y) => { u.style.translate = `${Math.round(x)}px ${Math.round(y)}px` }
const orig = (u) => { if (isSvg(u)) { u.style.transformBox = 'fill-box'; u.style.transformOrigin = 'center' } }
const bb = (u) => { const r = u.getBoundingClientRect(), c = $('fr').getBoundingClientRect(); return { x: (r.left - c.left) / scale, y: (r.top - c.top) / scale, w: r.width / scale, h: r.height / scale } }
function frame() { const b = $('box'); if (!b) return; if (!sel || !sel.isConnected) { b.hidden = true; return } const r = bb(sel); b.hidden = false; Object.assign(b.style, { left: r.x * scale - 2 + 'px', top: r.y * scale - 2 + 'px', width: r.w * scale + 4 + 'px', height: r.h * scale + 4 + 'px' }) }
function pick(u) { sel = u; libOpen = null; if (u && tab != 'design') tab = 'design'; frame(); side() }
function guides(x, y) { $('fr').querySelectorAll('.gd').forEach((g) => g.remove()); const a = (s) => { const g = document.createElement('div'); g.className = 'gd'; g.style.cssText = s; $('fr').append(g) }; if (x) a('left:50%;top:0;width:1px;height:100%'); if (y) a('top:50%;left:0;height:1px;width:100%') }
function down(e) {
  if (e.target.closest('#box')) return
  const us = [...new Set(document.elementsFromPoint(e.clientX, e.clientY).filter((x) => $('cv').contains(x)).map(unit))].filter((u) => u && !veil(u))
  e.preventDefault(); document.activeElement?.blur?.()
  if (!us.length) { pick(null); return }
  const was = us.includes(sel), u = was ? sel : us[0]
  if (!was) pick(u)
  const [x0, y0] = pos(u), b0 = bb(u); let moved = false
  drag(e, (dx, dy) => {
    if (!moved && Math.hypot(dx, dy) < 4) return; moved = true
    let x = dx / scale, y = dy / scale; const gx = Math.abs(b0.x + b0.w / 2 + x - 540) < 9, gy = Math.abs(b0.y + b0.h / 2 + y - 675) < 9
    if (gx) x = 540 - b0.x - b0.w / 2; if (gy) y = 675 - b0.y - b0.h / 2
    move(u, x0 + x, y0 + y); guides(gx, gy); frame()
  }, () => { guides(); if (moved) commit(); else if (was && us.length > 1) pick(us[(us.indexOf(sel) + 1) % us.length]) })
}
function drag(e, mv, end) { const X = e.clientX, Y = e.clientY, id = e.pointerId; const m = (v) => { if (v.pointerId == id) mv(v.clientX - X, v.clientY - Y, v) }, u = (v) => { if (v.pointerId != id) return; removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); end() }; addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('pointercancel', u) }
function knob(e, kind) {
  e.preventDefault(); e.stopPropagation(); const u = sel, r = u.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, d0 = Math.hypot(e.clientX - cx, e.clientY - cy) || 1, a0 = Math.atan2(e.clientY - cy, e.clientX - cx), s0 = num(u.style.scale, 0, 1), r0 = num(u.style.rotate); orig(u)
  drag(e, (_, __, v) => { if (kind == 'scale') u.style.scale = Math.max(.05, s0 * Math.hypot(v.clientX - cx, v.clientY - cy) / d0).toFixed(3); else { let a = r0 + (Math.atan2(v.clientY - cy, v.clientX - cx) - a0) * 180 / Math.PI; a = ((a + 540) % 360) - 180; [0, 90, -90, 180].forEach((k) => { if (Math.abs(a - k) < 3) a = k }); u.style.rotate = a.toFixed(1) + 'deg' } frame() }, () => { commit(); side() })
}
function align(ax, k) { const b = bb(sel), [x, y] = pos(sel); if (ax == 'x') move(sel, x + (k == 'c' ? 540 - b.x - b.w / 2 : k == 'r' ? 1000 - b.x - b.w : 80 - b.x), y); else move(sel, x, y + (k == 'c' ? 675 - b.y - b.h / 2 : k == 't' ? 80 - b.y : 1270 - b.y - b.h)); commit(); frame() }
function order(k) { const p = sel.parentNode, sib = k > 0 ? sel.nextElementSibling : sel.previousElementSibling; if (sib) { k > 0 ? sib.after(sel) : sib.before(sel) } else if (isSvg(sel) && p.parentNode == $('cv')) { const q = k > 0 ? p.nextElementSibling : p.previousElementSibling; if (q) k > 0 ? q.after(p) : q.before(p) } commit(); side() }
function del() { if (!sel) return; sel.remove(); sel = null; commit(); frame(); side() }
function dup() { const n = sel.cloneNode(true); sel.after(n); const [x, y] = pos(n); move(n, x + 40, y + 40); commit(); pick(n) }
function add(html) { const c = $('cv'), t = document.createElement('template'); t.innerHTML = html; const n = t.content.firstElementChild; c.append(n); commit(); pick(n.tagName.toLowerCase() == 'svg' ? n.firstElementChild : n) }

// ---------- colours
const hex = (c) => { const m = String(c).match(/^rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/); return m ? '#' + m.slice(1, 4).map((x) => (+x).toString(16).padStart(2, '0')).join('') : /^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7).toLowerCase() : '' }
const sw = (id, label, val, none) => `<label>${label}</label><div class="sw" data-sw="${id}">${PAL.map((c, i) => `<button style="background:${c}" data-c="${c}" title="${PN[i]}" aria-label="${label}: ${PN[i]}" aria-pressed="false"></button>`).join('')}<input type="color" value="${hex(val) || '#07293a'}" aria-label="${label}: צבע חופשי">${none ? '<button data-c="" style="width:auto;border-radius:6px;padding:0 10px">בלי</button>' : ''}</div>`
function bindSw(id, fn) { const b = $('sd').querySelector(`[data-sw="${id}"]`); if (!b) return; b.querySelectorAll('button').forEach((x) => { x.onclick = () => { fn(x.dataset.c); commit(); frame() } }); const i = b.querySelector('input'); i.oninput = () => fn(i.value); i.onchange = () => { fn(i.value); commit() } }
const rng = (id, label, min, max, st, v) => `<label for="${id}">${label} <output id="${id}-o">${v}</output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${st}" value="${v}">`
function bindR(id, fn) { const i = $(id); if (!i) return; i.oninput = () => { $(id + '-o').textContent = i.value; fn(+i.value); frame() }; i.onchange = commit }
const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`
function recolor(a, b) { const re = (s) => s.split(rgb(a)).join(rgb(b)).replace(new RegExp(a, 'gi'), b); const c = $('cv'), h = re(c.innerHTML), g = re(c.style.background); c.innerHTML = h; c.style.background = g; sel = null; commit(); frame(); side() }

// ---------- side panel
function side() {
  const s = $('sd'); if (!s) return; const top = s.scrollTop
  const T = [['design', 'עיצוב'], ['layers', 'שכבות'], ['copy', 'טקסט ואישור']]
  s.innerHTML = `<div class="tabs">${T.map(([k, l]) => `<button id="t-${k}" aria-pressed="${tab == k}">${l}</button>`).join('')}</div><div id="pn"></div>`
  T.forEach(([k]) => { $('t-' + k).onclick = () => { tab = k; side() } })
  ;({ design: sel ? pSel : pAll, layers: pLay, copy: pCopy })[tab](); s.scrollTop = top
}
// the library images are in Cloudinary (images.json: name to URL); posts.json and more.json name them as i/<name>.webp
const thumb = (u) => u.replace('/image/upload/', '/image/upload/w_240,q_auto,f_auto/')
const real = (h) => h.replace(/i\/(\w+)\.webp/g, (s, k) => IMG[k] || s)
const LIB = (on) => `<div class="lib">${Object.keys(IMG).map((k) => `<button data-k="${k}" aria-label="תמונה ${k}" style="background-image:url(${thumb(IMG[k])})"></button>`).join('')}</div><div class="r" style="margin-top:6px"><button id="upl">העלאת תמונה מהמכשיר</button></div>`
function bindLib(fn) { $('sd').querySelectorAll('.lib button').forEach((b) => { b.onclick = () => fn(IMG[b.dataset.k]) }); $('upl').onclick = () => { $('up').value = ''; $('up').onchange = async () => { const x = $('up').files[0]; if (!x) return; say('מעלה תמונה…'); try { fn(await upload(x)); say('נשמר') } catch (e) { say(e.message && /[א-ת]/.test(e.message) ? e.message : 'ההעלאה נכשלה') } }; $('up').click() } }
async function upload(file) {
  const im = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
  const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', .85)); if (!assets) throw new Error('העלאת תמונות לא זמינה בתצוגה הזו')
  return (await assets.upload(b)).url
}
function pAll() {
  const used = PAL.filter((c) => $('cv').innerHTML.toLowerCase().includes(c) || $('cv').innerHTML.includes(rgb(c)) || hex($('cv').style.background) == c)
  $('pn').innerHTML = `<p class="hint">לחצו על כל חלק בפוסט כדי לערוך אותו. גוררים כדי להזיז. לחיצה נוספת עוברת לשכבה שמתחת.</p>
  ${sw('bg', 'צבע הרקע', $('cv').style.background)}
  <h3>החלפת צבע בכל הפוסט</h3>${used.map((c) => `<div class="sw" style="margin-bottom:6px"><button style="background:${c}" disabled aria-label="${PN[PAL.indexOf(c)]}"></button> הופך ל ${PAL.filter((x) => x != c).map((x) => `<button style="background:${x}" data-a="${c}" data-b="${x}" aria-label="${PN[PAL.indexOf(c)]} הופך ל${PN[PAL.indexOf(x)]}"></button>`).join('')}</div>`).join('')}
  <h3>הוספה</h3><div class="r"><button id="a-t">טקסט</button><button id="a-r">מלבן</button><button id="a-c">עיגול</button><button id="a-l">קו</button><button id="a-ld">לוגו כהה</button><button id="a-lw">לוגו לבן</button><button id="a-i">תמונה</button></div>${libOpen == 'add' ? LIB() : ''}
  <h3>הפוסט</h3><div class="r"><button id="cpy">שכפול הפוסט</button><button id="rst">${String(cur.id)[0] == 'c' ? 'מחיקת העותק' : 'חזרה למקור'}</button></div><p class="hint" id="cf"></p>`
  bindSw('bg', (c) => { $('cv').style.background = c })
  $('pn').querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => recolor(b.dataset.a, b.dataset.b) })
  $('a-t').onclick = () => add('<div style="position:absolute;right:80px;top:600px;font-size:90px;line-height:1;font-weight:700;color:#07293a;letter-spacing:-.02em;text-align:right;white-space:pre">טקסט חדש</div>')
  $('a-r').onclick = () => add('<div style="position:absolute;left:390px;top:525px;width:300px;height:300px;background:#a90b0c"></div>')
  $('a-c').onclick = () => add('<div style="position:absolute;left:390px;top:525px;width:300px;height:300px;background:#105572;border-radius:50%"></div>')
  $('a-l').onclick = () => add('<div style="position:absolute;left:240px;top:670px;width:600px;height:10px;background:#07293a"></div>')
  ;['d', 'w'].forEach((k) => { $('a-l' + k).onclick = () => add(`<img src="i/l${k}.png" alt="" style="position:absolute;left:470px;top:600px;height:140px">`) })
  $('a-i').onclick = () => { libOpen = 'add'; side() }
  if (libOpen == 'add') bindLib((u) => { libOpen = null; add(`<div style="position:absolute;left:190px;top:375px;width:700px;height:600px;background:url(${u}) 50% 50%/cover"></div>`) })
  $('cpy').onclick = async () => { await flush(); const id = 'c' + Date.now().toString(36), p = { ...cur, id, head: cur.head + ' (עותק)', date: '' }; delete p.chk; const [k, o] = snap(p); E[k] = o; try { await put('stackedits', k, o) } catch (e) { say('השמירה נכשלה') } open(id) }
  let sure = false; $('rst').onclick = async () => { if (!sure) { sure = true; $('cf').textContent = 'כל העריכות בפוסט הזה יימחקו. לחצו שוב לאישור.'; return } clearTimeout(timer); dirty = null; const id = String(cur.id); try { await put('stackedits', id, null) } catch (e) { say('הפעולה נכשלה'); return } delete E[id]; if (id[0] == 'c') { cur = null; $('ed').hidden = true; document.body.style.overflow = ''; draw() } else { cur = null; open(id) } }
}
function pSel() {
  const u = sel, cs = getComputedStyle(u), tx = text(u), P = pic(u), V = veil(u), g = isSvg(u), im = u.tagName == 'IMG', box = !g && !im
  const sz = g ? parseFloat(u.getAttribute('font-size')) || parseFloat(cs.fontSize) : parseFloat(cs.fontSize), has = (a) => { const e = [u, ...u.querySelectorAll('*')].find((x) => x.getAttribute(a) && x.getAttribute(a) != 'none'); return e ? e.getAttribute(a) : '' }
  const bp = (u.style.backgroundPosition || '50% 50%').split(' ')
  $('pn').innerHTML = `<div class="r"><button id="bk">סיום בחירה</button><button id="du">שכפול</button><button id="de" class="no">מחיקה</button></div>
  ${tx.trim() || (!P && !V && box && tx) ? `<label for="tx">מלל</label><textarea id="tx" rows="${Math.min(6, tx.split('\n').length + 1)}">${esc(tx)}</textarea>${rng('fs', 'גודל פונט', 16, 600, 1, Math.round(sz))}<div class="r">${[[300, 'דק'], [400, 'רגיל'], [700, 'עבה']].map(([w, l]) => `<button data-w="${w}" aria-pressed="${cs.fontWeight == w}" style="font-weight:${w}">${l}</button>`).join('')}${g ? '' : [['right', 'ימין'], ['center', 'מרכז'], ['left', 'שמאל']].map(([w, l]) => `<button data-al="${w}">${l}</button>`).join('')}</div>${g ? '' : rng('lh', 'מרווח שורות', .8, 2, .05, (parseFloat(cs.lineHeight) / sz || 1).toFixed(2))}${sw('co', 'צבע הטקסט', g ? has('fill') : cs.color)}${g ? '' : sw('tb', 'רקע לטקסט', cs.backgroundColor, 1)}` : ''}
  ${P ? `<h3>תמונה</h3><div class="r"><button id="ri">החלפת תמונה</button></div>${libOpen == 'rep' ? LIB() : ''}${im ? '' : rng('iz', 'זום', 100, 400, 5, u.dataset.z || 100) + rng('ix', 'מיקום אופקי', 0, 100, 1, Math.round(num(bp[0], 0, 50))) + rng('iy', 'מיקום אנכי', 0, 100, 1, Math.round(num(bp[1], 0, 50))) + rng('br', 'בהירות', 30, 150, 5, Math.round((+(u.style.filter.match(/brightness\(([\d.]+)/) || [0, 1])[1]) * 100))}` : ''}
  ${!tx.trim() && !P && !V && box ? sw('fi', 'צבע המילוי', cs.backgroundColor) : ''}
  ${g && !tx ? (has('fill') ? sw('sf', 'צבע המילוי', has('fill')) : '') + (has('stroke') ? sw('ss', 'צבע הקו', has('stroke')) + rng('sk', 'עובי הקו', 1, 80, 1, parseFloat(has('stroke-width')) || 4) : '') : ''}
  <h3>מיקום</h3><div class="r"><button data-m="x,r">ימין</button><button data-m="x,c">מרכז</button><button data-m="x,l">שמאל</button><button data-m="y,t">למעלה</button><button data-m="y,c">אמצע</button><button data-m="y,b">למטה</button></div>
  <h3>גודל וסיבוב</h3>${rng('sc', 'גודל השכבה %', 10, 400, 1, Math.round(num(u.style.scale, 0, 1) * 100))}${rng('rt', 'סיבוב', -180, 180, 1, Math.round(num(u.style.rotate)))}${rng('op', 'שקיפות %', 0, 100, 1, Math.round(cs.opacity * 100))}
  ${box && (u.style.width || u.style.height) && !V ? `${u.style.width ? rng('wd', 'רוחב', 10, 1400, 5, Math.round(num(u.style.width))) : ''}${u.style.height ? rng('ht', 'גובה', 4, 1600, 5, Math.round(num(u.style.height))) : ''}${rng('ra', 'פינות מעוגלות', 0, 400, 2, Math.round(num(cs.borderTopLeftRadius)))}` : ''}
  <h3>סדר שכבות</h3><div class="r"><button id="fw">קדימה</button><button id="bw">אחורה</button></div>`
  $('bk').onclick = () => pick(null); $('du').onclick = dup; $('de').onclick = del; $('fw').onclick = () => order(1); $('bw').onclick = () => order(-1)
  if ($('tx')) { $('tx').oninput = () => { u.textContent = $('tx').value; if (!g) u.style.whiteSpace = u.style.whiteSpace == 'normal' ? 'pre-wrap' : u.style.whiteSpace || 'pre'; frame() }; $('tx').onchange = commit }
  bindR('fs', (v) => { if (g) u.setAttribute('font-size', v); else u.style.fontSize = v + 'px' }); bindR('lh', (v) => { u.style.lineHeight = v })
  $('pn').querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { if (g) u.setAttribute('font-weight', b.dataset.w); else u.style.fontWeight = b.dataset.w; commit(); side(); frame() } })
  $('pn').querySelectorAll('[data-al]').forEach((b) => { b.onclick = () => { u.style.textAlign = b.dataset.al; commit() } })
  $('pn').querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => align(...b.dataset.m.split(',')) })
  bindSw('co', (c) => { if (g) u.setAttribute('fill', c); else { if (P) { u.style.background = 'none'; u.style.webkitBackgroundClip = 'border-box' } u.style.color = c; u.querySelectorAll('span').forEach((x) => { x.style.color = c }) } })
  bindSw('tb', (c) => { u.style.backgroundColor = c || 'transparent' }); bindSw('fi', (c) => { u.style.backgroundColor = c })
  const setA = (a) => (c) => [u, ...u.querySelectorAll('*')].forEach((x) => { if (x.getAttribute(a) && x.getAttribute(a) != 'none') x.setAttribute(a, c) })
  bindSw('sf', setA('fill')); bindSw('ss', setA('stroke')); bindR('sk', setA('stroke-width'))
  bindR('sc', (v) => { orig(u); u.style.scale = v / 100 }); bindR('rt', (v) => { orig(u); u.style.rotate = v + 'deg' }); bindR('op', (v) => { u.style.opacity = v / 100 })
  bindR('wd', (v) => { u.style.width = v + 'px' }); bindR('ht', (v) => { u.style.height = v + 'px' }); bindR('ra', (v) => { u.style.borderRadius = v + 'px' })
  if (P) {
    $('ri').onclick = () => { libOpen = libOpen == 'rep' ? null : 'rep'; side() }
    if (libOpen == 'rep') bindLib((x) => { if (im) u.src = x; else { u.style.backgroundImage = `url("${x}")`; u.style.backgroundSize = 'cover'; delete u.dataset.z } libOpen = null; commit(); side() })
    const src = (u.style.backgroundImage.match(/url\("?([^")]+)/) || [])[1]; let nat = null; if (src && !im) { const i = new Image(); i.onload = () => { nat = i.width / i.height }; i.src = src }
    bindR('iz', (v) => { if (!nat) return; const w = u.offsetWidth, h = u.offsetHeight, cw = Math.max(w, h * nat); u.style.backgroundSize = `${Math.round(cw * v / 100)}px auto`; u.dataset.z = v })
    const pos2 = () => { u.style.backgroundPosition = `${$('ix').value}% ${$('iy').value}%` }; bindR('ix', pos2); bindR('iy', pos2)
    bindR('br', (v) => { u.style.filter = (u.style.filter.replace(/brightness\([^)]*\)/, '').trim() + ` brightness(${v / 100})`).trim() })
  }
}
function pLay() { const L = layers().reverse(); $('pn').innerHTML = `<p class="hint">השכבה העליונה ראשונה. לחצו כדי לבחור, גם אם היא מוסתרת.</p><div class="lay">${L.map((u, i) => `<button data-l="${i}" aria-pressed="${u == sel}">${esc(nameOf(u))}</button>`).join('')}</div>`; $('pn').querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => pick(L[b.dataset.l]) }) }
function pCopy() {
  const id = String(cur.id), s = S[id]
  $('pn').innerHTML = `${cur.chk ? `<p class="chk">${esc(cur.chk)}</p>` : ''}<p class="hint">${day(cur.date)} · ${esc(cur.cat)}${cur.src ? ' · בהשראת ' + esc(cur.src) : ''}</p>
  <label for="cp-t">טקסט לפוסט</label><textarea id="cp-t" rows="12">${esc(cur.cap)}</textarea><label for="cp-h">האשטאגים</label><textarea id="cp-h" rows="2">${esc(cur.tags)}</textarea>
  <div class="r" style="margin-top:8px"><button id="cp" class="go">העתקת הטקסט המלא</button></div><p class="hint" id="m2" role="status"></p>
  <h3>אישור</h3><label for="nt">הערה לתיקון</label><textarea id="nt" rows="3">${esc(s?.note || '')}</textarea><div class="r" style="margin-top:8px"><button id="ok" class="go">אישור הפוסט</button><button id="fx" class="no">שליחה לתיקון</button>${s ? '<button id="us">ביטול סימון</button>' : ''}</div><p class="hint">${s ? 'סטטוס: ' + LB[s.status] : 'ממתין לאישור'}. אישור לא מפרסם ולא מתזמן.</p>
  ${cur.idea ? `<h3>הרעיון: ${esc(cur.name)}</h3><p style="margin:0">${esc(cur.idea)}</p>` : ''}`
  const ch = () => { cur.cap = $('cp-t').value; cur.tags = $('cp-h').value; mark() }; $('cp-t').oninput = ch; $('cp-h').oninput = ch
  $('cp').onclick = async () => { const t = cur.cap + '\n\n' + cur.tags; try { await navigator.clipboard.writeText(t); $('m2').textContent = 'הטקסט הועתק.' } catch (e) { $('cp-t').select(); $('m2').textContent = 'ההעתקה נחסמה. הטקסט מסומן, העתיקו ידנית.' } }
  const save = async (st) => { const note = $('nt').value.trim(); if (st == 'fix' && !note) { $('m2').textContent = ''; $('nt').placeholder = 'כתבו מה לתקן'; $('nt').focus(); return } const o = st ? { status: st, note, at: new Date().toISOString() } : null; try { await put('stackreviews', id, o); if (o) S[id] = o; else delete S[id]; if (st == 'ok') next(id); else side() } catch (e) { say('השמירה נכשלה') } }
  $('ok').onclick = () => save('ok'); $('fx').onclick = () => save('fix'); if ($('us')) $('us').onclick = () => save(null)
}

// ---------- export: the post itself is drawn to a 1080x1350 JPEG in the browser
const cache = {}
const b64 = async (u) => cache[u] || (cache[u] = await (async () => { const r = await fetch(u); if (!r.ok) throw new Error('image ' + r.status); const b = await r.blob(); return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b) }) })())
async function jpeg(p) {
  const n = document.createElement('div'); n.className = 'p'; n.innerHTML = p.html; n.setAttribute('style', `position:absolute;left:0;top:0;width:1080px;height:1350px;overflow:hidden;font-family:Almoni;direction:rtl;isolation:isolate;line-height:normal;background:${p.bg}`); n.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
  for (const e of n.querySelectorAll('*')) { if (e.tagName == 'IMG') { e.setAttribute('src', await b64(e.getAttribute('src'))) } const m = (e.getAttribute('style') || '').match(/url\((?:"|&quot;|')?([^"')]+)/); if (m && !m[1].startsWith('data:') && m[1][0] != '#') { const d = await b64(m[1]); e.setAttribute('style', e.getAttribute('style').replace(/url\([^)]*\)/, `url('${d}')`)) } }
  const fonts = (await Promise.all([300, 400, 700].map(async (w) => `@font-face{font-family:Almoni;font-weight:${w};src:url(${await b64(`almoni-${w}.woff2`)})}`))).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><foreignObject width="1080" height="1350"><style xmlns="http://www.w3.org/1999/xhtml">${fonts}</style>${new XMLSerializer().serializeToString(n)}</foreignObject></svg>`
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode()
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d'); x.drawImage(im, 0, 0); await new Promise((r) => setTimeout(r, 350)); x.drawImage(im, 0, 0)
  return new Promise((ok, no) => c.toBlob((b) => b ? ok(b) : no(new Error('toBlob')), 'image/jpeg', .94))
}
async function download() {
  const b = $('dn'); b.disabled = true; say('מכין תמונה…')
  try { const data = await jpeg(cur), filename = `kurkoos-${cur.id}.jpg`; if (dl) await dl.save({ filename, data }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) } say('התמונה מוכנה') } catch (e) { console.error(e); say(e && /declin|cancel|denied/.test(e.code || '') ? 'ההורדה בוטלה' : 'ההורדה נכשלה') }
  b.disabled = false
}
window.kurkoosStudio = { jpeg, post }

addEventListener('keydown', (e) => {
  if ($('ed').hidden) return; const ty = /^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName) && e.target.type != 'range'
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() == 'z' && !ty) { e.preventDefault(); jump(e.shiftKey ? 1 : -1); return }
  if (ty) return
  if (e.key == 'Escape') { sel ? pick(null) : close(); return }
  if (!sel || e.target.type == 'range') return
  if (e.key == 'Delete' || e.key == 'Backspace') { e.preventDefault(); del() }
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); const k = e.shiftKey ? 20 : 4, [x, y] = pos(sel); move(sel, x + d[0] * k, y + d[1] * k); frame(); commit() }
})
addEventListener('pagehide', () => { if (dirty) flush() })
$('q').oninput = draw; $('cat').onchange = $('set').onchange = $('mon').onchange = draw

// approvals that were given to the first 36 posts in the previous tab lived only in this browser; copy them over once
const OLD = 'kurkoos-poststack-status-v1'
async function moveOld() {
  let o; try { if (localStorage.getItem(OLD + '-moved')) return; o = JSON.parse(localStorage.getItem(OLD) || '{}'); localStorage.setItem(OLD + '-moved', '1') } catch (e) { return }
  try { for (const [k, v] of Object.entries(o)) { const id = String(200 + +k); if (S[id] || !/^(approved|rejected)$/.test(v) || !post(id)) continue; const r = { status: v == 'approved' ? 'ok' : 'fix', note: v == 'approved' ? '' : 'נדחה במחסנית הקודמת', at: new Date().toISOString() }; await put('stackreviews', id, r); S[id] = r } } catch (e) { try { localStorage.removeItem(OLD + '-moved') } catch (_) {} }
  if ($('ed').hidden) draw()
}

;(async () => {
  try { IMG = await (await fetch('images.json')).json(); const [base, org, more] = await Promise.all(['posts', 'originals', 'more'].map(async (n) => (await fetch(n + '.json')).json())); D = [...base.map((p) => ({ set: 'base', ...p })), ...org, ...more].map((p) => ({ ...p, html: real(p.html) })) } catch (e) { $('msg').textContent = 'טעינת הפוסטים נכשלה. רעננו את הדף.'; return }
  $('cat').innerHTML = '<option value="">כל הנושאים</option>' + [...new Set(D.map((d) => d.cat))].map((c) => `<option>${esc(c)}</option>`).join('')
  $('set').innerHTML = '<option value="">כל הסדרות</option>' + Object.entries(SETS).map(([k, l]) => `<option value="${k}">${l} (${D.filter((d) => d.set == k).length})</option>`).join('')
  $('mon').innerHTML = '<option value="">כל החודשים</option>' + [...new Set(D.map((d) => d.date.slice(0, 7)))].sort().map((m) => `<option value="${m}">${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}</option>`).join('')
  $('sub').textContent = `${D.length} ` + $('sub').textContent; $('msg').textContent = ''; draw()
  const use = async (n) => { try { return await window.claude?.use?.(n) || null } catch (e) { return null } }
  ;[db, assets, dl] = await Promise.all(['db', 'assets', 'downloads'].map(use))
  const load = (col, m) => { if (!db) { try { Object.assign(m, JSON.parse(localStorage.getItem('kurkoos-' + col) || '{}')) } catch (e) {} draw(); return } db.collection(col).onSnapshot((q) => { Object.keys(m).forEach((k) => delete m[k]); q.docs.forEach((x) => { m[x.id.slice(1)] = x.data() }); if (dirty) m[dirty[0]] = m[dirty[0]] || dirty[1]; if ($('ed').hidden) draw(); if (col == 'stackreviews') moveOld() }, () => { $('msg').textContent = 'טעינת העריכות נכשלה. רעננו את הדף.' }) }
  if (!db) $('msg').textContent = 'שימו לב: בתצוגה הזו העריכות נשמרות רק בדפדפן הזה.'
  load('stackreviews', S); load('stackedits', E)
})()
}
