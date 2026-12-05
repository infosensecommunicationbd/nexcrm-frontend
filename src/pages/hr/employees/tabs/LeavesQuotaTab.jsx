import { useState, useEffect, useCallback } from 'react';
import Card from '../../../../components/ui/Card';
import Button from '../../../../components/ui/Button';
import Modal from '../../../../components/ui/Modal';
import Input from '../../../../components/ui/Input';
import Select from '../../../../components/ui/Select';
import Textarea from '../../../../components/ui/Textarea';
import ConfirmDialog from '../../../../components/ui/ConfirmDialog';
import Tooltip from '../../../../components/ui/Tooltip';
import { DataTable } from '../../../../components/table';
import hrService from '../../../../services/hrService';
import usePagePermissions from '../../../../hooks/usePagePermissions';
import { useToast } from '../../../../components/ui/Toast';
import { getErrorMessage, getFieldErrors } from '../../../../utils/apiError';
import { useTranslation } from 'react-i18next';

export default function LeavesQuotaTab({ employee }) {
  const { t } = useTranslation('hr');
  const { canCreate, canDelete } = usePagePermissions();
  const toast = useToast();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [items, setItems] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ leave_type: '', total_days: '', notes: '' });
  const [lockType, setLockType] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Open the modal blank (Add), or prefilled from a row (Set override / Edit).
  const openAdd = () => {
    setForm({ leave_type: '', total_days: '', notes: '' });
    setFormErrors({});
    setLockType(false);
    setShowModal(true);
  };
  const openQuota = (q) => {
    setForm({ leave_type: q.leave_type, total_days: String(q.total_days ?? ''), notes: q.notes || '' });
    setFormErrors({});
    setLockType(true);
    setShowModal(true);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await hrService.getEmployeeLeaveQuotas(employee.id, year);
      setItems(res.data?.items || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('leavesQuota.entityName') }));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [employee.id, year]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    hrService
      .getLeaveTypes({ active: 1 })
      .then((res) => setLeaveTypes(res.data?.items || []))
      .catch((e) => { console.error('Failed to load leave types', e); });
  }, []);

  const handleSave = async () => {
    const errors = {};
    if (!form.leave_type) errors.leave_type = t('validation.chooseLeaveType');
    if (form.total_days === '' || Number.isNaN(parseFloat(form.total_days))) errors.total_days = t('validation.enterTotalDays');
    if (Object.keys(errors).length) {
      setFormErrors(errors);
      return;
    }
    setFormErrors({});
    setSaving(true);
    try {
      // used_days is system-derived (owned by the leave approval/cancel flow);
      // admins set only total_days here.
      await hrService.saveEmployeeLeaveQuota(employee.id, {
        leave_type: form.leave_type,
        year,
        total_days: parseFloat(form.total_days),
        notes: form.notes || null,
      });
      setShowModal(false);
      setForm({ leave_type: '', total_days: '', notes: '' });
      toast.success(t('leavesQuota.saved'));
      fetchData();
    } catch (err) {
      // Modal stays open with the reason inline.
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: t('leavesQuota.entityOne') }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await hrService.deleteEmployeeLeaveQuota(employee.id, deleteTarget.id);
      toast.success(t('leavesQuota.deleted'));
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: t('leavesQuota.entityOne') }));
    } finally {
      setDeleteTarget(null);
    }
  };

  const typeBySlug = Object.fromEntries(leaveTypes.map((lt) => [lt.slug, lt]));
  const availableLeaveTypeOptions = [
    { value: '', label: '--' },
    ...leaveTypes.map((t) => ({ value: t.slug, label: t.name })),
  ];
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1].map((y) => ({ value: y, label: String(y) }));

  const remainingOf = (q) => Math.max(0, (parseFloat(q.total_days) || 0) - (parseFloat(q.used_days) || 0));

  // Faded styling for "virtual" rows (effective defaults not yet materialized).
  const muted = (q, node) => <span className={q.is_virtual ? 'text-slate-400' : ''}>{node}</span>;

  const SOURCE_BADGE = {
    override: { label: t('options.custom'), cls: 'bg-primary-50 text-primary-700' },
    group: { label: t('options.group'), cls: 'bg-violet-50 text-violet-700' },
    designation: { label: t('fields.designation'), cls: 'bg-orange-50 text-orange-700' },
    global: { label: t('options.default'), cls: 'bg-slate-100 text-slate-600' },
  };

  const columns = [
    { key: 'leave_type', label: t('fields.leaveType'), sortable: false, render: (v, q) => muted(q, typeBySlug[v]?.name || v) },
    {
      key: 'source', label: t('fields.source'), sortable: false,
      render: (_, q) => {
        const b = SOURCE_BADGE[q.source] || SOURCE_BADGE.global;
        return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${b.cls}`}>{b.label}</span>;
      },
    },
    { key: 'total_days', label: t('leavesQuota.totalAllocated'), sortable: false, render: (v, q) => muted(q, parseFloat(v) || 0) },
    { key: 'used_days', label: t('leavesQuota.used'), sortable: false, render: (v, q) => muted(q, parseFloat(v) || 0) },
    { key: 'remaining', label: t('leavesQuota.remaining'), sortable: false, render: (_, q) => muted(q, remainingOf(q)) },
    { key: 'carry_forward', label: t('leavesQuota.carryForward'), sortable: false, render: (_, q) => muted(q, typeBySlug[q.leave_type]?.carry_forward ? t('common:actions.yes') : t('common:actions.no')) },
    {
      key: 'progress', label: t('leavesQuota.progress'), sortable: false,
      render: (_, q) => {
        const total = parseFloat(q.total_days) || 0;
        const used = parseFloat(q.used_days) || 0;
        const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
        return <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100"><div className={`h-full transition-all ${q.is_virtual ? 'bg-slate-300' : 'bg-primary-500'}`} style={{ width: `${pct}%` }} /></div>;
      },
    },
  ];

  const actions = [];
  if (canCreate) {
    actions.push({ label: t('leavesQuota.setOverride'), onClick: openQuota, hidden: (q) => !q.is_virtual });
    actions.push({ label: t('common:actions.edit'), onClick: openQuota, hidden: (q) => q.is_virtual });
  }
  if (canDelete) {
    actions.push({ label: t('common:actions.delete'), variant: 'danger', onClick: (q) => setDeleteTarget(q), hidden: (q) => q.is_virtual });
  }

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{t('leavesQuota.title')}</h3>
          <p className="text-xs text-slate-500">{t('leavesQuota.subtitle')}</p>
        </div>
        <div className="flex items-end gap-3">
          <Tooltip title={t('leavesQuota.filterByYear')} description={t('leavesQuota.filterByYearHint')}>
            <span className="inline-flex">
              <Select
                id="quota-year"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                options={yearOptions}
              />
            </span>
          </Tooltip>
          {canCreate && (
            <Tooltip title={t('leavesQuota.addQuota')} description={t('leavesQuota.addQuotaHint')}>
              <span className="inline-flex"><Button onClick={openAdd}>+ {t('leavesQuota.addQuota')}</Button></span>
            </Tooltip>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
        <DataTable
          columns={columns}
          data={items}
          loading={loading}
          actions={actions}
          emptyMessage={t('leavesQuota.noQuotas', { year })}
          hideToolbar
        />
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={t('leavesQuota.quotaTitle', { type: lockType ? t('leavesQuota.setQuotaTitle') : t('leavesQuota.addQuotaTitle'), year })}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.saving') : t('common:actions.save')}</Button>
          </div>
        }
      >
        <div className="space-y-3">
          {formErrors.general ? (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{formErrors.general}</p>
          ) : null}
          <Select
            label={t('fields.leaveType')}
            id="quota-leave-type"
            required
            disabled={lockType}
            value={form.leave_type}
            onChange={(e) => setForm((f) => ({ ...f, leave_type: e.target.value }))}
            options={availableLeaveTypeOptions}
            error={formErrors.leave_type}
          />
          <Input
            label={t('fields.totalDays')}
            id="quota-total"
            required
            type="number"
            step="0.5"
            value={form.total_days}
            onChange={(e) => setForm((f) => ({ ...f, total_days: e.target.value }))}
            error={formErrors.total_days}
          />
          <p className="text-xs text-slate-500">{t('leavesQuota.usedDerivedNote')}</p>
          <Textarea
            label={t('fields.notes')}
            id="quota-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          />
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title={t('leavesQuota.deleteTitle')}
        message={deleteTarget ? t('leavesQuota.deleteMessage', { type: typeBySlug[deleteTarget.leave_type]?.name || deleteTarget.leave_type, year }) : ''}
        confirmLabel={t('common:actions.delete')}
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Card>
  );
}
