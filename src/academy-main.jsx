/* The students' own entry (academy-app.html, served for /academy). It loads nothing of the website, the admin or the database client */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import ErrorBoundary, { reloadOnce } from './components/ErrorBoundary.jsx'
import Gate from './pages/academy/Gate.jsx'
import { keepFresh } from './lib/academy/fresh.js'
import './styles/fonts.css'
window.addEventListener('vite:preloadError', () => { reloadOnce('preload') })
if (import.meta.env.PROD) keepFresh()
createRoot(document.getElementById('root')).render(<StrictMode><ErrorBoundary><Gate /></ErrorBoundary></StrictMode>)
/* installs like an app. The worker keeps fonts and code only: never an answer of the server, a lesson or a file */
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => { navigator.serviceWorker.register('/academy-sw.js', { scope: '/academy' }).then(() => navigator.serviceWorker.ready).then((r) => r.active?.postMessage([...new Set(performance.getEntriesByType('resource').map((x) => new URL(x.name)).filter((u) => u.origin === window.location.origin).map((u) => u.pathname))])).catch(() => {}) })
