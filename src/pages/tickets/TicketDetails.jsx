import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Input, Select, Textarea, Card, Badge, Modal, RecordDetailShell, LoadingState, EmptyState, ErrorState, InlineField } from '../../components';
import UserAvatar from '../../components/ui/UserAvatar';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import SummarizeButton from '../../components/ai/SummarizeButton';
import GmailComposeModal from '../../components/gmail/GmailComposeModal';
import RecordDocuments from '../../components/documents/RecordDocuments';
import FollowUpFormModal from '../../components/follow-ups/FollowUpFormModal';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import CannedReplyManager from './CannedReplyManager';
import { useTranslation } from 'react-i18next';
import usePagePermissions from '../../hooks/usePagePermissions';
import {
  TICKET_STATUS_OPTIONS,
  TICKET_STATUS_BADGE_COLOR,
  TICKET_PRIORITY_OPTIONS,
  TICKET_PRIORITY_BADGE_COLOR,
  TICKET_VISIBILITY_SCOPE_OPTIONS,
  TICKET_VISIBILITY_SCOPE_BADGE_COLOR,
} from '../../constants/crmOptions';
import { formatDate, formatDateTime } from '../../utils/formatters';
import ticketService from '../../services/ticketService';
import cannedReplyService from '../../services/cannedReplyService';
import employeeService from '../../services/employeeService';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import companyService from '../../services/companyService';
import contactService from '../../services/contactService';
import clientService from '../../services/clientService';
import projectService from '../../services/projectService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';

// Activity action -> support-namespace key for the read-only timeline.
const ACTIVITY_ACTION_KEYS = {
  created: 'ticketDetails.activityCreated',
  status_changed: 'ticketDetails.activityStatusChanged',
  assigned: 'ticketDetails.activityAssigned',
  due_date_changed: 'ticketDetails.activityDueDateChanged',
  reply_added: 'ticketDetails.activityReplyAdded',
};

// SVG path strings for the detail-page tabs.
const TAB_ICONS = {
  overview: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z',
  documents: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z',
  activity: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
};

const TicketDetails = () => {
  const { t, i18n } = useTranslation('support');
  const statusOptions = TICKET_STATUS_OPTIONS.map((o) => ({ ...o, label: t(`status.${o.value}`) }));
  const priorityOptions = TICKET_PRIORITY_OPTIONS.map((o) => ({ ...o, label: t(`priority.${o.value}`) }));
  const visibilityOptions = TICKET_VISIBILITY_SCOPE_OPTIONS.map((o) => ({ ...o, label: t(`visibility.${o.value}`) }));
  const enumLabel = (prefix, v) => (v && i18n.exists(`support:${prefix}.${v}`) ? t(`${prefix}.${v}`) : v);
  const { id } = useParams();
  const navigate = useNavigate();
  const { canEdit, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const sys = useSystemFieldConfig('ticket', ['title']);
  const [ticket, setTicket] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [gmailOpen, setGmailOpen] = useState(false);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);

  // Activity timeline (loaded on first switch to the Activity tab)
  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesLoaded, setActivitiesLoaded] = useState(false);

  // Canned replies (composer)
  const [cannedReplies, setCannedReplies] = useState([]);
  const [cannedMenuOpen, setCannedMenuOpen] = useState(false);
  const [manageCannedOpen, setManageCannedOpen] = useState(false);
  const [form, setForm] = useState({
    title: '', description: '', status: 'open', priority: 'medium', due_date: '',
    contact_id: '', company_id: '', project_id: '', client_user_id: '',
    visibility_scope: 'assigned_client_only', internal_notes: '', client_update: '',
    custom_fields: {},
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Reply thread
  const [replies, setReplies] = useState([]);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [replyVisibility, setReplyVisibility] = useState('internal');
  const [replyFiles, setReplyFiles] = useState([]);
  const [replyError, setReplyError] = useState(null);
  const [sendingReply, setSendingReply] = useState(false);
  // Tracks whether the agent manually chose a Send-As mode, so a ticket refetch
  // (e.g. an inline sidebar edit) never silently flips their choice.
  const visibilityTouched = useRef(false);

  const fetchTicket = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await ticketService.getById(id);
      setTicket(response.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('entities.theTicket') }));
    } finally {
      setLoading(false);
    }
  };

  const fetchCompanies = async () => {
    try {
      const response = await companyService.getAll();
      setCompanies(response.data?.items || []);
    } catch (err) { console.error('Failed to load companies', err); }
  };

  const fetchContacts = async () => {
    try {
      const response = await contactService.getAll();
      setContacts(response.data?.items || []);
    } catch (err) { console.error('Failed to load contacts', err); }
  };

  const fetchClients = async () => {
    try {
      const response = await clientService.getAll({ per_page: 100 });
      setClients(response.data?.items || []);
    } catch (err) { console.error('Failed to load clients', err); /* may 403 for some roles */ }
  };

  const fetchProjects = async () => {
    try {
      const response = await projectService.getAll({ per_page: 100 });
      setProjects(response.data?.items || []);
    } catch (err) { console.error('Failed to load projects', err); /* may 403 for some roles */ }
  };

  const fetchAgents = async () => {
    try {
      const response = await employeeService.getCrmAssignable({ per_page: 100, sort_by: 'name', sort_order: 'asc' });
      setAgents(response.data?.items || response.data || []);
    } catch (err) { console.error('Failed to load agents', err); }
  };

  const fetchReplies = async () => {
    try {
      setRepliesLoading(true);
      const response = await ticketService.getReplies(id);
      setReplies(response.data?.items || []);
    } catch (err) {
      // thread is non-critical; leave empty on failure
      console.error('Failed to load ticket replies', err);
    } finally {
      setRepliesLoading(false);
    }
  };

  const fetchCannedReplies = async () => {
    try {
      const response = await cannedReplyService.getAll();
      setCannedReplies(response.data?.items || []);
    } catch (err) { console.error('Failed to load canned replies', err); }
  };

  const fetchActivities = async () => {
    try {
      setActivitiesLoading(true);
      const response = await ticketService.getActivities(id);
      setActivities(response.data?.items || []);
      setActivitiesLoaded(true);
    } catch (err) {
      console.error('Failed to load ticket activities', err);
    } finally {
      setActivitiesLoading(false);
    }
  };

  useEffect(() => {
    fetchTicket();
    fetchCompanies();
    fetchContacts();
    fetchClients();
    fetchProjects();
    fetchAgents();
    fetchReplies();
    fetchCannedReplies();
  }, [id]);

  // Load activities the first time the Activity tab is opened.
  useEffect(() => {
    if (activeTab === 'activity' && !activitiesLoaded && !activitiesLoading) fetchActivities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Smarter composer default: reply to the customer when the ticket has a
  // recipient and isn't internal-only; otherwise default to an internal note.
  useEffect(() => {
    if (!ticket || visibilityTouched.current) return;
    const hasRecipient = !!(ticket.contact_id || ticket.contact || ticket.client_user_id);
    const clientReachable = ticket.visibility_scope !== 'internal_only';
    setReplyVisibility(hasRecipient && clientReachable ? 'client_visible' : 'internal');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket?.id]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };

  const openEditModal = () => {
    setForm({
      title: ticket.title || '',
      description: ticket.description || '',
      status: ticket.status || 'open',
      priority: ticket.priority || 'medium',
      due_date: ticket.due_date || '',
      contact_id: ticket.contact_id || '',
      company_id: ticket.company_id || '',
      project_id: ticket.project_id || '',
      client_user_id: ticket.client_user_id || '',
      visibility_scope: ticket.visibility_scope || 'assigned_client_only',
      internal_notes: ticket.internal_notes || '',
      client_update: ticket.client_update || '',
      custom_fields: ticket.custom_fields || {},
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    const errors = { ...sys.missingRequired(form) };
    if (!form.title.trim()) errors.title = t('tickets.titleRequired');
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }

    try {
      setSaving(true);
      const payload = {
        ...form,
        contact_id: form.contact_id || null,
        company_id: form.company_id || null,
        project_id: form.project_id || null,
        client_user_id: form.client_user_id || null,
      };
      await ticketService.update(id, payload);
      setShowEditModal(false);
      fetchTicket();
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'update', entity: t('entities.ticket') }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleChangeStatus = async (nextStatus, failureMessage) => {
    try {
      setSaving(true);
      await ticketService.update(id, { status: nextStatus });
      await fetchTicket();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: t('entities.ticket'), fallback: failureMessage }));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmClose = async () => {
    await handleChangeStatus('closed', t('ticketDetails.failedClose'));
    setShowCloseModal(false);
  };

  const handleMarkResolved = async () => {
    const ok = await confirm({
      title: t('tickets.resolvedConfirmTitle'),
      message: t('tickets.resolvedConfirmMessage', { title: ticket?.title || t('tickets.fallbackTicket') }),
      confirmLabel: t('actions.markResolved'),
      variant: 'info',
    });
    if (!ok) return;
    await handleChangeStatus('resolved', t('ticketDetails.failedResolve'));
  };

  // Inline Status save: resolving/closing from the sidebar dropdown is consequential,
  // so confirm first. A cancelled confirm returns silently — InlineField closes edit
  // mode and keeps showing the server value (the original status), no error.
  const saveStatusField = async (value) => {
    if (value === 'resolved' || value === 'closed') {
      const closing = value === 'closed';
      const title = ticket?.title || t('tickets.fallbackTicket');
      const ok = await confirm({
        title: closing ? t('tickets.closeConfirmTitle') : t('tickets.resolvedConfirmTitle'),
        message: closing
          ? t('tickets.closeConfirmMessage', { title })
          : t('tickets.resolvedConfirmMessage', { title }),
        confirmLabel: closing ? t('actions.closeTicket') : t('actions.markResolved'),
        variant: closing ? 'danger' : 'info',
        ...(closing ? { requireText: false } : {}),
      });
      if (!ok) return;
    }
    await saveField('status', value);
  };

  // Inline single-field save (mirrors the Contact/Company/Deal/Project detail pages).
  const saveField = async (field, value) => {
    await ticketService.update(id, { [field]: value === '' ? null : value });
    await fetchTicket();
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: t('actions.deleteTicket'),
      message: ticket?.title ? t('tickets.deleteMessage', { title: ticket.title }) : t('tickets.deleteMessageNoTitle'),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await ticketService.delete(id);
      navigate('/tickets');
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: t('entities.ticket') }));
    } finally {
      setSaving(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyBody.trim()) {
      setReplyError(t('ticketDetails.replyEmpty'));
      return;
    }
    try {
      setSendingReply(true);
      setReplyError(null);
      const formData = new FormData();
      formData.append('body', replyBody);
      formData.append('visibility', replyVisibility);
      replyFiles.forEach((file) => formData.append('attachments[]', file));
      await ticketService.addReply(id, formData);
      setReplyBody('');
      setReplyFiles([]);
      visibilityTouched.current = false;
      await fetchReplies();
      // Activities likely changed (a reply was added); refresh if already loaded.
      if (activitiesLoaded) fetchActivities();
    } catch (err) {
      setReplyError(getErrorMessage(err, { action: 'create', entity: t('entities.reply') }));
    } finally {
      setSendingReply(false);
    }
  };

  // Insert a canned reply into the composer: append to existing text or fill an
  // empty body. Keeps any text the agent already typed.
  const insertCannedReply = (reply) => {
    setReplyBody((current) => (current.trim() ? `${current}\n\n${reply.body}` : reply.body));
    setReplyError(null);
    setCannedMenuOpen(false);
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchTicket} />;
  if (!ticket) return <EmptyState title={t('ticketDetails.notFound')} />;

  const contactFormOptions = [
    { value: '', label: t('tickets.selectContact') },
    ...contacts.map(c => ({ value: c.id, label: `${c.first_name} ${c.last_name}` })),
  ];

  const companyFormOptions = [
    { value: '', label: t('tickets.selectCompany') },
    ...companies.map(c => ({ value: c.id, label: c.name })),
  ];

  const clientFormOptions = [
    { value: '', label: t('tickets.noClient') },
    ...clients.map(c => ({ value: c.id, label: c.name || c.email })),
  ];

  const projectFormOptions = [
    { value: '', label: t('tickets.noProject') },
    ...projects.map(p => ({ value: p.id, label: p.name })),
  ];

  const agentOptions = [
    { value: '', label: t('tickets.unassigned') },
    ...agents.map((a) => ({ value: String(a.id), label: a.name })),
  ];

  const statusLabel = enumLabel('status', ticket.status);
  const priorityLabel = enumLabel('priority', ticket.priority);
  const assigneeName = ticket.assignee_name || ticket.assignee?.name || t('tickets.unassigned');

  const isClosed = ticket.status === 'closed';
  const isResolved = ticket.status === 'resolved';
  const canReopen = isClosed || isResolved;

  const headerAvatar = (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}><path strokeLinecap="round" strokeLinejoin="round" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" /></svg>
    </span>
  );
  const headerBadges = (
    <>
      <Badge color={TICKET_STATUS_BADGE_COLOR[ticket.status] || 'gray'}>{statusLabel}</Badge>
      <Badge color={TICKET_PRIORITY_BADGE_COLOR[ticket.priority] || 'gray'}>{priorityLabel}</Badge>
    </>
  );
  const headerSubtitle = (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      {ticket.company ? <button className="text-primary-600 hover:underline" onClick={() => navigate(`/companies/${ticket.company.id}`)}>{ticket.company.name}</button> : <span className="text-slate-400">{t('ticketDetails.noCompany')}</span>}
      <span className="text-slate-300">·</span>
      {ticket.contact ? <button className="text-primary-600 hover:underline" onClick={() => navigate(`/contacts/${ticket.contact.id}`)}>{ticket.contact.first_name} {ticket.contact.last_name}</button> : <span className="text-slate-400">{t('ticketDetails.noContact')}</span>}
      <span className="text-slate-300">·</span>
      <span>{assigneeName}</span>
      {ticket.due_date ? <><span className="text-slate-300">·</span><span>{t('ticketDetails.due', { date: formatDate(ticket.due_date) })}</span></> : null}
    </span>
  );
  const headerActions = (
    <>
      <Button variant="secondary" size="sm" onClick={() => setGmailOpen(true)}>{t('ticketDetails.sendEmail')}</Button>
      <Button variant="secondary" size="sm" onClick={() => setFollowUpOpen(true)}>{t('ticketDetails.followUp')}</Button>
      {canReopen && <Button variant={isClosed ? 'primary' : 'secondary'} size="sm" onClick={() => handleChangeStatus('open', t('ticketDetails.failedReopen'))} disabled={saving}>{t('actions.reopenTicket')}</Button>}
      {!isClosed && !isResolved && <Button size="sm" onClick={handleMarkResolved} disabled={saving}>{t('actions.markResolved')}</Button>}
      {!isClosed && <Button variant="secondary" size="sm" onClick={() => setShowCloseModal(true)} disabled={saving}>{t('actions.closeTicket')}</Button>}
      <SummarizeButton entity="ticket" id={ticket.id} />
    </>
  );
  const headerMenu = [
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: openEditModal }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), danger: true, onClick: handleDelete }] : []),
  ];

  return (
    <>
      <RecordDetailShell
        pageTitle={ticket.title}
        avatar={headerAvatar}
        title={ticket.title}
        badges={headerBadges}
        subtitle={headerSubtitle}
        onBack={() => navigate('/tickets')}
        backLabel={t('ticketDetails.backLabel')}
        actions={headerActions}
        menuItems={headerMenu}
        tabs={[
          { key: 'overview', label: t('ticketDetails.tabOverview'), icon: TAB_ICONS.overview },
          { key: 'documents', label: t('ticketDetails.tabDocuments'), icon: TAB_ICONS.documents },
          { key: 'activity', label: t('ticketDetails.tabActivity'), icon: TAB_ICONS.activity },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
      {activeTab === 'documents' && (
        <RecordDocuments
          documentableType="ticket"
          documentableId={ticket.id}
          canEdit={canEdit}
          canDelete={canDelete}
          onFlash={(m) => (toast.info ? toast.info(m) : toast.success(m))}
        />
      )}

      {activeTab === 'activity' && (
        <Card>
          <h3 className="text-lg font-semibold text-slate-800 mb-4">{t('ticketDetails.activityTitle')}</h3>
          {activitiesLoading ? (
            <LoadingState message={t('ticketDetails.loadingActivity')} className="py-12" spinnerClassName="h-8 w-8" />
          ) : activities.length === 0 ? (
            <p className="text-sm text-slate-500">{t('ticketDetails.noActivity')}</p>
          ) : (
            <ul className="space-y-4">
              {activities.map((a) => (
                <li key={a.id} className="flex gap-3">
                  <UserAvatar user={{ name: a.user_name, avatar_url: a.user_avatar_url }} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-700">
                      <span className="font-semibold">{a.user_name || t('ticketDetails.system')}</span>{' '}
                      {ACTIVITY_ACTION_KEYS[a.action] ? t(ACTIVITY_ACTION_KEYS[a.action]) : a.action}
                    </p>
                    {a.description && <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-600">{a.description}</p>}
                    <p className="mt-0.5 text-xs text-slate-400">{formatDateTime(a.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {activeTab === 'overview' && (
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Main Content */}
        <div className="space-y-3 lg:col-span-2">
          <Card>
            <h3 className="text-lg font-semibold text-slate-800 mb-4">{t('actions.ticketDetails')}</h3>
            <div>
              <p className="text-sm text-slate-500">{t('fields.description')}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{ticket.description || '—'}</p>
            </div>

            {/* Custom fields (definitions with is_system=false) */}
            <div className="mt-6">
              <DynamicDetailFields
                entityType="ticket"
                record={ticket}
                onSave={async (patch) => {
                  await ticketService.update(id, { custom_fields: { ...(ticket.custom_fields || {}), ...patch } });
                  await fetchTicket();
                }}
              />
            </div>
          </Card>

          {ticket.internal_notes && (
            <Card>
              <h3 className="text-lg font-semibold text-slate-800 mb-4">{t('fields.internalNotes')}</h3>
              <p className="whitespace-pre-wrap text-sm text-slate-600">{ticket.internal_notes}</p>
            </Card>
          )}

          {ticket.client_update && (
            <Card>
              <h3 className="text-lg font-semibold text-slate-800 mb-4">{t('fields.clientUpdate')}</h3>
              <p className="whitespace-pre-wrap text-sm text-slate-600">{ticket.client_update}</p>
            </Card>
          )}

          {/* Reply Thread */}
          <Card>
            <h3 className="text-lg font-semibold text-slate-800 mb-4">{t('ticketDetails.replies')}</h3>

            {repliesLoading ? (
              <LoadingState message={t('ticketDetails.loadingReplies')} className="py-12" spinnerClassName="h-8 w-8" />
            ) : replies.length === 0 ? (
              <p className="text-sm text-slate-500">{t('ticketDetails.noReplies')}</p>
            ) : (
              <div className="space-y-4">
                {replies.map((reply) => {
                  const isClientVisible = reply.visibility === 'client_visible';
                  return (
                    <div
                      key={reply.id}
                      className={`rounded-lg border p-3 ${
                        isClientVisible
                          ? 'border-blue-100 bg-blue-50/60'
                          : 'border-slate-100 bg-slate-50'
                      }`}
                    >
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-800">
                          {reply.author?.name || t('ticketDetails.unknown')}
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge color={isClientVisible ? 'blue' : 'gray'}>
                            {isClientVisible ? t('ticketDetails.clientVisible') : t('ticketDetails.internalNoteBadge')}
                          </Badge>
                          <span className="text-xs text-slate-400">{formatDate(reply.created_at)}</span>
                        </div>
                      </div>
                      <p className="whitespace-pre-wrap text-sm text-slate-700">{reply.body}</p>
                      {reply.attachments?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {reply.attachments.map((att) => (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() => ticketService.downloadReplyAttachment(ticket.id, reply.id, att.id, att.original_name)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
                            >
                              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
                              </svg>
                              {att.original_name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Composer */}
            <form onSubmit={handleSendReply} className="mt-5 border-t border-slate-100 pt-4">
              {replyError && <p className="mb-2 text-sm text-red-600">{replyError}</p>}

              {/* Insert canned reply */}
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="relative">
                  <Button type="button" size="sm" variant="secondary" onClick={() => setCannedMenuOpen((v) => !v)}>
                    {t('ticketDetails.insertCannedReply')}
                  </Button>
                  {cannedMenuOpen && (
                    <>
                      <button type="button" className="fixed inset-0 z-10 cursor-default" aria-hidden onClick={() => setCannedMenuOpen(false)} />
                      <div className="absolute start-0 z-20 mt-1 w-72 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                        <div className="max-h-64 overflow-y-auto py-1">
                          {cannedReplies.length === 0 ? (
                            <p className="px-3 py-3 text-xs text-slate-400">{t('ticketDetails.noCannedReplies')}</p>
                          ) : (
                            cannedReplies.map((r) => (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => insertCannedReply(r)}
                                className="block w-full px-3 py-2 text-start transition-colors hover:bg-slate-50"
                              >
                                <span className="block truncate text-sm font-medium text-slate-800">{r.title}</span>
                                <span className="block truncate text-xs text-slate-400">{r.body}</span>
                              </button>
                            ))
                          )}
                        </div>
                        {canEdit && (
                          <div className="border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => { setCannedMenuOpen(false); setManageCannedOpen(true); }}
                              className="block w-full px-3 py-2 text-start text-xs font-medium text-primary-600 transition-colors hover:bg-primary-50"
                            >
                              {t('ticketDetails.manageCannedReplies')}
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <Textarea
                id="reply_body"
                label={t('ticketDetails.addReplyLabel')}
                rows={3}
                value={replyBody}
                onChange={(e) => { setReplyBody(e.target.value); setReplyError(null); }}
                placeholder={t('ticketDetails.replyPlaceholder')}
              />

              {/* Send mode — make it obvious which mode reaches the customer */}
              <div className="mt-3">
                <label className="mb-1 block text-sm font-medium text-slate-900">{t('ticketDetails.sendAs')}</label>
                <div className="inline-flex overflow-hidden rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => { visibilityTouched.current = true; setReplyVisibility('client_visible'); }}
                    className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                      replyVisibility === 'client_visible' ? 'bg-primary-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {t('ticketDetails.replyToCustomer')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { visibilityTouched.current = true; setReplyVisibility('internal'); }}
                    className={`border-s border-slate-200 px-3 py-1.5 text-sm font-medium transition-colors ${
                      replyVisibility === 'internal' ? 'bg-slate-700 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {t('ticketDetails.internalNote')}
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {replyVisibility === 'client_visible'
                    ? t('ticketDetails.sendAsClientHint')
                    : t('ticketDetails.sendAsInternalHint')}
                </p>
              </div>

              <div className="mt-3">
                <label htmlFor="reply_attachments" className="mb-1 block text-sm font-medium text-slate-900">{t('ticketDetails.attachments')}</label>
                <input
                  id="reply_attachments"
                  type="file"
                  multiple
                  onChange={(e) => setReplyFiles(Array.from(e.target.files || []))}
                  className="block w-full text-sm text-slate-600 file:me-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200"
                />
              </div>

              <div className="mt-3 flex justify-end">
                <Button type="submit" disabled={sendingReply}>
                  {sendingReply ? t('common:actions.loading') : (replyVisibility === 'client_visible' ? t('ticketDetails.sendReply') : t('ticketDetails.addNote'))}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-3">
          <Card>
            <h3 className="text-lg font-semibold text-slate-800 mb-4">{t('fields.summary')}</h3>
            <div className="space-y-3">
              <InlineField
                label={t('fields.status')}
                value={ticket.status || ''}
                options={statusOptions}
                display={() => <Badge color={TICKET_STATUS_BADGE_COLOR[ticket.status] || 'gray'}>{statusLabel}</Badge>}
                onSave={saveStatusField}
              />
              <InlineField
                label={t('fields.priority')}
                value={ticket.priority || ''}
                options={priorityOptions}
                display={() => <Badge color={TICKET_PRIORITY_BADGE_COLOR[ticket.priority] || 'gray'}>{priorityLabel}</Badge>}
                onSave={(v) => saveField('priority', v)}
              />
              <InlineField
                label={t('fields.clientVisibility')}
                value={ticket.visibility_scope || ''}
                options={visibilityOptions}
                display={() => <Badge color={TICKET_VISIBILITY_SCOPE_BADGE_COLOR[ticket.visibility_scope] || 'gray'}>{enumLabel('visibility', ticket.visibility_scope) || '—'}</Badge>}
                onSave={(v) => saveField('visibility_scope', v)}
              />
              <InlineField
                label={t('fields.assignedAgent')}
                value={ticket.assigned_to ? String(ticket.assigned_to) : ''}
                options={agentOptions}
                display={() => <span className="text-sm font-medium text-slate-800">{assigneeName}</span>}
                onSave={(v) => saveField('assigned_to', v)}
              />
              <div className="flex justify-between items-center">
                <span className="text-sm text-slate-500">{t('fields.company')}</span>
                <span className="text-sm font-medium text-slate-800">{ticket.company?.name || '—'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-slate-500">{t('fields.contact')}</span>
                <span className="text-sm font-medium text-slate-800">
                  {ticket.contact ? `${ticket.contact.first_name} ${ticket.contact.last_name}` : '—'}
                </span>
              </div>
            </div>
          </Card>

          <Card>
            <h3 className="text-lg font-semibold text-slate-800 mb-4">{t('fields.record')}</h3>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-slate-500">{t('fields.createdAt')}</span>
                <span className="text-sm font-medium text-slate-800">{formatDate(ticket.created_at)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-slate-500">{t('fields.updatedAt')}</span>
                <span className="text-sm font-medium text-slate-800">{formatDate(ticket.updated_at)}</span>
              </div>
              <InlineField
                label={t('fields.dueDate')}
                value={ticket.due_date ? String(ticket.due_date).slice(0, 10) : ''}
                type="date"
                display={() => (ticket.due_date ? formatDate(ticket.due_date) : <span className="text-slate-400">—</span>)}
                onSave={(v) => saveField('due_date', v)}
              />

            </div>
          </Card>
        </div>
      </div>
      )}
      </RecordDetailShell>

      <GmailComposeModal
        open={gmailOpen}
        onClose={() => setGmailOpen(false)}
        to={ticket.contact?.email ?? ''}
        entityType="ticket"
        entityId={ticket.id}
      />

      <FollowUpFormModal
        open={followUpOpen}
        onClose={() => setFollowUpOpen(false)}
        entityType="ticket"
        entityId={ticket.id}
        entityLabel={ticket.title}
      />

      <CannedReplyManager
        open={manageCannedOpen}
        onClose={() => setManageCannedOpen(false)}
        onChanged={fetchCannedReplies}
      />

      {/* Edit Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={t('actions.editTicket')}
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleUpdate} disabled={saving}>{saving ? t('common:actions.loading') : t('actions.saveChanges')}</Button>
          </div>
        }
      >
        <form onSubmit={handleUpdate}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('fields.title')} id="title" name="title" value={form.title} onChange={handleChange} error={formErrors.title} required />
            {sys.isVisible('description') && (
              <Textarea label={t('fields.description')} id="description" name="description" rows={3} value={form.description} onChange={handleChange} error={formErrors.description} required={sys.isRequired('description')} />
            )}
            {sys.isVisible('status') && (
              <Select label={t('fields.status')} id="status" name="status" options={statusOptions} value={form.status} onChange={handleChange} error={formErrors.status} required={sys.isRequired('status')} />
            )}
            {sys.isVisible('priority') && (
              <Select label={t('fields.priority')} id="priority" name="priority" options={priorityOptions} value={form.priority} onChange={handleChange} error={formErrors.priority} required={sys.isRequired('priority')} />
            )}
            {sys.isVisible('due_date') && (
              <Input label={t('fields.dueDate')} id="due_date" name="due_date" type="date" value={form.due_date} onChange={handleChange} error={formErrors.due_date} required={sys.isRequired('due_date')} />
            )}
            {sys.isVisible('contact_id') && (
              <Select label={t('fields.contact')} id="contact_id" name="contact_id" options={contactFormOptions} value={form.contact_id} onChange={handleChange} error={formErrors.contact_id} required={sys.isRequired('contact_id')} />
            )}
            {sys.isVisible('company_id') && (
              <Select label={t('fields.company')} id="company_id" name="company_id" options={companyFormOptions} value={form.company_id} onChange={handleChange} error={formErrors.company_id} required={sys.isRequired('company_id')} />
            )}
            {sys.isVisible('project_id') && (
              <Select label={t('fields.relatedProject')} id="project_id" name="project_id" options={projectFormOptions} value={form.project_id} onChange={handleChange} error={formErrors.project_id} required={sys.isRequired('project_id')} />
            )}
            {sys.isVisible('client_user_id') && (
              <Select label={t('fields.assignToClient')} id="client_user_id" name="client_user_id" options={clientFormOptions} value={form.client_user_id} onChange={handleChange} error={formErrors.client_user_id} required={sys.isRequired('client_user_id')} />
            )}
            {sys.isVisible('visibility_scope') && (
              <Select label={t('fields.clientVisibility')} id="visibility_scope" name="visibility_scope" options={visibilityOptions} value={form.visibility_scope} onChange={handleChange} error={formErrors.visibility_scope} required={sys.isRequired('visibility_scope')} />
            )}
            {sys.isVisible('internal_notes') && (
              <Input label={t('fields.internalNotes')} id="internal_notes" name="internal_notes" value={form.internal_notes} onChange={handleChange} error={formErrors.internal_notes} required={sys.isRequired('internal_notes')} />
            )}
            {sys.isVisible('client_update') && (
              <Input label={t('fields.clientUpdate')} id="client_update" name="client_update" value={form.client_update} onChange={handleChange} error={formErrors.client_update} required={sys.isRequired('client_update')} />
            )}
          </div>

          {/* Custom fields (definitions with is_system=false) */}
          <div className="mt-6">
            <DynamicFormFields
              entityType="ticket"
              values={form}
              onChange={setForm}
              errors={formErrors}
              customOnly
            />
          </div>
        </form>
      </Modal>

      {/* Close Confirmation Modal */}
      <Modal
        isOpen={showCloseModal}
        onClose={() => setShowCloseModal(false)}
        title={t('actions.closeTicket')}
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowCloseModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleConfirmClose} disabled={saving}>{saving ? t('common:actions.loading') : t('actions.closeTicket')}</Button>
          </div>
        }
      >
        <p className="text-slate-600">{t('ticketDetails.closeConfirmBody')}</p>
        <p className="text-slate-800 font-medium mt-2">{ticket.title}</p>
      </Modal>

      <ConfirmDialogEl />
    </>
  );
};

export default TicketDetails;
