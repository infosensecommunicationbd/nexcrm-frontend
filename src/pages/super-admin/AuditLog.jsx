import { useCallback, useEffect, useState } from 'react';
import { RecordsView } from '../../components';
import UserAvatar from '../../components/ui/UserAvatar';
import { formatDateTime, humanize } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import superAdminService from '../../services/superAdminService';
import { useTranslation } from 'react-i18next';

// Known platform audit actions, each with a humanized label. Keep this list in
// sync with the actions the backend records (SuperAdminController writes these).
const ACTION_KEYS = {
  'organization.disabled': 'organizationDisabled',
  'organization.activated': 'organizationActivated',
  'organization.deleted': 'organizationDeleted',
  'organization.plan_assigned': 'organizationPlanAssigned',
  'user.disabled': 'userDisabled',
  'user.activated': 'userActivated',
  'user.deleted': 'userDeleted',
  'user.role_changed': 'userRoleChanged',
  'user.password_reset': 'userPasswordReset',
  'user.verification_resent': 'userVerificationResent',
  'user.impersonated': 'userImpersonated',
};

const actionFilterOptions = (t) => [
  { value: '', label: t('audit.allActions') },
  ...Object.entries(ACTION_KEYS).map(([value, key]) => ({ value, label: t(`audit.actions.${key}`) })),
];

export default function AuditLog() {
  const { t } = useTranslation('admin');
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ action: '', actor_id: '' });
  const [page, setPage] = useState(1);
  const [actors, setActors] = useState([]);

  const actionFilter = filterValues.action || '';
  const actorFilter = filterValues.actor_id || '';

  // Actor filter options: platform super-admins (the only users who appear as
  // actors in the platform audit trail).
  useEffect(() => {
    superAdminService.getUsers({ role: 'super-admin', per_page: 100 })
      .then((res) => setActors(res.data?.data ?? []))
      .catch(() => setActors([]));
  }, []);

  const fetchRows = useCallback((params = {}) => {
    setLoading(true);
    setError(null);
    superAdminService.getAuditLog(params)
      .then((res) => {
        setRows(res.data?.data ?? []);
        setMeta(res.data);
      })
      .catch((err) => setError(getErrorMessage(err, { action: 'load', entity: 'audit events' })))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => fetchRows({ search, action: actionFilter, actor_id: actorFilter, page }), 300);
    return () => clearTimeout(t);
  }, [fetchRows, search, actionFilter, actorFilter, page]);

  const columns = [
    {
      key: 'actor', label: t('audit.actor'), sortable: false,
      render: (_, row) => (
        <div className="flex items-center gap-2.5">
          <UserAvatar user={{ name: row.actor?.name, avatar_url: row.actor?.avatar_url }} size={28} className="flex-shrink-0" />
          <span className="text-sm font-medium text-gray-900">{row.actor?.name || t('audit.system')}</span>
        </div>
      ),
    },
    {
      key: 'action', label: t('audit.action'), sortable: false,
      render: (v) => (
        <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-xs font-medium text-gray-700 whitespace-nowrap">
          {ACTION_KEYS[v] ? t(`audit.actions.${ACTION_KEYS[v]}`) : humanize(String(v || '').replace(/\./g, ' '))}
        </span>
      ),
    },
    {
      key: 'description', label: t('audit.activity'), sortable: false,
      render: (v, row) => {
        // Compact "key: value" detail line from the event's metadata snapshot.
        const meta = row.metadata && typeof row.metadata === 'object'
          ? Object.entries(row.metadata)
              .filter(([, val]) => val != null && typeof val !== 'object')
              .map(([k, val]) => `${k.replace(/_/g, ' ')}: ${val}`)
              .join(' · ')
          : '';
        return (
          <div>
            <p className="text-sm text-gray-700">{v || '—'}</p>
            {row.target_label && <p className="text-xs text-gray-400">{row.target_label}</p>}
            {meta && <p className="text-[11px] text-gray-400">{meta}</p>}
          </div>
        );
      },
    },
    { key: 'ip_address', label: t('audit.ip'), sortable: false, render: (v) => <span className="text-xs text-gray-400">{v || '—'}</span> },
    { key: 'created_at', label: t('audit.when'), sortable: false, render: (v) => formatDateTime(v) },
  ];

  const pagination = meta ? { current_page: page, last_page: meta.last_page || 1, per_page: meta.per_page || rows.length || 20, total: meta.total ?? rows.length } : null;

  const metrics = [
    { label: t('audit.totalEvents'), value: meta?.total ?? (rows || []).length },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('audit.moduleLabel')}
        storageKey="super-admin-audit-log"
        columns={columns}
        data={rows}
        metrics={metrics}
        loading={loading}
        error={error}
        onRetry={() => fetchRows({ search, action: actionFilter, actor_id: actorFilter, page })}
        emptyMessage={t('audit.emptyMessage')}
        pagination={pagination}
        onPageChange={(p) => setPage(p)}
        search={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder={t('audit.searchPlaceholder')}
        filters={[
          { key: 'action', label: t('audit.action'), options: actionFilterOptions(t) },
          {
            key: 'actor_id', label: t('audit.actor'),
            options: [
              { value: '', label: t('audit.allActors') },
              ...actors.map((a) => ({ value: String(a.id), label: a.name })),
            ],
          },
        ]}
        filterValues={filterValues}
        onFilterChange={(vals) => { setFilterValues(vals); setPage(1); }}
        allowedViewTypes={['table']}
      />
    </div>
  );
}
