import { lazy, Suspense, useEffect } from 'react';
import { Link, Outlet, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/Layout';
import { GuestOnly, RequireAuth, RequirePublished } from './components/Guards';
import { EmptyState, PageLoader } from './components/ui';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { track } from './lib/loading';
import Landing from './pages/Landing';

/**
 * Every page except the home page is its own download, so the first visit is fast. A page's chunk
 * shows the branded loader (and the top progress bar) while it downloads, and the common member
 * pages are fetched in the background once the browser is idle, so later clicks open instantly.
 */
const preloaders = [];
const RELOAD_FLAG = 'kn-chunk-reload';

/**
 * After a new deploy, an already-open tab may ask for a page file that no longer exists.
 * Reload once to pick up the new version; if that still fails, show the error as usual.
 */
function loadChunk(importer) {
  return importer()
    .then((m) => {
      sessionStorage.removeItem(RELOAD_FLAG);
      return m;
    })
    .catch((err) => {
      if (!sessionStorage.getItem(RELOAD_FLAG)) {
        sessionStorage.setItem(RELOAD_FLAG, '1');
        window.location.reload();
        return new Promise(() => {}); // keep showing the loader while the page reloads
      }
      throw err;
    });
}

function page(importer, name = 'default', { preload = false } = {}) {
  const Component = lazy(() => track(loadChunk(importer)).then((m) => ({ default: m[name] })));
  if (preload) preloaders.push(importer);
  return Component;
}

const Register = page(() => import('./pages/Register'), 'default', { preload: true });
const VerifyOtp = page(() => import('./pages/VerifyOtp'));
const Login = page(() => import('./pages/Login'), 'default', { preload: true });
const ForgotPassword = page(() => import('./pages/ForgotPassword'));
const ProfileWizard = page(() => import('./pages/ProfileWizard'), 'default', { preload: true });
const Dashboard = page(() => import('./pages/Dashboard'), 'default', { preload: true });
const Discover = page(() => import('./pages/Discover'), 'default', { preload: true });
const ProfileDetail = page(() => import('./pages/ProfileDetail'), 'default', { preload: true });
const ShowcaseRedirect = page(() => import('./pages/ShowcaseRedirect'));
const AdvancedSearch = page(() => import('./pages/AdvancedSearch'), 'default', { preload: true });
const Settings = page(() => import('./pages/Settings'), 'default', { preload: true });
const PreferencesPage = page(() => import('./pages/Settings'), 'PreferencesPage');
const MyReports = page(() => import('./pages/MyReports'));
const Saved = page(() => import('./pages/Saved'), 'default', { preload: true });
const Interests = page(() => import('./pages/Interests'), 'default', { preload: true });
const ComingSoon = page(() => import('./pages/ComingSoon'));
const Legal = page(() => import('./pages/Legal'));
const AdminLayout = page(() => import('./components/admin/AdminLayout'), 'AdminLayout');
const AdminLogin = page(() => import('./pages/admin/AdminLogin'));
const AdminDashboard = page(() => import('./pages/admin/AdminDashboard'));
const AdminUsers = page(() => import('./pages/admin/AdminUsers'));
const AdminUserDetail = page(() => import('./pages/admin/AdminUserDetail'));
const AdminTeam = page(() => import('./pages/admin/AdminTeam'));
const AdminAudit = page(() => import('./pages/admin/AdminAudit'));
const AdminReports = page(() => import('./pages/admin/AdminReports'));
const AdminReportDetail = page(() => import('./pages/admin/AdminReportDetail'));
const AdminBanned = page(() => import('./pages/admin/AdminBanned'));

/** Downloads the common member pages in the background once the browser is idle (skipped on data-saver). */
function usePreloadPages() {
  useEffect(() => {
    if (navigator.connection?.saveData) return undefined;
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = idle(() => preloaders.forEach((load) => load().catch(() => {})), { timeout: 4000 });
    return () => cancel(id);
  }, []);
}

/** Wraps a lazy page so only the page area shows the loader; the header and menu stay put. */
const el = (Component, props) => (
  <Suspense fallback={<PageLoader />}>
    <Component {...props} />
  </Suspense>
);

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
  usePreloadPages();
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/horoscope" element={el(ComingSoon, { page: 'horoscope' })} />
      <Route path="/membership" element={el(ComingSoon, { page: 'membership' })} />
      <Route path="/terms" element={el(Legal, { doc: 'terms' })} />
      <Route path="/privacy" element={el(Legal, { doc: 'privacy' })} />
      <Route path="/disclaimer" element={el(Legal, { doc: 'disclaimer' })} />
      <Route element={<GuestOnly />}>
        <Route path="/register" element={el(Register)} />
        <Route path="/verify" element={el(VerifyOtp)} />
        <Route path="/login" element={el(Login)} />
        <Route path="/forgot-password" element={el(ForgotPassword)} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/profile/setup" element={el(ProfileWizard)} />
          <Route path="/settings" element={el(Settings)} />
          <Route path="/reports" element={el(MyReports)} />
          <Route element={<RequirePublished />}>
            <Route path="/dashboard" element={el(Dashboard)} />
            <Route path="/discover" element={el(Discover)} />
            <Route path="/search" element={el(AdvancedSearch)} />
            <Route path="/saved" element={el(Saved)} />
            <Route path="/interests" element={el(Interests)} />
            <Route path="/preferences" element={el(PreferencesPage)} />
            <Route path="/profiles/:code" element={el(ProfileDetail)} />
            <Route path="/p/:key" element={el(ShowcaseRedirect)} />
          </Route>
        </Route>
      </Route>
      <Route path="/admin" element={<AdminRoot />}>
        <Route path="login" element={el(AdminLogin)} />
        <Route element={el(AdminLayout)}>
          <Route index element={el(AdminDashboard)} />
          <Route path="users" element={el(AdminUsers)} />
          <Route path="users/:id" element={el(AdminUserDetail)} />
          <Route path="team" element={el(AdminTeam)} />
          <Route path="audit" element={el(AdminAudit)} />
          <Route path="reports" element={el(AdminReports)} />
          <Route path="reports/:id" element={el(AdminReportDetail)} />
          <Route path="banned" element={el(AdminBanned)} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
