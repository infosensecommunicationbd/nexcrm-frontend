import { useCallback, useMemo } from 'react';
import useAuth from './useAuth';
import { PLAN_MODULE_LABELS, planModuleForPath } from '../config/navigation/planModules';

/**
 * The organization's plan access (UserResource.plan_access): which modules are
 * available right now, the trial clock and the seat cap.
 *
 * Super-admins and client-portal users carry no plan_access and are never
 * gated. A missing payload (loading, older backend) also means "allow", so a
 * stale response can never lock the app — the API is the real gate.
 */
export default function usePlanAccess() {
  const { user } = useAuth();
  const access = user?.plan_access || null;
  const roleSlug = user?.role?.slug || user?.role || '';
  const gated = !!access && roleSlug !== 'super-admin' && roleSlug !== 'client';
  const modules = useMemo(() => new Set(Array.isArray(access?.modules) ? access.modules : []), [access]);

  const allows = useCallback((module) => !gated || !module || modules.has(module), [gated, modules]);
  const allowsPath = useCallback((pathname) => allows(planModuleForPath(pathname)), [allows]);
  const label = useCallback((module) => PLAN_MODULE_LABELS[module] || module, []);

  return {
    access,
    gated,
    status: access?.status || null, // trial | active | expired | free
    restricted: !!access?.restricted,
    trialDaysLeft: access?.trial_days_left ?? null,
    planName: access?.plan_name || null,
    maxUsers: access?.max_users ?? null,
    users: access?.users ?? null,
    modules: access?.modules || [],
    isOrgAdmin: roleSlug === 'organization',
    allows,
    allowsPath,
    label,
  };
}
