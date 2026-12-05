import api from './api';
import { downloadFileWithAuth } from '../utils/downloadFile';

/**
 * Customer subscriptions (recurring billing). Named to avoid confusion with
 * the SaaS-plan subscription endpoints under /subscription/*.
 */
const subscriptionBillingService = {
  list: async (params = {}) => (await api.get('/subscriptions', { params })).data,
  get: async (id) => (await api.get(`/subscriptions/${id}`)).data,
  create: async (data) => (await api.post('/subscriptions', data)).data,
  update: async (id, data) => (await api.put(`/subscriptions/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/subscriptions/${id}`)).data,
  stats: async () => (await api.get('/subscriptions/stats')).data,
  pause: async (id) => (await api.post(`/subscriptions/${id}/pause`)).data,
  resume: async (id) => (await api.post(`/subscriptions/${id}/resume`)).data,
  cancel: async (id) => (await api.post(`/subscriptions/${id}/cancel`)).data,
  generateInvoice: async (id) => (await api.post(`/subscriptions/${id}/generate-invoice`)).data,
  duplicate: async (id) => (await api.post(`/subscriptions/${id}/duplicate`)).data,
  invoices: async (id) => (await api.get(`/subscriptions/${id}/invoices`)).data,
  // Email (or re-email) a generated invoice PDF to the customer.
  resendInvoice: async (subId, invId) => (await api.post(`/subscriptions/${subId}/invoices/${invId}/send`)).data,
  // Download any subscription invoice as a PDF (auth-aware; works without a deal link).
  downloadInvoicePdf: (subId, invId, filename) =>
    downloadFileWithAuth(`/subscriptions/${subId}/invoices/${invId}/pdf`, filename || `Invoice-${invId}.pdf`),

  // Saved payment methods (scaffold)
  paymentMethods: async (params = {}) => (await api.get('/payment-methods', { params })).data,
  createPaymentMethod: async (data) => (await api.post('/payment-methods', data)).data,
  removePaymentMethod: async (id) => (await api.delete(`/payment-methods/${id}`)).data,
};

export default subscriptionBillingService;
