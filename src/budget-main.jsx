/* The project budgets' own entry: a separate page of the site (budget-app.html), like the finance system and the price
   quotes. It is served for /admin/budget (staff) and for /b/<token> (a read-only report), and loads nothing of the public website. */
import { loadSaveFile } from './lib/saveFile.js'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import ErrorBoundary, { reloadOnce } from './components/ErrorBoundary.jsx'
import './pages/budget/budget.css'
import './pages/budget/brand.css'

loadSaveFile() // downloads that work on a phone too

// a code file that is gone (an old page after a new deploy): one reload
window.addEventListener('vite:preloadError', () => {
  reloadOnce('preload')
})

const BudgetApp = lazy(() => import('./pages/budget/BudgetApp.jsx'))
const SharedPage = lazy(() => import('./pages/budget/SharedPage.jsx'))
const token = /^\/b\/([^/]+)/.exec(window.location.pathname)?.[1]

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={null}>
        {token ? (
          <SharedPage token={token} />
        ) : (
          <BrowserRouter basename="/admin/budget">
            <BudgetApp />
          </BrowserRouter>
        )}
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
)
