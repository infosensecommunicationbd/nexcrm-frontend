import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { usePageTitle } from '../../contexts/PageTitleContext';
import useAuth from '../../hooks/useAuth';
import partnerService from '../../services/partnerService';
import { getErrorMessage } from '../../utils/apiError';
import { formatCurrency, formatDate } from '../../utils/formatters';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';

/**
 * Partner dashboard (/partner-program).
 *
 * One page, four states driven by the caller's partner record:
 *   - no record  -> application form (POST /partners/apply)
 *   - pending    -> "under review" notice
 *   - suspended  -> suspension notice
 *   - approved   -> referral link + copy button, estimated monthly
 *                   commission (ALWAYS labeled an estimate), referred
 *                   organizations table, the White-Label tier card
 *                   (self-serve $149/mo Stripe subscription: upgrade /
 *                   status / cancel), profile form, and the white-label
 *                   branding form (locked note on the free Partner tier).
 */
export default function PartnerDashboard() {
  const { t } = useTranslation('partners');
  usePageTitle(t('dashboard.title'));
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [partner, setPartner] = useState(null);

  const [applyForm, setApplyForm] = useState({ company_name: '', contact_email: '', website: '' });
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [applyDone, setApplyDone] = useState(false);

  const [profile, setProfile] = useState({ company_name: '', contact_email: '', website: '', brand_name: '', brand_logo_url: '' });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [copied, setCopied] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const [wlAction, setWlAction] = useState(null); // 'checkout' | 'cancel' while in flight
  const [wlError, setWlError] = useState('');
  const [wlNotice, setWlNotice] = useState('');
  const [wlConfirmCancel, setWlConfirmCancel] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await partnerService.dashboard();
      const data = res?.data || {};
      setDashboard(data);
      setPartner(data.partner || null);
      if (data.partner) {
        setProfile({
          company_name: data.partner.company_name || '',
          contact_email: data.partner.contact_email || '',
          website: data.partner.website || '',
          brand_name: data.partner.brand_name || '',
          brand_logo_url: data.partner.brand_logo_url || '',
        });
      }
    } catch (err) {
      // 404 = the user has not applied yet -> show the application form.
      // 403 = the record exists but is pending/suspended; the payload still
      // carries the partner so we can render the right state.
      // NOTE: services/api.js wraps every Axios error — the HTTP status is
      // on `err.status` and the response body on `err.data` (the raw
      // `err.response.*` shape never exists here). Read the wrapped shape
      // first; the raw fallback only guards an unwrapped throw.
      const status = err?.status ?? err?.response?.status;
      const payload = err?.data?.data ?? err?.response?.data?.data;
      if (status === 404) {
        setPartner(null);
        setDashboard(null);
      } else if (status === 403 && payload?.partner) {
        setPartner(payload.partner);
        setDashboard(null);
      } else {
        setLoadError(getErrorMessage(err, { fallback: t('dashboard.loadError') }));
      }
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { load(); }, [load]);

  // Handle the return from the white-label Stripe Checkout
  // (?wl_checkout=success|cancel), same pattern as the subscription tab.
  useEffect(() => {
    const result = searchParams.get('wl_checkout');
    if (!result) return;

    if (result === 'success') {
      setWlNotice(t('dashboard.whiteLabel.checkoutSuccess'));
      // The webhook flips the tier asynchronously; refetch after a short beat.
      setTimeout(() => load(), 1500);
    } else if (result === 'cancel') {
      setWlNotice(t('dashboard.whiteLabel.checkoutCancelled'));
    }

    // Strip the params so a refresh doesn't replay the message.
    const next = new URLSearchParams(searchParams);
    next.delete('wl_checkout');
    next.delete('session_id');
    setSearchParams(next, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleWlUpgrade = async () => {
    setWlAction('checkout');
    setWlError('');
    try {
      const res = await partnerService.whiteLabelCheckout();
      const url = res?.data?.checkout_url;
      if (url) {
        window.location.href = url;
        return;
      }
      setWlError(t('dashboard.whiteLabel.error'));
    } catch (err) {
      setWlError(getErrorMessage(err, t('dashboard.whiteLabel.error')));
    } finally {
      setWlAction(null);
    }
  };

  const handleWlCancel = async () => {
    setWlAction('cancel');
    setWlError('');
    try {
      await partnerService.whiteLabelCancel();
      setWlConfirmCancel(false);
      setWlNotice(t('dashboard.whiteLabel.cancelled'));
      // The tier reverts when Stripe's webhook lands; refetch after a beat.
      setTimeout(() => load(), 1500);
    } catch (err) {
      setWlError(getErrorMessage(err, t('dashboard.whiteLabel.error')));
    } finally {
      setWlAction(null);
    }
  };

  useEffect(() => {
    if (user?.email && !applyForm.contact_email) {
      setApplyForm((f) => ({ ...f, contact_email: user.email }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email]);

  const handleApply = async (e) => {
    e.preventDefault();
    setApplying(true);
    setApplyError('');
    try {
      const res = await partnerService.apply({
        company_name: applyForm.company_name.trim(),
        contact_email: applyForm.contact_email.trim(),
        website: applyForm.website.trim() || undefined,
      });
      setPartner(res?.data?.partner || null);
      setApplyDone(true);
    } catch (err) {
      setApplyError(getErrorMessage(err, { fallback: t('dashboard.loadError') }));
    } finally {
      setApplying(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setSaveError('');
    try {
      const res = await partnerService.updateMe({
        company_name: profile.company_name.trim(),
        contact_email: profile.contact_email.trim(),
        website: profile.website.trim() || null,
        brand_name: profile.brand_name.trim() || null,
        brand_logo_url: profile.brand_logo_url.trim() || null,
      });
      if (res?.data?.partner) setPartner(res.data.partner);
      setSaved(true);
    } catch (err) {
      setSaveError(getErrorMessage(err, { fallback: t('dashboard.loadError') }));
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async () => {
    if (!partner?.referral_link) return;
    try {
      await navigator.clipboard.writeText(partner.referral_link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be unavailable; the link stays visible to copy manually.
    }
  };

  const statusBadge = (status) => {
    const styles = {
      approved: 'bg-emerald-50 text-emerald-700',
      pending: 'bg-amber-50 text-amber-700',
      suspended: 'bg-rose-50 text-rose-700',
    };
    return (
      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status] || 'bg-slate-100 text-slate-600'}`}>
        {t(`dashboard.statuses.${status}`, status)}
      </span>
    );
  };

  if (loading) {
    return <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">…</div>;
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('dashboard.title')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('dashboard.subtitle')}</p>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{loadError}</div>
      )}

      {/* ── No partner record: application form ── */}
      {!partner && !loadError && (
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-slate-900">{t('dashboard.applyTitle')}</h2>
          <p className="mt-1 text-sm text-slate-600">{t('dashboard.applyIntro')}</p>
          {applyDone ? (
            <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{t('dashboard.applySuccess')}</p>
          ) : (
            <form onSubmit={handleApply} className="mt-5 grid gap-4 sm:grid-cols-2">
              <Input
                label={t('dashboard.companyName')}
                value={applyForm.company_name}
                onChange={(e) => setApplyForm({ ...applyForm, company_name: e.target.value })}
                required
              />
              <Input
                label={t('dashboard.contactEmail')}
                type="email"
                value={applyForm.contact_email}
                onChange={(e) => setApplyForm({ ...applyForm, contact_email: e.target.value })}
                required
              />
              <Input
                label={`${t('dashboard.website')} (${t('dashboard.websiteOptional')})`}
                value={applyForm.website}
                onChange={(e) => setApplyForm({ ...applyForm, website: e.target.value })}
                placeholder="https://"
              />
              <div className="flex items-end">
                <Button type="submit" disabled={applying}>
                  {applying ? t('dashboard.applying') : t('dashboard.applyButton')}
                </Button>
              </div>
              {applyError && <p className="text-sm text-rose-600 sm:col-span-2">{applyError}</p>}
            </form>
          )}
        </Card>
      )}

      {/* ── Pending ── */}
      {partner?.status === 'pending' && (
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-slate-900">{t('dashboard.pendingTitle')}</h2>
            {statusBadge('pending')}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('dashboard.pendingBody')}</p>
        </Card>
      )}

      {/* ── Suspended ── */}
      {partner?.status === 'suspended' && (
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-slate-900">{t('dashboard.suspendedTitle')}</h2>
            {statusBadge('suspended')}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('dashboard.suspendedBody')}</p>
        </Card>
      )}

      {/* ── Approved: full dashboard ── */}
      {partner?.status === 'approved' && dashboard && (
        <>
          <div className="grid gap-6 md:grid-cols-3">
            <Card className="p-6 md:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('dashboard.referralLinkLabel')}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-800">
                  {partner.referral_link}
                </code>
                <Button type="button" variant="secondary" onClick={copyLink}>
                  {copied ? t('dashboard.copied') : t('dashboard.copyLink')}
                </Button>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                <span>
                  {t('dashboard.statusLabel')}: {statusBadge(partner.status)}
                </span>
                <span>
                  {t('dashboard.tierLabel')}: <span className="font-medium text-slate-800">{t(`dashboard.tiers.${partner.tier}`, partner.tier)}</span>
                </span>
                <span>
                  {t('dashboard.rateLabel')}: <span className="font-medium text-slate-800">{Number(partner.commission_rate)}%</span>
                </span>
              </div>
            </Card>
            <Card className="p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('dashboard.estimateTitle')}</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {formatCurrency(dashboard.estimated_monthly_commission || 0)}
                <span className="text-base font-medium text-slate-400">/mo</span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">{t('dashboard.estimateNote')}</p>
            </Card>
          </div>

          {dashboard.white_label && (
            <Card className="p-6">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-semibold text-slate-900">{t('dashboard.whiteLabel.title')}</h2>
                {dashboard.white_label.subscription_status === 'active' && (
                  <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                    {t('dashboard.whiteLabel.activeTitle')}
                  </span>
                )}
              </div>

              {wlNotice && (
                <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{wlNotice}</p>
              )}
              {wlError && <p className="mt-4 text-sm text-rose-600">{wlError}</p>}

              {dashboard.white_label.subscription_status === 'none' && (
                <>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('dashboard.whiteLabel.upgradeBody')}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <span className="text-2xl font-bold text-slate-900">
                      {formatCurrency(dashboard.white_label.price || 149)}
                      <span className="text-base font-medium text-slate-400">/mo</span>
                    </span>
                    {dashboard.white_label.billing_enabled ? (
                      <Button type="button" onClick={handleWlUpgrade} disabled={wlAction === 'checkout'}>
                        {wlAction === 'checkout' ? t('dashboard.whiteLabel.upgrading') : t('dashboard.whiteLabel.upgradeButton')}
                      </Button>
                    ) : (
                      <span className="text-sm text-slate-500">{t('dashboard.whiteLabel.billingUnavailable')}</span>
                    )}
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-500">{t('dashboard.whiteLabel.priceNote')}</p>
                </>
              )}

              {dashboard.white_label.subscription_status === 'active' && (
                <>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {dashboard.white_label.white_label_since
                      ? t('dashboard.whiteLabel.activeSince', { date: formatDate(dashboard.white_label.white_label_since) })
                      : t('dashboard.whiteLabel.activeTitle')}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{t('dashboard.whiteLabel.activeBody')}</p>
                  {wlConfirmCancel ? (
                    <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                      <p className="text-sm text-amber-800">{t('dashboard.whiteLabel.cancelConfirm')}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button type="button" variant="secondary" onClick={handleWlCancel} disabled={wlAction === 'cancel'}>
                          {wlAction === 'cancel' ? t('dashboard.whiteLabel.cancelling') : t('dashboard.whiteLabel.cancelConfirmButton')}
                        </Button>
                        <Button type="button" onClick={() => setWlConfirmCancel(false)}>
                          {t('dashboard.whiteLabel.keepButton')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4">
                      <Button type="button" variant="secondary" onClick={() => setWlConfirmCancel(true)}>
                        {t('dashboard.whiteLabel.cancelButton')}
                      </Button>
                    </div>
                  )}
                </>
              )}

              {dashboard.white_label.subscription_status === 'manual' && (
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('dashboard.whiteLabel.manualNote')}</p>
              )}
            </Card>
          )}

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-slate-900">{t('dashboard.organizationsTitle')}</h2>
            {(dashboard.organizations || []).length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">{t('dashboard.noOrganizations')}</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                      <th className="py-2 pe-4 font-medium">{t('dashboard.colOrganization')}</th>
                      <th className="py-2 pe-4 font-medium">{t('dashboard.colPlan')}</th>
                      <th className="py-2 pe-4 font-medium">{t('dashboard.colStatus')}</th>
                      <th className="py-2 font-medium">{t('dashboard.colReferred')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.organizations.map((org) => (
                      <tr key={org.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-3 pe-4 font-medium text-slate-800">{org.name}</td>
                        <td className="py-3 pe-4 text-slate-600">{org.plan?.name || t('dashboard.noPlan')}</td>
                        <td className="py-3 pe-4">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${org.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                            {org.status === 'active' ? t('dashboard.statusActive') : t('dashboard.statusDisabled')}
                          </span>
                        </td>
                        <td className="py-3 text-slate-600">{formatDate(org.referred_at || org.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-slate-900">{t('dashboard.profileTitle')}</h2>
            <form onSubmit={handleSaveProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
              <Input
                label={t('dashboard.companyName')}
                value={profile.company_name}
                onChange={(e) => setProfile({ ...profile, company_name: e.target.value })}
                required
              />
              <Input
                label={t('dashboard.contactEmail')}
                type="email"
                value={profile.contact_email}
                onChange={(e) => setProfile({ ...profile, contact_email: e.target.value })}
                required
              />
              <Input
                label={t('dashboard.website')}
                value={profile.website}
                onChange={(e) => setProfile({ ...profile, website: e.target.value })}
                placeholder="https://"
              />
              <div className="sm:col-span-2">
                <h3 className="text-sm font-semibold text-slate-900">{t('dashboard.brandingTitle')}</h3>
                {partner.tier === 'white_label' ? (
                  <>
                    <p className="mt-1 text-sm text-slate-600">{t('dashboard.brandingIntro')}</p>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <Input
                        label={t('dashboard.brandName')}
                        value={profile.brand_name}
                        onChange={(e) => setProfile({ ...profile, brand_name: e.target.value })}
                      />
                      <Input
                        label={t('dashboard.brandLogoUrl')}
                        value={profile.brand_logo_url}
                        onChange={(e) => setProfile({ ...profile, brand_logo_url: e.target.value })}
                        placeholder="https://"
                      />
                    </div>
                    <p className="mt-2 text-xs text-slate-500">{t('dashboard.brandLogoHint')}</p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-slate-600">{t('dashboard.brandingLocked')}</p>
                )}
              </div>
              <div className="flex items-center gap-3 sm:col-span-2">
                <Button type="submit" disabled={saving}>
                  {saving ? t('dashboard.saving') : t('dashboard.saveButton')}
                </Button>
                {saved && <span className="text-sm text-emerald-600">{t('dashboard.saved')}</span>}
                {saveError && <span className="text-sm text-rose-600">{saveError}</span>}
              </div>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
