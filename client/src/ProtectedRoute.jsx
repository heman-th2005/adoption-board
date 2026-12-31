import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './AuthContext'

export default function ProtectedRoute() {
  const { user, loading, failed } = useAuth()
  const location = useLocation()
  if (loading || failed) return null
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname }} />
}
