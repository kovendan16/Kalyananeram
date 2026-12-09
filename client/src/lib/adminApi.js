import axios from 'axios';

// Separate client for the admin console: its own in-memory token and its own refresh cookie
// (scoped to /api/admin/auth), so member and admin sessions never mix.
let token = null;
export const setAdminToken = (t) => {
  token = t;
};

const HEADERS = { 'x-kn-client': 'web' };
const adminApi = axios.create({ baseURL: '/api/admin', withCredentials: true, headers: HEADERS });
adminApi.interceptors.request.use((cfg) => {
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

let refreshing = null;
export function refreshAdminSession() {
  if (!refreshing) {
    refreshing = axios
      .post('/api/admin/auth/refresh', null, { withCredentials: true, headers: HEADERS })
      .then((r) => {
        setAdminToken(r.data.accessToken);
        return r.data;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

let onExpired = () => {};
export const setAdminExpiredHandler = (fn) => {
  onExpired = fn;
};

adminApi.interceptors.response.use(
  (r) => r,
  async (err) => {
    const original = err.config;
    const code = err.response?.data?.error?.code;
    if (err.response?.status === 401 && ['TOKEN_INVALID', 'AUTH_REQUIRED'].includes(code) && original && !original._retried) {
      original._retried = true;
      try {
        await refreshAdminSession();
        return adminApi(original);
      } catch {
        onExpired();
      }
    }
    return Promise.reject(err);
  }
);

export default adminApi;
