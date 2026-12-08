/* The quotes system's own entry (quotes-app.html, served for /admin/quotes and /q/<token> by rewrites in vercel.json),
   like the finance system: a phone that opens a quote link downloads React, the Supabase client and the quotes code,
   and nothing of the public website. */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import ErrorBoundary, { reloadOnce } from './components/ErrorBoundary.jsx'
import QuotesApp from './pages/quotes/QuotesApp.jsx'

// iOS applies :active (the press feedback) only when the page listens to touchstart
document.addEventListener('touchstart', () => {}, { passive: true })
// a code file that is gone (an old page after a new deploy): one reload
window.addEventListener('vite:preloadError', () => { reloadOnce('preload') })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <QuotesApp />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
