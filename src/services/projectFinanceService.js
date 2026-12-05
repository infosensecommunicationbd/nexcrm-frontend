import api from './api';

// Project-scoped finance: quotations live on the global /quotes (filtered by
// project_id via quoteService); vendor bills (AP), client invoices (AR), internal
// expenses and the rollup summary are project-scoped here. Vendor/client payments
// reuse the record-scoped services in dealLifecycleService (they take a record id,
// not a deal). Each call returns the unwrapped { success, message, data } body.
const base = (projectId) => `/projects/${projectId}`;

const projectFinanceService = {
  getSummary: async (projectId) => (await api.get(`${base(projectId)}/financial-summary`)).data,

  // Vendor cost records (purchases / accounts payable)
  listVendorCosts: async (projectId, params = {}) => (await api.get(`${base(projectId)}/vendor-costs`, { params })).data,
  createVendorCost: async (projectId, data) => (await api.post(`${base(projectId)}/vendor-costs`, data)).data,
  updateVendorCost: async (projectId, id, data) => (await api.put(`${base(projectId)}/vendor-costs/${id}`, data)).data,
  deleteVendorCost: async (projectId, id) => (await api.delete(`${base(projectId)}/vendor-costs/${id}`)).data,

  // Client invoices (accounts receivable)
  listInvoices: async (projectId, params = {}) => (await api.get(`${base(projectId)}/invoices`, { params })).data,
  createInvoice: async (projectId, data) => (await api.post(`${base(projectId)}/invoices`, data)).data,
  updateInvoice: async (projectId, id, data) => (await api.put(`${base(projectId)}/invoices/${id}`, data)).data,
  deleteInvoice: async (projectId, id) => (await api.delete(`${base(projectId)}/invoices/${id}`)).data,
  sendInvoice: async (projectId, id, payload = {}) => (await api.post(`${base(projectId)}/invoices/${id}/send`, payload)).data,
  // Authenticated PDF download (the route requires a bearer token, so fetch as a
  // blob through the axios instance rather than opening a raw URL).
  downloadInvoicePdf: async (projectId, id, filename = 'invoice.pdf') => {
    const res = await api.get(`${base(projectId)}/invoices/${id}/pdf`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // Internal project expenses
  listExpenses: async (projectId, params = {}) => (await api.get(`${base(projectId)}/expenses`, { params })).data,
  createExpense: async (projectId, data) => (await api.post(`${base(projectId)}/expenses`, data)).data,
  updateExpense: async (projectId, id, data) => (await api.put(`${base(projectId)}/expenses/${id}`, data)).data,
  deleteExpense: async (projectId, id) => (await api.delete(`${base(projectId)}/expenses/${id}`)).data,
};

export default projectFinanceService;
