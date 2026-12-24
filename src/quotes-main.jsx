/* The price quotes' own entry: a separate page of the site (quotes-app.html), like the finance system. It is served for
   /admin/quotes (staff) and for /q/<token> (a customer who got a link), and loads nothing of the public website. */
import { loadSaveFile } from './lib/saveFile.js'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import ErrorBoundary, { reloadOnce } from './components/ErrorBoundary.jsx'
import './pages/quotes/quotes.css'
import { Toaster } from './pages/quotes/components/ui.jsx'

loadSaveFile() // downloads that work on a phone too

// a code file that is gone (an old page after a new deploy): one reload
window.addEventListener('vite:preloadError', () => { reloadOnce('preload') })

const QuotesApp = lazy(() => import('./pages/quotes/QuotesApp.jsx'))
const SharedPage = lazy(() => import('./pages/quotes/SharedPage.jsx'))
const token = /^\/q\/([^/]+)/.exec(window.location.pathname)?.[1]

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={null}>
        {token ? <SharedPage token={token} /> : <BrowserRouter basename="/admin/quotes"><QuotesApp /></BrowserRouter>}
      </Suspense>
      <Toaster />
    </ErrorBoundary>
  </StrictMode>,
)
