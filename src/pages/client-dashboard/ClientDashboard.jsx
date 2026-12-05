import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Badge, Table, PageHeader, LoadingState, EmptyState, ErrorState } from '../../components';
import {
  TICKET_STATUS_LABELS,
  TICKET_STATUS_BADGE_COLOR,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_BADGE_COLOR,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_BADGE_COLOR,
} from '../../constants/crmOptions';
import { useTranslation } from 'react-i18next';
import { formatDate, formatCurrency } from '../../utils/formatters';
import clientPortalService from '../../services/clientPortalService';
import { getErrorMessage } from '../../utils/apiError';

export default function ClientDashboard() {
  const { t } = useTranslation('portal');
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await clientPortalService.getDashboard();
      setData(response.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'your dashboard' }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchData} />;

  const projectColumns = [
    { key: 'name', label: t('common.name') },
    {
      key: 'status',
      label: t('common.status'),
      render: (value) => (
        <Badge color={PROJECT_STATUS_BADGE_COLOR[value] || 'gray'}>{t(`enums.projectStatus.${value}`, { defaultValue: PROJECT_STATUS_LABELS[value] || value })}</Badge>
      ),
    },
    {
      key: 'progress',
      label: t('common.progress'),
      render: (value) => `${value || 0}%`,
    },
    {
      key: 'due_date',
      label: t('common.dueDate'),
      render: (value) => formatDate(value),
    },
  ];

  const ticketColumns = [
    { key: 'title', label: t('common.title') },
    {
      key: 'status',
      label: t('common.status'),
      render: (value) => (
        <Badge color={TICKET_STATUS_BADGE_COLOR[value] || 'blue'}>{t(`enums.ticketStatus.${value}`, { defaultValue: TICKET_STATUS_LABELS[value] || value })}</Badge>
      ),
    },
    {
      key: 'priority',
      label: t('common.priority'),
      render: (value) => (
        <Badge color={TICKET_PRIORITY_BADGE_COLOR[value] || 'blue'}>{t(`enums.ticketPriority.${value}`, { defaultValue: TICKET_PRIORITY_LABELS[value] || value })}</Badge>
      ),
    },
    {
      key: 'created_at',
      label: t('common.createdAt'),
      render: (value) => formatDate(value),
    },
  ];

  return (
    <div>
      <PageHeader title={t('dashboard.title')} description={t('dashboard.welcome')} />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="border-s-4 border-s-primary-600">
          <p className="text-sm text-slate-500">{t('dashboard.myProjects')}</p>
          <p className="text-2xl font-bold text-slate-800">{data?.project_count ?? 0}</p>
        </Card>
        <Card className="border-s-4 border-s-yellow-500">
          <p className="text-sm text-slate-500">{t('dashboard.openTickets')}</p>
          <p className="text-2xl font-bold text-slate-800">{data?.ticket_counts?.open ?? 0}</p>
        </Card>
        <Card className="border-s-4 border-s-green-500">
          <p className="text-sm text-slate-500">{t('dashboard.resolvedTickets')}</p>
          <p className="text-2xl font-bold text-slate-800">{data?.ticket_counts?.resolved ?? 0}</p>
        </Card>
        <Card className="border-s-4 border-s-primary-400">
          <p className="text-sm text-slate-500">{t('dashboard.totalTickets')}</p>
          <p className="text-2xl font-bold text-slate-800">{data?.ticket_counts?.total ?? 0}</p>
        </Card>
      </div>

      {/* My Projects */}
      <div className="mt-6">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-slate-900">{t('dashboard.myProjects')}</h3>
            {data?.projects?.length > 0 && (
              <Button variant="secondary" size="sm" onClick={() => navigate('/client/projects')}>
                {t('dashboard.viewAll')}
              </Button>
            )}
          </div>
          {data?.projects && data.projects.length > 0 ? (
            <Table
              columns={projectColumns}
              data={data.projects}
              onRowClick={(row) => navigate(`/client/projects/${row.id}`)}
            />
          ) : (
            <div className="py-8 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50">
                <svg className="h-6 w-6 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2 17V7a2 2 0 012-2h5l2 2h9a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2z" />
                </svg>
              </div>
              <h4 className="text-sm font-semibold text-slate-900 mb-1">{t('dashboard.noProjectsTitle')}</h4>
              <p className="text-xs text-slate-500">{t('dashboard.noProjectsMessage')}</p>
            </div>
          )}
        </Card>
      </div>

      {/* My Support Tickets */}
      <div className="mt-6">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-slate-900">{t('dashboard.myTickets')}</h3>
            {data?.tickets?.length > 0 && (
              <Button variant="secondary" size="sm" onClick={() => navigate('/client/tickets')}>
                {t('dashboard.viewAll')}
              </Button>
            )}
          </div>
          {data?.tickets && data.tickets.length > 0 ? (
            <Table
              columns={ticketColumns}
              data={data.tickets}
              onRowClick={(row) => navigate(`/client/tickets/${row.id}`)}
            />
          ) : (
            <EmptyState title={t('dashboard.noTicketsTitle')} description={t('dashboard.noTicketsMessage')} />
          )}
        </Card>
      </div>
    </div>
  );
}
