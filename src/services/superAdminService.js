import api from './api';

const superAdminService = {
  getDashboard: async () => {
    const response = await api.get('/super-admin/dashboard');
    return response.data;
  },

  // Platform analytics for the dashboard (MRR/ARR, signups trend, plan mix).
  getAnalytics: async () => {
    const response = await api.get('/super-admin/analytics');
    return response.data;
  },

  getOrganizations: async (params = {}) => {
    const response = await api.get('/super-admin/organizations', { params });
    return response.data;
  },

  // Full detail for one organization (owner, plan/subscription, usage, users, tickets).
  getOrganization: async (id) => {
    const response = await api.get(`/super-admin/organizations/${id}`);
    return response.data;
  },

  toggleOrganization: async (id) => {
    const response = await api.post(`/super-admin/organizations/${id}/toggle`);
    return response.data;
  },

  getOrganizationUsers: async (orgId, params = {}) => {
    const response = await api.get(`/super-admin/organizations/${orgId}/users`, { params });
    return response.data;
  },

  getUsers: async (params = {}) => {
    const response = await api.get('/super-admin/users', { params });
    return response.data;
  },

  toggleUser: async (id) => {
    const response = await api.post(`/super-admin/users/${id}/toggle`);
    return response.data;
  },

  changeUserRole: async (id, roleSlug) => {
    const response = await api.post(`/super-admin/users/${id}/role`, { role: roleSlug });
    return response.data;
  },

  // Reset a user's password. payload: { mode: 'email' | 'generate' | 'manual',
  // password?, password_confirmation?, require_change? }. `generate` answers
  // with `temporary_password` exactly once.
  resetUserPassword: async (id, payload) => {
    const response = await api.post(`/super-admin/users/${id}/password`, payload);
    return response.data;
  },

  resendVerification: async (id) => {
    const response = await api.post(`/super-admin/users/${id}/resend-verification`);
    return response.data;
  },

  // Issue an impersonation token for a target org user; the caller keeps the
  // admin token and swaps back via the impersonation helper.
  impersonateUser: async (id) => {
    const response = await api.post(`/super-admin/users/${id}/impersonate`);
    return response.data;
  },

  deleteUser: async (id) => {
    const response = await api.delete(`/super-admin/users/${id}`);
    return response.data;
  },

  // Platform audit trail (super-admin actions).
  getAuditLog: async (params = {}) => {
    const response = await api.get('/super-admin/audit-log', { params });
    return response.data;
  },

  deleteOrganization: async (id) => {
    const response = await api.delete(`/super-admin/organizations/${id}`);
    return response.data;
  },

  assignPlan: async (orgId, planId, trialDays = null) => {
    const response = await api.post(`/super-admin/organizations/${orgId}/assign-plan`, {
      plan_id: planId,
      trial_days: trialDays,
    });
    return response.data;
  },

  // Platform-wide signup defaults (Industry + Company Size lists).
  getSignupDefaults: async () => {
    const response = await api.get('/super-admin/signup-defaults');
    return response.data;
  },

  updateSignupDefaults: async (payload) => {
    const response = await api.put('/super-admin/signup-defaults', payload);
    return response.data;
  },

  // Platform HR defaults: departments, designations, leave types. Lists are
  // keyed ({ key, name, ... }) so a rename propagates in place to managed orgs.
  getOrgDefaults: async () => {
    const response = await api.get('/super-admin/org-defaults');
    return response.data;
  },

  // Saving live-syncs the change (add / rename-in-place / remove) to every
  // managed organization; orgs switched to Custom keep their own list.
  updateOrgDefaults: async (payload) => {
    const response = await api.put('/super-admin/org-defaults', payload);
    return response.data;
  },

  // Manually re-sync the current defaults into every managed organization.
  applyOrgDefaults: async () => {
    const response = await api.post('/super-admin/org-defaults/apply');
    return response.data;
  },

  // Account limits: how many organizations one login may belong to, and whether
  // creating more needs a paid plan first ({ max_per_account, paid_plan_required }).
  getOrganizationLimits: async () => {
    const response = await api.get('/super-admin/organization-limits');
    return response.data;
  },
  updateOrganizationLimits: async (payload) => {
    const response = await api.put('/super-admin/organization-limits', payload);
    return response.data;
  },
};

export default superAdminService;
