import { Navigate, useLocation } from 'react-router-dom';
import { homeFor, useAuth } from '../lib/auth.jsx';
import { Loading } from './States.jsx';

export default function ProtectedRoute({ roles, children }) {
  const { user, ready, loggedOut } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading label="Checking your session…" />;
  if (!user && loggedOut) return <Navigate to="/" replace />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}
