import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, Badge, Button, RecordDetailShell, RelatedRecordsCard, LoadingState, ErrorState, PageHeader, InlineField } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import SendQuoteEmailModal from '../../components/products/SendQuoteEmailModal';
import QuoteDocument from './QuoteDocument';
import quoteService from '../../services/quoteService';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { deleted, duplicated, sent } from '../../constants/messages';
import { QUOTE_STATUS_BADGE_COLOR } from '../../constants/crmOptions';

const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

const ICONS = {
  overview: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  activity: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  deal: 'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2z',
  contact: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  company: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
};

export default function QuoteDetail() {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const statusLabel = (v) => t(`status.quoteStatus.${v}`, { defaultValue: cap(v) });
  const eventLabel = (v) => t(`quoteDetail.events.${v}`, { defaultValue: cap(v) });
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [sendOpen, setSendOpen] = useState(false);
  const [confirm, ConfirmDialogEl] = useConfirm();

  const load = async () => {
    try { setLoading(true); setError(null); const res = await quoteService.get(id); setQuote(res.data); }
    catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'the quote' })); } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  // Inline single-field save (mirrors the Contact/Company/Deal/project detail pages).
  const saveField = async (field, value) => {
    await quoteService.update(id, { [field]: value === '' ? null : value });
    await load();
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(quote.public_url); toast.success(t('quoteDetail.copyLinkSuccess')); }
    catch { toast.info(quote.public_url); }
  };
  const downloadPdf = async () => {
    try {
      const blob = await quoteService.fetchPdfBlob(quote.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${quote.quote_number}.pdf`; document.body.appendChild(a); a.click();
      a.remove(); URL.revokeObjectURL(url);
    } catch (err) { toast.error(getErrorMessage(err, { fallback: t('quoteDetail.pdfDownloadFailed') })); }
  };
  const duplicate = async () => {
    try { setBusy(true); const res = await quoteService.duplicate(id); toast.success(duplicated('Quote')); navigate(`/products/quotations/${res.data.id}`); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' })); setBusy(false); }
  };
  const convert = async () => {
    if (quote.deal_id) { navigate(`/deals/${quote.deal_id}`); return; }
    const ok = await confirm({ title: t('quoteDetail.convertTitle'), message: t('quoteDetail.convertMessage'), confirmLabel: t('quoteDetail.convertConfirm'), variant: 'info' });
    if (!ok) return;
    try { setBusy(true); const res = await quoteService.convert(id); toast.success(t('quoteDetail.convertedToast')); navigate(`/deals/${res.data.deal_id}`); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the quote' })); setBusy(false); }
  };
  const mark = async (status) => {
    const ok = await confirm({
      title: status === 'draft' ? t('actions.revertToDraft') : t('quoteDetail.markTitle', { status: statusLabel(status) }),
      message: t(`quoteDetail.markMessages.${status}`, { defaultValue: t('quoteDetail.markTitle', { status: statusLabel(status) }) }),
      confirmLabel: t('quoteDetail.markConfirm'),
      variant: status === 'declined' ? 'danger' : 'info',
      requireText: false,
    });
    if (!ok) return;
    try {
      await quoteService.mark(id, { status });
      toast.success(status === 'draft' ? t('quoteDetail.markDraftToast') : t('quoteDetail.markToast', { status: statusLabel(status) }));
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the quote' }));
    }
  };
  const remove = async () => {
    const ok = await confirm({ title: t('quoteDetail.deleteTitle'), message: t('quoteDetail.deleteMessage', { number: quote.quote_number }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await quoteService.remove(id); toast.success(deleted('Quote')); navigate('/products/quotations'); } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the quote' })); }
  };

  if (loading) return <div><PageHeader title={t('quoteDetail.pageTitle')} /><LoadingState /></div>;
  if (error) return <div><PageHeader title={t('quoteDetail.pageTitle')} /><ErrorState message={error} onRetry={load} /></div>;
  if (!quote) return null;

  const isConverted = quote.status === 'converted';
  const isTerminal = ['accepted', 'declined', 'converted'].includes(quote.status);

  const badges = (
    <>
      <Badge color={QUOTE_STATUS_BADGE_COLOR[quote.status] || 'gray'}>{statusLabel(quote.status)}</Badge>
      {quote.is_expired && quote.status !== 'expired' && (
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-700">{t('quotesPage.expiredBadge')}</span>
      )}
    </>
  );

  const actions = (
    <>
      {!isConverted && <Button variant="secondary" size="sm" onClick={() => navigate(`/products/quotations/${id}/edit`)}>{tc('actions.edit')}</Button>}
      {!isConverted && <Button size="sm" onClick={() => setSendOpen(true)} disabled={busy}>{t('actions.send')}</Button>}
    </>
  );

  const menuItems = [
    { label: t('actions.downloadPdf'), onClick: downloadPdf },
    { label: t('actions.print'), onClick: () => window.print() },
    { label: t('actions.copyLink'), onClick: copyLink },
    { label: t('actions.duplicate'), onClick: duplicate },
    quote.deal_id ? { label: t('actions.viewDeal'), onClick: () => navigate(`/deals/${quote.deal_id}`) }
      : { label: t('actions.convertToDeal'), onClick: convert },
    ...(!isTerminal ? [
      { label: t('actions.markAsAccepted'), onClick: () => mark('accepted') },
      { label: t('actions.markAsDeclined'), onClick: () => mark('declined') },
    ] : []),
    // Let staff reopen a wrongly accepted/declined quote (e.g. set by mistake).
    ...(['accepted', 'declined', 'sent', 'viewed', 'expired'].includes(quote.status) ? [
      { label: t('actions.revertToDraft'), onClick: () => mark('draft') },
    ] : []),
    { label: tc('actions.delete'), danger: true, onClick: remove },
  ];

  const tabs = [
    { key: 'overview', label: t('quoteDetail.overview'), icon: ICONS.overview },
    { key: 'activity', label: t('quoteDetail.activity'), icon: ICONS.activity, count: quote.events?.length || 0 },
  ];

  const subtitle = (
    <span>
      {quote.contact?.name || quote.company?.name || t('quoteDetail.noCustomerLinked')}
      {quote.title ? ` · ${quote.title}` : ''}
    </span>
  );

  return (
    <>
      <RecordDetailShell
        pageTitle={quote.quote_number}
        title={quote.quote_number}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate('/products/quotations')}
        backLabel={t('quoteDetail.backLabel')}
        actions={actions}
        menuItems={menuItems}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        {activeTab === 'overview' ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <QuoteDocument quote={quote} />
            </div>
            <div className="space-y-6">
              <Card>
                <h3 className="text-sm font-semibold text-slate-800">{t('quoteDetail.engagement')}</h3>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-slate-400">{t('fields.views')}</p><p className="text-xl font-bold text-slate-800">{quote.view_count}</p></div>
                  <div>
                    <InlineField
                      label={t('fields.validUntil')}
                      value={quote.valid_until ? String(quote.valid_until).slice(0, 10) : ''}
                      type="date"
                      display={() => (quote.valid_until ? formatDate(quote.valid_until) : <span className="text-slate-400">—</span>)}
                      onSave={(v) => saveField('valid_until', v)}
                    />
                  </div>
                  <div><p className="text-slate-400">{t('quoteDetail.firstOpened')}</p><p className="font-medium text-slate-700">{quote.first_viewed_at ? formatDateTime(quote.first_viewed_at) : '—'}</p></div>
                  <div><p className="text-slate-400">{t('quoteDetail.lastOpened')}</p><p className="font-medium text-slate-700">{quote.last_viewed_at ? formatDateTime(quote.last_viewed_at) : '—'}</p></div>
                </div>
                {quote.accepted_at && <p className="mt-3 rounded bg-green-50 px-3 py-2 text-xs text-green-700">{quote.accepted_by_name ? t('quoteDetail.acceptedBy', { date: formatDateTime(quote.accepted_at), name: quote.accepted_by_name }) : t('quoteDetail.acceptedAt', { date: formatDateTime(quote.accepted_at) })}</p>}
                {quote.declined_at && <p className="mt-3 rounded bg-red-50 px-3 py-2 text-xs text-red-700">{t('quoteDetail.declinedAt', { date: formatDateTime(quote.declined_at) })}</p>}
                {quote.is_expired && quote.status !== 'expired' && <p className="mt-3 rounded bg-amber-50 px-3 py-2 text-xs text-amber-700">{t('quoteDetail.expiredNotice')}</p>}
              </Card>

              {quote.deal && (
                <RelatedRecordsCard
                  title={t('fields.deal')} count={1} icon={ICONS.deal}
                  items={[quote.deal]} onItemClick={() => navigate(`/deals/${quote.deal.id}`)}
                  renderItem={(d) => <p className="truncate text-sm font-semibold text-slate-800">{d.title}</p>}
                />
              )}
              {quote.contact && (
                <RelatedRecordsCard
                  title={t('fields.contact')} count={1} icon={ICONS.contact}
                  items={[quote.contact]} onItemClick={() => navigate(`/contacts/${quote.contact.id}`)}
                  renderItem={(c) => (
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">{c.name}</p>
                      {c.email && <p className="truncate text-[11px] text-slate-500">{c.email}</p>}
                    </div>
                  )}
                />
              )}
              {quote.company && (
                <RelatedRecordsCard
                  title={t('fields.company')} count={1} icon={ICONS.company}
                  items={[quote.company]} onItemClick={() => navigate(`/companies/${quote.company.id}`)}
                  renderItem={(c) => <p className="truncate text-sm font-semibold text-slate-800">{c.name}</p>}
                />
              )}
            </div>
          </div>
        ) : (
          <Card>
            <h3 className="text-sm font-semibold text-slate-800">{t('quoteDetail.activity')}</h3>
            <ol className="mt-3 space-y-3">
              {(quote.events || []).length === 0 && <p className="text-sm text-slate-400">{t('quoteDetail.noActivity')}</p>}
              {(quote.events || []).map((e) => (
                <li key={e.id} className="flex gap-3 text-sm">
                  <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-primary-500" />
                  <div>
                    <p className="font-medium text-slate-700">{eventLabel(e.type)}</p>
                    <p className="text-xs text-slate-400">{formatDateTime(e.created_at)}{e.ip_address ? ` · ${e.ip_address}` : ''}{e.note ? ` · ${e.note}` : ''}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </RecordDetailShell>

      <SendQuoteEmailModal
        open={sendOpen}
        quote={quote}
        onClose={() => setSendOpen(false)}
        onSent={() => { toast.success(sent('Quote')); load(); }}
      />

      <ConfirmDialogEl />
    </>
  );
}
