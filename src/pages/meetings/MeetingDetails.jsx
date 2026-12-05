import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  LoadingState, ErrorState, EmptyState, Badge, Button, Card,
  RecordDetailShell, RelatedRecordsCard, RecordMetaCard, InlineField,
} from '../../components';
import UserAvatar from '../../components/ui/UserAvatar';
import { formatDate } from '../../utils/formatters';
import meetingService from '../../services/meetingService';
import MeetingEditModal from '../../components/calendar/MeetingEditModal';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { saved, updated } from '../../constants/messages';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../utils/apiError';

const I = {
  overview: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  video: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
};

const STATUS_BADGE = { scheduled: 'blue', completed: 'green', cancelled: 'red' };


const fmtTime = (t) => (t ? String(t).slice(0, 5) : ''); // 'HH:MM:SS' → 'HH:MM'

export default function MeetingDetails() {
  const { t } = useTranslation('calendar');
  const STATUS_OPTIONS = [
    { value: 'scheduled', label: t('meetings.statusScheduled') },
    { value: 'completed', label: t('meetings.statusCompleted') },
    { value: 'cancelled', label: t('meetings.statusCancelled') },
  ];
  const statusLabel = (v) => t(`meetings.status${v ? v[0].toUpperCase() + v.slice(1) : ''}`, { defaultValue: v });
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();

  const [data, setData] = useState(null); // { meeting, attendee_users }
  const [pinned, setPinned] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  const fetchMeeting = useCallback(async ({ silent = false } = {}) => {
    if (!silent) { setLoading(true); setNotFound(false); }
    setError(null);
    const [meetingRes, widgetRes] = await Promise.allSettled([meetingService.get(id), meetingService.widget()]);
    if (meetingRes.status === 'fulfilled') {
      setData(meetingRes.value.data);
    } else if (!silent) {
      const err = meetingRes.reason;
      const status = err?.status ?? err?.response?.status;
      if (status === 404) { setNotFound(true); setData(null); }
      else setError(err?.message || t('meetings.failedLoad'));
    }
    if (widgetRes.status === 'fulfilled') setPinned(widgetRes.value.data?.pinned || []);
    if (!silent) setLoading(false);
  }, [id]);

  useEffect(() => { fetchMeeting(); }, [fetchMeeting]);

  const meeting = data?.meeting;
  const attendees = data?.attendee_users || [];

  const saveField = async (field, value) => {
    await meetingService.update(id, { [field]: value === '' ? null : value });
    await fetchMeeting({ silent: true });
    toast.success(saved);
  };

  // Inline Status save: cancelling a meeting is consequential — confirm first. A
  // cancelled confirm returns silently, so InlineField closes edit mode and keeps
  // showing the server value (the original status), no error.
  const saveStatusField = async (value) => {
    if (value === 'cancelled') {
      const ok = await confirm({
        title: t('meetings.cancelMeeting'),
        message: t('meetings.cancelMeetingMessage', { title: meeting?.title || t('meetings.thisMeeting') }),
        confirmLabel: t('meetings.cancelMeeting'),
        variant: 'danger',
        requireText: false,
      });
      if (!ok) return;
    }
    await saveField('status', value);
  };

  const handleTogglePin = async () => {
    if (!meeting || pinBusy) return;
    setPinBusy(true);
    try {
      const isPinned = pinned.some((p) => p.id === meeting.id);
      const res = isPinned ? await meetingService.unpin(meeting.id) : await meetingService.pin(meeting.id);
      setPinned(res.data || []);
    } catch { /* non-fatal */ } finally { setPinBusy(false); }
  };

  const handleDelete = async () => {
    const ok = await confirm({ title: t('meetings.deleteMeeting'), message: t('meetings.deleteMessage', { title: meeting.title }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await meetingService.remove(meeting.id); navigate('/meetings'); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the meeting' })); }
  };

  if (loading) return <LoadingState message={t('meetings.loadingMeeting')} />;
  if (error) return <ErrorState message={error} onRetry={fetchMeeting} />;
  if (notFound || !meeting) return <EmptyState title={t('meetings.notFoundTitle')} description={t('meetings.notFoundDescription')} />;

  const isPinned = pinned.some((p) => p.id === meeting.id);
  const isOnline = !!meeting.meeting_url;
  const dateLabel = meeting.meeting_date ? formatDate(String(meeting.meeting_date).slice(0, 10)) : '—';
  const timeRange = (!meeting.start_time && !meeting.end_time) ? t('meetings.allDay') : `${fmtTime(meeting.start_time) || '—'}${meeting.end_time ? ' – ' + fmtTime(meeting.end_time) : ''}`;

  const avatar = (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${isOnline ? 'bg-primary-50 text-primary-600' : 'bg-slate-100 text-slate-500'}`}>
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={isOnline ? I.video : I.calendar} /></svg>
    </span>
  );
  const badges = <Badge color={STATUS_BADGE[meeting.status] || 'gray'}>{statusLabel(meeting.status)}</Badge>;
  const subtitle = (
    <span>{dateLabel} · {timeRange}{meeting.location ? ` · ${meeting.location}` : ''}{meeting.creator?.name ? ` · ${meeting.creator.name}` : ''}</span>
  );

  const actions = (
    <>
      {isOnline && <a href={meeting.meeting_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-primary-700">{t('meetings.join')}</a>}
      <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>{t('common:actions.edit')}</Button>
    </>
  );
  const menuItems = [
    ...(isOnline ? [{ label: isPinned ? t('meetings.unpinFromDashboard') : t('meetings.pinToDashboard'), onClick: handleTogglePin }] : []),
    { label: t('meetings.deleteTitle'), danger: true, onClick: handleDelete },
  ];

  return (
    <>
      <RecordDetailShell
        pageTitle={meeting.title}
        avatar={avatar}
        title={meeting.title}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate('/meetings')}
        backLabel={t('meetings.moduleLabel')}
        actions={actions}
        menuItems={menuItems}
        tabs={[{ key: 'overview', label: t('meetings.overview'), icon: I.overview }]}
        activeTab="overview"
        onTabChange={() => {}}
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <Card className="!p-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('meetings.details')}</h3>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <InlineField label={t('meetings.title')} value={meeting.title} onSave={(v) => saveField('title', v)} />
                <InlineField label={t('meetings.status')} value={meeting.status} options={STATUS_OPTIONS} display={() => <Badge color={STATUS_BADGE[meeting.status] || 'gray'}>{statusLabel(meeting.status)}</Badge>} onSave={saveStatusField} />
                <InlineField label={t('meetings.date')} value={meeting.meeting_date ? String(meeting.meeting_date).slice(0, 10) : ''} type="date" onSave={(v) => saveField('meeting_date', v)} />
                <InlineField label={t('meetings.location')} value={meeting.location} onSave={(v) => saveField('location', v)} />
                <InlineField label={t('meetings.start')} value={fmtTime(meeting.start_time)} type="time" onSave={(v) => saveField('start_time', v)} />
                <InlineField label={t('meetings.end')} value={fmtTime(meeting.end_time)} type="time" onSave={(v) => saveField('end_time', v)} />
                <InlineField label={t('meetings.joinLink')} value={meeting.meeting_url} copyable onSave={(v) => saveField('meeting_url', v)} />
              </div>
              <div className="mt-3 border-t border-slate-100 pt-3">
                <InlineField label={t('meetings.description')} value={meeting.description} type="textarea" onSave={(v) => saveField('description', v)} />
              </div>
            </Card>

            <DynamicDetailFields
              entityType="meeting"
              record={meeting}
              onSave={async (patch) => {
                await meetingService.update(id, { custom_fields: { ...(meeting.custom_fields || {}), ...patch } });
                await fetchMeeting({ silent: true });
              }}
            />
          </div>

          <div className="space-y-3">
            <RelatedRecordsCard
              title={t('meetings.attendees')} count={attendees.length} icon={I.user}
              items={attendees}
              emptyText={t('meetings.noAttendees')}
              renderItem={(a) => (
                <div className="flex items-center gap-3">
                  <UserAvatar user={a} size={28} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{a.name}</p>
                    {a.email ? <p className="truncate text-xs text-slate-400">{a.email}</p> : null}
                  </div>
                </div>
              )}
            />
            <RecordMetaCard
              createdAt={meeting.created_at}
              updatedAt={meeting.updated_at}
              extraRows={[{ label: t('meetings.organizedBy'), value: meeting.creator?.name || '—' }]}
            />
          </div>
        </div>
      </RecordDetailShell>

      <MeetingEditModal
        open={editing}
        meeting={meeting}
        onClose={() => setEditing(false)}
        onSaved={() => { setEditing(false); fetchMeeting({ silent: true }); toast.success(updated('Meeting')); }}
      />
      <ConfirmDialogEl />
    </>
  );
}
