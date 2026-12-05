import api from './api';

const planService = {
  getAll: async (params = {}) => {
    const response = await api.get('/plans', { params });
    return response.data;
  },
  /** Active plans readable by any authenticated user (for org subscription views). */
  getPublic: async () => {
    const response = await api.get('/subscription/plans');
    return response.data;
  },
  /** Active plans for the public landing page — no token needed. */
  getPricing: async () => {
    const response = await api.get('/public/plans');
    return response.data;
  },
  /** Module catalog for the super-admin plan editor's entitlements checklist. */
  getModules: async () => {
    const response = await api.get('/plans/modules');
    return response.data;
  },
  /** Current org's subscription. */
  getCurrentSubscription: async () => {
    const response = await api.get('/subscription/current');
    return response.data;
  },
  /**
   * Start a self-serve Stripe Checkout for the given plan. Returns the API
   * envelope; on success data.checkout_url is the hosted Stripe page to
   * redirect the browser to.
   */
  checkout: async (planId) => {
    const response = await api.post('/subscription/checkout', { plan_id: planId });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/plans/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/plans', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/plans/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/plans/${id}`);
    return response.data;
  },
};

export default planService;
