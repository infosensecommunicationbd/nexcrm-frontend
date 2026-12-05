import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import useAuth from '../../hooks/useAuth';
import agencyService from '../../services/agencyService';
import { formatDate, formatCurrency } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';

export default function Agency() {
  const { t } = useTranslation('agency');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const { user, switchOrganization } = useAuth();
  const entitled = (user?.plan_access?.modules || []).includes('agency');

  const [overview, setOverview] = useState(null);
  const [invites, setInvites] = useState([]);
  const [incoming, setIncoming] = useState({ invites: [], linkable_organizations: [] });
  const [parents, setParents] = useState([]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [acceptOrg, setAcceptOrg] = useState({});

  const load = useCallback(async () => {
    try {
      const inc = await agencyService.incoming();
      setIncoming(inc.data);
    } catch { /* child side unavailable */ }
    try {
      const par = await agencyService.parents();
      setParents(par.data.parents || []);
    } catch { /* ignore */ }
    if (entitled) {
      try {
        const [ov, inv] = await Promise.all([agencyService.overview(), agencyService.invites()]);
        setOverview(ov.data);
        setInvites(inv.data.invites || []);
      } catch { /* plan gate */ }
    }
  }, [entitled]);

  useEffect(() => { load(); }, [load]);

  const enable = async () => {
    try {
      setBusy(true);
      await agencyService.enable();
      toast.success(t('enabled'));
      load();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'agency mode' })); }
    finally { setBusy(false); }
  };

  const sendInvite = async () => {
    if (!email.trim()) return;
    try {
      setBusy(true);
      await agencyService.invite(email.trim());
      toast.success(t('inviteSent'));
      setEmail('');
      load();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'send', entity: 'the invitation' })); }
    finally { setBusy(false); }
  };

  const enterChild = async (childId) => {
    try {
      setBusy(true);
      // Agency switch first (checks the link, grants the agency membership,
      // audit-logs) — then the standard switcher adopts the new session.
      await agencyService.switchTo(childId);
      await switchOrganization(childId);
    } catch (err) { toast.error(getErrorMessage(err, { action: 'switch', entity: 'the workspace' })); }
    finally { setBusy(false); }
  };

  const revoke = async (link) => {
    const ok = await confirm({ title: t('revokeConfirm.title'), message: t('revokeConfirm.message', { name: link.child?.name || link.invited_email }), confirmLabel: t('revoke') });
    if (!ok) return;
    try { await agencyService.revoke(link.id); toast.success(t('revoked')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the link' })); }
  };

  const acceptInvite = async (invite) => {
    const orgId = acceptOrg[invite.id] || incoming.linkable_organizations[0]?.id;
    if (!orgId) { toast.error(t('noLinkable')); return; }
    try {
      setBusy(true);
      await agencyService.accept(invite.token, Number(orgId));
      toast.success(t('accepted'));
      load();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'accept', entity: 'the invitation' })); }
    finally { setBusy(false); }
  };

  const declineInvite = async (invite) => {
    try { await agencyService.decline(invite.token); toast.success(t('declined')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the invitation' })); }
  };

  const unlink = async (link) => {
    const ok = await confirm({ title: t('unlinkConfirm.title'), message: t('unlinkConfirm.message', { name: link.parent?.name }), confirmLabel: t('unlink') });
    if (!ok) return;
    try { await agencyService.unlink(link.id); toast.success(t('unlinked')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the link' })); }
  };

  const totals = overview?.totals;
  const children = overview?.children || [];

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">{t('title')}</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">{t('subtitle')}</p>
      </div>

      {!entitled && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">{t('enterpriseOnly')}</div>
      )}

      {entitled && overview && !overview.is_agency && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-sm font-semibold text-slate-800">{t('enableTitle')}</div>
          <p className="mt-1 text-sm text-slate-500">{t('enableText')}</p>
          <Button className="mt-3" onClick={enable} disabled={busy}>{t('enableButton')}</Button>
        </div>
      )}

      {entitled && overview?.is_agency && (
        <>
          {totals && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                [t('stats.workspaces'), totals.workspaces],
                [t('stats.users'), totals.users],
                [t('stats.pipeline'), formatCurrency(totals.pipeline_value)],
                [t('stats.won'), formatCurrency(totals.won_value)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="text-xl font-bold text-slate-800">{value}</div>
                  <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-700">{t('clientsTitle')}</div>
            {children.length === 0 && <div className="px-5 py-6 text-sm text-slate-400">{t('noClients')}</div>}
            <ul className="divide-y divide-slate-50">
              {children.map((c) => (
                <li key={c.link_id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-40 flex-1">
                    <div className="text-sm font-medium text-slate-800">{c.name}</div>
                    <div className="text-xs text-slate-400">{c.plan || '—'} · {t('clientMeta', { users: c.users, deals: c.open_deals })}</div>
                  </div>
                  <div className="text-right text-sm">
                    <div className="font-medium text-slate-700">{formatCurrency(c.pipeline_value)}</div>
                    <div className="text-xs text-slate-400">{t('pipelineOpen')}</div>
                  </div>
                  <div className="text-right text-sm">
                    <div className="font-medium text-emerald-600">{formatCurrency(c.won_value)}</div>
                    <div className="text-xs text-slate-400">{t('won')}</div>
                  </div>
                  <Button onClick={() => enterChild(c.id)} disabled={busy}>{t('enter')}</Button>
                  <Button variant="secondary" onClick={() => revoke({ id: c.link_id, child: c })}>{t('revoke')}</Button>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-sm font-semibold text-slate-700">{t('inviteTitle')}</div>
            <p className="mt-1 text-sm text-slate-500">{t('inviteText')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('invitePlaceholder')} className="min-w-64 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none" />
              <Button onClick={sendInvite} disabled={busy || !email.trim()}>{t('inviteButton')}</Button>
            </div>
            {invites.filter((i) => i.status === 'pending').length > 0 && (
              <ul className="mt-4 space-y-1 text-sm text-slate-500">
                {invites.filter((i) => i.status === 'pending').map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2">
                    <span>{i.invited_email} · {formatDate(i.created_at)}</span>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">{t('pending')}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {incoming.invites.length > 0 && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5">
          <div className="text-sm font-semibold text-slate-800">{t('incomingTitle')}</div>
          <p className="mt-1 text-sm text-slate-500">{t('incomingText')}</p>
          <ul className="mt-3 space-y-3">
            {incoming.invites.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 shadow-sm">
                <span className="flex-1 text-sm font-medium text-slate-700">{inv.parent?.name}</span>
                <select className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={acceptOrg[inv.id] || incoming.linkable_organizations[0]?.id || ''} onChange={(e) => setAcceptOrg({ ...acceptOrg, [inv.id]: e.target.value })}>
                  {incoming.linkable_organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
                <Button onClick={() => acceptInvite(inv)} disabled={busy}>{t('accept')}</Button>
                <Button variant="secondary" onClick={() => declineInvite(inv)}>{t('decline')}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {parents.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-sm font-semibold text-slate-700">{t('managedByTitle')}</div>
          <p className="mt-1 text-sm text-slate-500">{t('managedByText')}</p>
          <ul className="mt-3 space-y-2">
            {parents.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="font-medium text-slate-700">{p.parent?.name} <span className="font-normal text-slate-400">· {t('linkedOn', { date: formatDate(p.accepted_at) })}</span></span>
                <Button variant="secondary" onClick={() => unlink(p)}>{t('unlink')}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ConfirmDialogEl />
    </div>
  );
}
