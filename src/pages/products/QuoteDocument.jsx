import { useTranslation } from 'react-i18next';
import { Badge } from '../../components';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { QUOTE_STATUS_BADGE_COLOR } from '../../constants/crmOptions';
import ProductThumb from '../../components/products/ProductThumb';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import {
  DocumentPaperShell,
  DocumentSellerBlock,
  DocumentTitleBlock,
  DocumentMetaRow,
  DocumentPartyBlock,
  DocumentTable,
  DocumentTotals,
  DocumentNoteBlock,
  DocumentFooter,
  documentPrintStyle,
} from '../../components/finance/DocumentPaper';

/** Render plain text or sanitized HTML in note blocks. */
function looksLikeHtml(value) {
  return typeof value === 'string' && /<[a-z][\s\S]*>/i.test(value);
}
function richOrPlain(value) {
  if (!value) return null;
  if (looksLikeHtml(value)) return { html: true, content: sanitizeHtml(value) };
  return { html: false, content: value };
}

const STAMP_CLS = {
  accepted: 'border-emerald-500/60 text-emerald-600',
  declined: 'border-rose-500/60 text-rose-600',
  expired: 'border-amber-500/60 text-amber-600',
  converted: 'border-emerald-500/60 text-emerald-600',
};

const num = (v) => (v === '' || v == null ? 0 : Number(v));
const lineDiscountLabel = (it, currency) => {
  if (!it.discount_type || num(it.discount_value) <= 0) return '—';
  return it.discount_type === 'percent' ? `${num(it.discount_value)}%` : formatCurrency(it.discount_value, currency);
};

function SignatureBlock({ quote }) {
  const { t } = useTranslation('products');
  const signed = quote.has_signature || quote.accepted_signature_url;
  return (
    <div className="mt-6">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('quoteDocument.customerAcceptance')}</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-3">
          <p className="text-[11px] text-slate-400">{t('quoteDocument.signature')}</p>
          {signed && quote.accepted_signature_url ? (
            <img src={quote.accepted_signature_url} alt={t('quoteDocument.signature')} className="mt-2 max-h-16 max-w-[220px] object-contain" />
          ) : (
            <div className="mt-6 border-b border-slate-300" />
          )}
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm">
          <p className="text-[11px] text-slate-400">{t('quoteDocument.fullName')}</p>
          <p className="mt-1 font-semibold text-slate-800">{quote.accepted_by_name || '—'}</p>
          {quote.accepted_by_title ? (
            <>
              <p className="mt-3 text-[11px] text-slate-400">{t('quoteBuilder.title')}</p>
              <p className="mt-0.5 text-slate-700">{quote.accepted_by_title}</p>
            </>
          ) : null}
          <p className="mt-3 text-[11px] text-slate-400">{t('fields.date')}</p>
          <p className="mt-0.5 text-slate-700">{quote.accepted_at ? formatDate(quote.accepted_at) : '—'}</p>
        </div>
      </div>
      {quote.status === 'accepted' ? (
        <p className="mt-2 text-xs font-medium text-emerald-600">
          {quote.accepted_by_name ? t('quoteDocument.acceptedElectronicallyBy', { name: quote.accepted_by_name }) : t('quoteDocument.acceptedElectronically')}
        </p>
      ) : quote.require_signature ? (
        <p className="mt-2 text-xs text-slate-500">{t('quoteDocument.requiresSignature')}</p>
      ) : null}
    </div>
  );
}

function LineItemsTable({ currency, hasDiscount, showTax, showImages, items }) {
  const { t } = useTranslation('products');
  const headers = [
    { key: 'desc', label: t('fields.description') },
    { key: 'qty', label: t('fields.qty'), align: 'right' },
    { key: 'price', label: t('fields.price'), align: 'right' },
    ...(hasDiscount ? [{ key: 'disc', label: t('quoteDocument.disc'), align: 'right' }] : []),
    ...(showTax ? [{ key: 'tax', label: t('fields.tax'), align: 'right' }] : []),
    { key: 'amt', label: t('fields.amount'), align: 'right' },
  ];
  const colSpan = 3 + (hasDiscount ? 1 : 0) + (showTax ? 1 : 0) + 1;

  return (
    <DocumentTable headers={headers}>
      {items.map((it, i) => (
        <tr key={it.id ?? i} className="border-t border-slate-100">
          <td className="px-3 py-2 text-slate-800">
            <div className={showImages ? 'flex items-start gap-2.5' : ''}>
              {showImages && <ProductThumb url={it.image_url} size="h-10 w-10" rounded="rounded-md" />}
              <div className="min-w-0">
                <p className="font-medium">{it.name || t('quoteDocument.itemFallback')}</p>
                {it.description && <p className="mt-0.5 text-[11px] text-slate-400">{it.description}</p>}
              </div>
            </div>
          </td>
          <td className="px-3 py-2 text-end tabular-nums text-slate-600">{num(it.quantity)}</td>
          <td className="px-3 py-2 text-end tabular-nums text-slate-600">{formatCurrency(it.unit_price, currency)}</td>
          {hasDiscount && (
            <td className="px-3 py-2 text-end tabular-nums text-slate-500">{lineDiscountLabel(it, currency)}</td>
          )}
          {showTax && (
            <td className="px-3 py-2 text-end tabular-nums text-slate-500">
              {num(it.tax_rate) ? `${num(it.tax_rate)}%` : '—'}
            </td>
          )}
          <td className="px-3 py-2 text-end font-medium tabular-nums text-slate-800">
            {formatCurrency(it.line_total, currency)}
          </td>
        </tr>
      ))}
      {items.length === 0 && (
        <tr>
          <td colSpan={colSpan} className="px-3 py-5 text-center text-sm text-slate-400">
            {t('quoteDocument.noLineItems')}
          </td>
        </tr>
      )}
    </DocumentTable>
  );
}

/**
 * Presentational, printable quote "paper". Supports multi-page layouts
 * (cover / pricing / terms / signature) and e-signature display.
 *
 * DOCUMENT LANGUAGE: this component renders a customer-facing document
 * (on-screen + browser print view). All document strings below are translated
 * with the *UI* language (the signed-in staff member's language). Arguably the
 * *recipient's/customer's* language should govern the language of a document
 * sent to that customer instead — that product decision is flagged for the
 * coordinator rather than silently decided here. Note the downloadable PDF
 * (QuoteDetail's Download PDF) is generated server-side via
 * quoteService.fetchPdfBlob, so its language is a backend concern; this
 * component only governs the in-app document and print rendering.
 */
export default function QuoteDocument({ quote, printId = 'quote-print', footerSlot = null, hideStamp = false }) {
  const { t } = useTranslation('products');
  if (!quote) return null;
  const seller = quote.seller || { name: quote.from || t('quoteDocument.yourCompany') };
  const currency = quote.currency || 'USD';
  const status = { color: QUOTE_STATUS_BADGE_COLOR[quote.status] || 'gray', label: t(`status.quoteStatus.${quote.status}`, { defaultValue: quote.status }) };
  const stampKey = quote.is_expired && quote.status !== 'expired' ? 'expired' : quote.status;
  const stamp = hideStamp || !STAMP_CLS[stampKey] ? null : { text: t(`quoteDocument.stamps.${stampKey}`), cls: STAMP_CLS[stampKey] };
  const items = quote.items || [];
  const hasDiscount = num(quote.discount_total) > 0;
  const showImages = Boolean(quote.show_images);
  const showTax = quote.show_tax_column !== false;
  const showSellerAddress = quote.show_seller_address !== false;
  const accent = quote.accent_color || '#2B3E62';
  const docLabel = quote.document_label || 'Quote';
  const templateStyle = quote.template_style || 'classic';
  const fontFamily = quote.font_family === 'serif' ? 'font-serif' : 'font-sans';
  const multiPage = Boolean(quote.multi_page);
  const introRich = richOrPlain(quote.intro);
  const notesRich = richOrPlain(quote.notes);
  const termsRich = richOrPlain(quote.terms);
  const footerRich = quote.footer_text
    ? richOrPlain(quote.footer_text)
    : { html: false, content: t('quoteDocument.generatedBy', { label: String(docLabel).toLowerCase(), name: seller.name || 'NexCRM' }) };
  const includeCover = multiPage && (Boolean(quote.include_cover) || Boolean(introRich));
  const termsSeparate = multiPage && Boolean(quote.terms_on_own_page) && Boolean(termsRich);
  const showSigPage = multiPage && (Boolean(quote.require_signature) || Boolean(quote.has_signature) || Boolean(quote.accepted_signature_url));

  const shellExtra = {
    classic: '',
    modern: 'shadow-xl',
    minimal: 'border-slate-100 shadow-sm',
    formal: 'border-2 border-slate-300',
  }[templateStyle] || '';

  const totalRows = [
    { label: t('fields.subtotal'), value: formatCurrency(quote.subtotal, currency) },
    ...(hasDiscount
      ? [{ label: t('fields.discount'), value: `−${formatCurrency(quote.discount_total, currency)}`, tone: 'danger' }]
      : []),
    ...(showTax && num(quote.tax_total) > 0
      ? [{ label: t('fields.tax'), value: formatCurrency(quote.tax_total, currency) }]
      : []),
  ];

  const partyPrimary = typeof quote.company === 'object'
    ? (quote.company?.name || quote.contact?.name || '—')
    : (quote.company || quote.contact?.name || '—');
  const partySecondary = typeof quote.company === 'object' && quote.company?.name && quote.contact?.name
    ? quote.contact.name
    : null;
  const partyEmail = quote.contact?.email || (typeof quote.company === 'object' ? quote.company?.email : null);

  const headerBlock = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <DocumentSellerBlock seller={seller} showAddress={showSellerAddress} accentColor={accent} />
      <DocumentTitleBlock
        title={docLabel}
        number={quote.quote_number}
        accentColor={accent}
        badge={<Badge color={status.color}>{status.label}</Badge>}
        sentLabel={quote.sent_at ? t('quoteDocument.sentOn', { date: formatDate(quote.sent_at) }) : null}
      />
    </div>
  );

  const metaBlock = (
    <div className="mt-5 grid gap-4 sm:grid-cols-2">
      <DocumentPartyBlock
        label={t('quoteDocument.forLabel', { label: docLabel })}
        primary={partyPrimary}
        secondary={partySecondary}
        email={partyEmail}
      />
      <div className="space-y-1 sm:text-end">
        <DocumentMetaRow label={t('quoteDocument.subject')} value={quote.title} />
        <DocumentMetaRow label={t('quoteDocument.poNumber')} value={quote.po_number} />
        <DocumentMetaRow label={t('quoteDocument.issued')} value={quote.created_at ? formatDate(quote.created_at) : '—'} />
        <DocumentMetaRow label={t('fields.validUntil')} value={quote.valid_until ? formatDate(quote.valid_until) : '—'} />
        <DocumentMetaRow label={t('quoteDocument.paymentTerms')} value={quote.payment_terms_label} />
      </div>
    </div>
  );

  const pricingBody = (
    <>
      {headerBlock}
      {metaBlock}
      {introRich && !includeCover ? (
        <DocumentNoteBlock title={t('quoteDocument.introduction')} html={introRich.html}>{introRich.content}</DocumentNoteBlock>
      ) : null}
      <LineItemsTable
        currency={currency}
        hasDiscount={hasDiscount}
        showTax={showTax}
        showImages={showImages}
        items={items}
      />
      <DocumentTotals
        rows={totalRows}
        emphasis={{ label: t('fields.total'), value: formatCurrency(quote.total, currency) }}
        accentColor={accent}
      />
      {num(quote.deposit_amount) > 0 && (
        <div className="mt-1.5 flex justify-end">
          <div className="flex w-full max-w-[15rem] justify-between text-[11px] text-slate-500">
            <span>{t('quoteDocument.depositDueNow')}</span>
            <span className="font-medium text-slate-700">{formatCurrency(quote.deposit_amount, currency)}</span>
          </div>
        </div>
      )}
      {notesRich && !(includeCover && !introRich) ? (
        <DocumentNoteBlock title={t('quoteDocument.notes')} html={notesRich.html}>{notesRich.content}</DocumentNoteBlock>
      ) : null}
      {termsRich && !termsSeparate ? (
        <DocumentNoteBlock title={t('quoteDocument.termsAndConditions')} html={termsRich.html}>{termsRich.content}</DocumentNoteBlock>
      ) : null}
      {(!multiPage && (quote.require_signature || quote.has_signature || quote.accepted_signature_url)) ? (
        <SignatureBlock quote={quote} />
      ) : null}
      {footerSlot}
      <DocumentFooter html={footerRich.html}>{footerRich.content}</DocumentFooter>
    </>
  );

  return (
    <div id={printId} className={`space-y-4 ${fontFamily}`}>
      {includeCover ? (
        <DocumentPaperShell
          className={`quote-print-page ${shellExtra}`}
          accentColor={accent}
          pageLabel={t('quoteDocument.coverPage')}
          stamp={stamp}
        >
          {headerBlock}
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('quoteDocument.preparedFor')}</p>
              <p className="mt-1 text-base font-bold text-slate-900">{partyPrimary}</p>
              {partySecondary ? <p className="text-sm text-slate-500">{partySecondary}</p> : null}
            </div>
            <div className="sm:text-end">
              {quote.title ? (
                <>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('quoteDocument.subject')}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{quote.title}</p>
                </>
              ) : null}
              <p className="mt-3 text-xs text-slate-500">
                {t('quoteDocument.issuedLine', { issued: quote.created_at ? formatDate(quote.created_at) : '—' })}
                {quote.valid_until ? ` · ${t('quoteDocument.validUntilLine', { date: formatDate(quote.valid_until) })}` : ''}
              </p>
            </div>
          </div>
          {(introRich || notesRich) ? (
            <DocumentNoteBlock title={introRich ? t('quoteDocument.introduction') : t('quoteDocument.message')} html={(introRich || notesRich).html}>
              {(introRich || notesRich).content}
            </DocumentNoteBlock>
          ) : null}
          <DocumentFooter html={footerRich.html}>{footerRich.content}</DocumentFooter>
        </DocumentPaperShell>
      ) : null}

      <DocumentPaperShell
        className={`quote-print-page ${shellExtra}`}
        accentColor={accent}
        pageLabel={includeCover ? t('quoteDocument.pricingPage') : undefined}
        stamp={includeCover ? null : stamp}
      >
        {pricingBody}
      </DocumentPaperShell>

      {termsSeparate ? (
        <DocumentPaperShell className={`quote-print-page ${shellExtra}`} accentColor={accent} pageLabel={t('quoteDocument.termsPage')}>
          <p className="text-sm font-semibold text-slate-800">
            {quote.quote_number}
            {seller.name ? ` · ${seller.name}` : ''}
          </p>
          <DocumentNoteBlock title={t('quoteDocument.termsAndConditions')} html={termsRich.html}>{termsRich.content}</DocumentNoteBlock>
          <DocumentFooter html={footerRich.html}>{footerRich.content}</DocumentFooter>
        </DocumentPaperShell>
      ) : null}

      {showSigPage ? (
        <DocumentPaperShell className={`quote-print-page ${shellExtra}`} accentColor={accent} pageLabel={t('quoteDocument.acceptancePage')}>
          <p className="text-sm font-semibold text-slate-800">
            {quote.quote_number}
            {quote.title ? ` · ${quote.title}` : ''}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {t('fields.total')} <span className="font-semibold text-slate-800">{formatCurrency(quote.total, currency)}</span>
            {quote.valid_until ? ` · ${t('quoteDocument.validUntilLine', { date: formatDate(quote.valid_until) })}` : ''}
          </p>
          <SignatureBlock quote={quote} />
          <DocumentFooter html={footerRich.html}>{footerRich.content}</DocumentFooter>
        </DocumentPaperShell>
      ) : null}

      <style>{documentPrintStyle(printId)}</style>
    </div>
  );
}
