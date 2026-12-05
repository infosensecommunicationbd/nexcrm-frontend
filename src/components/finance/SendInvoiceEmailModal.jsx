import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import GmailComposeModal from '../gmail/GmailComposeModal';
import { invoiceService } from '../../services/dealLifecycleService';
import { escapeHtml } from '../../utils/sanitizeHtml';

/**
 * Sends an invoice using the standard Gmail compose modal, with the invoice PDF
 * auto-generated + attached server-side (and previewable in the modal). Resolves
 * the customer email / invoice number from the document endpoint when they're not
 * passed in. Thin wrapper so the email UX is identical to "Send Email" elsewhere.
 */
export default function SendInvoiceEmailModal({
  open, onClose, dealId, invoiceId,
  defaultTo = '', invoiceNumber = '', sellerName = '', onSent,
}) {
  const { t } = useTranslation('finance');
  const [to, setTo] = useState(defaultTo);
  const [number, setNumber] = useState(invoiceNumber);
  const [seller, setSeller] = useState(sellerName);
  const [clientName, setClientName] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    setTo(defaultTo); setNumber(invoiceNumber); setSeller(sellerName); setClientName('');
    // Already have what we need — no lookup.
    if (defaultTo && invoiceNumber) return undefined;
    let alive = true;
    (async () => {
      try {
        const res = await invoiceService.getDocument(dealId, invoiceId);
        if (!alive) return;
        const buyer = res.data?.buyer || {};
        if (!defaultTo) setTo(buyer.contact?.email || buyer.company?.email || '');
        if (!invoiceNumber) setNumber(res.data?.invoice?.invoice_number || '');
        if (!sellerName) setSeller(res.data?.seller?.name || '');
        setClientName(buyer.contact?.full_name || buyer.company?.name || '');
      } catch { /* leave blanks — the user can fill them in */ }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dealId, invoiceId]);

  const label = number || `#${invoiceId}`;
  const safeName = String(label).replace(/[^A-Za-z0-9_-]+/g, '_');

  // Auto-drafted body greeting the client by name (fills in once the document loads).
  // DOCUMENT LANGUAGE NOTE: this is customer-facing email copy drafted in the
  // active UI language; the recipient's language arguably should govern instead
  // — flagged for a product decision, not silently decided.
  const greet = (clientName || '').trim().split(/\s+/)[0] || t('email.greetingFallback');
  const initialBody =
    `<p>${escapeHtml(t('email.greeting', { name: greet }))}</p>`
    + `<p>${escapeHtml(t('email.body', { label }))}</p>`
    + `<p>${escapeHtml(t('email.thanks'))}</p>`;

  return (
    <GmailComposeModal
      open={open}
      onClose={onClose}
      to={to}
      subject={seller ? t('email.subjectFrom', { label, seller }) : t('email.subject', { label })}
      entityType="deal"
      entityId={dealId}
      initialBody={initialBody}
      attachments={[{ name: `Invoice-${safeName}.pdf`, url: `/deals/${dealId}/invoices/${invoiceId}/pdf` }]}
      sendExtra={{ attach_invoice: invoiceId }}
      onSent={onSent}
    />
  );
}
