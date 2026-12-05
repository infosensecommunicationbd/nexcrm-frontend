import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge, Card, LoadingState, EmptyState, ErrorState, Button,
  RecordDetailShell, RecordMetaCard, InlineField, FieldRow,
} from '../../components';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import { formatDate } from '../../utils/formatters';
import eventService from '../../services/eventService';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import { saved } from '../../constants/messages';

const TYPE_VALUES = ['general', 'training', 'workshop', 'offsite', 'town_hall', 'conference', 'webinar', 'celebration'];
const TYPE_COLORS = { general: 'gray', training: 'blue', workshop: 'yellow', offsite: 'green', town_hall: 'navy', conference: 'red', webinar: 'blue', celebration: 'orange' };
const fmtTime = (t) => (t ? String(t).slice(0, 5) : '');

const ICONS = {
  overview: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
};

export default function EventDetails() {
  const { t } = useTranslation('marketing');
  const typeLabel = (v) => t(`enums.eventType.${v}`, { defaultValue: v });
  const typeOptions = TYPE_VALUES.map((v) => ({ value: v, label: typeLabel(v) }));
  const allDayOptions = [{ value: '1', label: t('fields.allDay') }, { value: '0', label: t('fields.timed') }];
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchEvent = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await eventService.get(id);
      setEvent(res.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the event' }));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchEvent(); }, [fetchEvent]);

  const saveField = async (field, value) => {
    await eventService.update(id, { [field]: value === '' ? null : value });
    await fetchEvent({ silent: true });
    toast.success(saved);
  };

  const announce = async () => {
    try { await eventService.announce(id); toast.success(t('toasts.publishedAsAnnouncement')); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the announcement' })); }
  };
  const handleDelete = async () => {
    const ok = await confirm({ title: t('eventDetails.deleteConfirmTitle'), message: t('eventDetails.deleteConfirmMessage', { name: event.title }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await eventService.remove(id); navigate('/events'); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the event' })); }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchEvent} />;
  if (!event) return <EmptyState title={t('eventDetails.notFound')} />;

  const isVirtual = !!event.virtual;
  const timeRange = event.all_day ? t('fields.allDay') : `${fmtTime(event.start_time) || '—'}${event.end_time ? ' – ' + fmtTime(event.end_time) : ''}`;
  const badges = <Badge color={TYPE_COLORS[event.event_type] || 'gray'}>{typeLabel(event.event_type)}</Badge>;
  const subtitle = (
    <span>
      {event.start_date ? formatDate(event.start_date) : '—'}
      {event.end_date && event.end_date !== event.start_date ? ` → ${formatDate(event.end_date)}` : ''}
      {` · ${timeRange}`}{event.location ? ` · ${event.location}` : ''}
    </span>
  );

  const actions = isVirtual ? null : (
    <Button variant="secondary" size="sm" onClick={announce}>{t('eventDetails.announce')}</Button>
  );
  const menuItems = isVirtual ? [] : [{ label: t('eventDetails.deleteMenu'), danger: true, onClick: handleDelete }];

  return (
    <>
      <RecordDetailShell
        pageTitle={event.title}
        title={event.title}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate('/events')}
        backLabel={t('eventDetails.backLabel')}
        actions={actions}
        menuItems={menuItems}
        tabs={[{ key: 'overview', label: t('campaignDetail.overviewTab'), icon: ICONS.overview }]}
        activeTab="overview"
        onTabChange={() => {}}
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <Card className="!p-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('eventDetails.heading')}</h3>
              {isVirtual ? (
                <>
                  <p className="mb-3 rounded bg-slate-50 px-3 py-2 text-xs text-slate-500">{t('eventDetails.virtualNote')}</p>
                  <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    <FieldRow label={t('fields.title')} value={event.title} />
                    <FieldRow label={t('fields.type')} value={typeLabel(event.event_type)} />
                    <FieldRow label={t('fields.date')} value={event.start_date ? formatDate(event.start_date) : '—'} />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    <InlineField label={t('fields.title')} value={event.title} onSave={(v) => saveField('title', v)} />
                    <InlineField label={t('fields.type')} value={event.event_type} options={typeOptions} display={() => <Badge color={TYPE_COLORS[event.event_type] || 'gray'}>{typeLabel(event.event_type)}</Badge>} onSave={(v) => saveField('event_type', v)} />
                    <InlineField label={t('fields.startDate')} value={event.start_date ? String(event.start_date).slice(0, 10) : ''} type="date" validator={(v) => (v && event.end_date && v > String(event.end_date).slice(0, 10) ? t('eventDetails.startDateError') : '')} onSave={(v) => saveField('start_date', v)} />
                    <InlineField label={t('fields.endDate')} value={event.end_date ? String(event.end_date).slice(0, 10) : ''} type="date" validator={(v) => (v && event.start_date && v < String(event.start_date).slice(0, 10) ? t('events.endDateError') : '')} onSave={(v) => saveField('end_date', v)} />
                    <InlineField label={t('fields.allDay')} value={event.all_day ? '1' : '0'} options={allDayOptions} display={() => (event.all_day ? t('fields.allDay') : t('fields.timed'))} onSave={(v) => saveField('all_day', v === '1')} />
                    <InlineField label={t('fields.location')} value={event.location} onSave={(v) => saveField('location', v)} />
                    {!event.all_day && <InlineField label={t('fields.startTime')} value={fmtTime(event.start_time)} type="time" onSave={(v) => saveField('start_time', v)} />}
                    {!event.all_day && <InlineField label={t('fields.endTime')} value={fmtTime(event.end_time)} type="time" onSave={(v) => saveField('end_time', v)} />}
                  </div>
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <InlineField label={t('fields.description')} value={event.description} type="textarea" onSave={(v) => saveField('description', v)} />
                  </div>
                </>
              )}
            </Card>

            {!isVirtual && (
              <DynamicDetailFields
                entityType="event"
                record={event}
                onSave={async (patch) => {
                  await eventService.update(id, { custom_fields: { ...(event.custom_fields || {}), ...patch } });
                  await fetchEvent({ silent: true });
                }}
              />
            )}
          </div>
          <div className="space-y-3">
            <RecordMetaCard
              owner={event.creator?.name}
              createdAt={event.created_at}
              updatedAt={event.updated_at}
            />
          </div>
        </div>
      </RecordDetailShell>
      <ConfirmDialogEl />
    </>
  );
}
