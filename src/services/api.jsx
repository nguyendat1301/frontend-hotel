import axios from 'axios';
import { AUTH_SESSION_EXPIRED_EVENT } from './authEvents';


const api = axios.create({
  baseURL: import.meta.env.VITE_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add token to requests (nếu cần fallback)
api.interceptors.request.use(
  (config) => {
    const csrfToken = document.cookie.split('; ').find((cookie) => cookie.startsWith('csrfToken='))?.split('=').slice(1).join('=');
    if (csrfToken && ['post', 'put', 'patch', 'delete'].includes(config.method?.toLowerCase())) {
      config.headers['X-CSRF-Token'] = decodeURIComponent(csrfToken);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const unauthenticatedEndpoints = new Set([
  '/login',
  '/google-login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/logout',
  '/refresh',
  '/profile',
  '/chatbot',
]);

const noRefreshEndpoints = new Set([
  '/login',
  '/google-login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/logout',
  '/refresh',
  '/chatbot',
]);

const getRequestPath = (url = '') => {
  const pathname = new URL(url, window.location.origin).pathname;
  return pathname.replace(/^\/api(?=\/)/, '').replace(/\/$/, '') || '/';
};

let refreshPromise = null;

// Refresh expired access tokens once before failing the request or expiring the session.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const requestPath = getRequestPath(originalRequest?.url);
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !noRefreshEndpoints.has(requestPath)
    ) {
      originalRequest._retry = true;
      try {
        refreshPromise = refreshPromise || api.post('/refresh').finally(() => {
          refreshPromise = null;
        });
        await refreshPromise;
        return api(originalRequest);
      } catch {
        if (!unauthenticatedEndpoints.has(requestPath)) {
          window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
        }
        return Promise.reject(error);
      }
    }
    if (
      error.response?.status === 401 &&
      !unauthenticatedEndpoints.has(requestPath)
    ) {
      window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  }
);

export default api;
