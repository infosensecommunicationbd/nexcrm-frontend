import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Badge from '../../../../components/ui/Badge';
import StarRating from '../../../../components/ui/StarRating';
import LoadingState from '../../../../components/ui/LoadingState';
import reviewService from '../../../../services/reviewService';
import { REVIEW_STATUS_BADGE_COLOR } from '../../../../constants/crmOptions';
import { useTranslation } from 'react-i18next';

// Read-first view of the employee's performance reviews (real data from the
// same endpoint as the standalone profile). Full lifecycle lives on /hr/reviews.
export default function ReviewsTab({ employee }) {
  const { t } = useTranslation('hr');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    reviewService.employeeProfile(employee.id)
      .then((res) => { if (active) setData(res.data || null); })
      .catch((e) => { console.error('Failed to load employee reviews', e); if (active) setData(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [employee.id]);

  if (loading) return <LoadingState message={t('reviewsTab.loading')} className="py-12" spinnerClassName="h-8 w-8" />;

  const summary = data?.summary || {};
  const timeline = data?.timeline || [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900">{t('reviewsTab.title')}</h3>
        <Link to={`/hr/reviews/employee/${employee.id}`} className="text-sm font-medium text-primary-600 hover:underline">
          {t('reviewsTab.viewFullProfile')}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('status.pending')} value={summary.pending_reviews ?? 0} accent="amber" />
        <Stat label={t('status.overdue')} value={summary.overdue_reviews ?? 0} accent="red" />
        <Stat label={t('status.completed')} value={summary.completed_reviews ?? 0} accent="green" />
        <Stat label={t('goalsTab.avgRating')} value={summary.avg_rating != null ? `${summary.avg_rating}/5` : '—'} />
      </div>

      {timeline.length === 0 ? (
        <Empty title={t('reviewsTab.noReviews')} body={t('reviewsTab.noReviewsHint')} />
      ) : (
        <ol className="space-y-3">
          {timeline.map((r) => (
            <li key={r.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900">{r.title}</h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {r.review_type} · {t('reviewsTab.reviewerLine', { name: r.reviewer?.name || '—' })} · {t('goalsTab.dueLabel', { date: r.due_date || '—' })}
                  </p>
                </div>
                <Badge color={REVIEW_STATUS_BADGE_COLOR[r.status] || 'gray'}>{r.status}</Badge>
              </div>
              {r.overall_score != null ? (
                <div className="mt-3"><StarRating value={r.overall_score} readOnly showValue size={14} /></div>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Stat({ label, value, accent = 'slate' }) {
  const colors = { slate: 'text-slate-700', amber: 'text-amber-600', red: 'text-red-600', green: 'text-emerald-600' };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${colors[accent] || colors.slate}`}>{value}</div>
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
