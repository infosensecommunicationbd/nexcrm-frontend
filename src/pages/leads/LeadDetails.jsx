import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button, Input, Select, Card, Badge, Checkbox, Modal, LoadingState, EmptyState, ErrorState, KebabMenu, Textarea, DataTable,
  RecordDetailShell, RelatedRecordsCard, RecordMetaCard, StatRow, InlineField, FieldRow, CopyButton, ExternalLinkIcon,
  RecordActionBar,
} from '../../components';
import UserAvatar from '../../components/ui/UserAvatar';
import Tooltip from '../../components/ui/Tooltip';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import SummarizeButton from '../../components/ai/SummarizeButton';
import CircleActionButton from '../../components/records/CircleActionButton';
import GmailComposeModal from '../../components/gmail/GmailComposeModal';
import MeetingFormModal from '../../components/calendar/MeetingFormModal';
import FollowUpFormModal from '../../components/follow-ups/FollowUpFormModal';
import RecordFollowUps from '../../components/follow-ups/RecordFollowUps';
import RecordDocuments from '../../components/documents/RecordDocuments';
import EnrolledWorkflows from '../../components/automations/EnrolledWorkflows';
import useAuth from '../../hooks/useAuth';
import usePagePermissions from '../../hooks/usePagePermissions';
import useTabParam from '../../hooks/useTabParam';
import useRecordShortcuts from '../../hooks/useRecordShortcuts';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import {
  LEAD_SOURCE_OPTIONS,
  LEAD_SOURCE_BADGE_COLOR,
  LEAD_STAGE_OPTIONS,
  LEAD_STAGE_LABELS,
  LEAD_STAGE_BADGE_COLOR,
  DEAL_STAGE_OPTIONS,
  DEAL_STAGE_LABELS,
  DEAL_STAGE_BADGE_COLOR,
  LEAD_NOTE_TYPE_OPTIONS as noteTypeOptions,
  LEAD_NOTE_TYPE_LABELS as noteTypeLabels,
} from '../../constants/crmOptions';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { formatPhoneDisplay } from '../../utils/phoneFormat';
import leadService from '../../services/leadService';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import dealService from '../../services/dealService';
import companyService from '../../services/companyService';
import contactService from '../../services/contactService';
import employeeService from '../../services/employeeService';
import { useToast } from '../../components/ui/Toast';
import { created, updated, deleted } from '../../constants/messages';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';

const empty = '--';
const sourceFormOptions = LEAD_SOURCE_OPTIONS;
const stageFormOptions = LEAD_STAGE_OPTIONS;
const dealStageOptions = DEAL_STAGE_OPTIONS;
const countryOptions = [
  { value: '', label: i18n.t('crm:fields.selectCountry') }, { value: 'Bangladesh', label: 'Bangladesh' },
  { value: 'United States', label: 'United States' }, { value: 'United Kingdom', label: 'United Kingdom' },
  { value: 'Canada', label: 'Canada' }, { value: 'India', label: 'India' },
  { value: 'Australia', label: 'Australia' }, { value: 'Germany', label: 'Germany' },
  { value: 'France', label: 'France' }, { value: 'Singapore', label: 'Singapore' },
];
const stageBadgeColor = LEAD_STAGE_BADGE_COLOR;
const sourceBadgeColor = LEAD_SOURCE_BADGE_COLOR;
const dealStageDots = { discovery: 'bg-primary-400', proposal: 'bg-yellow-400', negotiation: 'bg-yellow-500', won: 'bg-green-500', lost: 'bg-red-500' };
// Lead stages plus deal stages — both render through stageLabels in this page.
const stageLabels = { ...LEAD_STAGE_LABELS, ...DEAL_STAGE_LABELS };

// SVG path strings for the top tab bar + section icons.
const ICONS = {
  overview: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  followups: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  activities: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  contacts: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  leads: 'M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z',
  deals: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  companies: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0H5m14 0h2m-2 0h-2M5 21H3m2 0h2M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  notes: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
  documents: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
};

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
}

function relativeTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return i18n.t('crm:shared.justNow');
  if (diff < 3600) return i18n.t('crm:shared.minutesAgo', { count: Math.floor(diff / 60) });
  if (diff < 86400) return i18n.t('crm:shared.hoursAgo', { count: Math.floor(diff / 3600) });
  if (diff < 604800) return i18n.t('crm:shared.daysAgo', { count: Math.floor(diff / 86400) });
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const AvatarName = ({ user, currentUserId }) => {
  const { t } = useTranslation('crm');
  if (!user) return <span>{empty}</span>;
  return (
    <div className="flex items-center gap-2">
      <UserAvatar user={user} size={32} />
      <span>
        <span className="flex items-center gap-1.5">
          <span>{user.name}</span>
          {Number(user.id) === Number(currentUserId) && <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-white">{t('crm:leads.itsYou')}</span>}
        </span>
        <span className="block text-xs font-normal text-slate-500">{user.designation || user.employee_profile?.designation || user.role?.name || empty}</span>
      </span>
    </div>
  );
};

const LeadDetails = () => {
  const { t } = useTranslation('crm');
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [lead, setLead] = useState(null);
  const [deals, setDeals] = useState([]);
  const [notes, setNotes] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [pipelines, setPipelines] = useState(['default']);
  const [activeTab, switchTab] = useTabParam('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dealSearch, setDealSearch] = useState('');
  const [pipeline, setPipeline] = useState('all');
  const [convertedDealId, setConvertedDealId] = useState(null);
  const [sort] = useState({ key: 'created_at', dir: 'desc' });
  const [noteSort] = useState({ key: 'created_at', dir: 'desc' });
  const [showEditModal, setShowEditModal] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [showDealModal, setShowDealModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [selectedDeal, setSelectedDeal] = useState(null);
  const [selectedNote, setSelectedNote] = useState(null);
  const [emailTarget, setEmailTarget] = useState(null);
  const [showMeetModal, setShowMeetModal] = useState(false);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [form, setForm] = useState({ title: '', source: 'other', stage: 'new', description: '', company_id: '', contact_id: '', assigned_to: '' });
  const [convertForm, setConvertForm] = useState({ create_contact: true, contact_first_name: '', contact_last_name: '', contact_email: '', contact_id: '', create_company: true, company_name: '', company_id: '', create_deal: true, deal_title: '', deal_value: '', deal_stage: 'discovery' });
  const [dealForm, setDealForm] = useState({ title: '', pipeline: 'default', stage: 'discovery', value: '', expected_close_date: '', assigned_to: '', deal_watcher_id: '', next_follow_up_at: '', contact_id: '' });
  const [noteForm, setNoteForm] = useState({ title: '', type: 'general', content: '' });

  const fetchLead = async ({ silent = false } = {}) => {
    try {
      const response = await leadService.getById(id);
      setLead(response.data);
    } catch (err) {
      if (!silent) toast.error(getErrorMessage(err, { action: 'load', entity: 'the lead' }));
    }
  };
  const fetchDeals = async () => {
    const response = await dealService.getAll({ lead_id: id, per_page: 100, pipeline: pipeline === 'all' ? undefined : pipeline });
    setDeals(response.data?.items || []);
  };
  const fetchNotes = async () => {
    const response = await leadService.getNotes(id, { per_page: 100 });
    setNotes(response.data?.items || []);
  };

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        // Reset per-lead transient state so a route id change never leaves the
        // previous lead's deals/notes/convert shortcut on screen.
        setConvertedDealId(null);
        setDeals([]);
        setNotes([]);
        setDealSearch('');
        const [leadRes, compRes, contRes, empRes, pipeRes] = await Promise.all([
          leadService.getById(id),
          companyService.getAll({ per_page: 100 }),
          contactService.getAll({ per_page: 100 }),
          employeeService.getCrmAssignable({ per_page: 100 }),
          dealService.getPipelines(),
        ]);
        setLead(leadRes.data);
        setCompanies(compRes.data?.items || []);
        setContacts(contRes.data?.items || []);
        setEmployees(empRes.data?.items || []);
        const nextPipes = pipeRes.data?.length ? pipeRes.data : ['default'];
        setPipelines(nextPipes);
        setPipeline('all');
      } catch (err) {
        setError(getErrorMessage(err, { action: 'load', entity: 'the lead' }));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  useEffect(() => { if (!loading) fetchDeals().catch((e) => toast.error(getErrorMessage(e, { action: 'load', entity: 'deals' }))); }, [id, pipeline, loading]);
  useEffect(() => { if (!loading) fetchNotes().catch((e) => toast.error(getErrorMessage(e, { action: 'load', entity: 'notes' }))); }, [id, loading]);

  const employeeOptions = [{ value: '', label: t('crm:fields.unassigned') }, ...employees.map((e) => ({ value: e.id, label: `${e.name}${e.designation ? ` - ${e.designation}` : ''}` }))];
  const companyFormOptions = [{ value: '', label: t('crm:fields.selectCompany') }, ...companies.map((c) => ({ value: c.id, label: c.name }))];
  const contactFormOptions = [{ value: '', label: t('crm:fields.selectContact') }, ...contacts.map((c) => ({ value: c.id, label: c.full_name || `${c.first_name} ${c.last_name}` }))];
  const pipelineOptions = [
    { value: 'all', label: t('crm:fields.allPipelines') },
    ...pipelines.map((p) => ({ value: p, label: p === 'default' ? t('crm:leads.salesPipeline') : p.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) })),
  ];
  // Deal create/edit uses a real pipeline value only — never the 'all' filter sentinel (backend rejects it).
  const dealPipelineOptions = pipelineOptions.filter((o) => o.value !== 'all');
  const formatSource = (source) => source ? source.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) : empty;
  const leadOwner = lead?.assignee || null;

  const saveLeadField = async (key, value) => {
    try {
      await leadService.update(id, { [key]: value });
      await fetchLead({ silent: true });
      toast.success(updated('Lead'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'lead' }));
      throw err;
    }
  };

  const followUpState = (value) => {
    if (!value) return null;
    const date = new Date(value);
    const today = new Date();
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const todayTime = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    if (d < todayTime) return { tone: 'red', text: t('crm:leads.followUpOverdue', { date: formatDate(value) }) };
    if (d === todayTime) return { tone: 'orange', text: t('crm:leads.followUpToday') };
    return { tone: 'slate', text: t('crm:leads.followUpOn', { date: formatDate(value) }) };
  };

  const follow = followUpState(lead?.next_follow_up_at);

  const filteredDeals = useMemo(() => {
    const q = dealSearch.trim().toLowerCase();
    const rows = q ? deals.filter((d) => [d.title, d.contact?.email, d.lead?.title, d.assignee?.name, d.watcher?.name].filter(Boolean).join(' ').toLowerCase().includes(q)) : deals;
    return [...rows].sort((a, b) => {
      const av = a[sort.key] ?? '';
      const bv = b[sort.key] ?? '';
      return sort.dir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });
  }, [deals, dealSearch, sort]);

  const sortedNotes = useMemo(() => [...notes].sort((a, b) => noteSort.dir === 'asc' ? String(a[noteSort.key] || '').localeCompare(String(b[noteSort.key] || '')) : String(b[noteSort.key] || '').localeCompare(String(a[noteSort.key] || ''))), [notes, noteSort]);

  const dealColumns = [
    { key: 'title', label: t('crm:fields.dealName'), sortable: false, render: (v, deal) => <button className="font-medium text-primary-600 hover:underline" onClick={(e) => { e.stopPropagation(); navigate(`/deals/${deal.id}`); }}>{v}</button> },
    { key: 'lead_name', label: t('crm:fields.leadName'), sortable: false, render: () => <span><span className="block font-medium">{lead.title}</span><Badge color="gray">{t('crm:fields.lead')}</Badge></span> },
    { key: 'contact', label: t('crm:fields.contactDetails'), sortable: false, render: (_, deal) => <span>{deal.contact?.email ? <Tooltip title={t('crm:leads.sendEmailTitle')} description={t('crm:leads.sendEmailDesc')}><button className="text-primary-600 underline" onClick={(e) => { e.stopPropagation(); setEmailTarget(deal.contact); }}>{deal.contact.email}</button></Tooltip> : empty}<span className="block text-slate-500">{formatPhoneDisplay(deal.contact?.phone || lead.contact?.phone, { country: deal.contact?.country || lead.contact?.country }) || empty}</span></span> },
    { key: 'value', label: t('crm:fields.value'), sortable: false, render: (v) => formatCurrency(v || 0) },
    { key: 'expected_close_date', label: t('crm:fields.closeDate'), sortable: false, render: (v) => (v ? formatDate(v) : empty) },
    { key: 'next_follow_up_at', label: t('crm:fields.nextFollowUp'), sortable: false, render: (v) => (v ? formatDate(v) : empty) },
    { key: 'assignee', label: t('crm:fields.dealAgent'), sortable: false, render: (_, deal) => deal.assignee?.name || empty },
    { key: 'watcher', label: t('crm:fields.dealWatcher'), sortable: false, render: (_, deal) => <AvatarName user={deal.watcher} currentUserId={user?.id} /> },
    { key: 'stage', label: t('crm:fields.stage'), sortable: false, render: (_, deal) => <div className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${dealStageDots[deal.stage] || 'bg-slate-300'}`} /><Select id={`stage-${deal.id}`} value={deal.stage} options={dealStageOptions} onChange={(e) => updateDealStage(deal, e.target.value)} /></div> },
  ];

  const dealActions = [
    { label: t('common:actions.view'), onClick: (deal) => navigate(`/deals/${deal.id}`) },
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: (deal) => openDealModal(deal) }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), variant: 'danger', onClick: (deal) => deleteDeal(deal) }] : []),
  ];

  const noteColumns = [
    { key: 'title', label: t('crm:fields.noteTitle'), sortable: false, render: (v, note) => <button className="font-medium text-primary-600 hover:underline" onClick={(e) => { e.stopPropagation(); openNoteModal(note); }}>{v}</button> },
    { key: 'type', label: t('crm:fields.noteType'), sortable: false, render: (v) => noteTypeLabels[v] || v },
    { key: 'created_at', label: t('crm:fields.created'), sortable: false, render: (v) => formatDate(v) },
  ];

  const noteActions = [
    { label: t('common:actions.view'), onClick: (note) => openNoteModal(note) },
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: (note) => openNoteModal(note) }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), variant: 'danger', onClick: (note) => deleteNote(note) }] : []),
  ];

  const openEditModal = () => {
    setForm({ title: lead.title || '', source: lead.source || 'other', stage: lead.stage || 'new', description: lead.description || '', company_id: lead.company_id || '', contact_id: lead.contact_id || '', assigned_to: lead.assigned_to || '' });
    setFormErrors({});
    setShowEditModal(true);
  };

  const openConvertModal = () => {
    const contactName = lead.contact?.full_name?.split(' ') || [];
    setConvertForm({ create_contact: !lead.contact_id, contact_first_name: contactName[0] || '', contact_last_name: contactName.slice(1).join(' ') || '', contact_email: lead.contact?.email || '', contact_id: lead.contact_id || '', create_company: !lead.company_id, company_name: lead.company?.name || '', company_id: lead.company_id || '', create_deal: true, deal_title: lead.title || '', deal_value: lead.estimated_value != null && lead.estimated_value !== '' ? String(lead.estimated_value) : '', deal_stage: 'discovery' });
    setFormErrors({});
    setShowConvertModal(true);
  };

  const handleUpdate = async () => {
    if (!form.title.trim()) return setFormErrors({ title: t('crm:shared.titleRequired') });
    try {
      setSaving(true);
      const response = await leadService.update(id, { ...form, company_id: form.company_id || null, contact_id: form.contact_id || null, assigned_to: form.assigned_to || null });
      setLead(response.data);
      setShowEditModal(false);
      toast.success(updated('Lead'));
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'update', entity: 'lead' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async () => {
    try {
      setSaving(true);
      const payload = {
        ...convertForm,
        // Blank → omit so the server defaults the deal value from the lead's estimated_value.
        deal_value: convertForm.deal_value !== '' && convertForm.deal_value != null ? parseFloat(convertForm.deal_value) : undefined,
        // When not creating new records, optionally link an existing company/contact.
        company_id: convertForm.create_company ? null : (convertForm.company_id || null),
        contact_id: convertForm.create_contact ? null : (convertForm.contact_id || null),
      };
      const res = await leadService.convert(id, payload);
      setShowConvertModal(false);
      setConvertedDealId(res?.data?.deal?.id ?? null);
      await fetchLead();
      await fetchDeals();
      toast.success(t('crm:leads.convertedToast'));
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'update', entity: 'lead' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({ title: t('crm:leads.delete'), message: `${t('crm:shared.confirmDeleteItem')} ${lead.title}`, confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      setSaving(true);
      await leadService.delete(id);
      navigate('/leads');
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'lead' }));
    } finally {
      setSaving(false);
    }
  };

  const openDealModal = (deal = null) => {
    setSelectedDeal(deal);
    setDealForm({
      title: deal?.title || '', pipeline: deal?.pipeline || (pipeline !== 'all' ? pipeline : 'default'), stage: deal?.stage || 'discovery',
      value: deal?.value || '', expected_close_date: deal?.expected_close_date || '', assigned_to: deal?.assigned_to || '',
      deal_watcher_id: deal?.deal_watcher_id || '', next_follow_up_at: deal?.next_follow_up_at ? deal.next_follow_up_at.slice(0, 16) : '',
      contact_id: deal?.contact_id || lead.contact_id || '',
    });
    setFormErrors({});
    setShowDealModal(true);
  };

  const saveDeal = async () => {
    if (!dealForm.title.trim()) return setFormErrors({ title: t('crm:leads.dealNameRequired') });
    if (!dealForm.pipeline) return setFormErrors({ pipeline: t('crm:leads.pipelineRequired') });
    try {
      setSaving(true);
      const payload = { ...dealForm, lead_id: lead.id, company_id: selectedDeal ? (selectedDeal.company_id ?? null) : (lead.company_id || null), contact_id: dealForm.contact_id || null, value: dealForm.value || 0, expected_close_date: dealForm.expected_close_date || null, next_follow_up_at: dealForm.next_follow_up_at || null, assigned_to: dealForm.assigned_to || null, deal_watcher_id: dealForm.deal_watcher_id || null };
      if (selectedDeal) await dealService.update(selectedDeal.id, payload);
      else await dealService.create(payload);
      setShowDealModal(false);
      await fetchDeals();
      toast.success(selectedDeal ? updated('Deal') : created('Deal'));
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'deal' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const deleteDeal = async (deal) => {
    const ok = await confirm({ title: t('crm:leads.deleteDealTitle'), message: t('crm:leads.deleteDealMessage', { title: deal?.title || '' }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      setSaving(true);
      await dealService.delete(deal.id);
      await fetchDeals();
      toast.success(deleted('Deal'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'deal' }));
    } finally {
      setSaving(false);
    }
  };

  const updateDealStage = async (deal, stage) => {
    setDeals((rows) => rows.map((row) => row.id === deal.id ? { ...row, stage } : row));
    try {
      await dealService.update(deal.id, { stage });
      toast.success(t('crm:leads.dealStageUpdated'));
    } catch (err) {
      setDeals((rows) => rows.map((row) => row.id === deal.id ? deal : row));
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the deal stage' }));
    }
  };

  const openNoteModal = (note = null) => {
    setSelectedNote(note);
    setNoteForm({ title: note?.title || '', type: note?.type || 'general', content: note?.content || '' });
    setFormErrors({});
    setShowNoteModal(true);
  };

  const saveNote = async () => {
    if (!noteForm.title.trim()) return setFormErrors({ title: t('crm:leads.noteTitleRequired') });
    try {
      setSaving(true);
      if (selectedNote) await leadService.updateNote(id, selectedNote.id, noteForm);
      else await leadService.createNote(id, noteForm);
      setShowNoteModal(false);
      await fetchNotes();
      toast.success(selectedNote ? updated('Note') : created('Note'));
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'note' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const deleteNote = async (note) => {
    const ok = await confirm({ title: t('crm:leads.deleteNoteTitle'), message: t('crm:leads.deleteNoteMessage', { title: note?.title || '' }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      setSaving(true);
      await leadService.deleteNote(id, note.id);
      await fetchNotes();
      toast.success(deleted('Note'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'note' }));
    } finally {
      setSaving(false);
    }
  };

  const exportNotes = async () => {
    try {
      const blob = await leadService.exportNotes(id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lead-notes-${id}.csv`;
      // A detached anchor's click() does not trigger a download in Firefox.
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:leads.exportNotesFailed') }));
    }
  };

  const exportDeals = () => {
    if (filteredDeals.length === 0) {
      toast.error(t('crm:leads.noDealsToExport'));
      return;
    }
    const headers = [t('crm:leads.csvDealName'), t('crm:leads.csvStage'), t('crm:leads.csvValue'), t('crm:leads.csvCloseDate'), t('crm:leads.csvNextFollowUp'), t('crm:leads.csvDealAgent')];
    const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredDeals.map((deal) => [
      deal.title || '',
      stageLabels[deal.stage] || deal.stage || '',
      deal.value || 0,
      deal.expected_close_date ? formatDate(deal.expected_close_date) : '',
      deal.next_follow_up_at ? formatDate(deal.next_follow_up_at) : '',
      deal.assignee?.name || '',
    ]);
    const csv = [headers.map(escape).join(','), ...rows.map((row) => row.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lead-deals-${id}.csv`;
    // A detached anchor's click() does not trigger a download in Firefox.
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Keyboard shortcuts (E edit · N note → notes · T task → deals · Esc close edit)
  useRecordShortcuts({
    enabled: !!lead,
    onEdit: openEditModal,
    onNote: () => switchTab('notes'),
    onTask: () => switchTab('deals'),
    onEscape: () => setShowEditModal(false),
  });

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={() => window.location.reload()} />;
  if (!lead) return <EmptyState title={t('crm:leads.notFound')} />;

  const isConverted = lead.stage === 'won' || lead.stage === 'lost';
  const websiteVal = lead.website || lead.company?.website || '';
  const websiteHref = websiteVal ? (websiteVal.startsWith('http') ? websiteVal : `https://${websiteVal}`) : null;

  const TABS = [
    { key: 'overview', label: t('crm:fields.overview'), icon: ICONS.overview },
    { key: 'deals', label: t('crm:fields.deals'), icon: ICONS.deals, count: deals.length },
    { key: 'notes', label: t('crm:fields.notes'), icon: ICONS.notes, count: notes.length },
    { key: 'followups', label: t('crm:shared.followUps'), icon: ICONS.followups },
    { key: 'documents', label: t('crm:shared.documents'), icon: ICONS.documents },
  ];

  const statTiles = [
    { key: 'deals', label: t('crm:fields.deals'), value: deals.length, icon: ICONS.deals, onClick: () => switchTab('deals') },
    { key: 'value', label: t('crm:fields.value'), value: lead.estimated_value == null || lead.estimated_value === '' ? '—' : formatCurrency(Number(lead.estimated_value)), subtitle: t('crm:leads.estimatedSubtitle'), icon: ICONS.deals, bg: 'bg-amber-50', iconColor: 'text-amber-600' },
    { key: 'notes', label: t('crm:fields.notes'), value: notes.length, icon: ICONS.notes, bg: 'bg-orange-50', iconColor: 'text-orange-600', onClick: () => switchTab('notes') },
    { key: 'companies', label: t('crm:fields.company'), value: lead.company ? 1 : 0, icon: ICONS.companies, bg: 'bg-emerald-50', iconColor: 'text-emerald-600', onClick: () => lead.company && navigate(`/companies/${lead.company.id}`) },
    { key: 'contacts', label: t('crm:fields.contact'), value: lead.contact ? 1 : 0, icon: ICONS.contacts, bg: 'bg-primary-50', iconColor: 'text-primary-700', onClick: () => lead.contact && navigate(`/contacts/${lead.contact.id}`) },
  ];

  const headerBadges = (
    <>
      <Badge color={stageBadgeColor[lead.stage] || 'gray'}>{stageLabels[lead.stage] || lead.stage}</Badge>
      <Badge color={sourceBadgeColor[lead.source] || 'gray'}>{formatSource(lead.source)}</Badge>
      {follow && (follow.tone === 'red' || follow.tone === 'orange') && (
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${follow.tone === 'red' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'}`}>{follow.text}</span>
      )}
    </>
  );

  const metaParts = [
    lead.company ? (
      <button onClick={() => navigate(`/companies/${lead.company.id}`)} className="text-primary-600 hover:underline">{lead.company.name}</button>
    ) : null,
    lead.contact ? (
      <button onClick={() => navigate(`/contacts/${lead.contact.id}`)} className="text-primary-600 hover:underline">{lead.contact.full_name}</button>
    ) : null,
    <span>{t('crm:shared.ownerLabel')} <span className="font-medium text-slate-700">{leadOwner?.name || t('crm:fields.unassigned')}</span></span>,
    lead.next_follow_up_at ? <span>{t('crm:leads.nextFollowUpLabel', { date: formatDate(lead.next_follow_up_at) })}</span> : null,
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

  const leadAvatar = (
    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
    </div>
  );

  const linkedDealId = convertedDealId ?? deals[0]?.id ?? null;

  const headerActions = (
    <RecordActionBar
      onFollowUp={() => setShowFollowUpModal(true)}
      onMeet={() => setShowMeetModal(true)}
      extras={
        <>
          {canCreate && (
            <CircleActionButton
              label={t('crm:leads.convertAction')}
              title={isConverted || deals.length > 0 ? t('crm:leads.convertDisabledTitle') : t('crm:leads.convertTitle')}
              onClick={openConvertModal}
              disabled={isConverted || deals.length > 0}
              icon={(
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                </svg>
              )}
            />
          )}
          {linkedDealId && (
            <CircleActionButton
              label={t('crm:fields.deal')}
              title={t('crm:leads.openLinkedDeal')}
              onClick={() => navigate(`/deals/${linkedDealId}`)}
              icon={(
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3 0h.008v.008H18V10.5Zm-12 0h.008v.008H6V10.5Z" />
                </svg>
              )}
            />
          )}
        </>
      }
      summarize={<SummarizeButton entity="lead" id={lead.id} />}
    />
  );

  const menuItems = [
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: openEditModal }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), danger: true, onClick: handleDelete }] : []),
  ];

  /* ── Overview tab ──────────────────────────────────────────────────────── */
  const renderOverview = () => (
    <div className="space-y-3">
      <StatRow stats={statTiles} className="grid grid-cols-2 gap-3 lg:grid-cols-5" />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-3 lg:col-span-2">
          {/* Key Information */}
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:shared.keyInformation')}</h3>
              {canEdit && <Tooltip title={t('crm:leads.editAllTitle')} description={t('crm:leads.editAllDesc')}><button onClick={openEditModal} className="text-xs font-medium text-primary-600 hover:text-primary-700">{t('crm:shared.editAll')}</button></Tooltip>}
            </div>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <InlineField label={t('crm:fields.title')} value={lead.title} onSave={(v) => saveLeadField('title', v)} />
              <InlineField label={t('crm:fields.source')} value={lead.source || ''} options={sourceFormOptions} display={(v) => formatSource(v)} onSave={(v) => saveLeadField('source', v)} />
              <InlineField label={t('crm:fields.stage')} value={lead.stage || 'new'} options={stageFormOptions} display={(v) => stageLabels[v] || v} onSave={(v) => saveLeadField('stage', v)} />
              <InlineField
                label={t('crm:fields.estimatedValue')}
                value={lead.estimated_value ?? ''}
                type="number"
                placeholder={t('crm:leads.addEstimatedValue')}
                display={(v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? <span className="text-slate-400">--</span> : formatCurrency(Number(v)))}
                onSave={(v) => saveLeadField('estimated_value', v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v))}
              />
              <InlineField label={t('crm:leads.mobile')} value={lead.mobile || lead.contact?.phone || ''} copyable onSave={(v) => saveLeadField('mobile', v)} />
              <InlineField label={t('crm:fields.website')} value={websiteVal} onSave={(v) => saveLeadField('website', v)}
                extraIcon={websiteHref ? <Tooltip title={t('crm:leads.openWebsite')} description={t('crm:leads.openWebsiteDesc')}><a href={websiteHref} target="_blank" rel="noopener noreferrer" className="text-slate-300 hover:text-primary-600"><ExternalLinkIcon /></a></Tooltip> : null}
              />
              <InlineField label={t('crm:fields.country')} value={lead.country || ''} options={countryOptions} onSave={(v) => saveLeadField('country', v)} />
              <InlineField label={t('crm:fields.address')} value={lead.address || ''} onSave={(v) => saveLeadField('address', v)} />
              <InlineField label={t('crm:fields.nextFollowUp')} value={lead.next_follow_up_at ? lead.next_follow_up_at.slice(0, 16) : ''} type="datetime-local" display={(v) => v ? formatDateTime(v) : <span className="text-slate-400">--</span>} onSave={(v) => saveLeadField('next_follow_up_at', v)} />
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <InlineField label={t('crm:fields.description')} value={lead.description || ''} type="textarea" onSave={(v) => saveLeadField('description', v)} />
            </div>
          </Card>

          <DynamicDetailFields
            entityType="lead"
            record={lead}
            onSave={async (patch) => {
              await leadService.update(id, { custom_fields: { ...(lead.custom_fields || {}), ...patch } });
              await fetchLead({ silent: true });
            }}
          />
        </div>

        {/* Side column */}
        <div className="space-y-3">
          <RelatedRecordsCard
            title={t('crm:fields.companies')} count={lead.company ? 1 : 0} icon={ICONS.companies}
            items={lead.company ? [lead.company] : []}
            onItemClick={(c) => navigate(`/companies/${c.id}`)}
            onAdd={canEdit ? openEditModal : undefined}
            emptyText={t('crm:leads.noCompanyLinked')}
            renderItem={(c) => (
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary-100 text-[10px] font-bold text-primary-700">{getInitials(c.name)}</div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{c.name}</p>
                  {(c.email || c.industry) && <p className="truncate text-[11px] text-slate-500">{c.email || c.industry}</p>}
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:fields.contacts')} count={lead.contact ? 1 : 0} icon={ICONS.contacts}
            items={lead.contact ? [lead.contact] : []}
            onItemClick={(c) => navigate(`/contacts/${c.id}`)}
            onAdd={canEdit ? openEditModal : undefined}
            emptyText={t('crm:leads.noContactLinked')}
            renderItem={(c) => (
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-[10px] font-bold text-primary-700">{getInitials(c.full_name)}</div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{c.full_name}</p>
                  {(c.email || c.phone) && <p className="truncate text-[11px] text-slate-500">{c.email || formatPhoneDisplay(c.phone, { country: c.country })}</p>}
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:fields.deals')} count={deals.length} icon={ICONS.deals}
            items={deals}
            onItemClick={(d) => navigate(`/deals/${d.id}`)}
            onAdd={canCreate ? () => openDealModal() : undefined}
            onViewAll={() => switchTab('deals')}
            emptyText={t('crm:contacts.dealsEmpty')}
            renderItem={(d) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{d.title}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge color={DEAL_STAGE_BADGE_COLOR[d.stage] || 'gray'}>{stageLabels[d.stage] || d.stage}</Badge>
                  <span className="text-xs font-medium text-slate-700">{formatCurrency(d.value || 0)}</span>
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:fields.notes')} count={notes.length} icon={ICONS.notes}
            items={notes} maxRows={3}
            onItemClick={(n) => openNoteModal(n)}
            onAdd={canCreate ? () => openNoteModal() : undefined}
            onViewAll={() => switchTab('notes')}
            emptyText={t('crm:shared.noNotes')}
            renderItem={(n) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{n.title}</p>
                <p className="text-[11px] text-slate-400">{noteTypeLabels[n.type] || n.type} · {relativeTime(n.created_at)}</p>
              </div>
            )}
          />
          <EnrolledWorkflows entityType="lead" entityId={id} />
          <RecordMetaCard
            owner={leadOwner?.name}
            createdAt={lead.created_at}
            updatedAt={lead.updated_at}
            extraRows={[
              { label: t('crm:fields.leadId'), value: <span className="inline-flex items-center font-mono text-[11px]">{lead.id}<CopyButton value={String(lead.id)} label={t('crm:shared.copyId')} /></span> },
              { label: t('crm:leads.addedBy'), value: lead.creator?.name || empty },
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
      case 'deals':
        return (
          <>
            <div className="mb-5 flex flex-wrap items-center gap-2">
              {canCreate && <Tooltip title={t('crm:leads.addDealTitle')} description={t('crm:leads.addDealDesc')}><span className="inline-flex"><Button onClick={() => openDealModal()}>{t('crm:contacts.addDeal')}</Button></span></Tooltip>}
              <Tooltip title={t('crm:leads.exportDealsTitle')} description={t('crm:leads.exportDealsDesc')}><span className="inline-flex"><Button variant="secondary" onClick={exportDeals}>{t('common:actions.export')}</Button></span></Tooltip>
            </div>
            <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select label={t('crm:fields.pipeline')} id="pipeline-filter" options={pipelineOptions} value={pipeline} onChange={(e) => setPipeline(e.target.value)} />
              <Input label={t('crm:leads.searchLabel')} id="deal-search" placeholder={t('crm:leads.searchPlaceholder')} value={dealSearch} onChange={(e) => setDealSearch(e.target.value)} />
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
              <DataTable
                columns={dealColumns}
                data={filteredDeals}
                actions={dealActions}
                emptyMessage={t('crm:leads.noDealsYet')}
                hideToolbar
              />
            </div>
          </>
        );
      case 'notes':
        return (
          <>
            <div className="mb-5 flex flex-wrap items-center gap-2">
              {canCreate && <Tooltip title={t('crm:leads.addNoteTitle')} description={t('crm:leads.addNoteDesc')}><span className="inline-flex"><Button onClick={() => openNoteModal()}>{t('crm:leads.addNoteBtn')}</Button></span></Tooltip>}
              <Tooltip title={t('crm:leads.exportNotesTitle')} description={t('crm:leads.exportNotesDesc')}><span className="inline-flex"><Button variant="secondary" onClick={exportNotes}>{t('common:actions.export')}</Button></span></Tooltip>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
              <DataTable
                columns={noteColumns}
                data={sortedNotes}
                actions={noteActions}
                emptyMessage={t('crm:leads.noNotesText')}
                hideToolbar
              />
            </div>
          </>
        );
      case 'followups':
        return <RecordFollowUps recordType="lead" recordId={id} recordLabel={lead.title} />;
      case 'documents':
        return <RecordDocuments documentableType="lead" documentableId={lead.id} canEdit={canEdit} canDelete={canDelete} onFlash={(m) => toast.success(m)} />;
      default:
        return null;
    }
  };

  return (
    <>
      <RecordDetailShell
        pageTitle={lead.title}
        avatar={leadAvatar}
        title={lead.title}
        badges={headerBadges}
        subtitle={headerSubtitle}
        onBack={() => navigate('/leads')}
        backLabel={t('crm:fields.leads')}
        actions={headerActions}
        menuItems={menuItems}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={switchTab}
      >
        {renderTab()}
      </RecordDetailShell>

      {/* Modals (preserved) */}
      <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title={t('crm:leads.edit')} placement="right" footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowEditModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handleUpdate} disabled={saving}>{saving ? t('common:actions.loading') : t('crm:shared.saveChanges')}</Button></div>}>
        {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
        <div className="space-y-4"><Input label={t('crm:fields.title')} id="title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={formErrors.title} /><Select label={t('crm:fields.source')} id="source" options={sourceFormOptions} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /><Select label={t('crm:fields.stage')} id="stage" options={stageFormOptions} value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} /><Textarea label={t('crm:fields.description')} id="description" rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /><Select label={t('crm:fields.company')} id="company_id" options={companyFormOptions} value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })} /><Select label={t('crm:fields.contact')} id="contact_id" options={contactFormOptions} value={form.contact_id} onChange={(e) => setForm({ ...form, contact_id: e.target.value })} /><Select label={t('crm:fields.assignedTo')} id="assigned_to" options={employeeOptions} value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} searchable /></div>
      </Modal>

      <Modal isOpen={showConvertModal} onClose={() => setShowConvertModal(false)} title={t('crm:leads.convert')} placement="right" footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowConvertModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handleConvert} disabled={saving}>{saving ? t('common:actions.loading') : t('crm:leads.convert')}</Button></div>}>
        {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
        <p className="text-sm text-slate-600 mb-4">{t('crm:leads.convertIntro')}</p>
        <div className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-semibold"><Checkbox checked={convertForm.create_contact} onChange={(e) => setConvertForm({ ...convertForm, create_contact: e.target.checked })} />{t('crm:leads.createPrefix')} {t('crm:fields.contact')}</label>
          {convertForm.create_contact ? (
            <><Input label={t('crm:fields.firstName')} id="contact_first_name" value={convertForm.contact_first_name} onChange={(e) => setConvertForm({ ...convertForm, contact_first_name: e.target.value })} /><Input label={t('crm:fields.lastName')} id="contact_last_name" value={convertForm.contact_last_name} onChange={(e) => setConvertForm({ ...convertForm, contact_last_name: e.target.value })} /><Input label={t('crm:fields.email')} id="contact_email" type="email" value={convertForm.contact_email} onChange={(e) => setConvertForm({ ...convertForm, contact_email: e.target.value })} /></>
          ) : (
            <Select label={`${t('crm:leads.useExisting')} ${t('crm:fields.contact')}`} id="convert_contact_id" options={contactFormOptions} value={convertForm.contact_id} onChange={(e) => setConvertForm({ ...convertForm, contact_id: e.target.value })} searchable />
          )}
          <label className="flex items-center gap-2 text-sm font-semibold"><Checkbox checked={convertForm.create_company} onChange={(e) => setConvertForm({ ...convertForm, create_company: e.target.checked })} />{t('crm:leads.createPrefix')} {t('crm:fields.company')}</label>
          {convertForm.create_company ? (
            <Input label={t('crm:fields.name')} id="company_name" value={convertForm.company_name} onChange={(e) => setConvertForm({ ...convertForm, company_name: e.target.value })} />
          ) : (
            <Select label={`${t('crm:leads.useExisting')} ${t('crm:fields.company')}`} id="convert_company_id" options={companyFormOptions} value={convertForm.company_id} onChange={(e) => setConvertForm({ ...convertForm, company_id: e.target.value })} searchable />
          )}
          <label className="flex items-center gap-2 text-sm font-semibold"><Checkbox checked={convertForm.create_deal} onChange={(e) => setConvertForm({ ...convertForm, create_deal: e.target.checked })} />{t('crm:leads.createPrefix')} {t('crm:fields.deal')}</label>
          {convertForm.create_deal && <><Input label={t('crm:fields.title')} id="deal_title" value={convertForm.deal_title} onChange={(e) => setConvertForm({ ...convertForm, deal_title: e.target.value })} /><Input label={t('crm:fields.value')} id="deal_value" type="number" value={convertForm.deal_value} onChange={(e) => setConvertForm({ ...convertForm, deal_value: e.target.value })} /><Select label={t('crm:fields.stage')} id="deal_stage" options={dealStageOptions} value={convertForm.deal_stage} onChange={(e) => setConvertForm({ ...convertForm, deal_stage: e.target.value })} /></>}
        </div>
      </Modal>

      <Modal isOpen={showDealModal} onClose={() => setShowDealModal(false)} title={selectedDeal ? t('crm:leads.editDeal') : t('crm:leads.addDealModal')} placement="right" footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowDealModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={saveDeal} disabled={saving}>{saving ? t('crm:shared.savingEllipsis') : t('crm:shared.save')}</Button></div>}>
        {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
        <div className="space-y-4"><Input label={t('crm:fields.dealName')} id="deal-name" required value={dealForm.title} onChange={(e) => setDealForm({ ...dealForm, title: e.target.value })} error={formErrors.title} /><Select label={t('crm:fields.pipeline')} id="deal-pipeline" required options={dealPipelineOptions} value={dealForm.pipeline} onChange={(e) => setDealForm({ ...dealForm, pipeline: e.target.value })} error={formErrors.pipeline} /><Select label={t('crm:fields.stage')} id="deal-stage" options={dealStageOptions} value={dealForm.stage} onChange={(e) => setDealForm({ ...dealForm, stage: e.target.value })} /><Input label={t('crm:fields.value')} id="deal-value" type="number" value={dealForm.value} onChange={(e) => setDealForm({ ...dealForm, value: e.target.value })} /><Input label={t('crm:fields.closeDate')} id="deal-close" type="date" value={dealForm.expected_close_date} onChange={(e) => setDealForm({ ...dealForm, expected_close_date: e.target.value })} /><Select label={t('crm:fields.dealAgent')} id="deal-agent" options={employeeOptions} value={dealForm.assigned_to} onChange={(e) => setDealForm({ ...dealForm, assigned_to: e.target.value })} searchable /><Select label={t('crm:fields.dealWatcher')} id="deal-watcher" options={employeeOptions} value={dealForm.deal_watcher_id} onChange={(e) => setDealForm({ ...dealForm, deal_watcher_id: e.target.value })} searchable /><Input label={t('crm:fields.nextFollowUp')} id="deal-follow" type="datetime-local" value={dealForm.next_follow_up_at} onChange={(e) => setDealForm({ ...dealForm, next_follow_up_at: e.target.value })} /><Select label={t('crm:fields.contactDetails')} id="deal-contact" options={contactFormOptions} value={dealForm.contact_id} onChange={(e) => setDealForm({ ...dealForm, contact_id: e.target.value })} searchable /></div>
      </Modal>

      <Modal isOpen={showNoteModal} onClose={() => setShowNoteModal(false)} title={selectedNote ? t('crm:leads.noteDetails') : t('crm:leads.addNoteModal')} placement="right" footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowNoteModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={saveNote} disabled={saving}>{saving ? t('crm:shared.savingEllipsis') : t('crm:shared.save')}</Button></div>}>
        {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
        <div className="space-y-4"><Input label={t('crm:fields.noteTitle')} id="note-title" required value={noteForm.title} onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })} error={formErrors.title} /><Select label={t('crm:fields.noteType')} id="note-type" options={noteTypeOptions} value={noteForm.type} onChange={(e) => setNoteForm({ ...noteForm, type: e.target.value })} /><Textarea label={t('crm:fields.noteContent')} id="note-content" rows={6} value={noteForm.content} onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })} /><Input label={t('crm:fields.linkedLead')} id="linked-lead" value={lead.title} readOnly /></div>
      </Modal>

      <GmailComposeModal
        open={!!emailTarget}
        onClose={() => setEmailTarget(null)}
        to={emailTarget?.email || ''}
        entityType="contact"
        entityId={emailTarget?.id}
      />

      <FollowUpFormModal
        open={showFollowUpModal}
        onClose={() => setShowFollowUpModal(false)}
        entityType="lead"
        entityId={lead.id}
        entityLabel={lead.title}
        onCreated={() => fetchLead({ silent: true })}
      />

      <MeetingFormModal
        open={showMeetModal}
        onClose={() => setShowMeetModal(false)}
        defaultConferencing="google"
        defaultTitle={t('crm:leads.meetingTitle', { title: lead.title || '' })}
        guestEmail={lead.contact?.email || ''}
        entityType="lead"
        entityId={lead.id}
      />

      <ConfirmDialogEl />
    </>
  );
};

export default LeadDetails;
