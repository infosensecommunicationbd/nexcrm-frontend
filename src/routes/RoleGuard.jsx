import { useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import AccessDenied from '../components/ui/AccessDenied';
import { permissionKeyForPath } from '../config/navigation';

/**
 * Guards a page by two layers:
 *   1. the legacy role-group baseline (allowedRoles), and
 *   2. the organization's granular Role & Permission matrix — the page's
 *      "{page}.view" must be enabled for the user's role.
 * Either failing shows the friendly Access Denied screen. Owners / super-admins
 * have full access, and access fails open while permissions are still loading.
 */
export default function RoleGuard({ allowedRoles, children }) {
  const { user, can } = useAuth();
  const location = useLocation();

  const isAllRoles = allowedRoles.includes('all');
  const userRoleSlug = user?.role?.slug || user?.role;

  if (!isAllRoles && (!userRoleSlug || !allowedRoles.includes(userRoleSlug))) {
    return <AccessDenied />;
  }

  const pageKey = permissionKeyForPath(location.pathname);
  if (pageKey && !can(pageKey, 'view')) {
    return <AccessDenied />;
  }

  return children;
}
