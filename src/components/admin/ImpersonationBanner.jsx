import { useState } from 'react';
import { getImpersonation, stopImpersonation } from '../../utils/impersonation';
import { useTranslation } from 'react-i18next';

/**
 * App-wide banner shown while a super-admin is impersonating another user.
 * Reads its state from localStorage (set by startImpersonation). The Return
 * button restores the admin token and navigates back to the super-admin area.
 */
export default function ImpersonationBanner() {
  const { t } = useTranslation('admin');
  const impersonation = getImpersonation();
  const [returning, setReturning] = useState(false);

  if (!impersonation) return null;

  const orgName = impersonation.organization?.name;

  const handleReturn = async () => {
    setReturning(true);
    try {
      await stopImpersonation();
    } catch {
      // stopImpersonation already swallows errors and navigates; keep the
      // button disabled until the page unloads.
    }
  };

  return (
    <div className="flex items-center justify-center gap-3 bg-amber-500 px-4 py-1.5 text-xs font-medium text-amber-950">
      <svg className="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
      </svg>
      <span>
        {t('impersonation.viewingAs', { name: impersonation.name || t('impersonation.defaultUser') })}
        {orgName && <span className="font-normal"> ({orgName})</span>}
      </span>
      <button
        type="button"
        onClick={handleReturn}
        disabled={returning}
        className="rounded-md bg-amber-950/15 px-2.5 py-0.5 font-semibold text-amber-950 transition-colors hover:bg-amber-950/25 disabled:opacity-60"
      >
        {returning ? t('impersonation.returning') : t('impersonation.returnToAdmin')}
      </button>
    </div>
  );
}
