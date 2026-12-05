import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, Badge, Button, RecordDetailShell, StatRow, InlineField, RecordMetaCard, LoadingState, ErrorState, PageHeader } from '../../components';
import { FunnelChart } from '../../components/charts';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import AdFormModal from '../../components/marketing/AdFormModal';
import marketingService from '../../services/marketingService';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import {
  AD_PLATFORM_OPTIONS,
  AD_STATUS_OPTIONS, AD_STATUS_BADGE_COLOR,
} from '../../constants/crmOptions';
import i18n from '../../i18n';

const ICONS = {
  overview: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  budget: 'M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  eye: 'M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
  cursor: 'M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.569-9.47 5.227 7.917-3.286-.672zm-7.518-.267A8.25 8.25 0 1120.25 10.5M8.288 14.212A5.25 5.25 0 1117.25 10.5',
  check: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  percent: 'M9 14l6-6M9.5 9.5h.01M14.5 14.5h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
};

const pct = (v) => (v == null ? '—' : `${(Number(v) * 100).toFixed(1)}%`);
const intFmt = (v) => Number(v || 0).toLocaleString();
const statusConfirm = (name, status) => {
  const mk = (key, variant, extra = {}) => ({
    title: i18n.t(`marketing:adStatusConfirm.${key}.title`),
    message: i18n.t(`marketing:adStatusConfirm.${key}.message`, { name }),
    confirmLabel: i18n.t(`marketing:adStatusConfirm.${key}.confirm`),
    variant,
    ...extra,
  });
  return {
    draft: mk('draft', 'danger', { requireText: false }),
    active: mk('active', 'info'),
    paused: mk('paused', 'danger', { requireText: false }),
    completed: mk('completed', 'info'),
  }[status];
};

export default function AdCampaignDetail() {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const navigate = useNavigate();
  const [a, setA] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const load = async () => {
    try { setLoading(true); setError(null); const res = await marketingService.getAd(id); setA(res.data); }
    catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'the ad campaign' })); } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  const setStatus = async (status, msg) => {
    const cfg = statusConfirm(a?.name, status);
    if (cfg) { const ok = await confirm(cfg); if (!ok) return; }
    try { await marketingService.updateAd(id, { status }); toast.success(msg); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the ad campaign' })); }
  };
  // Inline-edit save: persist one field and refresh from server truth (no loading
  // flash). Throws on failure so InlineField surfaces the error + reverts.
  const saveField = async (field, value) => {
    const res = await marketingService.updateAd(id, { [field]: value || null });
    setA(res.data);
  };
  // Status inline edit: confirm before persisting. A cancelled confirm resolves
  // without saving, so InlineField closes showing the unchanged value (no toast).
  const saveStatus = async (value) => {
    if (value === a.status) return;
    const cfg = statusConfirm(a.name, value);
    if (cfg) { const ok = await confirm(cfg); if (!ok) return; }
    await saveField('status', value);
  };
  const remove = async () => {
    const ok = await confirm({ title: t('confirms.deleteAdCampaign.title'), message: t('confirms.deleteAdCampaign.message', { name: a.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await marketingService.removeAd(id); navigate('/marketing/ads'); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the ad campaign' })); }
  };

  const m = useMemo(() => {
    if (!a) return {};
    const spend = Number(a.spend || 0);
    const impressions = Number(a.impressions || 0);
    const clicks = Number(a.clicks || 0);
    const conversions = Number(a.conversions || 0);
    const budget = a.budget != null ? Number(a.budget) : null;
    return {
      spend, impressions, clicks, conversions, budget,
      ctr: impressions > 0 ? clicks / impressions : null,
      convRate: clicks > 0 ? conversions / clicks : null,
      cpc: clicks > 0 ? spend / clicks : null,
      cpa: conversions > 0 ? spend / conversions : null,
      budgetUsedPct: budget && budget > 0 ? Math.round((spend / budget) * 100) : null,
    };
  }, [a]);

  const funnelStages = useMemo(() => (a ? [
    { label: t('fields.impressions'), value: a.impressions || 0 },
    { label: t('fields.clicks'), value: a.clicks || 0 },
    { label: t('fields.conversions'), value: a.conversions || 0 },
  ] : []), [a, t]);

  const platformLabel = (v) => t(`enums.adPlatform.${v}`, { defaultValue: v });
  const statusLabel = (v) => t(`enums.adStatus.${v}`, { defaultValue: v });
  const platformOptions = AD_PLATFORM_OPTIONS.map((o) => ({ ...o, label: platformLabel(o.value) }));
  const statusOptions = AD_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) }));

  if (loading) return <div><PageHeader title={t('adDetail.pageTitle')} /><LoadingState /></div>;
  if (error) return <div><PageHeader title={t('adDetail.pageTitle')} /><ErrorState message={error} onRetry={load} /></div>;
  if (!a) return null;

  const badges = (
    <>
      <Badge color={AD_STATUS_BADGE_COLOR[a.status] || 'gray'}>{statusLabel(a.status)}</Badge>
      <span className="text-xs font-medium text-slate-500">{platformLabel(a.platform)}</span>
    </>
  );
  const subtitle = (
    <span>
      {a.objective || t('adDetail.noObjective')}
      {a.start_date ? ` · ${formatDate(a.start_date)}` : ''}
      {a.end_date ? ` → ${formatDate(a.end_date)}` : ''}
    </span>
  );

  const actions = (
    <>
      <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>{tc('actions.edit')}</Button>
      {['draft', 'paused'].includes(a.status) && <Button size="sm" onClick={() => setStatus('active', t('toasts.adCampaignActivated'))}>{t('actions.activate')}</Button>}
      {a.status === 'active' && <Button size="sm" variant="secondary" onClick={() => setStatus('paused', t('toasts.adCampaignPaused'))}>{t('actions.pause')}</Button>}
    </>
  );
  const menuItems = [
    ...(a.status !== 'completed' ? [{ label: t('actions.markComplete'), onClick: () => setStatus('completed', t('toasts.adCampaignCompleted')) }] : []),
    { label: tc('actions.delete'), danger: true, onClick: remove },
  ];

  const stats = [
    { key: 'budget', label: t('fields.budget'), value: m.budget != null ? formatCurrency(m.budget) : '—', icon: ICONS.budget },
    { key: 'spend', label: t('fields.spend'), value: formatCurrency(m.spend), subtitle: m.budgetUsedPct != null ? t('campaignDetail.pctOfBudget', { pct: m.budgetUsedPct }) : null, icon: ICONS.budget, bg: 'bg-amber-50', iconColor: 'text-amber-600', progress: m.budgetUsedPct != null ? Math.min(m.budgetUsedPct, 100) : null },
    { key: 'impr', label: t('fields.impressions'), value: intFmt(m.impressions), icon: ICONS.eye },
    { key: 'clicks', label: t('fields.clicks'), value: intFmt(m.clicks), subtitle: t('campaignDetail.ctrSubtitle', { value: pct(m.ctr) }), icon: ICONS.cursor, bg: 'bg-primary-50', iconColor: 'text-primary-600' },
    { key: 'conv', label: t('fields.conversions'), value: intFmt(m.conversions), subtitle: t('campaignDetail.rateSubtitle', { value: pct(m.convRate) }), icon: ICONS.check, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
    { key: 'cpc', label: t('campaignDetail.costPerClick'), value: m.cpc != null ? formatCurrency(m.cpc) : '—', icon: ICONS.percent },
    { key: 'cpa', label: t('campaignDetail.costPerConversion'), value: m.cpa != null ? formatCurrency(m.cpa) : '—', icon: ICONS.percent, bg: 'bg-violet-50', iconColor: 'text-violet-600' },
  ];

  return (
    <>
      <RecordDetailShell
        pageTitle={a.name}
        title={a.name}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate('/marketing/ads')}
        backLabel={t('adDetail.backLabel')}
        actions={actions}
        menuItems={menuItems}
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <h3 className="mb-3 text-sm font-semibold text-slate-800">{t('campaignDetail.performance')}</h3>
              <StatRow stats={stats} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" />
            </Card>
          </div>
          <div className="space-y-6">
            <FunnelChart
              title={t('campaignDetail.conversionFunnel')}
              subtitle={t('campaignDetail.funnelDefaultSubtitle')}
              stages={funnelStages}
              formatValue={(v) => intFmt(v)}
              emptyHint={t('campaignDetail.noPerformanceData')}
            />
            <Card className="!p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('campaignDetail.details')}</h3>
              <div className="space-y-3">
                <InlineField label={t('fields.platform')} value={a.platform} options={platformOptions} display={(v) => platformLabel(v) || '—'} onSave={(v) => saveField('platform', v)} />
                <InlineField label={t('fields.status')} value={a.status} options={statusOptions} display={(v) => <Badge color={AD_STATUS_BADGE_COLOR[v] || 'gray'}>{statusLabel(v)}</Badge>} onSave={(v) => saveStatus(v)} />
                <InlineField label={t('fields.objective')} value={a.objective || ''} onSave={(v) => saveField('objective', v)} />
                <InlineField label={t('fields.startDate')} type="date" value={(a.start_date || '').slice(0, 10)} display={(v) => (v ? formatDate(v) : null)} onSave={(v) => saveField('start_date', v)} />
                <InlineField label={t('fields.endDate')} type="date" value={(a.end_date || '').slice(0, 10)} display={(v) => (v ? formatDate(v) : null)} onSave={(v) => saveField('end_date', v)} />
              </div>
            </Card>
            <RecordMetaCard createdAt={a.created_at} updatedAt={a.updated_at} />
          </div>
        </div>
      </RecordDetailShell>

      {editing && (
        <AdFormModal ad={a} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); toast.success(t('toasts.adCampaignUpdated')); load(); }} />
      )}
      <ConfirmDialogEl />
    </>
  );
}
