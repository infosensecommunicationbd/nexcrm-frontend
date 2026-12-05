import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import { LABELS } from '../constants/labels';
import { getAllLeafItems, permissionKeyForPath, permissionKeyForNavId } from '../config/navigation';
import { ROUTES } from '../constants/routes';
import AiAssistant from '../components/ui/AiAssistant';
import { useAssistant } from '../contexts/AssistantContext';
import usePlanAccess from '../hooks/usePlanAccess';
import { AccountDropdown } from '../components/account-menu';
import { NotificationDropdown } from '../components/notifications';
import notificationService from '../services/notificationService';
import { useCurrentPageTitle } from '../contexts/PageTitleContext';
import { useActiveTimer } from '../contexts/ActiveTimerContext';
import { useAttendance } from '../contexts/AttendanceContext';
import { QUICK_ADD_GROUPS, matchesRole } from '../components/quick-add/QuickAddMenu';
import { fetchAllPages } from '../utils/exportCsv';
import FollowUpFormModal from '../components/follow-ups/FollowUpFormModal';
import UserAvatar from '../components/ui/UserAvatar';
import { CheckInOutCard } from '../pages/dashboard/DashboardTodayWidgets';
import StartTimerModal from '../components/time/StartTimerModal';
import projectService from '../services/projectService';
import timeLogService from '../services/timeLogService';
import { useToast } from '../components/ui/Toast';
import Tooltip from '../components/ui/Tooltip';
import { formatHHMM } from '../utils/timeFormat';
import { playNotificationChime } from '../utils/notificationSound';

const NAV_LEAF_ITEMS = getAllLeafItems();

// Last sound-alert notification this browser has chimed for, shared across
// open tabs so one new leave request chimes once, not once per tab.
const LAST_SOUND_ALERT_KEY = 'nexcrm_last_sound_alert_id';
const readLastSoundAlert = () => {
  try { return Number(localStorage.getItem(LAST_SOUND_ALERT_KEY)) || 0; } catch { return 0; }
};
const storeLastSoundAlert = (id) => {
  try { localStorage.setItem(LAST_SOUND_ALERT_KEY, String(id)); } catch { /* storage blocked */ }
};

const RECENT_SEARCH_KEY = 'nexcrm_recent_searches';
const HIDDEN_CATEGORIES_KEY = 'nexcrm_search_hidden_categories';
const MAX_RECENT_SEARCHES = 5;

// A nav leaf's "category" is its parent group (e.g. CRM, Finance); direct
// items fall back to their own id/label.
const itemCategoryId = (item) => item.parentId || item.id || item.path;
const itemCategoryLabel = (item, t) => (item.parentLabelKey && t ? t(item.parentLabelKey, { defaultValue: item.parentLabel }) : item.parentLabel) || (item.labelKey && t ? t(item.labelKey, { defaultValue: item.label }) : item.label);
const itemDisplayLabel = (item, t) => (item.labelKey && t ? t(item.labelKey, { defaultValue: item.label }) : item.label);

function loadJsonArray(key) {
  try {
    const arr = JSON.parse(window.localStorage.getItem(key) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function getPageTitle(pathname, t) {
  const match = NAV_LEAF_ITEMS.find((item) => {
    if (item.path === pathname) return true;
    if (pathname.startsWith(item.path + '/')) return true;
    return false;
  });
  if (!match) return LABELS.APP_NAME;
  return itemDisplayLabel(match, t) || itemCategoryLabel(match, t) || LABELS.APP_NAME;
}

function SearchIcon() {
  return (
    <svg className="h-4 w-4 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="m21 21-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
      />
    </svg>
  );
}

function FilterIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h7M15 6h5M4 12h11M19 12h1M4 18h3M11 18h9" />
      <circle cx="13" cy="6" r="2" />
      <circle cx="17" cy="12" r="2" />
      <circle cx="9" cy="18" r="2" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 2" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v14m-7-7h14" />
    </svg>
  );
}

function MiniPlusIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 5v14m-7-7h14" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.228 9c.549-1.165 1.918-2 3.522-2 2.071 0 3.75 1.343 3.75 3 0 1.4-1.198 2.575-2.819 2.907-.512.105-.931.519-.931 1.093V14M12 17h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

export default function TopHeader({ sidebarWidth = '16rem', onMenuToggle, isMobile = false }) {
  const { t } = useTranslation(['nav', 'common']);
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const location = useLocation();

  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [followUpQuickOpen, setFollowUpQuickOpen] = useState(false);
  const { isOpen: assistantOpen, seedMessages: assistantSeed, openAssistant, closeAssistant } = useAssistant();
  const { allows: planAllows } = usePlanAccess();
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const toast = useToast();
  const lastSoundAlertRef = useRef(0);
  const [recentSearches, setRecentSearches] = useState(() => loadJsonArray(RECENT_SEARCH_KEY));
  const [hiddenCategories, setHiddenCategories] = useState(() => loadJsonArray(HIDDEN_CATEGORIES_KEY));
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');

  const dropdownRef = useRef(null);
  const actionPanelRef = useRef(null);
  const quickAddRef = useRef(null);
  const searchInputRef = useRef(null);
  const notifButtonRef = useRef(null);

  const contextTitle = useCurrentPageTitle();
  const pageTitle = contextTitle || getPageTitle(location.pathname, t);
  const userRole = user?.role?.slug || user?.role || '';
  const isClient = userRole === 'client';
  const userName = user?.name || user?.email || t('header.user');
  const userInitials = (user?.name || user?.email || 'U')
    .split(' ')
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const hiddenSet = useMemo(() => new Set(hiddenCategories), [hiddenCategories]);

  // A nav leaf is reachable when its role allows it AND its page permission's
  // view is on (so search can't surface pages the role can't open).
  const navAllowed = (item) => matchesRole(item.roles, userRole) && can(permissionKeyForNavId(item.id), 'view');

  // Every searchable category (nav group) the current role can reach.
  const allCategories = useMemo(() => {
    const map = new Map();
    for (const item of NAV_LEAF_ITEMS) {
      if (item.comingSoon || !navAllowed(item)) continue;
      const id = itemCategoryId(item);
      if (!map.has(id)) map.set(id, { id, label: itemCategoryLabel(item, t) });
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userRole, can]);

  const accessiblePaths = useMemo(
    () => new Set(NAV_LEAF_ITEMS.filter((i) => !i.comingSoon && navAllowed(i)).map((i) => i.path)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userRole, can]
  );

  // Recents are kept across roles; only surface ones the role can still open.
  const visibleRecent = useMemo(
    () => recentSearches.filter((r) => accessiblePaths.has(r.path)).slice(0, MAX_RECENT_SEARCHES),
    [recentSearches, accessiblePaths]
  );

  const searchResults = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    const items = NAV_LEAF_ITEMS.filter(
      (item) => !item.comingSoon && navAllowed(item) && !hiddenSet.has(itemCategoryId(item))
    );

    if (!term) {
      return items.slice(0, 6);
    }

    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(term) ||
          itemDisplayLabel(item, t).toLowerCase().includes(term) ||
          item.path.toLowerCase().includes(term)
      )
      .slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, userRole, hiddenSet, can]);

  const showRecent = !searchQuery.trim() && visibleRecent.length > 0;

  const recordRecent = (item) => {
    const entry = { label: item.label, labelKey: item.labelKey || null, path: item.path, parentLabel: item.parentLabel || null, parentLabelKey: item.parentLabelKey || null };
    setRecentSearches((prev) => {
      const next = [entry, ...prev.filter((r) => r.path !== entry.path)].slice(0, MAX_RECENT_SEARCHES);
      try { window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try { window.localStorage.removeItem(RECENT_SEARCH_KEY); } catch { /* ignore */ }
  };

  const toggleCategory = (id) => {
    setHiddenCategories((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { window.localStorage.setItem(HIDDEN_CATEGORIES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const quickAddGroups = useMemo(() => {
    return QUICK_ADD_GROUPS
      .map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          matchesRole(item.roles, userRole)
          // Path-less items (e.g. the Follow-up quick action) have no page permission
          // to check — permissionKeyForPath('') is null and can(null) is true.
          && can(permissionKeyForPath(item.path ? item.path.split('?')[0] : ''), 'create')
        ),
      }))
      .filter((group) => group.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userRole, can]);

  const hasQuickAdd = quickAddGroups.length > 0;

  const goToPage = (path, create = false) => {
    navigate(create ? `${path}?action=create` : path);
    setSearchQuery('');
    setSearchOpen(false);
    setQuickAddOpen(false);
    setFilterPanelOpen(false);
  };

  // Quick Add items with `action: 'follow-up'` have no path — open the modal instead.
  const handleQuickAddItem = (item) => {
    if (item.action === 'follow-up') {
      setQuickAddOpen(false);
      setFollowUpQuickOpen(true);
      return;
    }
    goToPage(item.path, !item.direct);
  };

  // Selecting a search/recent result: remember it, then navigate.
  const selectResult = (item) => {
    recordRecent(item);
    goToPage(item.path);
  };

  useEffect(() => {
    function handlePointerDown(event) {
      if (actionPanelRef.current && !actionPanelRef.current.contains(event.target)) {
        setSearchOpen(false);
        setFilterPanelOpen(false);
      }
      if (quickAddRef.current && !quickAddRef.current.contains(event.target)) {
        setQuickAddOpen(false);
      }
    }

    function handleKeyDown(event) {
      // Cmd/Ctrl+K opens the global search. Match both event.key and event.code
      // so it works regardless of keyboard layout, and stop the browser's own
      // Ctrl+K (address-bar search) from stealing it.
      const isK = event.key?.toLowerCase() === 'k' || event.code === 'KeyK';
      if ((event.metaKey || event.ctrlKey) && isK) {
        event.preventDefault();
        event.stopPropagation();
        setSearchOpen(true);
        setQuickAddOpen(false);
        setFilterPanelOpen(false);
        // Focus after the dropdown has rendered.
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }

      if (event.key === 'Escape') {
        setSearchOpen(false);
        setQuickAddOpen(false);
        setFilterPanelOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    // Capture phase so we beat any component that stops propagation on keydown.
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);

  // Poll unread notification count every 60s while the header is mounted.
  // Clients get notifications too (e.g. staff replies on their tickets).
  // A new sound-alert notification (e.g. a leave request for HR) also chimes
  // and pops up once; ones already waiting when the app opens only show on the
  // badge (the first poll just records them as seen).
  useEffect(() => {
    if (!user) return undefined;

    let cancelled = false;
    let firstPoll = true;
    const fetchCount = async () => {
      try {
        const res = await notificationService.unreadCount();
        if (cancelled) return;
        setUnreadCount(res.data?.unread_count ?? 0);

        const alert = res.data?.sound_alert;
        const seen = Math.max(lastSoundAlertRef.current, readLastSoundAlert());
        if (alert?.id && alert.id > seen) {
          lastSoundAlertRef.current = alert.id;
          // The first poll after mount is only this tab's silent baseline — it
          // must not be shared, or a reload here would swallow the chime that
          // another open tab still has to play.
          if (!firstPoll) {
            storeLastSoundAlert(alert.id);
            playNotificationChime();
            toast.info(alert.body || alert.title);
          }
        }
        firstPoll = false;
      } catch {
        // Soft fail — bell still works without the badge.
      }
    };

    fetchCount();
    const interval = setInterval(fetchCount, 60000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user, toast]);

  return (
    <header
      className="fixed top-0 end-0 z-[25] flex h-12 items-center justify-between border-b border-white/10 bg-[#1C2E4D] px-4 transition-all duration-300 ease-in-out sm:px-6"
      style={{ insetInlineStart: sidebarWidth }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {isMobile && (
          <button
            onClick={onMenuToggle}
            className="flex-shrink-0 p-2 rounded-lg text-slate-200 hover:bg-[#B8CCE8] hover:text-[#1C2E4D] transition-colors"
            aria-label={t('header.openMenu')}
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        )}
        {pageTitle && (
          <h1 className="truncate text-lg font-semibold text-white">{pageTitle}</h1>
        )}
      </div>

      {/* Global search. Desktop: a fixed-width bar centred in the header.
          Mobile: hidden behind a search icon, then an opaque full-width overlay
          so it never sits on top of the menu button / page title. */}
      <div
        ref={actionPanelRef}
        className={`absolute inset-y-0 left-0 right-0 z-20 items-center bg-[#1C2E4D] px-3 md:inset-y-auto md:left-[calc(50%-120px)] md:right-auto md:top-1/2 md:block md:w-[22rem] md:max-w-[40vw] md:-translate-x-1/2 md:-translate-y-1/2 md:bg-transparent md:px-0 ${
          searchOpen ? 'flex' : 'hidden md:block'
        }`}
      >
        <div className="relative w-full">
          <div
            className={`flex h-8 items-center gap-2 rounded-full border px-3 transition-colors ${
              searchOpen
                ? 'border-white/30 bg-white/15 shadow-sm'
                : 'border-white/10 bg-white/10 hover:border-white/25 hover:bg-white/15'
            }`}
          >
            <SearchIcon />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => {
                setSearchOpen(true);
                setQuickAddOpen(false);
              }}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setSearchOpen(true);
                setQuickAddOpen(false);
                setFilterPanelOpen(false);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && searchQuery.trim() && searchResults.length > 0) {
                  event.preventDefault();
                  selectResult(searchResults[0]);
                }

                if (event.key === 'Escape') {
                  setSearchOpen(false);
                  setFilterPanelOpen(false);
                }
              }}
              placeholder={t('header.searchPlaceholder')}
              className="w-full bg-transparent text-sm text-white placeholder-slate-300 focus:outline-none"
            />
            <span className="hidden shrink-0 rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-slate-200 md:inline-flex">
              {LABELS.SEARCH_SHORTCUT}
            </span>
          </div>

          {searchOpen && (
            <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-[26rem] overflow-auto rounded-2xl border border-slate-200 bg-white shadow-lg">
              {/* Filter bar: sliders toggle + active category chips */}
              <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
                <Tooltip title={t('header.searchFilters')}>
                  <button
                    type="button"
                    onClick={() => setFilterPanelOpen((o) => !o)}
                    aria-label={t('header.searchFilters')}
                    aria-pressed={filterPanelOpen}
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      filterPanelOpen
                        ? 'border-primary-300 bg-primary-50 text-primary-600'
                        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <FilterIcon />
                  </button>
                </Tooltip>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  {hiddenCategories.length === 0 ? (
                    <span className="text-xs text-slate-400">{t('header.allCategories')}</span>
                  ) : (() => {
                    const shownCats = allCategories.filter((c) => !hiddenSet.has(c.id));
                    if (shownCats.length === 0) {
                      return <span className="text-xs text-slate-400">{t('header.noCategoriesSelected')}</span>;
                    }
                    const MAX_CHIPS = 5;
                    return (
                      <>
                        {shownCats.slice(0, MAX_CHIPS).map((c) => (
                          <Tooltip key={c.id} title={t('header.hideCategory', { label: c.label })}>
                            <button
                              type="button"
                              onClick={() => toggleCategory(c.id)}
                              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-50"
                            >
                              {c.label}
                              <span className="text-slate-400">×</span>
                            </button>
                          </Tooltip>
                        ))}
                        {shownCats.length > MAX_CHIPS ? (
                          <button
                            type="button"
                            onClick={() => setFilterPanelOpen(true)}
                            className="text-[11px] font-medium text-slate-400 hover:text-slate-600"
                          >
                            {t('header.moreCount', { count: shownCats.length - MAX_CHIPS })}
                          </button>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              </div>

              {filterPanelOpen ? (
                <div className="p-2">
                  <div className="relative mb-2">
                    <input
                      type="text"
                      value={filterQuery}
                      onChange={(e) => setFilterQuery(e.target.value)}
                      placeholder={t('header.searchFilters')}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-9 text-sm text-slate-700 placeholder-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                    <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-slate-400">
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </span>
                  </div>
                  {(() => {
                    const fq = filterQuery.trim().toLowerCase();
                    const match = (c) => !fq || c.label.toLowerCase().includes(fq);
                    const shown = allCategories.filter((c) => !hiddenSet.has(c.id) && match(c));
                    const hidden = allCategories.filter((c) => hiddenSet.has(c.id) && match(c));
                    if (shown.length === 0 && hidden.length === 0) {
                      return <p className="px-2 py-6 text-center text-sm text-slate-400">{t('states.noResults', { ns: 'common' })}</p>;
                    }
                    const renderRow = (c, checked) => (
                      <label key={c.id} className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
                        <span className={`truncate text-sm ${checked ? 'text-slate-700' : 'text-slate-500'}`}>{c.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(c.id)}
                          className="h-4 w-4 shrink-0 rounded border-slate-300 text-primary-600 focus:ring-primary-200"
                        />
                      </label>
                    );
                    return (
                      <div className="max-h-64 overflow-auto">
                        {shown.length > 0 && (
                          <>
                            <p className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t('header.shown')}</p>
                            {shown.map((c) => renderRow(c, true))}
                          </>
                        )}
                        {hidden.length > 0 && (
                          <>
                            <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t('header.hidden')}</p>
                            {hidden.map((c) => renderRow(c, false))}
                          </>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : showRecent ? (
                <>
                  <div className="flex items-center justify-between px-4 py-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('header.recent')}</span>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="text-[11px] font-medium text-slate-400 transition-colors hover:text-slate-600"
                    >
                      {t('header.clear')}
                    </button>
                  </div>
                  <div className="pb-1">
                    {visibleRecent.map((item) => (
                      <button
                        key={`recent-${item.path}`}
                        type="button"
                        onClick={() => selectResult(item)}
                        className="flex w-full items-center gap-3 px-4 py-2 text-start text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-600"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                          <ClockIcon />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate">{item.labelKey ? t(item.labelKey, { defaultValue: item.label }) : item.label}</span>
                          {item.parentLabel ? (
                            <span className="block truncate text-xs text-slate-400">{item.parentLabelKey ? t(item.parentLabelKey, { defaultValue: item.parentLabel }) : item.parentLabel}</span>
                          ) : null}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              ) : searchQuery.trim() ? (
                <>
                  <div className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {t('header.search')}
                  </div>
                  {searchResults.length > 0 ? (
                    <div className="pb-1">
                      {searchResults.map((item) => (
                        <button
                          key={item.path}
                          type="button"
                          onClick={() => selectResult(item)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-2 text-start text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-600"
                        >
                          <span className="truncate">{itemDisplayLabel(item, t)}</span>
                          {item.parentLabel ? (
                            <span className="ms-3 shrink-0 text-xs text-slate-400">{itemCategoryLabel(item, t)}</span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="px-4 py-6 text-sm text-slate-500">{t('states.noResults', { ns: 'common' })}</div>
                  )}
                </>
              ) : (
                <div className="px-4 py-8 text-center text-sm text-slate-400">
                  {t('header.startTyping')}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Dismiss the mobile search overlay and hand the header back. */}
        <button
          type="button"
          onClick={() => {
            setSearchOpen(false);
            setFilterPanelOpen(false);
            setSearchQuery('');
          }}
          aria-label={t('header.closeSearch')}
          className="ml-2 shrink-0 rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-white/10 md:hidden"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="flex flex-shrink-0 items-center gap-1 sm:gap-2">
        {/* Mobile-only search trigger — opens the overlay above. */}
        <button
          type="button"
          onClick={() => {
            setSearchOpen(true);
            setQuickAddOpen(false);
            requestAnimationFrame(() => searchInputRef.current?.focus());
          }}
          aria-label={t('header.search')}
          className="rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-[#B8CCE8] hover:text-[#1C2E4D] md:hidden"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </button>

        {/* Help Center — icon-only shortcut (moved here from the sidebar footer) */}
        <Tooltip title={t('header.helpCenter')}>
          <button
            type="button"
            onClick={() => navigate(ROUTES.HELP_CENTER)}
            className="hidden rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-[#B8CCE8] hover:text-[#1C2E4D] sm:inline-flex"
            aria-label={t('header.helpCenter')}
          >
            <HelpIcon />
          </button>
        </Tooltip>

        {hasQuickAdd && (
          <div ref={quickAddRef} className="relative">
            <Tooltip title={t('header.quickAdd')} disabled={quickAddOpen}>
              <button
                type="button"
                data-tour="quick-add"
                onClick={() => {
                  setQuickAddOpen((current) => !current);
                  setSearchOpen(false);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-600 text-white shadow-sm transition-colors hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                aria-label={t('header.quickAdd')}
              >
                <PlusIcon />
              </button>
            </Tooltip>

            {/* Anchoring right-0 to this mid-header button pushed the panel's left
                edge off a phone screen, so below md it is a full-width sheet
                pinned under the header instead. */}
            {quickAddOpen && (
              <div className="fixed inset-x-2 top-14 z-30 max-w-none overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg md:absolute md:inset-x-auto md:end-0 md:top-full md:mt-2 md:w-[44rem] md:max-w-[calc(100vw-1rem)]">
                <div className="border-b border-slate-100 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {t('header.quickAdd')}
                </div>
                <div className="max-h-[70vh] overflow-x-hidden overflow-y-auto px-3 py-3">
                  <div className="columns-1 sm:columns-2 lg:columns-3 gap-2 [column-fill:balance]">
                    {quickAddGroups.map((group) => (
                      <div
                        key={group.section}
                        className="mb-2 break-inside-avoid rounded-xl border border-slate-100 bg-slate-50/40 px-2 py-2"
                      >
                        <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {group.section}
                        </p>
                        {group.items.map((item) => (
                          <button
                            key={`${group.section}-${item.label}-${item.path || item.action}`}
                            type="button"
                            onClick={() => handleQuickAddItem(item)}
                            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-start text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700"
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white text-slate-400 ring-1 ring-slate-200">
                              <MiniPlusIcon />
                            </span>
                            <span className="truncate">{item.label}</span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* AI Assistant button — internal users only, and only when the plan includes AI */}
        {!isClient && planAllows('ai') && (
          <button
            type="button"
            onClick={() => openAssistant()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-transparent hover:bg-[#B8CCE8] hover:text-[#1C2E4D] sm:px-3"
            aria-label={t('header.assistant')}
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456Z" />
            </svg>
            <span className="hidden sm:inline">{t('header.assistant')}</span>
          </button>
        )}

        {!isClient && <WorkClockPill />}

        {user && (
          <div ref={notifButtonRef} className="relative">
            <Tooltip title={t('header.notifications')} disabled={notifOpen}>
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className={`relative rounded-lg p-1.5 transition-colors hover:bg-[#B8CCE8] hover:text-[#1C2E4D] ${
                notifOpen ? 'bg-[#2B3E62] text-white' : 'text-slate-200'
              }`}
              aria-label={t('header.notifications')}
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-[#1C2E4D]">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            </Tooltip>

            <NotificationDropdown
              open={notifOpen}
              anchorRef={notifButtonRef}
              onClose={() => setNotifOpen(false)}
              onUnreadCountChange={setUnreadCount}
            />
          </div>
        )}

        <LanguageSwitcher />

        <div ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((current) => !current)}
            className={`flex items-center gap-2 rounded-lg p-1.5 transition-colors hover:bg-[#B8CCE8] ${
              profileOpen ? 'bg-[#2B3E62]' : ''
            }`}
          >
            <UserAvatar user={{ name: user?.name, avatar_url: user?.avatar_url }} size={32} className="shrink-0 shadow-sm" />
          </button>

          <AccountDropdown
            open={profileOpen}
            onClose={() => setProfileOpen(false)}
            anchorRef={dropdownRef}
          />
        </div>
      </div>

      <AiAssistant isOpen={assistantOpen} onClose={closeAssistant} seedMessages={assistantSeed} />

      <FollowUpFormModal
        open={followUpQuickOpen}
        onClose={() => setFollowUpQuickOpen(false)}
      />
    </header>
  );
}

function formatHMS(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${sec}`;
}

/**
 * Unified work-clock pill — one control for attendance (presence) AND the active
 * project timer. Visible while checked in OR a timer is running. Shows worked /
 * required (capped at the target) plus the active project; clicking opens a panel
 * with the full attendance controls, the running timer (with Stop) or a Start-timer
 * action, and an "Open My Time" link. Starting a timer auto-clocks-in on the backend,
 * so both clocks are refreshed.
 */
function WorkClockPill() {
  const { t } = useTranslation('nav');
  const { meToday, setMeToday, refresh: refreshAttendance } = useAttendance();
  const { activeTimer, setActiveTimer, refresh: refreshActiveTimer } = useActiveTimer();
  const navigate = useNavigate();
  const toast = useToast();
  const [, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  const [showStart, setShowStart] = useState(false);
  const [projects, setProjects] = useState([]);
  const [stopping, setStopping] = useState(false);
  const wrapRef = useRef(null);

  const sessionOpen = !!meToday?.session_open;
  const hasEmployee = !!meToday?.has_employee;
  const timerRunning = !!activeTimer;

  // Tick every second while either clock runs.
  useEffect(() => {
    if (!sessionOpen && !timerRunning) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [sessionOpen, timerRunning]);

  // Close the panel on outside click / Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Drop the panel when nothing is running anymore.
  useEffect(() => { if (!sessionOpen && !timerRunning) setOpen(false); }, [sessionOpen, timerRunning]);

  // Lazy-load projects for the Start-timer modal when the panel opens.
  // Paged through fully — the API caps per_page at 100.
  useEffect(() => {
    if (!open || projects.length) return;
    fetchAllPages(projectService.getAll)
      .then(setProjects)
      .catch(() => { /* ignore */ });
  }, [open, projects.length]);

  // Visible while checked in OR a timer is running.
  if (!sessionOpen && !timerRunning) return null;

  const required = typeof meToday?.required_seconds === 'number' ? meToday.required_seconds : null;
  const closed = typeof meToday?.closed_seconds === 'number' ? meToday.closed_seconds : 0;
  const openStartMs = meToday?.open_started_at ? new Date(meToday.open_started_at).getTime() : null;
  let worked = sessionOpen && openStartMs != null
    ? closed + Math.max(0, Math.floor((Date.now() - openStartMs) / 1000))
    : (meToday?.worked_seconds ?? 0);
  const reached = required != null && required > 0 && worked >= required;
  if (reached) worked = required; // stop the displayed clock at the target

  const timerSec = activeTimer?.started_at
    ? Math.max(0, (Date.now() - new Date(activeTimer.started_at).getTime()) / 1000)
    : 0;
  const projectName = activeTimer?.project ? String(activeTimer.project) : (timerRunning ? t('header.timer.noProject') : '');

  const tone = sessionOpen && !reached
    ? 'bg-sky-500/15 text-sky-100 hover:bg-sky-500/25'
    : 'bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25';
  const dot = sessionOpen && !reached ? 'bg-sky-400' : 'bg-emerald-400';

  const projectOptions = [{ value: '', label: t('header.timer.noProject') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))];

  const handleStop = async () => {
    if (!activeTimer?.id || stopping) return;
    setStopping(true);
    try {
      await timeLogService.stop(activeTimer.id);
      setActiveTimer(null);
      refreshActiveTimer();
    } catch (err) {
      toast.error(err?.data?.message || err?.message || t('header.timer.couldNotStop'));
    } finally {
      setStopping(false);
    }
  };

  const clockTip = sessionOpen
    ? (reached ? t('header.timer.requiredHoursComplete') : t('header.timer.checkedInWorked'))
    : t('header.timer.timerRunning');

  return (
    <div className="relative" ref={wrapRef}>
      <Tooltip title={clockTip} disabled={open}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${tone} ${open ? 'ring-1 ring-white/30' : ''}`}
      >
        <span className="relative flex h-2 w-2">
          {(!sessionOpen || !reached) && (
            <span className={`absolute inline-flex h-full w-full rounded-full ${dot} opacity-75 animate-ping`}></span>
          )}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${dot}`}></span>
        </span>
        {sessionOpen ? (
          <>
            <span className="font-mono tabular-nums">{formatHHMM(worked)}</span>
            {required != null && required > 0 && (
              <span className="text-white/60">/ {formatHHMM(required)}</span>
            )}
          </>
        ) : (
          <span className="font-mono tabular-nums">{formatHMS(timerSec)}</span>
        )}
        <svg className={`h-3 w-3 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      </Tooltip>

      {open && (
        <div className="fixed inset-x-2 top-14 z-50 max-h-[80dvh] overflow-auto rounded-xl border border-slate-200 bg-white p-3 text-slate-900 shadow-xl md:absolute md:inset-x-auto md:end-0 md:top-full md:mt-2 md:w-80">
          {hasEmployee && (
            <CheckInOutCard meToday={meToday} onChange={setMeToday} compact showPunchLog bare />
          )}

          {/* Project timer — running (with Stop) or a Start action */}
          {timerRunning ? (
            <div className={`flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 ${hasEmployee ? 'mt-3' : ''}`}>
              <div className="min-w-0">
                <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">{formatHMS(timerSec)}</div>
                <div className="truncate text-xs text-slate-500">
                  {projectName}{activeTimer?.description ? ` — ${activeTimer.description}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={handleStop}
                disabled={stopping}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-60"
              >
                <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1" /></svg>
                {t('header.timer.stop')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowStart(true)}
              className={`flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 ${hasEmployee ? 'mt-3' : ''}`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 3l14 9-14 9V3z" /></svg>
              {t('header.timer.startProjectTimer')}
            </button>
          )}

          <button
            type="button"
            onClick={() => { setOpen(false); navigate(ROUTES.HR_MY_TIME); }}
            className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50"
          >
            {t('header.timer.openMyTime')}
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      )}

      <StartTimerModal
        isOpen={showStart}
        onClose={() => setShowStart(false)}
        projectOptions={projectOptions}
        onStarted={(timer) => { setActiveTimer(timer); setShowStart(false); refreshActiveTimer(); refreshAttendance(); toast.success(t('header.timer.timerStarted')); }}
        onError={(m) => toast.error(m)}
      />
    </div>
  );
}
