import api from './api';

/**
 * Team Vault API client (subscriptions + credentials).
 *
 * Items have type 'subscription' or 'login'. Secrets/notes are encrypted at rest
 * server-side and are NEVER returned by list/show — only by `reveal()`. Visibility
 * is enforced by the backend ACL (admins see all; everyone else only shared items).
 */
const vaultService = {
  // ----- items -----
  listItems: async (params = {}) => {
    const response = await api.get('/vault/items', { params });
    return response.data;
  },
  getItem: async (id) => {
    const response = await api.get(`/vault/items/${id}`);
    return response.data;
  },
  createItem: async (data) => {
    const response = await api.post('/vault/items', data);
    return response.data;
  },
  updateItem: async (id, data) => {
    const response = await api.put(`/vault/items/${id}`, data);
    return response.data;
  },
  deleteItem: async (id) => {
    const response = await api.delete(`/vault/items/${id}`);
    return response.data;
  },
  /** Decrypt + return the secret/notes/2FA/backup codes once. POST so it never lands in a URL/log. */
  reveal: async (id) => {
    const response = await api.post(`/vault/items/${id}/reveal`);
    return response.data;
  },
  /**
   * Mark/restore a single backup code by position. `used` omitted → toggle.
   * `code` is sent so the server can reject a stale index. Returns the updated
   * list + counts.
   */
  toggleBackupCode: async (id, { index, code, used } = {}) => {
    const response = await api.post(`/vault/items/${id}/backup-codes/toggle`, { index, code, used });
    return response.data;
  },
  /** Autofill: items whose url/access_link host matches the given page URL (metadata only). */
  matchByUrl: async (url) => {
    const response = await api.get('/vault/items/match', { params: { url } });
    return response.data;
  },

  // ----- folders -----
  /** Every folder the user can open (creator / shared / org owner), with counts. */
  listFolders: async () => {
    const response = await api.get('/vault/folders');
    return response.data;
  },
  createFolder: async (data) => {
    const response = await api.post('/vault/folders', data);
    return response.data;
  },
  updateFolder: async (id, data) => {
    const response = await api.put(`/vault/folders/${id}`, data);
    return response.data;
  },
  /** Deletes the folder only — its credentials become unfiled, not deleted. */
  deleteFolder: async (id) => {
    const response = await api.delete(`/vault/folders/${id}`);
    return response.data;
  },
  /** File (folderId) or un-file (null) several items at once. */
  moveItems: async (ids, folderId) => {
    const response = await api.post('/vault/items/move', { ids, vault_folder_id: folderId ?? null });
    return response.data;
  },

  // Sharing is handled by the shared document-share engine — see
  // documentShareService.grant/revoke/getGrants with shareableType "vault"
  // (one credential) or "vault_folder" (a whole folder).
};

export default vaultService;
