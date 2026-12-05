import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './sidebar';
import TopHeader from './TopHeader';
import useIsMobile from '../hooks/useIsMobile';
import useAuth from '../hooks/useAuth';
import { PageTitleProvider } from '../contexts/PageTitleContext';
import { ActiveTimerProvider } from '../contexts/ActiveTimerContext';
import { AttendanceProvider } from '../contexts/AttendanceContext';
import AnnouncementPopup from '../components/announcements/AnnouncementPopup';
import GuardianWidget from '../components/guardian/GuardianWidget';
import ImpersonationBanner from '../components/admin/ImpersonationBanner';
import AgencyBanner from '../components/agency/AgencyBanner';
import ServerStatusBanner from '../components/ui/ServerStatusBanner';
import PlanGate, { TrialBanner } from '../components/plan/PlanGate';

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'nexcrm-sidebar-collapsed';
const DEFAULT_FAVICON = '/favicon.png';
const DEFAULT_TITLE = 'NexCRM';

/**
 * Brand the browser tab with the org: swap the favicon to the org's logo and
 * the tab title to the org name. Both fall back to the NexCRM defaults when no
 * logo/name is set or the user signs out.
 */
function useOrgBranding(logoUrl, orgName) {
  useEffect(() => {
    const link = document.querySelector('link[rel="icon"]');
    if (link) link.href = logoUrl || DEFAULT_FAVICON;
    document.title = orgName || DEFAULT_TITLE;
    return () => {
      if (link) link.href = DEFAULT_FAVICON;
      document.title = DEFAULT_TITLE;
    };
  }, [logoUrl, orgName]);
}

function getStoredSidebarCollapsed() {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(getStoredSidebarCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isMobile = useIsMobile();
  const location = useLocation();
  const { user } = useAuth();
  useOrgBranding(user?.organization?.logo_url, user?.organization?.name);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_STORAGE_KEY,
        sidebarCollapsed ? 'true' : 'false'
      );
    } catch {
      // Ignore storage failures and keep the layout functional.
    }
  }, [sidebarCollapsed]);

  // Close mobile sidebar on resize to desktop
  useEffect(() => {
    if (!isMobile) setMobileOpen(false);
  }, [isMobile]);

  // Picking a page from the mobile drawer should dismiss it — otherwise the nav
  // covers the page you just opened until you tap elsewhere. `location.key`
  // changes on every navigation, so re-selecting the current page closes it too.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.key]);

  const sidebarWidth = isMobile ? '0px' : (sidebarCollapsed ? '3.75rem' : '15rem');

  return (
    <PageTitleProvider>
    <ActiveTimerProvider>
    <AttendanceProvider>
    <div className="min-h-screen bg-slate-100">
      {/* Mobile backdrop overlay */}
      {isMobile && mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm transition-opacity"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <Sidebar
        collapsed={isMobile ? false : sidebarCollapsed}
        onToggle={() => isMobile ? setMobileOpen(false) : setSidebarCollapsed((current) => !current)}
        sidebarWidth={isMobile ? '15rem' : (sidebarCollapsed ? '3.75rem' : '15rem')}
        isMobile={isMobile}
        mobileOpen={mobileOpen}
      />
      <TopHeader
        sidebarWidth={sidebarWidth}
        onMenuToggle={() => setMobileOpen((o) => !o)}
        isMobile={isMobile}
      />
      <main
        className="flex h-[100dvh] flex-col pt-12 transition-all duration-300 ease-in-out"
        style={{ marginInlineStart: sidebarWidth }}
      >
        <ServerStatusBanner />
        <ImpersonationBanner />
        <AgencyBanner />
        <TrialBanner />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-2 py-1.5 sm:px-2.5 sm:py-1.5">
          <PlanGate>
            <Outlet />
          </PlanGate>
        </div>
      </main>
      <AnnouncementPopup />
      <GuardianWidget />
    </div>
    </AttendanceProvider>
    </ActiveTimerProvider>
    </PageTitleProvider>
  );
}
