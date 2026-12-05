import { useTranslation } from 'react-i18next';

/**
 * "Organizations" block of the account menu: ONE compact row for the
 * organization this session is in (mark, name, role, how many you belong to)
 * with a Switch chip that opens the searchable picker
 * (OrganizationSwitcherModal) — Facebook-pages style, so an account with a
 * hundred companies never gets a hundred-row menu.
 */

export function OrgMark({ org, className = '' }) {
  if (org?.logo_url) {
    return (
      <img
        src={org.logo_url}
        alt=""
        width={28}
        height={28}
        loading="lazy"
        decoding="async"
        className={`h-7 w-7 shrink-0 rounded-lg object-cover ${className}`}
      />
    );
  }
  return (
    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-[12px] font-bold uppercase text-primary-700 ${className}`}>
      {(org?.name || '?').trim().charAt(0)}
    </span>
  );
}

export function roleLabel(org, t) {
  if (org?.is_owner) return t ? t('account.owner') : 'Owner';
  return org?.role?.name || '';
}

function SectionHeader({ children }) {
  return (
    <p className="mb-0.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
      {children}
    </p>
  );
}

export default function AccountOrganizationsSection({ user, onOpenSwitcher }) {
  const { t } = useTranslation('nav');
  const orgs = Array.isArray(user?.organizations) ? user.organizations : [];
  const active = orgs.find((o) => o.is_active)
    || (user?.organization ? {
      id: user.organization.id,
      name: user.organization.name,
      logo_url: user.organization.logo_url,
      role: user.role,
      is_owner: !!user.is_org_owner,
      is_active: true,
    } : null);

  if (!active) return null;

  const subtitle = [
    roleLabel(active, t),
    orgs.length > 1 ? t('account.organizationsCount', { count: orgs.length }) : null,
  ].filter(Boolean).join(' · ');

  return (
    <div className="px-2 py-1">
      <SectionHeader>{t('account.organizations')}</SectionHeader>
      <button
        type="button"
        onClick={onOpenSwitcher}
        title={t('account.switchTitle')}
        className="group flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-slate-700 transition-all duration-150 hover:bg-slate-50 hover:text-slate-900"
      >
        <OrgMark org={active} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate leading-tight text-slate-900">{active.name}</span>
          {subtitle && (
            <span className="truncate text-[11px] font-normal leading-tight text-slate-400">{subtitle}</span>
          )}
        </span>
        <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-600 transition-colors group-hover:bg-primary-100">
          {t('account.switch')}
        </span>
      </button>
    </div>
  );
}
