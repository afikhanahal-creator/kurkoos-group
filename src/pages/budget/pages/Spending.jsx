import { Plus } from 'lucide-react'
import { Dashboard } from '../components/Dashboard.jsx'
import { useAddExpense } from '../components/Shell.jsx'

export default function Spending() {
  const addExpense = useAddExpense()
  return (
    <Dashboard
      actions={
        <button className="btn btn--light" onClick={() => addExpense()}>
          <Plus size={18} aria-hidden />
          הוצאה חדשה
        </button>
      }
    />
  )
}
