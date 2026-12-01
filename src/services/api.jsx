import axios from 'axios';
import { AUTH_SESSION_EXPIRED_EVENT } from './authEvents';


const api = axios.create({
  baseURL: import.meta.env.VITE_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise = null;

// Add token to requests (nếu cần fallback)
api.interceptors.request.use(
  (config) => {
    return config;
  },
  (error) => Promise.reject(error)
);

const unauthenticatedEndpoints = new Set([
  '/login',
  '/google-login',
  '/refresh',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/logout',
  '/profile',
  '/chatbot',
]);

const getRequestPath = (url = '') => {
  const pathname = new URL(url, window.location.origin).pathname;
  return pathname.replace(/^\/api(?=\/)/, '').replace(/\/$/, '') || '/';
};

// Handle expired sessions without forcing a full page reload.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    const requestPath = getRequestPath(config?.url);

    if (error.response?.status !== 401 || !config) {
      return Promise.reject(error);
    }

    if (!unauthenticatedEndpoints.has(requestPath)) {
      if (config._retry) {
        window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
        return Promise.reject(error);
      }

      config._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api.post('/refresh').finally(() => {
            refreshPromise = null;
          });
        }
        await refreshPromise;
        return api(config);
      } catch (refreshError) {
        if (refreshError.response?.status === 401) {
          window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
