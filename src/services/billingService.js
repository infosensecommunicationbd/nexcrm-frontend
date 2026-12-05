import api from './api';
import publicApi from './publicApi';

/**
 * Billing hub (quotes + standalone invoices). Quotes keep their own service
 * (quoteService); this service owns the combined overview, the org-wide
 * standalone invoice CRUD/lifecycle, and the public invoice view.
 */
const billingService = {
  overview: async () => (await api.get('/billing/overview')).data,

  listInvoices: async (params = {}) => (await api.get('/billing/invoices', { params })).data,
  getInvoice: async (id) => (await api.get(`/billing/invoices/${id}`)).data,
  createInvoice: async (data) => (await api.post('/billing/invoices', data)).data,
  updateInvoice: async (id, data) => (await api.put(`/billing/invoices/${id}`, data)).data,
  removeInvoice: async (id) => (await api.delete(`/billing/invoices/${id}`)).data,
  sendInvoice: async (id) => (await api.post(`/billing/invoices/${id}/send`)).data,
  markPaid: async (id) => (await api.post(`/billing/invoices/${id}/mark-paid`)).data,
  voidInvoice: async (id) => (await api.post(`/billing/invoices/${id}/void`)).data,
  publicLink: async (id) => (await api.get(`/billing/invoices/${id}/public-link`)).data,

  // Public (no auth) — read-only client invoice page.
  getPublicInvoice: async (token) => (await publicApi.get(`/i/${token}`)).data,
};

export default billingService;
