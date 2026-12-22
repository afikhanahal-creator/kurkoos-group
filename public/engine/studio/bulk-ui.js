// Bulk improve tab: scan all posts, QA rank, improve weakest first with progress,
// before/after review, approve saves a NEW draft, originals untouched, nothing published.
import { scanPosts, qaPost, rewriteLocal, rewritePrompt, pickRealPhoto, needsNewPhoto, designBrief, improvedDraft, postStatus, postHeadline, postCaption, STATUS_HE } from './bulk.js'
import { buildReviewed, contentFromPost } from './engine.js'
import { render } from './core.js'

const esc = (s) => String(s == null ? '' : s).replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const state = { filter: 'review', limit: 28, useClaude: true, running: false, cancel: false, done: 0, total: 0, results: [], scan: null, shown: 60 }
let CTX = null

function photosByKey() { const m = {}; for (const ph of CTX.photos() || []) { m[ph.key || ph.id] = ph; m[ph.id] = ph } return m }

export function viewBulk(ctx) {
  CTX = ctx
  const posts = ctx.posts() || []
  if (!state.scan || state.scan.rows.length !== posts.length) state.scan = scanPosts(posts, photosByKey())
  const s = state.scan
  const counts = ['all', 'draft', 'review', 'approved', 'scheduled', 'published'].map((k) => {
    const v = k === 'all' ? { n: posts.length, weak: s.weak } : (s.byStatus[k] || { n: 0, weak: 0 })
    return `<button type="button" class="bk-chip ${state.filter === k ? 'on' : ''}" data-bk-filter="${k}">${STATUS_HE[k]} ${v.n} · חלשים ${v.weak}</button>`
  }).join('')
  const pct = state.total ? Math.round((state.done / state.total) * 100) : 0
  return `<section class="st-brief bk" aria-labelledby="bk-h">
  <h1 id="bk-h">שיפור כל הפוסטים</h1>
  <p class="st-note">סריקה של ${posts.length} פוסטים, ${s.weak} מתחת לציון 8.5. השיפור משכתב בלי להמציא עובדות, מחליף תמונה שחוקה או איור AI בתמונה אמיתית מהספרייה, ומעצב מחדש בפלטת המותג ובאלמוני. כל תוצאה נשמרת כטיוטה חדשה לאישור, המקור לא נוגעים בו, ושום דבר לא מתפרסם.</p>
  <div class="bk-chips" role="group" aria-label="סינון לפי סטטוס">${counts}</div>
  <div class="st-row">
    <label class="st-f sm">כמה לשפר <select data-bk="limit">
      ${[10, 28, 100, 500, 99999].map((n) => `<option value="${n}" ${state.limit === n ? 'selected' : ''}>${n === 99999 ? 'הכל' : n}</option>`).join('')}
    </select></label>
    <label class="bk-check"><input type="checkbox" data-bk="claude" ${state.useClaude ? 'checked' : ''} ${ctx.sample ? '' : 'disabled'}> שכתוב עם Claude ${ctx.sample ? '' : '(לא מחובר, ירוץ מקומי)'}</label>
    <button type="button" class="st-btn pri" data-bk-act="run" ${state.running || !posts.length ? 'disabled' : ''}>${state.running ? 'משפר…' : 'שפר הכל'}</button>
    ${state.running ? '<button type="button" class="st-btn ghost" data-bk-act="cancel">עצירה</button>' : ''}
    ${state.results.some((r) => r.state === 'ready') ? '<button type="button" class="st-btn" data-bk-act="approveAll">אישור כל העוברים 8.5</button>' : ''}
  </div>
  ${state.total ? `<div class="bk-prog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
  <p class="st-note" data-bk-progress>${state.done} מתוך ${state.total} · ${pct}%</p>` : ''}
  <div data-bk-results>${resultsHtml()}</div>
  </section>`
}

function resultsHtml() {
  if (!state.results.length) return '<p class="st-note">החלשים ביותר קודם. ל־28 ממתיני האישור בחרו סינון ממתינים וכמות 28. לכל 3,023 הטיוטות בחרו טיוטות והכל, הריצה מתקדמת בזה אחר זה ואפשר לעצור באמצע, מה שהושלם נשאר.</p>'
  const rows = state.results.slice(0, state.shown).map((r, i) => `<article class="bk-card">
    <header><b>${esc(r.after.headline || r.before.headline)}</b>
    <span class="sg-score ${r.before.score < 8.5 ? 'warn' : 'ok'}">${r.before.score}</span> ←
    <span class="sg-score ${r.after.score >= 8.5 ? 'ok' : 'warn'}">${r.after.score}</span>
    <span class="bk-state">${{ ready: 'ממתין לאישור', saved: 'נשמר כטיוטה', rejected: 'נדחה', failed: 'נכשל' }[r.state] || r.state}</span></header>
    <div class="bk-ba">
      <div><h4>לפני</h4><p><b>${esc(r.before.headline)}</b></p><p>${esc(r.before.caption.slice(0, 320))}</p>
      <ul class="sg-fixes">${r.before.fixes.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></div>
      <div><h4>אחרי · ${esc(r.design.direction)} · ${r.design.tone === 'paper' ? 'נייר' : 'נייבי'}</h4>
      <p><b>${esc(r.after.headline)}</b></p><p>${esc(r.after.caption.slice(0, 320))}</p>
      <p class="st-note">${r.photoSwapped ? 'התמונה הוחלפה בתמונה אמיתית מהספרייה' + (r.isRender ? ', הדמיה מסומנת' : '') : 'התמונה נשארה'} · עיצוב ${r.designScore != null ? r.designScore.toFixed(1) : 'לא נמדד'}</p>
      <canvas class="bk-thumb" data-bk-thumb="${i}" width="270" height="338" hidden></canvas></div>
    </div>
    <div class="st-row">
      <button type="button" class="st-btn ghost sm" data-bk-act="preview" data-i="${i}">תצוגת עיצוב</button>
      ${r.state === 'ready' ? `<button type="button" class="st-btn pri sm" data-bk-act="approve" data-i="${i}">אישור ושמירה כטיוטה</button>
      <button type="button" class="st-btn ghost sm" data-bk-act="reject" data-i="${i}">דחייה</button>` : ''}
    </div></article>`).join('')
  const more = state.results.length > state.shown ? `<button type="button" class="st-btn ghost" data-bk-act="more">הצגת עוד (${state.results.length - state.shown} נוספים)</button>` : ''
  return rows + more
}

async function improveOne(row, i, usedPhotos, history = []) {
  const p = row.post, idx = state.scan.idx, byKey = photosByKey()
  let rewrite = null, source = 'מקומי'
  if (state.useClaude && CTX.sample) {
    try {
      const banned = [...idx.opening.entries()].filter(([, n]) => n > 1).map(([k]) => k)
      const r = await CTX.sample.json(rewritePrompt(p, banned))
      if (r && r.headline && r.caption) { rewrite = { headline: String(r.headline), sub: String(r.sub || ''), caption: String(r.caption) }; source = 'Claude' }
    } catch (e) { /* local fallback below */ }
  }
  if (!rewrite) rewrite = rewriteLocal(p)
  const pick = needsNewPhoto(p, idx, byKey) ? pickRealPhoto(p, CTX.photos() || [], idx, usedPhotos) : null
  if (pick) usedPhotos.add(pick.key)
  const design = designBrief(p, i, history, pick ? pick.photo : (byKey[p.photoKey] || {}))
  history.push(design)
  const content = { ...contentFromPost(p, byKey), headline: rewrite.headline, sub: rewrite.sub }
  if (pick) content.img = { key: pick.key, src: pick.photo.url || pick.photo.src, kind: pick.photo.kind, name: pick.photo.name, project: pick.photo.project }
  let scene = null
  try { scene = await buildReviewed(content, design.format, design.direction, { variant: design.variant, seed: design.seed, tone: design.tone, type: design.type, treatment: 'natural' }, {}) } catch (e) { scene = null }
  const draft = improvedDraft(p, rewrite, pick, design, scene)
  const afterQa = qaPost(draft, idx, byKey)
  return {
    state: 'ready', source, post: p, draft, scene, design,
    designScore: scene && scene.review ? scene.review.total : null,
    photoSwapped: !!pick, isRender: !!(pick && pick.isRender),
    before: { headline: postHeadline(p), caption: postCaption(p), score: row.qa.score, fixes: row.qa.fixes },
    after: { headline: rewrite.headline, caption: rewrite.caption, score: afterQa.score },
  }
}

async function saveDraft(r) {
  if (!CTX.db) throw new Error('אין חיבור למסד הנתונים, צריך להתחבר לאדמין')
  await CTX.db.collection('posts').doc(r.draft.id).set({ p: r.draft, upd: r.draft.upd })
  r.state = 'saved'
}

export function bindBulk(root, ctx, redraw) {
  CTX = ctx
  root.querySelectorAll('[data-bk-filter]').forEach((b) => b.addEventListener('click', () => { state.filter = b.dataset.bkFilter; redraw() }))
  root.querySelectorAll('[data-bk]').forEach((el) => el.addEventListener('change', () => {
    if (el.dataset.bk === 'limit') state.limit = +el.value
    if (el.dataset.bk === 'claude') state.useClaude = el.checked
  }))
  root.querySelectorAll('[data-bk-act]').forEach((b) => b.addEventListener('click', async () => {
    const act = b.dataset.bkAct, i = +b.dataset.i
    if (act === 'cancel') { state.cancel = true; return }
    if (act === 'more') { state.shown += 60; redraw(); return }
    if (act === 'reject') { state.results[i].state = 'rejected'; redraw(); return }
    if (act === 'preview') {
      const r = state.results[i], cv = root.querySelector(`[data-bk-thumb="${i}"]`)
      if (cv && r.scene) { cv.hidden = false; await render({ w: r.scene.w, h: r.scene.h, layers: r.scene.pages[0] }, cv, { scale: 270 / r.scene.w }) }
      else ctx.toast('אין עיצוב להציג לפוסט הזה')
      return
    }
    if (act === 'approve') {
      b.disabled = true
      try { await saveDraft(state.results[i]); ctx.toast('נשמר כטיוטה חדשה, המקור לא שונה') } catch (e) { ctx.toast('השמירה נכשלה: ' + (e.message || e)) }
      redraw(); return
    }
    if (act === 'approveAll') {
      b.disabled = true; let n = 0
      for (const r of state.results) if (r.state === 'ready' && r.after.score >= 8.5) { try { await saveDraft(r); n++ } catch (e) { break } }
      ctx.toast(`נשמרו ${n} טיוטות משופרות`); redraw(); return
    }
    if (act === 'run') {
      const rows = state.scan.rows
        .filter((r) => state.filter === 'all' || r.status === state.filter)
        .filter((r) => r.qa.score < 8.5)
        .sort((a, b) => a.qa.score - b.qa.score)
        .slice(0, state.limit)
      if (!rows.length) { ctx.toast('אין פוסטים חלשים בסינון הזה'); return }
      state.running = true; state.cancel = false; state.done = 0; state.total = rows.length; state.results = []; state.shown = 60
      redraw()
      const usedPhotos = new Set(); const history = []
      for (let k = 0; k < rows.length; k++) {
        if (state.cancel) break
        try { state.results.push(await improveOne(rows[k], k, usedPhotos, history)) }
        catch (e) { state.results.push({ state: 'failed', post: rows[k].post, design: designBrief(rows[k].post, k), before: { headline: postHeadline(rows[k].post), caption: postCaption(rows[k].post), score: rows[k].qa.score, fixes: [String(e.message || e)] }, after: { headline: '', caption: '', score: 0 } }) }
        state.done = k + 1
        const bar = root.querySelector('.bk-prog span'), txt = root.querySelector('[data-bk-progress]')
        if (bar) bar.style.width = Math.round((state.done / state.total) * 100) + '%'
        if (txt) txt.textContent = `${state.done} מתוך ${state.total}`
        if (k % 10 === 9) await new Promise((r) => setTimeout(r, 0))
      }
      state.running = false
      ctx.toast(state.cancel ? `הריצה נעצרה, ${state.results.length} תוצאות נשמרו לבדיקה` : `הושלם, ${state.results.length} פוסטים שופרו ומחכים לאישור`)
      redraw()
    }
  }))
}
