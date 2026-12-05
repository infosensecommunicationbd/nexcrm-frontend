import api from './api';

/**
 * Backend-backed field definitions (per-organization, per-entity-type).
 *
 * Each definition shape:
 * {
 *   id, entity_type, label, field_key, field_type,
 *   options: [{value, label}],
 *   is_system, is_required, is_visible, sort_order, group_name,
 *   created_at, updated_at
 * }
 */
const fieldDefinitionService = {
  async getAll(entityType) {
    const response = await api.get('/field-definitions', {
      params: { entity_type: entityType },
    });
    return response.data;
  },

  async create(payload) {
    const response = await api.post('/field-definitions', payload);
    return response.data;
  },

  async update(id, payload) {
    const response = await api.put(`/field-definitions/${id}`, payload);
    return response.data;
  },

  async remove(id) {
    const response = await api.delete(`/field-definitions/${id}`);
    return response.data;
  },

  async reorder(entityType, items) {
    const response = await api.post('/field-definitions/reorder', {
      entity_type: entityType,
      items,
    });
    return response.data;
  },
};

export default fieldDefinitionService;
