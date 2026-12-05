/**
 * ClientTickets — Client portal tickets list with ticket creation.
 * Shows tickets based on visibility_scope rules (server-enforced).
 */
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Modal, Button, Input, Select, Textarea, Table, PageHeader, LoadingState, ErrorState } from '../../components';
import { formatDate } from '../../utils/formatters';
import {
  TICKET_STATUS_OPTIONS,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_BADGE_COLOR,
  TICKET_PRIORITY_OPTIONS,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_BADGE_COLOR,
  withAllOption,
} from '../../constants/crmOptions';
import { useTranslation } from 'react-i18next';
import clientPortalService from '../../services/clientPortalService';
import { getErrorMessage } from '../../utils/apiError';


export default function ClientTickets() {
  const { t } = useTranslation('portal');
  const statusFilterOptions = withAllOption(TICKET_STATUS_OPTIONS.map((o) => ({ ...o, label: t(`enums.ticketStatus.${o.value}`, { defaultValue: o.label }) })), t('tickets.allStatuses'));
  const priorityFilterOptions = withAllOption(TICKET_PRIORITY_OPTIONS.map((o) => ({ ...o, label: t(`enums.ticketPriority.${o.value}`, { defaultValue: o.label }) })), t('tickets.allPriorities'));
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });

  // Create ticket modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({ title: '', description: '', priority: 'medium', project_id: '' });
  const [createError, setCreateError] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchTickets = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = { page };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;
      const response = await clientPortalService.getTickets(params);
      setTickets(response.data?.items || []);
      if (response.data?.pagination) setPagination(response.data.pagination);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'tickets' }));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, priorityFilter, page]);

  // Reset to the first page whenever a filter narrows the result set.
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, priorityFilter]);

  const fetchProjects = async () => {
    try {
      const response = await clientPortalService.getProjects({ per_page: 100 });
      setProjects(response.data?.items || []);
    } catch (err) { /* ignore */ }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchTickets, 300);
    return () => clearTimeout(timer);
  }, [fetchTickets]);

  const handleCreateChange = (e) => setCreateForm({ ...createForm, [e.target.name]: e.target.value });

  const openCreateModal = () => {
    setCreateForm({ title: '', description: '', priority: 'medium', project_id: '' });
    setCreateError('');
    setShowCreateModal(true);
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!createForm.title.trim()) { setCreateError(t('common.titleRequired')); return; }
    try {
      setSaving(true);
      setCreateError('');
      await clientPortalService.createTicket({
        ...createForm,
        project_id: createForm.project_id || null,
      });
      setShowCreateModal(false);
      if (page === 1) fetchTickets();
      else setPage(1);
    } catch (err) {
      setCreateError(getErrorMessage(err, { action: 'create', entity: 'the ticket' }));
    } finally {
      setSaving(false);
    }
  };

  const projectOptions = [
    { value: '', label: t('tickets.generalNoProject') },
    ...projects.map(p => ({ value: p.id, label: p.name })),
  ];

  const ticketColumns = [
    {
      key: 'title',
      label: t('tickets.ticketColumn'),
      render: (value, row) => (
        <div>
          <div className="font-medium text-slate-900">{value}</div>
          {row.project_name && <div className="text-xs text-slate-400 mt-0.5">{row.project_name}</div>}
        </div>
      ),
    },
    {
      key: 'status',
      label: t('common.status'),
      render: (value) => (
        <Badge color={TICKET_STATUS_BADGE_COLOR[value] || 'gray'} size="sm">{t(`enums.ticketStatus.${value}`, { defaultValue: TICKET_STATUS_LABELS[value] || value })}</Badge>
      ),
    },
    {
      key: 'priority',
      label: t('common.priority'),
      render: (value) => (
        <Badge color={TICKET_PRIORITY_BADGE_COLOR[value] || 'gray'} size="sm">{t(`enums.ticketPriority.${value}`, { defaultValue: TICKET_PRIORITY_LABELS[value] || value })}</Badge>
      ),
    },
    {
      key: 'created_at',
      label: t('common.created'),
      render: (value) => formatDate(value),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('tickets.title')}
        leftActions={
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t('tickets.title')}</h1>
            <p className="text-sm text-slate-500 mt-1">{t('tickets.subtitle')}</p>
          </div>
        }
        actions={<Button onClick={openCreateModal}>{t('tickets.newTicket')}</Button>}
      />

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <Input
          className="flex-1 min-w-[200px] max-w-sm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('tickets.searchPlaceholder')}
        />
        <Select
          className="w-44"
          options={statusFilterOptions}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        />
        <Select
          className="w-44"
          options={priorityFilterOptions}
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
        />
      </div>

      {loading ? (
        <LoadingState message={t('tickets.loading')} />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchTickets} />
      ) : tickets.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50">
            <svg className="h-7 w-7 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-slate-900 mb-1">{t('tickets.emptyTitle')}</h3>
          <p className="text-sm text-slate-500 mb-4">
            {search || statusFilter || priorityFilter ? t('tickets.emptyFiltered') : t('tickets.emptyNone')}
          </p>
          <Button onClick={openCreateModal}>{t('tickets.createFirst')}</Button>
        </div>
      ) : (
        <>
          <Table
            columns={ticketColumns}
            data={tickets}
            onRowClick={(row) => navigate(`/client/tickets/${row.id}`)}
          />
          <Pagination pagination={pagination} page={page} onPageChange={setPage} />
        </>
      )}

      {/* Create Ticket Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title={t('tickets.createTitle')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowCreateModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleCreateTicket} disabled={saving}>{saving ? t('tickets.creating') : t('tickets.createTicket')}</Button>
          </div>
        }
      >
        <form onSubmit={handleCreateTicket}>
          {createError && <p className="text-red-600 text-sm mb-3">{createError}</p>}
          <div className="space-y-4">
            <Input label={t('common.title')} name="title" value={createForm.title} onChange={handleCreateChange} required />
            <Textarea
              label={t('common.description')}
              name="description"
              value={createForm.description}
              onChange={handleCreateChange}
              rows={4}
              placeholder={t('tickets.descriptionPlaceholder')}
            />
            <Select label={t('common.priority')} name="priority" options={TICKET_PRIORITY_OPTIONS.map((o) => ({ ...o, label: t(`enums.ticketPriority.${o.value}`, { defaultValue: o.label }) }))} value={createForm.priority} onChange={handleCreateChange} />
            <Select label={t('tickets.relatedProject')} name="project_id" options={projectOptions} value={createForm.project_id} onChange={handleCreateChange} />
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Pagination({ pagination, page, onPageChange }) {
  const { t } = useTranslation('portal');
  const lastPage = pagination?.last_page || 1;
  if (lastPage <= 1) return null;
  const total = pagination?.total ?? 0;
  return (
    <div className="flex items-center justify-between gap-3">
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
