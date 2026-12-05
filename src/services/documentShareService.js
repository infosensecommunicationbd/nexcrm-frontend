import api from './api';

const documentShareService = {
  // shareableType: 'folder' | 'sales' | 'cloud'
  getGrants: (shareableType, shareableId) => api.get(`/document-shares/${shareableType}/${shareableId}`),
  // payload: { shareable_type, shareable_id, grantee_type: user|client|department|vault_group, grantee_id, permission: view|edit|manage }
  grant: (payload) => api.post('/document-shares', payload),
  revoke: (shareableType, shareableId, granteeType, granteeId) =>
    api.delete(`/document-shares/${shareableType}/${shareableId}/${granteeType}/${granteeId}`),
  listDepartments: () => api.get('/document-shares/departments'),
};

export default documentShareService;
