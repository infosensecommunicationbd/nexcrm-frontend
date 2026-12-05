import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import PageHeader from '../../../components/ui/PageHeader';
import BackButton from '../../../components/ui/BackButton';
import Badge from '../../../components/ui/Badge';
import LoadingState from '../../../components/ui/LoadingState';
import ErrorState from '../../../components/ui/ErrorState';
import UserAvatar from '../../../components/ui/UserAvatar';
import StarRating from '../../../components/ui/StarRating';
import { usePageTitle } from '../../../contexts/PageTitleContext';
import reviewService from '../../../services/reviewService';
import SummarizeButton from '../../../components/ai/SummarizeButton';
import { getErrorMessage } from '../../../utils/apiError';
import {
  REVIEW_STATUS_BADGE_COLOR,
  GOAL_STATUS_BADGE_COLOR,
} from '../../../constants/crmOptions';
import { useTranslation } from 'react-i18next';

const REVIEW_STATUS_COLORS = REVIEW_STATUS_BADGE_COLOR;
const GOAL_STATUS_COLORS = GOAL_STATUS_BADGE_COLOR;

const TABS = [
  { id: 'timeline', labelKey: 'reviews.timeline' },
  { id: 'goals', labelKey: 'reviews.goalProgress' },
  { id: 'ratings', labelKey: 'reviews.ratingsHistory' },
  { id: 'comments', labelKey: 'reviews.managerComments' },
  { id: 'self', labelKey: 'reviews.selfAssessments' },
];

function ratingTier(rating) {
  if (rating == null) return null;
  if (rating >= 4.5) return { labelKey: 'reviews.tierOutstanding', color: 'green' };
  if (rating >= 3.5) return { labelKey: 'reviews.tierExceeds', color: 'blue' };
  if (rating >= 2.5) return { labelKey: 'reviews.tierMeets', color: 'yellow' };
  return { labelKey: 'reviews.needsImprovement', color: 'red' };
}

export default function EmployeeReviewDetails() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const navigate = useNavigate();
  usePageTitle(t('reviews.employeeReviews'));

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('timeline');

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await reviewService.employeeProfile(id);
      setData(res.data || null);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'the employee review profile' }));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  if (loading) return <LoadingState message={t('reviews.loadingProfile')} />;
  if (error) return <ErrorState message={error} onRetry={fetchProfile} />;
  if (!data?.employee) return <ErrorState message={t('reviews.employeeNotFound')} onRetry={() => navigate('/hr/reviews')} />;

  const { employee, manager, summary, timeline = [], goals = [], comments = [] } = data;

  return (
    <div className="flex flex-col">
      <PageHeader
        title={employee.name}
        description={[employee.designation?.name, employee.department?.name].filter(Boolean).join(' · ') || t('reviews.reviewProfile')}
        leftActions={<BackButton onClick={() => navigate('/hr/reviews')} label={t('reviews.title')} />}
        actions={<SummarizeButton entity="employee_reviews" id={id} />}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[20rem,1fr,16rem]">
        {/* LEFT — Profile */}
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
              <Row label={t('reviews.joiningDate')} value={employee.joining_date} />
              <Row label={t('reviews.employeeId')} value={employee.employee_id} />
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h4 className="mb-3 text-sm font-semibold text-slate-900">{t('reviews.performanceSummary')}</h4>
            <div className="space-y-3">
              <SummaryRow label={t('reviews.goalCompletion')}>
                <GoalScoreBar score={summary?.goal_score ?? 0} />
              </SummaryRow>
              <SummaryRow label={t('reviews.averageRating')}>
                {summary?.avg_rating != null ? (
                  <StarRating value={summary.avg_rating} readOnly showValue size={14} />
                ) : (
                  <span className="text-sm text-slate-400">{t('reviews.noReviewsYet')}</span>
                )}
              </SummaryRow>
              <SummaryRow label={t('reviews.goalsCompleted')}>
                <span className="text-sm font-medium text-slate-900">
                  {summary?.goals_completed ?? 0}<span className="text-slate-400">/{summary?.goals_total ?? 0}</span>
                </span>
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
            {activeTab === 'timeline' ? <Timeline reviews={timeline} /> : null}
            {activeTab === 'goals' ? <GoalsPanel goals={goals} /> : null}
            {activeTab === 'ratings' ? <RatingsHistory reviews={timeline} /> : null}
            {activeTab === 'comments' ? <CommentsList comments={comments} /> : null}
            {activeTab === 'self' ? <SelfAssessmentPlaceholder /> : null}
          </div>
        </div>

        {/* RIGHT — KPIs */}
        <aside className="space-y-3">
          <KpiCard label={t('reviews.pendingReviews')} value={summary?.pending_reviews ?? 0} tone="amber" />
          <KpiCard label={t('reviews.overdueReviews')} value={summary?.overdue_reviews ?? 0} tone="red" />
          <KpiCard label={t('reviews.completedReviews')} value={summary?.completed_reviews ?? 0} tone="green" />
          <KpiCard label={t('reviews.averageRatingTitle')} value={summary?.avg_rating != null ? `${summary.avg_rating}/5` : '—'} tone="navy" />
          <KpiCard label={t('reviews.goalCompletionTitle')} value={`${summary?.goal_score ?? 0}%`} tone="navy" />
        </aside>
      </div>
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

function Timeline({ reviews }) {
  const { t } = useTranslation('hrTime');
  if (reviews.length === 0) {
    return <EmptyPanel title={t('reviews.noReviewsYet')} body={t('reviews.noReviewsMessage')} />;
  }
  return (
    <ol className="space-y-4">
      {reviews.map((r) => {
        const tier = ratingTier(r.overall_score);
        return (
          <li key={r.id} className="relative rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-slate-900">{r.title}</h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  {r.review_type} · {t('reviews.reviewerPrefix')} {r.reviewer?.name || '—'} · {t('reviews.duePrefix')} {r.due_date || '—'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge color={REVIEW_STATUS_COLORS[r.status] || 'gray'}>{r.status}</Badge>
                {tier ? <Badge color={tier.color}>{t(tier.labelKey)}</Badge> : null}
              </div>
            </div>
            {r.overall_score != null ? (
              <div className="mt-3">
                <StarRating value={r.overall_score} readOnly showValue size={14} />
              </div>
            ) : null}
            {r.description ? (
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{r.description}</p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function GoalsPanel({ goals }) {
  const { t } = useTranslation('hrTime');
  if (goals.length === 0) {
    return <EmptyPanel title={t('reviews.noGoalsYet')} body={t('reviews.noGoalsMessage')} />;
  }
  return (
    <div className="space-y-3">
      {goals.map((g) => (
        <div key={g.id} className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-slate-900">{g.title}</h4>
              <p className="mt-0.5 text-xs text-slate-500">
                {g.type} · {g.category} · {t('reviews.duePrefix')} {g.due_date || '—'}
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

function RatingsHistory({ reviews }) {
  const { t } = useTranslation('hrTime');
  const rated = reviews.filter((r) => r.overall_score != null);
  if (rated.length === 0) {
    return <EmptyPanel title={t('reviews.noRatingsYet')} body={t('reviews.noRatingsMessage')} />;
  }
  return (
    <div className="space-y-2">
      {rated.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-slate-900">{r.title}</div>
            <div className="text-xs text-slate-500">{r.review_type} · {r.due_date || ''}</div>
          </div>
          <StarRating value={r.overall_score} readOnly showValue size={14} />
        </div>
      ))}
    </div>
  );
}

function CommentsList({ comments }) {
  const { t } = useTranslation('hrTime');
  if (comments.length === 0) {
    return <EmptyPanel title={t('reviews.noCommentsYet')} body={t('reviews.noCommentsMessage')} />;
  }
  return (
    <div className="space-y-3">
      {comments.map((c) => (
        <div key={c.review_id} className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-slate-900">{c.author || t('reviews.reviewerFallback')}</div>
            <div className="text-xs text-slate-400">{c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}</div>
          </div>
          <div className="mt-1 text-xs text-slate-500">{t('reviews.onPrefix')} {c.review_title}</div>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{c.body}</p>
        </div>
      ))}
    </div>
  );
}

function SelfAssessmentPlaceholder() {
  const { t } = useTranslation('hrTime');
  return (
    <EmptyPanel
      title={t('reviews.selfAssessmentsComingSoon')}
      body={t('reviews.selfAssessmentsBody')}
    />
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
