import { Link, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/Layout';
import { GuestOnly, RequireAuth, RequirePublished } from './components/Guards';
import { EmptyState } from './components/ui';
import Landing from './pages/Landing';
import Register from './pages/Register';
import VerifyOtp from './pages/VerifyOtp';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ProfileWizard from './pages/ProfileWizard';
import Dashboard from './pages/Dashboard';
import Discover from './pages/Discover';
import ProfileDetail from './pages/ProfileDetail';
import ShowcaseRedirect from './pages/ShowcaseRedirect';
import AdvancedSearch from './pages/AdvancedSearch';
import Settings, { PreferencesPage } from './pages/Settings';
import MyReports from './pages/MyReports';
import Saved from './pages/Saved';
import Interests from './pages/Interests';
import ComingSoon from './pages/ComingSoon';
import { Outlet } from 'react-router-dom';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AdminLayout } from './components/admin/AdminLayout';
import AdminLogin from './pages/admin/AdminLogin';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminUsers from './pages/admin/AdminUsers';
import AdminUserDetail from './pages/admin/AdminUserDetail';
import AdminTeam from './pages/admin/AdminTeam';
import AdminAudit from './pages/admin/AdminAudit';
import AdminReports from './pages/admin/AdminReports';
import AdminReportDetail from './pages/admin/AdminReportDetail';
import AdminBanned from './pages/admin/AdminBanned';

/** Admin auth only initialises on /admin routes, so member pages never touch the admin session. */
const AdminRoot = () => (
  <AdminAuthProvider>
    <Outlet />
  </AdminAuthProvider>
);

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <EmptyState title="Page not found" body="The page you're looking for doesn't exist." action={<Link to="/" className="font-medium text-maroon-700 hover:underline">Go home</Link>} />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/horoscope" element={<ComingSoon page="horoscope" />} />
      <Route path="/membership" element={<ComingSoon page="membership" />} />
      <Route element={<GuestOnly />}>
        <Route path="/register" element={<Register />} />
        <Route path="/verify" element={<VerifyOtp />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/profile/setup" element={<ProfileWizard />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/reports" element={<MyReports />} />
          <Route element={<RequirePublished />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/search" element={<AdvancedSearch />} />
            <Route path="/saved" element={<Saved />} />
            <Route path="/interests" element={<Interests />} />
            <Route path="/preferences" element={<PreferencesPage />} />
            <Route path="/profiles/:code" element={<ProfileDetail />} />
            <Route path="/p/:key" element={<ShowcaseRedirect />} />
          </Route>
        </Route>
      </Route>
      <Route path="/admin" element={<AdminRoot />}>
        <Route path="login" element={<AdminLogin />} />
        <Route element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="users/:id" element={<AdminUserDetail />} />
          <Route path="team" element={<AdminTeam />} />
          <Route path="audit" element={<AdminAudit />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="reports/:id" element={<AdminReportDetail />} />
          <Route path="banned" element={<AdminBanned />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
