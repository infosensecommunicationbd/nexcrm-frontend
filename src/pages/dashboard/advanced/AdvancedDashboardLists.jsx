import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatDateIntl as formatDate } from '../dashboardFormat';
import { ROUTES } from '../../../constants/routes';
import useAuth from '../../../hooks/useAuth';
import hrService from '../../../services/hrService';
import UserAvatar from '../../../components/ui/UserAvatar';
import Tooltip from '../../../components/ui/Tooltip';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import FollowUpDetailModal from '../../../components/follow-ups/FollowUpDetailModal';
import { getErrorMessage } from '../../../utils/apiError';
import { formatLeaveSpan } from '../../../utils/leaveDates';
import { runWithLeaveForce } from '../../../utils/leaveForce';

function ViewLink({ to }) {
  const navigate = useNavigate();
  const { t: tc } = useTranslation('common');
  return (
    <button
      type="button"
      onClick={() => navigate(to)}
      className="text-xs font-medium text-primary-600 hover:text-primary-700"
    >
      {tc('actions.view')}
    </button>
  );
}

function EmptyHint({ message }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
      <svg className="mb-2 h-6 w-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
      <p className="text-xs text-slate-400">{message}</p>
    </div>
  );
}

function Panel({ title, subtitle, headerRight, children, titleClass = 'text-slate-900' }) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h3 className={`text-sm font-semibold ${titleClass}`}>{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {headerRight}
      </div>
      <div className="flex-1 p-4">{children}</div>
    </div>
  );
}

export function PendingLeavesPanel({ items = [], onChanged }) {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  const { can } = useAuth();
  // Approve/reject needs edit or create on HR → Leaves (same as the Leaves page).
  const canApprove = can('hr-leaves', 'edit') || can('hr-leaves', 'create');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [hidden, setHidden] = useState(() => new Set());
  const [busyId, setBusyId] = useState(null);

  const describe = (leave) => {
    const type = leave.leave_type_name || leave.leave_type || t('pendingLeaves.leaveTypeFallback');
    const span = formatLeaveSpan(leave);
    return leave.employee
      ? t('pendingLeaves.describeWithEmployee', { employee: leave.employee, type, span })
      : t('pendingLeaves.describeGeneric', { type, span });
  };

  const approve = async (leave) => {
    const ok = await confirm({
      title: t('pendingLeaves.approveConfirmTitle'),
      message: t('pendingLeaves.approveConfirmMessage', { description: describe(leave) }),
      confirmLabel: t('pendingLeaves.approve'),
      variant: 'info',
    });
    if (!ok) return;
    setBusyId(leave.id);
    try {
      // A balance/overlap refusal can be overridden ("Approve Anyway").
      const res = await runWithLeaveForce(
        (force) => hrService.approveLeaveRequest(leave.id, force ? { force: true } : undefined),
        { confirm, title: t('pendingLeaves.approveAnywayTitle'), confirmLabel: t('pendingLeaves.approveAnyway') },
      );
      if (!res) return; // declined the override
      setHidden((s) => { const n = new Set(s); n.add(leave.id); return n; });
      toast.success(t('pendingLeaves.approvedToast'));
      onChanged?.();
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'update', entity: 'leave request', fallback: t('pendingLeaves.approveFailed') }));
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (leave) => {
    const ok = await confirm({
      title: t('pendingLeaves.rejectConfirmTitle'),
      message: t('pendingLeaves.rejectConfirmMessage', { description: describe(leave) }),
      confirmLabel: t('pendingLeaves.reject'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setBusyId(leave.id);
    try {
      await hrService.rejectLeaveRequest(leave.id);
      setHidden((s) => { const n = new Set(s); n.add(leave.id); return n; });
      toast.success(t('pendingLeaves.rejectedToast'));
      onChanged?.();
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'update', entity: 'leave request', fallback: t('pendingLeaves.rejectFailed') }));
    } finally {
      setBusyId(null);
    }
  };

  const visible = items.filter((l) => !hidden.has(l.id));

  return (
    <Panel
      title={t('pendingLeaves.title')}
      subtitle={t('pendingLeaves.subtitle')}
      headerRight={<ViewLink to={ROUTES.HR_LEAVES} />}
    >
      {visible.length === 0 ? (
        <EmptyHint message={t('pendingLeaves.empty')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {visible.map((leave) => (
            <li key={leave.id} className="flex items-center gap-3 py-3">
              <button
                type="button"
                onClick={() => leave.employee_id && navigate(`${ROUTES.HR_EMPLOYEES}/${leave.employee_id}`)}
                className="-mx-1 flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-1 text-left transition-colors hover:bg-slate-50"
              >
                <UserAvatar user={{ name: leave.employee, avatar_url: leave.photo }} size={32} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{leave.employee || t('fallbacks.unknown')}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {leave.leave_type_name || leave.leave_type} · {formatLeaveSpan(leave)}
                  </p>
                </div>
              </button>
              {canApprove ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Tooltip title={t('pendingLeaves.approveTooltipTitle')} description={t('pendingLeaves.approveTooltipDescription')}>
                  <button
                    type="button"
                    disabled={busyId === leave.id}
                    onClick={() => approve(leave)}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                    {t('pendingLeaves.approve')}
                  </button>
                  </Tooltip>
                  <Tooltip title={t('pendingLeaves.rejectTooltipTitle')} description={t('pendingLeaves.rejectTooltipDescription')}>
                  <button
                    type="button"
                    disabled={busyId === leave.id}
                    onClick={() => reject(leave)}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    {t('pendingLeaves.reject')}
                  </button>
                  </Tooltip>
                </div>
              ) : (
                <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-amber-700">
                  {t('pendingLeaves.pending')}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialogEl />
    </Panel>
  );
}

export function PendingTasksPanel({ items = [] }) {
  const { t } = useTranslation('dashboard');
  return (
    <Panel title={t('kpis.pendingTasks')} subtitle={t('pendingTasks.subtitle')}>
      {items.length === 0 ? (
        <EmptyHint message={t('pendingTasks.empty')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((task) => {
            const overdue = task.due_date && new Date(task.due_date) < new Date();
            return (
              <li key={task.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{task.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {task.project ? `${task.project} · ` : ''}
                    {task.assignee || t('fallbacks.unassigned')}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                    overdue ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {task.due_date ? formatDate(task.due_date) : t('pendingTasks.noDueDate')}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function GoalsPanel({ items = [] }) {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  return (
    <Panel title={t('goals.title')} subtitle={t('goals.subtitle')} titleClass="text-emerald-700" headerRight={<ViewLink to={ROUTES.HR_GOALS} />}>
      {items.length === 0 ? (
        <EmptyHint message={t('goals.empty')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                onClick={() => navigate(ROUTES.HR_GOALS)}
                className="-mx-1 flex w-full items-start justify-between gap-3 rounded-lg px-1 py-3 text-left transition-colors hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{g.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {g.employee ? `${g.employee} · ` : ''}
                    {g.status || '—'}
                    {g.due_date ? ` · ${formatDate(g.due_date)}` : ''}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-primary-700">
                  {g.progress ?? 0}%
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function ReviewsPanel({ items = [] }) {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  return (
    <Panel title={t('reviews.title')} subtitle={t('reviews.subtitle')} titleClass="text-rose-700" headerRight={<ViewLink to={ROUTES.HR_REVIEWS} />}>
      {items.length === 0 ? (
        <EmptyHint message={t('reviews.empty')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((r) => {
            const overdue = r.due_date && new Date(r.due_date) < new Date();
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => navigate(r.employee_id ? `${ROUTES.HR_REVIEWS}/employee/${r.employee_id}` : ROUTES.HR_REVIEWS)}
                  className="-mx-1 flex w-full items-start justify-between gap-3 rounded-lg px-1 py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{r.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {r.employee ? `${r.employee} · ` : ''}
                      {r.status || '—'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      overdue ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {r.due_date ? formatDate(r.due_date) : '—'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function PendingFollowUpsPanel({ items = [], onChanged }) {
  const { t } = useTranslation('dashboard');
  const [selected, setSelected] = useState(null);
  return (
    <Panel title={t('followUps.title')} subtitle={t('followUps.subtitle')}>
      {items.length === 0 ? (
        <EmptyHint message={t('followUps.empty')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((fu) => {
            const overdue = fu.due_date && new Date(fu.due_date) < new Date();
            return (
              <li key={fu.id}>
                <button
                  type="button"
                  onClick={() => setSelected(fu)}
                  className="-mx-1 flex w-full items-start justify-between gap-3 rounded-lg px-1 py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{fu.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {fu.subject_type ? `${fu.subject_type}${fu.subject_label ? `: ${fu.subject_label}` : ''} · ` : ''}
                      {fu.assignee || t('fallbacks.unassigned')}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      overdue ? 'bg-rose-50 text-rose-700' : 'bg-primary-50 text-primary-700'
                    }`}
                  >
                    {fu.due_date ? formatDate(fu.due_date) : '—'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <FollowUpDetailModal
        open={!!selected}
        followUp={selected}
        onClose={() => setSelected(null)}
        onChanged={onChanged}
      />
    </Panel>
  );
}
