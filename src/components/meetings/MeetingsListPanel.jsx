import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RecordsView, Badge } from '../../components';
import { formatDate } from '../../utils/formatters';
import { sortRows } from '../../utils/sortRows';
import MeetingFormModal from '../calendar/MeetingFormModal';
import MeetingEditModal from '../calendar/MeetingEditModal';
import meetingService from '../../services/meetingService';
import { useConfirm } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { useTranslation } from 'react-i18next';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';

const statusColors = { scheduled: 'blue', completed: 'green', cancelled: 'gray' };



/**
 * Self-contained meetings list rendered through the shared RecordsView (the
 * Contacts table design): an Upcoming/Past scope quick-filter, search, a
 * "New Meeting" action, and the meetings table with pin/unpin + delete.
 *
 * Defaults to "Upcoming" — meetings that are already over drop out of view but
 * stay reachable under "Past" (history).
 */
export default function MeetingsListPanel() {
  const { t } = useTranslation('calendar');
  const SCOPE_FILTER = [
    { value: 'upcoming', label: t('meetings.upcoming') },
    { value: 'past', label: t('meetings.past') },
  ];
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [pinnedIds, setPinnedIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState(null);
  const [scope, setScope] = useState(''); // '' = all (past + upcoming)
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [refreshTick, setRefreshTick] = useState(0);
  const [editMeeting, setEditMeeting] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // The "Show" quick-filter is multi-select: '' (or both) = all meetings,
      // a single 'upcoming'/'past' narrows the list.
      const sel = String(scope || '').split(',').map((s) => s.trim()).filter(Boolean);
      const scopeParam = sel.length === 1 && (sel[0] === 'upcoming' || sel[0] === 'past') ? sel[0] : 'all';
      const [listRes, widgetRes] = await Promise.all([
        meetingService.list({ per_page: 50, scope: scopeParam }),
        meetingService.widget(),
      ]);
      setItems(listRes.data?.items || []);
      setPinnedIds(new Set((widgetRes.data?.pinned || []).map((p) => p.id)));
      setError(null);
    } catch (err) {
      setError(err.message || t('meetings.failedLoadList'));
    } finally {
      setLoading(false);
    }
  }, [scope, refreshTick]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Open the form when arriving from the global "+ Quick Add → Meeting".
  // TopHeader navigates with ?action=create; also accept ?new=1 for safety.
  useEffect(() => {
    if (searchParams.get('action') === 'create' || searchParams.get('new') === '1') {
      setShowModal(true);
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleDelete = async (meeting) => {
    const ok = await confirm({
      title: t('meetings.deleteTitle'),
      message: t('meetings.deleteMessageList', { title: meeting.title || t('meetings.thisMeeting') }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    await meetingService.remove(meeting.id);
    setRefreshTick((t) => t + 1);
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => setRefreshTick((t) => t + 1),
    remove: (id) => meetingService.remove(id),
    entityLabel: 'meetings',
    confirm,
    toast,
  });

  const bulkActions = [
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  const handleTogglePin = async (m) => {
    const wasPinned = pinnedIds.has(m.id);
    try {
      const res = wasPinned ? await meetingService.unpin(m.id) : await meetingService.pin(m.id);
      setPinnedIds(new Set((res.data || []).map((p) => p.id)));
    } catch (err) {
      setError(err.message || t('meetings.failedUpdatePin'));
    }
  };

  // A freshly scheduled meeting is always upcoming — jump to that scope and
  // force a refetch so it shows even if we were already on "Upcoming".
  const handleCreated = () => {
    setShowModal(false);
    setScope(''); // back to "all" so the new meeting is visible
    setRefreshTick((t) => t + 1);
  };

  // Board view: drag a meeting between status columns to update its status.
  const handleMoveStatus = async (meeting, newStatus) => {
    if (!meeting || !newStatus || meeting.status === newStatus) return;
    // Cancelling a meeting is consequential — confirm before the optimistic update.
    // A cancelled confirm returns (resolves) so BoardView simply snaps the card back
    // to its original column with no error.
    if (newStatus === 'cancelled') {
      const ok = await confirm({
        title: t('meetings.cancelMeeting'),
        message: t('meetings.cancelMeetingMessage', { title: meeting.title || t('meetings.thisMeeting') }),
        confirmLabel: t('meetings.cancelMeeting'),
        variant: 'danger',
        requireText: false,
      });
      if (!ok) return;
    }
    setItems((prev) => prev.map((m) => (m.id === meeting.id ? { ...m, status: newStatus } : m)));
    try {
      await meetingService.update(meeting.id, { status: newStatus });
    } catch (err) {
      setError(err.message || t('meetings.failedUpdateStatus'));
      setRefreshTick((t) => t + 1); // revert optimistic change
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = q ? items.filter((m) => `${m.title || ''} ${m.location || ''}`.toLowerCase().includes(q)) : items;
    return sortRows(base, sortBy, sortOrder);
  }, [items, search, sortBy, sortOrder]);

  const columns = [
    { key: 'title', label: t('meetings.title') },
    { key: 'meeting_date', label: t('meetings.date'), render: (v) => (v ? formatDate(String(v).slice(0, 10)) : '—') },
    {
      key: 'time', label: t('meetings.time'), sortable: false,
      render: (_, m) => (m.start_time ? `${m.start_time}${m.end_time ? ' – ' + m.end_time : ''}` : '—'),
    },
    {
      key: 'location', label: t('meetings.location'), sortable: false,
      render: (_, m) => m.location || (m.meeting_url ? t('meetings.online') : '—'),
    },
    { key: 'status', label: t('meetings.status'), render: (v) => <Badge color={statusColors[v] || 'gray'}>{t(`meetings.status${v ? v[0].toUpperCase() + v.slice(1) : ''}`, { defaultValue: v })}</Badge> },
    {
      key: 'join', label: t('meetings.join'), sortable: false,
      render: (_, m) => (m.meeting_url ? (
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => { e.stopPropagation(); handleTogglePin(m); }}
            title={pinnedIds.has(m.id) ? t('meetings.unpinFromDashboard') : t('meetings.pinToDashboard')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold shadow-sm ${
              pinnedIds.has(m.id)
                ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span className="leading-none">{pinnedIds.has(m.id) ? '★' : '☆'}</span>
            {pinnedIds.has(m.id) ? t('meetings.pinned') : t('meetings.pin')}
          </button>
          <a
            href={m.meeting_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 rounded-md bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white shadow-sm hover:bg-primary-700"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            {t('meetings.joinNow')}
          </a>
        </div>
      ) : (
        <span className="text-xs text-slate-400">—</span>
      )),
    },
    {
      key: 'actions', label: t('meetings.action'), sortable: false,
      render: (_, m) => (
        <div className="flex items-center justify-end gap-3">
          <button onClick={(e) => { e.stopPropagation(); setEditMeeting(m); }} className="text-xs text-slate-600 hover:underline">{t('common:actions.edit')}</button>
          <button onClick={(e) => { e.stopPropagation(); handleDelete(m); }} className="text-xs text-red-600 hover:underline">{t('common:actions.delete')}</button>
        </div>
      ),
    },
  ];

  const boardConfig = {
    stages: [
      { value: 'scheduled', label: t('meetings.statusScheduled') },
      { value: 'completed', label: t('meetings.statusCompleted') },
      { value: 'cancelled', label: t('meetings.statusCancelled') },
    ],
    stageKey: 'status',
    cardTitle: (m) => m.title,
    cardSubtitle: (m) => [
      m.meeting_date ? formatDate(String(m.meeting_date).slice(0, 10)) : null,
      m.start_time ? String(m.start_time).slice(0, 5) : null,
      m.location || (m.meeting_url ? t('meetings.online') : null),
    ].filter(Boolean).join(' · '),
    badgeColors: statusColors,
  };

  const calendarConfig = { dateKey: 'meeting_date', titleKey: (m) => m.title };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      ) : null}

      <RecordsView
        moduleLabel={t('meetings.moduleLabel')}
        storageKey="meetings"
        onRowClick={(m) => navigate(`/meetings/${m.id}`)}
        primaryAction={{ label: t('meetings.addNewMeeting'), onClick: () => setShowModal(true) }}
        importConfig={{ target: 'meeting', label: t('meetings.moduleLabel'), onImported: fetchData }}
        columns={columns}
        data={filtered}
        loading={loading}
        emptyMessage={scope === 'past' ? t('meetings.emptyPast') : scope === 'upcoming' ? t('meetings.emptyUpcoming') : t('meetings.emptyAll')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('meetings.searchMeetingsPlaceholder')}
        filters={[{ key: 'scope', label: t('meetings.show'), options: SCOPE_FILTER }]}
        filterValues={{ scope }}
        onFilterChange={(vals) => setScope(vals.scope || '')}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        boardConfig={boardConfig}
        calendarConfig={calendarConfig}
        onMoveCard={handleMoveStatus}
        allowedViewTypes={['table', 'board', 'calendar']}
        defaultViewType="table"
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
      />

      <MeetingFormModal
        open={showModal}
        onClose={() => setShowModal(false)}
        defaultConferencing="link"
        onCreated={handleCreated}
      />

      <MeetingEditModal
        open={!!editMeeting}
        meeting={editMeeting}
        onClose={() => setEditMeeting(null)}
        onSaved={() => { setEditMeeting(null); setRefreshTick((t) => t + 1); }}
      />

      <ConfirmDialogEl />
    </div>
  );
}
