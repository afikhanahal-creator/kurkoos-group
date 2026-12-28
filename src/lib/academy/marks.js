/* The academy's own signs. One family, taken from the group's logo (towers on one ground line): thin lines are the drawing, and one solid part is what is already built.
   32 by 32, line 2, square ends. `l` is drawn, `s` is solid. A sign means one thing: chapters have theirs, tools go by what they are for, and system
   actions (close, back, search, download) stay in library/ui.jsx. A new sign goes here only, and scripts/academy-tests.mjs checks that no two are the same */
export const MARKS = {
  /* places */
  home: { l: 'M3 15 16 4l13 11M6 13v15h20V13', s: 'M13 19h6v9h-6z' },
  chapters: { l: 'M7 28V4h18v24M7 12h18M3 28h26', s: 'M7 20h18v8H7z' },
  deal: { l: 'M3 7h9l3 4h14v17H3z', s: 'M8 17h8v6H8z' },
  tools: { l: 'M4 4v24h18zM9 18v5h4z', s: 'M24 4h5v24h-5z' },
  library: { l: 'M4 5h6v23H4zM10 5h6v23h-6zM3 28h26', s: 'M18.5 8.5l5-1.4 5 18.5-5 1.4z' },
  words: { l: 'M5 24V7a3 3 0 0 1 3-3h19v24H8a3.5 3.5 0 0 1 0-7h19', s: 'M17 4h5v10l-2.5-2.5L17 14z' },
  me: { l: 'M7 14a9 9 0 0 1 18 0M3 14h26M9 14v5a7 7 0 0 0 14 0v-5', s: 'M13.5 4h5v10h-5z' },
  settings: { l: 'M3 9h26M3 23h26', s: 'M8 5h6v8H8zM18 19h6v8h-6z' },
  sim: { l: 'M16 29V18L7 9M16 18l9-9M22 3h7v7h-7z', s: 'M3 3h7v7H3z' },
  know: { l: 'M16 16 7 7M16 16l9-9M16 16v9M4 4h6v6H4zM22 4h6v6h-6zM13 23h6v6h-6z', s: 'M12 12h8v8h-8z' },
  note: { l: 'M20 28H5V4h22v9M10 10h12M10 16h7', s: 'M26.5 15l3.5 3.5L22 26.5l-4.5 1 1-4.5z' },
  review: { l: 'M27 16a11 11 0 1 1-4-8.5M23 2v6h6', s: 'M14.5 10h3v6h5v3h-8z' },
  /* the four parts of a chapter */
  learn: { l: 'M3 6h10a3 3 0 0 1 3 3v19a3 3 0 0 0-3-3H3zM29 6H19a3 3 0 0 0-3 3v19a3 3 0 0 1 3-3h10z', s: 'M6.5 10h6v6h-6z' },
  field: { l: 'M16 23c-5-5-8-8.5-8-12.5a8 8 0 0 1 16 0c0 4-3 7.5-8 12.5zM4 28h24', s: 'M13 7.5h6v6h-6z' },
  practice: { l: 'M4 24l2-7L20 3l6 6-14 14zM16 7l6 6', s: 'M14 25h15v4H14z' },
  test: { l: 'M5 6h22v22H5zM10 17l4.5 4.5L22 13', s: 'M11 3h10v6H11z' },
  /* the chapters, each from what it teaches */
  c0: { l: 'M16 11v11M6.5 22v-5h19v5M3 22h7v6H3zM12.5 22h7v6h-7zM22 22h7v6h-7z', s: 'M12 4h8v7h-8z' },
  c1: { l: 'M4 9l14-5 10 8-4 15-17 1z', s: 'M12 13l6-2.5 4 3.5-2 7-7.5.5z' },
  c2: { l: 'M3 28h26M5 28V5h6v23M13 28V13h6v15', s: 'M21 21h6v7h-6z' },
  c3: { l: 'M3 4h16v10h-8l-4 4v-4H3z', s: 'M13 17h16v8h-4v4l-4-4h-8z' },
  c4: { l: 'M6 3h14l6 6v20H6zM20 3v6h6M10 14h12', s: 'M16 19h6v6h-6z' },
  c5: { l: 'M3 12 16 4l13 8zM7 12v12M13 12v12M19 12v12M25 12v12', s: 'M3 24h26v4H3z' },
  c6: { l: 'M4 4h24v24H4zM4 14h9M13 4v14M13 23v5M20 12h8', s: 'M20 20h8v8h-8z' },
  c7: { l: 'M4 7h24v21H4zM4 13h24M10 3v7M22 3v7', s: 'M8 21h4v4H8zM14 17h4v8h-4zM20 19h4v6h-4z' },
  c8: { l: 'M10 28V3L3 10h26L10 3M5 28h10M24 10v7', s: 'M19 17h10v7H19z' },
  c9: { l: 'M7 3v26M7 6h21v15H7M3 29h8', s: 'M12 10.5h11v6H12z' },
  c10: { l: 'M17 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM15 15.5 28 28.5M22 22.5l5-5', s: 'M7.5 8h5v5h-5z' },
  c11: { l: 'M3 28h26M20 28V10h7v18M23.5 10V4', s: 'M5 17h4v11H5zM11 6h6v22h-6z' },
  /* what a tool is for */
  contract: { l: 'M5 3h22v26H5zM10 9h12M10 14h12', s: 'M9 20h6v4H9zM17 20h6v4h-6z' },
  ask: { l: 'M3 5h26v17H16l-6 6v-6H3z', s: 'M8 12h4v4H8zM14 12h4v4h-4zM20 12h4v4h-4z' },
  compare: { l: 'M3 7h9v21H3zM16 3v26', s: 'M20 14h9v14h-9z' },
  people: { l: 'M15 9a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0zM3 28v-4a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6v4', s: 'M21 9h6v6h-6zM21 18h8v10h-8z' },
  sums: { l: 'M5 3h22v26H5zM10 8h12v5H10zM10 18h4M10 24h4', s: 'M18 17h4v8h-4z' },
  diary: { l: 'M4 6h24v22H4zM4 12h24M10 3v6M22 3v6', s: 'M17 17h7v7h-7z' },
  risk: { l: 'M16 4 29 28H3z', s: 'M14 12h4v7h-4zM14 21h4v4h-4z' },
  money: { l: 'M3 8h26v16H3zM3 13a5 5 0 0 0 5-5M29 19a5 5 0 0 0-5 5', s: 'M13 13h6v6h-6z' },
  checks: { l: 'M12 8h17M12 16h17M12 24h17M4 22h4v4H4z', s: 'M3 5h6v6H3zM3 13h6v6H3z' },
  plan: { l: 'M3 8h20v20H3zM23 8a3 3 0 0 1 6 0v20h-6M7 24V13h7v11', s: 'M14 18h5v6h-5z' },
  place: { l: 'M3 7l8-3 10 3 8-3v21l-8 3-10-3-8 3zM11 4v21M21 7v21', s: 'M14 12h4v5h-4z' },
  site: { l: 'M3 10h26v12H3zM10 10v12M22 10v12', s: 'M13.5 13.5h5v5h-5z' },
  price: { l: 'M4 4h12l13 13-12 12L4 16z', s: 'M8 8h5v5H8z' },
  door: { l: 'M7 28V4h18v24M3 28h26', s: 'M18 14h4v6h-4z' },
  way: { l: 'M28 16a12 12 0 1 1-24 0 12 12 0 0 1 24 0z', s: 'M16 7l4 9-4 9-4-9z' },
}
/* a tool finds its sign by the first rule that fits its name; the course file does not know about pictures */
const FOR = [['risk', /סיכונ|אזהרה|קשות/], ['compare', /משווים|השווא/], ['ask', /שאלות/], ['plan', /תב"ע|אדריכל|ההיתר/], ['contract', /חוזה|הסכם|חתימה/], ['deal', /^תיק (העסקה|היזם)/], ['money', /בנק|מימון|כסף/], ['price', /הצעת מחיר|למכור|שיווק|תוספת/], ['sums', /דוח אפס|עלויות|שומה|חשבון/], ['diary', /יומן|חודש|מעקב/], ['place', /שכונה|מקום/], ['people', /אנשים|בעל |מתווך|עורך דין|קונה|פגישה/], ['site', /באתר|קבלן|פיקוח/], ['door', /מסירה|המפתח|לקחים/], ['way', /עומד|Go|התמחות/]]
export const markOf = (title) => FOR.find(([, r]) => r.test(title || ''))?.[0] || 'checks'
export const chapterMark = (n) => (MARKS[`c${n}`] ? `c${n}` : 'chapters')
export const UNIT = ['learn', 'field', 'practice', 'test']
