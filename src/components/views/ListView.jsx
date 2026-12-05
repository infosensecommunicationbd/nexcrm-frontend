import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragOverlay,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import useAuth from '../../hooks/useAuth';
import UserAvatar from '../ui/UserAvatar';
import { useConfirm } from '../ui/ConfirmDialog';
import QuickAddTaskForm from './QuickAddTaskForm';

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function compareDateString(a, b) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return String(a).slice(0, 10).localeCompare(String(b).slice(0, 10));
}

function normalizeDate(value) {
  if (!value) return null;
  return String(value).slice(0, 10);
}

function parseDateOnly(iso) {
  if (!iso) return null;
  const [year, month, day] = String(iso).slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PRIORITY_ORDER = { urgent: 0, high: 1, medium: 2, low: 3 };
const STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'closed', label: 'Closed' },
];

function formatShortDate(iso) {
  const date = parseDateOnly(iso);
  if (!date) return '';
  return `${date.getDate()} ${MONTH_SHORT[date.getMonth()]}`;
}

function formatLongDate(iso) {
  const date = parseDateOnly(iso);
  if (!date) return '';
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function CheckCircleIcon({ className = 'h-4 w-4' }) {
  const { t } = useTranslation('views');
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function InboxIcon({ className = 'h-3 w-3' }) {
  const { t } = useTranslation('views');
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
    </svg>
  );
}

function CalendarIcon({ className = 'h-3 w-3' }) {
  const { t } = useTranslation('views');
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  );
}

function ChevronIcon({ collapsed }) {
  const { t } = useTranslation('views');
  return (
    <svg
      className={`h-4 w-4 transition-transform duration-200 ${collapsed ? '-rotate-90' : 'rotate-0'}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  );
}

function MoreIcon() {
  const { t } = useTranslation('views');
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v.01M12 12v.01M12 19v.01" />
    </svg>
  );
}

function PlusIcon() {
  const { t } = useTranslation('views');
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
    </svg>
  );
}

function isCompleted(item, completedStatuses, statusKey) {
  const value = item?.[statusKey];
  return completedStatuses.includes(value);
}

function readGroupValue(row, key) {
  if (!row) return null;
  if (typeof key === 'function') return key(row);
  const value = row?.[key];
  if (value && typeof value === 'object') return value.name || value.label || null;
  return value ?? null;
}

function buildDateGroups(rows, dateKey, today) {
  const overdue = [];
  const todays = [];
  const upcomingMap = new Map();
  const undated = [];

  for (const row of rows) {
    const due = normalizeDate(row?.[dateKey]);
    if (!due) {
      undated.push(row);
    } else if (due < today) {
      overdue.push(row);
    } else if (due === today) {
      todays.push(row);
    } else {
      const existing = upcomingMap.get(due) || [];
      existing.push(row);
      upcomingMap.set(due, existing);
    }
  }

  const groups = [];
  if (overdue.length > 0) {
    groups.push({
      id: 'overdue',
      label: 'Overdue',
      tone: 'danger',
      items: overdue,
      dueDate: today,
      emptyMessage: null,
    });
  }

  groups.push({
    id: 'today',
    label: `${formatShortDate(today)} \u00b7 Today`,
    tone: 'default',
    items: todays,
    dueDate: today,
    emptyMessage: 'No tasks for today \u{1F389}',
  });

  Array.from(upcomingMap.keys())
    .sort()
    .forEach((key) => {
      groups.push({
        id: `up-${key}`,
        label: formatLongDate(key),
        tone: 'default',
        items: upcomingMap.get(key) || [],
        dueDate: key,
        emptyMessage: null,
      });
    });

  if (undated.length > 0) {
    groups.push({
      id: 'undated',
      label: 'No date',
      tone: 'default',
      items: undated,
      dueDate: null,
      emptyMessage: null,
    });
  }

  return groups;
}

function buildCompletedGroups(rows, today) {
  const order = ['today', 'yesterday', 'last_7', 'last_30', 'older'];
  const labels = {
    today: 'Today',
    yesterday: 'Yesterday',
    last_7: 'Last 7 days',
    last_30: 'Last 30 days',
    older: 'Older',
  };

  const todayDate = parseDateOnly(today);
  const dayMs = 24 * 60 * 60 * 1000;
  const isoForOffset = (offsetDays) => {
    const d = new Date(todayDate.getTime() - offsetDays * dayMs);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  const yesterdayISO = isoForOffset(1);
  const sevenAgoISO = isoForOffset(7);
  const thirtyAgoISO = isoForOffset(30);

  const bucketFor = (iso) => {
    if (!iso) return 'older';
    const dayOnly = String(iso).slice(0, 10);
    if (dayOnly === today) return 'today';
    if (dayOnly === yesterdayISO) return 'yesterday';
    if (dayOnly >= sevenAgoISO) return 'last_7';
    if (dayOnly >= thirtyAgoISO) return 'last_30';
    return 'older';
  };

  const buckets = new Map();
  for (const row of rows) {
    const key = bucketFor(row?.completed_at || null);
    const existing = buckets.get(key) || [];
    existing.push(row);
    buckets.set(key, existing);
  }

  return order
    .filter((k) => buckets.has(k))
    .map((k) => ({
      id: `completed-${k}`,
      label: labels[k],
      tone: 'default',
      items: buckets.get(k),
      dueDate: null,
      emptyMessage: null,
    }));
}

function buildCustomGroups(rows, groupBy, listConfig) {
  let labeller;
  let valueOf;

  if (groupBy === 'status') {
    valueOf = (row) => row?.[listConfig.statusKey] || 'unknown';
    labeller = (value) => listConfig.statusLabels?.[value] || value || 'Unknown';
  } else if (groupBy === 'priority') {
    valueOf = (row) => row?.priority || 'unknown';
    labeller = (value) => listConfig.priorityLabels?.[value] || value || 'Unknown';
  } else if (groupBy === 'assignee') {
    valueOf = (row) => readGroupValue(row, listConfig.assigneeKey) || '__unassigned__';
    labeller = (value) => (value === '__unassigned__' ? 'Unassigned' : value);
  } else {
    return null;
  }

  const buckets = new Map();
  for (const row of rows) {
    const key = String(valueOf(row));
    const existing = buckets.get(key) || [];
    existing.push(row);
    buckets.set(key, existing);
  }

  return Array.from(buckets.entries()).map(([key, items]) => ({
    id: `g-${key}`,
    label: String(labeller(key)),
    tone: 'default',
    items,
    dueDate: null,
    emptyMessage: null,
  }));
}

function sortRows(rows, sorting, dateKey, statusKey, completedStatuses) {
  const byCompletion = (a, b) => {
    const aDone = isCompleted(a, completedStatuses, statusKey);
    const bDone = isCompleted(b, completedStatuses, statusKey);
    if (aDone === bDone) return 0;
    return aDone ? 1 : -1;
  };

  if (!sorting || sorting === 'smart') {
    return [...rows].sort((a, b) => {
      const completion = byCompletion(a, b);
      if (completion !== 0) return completion;
      const dateCmp = compareDateString(a?.[dateKey], b?.[dateKey]);
      if (dateCmp !== 0) return dateCmp;
      return (PRIORITY_ORDER[a?.priority] ?? 9) - (PRIORITY_ORDER[b?.priority] ?? 9);
    });
  }

  if (sorting === 'due_date') {
    return [...rows].sort((a, b) => byCompletion(a, b) || compareDateString(a?.[dateKey], b?.[dateKey]));
  }

  if (sorting === 'priority') {
    return [...rows].sort((a, b) => (
      byCompletion(a, b) || (PRIORITY_ORDER[a?.priority] ?? 9) - (PRIORITY_ORDER[b?.priority] ?? 9)
    ));
  }

  if (sorting === 'created_date') {
    return [...rows].sort((a, b) => (
      byCompletion(a, b) || compareDateString(b?.created_at, a?.created_at)
    ));
  }

  return rows;
}

function CountBadge({ count, danger = false }) {
  const { t } = useTranslation('views');
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${
        danger ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'
      }`}
    >
      {count}
    </span>
  );
}

function CompleteButton({ completed, onToggle }) {
  const { t } = useTranslation('views');
  return (
    <button
      type="button"
      aria-pressed={completed}
      aria-label={completed ? 'Mark task as open' : 'Mark task as complete'}
      onClick={(event) => {
        event.stopPropagation();
        onToggle?.();
      }}
      className={`group/check mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-offset-1 ${
        completed
          ? 'border-primary-600 bg-primary-600 text-white'
          : 'border-slate-300 bg-white text-white hover:border-primary-600 hover:bg-primary-600'
      }`}
    >
      <svg
        className={`h-3 w-3 transition-opacity duration-200 ${
          completed ? 'opacity-100' : 'opacity-0 group-hover/check:opacity-100'
        }`}
        fill="none"
        viewBox="0 0 10 10"
      >
        <path d="M1.5 5.5L3.5 7.5L8.5 2.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

function DateChip({ dateStr, today, completed }) {
  const { t } = useTranslation('views');
  const due = normalizeDate(dateStr);
  if (!due) return null;
  const overdue = !completed && due < today;
  const isToday = due === today;

  let classes = 'border-slate-200 bg-slate-50 text-slate-500';
  if (overdue) {
    classes = 'border-red-100 bg-red-50 text-red-600';
  } else if (isToday) {
    classes = 'border-primary-100 bg-primary-50 text-primary-700';
  }

  return (
    <span className={`inline-flex h-5 items-center gap-1 rounded-full border px-2 text-[11px] font-medium ${classes}`}>
      <CalendarIcon />
      <span>{formatShortDate(due)}</span>
    </span>
  );
}

function ProjectTag({ name }) {
  const { t } = useTranslation('views');
  return (
    <span className="inline-flex h-5 max-w-full items-center gap-1 rounded-full border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-500">
      <InboxIcon />
      <span className="truncate">{name || 'Inbox'}</span>
    </span>
  );
}

const PRIORITY_DOT = {
  urgent: 'bg-red-500',
  high: 'bg-red-500',
  medium: 'bg-amber-500',
  low: 'bg-emerald-500',
};

function PriorityDot({ priority }) {
  const { t } = useTranslation('views');
  if (!priority) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500`}
      title={`Priority: ${priority}`}
    >
      <span className={`h-2 w-2 rounded-full ${PRIORITY_DOT[priority] || 'bg-slate-300'}`} />
    </span>
  );
}

function AssigneeAvatar({ assignee }) {
  const { t } = useTranslation('views');
  if (!assignee) return null;
  return <UserAvatar user={assignee} size={20} className="border border-slate-200" />;
}

function SubtaskProgress({ done, total }) {
  const { t } = useTranslation('views');
  if (!total) return null;
  return (
    <span className="inline-flex h-5 items-center gap-1 rounded-full border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-500">
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
      <span>{done}/{total}</span>
    </span>
  );
}

function TaskActionsMenu({ task, currentStatus, statusLabels, onEdit, onDelete, onStatusChange }) {
  const { t } = useTranslation('views');
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={menuRef} className="absolute end-3 top-3 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
      <button
        type="button"
        aria-label={t('views:list.taskActions')}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((current) => !current);
        }}
      >
        <MoreIcon />
      </button>

      {open ? (
        <div className="absolute end-0 top-9 z-40 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-xl">
          <button
            type="button"
            className="block w-full px-3 py-2 text-start text-sm text-slate-700 transition-colors hover:bg-slate-50"
            onClick={(event) => {
              event.stopPropagation();
              setOpen(false);
              onEdit?.(task);
            }}
          >{t('common:actions.edit')}</button>
          <div className="my-1 border-t border-slate-100" />
          <p className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t('projects:tasks.changeStatus')}</p>
          {STATUS_OPTIONS.map((status) => {
            const active = status.value === currentStatus;
            return (
              <button
                key={status.value}
                type="button"
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-sm transition-colors hover:bg-slate-50 ${
                  active ? 'font-semibold text-primary-700' : 'text-slate-700'
                }`}
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                  onStatusChange?.(task, status.value);
                }}
              >
                <span>{statusLabels?.[status.value] || status.label}</span>
                {active ? <CheckCircleIcon className="h-3.5 w-3.5" /> : null}
              </button>
            );
          })}
          <div className="my-1 border-t border-slate-100" />
          <button
            type="button"
            className="block w-full px-3 py-2 text-start text-sm text-red-600 transition-colors hover:bg-red-50"
            onClick={(event) => {
              event.stopPropagation();
              setOpen(false);
              onDelete?.(task);
            }}
          >{t('common:actions.delete')}</button>
        </div>
      ) : null}
    </div>
  );
}

function TaskRow({ task, listConfig, today, onRowClick, sortableId }) {
  const { t } = useTranslation('views');
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: sortableId, data: { type: 'task', task } });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const completed = isCompleted(task, listConfig.completedStatuses, listConfig.statusKey);
  const projectName = readGroupValue(task, listConfig.projectKey) || 'Inbox';
  const assignee = task?.assignee || (task?.assignee_name ? { name: task.assignee_name, avatar_url: task.assignee_avatar_url } : null);
  const subtasksDone = task?.subtasks_completed ?? null;
  const subtasksTotal = task?.subtasks_total ?? null;

  const toggleComplete = () => {
    listConfig.onCompleteToggle?.(task, !completed);
  };

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 460, damping: 38 }}
      className={`group relative flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white px-3 py-3 pe-12 shadow-sm transition-colors duration-200 hover:border-slate-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
        completed ? 'opacity-70' : ''
      } ${isDragging ? 'z-30 shadow-2xl ring-2 ring-primary-200' : ''}`}
      onClick={() => onRowClick?.(task)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onRowClick?.(task);
        }
      }}
      role="button"
      tabIndex={0}
      {...attributes}
      {...listeners}
    >
      <motion.div
        whileTap={{ scale: 0.88 }}
        animate={completed ? { scale: [1, 1.18, 1] } : { scale: 1 }}
        transition={{ duration: 0.25 }}
      >
        <CompleteButton completed={completed} onToggle={toggleComplete} />
      </motion.div>

      <div className="min-w-0 flex-1">
        <p
          className={`text-sm font-semibold leading-snug transition-all duration-200 ${
            completed ? 'text-slate-400 line-through decoration-slate-400' : 'text-slate-800'
          }`}
        >
          {task[listConfig.titleKey] || 'Untitled'}
        </p>
        {task.description ? (
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {task.description}
          </p>
        ) : null}
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
          <DateChip dateStr={task[listConfig.dateKey]} today={today} completed={completed} />
          <ProjectTag name={projectName} />
          <PriorityDot priority={task?.priority} />
          <SubtaskProgress done={subtasksDone} total={subtasksTotal} />
        </div>
      </div>

      {assignee ? (
        <div className="absolute end-12 top-3">
          <AssigneeAvatar assignee={assignee} />
        </div>
      ) : null}

      <TaskActionsMenu
        task={task}
        currentStatus={task?.[listConfig.statusKey]}
        statusLabels={listConfig.statusLabels}
        onEdit={listConfig.onEdit}
        onDelete={listConfig.onDelete}
        onStatusChange={listConfig.onStatusChange}
      />
    </motion.div>
  );
}

function InlineAdder({ dueDate, onAdd }) {
  const { t } = useTranslation('views');
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const reset = () => {
    setTitle('');
    setOpen(false);
  };

  const commit = async () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    try {
      setSaving(true);
      await onAdd?.(trimmed, dueDate);
      reset();
    } catch {
      // The page-level toast owns the error message; keep the input open.
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 w-full items-center gap-2 rounded-md px-2 text-start text-sm font-medium text-slate-500 transition-colors hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
      >
        <span className="inline-flex h-4 w-4 items-center justify-center text-primary-600">
          <PlusIcon />
        </span>
        <span>{t('views:board.addTask')}</span>
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
      <input
        ref={inputRef}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          if (event.key === 'Escape') reset();
        }}
        placeholder="Task name"
        className="w-full border-0 bg-transparent px-1 py-1 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-0"
      />
      <div className="mt-2 flex justify-end gap-2">
        <button
          type="button"
          className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
          onClick={reset}
        >{t('common:actions.cancel')}</button>
        <button
          type="button"
          disabled={saving || !title.trim()}
          className="rounded-md bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
          onClick={commit}
        >{t('common:actions.add')}</button>
      </div>
    </div>
  );
}

function RescheduleMenu({ tasks, defaultDate, onReschedule }) {
  const { t } = useTranslation('views');
  const [open, setOpen] = useState(false);
  const [bulkDate, setBulkDate] = useState(defaultDate);
  const [individualDates, setIndividualDates] = useState({});
  const [savingId, setSavingId] = useState(null);
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  useEffect(() => {
    setBulkDate(defaultDate);
  }, [defaultDate]);

  const submitBulk = async () => {
    if (!bulkDate || tasks.length === 0) return;
    try {
      setSavingId('bulk');
      await onReschedule?.(tasks.map((task) => task.id), bulkDate);
      setOpen(false);
    } catch {
      // The caller surfaces errors with the shared task toast.
    } finally {
      setSavingId(null);
    }
  };

  const submitOne = async (task) => {
    const nextDate = individualDates[task.id] || bulkDate || defaultDate;
    if (!nextDate) return;
    try {
      setSavingId(task.id);
      await onReschedule?.([task.id], nextDate);
    } catch {
      // The caller surfaces errors with the shared task toast.
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((current) => !current);
        }}
        className="inline-flex h-7 items-center rounded-md border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50"
      >{t('projects:tasks.reschedule')}</button>

      {open ? (
        <div className="absolute end-0 top-9 z-50 w-80 rounded-lg border border-slate-200 bg-white p-3 shadow-xl">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('projects:workspace.bulkReschedule')}</p>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="date"
              value={bulkDate || ''}
              onChange={(event) => setBulkDate(event.target.value)}
              className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1.5 text-sm text-slate-800 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-200"
            />
            <button
              type="button"
              disabled={savingId === 'bulk' || !bulkDate}
              className="rounded-md bg-primary-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={submitBulk}
            >{t('common:actions.apply')}</button>
          </div>

          <div className="my-3 border-t border-slate-100" />
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('projects:workspace.individualTasks')}</p>
          <div className="mt-2 max-h-56 space-y-2 overflow-y-auto pe-1">
            {tasks.map((task) => (
              <div key={task.id} className="rounded-md border border-slate-100 bg-slate-50 p-2">
                <p className="truncate text-xs font-medium text-slate-700" title={task.title}>
                  {task.title || 'Untitled'}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="date"
                    value={individualDates[task.id] || bulkDate || defaultDate || ''}
                    onChange={(event) => setIndividualDates((current) => ({
                      ...current,
                      [task.id]: event.target.value,
                    }))}
                    className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-800 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-200"
                  />
                  <button
                    type="button"
                    disabled={savingId === task.id}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-primary-200 hover:text-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => submitOne(task)}
                  >{t('projects:tasks.move')}</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function GroupSection({ group, collapsed, onToggle, todayISOValue, listConfig, onRowClick, projects }) {
  const { t } = useTranslation('views');
  const isOverdue = group.id === 'overdue';
  const completedViewMode = Boolean(listConfig.completedView);
  const completedStatuses = listConfig.completedStatuses;
  const statusKey = listConfig.statusKey;
  const activeItems = completedViewMode
    ? group.items
    : group.items.filter((task) => !isCompleted(task, completedStatuses, statusKey));
  const showInlineAdder =
    !completedViewMode &&
    (group.id === 'today' ||
      group.id.startsWith('up-') ||
      group.id === 'overdue' ||
      group.id === 'undated');

  const activeSortableIds = activeItems.map((task) => `${group.id}::${task.id}`);
  const [adderOpen, setAdderOpen] = useState(false);

  return (
    <section className="border-b border-slate-200 pb-4 last:border-b-0">
      <div className="sticky top-0 z-10 -mx-1 flex items-center justify-between gap-3 bg-slate-50/95 px-1 py-2 backdrop-blur">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 items-center gap-2 rounded-md py-1 pe-2 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
          aria-expanded={!collapsed}
        >
          <span className={isOverdue ? 'text-red-600' : 'text-slate-400'}>
            <ChevronIcon collapsed={collapsed} />
          </span>
          <span className={`truncate text-sm font-bold ${isOverdue ? 'text-red-600' : 'text-slate-900'}`}>
            {group.label}
          </span>
          <CountBadge count={group.items.length} danger={isOverdue} />
        </button>

        {isOverdue && group.items.length > 0 ? (
          <RescheduleMenu
            tasks={group.items}
            defaultDate={todayISOValue}
            onReschedule={listConfig.onReschedule}
          />
        ) : null}
      </div>

      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
          collapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <SortableContext items={activeSortableIds} strategy={verticalListSortingStrategy}>
            <div className="space-y-2 pt-1" data-group-id={group.id}>
              <AnimatePresence initial={false}>
                {activeItems.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    listConfig={listConfig}
                    today={todayISOValue}
                    onRowClick={onRowClick}
                    sortableId={`${group.id}::${task.id}`}
                  />
                ))}
              </AnimatePresence>

              {activeItems.length === 0 && group.emptyMessage ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-sm font-medium text-slate-500">
                  {group.emptyMessage}
                </div>
              ) : null}

              {showInlineAdder ? (
                adderOpen ? (
                  <QuickAddTaskForm
                    defaultDueDate={group.dueDate}
                    projects={projects}
                    onCancel={() => setAdderOpen(false)}
                    onSubmit={async (payload) => {
                      await listConfig.onInlineAdd?.(payload);
                      setAdderOpen(false);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setAdderOpen(true)}
                    className="inline-flex h-9 w-full items-center gap-2 rounded-md px-2 text-start text-sm font-medium text-slate-500 transition-colors hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
                  >
                    <span className="inline-flex h-4 w-4 items-center justify-center text-primary-600">
                      <PlusIcon />
                    </span>
                    <span>{t('views:board.addTask')}</span>
                  </button>
                )
              ) : null}
            </div>
          </SortableContext>
        </div>
      </div>
    </section>
  );
}

function ListSkeleton({ heading }) {
  const { t } = useTranslation('views');
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-8">
      <div className="w-full max-w-5xl">
        <header className="mb-5">
          <h1 className="text-3xl font-bold text-slate-900">{heading}</h1>
          <div className="mt-2 h-4 w-24 animate-pulse rounded-full bg-slate-200" />
        </header>
        <div className="space-y-5">
          {[0, 1, 2].map((group) => (
            <section key={group} className="border-b border-slate-200 pb-4">
              <div className="mb-2 flex items-center gap-2">
                <div className="h-4 w-4 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
                <div className="h-5 w-8 animate-pulse rounded-full bg-slate-100" />
              </div>
              <div className="space-y-2">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="rounded-lg border border-slate-200 bg-white px-3 py-3 shadow-sm">
                    <div className="flex items-start gap-3">
                      <div className="h-5 w-5 animate-pulse rounded-full bg-slate-200" />
                      <div className="min-w-0 flex-1">
                        <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
                        <div className="mt-2 flex gap-2">
                          <div className="h-5 w-16 animate-pulse rounded-full bg-slate-100" />
                          <div className="h-5 w-20 animate-pulse rounded-full bg-slate-100" />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

function ButterflyIllustration() {
  const { t } = useTranslation('views');
  return (
    <svg className="h-32 w-32" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* leaves */}
      <path d="M50 145 Q40 130 55 115 Q70 130 60 150 Z" fill="#cfe6c8" />
      <path d="M150 145 Q160 130 145 115 Q130 130 140 150 Z" fill="#cfe6c8" />
      <path d="M70 160 Q60 150 70 138 Q82 148 80 165 Z" fill="#b9d7b1" />
      <path d="M130 160 Q140 150 130 138 Q118 148 120 165 Z" fill="#b9d7b1" />
      {/* dots */}
      <circle cx="40" cy="100" r="3" fill="#f4c84a" />
      <circle cx="160" cy="100" r="3" fill="#f4c84a" />
      <circle cx="55" cy="80" r="2.5" fill="#e57373" />
      <circle cx="145" cy="80" r="2.5" fill="#e57373" />
      <circle cx="100" cy="55" r="2.5" fill="#f4c84a" />
      {/* body */}
      <ellipse cx="100" cy="115" rx="10" ry="20" fill="#e8e4d9" />
      {/* wings */}
      <path d="M100 95 Q60 60 55 95 Q60 120 100 115 Z" fill="#f4c84a" />
      <path d="M100 95 Q140 60 145 95 Q140 120 100 115 Z" fill="#f4c84a" />
      {/* wing eyes */}
      <circle cx="78" cy="90" r="6" fill="#2c2c2c" />
      <circle cx="122" cy="90" r="6" fill="#2c2c2c" />
      {/* antennae */}
      <path d="M97 90 Q92 75 88 70" stroke="#2c2c2c" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d="M103 90 Q108 75 112 70" stroke="#2c2c2c" strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function SectionColumnHeaderMenu({ section, onRename, onDelete, onClose }) {
  const { t } = useTranslation('views');
  const [confirm, ConfirmDialogEl] = useConfirm();

  const handleDelete = async () => {
    const ok = await confirm({
      title: 'Delete section',
      message: `Delete the section "${section.name}"? Tasks inside it will move back to Today.`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    onDelete?.(section);
    onClose?.();
  };

  return (
    <>
      <div className="absolute end-1 top-7 z-30 w-40 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
        <button
          type="button"
          onClick={() => { onRename?.(section); onClose?.(); }}
          className="block w-full px-3 py-2 text-start text-sm text-slate-700 transition-colors hover:bg-slate-50"
        >{t('projects:tree.rename')}</button>
        <button
          type="button"
          onClick={handleDelete}
          className="block w-full px-3 py-2 text-start text-sm text-red-600 transition-colors hover:bg-red-50"
        >{t('common:actions.delete')}</button>
      </div>
      <ConfirmDialogEl />
    </>
  );
}

function SectionColumn({ section, tasks, listConfig, todayISOValue, onRowClick, onRename, onDelete }) {
  const { t } = useTranslation('views');
  const [menuOpen, setMenuOpen] = useState(false);
  const [adderOpen, setAdderOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(section.name);

  const sortableIds = useMemo(() => tasks.map((t) => `section-${section.id}::${t.id}`), [section.id, tasks]);

  const handleRenameSubmit = async (event) => {
    event?.preventDefault?.();
    const next = String(draftName || '').trim();
    if (!next || next === section.name) {
      setEditing(false);
      setDraftName(section.name);
      return;
    }
    try {
      await onRename?.(section.id, next);
    } catch {
      setDraftName(section.name);
    }
    setEditing(false);
  };

  return (
    <div className="flex w-[320px] shrink-0 flex-col rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="relative mb-3 flex items-center justify-between gap-2">
        {editing ? (
          <form onSubmit={handleRenameSubmit} className="flex-1">
            <input
              autoFocus
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={handleRenameSubmit}
              onKeyDown={(e) => { if (e.key === 'Escape') { setEditing(false); setDraftName(section.name); } }}
              className="w-full rounded border border-primary-200 bg-white px-2 py-1 text-sm font-semibold text-slate-800 focus:border-primary-400 focus:outline-none"
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={() => { setEditing(true); setDraftName(section.name); }}
            className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-0.5 text-start transition-colors hover:bg-white"
          >
            <span className="truncate text-sm font-semibold text-slate-800">{section.name}</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-500">
              {tasks.length}
            </span>
          </button>
        )}
        {onRename || onDelete ? (
          <div className="relative">
            <button
              type="button"
              aria-label={t('views:list.sectionOptions')}
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white hover:text-slate-600"
            >
              <MoreIcon />
            </button>
            {menuOpen ? (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
                <SectionColumnHeaderMenu
                  section={section}
                  onRename={() => { setEditing(true); setDraftName(section.name); }}
                  onDelete={() => onDelete?.(section.id)}
                  onClose={() => setMenuOpen(false)}
                />
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                listConfig={listConfig}
                today={todayISOValue}
                onRowClick={onRowClick}
                sortableId={`section-${section.id}::${task.id}`}
              />
            ))}
          </AnimatePresence>
        </div>
      </SortableContext>

      {tasks.length === 0 ? (
        <p className="my-1 px-1 text-xs text-slate-400">{t('views:gantt.noScheduledTasks')}</p>
      ) : null}

      {adderOpen ? (
        <div className="mt-2">
          <QuickAddTaskForm
            defaultDueDate={null}
            projects={listConfig.projectOptions || []}
            onCancel={() => setAdderOpen(false)}
            onSubmit={async (payload) => {
              await listConfig.onInlineAdd?.({ ...payload, section_id: section.id });
              setAdderOpen(false);
            }}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdderOpen(true)}
          className="mt-2 inline-flex h-9 w-full items-center gap-2 rounded-md px-2 text-start text-sm font-medium text-slate-500 transition-colors hover:bg-white hover:text-primary-700"
        >
          <span className="inline-flex h-4 w-4 items-center justify-center text-primary-600">
            <PlusIcon />
          </span>
          <span>{t('views:board.addTask')}</span>
        </button>
      )}
    </div>
  );
}

function AddSectionTile({ onAdd }) {
  const { t } = useTranslation('views');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    const name = draft.trim();
    if (!name) { setError('Name required'); return; }
    setSaving(true);
    setError(null);
    try {
      await onAdd?.(name);
      setDraft('');
      setOpen(false);
    } catch (e) {
      setError(e?.message || 'Could not add section');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-12 w-[280px] shrink-0 items-center justify-center gap-2 self-start rounded-xl border-2 border-dashed border-slate-300 bg-white/50 text-sm font-medium text-slate-500 transition-colors hover:border-primary-300 hover:bg-white hover:text-primary-700"
      >
        <PlusIcon />
        <span>{t('views:list.addSection')}</span>
      </button>
    );
  }

  return (
    <div className="flex w-[280px] shrink-0 flex-col gap-2 self-start rounded-xl border border-primary-200 bg-white p-3 shadow-sm">
      <input
        autoFocus
        type="text"
        value={draft}
        onChange={(e) => { setDraft(e.target.value); if (error) setError(null); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); submit(); }
          if (e.key === 'Escape') { setOpen(false); setDraft(''); setError(null); }
        }}
        placeholder={t('views:list.sectionName')}
        className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none"
      />
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => { setOpen(false); setDraft(''); setError(null); }}
          className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
        >{t('common:actions.cancel')}</button>
        <button
          type="button"
          onClick={submit}
          disabled={saving}
          className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-60"
        >
          {saving ? 'Adding…' : 'Add'}
        </button>
      </div>
    </div>
  );
}

function CelebrationEmptyState({ userName, completedToday }) {
  const { t } = useTranslation('views');
  const firstName = (userName || '').split(' ')[0] || 'there';
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <ButterflyIllustration />
      <p className="mt-6 text-base font-semibold text-slate-800">Enjoy your day, {firstName}.</p>
      {completedToday > 0 ? (
        <p className="mt-1 text-sm text-slate-500">
          Today you completed {completedToday} task{completedToday === 1 ? '' : 's'}
          <br />and reached #NexCRMZero!
        </p>
      ) : null}
    </div>
  );
}

export default function ListView({
  data = [],
  loading = false,
  onRowClick,
  listConfig = {},
  grouping = 'none',
  sorting = 'smart',
}) {
  const { t } = useTranslation('views');
  const { user: authUser } = useAuth();
  const todayISOValue = useMemo(() => todayISO(), []);
  const [collapsedGroups, setCollapsedGroups] = useState({});

  const dateKey = listConfig.dateKey || 'due_date';
  const titleKey = listConfig.titleKey || 'title';
  const statusKey = listConfig.statusKey || 'status';
  const completedStatuses = listConfig.completedStatuses || ['completed', 'closed', 'done'];
  const completedViewMode = Boolean(listConfig.completedView);

  const effectiveConfig = {
    ...listConfig,
    dateKey,
    titleKey,
    statusKey,
    completedStatuses,
  };

  const sections = Array.isArray(listConfig.sections) ? listConfig.sections : [];
  const showSectionStrip =
    !completedViewMode &&
    (!grouping || grouping === 'none') &&
    (sections.length > 0 || typeof listConfig.onAddSection === 'function');

  const scopedRows = useMemo(() => {
    if (completedViewMode) {
      return data.filter((row) => isCompleted(row, completedStatuses, statusKey));
    }
    const active = data.filter((row) => !isCompleted(row, completedStatuses, statusKey));
    if (showSectionStrip) {
      return active.filter((row) => !row.section_id);
    }
    return active;
  }, [data, completedViewMode, completedStatuses, statusKey, showSectionStrip]);

  const sectionTasksMap = useMemo(() => {
    const map = new Map();
    if (completedViewMode || !showSectionStrip) return map;
    for (const section of sections) map.set(section.id, []);
    for (const task of data) {
      if (!task.section_id) continue;
      if (isCompleted(task, completedStatuses, statusKey)) continue;
      const arr = map.get(task.section_id);
      if (arr) arr.push(task);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => {
        const ord = (a.sort_order ?? 0) - (b.sort_order ?? 0);
        if (ord !== 0) return ord;
        return String(a.due_date || '').localeCompare(String(b.due_date || ''));
      });
    }
    return map;
  }, [data, sections, completedViewMode, showSectionStrip, completedStatuses, statusKey]);

  const sortedRows = useMemo(() => {
    if (completedViewMode) {
      return [...scopedRows].sort((a, b) => {
        const ad = String(a?.completed_at || '');
        const bd = String(b?.completed_at || '');
        if (ad === bd) return 0;
        return ad < bd ? 1 : -1; // newest completion first
      });
    }
    return sortRows(scopedRows, sorting, dateKey, statusKey, completedStatuses);
  }, [scopedRows, completedViewMode, sorting, dateKey, statusKey, completedStatuses]);

  const groups = useMemo(() => {
    if (completedViewMode) {
      return buildCompletedGroups(sortedRows, todayISOValue);
    }
    if (grouping && grouping !== 'none') {
      return (
        buildCustomGroups(sortedRows, grouping, effectiveConfig) ||
        buildDateGroups(sortedRows, dateKey, todayISOValue)
      );
    }
    return buildDateGroups(sortedRows, dateKey, todayISOValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedRows, grouping, dateKey, todayISOValue, completedViewMode]);

  const periodView = ['overdue', 'today', 'upcoming'].includes(listConfig.periodView)
    ? listConfig.periodView
    : 'today';
  const showPeriodSwitcher =
    !completedViewMode &&
    (!grouping || grouping === 'none') &&
    typeof listConfig.onPeriodViewChange === 'function';

  const visibleGroups = useMemo(() => {
    if (completedViewMode || !showPeriodSwitcher) return groups;
    if (periodView === 'overdue') return groups.filter((g) => g.id === 'overdue');
    if (periodView === 'today') return groups.filter((g) => g.id === 'today');
    return groups.filter((g) => g.id.startsWith('up-') || g.id === 'undated');
  }, [groups, completedViewMode, showPeriodSwitcher, periodView]);

  const periodHeading = periodView === 'overdue' ? 'Overdue' : periodView === 'upcoming' ? 'Upcoming' : 'Today';
  const headingTitle = completedViewMode
    ? (listConfig.completedHeading || 'Completed tasks')
    : (showPeriodSwitcher ? periodHeading : (listConfig.heading || 'Today'));
  const totalCount = showPeriodSwitcher && !completedViewMode
    ? visibleGroups.reduce((sum, g) => sum + g.items.length, 0)
    : sortedRows.length;

  const cyclePeriod = (direction) => {
    const order = ['overdue', 'today', 'upcoming'];
    const idx = order.indexOf(periodView);
    const next = order[idx + direction];
    if (next) listConfig.onPeriodViewChange?.(next);
  };

  const completedTodayCount = useMemo(() => {
    return data.filter((task) => {
      if (!completedStatuses.includes(task?.[statusKey])) return false;
      const updated = String(task?.updated_at || '');
      return updated.startsWith(todayISOValue);
    }).length;
  }, [data, completedStatuses, statusKey, todayISOValue]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const [activeDragTask, setActiveDragTask] = useState(null);

  const handleDragStart = (event) => {
    const taskData = event.active?.data?.current?.task;
    setActiveDragTask(taskData || null);
  };

  const parseGroupAndTaskFromId = (id) => {
    const str = String(id || '');
    const sep = str.indexOf('::');
    if (sep < 0) return { groupId: null, taskId: null };
    return { groupId: str.slice(0, sep), taskId: Number(str.slice(sep + 2)) };
  };

  const handleDragEnd = (event) => {
    setActiveDragTask(null);
    const { active, over } = event;
    if (!active || !over) return;
    if (active.id === over.id) return;

    const fromInfo = parseGroupAndTaskFromId(active.id);
    const toInfo = parseGroupAndTaskFromId(over.id);
    if (!fromInfo.taskId || !toInfo.groupId) return;

    if (fromInfo.groupId === toInfo.groupId) {
      // Reorder within the same group
      const group = groups.find((g) => g.id === fromInfo.groupId);
      if (!group) return;
      const ids = group.items
        .filter((task) => !isCompleted(task, completedStatuses, statusKey))
        .map((task) => task.id);
      const oldIndex = ids.indexOf(fromInfo.taskId);
      const newIndex = ids.indexOf(toInfo.taskId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;
      const reordered = arrayMove(ids, oldIndex, newIndex);
      listConfig.onReorderTasks?.(reordered);
    } else {
      // Moved between date groups → update due_date
      const toGroup = groups.find((g) => g.id === toInfo.groupId);
      if (!toGroup) return;
      // Only date groups have a due_date semantic (overdue / today / up-YYYY-MM-DD / undated).
      const isDateGroup = ['overdue', 'today', 'undated'].includes(toGroup.id) || toGroup.id.startsWith('up-');
      if (!isDateGroup) return;
      const nextDate = toGroup.id === 'undated' ? null : toGroup.dueDate;
      listConfig.onMoveTaskToDate?.(fromInfo.taskId, nextDate);
    }
  };

  if (loading) {
    return <ListSkeleton heading={headingTitle} />;
  }

  // When the section strip is active we always render the strip — even with
  // zero inbox tasks and zero sections — so the user can still hit + Add
  // section. The page-level empty state only takes over in completed view or
  // when the strip is disabled (e.g. custom grouping in List Settings).
  const isAllEmpty = !showSectionStrip && totalCount === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1 pb-8">
      <div className="w-full max-w-5xl">
        <header className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {showPeriodSwitcher ? (
                <button
                  type="button"
                  onClick={() => cyclePeriod(-1)}
                  disabled={periodView === 'overdue'}
                  aria-label={t('views:list.previousPeriod')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
              ) : null}
              <h1 className="text-3xl font-bold tracking-normal text-slate-900">{headingTitle}</h1>
              {showPeriodSwitcher ? (
                <button
                  type="button"
                  onClick={() => cyclePeriod(1)}
                  disabled={periodView === 'upcoming'}
                  aria-label={t('views:list.nextPeriod')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              ) : null}
            </div>
            {completedViewMode ? (
              <div className="flex items-center gap-3">
                {totalCount > 0 && typeof listConfig.onBulkDeleteCompleted === 'function' ? (
                  <button
                    type="button"
                    onClick={() => listConfig.onBulkDeleteCompleted()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 hover:border-red-300"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M16 7V4a1 1 0 00-1-1H9a1 1 0 00-1 1v3" />
                    </svg>{t('projects:tasks.deleteAll')}</button>
                ) : null}
                {listConfig.onCompletedViewChange ? (
                  <button
                    type="button"
                    onClick={() => listConfig.onCompletedViewChange(false)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:text-primary-800"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </svg>{t('projects:tasks.backToActive')}</button>
                ) : null}
              </div>
            ) : null}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500">
            <CheckCircleIcon className="h-4 w-4 text-slate-400" />
            <span>
              {totalCount.toLocaleString()} {totalCount === 1 ? 'task' : 'tasks'}
            </span>
          </p>
        </header>
      </div>

      {isAllEmpty && completedViewMode ? (
        <div className="flex flex-1 items-center justify-center px-4">
          <div className="w-full max-w-md rounded-lg border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
            <p className="text-base font-semibold text-slate-700">{t('projects:tasks.noArchived')}</p>
            <p className="mt-1 text-sm text-slate-500">Completing a task archives it — finished tasks land here grouped by when you finished them.</p>
          </div>
        </div>
      ) : isAllEmpty && showPeriodSwitcher && periodView === 'overdue' ? (
        <div className="flex flex-1 items-center justify-center px-4">
          <div className="w-full max-w-md rounded-lg border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
            <p className="text-base font-semibold text-slate-700">Nothing overdue {'\u{1F389}'}</p>
            <p className="mt-1 text-sm text-slate-500">{t('projects:tasks.caughtUp')}</p>
          </div>
        </div>
      ) : isAllEmpty && showPeriodSwitcher && periodView === 'upcoming' ? (
        <div className="flex flex-1 items-center justify-center px-4">
          <div className="w-full max-w-md rounded-lg border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
            <p className="text-base font-semibold text-slate-700">{t('projects:tasks.nothingScheduled')}</p>
            <p className="mt-1 text-sm text-slate-500">{t('projects:tasks.futureHint')}</p>
          </div>
        </div>
      ) : isAllEmpty ? (
        <div className="flex flex-1 items-center justify-center px-4">
          <CelebrationEmptyState
            userName={authUser?.name}
            completedToday={completedTodayCount}
          />
        </div>
      ) : showSectionStrip ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveDragTask(null)}
        >
          <div className="flex items-start gap-4 overflow-x-auto pb-4 pe-4">
            <div className="w-[360px] shrink-0 space-y-4">
              {visibleGroups.map((group) => (
                <GroupSection
                  key={group.id}
                  group={group}
                  collapsed={Boolean(collapsedGroups[group.id])}
                  onToggle={() => setCollapsedGroups((current) => ({
                    ...current,
                    [group.id]: !current[group.id],
                  }))}
                  todayISOValue={todayISOValue}
                  listConfig={effectiveConfig}
                  onRowClick={onRowClick}
                  projects={listConfig.projectOptions || []}
                />
              ))}
              {visibleGroups.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-sm font-medium text-slate-400">{t('views:list.nothingHere')}</div>
              ) : null}
            </div>

            {sections.map((section) => (
              <SectionColumn
                key={section.id}
                section={section}
                tasks={sectionTasksMap.get(section.id) || []}
                listConfig={effectiveConfig}
                todayISOValue={todayISOValue}
                onRowClick={onRowClick}
                onRename={listConfig.onRenameSection}
                onDelete={listConfig.onDeleteSection}
              />
            ))}

            {typeof listConfig.onAddSection === 'function' ? (
              <AddSectionTile onAdd={listConfig.onAddSection} />
            ) : null}
          </div>

          <DragOverlay>
            {activeDragTask ? (
              <div className="rounded-lg border border-slate-300 bg-white px-3 py-3 shadow-2xl ring-2 ring-primary-200">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {activeDragTask.title || 'Untitled'}
                </p>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="w-full max-w-5xl">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveDragTask(null)}
          >
            <div className="space-y-4">
              {visibleGroups.map((group) => (
                <GroupSection
                  key={group.id}
                  group={group}
                  collapsed={Boolean(collapsedGroups[group.id])}
                  onToggle={() => setCollapsedGroups((current) => ({
                    ...current,
                    [group.id]: !current[group.id],
                  }))}
                  todayISOValue={todayISOValue}
                  listConfig={effectiveConfig}
                  onRowClick={onRowClick}
                  projects={listConfig.projectOptions || []}
                />
              ))}
            </div>
            <DragOverlay>
              {activeDragTask ? (
                <div className="rounded-lg border border-slate-300 bg-white px-3 py-3 shadow-2xl ring-2 ring-primary-200">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {activeDragTask.title || 'Untitled'}
                  </p>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      )}
    </div>
  );
}
