import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Card, PageHeader } from '../../components';
import { useTranslation } from 'react-i18next';
import { Icon, ICON_PATHS } from '../../layouts/sidebar/icons';
import { SettingsSaveContext } from './settingsSaveContext';
import ProfileTab from './ProfileTab';
import SecurityTab from './SecurityTab';
import NotificationsTab from './NotificationsTab';
import CustomFieldsTab from './CustomFieldsTab';
import HrPortalSettings from './HrPortalSettings';
import IntegrationsTab from './IntegrationsTab';
import GuardianTab from './GuardianTab';
import LeavesSettings from './LeavesSettings';
import SubscriptionTab from './SubscriptionTab';
import DepartmentsSettings from './DepartmentsSettings';
import DesignationsSettings from './DesignationsSettings';
import CompanySettings from './CompanySettings';
import RolePermissionsTab from './RolePermissionsTab';
import LeaveQuotaDefaultsPanel from './LeaveQuotaDefaultsPanel';
import EmailSignaturesPanel from './EmailSignaturesPanel';
import ActiveSessionsPanel from './ActiveSessionsPanel';
import QuoteDefaultsPanel from './QuoteDefaultsPanel';
import useAuth from '../../hooks/useAuth';

/**
 * Settings navigation — a HubSpot-style left sidebar with collapsible groups +
 * search. EVERY settings sub-section is a directly-clickable item here,
 * including the HR Portal and Leaves sub-tabs (which used to be in-page top
 * tabs). The right panel shows only the active section's content.
 *
 * Item shape:
 *   key       unique id (also the ?tab value for top-level items)
 *   label     sidebar + header title
 *   desc      one-line subtitle shown in the right-panel header
 *   icon      name from the shared sidebar icon set (ICON_PATHS)
 *   adminOnly only shown to organization / super-admin roles
 *   parent    for HR/Leaves sub-items: 'hr_portal' | 'leaves'
 *   sub       for HR/Leaves sub-items: the child component's sub-tab key
 */
const NAV_GROUPS = [
  // labelKey/descKey/group labelKey resolved via the settings namespace at render time.
  {
    key: 'preferences',
    labelKey: 'nav.groups.preferences',
    items: [
      { key: 'profile', labelKey: 'nav.items.profile', descKey: 'nav.descriptions.profile', icon: 'UserCog' },
      { key: 'security', labelKey: 'nav.items.security', descKey: 'nav.descriptions.security', icon: 'ShieldCheck' },
      { key: 'notifications', labelKey: 'nav.items.notifications', descKey: 'nav.descriptions.notifications', icon: 'Bell' },
      { key: 'signatures', labelKey: 'nav.items.signatures', descKey: 'nav.descriptions.signatures', icon: 'FileText' },
      { key: 'sessions', labelKey: 'nav.items.sessions', descKey: 'nav.descriptions.sessions', icon: 'History' },
    ],
  },
  {
    key: 'account',
    labelKey: 'nav.groups.account',
    items: [
      { key: 'company', labelKey: 'nav.items.company', descKey: 'nav.descriptions.company', icon: 'Building', adminOnly: true },
      { key: 'subscription', labelKey: 'nav.items.subscription', descKey: 'nav.descriptions.subscription', icon: 'CreditCard' },
      { key: 'quote_defaults', labelKey: 'nav.items.quoteDefaults', descKey: 'nav.descriptions.quoteDefaults', icon: 'CreditCard', adminOnly: true },
      { key: 'roles', labelKey: 'nav.items.roles', descKey: 'nav.descriptions.roles', icon: 'UserCheck', adminOnly: true },
    ],
  },
  {
    key: 'data',
    labelKey: 'nav.groups.data',
    items: [
      { key: 'custom_fields', labelKey: 'nav.items.customFields', descKey: 'nav.descriptions.customFields', icon: 'List', adminOnly: true },
      { key: 'integrations', labelKey: 'nav.items.integrations', descKey: 'nav.descriptions.integrations', icon: 'Network' },
      { key: 'guardian', labelKey: 'nav.items.guardian', descKey: 'nav.descriptions.guardian', icon: 'ShieldCheck', adminOnly: true },
    ],
  },
  {
    key: 'org_structure',
    labelKey: 'nav.groups.orgStructure',
    items: [
      { key: 'departments', labelKey: 'nav.items.departments', descKey: 'nav.descriptions.departments', icon: 'Network', adminOnly: true },
      { key: 'designations', labelKey: 'nav.items.designations', descKey: 'nav.descriptions.designations', icon: 'Award', adminOnly: true },
    ],
  },
  {
    key: 'hr',
    labelKey: 'nav.groups.hr',
    items: [
      { key: 'hr_portal:attendance', parent: 'hr_portal', sub: 'attendance', labelKey: 'nav.items.attendance', descKey: 'nav.descriptions.attendance', icon: 'ClipboardCheck', adminOnly: true },
      { key: 'hr_portal:time_log', parent: 'hr_portal', sub: 'time_log', labelKey: 'nav.items.timeLog', descKey: 'nav.descriptions.timeLog', icon: 'Clock', adminOnly: true },
      { key: 'hr_portal:shifts', parent: 'hr_portal', sub: 'shifts', labelKey: 'nav.items.shifts', descKey: 'nav.descriptions.shifts', icon: 'Users', adminOnly: true },
      { key: 'hr_portal:rotation', parent: 'hr_portal', sub: 'rotation', labelKey: 'nav.items.rotation', descKey: 'nav.descriptions.rotation', icon: 'History', adminOnly: true },
      { key: 'hr_portal:qr', parent: 'hr_portal', sub: 'qr', labelKey: 'nav.items.qrCode', descKey: 'nav.descriptions.qrCode', icon: 'Layout', adminOnly: true },
      { key: 'hr_portal:prefix', parent: 'hr_portal', sub: 'prefix', labelKey: 'nav.items.prefix', descKey: 'nav.descriptions.prefix', icon: 'FileText', adminOnly: true },
      { key: 'hr_portal:incentives', parent: 'hr_portal', sub: 'incentives', labelKey: 'nav.items.incentives', descKey: 'nav.descriptions.incentives', icon: 'Gift', adminOnly: true },
      // Leaves — nested under HR Portal (still route via parent: 'leaves' → LeavesSettings).
      { key: 'leaves:types', parent: 'leaves', sub: 'types', labelKey: 'nav.items.leaveTypes', descKey: 'nav.descriptions.leaveTypes', icon: 'CalendarDays', adminOnly: true },
      { key: 'leaves:general', parent: 'leaves', sub: 'general', labelKey: 'nav.items.leavesGeneral', descKey: 'nav.descriptions.leavesGeneral', icon: 'Settings', adminOnly: true },
      { key: 'leaves:archived', parent: 'leaves', sub: 'archived', labelKey: 'nav.items.leavesArchived', descKey: 'nav.descriptions.leavesArchived', icon: 'CalendarOff', adminOnly: true },
      { key: 'leave_quota_defaults', labelKey: 'nav.items.leaveQuotaDefaults', descKey: 'nav.descriptions.leaveQuotaDefaults', icon: 'CalendarDays', adminOnly: true },
    ],
  },
];

// The Role & Permission page each admin tab belongs to: a role with that
// page's View switched off doesn't get the tab (owners / super-admins see all).
const TAB_PERMISSIONS = {
  company: 'settings-company',
  subscription: 'settings-subscription',
  quote_defaults: 'products-quotations',
  roles: 'settings-roles',
  custom_fields: 'settings-custom-fields',
  integrations: 'settings-integrations',
  departments: 'settings-departments',
  designations: 'settings-designations',
  'hr_portal:attendance': 'hr-attendance',
  'hr_portal:time_log': 'hr-attendance',
  'hr_portal:qr': 'hr-attendance',
  'hr_portal:shifts': 'hr-shift-roster',
  'hr_portal:rotation': 'hr-shift-roster',
  'hr_portal:prefix': 'hr-employees',
  'hr_portal:incentives': 'hr-incentives',
  'leaves:types': 'hr-leaves',
  'leaves:general': 'hr-leaves',
  'leaves:archived': 'hr-leaves',
  leave_quota_defaults: 'hr-leaves',
};

export default function Settings() {
  const { t } = useTranslation('settings');
  const { user, can } = useAuth();
  const roleSlug = user?.role?.slug || user?.role || '';
  // Org-scoped admin tabs need an organization to act on. The platform
  // super-admin has organization_id = NULL, so every org-scoped save would
  // 403/404/422 — show them only the personal tabs (their platform tooling
  // lives in the Super Admin panel instead).
  const isOrgAdmin = roleSlug === 'organization'
    || (roleSlug === 'super-admin' && !!user?.organization_id);

  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');

  // Visible groups for this role, preserving structure.
  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((g) => ({
        ...g,
        label: t(g.labelKey),
        items: g.items
          .filter((it) => (!it.adminOnly || isOrgAdmin)
            && (!TAB_PERMISSIONS[it.key] || can(TAB_PERMISSIONS[it.key], 'view')))
          .map((it) => ({ ...it, label: t(it.labelKey), desc: t(it.descKey) })),
      })).filter((g) => g.items.length > 0),
    [isOrgAdmin, can, t]
  );

  const allItems = useMemo(() => visibleGroups.flatMap((g) => g.items), [visibleGroups]);

  // Filter by the search box (matches label or description).
  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleGroups;
    return visibleGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (it) => it.label.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [visibleGroups, query]);

  // Resolve the active item key from the URL (?tab=, plus ?sub= for HR/Leaves).
  const resolveKeyFromUrl = () => {
    const tab = searchParams.get('tab');
    const sub = searchParams.get('sub');
    if (!tab) return null;
    if ((tab === 'hr_portal' || tab === 'leaves') && sub) {
      const composite = `${tab}:${sub}`;
      if (allItems.some((it) => it.key === composite)) return composite;
    }
    // Top-level key, or a parent without sub → first item of that parent.
    if (allItems.some((it) => it.key === tab)) return tab;
    const firstChild = allItems.find((it) => it.parent === tab);
    return firstChild ? firstChild.key : null;
  };

  const [activeKey, setActiveKey] = useState(() => resolveKeyFromUrl() ?? 'profile');

  // Groups expanded in the accordion (Set of group keys). Start with the group
  // containing the active item open; others collapsed.
  const groupOfKey = (key) => visibleGroups.find((g) => g.items.some((it) => it.key === key));
  const [openGroups, setOpenGroups] = useState(() => {
    const g = NAV_GROUPS.find((grp) => grp.items.some((it) => it.key === (resolveKeyFromUrl() ?? 'profile')));
    return new Set(g ? [g.key] : ['preferences']);
  });

  // Keep the active item valid for this role (e.g. non-admin deep-link).
  useEffect(() => {
    if (!allItems.some((it) => it.key === activeKey)) {
      setActiveKey('profile');
    }
  }, [allItems, activeKey]);

  // React to external URL changes (back/forward, deep links).
  useEffect(() => {
    const resolved = resolveKeyFromUrl();
    if (resolved && resolved !== activeKey) {
      setActiveKey(resolved);
      const g = groupOfKey(resolved);
      if (g) setOpenGroups((prev) => new Set(prev).add(g.key));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const selectItem = (item) => {
    setActiveKey(item.key);
    const next = new URLSearchParams(searchParams);
    if (item.parent) {
      next.set('tab', item.parent);
      next.set('sub', item.sub);
    } else {
      next.set('tab', item.key);
      next.delete('sub');
    }
    setSearchParams(next, { replace: true });
  };

  const toggleGroup = (groupKey) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };

  const activeItem = allItems.find((it) => it.key === activeKey) ?? allItems[0];

  // Single, consistent Save button lives in the panel header (top-right). Panels
  // register their save handler here via useRegisterSettingsSave; panels with no
  // page-level save register nothing and the button is hidden for them.
  //
  // NOTE: registration is driven purely by child mount/unmount — we must NOT
  // also clear it from a parent effect on activeKey change. Child effects run
  // before parent effects, so a parent reset would clobber the just-mounted
  // panel's registration and the Save button would vanish.
  const [saveAction, setSaveAction] = useState(null);
  const register = useCallback((action) => setSaveAction(action), []);
  // Memoize the context value so its identity is stable across renders. Without
  // this, panels that call useRegisterSettingsSave (deps include the context)
  // re-register every render → setSaveAction → re-render → infinite loop.
  const saveContextValue = useMemo(() => ({ register }), [register]);

  // Every panel that has a page-level save now self-registers via
  // useRegisterSettingsSave (Company, Role & Permission, …). Panels without one
  // simply don't register, so no header button shows.
  const headerSave = saveAction;

  /* ---- Right-panel content ---- */
  // Note: the right-panel header (rendered once below) already shows each
  // section's title + description, so individual panels must NOT repeat it.
  const renderContent = () => {
    if (!activeItem) return null;
    // HR / Leaves sub-sections: render the host component controlled, tab bar hidden.
    if (activeItem.parent === 'hr_portal') {
      return <HrPortalSettings activeSubTab={activeItem.sub} hideTabBar />;
    }
    if (activeItem.parent === 'leaves') {
      return <LeavesSettings activeSubTab={activeItem.sub} hideTabBar />;
    }
    switch (activeItem.key) {
      case 'profile':
        return <ProfileTab />;
      case 'security':
        return <SecurityTab />;
      case 'notifications':
        return <NotificationsTab />;
      case 'signatures':
        return <EmailSignaturesPanel />;
      case 'sessions':
        return <ActiveSessionsPanel />;
      case 'quote_defaults':
        return <QuoteDefaultsPanel />;
      case 'company':
        return <CompanySettings />;
      case 'subscription':
        return <SubscriptionTab />;
      case 'roles':
        return <RolePermissionsTab />;
      case 'leave_quota_defaults':
        return <LeaveQuotaDefaultsPanel />;
      case 'custom_fields':
        return <CustomFieldsTab />;
      case 'integrations':
        return <IntegrationsTab />;
      case 'guardian':
        return <GuardianTab />;
      case 'departments':
        return <DepartmentsSettings />;
      case 'designations':
        return <DesignationsSettings />;
      default:
        return <ProfileTab />;
    }
  };

  const searching = query.trim().length > 0;
  const hasResults = filteredGroups.length > 0;

  return (
    <div className="min-w-0">
      <PageHeader title={t('title')} />

      {/* Full-width settings shell: compact nav + fluid content (no max-width trap). */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
        {/* ── Left settings sidebar ── */}
        <aside className="w-full flex-shrink-0 lg:sticky lg:top-3 lg:w-56 xl:w-60">
          <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
            <div className="relative mb-2">
              <span className="pointer-events-none absolute inset-y-0 start-2.5 flex items-center text-slate-400">
                <Icon d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" className="h-3.5 w-3.5" />
              </span>
              <input
                type="text"
                aria-label={t('nav.searchLabel')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('nav.searchLabel')}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 ps-8 pe-2.5 text-xs text-slate-700 placeholder-slate-400 focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30"
              />
            </div>

            <nav className="space-y-0.5 pe-0.5 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto">
              {hasResults ? (
                filteredGroups.map((group) => {
                  const expanded = searching || openGroups.has(group.key);
                  return (
                    <div key={group.key} className="pb-0.5">
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.key)}
                        aria-expanded={expanded}
                        className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700"
                      >
                        <span>{group.label}</span>
                        <Icon
                          d={ICON_PATHS.ChevronDown}
                          className={`h-3.5 w-3.5 flex-shrink-0 text-slate-400 transition-transform duration-200 ${expanded ? '' : '-rotate-90'}`}
                        />
                      </button>

                      {expanded && (
                        <div className="mt-0.5 space-y-px">
                          {group.items.map((item) => {
                            const active = item.key === activeKey;
                            return (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => selectItem(item)}
                                className={`flex w-full items-center gap-2 rounded-md py-1.5 ps-2.5 pe-2 text-start text-[13px] font-medium transition-colors ${
                                  active
                                    ? 'bg-primary-50 text-primary-700'
                                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                                }`}
                              >
                                <Icon
                                  d={ICON_PATHS[item.icon] ?? ICON_PATHS.Settings}
                                  className={`h-3.5 w-3.5 flex-shrink-0 ${active ? 'text-primary-600' : 'text-slate-400'}`}
                                />
                                <span className="min-w-0 flex-1 truncate leading-snug">{item.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="px-2 py-3 text-xs text-slate-500">{t('nav.noMatch', { query })}</p>
              )}
            </nav>
          </div>
        </aside>

        {/* ── Right content: full remaining width ── */}
        <section className="min-w-0 flex-1">
          {activeItem && (
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">{activeItem.label}</h2>
                {activeItem.desc && <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{activeItem.desc}</p>}
              </div>
              {headerSave && (
                <div className="flex flex-shrink-0 items-center gap-2">
                  {/* Cancel shows only for draft-tracking panels that are dirty and
                      provide a discard handler; other panels keep a lone Save. */}
                  {headerSave.dirty && headerSave.onDiscard && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={headerSave.onDiscard}
                      disabled={headerSave.saving}
                    >
                      {t('common:actions.cancel')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    onClick={headerSave.onSave}
                    // `dirty === false` (a draft panel with nothing to save) disables
                    // Save; panels that don't track dirtiness leave it enabled.
                    disabled={headerSave.saving || headerSave.dirty === false}
                  >
                    {headerSave.saving ? t('common:actions.loading') : (headerSave.label || t('saveChanges'))}
                  </Button>
                </div>
              )}
            </div>
          )}
          <SettingsSaveContext.Provider value={saveContextValue}>
            <div className="w-full min-w-0">
              {renderContent()}
            </div>
          </SettingsSaveContext.Provider>
        </section>
      </div>
    </div>
  );
}
