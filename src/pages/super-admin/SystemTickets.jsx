import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RecordsView, LoadingState } from '../../components';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import Badge from '../../components/ui/Badge';
import {
  TICKET_PRIORITY_OPTIONS,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_BADGE_COLOR,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_BADGE_COLOR,
} from '../../constants/crmOptions';
import { formatDate } from '../../utils/formatters';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import systemTicketAdminService from '../../services/systemTicketAdminService';
import { useTranslation } from 'react-i18next';
import superAdminService from '../../services/superAdminService';

// System tickets use a narrower status set than CRM tickets — these are the
// only values the backend AdminUpdateSystemTicketRequest accepts.
const systemTicketStatusOptions = (t) => [
  { value: 'open', label: t('tickets.statusOptions.open') },
  { value: 'in_progress', label: t('tickets.statusOptions.inProgress') },
  { value: 'resolved', label: t('tickets.statusOptions.resolved') },
  { value: 'closed', label: t('tickets.statusOptions.closed') },
];

const statusFilterOptions = (t) => [{ value: '', label: t('shared.allStatuses') }, ...systemTicketStatusOptions(t)];
const PRIORITY_FILTER = [{ value: '', label: 'All Priorities' }, ...TICKET_PRIORITY_OPTIONS];

const fmt = (v) => (v ? new Date(v).toLocaleString() : '');

// Read either { items, pagination } (this backend) or a Laravel-paginator shape.
function readList(res, page) {
  const payload = res?.data ?? {};
  const items = payload.items ?? payload.data ?? [];
  const p = payload.pagination ?? payload;
  return {
    items,
    pagination: {
      current_page: p.current_page ?? page,
      last_page: p.last_page ?? 1,
      per_page: p.per_page ?? items.length ?? 20,
      total: p.total ?? items.length,
    },
  };
}

function readReplies(res) {
  const payload = res?.data ?? {};
  return payload.items ?? payload.data ?? [];
}

function TicketDrawer({ ticket, admins = [], onClose, onChanged }) {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [full, setFull] = useState(ticket);
  const [replies, setReplies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  // Replies default to customer-visible; 'internal' is a private admin note.
  const [visibility, setVisibility] = useState('shared');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState(ticket?.status || 'open');
  const [priority, setPriority] = useState(ticket?.priority || 'medium');
  const [assignedTo, setAssignedTo] = useState(ticket?.assigned_to ?? '');
  const [notes, setNotes] = useState('');
  const [savingField, setSavingField] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (!ticket) return;
    setLoading(true);
    setErr(null);
    setStatus(ticket.status);
    Promise.all([
      systemTicketAdminService.getById(ticket.id),
      systemTicketAdminService.getReplies(ticket.id, { per_page: 100 }),
    ])
      .then(([d, r]) => {
        const t = d?.data ?? ticket;
        setFull(t);
        setPriority(t.priority || 'medium');
        setAssignedTo(t.assigned_to ?? '');
        setNotes(t.admin_internal_notes || '');
        setReplies(readReplies(r));
      })
      .catch((e) => setErr(getErrorMessage(e)))
      .finally(() => setLoading(false));
  }, [ticket]);

  const postReply = async () => {
    if (!body.trim() || sending) return;
    setSending(true);
    try {
      await systemTicketAdminService.addReply(ticket.id, body.trim(), visibility);
      setBody('');
      toast.success(visibility === 'shared' ? t('tickets.replySentToast') : t('tickets.internalNoteToast'));
      const r = await systemTicketAdminService.getReplies(ticket.id, { per_page: 100 });
      setReplies(readReplies(r));
      onChanged?.();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const saveField = async (patch, revert) => {
    setSavingField(true);
    try {
      await systemTicketAdminService.update(ticket.id, patch);
      toast.success(t('tickets.ticketUpdated'));
      onChanged?.();
    } catch (e) {
      revert?.();
      toast.error(getErrorMessage(e));
    } finally {
      setSavingField(false);
    }
  };

  const saveStatus = async (next) => {
    // Resolving/closing is consequential — confirm before touching state. On cancel
    // nothing was set, so the controlled Select re-renders with the original status.
    if (next === 'resolved' || next === 'closed') {
      const closing = next === 'closed';
      const ok = await confirm({
        title: closing ? t('tickets.closeTicketTitle') : t('tickets.resolveTicketTitle'),
        message: closing
          ? t('tickets.closeTicketMessage', { subject: full?.subject || t('tickets.thisTicket'), org: full?.organization?.name || t('tickets.theOrganization') })
          : t('tickets.resolveTicketMessage', { subject: full?.subject || t('tickets.thisTicket') }),
        confirmLabel: closing ? t('tickets.closeTicketConfirm') : t('tickets.markResolvedConfirm'),
        variant: closing ? 'danger' : 'info',
        ...(closing ? { requireText: false } : {}),
      });
      if (!ok) return;
    }
    const prev = status;
    setStatus(next);
    saveField({ status: next }, () => setStatus(prev));
  };

  const savePriority = (next) => {
    const prev = priority;
    setPriority(next);
    saveField({ priority: next }, () => setPriority(prev));
  };

  const saveAssignee = (next) => {
    const prev = assignedTo;
    setAssignedTo(next);
    saveField({ assigned_to: next === '' ? null : Number(next) }, () => setAssignedTo(prev));
  };

  const saveNotes = async () => {
    setSavingNotes(true);
    try {
      await systemTicketAdminService.update(ticket.id, { admin_internal_notes: notes });
      toast.success(t('tickets.internalNotesSaved'));
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setSavingNotes(false);
    }
  };

  if (!ticket) return null;

  const assigneeOptions = [
    { value: '', label: t('tickets.unassigned') },
    ...admins.map((a) => ({ value: String(a.id), label: a.name })),
  ];

  return (
    <Modal isOpen onClose={onClose} title={full?.subject || t('tickets.supportMessageFallback')} size="lg" placement="right">
      {err && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
        <Badge color={TICKET_PRIORITY_BADGE_COLOR[full?.priority] || 'gray'}>
          {TICKET_PRIORITY_LABELS[full?.priority] || full?.priority}
        </Badge>
        <span>{full?.requester?.name || '—'} · {full?.requester?.email || ''}</span>
        <span>· {full?.organization?.name || '—'}</span>
        <span>· {fmt(full?.created_at)}</span>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Select
          label={t('tickets.statusLabel')}
          value={status}
          options={systemTicketStatusOptions(t)}
          disabled={savingField}
          onChange={(e) => saveStatus(e.target.value)}
        />
        <Select
          label={t('tickets.priorityLabel')}
          value={priority}
          options={TICKET_PRIORITY_OPTIONS}
          disabled={savingField}
          onChange={(e) => savePriority(e.target.value)}
        />
        <Select
          label={t('tickets.assignedToLabel')}
          value={String(assignedTo ?? '')}
          options={assigneeOptions}
          disabled={savingField}
          onChange={(e) => saveAssignee(e.target.value)}
        />
      </div>

      {full?.description && (
        <p className="mb-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{full.description}</p>
      )}

      <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('tickets.conversation')}</h4>
      {loading ? (
        <LoadingState message={t('shared.loading')} className="py-8" spinnerClassName="h-8 w-8" />
      ) : (
        <div className="space-y-2">
          {replies.map((r) => (
            <div
              key={r.id}
              className={`rounded-lg border px-3 py-2 ${
                r.visibility === 'internal' ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  {r.author?.name || t('tickets.supportFallback')}
                  {r.visibility === 'internal' && <Badge color="amber">{t('tickets.internal')}</Badge>}
                </span>
                <span className="text-[11px] text-slate-400">{fmt(r.created_at)}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{r.body}</p>
            </div>
          ))}
          {replies.length === 0 && (
            <p className="py-2 text-center text-xs text-slate-400">{t('tickets.noReplies')}</p>
          )}
        </div>
      )}

      <div className="mt-4 space-y-2">
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setVisibility('shared')}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              visibility === 'shared' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t('tickets.replyToCustomer')}
          </button>
          <button
            type="button"
            onClick={() => setVisibility('internal')}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              visibility === 'internal' ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t('tickets.internalNote')}
          </button>
        </div>
        <Textarea
          id="admin-reply"
          label={visibility === 'shared' ? t('tickets.replyLabel') : t('tickets.internalNote')}
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <Button size="sm" onClick={postReply} disabled={sending || !body.trim()}>
          {sending ? t('tickets.sending') : visibility === 'shared' ? t('tickets.sendReply') : t('tickets.addNote')}
        </Button>
      </div>

      <div className="mt-6 border-t border-slate-100 pt-4">
        <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('tickets.internalNotes')}</h4>
        <p className="mb-2 text-xs text-slate-500">{t('tickets.internalNotesHint')}</p>
        <Textarea id="admin-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button size="sm" variant="secondary" className="mt-2" onClick={saveNotes} disabled={savingNotes}>
          {savingNotes ? t('shared.saving') : t('tickets.saveNotes')}
        </Button>
      </div>

      <ConfirmDialogEl />
    </Modal>
  );
}

export default function SystemTickets() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', priority: '', assigned_to: '', organization_id: '' });
  const [page, setPage] = useState(1);
  const [active, setActive] = useState(null);
  const [summary, setSummary] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [searchParams, setSearchParams] = useSearchParams();

  // Assignee options: the platform's super-admin users (assignment is
  // restricted to that role server-side). Organization options feed the
  // backend's organization_id filter.
  useEffect(() => {
    superAdminService.getUsers({ role: 'super-admin', per_page: 100 })
      .then((res) => {
        const list = res?.data?.users?.data ?? res?.data?.items ?? res?.data?.data ?? [];
        setAdmins(list);
      })
      .catch(() => setAdmins([]));
    superAdminService.getOrganizations({ per_page: 100 })
      .then((res) => setOrgs(res?.data?.data ?? []))
      .catch(() => setOrgs([]));
  }, []);

  // Deep link from a notification: ?ticket=ID opens that ticket's drawer. Fetch
  // the full ticket (so its status renders correctly) then strip the param so a
  // refresh/back-nav won't reopen it.
  useEffect(() => {
    const id = searchParams.get('ticket');
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await systemTicketAdminService.getById(id);
        const ticket = res?.data || res;
        if (!cancelled && ticket?.id) setActive(ticket);
      } catch {
        /* not found / no access — fall through to the list */
      } finally {
        const next = new URLSearchParams(searchParams);
        next.delete('ticket');
        setSearchParams(next, { replace: true });
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const fetchRows = useCallback(() => {
    setLoading(true);
    setError(null);
    systemTicketAdminService.getAll({ search, ...filterValues, page })
      .then((res) => {
        const { items, pagination: pg } = readList(res, page);
        setRows(items);
        setPagination(pg);
        setSummary(res?.data?.summary ?? null);
      })
      .catch((e) => setError(getErrorMessage(e, { action: 'load', entity: 'support messages' })))
      .finally(() => setLoading(false));
  }, [search, filterValues, page]);

  useEffect(() => {
    const t = setTimeout(fetchRows, 300);
    return () => clearTimeout(t);
  }, [fetchRows]);

  const columns = [
    {
      key: 'subject', label: t('orgDetail.subject'), sortable: false,
      render: (v, r) => (
        <div>
          <p className="text-sm font-medium text-gray-900">{v}</p>
          <p className="text-xs text-gray-400 line-clamp-1">{r.description}</p>
        </div>
      ),
    },
    {
      key: 'requester', label: t('orgDetail.requester'), sortable: false,
      render: (_, r) => (
        <div>
          <p className="text-sm text-gray-700">{r.requester?.name || '—'}</p>
          <p className="text-xs text-gray-400">{r.requester?.email}</p>
        </div>
      ),
    },
    { key: 'organization', label: t('shared.organization'), sortable: false, render: (_, r) => r.organization?.name || '—' },
    { key: 'priority', label: t('tickets.priorityLabel'), sortable: false, render: (v) => <Badge color={TICKET_PRIORITY_BADGE_COLOR[v] || 'gray'}>{TICKET_PRIORITY_LABELS[v] || v}</Badge> },
    { key: 'status', label: t('shared.status'), sortable: false, render: (v) => <Badge color={TICKET_STATUS_BADGE_COLOR[v] || 'gray'}>{TICKET_STATUS_LABELS[v] || v}</Badge> },
    {
      key: 'assigned_to', label: t('tickets.assignee'), sortable: false,
      render: (v, r) => r.assignee?.name || admins.find((a) => a.id === v)?.name || (v ? '—' : t('tickets.unassigned')),
    },
    { key: 'replies_count', label: t('tickets.replies'), sortable: false, render: (v) => v ?? 0 },
    { key: 'created_at', label: t('shared.created'), sortable: false, render: (v) => formatDate(v) },
    {
      key: 'actions', label: '', sortable: false,
      render: (_, r) => (
        <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setActive(r); }}>
          {tc('actions.view')}
        </Button>
      ),
    },
  ];

  // Whole-dataset, filter-aware totals from the backend `summary` (falls back to
  // current-page math only if the API is older). Never "this page" math.
  const metrics = [
    { label: t('tickets.total'), value: summary?.total ?? pagination?.total ?? (rows || []).length },
    { label: t('tickets.open'), value: summary?.open ?? (rows || []).filter((r) => r.status === 'open' || r.status === 'in_progress').length },
    { label: t('tickets.resolved'), value: summary?.resolved ?? (rows || []).filter((r) => r.status === 'resolved' || r.status === 'closed').length },
    { label: t('tickets.urgent'), value: summary?.urgent ?? (rows || []).filter((r) => r.priority === 'urgent' || r.priority === 'high').length },
  ];

  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <RecordsView
          moduleLabel={t('tickets.moduleLabel')}
          storageKey="super-admin-system-tickets"
          columns={columns}
          data={rows}
          metrics={metrics}
          loading={loading}
          error={error}
          onRetry={fetchRows}
          emptyMessage={t('tickets.emptyMessage')}
          pagination={pagination}
          onPageChange={(p) => setPage(p)}
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder={t('tickets.searchPlaceholder')}
          filters={[
            { key: 'status', label: t('shared.status'), options: statusFilterOptions(t) },
            { key: 'priority', label: t('tickets.priorityLabel'), options: PRIORITY_FILTER },
            {
              key: 'assigned_to', label: t('tickets.assignee'),
              options: [
                { value: '', label: t('tickets.allAssignees') },
                ...admins.map((a) => ({ value: String(a.id), label: a.name })),
              ],
            },
            {
              key: 'organization_id', label: t('shared.organization'),
              options: [
                { value: '', label: t('tickets.allOrganizations') },
                ...orgs.map((o) => ({ value: String(o.id), label: o.name })),
              ],
            },
          ]}
          filterValues={filterValues}
          onFilterChange={(vals) => { setFilterValues(vals); setPage(1); }}
          onRowClick={(r) => setActive(r)}
          allowedViewTypes={['table']}
        />
      </div>

      {active && (
        <TicketDrawer ticket={active} admins={admins} onClose={() => setActive(null)} onChanged={fetchRows} />
      )}
    </>
  );
}
