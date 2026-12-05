import { useLocation } from 'react-router-dom';
import useAuth from './useAuth';
import { permissionKeyForPath } from '../config/navigation';

/**
 * Permission helper bound to the current page. Derives the Role & Permission
 * catalog key from the route (or an explicit override) and returns view/create/
 * edit/delete flags so pages can hide controls the role can't use.
 *
 * Fails open (returns true) for owners/super-admins, while permissions load, and
 * for pages with no catalog key — see useAuth().can.
 */
export default function usePagePermissions(explicitKey) {
  const { can } = useAuth();
  const location = useLocation();
  const pageKey = explicitKey ?? permissionKeyForPath(location.pathname);

  return {
    pageKey,
    can: (action = 'view') => can(pageKey, action),
    canView: can(pageKey, 'view'),
    canCreate: can(pageKey, 'create'),
    canEdit: can(pageKey, 'edit'),
    canDelete: can(pageKey, 'delete'),
  };
}
