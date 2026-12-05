/**
 * ClientProjects — Client portal projects list.
 * Shows only projects assigned to the logged-in client.
 */
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Input, Select, PageHeader, LoadingState, ErrorState } from '../../components';
import { formatDate } from '../../utils/formatters';
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_BADGE_COLOR,
  PROJECT_STATUS_OPTIONS,
  withAllOption,
} from '../../constants/crmOptions';
import { useTranslation } from 'react-i18next';
import clientPortalService from '../../services/clientPortalService';
import { getErrorMessage } from '../../utils/apiError';


export default function ClientProjects() {
  const { t } = useTranslation('portal');
  const statusFilterOptions = withAllOption(PROJECT_STATUS_OPTIONS.map((o) => ({ ...o, label: t(`enums.projectStatus.${o.value}`, { defaultValue: o.label }) })), t('projects.allStatuses'));
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });

  const fetchProjects = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = { page };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      const response = await clientPortalService.getProjects(params);
      setProjects(response.data?.items || []);
      if (response.data?.pagination) setPagination(response.data.pagination);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'projects' }));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  // Reset to the first page whenever a filter narrows the result set.
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchProjects, 300);
    return () => clearTimeout(timer);
  }, [fetchProjects]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('projects.title')}
        leftActions={
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t('projects.title')}</h1>
            <p className="text-sm text-slate-500 mt-1">{t('projects.subtitle')}</p>
          </div>
        }
      />

      {/* Search & Filter */}
      <div className="flex flex-wrap items-end gap-3">
        <Input
          className="flex-1 min-w-[200px] max-w-sm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('projects.searchPlaceholder')}
        />
        <Select
          className="w-44"
          options={statusFilterOptions}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        />
      </div>

      {loading ? (
        <LoadingState message={t('projects.loading')} />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchProjects} />
      ) : projects.length === 0 ? (
        <NoProjectsAssigned />
      ) : (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => (
            <button
              key={project.id}
              onClick={() => navigate(`/client/projects/${project.id}`)}
              className="bg-white border border-slate-200 rounded-xl p-5 text-start hover:border-primary-200 hover:shadow-md transition-all"
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <h3 className="min-w-0 truncate font-semibold text-slate-900 text-sm leading-snug">{project.name}</h3>
                <span className="flex-shrink-0">
                  <Badge color={PROJECT_STATUS_BADGE_COLOR[project.status] || 'gray'} size="sm">{t(`enums.projectStatus.${project.status}`, { defaultValue: PROJECT_STATUS_LABELS[project.status] || project.status })}</Badge>
                </span>
              </div>

              {/* Progress bar */}
              <div className="mb-3">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                  <span>{t('common.progress')}</span>
                  <span>{project.progress || 0}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary-500 rounded-full transition-all"
                    style={{ width: `${project.progress || 0}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-500">
                {project.company?.name && <span>{project.company.name}</span>}
                {project.due_date && (
                  <>
                    {project.company?.name && <span>·</span>}
                    <span>{t('projects.due', { date: formatDate(project.due_date) })}</span>
                  </>
                )}
              </div>
            </button>
          ))}
        </div>
        <Pagination pagination={pagination} page={page} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

function Pagination({ pagination, page, onPageChange }) {
  const { t } = useTranslation('portal');
  const lastPage = pagination?.last_page || 1;
  if (lastPage <= 1) return null;
  const total = pagination?.total ?? 0;
  return (
    <div className="mt-4 flex items-center justify-between gap-3">
      <p className="text-sm text-slate-500">
        {t('common.pageOf', { page, total: lastPage })}
        {total > 0 && <span className="text-slate-400"> · {t('common.totalCount', { count: total })}</span>}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>{t('common.previous')}</Button>
        <Button variant="secondary" size="sm" disabled={page >= lastPage} onClick={() => onPageChange(page + 1)}>{t('common.next')}</Button>
      </div>
    </div>
  );
}

function NoProjectsAssigned() {
  const { t } = useTranslation('portal');
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50">
        <svg className="h-8 w-8 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M2 17V7a2 2 0 012-2h5l2 2h9a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2z" />
        </svg>
      </div>
      <h3 className="text-lg font-semibold text-slate-900 mb-2">{t('projects.emptyTitle')}</h3>
      <p className="text-sm text-slate-500 max-w-sm mx-auto">
{t('projects.emptyMessage')}
      </p>
    </div>
  );
}
