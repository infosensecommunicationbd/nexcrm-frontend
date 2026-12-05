import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components';
import { useToast } from '../../components/ui/Toast';
import agencyService from '../../services/agencyService';
import { getErrorMessage } from '../../utils/apiError';
import { ROUTES } from '../../constants/routes';
import LoadingState from '../../components/ui/LoadingState';

/**
 * Landing page for the agency invitation email link. The invite is matched
 * by token against the signed-in user's incoming invites (the server also
 * enforces the invited email), then they pick which of their workspaces to
 * link and accept or decline.
 */
export default function AgencyAccept() {
  const { t } = useTranslation('agency');
  const { token } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState(null);
  const [linkable, setLinkable] = useState([]);
  const [orgId, setOrgId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await agencyService.incoming();
        const found = (res.data.invites || []).find((i) => i.token === token);
        setInvite(found || null);
        setLinkable(res.data.linkable_organizations || []);
        if (res.data.linkable_organizations?.[0]) setOrgId(String(res.data.linkable_organizations[0].id));
      } catch { setInvite(null); }
      finally { setLoading(false); }
    })();
  }, [token]);

  const accept = async () => {
    if (!orgId) { toast.error(t('noLinkable')); return; }
    try {
      setBusy(true);
      await agencyService.accept(token, Number(orgId));
      toast.success(t('accepted'));
      navigate(ROUTES.AGENCY);
    } catch (err) { toast.error(getErrorMessage(err, { action: 'accept', entity: 'the invitation' })); }
    finally { setBusy(false); }
  };

  const decline = async () => {
    try {
      setBusy(true);
      await agencyService.decline(token);
      toast.success(t('declined'));
      navigate(ROUTES.DASHBOARD);
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the invitation' })); }
    finally { setBusy(false); }
  };

  if (loading) return <div className="p-6"><LoadingState /></div>;

  return (
    <div className="mx-auto max-w-xl p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-800">{t('acceptTitle')}</h1>
        {!invite ? (
          <p className="mt-2 text-sm text-slate-500">{t('acceptNotFound')}</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-600">{t('acceptText', { name: invite.parent?.name })}</p>
            <label className="mt-4 block">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('acceptPickWorkspace')}</span>
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={orgId} onChange={(e) => setOrgId(e.target.value)}>
                {linkable.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
            {linkable.length === 0 && <p className="mt-2 text-sm text-amber-700">{t('noLinkable')}</p>}
            <div className="mt-5 flex gap-2">
              <Button onClick={accept} disabled={busy || !orgId}>{t('accept')}</Button>
              <Button variant="secondary" onClick={decline} disabled={busy}>{t('decline')}</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
