import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import PageHeader from '../../../components/ui/PageHeader';
import BackButton from '../../../components/ui/BackButton';
import Badge from '../../../components/ui/Badge';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Textarea from '../../../components/ui/Textarea';
import Select from '../../../components/ui/Select';
import LoadingState from '../../../components/ui/LoadingState';
import ErrorState from '../../../components/ui/ErrorState';
import UserAvatar from '../../../components/ui/UserAvatar';
import Tooltip from '../../../components/ui/Tooltip';
import { usePageTitle } from '../../../contexts/PageTitleContext';
import incentiveService from '../../../services/incentiveService';
import { todayInput } from '../../../utils/formatters';
import SummarizeButton from '../../../components/ai/SummarizeButton';
import { getErrorMessage } from '../../../utils/apiError';
import { useToast } from '../../../components/ui/Toast';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import {
  INCENTIVE_STATUS_BADGE_COLOR,
  INCENTIVE_TYPE_BADGE_COLOR,
  GOAL_STATUS_BADGE_COLOR,
  INCENTIVE_TYPE_OPTIONS,
} from '../../../constants/crmOptions';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';

// HR may move an incentive between these on edit; Paid is owned by Mark-Paid.
const editStatusOptions = () => [
  { value: 'Pending', label: i18n.t('hrTime:status.pending') },
  { value: 'Approved', label: i18n.t('hrTime:status.approved') },
  { value: 'Rejected', label: i18n.t('hrTime:status.rejected') },
];

const INCENTIVE_STATUS_COLORS = INCENTIVE_STATUS_BADGE_COLOR;
const TYPE_COLORS = INCENTIVE_TYPE_BADGE_COLOR;
const GOAL_STATUS_COLORS = GOAL_STATUS_BADGE_COLOR;

const TABS = [
  { id: 'timeline', labelKey: 'reviews.timeline' },
  { id: 'goals', labelKey: 'incentives.goalCompletion' },
  { id: 'history', labelKey: 'incentives.earningsHistory' },
  { id: 'comments', labelKey: 'incentives.commentsNotes' },
];

function formatCurrency(value) {
  if (value == null || value === '') return '—';
  const num = Number(value);
  if (Number.isNaN(num)) return '—';
  return new Intl.NumberFormat(i18n.language || 'en-US', { style: 'currency', currency: 'USD' }).format(num);
}

export default function EmployeeIncentiveDetails() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const navigate = useNavigate();
  usePageTitle(t('incentives.employeeIncentives'));

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('timeline');

  // Per-incentive edit modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState(null);

  const openEditIncentive = (inc) => {
    setEditError(null);
    setEditTarget(inc);
    setEditForm({
      title: inc.title || '',
      incentive_type: inc.incentive_type || 'Bonus',
      amount: inc.amount ?? '',
      period: inc.period || '',
      payment_date: inc.payment_date || '',
      status: inc.status === 'Paid' ? 'Approved' : (inc.status || 'Pending'),
      notes: inc.notes || '',
    });
  };

  const saveEditIncentive = async () => {
    if (!editTarget || editSaving) return;
    setEditSaving(true);
    setEditError(null);
    try {
      const payload = {
        title: editForm.title,
        incentive_type: editForm.incentive_type,
        amount: Number(editForm.amount) || 0,
        period: editForm.period || null,
        payment_date: editForm.payment_date || null,
        status: editForm.status,
        notes: editForm.notes || null,
      };
      await incentiveService.update(editTarget.id, payload);
      setEditTarget(null);
      await fetchProfile();
    } catch (err) {
      setEditError(getErrorMessage(err, { action: 'update', entity: 'incentive' }));
    } finally {
      setEditSaving(false);
    }
  };

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await incentiveService.employeeProfile(id);
      setData(res.data || null);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'the employee incentive profile' }));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  if (loading) return <LoadingState message={t('incentives.loadingProfile')} />;
  if (error) return <ErrorState message={error} onRetry={fetchProfile} />;
  if (!data?.employee) return <ErrorState message={t('incentives.employeeNotFound')} onRetry={() => navigate('/hr/incentives')} />;

  const { employee, manager, summary, timeline = [], goals = [], comments = [], monthly_trend = [] } = data;

  return (
    <div className="flex flex-col">
      <PageHeader
        title={employee.name}
        description={[employee.designation?.name, employee.department?.name].filter(Boolean).join(' · ') || t('incentives.incentiveProfile')}
        leftActions={<BackButton onClick={() => navigate('/hr/incentives')} label={t('incentives.title')} />}
        actions={<SummarizeButton entity="employee_incentives" id={id} />}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[20rem,1fr,16rem]">
        {/* LEFT — Profile + Compensation Overview */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col items-center text-center">
              <UserAvatar user={{ name: employee.name, avatar_url: employee.profile_picture }} size={80} />
              <h3 className="mt-3 text-base font-semibold text-slate-900">{employee.name}</h3>
              {employee.designation?.name ? <p className="text-sm text-slate-500">{employee.designation.name}</p> : null}
              {employee.email ? <p className="mt-1 text-xs text-slate-400">{employee.email}</p> : null}
            </div>
            <dl className="mt-5 space-y-2 text-sm">
              <Row label={t('status.department')} value={employee.department?.name} />
              <Row label={t('status.designation')} value={employee.designation?.name} />
              <Row label={t('reviews.manager')} value={manager?.name} />
              <Row label={t('incentives.joiningDate')} value={employee.joining_date} />
              <Row label={t('incentives.employeeId')} value={employee.employee_id} />
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h4 className="mb-3 text-sm font-semibold text-slate-900">{t('incentives.compensationOverview')}</h4>
            <div className="space-y-3 text-sm">
              <SummaryRow label={t('incentives.earned')}>
                <span className="font-semibold text-emerald-600">{formatCurrency(summary?.earned)}</span>
              </SummaryRow>
              <SummaryRow label={t('incentives.paid')}>
                <span className="font-semibold text-primary-700">{formatCurrency(summary?.paid)}</span>
              </SummaryRow>
              <SummaryRow label={t('incentives.outstanding')}>
                <span className="font-semibold text-amber-600">{formatCurrency(summary?.outstanding)}</span>
              </SummaryRow>
              <SummaryRow label={t('incentives.title')}>
                <span className="text-sm text-slate-900">{summary?.incentives_count ?? 0}</span>
              </SummaryRow>
              <SummaryRow label={t('incentives.goalCompletionLabel')}>
                <GoalScoreBar score={summary?.goal_score ?? 0} />
              </SummaryRow>
            </div>
          </div>
        </aside>

        {/* CENTER — Tabs */}
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 px-3">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative -mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === tab.id ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
          <div className="p-5">
            {activeTab === 'timeline' ? <Timeline incentives={timeline} onChanged={fetchProfile} onEdit={openEditIncentive} /> : null}
            {activeTab === 'goals' ? <GoalsPanel goals={goals} /> : null}
            {activeTab === 'history' ? <EarningsTable incentives={timeline} /> : null}
            {activeTab === 'comments' ? <CommentsList comments={comments} /> : null}
          </div>
        </div>

        {/* RIGHT — KPIs + Monthly Trend */}
        <aside className="space-y-3">
          <KpiCard label={t('incentives.totalEarned')} value={formatCurrency(summary?.earned)} tone="green" />
          <KpiCard label={t('incentives.totalPaid')} value={formatCurrency(summary?.paid)} tone="navy" />
          <KpiCard label={t('incentives.outstanding')} value={formatCurrency(summary?.outstanding)} tone="amber" />
          <KpiCard label={t('incentives.incentivesCount')} value={summary?.incentives_count ?? 0} tone="navy" />
          <KpiCard label={t('incentives.goalCompletionLabel')} value={`${summary?.goal_score ?? 0}%`} tone="navy" />
          <MonthlyTrendCard trend={monthly_trend} />
        </aside>
      </div>

      {/* Per-incentive edit (HR can update any non-paid incentive, incl. auto-pay) */}
      <Modal
        isOpen={!!editTarget}
        onClose={() => (editSaving ? null : setEditTarget(null))}
        title={t('incentives.editIncentive')}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={editSaving}>Cancel</Button>
            <Button onClick={saveEditIncentive} disabled={editSaving}>{editSaving ? t('goals.saving') : tc('actions.save')}</Button>
          </>
        }
      >
        {editForm ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Input label={t('incentives.titleLabel')} value={editForm.title} onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))} />
            </div>
            <Select label={t('incentives.typeLabel')} value={editForm.incentive_type} onChange={(e) => setEditForm((f) => ({ ...f, incentive_type: e.target.value }))} options={INCENTIVE_TYPE_OPTIONS} />
            <Input label={t('incentives.amount')} type="number" min={0} step="0.01" value={editForm.amount} onChange={(e) => setEditForm((f) => ({ ...f, amount: e.target.value }))} />
            <Input label={t('incentives.period')} value={editForm.period} onChange={(e) => setEditForm((f) => ({ ...f, period: e.target.value }))} placeholder="e.g. Q3 2026" />
            <Input label={t('incentives.paymentDateLabel')} type="date" value={editForm.payment_date} onChange={(e) => setEditForm((f) => ({ ...f, payment_date: e.target.value }))} />
            <Select label={t('incentives.statusLabel')} value={editForm.status} onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))} options={editStatusOptions()} />
            <Textarea className="md:col-span-2" label={t('incentives.notes')} value={editForm.notes} onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))} rows={3} />
            {editTarget?.auto_generated ? (
              <p className="md:col-span-2 text-xs text-slate-500">{t('incentives.autoGeneratedNote')}</p>
            ) : null}
            {editError ? <p className="md:col-span-2 text-sm text-red-600">{editError}</p> : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sub-components                                                            */
/* -------------------------------------------------------------------------- */

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-end font-medium text-slate-900">{value || '—'}</dd>
    </div>
  );
}

function SummaryRow({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-slate-500">{label}</span>
      <span>{children}</span>
    </div>
  );
}

function GoalScoreBar({ score }) {
  const v = Math.max(0, Math.min(100, Number(score) || 0));
  let color = 'bg-emerald-500';
  if (v < 50) color = 'bg-red-500';
  else if (v < 80) color = 'bg-amber-500';
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${v}%` }} />
      </div>
      <span className="text-xs font-semibold text-slate-700">{v}%</span>
    </div>
  );
}

function KpiCard({ label, value, tone = 'navy' }) {
  const accents = {
    amber: 'text-amber-600',
    red: 'text-red-600',
    green: 'text-emerald-600',
    navy: 'text-primary-700',
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${accents[tone] || accents.navy}`}>{value}</div>
    </div>
  );
}

function MonthlyTrendCard({ trend }) {
  const { t } = useTranslation('hrTime');
  if (!trend || trend.length === 0) return null;
  const max = Math.max(1, ...trend.map((x) => Math.max(x.earned || 0, x.paid || 0)));
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">{t('incentives.monthlyTrend')}</div>
      <div className="flex h-20 items-end gap-1">
        {trend.map((trendItem) => (
          <div key={trendItem.month} className="flex flex-1 flex-col items-center gap-0.5" title={t('incentives.trendLabel', { month: trendItem.month, earned: trendItem.earned, paid: trendItem.paid })}>
            <div className="flex h-full w-full items-end justify-center gap-0.5">
              <div className="w-1.5 rounded-sm bg-emerald-400" style={{ height: `${((trendItem.earned || 0) / max) * 100}%`, minHeight: trendItem.earned > 0 ? '2px' : '0' }} />
              <div className="w-1.5 rounded-sm bg-primary-600" style={{ height: `${((trendItem.paid || 0) / max) * 100}%`, minHeight: trendItem.paid > 0 ? '2px' : '0' }} />
            </div>
            <span className="text-[9px] text-slate-400">{trendItem.month.slice(5)}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3 text-[10px] text-slate-500">
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-400" /> {t('incentives.earned')}</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-primary-600" /> {t('incentives.paid')}</span>
      </div>
    </div>
  );
}

function Timeline({ incentives, onChanged, onEdit }) {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [acting, setActing] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  if (incentives.length === 0) {
    return <EmptyPanel title={t('incentives.noIncentivesYet')} body={t('incentives.noIncentivesMessage')} />;
  }

  const run = async (id, fn, okMsg) => {
    setActing(id);
    try {
      await fn();
      if (okMsg) toast.success(okMsg);
      onChanged?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('incentives.actionFailed') }));
    } finally {
      setActing(null);
    }
  };

  const handleApprove = async (i) => {
    const ok = await confirm({
      title: t('incentives.approveTitle'),
      message: t('incentives.approveMessage', { name: i.title }),
      confirmLabel: t('goals.approve'),
      variant: 'info',
    });
    if (!ok) return;
    run(i.id, () => incentiveService.approve(i.id), t('incentives.approved'));
  };

  const handleMarkPaid = async (i) => {
    const ok = await confirm({
      title: t('incentives.markPaidTitle'),
      message: t('incentives.markPaidMessage', { name: i.title, amount: i.amount != null && i.amount !== '' ? ` (${formatCurrency(i.amount)})` : '' }),
      confirmLabel: t('incentives.markPaid'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    run(i.id, () => incentiveService.markPaid(i.id, todayInput()), t('incentives.markedAsPaid'));
  };

  const confirmReject = async () => {
    if (!rejectTarget || rejecting) return;
    setRejecting(true);
    try {
      await incentiveService.reject(rejectTarget.id, rejectReason.trim() || null);
      toast.success(t('incentives.rejected'));
      setRejectTarget(null);
      setRejectReason('');
      onChanged?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'incentive' }));
    } finally {
      setRejecting(false);
    }
  };

  return (
    <>
    <ol className="space-y-4">
      {incentives.map((i) => (
        <li key={i.id} className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-slate-900">{i.title}</h4>
              <p className="mt-0.5 text-xs text-slate-500">
                {i.incentive_type} · {i.period || t('incentives.noPeriod')} · {i.payment_date ? t('incentives.paidOn', { date: i.payment_date }) : i.approved_at ? t('incentives.approvedOn', { date: new Date(i.approved_at).toLocaleDateString() }) : t('incentives.noPaymentYet')}
                {i.auto_generated ? ` · ${t('incentives.autoFromGoal')}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge color={TYPE_COLORS[i.incentive_type] || 'gray'}>{i.incentive_type}</Badge>
              <Badge color={INCENTIVE_STATUS_COLORS[i.status] || 'gray'}>{i.status}</Badge>
              <span className="text-sm font-semibold text-slate-900">{formatCurrency(i.amount)}</span>
            </div>
          </div>
          {i.notes ? (
            <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{i.notes}</p>
          ) : null}
          {i.status !== 'Paid' ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Tooltip title={tc('actions.edit')} description={t('incentives.editTooltip')}>
                <button
                  type="button"
                  onClick={() => onEdit?.(i)}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {tc('actions.edit')}
                </button>
              </Tooltip>
              {i.auto_generated ? <Badge color="gray">{t('incentives.auto')}</Badge> : null}
              {i.status === 'Pending' ? (
                <>
                  <Tooltip title={t('goals.approve')} description={t('incentives.approveTooltip')}>
                    <button
                      type="button"
                      disabled={acting === i.id}
                      onClick={() => handleApprove(i)}
                      className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      {t('goals.approve')}
                    </button>
                  </Tooltip>
                  <Tooltip title={t('goals.reject')} description={t('incentives.rejectTooltip')}>
                    <button
                      type="button"
                      disabled={acting === i.id}
                      onClick={() => { setRejectTarget(i); setRejectReason(''); }}
                      className="rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      {t('goals.reject')}
                    </button>
                  </Tooltip>
                </>
              ) : null}
              {i.status === 'Approved' ? (
                <Tooltip title={t('incentives.markPaid')} description={t('incentives.markPaidTooltip')}>
                  <button
                    type="button"
                    disabled={acting === i.id}
                    onClick={() => handleMarkPaid(i)}
                    className="rounded-md border border-primary-200 bg-primary-50 px-3 py-1 text-xs font-medium text-primary-700 hover:bg-primary-100 disabled:opacity-50"
                  >
                    {t('incentives.markPaid')}
                  </button>
                </Tooltip>
              ) : null}
            </div>
          ) : (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => onEdit?.(i)}
                disabled
                title={t('incentives.paidLockedNote')}
                className="rounded-md border border-slate-100 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-300"
              >
                {tc('actions.edit')}
              </button>
            </div>
          )}
        </li>
      ))}
    </ol>

    <Modal
      isOpen={!!rejectTarget}
      onClose={() => (rejecting ? null : setRejectTarget(null))}
      title={t('incentives.rejectTitle')}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => setRejectTarget(null)} disabled={rejecting}>Cancel</Button>
          <Button variant="danger" onClick={confirmReject} disabled={rejecting}>
            {rejecting ? t('goals.rejecting') : t('goals.reject')}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600">
{t('incentives.rejectIntro', { title: rejectTarget?.title })}
      </p>
      <Textarea
        value={rejectReason}
        onChange={(e) => setRejectReason(e.target.value)}
        rows={3}
        placeholder={t('incentives.reasonOptional')}
      />
    </Modal>
    <ConfirmDialogEl />
    </>
  );
}

function GoalsPanel({ goals }) {
  const { t } = useTranslation('hrTime');
  if (goals.length === 0) {
    return <EmptyPanel title={t('incentives.noGoalsYet')} body={t('incentives.noGoalsMessage')} />;
  }
  return (
    <div className="space-y-3">
      {goals.map((g) => (
        <div key={g.id} className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-slate-900">{g.title}</h4>
              <p className="mt-0.5 text-xs text-slate-500">
                {g.type} · {g.category} · Due {g.due_date || '—'}
              </p>
            </div>
            <Badge color={GOAL_STATUS_COLORS[g.status] || 'gray'}>{g.status}</Badge>
          </div>
          <div className="mt-3">
            <GoalScoreBar score={g.progress || 0} />
          </div>
        </div>
      ))}
    </div>
  );
}

function EarningsTable({ incentives }) {
  const { t } = useTranslation('hrTime');
  if (incentives.length === 0) {
    return <EmptyPanel title={t('incentives.noEarningsYet')} body={t('incentives.noEarningsMessage')} />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('incentives.date')}</th>
            <th className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('incentives.typeLabel')}</th>
            <th className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('incentives.titleLabel')}</th>
            <th className="px-4 py-2 text-end text-xs font-semibold uppercase tracking-wider text-slate-500">{t('incentives.amount')}</th>
            <th className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('incentives.statusLabel')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {incentives.map((i) => (
            <tr key={i.id} className="text-sm text-slate-700">
              <td className="px-4 py-2">{i.payment_date || (i.created_at ? new Date(i.created_at).toLocaleDateString() : '—')}</td>
              <td className="px-4 py-2">
                <Badge color={TYPE_COLORS[i.incentive_type] || 'gray'}>{i.incentive_type}</Badge>
              </td>
              <td className="px-4 py-2 font-medium text-slate-900">{i.title}</td>
              <td className="px-4 py-2 text-end font-semibold">{formatCurrency(i.amount)}</td>
              <td className="px-4 py-2">
                <Badge color={INCENTIVE_STATUS_COLORS[i.status] || 'gray'}>{i.status}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CommentsList({ comments }) {
  const { t } = useTranslation('hrTime');
  if (comments.length === 0) {
    return <EmptyPanel title={t('incentives.noCommentsYet')} body={t('incentives.noCommentsMessage')} />;
  }
  return (
    <div className="space-y-3">
      {comments.map((c) => (
        <div key={c.incentive_id} className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-slate-900">{c.author || 'Author'}</div>
            <div className="text-xs text-slate-400">{c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}</div>
          </div>
          <div className="mt-1 text-xs text-slate-500">on {c.title}</div>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{c.body}</p>
        </div>
      ))}
    </div>
  );
}

function EmptyPanel({ title, body }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center">
      <p className="text-sm font-medium text-slate-700">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{body}</p>
    </div>
  );
}
