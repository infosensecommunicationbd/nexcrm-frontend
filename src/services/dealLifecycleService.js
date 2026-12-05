import api from './api';

// Sub-Deals / Client POs
export const subDealService = {
  getAll: async (dealId, params = {}) => {
    const response = await api.get(`/deals/${dealId}/sub-deals`, { params });
    return response.data;
  },
  getById: async (dealId, subDealId) => {
    const response = await api.get(`/deals/${dealId}/sub-deals/${subDealId}`);
    return response.data;
  },
  create: async (dealId, data) => {
    const response = await api.post(`/deals/${dealId}/sub-deals`, data);
    return response.data;
  },
  update: async (dealId, subDealId, data) => {
    const response = await api.put(`/deals/${dealId}/sub-deals/${subDealId}`, data);
    return response.data;
  },
  delete: async (dealId, subDealId) => {
    const response = await api.delete(`/deals/${dealId}/sub-deals/${subDealId}`);
    return response.data;
  },
  revise: async (dealId, subDealId, data) => {
    const response = await api.post(`/deals/${dealId}/sub-deals/${subDealId}/revise`, data);
    return response.data;
  },
};

// Vendor Cost Records
export const vendorCostService = {
  getAll: async (dealId, params = {}) => {
    const response = await api.get(`/deals/${dealId}/vendor-costs`, { params });
    return response.data;
  },
  create: async (dealId, data) => {
    const response = await api.post(`/deals/${dealId}/vendor-costs`, data);
    return response.data;
  },
  update: async (dealId, recordId, data) => {
    const response = await api.put(`/deals/${dealId}/vendor-costs/${recordId}`, data);
    return response.data;
  },
  delete: async (dealId, recordId) => {
    const response = await api.delete(`/deals/${dealId}/vendor-costs/${recordId}`);
    return response.data;
  },
};

// Vendor Payments
export const vendorPaymentService = {
  getAll: async (vendorCostId) => {
    const response = await api.get(`/vendor-costs/${vendorCostId}/payments`);
    return response.data;
  },
  create: async (vendorCostId, data) => {
    const response = await api.post(`/vendor-costs/${vendorCostId}/payments`, data);
    return response.data;
  },
  delete: async (vendorCostId, paymentId) => {
    const response = await api.delete(`/vendor-costs/${vendorCostId}/payments/${paymentId}`);
    return response.data;
  },
};

// Invoices
export const invoiceService = {
  getAll: async (dealId, params = {}) => {
    const response = await api.get(`/deals/${dealId}/invoices`, { params });
    return response.data;
  },
  create: async (dealId, data) => {
    const response = await api.post(`/deals/${dealId}/invoices`, data);
    return response.data;
  },
  update: async (dealId, invoiceId, data) => {
    const response = await api.put(`/deals/${dealId}/invoices/${invoiceId}`, data);
    return response.data;
  },
  delete: async (dealId, invoiceId) => {
    const response = await api.delete(`/deals/${dealId}/invoices/${invoiceId}`);
    return response.data;
  },
  // Full printable-document payload: invoice + line items + payments, plus the
  // seller (org) and resolved buyer (company/contact) blocks.
  getDocument: async (dealId, invoiceId) => {
    const response = await api.get(`/deals/${dealId}/invoices/${invoiceId}/document`);
    return response.data;
  },
  // Email the invoice to the customer with the PDF auto-attached. `to` defaults
  // server-side to the invoice's contact/company email when omitted.
  send: async (dealId, invoiceId, payload) => {
    const response = await api.post(`/deals/${dealId}/invoices/${invoiceId}/send`, payload);
    return response.data;
  },
  // Server-rendered invoice PDF as a Blob (for a real "Download PDF", distinct
  // from the browser's print-to-PDF).
  pdf: async (dealId, invoiceId) => {
    const response = await api.get(`/deals/${dealId}/invoices/${invoiceId}/pdf`, { responseType: 'blob' });
    return response.data;
  },
};

// Client Payments
export const clientPaymentService = {
  getAll: async (invoiceId) => {
    const response = await api.get(`/invoices/${invoiceId}/payments`);
    return response.data;
  },
  create: async (invoiceId, data) => {
    const response = await api.post(`/invoices/${invoiceId}/payments`, data);
    return response.data;
  },
  delete: async (invoiceId, paymentId) => {
    const response = await api.delete(`/invoices/${invoiceId}/payments/${paymentId}`);
    return response.data;
  },
};

// Deal Lifecycle
export const dealLifecycleService = {
  updateStatus: async (dealId, lifecycleStatus) => {
    const response = await api.post(`/deals/${dealId}/lifecycle`, { lifecycle_status: lifecycleStatus });
    return response.data;
  },
  getFinancialSummary: async (dealId) => {
    const response = await api.get(`/deals/${dealId}/financial-summary`);
    return response.data;
  },
};
