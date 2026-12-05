import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Badge from '../../../../components/ui/Badge';
import LoadingState from '../../../../components/ui/LoadingState';
import incentiveService from '../../../../services/incentiveService';
import { INCENTIVE_STATUS_BADGE_COLOR, INCENTIVE_TYPE_BADGE_COLOR } from '../../../../constants/crmOptions';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';

function formatCurrency(value) {
  if (value == null || value === '') return '—';
  const num = Number(value);
  if (Number.isNaN(num)) return '—';
  return new Intl.NumberFormat(i18n.language || 'en-US', { style: 'currency', currency: 'USD' }).format(num);
}

// Read-first view of the employee's incentives (real data from the same
// endpoint as the standalone profile). Full lifecycle lives on /hr/incentives.
export default function IncentivesTab({ employee }) {
  const { t } = useTranslation('hr');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    incentiveService.employeeProfile(employee.id)
      .then((res) => { if (active) setData(res.data || null); })
      .catch((e) => { console.error('Failed to load employee incentives', e); if (active) setData(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [employee.id]);

  if (loading) return <LoadingState message={t('incentivesTab.loading')} className="py-12" spinnerClassName="h-8 w-8" />;

  const summary = data?.summary || {};
  const timeline = data?.timeline || [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900">{t('incentivesTab.title')}</h3>
        <Link to={`/hr/incentives/employee/${employee.id}`} className="text-sm font-medium text-primary-600 hover:underline">
          {t('incentivesTab.viewFullProfile')}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('incentivesTab.earned')} value={formatCurrency(summary.earned)} accent="green" />
        <Stat label={t('incentivesTab.paid')} value={formatCurrency(summary.paid)} />
        <Stat label={t('incentivesTab.outstanding')} value={formatCurrency(summary.outstanding)} accent="amber" />
        <Stat label={t('incentivesTab.title')} value={summary.incentives_count ?? 0} />
      </div>

      {timeline.length === 0 ? (
        <Empty title={t('incentivesTab.noIncentives')} body={t('incentivesTab.noIncentivesHint')} />
      ) : (
        <ol className="space-y-3">
          {timeline.map((i) => (
            <li key={i.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900">{i.title}</h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {i.incentive_type} · {i.period || t('incentivesTab.noPeriod')} · {i.payment_date ? t('incentivesTab.paidOn', { date: i.payment_date }) : t('incentivesTab.noPaymentYet')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge color={INCENTIVE_TYPE_BADGE_COLOR[i.incentive_type] || 'gray'}>{i.incentive_type}</Badge>
                  <Badge color={INCENTIVE_STATUS_BADGE_COLOR[i.status] || 'gray'}>{i.status}</Badge>
                  <span className="text-sm font-semibold text-slate-900">{formatCurrency(i.amount)}</span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Stat({ label, value, accent = 'slate' }) {
  const colors = { slate: 'text-slate-700', amber: 'text-amber-600', green: 'text-emerald-600' };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-bold ${colors[accent] || colors.slate}`}>{value}</div>
    </div>
  );
}

function Empty({ title, body }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center">
      <p className="text-sm font-medium text-slate-700">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{body}</p>
    </div>
  );
}
