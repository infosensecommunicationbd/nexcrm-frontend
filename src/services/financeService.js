import api from './api';

const financeService = {
  getOverview: async () => {
    const response = await api.get('/finance/overview');
    return response.data;
  },
  getSubDeals: async (params = {}) => {
    const response = await api.get('/finance/sub-deals', { params });
    return response.data;
  },
  getVendorCosts: async (params = {}) => {
    const response = await api.get('/finance/vendor-costs', { params });
    return response.data;
  },
  getVendorPayments: async (params = {}) => {
    const response = await api.get('/finance/vendor-payments', { params });
    return response.data;
  },
  getInvoices: async (params = {}) => {
    const response = await api.get('/finance/invoices', { params });
    return response.data;
  },
  getClientPayments: async (params = {}) => {
    const response = await api.get('/finance/client-payments', { params });
    return response.data;
  },
  getSummary: async (params = {}) => {
    const response = await api.get('/finance/summary', { params });
    return response.data;
  },
};

export default financeService;
