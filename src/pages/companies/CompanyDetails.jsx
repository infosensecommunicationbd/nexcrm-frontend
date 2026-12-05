import { useMemo, useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button, Input, Select, Textarea, DatePicker, Checkbox, Table, Card, Badge, Modal, KebabMenu,
  LoadingState, EmptyState, ErrorState,
  RecordDetailShell, RelatedRecordsCard, RecordMetaCard, StatRow, InlineField, FieldRow, CopyButton, ExternalLinkIcon,
  AssociationPanel, RecordActionBar,
} from '../../components';
import SummarizeButton from '../../components/ai/SummarizeButton';
import GmailComposeModal from '../../components/gmail/GmailComposeModal';
import MeetingFormModal from '../../components/calendar/MeetingFormModal';
import FollowUpFormModal from '../../components/follow-ups/FollowUpFormModal';
import RecordFollowUps from '../../components/follow-ups/RecordFollowUps';
import RevenueTab, { REVENUE_ICON } from '../../components/crm/RevenueTab';
import EngagementScoreCard from '../../components/crm/EngagementScoreCard';
import { engagementBreakdownRows, normalizeEngagementScore } from '../../components/crm/engagement';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { formatDate, formatCurrency } from '../../utils/formatters';
import { fetchAllPages } from '../../utils/exportCsv';
import { downloadFileWithAuth } from '../../utils/downloadFile';
import companyService from '../../services/companyService';
import contactService from '../../services/contactService';
import employeeService from '../../services/employeeService';
import projectService from '../../services/projectService';
import taskService from '../../services/taskService';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import useFieldDefinitions from '../../components/custom-fields/useFieldDefinitions';
import usePagePermissions from '../../hooks/usePagePermissions';
import useTabParam from '../../hooks/useTabParam';
import useRecordShortcuts from '../../hooks/useRecordShortcuts';
import RecordDocuments from '../../components/documents/RecordDocuments';
import ConfirmDialog, { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { updated } from '../../constants/messages';
import UserAvatar from '../../components/ui/UserAvatar';
import { CompanyAvatar, formatPhoneNumber, getDomain, lastActivityTone, normalizeWebsiteUrl, relativeTime } from '../../components/company';
import { COUNTRY_OPTIONS } from '../../constants/countries';
import { TIMEZONE_OPTIONS } from '../../constants/timezones';
import { US_STATE_OPTIONS } from '../../constants/usStates';
import CompanyLogoUploader from '../../components/company/CompanyLogoUploader';
import {
  LEAD_STAGE_LABELS,
  LEAD_STAGE_BADGE_COLOR,
  DEAL_STAGE_LABELS,
  DEAL_STAGE_BADGE_COLOR,
  COMPANY_INDUSTRY_OPTIONS,
  COMPANY_TYPE_OPTIONS,
  COMPANY_EMPLOYEE_COUNT_OPTIONS,
  LEAD_STATUS_OPTIONS,
  LIFECYCLE_STAGE_OPTIONS,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_BADGE_COLOR,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_BADGE_COLOR,
  TASK_STATUS_LABELS,
  TASK_STATUS_BADGE_COLOR,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_BADGE_COLOR,
  withBlankOption,
} from '../../constants/crmOptions';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { isValidPhone, PHONE_ERROR, phoneValidator } from '../../utils/phone';

const leadStageLabels = LEAD_STAGE_LABELS;
const dealStageLabels = DEAL_STAGE_LABELS;
const ticketStatusLabels = TICKET_STATUS_LABELS;
const ticketPriorityLabels = TICKET_PRIORITY_LABELS;
const ticketStatusColors = TICKET_STATUS_BADGE_COLOR;
const ticketPriorityColors = TICKET_PRIORITY_BADGE_COLOR;

const industryLabelMap = Object.fromEntries(COMPANY_INDUSTRY_OPTIONS.map((o) => [o.value, o.label]));
const leadStatusLabelMap = Object.fromEntries(LEAD_STATUS_OPTIONS.map((o) => [o.value, o.label]));
const lifecycleLabelMap = Object.fromEntries(LIFECYCLE_STAGE_OPTIONS.map((o) => [o.value, o.label]));

// SVG path strings for the top tab bar + section icons.
const ICONS = {
  overview: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  followups: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  activities: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  contacts: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  leads: 'M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z',
  deals: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  tickets: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z',
  projects: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z',
  emails: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  meetings: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  tasks: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  documents: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  attachments: 'M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13',
};

const industryFormOptions = withBlankOption(COMPANY_INDUSTRY_OPTIONS, i18n.t('crm:fields.selectIndustry'));
const companyTypeOptions = withBlankOption(COMPANY_TYPE_OPTIONS, '--');
const employeeCountOptions = withBlankOption(COMPANY_EMPLOYEE_COUNT_OPTIONS, '--');
const leadStatusOptions = withBlankOption(LEAD_STATUS_OPTIONS, '--');
const lifecycleStageOptions = withBlankOption(LIFECYCLE_STAGE_OPTIONS, '--');

const countryOptions = [{ value: '', label: '--' }, ...COUNTRY_OPTIONS];
const timezoneOptions = [{ value: '', label: '--' }, ...TIMEZONE_OPTIONS];

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
}

function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return '--';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Normalize the company file-attachment payload for the Attachments sidebar + tab badge.
function mapCompanyFiles(items) {
  return (items || []).map((f) => ({
    id: f.id,
    name: f.original_name || f.name,
    size: f.size,
    mime: f.mime_type,
    uploader: f.uploader ? { id: f.uploader.id, name: f.uploader.name } : null,
    created_at: f.created_at,
  }));
}

// HubSpot-style circular icon action button with a label below it (mirrors the
// Contact detail header so the two record types feel like one product).
// Per-type styling for the Activities timeline (icon + colour), so a lead row
// reads differently from a deal/ticket/contact row at a glance.
const ACTIVITY_META = {
  company: { label: i18n.t('crm:companies.updatesLabel'), d: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4', bg: 'bg-slate-100', fg: 'text-slate-600' },
  contact: { label: i18n.t('crm:fields.contacts'), d: ICONS.contacts, bg: 'bg-primary-100', fg: 'text-primary-700' },
  lead: { label: i18n.t('crm:fields.leads'), d: ICONS.leads, bg: 'bg-amber-100', fg: 'text-amber-700' },
  deal: { label: i18n.t('crm:fields.deals'), d: ICONS.deals, bg: 'bg-emerald-100', fg: 'text-emerald-700' },
  ticket: { label: i18n.t('crm:contacts.ticketsTitle'), d: ICONS.tickets, bg: 'bg-rose-100', fg: 'text-rose-700' },
};

const ACTIVITY_FILTERS = [
  { key: '', label: i18n.t('crm:fields.all') },
  { key: 'contact', label: i18n.t('crm:fields.contacts') },
  { key: 'lead', label: i18n.t('crm:fields.leads') },
  { key: 'deal', label: i18n.t('crm:fields.deals') },
  { key: 'ticket', label: i18n.t('crm:contacts.ticketsTitle') },
];

// "+ Log Activity" split button — pick the kind of activity (Email/Meeting/Task/
// Follow-up). Mirrors the Contact detail so both pages behave the same.
const LOG_ACTIVITY_OPTIONS = [
  { key: 'email', label: i18n.t('crm:contacts.logEmail'), d: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
  { key: 'meeting', label: i18n.t('crm:contacts.logMeeting'), d: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
  { key: 'task', label: i18n.t('crm:contacts.logTask'), d: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  { key: 'followup', label: i18n.t('crm:companies.followUpLabel'), d: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
];

function LogActivityButton({ onPick }) {
  const { t } = useTranslation('crm');
  return (
    <KebabMenu
      label={t('crm:companies.logActivityBtn')}
      items={LOG_ACTIVITY_OPTIONS.map((o) => ({
        label: o.label,
        icon: (
          <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d={o.d} />
          </svg>
        ),
        onClick: () => onPick(o.key),
      }))}
    />
  );
}

function buildCompanyActivities(company) {
  if (!company) return [];
  const activity = [
    { id: `company-${company.id}`, type: 'company', description: i18n.t('crm:companies.activityCompanyUpdated'), at: company.updated_at },
  ];

  (company.contacts || []).forEach((contact) => {
    activity.push({ id: `contact-${contact.id}`, type: 'contact', description: i18n.t('crm:companies.activityContactUpdated', { name: contact.full_name }), at: contact.updated_at || contact.created_at });
  });
  (company.leads || []).forEach((lead) => {
    activity.push({ id: `lead-${lead.id}`, type: 'lead', description: i18n.t('crm:companies.activityLeadIs', { title: lead.title, stage: leadStageLabels[lead.stage] || lead.stage || i18n.t('crm:contacts.actActive') }), at: lead.updated_at || lead.created_at });
  });
  (company.deals || []).forEach((deal) => {
    activity.push({ id: `deal-${deal.id}`, type: 'deal', description: i18n.t('crm:companies.activityDealIs', { title: deal.title, stage: dealStageLabels[deal.stage] || deal.stage || i18n.t('crm:contacts.actActive') }), at: deal.updated_at || deal.created_at });
  });
  (company.tickets || []).forEach((ticket) => {
    activity.push({ id: `ticket-${ticket.id}`, type: 'ticket', description: i18n.t('crm:companies.activityTicketIs', { id: ticket.id, title: ticket.title, status: ticketStatusLabels[ticket.status] || ticket.status || i18n.t('crm:contacts.actOpen') }), at: ticket.updated_at || ticket.created_at });
  });

  return activity
    .filter((entry) => entry.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at));
}

const CompanyDetails = () => {
  const { t } = useTranslation('crm');
  const { id } = useParams();
  const navigate = useNavigate();
  const { canEdit, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const { definitions: fieldDefs } = useFieldDefinitions('company');
  const isFieldRequired = useCallback(
    (key) => {
      const def = fieldDefs.find((d) => d.field_key === key);
      return def?.is_required || false;
    },
    [fieldDefs]
  );
  const [company, setCompany] = useState(null);
  const [gmailOpen, setGmailOpen] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [showMeetModal, setShowMeetModal] = useState(false);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeOptions, setMergeOptions] = useState([]);
  const [mergePick, setMergePick] = useState('');
  const [merging, setMerging] = useState(false);
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [activeTab, switchTab] = useTabParam('overview');
  const [fileList, setFileList] = useState([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);
  const [form, setForm] = useState({
    name: '', industry: '', website: '', phone: '', email: '',
    address: '', city: '', state: '', country: '', zip_code: '', notes: '',
    logo_url: '', logo_hidden: false, company_type: '', annual_revenue: '', number_of_employees: '',
    founded_year: '', description: '', linkedin_url: '', twitter_handle: '',
    facebook_url: '', timezone: '', lead_status: '', lifecycle_stage: '',
    next_follow_up_at: '', owner_id: '', custom_fields: {},
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [contactSearch, setContactSearch] = useState('');
  const [activityTypeFilter, setActivityTypeFilter] = useState('');
  // "Add Contact" association panel (link existing OR create new contact).
  const [showAddContact, setShowAddContact] = useState(false);
  const [allContacts, setAllContacts] = useState([]);
  const [contactPanelSaving, setContactPanelSaving] = useState(false);
  const [contactPanelError, setContactPanelError] = useState('');
  const [projectList, setProjectList] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(false);

  const fetchCompany = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const response = await companyService.getById(id);
      setCompany(response.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the company' }));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Guard against out-of-order responses: if the user navigates company A → B
  // while A is still loading and A resolves last, don't let A overwrite B.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await companyService.getById(id);
        if (active) setCompany(response.data);
      } catch (err) {
        if (active) setError(getErrorMessage(err, { action: 'load', entity: 'the company' }));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    employeeService.getCrmAssignable({ per_page: 100, sort_by: 'name', sort_order: 'asc' })
      .then((response) => {
        if (!cancelled) setEmployees(response.data?.items || []);
      })
      .catch((e) => { console.error('Failed to load employees', e); });
    return () => { cancelled = true; };
  }, []);

  // Projects for this company (not embedded on company show — list via filter).
  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    setProjectsLoading(true);
    projectService.getAll({ company_id: id, per_page: 20, sort_by: 'updated_at', sort_order: 'desc' })
      .then((response) => {
        if (!cancelled) setProjectList(response.data?.items || response.data || []);
      })
      .catch((e) => { console.error('Failed to load company projects', e); if (!cancelled) setProjectList([]); })
      .finally(() => { if (!cancelled) setProjectsLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };

  const openEditModal = () => {
    setForm({
      name: company.name || '',
      industry: company.industry || '',
      website: company.website || '',
      phone: company.phone || '',
      email: company.email || '',
      address: company.address || '',
      city: company.city || '',
      state: company.state || '',
      country: company.country || '',
      zip_code: company.zip_code || '',
      notes: company.notes || '',
      logo_url: company.logo_url || '',
      logo_hidden: !!company.logo_hidden,
      company_type: company.company_type || '',
      annual_revenue: company.annual_revenue || '',
      number_of_employees: company.number_of_employees || '',
      founded_year: company.founded_year || '',
      description: company.description || '',
      linkedin_url: company.linkedin_url || '',
      twitter_handle: company.twitter_handle || '',
      facebook_url: company.facebook_url || '',
      timezone: company.timezone || '',
      lead_status: company.lead_status || '',
      lifecycle_stage: company.lifecycle_stage || '',
      next_follow_up_at: company.next_follow_up_at ? company.next_follow_up_at.slice(0, 16) : '',
      owner_id: company.owner_id || '',
      custom_fields: company.custom_fields || {},
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.name.trim()) errors.name = t('crm:shared.companyNameRequired');
    if (!isValidPhone(form.phone)) errors.phone = PHONE_ERROR;
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }

    try {
      setSaving(true);
      const payload = {
        ...form,
        owner_id: form.owner_id || null,
        annual_revenue: form.annual_revenue || null,
        founded_year: form.founded_year || null,
        next_follow_up_at: form.next_follow_up_at || null,
      };
      await companyService.update(id, payload);
      setShowEditModal(false);
      toast.success(updated('Company'));
      fetchCompany({ silent: true });
    } catch (err) {
      const msg = getErrorMessage(err, { action: 'update', entity: 'company' });
      setFormErrors({ general: msg, ...getFieldErrors(err) });
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: t('crm:companies.delete'),
      message: `${t('crm:shared.confirmDeleteItem')}\n\n${company?.name || ''}`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await companyService.delete(id);
      navigate('/companies');
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'company' }));
    } finally {
      setSaving(false);
    }
  };

  const openMergeModal = async () => {
    setMergePick('');
    setShowMergeModal(true);
    if (mergeOptions.length === 0) {
      try {
        // Page through every company (the API caps per_page at 100).
        const items = await fetchAllPages(companyService.getAll);
        setMergeOptions(items.filter((c) => String(c.id) !== String(id)));
      } catch (e) { console.error('Failed to load companies for merge picker', e); }
    }
  };
  const submitMerge = async () => {
    if (!mergePick) { toast.error(t('crm:contacts.pickDuplicate')); return; }
    const duplicate = mergeOptions.find((c) => String(c.id) === String(mergePick));
    const ok = await confirm({
      title: t('crm:companies.mergeTitle'),
      message: t('crm:companies.mergeMessage', { duplicate: duplicate?.name || t('crm:companies.mergeFallbackDuplicate'), company: company?.name || t('crm:companies.mergeFallbackCompany') }),
      confirmLabel: t('crm:contacts.mergeBtn'),
      variant: 'danger',
    });
    if (!ok) return;
    setMerging(true);
    try {
      await companyService.merge(id, mergePick);
      setShowMergeModal(false);
      toast.success(t('crm:companies.merged'));
      fetchCompany();
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:companies.couldNotMerge') }));
    } finally {
      setMerging(false);
    }
  };
  const archiveCompany = async () => {
    setArchiving(true);
    try {
      await companyService.archive(id);
      toast.success(t('crm:companies.archived'));
      navigate('/companies');
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:companies.couldNotArchive') }));
      setArchiving(false);
    }
  };

  const saveCompanyField = async (field, value) => {
    try {
      await companyService.update(id, { [field]: value || null });
      await fetchCompany({ silent: true });
      toast.success(t('crm:shared.saved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:companies.couldNotSaveDot') }));
      throw err; // bubble error up to InlineField
    }
  };

  // ── Add Contact (link existing OR create new) ───────────────────────────────
  const openAddContact = async () => {
    setContactPanelError('');
    setShowAddContact(true);
    try {
      // Page through every contact (the API caps per_page at 100).
      setAllContacts(await fetchAllPages(contactService.getAll));
    } catch (e) { console.error('Failed to load contacts', e); }
  };

  const linkExistingContact = async (contactId) => {
    if (!contactId) { setContactPanelError(t('crm:companies.selectContactToLink')); return; }
    setContactPanelSaving(true); setContactPanelError('');
    try {
      await contactService.update(contactId, { company_id: id });
      setShowAddContact(false);
      await fetchCompany({ silent: true });
    } catch (e) {
      setContactPanelError(getErrorMessage(e, { fallback: t('crm:companies.couldNotLinkContact') }));
    } finally {
      setContactPanelSaving(false);
    }
  };

  const createAndLinkContact = async (values) => {
    if (!values.first_name?.trim()) { setContactPanelError(t('crm:companies.firstNameRequiredDot')); return; }
    setContactPanelSaving(true); setContactPanelError('');
    try {
      await contactService.create({
        first_name: values.first_name.trim(),
        last_name: (values.last_name || '').trim(),
        email: values.email || null,
        company_id: id,
      });
      setShowAddContact(false);
      await fetchCompany({ silent: true });
    } catch (e) {
      setContactPanelError(getErrorMessage(e, { fallback: t('crm:companies.couldNotCreateContact') }));
    } finally {
      setContactPanelSaving(false);
    }
  };

  const createCompanyTask = async () => {
    const title = newTaskTitle.trim();
    if (!title || !company) return;
    setCreatingTask(true);
    try {
      await taskService.create({ title, company_id: company.id });
      setNewTaskTitle('');
      toast.success(t('crm:companies.taskAdded'));
      fetchCompany({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:companies.couldNotAddTask') }));
    } finally {
      setCreatingTask(false);
    }
  };

  const toggleTaskComplete = async (task) => {
    try {
      await taskService.update(task.id, { status: task.status === 'completed' ? 'todo' : 'completed' });
      fetchCompany({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:companies.couldNotUpdateTask') }));
    }
  };

  // Unlink a contact from this company (clears the contact's company_id).
  const unlinkContact = async (contactId) => {
    const linked = (company?.contacts || []).find((c) => String(c.id) === String(contactId));
    const ok = await confirm({
      title: t('crm:companies.unlinkContactTitle'),
      message: t('crm:companies.unlinkContactMessage', { contact: linked?.full_name || t('crm:companies.unlinkContactFallback'), company: company?.name || t('crm:companies.unlinkCompanyFallback') }),
      confirmLabel: t('crm:shared.unlink'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await contactService.update(contactId, { company_id: null });
      toast.success(t('crm:companies.contactUnlinked'));
      fetchCompany({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:companies.couldNotUnlinkContact') }));
    }
  };

  // A meeting is with people, not a company — require at least one contact first.
  const openScheduleMeeting = () => {
    if (!company) return;
    if ((company.contacts?.length || 0) === 0) {
      toast.error(t('crm:companies.addContactBeforeMeeting'));
      switchTab('contacts');
      return;
    }
    setShowMeetModal(true);
  };

  // Route a "Log Activity" pick to the matching action.
  const dispatchLogActivity = (type) => {
    if (type === 'email') { setComposeTo(''); setGmailOpen(true); }
    else if (type === 'meeting') openScheduleMeeting();
    else if (type === 'task') switchTab('tasks');
    else if (type === 'followup') setShowFollowUpModal(true);
  };

  // Export the company as a vCard (ORG/URL/TEL/EMAIL/ADR) — the company-level
  // equivalent of the Contact's "Export as vCard".
  const exportCompanyVCard = () => {
    if (!company) return;
    const addr = [company.address, company.city, company.state, company.zip_code, company.country].map((p) => p || '').join(';');
    const vcf = [
      'BEGIN:VCARD', 'VERSION:3.0',
      `FN:${company.name || ''}`,
      `ORG:${company.name || ''}`,
      company.website ? `URL:${company.website}` : '',
      company.phone ? `TEL:${company.phone}` : '',
      company.email ? `EMAIL:${company.email}` : '',
      `ADR:;;${addr}`,
      'END:VCARD',
    ].filter(Boolean).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([vcf], { type: 'text/vcard' }));
    a.download = `${(company.name || 'company').replace(/\s+/g, '_')}.vcf`;
    // A detached anchor's click() does not trigger a download in Firefox.
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  };

  /* ── Company file attachments (backend) ────────────────────────────────── */
  // Reusable so the Documents tab (RecordDocuments) can refresh the Attachments
  // sidebar + tab badge after an upload/delete via its onChange callback.
  const reloadFiles = useCallback(() => {
    if (!company) return;
    companyService.listFiles(company.id)
      .then((res) => setFileList(mapCompanyFiles(res?.data)))
      .catch((e) => { console.error('Failed to load company files', e); });
  }, [company]);

  useEffect(() => { reloadFiles(); }, [reloadFiles]);

  // The download route is behind auth:sanctum, so a plain window.open (no Bearer
  // header) 401s — fetch through the authed axios client instead.
  const handleFileDownload = async (f) => {
    try {
      await downloadFileWithAuth(`/companies/${company.id}/files/${f.id}/download`, f.name);
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:companies.couldNotDownloadFile') }));
    }
  };

  // Keyboard shortcuts (E edit · N note → activities · T task · Esc close edit)
  useRecordShortcuts({
    enabled: !!company,
    onEdit: () => company && openEditModal(),
    onNote: () => switchTab('activities'),
    onTask: () => switchTab('tasks'),
    onEscape: () => setShowEditModal(false),
  });

  const counts = useMemo(() => {
    if (!company) return { contacts: 0, leads: 0, deals: 0, tickets: 0, openDeals: 0, openTickets: 0, pipelineValue: 0, wonDeals: 0, totalRevenue: 0 };
    const wonDeals = (company.deals || []).filter((d) => d.stage === 'won');
    const openDeals = (company.deals || []).filter((d) => !['lost', 'won'].includes(d.stage));
    return {
      contacts: company.contacts_count ?? company.contacts?.length ?? 0,
      leads: company.leads_count ?? company.leads?.length ?? 0,
      deals: company.deals_count ?? company.deals?.length ?? 0,
      tickets: company.tickets_count ?? company.tickets?.length ?? 0,
      openDeals: openDeals.length,
      openTickets: (company.tickets || []).filter((t) => !['resolved', 'closed'].includes(t.status)).length,
      pipelineValue: openDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0),
      wonDeals: wonDeals.length,
      totalRevenue: wonDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0),
    };
  }, [company]);

  const activities = useMemo(() => buildCompanyActivities(company), [company]);

  // Real intelligence metrics computed from the company's actual deals + engagement.
  const intelligence = useMemo(() => {
    const deals = company?.deals || [];
    const won = deals.filter((d) => d.stage === 'won');
    const lost = deals.filter((d) => d.stage === 'lost');
    const closed = won.length + lost.length;
    const winRate = closed > 0 ? Math.round((won.length / closed) * 100) : null;

    const cycles = won
      .map((d) => {
        const start = d.created_at ? new Date(d.created_at) : null;
        const end = d.won_date ? new Date(d.won_date) : null;
        return start && end && end >= start ? (end - start) / 86400000 : null;
      })
      .filter((n) => n != null);
    const avgCycleDays = cycles.length ? Math.round(cycles.reduce((a, b) => a + b, 0) / cycles.length) : null;

    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleString('en-US', { month: 'short' }), total: 0 });
    }
    const idx = new Map(months.map((m, i) => [m.key, i]));
    won.forEach((d) => {
      const ds = d.won_date || d.completed_date || d.created_at;
      if (!ds) return;
      const dt = new Date(ds);
      const key = `${dt.getFullYear()}-${dt.getMonth()}`;
      if (idx.has(key)) months[idx.get(key)].total += Number(d.value) || 0;
    });
    const maxMonth = Math.max(0, ...months.map((m) => m.total));

    const cutoff = Date.now() - 90 * 86400000;
    const within = (s) => s && new Date(s).getTime() >= cutoff;
    const emails90 = (company?.emails || []).filter((e) => within(e.created_at)).length;
    const meetings90 = (company?.meetings || []).filter((m) => within(m.meeting_date)).length;
    const tasks90 = (company?.tasks || []).filter((t) => within(t.created_at)).length;

    return {
      winRate, won: won.length, lost: lost.length, closed,
      avgCycleDays, months, maxMonth,
      emails90, meetings90, tasks90, engagementTotal: emails90 + meetings90 + tasks90,
    };
  }, [company]);

  const employeeOptions = useMemo(() => [
    { value: '', label: '--' },
    ...employees.map((employee) => ({ value: String(employee.id), label: employee.name })),
  ], [employees]);

  const filteredContacts = useMemo(() => {
    const term = contactSearch.trim().toLowerCase();
    if (!term) return company?.contacts || [];
    return (company?.contacts || []).filter((contact) =>
      [contact.full_name, contact.position, contact.email, contact.phone]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    );
  }, [company, contactSearch]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchCompany} />;
  if (!company) return <EmptyState title={t('crm:companies.notFound')} />;

  const websiteHref = company.website ? normalizeWebsiteUrl(company.website) : null;
  const fullAddress = [company.address, company.city, company.state, company.country, company.zip_code].filter(Boolean).join(', ');
  const companyDomain = getDomain(company.website);
  const lastActivityAt = company.last_activity_at || activities[0]?.at || company.updated_at;
  const openDealsValue = (company.deals || [])
    .filter((deal) => !['won', 'lost'].includes(deal.stage))
    .reduce((sum, deal) => sum + (Number(deal.value) || 0), 0);
  const ownerName = company.owner?.name || company.creator?.name || '';

  // Real engagement records served by CompanyController::show.
  const emailList = company.emails || [];
  const meetingList = company.meetings || [];
  const taskList = company.tasks || [];
  const meetingGuestEmails = (company.contacts || []).map((c) => c.email).filter(Boolean);

  const taskColumns = [
    {
      key: 'done',
      label: '',
      render: (_, row) => (
        <Checkbox
          checked={row.status === 'completed'}
          onChange={() => toggleTaskComplete(row)}
          aria-label={row.status === 'completed' ? t('crm:companies.markTaskIncomplete') : t('crm:companies.markTaskComplete')}
        />
      ),
    },
    { key: 'title', label: t('crm:fields.title'), render: (v, row) => <span className={row.status === 'completed' ? 'text-slate-400 line-through' : 'font-medium text-slate-800'}>{v}</span> },
    { key: 'status', label: t('crm:fields.status'), render: (v) => <Badge color={TASK_STATUS_BADGE_COLOR[v] || 'gray'}>{TASK_STATUS_LABELS[v] || t('crm:companies.taskTodo')}</Badge> },
    { key: 'priority', label: t('crm:fields.priority'), render: (v) => <Badge color={TASK_PRIORITY_BADGE_COLOR[v] || 'gray'}>{TASK_PRIORITY_LABELS[v] || t('crm:fields.none')}</Badge> },
    { key: 'due_date', label: t('crm:fields.due'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'assignee_name', label: t('crm:fields.assignedTo'), render: (v) => v || '—' },
  ];

  const enhancedContactColumns = [
    {
      key: 'full_name',
      label: t('crm:fields.name'),
      render: (_, row) => (
        <button type="button" onClick={(event) => { event.stopPropagation(); navigate(`/contacts/${row.id}`); }} className="inline-flex items-center gap-2 text-start hover:text-primary-700">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700 text-[10px] font-bold">{getInitials(row.full_name)}</span>
          <span className="font-semibold">{row.full_name}</span>
        </button>
      ),
    },
    { key: 'position', label: t('crm:fields.jobTitle'), render: (v) => v || '--' },
    { key: 'email', label: t('crm:fields.email'), render: (v) => v ? <span className="inline-flex items-center">{v}<CopyButton value={v} label={t('crm:shared.copyEmail')} /></span> : '--' },
    { key: 'phone', label: t('crm:fields.phone'), render: (v, row) => v ? <span className="inline-flex items-center">{formatPhoneNumber(v, row.country)}<CopyButton value={v} label={t('crm:companies.copyPhone')} /></span> : '--' },
    { key: 'updated_at', label: t('crm:fields.lastActivity'), render: (v, row) => relativeTime(v || row.created_at) },
    { key: 'actions', label: t('crm:fields.actions'), render: (_, row) => (
      // Stop the click bubbling to the row's onRowClick (which would navigate away)
      // so the kebab opens its menu instead of jumping to the contact.
      <div onClick={(e) => e.stopPropagation()}>
        <KebabMenu items={[
          { label: t('common:actions.view'), onClick: () => navigate(`/contacts/${row.id}`) },
          ...(row.email ? [{ label: t('crm:companies.sendEmailAction'), onClick: () => { setComposeTo(row.email); setGmailOpen(true); } }] : []),
          { label: t('crm:shared.unlink'), danger: true, onClick: () => unlinkContact(row.id) },
        ]} />
      </div>
    ) },
  ];

  const leadColumns = [
    { key: 'title', label: t('crm:fields.title') },
    { key: 'stage', label: t('crm:fields.stage'), render: (value) => <Badge color={LEAD_STAGE_BADGE_COLOR[value] || 'gray'}>{leadStageLabels[value] || value}</Badge> },
    { key: 'source', label: t('crm:fields.source'), render: (v) => v || '—' },
    { key: 'assignee', label: t('crm:fields.assignedTo'), render: (value) => value?.name || '—' },
  ];
  const dealColumns = [
    { key: 'title', label: t('crm:fields.title') },
    { key: 'value', label: t('crm:fields.value'), render: (value) => formatCurrency(value) },
    { key: 'stage', label: t('crm:fields.stage'), render: (value) => <Badge color={DEAL_STAGE_BADGE_COLOR[value] || 'gray'}>{dealStageLabels[value] || value}</Badge> },
    { key: 'pipeline', label: t('crm:fields.pipeline') },
  ];
  const ticketColumns = [
    { key: 'title', label: t('crm:fields.title') },
    { key: 'status', label: t('crm:fields.status'), render: (value) => <Badge color={ticketStatusColors[value] || 'gray'}>{ticketStatusLabels[value] || value}</Badge> },
    { key: 'priority', label: t('crm:fields.priority'), render: (value) => <Badge color={ticketPriorityColors[value] || 'gray'}>{ticketPriorityLabels[value] || value}</Badge> },
    { key: 'assignee', label: t('crm:fields.assignedAgent'), render: (value) => value?.name || '—' },
  ];

  const TABS = [
    { key: 'overview', label: t('crm:fields.overview'), icon: ICONS.overview },
    { key: 'activities', label: t('crm:shared.activities'), icon: ICONS.activities, count: activities.length },
    { key: 'contacts', label: t('crm:fields.contacts'), icon: ICONS.contacts, count: counts.contacts },
    { key: 'leads', label: t('crm:fields.leads'), icon: ICONS.leads, count: counts.leads },
    { key: 'deals', label: t('crm:fields.deals'), icon: ICONS.deals, count: counts.deals },
    { key: 'revenue', label: t('crm:shared.revenue'), icon: REVENUE_ICON },
    { key: 'tickets', label: t('crm:contacts.supportTickets'), icon: ICONS.tickets, count: counts.tickets },
    { key: 'emails', label: t('crm:companies.emailsLabel'), icon: ICONS.emails, count: emailList.length },
    { key: 'meetings', label: t('crm:companies.meetingsLabel'), icon: ICONS.meetings, count: meetingList.length },
    { key: 'tasks', label: t('crm:companies.tasksLabel'), icon: ICONS.tasks, count: taskList.length },
    { key: 'followups', label: t('crm:shared.followUps'), icon: ICONS.followups },
    { key: 'documents', label: t('crm:shared.documents'), icon: ICONS.documents, count: fileList.length },
  ];

  const statTiles = [
    { key: 'contacts', label: t('crm:fields.contacts'), value: counts.contacts, icon: ICONS.contacts, onClick: () => switchTab('contacts') },
    { key: 'open_deals', label: t('crm:fields.openDeals'), value: counts.openDeals, subtitle: formatCurrency(openDealsValue), icon: ICONS.deals, bg: 'bg-emerald-50', iconColor: 'text-emerald-600', onClick: () => switchTab('deals') },
    { key: 'won_deals', label: t('crm:contacts.wonDealsRow'), value: counts.wonDeals, subtitle: formatCurrency(counts.totalRevenue), icon: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z', bg: 'bg-amber-50', iconColor: 'text-amber-600', onClick: () => switchTab('deals') },
    { key: 'open_tickets', label: t('crm:fields.openTickets'), value: counts.openTickets, icon: ICONS.tickets, bg: 'bg-rose-50', iconColor: 'text-rose-600', onClick: () => switchTab('tickets') },
  ];

  const headerBadges = (
    <>
      {company.industry && <Badge color="blue">{industryLabelMap[company.industry] || company.industry}</Badge>}
      {company.lifecycle_stage && <Badge color="green">{lifecycleLabelMap[company.lifecycle_stage] || company.lifecycle_stage}</Badge>}
      {company.lead_status && <Badge color="gray">{leadStatusLabelMap[company.lead_status] || company.lead_status}</Badge>}
    </>
  );

  const metaParts = [
    websiteHref ? (
      <a href={websiteHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary-600 hover:underline">
        {companyDomain || company.website}<ExternalLinkIcon />
      </a>
    ) : null,
    ownerName ? <span>{t('crm:shared.ownerLabel')} <span className="font-medium text-slate-700">{ownerName}</span></span> : null,
    <span>{t('crm:companies.contactCount', { count: counts.contacts })}</span>,
    counts.openDeals > 0 ? <span>{t('crm:companies.openPipelineMeta', { count: counts.openDeals, amount: formatCurrency(counts.pipelineValue) })}</span> : null,
    <span className={lastActivityTone(lastActivityAt)}>{t('crm:shared.lastActivityLabel', { time: relativeTime(lastActivityAt) })}</span>,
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

  const headerActions = (
    <RecordActionBar
      onNote={openEditModal}
      onEmail={() => { setComposeTo(''); setGmailOpen(true); }}
      onCall={() => { if (company.phone) window.location.href = `tel:${company.phone}`; }}
      callDisabled={!company.phone}
      callTitle={company.phone ? t('crm:companies.callNumber', { phone: company.phone }) : t('crm:contacts.noPhoneOnFile')}
      onTask={() => switchTab('tasks')}
      onFollowUp={() => setShowFollowUpModal(true)}
      onMeet={openScheduleMeeting}
      summarize={<SummarizeButton entity="company" id={company.id} />}
    />
  );

  const menuItems = [
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: openEditModal }] : []),
    // Merge soft-deletes another company; Archive hides this one — both gate on canDelete.
    ...(canDelete ? [{ label: t('crm:companies.mergeDuplicate'), onClick: openMergeModal }] : []),
    { label: t('crm:shared.exportVcard'), onClick: exportCompanyVCard },
    ...(canDelete ? [{ label: t('crm:companies.archiveCompany'), onClick: () => setShowArchiveConfirm(true) }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), danger: true, onClick: handleDelete }] : []),
  ];

  /* ── Overview tab ──────────────────────────────────────────────────────── */
  const renderOverview = () => (
    <div className="space-y-3">
      <StatRow stats={statTiles} className="grid grid-cols-2 gap-3 lg:grid-cols-4" />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-3 lg:col-span-2">
          {/* Company Information */}
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:companies.companyInfo')}</h3>
              {canEdit && <button onClick={openEditModal} className="text-xs font-medium text-primary-600 hover:text-primary-700">{t('crm:shared.editAll')}</button>}
            </div>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <InlineField label={t('crm:companies.companyNameStar')} value={company.name} onSave={(v) => saveCompanyField('name', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.industry')} value={company.industry} options={industryFormOptions} onSave={(v) => saveCompanyField('industry', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.email')} value={company.email} type="email" copyable
                validator={(v) => v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? t('crm:shared.invalidEmail') : ''}
                onSave={(v) => saveCompanyField('email', v)}
                readOnly={!canEdit}
              />
              <InlineField label={t('crm:fields.phone')} value={company.phone} type="tel" validator={phoneValidator} copyable onSave={(v) => saveCompanyField('phone', v)} readOnly={!canEdit}
                display={company.phone ? (v) => formatPhoneNumber(v, company.country) : undefined} />
              <InlineField label={t('crm:fields.website')} value={company.website} onSave={(v) => saveCompanyField('website', v)} readOnly={!canEdit}
                extraIcon={websiteHref ? <a href={websiteHref} target="_blank" rel="noopener noreferrer" className="text-slate-300 hover:text-primary-600"><ExternalLinkIcon /></a> : null}
              />
              <InlineField label={t('crm:fields.companyType')} value={company.company_type} options={companyTypeOptions} onSave={(v) => saveCompanyField('company_type', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.annualRevenue')} value={company.annual_revenue} type="number" onSave={(v) => saveCompanyField('annual_revenue', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.numberOfEmployees')} value={company.number_of_employees} options={employeeCountOptions} onSave={(v) => saveCompanyField('number_of_employees', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.foundedYear')} value={company.founded_year} type="number" onSave={(v) => saveCompanyField('founded_year', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.linkedinCompanyUrl')} value={company.linkedin_url} onSave={(v) => saveCompanyField('linkedin_url', v)} readOnly={!canEdit}
                extraIcon={company.linkedin_url ? <a href={normalizeWebsiteUrl(company.linkedin_url)} target="_blank" rel="noopener noreferrer" className="text-slate-300 hover:text-primary-600"><ExternalLinkIcon /></a> : null}
              />
              <InlineField label={t('crm:fields.twitterHandle')} value={company.twitter_handle} onSave={(v) => saveCompanyField('twitter_handle', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.facebookUrl')} value={company.facebook_url} onSave={(v) => saveCompanyField('facebook_url', v)} readOnly={!canEdit} />
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <InlineField label={t('crm:fields.description')} value={company.description} type="textarea" onSave={(v) => saveCompanyField('description', v)} readOnly={!canEdit} />
            </div>
          </Card>

          {/* Address */}
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:fields.address')}</h3>
              {canEdit && <button onClick={openEditModal} className="text-xs font-medium text-primary-600 hover:text-primary-700">{t('crm:shared.editAll')}</button>}
            </div>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <InlineField label={t('crm:fields.streetAddress')} value={company.address} onSave={(v) => saveCompanyField('address', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.city')} value={company.city} onSave={(v) => saveCompanyField('city', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.stateRegion')} value={company.state} options={company.country === 'United States' ? US_STATE_OPTIONS : undefined} onSave={(v) => saveCompanyField('state', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.postalCode')} value={company.zip_code} onSave={(v) => saveCompanyField('zip_code', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.countryRegion')} value={company.country} options={countryOptions} onSave={(v) => saveCompanyField('country', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.timezone')} value={company.timezone} options={timezoneOptions} onSave={(v) => saveCompanyField('timezone', v)} readOnly={!canEdit} />
            </div>
          </Card>

          {/* Owner / Status */}
          <Card className="!p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('crm:companies.ownerStatus')}</h3>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <InlineField label={t('crm:fields.companyOwner')} value={String(company.owner_id || '')} options={employeeOptions} onSave={(v) => saveCompanyField('owner_id', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.leadStatus')} value={company.lead_status} options={leadStatusOptions} onSave={(v) => saveCompanyField('lead_status', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.lifecycleStage')} value={company.lifecycle_stage} options={lifecycleStageOptions} onSave={(v) => saveCompanyField('lifecycle_stage', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.nextFollowUp')} value={company.next_follow_up_at ? company.next_follow_up_at.slice(0, 16) : ''} type="datetime-local" onSave={(v) => saveCompanyField('next_follow_up_at', v)} readOnly={!canEdit} />
              <FieldRow label={t('crm:fields.createdBy')} value={company.creator?.name} />
              <FieldRow label={t('crm:fields.lastContacted')} value={relativeTime(company.last_contacted_at)} />
            </div>
          </Card>

          <DynamicDetailFields
            entityType="company"
            record={company}
            readOnly={!canEdit}
            onSave={async (patch) => {
              await companyService.update(id, { custom_fields: { ...(company.custom_fields || {}), ...patch } });
              await fetchCompany({ silent: true });
            }}
          />

          {/* Performance (formerly the Intelligence tab) */}
          <Card className="!p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('crm:companies.performance')}</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-800">{t('crm:companies.winRate')}</p>
                {intelligence.closed > 0 ? (
                  <>
                    <p className="mt-4 text-2xl font-bold text-slate-900">{intelligence.winRate}%</p>
                    <div className="mt-3 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-primary-600" style={{ width: `${intelligence.winRate}%` }} /></div>
                    <p className="mt-2 text-xs text-slate-500">{t('crm:companies.winRateSummary', { won: intelligence.won, lost: intelligence.lost, closed: intelligence.closed })}</p>
                  </>
                ) : <p className="mt-4 text-sm text-slate-500">{t('crm:contacts.noClosedDeals')}</p>}
              </div>
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-800">{t('crm:companies.avgDealCycle')}</p>
                {intelligence.avgCycleDays != null ? (
                  <>
                    <p className="mt-4 text-2xl font-bold text-slate-900">{intelligence.avgCycleDays} {t('crm:contacts.daysUnit')}</p>
                    <p className="mt-2 text-xs text-slate-500">{t('crm:companies.avgCycleSummary', { count: intelligence.won })}</p>
                  </>
                ) : <p className="mt-4 text-sm text-slate-500">{t('crm:companies.noWonDealsDates')}</p>}
              </div>
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-800">{t('crm:companies.pipelineRevenue')}</p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-slate-500">{t('crm:companies.openPipeline')}</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{formatCurrency(counts.pipelineValue)}</p>
                    <p className="text-xs text-slate-500">{t('crm:companies.openDealCount', { count: counts.openDeals })}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{t('crm:companies.wonRevenue')}</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{formatCurrency(counts.totalRevenue)}</p>
                    <p className="text-xs text-slate-500">{t('crm:companies.wonDealCount', { count: counts.wonDeals })}</p>
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-800">{t('crm:companies.recentEngagement')}</p>
                <p className="mt-1 text-xs text-slate-500">{t('crm:companies.last90Days')}</p>
                {intelligence.engagementTotal > 0 ? (
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex items-center justify-between"><span className="text-slate-600">{t('crm:contacts.emailsRow')}</span><span className="font-semibold text-slate-800">{intelligence.emails90}</span></div>
                    <div className="flex items-center justify-between"><span className="text-slate-600">{t('crm:contacts.meetings')}</span><span className="font-semibold text-slate-800">{intelligence.meetings90}</span></div>
                    <div className="flex items-center justify-between"><span className="text-slate-600">{t('crm:contacts.tasks')}</span><span className="font-semibold text-slate-800">{intelligence.tasks90}</span></div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-col items-start gap-1.5">
                    <svg className="h-6 w-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.86 9.86 0 01-4-.84L3 20l1.05-3.15A7.84 7.84 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                    <p className="text-sm text-slate-500">{t('crm:companies.noEngagement90')}</p>
                    <p className="text-[11px] text-slate-400">{t('crm:companies.engagementNote')}</p>
                    <button type="button" onClick={() => { setComposeTo(''); setGmailOpen(true); }} className="text-xs font-medium text-primary-600 hover:underline">{t('crm:companies.logActivityLink')}</button>
                  </div>
                )}
              </div>
              {/* Server-computed engagement score + real per-signal breakdown (sits beside Recent Engagement) */}
              <EngagementScoreCard
                score={normalizeEngagementScore(company.engagement_score)}
                rows={engagementBreakdownRows(company.engagement_breakdown) || []}
                doNotContact={!!company.engagement_breakdown?.do_not_contact}
                description={t('crm:companies.engagementDescription')}
                inlineBreakdown
                className="sm:col-span-2"
              />
              <div className="rounded-lg border border-slate-200 p-4 sm:col-span-2">
                <p className="text-sm font-semibold text-slate-800">{t('crm:companies.wonRevenue6Months')}</p>
                {intelligence.maxMonth > 0 ? (
                  <div className="mt-4 flex h-28 items-end gap-2">
                    {intelligence.months.map((m) => (
                      <div key={m.key} className="flex flex-1 flex-col items-center gap-1">
                        <div className="flex w-full flex-1 items-end">
                          <div className="w-full rounded-t bg-primary-500" style={{ height: `${m.total > 0 ? Math.max(4, Math.round((m.total / intelligence.maxMonth) * 100)) : 0}%` }} title={`${m.label}: ${formatCurrency(m.total)}`} />
                        </div>
                        <span className="text-[10px] text-slate-500">{m.label}</span>
                      </div>
                    ))}
                  </div>
                ) : <p className="mt-4 text-sm text-slate-500">{t('crm:companies.noWonRevenue6Months')}</p>}
              </div>
            </div>
          </Card>
        </div>

        {/* Side column */}
        <div className="space-y-3">
          <RelatedRecordsCard
            title={t('crm:fields.contacts')} count={counts.contacts} icon={ICONS.contacts}
            items={company.contacts || []}
            onItemClick={(c) => navigate(`/contacts/${c.id}`)}
            onAdd={openAddContact}
            onViewAll={() => switchTab('contacts')}
            emptyText={t('crm:companies.noContactsText')}
            renderItem={(c) => (
              <div className="flex items-center gap-2">
                <UserAvatar user={{ name: c.full_name, avatar_url: c.avatar_url }} size={28} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{c.full_name}</p>
                  {c.position && <p className="truncate text-[11px] text-slate-500">{c.position}</p>}
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:fields.leads')} count={counts.leads} icon={ICONS.leads}
            items={company.leads || []}
            onItemClick={(l) => navigate(`/leads/${l.id}`)}
            onAdd={() => navigate(`/leads?action=create&company_id=${id}`)}
            onViewAll={() => switchTab('leads')}
            emptyText={t('crm:companies.noLeadsText')}
            renderItem={(l) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{l.title}</p>
                <div className="mt-1"><Badge color={LEAD_STAGE_BADGE_COLOR[l.stage] || 'gray'}>{leadStageLabels[l.stage] || l.stage}</Badge></div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:fields.deals')} count={counts.deals} icon={ICONS.deals}
            items={company.deals || []}
            onItemClick={(d) => navigate(`/deals/${d.id}`)}
            onAdd={() => navigate(`/deals?action=create&company_id=${id}`)}
            onViewAll={() => switchTab('deals')}
            emptyText={t('crm:companies.noDealsText')}
            renderItem={(d) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{d.title}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge color={DEAL_STAGE_BADGE_COLOR[d.stage] || 'gray'}>{dealStageLabels[d.stage] || d.stage}</Badge>
                  <span className="text-xs font-medium text-slate-700">{formatCurrency(d.value || 0)}</span>
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:contacts.ticketsTitle')} count={counts.tickets} icon={ICONS.tickets}
            items={company.tickets || []}
            onItemClick={(t) => navigate(`/tickets/${t.id}`)}
            onAdd={() => navigate(`/tickets?action=create&company_id=${id}`)}
            onViewAll={() => switchTab('tickets')}
            emptyText={t('crm:companies.noTicketsText')}
            renderItem={(t) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">#{t.id} {t.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge color={ticketStatusColors[t.status] || 'gray'}>{ticketStatusLabels[t.status] || t.status}</Badge>
                  <Badge color={ticketPriorityColors[t.priority] || 'gray'}>{ticketPriorityLabels[t.priority] || t.priority}</Badge>
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:fields.projects')} count={projectList.length} icon={ICONS.projects}
            items={projectList} loading={projectsLoading}
            onItemClick={(p) => navigate(`/projects/${p.id}`)}
            onAdd={() => navigate(`/projects?action=create&company_id=${id}`)}
            onViewAll={() => navigate(`/projects?company_id=${id}`)}
            emptyText={t('crm:companies.noProjectsLinked')}
            renderItem={(p) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{p.name}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge color="gray">{(p.status || '—').replace(/_/g, ' ')}</Badge>
                  {p.progress != null && <span className="text-xs font-medium text-slate-600">{p.progress}%</span>}
                </div>
              </div>
            )}
          />
          {/* Notes */}
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:fields.notes')}</h3>
              {canEdit && <button onClick={openEditModal} className="text-xs font-medium text-primary-600 hover:text-primary-700">{t('common:actions.edit')}</button>}
            </div>
            {company.notes ? (
              <div className="flex gap-2">
                <UserAvatar user={company.creator} size={24} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-medium text-slate-700">{company.creator?.name || 'NexCRM'}</p>
                    <p className="text-[11px] text-slate-400">{relativeTime(company.updated_at)}</p>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm text-slate-600">{company.notes}</p>
                </div>
              </div>
             ) : <p className="py-2 text-xs text-slate-400">{t('crm:shared.noNotes')}</p>}
          </Card>
          <RelatedRecordsCard
            title={t('crm:shared.attachments')} count={fileList.length} icon={ICONS.attachments}
            items={fileList}
            onItemClick={(f) => handleFileDownload(f)}
            onAdd={() => switchTab('documents')} addLabel={t('crm:shared.add')}
            onViewAll={() => switchTab('documents')}
            emptyText={t('crm:shared.noAttachments')}
            renderItem={(f) => (
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md bg-slate-100 text-[9px] font-bold text-slate-600">{(f.name?.split('.').pop() || 'FILE').toUpperCase().slice(0, 4)}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-slate-700">{f.name}</p>
                  <p className="text-[10px] text-slate-400">{formatFileSize(f.size)} · {relativeTime(f.created_at)}</p>
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:shared.recentActivity')} icon={ICONS.activities}
            items={activities}
            onViewAll={() => switchTab('activities')}
            emptyText={t('crm:companies.noActivityShort')}
            renderItem={(item) => (
              <div className="flex gap-2">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary-500" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-700">{item.description}</p>
                  <p className="text-[11px] text-slate-400">{relativeTime(item.at)}</p>
                </div>
              </div>
            )}
          />
          <RecordMetaCard
            owner={ownerName}
            createdAt={company.created_at}
            updatedAt={company.updated_at}
            extraRows={[
              { label: t('crm:fields.companyId'), value: <span className="inline-flex items-center font-mono text-[11px]">{company.id}<CopyButton value={String(company.id)} label={t('crm:shared.copyId')} /></span> },
              { label: t('crm:companies.sourceRow'), value: company.source || '--' },
              { label: t('crm:companies.lastModifiedBy'), value: company.last_modified_by?.name || '--' },
              { label: t('crm:companies.pipelineValue'), value: formatCurrency(counts.pipelineValue) },
              { label: t('crm:companies.totalRevenue'), value: formatCurrency(counts.totalRevenue) },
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
      case 'activities': {
        const filteredActivities = activityTypeFilter ? activities.filter((a) => a.type === activityTypeFilter) : activities;
        return (
          <Card className="!p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:shared.activityTimeline')}</h3>
              <LogActivityButton onPick={dispatchLogActivity} />
            </div>
            {/* Filter pills */}
            <div className="mb-4 flex flex-wrap items-center gap-1.5">
              {ACTIVITY_FILTERS.map((f) => {
                const active = activityTypeFilter === f.key;
                return (
                  <button
                    key={f.key || 'all'}
                    onClick={() => setActivityTypeFilter(f.key)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${active ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            {filteredActivities.length === 0 ? (
              <EmptyState icon={ICONS.activities} title={t('crm:companies.noActivityYet')} description={t('crm:companies.noActivityDesc')} />
            ) : (
              <ul className="space-y-3">
                {filteredActivities.map((item) => {
                  const meta = ACTIVITY_META[item.type] || ACTIVITY_META.company;
                  return (
                    <li key={item.id} className="flex gap-3">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${meta.bg}`}>
                        <svg className={`h-4 w-4 ${meta.fg}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d={meta.d} /></svg>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-slate-700">{item.description}</p>
                        <p className="text-xs text-slate-400" title={item.at ? new Date(item.at).toLocaleString() : ''}>{meta.label} · {relativeTime(item.at)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      }
      case 'contacts':
        return (
          <Card className="!p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:companies.contactsAt', { name: company.name })}</h3>
              <div className="flex items-center gap-2">
                <Input type="search" value={contactSearch} onChange={(event) => setContactSearch(event.target.value)} placeholder={t('crm:companies.searchContactsPlaceholder')} />
                <Button size="sm" onClick={() => navigate(`/contacts?action=create&company_id=${id}`)}>{t('crm:companies.addContactBtn')}</Button>
              </div>
            </div>
            {filteredContacts.length > 0 ? (
              <Table columns={enhancedContactColumns} data={filteredContacts} onRowClick={(row) => navigate(`/contacts/${row.id}`)} />
            ) : <EmptyState icon={ICONS.contacts} title={t('crm:companies.noLinkedContacts')} description={t('crm:companies.noLinkedContactsDesc')} />}
          </Card>
        );
      case 'leads':
        return (
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.linkedLeads')}</h3>
              <Button size="sm" onClick={() => navigate(`/leads?action=create&company_id=${id}`)}>{t('crm:contacts.addLead')}</Button>
            </div>
            {company.leads && company.leads.length > 0 ? (
              <Table columns={leadColumns} data={company.leads} onRowClick={(row) => navigate(`/leads/${row.id}`)} />
            ) : <EmptyState icon={ICONS.leads} title={t('crm:companies.noLinkedLeads')} description={t('crm:companies.noLinkedLeadsDesc')} />}
          </Card>
        );
      case 'deals':
        return (
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.linkedDeals')}</h3>
              <Button size="sm" onClick={() => navigate(`/deals?action=create&company_id=${id}`)}>{t('crm:contacts.addDeal')}</Button>
            </div>
            {company.deals && company.deals.length > 0 ? (
              <Table columns={dealColumns} data={company.deals} onRowClick={(row) => navigate(`/deals/${row.id}`)} />
            ) : <EmptyState icon={ICONS.deals} title={t('crm:companies.noLinkedDeals')} description={t('crm:companies.noLinkedDealsDesc')} />}
          </Card>
        );
      case 'revenue':
        return (
          <RevenueTab
            fetcher={() => companyService.financialSummary(company.id)}
            fetchKey={company.id}
            emptyHint={t('crm:companies.noRevenueYet')}
          />
        );
      case 'tickets':
        return (
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.supportTickets')}</h3>
              <Button size="sm" onClick={() => navigate(`/tickets?action=create&company_id=${id}`)}>{t('crm:contacts.createTicket')}</Button>
            </div>
            {company.tickets && company.tickets.length > 0 ? (
              <Table columns={ticketColumns} data={company.tickets} onRowClick={(row) => navigate(`/tickets/${row.id}`)} />
            ) : <EmptyState icon={ICONS.tickets} title={t('crm:companies.noLinkedTickets')} description={t('crm:companies.noLinkedTicketsDesc')} />}
          </Card>
        );
      case 'emails':
        return (
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:companies.emailsTitle')}</h3>
              <Button size="sm" onClick={() => { setComposeTo(''); setGmailOpen(true); }}>{t('crm:companies.sendEmailBtn')}</Button>
            </div>
            {emailList.length > 0 ? (
              <ul className="space-y-2">
                {emailList.map((m) => (
                  <li key={m.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">{m.subject || t('crm:shared.noSubject')}</p>
                        <p className="truncate text-xs text-slate-500">{t('crm:companies.emailTo', { to: m.to || '—' })}{m.user ? t('crm:shared.byUser', { user: m.user }) : ''}</p>
                      </div>
                      <span className="flex shrink-0 items-center gap-2">
                        <Badge color="blue">{t('crm:fields.sent')}</Badge>
                        <span className="text-xs text-slate-400">{relativeTime(m.created_at)}</span>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title={t('crm:companies.noEmailsYet')} description={t('crm:companies.noEmailsDesc')} />}
          </Card>
        );
      case 'meetings':
        return (
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:companies.meetingsTitle')}</h3>
              <Button size="sm" onClick={openScheduleMeeting}>{t('crm:companies.scheduleMeetingBtn')}</Button>
            </div>
            {meetingList.length > 0 ? (
              <ul className="space-y-2">
                {meetingList.map((m) => (
                  <li key={m.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">{m.title}</p>
                        <p className="text-xs text-slate-500">
                          {formatDate(m.meeting_date)}{m.start_time ? ` · ${m.start_time}` : ''}{m.location ? ` · ${m.location}` : ''}{m.creator ? ` · ${m.creator}` : ''}
                        </p>
                      </div>
                      <span className="flex shrink-0 items-center gap-2">
                        {m.status && <Badge color={m.status === 'cancelled' ? 'red' : m.status === 'completed' ? 'green' : 'blue'}>{m.status}</Badge>}
                        {m.meeting_url && <a href={m.meeting_url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-primary-600 hover:underline">{t('crm:shared.join')}</a>}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={ICONS.meetings} title={t('crm:companies.noMeetingsYetTitle')} description={t('crm:companies.noMeetingsDesc')} />}
          </Card>
        );
      case 'tasks':
        return (
          <Card className="!p-3">
            <div className="mb-3 flex items-center gap-2">
              <Input
                className="flex-1"
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && createCompanyTask()}
                placeholder={t('crm:companies.addTaskPlaceholder')}
              />
              <Button size="sm" onClick={createCompanyTask} disabled={creatingTask || !newTaskTitle.trim()}>{creatingTask ? '…' : t('crm:companies.addTaskBtn')}</Button>
            </div>
            {taskList.length > 0 ? (
              <Table columns={taskColumns} data={taskList} onRowClick={(row) => navigate(`/tasks/${row.id}`)} />
            ) : <EmptyState icon={ICONS.tasks} title={t('crm:companies.noTasksYetTitle')} description={t('crm:companies.noTasksDesc')} />}
          </Card>
        );
      case 'followups':
        return <RecordFollowUps recordType="company" recordId={id} recordLabel={company.name} />;
      case 'documents':
        return <RecordDocuments documentableType="company" documentableId={company.id} canEdit={canEdit} canDelete={canDelete} onFlash={(m) => toast.error(m)} onChange={reloadFiles} />;
      default:
        return null;
    }
  };

  return (
    <>
      <RecordDetailShell
        pageTitle={company.name}
        avatar={<CompanyAvatar company={company} size={40} />}
        title={company.name}
        badges={headerBadges}
        subtitle={headerSubtitle}
        onBack={() => navigate('/companies')}
        backLabel={t('crm:fields.companies')}
        actions={headerActions}
        menuItems={menuItems}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={switchTab}
      >
        {renderTab()}
      </RecordDetailShell>

      <GmailComposeModal
        open={gmailOpen}
        onClose={() => { setGmailOpen(false); setComposeTo(''); fetchCompany({ silent: true }); }}
        to={composeTo || company.email || ''}
        entityType="company"
        entityId={company.id}
      />

      <FollowUpFormModal
        open={showFollowUpModal}
        onClose={() => setShowFollowUpModal(false)}
        entityType="company"
        entityId={company.id}
        entityLabel={company.name}
        onCreated={() => fetchCompany({ silent: true })}
      />

      <MeetingFormModal
        open={showMeetModal}
        onClose={() => setShowMeetModal(false)}
        onCreated={() => fetchCompany({ silent: true })}
        defaultConferencing="google"
        defaultTitle={t('crm:contacts.meetingWith', { name: company.name || '' })}
        guestEmails={meetingGuestEmails}
        entityType="company"
        entityId={company.id}
      />

      <AssociationPanel
        isOpen={showAddContact}
        onClose={() => setShowAddContact(false)}
        title={t('crm:companies.addContactToCompany')}
        thing={t('crm:companies.thingContact')}
        linkOptions={allContacts
          .filter((c) => String(c.company_id) !== String(id))
          .map((c) => ({ value: c.id, label: c.full_name || `${c.first_name} ${c.last_name}` }))}
        onLink={linkExistingContact}
        createFields={[
          { name: 'first_name', label: t('crm:fields.firstName'), required: true },
          { name: 'last_name', label: t('crm:fields.lastName') },
          { name: 'email', label: t('crm:fields.email'), type: 'email' },
        ]}
        onCreate={createAndLinkContact}
        saving={contactPanelSaving}
        error={contactPanelError}
      />

      {/* Edit Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={t('crm:companies.edit')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleUpdate} disabled={saving}>{saving ? t('common:actions.loading') : t('crm:shared.saveChanges')}</Button>
          </div>
        }
      >
        <form onSubmit={handleUpdate}>
          {formErrors.general && <p className="mb-4 text-sm text-red-600">{formErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('crm:fields.name')} id="name" name="name" value={form.name} onChange={handleChange} error={formErrors.name} required />
            <Select label={t('crm:fields.companyOwner')} id="owner_id" name="owner_id" options={employeeOptions} value={String(form.owner_id || '')} onChange={handleChange} />
            <Select label={t('crm:fields.industry')} id="industry" name="industry" options={industryFormOptions} value={form.industry} onChange={handleChange} required={isFieldRequired('industry')} />
            <Select label={t('crm:fields.companyType')} id="company_type" name="company_type" options={companyTypeOptions} value={form.company_type} onChange={handleChange} />
            <Input label={t('crm:fields.website')} id="website" name="website" value={form.website} onChange={handleChange} required={isFieldRequired('website')} />
            <CompanyLogoUploader companyId={company?.id} value={form.logo_url} hidden={form.logo_hidden} website={form.website} onChange={(url) => setForm((f) => ({ ...f, logo_url: url }))} onHiddenChange={(v) => setForm((f) => ({ ...f, logo_hidden: v }))} />
            <Input label={t('crm:fields.phone')} id="phone" name="phone" type="tel" placeholder="+1 (555) 000-0000" value={form.phone} onChange={handleChange} error={formErrors.phone} required={isFieldRequired('phone')} />
            <Input label={t('crm:fields.email')} id="email" name="email" type="email" value={form.email} onChange={handleChange} required={isFieldRequired('email')} />
            <div className="grid grid-cols-2 gap-4">
              <Input label={t('crm:fields.annualRevenue')} id="annual_revenue" name="annual_revenue" type="number" value={form.annual_revenue} onChange={handleChange} />
              <Select label={t('crm:fields.employees')} id="number_of_employees" name="number_of_employees" options={employeeCountOptions} value={form.number_of_employees} onChange={handleChange} />
            </div>
            <Input label={t('crm:fields.foundedYear')} id="founded_year" name="founded_year" type="number" value={form.founded_year} onChange={handleChange} />
            <Input label={t('crm:fields.address')} id="address" name="address" value={form.address} onChange={handleChange} required={isFieldRequired('address')} />
            <div className="grid grid-cols-2 gap-4">
              <Input label={t('crm:fields.city')} id="city" name="city" value={form.city} onChange={handleChange} required={isFieldRequired('city')} />
              {form.country === 'United States' ? (
                <Select label={t('crm:fields.state')} id="state" name="state" options={US_STATE_OPTIONS} value={form.state} onChange={handleChange} searchable placeholder={t('crm:fields.selectState')} required={isFieldRequired('state')} />
              ) : (
                <Input label={t('crm:fields.state')} id="state" name="state" value={form.state} onChange={handleChange} placeholder={t('crm:fields.stateRegion')} required={isFieldRequired('state')} />
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Select label={t('crm:fields.country')} id="country" name="country" options={countryOptions} value={form.country} onChange={handleChange} searchable required={isFieldRequired('country')} />
              <Input label={t('crm:fields.zipCode')} id="zip_code" name="zip_code" value={form.zip_code} onChange={handleChange} required={isFieldRequired('zip_code')} />
            </div>
            <Select label={t('crm:fields.timezone')} id="timezone" name="timezone" options={timezoneOptions} value={form.timezone} onChange={handleChange} searchable />
            <Select label={t('crm:fields.leadStatus')} id="lead_status" name="lead_status" options={leadStatusOptions} value={form.lead_status} onChange={handleChange} />
            <Select label={t('crm:fields.lifecycleStage')} id="lifecycle_stage" name="lifecycle_stage" options={lifecycleStageOptions} value={form.lifecycle_stage} onChange={handleChange} />
            <DatePicker label={t('crm:fields.nextFollowUp')} id="next_follow_up_at" name="next_follow_up_at" type="datetime-local" value={form.next_follow_up_at} onChange={handleChange} />
            <Input label={t('crm:fields.description')} id="description" name="description" value={form.description} onChange={handleChange} />
            <Input label={t('crm:fields.linkedinUrl')} id="linkedin_url" name="linkedin_url" value={form.linkedin_url} onChange={handleChange} />
            <Input label={t('crm:fields.twitterHandle')} id="twitter_handle" name="twitter_handle" value={form.twitter_handle} onChange={handleChange} />
            <Input label={t('crm:fields.facebookUrl')} id="facebook_url" name="facebook_url" value={form.facebook_url} onChange={handleChange} />
            <Textarea label={t('crm:fields.notes')} id="notes" name="notes" rows={3} value={form.notes} onChange={handleChange} required={isFieldRequired('notes')} error={formErrors.notes} />
          </div>

          <div className="mt-6">
            <DynamicFormFields entityType="company" values={form} onChange={setForm} errors={formErrors} customOnly />
          </div>
        </form>
      </Modal>

      {/* Merge duplicate */}
      <Modal isOpen={showMergeModal} onClose={() => setShowMergeModal(false)} title={t('crm:companies.mergeTitle')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowMergeModal(false)}>{t('common:actions.cancel')}</Button>
            <Button variant="danger" onClick={submitMerge} disabled={merging || !mergePick}>{merging ? t('common:actions.loading') : t('crm:contacts.mergeBtn')}</Button>
          </div>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
          {t('crm:companies.mergeIntro', { name: company.name })}
        </p>
        <Select label={t('crm:companies.duplicateCompanyLabel')} value={mergePick} onChange={(e) => setMergePick(e.target.value)} searchable
          options={[{ value: '', label: t('crm:companies.selectCompanyPlaceholder') }, ...mergeOptions.map((c) => ({ value: String(c.id), label: c.name }))]} />
      </Modal>

      <ConfirmDialog
        isOpen={showArchiveConfirm}
        onConfirm={archiveCompany}
        onCancel={() => setShowArchiveConfirm(false)}
        title={t('crm:companies.archiveTitle')}
        message={t('crm:companies.archiveMessage', { name: company.name })}
        confirmLabel={archiving ? t('common:actions.loading') : t('crm:contacts.archiveBtn')}
        variant="danger"
      />

      <ConfirmDialogEl />
    </>
  );
};

export default CompanyDetails;
