import { useEffect, useMemo, useState } from 'react';
import { RecordsView, Button, Input, Modal } from '../../components';
import RichTextEditor from '../../components/ui/RichTextEditor';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { formatDate } from '../../utils/formatters';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import emailTemplatesService from '../../services/emailTemplatesService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { created, updated, deleted, duplicated } from '../../constants/messages';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';

const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

// Mirrors App\Support\MergeTags::tokens() on the backend.
const MERGE_TAGS = ['{{first_name}}', '{{last_name}}', '{{full_name}}', '{{company}}', '{{position}}', '{{email}}', '{{phone}}'];

// A signature placeholder — distinct from the contact merge tags above. It is left
// literal everywhere server-side and swapped for the *sender's own* email signature
// when the template is loaded in the email composer (or an automation), so a shared
// template never carries one person's signature and never duplicates it.
const SIGNATURE_TOKEN = '{{signature}}';

// Sample values used only for the read-only preview so a user can see roughly how the
// merge tags render before saving / picking the template in the composer.
const PREVIEW_SAMPLE = {
  '{{first_name}}': 'Jordan',
  '{{last_name}}': 'Avery',
  '{{full_name}}': 'Jordan Avery',
  '{{company}}': 'Acme Corp',
  '{{position}}': 'Operations Lead',
  '{{email}}': 'jordan@acme.example',
  '{{phone}}': '+1 555 0142',
  '{{signature}}': '<em>— Your signature</em>',
};

const stripHtml = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const renderSample = (html) => {
  let out = String(html || '');
  const sample = { ...PREVIEW_SAMPLE, '{{signature}}': `<em>${i18n.t('sales:emailTemplates.yourSignature')}</em>` };
  for (const [token, value] of Object.entries(sample)) {
    out = out.split(token).join(value);
  }
  return sanitizeHtml(out);
};

function EditorModal({ initial, onClose, onSaved }) {
  const { t } = useTranslation('sales');
  const isEdit = Boolean(initial?.id);
  const [form, setForm] = useState({
    name: initial?.name || '',
    category: initial?.category || '',
    subject: initial?.subject || '',
    body: initial?.body || '',
  });
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [showPreview, setShowPreview] = useState(false);
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setFormErrors((e) => ({ ...e, [k]: '' })); };

  const submit = async () => {
    setFormErrors({});
    if (!form.name.trim()) return setFormErrors({ name: t('emailTemplates.nameRequired') });
    const payload = {
      name: form.name.trim(),
      category: form.category.trim() || null,
      subject: form.subject.trim() || null,
      body: form.body || null,
    };
    try {
      setSaving(true);
      const res = isEdit
        ? await emailTemplatesService.update(initial.id, payload)
        : await emailTemplatesService.create(payload);
      onSaved(res.data, isEdit);
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: isEdit ? 'update' : 'create', entity: 'template' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? t('emailTemplates.editEmailTemplate') : t('emailTemplates.newEmailTemplate')}
      placement="right"
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? t('common:actions.loading') : isEdit ? t('common:actions.save') : t('emailTemplates.createTemplate')}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        {formErrors.general ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{formErrors.general}</p> : null}

        <div className="grid grid-cols-2 gap-4">
          <Input label={t('emailTemplates.name')} value={form.name} onChange={(e) => set('name', e.target.value)} error={formErrors.name} placeholder={t('emailTemplates.namePlaceholder')} />
          <Input label={t('emailTemplates.categoryOptional', { category: t('emailTemplates.category') })} value={form.category} onChange={(e) => set('category', e.target.value)} error={formErrors.category} placeholder={t('emailTemplates.categoryPlaceholder')} />
        </div>

        <Input label={t('emailTemplates.subject')} value={form.subject} onChange={(e) => set('subject', e.target.value)} error={formErrors.subject} placeholder={t('emailTemplates.subjectPlaceholder', { first_name: '{{first_name}}' })} />

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className={labelClass}>{t('emailTemplates.body')}</label>
            <button type="button" onClick={() => setShowPreview((v) => !v)} className="text-xs font-medium text-primary-600 hover:text-primary-700">
              {showPreview ? t('emailTemplates.edit') : t('emailTemplates.preview')}
            </button>
          </div>
          {showPreview ? (
            <div className="min-h-[180px] rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700">
              {form.subject ? <p className="mb-2 border-b border-slate-100 pb-2 font-semibold text-slate-900">{stripHtml(renderSample(form.subject))}</p> : null}
              {/* eslint-disable-next-line react/no-danger */}
              <div dangerouslySetInnerHTML={{ __html: renderSample(form.body) || `<span class="text-slate-400">${t('emailTemplates.nothingToPreview')}</span>` }} />
            </div>
          ) : (
            <RichTextEditor
              value={form.body}
              onChange={(html) => set('body', html)}
              tokens={MERGE_TAGS}
              signatureToken={SIGNATURE_TOKEN}
              placeholder={t('emailTemplates.editorPlaceholder')}
            />
          )}
        </div>

        <p className="text-xs text-slate-400">
          {t('emailTemplates.mergeTagsHint', { first_name: '{{first_name}}', signature: '{{signature}}' })}
        </p>
      </div>
    </Modal>
  );
}

export default function EmailTemplates() {
  const { t, i18n } = useTranslation('sales');
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // null | {} (new) | row (edit)
  const [previewing, setPreviewing] = useState(null); // row | null
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [selectedRows, setSelectedRows] = useState([]);

  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ category: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await emailTemplatesService.list();
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'email templates' }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const duplicate = async (row) => {
    try { await emailTemplatesService.duplicate(row.id); toast.success(duplicated('Template')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' })); }
  };

  const remove = async (row) => {
    const ok = await confirm({ title: t('emailTemplates.deleteTemplate'), message: t('emailTemplates.deleteMessage', { name: row.name }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await emailTemplatesService.remove(row.id); toast.success(deleted('Template')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the template' })); }
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => load(),
    remove: (id) => emailTemplatesService.remove(id),
    entityLabel: 'email templates',
    confirm,
    toast,
  });

  const data = useMemo(() => {
    let rows = [...items];
    const term = search.trim().toLowerCase();
    if (term) {
      rows = rows.filter((t) =>
        [t.name, t.subject, t.category].filter(Boolean).some((v) => String(v).toLowerCase().includes(term)));
    }
    if (filterValues.category) rows = rows.filter((t) => (t.category || '') === filterValues.category);
    if (sortBy) {
      const dir = sortOrder === 'desc' ? -1 : 1;
      const numericKeys = new Set(['usage_count']);
      rows.sort((a, b) => {
        if (numericKeys.has(sortBy)) {
          return ((Number(a?.[sortBy]) || 0) - (Number(b?.[sortBy]) || 0)) * dir;
        }
        return String(a?.[sortBy] ?? '').localeCompare(String(b?.[sortBy] ?? '')) * dir;
      });
    }
    return rows;
  }, [items, search, filterValues, sortBy, sortOrder]);

  const columns = [
    { key: 'name', label: t('emailTemplates.name') },
    { key: 'category', label: t('emailTemplates.category'), render: (v) => v || '—' },
    { key: 'subject', label: t('emailTemplates.subject'), sortable: false, render: (v) => v || '—' },
    { key: 'body', label: t('emailTemplates.preview'), sortable: false, render: (v) => { const t = stripHtml(v); return t ? (t.length > 60 ? `${t.slice(0, 60)}…` : t) : '—'; } },
    { key: 'created_by', label: t('emailTemplates.author'), sortable: false, render: (v) => v || '—' },
    { key: 'usage_count', label: t('emailTemplates.used'), render: (v) => (v ? Number(v).toLocaleString(i18n.language) : '—') },
    { key: 'last_used_at', label: t('emailTemplates.lastUsed'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'updated_at', label: t('emailTemplates.updatedAt'), render: (v) => (v ? formatDate(v) : '—') },
  ];

  const actions = [
    { label: t('emailTemplates.preview'), onClick: (row) => setPreviewing(row) },
    { label: t('common:actions.edit'), onClick: (row) => setEditing(row) },
    { label: t('emailTemplates.duplicate'), onClick: (row) => duplicate(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => remove(row) },
  ];

  const bulkActions = [{ label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  // Category filter options derived from the loaded templates.
  const categoryFilters = useMemo(() => {
    const cats = [...new Set(items.map((t) => t.category).filter(Boolean))].sort();
    return [{ key: 'category', label: t('emailTemplates.category'), options: [{ value: '', label: t('emailTemplates.all') }, ...cats.map((c) => ({ value: c, label: c }))] }];
  }, [items, t]);

  const metrics = useMemo(() => {
    const mostUsed = items.reduce((best, t) => (
      (Number(t.usage_count) || 0) > (Number(best?.usage_count) || 0) ? t : best
    ), null);
    const totalUses = items.reduce((sum, t) => sum + (Number(t.usage_count) || 0), 0);
    return [
      { label: t('emailTemplates.templates'), value: items.length },
      { label: t('emailTemplates.categories'), value: new Set(items.map((t) => t.category).filter(Boolean)).size },
      { label: t('emailTemplates.totalUses'), value: totalUses },
      { label: t('emailTemplates.mostUsed'), value: mostUsed && Number(mostUsed.usage_count) > 0 ? mostUsed.name : '—' },
    ];
  }, [items, t]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('emailTemplates.title')}
        storageKey="email-templates"
        primaryAction={{ label: t('emailTemplates.newTemplate'), onClick: () => setEditing({}) }}
        columns={columns}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('emailTemplates.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('emailTemplates.searchPlaceholder')}
        filters={categoryFilters}
        quickFilters={categoryFilters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => setEditing(row)}
        metrics={metrics}
        allowedViewTypes={['table']}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
      />

      {editing ? (
        <EditorModal
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(_data, wasEdit) => { setEditing(null); toast.success(wasEdit ? updated('Template') : created('Template')); load(); }}
        />
      ) : null}

      {previewing ? (
        <Modal isOpen onClose={() => setPreviewing(null)} title={previewing.name || t('emailTemplates.templatePreview')} placement="right" size="lg"
          footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPreviewing(null)}>{t('common:actions.close')}</Button><Button onClick={() => { setEditing(previewing); setPreviewing(null); }}>{t('common:actions.edit')}</Button></div>}>
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
            {previewing.subject ? <p className="mb-3 border-b border-slate-100 pb-2 font-semibold text-slate-900">{stripHtml(renderSample(previewing.subject))}</p> : null}
            {/* eslint-disable-next-line react/no-danger */}
            <div dangerouslySetInnerHTML={{ __html: renderSample(previewing.body) || `<span class="text-slate-400">${t('emailTemplates.noBody')}</span>` }} />
          </div>
          <p className="mt-2 text-xs text-slate-400">{t('emailTemplates.previewHint')}</p>
        </Modal>
      ) : null}

      <ConfirmDialogEl />
    </div>
  );
}
