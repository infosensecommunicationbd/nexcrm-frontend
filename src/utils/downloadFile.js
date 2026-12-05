import api from '../services/api';

/**
 * Download a Bearer-protected file through the authenticated axios `api` client.
 *
 * Plain `<a href>` navigations do NOT carry the Sanctum `Authorization` header,
 * so any download route behind `auth:sanctum` responds 401. This helper fetches
 * the file as a blob via the `api` instance (which injects the token), builds an
 * object URL, and triggers a client-side save.
 *
 * IMPORTANT: `url` must be relative to the axios baseURL (which already ends in
 * `/api`), e.g. `/projects/12/files/5/download` — do NOT include the `/api` prefix.
 *
 * @param {string} url      API path relative to the axios baseURL (no `/api` prefix).
 * @param {string} filename Suggested download filename.
 */
export async function downloadFileWithAuth(url, filename) {
  const res = await api.get(url, { responseType: 'blob' });
  const blobUrl = window.URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename || 'download';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
}

/**
 * Fetch a Bearer-protected file as a blob and return an object URL for inline
 * preview (img/iframe) or opening in a new tab. The caller owns the URL and must
 * call `window.URL.revokeObjectURL(url)` when done to avoid leaking memory.
 *
 * `url` is relative to the axios baseURL (no `/api` prefix), like the helper above.
 *
 * @param {string} url API path relative to the axios baseURL.
 * @returns {Promise<string>} object URL for the fetched blob.
 */
export async function fetchFileObjectUrl(url) {
  const res = await api.get(url, { responseType: 'blob' });
  return window.URL.createObjectURL(res.data);
}

export default downloadFileWithAuth;
