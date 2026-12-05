import api from './api';

/**
 * Reseller (partner) program.
 *   POST  /partners/apply             -> apply      { company_name, contact_email, website? }
 *   GET   /partners/me                -> me         { partner | null }
 *   PATCH /partners/me                -> updateMe   profile + white-label branding fields
 *   GET   /partners/dashboard         -> dashboard  { partner, organizations, estimated_monthly_commission, white_label, ... }
 *   GET   /partners/white-label       -> whiteLabelStatus  { tier, white_label }
 *   POST  /partners/white-label/checkout -> whiteLabelCheckout  { checkout_url }  ($149/mo Stripe subscription)
 *   POST  /partners/white-label/cancel   -> whiteLabelCancel    tier reverts when Stripe confirms
 *   GET   /super-admin/partners       -> adminList  { items, summary, pagination }   [super-admin only]
 *   PATCH /super-admin/partners/{id}  -> adminUpdate { status?, tier?, commission_rate? }
 *
 * All responses use ApiResponseService { success, message, data }. Commission
 * figures are ESTIMATES (billing is not live yet) — the payload names them
 * estimated_monthly_commission and the UI labels them as estimates.
 */
const partnerService = {
  apply: async (payload) => {
    const response = await api.post('/partners/apply', payload);
    return response.data;
  },
  me: async () => {
    const response = await api.get('/partners/me');
    return response.data;
  },
  updateMe: async (payload) => {
    const response = await api.patch('/partners/me', payload);
    return response.data;
  },
  dashboard: async () => {
    const response = await api.get('/partners/dashboard');
    return response.data;
  },
  whiteLabelStatus: async () => {
    const response = await api.get('/partners/white-label');
    return response.data;
  },
  whiteLabelCheckout: async () => {
    const response = await api.post('/partners/white-label/checkout');
    return response.data;
  },
  whiteLabelCancel: async () => {
    const response = await api.post('/partners/white-label/cancel');
    return response.data;
  },
  adminList: async (params = {}) => {
    const response = await api.get('/super-admin/partners', { params });
    return response.data;
  },
  adminUpdate: async (id, payload) => {
    const response = await api.patch(`/super-admin/partners/${id}`, payload);
    return response.data;
  },
};

export default partnerService;
