import axios from 'axios';
import { startLoading } from './loading';

// Access token lives in memory only (not localStorage) to limit XSS exposure.
// The refresh token is an httpOnly cookie the browser sends to /api/auth automatically.
let accessToken = null;
export const setAccessToken = (t) => {
  accessToken = t;
};

const CLIENT_HEADER = { 'x-kn-client': 'web' };
const api = axios.create({ baseURL: '/api', withCredentials: true, headers: CLIENT_HEADER });

api.interceptors.request.use((cfg) => {
  if (accessToken) cfg.headers.Authorization = `Bearer ${accessToken}`;
  // Drives the top progress bar. Background polls pass { silent: true } so the bar doesn't blink every minute.
  if (!cfg.silent) cfg._stopLoading = startLoading();
  return cfg;
});

// Registered first so it runs before the refresh-retry handler below (a retry starts its own loading).
const stopLoading = (cfg) => cfg?._stopLoading?.();
api.interceptors.response.use(
  (r) => {
    stopLoading(r.config);
    return r;
  },
  (err) => {
    stopLoading(err.config);
    return Promise.reject(err);
  }
);

let refreshing = null;
const doRefresh = () => axios.post('/api/auth/refresh', null, { withCredentials: true, headers: CLIENT_HEADER });

/** Single-flight refresh. Retries once after a short delay to ride out multi-tab rotation races. */
export function refreshSession() {
  if (!refreshing) {
    refreshing = doRefresh()
      .catch(async (err) => {
        // Only a rotation race is worth retrying; "no cookie at all" (anonymous visitor) is final.
        if (err.response?.data?.error?.code !== 'REFRESH_INVALID') throw err;
        await new Promise((r) => setTimeout(r, 600));
        return doRefresh();
      })
      .then((r) => {
        setAccessToken(r.data.accessToken);
        return r.data;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

let onSessionExpired = () => {};
export const setSessionExpiredHandler = (fn) => {
  onSessionExpired = fn;
};

api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const original = err.config;
    const code = err.response?.data?.error?.code;
    if (err.response?.status === 401 && ['TOKEN_INVALID', 'AUTH_REQUIRED'].includes(code) && original && !original._retried) {
      original._retried = true;
      try {
        await refreshSession();
        return api(original);
      } catch {
        onSessionExpired();
      }
    }
    return Promise.reject(err);
  }
);

export const errorCode = (err) => err?.response?.data?.error?.code;
export const errorMessage = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.error?.message || (err?.request && !err?.response ? 'Cannot reach the server. Check your connection.' : fallback);
export const fieldErrors = (err) => err?.response?.data?.error?.details?.fields || {};

export default api;
