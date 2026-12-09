import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageLoader } from './ui';

export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageLoader />;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

/** Browsing needs a published profile; send members to the wizard until it's complete. */
export function RequirePublished() {
  const { profile } = useAuth();
  if (!profile?.isPublished) return <Navigate to="/profile/setup" replace />;
  return <Outlet />;
}

export function GuestOnly() {
  const { status, profile } = useAuth();
  if (status === 'loading') return <PageLoader />;
  if (status === 'authenticated') return <Navigate to={profile?.isPublished ? '/dashboard' : '/profile/setup'} replace />;
  return <Outlet />;
}
