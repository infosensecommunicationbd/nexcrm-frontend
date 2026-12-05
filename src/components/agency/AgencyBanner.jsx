import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import useAuth from '../../hooks/useAuth';

/**
 * Shown while the session is inside a client workspace through an agency
 * link (the active organization's membership carries via_agency). Makes the
 * borrowed context unmistakable and offers a one-click return.
 */
export default function AgencyBanner() {
  const { t } = useTranslation('agency');
  const { user, switchOrganization } = useAuth();
  const [returning, setReturning] = useState(false);

  const active = (user?.organizations || []).find((o) => o.is_active);
  const via = active?.via_agency;
  if (!via) return null;

  const back = async () => {
    setReturning(true);
    try { await switchOrganization(via.parent_id); }
    catch { setReturning(false); }
  };

  return (
    <div className="flex items-center justify-center gap-3 bg-amber-500 px-4 py-1.5 text-xs font-medium text-amber-950">
      <span>{t('banner.viewing', { child: active.name, parent: via.parent_name })}</span>
      <button type="button" onClick={back} disabled={returning} className="rounded bg-amber-950/10 px-2 py-0.5 font-semibold hover:bg-amber-950/20 disabled:opacity-60">
        {t('banner.return', { parent: via.parent_name })}
      </button>
    </div>
  );
}
