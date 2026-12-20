import { Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell.jsx'
import { Empty } from './components/Ui.jsx'
import { Link } from './lib/nav.jsx'
import Alerts from './pages/Alerts.jsx'
import Calendar from './pages/Calendar.jsx'
import Categories from './pages/Categories.jsx'
import Home from './pages/Home.jsx'
import Intake from './pages/Intake.jsx'
import IntakeReview from './pages/IntakeReview.jsx'
import Project from './pages/Project.jsx'
import Reminders from './pages/Reminders.jsx'
import Reports from './pages/Reports.jsx'
import Settings from './pages/Settings.jsx'
import Spending from './pages/Spending.jsx'
import Supplier from './pages/Supplier.jsx'
import Suppliers from './pages/Suppliers.jsx'

export default function BudgetApp() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/projects/:id" element={<Project />} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/reminders" element={<Reminders />} />
        <Route path="/alerts" element={<Alerts />} />
        <Route path="/spending" element={<Spending />} />
        <Route path="/intake" element={<Intake />} />
        <Route path="/intake/:id" element={<IntakeReview />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/suppliers/:id" element={<Supplier />} />
        <Route path="/suppliers" element={<Suppliers />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/settings" element={<Settings />} />
        <Route
          path="*"
          element={
            <Empty title="הדף לא נמצא">
              <Link href="/" className="btn">
                לדשבורד
              </Link>
            </Empty>
          }
        />
      </Routes>
    </Shell>
  )
}
