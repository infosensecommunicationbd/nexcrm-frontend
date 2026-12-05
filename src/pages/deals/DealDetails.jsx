import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button, Input, Select, Card, Badge, Modal,
  LoadingState, EmptyState, ErrorState,
  RecordDetailShell, RelatedRecordsCard, RecordMetaCard, InlineField, SectionEditor, FieldRow, CopyButton,
  RecordActionBar, LogCallModal,
} from '../../components';
import SummarizeButton from '../../components/ai/SummarizeButton';
import CreateClientPrompt from '../../components/clients/CreateClientPrompt';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import GmailComposeModal from '../../components/gmail/GmailComposeModal';
import MeetingFormModal from '../../components/calendar/MeetingFormModal';
import FollowUpFormModal from '../../components/follow-ups/FollowUpFormModal';
import RecordFollowUps from '../../components/follow-ups/RecordFollowUps';
import EnrolledWorkflows from '../../components/automations/EnrolledWorkflows';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import {
  DEAL_STAGE_OPTIONS, DEAL_STAGE_LABELS, DEAL_STAGE_BADGE_COLOR,
  DEAL_PIPELINE_OPTIONS, DEAL_PIPELINE_LABELS,
  DEAL_PRIORITY_OPTIONS, withBlankOption,
  QUOTE_STATUS_BADGE_COLOR, QUOTE_STATUS_LABELS,
} from '../../constants/crmOptions';
import {
  PO_STATUS_COLORS, PO_STATUS_LABELS,
  INVOICE_STATUS_COLORS, INVOICE_STATUS_LABELS,
} from '../../constants/financeColors';
import { formatDate, formatCurrency } from '../../utils/formatters';
import dealService from '../../services/dealService';
import quoteService from '../../services/quoteService';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import companyService from '../../services/companyService';
import contactService from '../../services/contactService';
import employeeService from '../../services/employeeService';
import LifecycleStatusBar from './sections/LifecycleStatusBar';
import FinancialSummaryCard from './sections/FinancialSummaryCard';
import SubDealsSection from './sections/SubDealsSection';
import LinkedProjectsSection from './sections/LinkedProjectsSection';
import VendorCostsSection from './sections/VendorCostsSection';
import InvoicesSection from './sections/InvoicesSection';
import QuotesSection from './sections/QuotesSection';
import RecordDocuments from '../../components/documents/RecordDocuments';
import UserAvatar from '../../components/ui/UserAvatar';
import { useToast } from '../../components/ui/Toast';
import { updated } from '../../constants/messages';
import usePagePermissions from '../../hooks/usePagePermissions';
import useTabParam from '../../hooks/useTabParam';
import useRecordShortcuts from '../../hooks/useRecordShortcuts';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';

const stageFormOptions = DEAL_STAGE_OPTIONS;
const pipelineFormOptions = DEAL_PIPELINE_OPTIONS;
const priorityFormOptions = withBlankOption(DEAL_PRIORITY_OPTIONS, i18n.t('crm:fields.noPriority'));

const stageBadgeColor = DEAL_STAGE_BADGE_COLOR;
const stageLabels = DEAL_STAGE_LABELS;
const pipelineLabels = DEAL_PIPELINE_LABELS;

// SVG path strings for the top tab bar + section icons.
const ICONS = {
  overview: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  followups: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  money: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  companies: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  contacts: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  subdeals: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  projects: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  vendor: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z',
  invoices: 'M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z',
  documents: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  quotes: 'M9 7h6m-6 4h6m-6 4h3M7 3h7l5 5v11a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2z',
};

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
}

// Fields shown in the "Edit fields" bulk editor for the Key Information section.
// (Prospecting fields are built in-component because their options are dynamic.)
const DEAL_KEY_INFO_FIELDS = [
  { key: 'title', label: i18n.t('crm:fields.title'), validator: (v) => (!v || !String(v).trim() ? i18n.t('crm:shared.titleRequired') : '') },
  { key: 'value', label: i18n.t('crm:fields.value'), type: 'number' },
  { key: 'stage', label: i18n.t('crm:fields.stage'), options: DEAL_STAGE_OPTIONS },
  { key: 'pipeline', label: i18n.t('crm:fields.pipeline'), options: DEAL_PIPELINE_OPTIONS },
  { key: 'expected_close_date', label: i18n.t('crm:fields.expectedClose'), type: 'date' },
  { key: 'description', label: i18n.t('crm:fields.description'), type: 'textarea' },
];

const DealDetails = () => {
  const { t } = useTranslation('crm');
  const { id } = useParams();
  const navigate = useNavigate();
  const { canEdit, canDelete } = usePagePermissions();
  const toast = useToast();
  const [deal, setDeal] = useState(null);
  const [gmailOpen, setGmailOpen] = useState(false);
  const [showMeetModal, setShowMeetModal] = useState(false);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Inline / bulk editing of the Overview info sections.
  const [editSection, setEditSection] = useState(null); // null | 'key_info' | 'prospecting_info'
  const [savingSection, setSavingSection] = useState(false);
  const [sectionError, setSectionError] = useState('');
  const [showEditModal, setShowEditModal] = useState(false);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [activeTab, switchTab] = useTabParam('overview');
  const [form, setForm] = useState({
    title: '', value: '', stage: 'discovery', pipeline: 'default', priority: '',
    expected_close_date: '', description: '', company_id: '', contact_id: ''
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Dropdown options for the editable info fields (string values so <select>
  // matching and the changed-field diff stay consistent).
  const assignedToOptions = useMemo(
    () => [{ value: '', label: t('crm:fields.unassigned') }, ...assignableUsers.map((u) => ({ value: String(u.id), label: u.name }))],
    [assignableUsers],
  );
  const companyOptions = useMemo(
    () => [{ value: '', label: t('crm:fields.selectCompany') }, ...companies.map((c) => ({ value: String(c.id), label: c.name }))],
    [companies],
  );
  const contactOptions = useMemo(
    () => [{ value: '', label: t('crm:fields.selectContact') }, ...contacts.map((c) => ({ value: String(c.id), label: c.full_name || `${c.first_name} ${c.last_name}` }))],
    [contacts],
  );
  const dealProspectingFields = useMemo(() => [
    { key: 'assigned_to', label: t('crm:fields.assignedTo'), options: assignedToOptions },
    { key: 'company_id', label: t('crm:fields.company'), options: companyOptions },
    { key: 'contact_id', label: t('crm:fields.contact'), options: contactOptions },
  ], [assignedToOptions, companyOptions, contactOptions]);

  // `silent` refetches in the background without flipping the page-level loading
  // flag — otherwise the `if (loading)` early-return unmounts the open inline
  // editor mid-edit. Field saves always refetch silently.
  const fetchDeal = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const response = await dealService.getById(id);
      setDeal(response.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the deal' }));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchRelatedData = async () => {
    try {
      const [compRes, contRes, usersRes] = await Promise.all([
        companyService.getAll(),
        contactService.getAll(),
        employeeService.getCrmAssignable(),
      ]);
      setCompanies(compRes.data?.items || []);
      setContacts(contRes.data?.items || []);
      setAssignableUsers(usersRes.data?.items || usersRes.data || []);
    } catch (err) { console.error('Failed to load companies, contacts, or users', err); }
  };

  const fetchQuotes = useCallback(() => {
    quoteService.list({ deal_id: id })
      .then((r) => setQuotes(Array.isArray(r.data) ? r.data : []))
      .catch((e) => { console.error('Failed to load quotes', e); });
  }, [id]);

  useEffect(() => {
    fetchDeal();
    fetchRelatedData();
    fetchQuotes();
  }, [id, fetchQuotes]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };

  const openEditModal = () => {
    setForm({
      title: deal.title || '',
      value: deal.value || '',
      stage: deal.stage || 'discovery',
      pipeline: deal.pipeline || 'default',
      priority: deal.priority || '',
      expected_close_date: deal.expected_close_date || '',
      description: deal.description || '',
      company_id: deal.company_id || '',
      contact_id: deal.contact_id || '',
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.title.trim()) errors.title = t('crm:shared.titleRequired');
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }

    try {
      setSaving(true);
      const payload = {
        ...form,
        value: form.value || 0,
        company_id: form.company_id || null,
        contact_id: form.contact_id || null,
        priority: form.priority || null,
        expected_close_date: form.expected_close_date || null,
      };
      await dealService.update(id, payload);
      setShowEditModal(false);
      toast.success(updated('Deal'));
      fetchDeal({ silent: true });
    } catch (err) {
      const msg = getErrorMessage(err, { action: 'update', entity: 'deal' });
      setFormErrors({ general: msg, ...getFieldErrors(err) });
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: t('crm:deals.delete'),
      message: `${t('crm:shared.confirmDeleteItem')} "${deal.title}"`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await dealService.delete(id);
      navigate('/deals');
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'deal' }));
    } finally {
      setSaving(false);
    }
  };

  // Inline save for a single info field. Errors propagate so the InlineField
  // shows "Could not save"; the refetch is silent so other fields aren't disturbed.
  const saveDealField = async (key, value) => {
    await dealService.update(id, { [key]: value === '' ? null : value });
    await fetchDeal({ silent: true });
  };

  // Bulk save from a SectionEditor: persist every changed field in one request.
  const saveDealFields = async (changes) => {
    if (!changes || Object.keys(changes).length === 0) { setEditSection(null); setSectionError(''); return; }
    try {
      setSavingSection(true);
      setSectionError('');
      await dealService.update(id, changes);
      await fetchDeal({ silent: true });
      setEditSection(null);
    } catch (err) {
      setSectionError(getErrorMessage(err, { fallback: t('crm:deals.couldNotSaveChanges') }));
    } finally {
      setSavingSection(false);
    }
  };

  // Keyboard shortcuts (E edit · Esc close edit)
  useRecordShortcuts({
    enabled: !!deal,
    onEdit: () => deal && openEditModal(),
    onEscape: () => setShowEditModal(false),
  });

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchDeal} />;
  if (!deal) return <EmptyState title={t('crm:deals.notFound')} />;

  const companyFormOptions = [
    { value: '', label: t('crm:fields.selectCompany') },
    ...companies.map((c) => ({ value: c.id, label: c.name })),
  ];

  const contactFormOptions = [
    { value: '', label: t('crm:fields.selectContact') },
    ...contacts.map((c) => ({ value: c.id, label: c.full_name || `${c.first_name} ${c.last_name}` })),
  ];

  const isWonOrBeyond = ['won', 'in_progress', 'completed', 'paid', 'closed'].includes(deal.lifecycle_status);
  const subDealsCount = deal.sub_deals?.length || 0;
  const projectsCount = deal.projects?.length || 0;
  const vendorCostsCount = deal.vendor_cost_records?.length || 0;
  const invoicesCount = deal.invoices?.length || 0;
  const quotesCount = quotes.length;

  /* ── Header pieces ─────────────────────────────────────────────────────── */
  const dealAvatar = (
    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d={ICONS.money} />
      </svg>
    </div>
  );

  const headerBadges = (
    <>
      <Badge color={stageBadgeColor[deal.stage] || 'gray'}>{stageLabels[deal.stage] || deal.stage}</Badge>
      <Badge color="gray">{pipelineLabels[deal.pipeline] || deal.pipeline}</Badge>
    </>
  );

  const metaParts = [
    <span className="font-semibold text-emerald-700">{formatCurrency(deal.value)}</span>,
    deal.company ? (
      <button onClick={() => navigate(`/companies/${deal.company.id}`)} className="text-primary-600 hover:underline">{deal.company.name}</button>
    ) : null,
    deal.contact ? (
      <button onClick={() => navigate(`/contacts/${deal.contact.id}`)} className="text-primary-600 hover:underline">{deal.contact.full_name}</button>
    ) : null,
    deal.expected_close_date ? <span>{t('crm:deals.closeLabel', { date: formatDate(deal.expected_close_date) })}</span> : null,
  ].filter(Boolean);

  const headerSubtitle = (
    <div className="flex flex-wrap items-center gap-y-0.5">
      {metaParts.map((part, i) => (
        <span key={i} className="inline-flex items-center">
          {i > 0 && <span className="mx-1.5 text-slate-300">·</span>}
          {part}
        </span>
      ))}
    </div>
  );

  const headerExtra = <LifecycleStatusBar deal={deal} onRefresh={fetchDeal} canEdit={canEdit} embedded />;

  const headerActions = (
    <RecordActionBar
      onEmail={() => setGmailOpen(true)}
      onCall={() => setShowCallModal(true)}
      onFollowUp={() => setShowFollowUpModal(true)}
      onMeet={() => setShowMeetModal(true)}
      summarize={<SummarizeButton entity="deal" id={deal.id} />}
    />
  );

  const menuItems = [
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: openEditModal }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), danger: true, onClick: handleDelete }] : []),
  ];

  const TABS = [
    { key: 'overview', label: t('crm:fields.overview'), icon: ICONS.overview },
    { key: 'sub_deals', label: t('crm:deals.clientPos'), icon: ICONS.subdeals, count: subDealsCount },
    { key: 'projects', label: t('crm:fields.projects'), icon: ICONS.projects, count: projectsCount },
    { key: 'vendor_costs', label: t('crm:deals.vendorCostsTab'), icon: ICONS.vendor, count: vendorCostsCount },
    { key: 'invoices', label: t('crm:deals.invoicesTab'), icon: ICONS.invoices, count: invoicesCount },
    { key: 'quotes', label: t('crm:deals.quotations'), icon: ICONS.quotes, count: quotesCount },
    { key: 'followups', label: t('crm:shared.followUps'), icon: ICONS.followups },
    { key: 'documents', label: t('crm:shared.documents'), icon: ICONS.documents },
  ];

  /* ── Overview tab ──────────────────────────────────────────────────────── */
  const renderOverview = () => (
    <div className="space-y-3">
      {deal.stage === 'won' && (
        <CreateClientPrompt
          storageKey={`nexcrm_client_prompt_deal_${deal.id}`}
          companyName={deal.company?.name}
          email={deal.contact?.email || deal.company?.email}
          contactId={deal.contact?.id}
          onCreated={fetchDeal}
        />
      )}
      {/* Financial summary (won or beyond) */}
      {isWonOrBeyond && deal.financial_summary && (
        <FinancialSummaryCard summary={deal.financial_summary} />
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-3 lg:col-span-2">
          {/* Key Information */}
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:shared.keyInformation')}</h3>
              {canEdit && editSection !== 'key_info' && (
                <button
                  type="button"
                  onClick={() => { setEditSection('key_info'); setSectionError(''); }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 transition-colors hover:underline"
                >
                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                  {t('crm:shared.editFields')}
                </button>
              )}
            </div>
            {editSection === 'key_info' ? (
              <SectionEditor
                fields={DEAL_KEY_INFO_FIELDS}
                record={deal}
                saving={savingSection}
                error={sectionError}
                onSave={saveDealFields}
                onCancel={() => { setEditSection(null); setSectionError(''); }}
              />
            ) : (
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {canEdit ? (
                  <InlineField label={t('crm:fields.title')} value={deal.title} validator={(v) => (!v || !String(v).trim() ? t('crm:shared.titleRequired') : '')} onSave={(v) => saveDealField('title', v)} readOnly={!canEdit} />
                ) : (
                  <FieldRow label={t('crm:fields.title')} value={deal.title} />
                )}
                {canEdit ? (
                  <InlineField label={t('crm:fields.value')} value={deal.value} type="number" display={(v) => formatCurrency(v)} onSave={(v) => saveDealField('value', v)} readOnly={!canEdit} />
                ) : (
                  <FieldRow label={t('crm:fields.value')} value={formatCurrency(deal.value)} />
                )}
                {canEdit ? (
                  <InlineField label={t('crm:fields.stage')} value={deal.stage} options={stageFormOptions} display={(v) => <Badge color={stageBadgeColor[v] || 'gray'}>{stageLabels[v] || v}</Badge>} onSave={(v) => saveDealField('stage', v)} readOnly={!canEdit} />
                ) : (
                  <FieldRow label={t('crm:fields.stage')} value={<Badge color={stageBadgeColor[deal.stage] || 'gray'}>{stageLabels[deal.stage] || deal.stage}</Badge>} />
                )}
                {canEdit ? (
                  <InlineField label={t('crm:fields.pipeline')} value={deal.pipeline} options={pipelineFormOptions} display={(v) => <Badge color="gray">{pipelineLabels[v] || v}</Badge>} onSave={(v) => saveDealField('pipeline', v)} readOnly={!canEdit} />
                ) : (
                  <FieldRow label={t('crm:fields.pipeline')} value={<Badge color="gray">{pipelineLabels[deal.pipeline] || deal.pipeline}</Badge>} />
                )}
                {canEdit ? (
                  <InlineField label={t('crm:fields.expectedClose')} value={deal.expected_close_date || ''} type="date" display={(v) => (v ? formatDate(v) : '—')} onSave={(v) => saveDealField('expected_close_date', v)} readOnly={!canEdit} />
                ) : (
                  <FieldRow label={t('crm:fields.expectedClose')} value={deal.expected_close_date ? formatDate(deal.expected_close_date) : '—'} />
                )}
                {deal.won_date && <FieldRow label={t('crm:fields.wonDate')} value={<span className="text-emerald-600">{formatDate(deal.won_date)}</span>} />}
                {deal.completed_date && <FieldRow label={t('crm:fields.completedDate')} value={formatDate(deal.completed_date)} />}
                {deal.paid_date && <FieldRow label={t('crm:fields.paidDate')} value={<span className="text-emerald-600">{formatDate(deal.paid_date)}</span>} />}
                <div className="sm:col-span-2 border-t border-slate-100 pt-3">
                  {canEdit ? (
                    <InlineField label={t('crm:fields.description')} value={deal.description || ''} type="textarea" placeholder={t('crm:fields.addDescription')} onSave={(v) => saveDealField('description', v)} readOnly={!canEdit} />
                  ) : (
                    <FieldRow label={t('crm:fields.description')} value={deal.description || '—'} />
                  )}
                </div>
              </div>
            )}
          </Card>

          {/* Prospecting Information */}
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:deals.prospectingInfo')}</h3>
              {canEdit && editSection !== 'prospecting_info' && (
                <button
                  type="button"
                  onClick={() => { setEditSection('prospecting_info'); setSectionError(''); }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 transition-colors hover:underline"
                >
                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                  {t('crm:shared.editFields')}
                </button>
              )}
            </div>
            {editSection === 'prospecting_info' ? (
              <SectionEditor
                fields={dealProspectingFields}
                record={deal}
                saving={savingSection}
                error={sectionError}
                onSave={saveDealFields}
                onCancel={() => { setEditSection(null); setSectionError(''); }}
              />
            ) : (
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {canEdit ? (
                  <InlineField label={t('crm:fields.assignedTo')} value={deal.assigned_to ? String(deal.assigned_to) : ''} options={assignedToOptions} placeholder={t('crm:fields.unassigned')} display={() => deal.assignee?.name || t('crm:fields.unassigned')} onSave={(v) => saveDealField('assigned_to', v)} readOnly={!canEdit} />
                ) : (
                  <FieldRow label={t('crm:fields.assignedTo')} value={deal.assignee?.name || t('crm:fields.unassigned')} />
                )}
                {deal.watcher && <FieldRow label={t('crm:fields.dealWatcher')} value={deal.watcher.name} />}
                {canEdit ? (
                  <InlineField label={t('crm:fields.company')} value={deal.company_id ? String(deal.company_id) : ''} options={companyOptions} placeholder="--" display={() => (deal.company ? deal.company.name : '--')} onSave={(v) => saveDealField('company_id', v)} readOnly={!canEdit} />
                ) : (
                  <FieldRow label={t('crm:fields.company')} value={deal.company ? deal.company.name : '--'} />
                )}
                {canEdit ? (
                  <InlineField label={t('crm:fields.contact')} value={deal.contact_id ? String(deal.contact_id) : ''} options={contactOptions} placeholder="--" display={() => (deal.contact ? deal.contact.full_name : '--')} onSave={(v) => saveDealField('contact_id', v)} readOnly={!canEdit} />
                ) : (
                  <FieldRow label={t('crm:fields.contact')} value={deal.contact ? deal.contact.full_name : '--'} />
                )}
                {deal.lead && (
                  <FieldRow label={t('crm:fields.sourceLead')} value={<button onClick={() => navigate(`/leads/${deal.lead.id}`)} className="text-primary-600 hover:underline">{deal.lead.title}</button>} />
                )}
              </div>
            )}
          </Card>

          <DynamicDetailFields
            entityType="deal"
            record={deal}
            readOnly={!canEdit}
            onSave={async (patch) => {
              await dealService.update(id, { custom_fields: { ...(deal.custom_fields || {}), ...patch } });
              await fetchDeal({ silent: true });
            }}
          />
        </div>

        {/* Side column */}
        <div className="space-y-3">
          <RelatedRecordsCard
            title={t('crm:fields.companies')} count={deal.company ? 1 : 0} icon={ICONS.companies}
            items={deal.company ? [deal.company] : []}
            onItemClick={(c) => navigate(`/companies/${c.id}`)}
            onAdd={canEdit ? openEditModal : undefined}
            emptyText={t('crm:deals.noCompanyLinked')}
            renderItem={(c) => (
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary-100 text-[10px] font-bold text-primary-700">{getInitials(c.name)}</div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{c.name}</p>
                  {c.email && <p className="truncate text-[11px] text-slate-500">{c.email}</p>}
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:fields.contacts')} count={deal.contact ? 1 : 0} icon={ICONS.contacts}
            items={deal.contact ? [deal.contact] : []}
            onItemClick={(c) => navigate(`/contacts/${c.id}`)}
            onAdd={canEdit ? openEditModal : undefined}
            emptyText={t('crm:deals.noContactLinked')}
            renderItem={(c) => (
              <div className="flex items-center gap-2">
                <UserAvatar user={{ name: c.full_name, avatar_url: c.avatar_url }} size={28} className="shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{c.full_name}</p>
                  {c.email && <p className="truncate text-[11px] text-slate-500">{c.email}</p>}
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:deals.clientPos')} count={subDealsCount} icon={ICONS.subdeals}
            items={deal.sub_deals || []}
            onItemClick={(sd) => navigate(`/deals/${id}/sub-deals/${sd.id}`)}
            onViewAll={() => switchTab('sub_deals')}
            emptyText={t('crm:deals.noClientPos')}
            renderItem={(sd) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{sd.po_number || t('crm:sections.poFallback', { id: sd.id })}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge color={PO_STATUS_COLORS[sd.status] || 'gray'}>{PO_STATUS_LABELS[sd.status] || sd.status}</Badge>
                  <span className="text-xs font-medium text-slate-700">{formatCurrency(sd.po_amount || 0)}</span>
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:deals.invoicesTab')} count={invoicesCount} icon={ICONS.invoices}
            items={deal.invoices || []}
            onItemClick={(inv) => navigate(`/finance/invoices/${id}/${inv.id}`)}
            onViewAll={() => switchTab('invoices')}
            emptyText={t('crm:deals.noInvoices')}
            renderItem={(inv) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{inv.invoice_number || t('crm:sections.invoiceFallback', { id: inv.id })}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge color={INVOICE_STATUS_COLORS[inv.status] || 'gray'}>{INVOICE_STATUS_LABELS[inv.status] || inv.status}</Badge>
                  <span className="text-xs font-medium text-slate-700">{formatCurrency(inv.amount || 0)}</span>
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:deals.quotations')} count={quotesCount} icon={ICONS.quotes}
            items={quotes}
            onViewAll={() => switchTab('quotes')}
            onItemClick={(q) => navigate(`/products/quotations/${q.id}`)}
            onAdd={canEdit ? () => switchTab('quotes') : undefined}
            emptyText={t('crm:deals.noQuotations')}
            renderItem={(q) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{q.title || q.quote_number}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge color={QUOTE_STATUS_BADGE_COLOR[q.status] || 'gray'}>{QUOTE_STATUS_LABELS[q.status] || q.status}</Badge>
                  <span className="text-xs font-medium text-slate-700">{formatCurrency(q.total || 0, q.currency)}</span>
                </div>
              </div>
            )}
          />
          <EnrolledWorkflows entityType="deal" entityId={id} />
          <RecordMetaCard
            owner={deal.creator?.name}
            createdAt={deal.created_at}
            updatedAt={deal.updated_at}
            extraRows={[
              { label: t('crm:deals.dealIdRow'), value: <span className="inline-flex items-center font-mono text-[11px]">{deal.id}<CopyButton value={String(deal.id)} label={t('crm:shared.copyId')} /></span> },
            ]}
          />
        </div>
      </div>
    </div>
  );

  /* ── Tab router ────────────────────────────────────────────────────────── */
  const renderTab = () => {
    switch (activeTab) {
      case 'overview':
        return renderOverview();
      case 'sub_deals':
        return <SubDealsSection dealId={id} subDeals={deal.sub_deals || []} companies={companies} contacts={contacts} onRefresh={fetchDeal} />;
      case 'projects':
        return <LinkedProjectsSection projects={deal.projects || []} dealId={id} onChanged={fetchDeal} />;
      case 'vendor_costs':
        return <VendorCostsSection dealId={id} vendorCosts={deal.vendor_cost_records || []} subDeals={deal.sub_deals || []} projects={deal.projects || []} onRefresh={fetchDeal} />;
      case 'invoices':
        return <InvoicesSection dealId={id} invoices={deal.invoices || []} subDeals={deal.sub_deals || []} projects={deal.projects || []} onRefresh={fetchDeal} />;
      case 'quotes':
        return <QuotesSection dealId={id} dealTitle={deal.title} quotes={quotes} onRefresh={fetchQuotes} />;
      case 'followups':
        return <RecordFollowUps recordType="deal" recordId={id} recordLabel={deal.title} />;
      case 'documents':
        return <RecordDocuments documentableType="deal" documentableId={deal.id} canEdit={canEdit} canDelete={canDelete} onFlash={(m) => toast.success(m)} />;
      default:
        return null;
    }
  };

  return (
    <>
      <RecordDetailShell
        pageTitle={deal.title}
        avatar={dealAvatar}
        title={deal.title}
        badges={headerBadges}
        subtitle={headerSubtitle}
        onBack={() => navigate('/deals')}
        backLabel={t('crm:fields.deals')}
        actions={headerActions}
        menuItems={menuItems}
        headerExtra={headerExtra}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={switchTab}
      >
        {renderTab()}
      </RecordDetailShell>

      <GmailComposeModal
        open={gmailOpen}
        onClose={() => setGmailOpen(false)}
        to={deal.contact?.email ?? deal.company?.email ?? ''}
        entityType="deal"
        entityId={deal.id}
      />
      <FollowUpFormModal
        open={showFollowUpModal}
        onClose={() => setShowFollowUpModal(false)}
        entityType="deal"
        entityId={deal.id}
        entityLabel={deal.title}
        onCreated={() => fetchDeal({ silent: true })}
      />
      <MeetingFormModal
        open={showMeetModal}
        onClose={() => setShowMeetModal(false)}
        defaultConferencing="google"
        defaultTitle={deal.title ? t('crm:deals.meetingTitle', { title: deal.title }) : ''}
        guestEmail={deal.contact?.email ?? deal.company?.email ?? ''}
        entityType="deal"
        entityId={deal.id}
      />
      <LogCallModal
        isOpen={showCallModal}
        onClose={() => setShowCallModal(false)}
        dealId={deal.id}
        onLogged={() => fetchDeal({ silent: true })}
      />

      {/* Edit Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={t('crm:deals.edit')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleUpdate} disabled={saving}>{saving ? t('common:actions.loading') : t('crm:shared.saveChanges')}</Button>
          </div>
        }
      >
        <form onSubmit={handleUpdate}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('crm:fields.title')} id="title" name="title" value={form.title} onChange={handleChange} error={formErrors.title} required />
            <Input label={t('crm:fields.value')} id="value" name="value" type="number" value={form.value} onChange={handleChange} />
            <Select label={t('crm:fields.stage')} id="stage" name="stage" options={stageFormOptions} value={form.stage} onChange={handleChange} />
            <Select label={t('crm:fields.pipeline')} id="pipeline" name="pipeline" options={pipelineFormOptions} value={form.pipeline} onChange={handleChange} />
            <Select label={t('crm:fields.priority')} id="priority" name="priority" options={priorityFormOptions} value={form.priority} onChange={handleChange} />
            <Input label={t('crm:fields.expectedCloseDate')} id="expected_close_date" name="expected_close_date" type="date" value={form.expected_close_date} onChange={handleChange} />
            <Input label={t('crm:fields.description')} id="description" name="description" value={form.description} onChange={handleChange} />
            <Select label={t('crm:fields.company')} id="company_id" name="company_id" options={companyFormOptions} value={form.company_id} onChange={handleChange} />
            <Select label={t('crm:fields.contact')} id="contact_id" name="contact_id" options={contactFormOptions} value={form.contact_id} onChange={handleChange} />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </>
  );
};

export default DealDetails;
