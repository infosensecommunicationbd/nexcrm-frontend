import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { useTranslation } from 'react-i18next';
import useAuth from '../../hooks/useAuth';
import { ROUTES } from '../../constants/routes';
import { LABELS } from '../../constants/labels';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import LoadingState from '../../components/ui/LoadingState';
import {
  TICKET_PRIORITY_BADGE_COLOR,
  TICKET_STATUS_BADGE_COLOR,
} from '../../constants/crmOptions';
import systemTicketService from '../../services/systemTicketService';

// System tickets use a narrower status set than CRM tickets.
const STATUS_TAB_VALUES = ['all', 'open', 'in_progress', 'resolved', 'closed'];

function formatTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

export default function SupportTickets() {
  const { t, i18n } = useTranslation('support');
  usePageTitle(t('supportTickets.pageTitle'));
  const statusLabel = (v) => (v && i18n.exists(`support:status.${v}`) ? t(`status.${v}`) : v);
  const priorityLabel = (v) => (v && i18n.exists(`support:priority.${v}`) ? t(`priority.${v}`) : v);
  const STATUS_TABS = STATUS_TAB_VALUES.map((value) => ({ value, label: statusLabel(value) }));
  const navigate = useNavigate();
  const { user } = useAuth();
  const isOrgAdmin = user?.role?.slug === 'organization';

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');

  const load = useCallback(async () => {
    if (!isOrgAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await systemTicketService.getAll({ per_page: 100 });
      setTickets(res?.data?.items || []);
    } catch (err) {
      setError(err?.message || t('supportTickets.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [isOrgAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = statusFilter === 'all'
    ? tickets
    : tickets.filter((t) => t.status === statusFilter);

  const countFor = (value) => (value === 'all' ? tickets.length : tickets.filter((t) => t.status === value).length);

  return (
    <div className="w-full">
      {/* Header */}
      <div className="mb-6">
        <Link to={ROUTES.SUPPORT} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-700">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
          {t('supportTickets.backToSupport')}
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">{t('supportTickets.title')}</h1>
            <p className="mt-1 text-sm text-slate-500">{t('supportTickets.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
              {loading ? t('supportTickets.refreshing') : t('common:actions.refresh')}
            </Button>
            <Button size="sm" onClick={() => navigate(ROUTES.SUPPORT)}>{t('supportTickets.newTicket')}</Button>
          </div>
        </div>
      </div>

      {!isOrgAdmin ? (
        <Card className="!p-6">
          <h2 className="text-base font-semibold text-slate-900">{t('supportTickets.noTicketsTitle')}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {t('supportTickets.adminOnlyBody')}{' '}
            <a href={`mailto:${LABELS.SUPPORT_EMAIL}`} className="font-medium text-primary-600 hover:underline">{LABELS.SUPPORT_EMAIL}</a>.
          </p>
        </Card>
      ) : (
        <>
          {/* Status tabs */}
          <div className="mb-4 flex flex-wrap gap-2">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-primary-200 bg-primary-50 text-primary-700'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                  <span className={`rounded-full px-1.5 text-[11px] ${active ? 'bg-primary-100 text-primary-700' : 'bg-slate-100 text-slate-500'}`}>
                    {countFor(tab.value)}
                  </span>
                </button>
              );
            })}
          </div>

          {error ? (
            <Card className="!p-4">
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
            </Card>
          ) : loading ? (
            <Card className="!p-6">
              <LoadingState message={t('supportTickets.loadingTickets')} className="py-8" spinnerClassName="h-8 w-8" />
            </Card>
          ) : filtered.length === 0 ? (
            <Card className="!p-2">
              <EmptyState
                title={tickets.length === 0 ? t('supportTickets.emptyNoneTitle') : t('supportTickets.emptyViewTitle')}
                description={tickets.length === 0 ? t('supportTickets.emptyNoneDescription') : t('supportTickets.emptyViewDescription')}
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => navigate(ROUTES.SUPPORT_TICKET_DETAILS.replace(':id', ticket.id))}
                  className="block w-full rounded-lg border border-slate-200 bg-white p-4 text-start transition-shadow hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{ticket.subject}</p>
                      {ticket.description ? (
                        <p className="mt-1 line-clamp-2 text-sm text-slate-500">{ticket.description}</p>
                      ) : null}
                      <p className="mt-2 text-xs text-slate-400">{formatTimestamp(ticket.created_at)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <Badge color={TICKET_STATUS_BADGE_COLOR[ticket.status] || 'gray'}>
                        {statusLabel(ticket.status)}
                      </Badge>
                      <Badge color={TICKET_PRIORITY_BADGE_COLOR[ticket.priority] || 'gray'}>
                        {priorityLabel(ticket.priority)}
                      </Badge>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
