import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PageHeader, Button, Badge, Select, Textarea, Modal, DataTable, LoadingState, ErrorState, EmptyState,
} from '../../../components';
import LeaveDurationFields from '../../../components/hr/LeaveDurationFields';
import LeaveApprover from '../../../components/hr/LeaveApprover';
import DynamicFormFields from '../../../components/custom-fields/DynamicFormFields';
import { useToast } from '../../../components/ui/Toast';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import hrService from '../../../services/hrService';
import { useTranslation } from 'react-i18next';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';
import { formatDate } from '../../../utils/formatters';
import { createdLeaveIds, leaveDateErrors, leaveDatePayload } from '../../../utils/leaveDates';
import {
  LEAVE_ATTACHMENT_ACCEPT, LEAVE_ATTACHMENT_MAX_MB, leaveAttachmentError, leaveAttachmentFilename,
} from '../../../utils/leaveAttachment';
import { usePageTitle } from '../../../contexts/PageTitleContext';

const STATUS_COLORS = { pending: 'yellow', approved: 'green', rejected: 'red', cancelled: 'gray' };

const emptyForm = () => ({
  leave_type: '',
  duration_type: 'full_day',
  start_date: '',
  end_date: '',
  dates: [],
  reason: '',
  attachment: null,
  custom_fields: {},
});

const num = (n) => String(Number(n || 0));

const dateText = (row) => (row.end_date && row.end_date !== row.start_date
  ? `${formatDate(row.start_date)} → ${formatDate(row.end_date)}`
  : formatDate(row.start_date));

/**
 * HR → My Leave: an employee's own leave — balance per leave type, their
 * requests, and "Apply Leave" (a day, a range, a half day, or hand-picked
 * Specific Days such as the 19th and the 21st). Applications go to HR as
 * pending; a pending request can be cancelled here.
 */
export default function MyLeave() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const dayCount = (n) => t('leave.daysCount', { count: Number(n || 0) });
  const statusLabel = (v) => t(`status.${v}`);
  const durationLabel = (v) => t(`status.${({ full_day: 'fullDay', multiple: 'multipleDays', first_half: 'firstHalf', second_half: 'secondHalf', specific_days: 'specificDays' })[v] || v}`);
  usePageTitle(t('leave.myLeave'));
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [loading, setLoading] = useState(true);
  // A year switch keeps the current data on screen (dimmed) while it fetches.
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  // Monotonic request id: a slow response for a year the user already moved
  // away from must not overwrite the newer one.
  const reqIdRef = useRef(0);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const myReq = ++reqIdRef.current;
    setError('');
    setRefreshing(true);
    try {
      const res = await hrService.getMyLeaves({ year });
      if (myReq !== reqIdRef.current) return; // a newer year was picked meanwhile
      setData(res.data || null);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'your leave' }));
    } finally {
      if (myReq === reqIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [year]);

  useEffect(() => { load(); }, [load]);

  const leaveTypes = useMemo(() => data?.leave_types || [], [data]);
  const balances = useMemo(() => data?.balances || [], [data]);
  const canApply = Boolean(data?.employee) && leaveTypes.length > 0;

  const openApply = useCallback(() => {
    setForm(emptyForm());
    setFormErrors({});
    setShowForm(true);
  }, []);

  // Quick Add → "Apply Leave" lands here with ?action=create. When the form
  // can't open, say why instead of silently ignoring the click.
  useEffect(() => {
    if (loading || searchParams.get('action') !== 'create') return;
    if (canApply) {
      openApply();
    } else if (!error) {
      toast.info(!data?.employee
        ? t('leave.cantApplyNoProfile')
        : t('leave.cantApplyNoTypes'));
    }
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [loading, canApply, error, data, openApply, searchParams, setSearchParams, toast]);

  const submit = async () => {
    const errs = { ...leaveDateErrors(form) };
    if (!form.leave_type) errs.leave_type = t('leave.chooseType');
    if (!form.reason.trim()) errs.reason = t('leave.reasonPlaceholderMy');
    const fileError = leaveAttachmentError(form.attachment);
    if (fileError) errs.attachment = fileError;
    if (Object.keys(errs).length) {
      setFormErrors(errs);
      return;
    }

    setSaving(true);
    let res;
    try {
      res = await hrService.applyMyLeave({
        leave_type: form.leave_type,
        reason: form.reason.trim(),
        ...leaveDatePayload(form),
        custom_fields: form.custom_fields,
      });
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'submit', entity: 'leave request' }), ...getFieldErrors(err) });
      setSaving(false);
      return;
    }

    // The request(s) exist now — a failed file upload must not look like a failed application.
    if (form.attachment instanceof File) {
      try {
        await Promise.all(createdLeaveIds(res).map((id) => hrService.uploadMyLeaveAttachment(id, form.attachment)));
      } catch (err) {
        toast.error(t('leave.attachmentFailedMy', { message: getErrorMessage(err, { action: 'upload', entity: 'file' }) }));
      }
    }

    toast.success(res.message || t('leave.sentToHr'));
    setSaving(false);
    setShowForm(false);
    const firstDay = leaveDatePayload(form).dates?.[0] || form.start_date;
    const appliedYear = Number(String(firstDay).slice(0, 4));
    if (appliedYear && appliedYear !== year) setYear(appliedYear);
    else load();
  };

  const cancelRequest = useCallback(async (row) => {
    const ok = await confirm({
      title: t('leave.cancelTitle'),
      message: t('leave.cancelMessage', { type: row.leave_type_name || 'leave', dates: dateText(row) }),
      confirmLabel: t('leave.cancelRequest'),
      cancelLabel: t('leave.keepRequest'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await hrService.cancelMyLeave(row.id);
      toast.success(t('leave.cancelledToast'));
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'cancel', entity: 'leave request' }));
    }
  }, [confirm, load, toast, t]);

  const columns = useMemo(() => [
    { key: 'start_date', label: t('leave.leaveDate'), sortable: false, render: (_, row) => dateText(row) },
    {
      key: 'duration_type', label: t('leave.duration'), sortable: false,
      render: (v, row) => (
        <span>
          {durationLabel(v)}
          {row.days ? <span className="ms-1 text-xs text-slate-400">({row.days}d)</span> : null}
        </span>
      ),
    },
    { key: 'leave_type', label: t('leave.leaveType'), sortable: false, render: (_, row) => row.leave_type_name || row.leave_type },
    { key: 'reason', label: t('leave.reasonShort'), sortable: false, render: (v) => <span className="block max-w-[260px] truncate" title={v}>{v || '—'}</span> },
    { key: 'status', label: t('status.statusLabel'), sortable: false, render: (v) => <Badge color={STATUS_COLORS[v] || 'gray'}>{statusLabel(v)}</Badge> },
    { key: 'approver_name', label: t('leave.approvedBy'), sortable: false, render: (_, row) => <LeaveApprover leave={row} /> },
    { key: 'created_at', label: t('leave.requested'), sortable: false, render: (v) => (v ? formatDate(v) : '—') },
  ], [t]);

  const downloadAttachment = useCallback(async (row) => {
    try {
      await hrService.downloadMyLeaveAttachment(row.id, leaveAttachmentFilename(row));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: 'the file' }));
    }
  }, [toast]);

  const actions = useMemo(() => [
    { label: t('leave.cancelRequest'), variant: 'danger', onClick: cancelRequest, hidden: (row) => row.status !== 'pending' },
    {
      label: t('leave.downloadFile'),
      onClick: downloadAttachment,
      hidden: (row) => !row.attachment,
    },
  ], [cancelRequest, downloadAttachment, t]);

  // Always offer the selected year (applying for e.g. 2028 jumps there).
  const yearOptions = [...new Set([currentYear - 1, currentYear, currentYear + 1, year])]
    .sort((a, b) => a - b)
    .map((y) => ({ value: String(y), label: String(y) }));
  const headerActions = (
    <>
      <Select
        id="my-leave-year"
        value={String(year)}
        onChange={(e) => setYear(Number(e.target.value))}
        options={yearOptions}
        searchable={false}
        className="w-24"
      />
      <Button onClick={openApply} disabled={!canApply}>+ {t('leave.apply')}</Button>
    </>
  );

  if (loading) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PageHeader title={t('leave.myLeave')} />
        <LoadingState message={tc('actions.loading')} className="py-12" spinnerClassName="h-8 w-8" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PageHeader title={t('leave.myLeave')} />
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PageHeader title={t('leave.myLeave')} />
        <EmptyState
          title={t('leave.noProfile')}
          description={t('leave.noProfileDescription')}
        />
      </div>
    );
  }

  const balanceFor = (slug) => balances.find((b) => b.leave_type === slug);
  const leaveTypeOptions = [
    { value: '', label: '--' },
    ...leaveTypes.map((leaveType) => {
      const b = balanceFor(leaveType.slug);
      const left = b && b.remaining_days !== null ? ` ${t('leave.leftSuffix', { count: Number(b.remaining_days || 0) })}` : '';
      return { value: leaveType.slug, label: `${leaveType.name}${left}` };
    }),
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col space-y-4">
      <PageHeader title={t('leave.myLeave')} actions={headerActions} />

      {/* Balance per leave type for the selected year */}
      <section
        className={`rounded-lg border border-slate-200 bg-white p-4 transition-opacity ${refreshing ? 'pointer-events-none opacity-60' : ''}`}
        aria-busy={refreshing}
      >
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-800">{t('leave.balanceYear', { year })}</h2>
          <p className="text-xs text-slate-500">
            {leaveTypes.length
              ? t('leave.balanceNote')
              : t('leave.cannotApply')}
          </p>
        </div>
        {balances.length > 0 ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {balances.map((b) => (
              <div key={b.leave_type} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-slate-700">{b.name}</span>
                  <Badge color={b.is_paid ? 'green' : 'gray'}>{b.is_paid ? t('status.paid') : t('status.unpaid')}</Badge>
                </div>
                {b.total_days === null ? (
                  <>
                    <div className="mt-1 text-2xl font-semibold text-slate-900">
                      {num(b.used_days)}
                      <span className="ms-1 text-sm font-normal text-slate-500">{t('leave.daysTaken', { count: Number(b.used_days || 0) })}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {t('leave.noLimitSet')}{b.pending_days ? t('leave.pendingInline', { count: Number(b.pending_days || 0) }) : ''}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mt-1 text-2xl font-semibold text-slate-900">
                      {num(b.remaining_days)}
                      <span className="ms-1 text-sm font-normal text-slate-500">{t('leave.ofTotalLeft', { total: num(b.total_days) })}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-primary-600"
                        style={{ width: `${Math.min(100, (Number(b.used_days) / Math.max(Number(b.total_days), 1)) * 100)}%` }}
                      />
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {t('leave.usedLabel', { count: dayCount(b.used_days) })}{b.pending_days ? t('leave.pendingInline', { count: Number(b.pending_days || 0) }) : ''}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* The employee's own requests */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-800">{t('leave.myRequests')}</h2>
          <p className="text-xs text-slate-500">{t('leave.notificationNote')}</p>
        </div>
        <DataTable
          columns={columns}
          data={data.items || []}
          refreshing={refreshing}
          actions={actions}
          moduleLabel={t('leave.requestsTitle')}
          emptyMessage={t('leave.noRequestsInYear', { year })}
          hideToolbar
        />
      </section>

      <Modal
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        title={t('leave.apply')}
        placement="right"
        footer={(
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowForm(false)}>{tc('actions.cancel')}</Button>
            <Button onClick={submit} disabled={saving}>{saving ? tc('actions.loading') : t('leave.sendRequest')}</Button>
          </div>
        )}
      >
        <div className="space-y-4">
          {formErrors.general ? (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{formErrors.general}</p>
          ) : null}
          <p className="rounded-md bg-primary-50 px-3 py-2 text-xs text-primary-700">
            {t('leave.formNote')}
          </p>
          <Select
            label={`${t('leave.leaveType')} *`}
            id="my-leave-type"
            value={form.leave_type}
            onChange={(e) => setForm((f) => ({ ...f, leave_type: e.target.value }))}
            error={formErrors.leave_type}
            options={leaveTypeOptions}
          />
          <LeaveDurationFields form={form} setForm={setForm} errors={formErrors} setErrors={setFormErrors} idPrefix="my-leave" />
          <Textarea
            label={`${t('leave.reason')} *`}
            id="my-leave-reason"
            rows={3}
            value={form.reason}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            placeholder={t('leave.reasonPlaceholderExample')}
            error={formErrors.reason}
          />
          <div>
            <label htmlFor="my-leave-attachment" className="mb-1 block text-sm font-medium text-slate-900">{t('leave.addFile')}</label>
            <input
              id="my-leave-attachment"
              type="file"
              accept={LEAVE_ATTACHMENT_ACCEPT}
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setForm((f) => ({ ...f, attachment: file }));
                setFormErrors((errs) => ({ ...errs, attachment: leaveAttachmentError(file) || undefined }));
              }}
              className="block w-full text-sm text-slate-700 file:me-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:text-slate-700 hover:file:bg-slate-200"
            />
            {formErrors.attachment ? (
              <p className="mt-1 text-xs text-red-600">{formErrors.attachment}</p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">{t('leave.attachmentOptionalCert', { mb: LEAVE_ATTACHMENT_MAX_MB })}</p>
            )}
          </div>
          <DynamicFormFields entityType="leave_request" values={form} onChange={setForm} errors={formErrors} customOnly />
        </div>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
}
