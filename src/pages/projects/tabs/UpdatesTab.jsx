import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import useSubmitLock from '../../../hooks/useSubmitLock';
import { Button, Badge, Modal, Input, Select, Textarea, Spinner, KebabMenu, EmptyState } from '../../../components';
import { LABELS } from '../../../constants/labels';
import { created, updated, deleted } from '../../../constants/messages';
import { formatDate } from '../../../utils/formatters';
import {
  PROJECT_UPDATE_VISIBILITY_OPTIONS,
  PROJECT_UPDATE_VISIBILITY_LABELS,
  PROJECT_UPDATE_VISIBILITY_BADGE_COLOR,
} from '../../../constants/crmOptions';
import projectService from '../../../services/projectService';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';
import usePagePermissions from '../../../hooks/usePagePermissions';
import UserAvatar from '../../../components/ui/UserAvatar';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';

// LABELS.SEND is not defined in labels.js (which this area must not edit); use a
// local Title Case constant for the comment Send button.
const SEND_LABEL = 'Send';
const UPDATE_ICON = 'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z';

const UpdatesTab = ({ project, projectId, onRefresh, onSilentRefresh }) => {
  const { t } = useTranslation('projects');
  const toast = useToast();
  const { canCreate, canEdit, canDelete } = usePagePermissions('project-updates');
  const [confirm, ConfirmDialogEl] = useConfirm();
  const updates = project.updates || [];
  // Re-read the project in place — a full onRefresh() reloads the page and
  // unmounts this tab (losing expanded comments and draft inputs).
  const refresh = () => (onSilentRefresh || onRefresh)?.();
  const [showModal, setShowModal] = useState(false);
  const [editingUpdate, setEditingUpdate] = useState(null);
  const [form, setForm] = useState({ title: '', description: '', visibility: 'internal' });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Comments state
  const [comments, setComments] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [loadingComments, setLoadingComments] = useState({});
  const [expandedComments, setExpandedComments] = useState({});

  const openAddModal = () => {
    setEditingUpdate(null);
    setForm({ title: '', description: '', visibility: 'internal' });
    setFormErrors({});
    setShowModal(true);
  };

  const openEditModal = (update) => {
    setEditingUpdate(update);
    setForm({ title: update.title || '', description: update.description || '', visibility: update.visibility || 'internal' });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) { setFormErrors({ title: t('projects:tasks.titleRequired') }); return; }
    try {
      setSaving(true);
      if (editingUpdate) {
        await projectService.updateUpdate(projectId, editingUpdate.id, form);
      } else {
        await projectService.createUpdate(projectId, form);
      }
      toast.success(editingUpdate ? updated('Update') : created('Update'));
      setShowModal(false);
      refresh();
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'update' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (update) => {
    const ok = await confirm({
      title: t('projects:updates.deleteUpdateTitle'),
      message: `${t('projects:confirm.areYouSureDelete')}\n${update.title || ''}`.trim(),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await projectService.deleteUpdate(projectId, update.id);
      toast.success(deleted('Update'));
      refresh();
    } catch (err) {
      // formErrors.general only renders inside the (closed) modal — toast instead.
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'update' }));
    } finally { setSaving(false); }
  };

  // Functional updates throughout: two cards toggled/posted back-to-back used to
  // race on a stale snapshot of these maps and drop each other's state.
  const toggleComments = async (updateId) => {
    if (expandedComments[updateId]) {
      setExpandedComments((prev) => ({ ...prev, [updateId]: false }));
      return;
    }
    setExpandedComments((prev) => ({ ...prev, [updateId]: true }));
    setLoadingComments((prev) => ({ ...prev, [updateId]: true }));
    try {
      const res = await projectService.getComments(projectId, { commentable_type: 'project_update', commentable_id: updateId });
      setComments((prev) => ({ ...prev, [updateId]: res.data || [] }));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: 'comments' }));
    } finally { setLoadingComments((prev) => ({ ...prev, [updateId]: false })); }
  };

  const { busy: postingComment, guard: guardComment } = useSubmitLock();
  const submitComment = guardComment(async (updateId) => {
    const body = (commentInputs[updateId] || '').trim();
    if (!body) return;
    try {
      await projectService.createComment(projectId, { body, commentable_type: 'project_update', commentable_id: updateId });
      setCommentInputs((prev) => ({ ...prev, [updateId]: '' }));
      const res = await projectService.getComments(projectId, { commentable_type: 'project_update', commentable_id: updateId });
      setComments((prev) => ({ ...prev, [updateId]: res.data || [] }));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'comment' }));
    }
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-semibold text-slate-800">{t('projects:updates.title')} ({updates.length})</h3>
        {canCreate && <Button size="sm" onClick={openAddModal}>{t('projects:actions.addUpdate')}</Button>}
      </div>

      {updates.length > 0 ? (
        <div className="space-y-2">
          {updates.map((update) => (
            <div key={update.id} className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg overflow-hidden transition-colors">
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <h4 className="text-sm font-semibold text-slate-800">{update.title}</h4>
                      <Badge color={PROJECT_UPDATE_VISIBILITY_BADGE_COLOR[update.visibility] || 'gray'}>
                        {PROJECT_UPDATE_VISIBILITY_LABELS[update.visibility] || PROJECT_UPDATE_VISIBILITY_LABELS.internal}
                      </Badge>
                    </div>
                    {update.description && (
                      <p className="text-sm text-slate-600 leading-relaxed mb-3 whitespace-pre-wrap">{update.description}</p>
                    )}
                    <div className="flex items-center gap-3 text-xs text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <UserAvatar user={update.author} size={20} className="flex-shrink-0" />
                        <span>{update.author?.name || 'Unknown'}</span>
                      </div>
                      <span>{update.created_at ? formatDate(update.created_at) : '—'}</span>
                    </div>
                  </div>
                  {(canEdit || canDelete) && (
                    <div className="flex-shrink-0">
                      <KebabMenu
                        items={[
                          ...(canEdit ? [{ label: t('common:actions.edit'), onClick: () => openEditModal(update) }] : []),
                          ...(canDelete ? [{ label: t('common:actions.delete'), danger: true, onClick: () => handleDelete(update) }] : []),
                        ]}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Comments Section */}
              <div className="border-t border-slate-100">
                <button onClick={() => toggleComments(update.id)}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-500 hover:text-primary-600 hover:bg-slate-50 transition-colors">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                  </svg>
                  {expandedComments[update.id] ? 'Hide Comments' : `Comments${(comments[update.id]?.length || 0) > 0 ? ` (${comments[update.id].length})` : ''}`}
                </button>

                {expandedComments[update.id] && (
                  <div className="px-4 pb-3">
                    {loadingComments[update.id] ? (
                      <div className="flex items-center gap-2 py-2">
                        <Spinner className="h-3.5 w-3.5" />
                        <span className="text-xs text-slate-400">Loading comments...</span>
                      </div>
                    ) : (
                      <>
                        {(comments[update.id] || []).length > 0 ? (
                          <div className="space-y-2.5 mb-3">
                            {(comments[update.id] || []).map((c) => (
                              <div key={c.id} className="flex gap-2">
                                <UserAvatar user={c.author} size={24} className="flex-shrink-0 mt-0.5" />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-medium text-slate-700">{c.author?.name || 'Unknown'}</span>
                                    <span className="text-[10px] text-slate-400">{c.created_at ? formatDate(c.created_at) : ''}</span>
                                  </div>
                                  <p className="text-xs text-slate-600 mt-0.5">{c.body}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 py-2 text-center">Be the first to comment</p>
                        )}
                        <div className={`flex items-center gap-2${(comments[update.id] || []).length > 0 ? ' pt-3 border-t border-slate-100' : ''}`}>
                          <Input
                            id={`comment-input-${update.id}`}
                            placeholder={t('projects:tasks.addCommentPlaceholder')}
                            value={commentInputs[update.id] || ''}
                            onChange={(e) => setCommentInputs({ ...commentInputs, [update.id]: e.target.value })}
                            onKeyDown={(e) => e.key === 'Enter' && submitComment(update.id)}
                            disabled={postingComment}
                            className="flex-1"
                          />
                          <Button size="sm" onClick={() => submitComment(update.id)} loading={postingComment}>{SEND_LABEL}</Button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white">
          <EmptyState
            icon={UPDATE_ICON}
            title="No Project Updates Yet"
            description="Post an update to keep the team and clients in the loop."
            action={canCreate ? <Button size="sm" onClick={openAddModal}>{t('projects:actions.addUpdate')}</Button> : null}
          />
        </div>
      )}

      {/* Add/Edit Update Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editingUpdate ? t('projects:actions.editUpdate') : t('projects:actions.addUpdate')}
        placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : (editingUpdate ? t('projects:actions.saveChanges') : t('projects:actions.addUpdate'))}</Button></div>}>
        <form onSubmit={handleSubmit}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('projects:fields.title')} id="update-title" name="title" value={form.title} onChange={(e) => { setForm({ ...form, title: e.target.value }); setFormErrors({ ...formErrors, title: '' }); }} error={formErrors.title} />
            <Textarea label={t('projects:fields.description')} id="update-desc" rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <Select label={t('projects:fields.visibility')} id="update-vis" name="visibility" options={PROJECT_UPDATE_VISIBILITY_OPTIONS} value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })} />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
};

export default UpdatesTab;
