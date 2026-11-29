import { Navigate, Route, Routes } from 'react-router-dom'
import { useReviewDue } from './kit/data'
import { useUser } from './kit/session'
import Home from './pages/Home'
import Layout from './pages/Layout'
import Review from './pages/Review'
import Start from './pages/Start'
import Trophies from './pages/Trophies'
import UnitPage from './pages/Unit'

export default function App() {
  const user = useUser()
  const due = useReviewDue()
  if (!user) return <Start />
  return (
    <Layout key={user} reviewDue={due}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/level/:n" element={<Navigate to="/" replace />} />
        <Route path="/unit/:id" element={<UnitPage />} />
        <Route path="/review" element={<Review />} />
        <Route path="/mistakes" element={<Navigate to="/review" replace />} />
        <Route path="/trophies" element={<Trophies />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
