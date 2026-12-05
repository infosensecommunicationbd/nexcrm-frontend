import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import FloatingPopover from '../ui/FloatingPopover';
import { RECORD_OBJECT_OPTIONS } from './constants';
import Tooltip from '../ui/Tooltip';

function matchesRole(allowedRoles, roleSlug) {
  if (!allowedRoles || allowedRoles.length === 0) {
    return true;
  }

  return allowedRoles.includes(roleSlug);
}

function ObjectBadge({ label }) {
  const initials = String(label || 'R')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <span className="flex h-6 w-6 items-center justify-center rounded-md border border-primary-200 bg-primary-50 text-[11px] font-semibold text-primary-700">
      {initials}
    </span>
  );
}

export default function RecordsObjectSelector({ label, currentPath }) {
  const { t } = useTranslation('records');
  const optionLabel = (option) => (option?.labelKey ? t(option.labelKey) : option?.label);
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);

  const roleSlug = user?.role?.slug || user?.role || '';

  const options = useMemo(
    () => RECORD_OBJECT_OPTIONS.filter((option) => matchesRole(option.roles, roleSlug)),
    [roleSlug]
  );

  const activeOption = useMemo(() => {
    const pathname = currentPath || location.pathname;
    return options.find((option) => pathname === option.path || pathname.startsWith(`${option.path}/`));
  }, [currentPath, location.pathname, options]);

  return (
    <div className="shrink-0">
      <Tooltip title={t('toolbar.records')} description={t('toolbar.recordsDesc')} disabled={open}>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="inline-flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
        >
          <ObjectBadge label={optionLabel(activeOption) || label} />
          <span className="max-w-[9rem] truncate">{label || optionLabel(activeOption)}</span>
          <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </Tooltip>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        className="w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        group="records-toolbar"
      >
        <div>
          <div className="border-b border-slate-100 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {t('toolbar.records')}
          </div>
          <div className="max-h-80 overflow-auto py-1">
            {options.map((option) => {
              const selected = activeOption?.path === option.path;

              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => {
                    navigate(option.path);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100 ${
                    selected ? 'bg-primary-50 text-primary-700' : 'text-slate-700'
                  }`}
                >
                  <ObjectBadge label={optionLabel(option)} />
                  <span className="truncate">{optionLabel(option)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </FloatingPopover>
    </div>
  );
}
