// The design editor of a post: a layer editor in the spirit of a desktop design program. It runs in a frame that the engine opens
// (V252 and V263 in engine/index.html), gets the layers of one post and gives them back with the drawn image. It stores nothing by
// itself. Drawing: render.js. The designs of "עיצוב מחדש": designs.js. A layer is an element with inline styles; its position on
// top of the original one is in translate / scale / rotate, so nothing has to be parsed. data-lk = locked, data-nm = a given name.
{
const $ = (i) => document.getElementById(i), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const PAL = ['#07293a', '#105572', '#8fb6c8', '#e7eef1', '#f7f8fa', '#ffffff', '#a90b0c'], PN = ['כחול לילה', 'טורקיז', 'תכלת', 'בהיר', 'נייר', 'לבן', 'אדום']
const W = 1080, H = 1350, IC = {
  move: 'M5 3l14 7-6 2-2 6z', wand: 'M4 20L15 9M14 4v3M12.500 5.500h3M19 9v4M17 11h4M8 3v3M6.500 4.500h3', text: 'M5 6V4h14v2M12 4v16M9 20h6', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 9.500h.01', shape: 'M4 4h9v9H4zM15.500 21a5.500 5.500 0 100-11 5.500 5.500 0 000 11z', drop: 'M12 3s6 7 6 11a6 6 0 01-12 0c0-4 6-11 6-11z', hist: 'M4 12a8 8 0 108-8 8 8 0 00-6 2.700L4 9M4 4v5h5M12 8v4l3 2', check: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6zM9 12l2 2 4-4', layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 010 12', redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 000 12', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', eyex: 'M4 4l16 16M9.500 5.300A10 10 0 0112 5c6 0 10 7 10 7a17 17 0 01-3 3.700M6 7.500A17 17 0 002 12s4 7 10 7a10 10 0 004-.8', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', open: 'M6 11h12v9H6zM8 11V8a4 4 0 017.500-2', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', copy: 'M8 8h12v12H8zM16 8V4H4v12h4', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', grid: 'M4 4h16v16H4zM4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16', key: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8', dl: 'M12 4v11M7 11l5 5 5-5M4 20h16', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  al: 'M4 4v16M8 8h12M8 14h7', ac: 'M12 4v16M6 8h12M8 14h8', ar: 'M20 4v16M4 8h12M9 14h7', at: 'M4 4h16M8 8v12M14 8v7', am: 'M4 12h16M8 6v12M14 8v8', ab: 'M4 20h16M8 4v12M14 9v7', tr: 'M4 6h16M10 11h10M4 16h16', tc: 'M4 6h16M7 11h10M4 16h16', tl: 'M4 6h16M4 11h10M4 16h16', flipx: 'M12 3v18M9 7L3 17h6zM15 7l6 10h-6z', flipy: 'M3 12h18M7 9L17 3v6zM7 15l10 6v-6z', paint: 'M4 4h13v5H4zM17 6h3v6h-9v3M10 15h3v6h-3z', x: 'M6 6l12 12M18 6L6 18' }
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`
const ib = (id, n, l, x = '') => `<button class="ib" id="${id}" aria-label="${l}" title="${l}" ${x}>${ic(n)}</button>`
const MOB = matchMedia('(max-width:820px)')
let IMG = {}, cur = null, svc = {}, busy = false, saved = '', C = null
let S = [], hist = [], hi = 0, tool = 'design', scale = 1, view = null, clip = [], look = null, editing = null, safe = false, space = false, openD = { text: 1, photo: 1, box: 1, pos: 1 }, F = { cat: '', th: '', q: '', pr: '' }
const tell = (type, data) => parent.postMessage({ type: 'kurkoos-stack:' + type, ...data }, location.origin)
const say = (t) => { if ($('sv')) $('sv').textContent = t }
const state = () => hist[hi].bg + '|' + hist[hi].html, dirty = () => !!cur && (state() != saved || !!cur.fresh)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

// ---------- the shell
// a post of Afik HaNahal: its font, and the colours and logo of a new design. The engine applies the same on every save
const own = (o) => { if (!cur.afik) return o; const x = parent.__v265.dress(o), t = document.createElement('template'); t.innerHTML = x.html; [...t.content.children].forEach((n) => { n.style.fontFamily = 'Rubik'; n.querySelectorAll('[font-family]').forEach((e) => e.setAttribute('font-family', 'Rubik')) }); return { ...x, html: t.innerHTML } }
const hue = (c) => cur.afik ? parent.__v178.mapColor(c) : c
const TOOLS = [['design', 'wand', 'עיצוב מחדש'], ['text', 'text', 'טקסט'], ['photos', 'image', 'תמונות'], ['shapes', 'shape', 'צורות'], ['colors', 'drop', 'צבעים'], ['props', 'sliders', 'עריכה', 'm'], ['layers', 'layers', 'שכבות', 'm'], ['hist', 'hist', 'היסטוריה'], ['check', 'check', 'בדיקה']]
function open(p) {
  cur = p; S = []; editing = null; busy = false; view = null; hist = [{ html: p.html, bg: p.bg, l: 'פתיחה' }]; hi = 0; saved = state(); tool = p.fresh ? 'design' : MOB.matches ? '' : 'design'
  window.stackDesigns?.font?.(p.afik ? 'Rubik' : 'Almoni')
  C = { head: p.head || '', sub: '', cta: '', eyebrow: '', items: [], ...(p.content || {}) }
  $('ed').innerHTML = `<div class="top"><button id="x" class="b">סגירה</button><b id="ttl">${esc(p.head)}</b>${ib('un', 'undo', 'ביטול הפעולה')}${ib('re', 'redo', 'ביצוע שוב')}<span class="sp"></span><span id="sv" role="status"></span>${ib('kb', 'key', 'קיצורי מקלדת').replace('class="ib"', 'class="ib lx"')}<button id="dl" class="b">${ic('dl')}<span class="lx">הורדה</span></button><button id="dn" class="b go">שמירה</button></div>
  <nav class="rail" aria-label="כלים">${TOOLS.map(([k, i, l, m]) => `<button data-tool="${k}" class="${m || ''}">${ic(i)}${l}</button>`).join('')}</nav><section class="draw" id="dr" aria-label="כלי"></section>
  <div class="stage" id="sg"><div class="st" id="st"><div class="fr" id="fr"><div class="p" id="cv"></div><div class="safe" id="sf" hidden></div><div id="box" hidden>${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'ro'].map((k) => `<i class="${k}" data-h="${k}"></i>`).join('')}</div></div></div>
  <div class="quick" id="qk" hidden></div><div class="zoom">${ib('zo', 'minus', 'הקטנת התצוגה')}<output id="zv"></output>${ib('zi', 'plus', 'הגדלת התצוגה')}${ib('zf', 'fit', 'התאמה לחלון')}${ib('gs', 'grid', 'קווי עזר ושוליים', 'aria-pressed="false"').replace('class="ib"', 'class="ib lx"')}</div></div>
  <aside class="prop"><div id="pn"></div><div id="ly"></div></aside>`
  $('ed').hidden = false; $('msg').hidden = true
  $('x').onclick = close; $('un').onclick = () => jump(hi - 1); $('re').onclick = () => jump(hi + 1); $('dn').onclick = save; $('dl').onclick = exportBox; $('kb').onclick = keysBox
  $('zi').onclick = () => zoomBy(1.2); $('zo').onclick = () => zoomBy(1 / 1.2); $('zf').onclick = () => { view = null; fit() }; $('gs').onclick = () => { safe = !safe; $('sf').hidden = !safe; $('gs').setAttribute('aria-pressed', safe) }
  $('ed').querySelectorAll('[data-tool]').forEach((b) => { b.onclick = () => { tool = tool == b.dataset.tool ? '' : b.dataset.tool; draw() } })
  $('st').onpointerdown = down; $('st').ondblclick = dbl; $('st').onwheel = wheel; $('st').onpointermove = hover; $('st').onpointerleave = () => hover()
  $('box').querySelectorAll('i').forEach((i) => { i.onpointerdown = (e) => handle(e, i.dataset.h) })
  paint(); fit(); draw(); roS.disconnect(); roS.observe($('st'))
  if (p.fresh) { mark(); say('בחרו עיצוב') }
}
const roS = new ResizeObserver(() => { if (cur) fit() })
function fit() {
  const b = $('st'); if (!b) return; const s = clamp(Math.min((b.clientWidth - (MOB.matches ? 24 : 60)) / W, (b.clientHeight - (MOB.matches ? 76 : 96)) / H), .08, 3)
  const v = view || { s, x: (b.clientWidth - W * s) / 2, y: (b.clientHeight - H * s) / 2 - (MOB.matches ? 18 : 22) + (MOB.matches ? 0 : 6) }; scale = v.s
  const r = $('fr'); r.style.width = W * scale + 'px'; r.style.height = H * scale + 'px'; r.style.transform = `translate(${v.x}px,${v.y}px)`; r.style.setProperty('--s', scale); $('zv').textContent = Math.round(scale * 100) + '%'; now = v; frame()
}
let now = { s: 1, x: 0, y: 0 }
function zoomBy(k, cx, cy) { const b = $('st'); cx ??= b.clientWidth / 2; cy ??= b.clientHeight / 2; const s = clamp(now.s * k, .1, 5), q = s / now.s; view = { s, x: cx - (cx - now.x) * q, y: cy - (cy - now.y) * q }; fit() }
function wheel(e) { e.preventDefault(); if (e.ctrlKey || e.metaKey) { const r = $('st').getBoundingClientRect(); zoomBy(Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top) } else { view = { s: now.s, x: now.x - e.deltaX, y: now.y - e.deltaY }; fit() } }
// closing with changes asks once, in the button itself
function close() { if (dirty() && $('x').dataset.sure != '1') { $('x').dataset.sure = '1'; $('x').textContent = 'לסגור בלי לשמור?'; $('x').classList.add('no'); return } tell('close') }
const calm = () => { const x = $('x'); if (x.dataset.sure) { delete x.dataset.sure; x.textContent = 'סגירה'; x.classList.remove('no') } }
async function save() {
  if (busy) return; stopEdit(); document.activeElement?.blur?.(); if (!dirty()) return tell('close')
  if (cur.fresh && hist.length < 2) return say('בחרו עיצוב לפני השמירה')
  busy = true; $('dn').disabled = true; say('שומר…')
  try { const p = { html: hist[hi].html, bg: hist[hi].bg }; tell('save', { ...p, content: C, blob: await window.stackRender.jpeg(p) }) } catch (e) { console.error(e); fail() }
}
function fail() { busy = false; $('dn').disabled = false; say('השמירה נכשלה. נסו שוב.') }
const path = (u) => { const q = []; while (u && u != $('cv')) { q.unshift([...u.parentNode.children].indexOf(u)); u = u.parentNode } return q }, at = (q) => q.reduce((u, i) => u && u.children[i], $('cv'))
function paint(keep) { const h = hist[hi], c = $('cv'); c.innerHTML = h.html; c.style.background = h.bg; S = (keep || []).map(at).filter(Boolean); frame(); side(); btns() }
function btns() { $('un').disabled = hi == 0; $('re').disabled = hi >= hist.length - 1 }
function jump(i) { stopEdit(); if (!hist[i]) return; const k = S.map(path); hi = i; paint(k); mark(); if (tool == 'hist' || tool == 'check' || tool == 'colors') draw() }
function commit(l = 'שינוי') {
  const s = { html: $('cv').innerHTML, bg: $('cv').style.background, l }; if (s.html == hist[hi].html && s.bg == hist[hi].bg) return
  hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 100) hist.shift(); hi = hist.length - 1; btns(); mark(); if (tool == 'hist' || tool == 'check') draw(); pLay()
}
function mark() { calm(); say(dirty() ? 'שינויים לא שמורים' : '') }

// ---------- layers
const isSvg = (u) => u instanceof SVGElement
const kids = (u) => [...u.children].filter((c) => c.tagName == 'DIV')
const text = (u) => isSvg(u) ? (u.tagName == 'text' ? u.textContent : '') : (u.tagName == 'DIV' && !kids(u).length ? (u.innerText || '') : '')
const pic = (u) => !isSvg(u) && (u.tagName == 'IMG' || /url\(/.test(u.style.backgroundImage))
const veil = (u) => !isSvg(u) && !pic(u) && !text(u).trim() && /gradient/.test(u.style.backgroundImage)
const locked = (u) => u.dataset.lk == '1' || u.parentNode?.dataset?.lk == '1', hidden = (u) => u.style.visibility == 'hidden'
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
const kindOf = (u) => text(u).trim() ? 'T' : u.tagName == 'IMG' ? 'לוגו' : pic(u) ? 'תמונה' : veil(u) ? 'הצללה' : !isSvg(u) ? 'מלבן' : u.tagName == 'path' && u.getAttribute('fill') == null ? 'קו' : 'צורה'
const nameOf = (u) => u.dataset.nm || text(u).trim().replace(/\s+/g, ' ').slice(0, 34) || kindOf(u)
const num = (s, i = 0, d = 0) => { const v = parseFloat(String(s || '').split(' ')[i]); return isNaN(v) ? d : v }
const pos = (u) => [num(u.style.translate), num(u.style.translate, 1)]
const move = (u, x, y) => { u.style.translate = `${Math.round(x * 10) / 10}px ${Math.round(y * 10) / 10}px` }
const nudge = (u, dx, dy) => { const [x, y] = pos(u); move(u, x + dx, y + dy) }
const orig = (u) => { if (isSvg(u)) { u.style.transformBox = 'fill-box'; u.style.transformOrigin = 'center' } }
const sc = (u) => num(u.style.scale, 0, 1), rot = (u) => num(u.style.rotate)
const bb = (u) => { const r = u.getBoundingClientRect(), c = $('fr').getBoundingClientRect(); return { x: (r.left - c.left) / scale, y: (r.top - c.top) / scale, w: r.width / scale, h: r.height / scale } }
const uni = (l) => { const b = l.map(bb), x = Math.min(...b.map((q) => q.x)), y = Math.min(...b.map((q) => q.y)); return { x, y, w: Math.max(...b.map((q) => q.x + q.w)) - x, h: Math.max(...b.map((q) => q.y + q.h)) - y } }
const put = (el, r) => Object.assign(el.style, { left: r.x * scale + 'px', top: r.y * scale + 'px', width: r.w * scale + 'px', height: r.h * scale + 'px' })
const one = () => S.length == 1 ? S[0] : null
function frame() {
  const b = $('box'); if (!b) return; S = S.filter((u) => u.isConnected); $('fr').querySelectorAll('.bx,.hov').forEach((x) => x.remove()); quick()
  if (!S.length || editing) { b.hidden = true; return }
  const r = uni(S); b.hidden = false; put(b, r); const u = one(), lk = S.some(locked), side = u && !isSvg(u) && u.tagName != 'IMG' && !(Math.abs(rot(u)) > .5)
  b.querySelectorAll('i').forEach((i) => { const k = i.dataset.h; i.hidden = lk || !u || (k.length == 1 && (!side || ((k == 'n' || k == 's') && text(u).trim()) || (k == 'e' || k == 'w' ? r.h * scale < 34 : r.w * scale < 34))) })
  if (S.length > 1) S.forEach((q) => { const d = document.createElement('div'); d.className = 'bx'; put(d, bb(q)); $('fr').append(d) })
}
function hover(e) { if (!cur) return; $('fr').querySelectorAll('.hov').forEach((x) => x.remove()); if (!e || e.buttons || e.pointerType == 'touch' || editing) return; const u = under(e)[0]; if (u && !S.includes(u)) { const d = document.createElement('div'); d.className = 'hov'; put(d, bb(u)); $('fr').append(d) } }
const under = (e) => [...new Set(document.elementsFromPoint(e.clientX, e.clientY).filter((x) => $('cv').contains(x)).map(unit))].filter((u) => u && !veil(u) && !locked(u) && !hidden(u))
function pick(l) { stopEdit(); S = (Array.isArray(l) ? l : l ? [l] : []); if (MOB.matches && S.length && tool != 'layers') { tool = 'props'; draw() } frame(); side() }
function guides(l) { $('fr').querySelectorAll('.gd').forEach((g) => g.remove()); (l || []).forEach(([ax, v]) => { const g = document.createElement('div'); g.className = 'gd'; g.style.cssText = ax == 'x' ? `left:${v * scale}px;top:0;width:1px;height:100%` : `top:${v * scale}px;left:0;height:1px;width:100%`; $('fr').append(g) }) }
function snapper(skip) {
  const X = [0, 60, 80, W / 2, W - 80, W - 60, W], Y = [0, 60, 80, H / 2, H - 80, H - 60, H]
  layers().filter((u) => !skip.includes(u) && !hidden(u) && !veil(u) && !skip.some((s) => s.contains(u) || u.contains(s))).slice(0, 60).forEach((u) => { const b = bb(u); if (b.w > W * .97 && b.h > H * .97) return; X.push(b.x, b.x + b.w / 2, b.x + b.w); Y.push(b.y, b.y + b.h / 2, b.y + b.h) })
  const best = (L, pts) => { let m = 7 / scale, d = 0, g = null; for (const p of pts) for (const v of L) if (Math.abs(v - p) < m) { m = Math.abs(v - p); d = v - p; g = v } return [d, g] }
  return (b) => { const [dx, gx] = best(X, [b.x, b.x + b.w / 2, b.x + b.w]), [dy, gy] = best(Y, [b.y, b.y + b.h / 2, b.y + b.h]); return { dx, dy, g: [...(gx == null ? [] : [['x', gx]]), ...(gy == null ? [] : [['y', gy]])] } }
}
function drag(e, mv, end) { const X = e.clientX, Y = e.clientY, id = e.pointerId; const m = (v) => { if (v.pointerId == id) mv(v.clientX - X, v.clientY - Y, v) }, u = (v) => { if (v.pointerId != id) return; removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); end() }; addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('pointercancel', u) }
const touches = new Map(); let pinch = null
addEventListener('pointerdown', (e) => { if (e.pointerType == 'touch' && $('st')?.contains(e.target)) { touches.set(e.pointerId, e); if (touches.size == 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), v: { ...now }, cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + b.clientY) / 2 } } } }, true)
addEventListener('pointermove', (e) => { if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, e); if (pinch && touches.size == 2) { e.stopImmediatePropagation(); const [a, b] = [...touches.values()], r = $('st').getBoundingClientRect(), k = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d, s = clamp(pinch.v.s * k, .1, 5), q = s / pinch.v.s, mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2, cx = pinch.cx - r.left, cy = pinch.cy - r.top; view = { s, x: cx - (cx - pinch.v.x) * q + mx - pinch.cx, y: cy - (cy - pinch.v.y) * q + my - pinch.cy }; fit() } }, true)
;['pointerup', 'pointercancel'].forEach((k) => addEventListener(k, (e) => { touches.delete(e.pointerId); if (touches.size < 2) setTimeout(() => { pinch = null }) }, true))
function down(e) {
  if (e.target.closest('#box i')) return; if (editing) { if (editing.contains(e.target)) return; stopEdit() }
  e.preventDefault(); document.activeElement?.blur?.()
  if (space || e.button == 1) { const v = { ...now }; return drag(e, (dx, dy) => { view = { s: v.s, x: v.x + dx, y: v.y + dy }; fit() }, () => {}) }
  if (e.button) return
  const us = under(e), add = e.shiftKey || e.ctrlKey || e.metaKey
  if (!us.length) {
    if (!add) pick(null); const base = [...S], f = $('fr').getBoundingClientRect(), x0 = (e.clientX - f.left) / scale, y0 = (e.clientY - f.top) / scale, q = document.createElement('div'); q.className = 'mq'; let R = null
    return drag(e, (dx, dy) => { if (pinch) return; R = { x: Math.min(x0, x0 + dx / scale), y: Math.min(y0, y0 + dy / scale), w: Math.abs(dx) / scale, h: Math.abs(dy) / scale }; put(q, R); $('fr').append(q) }, () => { q.remove(); if (R && R.w + R.h > 16) pick([...new Set([...base, ...layers().filter((u) => { const b = bb(u); return !locked(u) && !hidden(u) && !veil(u) && !(b.w > W * .97 && b.h > H * .97) && b.x < R.x + R.w && b.x + b.w > R.x && b.y < R.y + R.h && b.y + b.h > R.y })])].filter((u, _, l) => !l.some((o) => o != u && o.contains(u)))) })
  }
  const was = us.find((u) => S.includes(u)), u = was || us[0]
  if (add) return pick(S.includes(us[0]) ? S.filter((x) => x != us[0]) : [...S, us[0]])
  if (!was) pick(u)
  let L = S, P0 = L.map(pos), b0 = uni(L), snap = snapper(L), moved = false
  drag(e, (dx, dy, v) => {
    if (pinch) return; if (!moved && Math.hypot(dx, dy) < 4) return
    if (!moved && v.altKey) { L = S = L.map((q) => { const n = q.cloneNode(true); q.after(n); return n }) } // alt: drag a copy
    moved = true; let x = dx / scale, y = dy / scale; if (v.shiftKey) Math.abs(x) > Math.abs(y) ? y = 0 : x = 0
    const s = v.altKey ? { dx: 0, dy: 0, g: [] } : snap({ ...b0, x: b0.x + x, y: b0.y + y }); if (!(v.shiftKey && !x)) x += s.dx; if (!(v.shiftKey && !y)) y += s.dy
    L.forEach((q, i) => move(q, P0[i][0] + x, P0[i][1] + y)); guides(s.g); frame()
  }, () => { guides(); if (moved) { commit('הזזה'); side() } else if (was && us.length > 1 && S.length == 1) pick(us[(us.indexOf(was) + 1) % us.length]) })
}
// double click: type on the picture itself, or move a photo inside its frame
function dbl(e) {
  const us = under(e), u = us.find((q) => text(q).trim() && !isSvg(q)) || us.find((q) => pic(q) && q.tagName != 'IMG')
  if (!u) return; pick(u); if (text(u).trim()) startEdit(u); else { tool = MOB.matches ? 'props' : tool; say('גררו את המחוונים של "תמונה" כדי למקם אותה בתוך המסגרת'); $('d-photo')?.scrollIntoView({ block: 'start' }) }
}
function startEdit(u) {
  editing = u; u.setAttribute('contenteditable', 'plaintext-only'); if (!u.isContentEditable) u.setAttribute('contenteditable', 'true'); if (!/^pre/.test(getComputedStyle(u).whiteSpace)) u.style.whiteSpace = 'pre-wrap'
  frame(); u.focus(); const g = document.createRange(); g.selectNodeContents(u); const s = getSelection(); s.removeAllRanges(); s.addRange(g)
  u.oninput = () => { if ($('tx')) $('tx').value = u.innerText }; u.onpaste = (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')) }
}
function stopEdit() { const u = editing; if (!u) return; editing = null; u.oninput = u.onpaste = null; u.removeAttribute('contenteditable'); u.blur(); getSelection().removeAllRanges(); u.querySelectorAll('br').forEach((b) => b.replaceWith('\n')); if (!u.textContent.trim()) u.remove(); commit('עריכת טקסט'); frame(); side() }
// the eight handles: a corner scales with the opposite corner in place, a side changes the width or the height
function handle(e, k) {
  e.preventDefault(); e.stopPropagation(); const u = one(); if (!u) return; const r = u.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; orig(u)
  if (k == 'ro') { const a0 = Math.atan2(e.clientY - cy, e.clientX - cx), r0 = rot(u); return drag(e, (_, __, v) => { let a = r0 + (Math.atan2(v.clientY - cy, v.clientX - cx) - a0) * 180 / Math.PI; a = ((a + 540) % 360) - 180; if (v.shiftKey) a = Math.round(a / 15) * 15; else [0, 90, -90, 180, -180].forEach((q) => { if (Math.abs(a - q) < 3) a = q }); u.style.rotate = a.toFixed(1) + 'deg'; frame(); say(Math.round(a) + '°') }, () => { mark(); commit('סיבוב'); side() }) }
  const b0 = bb(u), s0 = sc(u), R = /e/.test(k), L = /w/.test(k), T = /n/.test(k), B = /s/.test(k), keep = () => { const b = bb(u); nudge(u, R ? b0.x - b.x : L ? b0.x + b0.w - b.x - b.w : 0, B ? b0.y - b.y : T ? b0.y + b0.h - b.y - b.h : 0) }
  if (k.length == 2) return drag(e, (dx, dy) => { const w = b0.w + (R ? dx : -dx) / scale, h = b0.h + (B ? dy : -dy) / scale; u.style.scale = Math.max(.04, s0 * Math.max(w / b0.w, h / b0.h)).toFixed(4); keep(); frame() }, () => { commit('שינוי גודל'); side() })
  const w0 = u.clientWidth - num(getComputedStyle(u).paddingLeft) - num(getComputedStyle(u).paddingRight), h0 = u.clientHeight - num(getComputedStyle(u).paddingTop) - num(getComputedStyle(u).paddingBottom), tx = text(u).trim()
  drag(e, (dx, dy) => { if (R || L) { u.style.width = Math.max(8, w0 + (R ? dx : -dx) / scale / s0) + 'px'; if (tx) u.style.whiteSpace = 'pre-wrap' } else u.style.height = Math.max(4, h0 + (B ? dy : -dy) / scale / s0) + 'px'; keep(); frame() }, () => { commit('שינוי גודל'); side() })
}
function align(k) {
  const g = S.length > 1 ? uni(S) : { x: 80, y: 80, w: W - 160, h: H - 160 }, c = S.length > 1 ? g : { x: 0, y: 0, w: W, h: H }
  S.forEach((u) => { const b = bb(u); if (k == 'l') nudge(u, g.x - b.x, 0); if (k == 'r') nudge(u, g.x + g.w - b.x - b.w, 0); if (k == 'c') nudge(u, c.x + c.w / 2 - b.x - b.w / 2, 0); if (k == 't') nudge(u, 0, g.y - b.y); if (k == 'b') nudge(u, 0, g.y + g.h - b.y - b.h); if (k == 'm') nudge(u, 0, c.y + c.h / 2 - b.y - b.h / 2) })
  if (k == 'dx' || k == 'dy') { const x = k == 'dx', l = S.map((u) => [u, bb(u)]).sort((a, b) => x ? a[1].x - b[1].x : a[1].y - b[1].y), z = (b) => x ? b.w : b.h, gap = ((x ? g.w : g.h) - l.reduce((n, q) => n + z(q[1]), 0)) / (l.length - 1); let p = x ? g.x : g.y; l.forEach(([u, b]) => { x ? nudge(u, p - b.x, 0) : nudge(u, 0, p - b.y); p += z(b) + gap }) }
  commit('יישור'); frame(); side()
}
function order(k) { // 1 forward, -1 back, 9 front, -9 bottom
  S.forEach((u) => { const p = u.parentNode, root = isSvg(u) && p.parentNode == $('cv') ? p : null
    if (Math.abs(k) == 9) { const x = root && root.children.length == 1 ? root : u, q = x.parentNode; k > 0 ? q.append(x) : q.prepend(x) }
    else { const s = k > 0 ? u.nextElementSibling : u.previousElementSibling; if (s) k > 0 ? s.after(u) : s.before(u); else if (root) { const q = k > 0 ? root.nextElementSibling : root.previousElementSibling; if (q) k > 0 ? q.after(root) : q.before(root) } } }); commit('סדר שכבות'); frame(); side()
}
function del() { if (!S.length) return; S.forEach((u) => u.remove()); S = []; commit('מחיקה'); frame(); side() }
function dup() { S = S.map((u) => { const n = u.cloneNode(true); u.after(n); nudge(n, 40, 40); return n }); commit('שכפול'); frame(); side() }
const outer = (u) => isSvg(u) ? `<svg style="position:absolute;left:0;top:0;pointer-events:none" width="1080" height="1350" viewBox="0 0 1080 1350">${u.outerHTML}</svg>` : u.outerHTML
function add(html, l = 'הוספה') { const t = document.createElement('template'); t.innerHTML = html; const N = [...t.content.children]; if (cur.afik) N.forEach((n) => { n.style.fontFamily = 'Rubik' }); $('cv').append(...N); S = N.map((n) => n.tagName.toLowerCase() == 'svg' ? [...n.children].find((c) => !/^(defs|clipPath)$/.test(c.tagName)) : n); commit(l); if (MOB.matches) { tool = 'props'; draw() } frame(); side() }
const cssOf = ['fontSize', 'fontWeight', 'letterSpacing', 'lineHeight', 'color', 'backgroundColor', 'padding', 'borderRadius', 'textShadow', 'webkitTextStroke', 'boxShadow', 'outline', 'opacity', 'filter', 'textAlign']

// ---------- fields
const hex = (c) => { const m = String(c).match(/^rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)(?:[, /]+([\d.]+))?/); return m ? (m[4] === '0' ? '' : '#' + m.slice(1, 4).map((x) => (+x).toString(16).padStart(2, '0')).join('')) : /^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7).toLowerCase() : '' }
const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`
const sw = (id, label, val, none) => { const v = hex(val); return `<h3>${label}</h3><div class="sws" data-sw="${id}">${none ? `<button class="nn" data-c="" aria-label="${label}: בלי" title="בלי" aria-pressed="${!v}"></button>` : ''}${PAL.map(hue).map((c, i) => `<button style="background:${c}" data-c="${c}" title="${cur.afik ? c : PN[i]}" aria-label="${label}: ${cur.afik ? c : PN[i]}" aria-pressed="${v == c}"></button>`).join('')}<input type="color" value="${v || '#07293a'}" aria-label="${label}: צבע חופשי" title="צבע חופשי"></div>` }
function bindSw(root, id, fn, l = 'צבע') { const b = root.querySelector(`[data-sw="${id}"]`); if (!b) return; const on = (c) => b.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.c == c)); b.querySelectorAll('button').forEach((x) => { x.onclick = () => { fn(x.dataset.c); on(x.dataset.c); commit(l); frame() } }); const i = b.querySelector('input'); i.oninput = () => { fn(i.value); on(i.value) }; i.onchange = () => { fn(i.value); commit(l) } }
const rng = (id, label, min, max, st, v) => `<div class="f"><label for="${id}">${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${st}" value="${v}"><input type="number" id="${id}-n" step="${st}" value="${v}" aria-label="${label}, מספר"></div>`
function bindR(id, fn, l) { const i = $(id), n = $(id + '-n'); if (!i) return; i.oninput = () => { n.value = i.value; fn(+i.value); frame() }; i.onchange = () => commit(l || 'שינוי'); n.onchange = () => { if (n.value === '') return; i.value = n.value; fn(+n.value); frame(); commit(l || 'שינוי') }; i.ondblclick = () => { const d = i.dataset.d; if (d != null) { i.value = n.value = d; fn(+d); frame(); commit(l) } } }
const sec = (k, t, h) => `<details id="d-${k}" data-d="${k}" ${openD[k] ? 'open' : ''}><summary>${t}</summary>${h}</details>`

// ---------- the picture adjustments live in one filter string
const FL = [['br', 'brightness', 'בהירות', 0, 200, 100], ['co', 'contrast', 'ניגודיות', 0, 200, 100], ['sa', 'saturate', 'רוויה', 0, 250, 100], ['wa', 'sepia', 'חמימות', 0, 100, 0], ['hu', 'hue-rotate', 'גוון', -180, 180, 0], ['gr', 'grayscale', 'שחור לבן', 0, 100, 0], ['bl', 'blur', 'טשטוש', 0, 30, 0]]
const PRE = [['מקורי', ''], ['חד', 'contrast(1.14) saturate(1.12)'], ['חמים', 'sepia(.22) saturate(1.2) brightness(1.04)'], ['קריר', 'saturate(.9) hue-rotate(10deg) brightness(1.03)'], ['קולנועי', 'contrast(1.18) saturate(.82) brightness(.94)'], ['בהיר', 'brightness(1.16) contrast(.95)'], ['דרמטי', 'contrast(1.38) brightness(.86) saturate(1.05)'], ['דהוי', 'contrast(.86) saturate(.72) brightness(1.08)'], ['שחור לבן', 'grayscale(1) contrast(1.12)'], ['עיתון', 'grayscale(1) contrast(1.6) brightness(1.08)'], ['וינטג׳', 'sepia(.45) contrast(.94) brightness(1.03)'], ['לילה', 'brightness(.62) saturate(.8) contrast(1.1)']]
const fval = (f, n, d) => { const m = String(f).match(new RegExp(n + '\\((-?[\\d.]+)(%|deg|px)?')); return m ? Math.round(n == 'hue-rotate' || n == 'blur' ? +m[1] : m[2] == '%' ? +m[1] : m[1] * 100) : d }
const fset = (u, n, v, d) => { const rest = u.style.filter.replace(new RegExp(n + '\\([^)]*\\)'), '').trim(); u.style.filter = (rest + (v == d ? '' : ` ${n}(${n == 'hue-rotate' ? v + 'deg' : n == 'blur' ? v + 'px' : v / 100})`)).trim() }
const srcOf = (u) => u.tagName == 'IMG' ? u.src : (u.style.backgroundImage.match(/url\("?([^")]+)/) || [])[1]
const tintOf = (u) => { const m = u.style.backgroundImage.match(/^linear-gradient\((rgba?\([^)]*\))/); return m ? [hex(m[1]), Math.round(100 * (+(m[1].match(/[,/ ]([\d.]+)\)$/) || [])[1] || 1))] : ['', 45] }
const setTint = (u, c, a) => { const s = srcOf(u), q = `rgba(${[1, 3, 5].map((i) => parseInt((c || '#000000').slice(i, i + 2), 16)).join(',')},${a / 100})`; u.style.backgroundImage = (c ? `linear-gradient(${q},${q}),` : '') + `url("${s}")` }
function setPhoto(u, x) { if (u.tagName == 'IMG') u.src = x; else { const [c, a] = tintOf(u); u.style.backgroundImage = `url("${x}")`; if (c) setTint(u, c, a); u.style.backgroundSize = 'cover'; delete u.dataset.z } commit('החלפת תמונה'); frame(); side() }

// ---------- the properties of the selection
const SHP = ['none', '0 10px 30px rgba(7,41,58,.35)', '0 26px 60px rgba(7,41,58,.5)', '14px 14px 0 #07293a', '14px 14px 0 #a90b0c'], TSH = ['none', '0 4px 18px rgba(7,41,58,.55)', '8px 8px 0 #a90b0c', '8px 8px 0 #07293a', '0 0 34px rgba(247,248,250,.8)'], SHN = ['בלי', 'רך', 'עמוק', 'קשיח כהה', 'קשיח אדום'], TSN = ['בלי', 'רך', 'קשיח אדום', 'קשיח כהה', 'זוהר']
const MASK = [['מלבן', '0', ''], ['מעוגל', '48px', ''], ['עיגול', '50%', ''], ['קשת', '999px 999px 0 0', ''], ['עלה', '0 220px 0 220px', ''], ['אלכסון', '0', 'polygon(0 0,100% 0,100% 86%,0 100%)'], ['בית', '0', 'polygon(50% 0,100% 24%,100% 100%,0 100%,0 24%)'], ['משושה', '0', 'polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)']]
function side() { pSel(); pLay() }
function pSel() {
  const s = $('pn'); if (!s) return; const top = s.scrollTop, u = one()
  if (!S.length) {
    s.innerHTML = `<h2>הפוסט</h2><p class="hint">לחצו על כל חלק בפוסט כדי לערוך אותו. לחיצה כפולה על טקסט: כתיבה ישר על התמונה.</p>${sw('bg', 'צבע הרקע', $('cv').style.background)}<h3>מהיר</h3><div class="r"><button class="b" data-go="design">עיצוב מחדש</button><button class="b" data-go="photos">תמונה אחרת</button><button class="b" data-go="colors">החלפת צבעים</button><button class="b" data-go="check">בדיקה</button></div>${cur.source ? '<h3>חזרה</h3><div class="r"><button class="b" id="rst">לעיצוב המקורי</button></div>' : ''}`
    bindSw(s, 'bg', (c) => { $('cv').style.background = c }, 'צבע רקע'); s.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { tool = b.dataset.go; draw() } })
    if ($('rst')) $('rst').onclick = () => { const o = cur.source; hist = hist.slice(0, hi + 1); hist.push({ html: o.html, bg: o.bg, l: 'העיצוב המקורי' }); hi = hist.length - 1; paint(); mark() }
    return
  }
  const al = `<div class="r">${[['r', 'ar', 'ימין'], ['c', 'ac', 'מרכז'], ['l', 'al', 'שמאל'], ['t', 'at', 'למעלה'], ['m', 'am', 'אמצע'], ['b', 'ab', 'למטה']].map(([k, i, l]) => `<button class="ib" data-al="${k}" aria-label="יישור ל${l}" title="${l}">${ic(i)}</button>`).join('')}${S.length > 2 ? '<button class="b" data-al="dx">רווח שווה לרוחב</button><button class="b" data-al="dy">רווח שווה לגובה</button>' : ''}</div>`
  if (!u) {
    s.innerHTML = `<h2>${S.length} שכבות</h2><p class="hint">גוררים את כולן יחד, מיישרים או מוחקים.</p>${al}${rng('op', 'אטימות', 0, 100, 1, 100)}${S.every((q) => text(q).trim()) ? sw('co', 'צבע הטקסט', '') : ''}<div class="r" style="margin-top:12px"><button class="b" id="du">שכפול</button><button class="b no" id="de">מחיקה</button></div>`
    bindR('op', (v) => S.forEach((q) => { q.style.opacity = v / 100 }), 'אטימות'); bindSw(s, 'co', (c) => S.forEach((q) => txc(q, c))); $('du').onclick = dup; $('de').onclick = del
  } else {
    const cs = getComputedStyle(u), tx = text(u), P = pic(u), V = veil(u), g = isSvg(u), im = u.tagName == 'IMG', box = !g && !im, T = !!tx.trim(), b = bb(u), k = sc(u), sz = (g ? parseFloat(u.getAttribute('font-size')) || parseFloat(cs.fontSize) : parseFloat(cs.fontSize)) * k
    const has = (a) => { const e = [u, ...u.querySelectorAll('*')].find((x) => x.getAttribute(a) && x.getAttribute(a) != 'none'); return e ? e.getAttribute(a) : '' }, bp = (u.style.backgroundPosition || '50% 50%').split(' '), [tc, ta] = P && !im ? tintOf(u) : ['', 45], st = num(cs.webkitTextStrokeWidth), ol = num(u.style.outline.match(/([\d.]+)px/)?.[1])
    s.innerHTML = `<div class="r" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:150px">${esc(T ? 'טקסט' : kindOf(u))}</h2><span>${ib('cp', 'paint', look ? 'הדבקת הסגנון שהועתק' : 'העתקת הסגנון', look ? 'aria-pressed="true"' : '')}${ib('du', 'copy', 'שכפול')}${ib('de', 'trash', 'מחיקה')}</span></div>
    ${T ? `<textarea id="tx" aria-label="הטקסט" rows="${clamp(tx.split('\n').length, 2, 5)}">${esc(tx)}</textarea>${svc.sample ? '<div class="r" style="margin-top:6px"><button class="b" id="ai">ניסוח אחר עם Claude</button></div><div id="aio" class="hs"></div>' : ''}` + sec('text', 'סגנון הטקסט', `<div class="seg">${[[300, 'דק'], [400, 'רגיל'], [700, 'עבה']].map(([w, l]) => `<button data-w="${w}" aria-pressed="${cs.fontWeight == w}" style="font-weight:${w}">${l}</button>`).join('')}</div>${g ? '' : `<div class="seg" style="margin-top:6px">${[['right', 'tr', 'ימין'], ['center', 'tc', 'מרכז'], ['left', 'tl', 'שמאל']].map(([w, i, l]) => `<button data-ta="${w}" aria-label="יישור הטקסט ל${l}" aria-pressed="${cs.textAlign == w || (cs.textAlign == 'start' && w == 'right')}">${ic(i)}</button>`).join('')}</div>`}
      ${rng('fs', 'גודל', 12, 500, 1, Math.round(sz))}${g ? '' : rng('lh', 'בין שורות', .7, 2, .02, (parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) || 1.2).toFixed(2)) + rng('ls', 'בין אותיות', -10, 40, .5, num(cs.letterSpacing))}
      ${sw('co', 'צבע', g ? has('fill') : cs.color)}${g ? '' : sw('tb', 'רקע מאחורי הטקסט', cs.backgroundColor, 1) + rng('pd', 'ריפוד', 0, 120, 1, num(cs.paddingRight)) + rng('ra', 'פינות', 0, 120, 1, num(cs.borderTopLeftRadius))}`) + (g ? '' : sec('tfx', 'צל וקו מתאר', `<div class="r">${TSN.map((n, i) => `<button class="b" data-ts="${i}">${n}</button>`).join('')}</div>${rng('sk', 'קו מתאר', 0, 20, .5, st)}${sw('sc', 'צבע הקו', cs.webkitTextStrokeColor)}<div class="r" style="margin-top:8px"><button class="b" id="hol">טקסט חלול</button></div>`)) : ''}
    ${P ? sec('photo', im ? 'לוגו' : 'תמונה', `<div class="r"><button class="b" id="ri">${im ? 'לוגו אחר' : 'החלפת תמונה'}</button>${im ? '' : '<button class="b" id="au">שיפור אוטומטי</button>'}${ib('fx', 'flipx', 'היפוך לרוחב')}${ib('fy', 'flipy', 'היפוך לגובה')}</div>${im ? '' : rng('iz', 'זום', 100, 400, 1, u.dataset.z || 100) + rng('ix', 'ימינה שמאלה', 0, 100, 1, Math.round(num(bp[0], 0, 50))) + rng('iy', 'למעלה למטה', 0, 100, 1, Math.round(num(bp[1], 0, 50)))}`) + (im ? '' : sec('pre', 'פילטרים', `<div class="pre">${PRE.map(([n, f], i) => `<button data-pf="${i}" aria-pressed="${u.style.filter == f}"><i style="background-image:url('${thumb(srcOf(u))}');filter:${f || 'none'}"></i>${n}</button>`).join('')}</div>`) + sec('adj', 'אור וצבע', FL.map(([id, n, l, a, z, d]) => rng('f-' + id, l, a, z, 1, fval(u.style.filter, n, d))).join('')) + sec('tint', 'שכבת צבע על התמונה', sw('ti', 'צבע', tc, 1) + rng('tia', 'עוצמה', 0, 100, 1, ta)) + sec('mask', 'צורת המסגרת', `<div class="r">${MASK.map(([n], i) => `<button class="b" data-mk="${i}">${n}</button>`).join('')}</div>${rng('ra', 'פינות', 0, 540, 2, num(cs.borderTopLeftRadius))}`)) : ''}
    ${!T && !P && !V && box ? sec('box', 'מילוי', sw('fi', 'צבע', cs.backgroundColor) + rng('ra', 'פינות', 0, 540, 2, num(cs.borderTopLeftRadius))) : ''}
    ${V ? sec('box', 'הצללה', sw('vg', 'צבע', (u.style.backgroundImage.match(/rgba?\([^)]*[1-9][^)]*\)|#[0-9a-f]{6}/i) || [''])[0]) + '<div class="r" style="margin-top:8px"><button class="b" data-vd="to top">מלמטה</button><button class="b" data-vd="to bottom">מלמעלה</button><button class="b" data-vd="to left">מימין</button><button class="b" data-vd="to right">משמאל</button></div>') : ''}
    ${g && !T ? sec('box', 'צבע וקו', (has('fill') ? sw('sf', 'מילוי', has('fill')) : '') + (has('stroke') ? sw('ss', 'קו', has('stroke')) + rng('skw', 'עובי הקו', 1, 80, 1, parseFloat(has('stroke-width')) || 4) : '')) : ''}
    ${sec('pos', 'מיקום וגודל', `${al}<div class="xy" style="margin:8px 0">${[['X', b.x], ['Y', b.y], ['רוחב', b.w], ['גובה', b.h]].map(([l, v], i) => `<label>${l}<input type="number" data-xy="${i}" value="${Math.round(v)}"></label>`).join('')}</div>${rng('rt', 'סיבוב', -180, 180, 1, Math.round(rot(u)))}`)}
    ${sec('fx', 'אפקטים', `${rng('op', 'אטימות', 0, 100, 1, Math.round(cs.opacity * 100))}${g ? '' : `${rng('blr', 'טשטוש', 0, 40, 1, fval(u.style.filter, 'blur', 0))}<h3>צל</h3><div class="r">${SHN.map((n, i) => `<button class="b" data-sh="${i}">${n}</button>`).join('')}</div>${rng('ol', 'מסגרת', 0, 40, 1, ol)}${sw('oc', 'צבע המסגרת', cs.outlineColor)}`}`)}
    ${sec('ord', 'סדר', `<div class="r"><button class="b" data-o="9">לחזית</button><button class="b" data-o="1">קדימה</button><button class="b" data-o="-1">אחורה</button><button class="b" data-o="-9">לרקע</button></div>`)}`
    $('du').onclick = dup; $('de').onclick = del
    $('cp').onclick = () => { if (look && look.from != u) { cssOf.forEach((p) => { if (look[p] != null && !(g || (!T && /font|letter|line|color|text/i.test(p)))) u.style[p] = look[p] }); if (g && look.color) u.setAttribute('fill', look.color); look = null; commit('הדבקת סגנון'); say('הסגנון הודבק') } else if (look) { look = null; say('') } else { look = { from: u }; cssOf.forEach((p) => { look[p] = cs[p] }); say('בחרו שכבה ולחצו שוב על המברשת') } side(); frame() }
    if (T) {
      $('tx').oninput = () => { u.textContent = $('tx').value; if (!g && !/^pre/.test(getComputedStyle(u).whiteSpace)) u.style.whiteSpace = 'pre-wrap'; frame() }; $('tx').onchange = () => commit('עריכת טקסט')
      s.querySelectorAll('[data-w]').forEach((q) => { q.onclick = () => { g ? u.setAttribute('font-weight', q.dataset.w) : u.style.fontWeight = q.dataset.w; commit('משקל'); side(); frame() } }); s.querySelectorAll('[data-ta]').forEach((q) => { q.onclick = () => { u.style.textAlign = q.dataset.ta; commit('יישור טקסט'); side(); frame() } })
      bindR('fs', (v) => { g ? u.setAttribute('font-size', v / k) : u.style.fontSize = v / k + 'px' }, 'גודל טקסט'); bindR('lh', (v) => { u.style.lineHeight = v }, 'מרווח שורות'); bindR('ls', (v) => { u.style.letterSpacing = v + 'px' }, 'מרווח אותיות')
      bindSw(s, 'co', (c) => txc(u, c), 'צבע טקסט'); bindSw(s, 'tb', (c) => { u.style.backgroundColor = c || 'transparent'; if (c && !num(cs.paddingRight)) u.style.padding = '6px 24px' }, 'רקע טקסט'); bindR('pd', (v) => { u.style.padding = `${Math.round(v / 3)}px ${v}px` }, 'ריפוד')
      s.querySelectorAll('[data-ts]').forEach((q) => { q.onclick = () => { u.style.textShadow = TSH[q.dataset.ts]; commit('צל') } }); bindR('sk', (v) => { u.style.webkitTextStroke = v ? `${v}px ${hex(cs.webkitTextStrokeColor) || '#07293a'}` : '0'; u.style.paintOrder = 'stroke fill' }, 'קו מתאר'); bindSw(s, 'sc', (c) => { u.style.webkitTextStroke = `${st || 4}px ${c}`; u.style.paintOrder = 'stroke fill' }, 'קו מתאר')
      if ($('hol')) $('hol').onclick = () => { u.style.webkitTextStroke = `3px ${hex(cs.color) || '#07293a'}`; u.style.webkitTextFillColor = u.style.webkitTextFillColor == 'transparent' ? '' : 'transparent'; commit('טקסט חלול') }
      if ($('ai')) $('ai').onclick = () => reword(u, tx)
    }
    if (P) {
      $('ri').onclick = () => { if (im) { u.src = /lw\.png/.test(u.src) ? 'i/ld.png' : 'i/lw.png'; u.setAttribute('src', /lw/.test(u.src) ? 'i/lw.png' : 'i/ld.png'); commit('לוגו'); return } tool = 'photos'; draw() }
      const flip = (i) => { const m = (u.style.transform.match(/scale\((-?1), ?(-?1)\)/) || [0, 1, 1]).slice(1).map(Number); m[i] *= -1; u.style.transform = m[0] == 1 && m[1] == 1 ? '' : `scale(${m[0]}, ${m[1]})`; commit('היפוך'); frame() }; $('fx').onclick = () => flip(0); $('fy').onclick = () => flip(1)
      if (!im) {
        let nat = null; const i = new Image(); i.onload = () => { nat = i.width / i.height }; i.src = srcOf(u)
        bindR('iz', (v) => { if (!nat) return; const w = u.offsetWidth, h = u.offsetHeight; u.style.backgroundSize = `${Math.round(Math.max(w, h * nat) * v / 100)}px auto`; u.dataset.z = v }, 'זום תמונה'); const p2 = () => { u.style.backgroundPosition = `${$('ix').value}% ${$('iy').value}%` }; bindR('ix', p2, 'מיקום תמונה'); bindR('iy', p2, 'מיקום תמונה')
        $('au').onclick = () => { u.style.filter = 'brightness(1.05) contrast(1.08) saturate(1.12)'; commit('שיפור אוטומטי'); side() }
        s.querySelectorAll('[data-pf]').forEach((q) => { q.onclick = () => { u.style.filter = PRE[q.dataset.pf][1]; commit('פילטר: ' + PRE[q.dataset.pf][0]); side() } }); FL.forEach(([id, n, l, , , d]) => { const e = $('f-' + id); e.dataset.d = d; e.title = 'לחיצה כפולה מאפסת'; bindR('f-' + id, (v) => fset(u, n, v, d), l) })
        let c0 = tc; bindSw(s, 'ti', (c) => { c0 = c; setTint(u, c, +$('tia').value) }, 'שכבת צבע'); bindR('tia', (v) => setTint(u, c0, v), 'שכבת צבע'); s.querySelectorAll('[data-mk]').forEach((q) => { q.onclick = () => { const m = MASK[q.dataset.mk]; u.style.borderRadius = m[1]; u.style.clipPath = m[2]; commit('צורת מסגרת') } })
      }
    }
    bindSw(s, 'fi', (c) => { u.style.backgroundColor = c }, 'מילוי'); bindR('ra', (v) => { u.style.borderRadius = v + 'px' }, 'פינות')
    if (V) { const vg = (c, d) => { const q = c || hex((u.style.backgroundImage.match(/rgba?\([^)]*[1-9][^)]*\)/) || [])[0]) || '#07293a', a = `rgba(${[1, 3, 5].map((i) => parseInt(q.slice(i, i + 2), 16)).join(',')}`; u.style.backgroundImage = `linear-gradient(${d || 'to top'},${a},.92),${a},0))` }; bindSw(s, 'vg', (c) => vg(c), 'הצללה'); s.querySelectorAll('[data-vd]').forEach((q) => { q.onclick = () => { vg('', q.dataset.vd); commit('הצללה') } }) }
    const setA = (a) => (c) => [u, ...u.querySelectorAll('*')].forEach((x) => { if (x.getAttribute(a) && x.getAttribute(a) != 'none') x.setAttribute(a, c) }); bindSw(s, 'sf', setA('fill')); bindSw(s, 'ss', setA('stroke')); bindR('skw', setA('stroke-width'), 'עובי קו')
    bindR('rt', (v) => { orig(u); u.style.rotate = v + 'deg' }, 'סיבוב'); bindR('op', (v) => { u.style.opacity = v / 100 }, 'אטימות'); bindR('blr', (v) => fset(u, 'blur', v, 0), 'טשטוש')
    s.querySelectorAll('[data-sh]').forEach((q) => { q.onclick = () => { u.style.boxShadow = SHP[q.dataset.sh]; commit('צל') } }); let oc = hex(cs.outlineColor) || '#f7f8fa'; bindR('ol', (v) => { u.style.outline = v ? `${v}px solid ${oc}` : 'none' }, 'מסגרת'); bindSw(s, 'oc', (c) => { oc = c; u.style.outline = `${+$('ol').value || 8}px solid ${c}` }, 'מסגרת')
    s.querySelectorAll('[data-xy]').forEach((q) => { q.onchange = () => { const v = +q.value, i = +q.dataset.xy, n = bb(u); orig(u); if (i == 0) nudge(u, v - n.x, 0); else if (i == 1) nudge(u, 0, v - n.y); else if (v > 0) { if (box && !T) { i == 2 ? u.style.width = v / k + 'px' : u.style.height = v / k + 'px' } else if (box && i == 2) { u.style.width = Math.max(20, v / k - num(cs.paddingLeft) * 2) + 'px'; u.style.whiteSpace = 'pre-wrap' } else u.style.scale = k * v / (i == 2 ? n.w : n.h) } commit('מיקום וגודל'); frame(); side() } })
    s.querySelectorAll('[data-o]').forEach((q) => { q.onclick = () => order(+q.dataset.o) })
  }
  s.querySelectorAll('[data-al]').forEach((q) => { q.onclick = () => align(q.dataset.al) }); s.querySelectorAll('details').forEach((d) => { d.ontoggle = () => { openD[d.dataset.d] = d.open } }); s.scrollTop = top
}
const txc = (u, c) => { if (isSvg(u)) u.setAttribute('fill', c); else { if (/url\(/.test(u.style.backgroundImage)) { u.style.background = 'none'; u.style.webkitBackgroundClip = 'border-box' } u.style.color = c; u.querySelectorAll('span').forEach((x) => { x.style.color = c }) } }
async function reword(u, tx) {
  const o = $('aio'); $('ai').disabled = true; o.textContent = 'Claude כותב…'
  try { const r = await svc.sample.json(`אתה קופירייטר של חברת בנייה ישראלית. כתוב 4 ניסוחים אחרים בעברית לטקסט הזה מתוך פוסט, באורך דומה, חדים וטבעיים, בלי מקפים, בלי סימני קריאה, בלי עובדות או מספרים שלא מופיעים בו.\nהכותרת של הפוסט: ${C.head}\nהטקסט: """${tx}"""\nהחזר JSON בלבד: {"options":["..."]}`); if (one() != u) return; o.innerHTML = (r.options || []).slice(0, 5).map((t) => `<button>${esc(t)}</button>`).join(''); o.querySelectorAll('button').forEach((b) => { b.onclick = () => { u.textContent = b.textContent; commit('ניסוח אחר'); frame(); if ($('tx')) $('tx').value = b.textContent } }) } catch (e) { o.textContent = 'לא הצלחתי לקבל ניסוחים. נסו שוב.' }
  if ($('ai')) $('ai').disabled = false
}
function pLay() {
  const s = $('ly'); if (!s) return; const top = s.scrollTop, L = layers().reverse()
  s.innerHTML = `<h3 style="margin:2px 6px 6px">שכבות</h3>` + L.map((u, i) => { const k = kindOf(u), src = pic(u) && srcOf(u); return `<div class="lr${S.includes(u) ? ' on' : ''}${hidden(u) ? ' off' : ''}" data-i="${i}"><span class="ib g" title="גרירה לשינוי הסדר">${ic('grip')}</span><em ${src ? `style="background-image:url('${thumb(src)}')"` : ''}>${src ? '' : k == 'T' ? 'א' : ''}</em><button data-l="${i}" title="לחיצה כפולה: שינוי שם">${esc(nameOf(u))}</button><button class="ib" data-lk="${i}" ${locked(u) ? 'data-on' : ''} aria-label="${locked(u) ? 'שחרור' : 'נעילה'}">${ic(locked(u) ? 'lock' : 'open')}</button><button class="ib" data-hd="${i}" ${hidden(u) ? 'data-on' : ''} aria-label="${hidden(u) ? 'הצגה' : 'הסתרה'}">${ic(hidden(u) ? 'eyex' : 'eye')}</button></div>` }).join('')
  s.querySelectorAll('[data-l]').forEach((b) => { const u = L[b.dataset.l]; b.onclick = (e) => { const l = e.shiftKey || e.ctrlKey || e.metaKey ? (S.includes(u) ? S.filter((x) => x != u) : [...S, u]) : [u]; S = l; frame(); pSel(); s.querySelectorAll('.lr').forEach((r) => r.classList.toggle('on', S.includes(L[r.dataset.i]))) }; b.ondblclick = () => { const i = document.createElement('input'); i.type = 'text'; i.value = nameOf(u); b.replaceWith(i); i.select(); let d = 0; const ok = (y) => { if (d) return; d = 1; if (y && i.value.trim()) u.dataset.nm = i.value.trim(); commit('שם שכבה'); pLay() }; i.onblur = () => ok(1); i.onkeydown = (e) => { if (e.key == 'Enter') ok(1); if (e.key == 'Escape') { e.stopPropagation(); ok(0) } } } })
  s.querySelectorAll('[data-lk]').forEach((b) => { b.onclick = () => { const u = L[b.dataset.lk]; if (u.dataset.lk) delete u.dataset.lk; else u.dataset.lk = '1'; commit('נעילה'); frame(); side() } }); s.querySelectorAll('[data-hd]').forEach((b) => { b.onclick = () => { const u = L[b.dataset.hd]; u.style.visibility = hidden(u) ? '' : 'hidden'; commit('הסתרה'); side() } })
  s.querySelectorAll('.g').forEach((g) => { g.onpointerdown = (e) => { e.preventDefault(); const row = g.closest('.lr'), u = L[row.dataset.i]; let t = null; drag(e, (_, __, v) => { s.querySelectorAll('.dr').forEach((r) => r.classList.remove('dr')); t = document.elementFromPoint(v.clientX, v.clientY)?.closest?.('.lr'); if (t && t != row) t.classList.add('dr') }, () => { if (!t || t == row) return pLay(); const top = (x) => { while (x.parentNode != $('cv')) x = x.parentNode; return x }, a = top(u), b = top(L[t.dataset.i]); a != b ? b.after(a) : L[t.dataset.i].parentNode == u.parentNode && L[t.dataset.i].after(u); commit('סדר שכבות'); frame(); side() }) } }); s.scrollTop = top
}
function quick() { // the small bar next to the selection
  const q = $('qk'); if (!q) return; if (!S.length || editing || MOB.matches) { q.hidden = true; return }
  if (!q.firstChild) { q.innerHTML = ib('q-t', 'text', 'עריכת הטקסט') + ib('q-p', 'image', 'החלפת התמונה') + ib('q-u', 'up', 'קדימה') + ib('q-d', 'down', 'אחורה') + ib('q-c', 'copy', 'שכפול') + ib('q-x', 'trash', 'מחיקה'); $('q-t').onclick = () => one() && startEdit(one()); $('q-p').onclick = () => { tool = 'photos'; draw() }; $('q-u').onclick = () => order(1); $('q-d').onclick = () => order(-1); $('q-c').onclick = dup; $('q-x').onclick = del }
  const u = one(); $('q-t').hidden = !(u && text(u).trim() && !isSvg(u)); $('q-p').hidden = !(u && pic(u) && u.tagName != 'IMG'); $('q-t').style.display = $('q-t').hidden ? 'none' : ''; $('q-p').style.display = $('q-p').hidden ? 'none' : ''
  q.hidden = false; const r = uni(S), g = $('sg'), y = now.y + (r.y + r.h) * scale + 12; q.style.left = clamp(now.x + (r.x + r.w / 2) * scale - q.offsetWidth / 2, 8, g.clientWidth - q.offsetWidth - 8) + 'px'; q.style.top = clamp(y, 8, g.clientHeight - 104) + 'px'
}

// ---------- the drawers
function draw() {
  const e = $('ed'), d = $('dr'); e.classList.toggle('nodraw', !tool || (!MOB.matches && (tool == 'props' || tool == 'layers'))); e.classList.toggle('mp', tool == 'props'); e.classList.toggle('ml', tool == 'layers')
  e.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tool == tool)); if (io) io.disconnect()
  const f = { design: dDesign, text: dText, photos: dPhotos, shapes: dShapes, colors: dColors, hist: dHist, check: dCheck }[tool]; if (f) { const k = d.dataset.k == tool ? d.scrollTop : 0; f(d); d.dataset.k = tool; d.scrollTop = k } requestAnimationFrame(fit)
}
const D = () => window.stackDesigns || { list: [], cats: [], themes: {} }
const mainPhoto = () => { const l = layers().filter((u) => pic(u) && u.tagName != 'IMG').map((u) => [u, bb(u)]).sort((a, b) => b[1].w * b[1].h - a[1].w * a[1].h); return l[0] ? srcOf(l[0][0]) : '' }
const content = () => ({ ...C, items: (C.items || []).filter(Boolean), photo: C.photo || mainPhoto() || '', photo2: C.photo2 || '' })
let io = null
function dDesign(d) {
  const A = D(), has = !!content().photo, l = A.list.filter((x) => !F.cat || x.cat == F.cat)
  d.innerHTML = `<h2>עיצוב מחדש</h2><p class="hint">הטקסט והתמונה של הפוסט בתוך ${A.list.length} עיצובים. לחיצה מחליפה, וביטול מחזיר.</p>
  <details data-d="cnt" ${openD.cnt ? 'open' : ''} style="margin-top:0"><summary>המילים שנכנסות לעיצוב</summary>${[['head', 'כותרת', 2], ['sub', 'שורת משנה', 2], ['cta', 'קריאה לפעולה', 1], ['eyebrow', 'תווית', 1]].map(([k, n, r]) => `<h3>${n}</h3><textarea data-c="${k}" rows="${r}">${esc(C[k])}</textarea>`).join('')}<h3>רשימה, שורה לכל פריט</h3><textarea data-c="items" rows="4">${esc((C.items || []).join('\n'))}</textarea></details>
  <h3>צבעים</h3><div class="ths"><button data-th="" aria-label="הצבעים של כל עיצוב" title="הצבעים של כל עיצוב" aria-pressed="${!F.th}">${['#07293a', '#f7f8fa', '#a90b0c', '#8fb6c8'].map((c) => `<i style="background:${hue(c)}"></i>`).join('')}</button>${Object.entries(A.themes).map(([k, t]) => `<button data-th="${k}" aria-label="${esc(t.name)}" title="${esc(t.name)}" aria-pressed="${F.th == k}"><i style="background:${hue(t.bg)};flex:2"></i><i style="background:${hue(t.accent)}"></i></button>`).join('')}</div>
  <select id="dcat" aria-label="סוג העיצוב" style="margin-bottom:12px"><option value="">כל הסוגים (${A.list.length})</option>${A.cats.map(([k, n]) => `<option value="${k}" ${F.cat == k ? 'selected' : ''}>${esc(n)} (${A.list.filter((x) => x.cat == k).length})</option>`).join('')}</select>${has ? '' : '<p class="hint">בפוסט הזה אין תמונה. עיצובים עם תמונה יתמלאו אחרי שתבחרו אחת ב"תמונות".</p>'}
  <div class="dz">${l.map((x) => `<button data-ds="${x.id}"><span class="mi"></span>${esc(x.name)}</button>`).join('')}</div>`
  const mk = (x) => own(x.make(content(), A.themes[F.th || x.theme] || Object.values(A.themes)[0]))
  const fill = (b) => { const x = A.list.find((q) => q.id == b.dataset.ds), m = b.firstChild; try { const o = mk(x); m.innerHTML = `<span class="p" style="--s:${m.clientWidth / W};background:${o.bg}">${small(o.html)}</span>` } catch (e) { console.warn('design', x.id, e); b.remove() } }
  io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); fill(e.target) } }), { root: d, rootMargin: '300px' }); const see = () => d.querySelectorAll('[data-ds]').forEach((b) => { b.firstChild.innerHTML = ''; io.unobserve(b); io.observe(b) }); see()
  $('dcat').onchange = (e) => { F.cat = e.target.value; draw() }; d.querySelectorAll('[data-th]').forEach((b) => { b.onclick = () => { F.th = b.dataset.th; draw() } }); d.querySelector('details').ontoggle = (e) => { openD.cnt = e.target.open }
  let t = 0; d.querySelectorAll('[data-c]').forEach((i) => { i.oninput = () => { C[i.dataset.c] = i.dataset.c == 'items' ? i.value.split('\n').map((s) => s.trim()) : i.value; clearTimeout(t); t = setTimeout(see, 350) } })
  d.querySelectorAll('[data-ds]').forEach((b) => { b.onclick = () => { const x = A.list.find((q) => q.id == b.dataset.ds), c = content(), o = mk(x); C.photo = c.photo; $('cv').innerHTML = o.html; $('cv').style.background = o.bg; S = []; commit('עיצוב: ' + x.name); frame(); side() } })
}
const small = (h) => h.replace(/\/image\/upload\/(?=v\d|kurkoos)/g, '/image/upload/w_480,q_auto,f_auto/')
const TX = [['כותרת', 'font-size:130px;line-height:1.02;font-weight:700;letter-spacing:-.02em', 'כותרת גדולה'], ['כותרת דקה', 'font-size:120px;line-height:1.05;font-weight:300;letter-spacing:-.02em', 'כותרת דקה'], ['משפט', 'font-size:46px;line-height:1.3;font-weight:400', 'משפט שמסביר\nאת הרעיון'], ['תווית', 'font-size:34px;line-height:1.2;font-weight:700;background:#a90b0c;color:#ffffff;padding:8px 24px', 'תווית'], ['כפתור', 'font-size:42px;line-height:1.2;font-weight:700;background:#105572;color:#ffffff;padding:20px 48px;border-radius:99px', 'דברו איתנו'], ['מספר ענק', 'font-size:380px;line-height:.9;font-weight:700;letter-spacing:-.04em;color:#a90b0c', '7'], ['ציטוט', 'font-size:76px;line-height:1.2;font-weight:300', '״משפט אחד\nשזוכרים״'], ['טקסט חלול', 'font-size:170px;line-height:1;font-weight:700;-webkit-text-stroke:3px #07293a;-webkit-text-fill-color:transparent', 'חלול'], ['מדבקה', 'font-size:52px;line-height:1.1;font-weight:700;background:#f7f8fa;color:#07293a;padding:16px 34px;rotate:-6deg;box-shadow:0 10px 30px rgba(7,41,58,.35)', 'חדש']]
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] }
const ink = () => { const b = hex($('cv').style.background) || '#f7f8fa'; return lum(b) < .3 ? '#f7f8fa' : '#07293a' }
function dText(d) {
  d.innerHTML = `<h2>טקסט</h2><p class="hint">לחיצה מוסיפה לפוסט. לחיצה כפולה על הטקסט: עריכה במקום.</p><div style="display:grid;gap:8px">${TX.map(([n, s, t], i) => `<button data-t="${i}" class="b ln w" style="min-height:58px;overflow:hidden"><span style="${s.replace(/font-size:\d+px/, `font-size:${i == 2 || i == 3 || i == 4 ? 18 : 27}px`).replace(/padding:[^;]+/, 'padding:4px 14px').replace(/-webkit-text-stroke:3px/, '-webkit-text-stroke:1px').replace(/#07293a transparent/, '')};white-space:nowrap">${esc(n)}</span></button>`).join('')}</div>`
  d.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { const [, s, t] = TX[b.dataset.t]; add(`<div style="position:absolute;right:80px;top:520px;text-align:right;white-space:pre;color:${ink()};${s}">${esc(t)}</div>`, 'טקסט חדש') } })
}
const thumb = (u) => String(u || '').replace('/image/upload/', '/image/upload/w_240,q_auto,f_auto/').replace(/'/g, '%27')
function dPhotos(d) {
  const mine = cur.photos || [], pr = [...new Set(mine.map((p) => p.p).filter(Boolean))], u = one(), rep = u && pic(u) && u.tagName != 'IMG', all = [...mine, ...Object.keys(IMG).map((k) => ({ u: IMG[k], n: k, p: 'מהמחסנית' }))]
  const hit = () => all.filter((p) => (!F.pr || p.p == F.pr) && (!F.q || (p.n + ' ' + p.p).includes(F.q)))
  d.innerHTML = `<h2>תמונות</h2><p class="hint">${rep ? 'לחיצה מחליפה את התמונה שנבחרה.' : 'לחיצה מוסיפה תמונה. כדי להחליף, בחרו קודם תמונה בפוסט.'}</p><button id="upl" class="b ln w">העלאה מהמכשיר</button><div style="display:grid;gap:6px;margin:8px 0 10px"><input type="search" id="pq" placeholder="חיפוש תמונה" value="${esc(F.q)}" aria-label="חיפוש תמונה"><select id="pp" aria-label="פרויקט"><option value="">כל הפרויקטים (${all.length})</option>${[...pr, 'מהמחסנית'].map((p) => `<option ${F.pr == p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div><div class="lib" id="pl"></div>`
  let n = 40; const list = () => { const h = hit(); $('pl').innerHTML = h.slice(0, n).map((p, i) => `<button data-i="${i}" title="${esc(p.n)}" aria-label="${esc(p.n)}" style="background-image:url('${thumb(p.u)}')"></button>`).join('') + (h.length > n ? `<button id="pm" class="b ln" style="aspect-ratio:auto;grid-column:1/-1;background:none">עוד ${h.length - n}</button>` : '') || '<p class="hint">לא נמצאו תמונות.</p>'; $('pl').querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => use(h[b.dataset.i].u) }); if ($('pm')) $('pm').onclick = () => { n += 60; list() } }; list()
  $('pq').oninput = () => { F.q = $('pq').value.trim(); n = 40; list() }; $('pp').onchange = () => { F.pr = $('pp').value; n = 40; list() }
  $('upl').onclick = () => { $('up').value = ''; $('up').onchange = async () => { const x = $('up').files[0]; if (!x) return; say('מעלה תמונה…'); try { use(await upload(x)); mark() } catch (e) { say(/[א-ת]/.test(e.message) ? e.message : 'ההעלאה נכשלה') } }; $('up').click() }
}
function use(x) { const u = one(); C.photo = x; if (u && pic(u) && u.tagName != 'IMG') setPhoto(u, x); else add(`<div style="position:absolute;left:140px;top:275px;width:800px;height:800px;background:url('${esc(x)}') 50% 50%/cover"></div>`, 'תמונה') }
async function upload(file) {
  const im = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
  const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', .85)); if (!svc.assets) throw new Error('העלאת תמונות לא זמינה בתצוגה הזו'); return (await svc.assets.upload(b)).url
}
const N = '#07293a', RE = '#a90b0c', TE = '#105572', LB = '#8fb6c8', box = (s) => `<div style="position:absolute;${s}"></div>`, st = (c, w) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`
const SH = [ // name, html or an svg child
  ['מלבן', box(`left:340px;top:475px;width:400px;height:400px;background:${TE}`)], ['מעוגל', box(`left:340px;top:475px;width:400px;height:400px;background:${TE};border-radius:60px`)], ['עיגול', box(`left:340px;top:475px;width:400px;height:400px;background:${RE};border-radius:50%`)], ['קשת', box(`left:340px;top:425px;width:400px;height:500px;background:${LB};border-radius:999px 999px 0 0`)], ['פס', box(`left:80px;top:660px;width:920px;height:30px;background:${RE}`)], ['קו דק', box(`left:80px;top:673px;width:920px;height:4px;background:${N}`)],
  ['טבעת', `<circle cx="540" cy="675" r="190" ${st(RE, 26)}/>`], ['משולש', `<path d="M540 470L760 860H320Z" fill="${TE}"/>`], ['כוכב', `<path d="M540 460l62 146 158 13-120 104 37 154-137-83-137 83 37-154-120-104 158-13z" fill="${RE}"/>`], ['חץ', `<path d="M820 675H280M430 525L280 675l150 150" ${st(N, 30)}/>`], ['חץ מצויר', `<path d="M800 480C520 470 340 600 330 850M230 740l98 118 118-94" ${st(RE, 20)}/>`], ['וי', `<path d="M300 690l160 160 320-350" ${st(RE, 50)}/>`], ['איקס', `<path d="M360 495l360 360M720 495L360 855" ${st(RE, 50)}/>`], ['הדגשה ביד', `<path d="M200 700c220-46 460-46 680-14M260 740c200-30 380-30 560-10" ${st(RE, 16)}/>`], ['עיגול ביד', `<path d="M560 500c-230-20-380 70-370 180 10 120 200 180 400 160 200-20 330-110 300-220-28-100-190-160-420-130" ${st(RE, 14)}/>`],
  ['בועת דיבור', `<path d="M250 470h580a50 50 0 0150 50v240a50 50 0 01-50 50H470l-130 110v-110h-90a50 50 0 01-50-50V520a50 50 0 0150-50z" fill="#f7f8fa"/>`], ['סיכת מיקום', `<path d="M540 450c-105 0-190 82-190 186 0 140 190 284 190 284s190-144 190-284c0-104-85-186-190-186zm0 260a74 74 0 110-148 74 74 0 010 148z" fill="${RE}"/>`], ['בית', `<path d="M290 660L540 450l250 210v250H620V740H460v170H290z" fill="${N}"/>`], ['קו מידה', `<path d="M200 675h680M200 625v100M880 625v100M200 675l36-22M200 675l36 22M880 675l-36-22M880 675l-36 22" ${st(LB, 7)}/>`], ['לבנים', `<path d="M290 500h500v360H290zM290 590h500M290 680h500M290 770h500M457 500v90M623 500v90M373 590v90M540 590v90M707 590v90M457 680v90M623 680v90M373 770v90M540 770v90M707 770v90" ${st(RE, 8)}/>`], ['רשת שרטוט', `<path d="M0 135h1080M0 270h1080M0 405h1080M0 540h1080M0 675h1080M0 810h1080M0 945h1080M0 1080h1080M0 1215h1080M135 0v1350M270 0v1350M405 0v1350M540 0v1350M675 0v1350M810 0v1350M945 0v1350" ${st(LB, 1.5)}/>`],
  ['הצללה מלמטה', box('left:0;top:600px;width:1080px;height:750px;background-image:linear-gradient(to top,rgba(7,41,58,.92),rgba(7,41,58,0))')], ['הצללה מלמעלה', box('left:0;top:0;width:1080px;height:600px;background-image:linear-gradient(to bottom,rgba(7,41,58,.92),rgba(7,41,58,0))')], ['מסגרת', box(`left:50px;top:50px;width:976px;height:1246px;border:4px solid ${LB}`)]]
function dShapes(d) {
  const vb = (h) => h.startsWith('<div') ? (/gradient/.test(h) ? '<rect width="1080" height="1350" fill="#8fb6c8"/>' : '') + h.replace(/<div style="position:absolute;left:(\d+)(?:px)?;top:(\d+)(?:px)?;width:(\d+)px;height:(\d+)px;([^"]*)"><\/div>/, (_, x, y, w, k, s) => `<rect x="${x}" y="${y}" width="${w}" height="${k}" rx="${/50%/.test(s) ? 200 : /999/.test(s) ? 200 : /60px/.test(s) ? 60 : 0}" fill="${/border:/.test(s) ? 'none' : /gradient/.test(s) ? '#07293acc' : (s.match(/background:(#\w+)/) || [])[1]}" ${/border:/.test(s) ? 'stroke="#105572" stroke-width="30"' : ''}/>`) : h
  d.innerHTML = `<h2>צורות</h2><div class="gr">${SH.map(([n, h], i) => `<button data-s="${i}"><svg viewBox="${/בועת/.test(n) ? '160 400 760 560' : '120 215 840 920'}">${/בועת/.test(n) ? h.replace('#f7f8fa', LB) : vb(h)}</svg>${n}</button>`).join('')}</div><h3>לוגו</h3><div class="r"><button class="b" data-lg="d">לוגו כהה</button><button class="b" data-lg="w">לוגו לבן</button></div>`
  d.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => { const [n, h] = SH[b.dataset.s]; add(h.startsWith('<div') ? h : `<svg style="position:absolute;left:0;top:0;pointer-events:none" width="1080" height="1350" viewBox="0 0 1080 1350">${h.replace(/^<(\w+)/, '<$1 style="pointer-events:auto"')}</svg>`, n) } })
  d.querySelectorAll('[data-lg]').forEach((b) => { b.onclick = () => add(`<img src="i/l${b.dataset.lg}.png" alt="" style="position:absolute;left:80px;top:1130px;height:140px">`, 'לוגו') })
}
const SKIN = [['לילה', ['#07293a', '#f7f8fa', '#8fb6c8', '#a90b0c']], ['נייר', ['#f7f8fa', '#07293a', '#105572', '#a90b0c']], ['טורקיז', ['#105572', '#f7f8fa', '#e7eef1', '#a90b0c']], ['אדום', ['#a90b0c', '#f7f8fa', '#e7eef1', '#07293a']], ['תכלת', ['#8fb6c8', '#07293a', '#105572', '#a90b0c']]]
function usedColors() { const m = {}, h = $('cv').innerHTML + ' background:' + $('cv').style.background; (h.match(/#[0-9a-f]{6}\b|rgb\(\d+, ?\d+, ?\d+\)/gi) || []).forEach((c) => { const x = hex(c); if (x) m[x] = (m[x] || 0) + 1 }); return Object.entries(m).sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 8) }
function swap(map) { const re = (s) => s.replace(/#[0-9a-f]{6}\b|rgb\((\d+), ?(\d+), ?(\d+)\)/gi, (c) => { const to = map[hex(c)]; return to ? (c[0] == '#' ? to : rgb(to)) : c }); const c = $('cv'), g = re(c.style.background); c.innerHTML = re(c.innerHTML); c.style.background = g; S = []; commit('החלפת צבעים'); frame(); side(); draw() }
function dColors(d) {
  const used = usedColors(), bg = hex($('cv').style.background) || used[0]
  d.innerHTML = `<h2>צבעים</h2><h3>ערכות מוכנות</h3><div class="ths" style="flex-wrap:wrap">${SKIN.map(([n, c], i) => `<button data-k="${i}" aria-label="${n}" title="${n}">${c.map((x) => `<i style="background:${x}"></i>`).join('')}</button>`).join('')}</div><h3>החלפת צבע בכל הפוסט</h3><p class="hint">בחרו צבע שמופיע בפוסט, ואז את הצבע החדש.</p><div class="sws" id="from">${used.map((c, i) => `<button style="background:${c}" data-f="${c}" aria-label="${c}" aria-pressed="${!i}"></button>`).join('')}</div>${sw('to', 'הופך ל', '')}`
  let f = used[0]; d.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { f = b.dataset.f; d.querySelectorAll('[data-f]').forEach((x) => x.setAttribute('aria-pressed', x == b)) } })
  const t = d.querySelector('[data-sw="to"]'); t.querySelectorAll('button').forEach((b) => { b.onclick = () => f && swap({ [f]: b.dataset.c }) }); t.querySelector('input').onchange = (e) => f && swap({ [f]: e.target.value })
  // a ready set: the background, then text and the rest by how far they are from it, so what was readable stays readable
  d.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { const [B, T, S2, A] = SKIN[b.dataset.k][1], m = { [bg]: B }, acc = used.filter((c) => c == '#a90b0c' && c != bg), far = used.filter((c) => c != bg && !acc.includes(c)).sort((x, y) => Math.abs(lum(y) - lum(bg)) - Math.abs(lum(x) - lum(bg))); far.forEach((c, i) => { m[c] = i ? S2 : T }); acc.forEach((c) => { m[c] = A }); swap(m) } })
}
function dHist(d) { d.innerHTML = `<h2>היסטוריה</h2><p class="hint">לחיצה חוזרת לכל שלב מאז הפתיחה.</p><div class="hs">${hist.map((h, i) => `<button data-h="${i}" class="${i > hi ? 'fu' : ''}" aria-pressed="${i == hi}">${esc(h.l)}</button>`).reverse().join('')}</div>`; d.querySelectorAll('[data-h]').forEach((b) => { b.onclick = () => jump(+b.dataset.h) }) }
function dCheck(d) {
  const out = [], L = layers().filter((u) => !hidden(u)), T = L.filter((u) => text(u).trim()); T.forEach((u) => { const b = bb(u), sz = parseFloat(getComputedStyle(u).fontSize) * sc(u), n = `"${nameOf(u).slice(0, 22)}"`; if (b.x < -4 || b.y < -4 || b.x + b.w > W + 4 || b.y + b.h > H + 4) out.push([u, `${n} יוצא מגבולות התמונה`]); else if (b.x < 40 || b.y < 40 || b.x + b.w > W - 40 || b.y + b.h > H - 40) out.push([u, `${n} קרוב מדי לקצה`]); if (sz < 26) out.push([u, `${n} קטן מדי לקריאה בנייד`]); const c = hex(isSvg(u) ? u.getAttribute('fill') : getComputedStyle(u).color), g = hex(getComputedStyle(u).backgroundColor); if (c && g && ratio(c, g) < 3) out.push([u, `${n} לא נקרא על הרקע שלו`]) })
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { if (T[i].contains(T[j]) || rot(T[i]) || rot(T[j])) continue; const a = bb(T[i]), b = bb(T[j]), x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (x > 20 && y > Math.min(a.h, b.h) * .45) out.push([T[j], `"${nameOf(T[i]).slice(0, 16)}" ו"${nameOf(T[j]).slice(0, 16)}" עולים זה על זה`]) }
  const lg = L.filter((u) => u.tagName == 'IMG').length; if (!lg) out.push([null, 'אין לוגו בפוסט']); if (lg > 1) out.push([null, 'יש יותר מלוגו אחד'])
  d.innerHTML = `<h2>בדיקה</h2>${out.length ? `<p class="hint">לחיצה מסמנת את השכבה.</p><ul class="ck">${out.map((o, i) => `<li><button data-k="${i}">${esc(o[1])}</button></li>`).join('')}</ul>` : '<p class="ok">הכול תקין: הטקסט בתוך התמונה, קריא, ויש לוגו אחד.</p>'}`; d.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { const u = out[b.dataset.k][0]; if (u) pick(u); else { tool = 'shapes'; draw() } } })
}
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }

// ---------- dialogs
function dlg(h) { const d = document.createElement('dialog'); d.innerHTML = h; document.body.append(d); d.onclose = () => d.remove(); d.onclick = (e) => { if (e.target == d || e.target.closest('[data-x]')) d.close() }; d.showModal(); return d }
const keysBox = () => dlg(`<h2>קיצורי מקלדת</h2><div class="ks">${[['ביטול, שוב', 'Ctrl Z, Ctrl Shift Z'], ['העתקה, הדבקה, שכפול', 'Ctrl C, V, D'], ['בחירת הכול', 'Ctrl A'], ['הוספה לבחירה', 'Shift + לחיצה'], ['הזזה בפיקסל, ב-10', 'חצים, Shift + חצים'], ['גרירת עותק', 'Alt + גרירה'], ['תנועה ישרה, סיבוב ב-15°', 'Shift'], ['קדימה, אחורה', '] , ['], ['כתיבה על הטקסט', 'Enter או לחיצה כפולה'], ['הזזת המשטח', 'רווח + גרירה'], ['זום', 'Ctrl + גלגלת'], ['שמירה', 'Ctrl S']].map(([a, b]) => `<span>${a}</span><kbd>${b}</kbd>`).join('')}</div><button class="b go" data-x style="margin-top:16px">סגירה</button>`)
function exportBox() {
  stopEdit(); const d = dlg(`<h2>הורדה</h2><div class="r">${[['45', 'פוסט 4:5'], ['11', 'ריבוע 1:1'], ['916', 'סטורי 9:16']].map(([k, l]) => `<button class="b" data-e="${k}">${l}</button>`).join('')}</div><label style="display:flex;gap:8px;margin:14px 0"><input type="checkbox" id="png"> PNG באיכות מלאה</label><p class="hint" id="es" role="status"></p><button class="b" data-x>סגירה</button>`)
  d.querySelectorAll('[data-e]').forEach((b) => { b.onclick = async () => { $('es').textContent = 'מכין…'; try { const h = hist[hi], c = await window.stackRender.canvas(h), k = b.dataset.e, o = document.createElement('canvas'); o.width = W; o.height = k == '45' ? H : k == '11' ? W : 1920; const x = o.getContext('2d'); x.fillStyle = hex(h.bg) || '#07293a'; x.fillRect(0, 0, W, o.height); k == '11' ? x.drawImage(c, 108, 0, 864, 1080) : x.drawImage(c, 0, (o.height - H) / 2); const p = $('png').checked, f = await new Promise((r) => o.toBlob(r, p ? 'image/png' : 'image/jpeg', .94)); if (!f) throw new Error('no picture'); const how = window.kcSave(f, `${(C.head || 'post').replace(/[^\wא-ת ]/g, ' ').replace(/ +/g, ' ').trim().slice(0, 40)} ${k}.${p ? 'png' : 'jpg'}`); $('es').textContent = how == 'sheet' ? 'הקובץ מוכן. בוחרים בחלון שנפתח איך לשמור אותו.' : 'ההורדה התחילה. הקובץ בתיקיית ההורדות של המחשב.' } catch (e) { console.error(e); $('es').textContent = 'ההורדה נכשלה. נסו שוב.' } } })
}
addEventListener('keydown', (e) => {
  if (!cur || document.querySelector('dialog')) return; const m = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), ty = editing || (/^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName) && e.target.type != 'range')
  if (m && (k == 's' || e.code == 'KeyS')) { e.preventDefault(); return save() }
  if (editing) { if (e.key == 'Escape') { e.preventDefault(); stopEdit() } return }
  if (ty) return; const code = e.code
  if (e.key == ' ' && e.target.tagName != 'BUTTON') { e.preventDefault(); space = true; $('st').classList.add('pan'); return }
  if (m && code == 'KeyZ') { e.preventDefault(); return jump(hi + (e.shiftKey ? 1 : -1)) } if (m && code == 'KeyY') { e.preventDefault(); return jump(hi + 1) }
  if (m && code == 'KeyA') { e.preventDefault(); return pick(layers().filter((u) => !locked(u) && !hidden(u) && !veil(u) && (u.parentNode == $('cv') || isSvg(u)))) }
  if (m && code == 'KeyV') { e.preventDefault(); if (clip.length) { add(clip.join(''), 'הדבקה'); S.forEach((u) => nudge(u, 30, 30)); commit('הדבקה'); frame() } return }
  if (e.key == 'Escape') { S.length ? pick(null) : close(); return } if (!S.length || e.target.type == 'range') return
  if (m && (code == 'KeyC' || code == 'KeyX')) { e.preventDefault(); clip = S.map(outer); say('הועתק'); if (code == 'KeyX') del(); return } if (m && code == 'KeyD') { e.preventDefault(); return dup() }
  if (code == 'BracketRight' || code == 'BracketLeft') { e.preventDefault(); return order(code == 'BracketRight' ? 1 : -1) }
  if (e.key == 'Enter' && e.target.tagName != 'BUTTON' && one() && text(one()).trim() && !isSvg(one())) { e.preventDefault(); return startEdit(one()) }
  if (e.key == 'Delete' || e.key == 'Backspace') { e.preventDefault(); return del() }
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); const q = e.shiftKey ? 10 : 1; S.forEach((u) => nudge(u, d[0] * q, d[1] * q)); frame(); clearTimeout(kt); kt = setTimeout(() => { commit('הזזה'); side() }, 350) }
})
let kt = 0
addEventListener('keyup', (e) => { if (e.key == ' ') { space = false; $('st')?.classList.remove('pan') } })

addEventListener('message', (e) => {
  if (e.origin != location.origin || e.source != parent) return; const d = e.data || {}
  if (d.type == 'kurkoos-stack:open') open(d.post)
  if (d.type == 'kurkoos-stack:failed') fail()
})
;(async () => {
  // opened by itself (an old link): the posts are in the posts screen of the engine
  if (parent == window) return location.replace('/engine/?posts=stack')
  try { IMG = await window.kcJson('images.json') } catch (e) {}
  for (const k of ['assets', 'sample']) try { svc[k] = await window.claude?.use?.(k) || null } catch (e) {}
  try { await window.stackDesigns?.ready?.() } catch (e) {} // the designs measure text, so the font comes first
  tell('ready')
})()
}
