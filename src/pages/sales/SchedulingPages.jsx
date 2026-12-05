import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RecordsView, Badge, Button, Input, Textarea, Modal, Select, Checkbox } from '../../components';
import { ExternalLinkIcon } from '../../components/records';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import Tooltip from '../../components/ui/Tooltip';
import { formatDate } from '../../utils/formatters';
import schedulingService from '../../services/schedulingService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { created, updated, deleted, duplicated } from '../../constants/messages';
import { useTranslation } from 'react-i18next';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import { timezoneOptionsFor, detectTimezone } from '../../constants/timezones';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DURATION_CHOICES = [15, 30, 45, 60];
const locationTypes = (t) => [
  { value: 'google_meet', label: t('scheduling.locations.google_meet') },
  { value: 'phone', label: t('scheduling.locations.phone') },
  { value: 'in_person', label: t('scheduling.locations.in_person') },
  { value: 'custom', label: t('scheduling.locations.custom') },
];

const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

const browserTz = detectTimezone() || 'UTC';

function emptyForm() {
  return {
    title: '', description: '', location_type: 'google_meet', location_value: '', is_active: true,
    timezone: browserTz, durations: [30], slot_interval: 30, buffer_after: 0, min_notice_hours: 4, rolling_days: 30,
    days: WEEKDAYS.map((_, i) => ({ enabled: i >= 1 && i <= 5, start: '09:00', end: '17:00' })),
  };
}

function formFromPage(page) {
  const av = page.availability || {};
  const weekly = av.weekly_hours || {};
  return {
    title: page.title || '', description: page.description || '',
    location_type: page.location_type || 'google_meet', location_value: page.location_value || '',
    is_active: page.is_active !== false, timezone: av.timezone || browserTz,
    durations: Array.isArray(av.duration_options) && av.duration_options.length ? av.duration_options.map(Number) : [30],
    slot_interval: Number(av.slot_interval) || 30, buffer_after: Number(av.buffer_after) || 0,
    min_notice_hours: Number(av.min_notice_hours) || 0, rolling_days: Number(av.rolling_days) || 30,
    days: WEEKDAYS.map((_, i) => {
      const win = (weekly[String(i)] || [])[0];
      return { enabled: Boolean(win), start: win?.start || '09:00', end: win?.end || '17:00' };
    }),
  };
}

function payloadFromForm(form) {
  const weekly_hours = {};
  form.days.forEach((d, i) => { if (d.enabled) weekly_hours[String(i)] = [{ start: d.start, end: d.end }]; });
  return {
    title: form.title.trim(), description: form.description.trim() || null,
    location_type: form.location_type, location_value: form.location_value.trim() || null, is_active: form.is_active,
    availability: {
      timezone: form.timezone, duration_options: form.durations.slice().sort((a, b) => a - b),
      slot_interval: Number(form.slot_interval), buffer_before: 0, buffer_after: Number(form.buffer_after),
      min_notice_hours: Number(form.min_notice_hours), rolling_days: Number(form.rolling_days), weekly_hours,
    },
  };
}

function PageModal({ initial, onClose, onSaved }) {
  const { t } = useTranslation('sales');
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const isEdit = Boolean(initial.id);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setDay = (i, patch) => setForm((f) => ({ ...f, days: f.days.map((d, idx) => (idx === i ? { ...d, ...patch } : d)) }));
  const toggleDuration = (d) => setForm((f) => ({
    ...f, durations: f.durations.includes(d) ? f.durations.filter((x) => x !== d) : [...f.durations, d],
  }));

  const submit = async () => {
    setFormErrors({});
    if (!form.title.trim()) return setFormErrors({ title: t('scheduling.titleRequired') });
    if (form.durations.length === 0) return setFormErrors({ general: t('scheduling.lengthRequired') });
    if (!form.days.some((d) => d.enabled)) return setFormErrors({ general: t('scheduling.dayRequired') });
    try {
      setSaving(true);
      const payload = payloadFromForm(form);
      const res = isEdit ? await schedulingService.update(initial.id, payload) : await schedulingService.create(payload);
      onSaved(res.data, isEdit);
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'the scheduling page' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const locationValueLabel = form.location_type === 'in_person'
    ? t('scheduling.address')
    : form.location_type === 'phone' ? t('scheduling.phoneNumber') : t('scheduling.meetingLink');

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? t('scheduling.editPage') : t('scheduling.createPage')}
      size="lg"
      placement="right"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? t('common:actions.loading') : isEdit ? t('common:actions.save') : t('scheduling.createPage')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {formErrors.general ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{formErrors.general}</p> : null}

        <Input
          label={t('scheduling.titleLabel')}
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder={t('scheduling.titlePlaceholder')}
          error={formErrors.title}
        />

        <Textarea
          label={t('scheduling.description')}
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          rows={2}
          placeholder={t('scheduling.descriptionPlaceholder')}
          error={formErrors.description}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label={t('scheduling.location')}
            value={form.location_type}
            onChange={(e) => set('location_type', e.target.value)}
            options={locationTypes(t)}
            error={formErrors.location_type}
          />
          {form.location_type !== 'google_meet' ? (
            <Input
              label={locationValueLabel}
              value={form.location_value}
              onChange={(e) => set('location_value', e.target.value)}
              error={formErrors.location_value}
            />
          ) : null}
        </div>

        <div>
          <label className={labelClass}>{t('scheduling.meetingLengths')}</label>
          <div className="flex flex-wrap gap-2">
            {DURATION_CHOICES.map((d) => (
              <button key={d} type="button" onClick={() => toggleDuration(d)}
                className={`rounded-lg border px-3 py-1.5 text-sm ${form.durations.includes(d)
                  ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                {t('scheduling.minutes', { count: d })}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Input label={t('scheduling.slotInterval')} type="number" min={5} max={240} value={form.slot_interval} onChange={(e) => set('slot_interval', e.target.value)} />
          <Input label={t('scheduling.bufferAfter')} type="number" min={0} max={240} value={form.buffer_after} onChange={(e) => set('buffer_after', e.target.value)} />
          <Input label={t('scheduling.minNotice')} type="number" min={0} max={720} value={form.min_notice_hours} onChange={(e) => set('min_notice_hours', e.target.value)} />
          <Input label={t('scheduling.daysOut')} type="number" min={1} max={365} value={form.rolling_days} onChange={(e) => set('rolling_days', e.target.value)} />
        </div>

        <Select
          label={t('scheduling.timezone')}
          value={form.timezone}
          onChange={(e) => set('timezone', e.target.value)}
          options={timezoneOptionsFor(form.timezone, t('scheduling.selectTimezone'))}
          searchable
          placeholder={t('scheduling.selectTimezone')}
        />

        <div>
          <label className={labelClass}>{t('scheduling.weeklyAvailability')}</label>
          <div className="space-y-1.5">
            {form.days.map((d, i) => (
              <div key={i} className="flex items-center gap-3">
                <label className="flex w-20 items-center gap-2 text-sm text-slate-700">
                  <Checkbox checked={d.enabled} onChange={(e) => setDay(i, { enabled: e.target.checked })} aria-label={t(`scheduling.weekdays.${WEEKDAY_KEYS[i]}`)} />
                  {t(`scheduling.weekdays.${WEEKDAY_KEYS[i]}`)}
                </label>
                <input type="time" value={d.start} disabled={!d.enabled} onChange={(e) => setDay(i, { start: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-sm disabled:bg-slate-100 disabled:text-slate-400" />
                <span className="text-slate-400">–</span>
                <input type="time" value={d.end} disabled={!d.enabled} onChange={(e) => setDay(i, { end: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-sm disabled:bg-slate-100 disabled:text-slate-400" />
              </div>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <Checkbox checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} />
          {t('scheduling.activeAcceptsBookings')}
        </label>
      </div>
    </Modal>
  );
}

export default function SchedulingPages() {
  const { t } = useTranslation('sales');
  const LOCATION_TYPES = locationTypes(t);
  const LOCATION_LABELS = LOCATION_TYPES.reduce((acc, l) => { acc[l.value] = l.label; return acc; }, {});
  const statusFilterOptions = [
    { value: '', label: t('sequences.statuses.all') },
    { value: 'active', label: t('scheduling.statuses.active') },
    { value: 'inactive', label: t('scheduling.statuses.inactive') },
  ];
  const locationFilterOptions = [
    { value: '', label: t('scheduling.allLocations') },
    ...LOCATION_TYPES.map((l) => ({ value: l.value, label: l.label })),
  ];
  const toast = useToast();
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [selectedRows, setSelectedRows] = useState([]);

  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', location_type: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await schedulingService.list();
      setPages(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'scheduling pages' }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // Deep-link from the "Create your booking link" setup step (?new=1) opens the
  // create form straight away, then drops the param so a refresh won't reopen it.
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setModal(emptyForm());
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleSaved = (page, isEdit) => { setModal(null); toast.success(isEdit ? updated('Scheduling page') : created('Scheduling page')); load(); };

  const copyLink = async (url) => {
    if (!url) return;
    try { await navigator.clipboard.writeText(url); toast.success(t('scheduling.bookingLinkCopied')); }
    catch { toast.info(t('scheduling.copyFailedLink', { url })); }
  };

  const openPreview = (url) => {
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  };

  const copyEmbed = async (page) => {
    if (!page.public_url) return;
    const snippet = `<iframe src="${page.public_url}" width="100%" height="700" frameborder="0"></iframe>`;
    try { await navigator.clipboard.writeText(snippet); toast.success(t('scheduling.embedCodeCopied')); }
    catch { toast.info(t('scheduling.copyFailedEmbed', { snippet })); }
  };

  // Flip is_active, sending the full availability payload so the backend's required
  // availability validation passes. Optimistic with revert-on-throw.
  const toggleActive = async (page) => {
    const next = !(page.is_active !== false);
    const ok = await confirm(next ? {
      title: t('scheduling.activatePage'),
      message: t('scheduling.activateMessage', { title: page.title }),
      confirmLabel: t('scheduling.activate'), variant: 'info',
    } : {
      title: t('scheduling.pausePage'),
      message: t('scheduling.pauseMessage', { title: page.title }),
      confirmLabel: t('scheduling.pause'), variant: 'danger', requireText: false,
    });
    if (!ok) return;
    setPages((prev) => prev.map((p) => (p.id === page.id ? { ...p, is_active: next } : p)));
    try {
      const payload = { ...payloadFromForm(formFromPage(page)), is_active: next };
      const res = await schedulingService.update(page.id, payload);
      const saved = res.data;
      setPages((prev) => prev.map((p) => (p.id === page.id ? saved : p)));
      toast.success(updated('Scheduling page'));
    } catch (err) {
      setPages((prev) => prev.map((p) => (p.id === page.id ? { ...p, is_active: page.is_active } : p)));
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the scheduling page' }));
    }
  };

  const duplicate = async (page) => {
    try {
      // Server auto-generates a fresh slug for the cloned page.
      await schedulingService.create(payloadFromForm(formFromPage(page)));
      toast.success(duplicated('Scheduling page'));
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'the scheduling page' }));
    }
  };

  const remove = async (page) => {
    const ok = await confirm({
      title: t('scheduling.deletePage'),
      message: t('scheduling.deleteMessage', { title: page.title }),
      confirmLabel: t('common:actions.delete'), variant: 'danger',
    });
    if (!ok) return;
    try { await schedulingService.remove(page.id); toast.success(deleted('Scheduling page')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the scheduling page' })); }
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => load(),
    remove: (id) => schedulingService.remove(id),
    entityLabel: 'pages',
    confirm,
    toast,
  });

  // Client-side search + filter + sort over the full fetched array (no server pagination).
  const data = useMemo(() => {
    let rows = pages.slice();

    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter((p) =>
        [p.title, p.description, p.public_url, LOCATION_LABELS[p.location_type] || p.location_type]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }

    if (filterValues.status) {
      const wantActive = filterValues.status === 'active';
      rows = rows.filter((p) => (p.is_active !== false) === wantActive);
    }

    if (filterValues.location_type) {
      rows = rows.filter((p) => p.location_type === filterValues.location_type);
    }

    if (sortBy) {
      const dir = sortOrder === 'desc' ? -1 : 1;
      const getVal = (p) => {
        switch (sortBy) {
          case 'status': return p.is_active !== false ? 'Active' : 'Inactive';
          case 'location_type': return LOCATION_LABELS[p.location_type] || p.location_type || '';
          case 'bookings_count': return Number(p.bookings_count ?? 0);
          case 'created_at': return p.created_at || '';
          default: return p[sortBy];
        }
      };
      rows.sort((a, b) => {
        const av = getVal(a);
        const bv = getVal(b);
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        const as = String(av);
        const bs = String(bv);
        // ISO date strings compare correctly lexicographically.
        return as.localeCompare(bs, undefined, { numeric: true }) * dir;
      });
    }

    return rows;
  }, [pages, search, filterValues, sortBy, sortOrder, t]);

  const metrics = useMemo(() => {
    const total = pages.length;
    const active = pages.filter((p) => p.is_active !== false).length;
    const inactive = total - active;
    const bookings = pages.reduce((sum, p) => sum + Number(p.bookings_count ?? 0), 0);
    return [
      { label: t('scheduling.totalPages'), value: total },
      { label: t('scheduling.active'), value: active },
      { label: t('scheduling.inactive'), value: inactive },
      { label: t('scheduling.totalBookings'), value: bookings },
    ];
  }, [pages, t]);

  const columns = [
    { key: 'title', label: t('scheduling.titleLabel') },
    {
      key: 'durations',
      label: t('scheduling.lengths'),
      sortable: false,
      render: (_, row) => {
        const opts = row.availability?.duration_options || [];
        return opts.length ? t('scheduling.minutes', { count: opts.join(', ') }) : '—';
      },
    },
    {
      key: 'location_type',
      label: t('scheduling.location'),
      render: (v) => LOCATION_LABELS[v] || v || '—',
    },
    { key: 'bookings_count', label: t('scheduling.booked'), render: (v) => v ?? 0 },
    {
      key: 'public_url',
      label: t('scheduling.bookingLink'),
      sortable: false,
      render: (v) =>
        v ? (
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-xs text-slate-500">{v}</span>
            <Tooltip title={t('scheduling.copyLink')} description={t('scheduling.copyLinkDesc')}>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); copyLink(v); }}
              className="shrink-0 text-slate-300 transition-colors hover:text-slate-600"
              aria-label={t('scheduling.copyLink')}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </button>
            </Tooltip>
            <Tooltip title={t('scheduling.openBookingPage')} description={t('scheduling.openBookingPageDesc')}>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); openPreview(v); }}
              className="shrink-0 text-slate-300 transition-colors hover:text-slate-600"
              aria-label={t('scheduling.openBookingPage')}
            >
              <ExternalLinkIcon />
            </button>
            </Tooltip>
          </div>
        ) : (
          '—'
        ),
    },
    {
      key: 'created_at',
      label: t('scheduling.created'),
      render: (v) => (v ? formatDate(v) : '—'),
    },
    {
      key: 'status',
      label: t('scheduling.status'),
      render: (_, row) => <Badge color={row.is_active ? 'green' : 'gray'}>{row.is_active ? t('scheduling.active') : t('scheduling.inactive')}</Badge>,
    },
  ];

  const actions = [
    { label: t('scheduling.copyLink'), onClick: (row) => copyLink(row.public_url), hidden: (row) => !row.public_url },
    { label: t('scheduling.copyEmbedCode'), onClick: (row) => copyEmbed(row), hidden: (row) => !row.public_url },
    { label: t('scheduling.preview'), onClick: (row) => openPreview(row.public_url), hidden: (row) => !row.public_url },
    { label: t('common:actions.edit'), onClick: (row) => setModal({ ...formFromPage(row), id: row.id }) },
    { label: t('scheduling.pause'), onClick: (row) => toggleActive(row), hidden: (row) => row.is_active === false },
    { label: t('scheduling.activate'), onClick: (row) => toggleActive(row), hidden: (row) => row.is_active !== false },
    { label: t('scheduling.duplicate'), onClick: (row) => duplicate(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => remove(row) },
  ];

  const bulkActions = [{ label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  const filters = [
    { key: 'status', label: t('scheduling.status'), options: statusFilterOptions },
    { key: 'location_type', label: t('scheduling.location'), options: locationFilterOptions },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('scheduling.title')}
        storageKey="scheduling-pages"
        primaryAction={{ label: t('scheduling.createPage'), onClick: () => setModal(emptyForm()) }}
        columns={columns}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('scheduling.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('scheduling.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => setModal({ ...formFromPage(row), id: row.id })}
        metrics={metrics}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
      />

      {modal ? <PageModal initial={modal} onClose={() => setModal(null)} onSaved={handleSaved} /> : null}
      <ConfirmDialogEl />
    </div>
  );
}
