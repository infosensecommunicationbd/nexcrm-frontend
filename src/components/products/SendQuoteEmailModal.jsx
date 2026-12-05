import { useTranslation } from 'react-i18next';
import GmailComposeModal from '../gmail/GmailComposeModal';
import quoteService from '../../services/quoteService';
import { escapeHtml } from '../../utils/sanitizeHtml';

/**
 * Sends a quote using the standard Gmail compose modal (identical UX to "Send
 * Email" everywhere else), with the quote PDF auto-generated + attached
 * server-side (and previewable in the modal). Thin wrapper, mirrors
 * SendInvoiceEmailModal.
 */
export default function SendQuoteEmailModal({ open, onClose, quote, onSent }) {
  const { t } = useTranslation('products');
  if (!quote) return null;

  const label = quote.quote_number || `#${quote.id}`;
  const safeName = String(label).replace(/[^A-Za-z0-9_-]+/g, '_');
  const seller = quote.seller?.name || '';

  // Auto-drafted body greeting the client by name (the rep can edit before sending).
  // NOTE: this draft is composed in the UI language; the recipient's language
  // arguably should govern customer-facing email copy instead — flagged for
  // the coordinator (same document-language question as QuoteDocument).
  const greet = (quote.contact?.name || quote.company?.name || '').trim().split(/\s+/)[0] || t('sendQuoteEmail.fallbackName');
  const initialBody =
    `<p>${t('sendQuoteEmail.bodyGreeting', { name: escapeHtml(greet), interpolation: { escapeValue: false } })}</p>`
    + `<p>${t('sendQuoteEmail.bodyText', { label: escapeHtml(label), interpolation: { escapeValue: false } })}</p>`
    + `<p>${t('sendQuoteEmail.bodyThanks')}</p>`;

  return (
    <GmailComposeModal
      open={open}
      onClose={onClose}
      to={quote.contact?.email || ''}
      subject={seller ? t('sendQuoteEmail.subjectFrom', { label, seller }) : t('sendQuoteEmail.subject', { label })}
      entityType={quote.contact?.id ? 'contact' : undefined}
      entityId={quote.contact?.id}
      initialBody={initialBody}
      attachments={[{ name: `Quote-${safeName}.pdf`, url: quoteService.pdfPath(quote.id) }]}
      sendExtra={{ attach_quote: quote.id }}
      onSent={onSent}
    />
  );
}
