import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import UserAvatar from '../../components/ui/UserAvatar';
import { formatDate } from '../../utils/formatters';
import { isTaskOverdue } from '../../constants/crmOptions';

// Rendered inside BoardView's subtitle <p>, so this must use only inline elements.
export default function TaskCardMeta({ task }) {
  const { t } = useTranslation('projects');
  const assigneeName = task.assignee_name || task.assignee?.name || null;
  const projectId = task.project_id || task.project?.id || null;
  const due = task.due_date || null;
  // Overdue = past due and still open (completed / failed / cancelled never are).
  const overdue = isTaskOverdue(task);
  const total = task.subtasks_total || 0;
  const done = task.subtasks_completed || 0;

  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-2">
      {assigneeName ? (
        <span className="inline-flex items-center gap-1">
          <UserAvatar
            user={{ name: assigneeName, avatar_url: task.assignee_avatar_url }}
            size={16}
          />
          <span className="text-[11px] text-slate-500">{assigneeName}</span>
        </span>
      ) : null}

      {due ? (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
            overdue ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'
          }`}
        >
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          {formatDate(due)}
        </span>
      ) : null}

      {total > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
          {done}/{total}
        </span>
      ) : null}

      {task.project?.name ? (
        projectId ? (
          // Deep-link to the project; stop the click so the card's own open
          // handler doesn't fire as well.
          <Link
            to={`/projects/${projectId}`}
            onClick={(e) => e.stopPropagation()}
            title={t('projects:tasks.openProject', { name: task.project.name })}
            className="truncate text-[11px] text-slate-400 hover:text-primary-600 hover:underline"
          >
            {task.project.name}
          </Link>
        ) : (
          <span className="truncate text-[11px] text-slate-400">{task.project.name}</span>
        )
      ) : null}
    </span>
  );
}
