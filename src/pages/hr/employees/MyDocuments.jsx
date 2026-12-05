import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader, Button, DataTable, LoadingState, ErrorState, EmptyState } from '../../../components';
import { IdCardFront, IdCardBack, printIdCard } from '../../../components/hr/EmployeeIdCard';
import MyAppointmentLetterSection from './MyAppointmentLetterSection';
import { useToast } from '../../../components/ui/Toast';
import hrService from '../../../services/hrService';
import { getErrorMessage } from '../../../utils/apiError';
import { formatDate } from '../../../utils/formatters';
import { usePageTitle } from '../../../contexts/PageTitleContext';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';

const CATEGORY_KEYS = {
  contract: 'documents.categories.contract',
  id_proof: 'documents.categories.idProof',
  id_card: 'documents.categories.idCard',
  appointment_letter: 'documents.categories.appointmentLetter',
  certificate: 'documents.categories.certificate',
  resume: 'documents.categories.resume',
  offer_letter: 'documents.categories.offerLetter',
  other: 'documents.categories.other',
};
const categoryLabel = (v) => (CATEGORY_KEYS[v] ? i18n.t(`hr:${CATEGORY_KEYS[v]}`) : v);

const formatBytes = (n) => {
  if (n === null || n === undefined || n === '') return '—';
  const v = Number(n);
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * HR → My Documents: an employee's own paperwork, with no HR admin access
 * needed — their ID card (front + back: print or download the two-page PDF),
 * their appointment letter (sign when HR requests it, download once signed),
 * and every document HR has filed on their record.
 */
export default function MyDocuments() {
  const { t } = useTranslation('hr');
  usePageTitle(t('myDocuments.title'));
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await hrService.getMyDocuments();
      setData(res.data || null);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('myDocuments.documentsTitle').toLowerCase() }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const employee = data?.employee;
  const cardModel = data?.id_card || null;
  const issued = cardModel?.card || null;

  const printCard = () => {
    if (!printIdCard(cardModel)) toast.error(t('idCardModal.popupBlocked'));
  };
  const downloadCard = (format = 'card') =>
    hrService.downloadMyIdCardPdf(`id-card-${employee?.employee_id || 'me'}${issued ? `-${issued.serial}` : ''}${format === 'sheet' ? '-print-sheet' : ''}.pdf`, format);

  const columns = useMemo(() => [
    { key: 'name', label: t('myDocuments.document'), render: (v, row) => (
      <div className="min-w-0">
        <div className="truncate font-medium text-slate-800">{v}</div>
        {row.original_name && row.original_name !== v ? <div className="truncate text-xs text-slate-400">{row.original_name}</div> : null}
      </div>
    ) },
    { key: 'category', label: t('fields.category'), render: (v) => categoryLabel(v) || '—' },
    { key: 'created_at', label: t('myDocuments.added'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'expiry_date', label: t('myDocuments.expires'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'file_size', label: t('fields.size'), render: (v) => formatBytes(v) },
  ], [t]);

  const actions = useMemo(() => [
    { label: t('common:actions.download'), onClick: (row) => hrService.downloadMyDocument(row.id, row.original_name || row.name) },
  ], [t]);

  if (loading) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PageHeader title={t('myDocuments.title')} />
        <LoadingState message={t('common:actions.loading')} className="py-12" spinnerClassName="h-8 w-8" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PageHeader title={t('myDocuments.title')} />
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PageHeader title={t('myDocuments.title')} />
        <EmptyState
          title={t('myDocuments.noProfile')}
          description={t('myDocuments.noProfileDescription')}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col space-y-4">
      <PageHeader title={t('myDocuments.title')} />

      {/* Employee ID card — front + back */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">{t('myDocuments.idCardTitle')}</h2>
            <p className="text-xs text-slate-500">
              {issued
                ? `${t('myDocuments.cardIssuedLine', { serial: issued.serial, date: formatDate(issued.issued_at), expiry: issued.expires_at ? t('myDocuments.validThrough', { date: formatDate(issued.expires_at) }) : t('myDocuments.cardNoExpiry') })}. ${t('myDocuments.cardPrintHint')}`
                : t('myDocuments.cardNotIssued')}
            </p>
          </div>
          {issued && issued.status === 'active' ? (
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={printCard}>{t('myDocuments.print')}</Button>
              <Button size="sm" variant="secondary" onClick={() => downloadCard('sheet')}>{t('myDocuments.printSheet')}</Button>
              <Button size="sm" onClick={() => downloadCard('card')}>{t('appointmentLetter.downloadPdf')}</Button>
            </div>
          ) : null}
        </div>
        {issued && issued.status === 'expired' ? (
          <div className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">{t('myDocuments.cardExpired', { date: formatDate(issued.expires_at) })}</div>
        ) : null}
        {cardModel ? (
          <div className="flex flex-wrap items-start justify-center gap-4 lg:justify-start">
            <div className="text-center">
              <p className="mb-1.5 text-xs font-medium text-slate-500">{t('myDocuments.front')}</p>
              <IdCardFront m={cardModel} />
            </div>
            <div className="text-center">
              <p className="mb-1.5 text-xs font-medium text-slate-500">{t('myDocuments.back')}</p>
              <IdCardBack m={cardModel} />
            </div>
          </div>
        ) : null}
      </section>

      {/* Appointment letter — sign on request, download when complete */}
      <MyAppointmentLetterSection />

      {/* Documents HR filed on this employee */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-800">{t('myDocuments.heading')}</h2>
          <p className="text-xs text-slate-500">{t('myDocuments.subtitle')}</p>
        </div>
        <DataTable
          columns={columns}
          data={data.documents || []}
          actions={actions}
          moduleLabel={t('myDocuments.documentsTitle')}
          emptyMessage={t('myDocuments.emptyDocuments')}
        />
      </section>
    </div>
  );
}
