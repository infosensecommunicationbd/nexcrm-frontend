import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { Button, BackButton, Select, Badge, LoadingState, ErrorState, Modal, Input, Textarea } from '../../components';
import { useToast } from '../../components/ui/Toast';
import RichTextEditor, { isRichEmpty } from '../../components/ui/RichTextEditor';
import LineItemsEditor, { summarizeItems } from '../../components/products/LineItemsEditor';
import CouponField from '../../components/products/CouponField';
import QuoteDocument from './QuoteDocument';
import quoteService from '../../services/quoteService';
import contactService from '../../services/contactService';
import companyService from '../../services/companyService';
import dealService from '../../services/dealService';
import employeeService from '../../services/employeeService';
import { CURRENCY_OPTIONS, QUOTE_STATUS_BADGE_COLOR } from '../../constants/crmOptions';
import { formatCurrency } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { fetchAllPages } from '../../utils/exportCsv';
import { created, updated } from '../../constants/messages';

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';
const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

const listOf = (res) => (Array.isArray(res.data) ? res.data : res.data?.items || []);

function addDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + Number(days || 0));
  // Local date, not toISOString() — the UTC date is "yesterday" for users
  // behind UTC, which would shift the valid-until chip by a day.
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function Section({ title, description, children, right = null }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}

function ToggleRow({ label, description, on, onToggle, disabled = false }) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onToggle}
      disabled={disabled}
      className={`flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-start transition-colors ${disabled ? 'cursor-default opacity-60' : 'hover:bg-slate-50'}`}
    >
      <span>
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {description ? <span className="block text-xs text-slate-500">{description}</span> : null}
      </span>
      <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-primary-600' : 'bg-slate-300'}`}>
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

/**
 * Full-page quote builder (create + edit), the modern replacement for the old
 * QuoteFormModal. Sectioned form on the left, a sticky live-total summary on the
 * right — opened from "New quote", a quote's "Edit", a deal's Quotations tab, and
 * "Send quotation" on a product (prefill arrives via router state). Saves through
 * the same quoteService.create/update as before, then lands on the quote detail.
 */
export default function QuoteBuilder() {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const isEdit = !!id;
  // NOTE: option *values* stay English — document_label / template / font are
  // stored on the quote and rendered into the customer document as data; only
  // the picker labels are UI strings and are translated here.
  const DOC_LABEL_OPTIONS = [
    { value: 'Quote', label: t('quoteBuilder.docType.quote') },
    { value: 'Proposal', label: t('quoteBuilder.docType.proposal') },
    { value: 'Estimate', label: t('quoteBuilder.docType.estimate') },
    { value: 'Quotation', label: t('quoteBuilder.docType.quotation') },
    { value: 'Bid', label: t('quoteBuilder.docType.bid') },
  ];
  const TEMPLATE_OPTIONS = [
    { value: 'classic', label: t('quoteBuilder.templateOptions.classic') },
    { value: 'modern', label: t('quoteBuilder.templateOptions.modern') },
    { value: 'minimal', label: t('quoteBuilder.templateOptions.minimal') },
    { value: 'formal', label: t('quoteBuilder.templateOptions.formal') },
  ];
  const FONT_OPTIONS = [
    { value: 'sans', label: t('quoteBuilder.fontOptions.sans') },
    { value: 'serif', label: t('quoteBuilder.fontOptions.serif') },
  ];
  const PAYMENT_TERMS_OPTIONS = [
    { value: '', label: t('quoteBuilder.noPaymentTerms') },
    { value: 'due_on_receipt', label: t('quoteBuilder.paymentTermsOptions.dueOnReceipt') },
    { value: 'net_15', label: t('quoteBuilder.paymentTermsOptions.net15') },
    { value: 'net_30', label: t('quoteBuilder.paymentTermsOptions.net30') },
    { value: 'net_45', label: t('quoteBuilder.paymentTermsOptions.net45') },
    { value: 'net_60', label: t('quoteBuilder.paymentTermsOptions.net60') },
  ];
  const contactLabel = (c) => `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.full_name || c.email || t('quoteBuilder.contactFallback', { id: c.id });
  const statusLabel = (v) => t(`status.quoteStatus.${v}`, { defaultValue: v });

  const prefill = location.state || {};
  const lockedDealId = prefill.lockedDealId || null;
  const dealLabel = prefill.dealLabel || '';
  const lockedProjectId = prefill.lockedProjectId || null;
  const projectLabel = prefill.projectLabel || '';

  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [form, setForm] = useState({
    title: prefill.initialTitle || '',
    po_number: '',
    deal_id: lockedDealId || '',
    project_id: lockedProjectId || '',
    contact_id: '',
    company_id: '',
    assigned_to: '',
    status: 'draft',
    valid_until: '',
    currency: 'USD',
    payment_terms: '',
    notes: '',
    internal_notes: '',
    terms: '',
    intro: '',
    footer_text: '',
    accent_color: '#2B3E62',
    document_label: 'Quote',
    template_style: 'classic',
    font_family: 'sans',
  });
  const [deposit, setDeposit] = useState({ type: '', value: '' });
  const [items, setItems] = useState(
    (prefill.initialItems || []).map((it) => ({
      product_id: it.product_id || '', name: it.name, description: it.description || '', image_url: it.image_url || '',
      quantity: it.quantity, unit_price: it.unit_price, tax_rate: it.tax_rate ?? '',
      discount_type: it.discount_type || '', discount_value: it.discount_value ?? '',
    })),
  );
  const [showImages, setShowImages] = useState(!!prefill.initialShowImages);
  const [multiPage, setMultiPage] = useState(false);
  const [includeCover, setIncludeCover] = useState(false);
  const [termsOnOwnPage, setTermsOnOwnPage] = useState(false);
  const [requireSignature, setRequireSignature] = useState(false);
  const [showTaxColumn, setShowTaxColumn] = useState(true);
  const [showSellerAddress, setShowSellerAddress] = useState(true);
  const [editorMode, setEditorMode] = useState('form'); // form | document
  const [docFullscreen, setDocFullscreen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [discount, setDiscount] = useState({ type: 'percent', value: '' });
  const [couponCode, setCouponCode] = useState('');

  const [contacts, setContacts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [deals, setDeals] = useState([]);
  const [users, setUsers] = useState([]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    // Page through the full lists (the API caps per_page at 100) so records
    // beyond the newest 100 stay pickable.
    fetchAllPages(contactService.getAll).then(setContacts).catch(() => {});
    fetchAllPages(companyService.getAll).then(setCompanies).catch(() => {});
    fetchAllPages(dealService.getAll).then(setDeals).catch(() => {});
    employeeService.getCrmAssignable().then((r) => setUsers(listOf(r))).catch(() => {});

    if (isEdit) {
      quoteService.get(id).then((r) => {
        const q = r.data || {};
        setForm({
          title: q.title || '',
          po_number: q.po_number || '',
          deal_id: q.deal_id || '',
          project_id: q.project_id || '',
          contact_id: q.contact_id || '',
          company_id: q.company_id || '',
          assigned_to: q.assigned_to || '',
          status: q.status || 'draft',
          valid_until: q.valid_until ? String(q.valid_until).slice(0, 10) : '',
          currency: q.currency || 'USD',
          payment_terms: q.payment_terms || '',
          notes: q.notes || '',
          internal_notes: q.internal_notes || '',
          terms: q.terms || '',
          intro: q.intro || '',
          footer_text: q.footer_text || '',
          accent_color: q.accent_color || '#2B3E62',
          document_label: q.document_label || 'Quote',
          template_style: q.template_style || 'classic',
          font_family: q.font_family || 'sans',
        });
        setDeposit({ type: q.deposit_type || '', value: q.deposit_value && Number(q.deposit_value) > 0 ? String(q.deposit_value) : '' });
        setItems((q.items || []).map((it) => ({
          product_id: it.product_id || '', name: it.name, description: it.description || '', image_url: it.image_url || '',
          quantity: it.quantity, unit_price: it.unit_price, tax_rate: it.tax_rate ?? '',
          discount_type: it.discount_type || '', discount_value: it.discount_value ?? '',
        })));
        setShowImages(q.show_images ?? false);
        setMultiPage(!!q.multi_page);
        setIncludeCover(!!q.include_cover);
        setTermsOnOwnPage(!!q.terms_on_own_page);
        setRequireSignature(!!q.require_signature);
        setShowTaxColumn(q.show_tax_column !== false);
        setShowSellerAddress(q.show_seller_address !== false);
        setDiscount({ type: q.discount_type || 'percent', value: q.discount_value && Number(q.discount_value) > 0 ? String(q.discount_value) : '' });
        setCouponCode(q.coupon_code || '');
      }).catch((e) => setLoadError(getErrorMessage(e, { action: 'load', entity: 'the quote' }))).finally(() => setLoading(false));
    } else {
      // Prefill org quote defaults on create (currency/terms/notes/validity/payment terms/images).
      quoteService.settings().then((r) => {
        const s = r.data || {};
        setForm((f) => ({
          ...f,
          currency: f.currency || s.quote_default_currency || 'USD',
          terms: f.terms || s.quote_default_terms || '',
          notes: f.notes || s.quote_default_notes || '',
          intro: f.intro || s.quote_default_intro || '',
          footer_text: f.footer_text || s.quote_default_footer || '',
          accent_color: f.accent_color || s.quote_accent_color || '#2B3E62',
          payment_terms: f.payment_terms || s.quote_default_payment_terms || '',
          valid_until: f.valid_until || (s.quote_valid_days > 0 ? addDays(s.quote_valid_days) : ''),
        }));
        if (!prefill.initialShowImages && s.quote_show_images) setShowImages(true);
        if (s.quote_multi_page) setMultiPage(true);
        if (s.quote_include_cover) setIncludeCover(true);
        if (s.quote_terms_on_own_page) setTermsOnOwnPage(true);
        if (s.quote_require_signature) setRequireSignature(true);
      }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const onPickDeal = (dealId) => {
    set('deal_id', dealId);
    const d = deals.find((x) => String(x.id) === String(dealId));
    if (d) {
      setForm((f) => ({ ...f, company_id: f.company_id || d.company_id || '', contact_id: f.contact_id || d.contact_id || '' }));
    }
  };

  const contactOptions = useMemo(() => [{ value: '', label: t('fields.none') }, ...contacts.map((c) => ({ value: String(c.id), label: contactLabel(c) }))], [contacts, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const companyOptions = useMemo(() => [{ value: '', label: t('fields.none') }, ...companies.map((c) => ({ value: String(c.id), label: c.name }))], [companies, t]);
  const dealOptions = useMemo(() => [{ value: '', label: t('fields.noDeal') }, ...deals.map((d) => ({ value: String(d.id), label: d.title }))], [deals, t]);
  const userOptions = useMemo(() => [{ value: '', label: t('quoteBuilder.unassigned') }, ...users.map((u) => ({ value: String(u.id), label: u.name }))], [users, t]);

  const recipientEmail = useMemo(
    () => contacts.find((c) => String(c.id) === String(form.contact_id))?.email || '',
    [contacts, form.contact_id],
  );

  // Live totals (the coupon, when applied, owns the doc-level discount).
  const effectiveDiscount = (discount.value && Number(discount.value) > 0) ? discount : null;
  const totals = useMemo(() => summarizeItems(items, effectiveDiscount), [items, effectiveDiscount]);
  const depositAmount = useMemo(() => {
    const v = Number(deposit.value) || 0;
    if (!deposit.type || v <= 0) return 0;
    const amt = deposit.type === 'percent' ? totals.total * (v / 100) : v;
    return Math.round(Math.min(amt, totals.total) * 100) / 100;
  }, [deposit, totals.total]);

  const validItems = items.filter((it) => (it.name || '').trim() && (Number(it.quantity) || 0) > 0);
  const canSave = form.title.trim() && validItems.length > 0 && !saving;

  // Live preview document from the current edits. Declared here — above the
  // loading/error early returns — so this hook runs on every render (on edit
  // `loading` starts true, and a hook after the early return would change the
  // hook count between renders and crash the page with a rules-of-hooks error).
  const previewQuote = useMemo(() => {
    const company = companies.find((c) => String(c.id) === String(form.company_id));
    const contact = contacts.find((c) => String(c.id) === String(form.contact_id));
    const cleanItems = validItems.map((it, i) => {
      const lineDisc = it.discount_value && Number(it.discount_value) > 0;
      const qty = Number(it.quantity) || 1;
      const price = Number(it.unit_price) || 0;
      const tax = it.tax_rate === '' || it.tax_rate == null ? 0 : Number(it.tax_rate);
      let base = qty * price;
      if (lineDisc) {
        const dv = Number(it.discount_value) || 0;
        base -= (it.discount_type === 'percent' ? base * (dv / 100) : dv);
      }
      const lineTotal = Math.round((base + base * (tax / 100)) * 100) / 100;
      return {
        id: i,
        name: it.name,
        description: it.description,
        image_url: it.image_url,
        quantity: qty,
        unit_price: price,
        tax_rate: tax,
        discount_type: lineDisc ? (it.discount_type || 'percent') : null,
        discount_value: lineDisc ? Number(it.discount_value) : 0,
        line_total: lineTotal,
      };
    });
    return {
      quote_number: 'PREVIEW',
      title: form.title || t('quoteBuilder.untitled'),
      status: form.status || 'draft',
      currency: form.currency || 'USD',
      subtotal: totals.subtotal,
      discount_total: totals.discount_total,
      tax_total: totals.tax_total,
      total: totals.total,
      deposit_amount: depositAmount,
      valid_until: form.valid_until || null,
      payment_terms_label: PAYMENT_TERMS_OPTIONS.find((o) => o.value === form.payment_terms)?.label || null,
      po_number: form.po_number || null,
      intro: form.intro,
      notes: form.notes,
      terms: form.terms,
      footer_text: form.footer_text,
      accent_color: form.accent_color,
      document_label: form.document_label,
      template_style: form.template_style,
      font_family: form.font_family,
      multi_page: multiPage,
      include_cover: multiPage ? includeCover : false,
      terms_on_own_page: multiPage ? termsOnOwnPage : false,
      require_signature: requireSignature,
      show_tax_column: showTaxColumn,
      show_seller_address: showSellerAddress,
      show_images: showImages,
      items: cleanItems,
      company: company ? { name: company.name, email: company.email } : null,
      contact: contact
        ? { name: contactLabel(contact), email: contact.email }
        : null,
      seller: {
        name: t('quoteBuilder.previewSellerName'),
        email: '',
        phone: '',
        address: showSellerAddress ? t('quoteBuilder.previewSellerAddress') : '',
      },
      created_at: new Date().toISOString(),
    };
  }, [
    form, companies, contacts, validItems, totals, depositAmount, multiPage, includeCover,
    termsOnOwnPage, requireSignature, showTaxColumn, showSellerAddress, showImages, isEdit,
  ]);

  const buildPayload = ({ revertToDraft = false } = {}) => {
    const hasQuoteDisc = discount.value && Number(discount.value) > 0;
    const cleanItems = validItems.map((it) => {
      const lineDisc = it.discount_value && Number(it.discount_value) > 0;
      return {
        product_id: it.product_id || null,
        name: it.name,
        description: it.description || null,
        image_url: it.image_url || null,
        quantity: Number(it.quantity) || 1,
        unit_price: Number(it.unit_price) || 0,
        tax_rate: it.tax_rate === '' || it.tax_rate == null ? null : Number(it.tax_rate),
        discount_type: lineDisc ? (it.discount_type || 'percent') : null,
        discount_value: lineDisc ? Number(it.discount_value) : 0,
      };
    });

    const payload = {
      title: form.title.trim(),
      po_number: form.po_number.trim() || null,
      deal_id: form.deal_id || null,
      project_id: form.project_id || null,
      contact_id: form.contact_id || null,
      company_id: form.company_id || null,
      assigned_to: form.assigned_to || null,
      currency: (form.currency || 'USD').toUpperCase(),
      valid_until: form.valid_until || null,
      payment_terms: form.payment_terms || null,
      deposit_type: (deposit.type && Number(deposit.value) > 0) ? deposit.type : null,
      deposit_value: (deposit.type && Number(deposit.value) > 0) ? Number(deposit.value) : null,
      notes: isRichEmpty(form.notes) ? null : form.notes,
      internal_notes: form.internal_notes.trim() || null,
      terms: isRichEmpty(form.terms) ? null : form.terms,
      intro: isRichEmpty(form.intro) ? null : form.intro,
      footer_text: isRichEmpty(form.footer_text) ? null : form.footer_text,
      accent_color: form.accent_color || '#2B3E62',
      document_label: form.document_label || 'Quote',
      template_style: form.template_style || 'classic',
      font_family: form.font_family || 'sans',
      multi_page: multiPage,
      include_cover: multiPage ? includeCover : false,
      terms_on_own_page: multiPage ? termsOnOwnPage : false,
      require_signature: requireSignature,
      show_tax_column: showTaxColumn,
      show_seller_address: showSellerAddress,
      show_images: showImages,
      coupon_code: couponCode || null,
      discount_type: couponCode ? null : (hasQuoteDisc ? discount.type : null),
      discount_value: couponCode ? 0 : (hasQuoteDisc ? Number(discount.value) : 0),
      items: cleanItems,
    };
    // Only send status when reopening; create is forced to draft on the server.
    if (revertToDraft) payload.status = 'draft';
    return payload;
  };

  const save = async ({ revertToDraft = false } = {}) => {
    setError(null);
    if (!form.title.trim()) { setError(t('quoteBuilder.titleRequiredError')); return; }
    if (validItems.length === 0) { setError(t('quoteBuilder.lineItemRequiredError')); return; }
    try {
      setSaving(true);
      const payload = buildPayload({ revertToDraft });
      const res = isEdit ? await quoteService.update(id, payload) : await quoteService.create(payload);
      toast.success(isEdit ? updated('Quote') : created('Quote'));
      navigate(`/products/quotations/${res.data.id}`);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'quote' }));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2">
        <BackButton onClick={() => navigate('/products/quotations')} label={t('quoteBuilder.backLabel')} />
        <LoadingState message={t('quoteBuilder.loadingQuote')} />
      </div>
    );
  }
  if (loadError) {
    return (
      <div>
        <div className="mb-2"><BackButton onClick={() => navigate('/products/quotations')} label={t('quoteBuilder.backLabel')} /></div>
        <ErrorState message={loadError} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  const primaryLabel = saving ? tc('actions.saving') : (isEdit ? t('modals.saveChanges') : t('quoteBuilder.saveDraft'));

  const modeToggle = (
    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
      {[
        { id: 'form', label: t('quoteBuilder.formMode') },
        { id: 'document', label: t('quoteBuilder.documentEditor') },
      ].map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={() => setEditorMode(m.id)}
          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
            editorMode === m.id
              ? 'bg-white text-primary-700 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );

  const documentEditorBody = (
    <div className={`grid grid-cols-1 gap-6 ${docFullscreen ? 'h-full min-h-0 xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
      <div className={`space-y-4 ${docFullscreen ? 'flex min-h-0 flex-col xl:col-span-3' : 'xl:col-span-2'}`}>
        <div
          className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg ${form.font_family === 'serif' ? 'font-serif' : 'font-sans'} ${docFullscreen ? 'flex min-h-0 flex-1 flex-col' : ''}`}
        >
          <div className="h-1.5 w-full shrink-0" style={{ background: form.accent_color || '#2B3E62' }} />
          <div className="shrink-0 border-b border-slate-100 px-5 py-3 sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('quoteBuilder.documentEditor')}</p>
                <p className="text-sm font-semibold text-slate-800">
                  {t('quoteBuilder.documentEditorSubtitle')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  {t('quoteBuilder.preview')}
                </button>
                <button
                  type="button"
                  onClick={() => setDocFullscreen((v) => !v)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    {docFullscreen ? (
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                    )}
                  </svg>
                  {docFullscreen ? t('quoteBuilder.exitFullScreen') : t('quoteBuilder.fullScreen')}
                </button>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white"
                  style={{ background: form.accent_color || '#2B3E62' }}
                >
                  {form.document_label || 'Quote'}
                </span>
              </div>
            </div>
          </div>
          <div className={`space-y-5 px-5 py-5 sm:px-7 sm:py-6 ${docFullscreen ? 'min-h-0 flex-1 overflow-y-auto' : ''}`}>
            <div>
              <label className={labelClass}>{t('quoteBuilder.subjectTitle')}</label>
              <Input value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={t('quoteBuilder.titlePlaceholder')} />
            </div>
            <div>
              <label className={labelClass}>{t('quoteBuilder.introLabel')}</label>
              <RichTextEditor
                variant="document"
                borderless
                minHeight={docFullscreen ? 'min-h-40' : 'min-h-28'}
                value={form.intro}
                onChange={(html) => set('intro', html)}
                placeholder={t('quoteBuilder.introPlaceholderDoc')}
              />
            </div>
            <div>
              <label className={labelClass}>{t('quoteBuilder.customerNotes')}</label>
              <RichTextEditor
                variant="document"
                borderless
                minHeight={docFullscreen ? 'min-h-36' : 'min-h-24'}
                value={form.notes}
                onChange={(html) => set('notes', html)}
                placeholder={t('quoteBuilder.notesPlaceholderDoc')}
              />
            </div>
            <div>
              <label className={labelClass}>{t('quoteBuilder.termsLabel')}</label>
              <RichTextEditor
                variant="document"
                borderless
                minHeight={docFullscreen ? 'min-h-40' : 'min-h-32'}
                value={form.terms}
                onChange={(html) => set('terms', html)}
                placeholder={t('quoteBuilder.termsPlaceholderDoc')}
              />
            </div>
            <div>
              <label className={labelClass}>{t('quoteBuilder.footer')}</label>
              <RichTextEditor
                variant="document"
                borderless
                minHeight="min-h-20"
                value={form.footer_text}
                onChange={(html) => set('footer_text', html)}
                placeholder={t('quoteBuilder.footerPlaceholderDoc')}
              />
            </div>
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              {t('quoteBuilder.editorTipBefore')}
              <button type="button" className="font-semibold text-primary-700 hover:underline" onClick={() => { setEditorMode('form'); setDocFullscreen(false); }}>{t('quoteBuilder.editorTipForm')}</button>{t('quoteBuilder.editorTipAfter')}
            </p>
          </div>
        </div>
      </div>
      <div className={`space-y-4 ${docFullscreen ? 'overflow-y-auto xl:max-h-full' : ''}`}>
        <Section title={t('quoteBuilder.documentStyle')} description={t('quoteBuilder.documentStyleDesc')}>
          <div className="space-y-3">
            <div>
              <label className={labelClass}>{t('quoteBuilder.documentType')}</label>
              <Select options={DOC_LABEL_OPTIONS} value={form.document_label} onChange={(e) => set('document_label', e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>{t('quoteBuilder.templateStyle')}</label>
              <Select options={TEMPLATE_OPTIONS} value={form.template_style} onChange={(e) => set('template_style', e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>{t('quoteBuilder.font')}</label>
              <Select options={FONT_OPTIONS} value={form.font_family} onChange={(e) => set('font_family', e.target.value)} />
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-800">{t('quoteBuilder.accentColor')}</p>
              </div>
              <input type="color" value={form.accent_color || '#2B3E62'} onChange={(e) => set('accent_color', e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-slate-200 p-0.5" />
            </div>
            <ToggleRow label={t('quoteBuilder.showTaxColumn')} description={t('quoteBuilder.showTaxColumnDescDoc')} on={showTaxColumn} onToggle={() => setShowTaxColumn((v) => !v)} />
            <ToggleRow label={t('quoteBuilder.showSellerAddress')} description={t('quoteBuilder.showSellerAddressDescDoc')} on={showSellerAddress} onToggle={() => setShowSellerAddress((v) => !v)} />
            <ToggleRow label={t('quoteBuilder.multiPage')} description={t('quoteBuilder.multiPageDescDoc')} on={multiPage} onToggle={() => setMultiPage((v) => !v)} />
            {multiPage ? (
              <>
                <ToggleRow
                  label={t('quoteBuilder.coverPage')}
                  description={!isRichEmpty(form.intro) ? t('quoteBuilder.coverPageIntroDesc') : undefined}
                  on={includeCover || !isRichEmpty(form.intro)}
                  onToggle={() => setIncludeCover((v) => !v)}
                  disabled={!isRichEmpty(form.intro)}
                />
                <ToggleRow label={t('quoteBuilder.termsOnOwnPage')} on={termsOnOwnPage} onToggle={() => setTermsOnOwnPage((v) => !v)} />
              </>
            ) : null}
            <ToggleRow label={t('quoteBuilder.requireSignature')} on={requireSignature} onToggle={() => setRequireSignature((v) => !v)} />
          </div>
        </Section>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">{t('quoteBuilder.summary')}</h3>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between text-slate-500"><span>{t('fields.subtotal')}</span><span>{formatCurrency(totals.subtotal, form.currency)}</span></div>
            {totals.discount_total > 0 && (
              <div className="flex justify-between text-slate-500"><span>{t('fields.discount')}</span><span className="text-red-600">−{formatCurrency(totals.discount_total, form.currency)}</span></div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-900"><span>{t('fields.total')}</span><span>{formatCurrency(totals.total, form.currency)}</span></div>
          </div>
          <Button className="mt-3 w-full" variant="secondary" onClick={() => setShowPreview(true)}>{t('quoteBuilder.showPreview')}</Button>
          <Button className="mt-2 w-full" onClick={() => save()} disabled={!canSave}>{primaryLabel}</Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <BackButton onClick={() => navigate('/products/quotations')} label={t('quoteBuilder.backLabel')} />
          <h1 className="text-xl font-bold text-slate-900">{isEdit ? t('quoteBuilder.editQuote') : t('quoteBuilder.newQuote')}</h1>
          <Badge color={QUOTE_STATUS_BADGE_COLOR[form.status] || 'gray'}>{statusLabel(form.status)}</Badge>
          {modeToggle}
        </div>
        <div className="flex items-center gap-2">
          {editorMode === 'document' ? (
            <button
              type="button"
              onClick={() => setShowPreview(true)}
              className="text-sm font-medium text-primary-700 hover:text-primary-800"
            >
              {t('quoteBuilder.preview')}
            </button>
          ) : null}
          <button type="button" onClick={() => navigate('/products/quotations')} className="text-sm font-medium text-slate-500 hover:text-slate-700">{tc('actions.cancel')}</button>
          <Button onClick={() => save()} disabled={!canSave}>{primaryLabel}</Button>
        </div>
      </div>

      {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      {editorMode === 'document' && !docFullscreen ? documentEditorBody : null}

      {editorMode === 'document' && docFullscreen ? (
        <div className="fixed inset-0 z-[80] flex flex-col bg-slate-100">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 shadow-sm">
            <div className="flex min-w-0 items-center gap-2">
              <p className="truncate text-sm font-semibold text-slate-900">{t('quoteBuilder.fullScreenTitle')}</p>
              <Badge color={QUOTE_STATUS_BADGE_COLOR[form.status] || 'gray'}>{form.document_label || 'Quote'}</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setShowPreview(true)}>{t('quoteBuilder.preview')}</Button>
              <Button size="sm" onClick={() => save()} disabled={!canSave}>{primaryLabel}</Button>
              <button
                type="button"
                onClick={() => setDocFullscreen(false)}
                className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('quoteBuilder.exitFullScreen')}
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden p-4">
            {documentEditorBody}
          </div>
        </div>
      ) : null}

      <Modal
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
        title={t('quoteBuilder.quotePreviewTitle')}
        size="2xl"
        footer={(
          <Button onClick={() => setShowPreview(false)}>{t('quoteBuilder.closePreview')}</Button>
        )}
      >
        <p className="mb-3 text-xs text-slate-500">
          {t('quoteBuilder.previewNote')}
        </p>
        <div className="max-h-[70vh] overflow-y-auto rounded-lg bg-slate-100 p-3">
          <QuoteDocument quote={previewQuote} printId="quote-builder-preview" hideStamp />
        </div>
      </Modal>

      {editorMode === 'form' ? (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: sectioned form */}
        <div className="space-y-6 lg:col-span-2">
          <Section title={t('quoteBuilder.quoteDetails')}>
            <div className="space-y-4">
              <div>
                <label className={labelClass}>{t('quoteBuilder.title')} <span className="text-red-500">*</span></label>
                <Input value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={t('quoteBuilder.titlePlaceholder')} />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>{t('fields.validUntil')}</label>
                  <Input type="date" value={form.valid_until || ''} onChange={(e) => set('valid_until', e.target.value)} />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[30, 60, 90].map((d) => (
                      <button key={d} type="button" onClick={() => set('valid_until', addDays(d))}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-primary-50 hover:text-primary-700">{t('quoteBuilder.daysCount', { count: d })}</button>
                    ))}
                    {form.valid_until && (
                      <button type="button" onClick={() => set('valid_until', '')} className="rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:text-slate-600">{t('quoteBuilder.clear')}</button>
                    )}
                  </div>
                </div>
                <div>
                  <label className={labelClass}>{t('quoteDocument.poNumber')}</label>
                  <Input value={form.po_number} onChange={(e) => set('po_number', e.target.value)} placeholder={t('quoteBuilder.poPlaceholder')} />
                </div>
                <div>
                  <label className={labelClass}>{t('fields.currency')}</label>
                  <Select options={CURRENCY_OPTIONS} value={form.currency} onChange={(e) => set('currency', e.target.value)} searchable />
                </div>
                <div>
                  <label className={labelClass}>{t('quoteDocument.paymentTerms')}</label>
                  <Select options={PAYMENT_TERMS_OPTIONS} value={form.payment_terms} onChange={(e) => set('payment_terms', e.target.value)} />
                </div>
                <div>
                  <label className={labelClass}>{t('fields.owner')}</label>
                  <Select options={userOptions} value={String(form.assigned_to || '')} onChange={(e) => set('assigned_to', e.target.value)} searchable placeholder={t('quoteBuilder.unassigned')} />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>{t('quoteBuilder.requiredDeposit')}</label>
                  <div className="flex items-center gap-2">
                    <Select
                      className="w-40"
                      options={[{ value: '', label: t('quoteBuilder.noDeposit') }, { value: 'percent', label: t('quoteBuilder.depositPercent') }, { value: 'fixed', label: t('quoteBuilder.depositFixed') }]}
                      value={deposit.type}
                      onChange={(e) => setDeposit((d) => ({ ...d, type: e.target.value }))}
                    />
                    {deposit.type && (
                      <Input
                        type="number" min={0} value={deposit.value}
                        onChange={(e) => setDeposit((d) => ({ ...d, value: e.target.value }))}
                        className="w-40" placeholder={deposit.type === 'percent' ? t('quoteBuilder.depositExamplePercent') : t('quoteBuilder.depositExampleFixed')}
                      />
                    )}
                    {depositAmount > 0 && <span className="text-sm text-slate-500">{t('quoteBuilder.depositDueNow', { amount: formatCurrency(depositAmount, form.currency) })}</span>}
                  </div>
                </div>
              </div>
            </div>
          </Section>

          <Section title={t('quoteBuilder.recipient')} description={t('quoteBuilder.recipientDesc')}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>{t('fields.contact')}</label>
                <Select options={contactOptions} value={String(form.contact_id || '')} onChange={(e) => set('contact_id', e.target.value)} searchable placeholder={t('fields.none')} />
                {recipientEmail && <p className="mt-1 text-xs text-slate-500">✉ {recipientEmail}</p>}
              </div>
              <div>
                <label className={labelClass}>{t('fields.company')}</label>
                <Select options={companyOptions} value={String(form.company_id || '')} onChange={(e) => set('company_id', e.target.value)} searchable placeholder={t('fields.none')} />
              </div>
              {lockedProjectId && (
                <div className="sm:col-span-2">
                  <label className={labelClass}>{t('fields.project')}</label>
                  <input value={projectLabel || t('quoteBuilder.projectFallback', { id: lockedProjectId })} disabled className={`${inputClass} bg-slate-50 text-slate-500`} />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className={labelClass}>{t('fields.deal')}</label>
                {lockedDealId ? (
                  <input value={dealLabel || t('quoteBuilder.dealFallback', { id: lockedDealId })} disabled className={`${inputClass} bg-slate-50 text-slate-500`} />
                ) : (
                  <Select options={dealOptions} value={String(form.deal_id || '')} onChange={(e) => onPickDeal(e.target.value)} searchable placeholder={t('fields.noDeal')} />
                )}
              </div>
            </div>
          </Section>

          <Section
            title={t('quoteBuilder.lineItems')}
            right={(
              <button
                type="button"
                onClick={() => setShowImages((v) => !v)}
                className="flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-800"
                title={t('quoteBuilder.showImagesTitle')}
              >
                <span>{t('quoteBuilder.showImages')}</span>
                <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${showImages ? 'bg-primary-600' : 'bg-slate-300'}`}>
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${showImages ? 'translate-x-4' : 'translate-x-0.5'}`} />
                </span>
              </button>
            )}
          >
            {validItems.length === 0 && items.every((it) => !(it.name || '').trim()) && (
              <p className="mb-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                {t('quoteBuilder.firstLineHint')}
              </p>
            )}
            <LineItemsEditor
              value={items}
              onChange={setItems}
              currency={form.currency}
              enableDiscount
              discount={discount}
              onDiscountChange={setDiscount}
              documentDiscount={couponCode ? discount : null}
              showImages={showImages}
            />
            <div className="mt-4 border-t border-slate-100 pt-4">
              <label className={labelClass}>{t('quoteBuilder.coupon')}</label>
              <CouponField
                subtotal={summarizeItems(items).subtotal}
                currency={form.currency}
                productIds={items.map((i) => i.product_id).filter(Boolean)}
                appliedCode={couponCode}
                onApply={(code, d) => { setCouponCode(code); setDiscount({ type: d.discount_type || 'percent', value: String(d.discount_value ?? '') }); }}
                onRemove={() => { setCouponCode(''); setDiscount({ type: 'percent', value: '' }); }}
              />
            </div>
          </Section>

          <Section
            title={t('quoteBuilder.notesTerms')}
            description={t('quoteBuilder.notesTermsDesc')}
            right={(
              <button type="button" onClick={() => setEditorMode('document')} className="text-xs font-semibold text-primary-700 hover:underline">
                {t('quoteBuilder.openDocumentEditor')}
              </button>
            )}
          >
            <div className="space-y-4">
              <div>
                <label className={labelClass}>{t('quoteBuilder.introLabel')}</label>
                <RichTextEditor
                  variant="document"
                  minHeight="min-h-24"
                  value={form.intro}
                  onChange={(html) => set('intro', html)}
                  placeholder={t('quoteBuilder.introPlaceholderForm')}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>{t('quoteBuilder.customerNotes')}</label>
                  <RichTextEditor
                    variant="document"
                    minHeight="min-h-24"
                    value={form.notes}
                    onChange={(html) => set('notes', html)}
                    placeholder={t('quoteBuilder.customerNotesPlaceholder')}
                  />
                </div>
                <div>
                  <label className={labelClass}>{t('quoteBuilder.termsLabel')}</label>
                  <RichTextEditor
                    variant="document"
                    minHeight="min-h-24"
                    value={form.terms}
                    onChange={(html) => set('terms', html)}
                    placeholder={t('quoteBuilder.termsPlaceholderForm')}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>{t('quoteBuilder.footer')}</label>
                <RichTextEditor
                  variant="document"
                  minHeight="min-h-20"
                  value={form.footer_text}
                  onChange={(html) => set('footer_text', html)}
                  placeholder={t('quoteBuilder.footerPlaceholderForm')}
                />
              </div>
              <div>
                <label className={labelClass}>
                  {t('quoteBuilder.internalNote')}
                  <span className="ms-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{t('quoteBuilder.internalNoteBadge')}</span>
                </label>
                <Textarea rows={2} value={form.internal_notes} onChange={(e) => set('internal_notes', e.target.value)} placeholder={t('quoteBuilder.internalNotePlaceholder')} />
              </div>
            </div>
          </Section>

          <Section
            title={t('quoteBuilder.layoutTitle')}
            description={t('quoteBuilder.layoutDesc')}
          >
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>{t('quoteBuilder.documentType')}</label>
                  <Select options={DOC_LABEL_OPTIONS} value={form.document_label} onChange={(e) => set('document_label', e.target.value)} />
                </div>
                <div>
                  <label className={labelClass}>{t('quoteBuilder.template')}</label>
                  <Select options={TEMPLATE_OPTIONS} value={form.template_style} onChange={(e) => set('template_style', e.target.value)} />
                </div>
                <div>
                  <label className={labelClass}>{t('quoteBuilder.font')}</label>
                  <Select options={FONT_OPTIONS} value={form.font_family} onChange={(e) => set('font_family', e.target.value)} />
                </div>
              </div>
              <ToggleRow
                label={t('quoteBuilder.multiPageDocument')}
                description={t('quoteBuilder.multiPageDesc')}
                on={multiPage}
                onToggle={() => setMultiPage((v) => !v)}
              />
              {multiPage ? (
                <>
                  <ToggleRow
                    label={t('quoteBuilder.coverPage')}
                    description={!isRichEmpty(form.intro)
                      ? t('quoteBuilder.coverPageIntroDesc')
                      : t('quoteBuilder.coverPageDesc')}
                    on={includeCover || !isRichEmpty(form.intro)}
                    onToggle={() => setIncludeCover((v) => !v)}
                    disabled={!isRichEmpty(form.intro)}
                  />
                  <ToggleRow
                    label={t('quoteBuilder.termsOnOwnPage')}
                    description={t('quoteBuilder.termsOnOwnPageDesc')}
                    on={termsOnOwnPage}
                    onToggle={() => setTermsOnOwnPage((v) => !v)}
                  />
                </>
              ) : null}
              <ToggleRow
                label={t('quoteBuilder.requireSignature')}
                description={t('quoteBuilder.requireSignatureDesc')}
                on={requireSignature}
                onToggle={() => setRequireSignature((v) => !v)}
              />
              <ToggleRow
                label={t('quoteBuilder.showTaxColumn')}
                description={t('quoteBuilder.showTaxColumnDesc')}
                on={showTaxColumn}
                onToggle={() => setShowTaxColumn((v) => !v)}
              />
              <ToggleRow
                label={t('quoteBuilder.showSellerAddress')}
                description={t('quoteBuilder.showSellerAddressDesc')}
                on={showSellerAddress}
                onToggle={() => setShowSellerAddress((v) => !v)}
              />
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-800">{t('quoteBuilder.accentColor')}</p>
                  <p className="text-xs text-slate-500">{t('quoteBuilder.accentColorDesc')}</p>
                </div>
                <input
                  type="color"
                  value={form.accent_color || '#2B3E62'}
                  onChange={(e) => set('accent_color', e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                  title={t('quoteBuilder.accentColor')}
                />
                <input
                  value={form.accent_color || '#2B3E62'}
                  onChange={(e) => set('accent_color', e.target.value)}
                  className={`${inputClass} w-28 font-mono text-xs uppercase`}
                  maxLength={7}
                />
              </div>
              {multiPage ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                  {t('quoteBuilder.pagesLabel', {
                    pages: [
                      (includeCover || !isRichEmpty(form.intro)) ? t('quoteBuilder.pageNames.cover') : null,
                      t('quoteBuilder.pageNames.pricing'),
                      (termsOnOwnPage && !isRichEmpty(form.terms)) ? t('quoteBuilder.pageNames.terms') : null,
                      requireSignature ? t('quoteBuilder.pageNames.signature') : null,
                    ].filter(Boolean).join(' → '),
                  })}
                </p>
              ) : null}
            </div>
          </Section>
        </div>

        {/* Right: sticky summary */}
        <div className="lg:col-span-1">
          <div className="lg:sticky lg:top-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900">{t('quoteBuilder.summary')}</h3>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between text-slate-500"><span>{t('fields.subtotal')}</span><span>{formatCurrency(totals.subtotal, form.currency)}</span></div>
                {totals.discount_total > 0 && (
                  <div className="flex justify-between text-slate-500"><span>{t('fields.discount')}</span><span className="text-red-600">−{formatCurrency(totals.discount_total, form.currency)}</span></div>
                )}
                <div className="flex justify-between text-slate-500"><span>{t('fields.tax')}</span><span>{formatCurrency(totals.tax_total, form.currency)}</span></div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-900"><span>{t('fields.total')}</span><span>{formatCurrency(totals.total, form.currency)}</span></div>
                {depositAmount > 0 && (
                  <div className="flex justify-between pt-1 text-xs text-slate-500"><span>{t('quoteDocument.depositDueNow')}</span><span className="font-medium text-slate-700">{formatCurrency(depositAmount, form.currency)}</span></div>
                )}
              </div>
              <div className="mt-4 space-y-2">
                <Button className="w-full" onClick={() => save()} disabled={!canSave}>{primaryLabel}</Button>
                {isEdit && form.status !== 'draft' && form.status !== 'converted' && (
                  <Button variant="secondary" className="w-full" onClick={() => save({ revertToDraft: true })} disabled={!form.title.trim() || validItems.length === 0 || saving}>
                    {t('actions.revertToDraft')}
                  </Button>
                )}
              </div>
              {isEdit && form.status !== 'draft' && (
                <p className="mt-2 text-center text-[11px] text-amber-700">
                  {t('quoteBuilder.statusNoteBefore')}<strong>{statusLabel(form.status)}</strong>{t('quoteBuilder.statusNoteAfter')}
                </p>
              )}
              {(!form.title.trim() || validItems.length === 0) && (
                <p className="mt-2 text-center text-xs text-slate-400">
                  {!form.title.trim() ? t('quoteBuilder.addTitleHint') : t('quoteBuilder.addLineItemHint')}
                </p>
              )}
              {isEdit && <p className="mt-3 text-center text-[11px] text-slate-400">{t('quoteBuilder.sendFromQuotePage')}</p>}
            </div>
          </div>
        </div>
      </div>
      ) : null}
    </div>
  );
}
