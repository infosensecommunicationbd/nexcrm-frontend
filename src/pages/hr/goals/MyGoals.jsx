import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RecordsView, Button, Badge, Modal, Input, LoadingState, Checkbox, Textarea, Select } from '../../../components';
import { useToast } from '../../../components/ui/Toast';
import myGoalService from '../../../services/myGoalService';
import { getErrorMessage } from '../../../utils/apiError';
import {
  GOAL_STATUS_OPTIONS,
  GOAL_STATUS_BADGE_COLOR,
  GOAL_PRIORITY_BADGE_COLOR,
  GOAL_TYPE_OPTIONS,
} from '../../../constants/crmOptions';
import { usePageTitle } from '../../../contexts/PageTitleContext';
import useAuth from '../../../hooks/useAuth';
import { ROUTES } from '../../../constants/routes';
import { ROLE_GROUPS } from '../../../config/navigation/roleGroups';
import { useTranslation } from 'react-i18next';

const METRIC_SHORT_KEYS = {
  percentage: 'goals.manualPercent',
  checklist: 'goals.checklist',
  yes_no: 'goals.yesNo',
  key_results: 'goals.keyResults',
  linked: 'goals.linkedWork',
};

const TERMINAL = new Set(['Completed', 'Not met', 'Cancelled']);

/**
 * Employee self-service goals hub. Compact navy list + detail drawer for
 * progress updates, checklist, KRs, self-assessment, and comments.
 * Org admins still use /hr/goals for full management.
 */
export default function MyGoals() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const goalStatusLabel = (v) => t(({ 'Not Started': 'status.notStarted', 'In Progress': 'status.inProgress', 'On Track': 'goals.onTrack', 'At Risk': 'goals.atRisk', 'On Hold': 'status.onHold', Completed: 'status.completed', 'Not met': 'goals.notMet', Cancelled: 'status.cancelled', Failed: 'status.failed' })[v] || v);
  usePageTitle(t('goals.myGoals'));
  const toast = useToast();
  const { user } = useAuth();
  const roleSlug = user?.role?.slug || user?.role || '';
  const isAdmin = ROLE_GROUPS.ORG_ADMIN.includes(roleSlug);

  const [searchParams, setSearchParams] = useSearchParams();
  const [goals, setGoals] = useState([]);
  const [summary, setSummary] = useState({
    total: 0, on_track: 0, at_risk: 0, completed: 0, not_met: 0, in_progress: 0, avg_progress: 0,
  });
  const [employee, setEmployee] = useState(null);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', type: '', due_window: '' });
  const [archiveState, setArchiveState] = useState('active');

  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [saving, setSaving] = useState(false);

  // Progress / not-met draft
  const [progressDraft, setProgressDraft] = useState(0);
  const [notMetOpen, setNotMetOpen] = useState(false);
  const [notMetReason, setNotMetReason] = useState('');
  const [notMetAlt, setNotMetAlt] = useState('');

  // Sub-resources
  const [keyResults, setKeyResults] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [comments, setComments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [subLoading, setSubLoading] = useState(false);
  const [selfRating, setSelfRating] = useState(0);
  const [selfComments, setSelfComments] = useState('');
  const [commentDraft, setCommentDraft] = useState('');

  const buildParams = useCallback(() => {
    const params = { archive_state: archiveState };
    if (search.trim()) params.search = search.trim();
    if (filterValues.status) params.status = filterValues.status;
    if (filterValues.type) params.type = filterValues.type;
    if (filterValues.due_window) params.due_window = filterValues.due_window;
    return params;
  }, [search, filterValues, archiveState]);

  const fetchGoals = useCallback(async (page = 1, perPage = pagination.per_page) => {
    try {
      setLoading(true);
      setError(null);
      const res = await myGoalService.list({ page, per_page: perPage, ...buildParams() });
      setGoals(res.data?.items || []);
      if (res.data?.summary) setSummary(res.data.summary);
      if (res.data?.pagination) setPagination(res.data.pagination);
      setEmployee(res.data?.employee ?? null);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'your goals' }));
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildParams]);

  useEffect(() => {
    const t = setTimeout(() => fetchGoals(1), 250);
    return () => clearTimeout(t);
  }, [fetchGoals]);

  const openDetail = useCallback(async (goal) => {
    if (!goal?.id) return;
    setSelected(goal);
    setActiveTab('overview');
    setProgressDraft(goal.progress ?? 0);
    setDetailLoading(true);
    setSubLoading(true);
    try {
      const res = await myGoalService.get(goal.id);
      const full = res.data || goal;
      setSelected(full);
      setProgressDraft(full.progress ?? 0);
      const [kr, ms, as, cm, act] = await Promise.all([
        myGoalService.keyResultsList(goal.id).catch(() => ({ data: [] })),
        myGoalService.milestonesList(goal.id).catch(() => ({ data: [] })),
        myGoalService.assessmentsList(goal.id).catch(() => ({ data: [] })),
        myGoalService.commentsList(goal.id).catch(() => ({ data: [] })),
        myGoalService.activities(goal.id).catch(() => ({ data: [] })),
      ]);
      setKeyResults(kr.data || []);
      setMilestones(ms.data || []);
      setAssessments(as.data || []);
      setComments(cm.data || []);
      setActivities(act.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: 'the goal' }));
    } finally {
      setDetailLoading(false);
      setSubLoading(false);
    }
  }, [toast]);

  // Deep link from notifications: ?goal=ID
  useEffect(() => {
    const goalId = searchParams.get('goal');
    if (!goalId) return;
    openDetail({ id: Number(goalId) || goalId });
    const next = new URLSearchParams(searchParams);
    next.delete('goal');
    setSearchParams(next, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeDetail = () => {
    setSelected(null);
    setKeyResults([]);
    setMilestones([]);
    setAssessments([]);
    setComments([]);
    setActivities([]);
    setSelfRating(0);
    setSelfComments('');
    setCommentDraft('');
  };

  const refreshSelected = async (id) => {
    try {
      const res = await myGoalService.get(id);
      setSelected(res.data);
      setProgressDraft(res.data?.progress ?? 0);
      fetchGoals(pagination.current_page);
    } catch { /* ignore */ }
  };

  const saveProgress = async () => {
    if (!selected || saving) return;
    const metric = selected.metric_type || 'percentage';
    if (!['percentage', 'yes_no'].includes(metric)) return;
    setSaving(true);
    try {
      await myGoalService.update(selected.id, { progress: Number(progressDraft) || 0 });
      toast.success(t('goals.progressSaved'));
      await refreshSelected(selected.id);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'progress' }));
    } finally {
      setSaving(false);
    }
  };

  const markComplete = async () => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      await myGoalService.update(selected.id, { status: 'Completed', progress: 100 });
      toast.success(t('goals.markedComplete'));
      await refreshSelected(selected.id);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'goal' }));
    } finally {
      setSaving(false);
    }
  };

  const submitNotMet = async () => {
    if (!selected || !notMetReason.trim() || saving) return;
    setSaving(true);
    try {
      await myGoalService.update(selected.id, {
        status: 'Not met',
        not_met_explanation: { reason: notMetReason.trim(), alternatives: notMetAlt.trim() || null },
      });
      toast.success(t('goals.markedNotMet'));
      setNotMetOpen(false);
      setNotMetReason('');
      setNotMetAlt('');
      await refreshSelected(selected.id);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'goal' }));
    } finally {
      setSaving(false);
    }
  };

  const toggleMilestone = async (m) => {
    if (!selected) return;
    try {
      await myGoalService.milestonesUpdate(selected.id, m.id, { done: !m.done });
      const res = await myGoalService.milestonesList(selected.id);
      setMilestones(res.data || []);
      await refreshSelected(selected.id);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'checklist item' }));
    }
  };

  const saveKr = async (kr) => {
    if (!selected) return;
    try {
      await myGoalService.keyResultsUpdate(selected.id, kr.id, {
        current_value: Number(kr.current_value) || 0,
        status: kr.status,
      });
      toast.success(t('goals.keyResultUpdated'));
      await refreshSelected(selected.id);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'key result' }));
    }
  };

  const submitSelfAssessment = async () => {
    if (!selected || selfRating < 1) return;
    setSaving(true);
    try {
      const res = await myGoalService.assessmentsCreate(selected.id, {
        rating: selfRating,
        comments: selfComments,
        assessment_period: new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }),
      });
      setAssessments((prev) => [res.data, ...prev]);
      setSelfRating(0);
      setSelfComments('');
      toast.success(t('goals.selfAssessmentSubmitted'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'submit', entity: 'assessment' }));
    } finally {
      setSaving(false);
    }
  };

  const postComment = async () => {
    if (!selected || !commentDraft.trim()) return;
    setSaving(true);
    try {
      const res = await myGoalService.commentsCreate(selected.id, commentDraft.trim());
      setComments((prev) => [...prev, res.data]);
      setCommentDraft('');
      toast.success(t('goals.commentPosted'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'post', entity: 'comment' }));
    } finally {
      setSaving(false);
    }
  };

  const isOverdue = (g) => {
    if (TERMINAL.has(g.status) || !g.due_date) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(g.due_date) < today;
  };

  const columns = useMemo(() => [
    {
      key: 'title',
      label: t('goals.goalLabel'),
      render: (v, g) => (
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-slate-900">{v}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
            {g.category ? <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium uppercase tracking-wide text-slate-600">{g.category}</span> : null}
            <span>{METRIC_SHORT_KEYS[g.metric_type] ? t(METRIC_SHORT_KEYS[g.metric_type]) : g.metric_type}</span>
            {g.project?.name ? <span className="truncate text-primary-600">· {g.project.name}</span> : null}
          </div>
        </div>
      ),
    },
    { key: 'type', label: t('goals.cycle'), render: (v) => <Badge color="gray">{v}</Badge> },
    {
      key: 'priority',
      label: t('goals.priority'),
      render: (v) => <Badge color={GOAL_PRIORITY_BADGE_COLOR[v] || 'gray'}>{v}</Badge>,
    },
    {
      key: 'progress',
      label: t('goals.progress'),
      render: (_, g) => <ProgressBar value={g.progress || 0} status={g.status} />,
    },
    {
      key: 'status',
      label: t('goals.statusLabel'),
      render: (v) => <Badge color={GOAL_STATUS_BADGE_COLOR[v] || 'gray'}>{goalStatusLabel(v)}</Badge>,
    },
    {
      key: 'due_date',
      label: t('goals.due'),
      render: (_, g) => (
        <span className={`text-sm ${isOverdue(g) ? 'font-semibold text-red-600' : 'text-slate-700'}`}>
          {g.due_date || '—'}
        </span>
      ),
    },
  ], [t]);

  const filters = [
    { key: 'status', label: t('goals.statusLabel'), options: [{ value: '', label: t('goals.allStatuses') }, ...GOAL_STATUS_OPTIONS] },
    { key: 'type', label: t('goals.cycle'), options: [{ value: '', label: t('goals.allCycles') }, ...GOAL_TYPE_OPTIONS] },
    {
      key: 'due_window',
      label: t('goals.due'),
      options: [
        { value: '', label: t('goals.anyDue') },
        { value: 'overdue', label: t('status.overdue') },
        { value: 'due_this_week', label: t('goals.dueThisWeekLower') },
      ],
    },
  ];

  const metrics = [
    { label: t('goals.myGoals'), value: summary.total },
    { label: t('goals.onTrack'), value: summary.on_track },
    { label: t('goals.atRisk'), value: summary.at_risk },
    { label: t('status.completed'), value: summary.completed },
    { label: t('goals.avgProgress'), value: `${summary.avg_progress}%` },
  ];

  const noProfile = !loading && !error && employee === null && goals.length === 0;

  const metric = selected?.metric_type || 'percentage';
  const manualMetric = metric === 'percentage' || metric === 'yes_no';
  const closed = selected && TERMINAL.has(selected.status);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {isAdmin && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span>{t('goals.viewingNote')}</span>
          <Link to={ROUTES.HR_GOALS} className="font-medium text-primary-600 hover:underline">{t('goals.openAdmin')}</Link>
        </div>
      )}

      {noProfile ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-600">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
            </svg>
          </div>
          <h2 className="text-base font-semibold text-slate-900">{t('goals.noProfileTitle')}</h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            {t('goals.noProfileMessage')}
          </p>
        </div>
      ) : (
        <RecordsView
          moduleLabel={t('goals.myGoals')}
          storageKey="hr-my-goals"
          columns={columns}
          data={goals}
          loading={loading}
          error={error}
          onRetry={() => fetchGoals(1)}
          emptyMessage={t('goals.noGoalsAssigned')}
          pagination={pagination}
          onPageChange={(p) => fetchGoals(p, pagination.per_page)}
          onPerPageChange={(pp) => fetchGoals(1, pp)}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={t('goals.searchYourGoals')}
          filters={filters}
          filterValues={filterValues}
          onFilterChange={setFilterValues}
          metrics={metrics}
          onRowClick={(g) => openDetail(g)}
          actions={[{ label: t('goals.open'), onClick: (g) => openDetail(g) }]}
          allowedViewTypes={['table']}
          quickFiltersTrailingContent={
            <Select
              value={archiveState}
              onChange={(e) => setArchiveState(e.target.value)}
              options={[
                { value: 'active', label: t('status.active') },
                { value: 'archived', label: t('status.archived') },
                { value: 'all', label: t('status.all') },
              ]}
              searchable={false}
              className="w-28"
            />
          }
        />
      )}

      {/* Detail drawer */}
      <Modal
        isOpen={!!selected}
        onClose={closeDetail}
        title={selected?.title || t('goals.goalLabel')}
        size="xl"
        placement="right"
        footer={
          <>
            <Button variant="secondary" onClick={closeDetail}>{tc('actions.close')}</Button>
            {selected && !closed && manualMetric && (
              <Button onClick={saveProgress} disabled={saving}>{saving ? t('goals.saving') : t('goals.saveProgress')}</Button>
            )}
          </>
        }
      >
        {detailLoading || !selected ? (
          <LoadingState message={t('goals.loadingGoal')} className="py-12" spinnerClassName="h-8 w-8" />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge color={GOAL_STATUS_BADGE_COLOR[selected.status] || 'gray'}>{goalStatusLabel(selected.status)}</Badge>
              <Badge color={GOAL_PRIORITY_BADGE_COLOR[selected.priority] || 'gray'}>{selected.priority}</Badge>
              <Badge color="gray">{selected.type}</Badge>
              <span className="text-xs text-slate-500">{METRIC_SHORT_KEYS[metric] ? t(METRIC_SHORT_KEYS[metric]) : metric}</span>
              {selected.incentive_amount > 0 && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  {t('goals.incentiveOnCompletion')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MiniStat label={t('goals.progress')} value={`${selected.progress || 0}%`} />
              <MiniStat label={t('goals.due')} value={selected.due_date || '—'} danger={isOverdue(selected)} />
              <MiniStat label={t('goals.start')} value={selected.start_date || '—'} />
              <MiniStat label={t('goals.weight')} value={selected.weight ?? 100} />
            </div>

            {selected.description ? (
              <p className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-700 whitespace-pre-wrap">
                {selected.description}
              </p>
            ) : null}

            <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-slate-200 px-1">
              {['overview', 'progress', 'assessment', 'comments', 'history'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`-mb-px border-b-2 px-3 py-2 text-xs font-medium capitalize transition-colors ${
                    activeTab === tab
                      ? 'border-primary-600 text-primary-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab === 'progress' ? (metric === 'linked' ? 'Linked work' : metric === 'checklist' ? 'Checklist' : metric === 'key_results' ? 'Key results' : 'Progress') : tab}
                </button>
              ))}
            </div>

            {activeTab === 'overview' && (
              <div className="space-y-3">
                <ProgressBar value={selected.progress || 0} status={selected.status} large />
                {selected.project && (
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{t('goals.linkedProject')}</p>
                    <a href={`/projects/${selected.project.id}`} className="text-sm font-medium text-primary-700 hover:underline">
                      {selected.project.name}
                    </a>
                    <p className="text-xs text-slate-500">{t('goals.projectProgress', { progress: selected.project.progress ?? 0, status: '' }).replace(/\s*·\s*$/, '')}</p>
                  </div>
                )}
                {selected.manager && (
                  <p className="text-xs text-slate-500">{t('goals.managerPrefix')} <span className="font-medium text-slate-700">{selected.manager.name}</span></p>
                )}
                {!closed && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {manualMetric && (
                      <Button size="sm" onClick={markComplete} disabled={saving}>{t('goals.markComplete')}</Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => { setNotMetOpen(true); setNotMetReason(''); setNotMetAlt(''); }} disabled={saving}>
                      {t('goals.markNotMet')}
                    </Button>
                  </div>
                )}
                {selected.not_met_explanation?.reason && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">{t('goals.notMetReason')}</p>
                    <p className="mt-0.5">{selected.not_met_explanation.reason}</p>
                    {selected.not_met_explanation.alternatives && (
                      <p className="mt-1 text-xs text-amber-800">{t('goals.alternativesPrefix')} {selected.not_met_explanation.alternatives}</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'progress' && (
              <div className="space-y-4">
                {manualMetric && !closed && (
                  <div>
                    {metric === 'percentage' ? (
                      <>
                        <label className="mb-1 block text-sm font-medium text-slate-900">{t('goals.progressLabel', { progress: progressDraft })}</label>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={progressDraft}
                          onChange={(e) => setProgressDraft(Number(e.target.value))}
                          className="w-full accent-primary-600"
                        />
                      </>
                    ) : (
                      <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                        <Checkbox
                          checked={Number(progressDraft) >= 100}
                          onChange={(e) => setProgressDraft(e.target.checked ? 100 : 0)}
                        />
                        Mark this goal as done
                      </label>
                    )}
                    <div className="mt-3">
                      <Button size="sm" onClick={saveProgress} disabled={saving}>{saving ? t('goals.saving') : t('goals.saveProgress')}</Button>
                    </div>
                  </div>
                )}

                {metric === 'checklist' && (
                  <div>
                    <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('goals.checklist')}</h4>
                    {subLoading ? <LoadingState className="py-6" spinnerClassName="h-6 w-6" /> : milestones.length === 0 ? (
                      <p className="text-sm text-slate-500">{t('goals.noChecklistItems')}</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {milestones.map((m) => (
                          <li key={m.id}>
                            <label className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${m.done ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-700'}`}>
                              <Checkbox
                                checked={!!m.done}
                                disabled={closed}
                                onChange={() => toggleMilestone(m)}
                              />
                              <span className={m.done ? 'line-through opacity-80' : ''}>{m.label}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {metric === 'key_results' && (
                  <div>
                    <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('goals.keyResults')}</h4>
                    <p className="mb-3 text-xs text-slate-500">{t('goals.updateCurrentNote')}</p>
                    {subLoading ? <LoadingState className="py-6" spinnerClassName="h-6 w-6" /> : keyResults.length === 0 ? (
                      <p className="text-sm text-slate-500">{t('goals.noKeyResultsShort')}</p>
                    ) : (
                      <div className="space-y-2">
                        {keyResults.map((kr) => (
                          <div key={kr.id} className="rounded-lg border border-slate-200 bg-white p-3">
                            <p className="text-sm font-medium text-slate-900">{kr.title}</p>
                            <div className="mt-2 flex flex-wrap items-end gap-2">
                              <div className="w-28">
                                <Input
                                  label={t('goals.current')}
                                  type="number"
                                  value={kr.current_value}
                                  disabled={closed}
                                  onChange={(e) => setKeyResults((prev) => prev.map((x) => (x.id === kr.id ? { ...x, current_value: e.target.value } : x)))}
                                />
                              </div>
                              <div className="pb-2 text-xs text-slate-500">/ {kr.target_value}{kr.unit ? ` ${kr.unit}` : ''}</div>
                              {!closed && (
                                <Button size="sm" variant="secondary" onClick={() => saveKr(kr)}>{tc('actions.update')}</Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {metric === 'linked' && (
                  <div className="space-y-3">
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                      Progress auto-syncs from project work. Complete tasks in the linked project to move this goal forward.
                    </p>
                    {selected.project ? (
                      <a
                        href={`/projects/${selected.project.id}`}
                        className="block rounded-lg border border-slate-200 p-3 hover:border-primary-200 hover:bg-primary-50/40"
                      >
                        <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{t('goals.project')}</p>
                        <p className="text-sm font-medium text-primary-700">{selected.project.name}</p>
                        <p className="text-xs text-slate-500">{selected.project.progress ?? 0}% complete</p>
                      </a>
                    ) : (
                      <p className="text-sm text-slate-500">{t('goals.noProjectLinked')}</p>
                    )}
                    {selected.linked_tasks?.length > 0 && (
                      <ul className="space-y-1">
                        {selected.linked_tasks.map((t) => (
                          <li key={t.id} className="flex items-center gap-2 text-sm text-slate-700">
                            <Badge color={t.completed ? 'green' : 'gray'}>{t.completed ? 'Done' : t.status}</Badge>
                            <span className="truncate">{t.title}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {closed && manualMetric && (
                  <p className="text-xs text-slate-500">{t('goals.goalClosedNote')}</p>
                )}
              </div>
            )}

            {activeTab === 'assessment' && (
              <div className="space-y-4">
                {!closed && (
                  <div className="rounded-lg border border-slate-200 p-4">
                    <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('goals.selfAssessment')}</h4>
                    <StarPicker value={selfRating} onChange={setSelfRating} />
                    <Textarea
                      value={selfComments}
                      onChange={(e) => setSelfComments(e.target.value)}
                      rows={3}
                      placeholder={t('goals.selfAssessmentPlaceholder')}
                      className="mt-3"
                    />
                    <div className="mt-3 flex justify-end">
                      <Button size="sm" onClick={submitSelfAssessment} disabled={saving || selfRating < 1}>
                        {saving ? 'Submitting…' : 'Submit'}
                      </Button>
                    </div>
                  </div>
                )}
                <div>
                  <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('goals.history')}</h4>
                  {assessments.length === 0 ? (
                    <p className="text-sm text-slate-500">{t('goals.noAssessmentsYet')}</p>
                  ) : (
                    <ul className="space-y-2">
                      {assessments.map((a) => (
                        <li key={a.id} className="rounded-lg border border-slate-200 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <Badge color={a.assessment_type === 'Self Assessment' ? 'blue' : 'green'}>{a.assessment_type}</Badge>
                            <StarPicker value={a.rating} readonly />
                          </div>
                          {a.comments ? <p className="mt-2 text-sm text-slate-700">{a.comments}</p> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'comments' && (
              <div className="space-y-3">
                <div className="space-y-2">
                  {comments.length === 0 ? (
                    <p className="text-sm text-slate-500">{t('goals.noComments')}</p>
                  ) : comments.map((c) => (
                    <div key={c.id} className="rounded-lg border border-slate-200 px-3 py-2">
                      <p className="text-[11px] font-medium text-slate-500">{c.author?.name || 'Someone'} · {c.created_at ? new Date(c.created_at).toLocaleString() : ''}</p>
                      <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-800">{c.comment}</p>
                    </div>
                  ))}
                </div>
                <div>
                  <Textarea
                    value={commentDraft}
                    onChange={(e) => setCommentDraft(e.target.value)}
                    rows={2}
                    placeholder={t('goals.commentPlaceholder')}
                  />
                  <div className="mt-2 flex justify-end">
                    <Button size="sm" onClick={postComment} disabled={saving || !commentDraft.trim()}>
                      Post comment
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'history' && (
              <div className="space-y-1.5">
                {activities.length === 0 ? (
                  <p className="text-sm text-slate-500">{t('goals.noActivity')}</p>
                ) : activities.map((a) => (
                  <div key={a.id} className="flex gap-2 border-b border-slate-100 py-2 text-xs last:border-0">
                    <span className="shrink-0 font-medium text-slate-700">{a.action}</span>
                    <span className="min-w-0 flex-1 text-slate-500">{a.change}</span>
                    <span className="shrink-0 text-slate-400">{a.created_at ? new Date(a.created_at).toLocaleDateString() : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={notMetOpen}
        onClose={() => (saving ? null : setNotMetOpen(false))}
        title={t('goals.markGoalNotMet')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNotMetOpen(false)} disabled={saving}>{tc('actions.cancel')}</Button>
            <Button variant="danger" onClick={submitNotMet} disabled={saving || !notMetReason.trim()}>
              {saving ? t('goals.saving') : tc('actions.confirm')}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">{t('goals.notMetExplain')}</p>
        <Textarea
          label={t('goals.reason')}
          required
          value={notMetReason}
          onChange={(e) => setNotMetReason(e.target.value)}
          rows={3}
          className="mb-3"
          placeholder={t('goals.whyNotMet')}
        />
        <Textarea
          label={t('goals.alternatives')}
          value={notMetAlt}
          onChange={(e) => setNotMetAlt(e.target.value)}
          rows={2}
          placeholder={t('goals.optional')}
        />
      </Modal>
    </div>
  );
}

function ProgressBar({ value, status, large }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  let color = 'bg-primary-500';
  if (status === 'On Track') color = 'bg-emerald-500';
  else if (status === 'At Risk') color = 'bg-amber-500';
  else if (status === 'Completed') color = 'bg-primary-600';
  else if (status === 'On Hold') color = 'bg-amber-400';
  else if (status === 'Failed') color = 'bg-red-400';
  else if (status === 'Not Started' || status === 'Cancelled') color = 'bg-slate-300';
  return (
    <div className={`flex items-center gap-2 ${large ? '' : ''}`}>
      <div className={`overflow-hidden rounded-full bg-slate-100 ${large ? 'h-2.5 flex-1' : 'h-2 w-28'}`}>
        <div className={`h-full rounded-full ${color}`} style={{ width: `${v}%` }} />
      </div>
      <span className={`font-medium text-slate-700 ${large ? 'text-sm' : 'text-xs'}`}>{v}%</span>
    </div>
  );
}

function MiniStat({ label, value, danger }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-0.5 text-sm font-semibold ${danger ? 'text-red-600' : 'text-slate-900'}`}>{value}</p>
    </div>
  );
}

function StarPicker({ value, onChange, readonly = false }) {
  const { t } = useTranslation('hrTime');
  return (
    <div className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={readonly}
          onClick={() => !readonly && onChange?.(n)}
          className={`text-xl ${readonly ? 'cursor-default' : 'cursor-pointer'} ${n <= value ? 'text-amber-400' : 'text-slate-300'}`}
          aria-label={t('goals.stars', { count: n })}
        >
          ★
        </button>
      ))}
    </div>
  );
}
