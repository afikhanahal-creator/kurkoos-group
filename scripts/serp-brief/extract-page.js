// מחלץ נתוני עמוד למחקר מתחרים בשיטת "10 התוצאות" (DigiAssets).
// מריצים בדפדפן (javascript_tool) על עמוד מתחרה, אחרי שהגדירו window.__KW = '<הביטוי>'.
// מחזיר JSON שורה אחת: מטא, H1 עד H3, מילים, צפיפות ביטוי, קישורים, תמונות, alt, סכמות, שפה, OG.
(() => {
  const kw = (window.__KW || '').trim()
  const txt = (document.querySelector('main') || document.body).innerText.replace(/\s+/g, ' ')
  const words = txt.split(' ').filter((w) => /[\u0590-\u05FFa-z0-9]/i.test(w)).length
  const norm = (s) => s.replace(/[\u0591-\u05C7]/g, '').replace(/[״"׳']/g, '')
  const hits = kw ? norm(txt).split(norm(kw)).length - 1 : 0
  const host = location.host.replace(/^www\./, '')
  const links = [...document.querySelectorAll('a[href]')].map((a) => { try { return new URL(a.href) } catch { return null } }).filter(Boolean)
  const internal = links.filter((u) => u.host.replace(/^www\./, '') === host).length
  const external = links.filter((u) => /^https?:/.test(u.protocol) && u.host.replace(/^www\./, '') !== host).length
  const imgs = [...document.querySelectorAll('img')]
  const types = []
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try {
      const walk = (o) => { if (!o || typeof o !== 'object') return; if (o['@type']) types.push([].concat(o['@type']).join('/')); Object.values(o).forEach(walk) }
      walk(JSON.parse(s.textContent))
    } catch {}
  })
  const h = (sel, n) => [...document.querySelectorAll(sel)].map((e) => e.innerText.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, n)
  const meta = (n) => document.querySelector(`meta[name="${n}"],meta[property="${n}"]`)?.content || ''
  return JSON.stringify({
    url: location.href.slice(0, 120), title: document.title, desc: meta('description').slice(0, 200),
    h1: h('h1', 3), h2: h('h2', 25), h3count: document.querySelectorAll('h3').length,
    words, kwHits: hits, density: words ? +(100 * hits * kw.split(' ').length / words).toFixed(2) : 0,
    internal, external, images: imgs.length, imgsWithAlt: imgs.filter((i) => (i.alt || '').trim()).length,
    schema: [...new Set(types)].slice(0, 15), lang: document.documentElement.lang, og: !!meta('og:image'),
    forms: document.querySelectorAll('form').length, tel: !!document.querySelector('a[href^="tel:"]'),
    faq: /שאלות (נפוצות|ותשובות)/.test(txt), price: /₪|ש"ח|שקל/.test(txt),
  })
})()
