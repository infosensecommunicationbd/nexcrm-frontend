import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { useState } from 'react';
import { Button, Badge, Modal, Input, Select, Card, EmptyState } from '../../../components';
import Tooltip from '../../../components/ui/Tooltip';
import ClientFeatureMatrix from '../../../components/projects/ClientFeatureMatrix';
import UserAvatar from '../../../components/ui/UserAvatar';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import useAuth from '../../../hooks/useAuth';
import { ROLES } from '../../../constants/roles';
import { LABELS } from '../../../constants/labels';
import { created, updated, deleted, sent } from '../../../constants/messages';
import { formatDate, humanize } from '../../../utils/formatters';
import projectService from '../../../services/projectService';
import usePagePermissions from '../../../hooks/usePagePermissions';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';
import {
  PROJECT_CLIENT_FEATURES,
  defaultClientFeatureMap,
  normalizeClientFeatureMap,
  isTaskCompleted,
} from '../../../constants/crmOptions';

// Short summary of a client's shared features for the row (e.g. "Updates, Files +2").
function featureSummary(map) {
  const norm = normalizeClientFeatureMap(map || {});
  const shared = PROJECT_CLIENT_FEATURES.filter((f) => norm[f.key] !== 'none');
  if (shared.length === 0) return 'Status only';
  const names = shared.map((f) => f.label);
  return names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
}

const accessLevelOptions = [
  { value: 'status_only', label: 'View Project Status Only' },
  { value: 'status_and_updates', label: 'View Status And Updates' },
  { value: 'status_updates_and_tasks', label: 'View Status, Updates, And Tasks' },
];

const memberRoleOptions = [
  { value: 'project_owner', label: 'Project Owner' },
  { value: 'project_manager', label: i18n.t('projects:fields.projectManager') },
  { value: 'team_member', label: 'Team Member' },
];

const roleBadgeColor = { project_owner: 'blue', project_manager: 'green', team_member: 'gray' };

function formatRole(role) {
  return (role || 'team_member').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

const PEOPLE_ICON = 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z';

// Who may manage members / client access — mirrors the backend
// Project::isManageableBy (creator, manager, or an org admin). ProjectMember- and
// ProjectClientController 403 everyone else, so the controls are only offered to
// people the API will accept; the org permission matrix still applies on top.
const ORG_ADMIN_SLUGS = [ROLES.ORGANIZATION, ROLES.SUPER_ADMIN];
function canManageProject(project, user) {
  if (!project || !user) return false;
  if (ORG_ADMIN_SLUGS.includes(user?.role?.slug || user?.role)) return true;
  const uid = Number(user.id);
  return Number(project.created_by) === uid || Number(project.manager_id) === uid;
}

const EMPTY_MEMBER_FORM = { user_id: '', role: 'team_member' };
const EMPTY_INVITE_FORM = { client_name: '', client_email: '', company_name: '', access_level: 'status_only' };

const MembersTab = ({ project, projectId, employees = [], crmClients = [], onRefresh, onSilentRefresh }) => {
  const { t } = useTranslation('projects');
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const { user } = useAuth();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const members = project.members || [];
  const clients = project.clients || [];
  const invitations = project.invitations || [];
  const pendingInvitations = invitations.filter((i) => i.status === 'pending');
  const tasks = project.tasks || [];

  const canManage = canManageProject(project, user);
  const canAdd = canManage && canCreate;
  const canModify = canManage && canEdit;
  const canRemove = canManage && canDelete;

  // Re-fetch without blanking the page (every tab would remount on onRefresh).
  const refresh = () => (onSilentRefresh || onRefresh)?.();

  const memberTaskStats = (memberId) => {
    const assigned = tasks.filter((t) => (t.assigned_to || t.assignee?.id) === memberId);
    const done = assigned.filter((t) => isTaskCompleted(t.status)).length;
    return { total: assigned.length, done };
  };

  /* ── Add team member ── */
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [addMemberForm, setAddMemberForm] = useState(EMPTY_MEMBER_FORM);
  const [addMemberErrors, setAddMemberErrors] = useState({});
  const [addMemberSaving, setAddMemberSaving] = useState(false);

  /* ── Edit member role ── */
  const [showEditMemberModal, setShowEditMemberModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [editMemberRole, setEditMemberRole] = useState('team_member');
  const [editMemberSaving, setEditMemberSaving] = useState(false);

  /* ── Assign client ── */
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({ user_id: '', feature_permissions: defaultClientFeatureMap() });
  const [assignErrors, setAssignErrors] = useState({});
  const [assignSaving, setAssignSaving] = useState(false);

  /* ── Edit client access ── */
  const [showEditClientModal, setShowEditClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [editClientForm, setEditClientForm] = useState({ feature_permissions: defaultClientFeatureMap() });
  const [editClientSaving, setEditClientSaving] = useState(false);

  /* ── Invite client ── */
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState(EMPTY_INVITE_FORM);
  const [inviteErrors, setInviteErrors] = useState({});
  const [inviteSaving, setInviteSaving] = useState(false);

  const openAddMember = () => { setAddMemberForm(EMPTY_MEMBER_FORM); setAddMemberErrors({}); setShowAddMemberModal(true); };
  const openAssignClient = () => { setAssignForm({ user_id: '', feature_permissions: defaultClientFeatureMap() }); setAssignErrors({}); setShowAssignModal(true); };
  const openInviteClient = () => { setInviteForm(EMPTY_INVITE_FORM); setInviteErrors({}); setShowInviteModal(true); };

  /* ── Build dropdowns ── */
  const memberIds = members.map(m => m.id);
  const internalEmployees = employees.filter(e => {
    const slug = e.role?.slug || e.role_slug;
    return slug !== 'client';
  });
  const availableEmployees = internalEmployees.filter(e => !memberIds.includes(e.id));

  const employeeSelectOptions = [
    { value: '', label: 'Select Employee' },
    ...availableEmployees.map(e => ({ value: e.id, label: `${e.name} (${e.email})` })),
  ];

  // Build client dropdown from CRM clients, excluding already-assigned ones
  const assignedClientIds = clients.map(c => c.id);
  const availableClients = crmClients.filter(c => !assignedClientIds.includes(c.id) && !c.disabled_at);
  const clientOptions = [
    { value: '', label: 'Select Client' },
    ...availableClients.map(c => ({ value: c.id, label: `${c.name} (${c.email})` })),
  ];

  /* ── Handlers: Team Members ── */
  const handleAddMember = async () => {
    if (!addMemberForm.user_id) { setAddMemberErrors({ user_id: 'Select an employee' }); return; }
    try {
      setAddMemberSaving(true);
      setAddMemberErrors({});
      const res = await projectService.addMember(projectId, addMemberForm);
      setShowAddMemberModal(false);
      setAddMemberForm(EMPTY_MEMBER_FORM);
      toast.success(res?.message || created('Member'));
      refresh();
    } catch (err) {
      setAddMemberErrors({ general: getErrorMessage(err, { action: 'create', entity: 'member' }), ...getFieldErrors(err) });
    } finally { setAddMemberSaving(false); }
  };

  const handleEditMember = async () => {
    if (!editingMember) return;
    try {
      setEditMemberSaving(true);
      const res = await projectService.updateMemberRole(projectId, editingMember.id, { role: editMemberRole });
      setShowEditMemberModal(false);
      toast.success(res?.message || updated('Member'));
      refresh();
    } catch (err) {
      // Keep the drawer open so the chosen role isn't lost.
      toast.error(getErrorMessage(err, { action: 'update', entity: 'member role' }));
    } finally { setEditMemberSaving(false); }
  };

  // Removing a member isn't a deletion (their account and tasks stay) — no typed gate.
  const handleRemoveMember = async (member) => {
    const ok = await confirm({
      title: t('projects:actions.removeMember'),
      message: t('projects:confirm.removeMemberLong', { name: member.name }),
      confirmLabel: t('projects:actions.removeMember'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      const res = await projectService.removeMember(projectId, member.id);
      toast.success(res?.message || deleted('Member'));
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'member' }));
    }
  };

  /* ── Handlers: Client Access ── */
  const handleAssignClient = async (e) => {
    e.preventDefault();
    if (!assignForm.user_id) { setAssignErrors({ user_id: 'Select a client' }); return; }
    try {
      setAssignSaving(true);
      setAssignErrors({});
      const res = await projectService.assignClient(projectId, assignForm);
      setShowAssignModal(false);
      setAssignForm({ user_id: '', feature_permissions: defaultClientFeatureMap() });
      toast.success(res?.message || created('Client access'));
      refresh();
    } catch (err) { setAssignErrors({ general: getErrorMessage(err, { action: 'create', entity: 'client access' }), ...getFieldErrors(err) }); }
    finally { setAssignSaving(false); }
  };

  const handleEditClient = async (e) => {
    e.preventDefault();
    if (!editingClient) return;
    try {
      setEditClientSaving(true);
      const res = await projectService.updateClientAccess(projectId, editingClient.id, editClientForm);
      setShowEditClientModal(false);
      toast.success(res?.message || updated('Client access'));
      refresh();
    } catch (err) {
      // Keep the drawer open so the edited permissions aren't lost.
      toast.error(getErrorMessage(err, { action: 'update', entity: 'client access' }));
    } finally { setEditClientSaving(false); }
  };

  const handleRevokeClient = async (client) => {
    const ok = await confirm({
      title: t('projects:actions.revokeAccess'),
      message: t('projects:confirm.revokeAccessLong', { name: client.name }),
      confirmLabel: t('projects:actions.revokeAccess'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      const res = await projectService.revokeClient(projectId, client.id);
      toast.success(res?.message || deleted('Client access'));
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'client access' }));
    }
  };

  const handleInviteClient = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!inviteForm.client_name.trim()) errors.client_name = 'Name is required';
    if (!inviteForm.client_email.trim()) errors.client_email = 'Email is required';
    if (Object.keys(errors).length) { setInviteErrors(errors); return; }
    try {
      setInviteSaving(true);
      const res = await projectService.sendInvitation(projectId, inviteForm);
      setShowInviteModal(false);
      // The API says which path it took ("Existing client linked…" vs "Invitation sent…").
      toast.success(res?.message || sent('Invitation'));
      refresh();
    } catch (err) { setInviteErrors({ general: getErrorMessage(err, { action: 'create', entity: 'invitation' }), ...getFieldErrors(err) }); }
    finally { setInviteSaving(false); }
  };

  const iconButton = 'rounded-lg p-1.5 text-slate-400';

  return (
    <div className="space-y-4">
      {/* ════════════════════ TEAM MEMBERS ════════════════════ */}
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800">{t('projects:members.teamMembers')} ({members.length})</h3>
          {canAdd && <Button size="sm" onClick={openAddMember}>{t('projects:actions.addMember')}</Button>}
        </div>

        {members.length > 0 ? (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
            {members.map((member) => {
              const stats = memberTaskStats(member.id);
              const pct = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
              return (
                <div key={member.id} className="group flex items-center gap-3 px-3 py-2 transition-colors hover:bg-slate-50">
                  <UserAvatar user={member} size={32} className="flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{member.name}</p>
                    <p className="truncate text-xs text-slate-500">{member.email}</p>
                  </div>
                  {stats.total > 0 && (
                    <div className="hidden w-36 items-center gap-2 sm:flex" title={`${stats.done}/${stats.total} tasks completed`}>
                      <div className="h-1.5 flex-1 rounded-full bg-slate-100">
                        <div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="whitespace-nowrap text-[10px] text-slate-500">{stats.done}/{stats.total}</span>
                    </div>
                  )}
                  <Badge color={roleBadgeColor[member.role] || 'gray'}>{formatRole(member.role)}</Badge>
                  {(canModify || canRemove) && (
                    <div className="flex gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                      {canModify && (
                        <Tooltip title={t('projects:members.editRole')} description={t('projects:members.changeRoleHint')}>
                          <button
                            type="button"
                            onClick={() => { setEditingMember(member); setEditMemberRole(member.role || 'team_member'); setShowEditMemberModal(true); }}
                            className={`${iconButton} hover:bg-primary-50 hover:text-primary-600`}
                          >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                          </button>
                        </Tooltip>
                      )}
                      {canRemove && (
                        <Tooltip title={t('projects:actions.removeMember')} description={t('projects:confirm.removeMemberMessage')}>
                          <button type="button" onClick={() => handleRemoveMember(member)} className={`${iconButton} hover:bg-red-50 hover:text-red-600`}>
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M13 7a4 4 0 11-8 0 4 4 0 018 0zM9 14a6 6 0 00-6 6v1h12v-1a6 6 0 00-6-6zM21 12h-6" />
                            </svg>
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <Card>
            <EmptyState
              title={t('projects:members.noTeamMembers')}
              description={t('projects:members.addEmployeesHint')}
              icon={PEOPLE_ICON}
              action={canAdd ? <Button size="sm" onClick={openAddMember}>{t('projects:actions.addMember')}</Button> : null}
            />
          </Card>
        )}
      </section>

      {/* ════════════════════ CLIENT ACCESS ════════════════════ */}
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800">{t('projects:fields.clientAccess')} ({clients.length})</h3>
          {canAdd && (
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={openInviteClient}>{t('projects:actions.inviteClient')}</Button>
              <Button size="sm" onClick={openAssignClient}>{t('projects:actions.assignClient')}</Button>
            </div>
          )}
        </div>
        {clients.length > 0 ? (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
            {clients.map((client) => (
              <div key={client.id} className="group flex items-center gap-3 px-3 py-2 transition-colors hover:bg-slate-50">
                <UserAvatar user={client} size={32} className="flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{client.name}</p>
                  <p className="truncate text-xs text-slate-500">{client.email}</p>
                </div>
                <Badge color="green">{featureSummary(client.feature_permissions)}</Badge>
                {(canModify || canRemove) && (
                  <div className="flex gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                    {canModify && (
                      <Tooltip title={t('projects:members.editAccess')} description={t('projects:members.changeClientAccessHint')}>
                        <button
                          type="button"
                          onClick={() => { setEditingClient(client); setEditClientForm({ feature_permissions: normalizeClientFeatureMap(client.feature_permissions) }); setShowEditClientModal(true); }}
                          className={`${iconButton} hover:bg-primary-50 hover:text-primary-600`}
                        >
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                        </button>
                      </Tooltip>
                    )}
                    {canRemove && (
                      <Tooltip title={t('projects:actions.revokeAccess')} description={t('projects:confirm.revokeAccessMessage')}>
                        <button type="button" onClick={() => handleRevokeClient(client)} className={`${iconButton} hover:bg-red-50 hover:text-red-600`}>
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M13 7a4 4 0 11-8 0 4 4 0 018 0zM9 14a6 6 0 00-6 6v1h12v-1a6 6 0 00-6-6zM21 12h-6" /></svg>
                        </button>
                      </Tooltip>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState
              title={t('projects:members.noClientAccess')}
              description={t('projects:members.assignClientHint')}
              icon={PEOPLE_ICON}
              action={canAdd ? <Button size="sm" variant="secondary" onClick={openAssignClient}>{t('projects:actions.assignClient')}</Button> : null}
            />
          </Card>
        )}
      </section>

      {/* ════════════════════ PENDING INVITATIONS ════════════════════ */}
      {pendingInvitations.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Pending Invitations ({pendingInvitations.length})</h3>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
            {pendingInvitations.map((inv) => (
              <div key={inv.id} className="flex items-center gap-3 px-3 py-2">
                <UserAvatar user={{ name: inv.client_name }} size={32} className="flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{inv.client_name}</p>
                  <p className="truncate text-xs text-slate-500">{inv.client_email}{inv.company_name ? ` · ${inv.company_name}` : ''}</p>
                </div>
                <Badge color="yellow">{humanize(inv.status)}</Badge>
                <span className="text-xs text-slate-400">{inv.created_at ? formatDate(inv.created_at) : ''}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ════════════════════ MODALS ════════════════════ */}

      {/* Add Team Member */}
      <Modal isOpen={showAddMemberModal} onClose={() => setShowAddMemberModal(false)} title={t('projects:actions.addMember')} placement="right">
        <div className="space-y-4">
          {addMemberErrors.general && <p className="text-red-600 text-sm p-3 bg-red-50 rounded-lg">{addMemberErrors.general}</p>}
          <Select
            label={t('projects:members.employee')}
            id="member-user"
            options={employeeSelectOptions}
            value={addMemberForm.user_id}
            onChange={(e) => setAddMemberForm({ ...addMemberForm, user_id: e.target.value })}
            error={addMemberErrors.user_id}
          />
          <Select
            label={t('projects:form.projectRole')}
            id="member-role"
            options={memberRoleOptions}
            value={addMemberForm.role}
            onChange={(e) => setAddMemberForm({ ...addMemberForm, role: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowAddMemberModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleAddMember} disabled={addMemberSaving}>
              {addMemberSaving ? 'Adding...' : t('projects:actions.addMember')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Member Role */}
      <Modal isOpen={showEditMemberModal} onClose={() => setShowEditMemberModal(false)} title={t('projects:members.editMemberRole')} placement="right">
        <div className="space-y-4">
          <div className="p-3 bg-slate-50 rounded-lg">
            <p className="text-xs text-slate-500">{t('projects:members.member')}</p>
            <p className="text-sm font-medium text-slate-800">{editingMember?.name} ({editingMember?.email})</p>
          </div>
          <Select
            label={t('projects:form.projectRole')}
            id="edit-member-role"
            options={memberRoleOptions}
            value={editMemberRole}
            onChange={(e) => setEditMemberRole(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowEditMemberModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleEditMember} disabled={editMemberSaving}>
              {editMemberSaving ? 'Saving...' : t('projects:actions.saveChanges')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Assign Client */}
      <Modal isOpen={showAssignModal} onClose={() => setShowAssignModal(false)} title={t('projects:actions.assignClient')} placement="right">
        <form onSubmit={handleAssignClient}>
          {assignErrors.general && <p className="text-red-600 text-sm p-3 bg-red-50 rounded-lg mb-4">{assignErrors.general}</p>}
          <div className="space-y-4">
            <Select label={t('projects:fields.client')} id="client" options={clientOptions} value={assignForm.user_id} onChange={(e) => setAssignForm({ ...assignForm, user_id: e.target.value })} error={assignErrors.user_id} />
            {availableClients.length === 0 && (
              <p className="text-xs text-slate-500 -mt-2">
                {crmClients.length === 0
                  ? 'No clients exist yet. Add a client from CRM → Clients first.'
                  : 'All existing clients are already assigned to this project.'}
              </p>
            )}
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-900">{t('projects:form.clientCanDo')}</label>
              <ClientFeatureMatrix
                value={assignForm.feature_permissions}
                onChange={(map) => setAssignForm({ ...assignForm, feature_permissions: map })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowAssignModal(false)}>{t('common:actions.cancel')}</Button>
              <Button type="submit" disabled={assignSaving || availableClients.length === 0}>{assignSaving ? 'Saving...' : 'Assign Client'}</Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Client Access */}
      <Modal isOpen={showEditClientModal} onClose={() => setShowEditClientModal(false)} title={t('projects:members.editClientAccess')} placement="right">
        <form onSubmit={handleEditClient}>
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 rounded-lg">
              <p className="text-xs text-slate-500">{t('projects:fields.client')}</p>
              <p className="text-sm font-medium text-slate-800">{editingClient?.name} ({editingClient?.email})</p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-900">{t('projects:form.clientCanDo')}</label>
              <ClientFeatureMatrix
                value={editClientForm.feature_permissions}
                onChange={(map) => setEditClientForm({ ...editClientForm, feature_permissions: map })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowEditClientModal(false)}>{t('common:actions.cancel')}</Button>
              <Button type="submit" disabled={editClientSaving}>{editClientSaving ? 'Saving...' : t('projects:actions.saveChanges')}</Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Invite Client */}
      <Modal isOpen={showInviteModal} onClose={() => setShowInviteModal(false)} title={t('projects:actions.inviteClient')} placement="right">
        <form onSubmit={handleInviteClient}>
          {inviteErrors.general && <p className="text-red-600 text-sm mb-4">{inviteErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('projects:fields.name')} id="inv-name" value={inviteForm.client_name} onChange={(e) => { setInviteForm({ ...inviteForm, client_name: e.target.value }); setInviteErrors({ ...inviteErrors, client_name: '' }); }} error={inviteErrors.client_name} />
            <Input label={t('projects:fields.email')} id="inv-email" type="email" value={inviteForm.client_email} onChange={(e) => { setInviteForm({ ...inviteForm, client_email: e.target.value }); setInviteErrors({ ...inviteErrors, client_email: '' }); }} error={inviteErrors.client_email} />
            <Input label={t('projects:fields.company')} id="inv-company" value={inviteForm.company_name} onChange={(e) => setInviteForm({ ...inviteForm, company_name: e.target.value })} />
            <Select label={t('projects:fields.accessLevel')} id="inv-access" options={accessLevelOptions} value={inviteForm.access_level} onChange={(e) => setInviteForm({ ...inviteForm, access_level: e.target.value })} />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowInviteModal(false)}>{t('common:actions.cancel')}</Button>
              <Button type="submit" disabled={inviteSaving}>{inviteSaving ? 'Sending...' : 'Send Invitation'}</Button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
};

export default MembersTab;
