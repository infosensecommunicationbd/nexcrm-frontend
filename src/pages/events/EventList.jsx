import { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { RecordsView, Button, Modal, Input, Select, Textarea, Badge } from '../../components';
import ConfirmDialog, { useConfirm } from '../../components/ui/ConfirmDialog';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import eventService from '../../services/eventService';
import { sortRows } from '../../utils/sortRows';
import { todayInput } from '../../utils/formatters';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';

const EMPTY = {
  title: '', description: '', start_date: todayInput(),
  end_date: '', start_time: '', end_time: '', location: '',
  event_type: 'general', visibility: 'organization', all_day: true,
  announce: false, custom_fields: {},
};

import i18n from '../../i18n';
const TYPE_VALUES = ['general', 'training', 'workshop', 'offsite', 'town_hall', 'conference', 'webinar', 'celebration'];
const eventTypeLabel = (v) => i18n.t(`marketing:enums.eventType.${v}`, { defaultValue: v });
const TYPE_OPTIONS = TYPE_VALUES.map((v) => ({ value: v, label: eventTypeLabel(v) }));

const TYPE_COLORS = {
  general: 'gray', training: 'blue', workshop: 'yellow', offsite: 'green',
  town_hall: 'navy', conference: 'red', webinar: 'blue', celebration: 'orange',
};

// Short helper shown under the Event type dropdown so the chooser knows what
// each type means (keyed by the same values as TYPE_OPTIONS).
const typeDescription = (v) => i18n.t(`marketing:enums.eventTypeDescriptions.${v}`, { defaultValue: '' });
const TYPE_FILTER = [{ value: '', label: i18n.t('marketing:events.allTypes') }, ...TYPE_OPTIONS];

// Auto-populated HR celebrations (birthdays / anniversaries) come back as
// read-only `virtual` rows with these synthetic event types. Badge only
// supports a fixed palette (see Badge.jsx), so map to its supported colors.
const PEOPLE_LABELS = {
  birthday: i18n.t('marketing:enums.peopleType.birthday'),
  work_anniversary: i18n.t('marketing:enums.peopleType.work_anniversary'),
  marriage_anniversary: i18n.t('marketing:enums.peopleType.marriage_anniversary'),
};
const PEOPLE_COLORS = { birthday: 'orange', work_anniversary: 'green', marriage_anniversary: 'navy' };
const ALL_TYPE_LABELS = { ...Object.fromEntries(TYPE_VALUES.map((v) => [v, eventTypeLabel(v)])), ...PEOPLE_LABELS };
const allTypeLabel = (v) => ALL_TYPE_LABELS[v] || eventTypeLabel(v);
const ALL_TYPE_COLORS = { ...TYPE_COLORS, ...PEOPLE_COLORS };
const CELEBRATION_FILTER = [
  { value: '', label: i18n.t('marketing:events.showCelebrations') },
  { value: 'hide', label: i18n.t('marketing:events.hideCelebrations') },
];

// API serializes dates as ISO datetime (e.g. 2026-05-31T00:00:00.000000Z);
// date inputs expect YYYY-MM-DD. Slice rather than `new Date(...)` so we never
// shift the day across timezones.
const toDateInput = (v) => (v ? String(v).slice(0, 10) : '');
const fmtDate = (v) => toDateInput(v) || '—';

export default function EventList() {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  // Auto-open the create form when arriving from Quick Add (/events?action=create).
  const [showModal, setShowModal] = useState(() => searchParams.get('action') === 'create');
  const [editingId, setEditingId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const sys = useSystemFieldConfig('event', ['title', 'start_date']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ event_type: '', celebrations: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [deleteId, setDeleteId] = useState(null);
  const [announcingId, setAnnouncingId] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  // Active RecordsView mode (table/calendar/…). The calendar needs every
  // celebration occurrence on its real date; the flat list wants one per person.
  const [viewMode, setViewMode] = useState('table');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // include_people folds in read-only birthday/anniversary rows (the backend
      // defaults the projection window to this year → end of next year).
      // people_all=1 (calendar view) returns every occurrence instead of just the
      // next upcoming one per person, so each birthday/anniversary lands on its day.
      const params = { include_people: 1, page: 1, per_page: 100 };
      if (viewMode === 'calendar') params.people_all = 1;
      const first = await eventService.list(params);
      const rows = [...(first.data?.items || [])];
      // The backend paginates (per_page capped at 100), so page through the rest —
      // otherwise older events silently vanish from the list, past calendar months,
      // and the metric cards. Celebrations are appended outside pagination on every
      // response, so only page 1 asks for them (include_people) to avoid duplicates.
      const lastPage = Math.min(first.data?.pagination?.last_page || 1, 200);
      for (let page = 2; page <= lastPage; page += 1) {
        const res = await eventService.list({ page, per_page: 100 });
        rows.push(...(res.data?.items || []));
      }
      setItems(rows);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'events' }));
    } finally {
      setLoading(false);
    }
  }, [viewMode]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Strip the one-shot Quick Add trigger from the URL after we've consumed it,
  // so switching views or remounting doesn't re-open the form.
  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY);
    setShowModal(true);
  };

  const openEdit = (row) => {
    setDetail(null);
    setEditingId(row.id);
    setForm({
      title: row.title || '',
      description: row.description || '',
      start_date: toDateInput(row.start_date) || EMPTY.start_date,
      end_date: toDateInput(row.end_date),
      start_time: row.start_time || '',
      end_time: row.end_time || '',
      location: row.location || '',
      event_type: row.event_type || 'general',
      visibility: row.visibility || 'organization',
      all_day: row.all_day ?? true,
      custom_fields: row.custom_fields || {},
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingId(null);
    setForm(EMPTY);
  };

  // Real-time validation: an end date earlier than the start date is invalid.
  const dateError = form.start_date && form.end_date && form.end_date < form.start_date
    ? t('events.endDateError')
    : null;

  const handleSave = async () => {
    const sysErrors = sys.missingRequired(form);
    if (Object.keys(sysErrors).length > 0) {
      toast.error(Object.values(sysErrors)[0]);
      return;
    }
    if (!form.title || !form.start_date) {
      toast.error(t('events.titleRequired'));
      return;
    }
    if (dateError) {
      toast.error(dateError);
      return;
    }
    setSaving(true);
    try {
      const { announce, ...payload } = form;
      if (!payload.end_date) delete payload.end_date;
      if (!payload.start_time) delete payload.start_time;
      if (!payload.end_time) delete payload.end_time;
      if (!payload.location) delete payload.location;
      if (editingId) {
        await eventService.update(editingId, payload);
        toast.success(t('toasts.eventUpdated'));
      } else {
        const res = await eventService.create(payload);
        toast.success(t('toasts.eventCreated'));
        // Optional publish-on-create. A publish failure must not lose the event,
        // so it's caught separately and surfaced as a soft warning.
        if (announce && res?.data?.id) {
          try {
            await eventService.announce(res.data.id);
          } catch {
            toast.error(t('events.publishFailedAfterCreate'));
          }
        }
      }
      closeModal();
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'event' }));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const id = deleteId;
    if (id == null) return;
    setDeleteId(null);
    await eventService.remove(id);
    setDetail((current) => (current?.id === id ? null : current));
    fetchData();
  };

  // Bulk delete only applies to real events — virtual celebration rows are
  // read-only, so silently skip any that slipped into the selection (e.g. via
  // "select all").
  const handleBulkDelete = async () => {
    const deletable = items.filter((e) => !e.virtual && selectedRows.includes(e.id)).map((e) => e.id);
    if (deletable.length === 0) { setSelectedRows([]); return; }
    const ok = await confirm({
      title: t('events.bulkDeleteTitle'),
      message: t('events.bulkDelete', { count: deletable.length }),
      confirmLabel: tc('actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await Promise.all(deletable.map((id) => eventService.remove(id)));
      setDetail((current) => (current && deletable.includes(current.id) ? null : current));
      setSelectedRows([]);
      toast.success(t('events.bulkDeleted', { count: deletable.length }));
      fetchData();
    } catch (err) {
      // Action failures toast — the full-page ErrorState is reserved for list-load failures.
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'the selected events' }));
    }
  };

  const handleAnnounce = async (row) => {
    if (!row || row.virtual || row.announcement_id) return;
    setAnnouncingId(row.id);
    try {
      const res = await eventService.announce(row.id);
      // Reflect the real announcement id (numeric) rather than a boolean so the
      // drawer's state matches what a refetch will return.
      const newId = res?.data?.id ?? true;
      setDetail((current) => (current?.id === row.id ? { ...current, announcement_id: newId } : current));
      toast.success(t('toasts.announcementPublished'));
      fetchData();
    } catch (err) {
      // Action failures toast — the full-page ErrorState is reserved for list-load failures.
      toast.error(getErrorMessage(err, { action: 'create', entity: 'the announcement' }));
    } finally {
      setAnnouncingId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = items.filter((e) => {
      if (filterValues.celebrations === 'hide' && e.virtual) return false;
      if (filterValues.event_type && e.event_type !== filterValues.event_type) return false;
      if (q && !(`${e.title} ${e.description || ''} ${e.location || ''}`.toLowerCase().includes(q))) return false;
      return true;
    });
    return sortRows(base, sortBy, sortOrder);
  }, [items, search, filterValues, sortBy, sortOrder]);

  // Top-of-page metric cards (shown via the Metrics toggle). Computed over the
  // filtered set so they track the active search/filters.
  const metrics = useMemo(() => {
    const pad = (n) => String(n).padStart(2, '0');
    const now = new Date();
    const todayISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const monthPrefix = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
    const in30 = new Date(now);
    in30.setDate(in30.getDate() + 30);
    const in30ISO = `${in30.getFullYear()}-${pad(in30.getMonth() + 1)}-${pad(in30.getDate())}`;

    let events = 0;
    let celebrations = 0;
    let thisMonth = 0;
    let upcoming = 0;
    filtered.forEach((e) => {
      if (e.virtual) celebrations += 1; else events += 1;
      const d = toDateInput(e.start_date);
      if (d && d.startsWith(monthPrefix)) thisMonth += 1;
      if (d && d >= todayISO && d <= in30ISO) upcoming += 1;
    });

    return [
      { label: t('events.eventsMetric'), value: events },
      { label: t('events.celebrationsMetric'), value: celebrations },
      { label: t('events.thisMonth'), value: thisMonth },
      { label: t('events.upcoming30'), value: upcoming },
    ];
  }, [filtered]);

  const handleCellSave = async (row, key, value) => {
    const v = value;
    const prev = { [key]: row[key] };
    setItems((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try { await eventService.update(row.id, { [key]: v }); }
    catch (err) { setItems((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = [
    { key: 'title', label: t('fields.title'), editable: true, editType: 'text' },
    { key: 'event_type', label: t('fields.type'), editable: true, editType: 'select', editOptions: TYPE_OPTIONS, render: (v) => <Badge color={ALL_TYPE_COLORS[v] || 'gray'}>{allTypeLabel(v)}</Badge> },
    { key: 'start_date', label: t('fields.startDate'), render: (v) => fmtDate(v) },
    { key: 'end_date', label: t('fields.endDate'), render: (v, row) => fmtDate(v || row.start_date) },
    { key: 'location', label: t('fields.location'), sortable: false, editable: true, editType: 'text', render: (v) => v || '—' },
  ];

  // Virtual celebration rows are read-only — only "View" applies. "Publish as
  // announcement" is hidden once an event is already linked to one.
  const actions = [
    { label: tc('actions.view'), onClick: (row) => setDetail(row) },
    { label: tc('actions.edit'), requires: 'edit', hidden: (row) => row.virtual, onClick: (row) => openEdit(row) },
    {
      label: t('events.publishAsAnnouncement'),
      requires: 'edit',
      hidden: (row) => row.virtual || !!row.announcement_id,
      onClick: (row) => handleAnnounce(row),
    },
    { label: tc('actions.delete'), variant: 'danger', hidden: (row) => row.virtual, onClick: (row) => setDeleteId(row.id) },
  ];

  const bulkActions = [
    { label: tc('actions.delete'), variant: 'danger', onClick: handleBulkDelete },
  ];

  const filters = [
    { key: 'event_type', label: t('fields.type'), options: TYPE_FILTER },
    { key: 'celebrations', label: t('events.celebrationsFilter'), options: CELEBRATION_FILTER },
  ];

  const calendarConfig = { dateKey: 'start_date', titleKey: (e) => e.title };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      ) : null}

      <RecordsView
        moduleLabel={t('events.moduleLabel')}
        storageKey="events"
        primaryAction={{ label: t('events.newEvent'), onClick: openCreate }}
        importConfig={{ target: 'event', label: t('events.moduleLabel'), onImported: fetchData }}
        columns={columns}
        data={filtered}
        loading={loading}
        emptyMessage={t('events.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('events.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        metrics={metrics}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        onCellSave={handleCellSave}
        onRowClick={(row) => (row.virtual ? setDetail(row) : navigate(`/events/${row.id}`))}
        calendarConfig={calendarConfig}
        allowedViewTypes={['table', 'calendar']}
        defaultViewType="table"
        onViewModeChange={setViewMode}
      />

      {/* Detail drawer */}
      <Modal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={t('events.eventTitle')}
        placement="right"
        footer={detail ? (
          detail.virtual ? (
            <div className="flex w-full justify-end">
              <Button variant="secondary" onClick={() => setDetail(null)}>{tc('actions.close')}</Button>
            </div>
          ) : (
            <div className="flex w-full items-center justify-between gap-2">
              <Button variant="danger" onClick={() => setDeleteId(detail.id)}>{tc('actions.delete')}</Button>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setDetail(null)}>{tc('actions.close')}</Button>
                {!detail.announcement_id ? (
                  <Button variant="secondary" onClick={() => handleAnnounce(detail)} disabled={announcingId === detail.id}>
                    {announcingId === detail.id ? t('shared.publishing') : t('events.publishAsAnnouncementButton')}
                  </Button>
                ) : null}
                <Button onClick={() => openEdit(detail)}>{tc('actions.edit')}</Button>
              </div>
            </div>
          )
        ) : null}
      >
        {detail ? (
          <div className="space-y-5">
            <div>
              <h3 className="text-xl font-semibold text-slate-900">{detail.title}</h3>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge color={ALL_TYPE_COLORS[detail.event_type] || 'gray'}>{allTypeLabel(detail.event_type)}</Badge>
                {detail.announcement_id ? <Badge color="green">{t('events.announced')}</Badge> : null}
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-slate-500">{t('fields.startDate')}</dt>
                <dd className="font-medium text-slate-800">{fmtDate(detail.start_date)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">{t('fields.endDate')}</dt>
                <dd className="font-medium text-slate-800">{fmtDate(detail.end_date || detail.start_date)}</dd>
              </div>
              {detail.start_time || detail.end_time ? (
                <div className="col-span-2">
                  <dt className="text-slate-500">{t('fields.time')}</dt>
                  <dd className="font-medium text-slate-800">
                    {detail.all_day ? t('fields.allDay') : `${detail.start_time || '—'}${detail.end_time ? ` – ${detail.end_time}` : ''}`}
                  </dd>
                </div>
              ) : null}
              <div className="col-span-2">
                <dt className="text-slate-500">{t('fields.location')}</dt>
                <dd className="font-medium text-slate-800">{detail.location || '—'}</dd>
              </div>
            </dl>

            <div>
              <div className="mb-1 text-sm text-slate-500">{t('fields.description')}</div>
              {detail.description ? (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{detail.description}</p>
              ) : (
                <p className="text-sm italic text-slate-400">{t('events.noDescription')}</p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={showModal}
        onClose={closeModal}
        title={editingId ? t('events.editEvent') : t('events.addEventTitle')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeModal}>{tc('actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving || !!dateError}>{saving ? tc('actions.saving') : editingId ? t('shared.saveChanges') : t('events.addEvent')}</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input label={t('fields.title')} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
          {sys.isVisible('description') && (
            <Textarea
              label={t('fields.description')}
              rows={3}
              required={sys.isRequired('description')}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          )}
          <div className="grid grid-cols-2 gap-2">
            <Input label={t('fields.startDate')} type="date" required value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} />
            {sys.isVisible('end_date') && (
              <Input label={t('events.endDateOptional')} type="date" required={sys.isRequired('end_date')} value={form.end_date} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} error={dateError} />
            )}
          </div>
          {sys.isVisible('location') && (
            <Input label={t('fields.location')} required={sys.isRequired('location')} value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} />
          )}
          {sys.isVisible('event_type') && (
            <div>
              <Select label={t('events.eventTypeLabel')} required={sys.isRequired('event_type')} value={form.event_type} onChange={(e) => setForm((f) => ({ ...f, event_type: e.target.value }))} options={TYPE_OPTIONS} />
              {typeDescription(form.event_type) ? (
                <p className="mt-1 text-xs text-slate-500">{typeDescription(form.event_type)}</p>
              ) : null}
            </div>
          )}
          {!editingId ? (
            <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                checked={!!form.announce}
                onChange={(e) => setForm((f) => ({ ...f, announce: e.target.checked }))}
              />
              <span>
                {t('events.alsoPublish')}
                <span className="block text-xs text-slate-500">{t('events.alsoPublishNote')}</span>
              </span>
            </label>
          ) : null}
          <div className="mt-6">
            <DynamicFormFields entityType="event" values={form} onChange={setForm} errors={{}} customOnly />
          </div>
        </div>
      </Modal>

      <ConfirmDialogEl />

      <ConfirmDialog
        isOpen={deleteId != null}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
        title={t('events.deleteConfirmTitle')}
        message={t('events.deleteConfirmMessage')}
        confirmLabel={tc('actions.delete')}
        variant="danger"
      />
    </div>
  );
}
