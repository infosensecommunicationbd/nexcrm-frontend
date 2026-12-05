/**
 * Sidebar — Primary navigation rail + HubSpot-style secondary panel.
 *
 * Two-panel architecture:
 *   1. Primary sidebar: top-level modules (collapsed = icons only, expanded = icons + labels)
 *   2. Secondary panel: full-height submenu panel that slides in from the right edge
 *      of the primary sidebar. Opens on click in BOTH collapsed and expanded modes.
 *
 * Config source: src/config/navigation/
 */
import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router-dom';
import { getVisibleNavigation, isPathInGroup, permissionKeyForNavId } from '../../config/navigation';
import useAuth from '../../hooks/useAuth';
import BrandLogo from '../../components/ui/BrandLogo';
import Tooltip from '../../components/ui/Tooltip';
import SecondaryPanel from './SecondaryPanel';
import { Icon, NavIcon, BookmarkIcon, PlanLockIcon, ICON_PATHS } from './icons';
import usePlanAccess from '../../hooks/usePlanAccess';
import { planModuleForNav } from '../../config/navigation/planModules';

const BOOKMARKS_KEY = 'nexcrm-nav-bookmarks';
const LOCKED_HINT_KEY = 'sidebar.lockedHint';

function getStoredBookmarks() {
  try { return JSON.parse(localStorage.getItem(BOOKMARKS_KEY)) || []; }
  catch { return []; }
}

/* ------------------------------------------------------------------ */
/*  Primary nav item components                                        */
/* ------------------------------------------------------------------ */

function PrimaryDirectLink({ path, icon, label, labelKey, collapsed, locked = false }) {
  const { t } = useTranslation('nav');
  const displayLabel = labelKey ? t(labelKey, { defaultValue: label }) : label;
  const link = (
    <NavLink
      to={path}
      className={({ isActive }) =>
        `flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
          isActive
            ? 'bg-[#2B3E62] text-white font-semibold'
            : 'text-slate-200 hover:bg-[#B8CCE8] hover:text-[#1C2E4D]'
        } ${collapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2'}`
      }
    >
      <NavIcon name={icon} className="w-5 h-5 flex-shrink-0" />
      {!collapsed && <span className="flex-1 truncate">{displayLabel}</span>}
      {!collapsed && locked && <PlanLockIcon />}
    </NavLink>
  );
  if (!collapsed) return link;
  return <Tooltip title={locked ? `${displayLabel} — ${t(LOCKED_HINT_KEY)}` : displayLabel}>{link}</Tooltip>;
}

function PrimaryGroupButton({ group, isActive, isOpen, collapsed, onClick }) {
  const { t } = useTranslation('nav');
  const displayLabel = group.labelKey ? t(group.labelKey, { defaultValue: group.label }) : group.label;
  const button = (
    <button
      onClick={onClick}
      className={`w-full flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
        isActive || isOpen
          ? 'bg-[#2B3E62] text-white font-semibold'
          : 'text-slate-200 hover:bg-[#B8CCE8] hover:text-[#1C2E4D]'
      } ${collapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2'}`}
    >
      <NavIcon name={group.icon} className="w-5 h-5 flex-shrink-0" />
      {!collapsed && (
        <>
          <span className="flex-1 text-start truncate">{displayLabel}</span>
          {group.planLocked && <PlanLockIcon />}
          <Icon
            d={ICON_PATHS.ChevronRight}
            className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform duration-200 opacity-70 ${isOpen ? 'rotate-90' : ''}`}
          />
        </>
      )}
    </button>
  );
  if (!collapsed) return button;
  return <Tooltip title={group.planLocked ? `${displayLabel} — ${t(LOCKED_HINT_KEY)}` : displayLabel}>{button}</Tooltip>;
}

/* ------------------------------------------------------------------ */
/*  Main Sidebar                                                       */
/* ------------------------------------------------------------------ */

export default function Sidebar({ collapsed = false, onToggle, sidebarWidth = '16rem', isMobile = false, mobileOpen = false }) {
  const { t } = useTranslation('nav');
  const { user, can } = useAuth();
  const { allows } = usePlanAccess();
  const location = useLocation();
  const sidebarRef = useRef(null);

  const [bookmarks, setBookmarks] = useState(getStoredBookmarks);
  const [activePanel, setActivePanel] = useState(null); // group id or 'bookmarks'
  const [panelTop, setPanelTop] = useState(0); // Y offset for secondary panel

  const userRole = user?.role?.slug || user?.role || '';

  // Build visible nav for this user's role, then drop anything the granular
  // Role & Permission matrix turns off (the page's own "view" permission).
  // …then mark what the organization's plan doesn't include (locked, not
  // hidden — the page shows an upgrade panel so people know what's there).
  const visibleNav = getVisibleNavigation(userRole)
    .map((entry) => {
      if (entry.children) {
        const kids = entry.children
          .filter((c) => can(permissionKeyForNavId(c.id), 'view'))
          .map((c) => ({ ...c, planLocked: !allows(planModuleForNav(c, entry)) }));
        return kids.length ? { ...entry, children: kids, planLocked: kids.every((k) => k.planLocked) } : null;
      }
      return can(permissionKeyForNavId(entry.id), 'view')
        ? { ...entry, planLocked: !allows(planModuleForNav(entry)) }
        : null;
    })
    .filter(Boolean);
  const mainItems = visibleNav.filter((e) => e.type === 'direct' || e.type === 'group');
  const footerItems = visibleNav.filter((e) => e.type === 'footer');

  // Close secondary panel on route change
  useEffect(() => { setActivePanel(null); }, [location.pathname]);

  /* ── Bookmark helpers ── */
  const allLeafItems = visibleNav.flatMap((e) => e.children || [e]).filter((i) => i.path && !i.comingSoon);

  const toggleBookmark = (path) => {
    const next = bookmarks.includes(path)
      ? bookmarks.filter((b) => b !== path)
      : [...bookmarks, path];
    setBookmarks(next);
    try { localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next)); } catch {}
  };

  const bookmarkedItems = allLeafItems.filter((item) => bookmarks.includes(item.path));

  /* ── Panel toggle ── */
  const togglePanel = (key, event) => {
    if (activePanel === key) {
      setActivePanel(null);
    } else {
      const rect = event.currentTarget.getBoundingClientRect();
      setPanelTop(rect.top);
      setActivePanel(key);
    }
  };

  /* ── Resolve active panel data ── */
  const panelGroup = activePanel === 'bookmarks'
    ? { id: 'bookmarks', label: 'Bookmarks', labelKey: 'sidebar.bookmarks', icon: 'Bookmark' }
    : visibleNav.find((g) => g.id === activePanel) || null;
  const panelItems = activePanel === 'bookmarks'
    ? bookmarkedItems
    : panelGroup?.children || [];

  return (
    <>
      {/* ── Primary sidebar ── */}
      <aside
        ref={sidebarRef}
        className={`fixed start-0 top-0 bottom-0 z-40 flex flex-col bg-[#1C2E4D] border-e border-white/10 transition-all duration-300 ease-in-out ${
          isMobile && !mobileOpen ? '-translate-x-full rtl:translate-x-full' : 'translate-x-0'
        }`}
        style={{ width: sidebarWidth }}
      >
        {/* Header */}
        <div className={`flex h-12 items-center border-b border-white/15 flex-shrink-0 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          {collapsed ? (
            <Tooltip title={t('sidebar.expandNavigation')}>
              <button
                onClick={onToggle}
                className="flex items-center justify-center h-7 w-7 rounded-md border border-white/15 text-slate-200 hover:bg-[#B8CCE8] hover:text-[#1C2E4D] hover:border-transparent transition-colors"
              >
                <Icon d={ICON_PATHS.ChevronRight} className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          ) : (
            <>
              {user?.organization?.partner_branding?.logo_url ? (
                // White-label: this organization arrived via an approved
                // white-label partner, so the partner's brand replaces the
                // NexCRM wordmark in the header ("Powered by NexCRM" sits in
                // the sidebar footer below).
                <div className="flex min-w-0 items-center gap-2">
                  <BrandLogo
                    variant="mark"
                    white
                    src={user.organization.partner_branding.logo_url}
                    alt={user.organization.partner_branding.name || undefined}
                    className="h-9 w-9 flex-shrink-0 rounded-md object-contain"
                  />
                  <Tooltip title={user.organization.partner_branding.name || ''}>
                    <span className="truncate text-sm font-semibold text-white">
                      {user.organization.partner_branding.name}
                    </span>
                  </Tooltip>
                </div>
              ) : user?.organization?.logo_url ? (
                // Custom org logo: show the mark + the company name beside it.
                <div className="flex min-w-0 items-center gap-2">
                  <BrandLogo
                    variant="mark"
                    white
                    src={user.organization.logo_url}
                    alt={user.organization.name || undefined}
                    className="h-9 w-9 flex-shrink-0 rounded-md object-contain"
                  />
                  <Tooltip title={user.organization.name || ''}>
                    <span className="truncate text-sm font-semibold text-white">
                      {user.organization.name}
                    </span>
                  </Tooltip>
                </div>
              ) : (
                // No custom logo: the default NexCRM wordmark logo.
                <BrandLogo
                  variant="full"
                  white
                  className="h-9 w-auto max-w-[9.5rem]"
                />
              )}
              <Tooltip title={t('sidebar.collapseNavigation')}>
                <button
                  onClick={onToggle}
                  className="flex items-center justify-center h-7 w-7 rounded-md border border-white/15 text-slate-200 hover:bg-[#B8CCE8] hover:text-[#1C2E4D] hover:border-transparent transition-colors"
                >
                  <Icon d={ICON_PATHS.ChevronLeft} className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </>
          )}
        </div>

        {/* Scrollable primary nav */}
        <nav data-tour="primary-nav" className={`flex-1 overflow-y-auto overflow-x-hidden pt-1.5 pb-4 space-y-1 ${collapsed ? 'px-2' : 'px-3'}`}>
          {/* Bookmarks shortcut */}
          {bookmarkedItems.length > 0 && (
            <>
              {(() => {
                const bookmarksBtn = (
                  <button
                    onClick={(e) => togglePanel('bookmarks', e)}
                    className={`w-full flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
                      activePanel === 'bookmarks'
                        ? 'bg-[#2B3E62] text-primary-200 font-semibold'
                        : 'text-primary-200/80 hover:bg-[#B8CCE8] hover:text-primary-700'
                    } ${collapsed ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5'}`}
                  >
                    <BookmarkIcon filled className="w-5 h-5 flex-shrink-0" />
                    {!collapsed && <span className="truncate">{t('sidebar.bookmarks')}</span>}
                  </button>
                );
                return collapsed ? <Tooltip title={t('sidebar.bookmarks')}>{bookmarksBtn}</Tooltip> : bookmarksBtn;
              })()}
              <div className="my-4"><div className="border-t border-white/10" /></div>
            </>
          )}

          {/* Main navigation items */}
          {mainItems.map((entry) => {
            if (entry.type === 'direct') {
              return (
                <PrimaryDirectLink
                  key={entry.id}
                  path={entry.path}
                  icon={entry.icon}
                  label={entry.label}
                  labelKey={entry.labelKey}
                  locked={entry.planLocked}
                  collapsed={collapsed}
                />
              );
            }

            /* Group — always opens secondary panel */
            const isGroupActive = isPathInGroup(entry, location.pathname);
            const isPanelOpen = activePanel === entry.id;

            return (
              <PrimaryGroupButton
                key={entry.id}
                group={entry}
                isActive={isGroupActive}
                isOpen={isPanelOpen}
                collapsed={collapsed}
                onClick={(e) => togglePanel(entry.id, e)}
              />
            );
          })}
        </nav>

        {/* Footer */}
        <div className={`flex-shrink-0 border-t border-white/10 py-4 space-y-1 ${collapsed ? 'px-2' : 'px-3'}`}>
          {!collapsed && user?.organization?.partner_branding?.logo_url && (
            <p className="px-2 pb-1 text-[11px] font-medium tracking-wide text-slate-400">
              {t('sidebar.poweredBy')}
            </p>
          )}
          {footerItems.map((item) => (
            <PrimaryDirectLink
              key={item.id}
              path={item.path}
              icon={item.icon}
              label={item.label}
              labelKey={item.labelKey}
              collapsed={collapsed}
            />
          ))}
        </div>
      </aside>

      {/* ── Secondary submenu panel (portal) ── */}
      {activePanel && panelItems.length > 0 && panelGroup && (
        <SecondaryPanel
          items={panelItems}
          sidebarWidth={sidebarWidth}
          topOffset={panelTop}
          onClose={() => setActivePanel(null)}
          bookmarks={bookmarks}
          onToggleBookmark={toggleBookmark}
          sidebarRef={sidebarRef}
        />
      )}
    </>
  );
}
