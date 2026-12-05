import api from './api';

/**
 * Public "Contact Us" form + the super-admin inbox for it.
 *   POST   /contact                               -> submit      (public, 5/min per IP)
 *   GET    /super-admin/contact-inquiries         -> adminList   { items, summary, pagination }
 *   GET    /super-admin/contact-inquiries/{id}    -> adminGet
 *   PATCH  /super-admin/contact-inquiries/{id}    -> adminUpdate { status?, admin_notes? }
 *   DELETE /super-admin/contact-inquiries/{id}    -> adminDelete
 *
 * All responses use ApiResponseService { success, message, data }. `submit`
 * resolves with data: { id, reference } ("CU-00042") on a 201.
 */
const contactInquiryService = {
  submit: async (payload) => {
    const response = await api.post('/contact', payload);
    return response.data;
  },
  adminList: async (params = {}) => {
    const response = await api.get('/super-admin/contact-inquiries', { params });
    return response.data;
  },
  adminGet: async (id) => {
    const response = await api.get(`/super-admin/contact-inquiries/${id}`);
    return response.data;
  },
  adminUpdate: async (id, payload) => {
    const response = await api.patch(`/super-admin/contact-inquiries/${id}`, payload);
    return response.data;
  },
  adminDelete: async (id) => {
    const response = await api.delete(`/super-admin/contact-inquiries/${id}`);
    return response.data;
  },
};

export default contactInquiryService;
