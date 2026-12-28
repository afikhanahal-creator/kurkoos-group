/* A screen that stayed open takes the new version by itself. When somebody comes back to it, or moves to another page, it asks which files the site serves now (one small page from the CDN, never the database),
   and if they changed it loads again, at the same place. Only from a page where nobody is in the middle of something: never in a lesson, a tool, the deal, daily practice or the simulator, never with a window open,
   words in a field or no connection. Then it waits for the next quiet page. What was done is kept on the device and sent before the page closes (Portal.jsx) */
const QUIET = ['', 'map', 'me', 'files', 'words', 'about', 'tools'], BACK = 60e3, MOVE = 10 * 60e3
export const filesOf = (html) => [...new Set(String(html).match(/\/assets\/[\w.-]+\.(?:js|css)/g) || [])].sort()
export const isNew = (mine, now) => mine.length > 0 && now.length > 0 && now.some((f) => !mine.includes(f))
export const isQuiet = (hash) => QUIET.includes(String(hash).replace(/^#?\/?/, ''))
export function keepFresh(page = '/academy') {
  const mine = filesOf(document.documentElement.outerHTML); let last = Date.now(), next = null, asking = false
  const calm = () => isQuiet(location.hash) && navigator.onLine && !document.querySelector('dialog[open]') && ![...document.querySelectorAll('input:not([type=checkbox], [type=radio], [type=range]), textarea')].some((x) => x === document.activeElement || x.value)
  /* one try for each version: if the old one is served again, it is not loaded in a circle */
  const load = () => { if (!next || !calm()) return; const id = next.join(); try { if (sessionStorage.getItem('acad-fresh') === id) return; sessionStorage.setItem('acad-fresh', id) } catch { return } location.reload() }
  const ask = async (wait) => {
    if (next) { load(); return } if (asking || !navigator.onLine || Date.now() - last < wait) return
    asking = true; last = Date.now()
    try { const r = await fetch(page, { cache: 'no-store', credentials: 'omit' }), now = r.ok ? filesOf(await r.text()) : []; if (isNew(mine, now)) next = now } catch { /* no connection: the next time */ } finally { asking = false }
    if (document.visibilityState === 'visible') load()
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ask(BACK) }); window.addEventListener('pageshow', (e) => { if (e.persisted) ask(BACK) }); window.addEventListener('hashchange', () => setTimeout(() => ask(MOVE), 0))
}
