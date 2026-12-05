import { useState, useEffect } from 'react';
import Card from '../../../../components/ui/Card';
import Button from '../../../../components/ui/Button';
import Modal from '../../../../components/ui/Modal';
import Input from '../../../../components/ui/Input';
import Textarea from '../../../../components/ui/Textarea';
import Checkbox from '../../../../components/ui/Checkbox';
import Badge from '../../../../components/ui/Badge';
import ConfirmDialog from '../../../../components/ui/ConfirmDialog';
import Tooltip from '../../../../components/ui/Tooltip';
import { DataTable } from '../../../../components/table';
import usePagePermissions from '../../../../hooks/usePagePermissions';
import hrService from '../../../../services/hrService';
import { getErrorMessage, getFieldErrors } from '../../../../utils/apiError';
import { isValidPhone, PHONE_ERROR } from '../../../../utils/phone';
import { formatPhoneDisplay } from '../../../../utils/phoneFormat';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';

const EMPTY = { name: '', relationship: '', phone: '', email: '', address: '', is_primary: false };

const buildColumns = () => [
  { key: 'name', label: i18n.t('hr:fields.name'), sortable: false, render: (v, c) => <div><div className="font-medium text-slate-900">{v}</div><div className="text-xs text-slate-500">{c.relationship || i18n.t('hr:fields.contact')}</div></div> },
  { key: 'phone', label: i18n.t('hr:fields.phone'), sortable: false, render: (v) => formatPhoneDisplay(v) || '—' },
  { key: 'email', label: i18n.t('hr:fields.email'), sortable: false, render: (v) => v || '—' },
  { key: 'address', label: i18n.t('hr:fields.address'), sortable: false, render: (v) => v || '—' },
  { key: 'is_primary', label: i18n.t('hr:options.primary'), sortable: false, render: (v) => (v ? <Badge color="green">{i18n.t('hr:options.primary')}</Badge> : <span className="text-slate-400">—</span>) },
];

export default function EmergencyContactsTab({ employee }) {
  const { t } = useTranslation('hr');
  const columns = buildColumns();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await hrService.getEmergencyContacts(employee.id);
      setItems(res.data?.items || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('emergencyContacts.entityName') }));
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); /* eslint-disable-next-line */ }, [employee.id]);

  const openCreate = () => { setEditing(null); setForm(EMPTY); setFormErrors({}); setShowModal(true); };
  const openEdit = (c) => {
    setEditing(c);
    setForm({
      name: c.name || '', relationship: c.relationship || '', phone: c.phone || '',
      email: c.email || '', address: c.address || '', is_primary: !!c.is_primary,
    });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSave = async () => {
    const errors = {};
    if (!form.name) errors.name = t('validation.nameRequired');
    if (!isValidPhone(form.phone)) errors.phone = PHONE_ERROR;
    if (Object.keys(errors).length) { setFormErrors(errors); return; }
    setSaving(true);
    setFormErrors({});
    try {
      if (editing) {
        await hrService.updateEmergencyContact(employee.id, editing.id, form);
      } else {
        await hrService.createEmergencyContact(employee.id, form);
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: t('emergencyContacts.entityOne') }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await hrService.deleteEmergencyContact(employee.id, deleteTarget.id);
    setDeleteTarget(null);
    fetchData();
  };

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900">{t('emergencyContacts.title')}</h3>
        {canCreate && (
          <Tooltip title={t('emergencyContacts.addContact')} description={t('emergencyContacts.addHint')}>
            <span className="inline-flex"><Button onClick={openCreate}>+ {t('emergencyContacts.addContact')}</Button></span>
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
            ...(canEdit ? [{ label: t('common:actions.edit'), onClick: (c) => openEdit(c) }] : []),
            ...(canDelete ? [{ label: t('common:actions.delete'), variant: 'danger', onClick: (c) => setDeleteTarget(c) }] : []),
          ]}
          emptyMessage={t('emergencyContacts.noContacts')}
          hideToolbar
        />
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? t('emergencyContacts.editTitle') : t('emergencyContacts.addTitle')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.saving') : t('common:actions.save')}</Button>
          </div>
        }
      >
        {formErrors.general && <p className="mb-3 text-sm text-red-600">{formErrors.general}</p>}
        <div className="space-y-3">
          <Input label={t('fields.name')} value={form.name} onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); if (formErrors.name) setFormErrors((p) => ({ ...p, name: undefined })); }} error={formErrors.name} required />
          <Input label={t('fields.relationship')} value={form.relationship} onChange={(e) => setForm((f) => ({ ...f, relationship: e.target.value }))} placeholder={t('emergencyContacts.relationshipPlaceholder')} />
          <Input label={t('fields.phone')} type="tel" placeholder="+1 (555) 000-0000" value={form.phone} onChange={(e) => { setForm((f) => ({ ...f, phone: e.target.value })); if (formErrors.phone) setFormErrors((p) => ({ ...p, phone: undefined })); }} error={formErrors.phone} />
          <Input label={t('fields.email')} type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Textarea
            label={t('fields.address')}
            id="emergency-address"
            rows={2}
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
          />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <Checkbox
              checked={form.is_primary}
              onChange={(e) => setForm((f) => ({ ...f, is_primary: e.target.checked }))}
            />
            {t('emergencyContacts.markPrimary')}
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title={t('emergencyContacts.deleteTitle')}
        message={deleteTarget ? t('emergencyContacts.deleteMessage', { name: `"${deleteTarget.name}"` }) : ''}
        confirmLabel={t('common:actions.delete')}
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Card>
  );
}
