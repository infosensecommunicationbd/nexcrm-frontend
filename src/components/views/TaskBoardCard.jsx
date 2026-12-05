import { useTranslation } from 'react-i18next';
import Tooltip from '../ui/Tooltip';
import UserAvatar from '../ui/UserAvatar';
import TaskStatusBadge from '../ui/TaskStatusBadge';
import PriorityIndicator from '../ui/PriorityIndicator';
import { formatDate } from '../../utils/formatters';
import { isTaskCompleted, isTaskOverdue } from '../../constants/crmOptions';

/* Task board card — "Accent + tags" style: a priority-colored left accent, a
   project color-dot label, soft status + priority pills, a slim subtask progress
   bar, an overdue-aware due chip, and the assignee avatar bottom-right. Shared by
   the standalone Tasks board and every project's Tasks tab (same component). It is
   purely presentational — BoardView's wrapper owns drag/click/keyboard. */

// Priority → left-accent color. `none`/unknown leaves the accent transparent.
const PRIORITY_ACCENT = {
  critical: 'bg-red-400',
  urgent: 'bg-red-400',
  high: 'bg-red-400',
  medium: 'bg-amber-400',
  low: 'bg-emerald-400',
};

const icons = {
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2Z',
  open: 'M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25',
  pencil: 'm16.862 4.487 1.688-1.688a1.875 1.875 0 1 1 2.652 2.652L8.96 17.693 5 19l1.307-3.96L16.862 4.487Z',
};

function Ico({ d, className = 'h-3.5 w-3.5 shrink-0', strokeWidth = 2 }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={strokeWidth}>
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

function IconButton({ title, children, onClick }) {
  return (
    <Tooltip title={title}>
      <button
        type="button"
        onClick={(event) => { event.stopPropagation(); onClick?.(); }}
        onMouseDown={(event) => event.stopPropagation()}
        className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-primary-600 hover:bg-primary-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
      >
        {children}
      </button>
    </Tooltip>
  );
}

export default function TaskBoardCard({ task, title, pending = false, onOpen, onEdit }) {
  const { t } = useTranslation('views');
  const name = title || task.title || t('views:cards.untitledTask');
  const isDone = isTaskCompleted(task.status);
  const hasPriority = task.priority && task.priority !== 'none';
  const projectName = task.project?.name;
  const projectColor = typeof task.project?.color === 'string' && task.project.color ? task.project.color : null;

  const subTotal = task.subtasks_total ?? (task.subtasks?.length || 0);
  const subDone = task.subtasks_completed ?? (task.subtasks?.filter((s) => s.completed).length || 0);
  const subPct = subTotal ? Math.round((subDone / subTotal) * 100) : 0;

  // Overdue = past due and still open (failed / cancelled tasks never are).
  const overdue = isTaskOverdue(task);

  const accent = hasPriority ? (PRIORITY_ACCENT[task.priority] || 'bg-slate-300') : '';

  return (
    <div
      className={`group relative overflow-hidden rounded-lg border border-slate-200 bg-white p-3 pl-3.5 shadow-sm transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-md ${
        pending ? 'opacity-60 ring-2 ring-primary-200' : ''
      }`}
    >
      {/* Priority left accent */}
      <span className={`absolute inset-y-0 left-0 w-1 ${accent}`} aria-hidden="true" />

      {/* Top row: project label + hover actions */}
      <div className="flex items-center justify-between gap-2">
        {projectName ? (
          <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${projectColor ? '' : 'bg-slate-300'}`}
              style={projectColor ? { backgroundColor: projectColor } : undefined}
            />
            <span className="truncate">{projectName}</span>
          </span>
        ) : <span className="min-w-0" />}
        <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity duration-150 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <IconButton title="Open task" onClick={onOpen}><Ico d={icons.open} /></IconButton>
          {onEdit ? <IconButton title="Edit task" onClick={onEdit}><Ico d={icons.pencil} /></IconButton> : null}
        </div>
      </div>

      {/* Title */}
      <button
        type="button"
        title={name}
        onClick={(event) => { event.stopPropagation(); onOpen?.(); }}
        className={`mt-1 block w-full text-left text-sm font-semibold leading-snug line-clamp-2 transition-colors hover:text-primary-700 ${
          isDone ? 'text-slate-400 line-through' : 'text-slate-900'
        }`}
      >
        {name}
      </button>

      {/* Status + priority pills */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <TaskStatusBadge status={task.status} />
        {hasPriority ? <PriorityIndicator priority={task.priority} /> : null}
      </div>

      {/* Subtask progress */}
      {subTotal > 0 ? (
        <div className="mt-2.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>{t('projects:tasks.subtasks')}</span>
            <span className="tabular-nums">{subDone}/{subTotal}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${subDone === subTotal ? 'bg-emerald-500' : 'bg-primary-600'}`}
              style={{ width: `${subPct}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Footer: due chip + assignee avatar */}
      {(task.due_date || task.assignee) ? (
        <div className="mt-3 flex items-center justify-between gap-2">
          {task.due_date ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                overdue ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Ico d={icons.calendar} className="h-3 w-3 shrink-0" strokeWidth={2} />
              <span className="truncate">{formatDate(task.due_date)}{overdue ? ' · Overdue' : ''}</span>
            </span>
          ) : <span />}
          {task.assignee ? (
            <Tooltip title={task.assignee.name}>
              <span className="shrink-0">
                <UserAvatar user={task.assignee} size={22} />
              </span>
            </Tooltip>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
