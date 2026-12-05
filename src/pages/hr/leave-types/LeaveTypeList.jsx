import { useState, useEffect, useCallback } from 'react';
import { RecordsView, Button, Input, Select, Badge, Modal, Checkbox, Textarea } from '../../../components';
import ConfirmDialog, { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import useBulkRecordActions from '../../../hooks/useBulkRecordActions';
import hrService from '../../../services/hrService';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';

const initialForm = {
  name: '',
  is_paid: true,
  max_days_per_year: '',
  carry_forward: false,
  description: '',
  is_active: true,
};

export default function LeaveTypeList() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (search) params.search = search;
      const res = await hrService.getLeaveTypes(params);
      setItems(res.data?.items || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'leave types' }));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => fetchData(), 250);
    return () => clearTimeout(timer);
  }, [fetchData]);

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchData(),
    remove: (id) => hrService.deleteLeaveType(id),
    entityLabel: 'leave types',
    confirm,
    toast,
  });
  const bulkActions = [{ label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  const openCreate = () => {
    setEditing(null);
    setForm(initialForm);
    setFormErrors({});
    setShowModal(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      name: row.name || '',
      is_paid: !!row.is_paid,
      max_days_per_year: row.max_days_per_year ?? '',
      carry_forward: !!row.carry_forward,
      description: row.description || '',
      is_active: row.is_active !== false,
    });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSave = async () => {
    const errors = {};
    if (!form.name.trim()) errors.name = t('leaveTypes.nameRequired');
    if (form.max_days_per_year !== '' && Number.isNaN(Number(form.max_days_per_year))) {
      errors.max_days_per_year = t('leaveTypes.mustBeNumber');
    }
    if (Object.keys(errors).length) {
      setFormErrors(errors);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        is_paid: !!form.is_paid,
        carry_forward: !!form.carry_forward,
        is_active: !!form.is_active,
        description: form.description || null,
        max_days_per_year: form.max_days_per_year === '' ? null : Number(form.max_days_per_year),
      };
      if (editing) {
        await hrService.updateLeaveType(editing.id, payload);
      } else {
        await hrService.createLeaveType(payload);
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      setFormErrors({ name: getErrorMessage(err, { action: 'save', entity: 'leave type' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      setSaving(true);
      await hrService.deleteLeaveType(deleteTarget.id);
      setShowDeleteModal(false);
      setDeleteTarget(null);
      fetchData();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'delete', entity: 'leave type' }));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'name', label: t('leaveTypes.nameLabel').replace(' *', '') },
    {
      key: 'is_paid',
      label: t('status.paid'),
      render: (val) => val
        ? <Badge color="green">{t('status.paid')}</Badge>
        : <Badge color="gray">{t('status.unpaid')}</Badge>,
      sortable: false,
    },
    {
      key: 'max_days_per_year',
      label: t('leaveTypes.maxDaysPerYear'),
      render: (val) => val ?? '—',
    },
    {
      key: 'carry_forward',
      label: t('leaveTypes.carryForward'),
      render: (val) => val ? t('status.yes') : t('status.no'),
      sortable: false,
    },
    {
      key: 'is_active',
      label: t('status.statusLabel'),
      render: (val) => val
        ? <Badge color="green">{t('status.active')}</Badge>
        : <Badge color="gray">{t('status.inactive')}</Badge>,
      sortable: false,
    },
  ];

  const actions = [
    { label: tc('actions.edit'), onClick: (row) => openEdit(row) },
    {
      label: tc('actions.delete'),
      variant: 'danger',
      onClick: (row) => { setDeleteTarget(row); setShowDeleteModal(true); },
    },
  ];

  const metrics = [
    { label: t('leaveTypes.totalTypes'), value: items.length },
    { label: t('status.paid'), value: items.filter((i) => i.is_paid).length },
    { label: t('status.active'), value: items.filter((i) => i.is_active).length },
  ];

  const availableFields = columns.map((c) => ({ key: c.key, label: c.label }));

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('leaveTypes.title')}
        storageKey="hr-leave-types"
        primaryAction={{ label: t('leaveTypes.add'), onClick: openCreate }}
        columns={columns}
        data={items}
        loading={loading}
        error={error}
        onRetry={fetchData}
        emptyMessage={t('leaveTypes.empty')}
        pagination={pagination}
        onPageChange={() => {}}
        onPerPageChange={() => {}}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('leaveTypes.searchPlaceholder')}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        availableFields={availableFields}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
      />

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? t('leaveTypes.edit') : t('leaveTypes.addTitle')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{tc('actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? tc('actions.loading') : tc('actions.save')}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label={t('leaveTypes.nameLabel')}
            id="lt-name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={formErrors.name}
            placeholder={t('leaveTypes.namePlaceholder')}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={t('leaveTypes.maxDaysLabel')}
              id="lt-max-days"
              type="number"
              min="0"
              value={form.max_days_per_year}
              onChange={(e) => setForm({ ...form, max_days_per_year: e.target.value })}
              error={formErrors.max_days_per_year}
              placeholder="20"
            />
            <Select
              label={t('status.statusLabel')}
              id="lt-status"
              value={form.is_active ? '1' : '0'}
              onChange={(e) => setForm({ ...form, is_active: e.target.value === '1' })}
              options={[
                { value: '1', label: t('status.active') },
                { value: '0', label: t('status.inactive') },
              ]}
            />
          </div>
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                checked={form.is_paid}
                onChange={(e) => setForm({ ...form, is_paid: e.target.checked })}
              />
              {t('leave.paidLeave')}
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                checked={form.carry_forward}
                onChange={(e) => setForm({ ...form, carry_forward: e.target.checked })}
              />
              {t('leaveTypes.allowCarryForward')}
            </label>
          </div>
          <Textarea
            label={t('leaveTypes.description')}
            id="lt-desc"
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder={t('leaveTypes.descriptionPlaceholder')}
          />
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={showDeleteModal}
        variant="danger"
        title={t('leaveTypes.deleteTitle')}
        message={t('leaveTypes.deleteMessage', { name: deleteTarget?.name || t('leaveTypes.deleteFallbackName') })}
        confirmLabel={t('shared.yesDelete')}
        cancelLabel={tc('actions.cancel')}
        onConfirm={handleDelete}
        onCancel={() => { setShowDeleteModal(false); setDeleteTarget(null); }}
      />

      <ConfirmDialogEl />
    </div>
  );
}
