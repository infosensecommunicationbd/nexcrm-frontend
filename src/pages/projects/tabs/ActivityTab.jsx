import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LABELS } from '../../../constants/labels';
import { PROJECT_STATUS_BADGE_COLOR, PROJECT_STATUS_LABELS } from '../../../constants/crmOptions';
import projectService from '../../../services/projectService';
import UserAvatar from '../../../components/ui/UserAvatar';
import { Spinner } from '../../../components/ui/LoadingState';
import { Badge, Button, EmptyState, ErrorState, Select, TaskStatusBadge } from '../../../components';
import { formatDistanceToNow, humanize } from '../../../utils/formatters';
import { getErrorMessage } from '../../../utils/apiError';

// Timeline dot colour per activity type (the category filter is server-side).
const TYPE_DOT = {
  task_created:           'bg-primary-500',
  task_updated:           'bg-primary-500',
  task_completed:         'bg-green-500',
  task_assigned:          'bg-primary-500',
  task_status_changed:    'bg-orange-500',
  task_due_changed:       'bg-primary-500',
  task_deleted:           'bg-slate-400',
  comment_added:          'bg-orange-500',
  file_uploaded:          'bg-purple-500',
  file_deleted:           'bg-slate-400',
  member_added:           'bg-teal-500',
  member_removed:         'bg-slate-400',
  role_changed:           'bg-teal-500',
  project_created:        'bg-primary-700',
  project_updated:        'bg-slate-500',
  project_status_changed: 'bg-orange-500',
  project_deleted:        'bg-slate-400',
  milestone_added:        'bg-primary-700',
  milestone_updated:      'bg-primary-700',
  milestone_completed:    'bg-green-500',
  milestone_deleted:      'bg-slate-400',
  note_added:             'bg-amber-500',
  note_updated:           'bg-amber-500',
  note_deleted:           'bg-slate-400',
  time_logged:            'bg-emerald-500',
  update_posted:          'bg-emerald-500',
  update_deleted:         'bg-slate-400',
  message_sent:           'bg-teal-500',
  message_deleted:        'bg-slate-400',
  default:                'bg-slate-400',
};

const ACTIVITY_ICON = 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z';

const CATEGORY_LABELS = [
  { key: '',               label: i18n.t('projects:activity.allActivity') },
  { key: 'tasks',          label: i18n.t('projects:tabs.tasks') },
  { key: 'comments',       label: i18n.t('projects:tasks.comments') },
  { key: 'files',          label: 'Files' },
  { key: 'members',        label: i18n.t('projects:tabs.members') },
  { key: 'status_changes', label: 'Status Changes' },
  { key: 'milestones',     label: i18n.t('projects:milestones.title') },
  { key: 'notes',          label: i18n.t('projects:fields.notes') },
  { key: 'time_logs',      label: i18n.t('projects:tabs.timeLogs') },
];

const isSameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function dateBucket(dateStr) {
  if (!dateStr) return 'Unknown';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, now)) return 'Today';
  if (isSameDay(d, yesterday)) return 'Yesterday';
  const diffDays = Math.floor((now - d) / 86400000);
  if (diffDays < 7 && d <= now) return 'This Week';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Old → new value pill: task statuses render through the shared TaskStatusBadge,
// project statuses through the project colour map, anything else as a gray pill.
function ChangeBadge({ type, value }) {
  const { t } = useTranslation('projects');
  if (value == null || value === '') return <span className="text-xs text-slate-400 italic">{t('projects:activity.none')}</span>;
  if (type === 'task_status_changed') return <TaskStatusBadge status={value} />;
  if (type === 'project_status_changed') {
    return <Badge color={PROJECT_STATUS_BADGE_COLOR[value] || 'gray'}>{PROJECT_STATUS_LABELS[value] || humanize(value)}</Badge>;
  }
  return <Badge color="gray">{humanize(value)}</Badge>;
}

function ActivityRow({ activity, isNew }) {
  const { t } = useTranslation('projects');
  const dot = TYPE_DOT[activity.type] || TYPE_DOT.default;
  const causer = activity.causer;
  const meta = activity.metadata || {};
  const entityName = meta.entity_name;
  const fullTime = activity.created_at ? new Date(activity.created_at).toLocaleString() : '';

  return (
    <div
      className={`relative flex items-start gap-3 px-3 py-3 rounded-md hover:bg-slate-50 transition-colors ${isNew ? 'animate-fade-slide-in' : ''}`}
    >
      <span className={`mt-3 h-2 w-2 rounded-full flex-shrink-0 ${dot}`} aria-hidden="true" />
      <UserAvatar user={causer} size={32} className="mt-0.5" />
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm text-slate-700 break-words">
            {/* Plain text: causer.id is a users.id, not an HR employee id, so it must not link anywhere. */}
            <span className="font-semibold text-slate-800">{causer ? causer.name : 'System'}</span>
            <span className="text-slate-600"> {activity.description}</span>
            {entityName && !activity.description?.includes(`"${entityName}"`) ? (
              <span className="font-medium text-primary-600"> {entityName}</span>
            ) : null}
          </p>
          <span
            className="text-xs text-slate-400 flex-shrink-0 whitespace-nowrap pt-0.5"
            title={fullTime}
          >
            {formatDistanceToNow(activity.created_at)}
          </span>
        </div>

        {activity.type === 'comment_added' && meta.preview ? (
          <div className="mt-2 px-3 py-2 rounded bg-slate-50 text-xs text-slate-600 border border-slate-100 line-clamp-2">
            {meta.preview}
          </div>
        ) : null}

        {(activity.type === 'file_uploaded' || activity.type === 'file_deleted') && entityName ? (
          <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-1 rounded bg-slate-50 border border-slate-100 text-xs text-slate-600">
            <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span className="font-medium">{entityName}</span>
            {meta.size ? <span className="text-slate-400">· {formatBytes(meta.size)}</span> : null}
          </div>
        ) : null}

        {(activity.type === 'task_status_changed' || activity.type === 'project_status_changed' || activity.type === 'milestone_updated') && meta.old_value !== undefined && meta.new_value !== undefined ? (
          <div className="mt-2 flex items-center gap-2 text-xs">
            <ChangeBadge type={activity.type} value={meta.old_value} />
            <svg className="h-3 w-3 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
            <ChangeBadge type={activity.type} value={meta.new_value} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SkeletonRow() {
  const { t } = useTranslation('projects');
  return (
    <div className="flex items-start gap-3 px-3 py-3 animate-pulse">
      <span className="mt-3 h-2 w-2 rounded-full bg-slate-200 flex-shrink-0" />
      <span className="h-8 w-8 rounded-full bg-slate-200 flex-shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="h-3 bg-slate-200 rounded w-3/4" />
        <div className="h-3 bg-slate-200 rounded w-1/2" />
      </div>
      <div className="h-3 w-12 bg-slate-200 rounded" />
    </div>
  );
}

function DateSeparator({ label }) {
  const { t } = useTranslation('projects');
  return (
    <div className="flex items-center gap-3 pt-2 pb-1">
      <div className="flex-1 h-px bg-slate-200" />
      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      <div className="flex-1 h-px bg-slate-200" />
    </div>
  );
}

// Own URL param (not `type`) so it can't collide with another tab's filter.
const URL_PARAM = 'activity_type';

const ActivityTab = ({ projectId }) => {
  const { t } = useTranslation('projects');
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get(URL_PARAM) || '';
  const [filterCategory, setFilterCategory] = useState(initialCategory);
  const [activities, setActivities] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [newIds, setNewIds] = useState(new Set());

  const fetchActivities = useCallback(async (page = 1, opts = {}) => {
    const { silent = false } = opts;
    try {
      if (!silent) {
        page === 1 ? setLoading(true) : setLoadingMore(true);
      }
      const params = { page, per_page: 20 };
      if (filterCategory) params.category = filterCategory;
      const res = await projectService.getActivities(projectId, params);
      const data = res?.data || {};
      const items = data.items || [];
      setCounts(data.counts || {});
      setError(null);

      const isSilentPageOne = silent && page === 1;
      // On a silent page-1 poll, do NOT overwrite the pagination cursor — a
      // page-1 response (current_page=1) would clobber any "Load more" progress
      // and collapse the loaded range. Only update pagination on real fetches.
      if (!isSilentPageOne) {
        setPagination(data.pagination || null);
      }

      if (page === 1) {
        if (silent) {
          // Decide what's new against the CURRENT list inside the functional
          // update — the poll runs from a closure whose `activities` is stale,
          // so comparing against it re-prepended rows already on screen
          // (duplicate keys, list growing 20 → 40 → 60 on every poll).
          setActivities((prev) => {
            const known = new Set(prev.map((a) => a.id));
            const fresh = items.filter((a) => !known.has(a.id));
            if (fresh.length === 0) return prev;
            setNewIds(new Set(fresh.map((a) => a.id)));
            setTimeout(() => setNewIds(new Set()), 500);
            // Prepend only the genuinely-new items so any pages the user has
            // already loaded via "Load more" are preserved.
            return [...fresh, ...prev];
          });
        } else {
          setActivities(items);
        }
      } else {
        setActivities((prev) => {
          const existing = new Set(prev.map((a) => a.id));
          const merged = [...prev, ...items.filter((a) => !existing.has(a.id))];
          return merged;
        });
      }
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'activities' }));
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [projectId, filterCategory]);

  useEffect(() => {
    fetchActivities(1);
  }, [fetchActivities]);

  useEffect(() => {
    if (!projectId) return undefined;
    const id = setInterval(() => fetchActivities(1, { silent: true }), 30000);
    return () => clearInterval(id);
  }, [projectId, fetchActivities]);

  const handleFilterChange = (value) => {
    setFilterCategory(value);
    const next = new URLSearchParams(searchParams);
    if (value) next.set(URL_PARAM, value);
    else next.delete(URL_PARAM);
    setSearchParams(next, { replace: true });
  };

  const grouped = useMemo(() => {
    const buckets = new Map();
    activities.forEach((item) => {
      const bucket = dateBucket(item.created_at);
      if (!buckets.has(bucket)) buckets.set(bucket, []);
      buckets.get(bucket).push(item);
    });
    return Array.from(buckets.entries());
  }, [activities]);

  const filterLabel = (key) => {
    const base = CATEGORY_LABELS.find((c) => c.key === key)?.label || key;
    if (!key) {
      const total = counts.all ?? 0;
      return total > 0 ? `${base} (${total})` : base;
    }
    const c = counts[key];
    return c != null && c > 0 ? `${base} (${c})` : base;
  };

  const showSkeleton = loading && activities.length === 0;
  const showEmpty = !loading && !error && activities.length === 0;
  const filterOptions = CATEGORY_LABELS.map(({ key }) => ({ value: key, label: filterLabel(key) }));
  const activeFilterLabel = CATEGORY_LABELS.find((c) => c.key === filterCategory)?.label;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-4">
        <h3 className="text-base font-semibold text-slate-800">{t('projects:tabs.activity')}</h3>
        <Select
          id="activity-category"
          aria-label={t('projects:activity.filterActivity')}
          options={filterOptions}
          value={filterCategory}
          onChange={(e) => handleFilterChange(e.target.value)}
          searchable={false}
          className="w-48"
        />
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => fetchActivities(1)} />
      ) : showSkeleton ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}
        </div>
      ) : showEmpty ? (
        <div className="rounded-lg border border-slate-200 bg-white">
          <EmptyState
            icon={ACTIVITY_ICON}
            title={filterCategory ? `No ${activeFilterLabel || 'Activity'} Yet` : t('projects:activity.emptyLong')}
            description={t('projects:activity.emptyHint')}
          />
        </div>
      ) : (
        <div className="space-y-2">
          {grouped.map(([bucket, items]) => (
            <div key={bucket}>
              <DateSeparator label={bucket} />
              <div className="space-y-1 divide-y divide-slate-100">
                {items.map((activity) => (
                  <ActivityRow
                    key={activity.id}
                    activity={activity}
                    isNew={newIds.has(activity.id)}
                  />
                ))}
              </div>
            </div>
          ))}

          {pagination && pagination.current_page < pagination.last_page && (
            <div className="text-center pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fetchActivities(pagination.current_page + 1)}
                disabled={loadingMore}
              >
                {loadingMore ? (
                  <>
                    <Spinner className="h-3 w-3" />{t('common:actions.loading')}</>
                ) : 'Load More'}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ActivityTab;
