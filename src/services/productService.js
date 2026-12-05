import api from './api';

const productService = {
  // ── Catalog ──
  list: async (params = {}) => (await api.get('/products', { params })).data,
  get: async (id) => (await api.get(`/products/${id}`)).data,
  create: async (data) => (await api.post('/products', data)).data,
  update: async (id, data) => (await api.put(`/products/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/products/${id}`)).data,
  meta: async () => (await api.get('/products-meta')).data,
  // "Where used" / sales insight: units sold, revenue, open quotes, active subs, recent invoices.
  usage: async (id) => (await api.get(`/products/${id}/usage`)).data,

  // ── Images (gallery) ──
  images: async (id) => (await api.get(`/products/${id}/images`)).data,
  uploadImages: async (id, files) => {
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append('images[]', f));
    return (await api.post(`/products/${id}/images`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
  },
  deleteImage: async (id, imageId) => (await api.delete(`/products/${id}/images/${imageId}`)).data,
  setPrimaryImage: async (id, imageId) => (await api.post(`/products/${id}/images/${imageId}/primary`, {})).data,

  // ── Inventory ──
  inventory: async (params = {}) => (await api.get('/inventory', { params })).data,
  inventorySummary: async () => (await api.get('/inventory/summary')).data,
  movements: async (productId) => (await api.get(`/inventory/${productId}/movements`)).data,
  recordMovement: async (productId, data) => (await api.post(`/inventory/${productId}/movements`, data)).data,
};

export default productService;
