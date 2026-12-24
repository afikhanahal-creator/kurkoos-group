// What a Kurkoos video says on YouTube: a title people search for, a description with the link, tags and a category.
// Plain script (sets globalThis.ytMeta), because three places use it:
//   supabase/functions/social/index.ts    the automatic publishing (import './yt-meta.js')
//   src/pages/admin/SocialVideosTab.jsx    the copy buttons for a manual upload
//   public/engine/yt-meta.js               an exact copy for the engine page. scripts/yt-meta-tests.mjs fails when the two differ
// Nothing is invented here: the words come from the video's name, its caption and its hashtags.
(() => {
  // a hashtag has no spaces, people search with spaces
  const SAY = {
    קבוצתקורקוס: 'קבוצת קורקוס', שלומיעושהסדר: 'שלומי עושה סדר', בריכה: 'בניית בריכה', בנייתבריכה: 'בניית בריכה', בנייתבית: 'בניית בית', בנייתביתפרטי: 'בניית בית פרטי',
    ביתפרטי: 'בית פרטי', וילה: 'בניית וילה', בנייתוילה: 'בניית וילה', בנייתוילות: 'בניית וילות', פיקוחבנייה: 'פיקוח בנייה', אינסטלציה: 'אינסטלציה', חשמל: 'חשמל',
    היטלהשבחה: 'היטל השבחה', מגרש: 'קניית מגרש', מגרשלבנייה: 'מגרש לבנייה', נדלן: 'נדל"ן', מסשבח: 'מס שבח', מכירתדירה: 'מכירת דירה', היתרבנייה: 'היתר בנייה',
    הודהשרון: 'הוד השרון', תכנוןבית: 'תכנון בית', תקציבבנייה: 'תקציב בנייה', יציקתבטון: 'יציקת בטון', קבלןרשום: 'קבלן רשום', בחירתקבלן: 'בחירת קבלן',
    מהקרקעועדהמפתח: 'מהקרקע ועד המפתח', כתבכמויות: 'כתב כמויות', ליקוייבנייה: 'ליקויי בנייה', בדקבית: 'בדק בית', יזמותנדלן: 'יזמות נדל"ן', תמא38: 'תמ"א 38',
  }
  // names of the brand and of a series are tags, but never the search phrase of a title
  const NOT_TOPIC = new Set(['קבוצת קורקוס', 'שלומי עושה סדר', 'הוד השרון', 'השרון', 'מהקרקע ועד המפתח', 'נדל"ן', 'חשמל', 'אינסטלציה', 'בית פרטי'])
  const SITE = 'https://www.kurkoos-group.co.il'
  const clip = (s, n) => { const a = [...s]; return a.length <= n ? s : a.slice(0, n + 1).join('').replace(/\s+\S*$/, '').replace(/[\s|,.:]+$/, '').slice(0, n) }
  const plain = (s) => String(s || '').replace(/[<>]/g, '')   // YouTube refuses angle brackets
  const hashtags = (t) => [...new Set((String(t || '').match(/#[^\s#.,!?:;]+/g) || []).map((h) => h.slice(1).replace(/["'״׳]/g, '')))]
  const phrases = (t) => [...new Set(hashtags(t).map((h) => SAY[h] || h.replace(/_/g, ' ')))]
  const words = (s) => s.replace(/["״'׳]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1)
  // an empty name, a file name or a name the engine gives by itself is not a title
  const noName = (s) => !s || /\.(mp4|mov|webm)$/i.test(s) || /^(רילס|ריל|סרטון|וידאו|פוסט|video|reel)[\s\d._-]*$/i.test(s) || !/[\p{L}]/u.test(s)

  function title(name, text) {
    let t = plain(name).replace(/#[^\s#]+/g, '').replace(/\s*[–—]\s*/g, ': ').replace(/\s+/g, ' ').trim()
    if (noName(t)) t = plain(text).split('\n').map((l) => l.replace(/https?:\/\/\S+|#[^\s#]+|[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim()).find((l) => /\p{L}/u.test(l)) || 'קבוצת קורקוס'
    t = clip(t, 100)
    if (t.includes('|')) return t   // already written as a search title
    const has = new Set(words(t))
    const topic = phrases(text).find((p) => !NOT_TOPIC.has(p) && p.includes(' ') && !words(p).every((w) => has.has(w)))
    // the search phrase comes first: a Short shows only the start of its title
    return topic && [...t].length + topic.length + 3 <= 100 ? topic + (t.includes(':') ? ' | ' : ': ') + t : t
  }
  function description(text, link) {
    let d = plain(text).trim()
    const url = /^https:\/\/\S+$/.test(String(link || '')) ? String(link) : SITE
    if (!/https?:\/\//.test(d)) {
      // before the hashtags, so they stay last
      const m = /\n*((?:#[^\s#]+\s*)+)$/.exec(d)
      d = (m ? d.slice(0, m.index) : d).trim() + `\n\nלפרטים נוספים:\n${url}` + (m ? `\n\n${m[1].trim()}` : '')
    }
    return fit(d.trim())
  }
  // YouTube's limit is 5,000 bytes, and a Hebrew letter is two
  const bytes = (s) => new TextEncoder().encode(s).length
  function fit(s) { while (bytes(s) > 4900) s = s.slice(0, Math.min(s.length - 1, Math.floor(s.length * 4900 / bytes(s)))).replace(/\s+\S*$/, ''); return s }
  function tags(text) {
    const out = []; let n = 0
    for (const p of [...phrases(text), 'קבוצת קורקוס', 'בנייה', 'נדל"ן']) {
      const t = plain(p).replace(/[",]/g, '').trim()
      if (!t || out.includes(t) || n + t.length + 3 > 400) continue   // 500 characters in all, spaces cost quotes
      out.push(t); n += t.length + 3
    }
    return out
  }
  globalThis.ytMeta = {
    title, description, tags,
    /** everything Metricool needs. `exact`: a title the person wrote is sent as is */
    data: ({ name, text, exact }) => ({ title: exact ? clip(plain(exact).trim(), 100) : title(name, text), type: 'short', privacy: 'public', madeForKids: false, category: 'EDUCATION', tags: tags(text) }),
  }
})()
