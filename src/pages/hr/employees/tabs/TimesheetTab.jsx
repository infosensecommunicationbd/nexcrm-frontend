import { useState, useEffect } from 'react';
import Card from '../../../../components/ui/Card';
import Button from '../../../../components/ui/Button';
import Modal from '../../../../components/ui/Modal';
import Input from '../../../../components/ui/Input';
import Textarea from '../../../../components/ui/Textarea';
import ConfirmDialog from '../../../../components/ui/ConfirmDialog';
import Tooltip from '../../../../components/ui/Tooltip';
import { DataTable } from '../../../../components/table';
import hrService from '../../../../services/hrService';
import usePagePermissions from '../../../../hooks/usePagePermissions';
import { todayInput } from '../../../../utils/formatters';
import { getErrorMessage } from '../../../../utils/apiError';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';

const buildColumns = () => [
  { key: 'work_date', label: i18n.t('hr:fields.date'), sortable: false },
  { key: 'hours', label: i18n.t('hr:fields.hours'), sortable: false },
  { key: 'project', label: i18n.t('hr:fields.project'), sortable: false, render: (_, row) => row.project?.name || '—' },
  { key: 'description', label: i18n.t('hr:fields.description'), sortable: false, render: (v) => v || '—' },
];

const EMPTY = { work_date: todayInput(), hours: '', description: '' };

export default function TimesheetTab({ employee }) {
  const { t } = useTranslation('hr');
  const columns = buildColumns();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [items, setItems] = useState([]);
  const [totalHours, setTotalHours] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await hrService.getEmployeeTimesheets(employee.id);
      setItems(res.data?.items || []);
      setTotalHours(res.data?.total_hours || 0);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('timesheetTab.title').toLowerCase() }));
      setItems([]);
      setTotalHours(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); /* eslint-disable-next-line */ }, [employee.id]);

  const openCreate = () => { setEditing(null); setForm(EMPTY); setShowModal(true); };
  const openEdit = (t) => {
    setEditing(t);
    setForm({
      work_date: t.work_date || EMPTY.work_date,
      hours: t.hours ?? '',
      description: t.description || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.work_date || !form.hours) return;
    setSaving(true);
    try {
      const payload = {
        work_date: form.work_date,
        hours: parseFloat(form.hours),
        description: form.description,
      };
      if (editing) {
        await hrService.updateEmployeeTimesheet(employee.id, editing.id, payload);
      } else {
        await hrService.createEmployeeTimesheet(employee.id, payload);
      }
      setShowModal(false);
      setForm(EMPTY);
      setEditing(null);
      fetchData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await hrService.deleteEmployeeTimesheet(employee.id, deleteTarget.id);
    setDeleteTarget(null);
    fetchData();
  };

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{t('timesheetTab.title')}</h3>
          <p className="text-xs text-slate-500">{t('timesheetTab.totalHours')} <span className="font-semibold text-slate-900">{totalHours}</span></p>
        </div>
        {canCreate && (
          <Tooltip title={t('timesheetTab.logTime')} description={t('timesheetTab.logTimeHint')}>
            <span className="inline-flex"><Button onClick={openCreate}>+ {t('timesheetTab.logTime')}</Button></span>
          </Tooltip>
        )}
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
          actions={[
            ...(canEdit ? [{ label: t('common:actions.edit'), onClick: (row) => openEdit(row) }] : []),
            ...(canDelete ? [{ label: t('common:actions.delete'), variant: 'danger', onClick: (row) => setDeleteTarget(row) }] : []),
          ]}
          emptyMessage={t('timesheetTab.empty', { action: `"${t('timesheetTab.logTime')}"` })}
          hideToolbar
        />
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? t('timesheetTab.editTitle') : t('timesheetTab.logTime')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.saving') : t('common:actions.save')}</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input label={t('fields.date')} type="date" value={form.work_date} onChange={(e) => setForm((f) => ({ ...f, work_date: e.target.value }))} />
          <Input label={t('fields.hours')} type="number" step="0.25" value={form.hours} onChange={(e) => setForm((f) => ({ ...f, hours: e.target.value }))} />
          <Textarea
            label={t('fields.description')}
            id="timesheet-description"
            rows={3}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title={t('timesheetTab.deleteTitle')}
        message={t('timesheetTab.deleteMessage')}
        confirmLabel={t('common:actions.delete')}
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Card>
  );
}
