import { useEffect, useMemo, useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { useTranslation } from 'react-i18next';
import { OrgMark, roleLabel } from './AccountOrganizationsSection';

/**
 * The organization picker (QuickBooks "Switch company" / Facebook "switch
 * profile"): every organization the account belongs to, searchable past a
 * handful, the current one marked, "N of M" against the platform cap, a Leave
 * action on organizations you don't own, and Create Organization (disabled,
 * with the reason, when the platform policy blocks it). Picking another org
 * re-issues the session inside it (onSwitch → useAuth.switchOrganization →
 * full reload); creating is a deliberate full-page step (onCreate).
 */

function CheckIcon() {
  return (
    <svg className="h-4 w-4 shrink-0 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
    </svg>
  );
}

function Spinner() {
  return <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-primary-200 border-t-primary-600" aria-hidden="true" />;
}

const SEARCH_THRESHOLD = 5;

export default function OrganizationSwitcherModal({
  isOpen,
  onClose,
  user,
  onSwitch,
  onCreate,
  onLeave,
  switchingId = null,
  leavingId = null,
  // Clients only ever get invited: no Create button, no "N of M" cap line —
  // just the organizations whose portals they were given.
  isClient = false,
}) {
  const { t } = useTranslation(['nav', 'common']);
  const orgs = Array.isArray(user?.organizations) ? user.organizations : [];
  const limits = user?.organization_limits || null;
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (isOpen) setQuery('');
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orgs;
    return orgs.filter((o) => (o.name || '').toLowerCase().includes(q));
  }, [orgs, query]);

  const busy = switchingId !== null || leavingId !== null;
  const showSearch = orgs.length > SEARCH_THRESHOLD;
  const createBlocked = !!(limits && !limits.can_create);
  // Only organization admins ever create a company — everyone else joins by
  // invitation, so they don't get a Create button at all (just the rule).
  const adminsOnly = isClient || !!(limits && limits.is_organization_admin === false);

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => (busy ? null : onClose())}
      title={t('account.switchTitle')}
      size="sm"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {adminsOnly ? (
            <span />
          ) : (
            <Button
              variant="secondary"
              onClick={onCreate}
              disabled={busy || createBlocked}
              title={createBlocked ? limits.create_blocked_reason : undefined}
            >
              {t('account.createOrganization')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose} disabled={busy}>{t('actions.cancel', { ns: 'common' })}</Button>
        </div>
      }
    >
      {limits && !isClient && (
        <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
          {t('account.organizationsOf', { used: limits.used, max: limits.max_per_account })}
        </p>
      )}

      {showSearch && (
        <Input
          id="org_switch_search"
          name="org_switch_search"
          placeholder={t('account.searchOrganizations')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      )}

      <ul className={`max-h-[60vh] space-y-1 overflow-y-auto ${showSearch ? 'mt-3' : ''}`}>
        {filtered.map((org) => {
          const subtitle = [roleLabel(org, t), org.is_disabled ? t('account.disabled') : null].filter(Boolean).join(' · ');
          const disabled = org.is_active || org.is_disabled || busy;
          return (
            <li key={org.id} className="flex items-center gap-1">
              <button
                type="button"
                data-org-id={org.id}
                onClick={() => onSwitch?.(org)}
                disabled={disabled}
                aria-current={org.is_active ? 'true' : undefined}
                className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-all duration-150 ${
                  org.is_active
                    ? 'bg-primary-50 text-primary-700'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-default disabled:opacity-60'
                }`}
              >
                <OrgMark org={org} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate leading-tight">{org.name}</span>
                  {subtitle && (
                    <span className={`truncate text-[11px] font-normal leading-tight ${org.is_active ? 'text-primary-600/80' : 'text-slate-400'}`}>
                      {subtitle}
                    </span>
                  )}
                </span>
                {org.is_active ? (
                  <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-primary-600">
                    {t('account.current')}
                    <CheckIcon />
                  </span>
                ) : switchingId === org.id ? <Spinner /> : null}
              </button>

              {/* Leave — only where the policy allows (not the owner, not your last org). */}
              {org.can_leave && (
                <button
                  type="button"
                  data-leave-org-id={org.id}
                  onClick={() => onLeave?.(org)}
                  disabled={busy}
                  title={t('account.leaveOrganization', { name: org.name })}
                  className="shrink-0 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                >
                  {leavingId === org.id ? <Spinner /> : t('account.leave')}
                </button>
              )}
            </li>
          );
        })}
        {!filtered.length && (
          <li className="py-6 text-center text-sm text-slate-500">{t('account.noMatch')}</li>
        )}
      </ul>

      {adminsOnly ? (
        <p className="mt-3 text-xs text-slate-500">
          {isClient ? t('account.clientNote') : (limits?.create_blocked_reason || t('account.createAdminsOnly'))}
        </p>
      ) : createBlocked ? (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {limits.create_blocked_reason}
        </p>
      ) : null}
    </Modal>
  );
}
