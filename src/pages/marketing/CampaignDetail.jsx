import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, Badge, Button, RecordDetailShell, StatRow, InlineField, RecordMetaCard, LoadingState, ErrorState, PageHeader } from '../../components';
import { FunnelChart } from '../../components/charts';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import CampaignFormModal from '../../components/marketing/CampaignFormModal';
import CampaignEmailTab from '../../components/marketing/CampaignEmailTab';
import marketingService from '../../services/marketingService';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import {
  CAMPAIGN_TYPE_OPTIONS,
  CAMPAIGN_STATUS_OPTIONS, CAMPAIGN_STATUS_BADGE_COLOR,
} from '../../constants/crmOptions';
import i18n from '../../i18n';

const ICONS = {
  overview: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  budget: 'M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  eye: 'M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
  cursor: 'M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.569-9.47 5.227 7.917-3.286-.672zm-7.518-.267A8.25 8.25 0 1120.25 10.5M8.288 14.212A5.25 5.25 0 1117.25 10.5',
  check: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  percent: 'M9 14l6-6M9.5 9.5h.01M14.5 14.5h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  revenue: 'M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0z',
};

const pct = (v) => (v == null ? '—' : `${(Number(v) * 100).toFixed(1)}%`);
const x = (v) => (v == null ? '—' : `${Number(v).toFixed(2)}×`);
const intFmt = (v) => Number(v || 0).toLocaleString();

// Confirm options per target status — shared by the header/kebab actions and the inline Status edit.
const statusConfirm = (status, name) => {
  const mk = (key, variant, extra = {}) => ({
    title: i18n.t(`marketing:campaignStatusConfirm.${key}.title`),
    message: i18n.t(`marketing:campaignStatusConfirm.${key}.message`, { name }),
    confirmLabel: i18n.t(`marketing:campaignStatusConfirm.${key}.confirm`),
    variant,
    ...extra,
  });
  return {
    active: mk('active', 'info'),
    scheduled: mk('scheduled', 'info'),
    paused: mk('paused', 'danger', { requireText: false }),
    completed: mk('completed', 'info'),
    cancelled: mk('cancelled', 'danger', { requireText: false }),
    draft: mk('draft', 'danger', { requireText: false }),
  }[status];
};

export default function CampaignDetail() {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const navigate = useNavigate();
  const [c, setC] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [editing, setEditing] = useState(false);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const typeLabel = (v) => t(`enums.campaignType.${v}`, { defaultValue: v });
  const statusLabel = (v) => t(`enums.campaignStatus.${v}`, { defaultValue: v });
  const typeOptions = CAMPAIGN_TYPE_OPTIONS.map((o) => ({ ...o, label: typeLabel(o.value) }));
  const statusOptions = CAMPAIGN_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) }));

  const load = async () => {
    try { setLoading(true); setError(null); const res = await marketingService.get(id); setC(res.data); }
    catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'the campaign' })); } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  const setStatus = async (status, msg) => {
    const prompt = statusConfirm(status, c?.name);
    if (prompt) {
      const ok = await confirm(prompt);
      if (!ok) return;
    }
    try { await marketingService.update(id, { status }); toast.success(msg); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the campaign' })); }
  };
  // Inline-edit save: persist one field and refresh from server truth (no loading
  // flash). Throws on failure so InlineField surfaces the error + reverts.
  const saveField = async (field, value) => {
    if (field === 'status') {
      const prompt = statusConfirm(value, c?.name) || { title: t('campaignStatusConfirm.changeStatus.title'), message: t('campaignStatusConfirm.changeStatus.message', { name: c?.name }), confirmLabel: t('campaignStatusConfirm.changeStatus.confirm'), variant: 'info' };
      const ok = await confirm(prompt);
      if (!ok) return; // cancelled — resolve silently so InlineField closes with the field unchanged, no error
    }
    const res = await marketingService.update(id, { [field]: value || null });
    setC(res.data);
  };
  const duplicate = async () => {
    try { const res = await marketingService.duplicate(id); toast.success(t('toasts.campaignDuplicated')); navigate(`/marketing/campaigns/${res.data.id}`); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' })); }
  };
  const remove = async () => {
    const ok = await confirm({ title: t('confirms.deleteCampaign.title'), message: t('confirms.deleteCampaign.message', { name: c.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await marketingService.remove(id); toast.success(t('toasts.campaignDeleted')); navigate('/marketing/campaigns'); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the campaign' })); }
  };

  const emailStats = c && c.type === 'email' && c.emails_total != null && c.emails_total > 0;
  const funnelStages = useMemo(() => {
    if (!c) return [];
    if (emailStats) return [
      { label: t('campaignDetail.sent'), value: c.emails_sent || 0 },
      { label: t('campaignDetail.opened'), value: c.emails_opened || 0 },
      { label: t('campaignDetail.clicked'), value: c.emails_clicked || 0 },
    ];
    return [
      { label: t('fields.impressions'), value: c.impressions || 0 },
      { label: t('fields.clicks'), value: c.clicks || 0 },
      { label: t('fields.conversions'), value: c.conversions || 0 },
    ];
  }, [c, emailStats, t]);

  if (loading) return <div><PageHeader title={t('campaignDetail.pageTitle')} /><LoadingState /></div>;
  if (error) return <div><PageHeader title={t('campaignDetail.pageTitle')} /><ErrorState message={error} onRetry={load} /></div>;
  if (!c) return null;

  const budget = c.budget != null ? Number(c.budget) : null;
  const spend = Number(c.actual_cost || 0);
  const budgetUsedPct = budget && budget > 0 ? Math.round((spend / budget) * 100) : null;
  const overBudget = budgetUsedPct != null && budgetUsedPct > 100;

  const badges = (
    <>
      <Badge color={CAMPAIGN_STATUS_BADGE_COLOR[c.status] || 'gray'}>{statusLabel(c.status)}</Badge>
      <span className="text-xs font-medium text-slate-500">{typeLabel(c.type)}</span>
    </>
  );

  const subtitle = (
    <span>
      {c.start_date ? formatDate(c.start_date) : t('campaignDetail.noStart')}
      {c.end_date ? ` → ${formatDate(c.end_date)}` : ''}
      {c.created_by ? ` · ${t('campaignDetail.createdBy', { name: c.created_by })}` : ''}
    </span>
  );

  const canActivate = ['draft', 'scheduled', 'paused'].includes(c.status);
  const canPause = c.status === 'active';
  const canComplete = ['active', 'paused', 'scheduled'].includes(c.status);

  const actions = (
    <>
      <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>{tc('actions.edit')}</Button>
      {canActivate && <Button size="sm" onClick={() => setStatus('active', t('toasts.campaignActivated'))}>{t('actions.activate')}</Button>}
      {canPause && <Button size="sm" variant="secondary" onClick={() => setStatus('paused', t('toasts.campaignPaused'))}>{t('actions.pause')}</Button>}
    </>
  );

  const menuItems = [
    ...(canComplete ? [{ label: t('actions.markComplete'), onClick: () => setStatus('completed', t('toasts.campaignCompleted')) }] : []),
    ...(c.status !== 'cancelled' ? [{ label: t('campaignDetail.cancelCampaign'), onClick: () => setStatus('cancelled', t('toasts.campaignCancelled')) }] : []),
    { label: t('actions.duplicate'), onClick: duplicate },
    { label: tc('actions.delete'), danger: true, onClick: remove },
  ];

  const isEmail = c.type === 'email';
  const tabs = [
    { key: 'overview', label: t('campaignDetail.overviewTab'), icon: ICONS.overview },
    ...(isEmail ? [{ key: 'email', label: t('campaignDetail.emailTab'), icon: ICONS.budget, count: c.emails_total ?? undefined }] : []),
  ];

  const stats = [
    { key: 'budget', label: t('fields.budget'), value: budget != null ? formatCurrency(budget) : '—', icon: ICONS.budget },
    { key: 'spend', label: t('fields.spend'), value: formatCurrency(spend), subtitle: budgetUsedPct != null ? t('campaignDetail.pctOfBudget', { pct: budgetUsedPct }) : null, icon: ICONS.budget, bg: 'bg-amber-50', iconColor: 'text-amber-600', progress: budgetUsedPct != null ? Math.min(budgetUsedPct, 100) : null },
    { key: 'impr', label: t('fields.impressions'), value: intFmt(c.impressions), icon: ICONS.eye },
    { key: 'clicks', label: t('fields.clicks'), value: intFmt(c.clicks), subtitle: t('campaignDetail.ctrSubtitle', { value: pct(c.ctr) }), icon: ICONS.cursor, bg: 'bg-primary-50', iconColor: 'text-primary-600' },
    { key: 'conv', label: t('fields.conversions'), value: intFmt(c.conversions), subtitle: t('campaignDetail.rateSubtitle', { value: pct(c.conversion_rate) }), icon: ICONS.check, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
    { key: 'cpc', label: t('campaignDetail.costPerClick'), value: c.cpc != null ? formatCurrency(c.cpc) : '—', icon: ICONS.percent },
    { key: 'cpa', label: t('campaignDetail.costPerConversion'), value: c.cost_per_conversion != null ? formatCurrency(c.cost_per_conversion) : '—', icon: ICONS.percent, bg: 'bg-violet-50', iconColor: 'text-violet-600' },
    { key: 'revenue', label: t('fields.revenue'), value: formatCurrency(c.revenue), icon: ICONS.revenue, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
    { key: 'roi', label: 'ROI', value: pct(c.roi), icon: ICONS.percent, bg: c.roi != null && Number(c.roi) < 0 ? 'bg-red-50' : 'bg-emerald-50', iconColor: c.roi != null && Number(c.roi) < 0 ? 'text-red-600' : 'text-emerald-600' },
    { key: 'roas', label: 'ROAS', value: x(c.roas), icon: ICONS.revenue },
    ...(emailStats ? [
      { key: 'esent', label: t('campaignDetail.emailsSent'), value: intFmt(c.emails_sent), icon: ICONS.eye, bg: 'bg-primary-50', iconColor: 'text-primary-600' },
      { key: 'eopen', label: t('campaignDetail.openRate'), value: pct(c.open_rate), icon: ICONS.percent, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
      { key: 'eclick', label: t('campaignDetail.clickRate'), value: pct(c.click_rate), icon: ICONS.cursor, bg: 'bg-violet-50', iconColor: 'text-violet-600' },
    ] : []),
  ];

  return (
    <>
      <RecordDetailShell
        pageTitle={c.name}
        title={c.name}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate('/marketing/campaigns')}
        backLabel={t('campaignDetail.backLabel')}
        actions={actions}
        menuItems={menuItems}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        {activeTab === 'email' ? (
          <CampaignEmailTab campaign={c} onChanged={load} />
        ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <h3 className="mb-3 text-sm font-semibold text-slate-800">{t('campaignDetail.performance')}</h3>
              <StatRow stats={stats} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" />
              {overBudget ? (
                <p className="mt-3 rounded bg-red-50 px-3 py-2 text-xs text-red-700">{t('campaignDetail.overBudget', { amount: formatCurrency(spend - budget), pct: budgetUsedPct })}</p>
              ) : null}
            </Card>

            {c.description ? (
              <Card>
                <h3 className="mb-2 text-sm font-semibold text-slate-800">{t('campaignDetail.about')}</h3>
                <p className="whitespace-pre-line text-sm text-slate-600">{c.description}</p>
              </Card>
            ) : null}
          </div>

          <div className="space-y-6">
            <FunnelChart
              title={t('campaignDetail.conversionFunnel')}
              subtitle={emailStats ? t('campaignDetail.funnelEmailSubtitle') : t('campaignDetail.funnelDefaultSubtitle')}
              stages={funnelStages}
              formatValue={(v) => intFmt(v)}
              emptyHint={t('campaignDetail.noPerformanceData')}
            />
            <Card className="!p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('campaignDetail.details')}</h3>
              <div className="space-y-3">
                <InlineField label={t('fields.type')} value={c.type} options={typeOptions} display={(v) => typeLabel(v) || '—'} onSave={(v) => saveField('type', v)} />
                <InlineField label={t('fields.status')} value={c.status} options={statusOptions} display={(v) => <Badge color={CAMPAIGN_STATUS_BADGE_COLOR[v] || 'gray'}>{statusLabel(v)}</Badge>} onSave={(v) => saveField('status', v)} />
                <InlineField label={t('fields.startDate')} type="date" value={(c.start_date || '').slice(0, 10)} display={(v) => (v ? formatDate(v) : null)} onSave={(v) => saveField('start_date', v)} />
                <InlineField label={t('fields.endDate')} type="date" value={(c.end_date || '').slice(0, 10)} display={(v) => (v ? formatDate(v) : null)} onSave={(v) => saveField('end_date', v)} />
              </div>
            </Card>
            <RecordMetaCard owner={c.created_by} createdAt={c.created_at} updatedAt={c.updated_at} />
          </div>
        </div>
        )}
      </RecordDetailShell>

      {editing && (
        <CampaignFormModal
          campaign={c}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); toast.success(t('toasts.campaignUpdated')); load(); }}
        />
      )}
      <ConfirmDialogEl />
    </>
  );
}
