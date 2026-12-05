import { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Button,
  Input,
  Select,
  Textarea,
  Table,
  Card,
  Badge,
  Modal,
  Checkbox,
  KebabMenu,
  LoadingState,
  EmptyState,
  ErrorState,
  RecordDetailShell,
  RelatedRecordsCard,
  RecordMetaCard,
  StatRow,
  InlineField,
  SectionEditor,
  FieldRow,
  CopyButton,
  ExternalLinkIcon,
  AssociationPanel,
  RecordActionBar,
  LogCallModal,
} from '../../components';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import SummarizeButton from '../../components/ai/SummarizeButton';
import GmailComposeModal from '../../components/gmail/GmailComposeModal';
import MeetingFormModal from '../../components/calendar/MeetingFormModal';
import FollowUpFormModal from '../../components/follow-ups/FollowUpFormModal';
import RecordFollowUps from '../../components/follow-ups/RecordFollowUps';
import RecordDocuments from '../../components/documents/RecordDocuments';
import EnrolledWorkflows from '../../components/automations/EnrolledWorkflows';
import RevenueTab, { REVENUE_ICON } from '../../components/crm/RevenueTab';
import EngagementScoreCard from '../../components/crm/EngagementScoreCard';
import { engagementBreakdownRows, normalizeEngagementScore } from '../../components/crm/engagement';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { formatPhoneDisplay } from '../../utils/phoneFormat';
import {
  LEAD_STAGE_LABELS,
  LEAD_STAGE_BADGE_COLOR,
  LEAD_STAGE_OPTIONS,
  LEAD_SOURCE_OPTIONS,
  DEAL_STAGE_LABELS,
  DEAL_STAGE_BADGE_COLOR,
  DEAL_STAGE_OPTIONS,
  DEAL_PIPELINE_OPTIONS,
  LEAD_STATUS_OPTIONS,
  LIFECYCLE_STAGE_OPTIONS,
  ACTIVITY_FILTER_OPTIONS,
  CALL_OUTCOME_OPTIONS,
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
import { INVOICE_STATUS_COLORS, INVOICE_STATUS_LABELS } from '../../constants/financeColors';
import { formatDate, formatCurrency } from '../../utils/formatters';
import contactService from '../../services/contactService';
import companyService from '../../services/companyService';
import employeeService from '../../services/employeeService';
import { chat as aiChat } from '../../services/aiService';
import leadService from '../../services/leadService';
import dealService from '../../services/dealService';
import sequencesService from '../../services/sequencesService';
import taskService from '../../services/taskService';
import ConfirmDialog, { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { created, updated, deleted, saved } from '../../constants/messages';
import UserAvatar from '../../components/ui/UserAvatar';
import Toggle from '../../components/ui/Toggle';
import ImageCropModal from '../../components/media/ImageCropModal';
import usePagePermissions from '../../hooks/usePagePermissions';
import useTabParam from '../../hooks/useTabParam';
import useRecordShortcuts from '../../hooks/useRecordShortcuts';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { isValidPhone, PHONE_ERROR, phoneValidator } from '../../utils/phone';
import { downloadFileWithAuth } from '../../utils/downloadFile';
import { fetchAllPages } from '../../utils/exportCsv';

/* ──────────────────────────────────────────────────────────────────────────
   Constants & helpers
   ────────────────────────────────────────────────────────────────────────── */

// Lead/deal stage label + badge-color maps, ticket + task label/color maps, the
// lead-status / lifecycle / activity-filter / call-outcome option lists, and the
// invoice status colors/labels all live in the shared crmOptions/financeColors
// modules so the Contact, Lead, Deal, Ticket and Finance pages stay in sync.
const leadStatusLabelMap = Object.fromEntries(LEAD_STATUS_OPTIONS.map((o) => [o.value, o.label]));
const lifecycleLabelMap = Object.fromEntries(LIFECYCLE_STAGE_OPTIONS.map((o) => [o.value, o.label]));

// SVG path strings for the top tab bar + section icons.
const ICONS = {
  overview: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  followups: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  activities: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  contacts: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  companies: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  leads: 'M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z',
  deals: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  invoices: 'M9 14h6m-6-4h6m2 9l-3-2-3 2-3-2-3 2V5a2 2 0 012-2h10a2 2 0 012 2v14z',
  tickets: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z',
  emails: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  meetings: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  tasks: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  documents: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  attachments: 'M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13',
  notes: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
  prospecting: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
};

const PREFERRED_METHODS = [
  { value: 'Email', label: i18n.t('crm:fields.email') },
  { value: 'Phone', label: i18n.t('crm:fields.phone') },
  { value: 'WhatsApp', label: i18n.t('crm:contacts.methodWhatsapp') },
  { value: 'LinkedIn', label: i18n.t('crm:contacts.methodLinkedin') },
];

const LEAD_SOURCES = [
  { value: 'Referral', label: i18n.t('crm:contacts.sourceReferral') },
  { value: 'Website', label: i18n.t('crm:fields.website') },
  { value: 'Cold Outreach', label: i18n.t('crm:contacts.sourceColdOutreach') },
  { value: 'Event', label: i18n.t('crm:contacts.sourceEvent') },
  { value: 'Social Media', label: i18n.t('crm:contacts.sourceSocialMedia') },
];

const LANGUAGES = [
  { value: 'English', label: 'English' },
  { value: 'Spanish', label: 'Spanish' },
  { value: 'French', label: 'French' },
  { value: 'German', label: 'German' },
  { value: 'Portuguese', label: 'Portuguese' },
];

// Sidebar dropdowns want a leading blank row; derive from the shared canonical lists.
const LEAD_STATUS_FIELD_OPTIONS = withBlankOption(LEAD_STATUS_OPTIONS);
const LIFECYCLE_STAGE_FIELD_OPTIONS = withBlankOption(LIFECYCLE_STAGE_OPTIONS);

const EMAIL_VALIDATOR = (v) => (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? i18n.t('crm:shared.invalidEmail') : '');

// Field descriptors for the "Edit fields" bulk editor in the Key Information
// section — edit many fields, then persist them all in one save. Mirrors the
// per-field InlineFields rendered in view mode so both stay in sync.
const CONTACT_KEY_INFO_FIELDS = [
  { key: 'first_name', label: i18n.t('crm:fields.firstName') },
  { key: 'last_name', label: i18n.t('crm:fields.lastName') },
  { key: 'position', label: i18n.t('crm:fields.jobTitle') },
  { key: 'email', label: i18n.t('crm:fields.email'), type: 'email', validator: EMAIL_VALIDATOR },
  { key: 'phone', label: i18n.t('crm:fields.phoneNumber') },
  { key: 'mobile_phone', label: i18n.t('crm:fields.mobilePhone') },
  { key: 'website', label: i18n.t('crm:fields.website') },
  { key: 'linkedin_url', label: i18n.t('crm:contacts.linkedinLabel') },
  { key: 'address', label: i18n.t('crm:fields.address') },
  { key: 'city', label: i18n.t('crm:fields.city') },
  { key: 'state', label: i18n.t('crm:fields.state') },
  { key: 'country', label: i18n.t('crm:fields.country') },
  { key: 'postal_code', label: i18n.t('crm:fields.postalCode') },
  { key: 'preferred_contact_method', label: i18n.t('crm:fields.preferredMethod'), options: PREFERRED_METHODS },
  { key: 'language', label: i18n.t('crm:fields.language'), options: LANGUAGES },
  { key: 'do_not_contact', label: i18n.t('crm:fields.doNotContact'), type: 'toggle' },
];

// Legacy client-side engagement score derived from the contact's linked
// records. Only used as a fallback when the API sent neither `engagement_score`
// nor `engagement_breakdown` (older payloads); the server score wins otherwise.
function computeContactScore(contact) {
  if (!contact) return 0;
  const leads = contact.leads_count ?? contact.leads?.length ?? 0;
  const deals = contact.deals?.length ?? 0;
  const won = (contact.deals || []).filter((d) => d.stage === 'won').length;
  const emails = contact.emails?.length ?? 0;
  const meetings = contact.meetings?.length ?? 0;
  const tasks = contact.tasks?.length ?? 0;
  const tickets = contact.tickets_count ?? contact.tickets?.length ?? 0;
  let s = leads * 5 + deals * 10 + won * 15 + emails * 3 + meetings * 6 + tasks * 2 + tickets * 2;
  if (contact.do_not_contact) s = Math.round(s * 0.5);
  return Math.max(0, Math.min(100, s));
}

// Per-signal rows for the legacy client-side score (same inputs + halving).
function computeContactScoreRows(contact) {
  if (!contact) return [];
  const w = contact.do_not_contact ? 0.5 : 1;
  return [
    { key: 'leads', label: i18n.t('crm:fields.leads'), pts: Math.round((contact.leads_count ?? contact.leads?.length ?? 0) * 5 * w) },
    { key: 'deals', label: i18n.t('crm:fields.deals'), pts: Math.round((contact.deals?.length ?? 0) * 10 * w) },
    { key: 'won_deals', label: i18n.t('crm:contacts.wonDealsRow'), pts: Math.round((contact.deals || []).filter((d) => d.stage === 'won').length * 15 * w) },
    { key: 'emails', label: i18n.t('crm:contacts.emailsRow'), pts: Math.round((contact.emails?.length ?? 0) * 3 * w) },
    { key: 'meetings', label: i18n.t('crm:contacts.meetings'), pts: Math.round((contact.meetings?.length ?? 0) * 6 * w) },
    { key: 'tasks', label: i18n.t('crm:contacts.tasks'), pts: Math.round((contact.tasks?.length ?? 0) * 2 * w) },
    { key: 'tickets', label: i18n.t('crm:contacts.ticketsRow'), pts: Math.round((contact.tickets_count ?? contact.tickets?.length ?? 0) * 2 * w) },
  ].filter((p) => p.pts > 0);
}

// Server-computed engagement score + breakdown, falling back to the legacy
// client formula ONLY when the payload carries neither field.
function resolveContactEngagement(contact) {
  if (!contact) return { score: null, rows: [] };
  const hasServerScore = contact.engagement_score !== null && contact.engagement_score !== undefined;
  const hasServerBreakdown = contact.engagement_breakdown !== null && contact.engagement_breakdown !== undefined;
  if (!hasServerScore && !hasServerBreakdown) {
    return { score: computeContactScore(contact), rows: computeContactScoreRows(contact) };
  }
  return {
    score: normalizeEngagementScore(contact.engagement_score),
    rows: engagementBreakdownRows(contact.engagement_breakdown) || [],
  };
}

// The contact's notes live in one `notes` string (entries split by a blank
// line). Pair each entry with its 'note.added' activity (real author + time);
// notes written before that was logged have none.
function pairContactNotes(contact) {
  const unused = [...(contact.note_activities || [])];
  return (contact.notes || '')
    .split('\n\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((body) => {
      const idx = unused.findIndex((log) => (log.body || '').trim() === body);
      const log = idx >= 0 ? unused.splice(idx, 1)[0] : null;
      return { body, log };
    });
}

// Build the Activities timeline from the contact's real linked records
// (leads, deals, tickets, emails, meetings, tasks, notes) plus its creation.
// Mirrors the Company page.
function buildContactActivities(contact, notes = []) {
  if (!contact) return [];
  const acts = [];
  notes.forEach(({ body, log }, i) => acts.push({
    id: log ? `note-${log.id}` : `contact-note-${i}`,
    type: 'note',
    description: i18n.t('crm:contacts.actNote', { body: body.length > 140 ? `${body.slice(0, 140)}…` : body }),
    user: log?.user ? { name: log.user } : null,
    created_at: log?.created_at || null,
  }));
  (contact.leads || []).forEach((l) => acts.push({ id: `lead-${l.id}`, type: 'lead', description: i18n.t('crm:contacts.actLead', { title: l.title, stage: LEAD_STAGE_LABELS[l.stage] || l.stage || i18n.t('crm:contacts.actActive') }), created_at: l.updated_at || l.created_at }));
  (contact.deals || []).forEach((d) => acts.push({ id: `deal-${d.id}`, type: 'deal', description: i18n.t('crm:contacts.actDeal', { title: d.title, stage: DEAL_STAGE_LABELS[d.stage] || d.stage || i18n.t('crm:contacts.actActive') }), created_at: d.updated_at || d.created_at }));
  (contact.tickets || []).forEach((t) => acts.push({ id: `ticket-${t.id}`, type: 'ticket', description: i18n.t('crm:contacts.actTicket', { id: t.id, title: t.title, status: TICKET_STATUS_LABELS[t.status] || t.status || i18n.t('crm:contacts.actOpen') }), created_at: t.updated_at || t.created_at }));
  (contact.emails || []).forEach((e) => acts.push({ id: `email-${e.id}`, type: 'email', description: i18n.t('crm:contacts.actEmail', { subject: e.subject || i18n.t('crm:shared.noSubject') }), user: e.user ? { name: e.user } : null, created_at: e.created_at }));
  (contact.calls || []).forEach((c) => acts.push({ id: `call-${c.id}`, type: 'call', description: c.description || i18n.t('crm:contacts.actLoggedCall'), user: c.user ? { name: c.user } : null, created_at: c.created_at }));
  (contact.meetings || []).forEach((m) => acts.push({ id: `meeting-${m.id}`, type: 'meeting', description: i18n.t('crm:contacts.actMeeting', { title: m.title }), created_at: m.meeting_date || m.created_at }));
  (contact.tasks || []).forEach((t) => acts.push({ id: `task-${t.id}`, type: 'task', description: t.status === 'completed' ? i18n.t('crm:contacts.actTaskCompleted', { title: t.title }) : i18n.t('crm:contacts.actTask', { title: t.title }), created_at: t.updated_at || t.created_at }));
  const dated = acts.filter((a) => a.created_at).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  // Older notes have no recorded date: list them after everything dated, just
  // above the creation entry, rather than invent a time for them.
  const undated = acts.filter((a) => !a.created_at);
  const created = contact.created_at
    ? [{ id: 'contact-created', type: 'created', description: i18n.t('crm:contacts.actCreated'), user: contact.creator?.name ? { name: contact.creator.name } : null, created_at: contact.created_at }]
    : [];
  return [...dated, ...undated, ...created];
}

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

function relativeTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 30) return i18n.t('crm:shared.justNow');
  if (diff < 60) return i18n.t('crm:shared.secondsAgo', { count: Math.floor(diff) });
  if (diff < 3600) return i18n.t('crm:shared.minutesAgo', { count: Math.floor(diff / 60) });
  if (diff < 86400) return i18n.t('crm:shared.hoursAgo', { count: Math.floor(diff / 3600) });
  if (diff < 604800) return i18n.t('crm:shared.daysAgo', { count: Math.floor(diff / 86400) });
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatFileSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ──────────────────────────────────────────────────────────────────────────
   Tiny presentational components used by the page only
   ────────────────────────────────────────────────────────────────────────── */

// HubSpot-style circular icon action button with a label below it.
// "+ Log Activity" split button — pick the kind of activity to log (Note, Email,
// Call, Meeting, Task) instead of always jumping straight to "Log Call".
const LOG_ACTIVITY_OPTIONS = [
  { key: 'note', label: i18n.t('crm:contacts.logNote'), d: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
  { key: 'email', label: i18n.t('crm:contacts.logEmail'), d: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
  { key: 'call', label: i18n.t('crm:contacts.logCall'), d: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.95.68l1.5 4.49a1 1 0 01-.5 1.21l-2.26 1.13a11 11 0 005.52 5.52l1.13-2.26a1 1 0 011.21-.5l4.49 1.5a1 1 0 01.68.95V19a2 2 0 01-2 2h-1C9.72 21 3 14.28 3 6V5z' },
  { key: 'meeting', label: i18n.t('crm:contacts.logMeeting'), d: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
  { key: 'task', label: i18n.t('crm:contacts.logTask'), d: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
];

function AiBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-primary-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
      <svg className="h-2.5 w-2.5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L14 8L20 10L14 12L12 18L10 12L4 10L10 8L12 2Z" /></svg>
      AI
    </span>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Main component
   ────────────────────────────────────────────────────────────────────────── */

const ContactDetails = () => {
  const { t } = useTranslation('crm');
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [contact, setContact] = useState(null);
  const [companies, setCompanies] = useState([]);
  // "Add Company" association panel (link existing OR create new company).
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [companyPanelSaving, setCompanyPanelSaving] = useState(false);
  const [companyPanelError, setCompanyPanelError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Local-only state covering fields/timeline the backend doesn't yet support.
  const [extended, setExtended] = useState({});
  const [activityList, setActivityList] = useState([]);
  const [emailList, setEmailList] = useState([]);
  const [meetingList, setMeetingList] = useState([]);
  const [taskList, setTaskList] = useState([]);
  const [fileList, setFileList] = useState([]);
  const [noteList, setNoteList] = useState([]);
  const [score, setScore] = useState(null); // null = not scored yet (never a made-up 0)

  // UI state
  const [activeTab, switchTab] = useTabParam('overview');
  const [showEditModal, setShowEditModal] = useState(false);
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', phone: '', position: '', company_id: '', notes: '' });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Owner reassignment
  const [showOwnerModal, setShowOwnerModal] = useState(false);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [ownerDraft, setOwnerDraft] = useState('');
  const [ownerError, setOwnerError] = useState('');
  const [savingOwner, setSavingOwner] = useState(false);

  // Inline note composer
  const [composingNote, setComposingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  // Email / Call / Task / Meeting modals
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [showMeetModal, setShowMeetModal] = useState(false);
  const [callForm, setCallForm] = useState({ duration: '', outcome: '', notes: '' });
  const [taskForm, setTaskForm] = useState({ title: '', priority: 'medium', due_date: '', assignee_id: '' });

  // Avatar upload (persisted to the backend). `avatarUrl` holds an optimistic
  // local preview during upload; once saved we read from `contact.avatar_url`.
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [cropFile, setCropFile] = useState(null);
  const avatarInputRef = useRef(null);

  // Real-file upload (backend wired)
  const fileInputRef = useRef(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Score breakdown popover
  const [scorePop, setScorePop] = useState(false);

  // Invoices associated with the contact (read-only, fetched on load)
  const [invoiceList, setInvoiceList] = useState([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);

  // Related contacts (contact-to-contact relationships)
  const [relatedList, setRelatedList] = useState([]);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [showAddRelated, setShowAddRelated] = useState(false);
  const [relatedPick, setRelatedPick] = useState('');
  const [relatedLabel, setRelatedLabel] = useState('');
  const [relatedOptions, setRelatedOptions] = useState([]);
  const [savingRelated, setSavingRelated] = useState(false);

  // Prospecting agent (AI outreach suggestions)
  const [prospectingText, setProspectingText] = useState(null);
  const [prospectingLoading, setProspectingLoading] = useState(false);
  const [prospectingError, setProspectingError] = useState(null);

  // Kebab actions: sequence enroll / convert-to-lead / merge / archive
  const [showSequenceModal, setShowSequenceModal] = useState(false);
  const [sequences, setSequences] = useState([]);
  const [sequencePick, setSequencePick] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [converting, setConverting] = useState(false);
  // Inline "Add Lead" modal (stays on the contact's Leads tab, no redirect)
  const [showLeadModal, setShowLeadModal] = useState(false);
  const [leadForm, setLeadForm] = useState({ title: '', source: 'other', stage: 'new', description: '' });
  const [leadErrors, setLeadErrors] = useState({});
  const [leadSaving, setLeadSaving] = useState(false);
  // Inline "Add Deal" modal — link an existing deal OR create a new one
  const [showDealModal, setShowDealModal] = useState(false);
  const [dealMode, setDealMode] = useState('create'); // 'create' | 'link'
  const [dealForm, setDealForm] = useState({ title: '', value: '', stage: 'discovery', pipeline: 'default', description: '' });
  const [dealErrors, setDealErrors] = useState({});
  const [dealSaving, setDealSaving] = useState(false);
  const [existingDeals, setExistingDeals] = useState([]);
  const [existingDealsLoading, setExistingDealsLoading] = useState(false);
  const [dealLinkId, setDealLinkId] = useState('');
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeOptions, setMergeOptions] = useState([]);
  const [mergePick, setMergePick] = useState('');
  const [merging, setMerging] = useState(false);
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [archiving, setArchiving] = useState(false);

  // Key Information bulk-edit toggle
  const [editSection, setEditSection] = useState(null); // null | 'key_info'
  const [savingSection, setSavingSection] = useState(false);

  /* ── Fetch ─────────────────────────────────────────────────────────────── */
  // `silent` refetches in the background without flipping the page-level loading
  // flag — otherwise the `if (loading)` early-return below unmounts the whole
  // detail view (and every open inline editor), discarding unsaved drafts in the
  // other fields. Inline/bulk field saves always refetch silently.
  const fetchContact = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const response = await contactService.getById(id);
      setContact(response.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the contact' }));
    } finally {
      if (!silent) setLoading(false);
    }
  };
  const fetchCompanies = async () => {
    try {
      const response = await companyService.getAll();
      setCompanies(response.data?.items || []);
    } catch (e) { console.error('Failed to load companies', e); }
  };

  useEffect(() => {
    fetchContact();
    fetchCompanies();
    // Preload assignable users so the Task quick-action's assignee dropdown is ready.
    employeeService.getCrmAssignable()
      .then((res) => setAssignableUsers(res.data?.items || res.data || []))
      .catch(() => { /* ignore — owner modal lazy-loads as a fallback */ });
  }, [id]);

  // Derive view-state from the contact once it loads. All real data — the
  // contact API (ContactController::show) returns leads/deals/tickets/emails/
  // meetings/tasks/calls; the lists below are built from those.
  useEffect(() => {
    if (!contact) return;
    setExtended({});
    const notes = pairContactNotes(contact);
    setActivityList(buildContactActivities(contact, notes));
    setEmailList(contact.emails || []);
    setMeetingList(contact.meetings || []);
    setTaskList(contact.tasks || []);
    setNoteList(
      notes.map(({ body, log }, i) => ({
        id: log ? `note-${log.id}` : `contact-note-${i}`,
        body,
        author: { name: log?.user || contact.creator?.name || t('crm:contacts.youLabel') },
        created_at: log?.created_at || contact.updated_at,
      }))
    );
    setScore(resolveContactEngagement(contact).score);
  }, [contact]);

  // Load the real attachment list from the backend (empty if none / on error).
  useEffect(() => {
    if (!contact) return;
    let cancelled = false;
    contactService.listFiles(contact.id)
      .then((res) => {
        if (cancelled) return;
        const items = res?.data || [];
        if (items.length === 0) {
          setFileList([]);
        } else {
          setFileList(items.map((f) => ({
            id: f.id,
            name: f.original_name || f.name,
            size: f.size,
            mime: f.mime_type,
            uploader: f.uploader ? { id: f.uploader.id, name: f.uploader.name } : null,
            created_at: f.created_at,
            __remote: true,
          })));
        }
      })
      .catch((e) => {
        console.error('Failed to load contact files', e);
        if (!cancelled) setFileList([]);
      });
    return () => { cancelled = true; };
    // Keyed on the id (not the whole object) so a silent refetch after an inline
    // save doesn't needlessly re-request the attachment list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact?.id]);

  // Fetch invoices associated with this contact (read-only)
  useEffect(() => {
    if (!contact) return;
    let cancelled = false;
    setInvoicesLoading(true);
    contactService.listInvoices(contact.id)
      .then((data) => { if (!cancelled) setInvoiceList(Array.isArray(data) ? data : []); })
      .catch((e) => { console.error('Failed to load contact invoices', e); if (!cancelled) setInvoiceList([]); })
      .finally(() => { if (!cancelled) setInvoicesLoading(false); });
    return () => { cancelled = true; };
    // Keyed on the id so a silent refetch (inline save) doesn't flicker the
    // Invoices card back to its loading spinner.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact?.id]);

  // Fetch related contacts (contact-to-contact relationships)
  const fetchRelated = useCallback(async () => {
    if (!contact) return;
    try {
      setRelatedLoading(true);
      const data = await contactService.listRelated(contact.id);
      setRelatedList(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Failed to load related contacts', e);
      setRelatedList([]);
    } finally {
      setRelatedLoading(false);
    }
    // Keyed on the id so the callback identity is stable across silent refetches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact?.id]);

  useEffect(() => {
    if (contact) fetchRelated();
  }, [contact?.id, fetchRelated]);

  /* ── Edit modal ────────────────────────────────────────────────────────── */
  const openEditModal = () => {
    setForm({
      first_name: contact.first_name || '',
      last_name: contact.last_name || '',
      email: contact.email || '',
      phone: contact.phone || '',
      position: contact.position || '',
      company_id: contact.company_id || '',
      notes: contact.notes || '',
    });
    setFormErrors({});
    setShowEditModal(true);
  };
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };
  const handleUpdate = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.first_name.trim()) errors.first_name = t('crm:shared.firstNameRequired');
    if (!form.last_name.trim()) errors.last_name = t('crm:shared.lastNameRequired');
    if (!isValidPhone(form.phone)) errors.phone = PHONE_ERROR;
    if (!isValidPhone(form.mobile_phone)) errors.mobile_phone = PHONE_ERROR;
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }
    try {
      setSaving(true);
      const payload = { ...form, company_id: form.company_id || null };
      await contactService.update(id, payload);
      setShowEditModal(false);
      fetchContact();
      toast.success(updated('Contact'));
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'update', entity: 'contact' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: t('crm:contacts.delete'),
      message: `${t('crm:shared.confirmDeleteItem')}\n\n${contact?.full_name || ''}`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await contactService.delete(id);
      toast.success(deleted('Contact'));
      navigate('/contacts');
    } catch (err) {
      // Action failures toast — the full-page ErrorState is reserved for load failures.
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'contact' }));
    } finally {
      setSaving(false);
    }
  };

  /* ── Owner reassignment ──────────────────────────────────────────────── */
  const openOwnerModal = async () => {
    setOwnerDraft(contact?.creator?.id ? String(contact.creator.id) : '');
    setOwnerError('');
    setShowOwnerModal(true);
    if (assignableUsers.length === 0) {
      try {
        const res = await employeeService.getCrmAssignable();
        setAssignableUsers(res.data?.items || res.data || []);
      } catch { /* ignore — Select stays empty, error surfaces on save */ }
    }
  };
  const submitOwner = async () => {
    if (!ownerDraft) { setOwnerError(t('crm:contacts.selectOwnerError')); return; }
    try {
      setSavingOwner(true);
      setOwnerError('');
      await contactService.reassignOwner(id, ownerDraft);
      setShowOwnerModal(false);
      await fetchContact();
      toast.success(t('crm:contacts.ownerReassigned'));
    } catch (err) {
      setOwnerError(getFieldErrors(err).owner_id || getErrorMessage(err, { fallback: t('crm:contacts.couldNotReassign') }));
    } finally {
      setSavingOwner(false);
    }
  };

  /* ── Inline-save helpers for sidebar fields ───────────────────────────── */
  // Fields the backend persists. Anything else is kept client-side only.
  const PERSISTED_CONTACT_KEYS = [
    'email', 'phone', 'position', 'first_name', 'last_name', 'company_id', 'notes',
    'mobile_phone', 'website', 'linkedin_url', 'address', 'city', 'state', 'country', 'postal_code',
    'lead_status', 'lifecycle_stage', 'original_source', 'next_follow_up_at',
    'preferred_contact_method', 'language', 'lead_source', 'do_not_contact',
  ];

  const saveContactField = async (field, value) => {
    if (PERSISTED_CONTACT_KEYS.includes(field)) {
      try {
        await contactService.update(id, { [field]: value || null });
        await fetchContact({ silent: true });
        toast.success(saved);
        return;
      } catch (err) {
        toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotSaveLocal') }));
        // fall through to local update so the UI is responsive
      }
    } else {
      toast.info(t('crm:contacts.savedLocally'));
    }
    setExtended((p) => ({ ...p, [field]: value }));
    setContact((c) => (c ? { ...c, [field]: value } : c));
  };

  // ── Add Company (link existing OR create new) ───────────────────────────────
  const openAddCompany = () => {
    setCompanyPanelError('');
    setShowAddCompany(true);
    fetchCompanies();
  };

  const linkExistingCompany = async (companyId) => {
    if (!companyId) { setCompanyPanelError(t('crm:contacts.selectCompanyToLink')); return; }
    setCompanyPanelSaving(true); setCompanyPanelError('');
    try {
      await contactService.update(id, { company_id: companyId });
      setShowAddCompany(false);
      await fetchContact({ silent: true });
    } catch (e) {
      setCompanyPanelError(getErrorMessage(e, { fallback: t('crm:contacts.couldNotLinkCompany') }));
    } finally {
      setCompanyPanelSaving(false);
    }
  };

  const createAndLinkCompany = async (values) => {
    if (!values.name?.trim()) { setCompanyPanelError(t('crm:contacts.companyNameRequiredDot')); return; }
    setCompanyPanelSaving(true); setCompanyPanelError('');
    try {
      const res = await companyService.create({
        name: values.name.trim(),
        website: values.website || null,
        email: values.email || null,
      });
      const newId = res?.data?.id;
      if (newId) await contactService.update(id, { company_id: newId });
      setShowAddCompany(false);
      await fetchContact({ silent: true });
    } catch (e) {
      setCompanyPanelError(getErrorMessage(e, { fallback: t('crm:contacts.couldNotCreateCompany') }));
    } finally {
      setCompanyPanelSaving(false);
    }
  };

  // Bulk save from a SectionEditor: persist every changed field in one request,
  // then refetch silently so the rest of the page (and any open editors) stay put.
  const saveContactFields = async (changes) => {
    const persisted = {};
    const localOnly = {};
    Object.entries(changes || {}).forEach(([k, v]) => {
      if (PERSISTED_CONTACT_KEYS.includes(k)) persisted[k] = v === '' ? null : v;
      else localOnly[k] = v;
    });

    if (Object.keys(persisted).length === 0 && Object.keys(localOnly).length === 0) {
      setEditSection(null);
      return;
    }

    try {
      setSavingSection(true);
      if (Object.keys(persisted).length > 0) {
        await contactService.update(id, persisted);
        await fetchContact({ silent: true });
      }
      if (Object.keys(localOnly).length > 0) {
        setExtended((p) => ({ ...p, ...localOnly }));
        setContact((c) => (c ? { ...c, ...localOnly } : c));
      }
      setEditSection(null);
      toast.success(saved);
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotSaveChanges') }));
    } finally {
      setSavingSection(false);
    }
  };

  /* ── Quick actions ─────────────────────────────────────────────────────── */
  // Notes persist to the contact's `notes` field and are logged on the
  // Activities timeline with their author and time (ContactController::addNote).
  const addNote = async (body) => {
    if (!body.trim() || !contact) return;
    try {
      await contactService.addNote(id, body.trim());
      setComposingNote(false);
      setNoteDraft('');
      toast.success(created('Note'));
      await fetchContact({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotSaveNote') }));
    }
  };

  const deleteNote = async (note) => {
    if (!contact) return;
    const ok = await confirm({
      title: t('crm:contacts.deleteNoteTitle'),
      message: t('crm:contacts.deleteNoteMessage'),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      const remaining = noteList.filter((x) => x.id !== note.id).map((x) => x.body);
      await contactService.update(id, { notes: remaining.length ? remaining.join('\n\n') : null });
      toast.success(deleted('Note'));
      await fetchContact({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotDeleteNote') }));
    }
  };

  // Calls persist server-side as an activity-log entry and appear in the
  // Activities timeline (ContactController::logCall).
  const submitCall = async () => {
    try {
      await contactService.logCall(id, {
        duration: callForm.duration || null,
        outcome: callForm.outcome || null,
        notes: callForm.notes || null,
      });
      setCallForm({ duration: '', outcome: '', notes: '' });
      setShowCallModal(false);
      toast.success(t('crm:contacts.callLogged'));
      await fetchContact({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotLogCall') }));
    }
  };

  // Tasks persist to the backend (Task module) linked by contact_id.
  const submitTask = async () => {
    if (!taskForm.title.trim()) return;
    try {
      await taskService.create({
        title: taskForm.title.trim(),
        contact_id: id,
        priority: taskForm.priority,
        due_date: taskForm.due_date || null,
        assigned_to: taskForm.assignee_id || null,
      });
      setTaskForm({ title: '', priority: 'medium', due_date: '', assignee_id: '' });
      setShowTaskModal(false);
      toast.success(created('Task'));
      await fetchContact({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotCreateTask') }));
    }
  };

  const toggleTaskComplete = async (task) => {
    try {
      await taskService.update(task.id, { status: task.status === 'completed' ? 'todo' : 'completed' });
      await fetchContact({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotUpdateTask') }));
    }
  };

  /* ── File upload (backend) ─────────────────────────────────────────────── */
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !contact) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.error(t('crm:contacts.fileTooLarge'));
      return;
    }
    try {
      setUploadingFile(true);
      const res = await contactService.uploadFile(contact.id, file);
      const f = res?.data;
      if (f) {
        setFileList((list) => [{
          id: f.id,
          name: f.original_name || f.name,
          size: f.size,
          mime: f.mime_type,
          uploader: f.uploader ? { id: f.uploader.id, name: f.uploader.name } : null,
          created_at: f.created_at,
          __remote: true,
        }, ...list.filter((x) => x.__remote)]);
        toast.success(created('File'));
      }
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.uploadFailed') }));
    } finally {
      setUploadingFile(false);
    }
  };

  const handleFileDelete = async (f) => {
    if (!f.__remote) {
      setFileList((list) => list.filter((x) => x.id !== f.id));
      return;
    }
    try {
      await contactService.deleteFile(contact.id, f.id);
      setFileList((list) => list.filter((x) => x.id !== f.id));
      toast.success(deleted('File'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.deleteFailed') }));
    }
  };

  const handleFileDownload = async (f) => {
    if (!f.__remote) {
      toast.info(t('crm:contacts.sampleFile'));
      return;
    }
    // Stream through the authed axios client — a plain window.open carries no
    // Bearer token, so the auth:sanctum download route would 401.
    try {
      await downloadFileWithAuth(`/contacts/${contact.id}/files/${f.id}/download`, f.name);
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.downloadFailed') }));
    }
  };

  /* ── Avatar upload (crop, then persist to backend) ─────────────────────── */
  // Open the cropper on pick; the framed square uploads on Save. (A cropped
  // upload is already square, so the existing endpoint stores a clean avatar.)
  const handleAvatarPick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) setCropFile(f);
  };

  const handleAvatarCropped = async (croppedFile) => {
    // Show the cropped file immediately while the upload is in flight.
    const preview = URL.createObjectURL(croppedFile);
    setAvatarUrl(preview);
    setAvatarUploading(true);
    try {
      const res = await contactService.uploadAvatar(contact.id, croppedFile);
      const data = res?.data;
      // Persisted: drop the local blob preview and read the saved URL.
      setAvatarUrl(data?.avatar_url || null);
      setContact((c) => (c ? { ...c, avatar_url: data?.avatar_url ?? c.avatar_url, has_custom_avatar: true } : c));
      setCropFile(null);
      toast.success(updated('Photo'));
    } catch (err) {
      setAvatarUrl(null);
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotUploadPhoto') }));
    } finally {
      setAvatarUploading(false);
      URL.revokeObjectURL(preview);
    }
  };

  /* ── Remove avatar ─────────────────────────────────────────────────────── */
  const handleAvatarRemove = async () => {
    if (avatarUploading) return;
    const ok = await confirm({
      title: t('crm:contacts.removePhotoTitle'),
      message: t('crm:contacts.removePhotoMessage', { name: contact.full_name }),
      confirmLabel: t('crm:contacts.removePhotoConfirm'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setAvatarUploading(true);
    try {
      const res = await contactService.deleteAvatar(contact.id);
      const data = res?.data;
      setAvatarUrl(null);
      setContact((c) => (c ? { ...c, avatar_url: data?.avatar_url ?? null, has_custom_avatar: false } : c));
      toast.success(deleted('Photo'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotRemovePhoto') }));
    } finally {
      setAvatarUploading(false);
    }
  };

  /* ── Prospecting agent (AI outreach suggestions) ───────────────────────── */
  const runProspecting = async () => {
    if (!contact) return;
    setProspectingLoading(true);
    setProspectingError(null);
    setProspectingText(null);
    try {
      const prompt = `You are a sales prospecting assistant inside NexCRM. Suggest the best next outreach step and draft a short, friendly outreach email for this contact.\n\n`
        + `Contact: ${contact.full_name || ''}\n`
        + `Job title: ${contact.position || 'n/a'}\n`
        + `Company: ${contact.company?.name || 'n/a'}\n`
        + `Email: ${contact.email || 'n/a'}\n`
        + `Recent emails on record: ${emailList.length}\n`
        + `Recent activities on record: ${activityList.length}\n`
        + `Last activity: ${lastActivityAt ? relativeTime(lastActivityAt) : 'none'}\n\n`
        + `Respond with: (1) a one-line suggested next step, then (2) a draft email (subject + body). Keep it concise.`;
      const result = await aiChat([{ role: 'user', content: prompt }]);
      setProspectingText(result?.message || t('crm:contacts.noSuggestion'));
    } catch (err) {
      setProspectingError(getErrorMessage(err, { fallback: t('crm:contacts.couldNotReachAi') }));
    } finally {
      setProspectingLoading(false);
    }
  };

  /* ── Related contacts (contact-to-contact links) ───────────────────────── */
  const openAddRelated = async () => {
    setRelatedPick('');
    setRelatedLabel('');
    setShowAddRelated(true);
    if (relatedOptions.length === 0) {
      try {
        // Page through every contact (the API caps per_page at 100).
        setRelatedOptions(await fetchAllPages(contactService.getAll));
      } catch (e) { console.error('Failed to load contacts for related picker', e); }
    }
  };
  const submitAddRelated = async () => {
    if (!relatedPick) { toast.error(t('crm:contacts.pickContactToLink')); return; }
    try {
      setSavingRelated(true);
      await contactService.addRelated(contact.id, relatedPick, relatedLabel || undefined);
      setShowAddRelated(false);
      await fetchRelated();
      toast.success(t('crm:contacts.contactLinked'));
    } catch (err) {
      const msg = getFieldErrors(err).related_contact_id || getErrorMessage(err, { fallback: t('crm:contacts.couldNotLinkContact') });
      toast.error(msg);
    } finally {
      setSavingRelated(false);
    }
  };
  const removeRelated = async (relatedContactId) => {
    const ok = await confirm({
      title: t('crm:contacts.removeLinkTitle'),
      message: t('crm:contacts.removeLinkMessage'),
      confirmLabel: t('crm:shared.unlink'),
      variant: 'info',
    });
    if (!ok) return;
    try {
      await contactService.removeRelated(contact.id, relatedContactId);
      await fetchRelated();
      toast.success(t('crm:contacts.linkRemoved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotRemoveLink') }));
    }
  };

  /* ── Kebab actions: sequence / convert / merge / archive ──────────────── */
  const openSequenceModal = async () => {
    setSequencePick('');
    setShowSequenceModal(true);
    if (sequences.length === 0) {
      try {
        const res = await sequencesService.list({ per_page: 100 });
        setSequences(res?.data?.items || res?.data || []);
      } catch (e) { console.error('Failed to load sequences', e); }
    }
  };
  const submitSequence = async () => {
    if (!sequencePick) { toast.error(t('crm:contacts.pickSequence')); return; }
    setEnrolling(true);
    try {
      await sequencesService.enroll(sequencePick, [contact.id]);
      setShowSequenceModal(false);
      toast.success(t('crm:contacts.addedToSequence'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotAddSequence') }));
    } finally {
      setEnrolling(false);
    }
  };

  const convertToLead = async () => {
    setConverting(true);
    try {
      const res = await leadService.create({
        title: contact.full_name?.trim() || contact.company?.name || t('crm:contacts.newLeadFallback'),
        contact_id: contact.id,
        company_id: contact.company_id || undefined,
      });
      const newId = res?.data?.id;
      toast.success(t('crm:contacts.leadCreatedFrom'));
      if (newId) navigate(`/leads/${newId}`);
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotConvertLead') }));
    } finally {
      setConverting(false);
    }
  };

  /* ── Add Lead (inline — stays on the contact's Leads tab) ───────────────── */
  const openAddLead = () => {
    setLeadForm({ title: '', source: 'other', stage: 'new', description: '' });
    setLeadErrors({});
    setShowLeadModal(true);
  };
  const submitLead = async (e) => {
    e?.preventDefault?.();
    if (!leadForm.title.trim()) {
      setLeadErrors({ title: t('crm:shared.titleRequired') });
      return;
    }
    setLeadSaving(true);
    try {
      await leadService.create({
        ...leadForm,
        contact_id: contact.id,
        company_id: contact.company_id || null,
      });
      setShowLeadModal(false);
      toast.success(t('crm:contacts.leadCreatedLinked'));
      // Reload the contact so the new lead shows in the linked list, and keep
      // the user on the Leads tab instead of redirecting to the Leads page.
      await fetchContact({ silent: true });
      switchTab('leads');
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotCreateLead') }));
    } finally {
      setLeadSaving(false);
    }
  };

  /* ── Add Deal (inline — link an existing deal or create a new one) ──────── */
  const openAddDeal = async () => {
    setDealMode('create');
    setDealForm({ title: '', value: '', stage: 'discovery', pipeline: 'default', description: '' });
    setDealErrors({});
    setDealLinkId('');
    setShowDealModal(true);
    // Load existing deals (not already linked to this contact) for the link picker.
    setExistingDealsLoading(true);
    try {
      const res = await dealService.getAll({ per_page: 100 });
      const items = res?.data?.items || [];
      setExistingDeals(items.filter((d) => String(d.contact_id ?? '') !== String(contact.id)));
    } catch (e) {
      console.error('Failed to load deals for link picker', e);
      setExistingDeals([]);
    } finally {
      setExistingDealsLoading(false);
    }
  };
  const submitDeal = async (e) => {
    e?.preventDefault?.();
    if (dealMode === 'link') {
      if (!dealLinkId) { setDealErrors({ link: t('crm:contacts.pickDealToLink') }); return; }
      setDealSaving(true);
      try {
        await dealService.update(dealLinkId, { contact_id: contact.id });
        setShowDealModal(false);
        toast.success(t('crm:contacts.dealLinked'));
        await fetchContact({ silent: true });
        switchTab('deals');
      } catch (err) {
        toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotLinkDeal') }));
      } finally {
        setDealSaving(false);
      }
      return;
    }
    if (!dealForm.title.trim()) { setDealErrors({ title: t('crm:shared.titleRequired') }); return; }
    setDealSaving(true);
    try {
      await dealService.create({
        ...dealForm,
        value: dealForm.value === '' ? null : Number(dealForm.value),
        contact_id: contact.id,
        company_id: contact.company_id || null,
      });
      setShowDealModal(false);
      toast.success(t('crm:contacts.dealCreatedLinked'));
      await fetchContact({ silent: true });
      switchTab('deals');
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotCreateDeal') }));
    } finally {
      setDealSaving(false);
    }
  };

  const openMergeModal = async () => {
    setMergePick('');
    setShowMergeModal(true);
    if (mergeOptions.length === 0) {
      try {
        // Page through every contact (the API caps per_page at 100).
        const items = await fetchAllPages(contactService.getAll);
        setMergeOptions(items.filter((c) => String(c.id) !== String(contact.id)));
      } catch (e) { console.error('Failed to load contacts for merge picker', e); }
    }
  };
  const submitMerge = async () => {
    if (!mergePick) { toast.error(t('crm:contacts.pickDuplicate')); return; }
    const ok = await confirm({
      title: t('crm:contacts.mergeTitle'),
      message: t('crm:contacts.mergeMessage'),
      confirmLabel: t('crm:contacts.mergeBtn'),
      variant: 'danger',
    });
    if (!ok) return;
    setMerging(true);
    try {
      await contactService.merge(contact.id, mergePick);
      setShowMergeModal(false);
      toast.success(t('crm:contacts.merged'));
      fetchContact();
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotMerge') }));
    } finally {
      setMerging(false);
    }
  };

  const archiveContact = async () => {
    setArchiving(true);
    try {
      await contactService.archive(contact.id);
      toast.success(t('crm:contacts.archived'));
      navigate('/contacts');
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('crm:contacts.couldNotArchive') }));
      setArchiving(false);
    }
  };

  const exportVCard = () => {
    const vcf = `BEGIN:VCARD\nVERSION:3.0\nFN:${contact.full_name}\nTEL:${contact.phone || ''}\nEMAIL:${contact.email || ''}\nORG:${contact.company?.name || ''}\nTITLE:${contact.position || ''}\nEND:VCARD`;
    const blob = new Blob([vcf], { type: 'text/vcard' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${contact.full_name.replace(/\s+/g, '_')}.vcf`;
    // A detached anchor's click() does not trigger a download in Firefox.
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  };

  /* ── Keyboard shortcuts (E edit · N note · T task · Esc close) ──────────── */
  useRecordShortcuts({
    enabled: !!contact,
    onEdit: openEditModal,
    onNote: () => setComposingNote(true),
    onTask: () => setShowTaskModal(true),
    onEscape: () => { setShowEditModal(false); setComposingNote(false); },
  });

  /* ── Derived metrics ───────────────────────────────────────────────────── */
  const counts = useMemo(() => {
    if (!contact) return { leads: 0, deals: 0, tickets: 0, pipelineValue: 0, wonDeals: 0, totalRevenue: 0, openTasks: 0, companies: 0, contacts: 0 };
    const wonDeals = (contact.deals || []).filter((d) => d.stage === 'won');
    return {
      leads: contact.leads_count ?? contact.leads?.length ?? 0,
      deals: contact.deals_count ?? contact.deals?.length ?? 0,
      tickets: contact.tickets_count ?? contact.tickets?.length ?? 0,
      pipelineValue: (contact.deals || [])
        .filter((d) => d.stage !== 'lost' && d.stage !== 'won')
        .reduce((sum, d) => sum + (Number(d.value) || 0), 0),
      wonDeals: wonDeals.length,
      totalRevenue: wonDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0),
      openTasks: taskList.filter((t) => t.status !== 'completed').length,
      companies: contact.company ? 1 : 0,
      contacts: 0,
    };
  }, [contact, taskList]);

  const lastActivityAt = activityList[0]?.created_at || null;
  const daysSinceLastContact = lastActivityAt ? Math.floor((Date.now() - new Date(lastActivityAt).getTime()) / 86400000) : null;
  const dscColor = daysSinceLastContact == null ? 'text-slate-400'
    : daysSinceLastContact < 1 ? 'text-emerald-600'
      : daysSinceLastContact < 7 ? 'text-slate-700'
        : daysSinceLastContact < 30 ? 'text-orange-600'
          : 'text-rose-600';

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchContact} />;
  if (!contact) return <EmptyState title={t('crm:contacts.notFound')} />;

  const companyFormOptions = [
    { value: '', label: t('crm:fields.selectCompany') },
    ...companies.map(c => ({ value: c.id, label: c.name })),
  ];

  const scoreColorClass = score == null ? 'bg-slate-100 text-slate-500 border-slate-200'
    : score >= 61 ? 'bg-green-50 text-green-700 border-green-200'
      : score >= 31 ? 'bg-orange-50 text-orange-700 border-orange-200'
        : 'bg-slate-100 text-slate-600 border-slate-200';

  const ownerName = contact.creator?.name || '';

  /* ── Tab columns ───────────────────────────────────────────────────────── */
  const leadColumns = [
    { key: 'title', label: t('crm:fields.title') },
    { key: 'stage', label: t('crm:fields.stage'), render: (value) => (
      <Badge color={LEAD_STAGE_BADGE_COLOR[value] || 'gray'}>{LEAD_STAGE_LABELS[value] || value}</Badge>
    ) },
    { key: 'source', label: t('crm:fields.source') },
    { key: 'assignee', label: t('crm:fields.assignedTo'), render: (value) => value?.name || '—' },
  ];
  const dealColumns = [
    { key: 'title', label: t('crm:fields.title') },
    { key: 'value', label: t('crm:fields.value'), render: (value) => formatCurrency(value) },
    { key: 'stage', label: t('crm:fields.stage'), render: (value) => (
      <Badge color={DEAL_STAGE_BADGE_COLOR[value] || 'gray'}>{DEAL_STAGE_LABELS[value] || value}</Badge>
    ) },
    { key: 'pipeline', label: t('crm:fields.pipeline') },
  ];
  const ticketColumns = [
    { key: 'title', label: t('crm:fields.title') },
    { key: 'status', label: t('crm:fields.status'), render: (value) => (
      <Badge color={TICKET_STATUS_BADGE_COLOR[value] || 'gray'}>{TICKET_STATUS_LABELS[value] || value}</Badge>
    ) },
    { key: 'priority', label: t('crm:fields.priority'), render: (value) => (
      <Badge color={TICKET_PRIORITY_BADGE_COLOR[value] || 'gray'}>{TICKET_PRIORITY_LABELS[value] || value}</Badge>
    ) },
    { key: 'assignee', label: t('crm:fields.assignedAgent'), render: (value) => value?.name || '—' },
  ];

  const activityIcon = {
    email: { d: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z', bg: 'bg-primary-100', fg: 'text-primary-700' },
    call: { d: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.95.68l1.5 4.49a1 1 0 01-.5 1.21l-2.26 1.13a11 11 0 005.52 5.52l1.13-2.26a1 1 0 011.21-.5l4.49 1.5a1 1 0 01.68.95V19a2 2 0 01-2 2h-1C9.72 21 3 14.28 3 6V5z', bg: 'bg-emerald-100', fg: 'text-emerald-700' },
    meeting: { d: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z', bg: 'bg-purple-100', fg: 'text-purple-700' },
    note: { d: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z', bg: 'bg-yellow-100', fg: 'text-yellow-700' },
    task: { d: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4', bg: 'bg-orange-100', fg: 'text-orange-700' },
    created: { d: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z', bg: 'bg-slate-100', fg: 'text-slate-600' },
  };

  const activityFilter = searchParams.get('activityType') || '';
  const filteredActivities = activityFilter ? activityList.filter((a) => a.type === activityFilter) : activityList;
  const setActivityFilter = (key) => {
    const next = new URLSearchParams(searchParams);
    if (key) next.set('activityType', key);
    else next.delete('activityType');
    setSearchParams(next, { replace: true });
  };

  const inboundEmails = emailList.filter((m) => m.direction === 'received');
  const outboundEmails = emailList.filter((m) => m.direction !== 'received');

  /* ── Intelligence (engagement) metrics for the Performance card ─────────── */
  const dealsArr = contact.deals || [];
  const intelWon = dealsArr.filter((d) => d.stage === 'won');
  const intelLost = dealsArr.filter((d) => d.stage === 'lost');
  const winRatio = (intelWon.length + intelLost.length) > 0
    ? Math.round((intelWon.length / (intelWon.length + intelLost.length)) * 100)
    : null;
  const velocities = intelWon
    .map((d) => {
      if (!d.created_at || !d.won_date) return null;
      return (new Date(d.won_date).getTime() - new Date(d.created_at).getTime()) / 86400000;
    })
    .filter((v) => v != null && v >= 0);
  const avgVelocity = velocities.length > 0
    ? Math.round(velocities.reduce((a, b) => a + b, 0) / velocities.length)
    : null;
  const channelCounts = {
    Email: emailList.length,
    Phone: activityList.filter((a) => a.type === 'call').length,
    Meeting: meetingList.length,
  };
  const preferredChannel = Object.entries(channelCounts).sort((a, b) => b[1] - a[1])[0];
  let bestHourLabel = '—';
  if (emailList.length > 0) {
    const buckets = { Morning: 0, Afternoon: 0, Evening: 0 };
    emailList.forEach((m) => {
      const h = new Date(m.created_at).getHours();
      if (h < 12) buckets.Morning += 1;
      else if (h < 18) buckets.Afternoon += 1;
      else buckets.Evening += 1;
    });
    bestHourLabel = Object.entries(buckets).sort((a, b) => b[1] - a[1])[0][0];
  }
  // Per-signal breakdown of the engagement score — the server's real point
  // contributions (`engagement_breakdown.points`), or the legacy client
  // reconstruction when the payload predates the server score.
  const scoreBreakdown = resolveContactEngagement(contact).rows;

  /* ── Header pieces ─────────────────────────────────────────────────────── */
  const headerAvatar = (
    <>
      <div className="relative shrink-0 group">
        <button
          type="button"
          onClick={() => avatarInputRef.current?.click()}
          disabled={avatarUploading}
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-50 text-sm font-bold text-primary-700 overflow-hidden"
          title={t('crm:contacts.changePhoto')}
        >
          {(avatarUrl || contact.avatar_url) ? (
            <img src={avatarUrl || contact.avatar_url} alt={contact.full_name} className="h-full w-full object-cover" />
          ) : (
            <span>{getInitials(contact.full_name)}</span>
          )}
          <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/30 transition-colors flex items-center justify-center">
            {avatarUploading && (
              <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
          </span>
        </button>
        {/* Always-visible camera badge so the photo is clearly editable (matches the employee page). */}
        {!avatarUploading && (
          <span className="pointer-events-none absolute -bottom-1 -right-1 inline-flex h-4 w-4 items-center justify-center rounded-full border border-white bg-primary-600 text-white shadow">
            <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.66-.9l.82-1.2A2 2 0 0110.07 4h3.86a2 2 0 011.66.9l.82 1.2A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </span>
        )}
        {(avatarUrl || contact.has_custom_avatar) && !avatarUploading && (
          <button
            type="button"
            onClick={handleAvatarRemove}
            className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-slate-700 text-white shadow group-hover:flex hover:bg-slate-900"
            title={t('crm:contacts.removePhoto')}
          >
            <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        )}
      </div>
      <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarPick} />
      <ImageCropModal
        open={!!cropFile}
        file={cropFile}
        busy={avatarUploading}
        onCancel={() => setCropFile(null)}
        onCropped={handleAvatarCropped}
      />
    </>
  );

  const headerBadges = (
    <>
      {contact.lifecycle_stage && (
        <span title={t('crm:contacts.lifecycleStageTitle', { label: lifecycleLabelMap[contact.lifecycle_stage] || contact.lifecycle_stage })} className="inline-flex">
          <Badge color="green">{lifecycleLabelMap[contact.lifecycle_stage] || contact.lifecycle_stage}</Badge>
        </span>
      )}
      {contact.lead_status && (
        <span title={t('crm:contacts.leadStatusTitle', { label: leadStatusLabelMap[contact.lead_status] || contact.lead_status })} className="inline-flex">
          <Badge color="gray">{leadStatusLabelMap[contact.lead_status] || contact.lead_status}</Badge>
        </span>
      )}
      {contact.do_not_contact && <Badge color="red">{t('crm:fields.doNotContact')}</Badge>}
    </>
  );

  const metaParts = [
    contact.position ? <span>{contact.position}</span> : null,
    contact.company ? (
      <button onClick={() => navigate(`/companies/${contact.company.id}`)} className="text-primary-600 hover:underline">{contact.company.name}</button>
    ) : null,
    contact.email ? (
      <span className="inline-flex items-center">
        <a href={`mailto:${contact.email}`} className="text-primary-600 hover:underline truncate max-w-[230px]">{contact.email}</a>
        <CopyButton value={contact.email} label={t('crm:shared.copyEmail')} />
      </span>
    ) : null,
    ownerName ? <span>{t('crm:shared.ownerLabel', { name: '' })}<span className="font-medium text-slate-700">{ownerName}</span></span> : null,
    lastActivityAt ? <span className={dscColor}>{t('crm:shared.lastContactedLabel', { time: relativeTime(lastActivityAt) })}</span> : null,
    (
      <span className="relative inline-flex">
        <button
          type="button"
          onClick={() => setScorePop((o) => !o)}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${scoreColorClass}`}
          title={t('crm:contacts.scoreTitle')}
        >
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.196-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118L2.05 9.101c-.783-.57-.38-1.81.588-1.81h4.915a1 1 0 00.95-.69l1.519-4.674z" /></svg>
          {t('crm:contacts.scoreLabel', { score: score ?? '—' })}
        </button>
        {scorePop && (
          <div onMouseLeave={() => setScorePop(false)} className="absolute start-0 top-full mt-1 z-30 w-64 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-200 bg-white p-3 shadow-lg text-start">
            <p className="text-xs font-semibold text-slate-700 mb-2">{t('crm:contacts.scoreBreakdown')}</p>
            <ul className="space-y-1.5 text-xs">
              {scoreBreakdown.length === 0 ? (
                <li className="text-slate-500">{t('crm:contacts.noEngagement')}</li>
              ) : (
                scoreBreakdown.map((p) => (
                  <li key={p.label} className="flex justify-between"><span className="text-slate-500">{p.label}</span><span className="font-medium text-slate-700">{p.pts}</span></li>
                ))
              )}
              <li className="flex justify-between border-t border-slate-100 pt-1.5 mt-1.5"><span className="text-slate-700 font-semibold">{t('crm:contacts.overall')}</span><span className="font-bold text-slate-800">{score ?? '—'}</span></li>
            </ul>
            {contact.do_not_contact && <p className="mt-2 text-[10px] text-slate-400">{t('crm:contacts.halvedDnc')}</p>}
          </div>
        )}
      </span>
    ),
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
      onNote={() => setComposingNote(true)}
      onEmail={() => setShowEmailModal(true)}
      emailDisabled={!contact.email}
      emailTitle={contact.email ? t('crm:contacts.sendEmailTitle') : t('crm:contacts.noEmailOnFile')}
      onCall={() => setShowCallModal(true)}
      callDisabled={!contact.phone}
      callTitle={contact.phone ? t('crm:contacts.logCallTitle') : t('crm:contacts.noPhoneOnFile')}
      onTask={() => setShowTaskModal(true)}
      onFollowUp={() => setShowFollowUpModal(true)}
      onMeet={() => setShowMeetModal(true)}
      summarize={<SummarizeButton entity="contact" id={contact.id} />}
    />
  );

  const menuItems = [
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: openEditModal }] : []),
    ...(canEdit ? [{ label: t('crm:contacts.addToSequence'), onClick: openSequenceModal }] : []),
    ...(canCreate ? [{ label: t('crm:contacts.convertToLead'), onClick: convertToLead }] : []),
    // Merge/Archive are delete-equivalent (Merge soft-deletes the duplicate,
    // Archive hides the contact org-wide), so gate them like Delete.
    ...(canDelete ? [{ label: t('crm:contacts.mergeDuplicate'), onClick: openMergeModal }] : []),
    { label: t('crm:shared.exportVcard'), onClick: exportVCard },
    ...(canDelete ? [{ label: t('crm:contacts.archiveContact'), onClick: () => setShowArchiveConfirm(true) }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), danger: true, onClick: handleDelete }] : []),
  ];

  const TABS = [
    { key: 'overview', label: t('crm:fields.overview'), icon: ICONS.overview },
    { key: 'activities', label: t('crm:shared.activities'), icon: ICONS.activities, count: activityList.length },
    { key: 'leads', label: t('crm:fields.leads'), icon: ICONS.leads, count: counts.leads },
    { key: 'deals', label: t('crm:fields.deals'), icon: ICONS.deals, count: counts.deals },
    { key: 'revenue', label: t('crm:shared.revenue'), icon: REVENUE_ICON },
    { key: 'tickets', label: t('crm:contacts.supportTickets'), icon: ICONS.tickets, count: counts.tickets },
    { key: 'emails', label: t('crm:contacts.tabEmails'), icon: ICONS.emails, count: emailList.length },
    { key: 'meetings', label: t('crm:contacts.meetings'), icon: ICONS.meetings, count: meetingList.length },
    { key: 'tasks', label: t('crm:contacts.tasks'), icon: ICONS.tasks, count: taskList.length },
    { key: 'followups', label: t('crm:shared.followUps'), icon: ICONS.followups },
    { key: 'documents', label: t('crm:shared.documents'), icon: ICONS.documents, count: fileList.length },
  ];

  const statTiles = [
    { key: 'leads', label: t('crm:fields.leads'), value: counts.leads, icon: ICONS.leads, onClick: () => switchTab('leads') },
    { key: 'deals', label: t('crm:fields.deals'), value: counts.deals, icon: ICONS.deals, bg: 'bg-emerald-50', iconColor: 'text-emerald-600', onClick: () => switchTab('deals') },
    { key: 'tickets', label: t('crm:contacts.ticketsTitle'), value: counts.tickets, icon: ICONS.tickets, bg: 'bg-rose-50', iconColor: 'text-rose-600', onClick: () => switchTab('tickets') },
    { key: 'open_tasks', label: t('crm:contacts.openTasks'), value: counts.openTasks, icon: ICONS.tasks, bg: 'bg-orange-50', iconColor: 'text-orange-600', onClick: () => switchTab('tasks') },
    { key: 'pipeline', label: t('crm:fields.pipeline'), value: formatCurrency(counts.pipelineValue), icon: ICONS.deals, bg: 'bg-primary-50', iconColor: 'text-primary-700', onClick: () => switchTab('deals') },
    { key: 'revenue', label: t('crm:shared.revenue'), value: formatCurrency(counts.totalRevenue), subtitle: t('crm:contacts.wonDealsSubtitle', { count: counts.wonDeals }), icon: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z', bg: 'bg-amber-50', iconColor: 'text-amber-600', onClick: () => switchTab('deals') },
  ];

  /* ── Overview tab ──────────────────────────────────────────────────────── */
  const renderOverview = () => (
    <div className="space-y-3">
      <StatRow stats={statTiles} className="grid grid-cols-2 gap-3 lg:grid-cols-6" />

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
                  onClick={() => setEditSection('key_info')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 transition-colors hover:underline"
                >
                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                  {t('crm:shared.editFields')}
                </button>
              )}
            </div>
            {editSection === 'key_info' ? (
              <SectionEditor
                fields={CONTACT_KEY_INFO_FIELDS}
                record={contact}
                saving={savingSection}
                onSave={saveContactFields}
                onCancel={() => setEditSection(null)}
              />
            ) : (
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <InlineField label={t('crm:fields.firstName')} value={contact.first_name} onSave={(v) => saveContactField('first_name', v)} />
                <InlineField label={t('crm:fields.lastName')} value={contact.last_name} onSave={(v) => saveContactField('last_name', v)} />
                <InlineField label={t('crm:fields.jobTitle')} value={contact.position} onSave={(v) => saveContactField('position', v)} />
                <InlineField label={t('crm:fields.email')} value={contact.email} type="email" copyable
                  validator={EMAIL_VALIDATOR}
                  onSave={(v) => saveContactField('email', v)}
                />
                <InlineField label={t('crm:fields.phoneNumber')} value={contact.phone} type="tel" validator={phoneValidator} copyable onSave={(v) => saveContactField('phone', v)}
                  display={contact.phone ? (v) => formatPhoneDisplay(v, { country: contact.country }) : undefined} />
                {/* One phone line by default: Mobile Phone shows only once a contact
                    has one (it can still be added via "Edit fields"). */}
                {contact.mobile_phone ? (
                  <InlineField label={t('crm:fields.mobilePhone')} value={contact.mobile_phone} type="tel" validator={phoneValidator} copyable onSave={(v) => saveContactField('mobile_phone', v)}
                    display={(v) => formatPhoneDisplay(v, { country: contact.country })} />
                ) : null}
                <InlineField label={t('crm:fields.website')} value={contact.website} onSave={(v) => saveContactField('website', v)}
                  extraIcon={contact.website ? <a href={contact.website} target="_blank" rel="noopener noreferrer" className="text-slate-300 hover:text-primary-600"><ExternalLinkIcon /></a> : null}
                />
                <InlineField label={t('crm:contacts.linkedinLabel')} value={contact.linkedin_url} onSave={(v) => saveContactField('linkedin_url', v)}
                  extraIcon={contact.linkedin_url ? <a href={contact.linkedin_url} target="_blank" rel="noopener noreferrer" className="text-slate-300 hover:text-primary-600"><ExternalLinkIcon /></a> : null}
                />
                <InlineField label={t('crm:fields.address')} value={contact.address} onSave={(v) => saveContactField('address', v)} />
                <InlineField label={t('crm:fields.city')} value={contact.city} onSave={(v) => saveContactField('city', v)} />
                <InlineField label={t('crm:fields.state')} value={contact.state} onSave={(v) => saveContactField('state', v)} />
                <InlineField label={t('crm:fields.country')} value={contact.country} onSave={(v) => saveContactField('country', v)} />
                <InlineField label={t('crm:fields.postalCode')} value={contact.postal_code} onSave={(v) => saveContactField('postal_code', v)} />
                <InlineField label={t('crm:fields.preferredMethod')} value={contact.preferred_contact_method} options={PREFERRED_METHODS} onSave={(v) => saveContactField('preferred_contact_method', v)} />
                <InlineField label={t('crm:fields.language')} value={contact.language} options={LANGUAGES} onSave={(v) => saveContactField('language', v)} />
                <div className="flex items-center justify-between sm:col-span-2 border-t border-slate-100 pt-3">
                  <span className="text-sm font-medium text-slate-700">{t('crm:fields.doNotContact')}</span>
                  <Toggle
                    checked={!!contact.do_not_contact}
                    onChange={async (v) => {
                      // Confirm both directions; a cancel leaves the controlled
                      // toggle on its original value (no state change, no toast).
                      const ok = await confirm(v
                        ? {
                            title: t('crm:contacts.dncEnableTitle'),
                            message: t('crm:contacts.dncEnableMessage', { name: contact.full_name }),
                            confirmLabel: t('crm:fields.enable'),
                            variant: 'danger',
                            requireText: false,
                          }
                        : {
                            title: t('crm:contacts.dncDisableTitle'),
                            message: t('crm:contacts.dncDisableMessage', { name: contact.full_name }),
                            confirmLabel: t('crm:fields.disable'),
                            variant: 'info',
                          });
                      if (!ok) return;
                      saveContactField('do_not_contact', v);
                    }}
                    label={t('crm:fields.doNotContact')}
                  />
                </div>
              </div>
            )}
          </Card>

          {/* Prospecting Information */}
          <Card className="!p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('crm:contacts.prospectingInfo')}</h3>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-0.5">{t('crm:fields.contactOwner')}</p>
                <button
                  onClick={openOwnerModal}
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <UserAvatar user={contact.creator} size={20} className="h-5 w-5" />
                  <span className="text-sm font-medium text-slate-800">{contact.creator?.name || '—'}</span>
                </button>
              </div>
              <InlineField label={t('crm:fields.leadStatus')} value={contact.lead_status} options={LEAD_STATUS_FIELD_OPTIONS} onSave={(v) => saveContactField('lead_status', v)} />
              <InlineField label={t('crm:fields.lifecycleStage')} labelHint={t('crm:contacts.lifecycleHint')} value={contact.lifecycle_stage} options={LIFECYCLE_STAGE_FIELD_OPTIONS} onSave={(v) => saveContactField('lifecycle_stage', v)} />
              <InlineField label={t('crm:contacts.leadSource')} value={contact.lead_source} options={LEAD_SOURCES} onSave={(v) => saveContactField('lead_source', v)} />
              <FieldRow label={t('crm:fields.originalSource')} value={contact.original_source || extended.source} />
              <FieldRow label={t('crm:fields.lastContacted')} value={lastActivityAt ? relativeTime(lastActivityAt) : '—'} />
              <InlineField label={t('crm:fields.nextFollowUp')} value={contact.next_follow_up_at ? String(contact.next_follow_up_at).slice(0, 16) : ''} type="datetime-local" onSave={(v) => saveContactField('next_follow_up_at', v || null)} />
            </div>
          </Card>

          {/* Custom fields */}
          <DynamicDetailFields
            entityType="contact"
            record={contact}
            onSave={async (patch) => {
              await contactService.update(id, { custom_fields: { ...(contact.custom_fields || {}), ...patch } });
              await fetchContact({ silent: true });
            }}
          />

          {/* Performance (formerly the Intelligence tab) */}
          <Card className="!p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('crm:contacts.performance')}</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Engagement gauge — server-computed score + real per-signal breakdown */}
              <EngagementScoreCard
                score={score}
                rows={scoreBreakdown}
                doNotContact={!!contact.do_not_contact}
              />

              {/* Communication preferences */}
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-800 mb-3">{t('crm:contacts.communicationPreferences')}</p>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">{t('crm:contacts.bestTimeToContact')}</dt>
                    <dd className="font-medium text-slate-800">{bestHourLabel}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">{t('crm:contacts.preferredChannel')}</dt>
                    <dd className="font-medium text-slate-800">{preferredChannel ? `${preferredChannel[0]} (${preferredChannel[1]})` : '—'}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">{t('crm:contacts.totalEmailsExchanged')}</dt>
                    <dd className="font-medium text-slate-800">{emailList.length}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">{t('crm:contacts.totalMeetings')}</dt>
                    <dd className="font-medium text-slate-800">{meetingList.length}</dd>
                  </div>
                </dl>
              </div>

              {/* Deal velocity */}
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-800 mb-3">{t('crm:contacts.dealVelocity')}</p>
                {avgVelocity == null ? (
                  <div className="flex flex-col items-start gap-1.5">
                    <svg className="h-6 w-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    <p className="text-sm text-slate-400">{t('crm:contacts.noClosedDeals')}</p>
                    <button type="button" onClick={openAddDeal} className="text-xs font-medium text-primary-600 hover:underline">{t('crm:contacts.createDealLink')}</button>
                  </div>
                ) : (
                  <>
                    <p className="text-3xl font-bold text-primary-700">{avgVelocity} <span className="text-base font-medium text-slate-500">{t('crm:contacts.daysUnit')}</span></p>
                    <p className="text-xs text-slate-500 mt-1">{t('crm:contacts.avgTimeToClose', { count: intelWon.length })}</p>
                  </>
                )}
              </div>

              {/* Win/Loss ratio donut */}
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-800 mb-3">{t('crm:contacts.winLossRatio')}</p>
                {winRatio == null ? (
                  <div className="flex flex-col items-start gap-1.5">
                    <svg className="h-6 w-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z M20.488 9A9.004 9.004 0 0015 3.512V9h5.488z" /></svg>
                    <p className="text-sm text-slate-400">{t('crm:contacts.noWonLostDeals')}</p>
                    <button type="button" onClick={openAddDeal} className="text-xs font-medium text-primary-600 hover:underline">{t('crm:contacts.createDealLink')}</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-4">
                    <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
                      <circle cx="50" cy="50" r="40" fill="none" stroke="#fecaca" strokeWidth="14" />
                      <circle cx="50" cy="50" r="40" fill="none" stroke="#10b981" strokeWidth="14"
                        strokeDasharray={2 * Math.PI * 40}
                        strokeDashoffset={(2 * Math.PI * 40) * (1 - winRatio / 100)} />
                    </svg>
                    <div>
                      <p className="text-2xl font-bold text-emerald-600">{winRatio}%</p>
                      <p className="text-xs text-slate-500">{t('crm:contacts.wonLostSummary', { won: intelWon.length, lost: intelLost.length })}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Side column */}
        <div className="space-y-3">
          {/* Companies (linked company) */}
          <RelatedRecordsCard
            title={t('crm:fields.companies')} count={counts.companies} icon={ICONS.companies}
            items={contact.company ? [contact.company] : []}
            onItemClick={(c) => navigate(`/companies/${c.id}`)}
            onAdd={openAddCompany} addLabel={t('crm:contacts.addPlus')}
            onViewAll={contact.company ? () => navigate(`/companies/${contact.company.id}`) : undefined}
            viewAllLabel={t('crm:contacts.viewCompany')}
            emptyText={t('crm:contacts.companiesEmptyText')}
            renderItem={(c) => (
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary-100 text-primary-700 text-xs font-bold">{getInitials(c.name)}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="truncate text-sm font-semibold text-slate-800">{c.name}</p>
                    <span className="inline-flex items-center rounded-full bg-primary-700 px-1.5 py-0.5 text-[9px] font-bold text-white">{t('crm:contacts.primary')}</span>
                  </div>
                  {c.website && (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 truncate">
                      <span className="text-slate-400">{t('crm:contacts.domainLabel')}</span>
                      <span className="text-primary-600 truncate">{c.website.replace(/^https?:\/\//, '')}</span>
                    </p>
                  )}
                </div>
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    const ok = await confirm({
                      title: t('crm:contacts.unlinkCompanyTitle'),
                      message: t('crm:contacts.unlinkCompanyMessage'),
                      confirmLabel: t('crm:shared.unlink'),
                      variant: 'info',
                    });
                    if (!ok) return;
                    await saveContactField('company_id', null);
                  }}
                  className="shrink-0 text-[11px] text-rose-500 hover:underline"
                >
                  {t('crm:shared.unlink')}
                </button>
              </div>
            )}
          />

          {/* Deals */}
          <RelatedRecordsCard
            title={t('crm:fields.deals')} count={counts.deals} icon={ICONS.deals}
            items={contact.deals || []}
            onItemClick={(d) => navigate(`/deals/${d.id}`)}
            onAdd={openAddDeal}
            onViewAll={() => switchTab('deals')}
            emptyText={t('crm:contacts.dealsEmpty')}
            renderItem={(d) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{d.title}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge color={DEAL_STAGE_BADGE_COLOR[d.stage] || 'gray'}>{DEAL_STAGE_LABELS[d.stage] || d.stage}</Badge>
                  <span className="text-xs font-medium text-slate-700">{formatCurrency(d.value)}</span>
                </div>
                {d.close_date && <p className="text-[11px] text-slate-400 mt-0.5">{t('crm:contacts.closeColon', { date: formatDate(d.close_date) })}</p>}
              </div>
            )}
          />

          {/* Invoices */}
          <RelatedRecordsCard
            title={t('crm:deals.invoicesTab')} count={invoiceList.length} icon={ICONS.invoices}
            items={invoiceList} loading={invoicesLoading}
            onItemClick={(inv) => {
              const dId = inv.deal_id || inv.deal?.id;
              if (dId && inv.id) navigate(`/finance/invoices/${dId}/${inv.id}`);
              else if (dId) navigate(`/deals/${dId}`);
            }}
            emptyText={t('crm:contacts.invoicesEmpty')}
            renderItem={(inv) => (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-800">{inv.invoice_number || t('crm:contacts.invoiceFallback', { id: inv.id })}</p>
                  <span className="shrink-0 text-xs font-medium text-slate-700">{formatCurrency(inv.amount)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge color={INVOICE_STATUS_COLORS[inv.status] || 'gray'}>{INVOICE_STATUS_LABELS[inv.status] || inv.status || '—'}</Badge>
                  {inv.due_date && <span className="text-[11px] text-slate-400">{t('crm:shared.dueLabel', { date: formatDate(inv.due_date) })}</span>}
                </div>
                {inv.deal?.title && <p className="text-[11px] text-slate-400 mt-0.5 truncate">{inv.deal.title}</p>}
              </div>
            )}
          />

          {/* Related Contacts */}
          <RelatedRecordsCard
            title={t('crm:contacts.relatedContacts')} count={relatedList.length} icon={ICONS.contacts}
            items={relatedList} loading={relatedLoading}
            keyField="id"
            onItemClick={(rc) => navigate(`/contacts/${rc.id}`)}
            onAdd={openAddRelated} addLabel={t('crm:contacts.addPlus')}
            emptyText={t('crm:contacts.relatedEmpty')}
            renderItem={(rc) => (
              <div className="flex items-center gap-2">
                <UserAvatar user={{ name: rc.full_name, avatar_url: rc.avatar_url }} size={32} />
                <div className="flex-1 min-w-0">
                  <p className="block text-sm font-semibold text-slate-800 truncate">{rc.full_name}</p>
                  <p className="text-[11px] text-slate-500 truncate">{[rc.position, rc.company].filter(Boolean).join(' · ') || rc.email || '—'}</p>
                </div>
                {rc.label && <Badge color="gray">{rc.label}</Badge>}
                <button
                  onClick={(e) => { e.stopPropagation(); removeRelated(rc.id); }}
                  className="text-slate-400 hover:text-rose-600 shrink-0"
                  title={t('crm:contacts.removeLink')}
                  aria-label={t('crm:contacts.removeLink')}
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            )}
          />

          {/* Tickets */}
          <RelatedRecordsCard
            title={t('crm:contacts.ticketsTitle')} count={counts.tickets} icon={ICONS.tickets}
            items={contact.tickets || []}
            onItemClick={(t) => navigate(`/tickets/${t.id}`)}
            onAdd={() => navigate(`/tickets?action=create&contact_id=${id}`)}
            onViewAll={() => switchTab('tickets')}
            emptyText={t('crm:contacts.ticketsEmpty')}
            renderItem={(t) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">#{t.id} {t.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge color={TICKET_STATUS_BADGE_COLOR[t.status] || 'gray'}>{TICKET_STATUS_LABELS[t.status] || t.status}</Badge>
                  <Badge color={TICKET_PRIORITY_BADGE_COLOR[t.priority] || 'gray'}>{TICKET_PRIORITY_LABELS[t.priority] || t.priority}</Badge>
                </div>
              </div>
            )}
          />

          {/* Prospecting Agent */}
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.prospectingAgent')}</h3>
              <AiBadge />
            </div>
            <div className="space-y-3">
              <p className="text-xs text-slate-500">{t('crm:contacts.prospectingHint')}</p>
              <Button size="sm" onClick={runProspecting} disabled={prospectingLoading}>
                {prospectingLoading ? t('crm:contacts.thinking') : t('crm:contacts.getSuggestions')}
              </Button>
              {prospectingError && <p className="text-xs text-rose-600">{prospectingError}</p>}
              {prospectingText && (
                <>
                  <div className="rounded-md bg-primary-50 border border-primary-100 p-3 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                    {prospectingText}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!contact.email}
                    onClick={() => setShowEmailModal(true)}
                  >
                    {t('crm:contacts.composeEmail')}
                  </Button>
                </>
              )}
            </div>
          </Card>

          {/* Attachments */}
          <RelatedRecordsCard
            title={t('crm:shared.attachments')} count={fileList.length} icon={ICONS.attachments}
            items={fileList}
            onItemClick={(f) => handleFileDownload(f)}
            onAdd={canCreate ? () => fileInputRef.current?.click() : undefined}
            addLabel={uploadingFile ? '…' : t('crm:contacts.addPlus')}
            onViewAll={() => switchTab('documents')}
            emptyText={t('crm:contacts.attachmentsEmpty')}
            renderItem={(f) => (
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-md bg-slate-100 flex items-center justify-center text-[9px] font-bold text-slate-600 flex-shrink-0">
                  {(f.name?.split('.').pop() || 'FILE').toUpperCase().slice(0, 4)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-slate-700 truncate">{f.name}</p>
                  <p className="text-[10px] text-slate-400">{formatFileSize(f.size)} · {relativeTime(f.created_at)}</p>
                </div>
              </div>
            )}
          />
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileUpload} />

          {/* Notes */}
          <RelatedRecordsCard
            title={t('crm:fields.notes')} count={noteList.length} icon={ICONS.notes}
            items={noteList} maxRows={3}
            onAdd={() => setComposingNote(true)} addLabel={t('crm:contacts.addNoteLabel')}
            onViewAll={noteList.length > 3 ? () => { switchTab('activities'); setActivityFilter('note'); } : undefined}
            viewAllLabel={t('crm:contacts.viewAllNotes', { count: noteList.length })}
            emptyText={t('crm:contacts.noNotesYet')}
            renderItem={(n) => (
              <div className="flex gap-2">
                <div className="w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-[10px] font-bold flex-shrink-0">{getInitials(n.author?.name)}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-700 truncate">{n.author?.name}</p>
                    <p className="text-[11px] text-slate-400">{relativeTime(n.created_at)}</p>
                  </div>
                  <p className="text-xs text-slate-600 whitespace-pre-wrap break-words">{n.body}</p>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteNote(n); }}
                  className="text-slate-400 hover:text-rose-600 shrink-0"
                  aria-label={t('crm:contacts.deleteNote')}
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            )}
          />

          {/* Enrolled workflows */}
          <EnrolledWorkflows entityType="contact" entityId={id} />

          {/* Record metadata */}
          <RecordMetaCard
            owner={contact.creator?.name}
            onReassignOwner={openOwnerModal}
            createdAt={contact.created_at}
            updatedAt={contact.updated_at}
            extraRows={[
              { label: t('crm:fields.source'), value: contact.original_source || contact.lead_source || '--' },
              { label: t('crm:fields.contactId'), value: <span className="inline-flex items-center font-mono text-[11px]">{contact.id}<CopyButton value={String(contact.id)} label={t('crm:shared.copyId')} /></span> },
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
      case 'activities':
        return (
          <Card className="!p-3">
            <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:shared.activityTimeline')}</h3>
              <KebabMenu
                label={t('crm:contacts.logActivity')}
                items={LOG_ACTIVITY_OPTIONS.map((o) => ({
                  label: o.label,
                  icon: (
                    <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                      <path strokeLinecap="round" strokeLinejoin="round" d={o.d} />
                    </svg>
                  ),
                  onClick: () => {
                    if (o.key === 'note') setComposingNote(true);
                    else if (o.key === 'email') setShowEmailModal(true);
                    else if (o.key === 'call') setShowCallModal(true);
                    else if (o.key === 'meeting') setShowMeetModal(true);
                    else if (o.key === 'task') setShowTaskModal(true);
                  },
                }))}
              />
            </div>
            {/* Filter pills */}
            <div className="flex items-center gap-1.5 flex-wrap mb-4">
              {ACTIVITY_FILTER_OPTIONS.map((f) => {
                const active = activityFilter === f.key;
                return (
                  <button
                    key={f.key || 'all'}
                    onClick={() => setActivityFilter(f.key)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-primary-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            {filteredActivities.length === 0 ? (
              <EmptyState icon={ICONS.activities} title={t('crm:contacts.noActivitiesYet')} description={t('crm:contacts.noActivitiesDesc')} />
            ) : (
              <ul className="space-y-3">
                {filteredActivities.map((a) => {
                  const ic = activityIcon[a.type] || activityIcon.note;
                  return (
                    <li key={a.id} className="flex gap-3">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-full ${ic.bg} flex-shrink-0`}>
                        <svg className={`h-4 w-4 ${ic.fg}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d={ic.d} /></svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-slate-700">
                          {/* Older notes predate note logging: no known author. */}
                          {a.user?.name || a.type !== 'note' ? <><span className="font-semibold">{a.user?.name || t('crm:shared.systemFallback')}</span> · </> : null}
                          {a.description}
                        </p>
                        <p className="text-xs text-slate-400">{a.created_at ? relativeTime(a.created_at) : t('crm:shared.dateNotRecorded')}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      case 'leads':
        return (
          <Card className="!p-3">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.linkedLeads')}</h3>
              <Button size="sm" onClick={openAddLead}>{t('crm:contacts.addLead')}</Button>
            </div>
            {contact.leads && contact.leads.length > 0 ? (
              <Table columns={leadColumns} data={contact.leads} onRowClick={(row) => navigate(`/leads/${row.id}`)} />
            ) : (
              <EmptyState icon={ICONS.leads} title={t('crm:contacts.noLinkedLeads')} description={t('crm:contacts.noLinkedLeadsDesc')} />
            )}
          </Card>
        );
      case 'deals':
        return (
          <Card className="!p-3">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.linkedDeals')}</h3>
              <Button size="sm" onClick={openAddDeal}>{t('crm:contacts.addDeal')}</Button>
            </div>
            {contact.deals && contact.deals.length > 0 ? (
              <Table columns={dealColumns} data={contact.deals} onRowClick={(row) => navigate(`/deals/${row.id}`)} />
            ) : (
              <EmptyState icon={ICONS.deals} title={t('crm:contacts.noLinkedDeals')} description={t('crm:contacts.noLinkedDealsDesc')} />
            )}
          </Card>
        );
      case 'revenue':
        return (
          <RevenueTab
            fetcher={() => contactService.financialSummary(contact.id)}
            fetchKey={contact.id}
            emptyHint={t('crm:contacts.noRevenueYet')}
          />
        );
      case 'tickets':
        return (
          <Card className="!p-3">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.supportTickets')}</h3>
              <Button size="sm" onClick={() => navigate(`/tickets?action=create&contact_id=${id}`)}>{t('crm:contacts.createTicket')}</Button>
            </div>
            {contact.tickets && contact.tickets.length > 0 ? (
              <Table columns={ticketColumns} data={contact.tickets} onRowClick={(row) => navigate(`/tickets/${row.id}`)} />
            ) : (
              <EmptyState icon={ICONS.tickets} title={t('crm:contacts.noLinkedTickets')} description={t('crm:contacts.noLinkedTicketsDesc')} />
            )}
          </Card>
        );
      case 'emails':
        return (
          <Card className="!p-3">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.emailThread')}</h3>
              <Button size="sm" onClick={() => setShowEmailModal(true)}>{t('crm:contacts.composeEmail')}</Button>
            </div>
            {emailList.length === 0 ? (
              <EmptyState title={t('crm:contacts.noEmails')} description={t('crm:contacts.noEmailsDesc')} />
            ) : (
              <ul className="space-y-2">
                {emailList.map((m) => (
                  <li key={m.id} className="border border-slate-200 rounded-lg p-3 hover:bg-slate-50">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge color={m.direction === 'sent' ? 'blue' : 'gray'}>{m.direction === 'sent' ? t('crm:fields.sent') : t('crm:contacts.receivedLabel')}</Badge>
                        <span className="text-sm font-semibold text-slate-800 truncate">{m.subject}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 flex-shrink-0">{relativeTime(m.created_at)}</span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">{m.preview}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{m.user?.name || ''}</span>
                      <span className="capitalize">{m.status}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      case 'meetings':
        return (
          <Card className="!p-3">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.meetings')}</h3>
              <Button size="sm" onClick={() => setShowMeetModal(true)}>{t('crm:contacts.scheduleMeet')}</Button>
            </div>
            {meetingList.length === 0 ? (
              <EmptyState icon={ICONS.meetings} title={t('crm:contacts.noMeetings')} description={t('crm:contacts.noMeetingsDesc')} />
            ) : (
              <ul className="space-y-3">
                {meetingList.map((m) => (
                  <li key={m.id} className="border border-slate-200 rounded-lg p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-800">{m.title}</p>
                      <span className="text-[11px] text-slate-400">
                        {m.meeting_date
                          ? new Date(`${m.meeting_date}T${m.start_time || '00:00'}`).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
                          : '—'}
                      </span>
                    </div>
                    {(() => {
                      const detail = [
                        m.start_time && m.end_time ? `${m.start_time}–${m.end_time}` : m.start_time,
                        m.location,
                      ].filter(Boolean).join(' · ');
                      return detail ? <p className="text-xs text-slate-500 mt-0.5">{detail}</p> : null;
                    })()}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {m.status && <Badge color="gray">{m.status.replace(/_/g, ' ')}</Badge>}
                      {m.meeting_url && <a href={m.meeting_url} target="_blank" rel="noopener noreferrer" className="text-[11px] font-medium text-primary-600 hover:underline">{t('crm:shared.join')}</a>}
                    </div>
                    {m.description && <p className="text-xs text-slate-600 mt-2">{m.description}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      case 'tasks':
        return (
          <Card className="!p-3">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:contacts.tasks')}</h3>
              {canCreate && <Button size="sm" onClick={() => setShowTaskModal(true)}>{t('crm:contacts.addTask')}</Button>}
            </div>
            {taskList.length === 0 ? (
              <EmptyState icon={ICONS.tasks} title={t('crm:contacts.noTasks')} description={t('crm:contacts.noTasksDesc')} />
            ) : (
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {taskList.map((task) => {
                  const overdue = task.status !== 'completed' && task.due_date && new Date(task.due_date) < new Date();
                  return (
                    <li key={task.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                      <Checkbox
                        checked={task.status === 'completed'}
                        onChange={() => toggleTaskComplete(task)}
                        aria-label={t('crm:contacts.completeTask')}
                      />
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-medium ${task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-800'} truncate`}>{task.title}</p>
                        <p className={`text-xs ${overdue ? 'text-rose-600' : 'text-slate-400'}`}>{t('crm:contacts.dueTaskLabel', { date: formatDate(task.due_date) })}</p>
                      </div>
                      <Badge color={TASK_PRIORITY_BADGE_COLOR[task.priority] || 'gray'}>{TASK_PRIORITY_LABELS[task.priority] || task.priority}</Badge>
                      <Badge color={TASK_STATUS_BADGE_COLOR[task.status] || 'gray'}>{TASK_STATUS_LABELS[task.status] || task.status?.replace(/_/g, ' ')}</Badge>
                      <UserAvatar user={task.assignee} size={28} className="hidden sm:inline-flex h-7 w-7" />
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      case 'followups':
        return <RecordFollowUps recordType="contact" recordId={id} recordLabel={contact.full_name || contact.name} />;
      case 'documents':
        return <RecordDocuments documentableType="contact" documentableId={contact.id} canEdit={canEdit} canDelete={canDelete} onFlash={(m) => toast.info(m)} />;
      default:
        return null;
    }
  };

  return (
    <>
      <RecordDetailShell
        pageTitle={contact.full_name}
        avatar={headerAvatar}
        title={contact.full_name}
        badges={headerBadges}
        subtitle={headerSubtitle}
        onBack={() => navigate('/contacts')}
        backLabel={t('crm:fields.contacts')}
        actions={headerActions}
        menuItems={menuItems}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={switchTab}
      >
        {renderTab()}

        {/* Inline note composer (shown across all tabs when triggered) */}
        {composingNote && (
          <Card className="mt-4">
            <h4 className="text-sm font-semibold text-slate-800 mb-2">{t('crm:contacts.addNoteTitle')}</h4>
            <Textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              rows={3}
              placeholder={t('crm:contacts.notePlaceholder')}
              autoFocus
            />
            <div className="mt-2 flex gap-2 justify-end">
              <Button size="sm" variant="secondary" onClick={() => { setComposingNote(false); setNoteDraft(''); }}>{t('common:actions.cancel')}</Button>
              <Button size="sm" onClick={() => addNote(noteDraft)}>{t('crm:contacts.saveNote')}</Button>
            </div>
          </Card>
        )}
      </RecordDetailShell>

      {/* ────── Modals ────── */}

      {/* Single shared Gmail compose modal */}
      <GmailComposeModal
        open={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        to={contact.email ?? ''}
        entityType="contact"
        entityId={contact.id}
      />

      {/* Schedule Google Meet modal */}
      <MeetingFormModal
        open={showMeetModal}
        onClose={() => setShowMeetModal(false)}
        defaultConferencing="google"
        defaultTitle={t('crm:contacts.meetingWith', { name: contact?.full_name || '' })}
        guestEmail={contact?.email}
        entityType="contact"
        entityId={contact?.id}
      />

      {/* Edit Modal */}
      <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title={t('crm:contacts.edit')} placement="right"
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
            <Input label={t('crm:fields.firstName')} id="first_name" name="first_name" value={form.first_name} onChange={handleChange} error={formErrors.first_name} required />
            <Input label={t('crm:fields.lastName')} id="last_name" name="last_name" value={form.last_name} onChange={handleChange} error={formErrors.last_name} required />
            <Input label={t('crm:fields.email')} id="email" name="email" type="email" value={form.email} onChange={handleChange} />
            <Input label={t('crm:fields.phone')} id="phone" name="phone" type="tel" placeholder="+1 (555) 000-0000" value={form.phone} onChange={handleChange} error={formErrors.phone} />
            <Input label={t('crm:fields.position')} id="position" name="position" value={form.position} onChange={handleChange} />
            <Select label={t('crm:fields.company')} id="company_id" name="company_id" options={companyFormOptions} value={form.company_id} onChange={handleChange} />
            <Textarea label={t('crm:fields.notes')} id="notes" name="notes" rows={3} value={form.notes} onChange={handleChange} error={formErrors.notes} />
          </div>
        </form>
      </Modal>

      {/* Reassign Owner Modal */}
      <Modal isOpen={showOwnerModal} onClose={() => setShowOwnerModal(false)} title={t('crm:contacts.reassignOwner')}
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowOwnerModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={submitOwner} disabled={savingOwner}>{savingOwner ? t('common:actions.loading') : t('crm:shared.saveChanges')}</Button>
          </div>
        }
      >
        <Select
          label={t('crm:fields.owner')}
          value={ownerDraft}
          onChange={(e) => { setOwnerDraft(e.target.value); setOwnerError(''); }}
          options={withBlankOption(
            assignableUsers.map((u) => ({ value: String(u.id), label: u.name })),
            t('crm:fields.selectOwner'),
          )}
          error={ownerError}
        />
      </Modal>

      {/* Call Modal — logs a call (with disposition) to the real call_logs store */}
      <LogCallModal
        isOpen={showCallModal}
        onClose={() => setShowCallModal(false)}
        contactId={id}
        onLogged={() => fetchContact({ silent: true })}
      />

      {/* Task Modal */}
      <Modal isOpen={showTaskModal} onClose={() => setShowTaskModal(false)} title={t('crm:contacts.taskModalTitle')} placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowTaskModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={submitTask}>{t('crm:contacts.taskModalTitle')}</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input label={t('crm:fields.title')} value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select label={t('crm:fields.priority')} value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })} options={[
              { value: 'low', label: t('crm:contacts.prioLow') },
              { value: 'medium', label: t('crm:contacts.prioMedium') },
              { value: 'high', label: t('crm:contacts.prioHigh') },
              { value: 'urgent', label: t('crm:contacts.prioUrgent') },
            ]} />
            <Input type="date" label={t('crm:fields.dueDate')} value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })} />
          </div>
          <Select label={t('crm:fields.assignee')} value={taskForm.assignee_id} onChange={(e) => setTaskForm({ ...taskForm, assignee_id: e.target.value })}
            options={[{ value: '', label: t('crm:fields.unassigned') }, ...assignableUsers.map((u) => ({ value: String(u.id), label: u.name }))]} />
        </div>
      </Modal>

      <FollowUpFormModal
        open={showFollowUpModal}
        onClose={() => setShowFollowUpModal(false)}
        entityType="contact"
        entityId={id}
        entityLabel={contact.full_name || contact.name}
        onCreated={() => fetchContact?.({ silent: true })}
      />

      <AssociationPanel
        isOpen={showAddCompany}
        onClose={() => setShowAddCompany(false)}
        title={t('crm:contacts.addCompanyToContact')}
        thing={t('crm:contacts.thingCompany')}
        linkOptions={companies
          .filter((c) => String(c.id) !== String(contact.company_id))
          .map((c) => ({ value: c.id, label: c.name }))}
        onLink={linkExistingCompany}
        createFields={[
          { name: 'name', label: t('crm:fields.companyName'), required: true },
          { name: 'website', label: t('crm:fields.website') },
          { name: 'email', label: t('crm:fields.email'), type: 'email' },
        ]}
        onCreate={createAndLinkCompany}
        saving={companyPanelSaving}
        error={companyPanelError}
      />

      {/* Add Related Contact Modal */}
      <Modal isOpen={showAddRelated} onClose={() => setShowAddRelated(false)} title={t('crm:contacts.linkContactTitle')} placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowAddRelated(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={submitAddRelated} disabled={savingRelated || !relatedPick}>{savingRelated ? t('common:actions.loading') : t('crm:contacts.linkContact')}</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Select
            label={t('crm:fields.contact')}
            value={relatedPick}
            onChange={(e) => setRelatedPick(e.target.value)}
            searchable
            options={[
              { value: '', label: t('crm:fields.selectContact') },
              ...relatedOptions
                .filter((c) => String(c.id) !== String(contact.id))
                .map((c) => ({ value: String(c.id), label: c.full_name || `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.email || t('crm:contacts.contactFallback', { id: c.id }) })),
            ]}
          />
          <Input
            label={t('crm:contacts.labelOptional')}
            placeholder={t('crm:contacts.labelPlaceholder')}
            value={relatedLabel}
            onChange={(e) => setRelatedLabel(e.target.value)}
          />
        </div>
      </Modal>

      {/* Add Lead (inline — links to this contact, stays on the Leads tab) */}
      <Modal isOpen={showLeadModal} onClose={() => setShowLeadModal(false)} title={t('crm:contacts.addLeadTitle')} placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowLeadModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={submitLead} disabled={leadSaving}>{leadSaving ? t('common:actions.loading') : t('crm:contacts.createLead')}</Button>
          </div>
        }
      >
        <form onSubmit={submitLead} className="space-y-4">
          <Input label={t('crm:fields.title')} id="lead_title" required value={leadForm.title}
            onChange={(e) => { setLeadForm({ ...leadForm, title: e.target.value }); if (leadErrors.title) setLeadErrors({}); }}
            error={leadErrors.title} />
          <Select label={t('crm:fields.source')} id="lead_source" options={LEAD_SOURCE_OPTIONS} value={leadForm.source}
            onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })} />
          <Select label={t('crm:fields.stage')} id="lead_stage" options={LEAD_STAGE_OPTIONS} value={leadForm.stage}
            onChange={(e) => setLeadForm({ ...leadForm, stage: e.target.value })} />
          <Textarea label={t('crm:fields.description')} id="lead_description" rows={4} value={leadForm.description}
            onChange={(e) => setLeadForm({ ...leadForm, description: e.target.value })} />
          <p className="text-xs text-slate-500">{t('crm:contacts.linkedToPrefix')} <strong>{contact.full_name}</strong>{contact.company ? ` · ${contact.company.name}` : ''}.</p>
        </form>
      </Modal>

      {/* Add Deal (inline — link an existing deal or create a new one) */}
      <Modal isOpen={showDealModal} onClose={() => setShowDealModal(false)} title={t('crm:contacts.addDealTitle')} placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowDealModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={submitDeal} disabled={dealSaving}>
              {dealSaving ? t('common:actions.loading') : (dealMode === 'link' ? t('crm:contacts.linkDeal') : t('crm:contacts.createDeal'))}
            </Button>
          </div>
        }
      >
        {/* Mode toggle — link an existing deal (when any exist) or create a new one */}
        <div className="mb-4 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
          <button type="button" onClick={() => setDealMode('create')}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors ${dealMode === 'create' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            {t('crm:contacts.createNewMode')}
          </button>
          <button type="button" onClick={() => existingDeals.length > 0 && setDealMode('link')} disabled={existingDeals.length === 0}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors ${dealMode === 'link' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'} ${existingDeals.length === 0 ? 'cursor-not-allowed opacity-40 hover:text-slate-500' : ''}`}>
            {existingDeals.length ? t('crm:contacts.linkExistingCount', { count: existingDeals.length }) : t('crm:contacts.linkExistingMode')}
          </button>
        </div>

        {dealMode === 'link' ? (
          <div className="space-y-4">
            <Select label={t('crm:contacts.existingDeal')} id="deal_link" searchable value={dealLinkId}
              onChange={(e) => { setDealLinkId(e.target.value); if (dealErrors.link) setDealErrors({}); }}
              error={dealErrors.link}
              options={[
                { value: '', label: existingDealsLoading ? t('crm:contacts.loadingDeals') : t('crm:contacts.selectDeal') },
                ...existingDeals.map((d) => ({
                  value: String(d.id),
                  label: `${d.title}${d.value ? ` · ${formatCurrency(d.value)}` : ''} · ${DEAL_STAGE_LABELS[d.stage] || d.stage}`,
                })),
              ]} />
            <p className="text-xs text-slate-500">{t('crm:contacts.linkDealNote', { name: contact.full_name })}</p>
          </div>
        ) : (
          <form onSubmit={submitDeal} className="space-y-4">
            <Input label={t('crm:fields.title')} id="deal_title" required value={dealForm.title}
              onChange={(e) => { setDealForm({ ...dealForm, title: e.target.value }); if (dealErrors.title) setDealErrors({}); }}
              error={dealErrors.title} />
            <Input label={t('crm:fields.value')} id="deal_value" type="number" min="0" value={dealForm.value}
              onChange={(e) => setDealForm({ ...dealForm, value: e.target.value })} />
            <Select label={t('crm:fields.stage')} id="deal_stage" options={DEAL_STAGE_OPTIONS} value={dealForm.stage}
              onChange={(e) => setDealForm({ ...dealForm, stage: e.target.value })} />
            <Select label={t('crm:fields.pipeline')} id="deal_pipeline" options={DEAL_PIPELINE_OPTIONS} value={dealForm.pipeline}
              onChange={(e) => setDealForm({ ...dealForm, pipeline: e.target.value })} />
            <Textarea label={t('crm:fields.description')} id="deal_description" rows={4} value={dealForm.description}
              onChange={(e) => setDealForm({ ...dealForm, description: e.target.value })} />
            <p className="text-xs text-slate-500">{t('crm:contacts.linkedToPrefix')} <strong>{contact.full_name}</strong>{contact.company ? ` · ${contact.company.name}` : ''}.</p>
          </form>
        )}
      </Modal>

      {/* Add to Sequence */}
      <Modal isOpen={showSequenceModal} onClose={() => setShowSequenceModal(false)} title={t('crm:contacts.addToSequence')}
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowSequenceModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={submitSequence} disabled={enrolling || !sequencePick}>{enrolling ? t('common:actions.loading') : t('crm:shared.add')}</Button>
          </div>
        }
      >
        <Select label={t('crm:contacts.sequenceLabel')} value={sequencePick} onChange={(e) => setSequencePick(e.target.value)} searchable
          options={[{ value: '', label: t('crm:contacts.selectSequence') }, ...sequences.map((s) => ({ value: String(s.id), label: s.name }))]} />
        {sequences.length === 0 ? <p className="mt-2 text-sm text-slate-500">{t('crm:contacts.noSequences')}</p> : null}
      </Modal>

      {/* Merge duplicate */}
      <Modal isOpen={showMergeModal} onClose={() => setShowMergeModal(false)} title={t('crm:contacts.mergeTitle')}
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowMergeModal(false)}>{t('common:actions.cancel')}</Button>
            <Button variant="danger" onClick={submitMerge} disabled={merging || !mergePick}>{merging ? t('common:actions.loading') : t('crm:contacts.mergeBtn')}</Button>
          </div>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
          {t('crm:contacts.mergeIntro', { name: contact.full_name })}
        </p>
        <Select label={t('crm:contacts.duplicateContactLabel')} value={mergePick} onChange={(e) => setMergePick(e.target.value)} searchable
          options={[{ value: '', label: t('crm:contacts.selectContactPlaceholder') }, ...mergeOptions.map((c) => ({ value: String(c.id), label: `${c.full_name || `${c.first_name || ''} ${c.last_name || ''}`.trim() || t('crm:contacts.contactFallback', { id: c.id })}${c.email ? ` · ${c.email}` : ''}` }))]} />
      </Modal>

      <ConfirmDialog
        isOpen={showArchiveConfirm}
        onConfirm={archiveContact}
        onCancel={() => setShowArchiveConfirm(false)}
        title={t('crm:contacts.archiveTitle')}
        message={t('crm:contacts.archiveMessage', { name: contact.full_name })}
        confirmLabel={archiving ? t('common:actions.loading') : t('crm:contacts.archiveBtn')}
        variant="danger"
      />

      <ConfirmDialogEl />
    </>
  );
};

export default ContactDetails;
