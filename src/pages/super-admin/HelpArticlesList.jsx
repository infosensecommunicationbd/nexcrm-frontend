import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import {
  Badge,
  Button,
  Checkbox,
  Input,
  Markdown,
  Modal,
  RecordsView,
  Select,
  Textarea,
} from '../../components';
import { formatDate } from '../../utils/formatters';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { created, updated, deleted } from '../../constants/messages';
import helpService from '../../services/helpService';
import { useTranslation } from 'react-i18next';

const audienceOptions = (t) => [
  { value: 'everyone', label: t('help.audienceEveryone') },
  { value: 'internal', label: t('help.audienceInternal') },
  { value: 'client', label: t('help.audienceClient') },
];

const AUDIENCE_LABEL_KEY = {
  everyone: 'help.audienceEveryone',
  internal: 'help.audienceInternalShort',
  client: 'help.audienceClientShort',
};

const AUDIENCE_COLOR = {
  everyone: 'green',
  internal: 'blue',
  client: 'orange',
};

// Suggested categories (free text — type a new one to create it).
const SUGGESTED_CATEGORIES =
  'Getting Started, CRM, Projects & Tasks, Support, Automation, Finance, HR, Calendar, AI Assistant, Account & Settings, Client Portal';

const EMPTY_FORM = {
  title: '',
  slug: '',
  category: '',
  audience: 'everyone',
  excerpt: '',
  body: '',
  is_published: true,
  sort_order: 0,
  icon: '',
};

export default function HelpArticlesList() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ category: '' });

  const [showModal, setShowModal] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);

  const fetchArticles = useCallback(async (params = {}) => {
    try {
      setLoading(true);
      setError(null);
      const res = await helpService.list({ manage: 1, ...params });
      setArticles(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'help articles' }));
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced search — the admin index() filters by ?search= and ?category= server-side.
  const categoryFilter = filterValues.category || '';
  useEffect(() => {
    const t = setTimeout(() => fetchArticles({ search, category: categoryFilter }), 300);
    return () => clearTimeout(t);
  }, [fetchArticles, search, categoryFilter]);

  const openAdd = () => {
    setSelected(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setPreview(false);
    setShowModal(true);
  };

  const openEdit = (article) => {
    setSelected(article);
    setForm({
      title: article.title || '',
      slug: article.slug || '',
      category: article.category || '',
      audience: article.audience || 'everyone',
      excerpt: article.excerpt || '',
      body: article.body || '',
      is_published: !!article.is_published,
      sort_order: article.sort_order ?? 0,
      icon: article.icon || '',
    });
    setFormErrors({});
    setPreview(false);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const errors = {};
    if (!form.title.trim()) errors.title = t('help.titleRequired');
    if (!form.category.trim()) errors.category = t('help.categoryRequired');
    if (!form.body.trim()) errors.body = t('help.bodyRequired');
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...form,
        slug: form.slug?.trim() || null,
        excerpt: form.excerpt?.trim() || null,
        icon: form.icon?.trim() || null,
        sort_order: Number(form.sort_order) || 0,
      };
      if (selected) {
        await helpService.update(selected.id, payload);
      } else {
        await helpService.create(payload);
      }
      toast.success(selected ? updated('Article') : created('Article'));
      setShowModal(false);
      await fetchArticles({ search, category: categoryFilter });
    } catch (err) {
      // Surface a human general message AND bind any per-field 422 errors inline.
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'article' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (article) => {
    const ok = await confirm({
      title: t('help.deleteTitle'),
      message: t('help.deleteMessage', { title: article.title }),
      confirmLabel: tc('actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await helpService.remove(article.id);
      toast.success(deleted('Article'));
      await fetchArticles({ search, category: categoryFilter });
    } catch (err) {
      // Toast the failure — don't set `error` (that blanks the whole list, since
      // RecordsView renders the error/retry block instead of the table body).
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'article' }));
    }
  };

  const columns = [
    {
      key: 'title',
      label: t('help.title'),
      render: (_, row) => (
        <button
          type="button"
          onClick={() => openEdit(row)}
          className="text-sm font-medium text-primary-600 hover:underline"
        >
          {row.title}
        </button>
      ),
    },
    { key: 'category', label: t('help.category'), render: (value) => <Badge color="gray">{value}</Badge> },
    {
      key: 'audience',
      label: t('help.audience'),
      render: (value) => (
        <Badge color={AUDIENCE_COLOR[value] || 'gray'}>{AUDIENCE_LABEL_KEY[value] ? t(AUDIENCE_LABEL_KEY[value]) : value}</Badge>
      ),
    },
    {
      key: 'is_published',
      label: t('shared.status'),
      render: (value) => (
        <Badge color={value ? 'green' : 'gray'}>{value ? t('help.publishedBadge') : t('help.draftBadge')}</Badge>
      ),
    },
    { key: 'sort_order', label: t('help.order'), render: (value) => <span className="text-sm text-slate-500">{value}</span> },
    {
      key: 'creator', label: t('help.author'), sortable: false,
      render: (_, row) => <span className="text-sm text-slate-600">{row.creator?.name || '—'}</span>,
    },
    { key: 'updated_at', label: t('help.updated'), render: (value) => formatDate(value) },
  ];

  const actions = [
    { label: tc('actions.edit'), onClick: (row) => openEdit(row) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) },
  ];

  const metrics = [
    { label: t('help.totalArticles'), value: (articles || []).length },
    { label: t('help.published'), value: (articles || []).filter((a) => a.is_published).length },
    { label: t('help.drafts'), value: (articles || []).filter((a) => !a.is_published).length },
  ];

  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <RecordsView
          moduleLabel={t('help.moduleLabel')}
          storageKey="super-admin-help-articles"
          primaryAction={{ label: t('help.addArticle'), onClick: openAdd }}
          columns={columns}
          data={articles}
          metrics={metrics}
          loading={loading}
          error={error}
          onRetry={() => fetchArticles({ search })}
          emptyMessage={t('help.emptyMessage')}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={t('help.searchPlaceholder')}
          filters={[
            {
              key: 'category', label: t('help.category'),
              options: [
                { value: '', label: t('help.allCategories') },
                ...[...new Set((articles || []).map((a) => a.category).filter(Boolean))]
                  .sort()
                  .map((c) => ({ value: c, label: c })),
              ],
            },
          ]}
          filterValues={filterValues}
          onFilterChange={setFilterValues}
          actions={actions}
          onRowClick={(row) => openEdit(row)}
          allowedViewTypes={['table']}
        />
      </div>

      <ConfirmDialogEl />

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selected ? t('help.editArticle') : t('help.newArticle')}
        placement="right"
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>
              {tc('actions.cancel')}
            </Button>
            <Button onClick={handleSubmit} disabled={saving}>
              {saving ? t('shared.saving') : t('help.saveArticle')}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formErrors.general && <p className="text-sm text-red-600">{formErrors.general}</p>}

          <Input
            id="ha-title"
            label={t('help.title')}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            error={formErrors.title}
            required
          />

          <div>
            <Input
              id="ha-category"
              label={t('help.category')}
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              error={formErrors.category}
              required
            />
            <p className="mt-1 text-xs text-slate-400">
              {t('help.categoryHint', { categories: SUGGESTED_CATEGORIES })}
            </p>
          </div>

          <div>
            <Input
              id="ha-slug"
              label={t('help.slugOptional')}
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              error={formErrors.slug}
            />
            <p className="mt-1 text-xs text-slate-400">{t('help.slugHint')}</p>
          </div>

          <Select
            id="ha-audience"
            label={t('help.audience')}
            options={audienceOptions(t)}
            value={form.audience}
            onChange={(e) => setForm({ ...form, audience: e.target.value })}
          />

          <Textarea
            id="ha-excerpt"
            label={t('help.excerpt')}
            rows={2}
            value={form.excerpt}
            onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
          />

          {/* Body — Markdown with Write/Preview toggle */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="ha-body" className="block text-sm font-medium text-slate-900">
                {t('help.bodyMarkdown')} <span className="text-red-500">*</span>
              </label>
              <div className="flex overflow-hidden rounded-md border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setPreview(false)}
                  className={`px-2.5 py-1 font-medium ${!preview ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                  {t('help.write')}
                </button>
                <button
                  type="button"
                  onClick={() => setPreview(true)}
                  className={`px-2.5 py-1 font-medium ${preview ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                  {t('help.preview')}
                </button>
              </div>
            </div>
            {preview ? (
              <div className="min-h-[12rem] rounded-lg border border-slate-200 bg-white p-4">
                {form.body.trim() ? (
                  <Markdown>{form.body}</Markdown>
                ) : (
                  <p className="text-sm text-slate-400">{t('help.nothingToPreview')}</p>
                )}
              </div>
            ) : (
              <Textarea
                id="ha-body"
                rows={14}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                error={formErrors.body}
              />
            )}
            <p className="mt-1 text-xs text-slate-400">
              {t('help.markdownHint')} <code>## headings</code>, <code>**bold**</code>, <code>- lists</code>, and <code>[links](url)</code>.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Input
                id="ha-sort"
                label={t('help.sortOrder')}
                type="number"
                min="0"
                step="1"
                value={form.sort_order}
                onChange={(e) =>
                  setForm({ ...form, sort_order: Math.max(0, parseInt(e.target.value, 10) || 0) })
                }
              />
              <p className="mt-1 text-xs text-slate-400">{t('help.sortHint')}</p>
            </div>
            <Input
              id="ha-icon"
              label={t('help.iconOptional')}
              value={form.icon}
              onChange={(e) => setForm({ ...form, icon: e.target.value })}
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <Checkbox
              checked={!!form.is_published}
              onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
              aria-label={t('help.publishedAria')}
            />
            {t('help.publishedLabel')}
          </label>
        </form>
      </Modal>
    </>
  );
}
