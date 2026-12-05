import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, BackButton, Card, Badge, Table, Modal, Input, Select, Textarea, PageHeader, LoadingState, Spinner, EmptyState, ErrorState } from '../../components';
import { formatDate } from '../../utils/formatters';
import clientPortalService from '../../services/clientPortalService';
import useAuth from '../../hooks/useAuth';
import UserAvatar from '../../components/ui/UserAvatar';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../utils/apiError';

const statusColors = {
  not_started: 'gray',
  in_progress: 'blue',
  on_hold: 'yellow',
  completed: 'green',
  cancelled: 'red',
};

const taskStatusColors = {
  open: 'blue',
  in_progress: 'yellow',
  completed: 'green',
  closed: 'gray',
};

const taskPriorityColors = {
  none: 'gray',
  low: 'gray',
  medium: 'blue',
  high: 'yellow',
  urgent: 'red',
};

const statusLabels = {
  draft: 'Draft',
  not_started: 'Not Started',
  planning: 'Planning',
  in_progress: 'In Progress',
  on_hold: 'On Hold',
  review: 'Review',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const taskStatusLabels = {
  open: 'Open',
  in_progress: 'In Progress',
  completed: 'Completed',
  closed: 'Closed',
  todo: 'To Do',
  in_review: 'In Review',
  blocked: 'Blocked',
  done: 'Done',
  cancelled: 'Cancelled',
};

const taskPriorityLabels = {
  none: 'None',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

const milestoneStatusColors = {
  not_started: 'gray',
  pending: 'gray',
  in_progress: 'blue',
  completed: 'green',
  delayed: 'red',
  cancelled: 'red',
};

// Resolve a feature's { visible, can_interact } from the new `features` payload,
// falling back to legacy capabilities / access_level for older API responses.
function resolveFeatures(project) {
  const f = project?.features;
  if (f && typeof f === 'object') {
    const pick = (key) => ({
      visible: !!f[key]?.visible,
      can_interact: !!f[key]?.can_interact,
    });
    return {
      updates: pick('updates'),
      files: pick('files'),
      chat: pick('chat'),
      tasks: pick('tasks'),
      milestones: pick('milestones'),
      notes: pick('notes'),
      comments: pick('comments'),
    };
  }

  // Legacy fallback — derive visibility from access_level + capabilities.
  const access = project?.access_level;
  const caps = project?.capabilities || {};
  const updatesVisible = ['status_and_updates', 'status_updates_and_tasks'].includes(access);
  const tasksVisible = access === 'status_updates_and_tasks';
  return {
    updates: { visible: updatesVisible, can_interact: false },
    files: { visible: true, can_interact: !!caps.can_upload_file },
    chat: { visible: false, can_interact: !!caps.can_chat },
    tasks: { visible: tasksVisible, can_interact: !!caps.can_add_task },
    milestones: { visible: false, can_interact: false },
    notes: { visible: false, can_interact: false },
    comments: { visible: false, can_interact: !!caps.can_comment },
  };
}

export default function ClientProjectDetails() {
  const { t } = useTranslation('portal');
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [files, setFiles] = useState([]);
  const [canUpload, setCanUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState('');

  // Chat (project messages)
  const [messages, setMessages] = useState([]);
  const [messageBody, setMessageBody] = useState('');
  const [messageSending, setMessageSending] = useState(false);
  const [messageError, setMessageError] = useState('');

  // Comments — keyed by `${commentable_type}:${commentable_id}`
  const [openComments, setOpenComments] = useState({});
  const [commentsByKey, setCommentsByKey] = useState({});
  const [commentLoading, setCommentLoading] = useState({});
  const [commentDrafts, setCommentDrafts] = useState({});
  const [commentSaving, setCommentSaving] = useState({});
  const [commentError, setCommentError] = useState({});

  // Add-task modal (shown when the client's permission level allows it)
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskForm, setTaskForm] = useState({ title: '', description: '', priority: 'medium', due_date: '' });
  const [taskSaving, setTaskSaving] = useState(false);
  const [taskError, setTaskError] = useState('');

  const fetchProject = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await clientPortalService.getProjectById(id);
      setProject(response.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'this project' }));
    } finally {
      setLoading(false);
    }
  };

  const fetchFiles = async () => {
    try {
      const response = await clientPortalService.getProjectFiles(id);
      setFiles(response.data?.items || []);
      setCanUpload(!!response.data?.can_upload);
    } catch {
      // Files are non-critical to the project view.
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setUploading(true);
      setFileError('');
      await clientPortalService.uploadProjectFile(id, file);
      fetchFiles();
    } catch (err) {
      setFileError(getErrorMessage(err, { action: 'save', entity: 'the file' }));
    } finally {
      setUploading(false);
    }
  };

  const openTaskModal = () => {
    setTaskForm({ title: '', description: '', priority: 'medium', due_date: '' });
    setTaskError('');
    setShowTaskModal(true);
  };

  const handleCreateTask = async (e) => {
    e?.preventDefault?.();
    if (!taskForm.title.trim()) { setTaskError(t('common.titleRequired')); return; }
    try {
      setTaskSaving(true);
      setTaskError('');
      await clientPortalService.createProjectTask(id, {
        ...taskForm,
        due_date: taskForm.due_date || null,
      });
      setShowTaskModal(false);
      fetchProject();
    } catch (err) {
      setTaskError(getErrorMessage(err, { action: 'create', entity: 'the task' }));
    } finally {
      setTaskSaving(false);
    }
  };

  const fetchMessages = async () => {
    try {
      const response = await clientPortalService.getProjectMessages(id);
      const data = response.data;
      setMessages(Array.isArray(data) ? data : (data?.items || []));
    } catch {
      // Chat is non-critical to the project view.
    }
  };

  const handleSendMessage = async (e) => {
    e?.preventDefault?.();
    const body = messageBody.trim();
    if (!body) return;
    try {
      setMessageSending(true);
      setMessageError('');
      const response = await clientPortalService.postProjectMessage(id, body);
      const created = response.data;
      if (created) setMessages((prev) => [...prev, created]);
      setMessageBody('');
    } catch (err) {
      setMessageError(getErrorMessage(err, { action: 'save', entity: 'your message' }));
    } finally {
      setMessageSending(false);
    }
  };

  const commentKey = (type, commentableId) => `${type}:${commentableId}`;

  const loadComments = async (type, commentableId) => {
    const key = commentKey(type, commentableId);
    setCommentLoading((prev) => ({ ...prev, [key]: true }));
    try {
      const response = await clientPortalService.getProjectComments(id, {
        commentable_type: type,
        commentable_id: commentableId,
      });
      const data = response.data;
      setCommentsByKey((prev) => ({
        ...prev,
        [key]: Array.isArray(data) ? data : (data?.items || []),
      }));
    } catch (err) {
      setCommentError((prev) => ({ ...prev, [key]: getErrorMessage(err, { action: 'load', entity: 'comments' }) }));
    } finally {
      setCommentLoading((prev) => ({ ...prev, [key]: false }));
    }
  };

  const toggleComments = (type, commentableId) => {
    const key = commentKey(type, commentableId);
    const willOpen = !openComments[key];
    setOpenComments((prev) => ({ ...prev, [key]: willOpen }));
    if (willOpen && commentsByKey[key] === undefined) {
      loadComments(type, commentableId);
    }
  };

  const handleAddComment = async (e, type, commentableId) => {
    e?.preventDefault?.();
    const key = commentKey(type, commentableId);
    const body = (commentDrafts[key] || '').trim();
    if (!body) return;
    setCommentSaving((prev) => ({ ...prev, [key]: true }));
    setCommentError((prev) => ({ ...prev, [key]: '' }));
    try {
      const response = await clientPortalService.postProjectComment(id, {
        commentable_type: type,
        commentable_id: commentableId,
        body,
      });
      const created = response.data;
      setCommentsByKey((prev) => ({
        ...prev,
        [key]: [...(prev[key] || []), ...(created ? [created] : [])],
      }));
      setCommentDrafts((prev) => ({ ...prev, [key]: '' }));
    } catch (err) {
      setCommentError((prev) => ({ ...prev, [key]: getErrorMessage(err, { action: 'create', entity: 'the comment' }) }));
    } finally {
      setCommentSaving((prev) => ({ ...prev, [key]: false }));
    }
  };

  useEffect(() => {
    fetchProject();
    fetchFiles();
  }, [id]);

  // Lazily load the message thread once the project loads and chat is visible.
  useEffect(() => {
    if (project && resolveFeatures(project).chat.visible) {
      fetchMessages();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, id]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchProject} />;
  if (!project) return <EmptyState title={t('projectDetails.notFound')} />;

  const taskColumns = [
    { key: 'title', label: t('common.title') },
    {
      key: 'status',
      label: t('common.status'),
      render: (value) => (
        <Badge color={taskStatusColors[value] || 'gray'}>{t(`enums.taskStatus.${value}`, { defaultValue: taskStatusLabels[value] || value })}</Badge>
      ),
    },
    {
      key: 'priority',
      label: t('common.priority'),
      render: (value) => (
        <Badge color={taskPriorityColors[value] || 'gray'}>{t(`enums.taskPriority.${value}`, { defaultValue: taskPriorityLabels[value] || value })}</Badge>
      ),
    },
    {
      key: 'assignee',
      label: t('common.assignedTo'),
      render: (value, row) => value?.name || row?.assignee_name || '-',
    },
    {
      key: 'due_date',
      label: t('common.dueDate'),
      render: (value) => formatDate(value),
    },
  ];

  const features = resolveFeatures(project);

  // Compact, lazy-loaded comments affordance reused on each update and task.
  const renderComments = (type, commentableId) => {
    if (!features.comments.visible) return null;
    const key = commentKey(type, commentableId);
    const isOpen = !!openComments[key];
    const list = commentsByKey[key] || [];
    return (
      <div className="mt-3 border-t border-slate-100 pt-2">
        <button
          type="button"
          onClick={() => toggleComments(type, commentableId)}
          className="text-xs font-medium text-primary-600 hover:text-primary-700"
        >
          {isOpen ? t('projectDetails.hideComments') : (list.length ? t('projectDetails.commentsWithCount', { count: list.length }) : t('projectDetails.comments'))}
        </button>
        {isOpen && (
          <div className="mt-2 space-y-2">
            {commentLoading[key] ? (
              <div className="flex items-center gap-2 py-2 text-xs text-slate-400"><Spinner className="h-4 w-4" /><span>{t('projectDetails.loading')}</span></div>
            ) : list.length === 0 ? (
              <p className="text-xs text-slate-400">{t('projectDetails.noComments')}</p>
            ) : (
              <ul className="space-y-2">
                {list.map((comment) => (
                  <li key={comment.id} className="rounded-lg bg-slate-50 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-700">{comment.author?.name || comment.author || '-'}</span>
                      <span className="text-[11px] text-slate-400">{formatDate(comment.created_at)}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-slate-700 whitespace-pre-wrap break-words">{comment.body}</p>
                  </li>
                ))}
              </ul>
            )}
            {commentError[key] && (
              <p className="text-xs text-red-600">{commentError[key]}</p>
            )}
            {features.comments.can_interact && (
              <form onSubmit={(e) => handleAddComment(e, type, commentableId)} className="flex items-center gap-2">
                <Input
                  className="flex-1"
                  placeholder={t('projectDetails.addCommentPlaceholder')}
                  value={commentDrafts[key] || ''}
                  onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                />
                <Button size="sm" type="submit" disabled={commentSaving[key]}>
                  {commentSaving[key] ? t('projectDetails.posting') : t('projectDetails.post')}
                </Button>
              </form>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        title={project.name}
        description={t('projectDetails.details')}
        leftActions={<BackButton onClick={() => navigate('/client/projects')} label={t('projectDetails.backToProjects')} />}
      />

      {/* Project Info */}
      <Card className="mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div>
            <p className="text-sm text-slate-500">{t('common.status')}</p>
            <div className="mt-1">
              <Badge color={statusColors[project.status] || 'gray'}>{t(`enums.projectStatus.${project.status}`, { defaultValue: statusLabels[project.status] || project.status })}</Badge>
            </div>
          </div>
          <div>
            <p className="text-sm text-slate-500">{t('common.progress')}</p>
            <div className="mt-2">
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-slate-200 rounded-full h-2.5">
                  <div
                    className="bg-primary-600 h-2.5 rounded-full"
                    style={{ width: `${project.progress || 0}%` }}
                  />
                </div>
                <span className="text-sm font-medium text-slate-700">{project.progress || 0}%</span>
              </div>
            </div>
          </div>
          <div>
            <p className="text-sm text-slate-500">{t('common.company')}</p>
            <p className="mt-1 text-sm font-medium text-slate-900">{project.company?.name || '-'}</p>
          </div>
          <div>
            <p className="text-sm text-slate-500">{t('common.startDate')}</p>
            <p className="mt-1 text-sm font-medium text-slate-900">{formatDate(project.start_date)}</p>
          </div>
          <div>
            <p className="text-sm text-slate-500">{t('common.dueDate')}</p>
            <p className="mt-1 text-sm font-medium text-slate-900">{formatDate(project.due_date)}</p>
          </div>
        </div>
        {project.description && (
          <div className="mt-6">
            <p className="text-sm text-slate-500">{t('common.description')}</p>
            <p className="mt-1 text-sm text-slate-700">{project.description}</p>
          </div>
        )}
      </Card>

      {/* Project Updates */}
      {features.updates.visible && project.updates && project.updates.length > 0 && (
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">{t('projectDetails.updates')}</h3>
          <div className="space-y-4">
            {project.updates.map((update) => (
              <Card key={update.id}>
                <h4 className="text-sm font-semibold text-slate-900">{update.title}</h4>
                <p className="mt-1 text-sm text-slate-600">{update.description}</p>
                <div className="mt-2 flex items-center gap-3 text-xs text-slate-400">
                  <span>{update.author?.name || update.user?.name || '-'}</span>
                  <span>{formatDate(update.created_at)}</span>
                </div>
                {renderComments('project_update', update.id)}
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Tasks — only shown when the tasks feature is visible */}
      {features.tasks.visible && (
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">{t('projectDetails.tasks')}</h3>
            {features.tasks.can_interact && (
              <Button size="sm" onClick={openTaskModal}>{t('projectDetails.addTask')}</Button>
            )}
          </div>
          {(project.tasks?.length || 0) > 0 ? (
            features.comments.visible ? (
              <div className="space-y-3">
                {project.tasks.map((task) => (
                  <Card key={task.id} className="bg-slate-50">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-800">{task.title}</span>
                      <Badge color={taskStatusColors[task.status] || 'gray'}>{t(`enums.taskStatus.${task.status}`, { defaultValue: taskStatusLabels[task.status] || task.status })}</Badge>
                      <Badge color={taskPriorityColors[task.priority] || 'gray'}>{t(`enums.taskPriority.${task.priority}`, { defaultValue: taskPriorityLabels[task.priority] || task.priority })}</Badge>
                      <span className="ms-auto text-xs text-slate-400">
                        {(task.assignee?.name || task.assignee_name) ? `${task.assignee?.name || task.assignee_name} · ` : ''}
                        {formatDate(task.due_date)}
                      </span>
                    </div>
                    {renderComments('task', task.id)}
                  </Card>
                ))}
              </div>
            ) : (
              <Table columns={taskColumns} data={project.tasks} />
            )
          ) : (
            <EmptyState title={t('projectDetails.noTasksTitle')} description={t('projectDetails.noTasksMessage')} />
          )}
        </Card>
      )}

      {/* Add Task Modal */}
      <Modal
        isOpen={showTaskModal}
        onClose={() => setShowTaskModal(false)}
        title={t('projectDetails.addTaskTitle')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowTaskModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleCreateTask} disabled={taskSaving}>{taskSaving ? t('projectDetails.saving') : t('projectDetails.addTask')}</Button>
          </div>
        }
      >
        <form onSubmit={handleCreateTask}>
          <div className="space-y-4">
            {taskError && <div className="p-3 rounded-lg bg-red-50 text-sm text-red-600">{taskError}</div>}
            <Input
              label={t('common.title')}
              name="title"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              required
            />
            <Textarea
              label={t('common.description')}
              name="description"
              rows={3}
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label={t('common.priority')}
                name="priority"
                options={[
                  { value: 'none', label: t('enums.taskPriority.none') },
                  { value: 'low', label: t('enums.taskPriority.low') },
                  { value: 'medium', label: t('enums.taskPriority.medium') },
                  { value: 'high', label: t('enums.taskPriority.high') },
                ]}
                value={taskForm.priority}
                onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
              />
              <Input
                label={t('projectDetails.dueDateLabel')}
                name="due_date"
                type="date"
                value={taskForm.due_date}
                onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Milestones — read-only */}
      {features.milestones.visible && (
        <Card className="mt-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">{t('projectDetails.milestones')}</h3>
          {(project.milestones?.length || 0) === 0 ? (
            <EmptyState title={t('projectDetails.noMilestones')} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {project.milestones.map((milestone) => (
                <li key={milestone.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-slate-800">{milestone.name}</span>
                    {milestone.status && (
                      <Badge color={milestoneStatusColors[milestone.status] || 'gray'}>
                        {t(`enums.milestoneStatus.${milestone.status}`, { defaultValue: statusLabels[milestone.status] || milestone.status })}
                      </Badge>
                    )}
                    {milestone.due_date && (
                      <span className="ms-auto text-xs text-slate-400">{formatDate(milestone.due_date)}</span>
                    )}
                  </div>
                  {milestone.description && (
                    <p className="mt-1 text-sm text-slate-600">{milestone.description}</p>
                  )}
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 bg-slate-200 rounded-full h-2">
                      <div
                        className="bg-primary-600 h-2 rounded-full"
                        style={{ width: `${milestone.progress || 0}%` }}
                      />
                    </div>
                    <span className="text-xs font-medium text-slate-600">{milestone.progress || 0}%</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {/* Notes — read-only */}
      {features.notes.visible && (
        <Card className="mt-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">{t('projectDetails.notes')}</h3>
          {(project.notes?.length || 0) === 0 ? (
            <EmptyState title={t('projectDetails.noNotes')} />
          ) : (
            <div className="space-y-3">
              {project.notes.map((note) => (
                <div key={note.id} className="rounded-lg border border-slate-100 p-3">
                  {note.title && <h4 className="text-sm font-semibold text-slate-900">{note.title}</h4>}
                  <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap break-words">{note.content}</p>
                  <div className="mt-2 flex items-center gap-3 text-xs text-slate-400">
                    <span>{note.author?.name || note.author || '-'}</span>
                    <span>{formatDate(note.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Chat — project messages */}
      {features.chat.visible && (
        <Card className="mt-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">{t('projectDetails.chat')}</h3>
          {messages.length === 0 ? (
            <p className="text-sm text-slate-400">{t('projectDetails.noMessages')}</p>
          ) : (
            <div className="space-y-4">
              {messages.map((message) => {
                const mine = user && (message.author_id === user.id);
                return (
                  <div key={message.id} className={`flex gap-3 ${mine ? 'flex-row-reverse' : ''}`}>
                    <UserAvatar
                      user={{ name: message.author?.name || message.author || '?', avatar_url: message.author?.avatar_url }}
                      size={36}
                      className="shrink-0"
                    />
                    <div className={`min-w-0 max-w-[80%] rounded-xl px-4 py-3 ${mine ? 'bg-primary-50 border border-primary-100' : 'bg-slate-50 border border-slate-100'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-semibold text-slate-700">{mine ? t('common.you') : (message.author?.name || message.author || '-')}</span>
                        <span className="text-[11px] text-slate-400">{formatDate(message.created_at)}</span>
                      </div>
                      <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{message.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {features.chat.can_interact && (
            <form onSubmit={handleSendMessage} className="mt-5 border-t border-slate-100 pt-4">
              {messageError && (
                <div className="mb-3 p-3 rounded-lg bg-red-50 text-sm text-red-600">{messageError}</div>
              )}
              <div className="flex items-end gap-2">
                <Textarea
                  className="flex-1"
                  rows={2}
                  placeholder={t('projectDetails.writeMessagePlaceholder')}
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                />
                <Button type="submit" disabled={messageSending || !messageBody.trim()}>
                  {messageSending ? t('projectDetails.sending') : t('projectDetails.send')}
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {/* Files */}
      {features.files.visible && (
        <Card className="mt-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">{t('projectDetails.files')}</h3>
            {(features.files.can_interact || canUpload) && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
                {uploading ? t('projectDetails.uploading') : t('projectDetails.uploadFile')}
                <input type="file" className="hidden" onChange={handleUpload} disabled={uploading} />
              </label>
            )}
          </div>
          {fileError && (
            <div className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-600">{fileError}</div>
          )}
          {files.length === 0 ? (
            <EmptyState title={t('projectDetails.noFilesTitle')} description={t('projectDetails.noFilesMessage')} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {files.map((file) => (
                <li key={file.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{file.original_name}</p>
                    <p className="text-xs text-slate-400">
                      {Math.max(1, Math.round((file.size || 0) / 1024))} KB
                      {file.uploaded_by ? ` · ${file.uploaded_by}` : ''}
                      {file.created_at ? ` · ${formatDate(file.created_at)}` : ''}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => clientPortalService.downloadProjectFile(id, file.id, file.original_name)}
                  >
                    {t('common.download')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
