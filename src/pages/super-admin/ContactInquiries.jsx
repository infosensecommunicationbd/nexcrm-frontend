/**
 * Super Admin → Contact Inquiries: the inbox for messages sent through the
 * public Contact Us form (/contact). Lists GET /super-admin/contact-inquiries
 * with whole-dataset `summary` metrics; a right drawer shows the full message,
 * changes the triage status (confirmed), keeps internal notes, opens a reply in
 * the admin's mail client and deletes spam (typed gate). `?inquiry=ID` (from the
 * in-app notification / inbox email) opens that message directly.
 */
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Button, RecordsView, Select, Textarea } from '../../components';
import Modal from '../../components/ui/Modal';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { deleted, saved } from '../../constants/messages';
import {
  CONTACT_TOPIC_LABELS,
  CONTACT_TOPIC_OPTIONS,
  INQUIRY_STATUS_BADGE_COLOR,
  INQUIRY_STATUS_LABELS,
  INQUIRY_STATUS_OPTIONS,
} from '../../constants/contactInquiry';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import contactInquiryService from '../../services/contactInquiryService';
import { useTranslation } from 'react-i18next';

const statusFilterOptions = (t) => [{ value: '', label: t('shared.allStatuses') }, ...INQUIRY_STATUS_OPTIONS];
const topicFilterOptions = (t) => [{ value: '', label: t('inquiries.allTopics') }, ...CONTACT_TOPIC_OPTIONS];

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

const topicLabel = (row) => row.topic_label || CONTACT_TOPIC_LABELS[row.topic] || row.topic || '—';

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-900">{children}</dd>
    </div>
  );
}

function InquiryDrawer({ inquiry, onClose, onChanged, onDeleted }) {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [full, setFull] = useState(inquiry);
  const [status, setStatus] = useState(inquiry.status);
  const [notes, setNotes] = useState(inquiry.admin_notes || '');
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);

  // Refresh from the API so the drawer shows the current state — the list row
  // may be stale after another admin acted on the message.
  useEffect(() => {
    let cancelled = false;
    contactInquiryService.adminGet(inquiry.id)
      .then((res) => {
        const d = res?.data;
        if (cancelled || !d?.id) return;
        setFull(d);
        setStatus(d.status);
        setNotes(d.admin_notes || '');
      })
      .catch(() => { /* keep the row data */ });
    return () => { cancelled = true; };
  }, [inquiry.id]);

  const reference = full.reference || `#${full.id}`;

  const changeStatus = async (e) => {
    const next = e.target.value;
    if (!next || next === status) return;
    const label = INQUIRY_STATUS_LABELS[next] || next;
    const ok = await confirm({
      title: t('inquiries.markAsTitle', { label }),
      message: t('inquiries.changeStatusMessage', { name: full.name, reference, label }),
      confirmLabel: t('inquiries.updateStatus'),
      variant: 'info',
    });
    if (!ok) return; // the controlled Select re-renders with the unchanged status
    const prev = status;
    setStatus(next);
    setSavingStatus(true);
    try {
      const res = await contactInquiryService.adminUpdate(full.id, { status: next });
      if (res?.data?.id) setFull(res.data);
      toast.success(t('inquiries.statusUpdated'));
      onChanged?.();
    } catch (err) {
      setStatus(prev);
      toast.error(getErrorMessage(err, { action: 'update', entity: 'message' }));
    } finally {
      setSavingStatus(false);
    }
  };

  const saveNotes = async () => {
    setSavingNotes(true);
    try {
      const res = await contactInquiryService.adminUpdate(full.id, { admin_notes: notes });
      if (res?.data?.id) {
        setFull(res.data);
        setNotes(res.data.admin_notes || '');
      }
      toast.success(saved);
      onChanged?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'notes' }));
    } finally {
      setSavingNotes(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('inquiries.deleteMessageTitle'),
      message: t('inquiries.deleteMessageConfirm', { name: full.name, reference }),
      confirmLabel: tc('actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await contactInquiryService.adminDelete(full.id);
      toast.success(deleted('Message'));
      onDeleted?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'message' }));
    }
  };

  // Opens the admin's own mail client with the thread pre-addressed; the
  // reference in the subject lets a later reply be matched to this record.
  const replyByEmail = () => {
    const subject = encodeURIComponent(t('inquiries.replySubject', { reference }));
    window.location.assign(`mailto:${full.email}?subject=${subject}`);
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('inquiries.messageTitle', { reference })}
      placement="right"
      size="md"
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button variant="danger" size="sm" onClick={remove}>{tc('actions.delete')}</Button>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>{tc('actions.close')}</Button>
            <Button size="sm" onClick={replyByEmail}>{t('inquiries.replyByEmail')}</Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge color={INQUIRY_STATUS_BADGE_COLOR[status] || 'gray'} dot>
            {INQUIRY_STATUS_LABELS[status] || status}
          </Badge>
          <Badge color="violet">{topicLabel(full)}</Badge>
          <span className="text-xs text-slate-400">{t('inquiries.receivedLine', { date: formatDateTime(full.created_at) })}</span>
        </div>

        <dl className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <Field label={t('shared.name')}>{full.name}</Field>
          <Field label={t('shared.email')}>
            <a href={`mailto:${full.email}`} className="text-primary-600 hover:underline">{full.email}</a>
          </Field>
          <Field label={t('orgDetail.phone')}>{full.phone || '—'}</Field>
          <Field label={t('inquiries.company')}>{full.company || '—'}</Field>
          {full.user ? (
            <Field label={t('inquiries.signedInAs')}>
              {full.user.name}
              {full.user.organization?.name ? ` · ${full.user.organization.name}` : ''}
            </Field>
          ) : null}
          {full.ip_address ? <Field label={t('inquiries.ipAddress')}>{full.ip_address}</Field> : null}
        </dl>

        <div>
          <h4 className="mb-1 text-sm font-semibold text-slate-900">{t('inquiries.message')}</h4>
          <p className="whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700">
            {full.message}
          </p>
        </div>

        <div>
          <Select
            id="inquiry-status"
            name="status"
            label={t('shared.status')}
            options={INQUIRY_STATUS_OPTIONS}
            value={status}
            onChange={changeStatus}
            disabled={savingStatus}
          />
          {full.handled_by?.name && full.handled_at ? (
            <p className="mt-1 text-xs text-slate-400">
              {t('inquiries.lastChangedBy', { name: full.handled_by.name, date: formatDateTime(full.handled_at) })}
            </p>
          ) : null}
        </div>

        <div>
          <Textarea
            id="inquiry-notes"
            label={t('inquiries.internalNotes')}
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('inquiries.notesPlaceholder')}
          />
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={saveNotes}
            disabled={savingNotes || notes === (full.admin_notes || '')}
          >
            {savingNotes ? t('shared.saving') : t('inquiries.saveNotes')}
          </Button>
        </div>
      </div>

      <ConfirmDialogEl />
    </Modal>
  );
}

export default function ContactInquiries() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', topic: '' });
  const [page, setPage] = useState(1);
  const [active, setActive] = useState(null);
  const [summary, setSummary] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // Deep link from a notification or the inbox email: ?inquiry=ID opens that
  // message, then the param is stripped so back/refresh won't reopen it.
  useEffect(() => {
    const id = searchParams.get('inquiry');
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await contactInquiryService.adminGet(id);
        const item = res?.data;
        if (!cancelled && item?.id) setActive(item);
      } catch {
        /* deleted / not found — fall through to the list */
      } finally {
        const next = new URLSearchParams(searchParams);
        next.delete('inquiry');
        setSearchParams(next, { replace: true });
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const fetchRows = useCallback(() => {
    setLoading(true);
    setError(null);
    contactInquiryService.adminList({ search, ...filterValues, page })
      .then((res) => {
        const { items, pagination: pg } = readList(res, page);
        setRows(items);
        setPagination(pg);
        setSummary(res?.data?.summary ?? null);
      })
      .catch((e) => setError(getErrorMessage(e, { action: 'load', entity: 'contact inquiries' })))
      .finally(() => setLoading(false));
  }, [search, filterValues, page]);

  useEffect(() => {
    const t = setTimeout(fetchRows, 300);
    return () => clearTimeout(t);
  }, [fetchRows]);

  const columns = [
    {
      key: 'status', label: t('shared.status'), sortable: false,
      render: (v) => (
        <Badge color={INQUIRY_STATUS_BADGE_COLOR[v] || 'gray'} dot>{INQUIRY_STATUS_LABELS[v] || v}</Badge>
      ),
    },
    {
      key: 'name', label: t('inquiries.from'), sortable: false,
      render: (v, r) => (
        <div>
          <p className="text-sm font-medium text-slate-900">{v}</p>
          <p className="text-xs text-slate-400">{r.email}</p>
        </div>
      ),
    },
    { key: 'topic', label: t('inquiries.topic'), sortable: false, render: (_, r) => topicLabel(r) },
    { key: 'company', label: t('inquiries.company'), sortable: false, render: (v) => v || '—' },
    {
      key: 'message', label: t('inquiries.message'), sortable: false,
      render: (v) => <span className="line-clamp-2 text-sm text-slate-700">{v}</span>,
    },
    { key: 'created_at', label: t('inquiries.received'), sortable: false, render: (v) => formatDate(v) },
    {
      key: 'actions', label: '', sortable: false,
      render: (_, r) => (
        <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setActive(r); }}>
          {tc('actions.view')}
        </Button>
      ),
    },
  ];

  // Whole-dataset, filter-aware totals from the backend `summary`; page math
  // only as a fallback for an older API.
  const countOnPage = (status) => rows.filter((r) => r.status === status).length;
  const metrics = [
    { label: t('inquiries.total'), value: summary?.total ?? pagination?.total ?? rows.length },
    { label: t('inquiries.new'), value: summary?.new ?? countOnPage('new') },
    { label: t('inquiries.inProgress'), value: summary?.in_progress ?? countOnPage('in_progress') },
    { label: t('inquiries.replied'), value: summary?.replied ?? countOnPage('replied') },
  ];

  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <RecordsView
          moduleLabel={t('inquiries.moduleLabel')}
          storageKey="super-admin-contact-inquiries"
          columns={columns}
          data={rows}
          loading={loading}
          error={error}
          onRetry={fetchRows}
          emptyMessage={t('inquiries.emptyMessage')}
          pagination={pagination}
          onPageChange={(p) => setPage(p)}
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder={t('inquiries.searchPlaceholder')}
          filters={[
            { key: 'status', label: t('shared.status'), options: statusFilterOptions(t) },
            { key: 'topic', label: t('inquiries.topic'), options: topicFilterOptions(t) },
          ]}
          filterValues={filterValues}
          onFilterChange={(vals) => { setFilterValues(vals); setPage(1); }}
          allowedViewTypes={['table']}
          metrics={metrics}
          onRowClick={(row) => setActive(row)}
        />
      </div>

      {active && (
        <InquiryDrawer
          inquiry={active}
          onClose={() => setActive(null)}
          onChanged={fetchRows}
          onDeleted={() => { setActive(null); fetchRows(); }}
        />
      )}
    </>
  );
}
