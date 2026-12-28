import { useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Icon, useFull, useKeys } from '../library/ui.jsx'
import { Case, Clock, Study } from './Lesson.jsx'
import Live, { liveTitle } from './Live.jsx'
import Plate from './Plate.jsx'
import Scene from './Scene.jsx'
import Play, { gameTitle } from './Play.jsx'
import { gameItems } from '../../lib/academy/core.js'

/* Teaching mode: one idea on a screen, for a television, a projector or a shared screen. Arrows move, F fills the screen.
   The mentor's own notes are never on this screen: they open in a separate window that is not shared */
export default function Deck({ l, by, onClose, teacher, onNext, skin }) {
  const root = useRef(null), [at, setAt] = useState(0), [dir, setDir] = useState(1), [full, toggle, canFull] = useFull(root), win = useRef(null), [notes, setNotes] = useState(false)
  const S = useMemo(() => [['title'], l.aims.length && ['aims'], l.case.q && ['case'], l.scene.k && ['scene'], ...l.ideas.map((_, i) => ['idea', i]), l.ex && ['ex'], ...['words', 'steps'].map((g) => gameItems(l, g).length && ['play', g]), l.field.steps.length && ['field'], l.study.title && ['study'], gameItems(l, 'traps').length && ['play', 'traps'], l.traps.length && ['traps'], l.live && ['live'], l.do && ['do'], l.ask.length && ['ask'], ['take']].filter(Boolean), [l])
  const [k, i] = S[at], go = (d) => { const n = at + d; if (n >= 0 && n < S.length) { setDir(d); setAt(n) } }
  useKeys({ ArrowLeft: () => go(1), ArrowRight: () => go(-1), PageDown: () => go(1), PageUp: () => go(-1), ' ': () => go(1), Home: () => go(-at), f: toggle, F: toggle, 'כ': toggle, Escape: () => !document.fullscreenElement && onClose() })
  useEffect(() => { root.current?.querySelector('.ac-stage')?.scrollTo(0, 0) }, [at])
  useEffect(() => () => win.current?.close(), [])
  const tell = { title: 'קפה, ומה עשיתם מאז הפעם הקודמת.', aims: l.goal, case: 'נותנים לכולם לבחור לפני שלוחצים.', scene: 'מסבירים לפי סדר ההופעה. "שוב" מפעיל מחדש.', field: l.field.say, study: 'שואלים: איזה מידע חסר?', do: 'עשר דקות, ואז מחליפים.', play: 'כולם אומרים בקול, ורק אז לוחצים.', live: 'משנים מספר אחד בכל פעם, ושואלים מה יקרה לפני שמזיזים.' }
  useEffect(() => { const w = win.current; if (!notes || !w || w.closed) return; const d = w.document, el = (t, x, s) => { const e = d.createElement(t); e.textContent = x; if (s) e.style.cssText = s; d.body.append(e) }; d.body.replaceChildren(); d.documentElement.dir = 'rtl'; d.title = 'הערות מנחה'; d.body.style.cssText = 'font:20px/1.5 Arial;margin:24px;background:#07293a;color:#fff'; el('small', `מסך ${at + 1} מתוך ${S.length}`, 'opacity:.7'); el('h1', k === 'idea' ? l.ideas[i][0] : l.title, 'font-size:28px;margin:6px 0 18px'); if (tell[k]) el('p', tell[k]); if (k === 'title' && l.open) { el('b', 'פותחים ככה'); el('p', l.open) } if (['idea', 'ex', 'field', 'take'].includes(k) && l.story.length) { el('b', 'סיפורים שאפשר לספר'); for (const s of l.story) el('p', `• ${s}`) } if (S[at + 1]) el('p', `אחר כך: ${{ aims: 'מה תדעו', case: 'מקרה', scene: 'תרשים', idea: 'רעיון', ex: 'דוגמה', field: 'בשטח', study: 'מקרה בוחן', traps: 'טעויות', live: 'כלי חי', play: 'משחק', do: 'תרגול', ask: 'שאלות', take: 'סיכום' }[S[at + 1][0]]}`, 'opacity:.7') }) // eslint-disable-line react-hooks/exhaustive-deps
  const body = {
    title: () => <><p className="ac-kick">{l.n ? `פרק ${l.n}` : 'פתיחה'}</p><h1 className="huge">{l.title}</h1><p className="sub">{l.sub}</p></>,
    aims: () => <><h2>בסוף המפגש תדעו</h2><ul className="ac-take">{l.aims.map((a, n) => <li key={a} className="rise" style={{ '--d': n }}><Icon n="check" size={30} /> {a}</li>)}</ul></>,
    case: () => <><p className="ac-kick">מה אתם הייתם עושים?</p><Case c={l.case} /></>, scene: () => <Scene scene={l.scene} label={l.title} />,
    idea: () => <><p className="ac-kick">{i + 1} מתוך {l.ideas.length}</p><Plate k={l.spots?.[i]} idea blue className="ac-spot" /><h2>{l.ideas[i][0]}</h2><p className="body">{l.ideas[i][1]}</p></>, ex: () => <><p className="ac-kick">דוגמה להמחשה</p><p className="body">{l.ex}</p></>,
    field: () => <><h2>{l.field.title}</h2><ol className="ac-path">{l.field.steps.map(([h, t], n) => <li key={h} className="rise" style={{ '--d': n }}><b>{h}</b><p>{t}</p></li>)}</ol></>, study: () => <Study s={l.study} />,
    play: () => <><h2>{gameTitle(i)}</h2><Play key={i} kind={i} l={l} /></>,
    traps: () => <><h2>טעויות נפוצות</h2><ul className="ac-traps">{l.traps.map(([a, , c]) => <li key={a}><h4>{a}</h4><p className="ac-good">{c}</p></li>)}</ul></>, live: () => <><h2>{liveTitle(l.live)}</h2><Live kind={l.live} data={l.data} /></>,
    do: () => <><h2>מתרגלים יחד</h2><p className="body">{l.do}</p><Clock minutes={10} /></>, ask: () => <><h2>מדברים על זה</h2><ul className="ac-asks">{l.ask.map((q) => <li key={q}>{q}</li>)}</ul></>,
    take: () => <><p className="ac-kick">לוקחים הביתה</p><h1 className="huge">{l.take}</h1><p className="body"><b>המשימה:</b> {l.home}</p></>,
  }
  return <div className="ac ac-deck" {...skin} ref={root} dir="rtl" role="dialog" aria-modal="true" aria-label={`מצב הדרכה: ${l.title}`}>
    <div className={`ac-stage is-${k}`}><div className="ac-slide" key={at} data-dir={dir} aria-live="polite">{body[k]()}</div></div>
    <div className="ac-deckbar"><img src="/kurkoos-logo-h-white.svg" alt="קבוצת קורקוס" /><progress max={S.length} value={at + 1} aria-label={`מסך ${at + 1} מתוך ${S.length}`} /><small>© {new Date().getFullYear()} קבוצת קורקוס | כל הזכויות שמורות</small>{teacher && <Btn icon="list" text="הערות מנחה" on={notes} onClick={() => { const w = window.open('', 'acad-notes', 'width=520,height=640'); win.current = w; setNotes(!!w); if (!w) window.alert('הדפדפן חסם את החלון. מאשרים חלונות קופצים לאתר ומנסים שוב.') }} />}{canFull && <Btn icon={full ? 'unfull' : 'full'} label="מסך מלא (F)" onClick={toggle} />}<Btn icon="prev" label="הקודם" onClick={() => go(-1)} disabled={!at} />{at === S.length - 1 && onNext ? <Btn icon="next" text="לפרק הבא" onClick={onNext} /> : <Btn icon="next" label="הבא" onClick={() => go(1)} disabled={at === S.length - 1} />}<Btn icon="close" label="סגירה (Esc)" onClick={onClose} /></div>
  </div>
}
