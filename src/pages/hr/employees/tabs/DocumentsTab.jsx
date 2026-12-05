import { useState, useEffect, useRef } from 'react';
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
import { getErrorMessage } from '../../../../utils/apiError';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';

const CATEGORY_KEYS = { contract: 'documents.categories.contract', id_proof: 'documents.categories.idProof', id_card: 'documents.categories.idCard', appointment_letter: 'documents.categories.appointmentLetter', certificate: 'documents.categories.certificate', resume: 'documents.categories.resume', offer_letter: 'documents.categories.offerLetter', other: 'documents.categories.other' };
const buildCategories = () => Object.entries(CATEGORY_KEYS).map(([value, key]) => ({ value, label: i18n.t(`hr:${key}`) }));

function formatBytes(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const buildColumns = (onDownload) => [
  {
    key: 'name', label: i18n.t('hr:fields.name'), sortable: false,
    render: (v, d) => (
      <span>
        <Tooltip title={i18n.t('common:actions.download')} description={i18n.t('hr:documents.downloadHint')}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDownload(d); }}
            className="font-medium text-primary-600 hover:underline"
          >
            {v}
          </button>
        </Tooltip>
        {d.original_name ? <div className="text-xs text-slate-400">{d.original_name}</div> : null}
      </span>
    ),
  },
  { key: 'category', label: i18n.t('hr:fields.category'), sortable: false, render: (v) => <span>{(CATEGORY_KEYS[v] ? i18n.t(`hr:${CATEGORY_KEYS[v]}`) : v) || '—'}</span> },
  { key: 'file_size', label: i18n.t('hr:fields.size'), sortable: false, render: (v) => formatBytes(v) },
  { key: 'expiry_date', label: i18n.t('hr:fields.expiry'), sortable: false, render: (v) => v || '—' },
  { key: 'uploader', label: i18n.t('hr:fields.uploadedBy'), sortable: false, render: (_, d) => d.uploader?.name || '—' },
];

export default function DocumentsTab({ employee }) {
  const { t } = useTranslation('hr');
  const { canCreate, canDelete } = usePagePermissions();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'other', notes: '', expiry_date: '' });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const fileRef = useRef(null);

  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await hrService.getEmployeeDocuments(employee.id);
      setItems(res.data?.items || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('documents.title').toLowerCase() }));
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); /* eslint-disable-next-line */ }, [employee.id]);

  const handleSave = async () => {
    const file = fileRef.current?.files?.[0];
    if (!form.name || !file) return;
    setSaving(true);
    try {
      await hrService.uploadEmployeeDocument(employee.id, {
        name: form.name,
        category: form.category,
        notes: form.notes,
        expiryDate: form.expiry_date,
        file,
      });
      setShowModal(false);
      setForm({ name: '', category: 'other', notes: '', expiry_date: '' });
      if (fileRef.current) fileRef.current.value = '';
      fetchData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await hrService.deleteEmployeeDocument(employee.id, deleteTarget.id);
    setDeleteTarget(null);
    fetchData();
  };

  const handleDownload = async (d) => {
    await hrService.downloadEmployeeDocument(employee.id, d.id, d.original_name || d.name);
  };

  const columns = buildColumns(handleDownload);

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900">{t('documents.title')}</h3>
        {canCreate && (
          <Tooltip title={t('documents.uploadDocument')} description={t('documents.uploadDocumentHint')}>
            <span className="inline-flex"><Button onClick={() => setShowModal(true)}>+ {t('documents.uploadDocument')}</Button></span>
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
          actions={canDelete ? [{ label: t('common:actions.delete'), variant: 'danger', onClick: (d) => setDeleteTarget(d) }] : []}
          emptyMessage={t('documents.noDocuments')}
          hideToolbar
        />
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={t('documents.uploadDocument')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('misc.uploading') : t('documents.upload')}</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input label={t('documents.documentName')} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
          <Select
            label={t('fields.category')}
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            options={buildCategories()}
          />
          <Input label={t('documents.expiryOptional')} type="date" value={form.expiry_date} onChange={(e) => setForm((f) => ({ ...f, expiry_date: e.target.value }))} />
          <div>
            <label htmlFor="document-file" className="mb-1 block text-sm font-medium text-slate-900">{t('fields.file')}</label>
            <input id="document-file" ref={fileRef} type="file" className="block w-full text-sm" />
          </div>
          <Textarea
            label={t('fields.notes')}
            id="document-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          />
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title={t('documents.deleteTitle')}
        message={deleteTarget ? t('documents.deleteMessage', { name: `"${deleteTarget.name}"` }) : ''}
        confirmLabel={t('common:actions.delete')}
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Card>
  );
}
