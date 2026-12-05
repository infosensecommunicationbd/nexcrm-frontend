import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Badge, Button, StatRow, LoadingState, ErrorState, EmptyState, LogCallModal } from '../../components';
import { useToast } from '../../components/ui/Toast';
import salesTaskService from '../../services/salesTaskService';
import followUpService from '../../services/followUpService';
import { getErrorMessage } from '../../utils/apiError';
import { formatDate } from '../../utils/formatters';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { ROUTES } from '../../constants/routes';
import { useTranslation } from 'react-i18next';

// Linked-record type → its detail route. Drives the deep-link from each row to
// the underlying CRM record.
const RECORD_ROUTES = {
  contact: ROUTES.CONTACT_DETAILS,
  company: ROUTES.COMPANY_DETAILS,
  lead: ROUTES.LEAD_DETAILS,
  deal: ROUTES.DEAL_DETAILS,
  ticket: ROUTES.TICKET_DETAILS,
};

// Channel → label + Badge color for the per-item channel chip.

const ICONS = {
  overdue: 'M12 9v2m0 4h.01M5.07 19h13.86a2 2 0 001.71-3l-6.93-12a2 2 0 00-3.42 0L3.36 16a2 2 0 001.71 3z',
  today: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  done: 'M5 13l4 4L19 7',
};

export default function SalesTasks() {
  const { t } = useTranslation('sales');
  const CHANNEL_META = {
    call: { label: t('tasks.channels.call'), color: 'blue' },
    email: { label: t('tasks.channels.email'), color: 'gray' },
    linkedin: { label: t('tasks.channels.linkedin'), color: 'gray' },
    sms: { label: t('tasks.channels.sms'), color: 'gray' },
  };
  const navigate = useNavigate();
  usePageTitle(t('tasks.title'));
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [completing, setCompleting] = useState(null);
  const [callItem, setCallItem] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await salesTaskService.getTasks();
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'your sales tasks' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const goToRecord = (record) => {
    if (!record?.type || !record?.id) return;
    const route = RECORD_ROUTES[record.type];
    if (route) navigate(route.replace(':id', record.id));
  };

  const handleComplete = async (item) => {
    setCompleting(item.id);
    try {
      await followUpService.complete(item.id);
      toast.success(t('tasks.followUpCompleted'));
      await fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('tasks.couldNotComplete') }));
    } finally {
      setCompleting(null);
    }
  };

  // Resolve the contact/deal/company id a Log Call modal should attach to.
  const callTargetProps = (record) => {
    if (!record) return {};
    if (record.type === 'contact') return { contactId: record.id };
    if (record.type === 'deal') return { dealId: record.id };
    if (record.type === 'company') return { companyId: record.id };
    return {};
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchData} />;

  const counts = data?.counts || {};
  const overdue = data?.overdue || [];
  const today = data?.today || [];
  const upcoming = data?.upcoming || [];
  const empty = !overdue.length && !today.length && !upcoming.length;

  const stats = [
    { key: 'overdue', label: t('tasks.overdue'), value: counts.overdue ?? overdue.length, icon: ICONS.overdue, bg: 'bg-rose-50', iconColor: 'text-rose-600' },
    { key: 'today', label: t('tasks.dueToday'), value: counts.today ?? today.length, icon: ICONS.today, bg: 'bg-primary-50', iconColor: 'text-primary-700' },
    { key: 'upcoming', label: t('tasks.upcoming'), value: counts.upcoming ?? upcoming.length, icon: ICONS.today, bg: 'bg-slate-50', iconColor: 'text-slate-600' },
  ];

  const renderItem = (item) => {
    const isMeeting = item.item_type === 'meeting';
    const channel = !isMeeting && item.channel ? CHANNEL_META[item.channel] : null;
    const canLogCall = !isMeeting && item.channel === 'call'
      && item.record && ['contact', 'deal', 'company'].includes(item.record.type);

    return (
      <div key={`${item.item_type}-${item.id}`} className="flex items-center gap-3 py-2.5 px-1 border-b border-slate-100 last:border-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-slate-800 truncate">{item.title}</span>
            {isMeeting
              ? <Badge color="navy">{t('tasks.meeting')}</Badge>
              : channel && <Badge color={channel.color}>{channel.label}</Badge>}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 flex-wrap">
            {isMeeting && item.start_time && (
              <span className="font-medium text-slate-600">{item.start_time}{item.end_time ? `–${item.end_time}` : ''}</span>
            )}
            {!isMeeting && item.due_date && <span>{formatDate(item.due_date)}</span>}
            {item.record?.name && (
              <button
                type="button"
                onClick={() => goToRecord(item.record)}
                className="text-primary-600 hover:text-primary-700 hover:underline truncate max-w-[16rem]"
              >
                {item.record.name}
              </button>
            )}
            {isMeeting && item.location && <span className="truncate">{item.location}</span>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canLogCall && (
            <Button variant="secondary" size="sm" onClick={() => setCallItem(item)}>
              {t('tasks.logCall')}
            </Button>
          )}
          {isMeeting ? (
            <Button variant="secondary" size="sm" onClick={() => navigate(ROUTES.MEETING_DETAILS.replace(':id', item.id))}>
              {t('common:actions.view')}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleComplete(item)}
              disabled={completing === item.id}
            >
              {completing === item.id ? t('common:actions.saving') : t('tasks.complete')}
            </Button>
          )}
        </div>
      </div>
    );
  };

  const Section = ({ title, tone, items }) => (
    <Card>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
          <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${tone}`}>{items.length}</span>
        </div>
      </div>
      {items.length ? (
        <div>{items.map(renderItem)}</div>
      ) : (
        <p className="text-xs text-slate-400 py-2">{t('tasks.queueClear')}</p>
      )}
    </Card>
  );

  return (
    <div className="space-y-4">
      <StatRow stats={stats} className="grid grid-cols-3 gap-3" />

      {empty ? (
        <EmptyState
          title={t('tasks.allCaughtUp')}
          description={t('tasks.queueClear')}
        />
      ) : (
        <div className="space-y-4">
          <Section title={t('tasks.overdue')} tone="bg-rose-50 text-rose-600" items={overdue} />
          <Section title={t('tasks.today')} tone="bg-primary-50 text-primary-700" items={today} />
          <Section title={t('tasks.upcoming')} tone="bg-slate-100 text-slate-600" items={upcoming} />
        </div>
      )}

      <LogCallModal
        isOpen={!!callItem}
        onClose={() => setCallItem(null)}
        {...(callItem ? callTargetProps(callItem.record) : {})}
        onLogged={() => { setCallItem(null); fetchData(); }}
      />
    </div>
  );
}
