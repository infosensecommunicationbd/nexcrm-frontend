import { useState, useEffect } from 'react';
import Card from '../../../../components/ui/Card';
import Button from '../../../../components/ui/Button';
import Modal from '../../../../components/ui/Modal';
import Input from '../../../../components/ui/Input';
import Select from '../../../../components/ui/Select';
import Textarea from '../../../../components/ui/Textarea';
import LoadingState from '../../../../components/ui/LoadingState';
import EmptyState from '../../../../components/ui/EmptyState';
import Badge from '../../../../components/ui/Badge';
import ConfirmDialog from '../../../../components/ui/ConfirmDialog';
import hrService from '../../../../services/hrService';
import usePagePermissions from '../../../../hooks/usePagePermissions';
import { todayInput } from '../../../../utils/formatters';
import { getErrorMessage } from '../../../../utils/apiError';
import { useTranslation } from 'react-i18next';

const TYPE_KEYS = { increment: 'incrementsTab.salaryIncrement', promotion: 'incrementsTab.promotion' };

const EMPTY = {
  record_type: 'increment', effective_date: todayInput(),
  previous_salary: '', new_salary: '', notes: '',
};

export default function IncrementsTab({ employee }) {
  const { t } = useTranslation('hr');
  const TYPES = Object.entries(TYPE_KEYS).map(([value, key]) => ({ value, label: t(key) }));
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [items, setItems] = useState([]);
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
      const res = await hrService.getEmployeeIncrements(employee.id);
      setItems(res.data?.items || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('incrementsTab.entityName') }));
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); /* eslint-disable-next-line */ }, [employee.id]);

  const openCreate = () => { setEditing(null); setForm(EMPTY); setShowModal(true); };
  const openEdit = (r) => {
    setEditing(r);
    setForm({
      record_type: r.record_type || 'increment',
      effective_date: r.effective_date || EMPTY.effective_date,
      previous_salary: r.previous_salary ?? '',
      new_salary: r.new_salary ?? '',
      notes: r.notes || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.effective_date) return;
    setSaving(true);
    try {
      const payload = { ...form };
      if (payload.previous_salary !== '') payload.previous_salary = parseFloat(payload.previous_salary);
      if (payload.new_salary !== '') payload.new_salary = parseFloat(payload.new_salary);
      Object.keys(payload).forEach((k) => { if (payload[k] === '') payload[k] = null; });
      if (editing) {
        await hrService.updateEmployeeIncrement(employee.id, editing.id, payload);
      } else {
        await hrService.createEmployeeIncrement(employee.id, payload);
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
    await hrService.deleteEmployeeIncrement(employee.id, deleteTarget.id);
    setDeleteTarget(null);
    fetchData();
  };

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900">{t('incrementsTab.title')}</h3>
        {canCreate && <Button onClick={openCreate}>+ {t('incrementsTab.addRecord')}</Button>}
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState message={t('incrementsTab.loadingHistory')} />
      ) : !items.length ? (
        <EmptyState title={t('incrementsTab.noRecords')} description={t('incrementsTab.noRecordsHint')} />
      ) : (
        <ol className="relative space-y-4 border-s border-slate-200 ps-6">
          {items.map((r) => {
            const diff = (parseFloat(r.new_salary) || 0) - (parseFloat(r.previous_salary) || 0);
            const pct = r.previous_salary > 0 ? ((diff / r.previous_salary) * 100).toFixed(1) : null;
            return (
              <li key={r.id} className="relative">
                <span className="absolute -start-[31px] top-1 h-3 w-3 rounded-full border-2 border-white bg-primary-500 ring-2 ring-primary-200" />
                <div className="rounded-lg border border-slate-200 p-4">
                  <div className="mb-1 flex items-center gap-2">
                    <Badge color={r.record_type === 'promotion' ? 'blue' : 'green'}>
                      {r.record_type === 'promotion' ? t('incrementsTab.promotion') : t('incrementsTab.increment')}
                    </Badge>
                    <span className="text-xs text-slate-500">{r.effective_date}</span>
                  </div>
                  {r.previous_salary || r.new_salary ? (
                    <p className="text-sm text-slate-700">
                      {r.previous_salary ? `$${r.previous_salary}` : '—'} → <span className="font-semibold">{r.new_salary ? `$${r.new_salary}` : '—'}</span>
                      {pct ? <span className="ms-2 text-xs text-emerald-600">+{pct}%</span> : null}
                    </p>
                  ) : null}
                  {r.new_designation?.name ? (
                    <p className="text-xs text-slate-500">{t('incrementsTab.newDesignation', { name: r.new_designation.name })}</p>
                  ) : null}
                  {r.notes ? <p className="mt-1 text-xs text-slate-600">{r.notes}</p> : null}
                  {(canEdit || canDelete) && (
                    <div className="mt-2 flex gap-2">
                      {canEdit && (
                        <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>{t('common:actions.edit')}</Button>
                      )}
                      {canDelete && (
                        <Button variant="danger" size="sm" onClick={() => setDeleteTarget(r)}>{t('common:actions.delete')}</Button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? t('incrementsTab.editTitle') : t('incrementsTab.addTitle')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.saving') : t('common:actions.save')}</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Select label={t('fields.type')} value={form.record_type} onChange={(e) => setForm((f) => ({ ...f, record_type: e.target.value }))} options={TYPES} />
          <Input label={t('fields.effectiveDate')} type="date" value={form.effective_date} onChange={(e) => setForm((f) => ({ ...f, effective_date: e.target.value }))} required />
          <Input label={t('fields.previousSalary')} type="number" step="0.01" value={form.previous_salary} onChange={(e) => setForm((f) => ({ ...f, previous_salary: e.target.value }))} />
          <Input label={t('fields.newSalary')} type="number" step="0.01" value={form.new_salary} onChange={(e) => setForm((f) => ({ ...f, new_salary: e.target.value }))} />
          <Textarea
            label={t('fields.notes')}
            id="increment-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          />
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title={t('incrementsTab.deleteTitle')}
        message={t('incrementsTab.deleteMessage')}
        confirmLabel={t('common:actions.delete')}
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Card>
  );
}
