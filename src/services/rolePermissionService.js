import api from './api';

/**
 * Per-organization Role & Permission matrix (Settings → Role & Permission
 * Settings). Admin-only on the backend.
 */
const rolePermissionService = {
  get: async () => {
    const response = await api.get('/role-permissions');
    return response.data;
  },
  update: async (roles) => {
    const response = await api.put('/role-permissions', { roles });
    return response.data;
  },
};

export default rolePermissionService;
