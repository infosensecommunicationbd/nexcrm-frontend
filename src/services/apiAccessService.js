import api from './api';

/**
 * API tokens & outgoing webhooks (Settings → Integrations). Org-admin only
 * and gated by the `api` plan module on the backend; the plain-text token
 * and the webhook signing secret come back exactly once, at creation.
 */
const apiAccessService = {
  // API tokens
  listTokens:   ()           => api.get('/settings/integrations/api-tokens'),
  createToken:  (payload)    => api.post('/settings/integrations/api-tokens', payload),
  revokeToken:  (id)         => api.delete(`/settings/integrations/api-tokens/${id}`),

  // Webhook endpoints + delivery log
  listWebhooks:      ()              => api.get('/settings/integrations/webhooks'),
  createWebhook:     (payload)       => api.post('/settings/integrations/webhooks', payload),
  updateWebhook:     (id, payload)   => api.put(`/settings/integrations/webhooks/${id}`, payload),
  deleteWebhook:     (id)            => api.delete(`/settings/integrations/webhooks/${id}`),
  listDeliveries:    (id, params)    => api.get(`/settings/integrations/webhooks/${id}/deliveries`, { params }),
};

export default apiAccessService;
