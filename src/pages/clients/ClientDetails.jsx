/**
 * ClientDetails — Internal view of a single client (a portal user) with their
 * assigned projects, support tickets, and documents. Uses the shared hybrid
 * detail-page shell (persistent identity header + sticky compact tabs).
 */
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Badge, Button, Card, KebabMenu, Modal, Input, Select, Textarea, DataTable,
  LoadingState, ErrorState, EmptyState,
  RecordDetailShell, RelatedRecordsCard, RecordMetaCard, StatRow, InlineField, CopyButton, RecordActionBar,
} from '../../components';
import { formatDate } from '../../utils/formatters';
import { formatPhoneDisplay } from '../../utils/phoneFormat';
import clientService from '../../services/clientService';
import contactService from '../../services/contactService';
import projectService from '../../services/projectService';
import RevenueTab, { REVENUE_ICON } from '../../components/crm/RevenueTab';
import SummarizeButton from '../../components/ai/SummarizeButton';
import usePagePermissions from '../../hooks/usePagePermissions';
import useTabParam from '../../hooks/useTabParam';
import RecordDocuments from '../../components/documents/RecordDocuments';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import ClientFeatureMatrix from '../../components/projects/ClientFeatureMatrix';
import UserAvatar from '../../components/ui/UserAvatar';
import Tooltip from '../../components/ui/Tooltip';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import {
  defaultClientFeatureMap,
  PROJECT_STATUS_BADGE_COLOR,
  TICKET_STATUS_BADGE_COLOR,
  TICKET_PRIORITY_BADGE_COLOR,
} from '../../constants/crmOptions';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { isValidPhone, PHONE_ERROR } from '../../utils/phone';
import { useToast } from '../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { saved, updated } from '../../constants/messages';

// SVG path strings for the top tab bar + section icons (mirrors CompanyDetails ICONS).
const ICONS = {
  overview: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  projects: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z',
  tickets: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z',
  documents: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
};

function formatLabel(v) { return (v || '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()); }

const projectColumns = [
  { key: 'name', label: i18n.t('crm:fields.project'), sortable: false, render: (v) => <span className="font-medium text-primary-600">{v}</span> },
  { key: 'status', label: i18n.t('crm:fields.status'), sortable: false, render: (v) => <Badge color={PROJECT_STATUS_BADGE_COLOR[v] || 'gray'}>{formatLabel(v)}</Badge> },
  { key: 'company_name', label: i18n.t('crm:fields.company'), sortable: false, render: (v) => v || '—' },
  { key: 'access_level', label: i18n.t('crm:fields.accessLevel'), sortable: false, render: (v) => <Badge color="blue">{formatLabel(v)}</Badge> },
  { key: 'progress', label: i18n.t('crm:fields.progress'), sortable: false, render: (v) => `${v || 0}%` },
];

const ticketColumns = [
  { key: 'title', label: i18n.t('crm:fields.title'), sortable: false, render: (v) => <span className="font-medium text-primary-600">{v}</span> },
  { key: 'status', label: i18n.t('crm:fields.status'), sortable: false, render: (v) => <Badge color={TICKET_STATUS_BADGE_COLOR[v] || 'gray'}>{formatLabel(v)}</Badge> },
  { key: 'priority', label: i18n.t('crm:fields.priority'), sortable: false, render: (v) => <Badge color={TICKET_PRIORITY_BADGE_COLOR[v] || 'gray'}>{formatLabel(v)}</Badge> },
  { key: 'created_at', label: i18n.t('crm:fields.created'), sortable: false, render: (v) => formatDate(v) },
];

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
}

export default function ClientDetails() {
  const { t } = useTranslation('crm');
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();

  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, switchTab] = useTabParam('overview');

  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', email: '', phone: '', company_name: '', notes: '' });
  const [editErrors, setEditErrors] = useState({});
  const [editSaving, setEditSaving] = useState(false);

  const [toggleSaving, setToggleSaving] = useState(false);

  const [resending, setResending] = useState(false);

  // Reset password (staff-set new password for the client)
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetForm, setResetForm] = useState({ password: '', confirm: '' });
  const [resetErrors, setResetErrors] = useState({});
  const [resetSaving, setResetSaving] = useState(false);

  // Assign-to-project
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [projects, setProjects] = useState([]);
  const [assignForm, setAssignForm] = useState({ project_id: '', feature_permissions: defaultClientFeatureMap() });
  const [assignError, setAssignError] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);

  // Delete
  const [deleting, setDeleting] = useState(false);

  const fetchClient = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const response = await clientService.getById(id);
      setClient(response.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the client' }));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchClient(); }, [fetchClient]);

  // Single-field inline save (mirrors Contacts). Thrown errors surface inline.
  const saveClientField = async (field, value) => {
    await clientService.update(id, { [field]: value === '' ? null : value });
    await fetchClient({ silent: true });
    toast.success(saved);
  };

  const handleEdit = async () => {
    const errors = {};
    if (!editForm.name.trim()) errors.name = t('crm:clients.nameRequired');
    if (!editForm.email.trim()) errors.email = t('crm:clients.emailRequired');
    if (!isValidPhone(editForm.phone)) errors.phone = PHONE_ERROR;
    if (Object.keys(errors).length > 0) { setEditErrors(errors); return; }

    try {
      setEditSaving(true);
      setEditErrors({});
      await clientService.update(id, editForm);
      setShowEditModal(false);
      toast.success(updated('Client'));
      fetchClient();
    } catch (err) {
      setEditErrors({ general: getErrorMessage(err, { action: 'update', entity: 'client' }), ...getFieldErrors(err) });
    } finally {
      setEditSaving(false);
    }
  };

  const handleToggle = async () => {
    const enabling = !!client?.disabled_at;
    const ok = await confirm({
      title: enabling ? t('crm:clients.enableClient') : t('crm:clients.disableClient'),
      message: enabling
        ? t('crm:clients.enableMessage', { name: client.name })
        : t('crm:clients.disableMessage', { name: client.name }),
      confirmLabel: enabling ? t('crm:clients.enableBtn') : t('crm:clients.disableBtn'),
      variant: enabling ? 'info' : 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      setToggleSaving(true);
      await clientService.toggleDisable(id);
      await fetchClient({ silent: true });
      toast.success(enabling ? t('crm:clients.accessEnabled') : t('crm:clients.accessDisabled'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'client' }));
    } finally {
      setToggleSaving(false);
    }
  };

  const openResetPassword = () => {
    setResetForm({ password: '', confirm: '' });
    setResetErrors({});
    setShowResetModal(true);
  };

  const handleResetPassword = async () => {
    const errors = {};
    if (!resetForm.password) errors.password = t('crm:clients.passwordRequired');
    else if (resetForm.password.length < 8) errors.password = t('crm:clients.passwordMin');
    else if (!/[a-z]/.test(resetForm.password) || !/[A-Z]/.test(resetForm.password)) errors.password = t('crm:clients.passwordCaseFull');
    else if (!/[0-9]/.test(resetForm.password)) errors.password = t('crm:clients.passwordNumber');
    if (resetForm.password !== resetForm.confirm) errors.confirm = t('crm:clients.passwordsMismatch');
    if (Object.keys(errors).length > 0) { setResetErrors(errors); return; }

    try {
      setResetSaving(true);
      setResetErrors({});
      await clientService.resetPassword(id, resetForm.password);
      setShowResetModal(false);
      toast.success(t('crm:clients.passwordResetToast'));
    } catch (err) {
      const flat = getFieldErrors(err);
      setResetErrors(Object.keys(flat).length ? flat : { general: getErrorMessage(err, { action: 'update', entity: 'password' }) });
    } finally {
      setResetSaving(false);
    }
  };

  const handleResendInvite = async () => {
    try {
      setResending(true);
      await clientService.resendInvite(id);
      toast.success(t('crm:clients.inviteResent', { email: client.email }));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'invite' }));
    } finally {
      setResending(false);
    }
  };

  const openAssignModal = async () => {
    setAssignForm({ project_id: '', feature_permissions: defaultClientFeatureMap() });
    setAssignError('');
    setShowAssignModal(true);
    try {
      const res = await projectService.getAll({ per_page: 100 });
      setProjects(res.data?.items || []);
    } catch (e) {
      console.error('Failed to load projects', e);
      setProjects([]);
    }
  };

  const handleAssign = async () => {
    if (!assignForm.project_id) { setAssignError(t('crm:clients.selectProjectError')); return; }
    try {
      setAssignSaving(true);
      setAssignError('');
      await clientService.assignProject(assignForm.project_id, {
        user_id: client.id,
        feature_permissions: assignForm.feature_permissions,
      });
      setShowAssignModal(false);
      toast.success(t('crm:clients.assignedToProjectToast'));
      fetchClient();
    } catch (err) {
      setAssignError(getErrorMessage(err, { action: 'save', entity: 'project assignment' }));
    } finally {
      setAssignSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: t('crm:clients.deleteTitle'),
      message: t('crm:clients.deleteMessage', { name: client.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setDeleting(true);
      await clientService.remove(id);
      navigate('/clients');
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'client' }));
    } finally {
      setDeleting(false);
    }
  };

  const openEditModal = () => {
    setEditForm({
      name: client.name || '',
      email: client.email || '',
      phone: client.phone || '',
      company_name: client.company_name || '',
      notes: client.notes || '',
    });
    setEditErrors({});
    setShowEditModal(true);
  };

  // Projects already assigned — excluded from the assign picker.
  const assignedProjectIds = new Set((client?.assigned_projects || []).map((p) => String(p.id)));
  const projectOptions = [
    { value: '', label: t('crm:clients.selectProjectPlaceholder') },
    ...projects
      .filter((p) => !assignedProjectIds.has(String(p.id)))
      .map((p) => ({ value: p.id, label: p.name })),
  ];

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchClient} />;
  if (!client) return null;

  const isDisabled = !!client.disabled_at;
  const assignedProjects = client.assigned_projects || [];
  const tickets = client.tickets || [];

  /* ── Header pieces ─────────────────────────────────────────────────────── */
  const avatar = (
    <UserAvatar user={{ name: client.name || client.full_name, avatar_url: client.avatar_url }} size={40} />
  );

  const headerBadges = (
    <Badge color={isDisabled ? 'red' : 'green'}>{isDisabled ? t('crm:fields.disabled') : t('crm:fields.active')}</Badge>
  );

  const metaParts = [
    client.email ? (
      <span className="inline-flex items-center break-all">{client.email}<CopyButton value={client.email} label={t('crm:clients.copyEmail')} /></span>
    ) : null,
    client.company_name ? <span>{client.company_name}</span> : null,
    client.phone ? <span>{formatPhoneDisplay(client.phone, { country: client.country })}</span> : null,
    <span className="text-slate-400">{t('crm:clients.clientSince')} <span className="font-medium text-slate-600">{formatDate(client.created_at)}</span></span>,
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
      onEmail={() => { if (client.email) window.location.href = `mailto:${client.email}`; }}
      emailDisabled={!client.email}
      emailTitle={client.email ? t('crm:clients.emailClient', { email: client.email }) : t('crm:clients.noEmailOnFile')}
      extras={
        canEdit ? (
          <Tooltip
            title={isDisabled ? t('crm:clients.enableAccess') : t('crm:clients.disableAccess')}
            description={isDisabled ? t('crm:clients.enableAccessDesc') : t('crm:clients.disableAccessDesc')}
          >
            <span className="inline-flex">
              <Button variant={isDisabled ? 'primary' : 'secondary'} size="sm" onClick={handleToggle} disabled={toggleSaving}>
                {isDisabled ? t('crm:clients.enableAccess') : t('crm:clients.disableAccess')}
              </Button>
            </span>
          </Tooltip>
        ) : null
      }
      summarize={<SummarizeButton entity="client" id={client.id} />}
    />
  );

  const menuItems = [
    ...(canEdit ? [{ label: t('crm:clients.editAction'), onClick: openEditModal }] : []),
    ...(canCreate ? [{ label: t('crm:clients.assignToProject'), onClick: openAssignModal }] : []),
    ...(canEdit ? [{ label: t('crm:clients.resetPassword'), onClick: openResetPassword }] : []),
    ...(canEdit ? [{ label: resending ? t('crm:shared.sendingEllipsis') : t('crm:clients.resendCredentials'), onClick: handleResendInvite }] : []),
    ...(canDelete ? [{ label: t('crm:clients.deleteClient'), danger: true, onClick: handleDelete }] : []),
  ];

  const statTiles = [
    { key: 'projects', label: t('crm:clients.assignedProjects'), value: assignedProjects.length, icon: ICONS.projects, onClick: () => switchTab('projects') },
    { key: 'tickets', label: t('crm:clients.supportTickets'), value: tickets.length, icon: ICONS.tickets, bg: 'bg-rose-50', iconColor: 'text-rose-600', onClick: () => switchTab('tickets') },
    { key: 'last_login', label: t('crm:clients.lastLogin'), value: client.last_login_at ? formatDate(client.last_login_at) : t('crm:clients.never'), icon: ICONS.overview, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
  ];

  const TABS = [
    { key: 'overview', label: t('crm:fields.overview'), icon: ICONS.overview },
    { key: 'projects', label: t('crm:clients.projectsLabel'), icon: ICONS.projects, count: assignedProjects.length },
    { key: 'tickets', label: t('crm:fields.tickets'), icon: ICONS.tickets, count: tickets.length },
    { key: 'revenue', label: t('crm:fields.revenue'), icon: REVENUE_ICON },
    { key: 'documents', label: t('crm:shared.documents'), icon: ICONS.documents },
  ];

  /* ── Overview tab ──────────────────────────────────────────────────────── */
  const renderOverview = () => (
    <div className="space-y-3">
      <StatRow stats={statTiles} className="grid grid-cols-1 gap-3 sm:grid-cols-3" />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-3 lg:col-span-2">
          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:fields.profile')}</h3>
              {canEdit && <Tooltip title={t('crm:clients.edit')} description={t('crm:clients.editAction')}><button onClick={openEditModal} className="text-xs font-medium text-primary-600 hover:text-primary-700">{t('common:actions.edit')}</button></Tooltip>}
            </div>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <InlineField label={t('crm:fields.name')} value={client.name} onSave={(v) => saveClientField('name', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.email')} value={client.email} type="email" copyable onSave={(v) => saveClientField('email', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.company')} value={client.company_name} onSave={(v) => saveClientField('company_name', v)} readOnly={!canEdit} />
              <InlineField label={t('crm:fields.phone')} value={client.phone} copyable onSave={(v) => saveClientField('phone', v)} readOnly={!canEdit}
                display={client.phone ? (v) => formatPhoneDisplay(v, { country: client.country }) : undefined} />
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <InlineField label={t('crm:fields.notes')} value={client.notes} type="textarea" onSave={(v) => saveClientField('notes', v)} readOnly={!canEdit} />
            </div>
          </Card>

          <DynamicDetailFields
            entityType="client"
            record={client}
            readOnly={!canEdit}
            onSave={async (patch) => {
              await clientService.update(id, { custom_fields: { ...(client.custom_fields || {}), ...patch } });
              await fetchClient({ silent: true });
            }}
          />
        </div>

        {/* Side column */}
        <div className="space-y-3">
          <RelatedRecordsCard
            title={t('crm:clients.assignedProjects')} count={assignedProjects.length} icon={ICONS.projects}
            items={assignedProjects}
            onItemClick={(p) => navigate(`/projects/${p.id}`)}
            onAdd={canCreate ? openAssignModal : undefined} addLabel={t('crm:clients.assignPlus')}
            onViewAll={() => switchTab('projects')}
            emptyText={t('crm:clients.noProjectsAssigned')}
            renderItem={(p) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{p.name}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Badge color={PROJECT_STATUS_BADGE_COLOR[p.status] || 'gray'}>{formatLabel(p.status)}</Badge>
                  <span className="text-xs font-medium text-slate-700">{p.progress || 0}%</span>
                </div>
              </div>
            )}
          />
          <RelatedRecordsCard
            title={t('crm:clients.recentTickets')} count={tickets.length} icon={ICONS.tickets}
            items={tickets}
            onItemClick={(t) => navigate(`/tickets/${t.id}`)}
            onViewAll={() => switchTab('tickets')}
            emptyText={t('crm:clients.noTickets')}
            renderItem={(t) => (
              <div>
                <p className="truncate text-sm font-semibold text-slate-800">{t.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge color={TICKET_STATUS_BADGE_COLOR[t.status] || 'gray'}>{formatLabel(t.status)}</Badge>
                  <Badge color={TICKET_PRIORITY_BADGE_COLOR[t.priority] || 'gray'}>{formatLabel(t.priority)}</Badge>
                </div>
              </div>
            )}
          />
          <RecordMetaCard
            createdAt={client.created_at}
            extraRows={[
              { label: t('crm:clients.statusRow'), value: <Badge color={isDisabled ? 'red' : 'green'}>{isDisabled ? t('crm:fields.disabled') : t('crm:fields.active')}</Badge> },
              { label: t('crm:clients.lastLoginRow'), value: client.last_login_at ? formatDate(client.last_login_at) : t('crm:clients.never') },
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
      case 'projects':
        return (
          <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-800">{t('crm:clients.assignedProjects')}</h2>
              {canCreate && (
                <Tooltip title={t('crm:clients.assignToProjectTitle')} description={t('crm:clients.assignToProjectDesc')}>
                  <span className="inline-flex">
                    <Button variant="secondary" size="sm" onClick={openAssignModal}>{t('crm:clients.assignToProject')}</Button>
                  </span>
                </Tooltip>
              )}
            </div>
            <DataTable
              columns={projectColumns}
              data={assignedProjects}
              emptyMessage={t('crm:clients.noProjectsAssignedClient')}
              onRowClick={(proj) => navigate(`/projects/${proj.id}`)}
              hideToolbar
            />
          </div>
        );
      case 'tickets':
        return (
          <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-800">{t('crm:clients.recentTickets')}</h2>
            </div>
            <DataTable
              columns={ticketColumns}
              data={tickets}
              emptyMessage={t('crm:clients.noTicketsClient')}
              onRowClick={(ticket) => navigate(`/tickets/${ticket.id}`)}
              hideToolbar
            />
          </div>
        );
      case 'revenue':
        // A client's revenue lives on its linked CRM contact (deals/quotes/invoices hang off the contact).
        return client.contact_id ? (
          <RevenueTab
            fetcher={() => contactService.financialSummary(client.contact_id)}
            fetchKey={client.contact_id}
            emptyHint={t('crm:clients.noRevenueYet')}
          />
        ) : (
          <Card className="!p-3">
            <EmptyState icon={REVENUE_ICON} title={t('crm:clients.noLinkedContact')} description={t('crm:clients.noLinkedContactDesc')} />
          </Card>
        );
      case 'documents':
        return <RecordDocuments documentableType="client" documentableId={client.id} canEdit={canEdit} canDelete={canDelete} onFlash={(m) => toast.success(m)} />;
      default:
        return null;
    }
  };

  return (
    <>
      <RecordDetailShell
        pageTitle={client.name}
        avatar={avatar}
        title={client.name}
        badges={headerBadges}
        subtitle={headerSubtitle}
        onBack={() => navigate('/clients')}
        backLabel={t('crm:fields.clients')}
        actions={headerActions}
        menuItems={menuItems}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={switchTab}
      >
        {renderTab()}
      </RecordDetailShell>

      {/* Edit Modal */}
      <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title={t('crm:clients.edit')} placement="right">
        <div className="space-y-4">
          {editErrors.general && (
            <div className="p-3 rounded-lg bg-red-50 text-sm text-red-600">{editErrors.general}</div>
          )}
          <Input label={t('crm:fields.name')} value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} error={editErrors.name} required />
          <Input label={t('crm:fields.email')} type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} error={editErrors.email} required />
          <div className="grid grid-cols-2 gap-3">
            <Input label={t('crm:fields.phone')} type="tel" placeholder="+1 (555) 000-0000" value={editForm.phone} onChange={(e) => { setEditForm({ ...editForm, phone: e.target.value }); if (editErrors.phone) setEditErrors((p) => ({ ...p, phone: undefined })); }} error={editErrors.phone} />
            <Input label={t('crm:fields.company')} value={editForm.company_name} onChange={(e) => setEditForm({ ...editForm, company_name: e.target.value })} />
          </div>
          <Textarea label={t('crm:fields.notes')} rows={3} value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleEdit} disabled={editSaving}>{editSaving ? t('crm:shared.savingEllipsis') : t('crm:shared.saveChanges')}</Button>
          </div>
        </div>
      </Modal>

      {/* Assign to Project Modal */}
      <Modal isOpen={showAssignModal} onClose={() => setShowAssignModal(false)} title={t('crm:clients.assignToProjectTitle')} placement="right">
        <div className="space-y-4">
          {assignError && (
            <div className="p-3 rounded-lg bg-red-50 text-sm text-red-600">{assignError}</div>
          )}
          <Select
            label={t('crm:fields.project')}
            id="project_id"
            name="project_id"
            options={projectOptions}
            value={assignForm.project_id}
            onChange={(e) => setAssignForm({ ...assignForm, project_id: e.target.value })}
          />
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-900">{t('crm:clients.featureMatrixLabel')}</label>
            <ClientFeatureMatrix
              value={assignForm.feature_permissions}
              onChange={(map) => setAssignForm({ ...assignForm, feature_permissions: map })}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setShowAssignModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleAssign} disabled={assignSaving}>{assignSaving ? t('crm:shared.assigning') : t('crm:clients.assignBtn')}</Button>
          </div>
        </div>
      </Modal>

      {/* Reset Password Modal */}
      <Modal isOpen={showResetModal} onClose={() => setShowResetModal(false)} title={t('crm:clients.resetPasswordTitle')} placement="right">
        <div className="space-y-4">
          {resetErrors.general && (
            <div className="p-3 rounded-lg bg-red-50 text-sm text-red-600">{resetErrors.general}</div>
          )}
          <p className="text-sm text-slate-600">
            {t('crm:clients.resetPasswordIntro', { name: client.name, email: client.email })}
          </p>
          <Input
            label={t('crm:fields.newPassword')}
            type="password"
            value={resetForm.password}
            onChange={(e) => setResetForm({ ...resetForm, password: e.target.value })}
            error={resetErrors.password}
            placeholder={t('crm:clients.passwordHint')}
            required
          />
          <Input
            label={t('crm:fields.confirmPassword')}
            type="password"
            value={resetForm.confirm}
            onChange={(e) => setResetForm({ ...resetForm, confirm: e.target.value })}
            error={resetErrors.confirm}
            required
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setShowResetModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleResetPassword} disabled={resetSaving}>{resetSaving ? t('crm:shared.savingEllipsis') : t('crm:clients.resetPasswordAction')}</Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialogEl />
    </>
  );
}
