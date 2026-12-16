import { Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell.jsx'
import { Empty } from './components/Ui.jsx'
import { Link } from './lib/nav.jsx'
import Calendar from './pages/Calendar.jsx'
import Categories from './pages/Categories.jsx'
import Home from './pages/Home.jsx'
import Project from './pages/Project.jsx'
import Reminders from './pages/Reminders.jsx'
import Settings from './pages/Settings.jsx'
import Suppliers from './pages/Suppliers.jsx'

export default function BudgetApp() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/projects/:id" element={<Project />} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/reminders" element={<Reminders />} />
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
