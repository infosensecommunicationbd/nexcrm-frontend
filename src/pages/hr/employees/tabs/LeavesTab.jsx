import { useState, useEffect, useCallback } from 'react';
import Card from '../../../../components/ui/Card';
import Badge from '../../../../components/ui/Badge';
import Button from '../../../../components/ui/Button';
import Input from '../../../../components/ui/Input';
import Textarea from '../../../../components/ui/Textarea';
import Select from '../../../../components/ui/Select';
import Modal from '../../../../components/ui/Modal';
import { useConfirm } from '../../../../components/ui/ConfirmDialog';
import { useToast } from '../../../../components/ui/Toast';
import DateRangePicker from '../../../../components/ui/DateRangePicker';
import Tooltip from '../../../../components/ui/Tooltip';
import { DataTable } from '../../../../components/table';
import { formatDate } from '../../../../utils/formatters';
import hrService from '../../../../services/hrService';
import { getErrorMessage, getFieldErrors } from '../../../../utils/apiError';
import LeaveDurationFields from '../../../../components/hr/LeaveDurationFields';
import LeaveApprover from '../../../../components/hr/LeaveApprover';
import DynamicFormFields from '../../../../components/custom-fields/DynamicFormFields';
import usePagePermissions from '../../../../hooks/usePagePermissions';
import { createdLeaveIds, leaveDateErrors, leaveDatePayload } from '../../../../utils/leaveDates';
import { runWithLeaveForce } from '../../../../utils/leaveForce';
import {
  LEAVE_ATTACHMENT_ACCEPT, LEAVE_ATTACHMENT_MAX_MB, leaveAttachmentError, leaveAttachmentFilename,
} from '../../../../utils/leaveAttachment';
import { useTranslation } from 'react-i18next';

const statusColors = { pending: 'yellow', approved: 'green', rejected: 'red', cancelled: 'gray' };
const STATUS_KEYS = { pending: 'status.pending', approved: 'status.approved', rejected: 'status.rejected', cancelled: 'status.cancelled' };
const DURATION_KEYS = { full_day: 'options.fullDay', multiple: 'options.multiple', first_half: 'options.firstHalf', second_half: 'options.secondHalf' };

const initialForm = {
  leave_type: '',
  status: 'pending',
  duration_type: 'full_day',
  start_date: '',
  end_date: '',
  dates: [],
  reason: '',
  attachment: null,
  custom_fields: {},
};

export default function LeavesTab({ employee }) {
  const { t } = useTranslation('hr');
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  // Same gating as HR → Leaves (approve/reject needs edit or create).
  const { canCreate, canEdit, canDelete } = usePagePermissions('hr-leaves');
  const canApprove = canEdit || canCreate;
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 15, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [filters, setFilters] = useState({ search: '', status: '', leave_type: '', date_from: '', date_to: '' });

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const fetchLeaves = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = {
        employee_id: employee.id,
        page,
        per_page: pagination.per_page,
      };
      if (filters.search) params.search = filters.search;
      if (filters.status) params.status = filters.status;
      if (filters.leave_type) params.leave_type = filters.leave_type;
      if (filters.date_from) params.date_from = filters.date_from;
      if (filters.date_to) params.date_to = filters.date_to;

      const res = await hrService.getLeaveRequests(params);
      setItems(res.data?.items || []);
      if (res.data?.pagination) setPagination(res.data.pagination);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('leaves.title').toLowerCase() }));
    } finally {
      setLoading(false);
    }
  }, [employee.id, filters, pagination.per_page]);

  useEffect(() => {
    hrService
      .getLeaveTypes({ active: 1 })
      .then((res) => setLeaveTypes(res.data?.items || []))
      .catch((e) => { console.error('Failed to load leave types', e); });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => fetchLeaves(1), 300);
    return () => clearTimeout(timer);
  }, [fetchLeaves]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...initialForm });
    setFormErrors({});
    setShowModal(true);
  };

  const openEdit = (leave) => {
    setEditing(leave);
    setForm({
      leave_type: leave.leave_type || '',
      status: leave.status || 'pending',
      duration_type: leave.duration_type || 'full_day',
      start_date: leave.start_date || '',
      end_date: leave.end_date || '',
      dates: [],
      reason: leave.reason || '',
      attachment: null,
      custom_fields: leave.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSave = async () => {
    const errors = leaveDateErrors(form);
    if (!form.leave_type) errors.leave_type = t('validation.required');
    if (!form.reason.trim()) errors.reason = t('validation.required');
    const fileError = leaveAttachmentError(form.attachment);
    if (fileError) errors.attachment = fileError;
    if (Object.keys(errors).length) {
      setFormErrors(errors);
      return;
    }

    const payload = {
      employee_id: employee.id,
      leave_type: form.leave_type,
      status: form.status,
      ...leaveDatePayload(form),
      reason: form.reason,
      custom_fields: form.custom_fields,
    };

    // Save first. A balance/overlap refusal can be overridden ("Save Anyway").
    setSaving(true);
    let savedIds;
    try {
      const res = await runWithLeaveForce(
        (force) => {
          const body = force ? { ...payload, force: true } : payload;
          return editing ? hrService.updateLeaveRequest(editing.id, body) : hrService.createLeaveRequest(body);
        },
        { confirm, title: t('leaves.saveAnywayTitle'), confirmLabel: t('leaves.saveAnyway'), rethrowOnDecline: true },
      );
      // Specific Days creates one request per run of consecutive days.
      savedIds = editing ? [editing.id] : createdLeaveIds(res);
    } catch (err) {
      setFormErrors({ reason: getErrorMessage(err, { action: 'save', entity: t('leaves.entityName') }), ...getFieldErrors(err) });
      setSaving(false);
      return;
    }

    setSaving(false);
    setShowModal(false);
    toast.success(editing
      ? t('leaves.requestUpdated')
      : (savedIds.length > 1 ? t('leaves.requestsCreated', { count: savedIds.length }) : t('leaves.requestCreated')));
    fetchLeaves(pagination.current_page);

    // The leave exists now — a failed upload must not look like (or invite a
    // retry of) a failed save, which would duplicate the request.
    if (form.attachment instanceof File && savedIds.length) {
      try {
        await Promise.all(savedIds.map((id) => hrService.uploadLeaveAttachment(id, form.attachment)));
        fetchLeaves(pagination.current_page);
      } catch (err) {
        toast.error(t('leaves.attachFailed', { error: getErrorMessage(err) }));
      }
    }
  };

  const downloadAttachment = async (leave) => {
    try {
      await hrService.downloadLeaveAttachment(leave.id, leaveAttachmentFilename(leave));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: t('leaves.theFile') }));
    }
  };

  const leaveSummary = (leave) => {
    const type = leave.leave_type_name || leave.leave_type || t('leaves.leaveWord');
    const dates = leave.end_date && leave.end_date !== leave.start_date
      ? `${formatDate(leave.start_date)} → ${formatDate(leave.end_date)}`
      : formatDate(leave.start_date);
    return t('leaves.requestSummary', { type, dates });
  };

  const handleApprove = async (leave) => {
    const ok = await confirm({
      title: t('leaves.approveTitle'),
      message: t('leaves.approveMessage', { name: employee.name ? t('leaves.possessive', { name: employee.name }) : t('leaves.thisWord'), summary: leaveSummary(leave) }),
      confirmLabel: t('leaves.approve'),
      variant: 'info',
    });
    if (!ok) return;
    try {
      const res = await runWithLeaveForce(
        (force) => hrService.approveLeaveRequest(leave.id, force ? { force: true } : undefined),
        { confirm, title: t('leaves.approveAnywayTitle'), confirmLabel: t('leaves.approveAnyway') },
      );
      if (!res) return; // declined the override
      toast.success(t('leaves.approved'));
      fetchLeaves(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: t('leaves.entityName'), fallback: t('leaves.failedApprove') }));
    }
  };

  const handleReject = async (leave) => {
    const ok = await confirm({
      title: t('leaves.rejectTitle'),
      message: t('leaves.rejectMessage', { name: employee.name ? t('leaves.possessive', { name: employee.name }) : t('leaves.thisWord'), summary: leaveSummary(leave) }),
      confirmLabel: t('leaves.reject'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await hrService.rejectLeaveRequest(leave.id);
      toast.success(t('leaves.rejectedToast'));
      fetchLeaves(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: t('leaves.entityName'), fallback: t('leaves.failedReject') }));
    }
  };

  const handleDelete = async (leave) => {
    const ok = await confirm({
      title: t('leaves.deleteTitle'),
      message: (leave.leave_type_name || leave.leave_type) ? t('leaves.deleteMessageWithType', { type: leave.leave_type_name || leave.leave_type }) : t('leaves.deleteMessagePlain'),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await hrService.deleteLeaveRequest(leave.id);
      toast.success(t('leaves.deleted'));
      fetchLeaves(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: t('leaves.entityName') }));
    }
  };

  const leaveTypeOptions = [
    { value: '', label: t('leaves.allTypes') },
    ...leaveTypes.map((t) => ({ value: t.slug, label: t.name })),
  ];
  const leaveTypeFormOptions = [
    { value: '', label: '--' },
    ...leaveTypes.map((t) => ({ value: t.slug, label: t.name })),
  ];

  const paginationStart = pagination.total === 0 ? 0 : (pagination.current_page - 1) * pagination.per_page + 1;
  const paginationEnd = Math.min(pagination.current_page * pagination.per_page, pagination.total);

  const columns = [
    { key: 'leave_date', label: t('leaves.leaveDate'), sortable: false, render: (_, r) => <span>{formatDate(r.start_date)}{r.end_date && r.end_date !== r.start_date ? ` → ${formatDate(r.end_date)}` : ''}</span> },
    { key: 'duration_type', label: t('fields.duration'), sortable: false, render: (v, r) => <span>{DURATION_KEYS[v] ? t(DURATION_KEYS[v]) : v}{r.days ? <span className="ms-1 text-xs text-slate-400">{t('leaves.daysCount', { days: r.days })}</span> : null}</span> },
    { key: 'leave_type', label: t('fields.leaveType'), sortable: false, render: (_, r) => r.leave_type_name || r.leave_type },
    { key: 'is_paid', label: t('status.paid'), sortable: false, render: (v) => (v ? <Badge color="green">{t('status.paid')}</Badge> : <Badge color="gray">{t('status.unpaid')}</Badge>) },
    { key: 'status', label: t('fields.status'), sortable: false, render: (v) => <Badge color={statusColors[v] || 'gray'}>{STATUS_KEYS[v] ? t(STATUS_KEYS[v]) : v}</Badge> },
    { key: 'approver_name', label: t('fields.approvedBy'), sortable: false, render: (_, r) => <LeaveApprover leave={r} /> },
  ];

  // Same row actions as HR → Leaves: Edit/Delete inline, Approve/Reject in the
  // ⋮ menu while the request is pending.
  const actions = [
    ...(canApprove ? [
      { label: t('leaves.approve'), variant: 'success', onClick: handleApprove, hidden: (r) => r.status !== 'pending' },
      { label: t('leaves.reject'), variant: 'danger', onClick: handleReject, hidden: (r) => r.status !== 'pending' },
    ] : []),
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: openEdit }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), variant: 'danger', onClick: handleDelete }] : []),
  ];
  // Without edit rights the form opens read-only (no Save button).
  const canSave = editing ? canEdit : canCreate;

  return (
    <Card>
      {/* Header row */}
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{t('leaves.title')}</h3>
          <p className="text-xs text-slate-500">{t('leaves.subtitle')}</p>
        </div>
        {canCreate ? (
          <Tooltip title={t('leaves.newLeave')} description={t('leaves.newLeaveHint')}>
            <span className="inline-flex"><Button onClick={openCreate}>+ {t('leaves.newLeave')}</Button></span>
          </Tooltip>
        ) : null}
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-[200px] flex-1">
          <Input
            id="leave-search"
            placeholder={t('common:actions.search')}
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
          />
        </div>
        <div className="min-w-[160px]">
          <Select
            id="leave-filter-type"
            value={filters.leave_type}
            onChange={(e) => setFilters((f) => ({ ...f, leave_type: e.target.value }))}
            options={leaveTypeOptions}
          />
        </div>
        <div className="min-w-[160px]">
          <Select
            id="leave-filter-status"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
            options={[
              { value: '', label: t('misc.allStatus') },
              { value: 'pending', label: t('status.pending') },
              { value: 'approved', label: t('status.approved') },
              { value: 'rejected', label: t('status.rejected') },
              { value: 'cancelled', label: t('status.cancelled') },
            ]}
          />
        </div>
        <DateRangePicker
          value={{ from: filters.date_from, to: filters.date_to }}
          onChange={({ from, to }) => setFilters((f) => ({ ...f, date_from: from, date_to: to }))}
          placeholder={t('leaves.leaveDateRange')}
          align="left"
        />
      </div>

      {error ? (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
          <DataTable
            columns={columns}
            data={items}
            actions={actions}
            moduleLabel={t('leaves.requestsTitle')}
            loading={loading}
            emptyMessage={t('leaves.noRequestsFiltered')}
            hideToolbar
          />
        </div>
      )}

      {/* Pagination footer */}
      {pagination.total > 0 && (
        <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>{t('leaves.show')}</span>
            <Tooltip title={t('leaves.rowsPerPage')} description={t('leaves.rowsPerPageHint')}>
              <span className="inline-flex">
                <Select
                  value={String(pagination.per_page)}
                  onChange={(e) => setPagination((p) => ({ ...p, per_page: Number(e.target.value), current_page: 1 }))}
                  options={[10, 15, 25, 50].map((n) => ({ value: String(n), label: String(n) }))}
                  searchable={false}
                  className="w-20"
                />
              </span>
            </Tooltip>
            <span>{t('leaves.entries')}</span>
          </div>
          <span>{t('common:pagination.showing', { from: paginationStart, to: paginationEnd, total: pagination.total })}</span>
          <div className="flex gap-2">
            <Tooltip title={t('common:actions.previous')} description={t('leaves.previousHint')}>
              <button
                type="button"
                disabled={pagination.current_page <= 1}
                onClick={() => fetchLeaves(pagination.current_page - 1)}
                className="rounded border border-slate-200 px-2 py-1 disabled:opacity-50"
              >
                {t('common:actions.previous')}
              </button>
            </Tooltip>
            <Tooltip title={t('common:actions.next')} description={t('leaves.nextHint')}>
              <button
                type="button"
                disabled={pagination.current_page >= pagination.last_page}
                onClick={() => fetchLeaves(pagination.current_page + 1)}
                className="rounded border border-slate-200 px-2 py-1 disabled:opacity-50"
              >
                {t('common:actions.next')}
              </button>
            </Tooltip>
          </div>
        </div>
      )}

      {/* Leave form modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? t('leaves.editLeave') : t('leaves.newLeave')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{canSave ? t('common:actions.cancel') : t('common:actions.close')}</Button>
            {canSave ? (
              <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.saving') : t('common:actions.save')}</Button>
            ) : null}
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-900">{t('fields.name')}</label>
            <input
              type="text"
              value={employee.name || ''}
              readOnly
              className="block w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select
              label={`${t('fields.leaveType')} *`}
              id="form-leave-type"
              value={form.leave_type}
              onChange={(e) => setForm((f) => ({ ...f, leave_type: e.target.value }))}
              error={formErrors.leave_type}
              options={leaveTypeFormOptions}
            />
            <Select
              label={t('fields.status')}
              id="form-leave-status"
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              options={[
                { value: 'pending', label: t('status.pending') },
                { value: 'approved', label: t('status.approved') },
                { value: 'rejected', label: t('status.rejected') },
                { value: 'cancelled', label: t('status.cancelled') },
              ]}
            />
          </div>
          <LeaveDurationFields form={form} setForm={setForm} errors={formErrors} setErrors={setFormErrors} allowSpecificDays={!editing} idPrefix="form-leave" />
          <Textarea
            label={`${t('fields.reasonForAbsence')} *`}
            id="form-reason"
            rows={3}
            value={form.reason}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            placeholder={t('leaves.reasonPlaceholder')}
            error={formErrors.reason}
          />
          <div>
            <label htmlFor="form-leave-attachment" className="mb-1 block text-sm font-medium text-slate-900">{t('leaves.addFile')}</label>
            <input
              id="form-leave-attachment"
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
              <p className="mt-1 text-xs text-slate-500">{t('leaves.optionalUpTo', { mb: LEAVE_ATTACHMENT_MAX_MB })}</p>
            )}
            {editing?.attachment && !form.attachment && (
              <p className="mt-1 text-xs text-slate-500">
                {t('leaves.currentFile')}{' '}
                <button
                  type="button"
                  className="text-primary-600 underline"
                  onClick={() => downloadAttachment(editing)}
                >
                  {t('leaves.viewFile')}
                </button>
              </p>
            )}
          </div>
          <div className="mt-6">
            <DynamicFormFields entityType="leave_request" values={form} onChange={setForm} errors={formErrors || {}} customOnly />
          </div>
        </div>
      </Modal>

      <ConfirmDialogEl />
    </Card>
  );
}
