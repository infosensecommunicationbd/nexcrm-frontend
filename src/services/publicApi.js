import axios from 'axios';

/**
 * Bare axios client for PUBLIC (unauthenticated) endpoints — booking pages and
 * shared documents. Unlike the shared `api` instance it attaches no auth token
 * and has no 401-redirect interceptor, so a logged-out visitor can load these
 * and error statuses (e.g. 409, 404) surface to the caller instead of bouncing
 * to sign-in.
 */
const API_BASE_URL = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api`
  : '/api';

const publicApi = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

export default publicApi;
