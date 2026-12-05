import { useState, useEffect, useCallback, useRef } from 'react';
import { RecordsView, Button, Input, Select, Modal } from '../../../components';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../../utils/formatters';
import hrService from '../../../services/hrService';
import useBulkRecordActions from '../../../hooks/useBulkRecordActions';
import useDebouncedValue from '../../../hooks/useDebouncedValue';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';

const initialForm = { name: '', parent_id: '' };

export default function DepartmentList() {
  const { t } = useTranslation('hr');
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [departments, setDepartments] = useState([]);
  const [selectedRows, setSelectedRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchDepartments = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy, sort_order: sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      const res = await hrService.getDepartments(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setDepartments(res.data?.items || []);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'departments' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, sortBy, sortOrder, pagination.per_page]);

  // Records fetch. fetchDepartments already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchDepartments(1); }, [fetchDepartments]);

  const openCreate = () => {
    setEditing(null);
    setForm(initialForm);
    setFormErrors({});
    setShowModal(true);
  };

  const openEdit = (dept) => {
    setEditing(dept);
    setForm({ name: dept.name, parent_id: dept.parent_id || '' });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSave = async () => {
    const errors = {};
    if (!form.name.trim()) errors.name = t('validation.nameRequired');
    if (Object.keys(errors).length) {
      setFormErrors(errors);
      return;
    }
    setSaving(true);
    try {
      const payload = { name: form.name, parent_id: form.parent_id || null };
      if (editing) {
        await hrService.updateDepartment(editing.id, payload);
      } else {
        await hrService.createDepartment(payload);
      }
      setShowModal(false);
      fetchDepartments(pagination.current_page);
    } catch (err) {
      setFormErrors({ name: getErrorMessage(err, { action: 'save', entity: 'department' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    const ok = await confirm({
      title: t('departments.deleteTitle'),
      message: t('departments.deleteMessage', { name: `"${row.name}"` }),
      confirmLabel: t('misc.yesDelete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await hrService.deleteDepartment(row.id);
      fetchDepartments(pagination.current_page);
    } catch (err) {
      // Surface the failure (e.g. 422 when employees are still assigned) without
      // wiping the list — keep the data on screen and show the message inline.
      setDeleteError(getErrorMessage(err, { action: 'delete', entity: 'department' }));
    }
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchDepartments(pagination.current_page),
    remove: (id) => hrService.deleteDepartment(id),
    entityLabel: 'departments',
    confirm,
    toast,
  });

  const bulkActions = [
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  const parentOptions = [
    { value: '', label: '--' },
    ...departments
      .filter((d) => d.id !== editing?.id)
      .map((d) => ({ value: d.id, label: d.name })),
  ];

  const columns = [
    { key: 'name', label: t('fields.name') },
    {
      key: 'parent',
      label: t('departments.parent'),
      render: (_, row) => row.parent?.name || '—',
      sortable: false,
    },
    {
      key: 'employees_count',
      label: t('misc.employeesCount'),
      render: (val) => val ?? 0,
    },
    {
      key: 'created_at',
      label: t('misc.createdAt'),
      render: (value) => formatDate(value),
    },
  ];

  const actions = [
    { label: t('common:actions.edit'), onClick: (row) => openEdit(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) },
  ];

  const metrics = [
    { label: t('departments.totalDepartments'), value: pagination.total },
    { label: t('departments.withParent'), value: departments.filter((d) => d.parent?.name).length },
    { label: t('departments.withoutEmployees'), value: departments.filter((d) => !d.employees_count).length },
  ];

  const availableFields = [
    { key: 'name', label: t('fields.name') },
    { key: 'parent', label: t('departments.parent') },
    { key: 'employees_count', label: t('misc.employeesCount') },
    { key: 'created_at', label: t('misc.createdAt') },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('departments.title')}
        storageKey="hr-departments"
        primaryAction={{ label: t('departments.add'), onClick: openCreate }}
        columns={columns}
        data={departments}
        loading={loading}
        error={error}
        onRetry={() => fetchDepartments(pagination.current_page, pagination.per_page)}
        emptyMessage={t('departments.noDepartments')}
        pagination={pagination}
        onPageChange={(page) => fetchDepartments(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('departments.searchPlaceholder')}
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

      {/* Create/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? t('departments.edit') : t('departments.add')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? t('common:actions.loading') : t('misc.saveChanges')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label={`${t('fields.name')} *`}
            id="dept-name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={formErrors.name}
            placeholder={t('departments.namePlaceholder')}
          />
          <Select
            label={t('departments.parent')}
            id="dept-parent"
            value={form.parent_id}
            onChange={(e) => setForm({ ...form, parent_id: e.target.value })}
            options={parentOptions}
          />
        </div>
      </Modal>

      {/* Delete Confirmation (shared ConfirmDialog) */}
      <ConfirmDialogEl />

      {/* Delete failure — surfaced inline without wiping the list */}
      <Modal
        isOpen={!!deleteError}
        onClose={() => setDeleteError(null)}
        title={t('departments.unableToDeleteTitle')}
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setDeleteError(null)}>{t('common:actions.close')}</Button>
          </div>
        }
      >
        <p className="text-slate-600">{deleteError}</p>
      </Modal>
    </div>
  );
}
