// Social Media Studio tab: monthly strategy, four copy angles, platform versions,
// carousel outline, image matching, template library and performance learning.
import { CATEGORIES, ANGLES, TEMPLATES, PLATFORMS, monthlyPlan, localAngles, copyPrompt, adaptForPlatform, carouselOutline, rankImages, qaCopy, learnFromPerformance, categoryById } from './strategy.js'

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const state = {
  brief: { category: 'behind', topic: '', fact: '', place: 'הוד השרון', details: '' },
  platform: 'instagram', angles: [], plan: [], slides: [], busy: false, source: '', perWeek: 4,
}
let CTX = null

function download(name, text, type = 'text/plain;charset=utf-8') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 3000)
}

export function viewStrategy(ctx) {
  CTX = ctx
  const now = new Date()
  const posts = ctx.posts() || []
  const perf = learnFromPerformance(posts)
  const usedKeys = posts.slice(0, 60).map((p) => p.photoKey).filter(Boolean)
  const ranked = rankImages(ctx.photos() || [], state.brief, usedKeys).slice(0, 6)
  const cat = categoryById(state.brief.category)
  return `<section class="st-brief sg" aria-labelledby="sg-h">
  <h1 id="sg-h">אסטרטגיית תוכן וכתיבה</h1>
  <p class="st-note">שמונה עולמות תוכן, ארבע זוויות לכל רעיון, התאמה לכל פלטפורמה ובקרת איכות על הטקסט. המערכת עובדת רק מהעובדות שתכתבו כאן ולא ממציאה מספרים.</p>

  <h2>לוח תוכן חודשי</h2>
  <div class="st-row">
    <label class="st-f sm">פוסטים בשבוע <input type="number" min="2" max="7" value="${state.perWeek}" data-sg="perWeek"></label>
    <button type="button" class="st-btn" data-sg-act="plan">בניית לוח לחודש הבא</button>
    ${state.plan.length ? '<button type="button" class="st-btn ghost" data-sg-act="planCsv">ייצוא CSV</button><button type="button" class="st-btn ghost" data-sg-act="planJson">ייצוא JSON</button>' : ''}
  </div>
  ${state.plan.length ? `<div class="sg-table" role="table" aria-label="לוח תוכן חודשי">${state.plan.map((p, i) => `<div class="sg-row" role="row"><span>${esc(p.date)}</span><b>${esc(p.categoryHe)}</b><span>${esc(p.format)}</span><span>${esc(p.need)}</span><button type="button" class="st-btn ghost sm" data-sg-act="usePlan" data-i="${i}">לבריף</button></div>`).join('')}</div>` : '<p class="st-note">הלוח מאזן בין הקטגוריות, לא חוזר על אותה קטגוריה פעמיים ברצף ומסובב פורמטים.</p>'}

  <h2>בריף לפוסט</h2>
  <div class="st-grid2">
    <label class="st-f">קטגוריית תוכן <select data-sg="category">${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === state.brief.category ? 'selected' : ''}>${c.he}</option>`).join('')}</select></label>
    <label class="st-f">פלטפורמה <select data-sg="platform">${Object.entries(PLATFORMS).map(([id, p]) => `<option value="${id}" ${id === state.platform ? 'selected' : ''}>${p.he}</option>`).join('')}</select></label>
    <label class="st-f wide">נושא <input data-sg="topic" value="${esc(state.brief.topic)}" placeholder="למשל: יציקת תקרה, בחירת מגרש, סיור בפרויקט"></label>
    <label class="st-f wide">עובדה אמיתית אחת מהשטח <input data-sg="fact" value="${esc(state.brief.fact)}" placeholder="מה באמת קרה, בלי הבטחות ובלי מספרים שלא אומתו"></label>
    <label class="st-f">מקום <input data-sg="place" value="${esc(state.brief.place)}"></label>
    <label class="st-f">פרטים נוספים <input data-sg="details" value="${esc(state.brief.details)}"></label>
  </div>
  <p class="st-note">קהל: ${esc(cat.audience)}. מטרה: ${esc(cat.goal)}. צריך: ${esc(cat.need)}.</p>
  <div class="st-row">
    <button type="button" class="st-btn pri" data-sg-act="angles" ${state.busy ? 'disabled' : ''}>${state.busy ? 'כותב…' : 'יצירת ארבע זוויות'}</button>
    <button type="button" class="st-btn ghost" data-sg-act="carousel">בניית קרוסלה מהנקודות</button>
  </div>
  <label class="st-f wide">נקודות לקרוסלה, שורה לכל נקודה <textarea data-sg="points" rows="4" placeholder="נקודה אמיתית אחת בכל שורה">${esc(state.points || '')}</textarea></label>

  ${state.angles.length ? `<h2>ארבע זוויות ${state.source ? `(${esc(state.source)})` : ''}</h2><div class="sg-cards">${state.angles.map((a, i) => {
    const qa = qaCopy(a, state.brief, posts, state.platform)
    const adapted = adaptForPlatform(a, state.platform, state.brief)
    const angleHe = (ANGLES.find((x) => x.id === a.angle) || {}).he || a.angle
    return `<article class="sg-card"><header><b>${esc(angleHe)}</b><span class="sg-score ${qa.score >= 8.5 ? 'ok' : 'warn'}">QA ${qa.score}/10</span></header>
      <h3>${esc(a.headline)}</h3><p>${esc(adapted.caption).replace(/\n/g, '<br>')}</p>
      ${qa.fixes.length ? `<ul class="sg-fixes">${qa.fixes.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '<p class="st-note">עבר את כל בדיקות הטקסט.</p>'}
      <div class="st-row"><button type="button" class="st-btn sm" data-sg-act="useAngle" data-i="${i}">לעיצוב</button>
      <button type="button" class="st-btn ghost sm" data-sg-act="copyAngle" data-i="${i}">העתקת טקסט</button></div></article>`
  }).join('')}</div>` : ''}

  ${state.slides.length ? `<h2>קרוסלה, ${state.slides.length} שקפים</h2><div class="sg-cards">${state.slides.map((s, i) => `<article class="sg-card"><header><b>שקף ${i + 1}</b><span>${esc(s.kind)}</span></header><h3>${esc(s.title)}</h3><p>${esc(s.body || s.sub || '')}</p></article>`).join('')}</div>
  <div class="st-row"><button type="button" class="st-btn" data-sg-act="carouselToDesign">שליחת הקרוסלה לעיצוב</button></div>` : ''}

  <h2>תמונות מומלצות מהספרייה</h2>
  ${ranked.length ? `<div class="sg-imgs">${ranked.map((r, i) => `<figure><img src="${esc(r.photo.url || r.photo.src)}" alt=""><figcaption><b>${esc(r.photo.name || 'תמונה')}</b><span>${r.isRender ? 'הדמיה להמחשה בלבד · ' : ''}${esc(r.why.join(', '))}</span><button type="button" class="st-btn ghost sm" data-sg-act="useImage" data-i="${i}">בחירה לעיצוב</button></figcaption></figure>`).join('')}</div>` : '<p class="st-note">אין תמונות מתאימות בספרייה לקטגוריה הזו. העלו תמונה אמיתית מהשטח.</p>'}
  <p class="st-note">תמונה אמיתית קודמת להדמיה. הדמיה תמיד מסומנת. תמונה ששימשה לאחרונה יורדת בדירוג.</p>

  <h2>ספריית תבניות, ${TEMPLATES.length} סוגים</h2>
  <div class="sg-templates">${TEMPLATES.map((t) => `<button type="button" class="sg-template" data-sg-act="template" data-id="${t.id}"><b>${esc(t.he)}</b><span>${esc(t.directions.join(' · '))}</span></button>`).join('')}</div>

  <h2>למידה מביצועים</h2>
  <p class="st-note">${esc(perf.note)}${perf.enough ? ' ' + perf.insights.map((x) => `${esc((categoryById(x.category) || {}).he || x.category)}: ${x.posts} פוסטים`).join(' · ') : ` נמצאו ${perf.count} פוסטים עם מדדים.`}</p>

  <h2>Canva ו־Figma</h2>
  <p class="st-note">אין חיבור פעיל של Canva או Figma מתוך האתר, ולכן המערכת לא מציגה אותם כמחוברים. העיצוב נעשה כאן בסטודיו, עם ייצוא PNG, JPEG, SVG ו־JSON מהעורך. חיבור אמיתי ידרוש הרשאת API של החשבונות.</p>
  <span hidden data-sg-now="${now.getFullYear()}-${now.getMonth() + 1}"></span>
  </section>`
}

export function bindStrategy(root, ctx, redraw) {
  CTX = ctx
  root.querySelectorAll('[data-sg]').forEach((el) => {
    el.addEventListener('input', () => {
      const k = el.dataset.sg
      if (k === 'platform') state.platform = el.value
      else if (k === 'perWeek') state.perWeek = Math.max(2, Math.min(7, +el.value || 4))
      else if (k === 'points') state.points = el.value
      else state.brief[k] = el.value
      if (k === 'category' || k === 'platform') redraw()
    })
  })
  root.querySelectorAll('[data-sg-act]').forEach((btn) => btn.addEventListener('click', async () => {
    const act = btn.dataset.sgAct
    const posts = ctx.posts() || []
    if (act === 'plan') {
      const d = new Date(); d.setMonth(d.getMonth() + 1)
      state.plan = monthlyPlan({ year: d.getFullYear(), month: d.getMonth() + 1, perWeek: state.perWeek, history: posts, performance: learnFromPerformance(posts) })
      redraw(); return
    }
    if (act === 'planCsv') {
      download('kurkoos-content-plan.csv', 'date,category,format,audience,goal,need\n' + state.plan.map((p) => [p.date, p.categoryHe, p.format, p.audience, p.goal, p.need].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv;charset=utf-8')
      return
    }
    if (act === 'planJson') { download('kurkoos-content-plan.json', JSON.stringify(state.plan, null, 2), 'application/json'); return }
    if (act === 'usePlan') {
      const p = state.plan[+btn.dataset.i]
      state.brief.category = p.category; state.brief.topic = ''; state.brief.fact = ''
      ctx.toast('הקטגוריה נכנסה לבריף. הוסיפו נושא ועובדה אמיתית'); redraw(); return
    }
    if (act === 'angles') {
      state.busy = true; redraw()
      try {
        if (ctx.sample) {
          const r = await ctx.sample.json(copyPrompt(state.brief, posts))
          const list = (r && r.angles) || []
          if (list.length >= 4) { state.angles = list.slice(0, 4); state.source = 'Claude דרך שרת האתר' }
          else throw new Error('תשובה חלקית')
        } else throw new Error('אין חיבור')
      } catch (e) {
        state.angles = localAngles(state.brief); state.source = 'מנוע מקומי מהעובדות שבבריף'
        ctx.toast('הכתיבה עברה למנוע המקומי, רק מהעובדות שכתבתם')
      }
      state.busy = false; redraw(); return
    }
    if (act === 'carousel') {
      state.slides = carouselOutline(state.brief, String(state.points || '').split('\n'))
      redraw(); return
    }
    if (act === 'carouselToDesign') {
      const pts = state.slides.filter((s) => s.kind === 'point').map((s) => ({ v: String(s.n), l: s.title }))
      ctx.useBrief({ headline: state.slides[0].title, sub: state.slides[0].sub || '', eyebrow: categoryById(state.brief.category).he, cta: 'כתבו לנו', location: state.brief.place, items: pts, fmt: 'carousel' })
      return
    }
    if (act === 'useAngle') {
      const a = state.angles[+btn.dataset.i]
      ctx.useBrief({ headline: a.headline, sub: String(a.caption).split('\n')[0], eyebrow: categoryById(state.brief.category).he, cta: a.cta, location: state.brief.place, items: [], fmt: PLATFORMS[state.platform].formats[0] })
      return
    }
    if (act === 'copyAngle') {
      const a = state.angles[+btn.dataset.i]
      const adapted = adaptForPlatform(a, state.platform, state.brief)
      try { await navigator.clipboard.writeText(adapted.headline + '\n\n' + adapted.caption); ctx.toast('הטקסט הועתק') } catch (e) { ctx.toast('ההעתקה נכשלה בדפדפן הזה') }
      return
    }
    if (act === 'useImage') {
      const usedKeys = posts.slice(0, 60).map((p) => p.photoKey).filter(Boolean)
      const r = rankImages(ctx.photos() || [], state.brief, usedKeys)[+btn.dataset.i]
      if (r) ctx.useImage(r.photo)
      return
    }
    if (act === 'template') {
      const t = TEMPLATES.find((x) => x.id === btn.dataset.id)
      ctx.toast(`תבנית ${t.he}: כיווני העיצוב ${t.directions.join(', ')} ייבחרו בשלב הקונספטים`)
      ctx.useBrief({ headline: state.brief.topic, sub: state.brief.fact, eyebrow: t.he, cta: '', location: state.brief.place, items: [], fmt: 'feed' })
    }
  }))
}
