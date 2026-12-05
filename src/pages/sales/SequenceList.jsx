import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RecordsView, Badge, Button, Modal, Input, Textarea } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { formatDate } from '../../utils/formatters';
import sequencesService from '../../services/sequencesService';
import { ROUTES } from '../../constants/routes';
import { useTranslation } from 'react-i18next';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { deleted, updated, duplicated } from '../../constants/messages';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';

const STATUS_COLOR = { active: 'green', paused: 'yellow', draft: 'gray' };

// Render an engagement rate as "NN%" over a denominator, guarding divide-by-zero
// and showing '—' when there are no enrollments to rate.
const ratePct = (numerator, denominator) => {
  const d = Number(denominator) || 0;
  if (d <= 0) return '—';
  const n = Number(numerator) || 0;
  return `${Math.round((n / d) * 100)}%`;
};

function CreateModal({ onClose, onCreated }) {
  const { t } = useTranslation('sales');
  const [form, setForm] = useState({ name: '', description: '' });
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  const submit = async () => {
    setFormErrors({});
    if (!form.name.trim()) return setFormErrors({ name: t('sequences.nameRequired') });
    try {
      setSaving(true);
      const res = await sequencesService.create({ name: form.name.trim(), description: form.description.trim() || null });
      onCreated(res.data);
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'create', entity: 'the sequence' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('sequences.createSequence')}
      placement="right"
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? t('sequences.creating') : t('sequences.createSequenceButton')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {formErrors.general ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{formErrors.general}</p> : null}
        <Input
          label={t('sequences.name')}
          required
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          placeholder={t('sequences.namePlaceholder')}
          error={formErrors.name}
        />
        <Textarea
          label={t('sequences.description')}
          rows={3}
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          error={formErrors.description}
        />
        <p className="text-xs text-slate-400">{t('sequences.createHint')}</p>
      </div>
    </Modal>
  );
}

export default function SequenceList() {
  const { t } = useTranslation('sales');
  const STATUS_LABELS = { active: t('sequences.statuses.active'), paused: t('sequences.statuses.paused'), draft: t('sequences.statuses.draft') };
  const statusFilterOptions = [
    { value: '', label: t('sequences.statuses.all') },
    { value: 'active', label: t('sequences.statuses.active') },
    { value: 'paused', label: t('sequences.statuses.paused') },
    { value: 'draft', label: t('sequences.statuses.draft') },
  ];
  const boardStages = [
    { value: 'draft', label: t('sequences.statuses.draft') },
    { value: 'active', label: t('sequences.statuses.active') },
    { value: 'paused', label: t('sequences.statuses.paused') },
  ];
  const navigate = useNavigate();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [selectedRows, setSelectedRows] = useState([]);
  const [pendingStatusIds, setPendingStatusIds] = useState([]);

  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await sequencesService.list();
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'sequences' }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openDetail = (seq) => navigate(ROUTES.SALES_SEQUENCE_DETAIL.replace(':id', seq.id));

  const toggleStatus = async (seq) => {
    if (pendingStatusIds.includes(seq.id)) return; // guard against double-click
    const pausing = seq.status === 'active';
    const ok = await confirm(pausing
      ? {
          title: t('sequences.pauseSequence'),
          message: t('sequences.pauseMessage', { name: seq.name }),
          confirmLabel: t('sequences.pause'),
          variant: 'danger',
          requireText: false,
        }
      : {
          title: t('sequences.activateSequence'),
          message: t('sequences.activateMessage', { name: seq.name }),
          confirmLabel: t('sequences.activate'),
          variant: 'info',
        });
    if (!ok) return;
    setPendingStatusIds((ids) => [...ids, seq.id]);
    try {
      if (pausing) await sequencesService.pause(seq.id);
      else await sequencesService.activate(seq.id);
      toast.success(pausing ? t('sequences.sequencePaused') : t('sequences.sequenceActivated'));
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the sequence' }));
    } finally {
      setPendingStatusIds((ids) => ids.filter((id) => id !== seq.id));
    }
  };

  const remove = async (seq) => {
    const ok = await confirm({ title: t('sequences.deleteSequence'), message: t('sequences.deleteMessage', { name: seq.name }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await sequencesService.remove(seq.id); toast.success(deleted('Sequence')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the sequence' })); }
  };

  const duplicate = async (seq) => {
    try { await sequencesService.duplicate(seq.id); toast.success(duplicated('Sequence')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' })); }
  };

  const bulkSetStatus = async (action) => {
    const rows = selectedRows;
    if (!rows.length) return;
    const noun = t('sequences.sequencesCount', { count: rows.length });
    const ok = await confirm(action === 'activate'
      ? {
          title: t('sequences.activateSequences'),
          message: t('sequences.activateBulkMessage', { noun }),
          confirmLabel: t('sequences.activate'),
          variant: 'info',
        }
      : {
          title: t('sequences.pauseSequences'),
          message: t('sequences.pauseBulkMessage', { noun }),
          confirmLabel: t('sequences.pause'),
          variant: 'danger',
          requireText: false,
        });
    if (!ok) return;
    const fn = action === 'activate' ? sequencesService.activate : sequencesService.pause;
    const results = await Promise.allSettled(rows.map((row) => fn(row.id)));
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed) {
      toast.error(t('sequences.bulkPartial', { done: rows.length - failed, total: rows.length, action: action === 'activate' ? t('sequences.activatedAction') : t('sequences.pausedAction'), failed }));
    } else {
      toast.success(action === 'activate' ? t('sequences.sequencesActivated') : t('sequences.sequencesPaused'));
    }
    setSelectedRows([]);
    load();
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => load(),
    remove: (id) => sequencesService.remove(id),
    entityLabel: 'sequences',
    confirm,
    toast,
  });

  const data = useMemo(() => {
    let rows = [...items];

    const term = search.trim().toLowerCase();
    if (term) {
      rows = rows.filter((seq) =>
        [seq.name, seq.description]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(term))
      );
    }

    if (filterValues.status) {
      rows = rows.filter((seq) => seq.status === filterValues.status);
    }

    if (sortBy) {
      const dir = sortOrder === 'desc' ? -1 : 1;
      const isoLike = /^\d{4}-\d{2}-\d{2}/;
      rows.sort((a, b) => {
        const av = a?.[sortBy];
        const bv = b?.[sortBy];
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        const as = String(av);
        const bs = String(bv);
        if (isoLike.test(as) && isoLike.test(bs)) {
          return (new Date(as).getTime() - new Date(bs).getTime()) * dir;
        }
        const an = Number(av);
        const bn = Number(bv);
        if (!Number.isNaN(an) && !Number.isNaN(bn)) return (an - bn) * dir;
        return as.localeCompare(bs) * dir;
      });
    }

    return rows;
  }, [items, search, filterValues, sortBy, sortOrder]);

  const columns = [
    { key: 'name', label: t('sequences.name') },
    {
      key: 'status',
      label: t('sequences.status'),
      render: (v) => <Badge color={STATUS_COLOR[v] || 'gray'}>{STATUS_LABELS[v] || v}</Badge>,
    },
    { key: 'steps_count', label: t('sequences.steps'), render: (v) => v ?? 0 },
    { key: 'enrollments_count', label: t('sequences.total'), render: (v) => v ?? 0 },
    { key: 'active_enrollments_count', label: t('sequences.active'), render: (v) => v ?? 0 },
    { key: 'paused_enrollments_count', label: t('sequences.paused'), render: (v) => v ?? 0 },
    { key: 'completed_enrollments_count', label: t('sequences.completed'), render: (v) => v ?? 0 },
    {
      key: 'opened_count',
      label: t('sequences.openRate'),
      sortable: false,
      render: (_v, row) => ratePct(row.opened_count, row.enrollments_count),
    },
    {
      key: 'replied_count',
      label: t('sequences.replyRate'),
      sortable: false,
      render: (_v, row) => ratePct(row.replied_count, row.enrollments_count),
    },
    { key: 'created_by', label: t('sequences.owner'), render: (v) => v || '—' },
    { key: 'description', label: t('sequences.description'), sortable: false, render: (v) => v || '—' },
    { key: 'created_at', label: t('sequences.created'), render: (v) => (v ? formatDate(v) : '—') },
  ];

  const actions = [
    { label: t('sequences.open'), onClick: (row) => openDetail(row) },
    {
      label: t('sequences.activate'),
      onClick: (row) => toggleStatus(row),
      // Hide for already-active sequences and for empty ones (activating an empty sequence is a silent no-op).
      hidden: (row) => row.status === 'active' || (row.steps_count ?? 0) === 0,
    },
    { label: t('sequences.pause'), onClick: (row) => toggleStatus(row), hidden: (row) => row.status !== 'active' },
    { label: t('sequences.duplicate'), onClick: (row) => duplicate(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => remove(row) },
  ];

  const bulkActions = [
    { label: t('sequences.activate'), onClick: () => bulkSetStatus('activate') },
    { label: t('sequences.pause'), onClick: () => bulkSetStatus('pause') },
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  const filters = [
    { key: 'status', label: t('sequences.status'), options: statusFilterOptions },
  ];

  const metrics = useMemo(() => {
    const totalEnrolled = items.reduce((sum, s) => sum + (s.enrollments_count ?? 0), 0);
    const totalReplied = items.reduce((sum, s) => sum + (s.replied_count ?? 0), 0);
    return [
      { label: t('sequences.title'), value: items.length },
      { label: t('sequences.active'), value: items.filter((s) => s.status === 'active').length },
      { label: t('sequences.activeEnrollments'), value: items.reduce((sum, s) => sum + (s.active_enrollments_count ?? 0), 0) },
      { label: t('sequences.completedEnrollments'), value: items.reduce((sum, s) => sum + (s.completed_enrollments_count ?? 0), 0) },
      { label: t('sequences.avgReplyRate'), value: ratePct(totalReplied, totalEnrolled) },
    ];
  }, [items, t]);

  const boardConfig = {
    stages: boardStages,
    stageKey: 'status',
    cardTitle: (row) => row.name,
    cardSubtitle: (row) => t('sequences.cardSubtitle', { steps: row.steps_count ?? 0, active: row.active_enrollments_count ?? 0, paused: row.paused_enrollments_count ?? 0 }),
    badgeColors: STATUS_COLOR,
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('sequences.title')}
        storageKey="sequences"
        primaryAction={{ label: t('sequences.createSequenceButton'), onClick: () => setCreating(true) }}
        columns={columns}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('sequences.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('sequences.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => openDetail(row)}
        metrics={metrics}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
      />

      {creating ? <CreateModal onClose={() => setCreating(false)} onCreated={(seq) => { setCreating(false); navigate(ROUTES.SALES_SEQUENCE_DETAIL.replace(':id', seq.id)); }} /> : null}
      <ConfirmDialogEl />
    </div>
  );
}
