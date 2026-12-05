import { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Button, Modal, Input, Select, Textarea, Badge, Checkbox, KebabMenu } from '../../components';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { usePageTitle } from '../../contexts/PageTitleContext';
import AnnouncementView from '../../components/announcements/AnnouncementView';
import announcementService from '../../services/announcementService';
import ImportExportMenu from '../../components/imports/ImportExportMenu';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import { downscaleImage } from '../../utils/image';
import { todayInput } from '../../utils/formatters';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';

const EMPTY = {
  title: '', body: '', link_url: '', publish_date: todayInput(),
  expires_at: '', audience: 'all', severity: 'info', is_pinned: false,
  custom_fields: {},
};

// Accept "example.com" or a full URL; null when blank.
const normalizeUrl = (v) => {
  const s = (v || '').trim();
  if (!s) return null;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_IMAGES = 10;
// Recommended 4:3 sizes shown in the upload instructions.
const IMAGE_SIZES = ['1200 × 900', '1080 × 810', '1440 × 1080'];

const SEVERITY_COLORS = { info: 'blue', success: 'green', warning: 'yellow', critical: 'red' };
// Gradient backgrounds for text-only cards (no cover image).
const SEVERITY_GRADIENT = {
  info: 'from-primary-500 to-primary-700',
  success: 'from-emerald-500 to-green-600',
  warning: 'from-amber-400 to-orange-500',
  critical: 'from-rose-500 to-red-600',
};

import i18n from '../../i18n';
const severityLabel = (v) => i18n.t(`marketing:enums.severity.${v}`, { defaultValue: v });
const audienceLabel = (v) => i18n.t(`marketing:enums.audience.${v}`, { defaultValue: v });
const SEVERITY_OPTIONS = ['info', 'success', 'warning', 'critical'].map((v) => ({ value: v, label: severityLabel(v) }));
const AUDIENCE_OPTIONS = ['all', 'internal', 'organization', 'sales', 'support-agent', 'employee'].map((v) => ({ value: v, label: audienceLabel(v) }));
const SEVERITY_FILTER = [{ value: '', label: i18n.t('marketing:announcements.allSeverities') }, ...SEVERITY_OPTIONS];
const AUDIENCE_FILTER = [{ value: '', label: i18n.t('marketing:announcements.allAudiences') }, ...AUDIENCE_OPTIONS];

// The card grid sorts in the browser (pinned/archived stay grouped; this orders
// within each section).
const SORT_OPTIONS = [
  { value: 'newest', label: i18n.t('marketing:announcements.sortNewest') },
  { value: 'oldest', label: i18n.t('marketing:announcements.sortOldest') },
  { value: 'title', label: i18n.t('marketing:announcements.sortTitle') },
  { value: 'severity', label: i18n.t('marketing:announcements.sortSeverity') },
];
const SEVERITY_RANK = { critical: 0, warning: 1, success: 2, info: 3 };


// API serializes the `date`-cast columns as ISO datetime (e.g. 2026-04-13T00:00:00Z).
// Slice rather than `new Date(...)` so we never shift the day across timezones.
const toDateInput = (v) => (v ? String(v).slice(0, 10) : '');
const fmtDate = (v) => {
  const d = toDateInput(v);
  if (!d) return '—';
  const dt = new Date(`${d}T00:00:00`);
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};
// Local "today" as YYYY-MM-DD — string-comparable with the sliced date columns.
const todayStr = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};
// Archived = past its expiry date (an expiry strictly before today).
const isExpired = (a) => {
  const exp = toDateInput(a.expires_at);
  return !!exp && exp < todayStr();
};

/* ----------------------------------------------------------------- */
/*  Card                                                              */
/* ----------------------------------------------------------------- */
function AnnouncementCard({ a, archived = false, onOpen, onEdit, onDelete }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const cover = a.images?.[0]?.url;
  const title = a.title || (a.images?.length ? t('announcements.imageAnnouncement') : t('announcements.untitled'));

  return (
    <article
      onClick={() => onOpen(a)}
      className={`group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md ${archived ? 'opacity-75 hover:opacity-100' : ''}`}
    >
      {/* Cover */}
      <div className="relative h-40 w-full overflow-hidden">
        {cover ? (
          <img src={cover} alt={title} className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]" />
        ) : (
          <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${SEVERITY_GRADIENT[a.severity] || SEVERITY_GRADIENT.info}`}>
            <svg className="h-10 w-10 text-white/90" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 1 1 0-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 0 1-1.44-4.282m3.102.069a18.03 18.03 0 0 1-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 0 1 8.835 2.535M10.34 6.66a23.847 23.847 0 0 0 8.835-2.535m0 0A23.74 23.74 0 0 0 18.795 3m.38 1.125a23.91 23.91 0 0 1 1.014 5.395m-1.014 8.855c-.118.38-.245.754-.38 1.125m.38-1.125a23.91 23.91 0 0 0 1.014-5.395m0-3.46c.495.413.811 1.035.811 1.73 0 .695-.316 1.317-.811 1.73m0-3.46a24.347 24.347 0 0 1 0 3.46" />
            </svg>
          </div>
        )}

        {/* Top-left badges */}
        <div className="absolute start-2 top-2 flex items-center gap-1.5">
          {archived ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-800/85 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur">{t('announcements.expired')}</span>
          ) : a.is_pinned ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur">{t('announcements.pinnedBadge')}</span>
          ) : null}
        </div>

        {/* Kebab (stop propagation so it doesn't open the detail view) */}
        <div className="absolute end-2 top-2" onClick={(e) => e.stopPropagation()}>
          <KebabMenu
            items={[
              { label: tc('actions.view'), onClick: () => onOpen(a) },
              { label: tc('actions.edit'), onClick: () => onEdit(a) },
              { label: tc('actions.delete'), danger: true, onClick: () => onDelete(a.id) },
            ]}
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-4">
        <h4 className={`line-clamp-1 font-semibold ${a.title ? 'text-slate-900' : 'italic text-slate-400'}`} title={title}>
          {title}
        </h4>
        {a.body ? (
          <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-slate-500">{a.body}</p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Badge color={SEVERITY_COLORS[a.severity] || 'gray'}>{severityLabel(a.severity)}</Badge>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            {audienceLabel(a.audience)}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1">
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />
            </svg>
            {fmtDate(a.publish_date)}
          </span>
          {a.creator?.name ? <span className="truncate">{t('announcements.byCreator', { name: a.creator.name })}</span> : null}
        </div>
      </div>
    </article>
  );
}

/* ----------------------------------------------------------------- */
/*  Page                                                              */
/* ----------------------------------------------------------------- */
export default function AnnouncementList({
  service = announcementService,
  pageTitle = null,
  scopeNote = null,
  // Optional in-page heading (the super-admin shell has no page-title bar).
  heading = null,
  headingNote = null,
  // When false, opening a card shows the in-page detail Modal instead of routing
  // to /announcements/:id (that route is internal-only, so super-admin can't use it).
  useDetailRoute = true,
  // Hidden where the backend can't persist them (system announcements) or import
  // would create the wrong record type.
  showCustomFields = true,
  allowImport = true,
}) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const resolvedPageTitle = pageTitle ?? t('announcements.title');
  const resolvedScopeNote = scopeNote ?? t('announcements.yourOrganization');
  usePageTitle(resolvedPageTitle);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [editingId, setEditingId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [newImages, setNewImages] = useState([]);        // File[] to upload
  const [existingImages, setExistingImages] = useState([]); // [{id, url}] when editing
  const [removedImageIds, setRemovedImageIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ severity: '', audience: '' });
  const [sort, setSort] = useState('newest');
  const [deleteId, setDeleteId] = useState(null);

  // Admin-controlled Required/Visible toggles for the built-in (system) fields.
  // Disabled on the super-admin System Announcements page (showCustomFields=false):
  // the org-less super-admin would otherwise load EVERY tenant's field toggles
  // (OrganizationScope no-ops for them) and an arbitrary org's hidden/required
  // settings would govern the platform form. A null entity type makes every
  // field visible/optional.
  const sys = useSystemFieldConfig(showCustomFields ? 'announcement' : null, ['publish_date']);

  // Object URLs for previewing freshly-picked files; revoked when the set changes.
  const newImagePreviews = useMemo(
    () => newImages.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [newImages]
  );
  useEffect(() => () => { newImagePreviews.forEach((p) => URL.revokeObjectURL(p.url)); }, [newImagePreviews]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Walk every page (server caps per_page at 100) so client-side search /
      // filters / Archived cover the full dataset, not just the first page.
      const first = await service.list({ per_page: 100 });
      const all = [...(first.data?.items || [])];
      const lastPage = Math.min(first.data?.pagination?.last_page || 1, 10);
      for (let p = 2; p <= lastPage; p += 1) {
        // eslint-disable-next-line no-await-in-loop
        const res = await service.list({ per_page: 100, page: p });
        all.push(...(res.data?.items || []));
      }
      setItems(all);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'announcements' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const resetImageState = () => {
    setNewImages([]);
    setExistingImages([]);
    setRemovedImageIds([]);
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY);
    resetImageState();
    setError(null);
    setShowModal(true);
  };

  // Open the create modal when arrived via Quick Add (+ → Announcement), which
  // navigates here with ?action=create; strip the flag so a refresh won't reopen it.
  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      openCreate();
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openEdit = (row) => {
    setDetail(null);
    setEditingId(row.id);
    setForm({
      title: row.title || '',
      body: row.body || '',
      link_url: row.link_url || '',
      publish_date: toDateInput(row.publish_date) || EMPTY.publish_date,
      expires_at: toDateInput(row.expires_at),
      audience: row.audience || 'all',
      severity: row.severity || 'info',
      is_pinned: !!row.is_pinned,
      custom_fields: row.custom_fields || {},
    });
    setNewImages([]);
    setExistingImages(row.images || []);
    setRemovedImageIds([]);
    setError(null);
    setShowModal(true);
  };

  const addFiles = async (fileList) => {
    const picked = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    // Auto-scale oversized images down before upload (small ones pass through;
    // the display's object-cover handles the final crop/scale either way).
    const processed = await Promise.all(picked.map((f) => downscaleImage(f).catch(() => f)));
    if (processed.some((f) => f.size > MAX_IMAGE_BYTES)) {
      setError(t('announcements.imageSizeError'));
    }
    const ok = processed.filter((f) => f.size <= MAX_IMAGE_BYTES);
    if (ok.length) {
      setNewImages((cur) => [...cur, ...ok].slice(0, MAX_IMAGES));
    }
  };

  const removeNewImage = (idx) => setNewImages((cur) => cur.filter((_, i) => i !== idx));
  const removeExistingImage = (id) => {
    setExistingImages((cur) => cur.filter((img) => img.id !== id));
    setRemovedImageIds((cur) => [...cur, id]);
  };

  const remainingImageCount = existingImages.length + newImages.length;

  const handleSave = async () => {
    const title = form.title.trim();
    const body = form.body.trim();
    const sysErrors = sys.missingRequired(form);
    if (Object.keys(sysErrors).length) {
      setError(Object.values(sysErrors).join(' '));
      return;
    }
    if (!form.publish_date) return;
    if (!title && !body && remainingImageCount === 0) {
      setError(t('announcements.contentRequiredError'));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title || null,
        body: body || null,
        link_url: normalizeUrl(form.link_url),
        publish_date: form.publish_date,
        expires_at: form.expires_at || null,
        audience: form.audience,
        severity: form.severity,
        is_pinned: form.is_pinned,
        custom_fields: form.custom_fields || {},
      };
      if (newImages.length) payload.images = newImages;
      if (editingId && removedImageIds.length) payload.removed_image_ids = removedImageIds;

      if (editingId) {
        await service.update(editingId, payload);
        toast.success(t('toasts.announcementUpdated'));
      } else {
        await service.create(payload);
        toast.success(t('toasts.announcementPublished'));
      }
      setShowModal(false);
      setEditingId(null);
      setForm(EMPTY);
      resetImageState();
      fetchData();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'announcement' }));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const id = deleteId;
    if (id == null) return;
    setDeleteId(null);
    try {
      await service.remove(id);
      toast.success(t('toasts.announcementDeleted'));
      setDetail((current) => (current?.id === id ? null : current));
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'announcement' }));
    }
  };

  // Open a card: route to the detail page (org page) or show the in-page Modal
  // (super-admin system page, which can't reach the internal-only detail route).
  const openCard = (a) => (useDetailRoute ? navigate(`/announcements/${a.id}`) : setDetail(a));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = items.filter((a) => {
      if (filterValues.severity && a.severity !== filterValues.severity) return false;
      if (filterValues.audience && a.audience !== filterValues.audience) return false;
      if (q && !(`${a.title || ''} ${a.body || ''}`.toLowerCase().includes(q))) return false;
      return true;
    });
    const byDate = (a, b) => toDateInput(a.publish_date).localeCompare(toDateInput(b.publish_date));
    const sorted = [...matched];
    if (sort === 'oldest') sorted.sort(byDate);
    else if (sort === 'title') sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    else if (sort === 'severity') sorted.sort((a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9));
    else sorted.sort((a, b) => byDate(b, a)); // newest
    return sorted;
  }, [items, search, filterValues, sort]);

  // Expired announcements drop out of Pinned/All into their own Archived section.
  const activeItems = useMemo(() => filtered.filter((a) => !isExpired(a)), [filtered]);
  const archived = useMemo(() => filtered.filter(isExpired), [filtered]);
  const pinned = useMemo(() => activeItems.filter((a) => a.is_pinned), [activeItems]);
  const rest = useMemo(() => activeItems.filter((a) => !a.is_pinned), [activeItems]);
  const hasFilters = !!(search || filterValues.severity || filterValues.audience);

  const gridClass = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {heading ? (
        <div className="mb-4">
          <h2 className="text-xl font-bold text-gray-900">{heading}</h2>
          {headingNote ? <p className="mt-1 text-sm text-gray-500">{headingNote}</p> : null}
        </div>
      ) : null}

      {/* Toolbar */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Input
          className="min-w-[200px] flex-1"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('announcements.searchPlaceholder')}
        />
        <Select
          className="w-44"
          value={filterValues.severity}
          options={SEVERITY_FILTER}
          onChange={(e) => setFilterValues((f) => ({ ...f, severity: e.target.value }))}
        />
        <Select
          className="w-44"
          value={filterValues.audience}
          options={AUDIENCE_FILTER}
          onChange={(e) => setFilterValues((f) => ({ ...f, audience: e.target.value }))}
        />
        <Select
          className="w-44"
          value={sort}
          options={SORT_OPTIONS}
          onChange={(e) => setSort(e.target.value)}
        />
        <Button onClick={openCreate}>{t('announcements.newAnnouncement')}</Button>
        {allowImport ? (
          <ImportExportMenu
            target="announcement"
            label={t('announcements.title')}
            columns={[
              { key: 'title', label: t('fields.title') },
              { key: 'body', label: t('fields.body') },
              { key: 'audience', label: t('announcements.audienceLabel') },
              { key: 'severity', label: t('announcements.severityLabel') },
              { key: 'publish_date', label: t('announcements.publishDateColumn') },
              { key: 'expires_at', label: t('announcements.expiresAtColumn') },
              { key: 'is_pinned', label: t('announcements.pinnedColumn') },
            ]}
            rows={filtered}
            onImported={fetchData}
          />
        ) : null}
      </div>

      {/* Page-level errors only — save/upload errors render inside the modal
          (this banner would sit behind the modal backdrop, invisible). */}
      {error && !showModal ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      ) : null}

      {/* Content */}
      {loading ? (
        <div className={gridClass}>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="h-40 w-full animate-pulse bg-slate-100" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-20 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-600">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 1 1 0-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 0 1-1.44-4.282m3.102.069a18.03 18.03 0 0 1-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 0 1 8.835 2.535M10.34 6.66a23.847 23.847 0 0 0 8.835-2.535m0 0A23.74 23.74 0 0 0 18.795 3m.38 1.125a23.91 23.91 0 0 1 1.014 5.395m-1.014 8.855c-.118.38-.245.754-.38 1.125m.38-1.125a23.91 23.91 0 0 0 1.014-5.395m0-3.46c.495.413.811 1.035.811 1.73 0 .695-.316 1.317-.811 1.73m0-3.46a24.347 24.347 0 0 1 0 3.46" />
            </svg>
          </div>
          <h3 className="text-base font-semibold text-slate-900">{hasFilters ? t('announcements.noMatching') : t('announcements.noneYet')}</h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            {hasFilters ? t('announcements.noMatchingHint') : t('announcements.emptyHint', { scope: resolvedScopeNote })}
          </p>
          {!hasFilters ? (
            <Button onClick={openCreate} className="mt-5">{t('announcements.newAnnouncement')}</Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-8">
          {pinned.length > 0 ? (
            <section>
              <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-700">{t('announcements.pinnedSection')}</h3>
              <div className={gridClass}>
                {pinned.map((a) => (
                  <AnnouncementCard key={a.id} a={a} onOpen={openCard} onEdit={openEdit} onDelete={setDeleteId} />
                ))}
              </div>
            </section>
          ) : null}

          {rest.length > 0 ? (
            <section>
              {pinned.length > 0 ? (
                <h3 className="mb-3 text-sm font-semibold text-slate-700">{t('announcements.allSection')}</h3>
              ) : null}
              <div className={gridClass}>
                {rest.map((a) => (
                  <AnnouncementCard key={a.id} a={a} onOpen={openCard} onEdit={openEdit} onDelete={setDeleteId} />
                ))}
              </div>
            </section>
          ) : null}

          {archived.length > 0 ? (
            <section>
              <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-500">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                </svg>
                {t('announcements.archivedSection')}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">{archived.length}</span>
              </h3>
              <div className={gridClass}>
                {archived.map((a) => (
                  <AnnouncementCard key={a.id} a={a} archived onOpen={openCard} onEdit={openEdit} onDelete={setDeleteId} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}

      {/* Detail preview — the EXACT centered, image-first view employees see at login. */}
      <Modal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={t('announcements.detailModalTitle')}
        placement="center"
        hideHeader
        fitContent
        footer={detail ? (
          <div className="flex w-full items-center justify-between gap-2">
            <Button variant="danger" onClick={() => setDeleteId(detail.id)}>{tc('actions.delete')}</Button>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setDetail(null)}>{tc('actions.close')}</Button>
              <Button onClick={() => openEdit(detail)}>{tc('actions.edit')}</Button>
            </div>
          </div>
        ) : null}
      >
        <AnnouncementView announcement={detail} />
      </Modal>

      {/* Create / edit form */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingId ? t('announcements.editAnnouncement') : t('announcements.addAnnouncement')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{tc('actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? (editingId ? t('announcements.saving') : t('announcements.publishing')) : (editingId ? t('shared.saveChanges') : t('announcements.publish'))}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          ) : null}
          <p className="text-xs text-slate-500">{t('announcements.optionalNote')}</p>
          {sys.isVisible('title') && (
            <Input label={t('announcements.titleOptional')} required={sys.isRequired('title')} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          )}
          {sys.isVisible('body') && (
            <Textarea
              label={t('announcements.messageOptional')}
              rows={4}
              required={sys.isRequired('body')}
              value={form.body}
              onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
            />
          )}

          {sys.isVisible('link_url') && (
            <div>
              <Input
                label={t('announcements.linkUrlOptional')}
                type="url"
                required={sys.isRequired('link_url')}
                placeholder="https://example.com"
                value={form.link_url}
                onChange={(e) => setForm((f) => ({ ...f, link_url: e.target.value }))}
              />
              <p className="mt-1 text-xs text-slate-400">{t('announcements.linkUrlHint')}</p>
            </div>
          )}

          {/* Images */}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-900">{t('announcements.imagesLabel')}</label>
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
              className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-6 text-center text-sm text-slate-500 hover:border-primary-400 hover:bg-primary-50/40"
            >
              <span className="font-medium text-slate-700">{t('announcements.uploadPrompt')}</span>
              <span className="text-xs text-slate-400">{t('announcements.uploadFormats')}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                className="hidden"
                onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
              />
            </label>
            <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
              <p className="font-medium text-slate-700">
                {t('announcements.imageRatioPrefix')} <span className="text-primary-700">4:3</span> {t('announcements.imageRatioSuffix')}
              </p>
              <p className="mt-1">
                {t('announcements.recommendedSize')}
                {IMAGE_SIZES.map((s, i) => (
                  <span key={s} className="font-medium text-slate-700">{i === 0 ? ' ' : ', '}{s}</span>
                ))}
              </p>
              <p className="mt-1">{t('announcements.imageLimits', { count: MAX_IMAGES })}</p>
            </div>

            {(existingImages.length > 0 || newImagePreviews.length > 0) ? (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {existingImages.map((img) => (
                  <div key={`ex-${img.id}`} className="group relative overflow-hidden rounded-lg border border-slate-200">
                    <img src={img.url} alt={img.original_name || t('announcements.announcementImageAlt')} className="h-24 w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeExistingImage(img.id)}
                      className="absolute end-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/60 text-white opacity-0 transition-opacity group-hover:opacity-100"
                      aria-label={t('announcements.removeImage')}
                    >×</button>
                  </div>
                ))}
                {newImagePreviews.map((p, idx) => (
                  <div key={`new-${idx}`} className="group relative overflow-hidden rounded-lg border border-slate-200">
                    <img src={p.url} alt={p.file.name} className="h-24 w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeNewImage(idx)}
                      className="absolute end-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/60 text-white opacity-0 transition-opacity group-hover:opacity-100"
                      aria-label={t('announcements.removeImage')}
                    >×</button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Input label={t('announcements.publishDate')} type="date" required value={form.publish_date} onChange={(e) => setForm((f) => ({ ...f, publish_date: e.target.value }))} />
            {sys.isVisible('expires_at') && (
              <Input label={t('announcements.expiresOptional')} type="date" required={sys.isRequired('expires_at')} value={form.expires_at} onChange={(e) => setForm((f) => ({ ...f, expires_at: e.target.value }))} />
            )}
          </div>
          {sys.isVisible('audience') && (
            <Select label={t('announcements.audienceLabel')} required={sys.isRequired('audience')} value={form.audience} onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value }))} options={AUDIENCE_OPTIONS} />
          )}
          {sys.isVisible('severity') && (
            <Select label={t('announcements.severityLabel')} required={sys.isRequired('severity')} value={form.severity} onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))} options={SEVERITY_OPTIONS} />
          )}
          {sys.isVisible('is_pinned') && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                checked={form.is_pinned}
                onChange={(e) => setForm((f) => ({ ...f, is_pinned: e.target.checked }))}
                aria-label={t('announcements.pinAria')}
              />
              {t('announcements.pinLabel')}
            </label>
          )}

          {showCustomFields ? (
            <div className="mt-6">
              <DynamicFormFields entityType="announcement" values={form} onChange={setForm} errors={{}} customOnly />
            </div>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={deleteId != null}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
        title={t('announcements.deleteConfirmTitle')}
        message={t('announcements.deleteConfirmMessage')}
        confirmLabel={tc('actions.delete')}
        variant="danger"
      />
    </div>
  );
}
