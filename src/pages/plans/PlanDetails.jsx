import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge, Card, EmptyState, ErrorState, LoadingState,
  RecordDetailShell, RecordMetaCard, InlineField,
} from '../../components';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import { formatCurrency } from '../../utils/formatters';
import { useToast } from '../../components/ui/Toast';
import { saved } from '../../constants/messages';
import { ROUTES } from '../../constants/routes';
import planService from '../../services/planService';
import { useTranslation } from 'react-i18next';

const ICONS = {
  overview: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
};

export default function PlanDetails() {
  const { t } = useTranslation('billing');
  const BILLING_LABEL = { monthly: t('interval.monthly'), quarterly: t('interval.quarterly'), yearly: t('interval.yearly'), one_time: t('interval.one_time') };
  const BILLING_OPTIONS = [
    { value: 'monthly', label: t('interval.monthly') },
    { value: 'quarterly', label: t('interval.quarterly') },
    { value: 'yearly', label: t('interval.yearly') },
    { value: 'one_time', label: t('interval.one_time') },
  ];
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchPlan = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await planService.getById(id);
      setPlan(res.data);
    } catch (err) {
      if (!silent) setError(err.message || t('planDetails.failedToLoad'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchPlan(); }, [fetchPlan]);

  const saveField = async (field, value) => {
    await planService.update(id, { [field]: value === '' ? null : value });
    await fetchPlan({ silent: true });
    toast.success(saved);
  };

  if (loading && !plan) return <LoadingState message={t('planDetails.loadingPlan')} />;
  if (error) return <ErrorState message={error} onRetry={fetchPlan} />;
  if (!plan) return <EmptyState title={t('planDetails.notFound')} description={t('planDetails.notFoundDesc')} />;

  const badges = (
    <>
      <Badge color={plan.is_active ? 'green' : 'gray'}>{plan.is_active ? t('status.active') : t('status.inactive')}</Badge>
      <span className="text-xs font-medium text-slate-500">{BILLING_LABEL[plan.billing_interval] || plan.billing_interval}</span>
    </>
  );
  const subtitle = <span>{plan.price != null ? formatCurrency(plan.price) : t('planDetails.noPrice')}{plan.creator?.name ? ` · ${plan.creator.name}` : ''}</span>;

  return (
    <RecordDetailShell
      pageTitle={plan.name}
      title={plan.name}
      badges={badges}
      subtitle={subtitle}
      onBack={() => navigate(ROUTES.PLANS)}
      backLabel={t('planDetails.backLabel')}
      tabs={[{ key: 'overview', label: t('planDetails.overview'), icon: ICONS.overview }]}
      activeTab="overview"
      onTabChange={() => {}}
    >
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <Card className="!p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('planDetails.detailsHeading')}</h3>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <InlineField label={t('planDetails.name')} value={plan.name} onSave={(v) => saveField('name', v)} />
              <InlineField label={t('planDetails.price')} value={plan.price} type="number" display={() => (plan.price != null ? formatCurrency(plan.price) : <span className="text-slate-400">—</span>)} onSave={(v) => saveField('price', v)} />
              <InlineField label={t('planDetails.billingInterval')} value={plan.billing_interval} options={BILLING_OPTIONS} display={() => <Badge color="blue">{BILLING_LABEL[plan.billing_interval] || plan.billing_interval}</Badge>} onSave={(v) => saveField('billing_interval', v)} />
              <InlineField label={t('planDetails.status')} value={plan.is_active ? '1' : '0'} options={[{ value: '1', label: t('status.active') }, { value: '0', label: t('status.inactive') }]} display={() => <Badge color={plan.is_active ? 'green' : 'gray'}>{plan.is_active ? t('status.active') : t('status.inactive')}</Badge>} onSave={(v) => saveField('is_active', v === '1')} />
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <InlineField label={t('planDetails.description')} value={plan.description} type="textarea" onSave={(v) => saveField('description', v)} />
            </div>
          </Card>

          <DynamicDetailFields
            entityType="plan"
            record={plan}
            onSave={async (patch) => {
              await planService.update(id, { custom_fields: { ...(plan.custom_fields || {}), ...patch } });
              await fetchPlan({ silent: true });
            }}
          />
        </div>

        <div className="space-y-3">
          <RecordMetaCard
            owner={plan.creator?.name}
            createdAt={plan.created_at}
            updatedAt={plan.updated_at}
          />
        </div>
      </div>
    </RecordDetailShell>
  );
}
