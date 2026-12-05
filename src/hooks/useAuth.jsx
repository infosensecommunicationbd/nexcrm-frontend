import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getToken, setToken, removeToken, getDeviceToken, setDeviceToken, TOKEN_KEY } from '../utils/token';
import * as authService from '../services/authService';
import { clearAllAiChats } from '../utils/aiChatStorage';
import { ROUTES } from '../constants/routes';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [permissions, setPermissions] = useState({});
  const [fullAccess, setFullAccess] = useState(false);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);

  // Load the current user's effective module permissions whenever they change.
  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setPermissions({});
      setFullAccess(false);
      setPermissionsLoaded(false);
      return undefined;
    }
    authService.getPermissions()
      .then((res) => {
        if (cancelled) return;
        const d = res.data || {};
        setPermissions(d.permissions || {});
        setFullAccess(!!d.full_access);
        setPermissionsLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        // Fail open — never lock a user out because the permissions call failed.
        setFullAccess(true);
        setPermissionsLoaded(true);
      });
    return () => { cancelled = true; };
  }, [user?.id]);

  // Can the user access a page (default action: view)? Unmapped pages and the
  // not-yet-loaded / full-access cases all resolve to allowed.
  const can = useCallback((pageKey, action = 'view') => {
    if (!pageKey) return true;
    if (fullAccess) return true;
    if (!permissionsLoaded) return true;
    return permissions[`${pageKey}.${action}`] !== false;
  }, [fullAccess, permissionsLoaded, permissions]);

  const checkAuth = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const response = await authService.getProfile();
      setUser(response.data?.user || response.data || response);
    } catch {
      removeToken();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Keep this tab's identity in sync when the auth token changes in ANOTHER tab
  // of the same browser. The token lives in localStorage (shared across tabs), so
  // e.g. accepting an invite in a second tab could swap it underneath us. Without
  // this, the UI would keep showing the old user while every API call carries the
  // new token — the confusing "wrong avatar + access denied" state. `e.key` is
  // null on a full localStorage.clear(); only react to our token key otherwise.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== null && e.key !== TOKEN_KEY) return;
      checkAuth();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [checkAuth]);

  // Clear the per-session "skipped" flag so the login announcement pop-up shows
  // again, then store the token + user. Shared by password login and the 2FA
  // challenge completion.
  const establishSession = (response) => {
    setToken(response.data.token);
    setUser(response.data.user);
    try { sessionStorage.removeItem('nexcrm_announce_skipped'); } catch { /* ignore */ }
  };

  const login = async (email, password) => {
    // A 2FA-enabled account on an untrusted browser gets a 403 with
    // requires_2fa — the caller catches it and routes to the challenge screen.
    // A previously-trusted device skips the code via the stored device token.
    const response = await authService.login(email, password, getDeviceToken(email));
    establishSession(response);
    return response;
  };

  // Second-factor step: exchange the challenge token + code for a real session.
  // Persists the "trust this device" token when the user opted in.
  const twoFactorChallenge = async ({ email, two_factor_token, code, remember_device }) => {
    const response = await authService.twoFactorChallenge({ two_factor_token, code, remember_device });
    if (remember_device && response.data?.trusted_device_token) {
      setDeviceToken(email, response.data.trusted_device_token);
    }
    establishSession(response);
    return response;
  };

  const register = async (formData) => {
    // Backend now returns no token; user must verify email before signing in.
    const response = await authService.register(formData);
    return response;
  };

  const verifyEmail = async (email, code) => {
    const response = await authService.verifyEmail(email, code);
    setToken(response.data.token);
    setUser(response.data.user);
    return response;
  };

  // One login, many organizations: switch/create both answer with a NEW token
  // pinned to the target organization. Adopt it and hard-reload onto the
  // dashboard so every per-org cache (permissions, saved views, notifications,
  // AI chats, open modals) starts clean — the same full page load QuickBooks
  // does on "Switch company". Other tabs follow via the storage event above.
  const enterOrganization = (response) => {
    setToken(response.data.token);
    clearAllAiChats();
    try { sessionStorage.removeItem('nexcrm_announce_skipped'); } catch { /* ignore */ }
    // The role is per organization: a client lands in the client portal,
    // everyone else on the workspace dashboard.
    const role = response.data?.user?.role?.slug || response.data?.user?.role || '';
    window.location.assign(role === 'client' ? ROUTES.CLIENT_DASHBOARD : ROUTES.DASHBOARD);
  };

  const switchOrganization = async (organizationId) => {
    const response = await authService.switchOrganization(organizationId);
    enterOrganization(response);
    return response;
  };

  const createOrganization = async (data) => {
    const response = await authService.createOrganization(data);
    enterOrganization(response);
    return response;
  };

  // Leave an organization you don't own. If it was the one this session is in,
  // the server hands back a session inside another of your organizations —
  // adopt it and reload; otherwise just refresh the profile in place.
  const leaveOrganization = async (organizationId) => {
    const response = await authService.leaveOrganization(organizationId);
    if (response.data?.token) {
      enterOrganization(response);
    } else if (response.data?.user) {
      setUser(response.data.user);
    }
    return response;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch {
      // proceed with local logout even if API fails
    }
    removeToken();
    clearAllAiChats();
    setUser(null);
  };

  const value = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    twoFactorChallenge,
    register,
    verifyEmail,
    logout,
    switchOrganization,
    createOrganization,
    leaveOrganization,
    checkAuth,
    permissions,
    fullAccess,
    permissionsLoaded,
    can,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
