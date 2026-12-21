import { BrowserRouter, Route, Routes } from 'react-router-dom'
import LoginPage from './page/LoginPage'
import ProtectedRoute from './components/ProtectedRoute'
import AdminLayout from './layouts/AdminLayout'
import DashboardPage from './page/DashboardPage'
<<<<<<< HEAD
import SessionsPage from './page/SessionsPage'
import TikTokAccountsPage from './page/TikTokAccountsPage'
import GamesPage from './page/GamesPage'
import WorkersPage from './page/WorkersPage'
import UsersPage from './page/UsersPage'
=======
import WarPage from './page/WarPage'
>>>>>>> 9deb52142e93d211813639e43d07e4b9a56878c3

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
<<<<<<< HEAD
            <Route path="/sessions" element={<SessionsPage />} />
            <Route path="/accounts" element={<TikTokAccountsPage />} />
            <Route path="/games" element={<GamesPage />} />
            <Route path="/workers" element={<WorkersPage />} />
            <Route path="/users" element={<UsersPage />} />
=======
            <Route path="/war" element={<WarPage />} />
            {/* Thêm route quản trị khác tại đây */}
>>>>>>> 9deb52142e93d211813639e43d07e4b9a56878c3
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}