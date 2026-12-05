import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LABELS } from '../../constants/labels';
import { created } from '../../constants/messages';
import { TASK_PRIORITY_OPTIONS } from '../../constants/crmOptions';
import { getErrorMessage } from '../../utils/apiError';
import { formatCurrency } from '../../utils/formatters';
import { useToast } from '../ui/Toast';
import LoadingState from '../ui/LoadingState';
import taskService from '../../services/taskService';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Checkbox from '../ui/Checkbox';
import { useConfirm } from '../ui/ConfirmDialog';
import Input from '../ui/Input';
import Modal from '../ui/Modal';
import OverlayPortal from '../ui/OverlayPortal';
import Select from '../ui/Select';
import Textarea from '../ui/Textarea';
import Tooltip from '../ui/Tooltip';
import UserAvatar from '../ui/UserAvatar';
import DealBoardCard from './DealBoardCard';
import RecordBoardCard from './RecordBoardCard';
import ContactBoardCard from './ContactBoardCard';
import TaskBoardCard from './TaskBoardCard';

const COLOR_CLASSES = {
  blue: 'border-primary-200 bg-primary-50 text-primary-800',
  green: 'border-green-200 bg-green-50 text-green-800',
  yellow: 'border-amber-200 bg-amber-50 text-amber-800',
  red: 'border-red-200 bg-red-50 text-red-800',
  gray: 'border-slate-200 bg-slate-100 text-slate-700',
};

const STAGE_PROBABILITIES = {
  discovery: 10,
  proposal: 20,
  negotiation: 40,
  won: 100,
  lost: 0,
};

const STAGE_DOT_CLASSES = {
  blue: 'bg-primary-500',
  green: 'bg-green-500',
  yellow: 'bg-amber-500',
  red: 'bg-red-500',
  gray: 'bg-slate-400',
};

function getConfiguredProbability(stageValue) {
  try {
    const stored = JSON.parse(localStorage.getItem('nexcrm_deal_stage_probabilities') || '{}');
    const value = stored?.[stageValue];
    if (Number.isFinite(Number(value))) return Number(value);
  } catch {
    // ignore invalid local settings
  }
  return STAGE_PROBABILITIES[stageValue] ?? 0;
}

function initials(name) {
  return String(name || '?')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function UserLine({ user }) {
  const { t } = useTranslation('views');
  if (!user) {
    return (
      <span className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-400">--</span>
        <span className="text-sm text-slate-500">{t('projects:tasks.unassigned')}</span>
      </span>
    );
  }

  return (
    <span className="flex items-center gap-2">
      <UserAvatar user={user} size={28} />
      <span className="text-sm font-medium text-slate-700">{user.name}</span>
    </span>
  );
}

function formatBoardDate(value) {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
}

function DealPreviewPanel({ deal, stageColor = 'gray', stageLabel, onClose, onOpenRecord, onNavigateRelated }) {
  const { t } = useTranslation('views');
  if (!deal) return null;
  const priority = String(deal.priority || '').toLowerCase();
  const priorityColor = { urgent: 'red', critical: 'red', high: 'yellow', medium: 'yellow', low: 'green' }[priority] || 'gray';
  const notesPreview = (deal.description || '').slice(0, 200);

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[85]">
        <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} aria-hidden="true" />
        <aside className="absolute end-0 top-0 flex h-full max-h-[100dvh] w-full max-w-[400px] flex-col border-s border-slate-200 bg-white shadow-2xl">
          <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
            <div className="min-w-0">
              <h2 className="truncate text-xl font-bold text-slate-900">{deal.title}</h2>
              <div className="mt-2 flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${STAGE_DOT_CLASSES[stageColor] || STAGE_DOT_CLASSES.gray}`} />
                <Badge color={stageColor}>{stageLabel || deal.stage}</Badge>
              </div>
            </div>
            <button type="button" onClick={onClose} className="text-slate-400 transition-colors hover:text-slate-600" aria-label={t('views:cards.closePreview')}>
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
            <div>
              <p className="text-xs font-medium uppercase text-slate-400">{t('views:cards.dealValue')}</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{formatCurrency(deal.value || 0)}</p>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs font-medium uppercase text-slate-400">{t('views:cards.closeDate')}</p>
                <p className="mt-1 text-slate-700">{formatBoardDate(deal.close_date || deal.expected_close_date)}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase text-slate-400">{t('views:cards.pipeline')}</p>
                <p className="mt-1 text-slate-700">{deal.pipeline || '--'}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-slate-400">{t('views:cards.assignedAgent')}</p>
              <div className="mt-2"><UserLine user={deal.assignee} /></div>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500">Contact</span>
                {deal.contact ? (
                  <button type="button" onClick={() => onNavigateRelated?.('contact', deal.contact)} className="font-medium text-primary-700 hover:underline">
                    {deal.contact.full_name || deal.contact.email}
                  </button>
                ) : <span className="text-slate-400">--</span>}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500">{t('projects:fields.company')}</span>
                {deal.company ? (
                  <button type="button" onClick={() => onNavigateRelated?.('company', deal.company)} className="font-medium text-primary-700 hover:underline">
                    {deal.company.name}
                  </button>
                ) : <span className="text-slate-400">--</span>}
              </div>
            </div>
            {priority ? <Badge color={priorityColor}>{priority.replace(/\b\w/g, (letter) => letter.toUpperCase())}</Badge> : null}
            <div>
              <p className="text-xs font-medium uppercase text-slate-400">{t('views:cards.notesPreview')}</p>
              <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                {notesPreview || 'No notes available.'}{deal.description && deal.description.length > 200 ? '...' : ''}
              </p>
            </div>
          </div>

          <div className="shrink-0 border-t border-slate-200 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
            <Button className="w-full" onClick={onOpenRecord}>{t('views:cards.openFullRecord')}</Button>
          </div>
        </aside>
      </div>
    </OverlayPortal>
  );
}

function ColumnHeaderMenu({ onRename, onDelete }) {
  const { t } = useTranslation('views');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((current) => !current);
        }}
        aria-label={t('views:board.columnOptions')}
        className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/70 text-slate-700 transition-colors hover:bg-white"
      >
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v.01M12 12v.01M12 19v.01" />
        </svg>
      </button>
      {open ? (
        <div className="absolute end-0 top-7 z-30 w-36 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {onRename ? (
            <button
              type="button"
              className="block w-full px-3 py-2 text-start text-sm text-slate-700 hover:bg-slate-50"
              onClick={(event) => {
                event.stopPropagation();
                setOpen(false);
                onRename();
              }}
            >{t('projects:tree.rename')}</button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              className="block w-full px-3 py-2 text-start text-sm text-red-600 hover:bg-red-50"
              onClick={(event) => {
                event.stopPropagation();
                setOpen(false);
                onDelete();
              }}
            >{t('common:actions.delete')}</button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function AddSectionTile({ onAdd }) {
  const { t } = useTranslation('views');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const commit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setOpen(false);
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onAdd?.(trimmed);
      setName('');
      setOpen(false);
    } catch (err) {
      setError(err?.message || 'Failed to create section');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <div className="shrink-0 self-start w-64">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white text-sm font-medium text-slate-500 transition-colors hover:border-primary-400 hover:bg-primary-50 hover:text-primary-700"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>{t('views:list.addSection')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="shrink-0 self-start w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <input
        ref={inputRef}
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          if (error) setError('');
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          if (event.key === 'Escape') {
            setName('');
            setError('');
            setOpen(false);
          }
        }}
        placeholder={t('views:list.sectionName')}
        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-800 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-200"
      />
      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
      <div className="mt-2 flex justify-end gap-2">
        <button
          type="button"
          className="rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
          onClick={() => {
            setName('');
            setError('');
            setOpen(false);
          }}
          disabled={saving}
        >{t('common:actions.cancel')}</button>
        <button
          type="button"
          className="rounded-md bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
          onClick={commit}
          disabled={saving}
        >
          {saving ? 'Saving…' : 'Add'}
        </button>
      </div>
    </div>
  );
}

function RenameColumnInput({ defaultValue, onSubmit, onCancel }) {
  const { t } = useTranslation('views');
  const [value, setValue] = useState(defaultValue || '');
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const commit = async () => {
    const trimmed = value.trim();
    if (!trimmed || trimmed === defaultValue) {
      onCancel?.();
      return;
    }
    try {
      await onSubmit?.(trimmed);
    } catch {
      // upstream surfaces error
    }
  };

  return (
    <input
      ref={inputRef}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
        if (event.key === 'Escape') onCancel?.();
      }}
      onBlur={commit}
      onClick={(event) => event.stopPropagation()}
      className="w-full rounded-md border border-slate-300 bg-white px-2 py-0.5 text-sm font-semibold text-slate-800 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-200"
    />
  );
}

export default function BoardView({
  data = [],
  stages = [],
  stageKey = 'stage',
  cardTitle = 'title',
  cardSubtitle,
  cardBadge,
  badgeColors = {},
  showColumnCount = true,
  onCardClick,
  onCardEdit,
  onCardEmail,
  onCardFollowUp,
  onAddCardToStage,
  onRelatedRecordClick,
  onMoveCard,
  loading = false,
  cardType = '',
  columnSummaryLabel = 'records',
  onAddColumn,
  onRenameColumn,
  onDeleteColumn,
  unmanagedStageValues = [],
  hideColumnSummary = false,
  selectable = false,
  selectedRows = [],
  onSelectionChange,
  cardRows,
  cardMeta,
  cardAvatar,
  flatBoard = true,
}) {
  const { t } = useTranslation('views');
  const scrollRef = useRef(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const toggleSelect = (id) => onSelectionChange?.(
    selectedRows.includes(id) ? selectedRows.filter((x) => x !== id) : [...selectedRows, id]
  );
  // HubSpot-style flat column chrome (rounded headers, thin collapsed strips,
  // pale column bodies). On for every board by default; a page can opt out via
  // boardConfig.flatBoard:false.
  const useChevron = flatBoard;
  const [draggingCardId, setDraggingCardId] = useState(null);
  const [hoverStage, setHoverStage] = useState('');
  const [pendingCardId, setPendingCardId] = useState(null);
  const [moveError, setMoveError] = useState('');
  const [localMoves, setLocalMoves] = useState({});
  const collapseStorageKey = `nexcrm_board_collapsed_${cardType || stageKey}`;
  const [collapsedStages, setCollapsedStages] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(collapseStorageKey) || '{}');
    } catch {
      return {};
    }
  });
  const [previewDeal, setPreviewDeal] = useState(null);
  const [emailDeal, setEmailDeal] = useState(null);
  const [taskDeal, setTaskDeal] = useState(null);
  const [taskForm, setTaskForm] = useState({ title: '', due_date: '', priority: 'medium' });
  const [taskError, setTaskError] = useState('');
  const [savingTask, setSavingTask] = useState(false);
  const [renamingStage, setRenamingStage] = useState(null);

  useEffect(() => {
    setLocalMoves({});
  }, [stageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(collapseStorageKey, JSON.stringify(collapsedStages));
    } catch {
      // ignore storage failures
    }
  }, [collapseStorageKey, collapsedStages]);

  const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
  const resolveStageValue = (item) => {
    if (localMoves[item.id] !== undefined) return localMoves[item.id];
    const raw = item?.[stageKey];
    if (raw == null || raw === '') return '__unassigned__';
    if (typeof raw === 'object') return String(raw.id ?? raw.value ?? raw.name ?? '');
    if (typeof raw === 'string' && ISO_DATETIME.test(raw)) return raw.slice(0, 10);
    return String(raw);
  };

  const grouped = useMemo(() => {
    const nextGrouped = {};
    stages.forEach((stage) => {
      nextGrouped[stage.value] = [];
    });

    data.forEach((item) => {
      const stageValue = resolveStageValue(item);
      if (nextGrouped[stageValue]) {
        nextGrouped[stageValue].push(item);
      } else if (stages[0]) {
        nextGrouped[stages[0].value].push(item);
      }
    });

    return nextGrouped;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, stageKey, stages, localMoves]);

  const columnSummaries = useMemo(() => {
    const summaries = {};
    stages.forEach((stage) => {
      const items = grouped[stage.value] || [];
      const totalAmount = items.reduce((sum, item) => sum + Number(item.value || 0), 0);
      const probability = getConfiguredProbability(stage.value);
      summaries[stage.value] = {
        totalAmount,
        probability,
        weightedAmount: totalAmount * (probability / 100),
      };
    });
    return summaries;
  }, [grouped, stages]);

  if (loading) {
    return <LoadingState message={t('common:actions.loading')} className="py-16" spinnerClassName="h-8 w-8" />;
  }

  // Drag is only meaningful when the page supplied a persistence handler.
  // Without one, a drop would fake a stage change on screen (optimistic
  // localMoves) that nothing ever saves or reverts — e.g. dragging an invoice
  // to "Paid" on a board whose statuses are payment-derived.
  const canDrag = typeof onMoveCard === 'function';

  const handleBoardDragOver = (event) => {
    if (!draggingCardId || !scrollRef.current) {
      return;
    }

    const rect = scrollRef.current.getBoundingClientRect();
    const edgeThreshold = 80;
    const step = 24;

    if (event.clientX < rect.left + edgeThreshold) {
      scrollRef.current.scrollLeft -= step;
    } else if (event.clientX > rect.right - edgeThreshold) {
      scrollRef.current.scrollLeft += step;
    }
  };

  const handleDrop = async (event, stageValue) => {
    event.preventDefault();

    if (!draggingCardId) {
      return;
    }

    const item = data.find((entry) => entry.id === draggingCardId);
    if (!item) {
      return;
    }

    const previousStage = resolveStageValue(item);
    setHoverStage('');

    // No persistence handler → never apply an optimistic move (it would lie until
    // the next refetch). canDrag already blocks drag start; this is the backstop.
    if (previousStage === stageValue || typeof onMoveCard !== 'function') {
      setDraggingCardId(null);
      return;
    }

    setLocalMoves((prev) => ({ ...prev, [item.id]: stageValue }));
    setMoveError('');

    if (typeof onMoveCard === 'function') {
      setPendingCardId(item.id);
      try {
        await onMoveCard(item, stageValue, previousStage);
        // Success: drop the optimistic override so the real (parent-updated) data
        // becomes the source of truth. Otherwise a later out-of-band change to this
        // record's stage (inline edit, silent refresh) would be masked by localMoves.
        setLocalMoves((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      } catch (error) {
        setMoveError(error?.message || 'Unable to move this record right now.');
        setLocalMoves((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      } finally {
        setPendingCardId(null);
      }
    }

    setDraggingCardId(null);
  };

  const openTaskModal = (deal) => {
    setTaskDeal(deal);
    setTaskForm({ title: `Follow up: ${deal.title}`, due_date: '', priority: 'medium' });
    setTaskError('');
  };

  const saveTask = async () => {
    if (!taskForm.title.trim()) {
      setTaskError('Task title is required');
      return;
    }
    try {
      setSavingTask(true);
      await taskService.create({
        title: taskForm.title,
        priority: taskForm.priority,
        due_date: taskForm.due_date || null,
        assigned_to: taskDeal?.assigned_to || null,
        // Link the task to the deal's contact/company so it shows on their
        // Tasks tabs and counts in the CRM overview's due tasks.
        contact_id: taskDeal?.contact_id || taskDeal?.contact?.id || null,
        company_id: taskDeal?.company_id || taskDeal?.company?.id || null,
        description: `Linked deal: ${taskDeal?.title || ''}`,
      });
      toast.success(created('Task'));
      setTaskDeal(null);
    } catch (error) {
      setTaskError(getErrorMessage(error, { action: 'create', entity: 'task' }));
    } finally {
      setSavingTask(false);
    }
  };

  return (
    <div className="min-w-0 space-y-3">
      {moveError ? (
        <div className="border-b border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {moveError}
        </div>
      ) : null}

      <div className="relative min-w-0">
      {/* Columns scroll horizontally INSIDE this container so the page itself
          never scrolls sideways on a phone. */}
      <div ref={scrollRef} className={`nexcrm-board-scrollbar min-w-0 max-w-full overflow-x-auto overscroll-x-contain pb-4 ${useChevron ? 'nexcrm-deal-chevron-board' : ''}`} onDragOver={handleBoardDragOver}>
        <div className={`flex min-w-max items-stretch gap-3 px-3 py-3 sm:gap-4 sm:px-4 sm:py-4 ${useChevron ? 'nexcrm-deal-chevron-row' : ''}`}>
          {stages.map((stage, stageIndex) => {
            const items = grouped[stage.value] || [];
            const columnClasses = COLOR_CLASSES[badgeColors[stage.value]] || COLOR_CLASSES.gray;
            const headerClasses = useChevron ? 'border-slate-200 bg-white text-slate-800' : columnClasses;
            const stageColor = badgeColors[stage.value] || 'gray';
            const isActiveDropZone = hoverStage === stage.value && draggingCardId;
            const isCollapsed = collapsedStages[stage.value];
            const summary = columnSummaries[stage.value] || { totalAmount: 0, probability: 0, weightedAmount: 0 };
            const chevronHeaderClasses = useChevron
              ? [
                  'nexcrm-deal-chevron-header',
                  stageIndex === 0 ? 'nexcrm-deal-chevron-header-first' : '',
                  stageIndex === stages.length - 1 ? 'nexcrm-deal-chevron-header-last' : '',
                ].filter(Boolean).join(' ')
              : '';
            const chevronHeaderStyle = useChevron ? { zIndex: stageIndex + 1 } : undefined;

            if (isCollapsed) {
              return (
                <div key={stage.value} className={`shrink-0 ${useChevron ? 'nexcrm-deal-collapsed-column' : 'w-14'}`}>
                  <div
                    className={
                      useChevron
                        ? `group nexcrm-deal-chevron-header-collapsed ${chevronHeaderClasses}`
                        : `group flex h-[34rem] flex-col items-center justify-between rounded-xl border px-2 py-3 ${headerClasses} ${chevronHeaderClasses}`
                    }
                    style={chevronHeaderStyle}
                  >
                    <button
                      type="button"
                      onClick={() => setCollapsedStages((current) => ({ ...current, [stage.value]: false }))}
                      className={`rounded-md p-1 transition-colors ${useChevron ? 'nexcrm-board-collapsed-expand' : 'bg-white/80 text-slate-700 opacity-0 transition-opacity hover:bg-white group-hover:opacity-100'}`}
                      aria-label={`Expand ${stage.label}`}
                    >
                      <svg className="h-4 w-4 rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="m15 19-7-7 7-7" />
                      </svg>
                    </button>
                    <div className={useChevron ? 'nexcrm-deal-collapsed-label-wrap' : 'flex min-h-0 flex-1 items-center justify-center'}>
                      <span className={useChevron ? 'nexcrm-board-collapsed-label' : 'rotate-180 whitespace-nowrap text-sm font-semibold [writing-mode:vertical-rl]'}>
                        {stage.label}
                      </span>
                    </div>
                    <span className={useChevron ? 'nexcrm-board-collapsed-count' : 'rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold text-slate-700'}>
                      {items.length}
                    </span>
                  </div>
                </div>
              );
            }

            return (
              // Below `sm` a column fills most of the phone screen so cards stay
              // readable; the fixed desktop widths are unchanged from `sm` up.
              <div key={stage.value} className={`flex shrink-0 flex-col ${useChevron ? 'w-[86vw] max-w-[300px] sm:w-[280px] sm:max-w-none' : 'w-[86vw] max-w-[320px] sm:w-80 sm:max-w-none'}`}>
                <div
                  className={
                    useChevron
                      ? `group shrink-0 nexcrm-deal-chevron-header-expanded ${chevronHeaderClasses}`
                      : `group flex shrink-0 items-center justify-between rounded-xl border px-3 py-1.5 ${headerClasses} ${chevronHeaderClasses}`
                  }
                  style={useChevron ? { ...chevronHeaderStyle, display: 'flex', alignItems: 'center', justifyContent: 'space-between' } : chevronHeaderStyle}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-1">
                    {renamingStage === stage.value && onRenameColumn ? (
                      <RenameColumnInput
                        defaultValue={stage.label}
                        onSubmit={async (next) => {
                          await onRenameColumn(stage.value, next);
                          setRenamingStage(null);
                        }}
                        onCancel={() => setRenamingStage(null)}
                      />
                    ) : (
                      <span className="truncate">{stage.label}</span>
                    )}
                    {useChevron && showColumnCount ? (
                      <span className="nexcrm-board-count-badge">
                        {items.length}
                      </span>
                    ) : null}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100">
                      {(() => {
                        const isUnmanaged = unmanagedStageValues.includes(stage.value);
                        const canRename = onRenameColumn && !isUnmanaged;
                        const canDelete = onDeleteColumn && !isUnmanaged;
                        if (!canRename && !canDelete) return null;
                        return (
                          <ColumnHeaderMenu
                            onRename={canRename ? () => setRenamingStage(stage.value) : undefined}
                            onDelete={canDelete ? async () => {
                              const ok = await confirm({
                                title: 'Delete Section',
                                message: t('views:board.deleteSectionMessage', { name: stage.label }),
                                confirmLabel: t('common:actions.delete'),
                                variant: 'danger',
                              });
                              if (!ok) return;
                              onDeleteColumn(stage.value);
                            } : undefined}
                          />
                        );
                      })()}
                      {onAddCardToStage ? (
                        <Tooltip title={`Add ${cardType || 'record'} to this stage`}>
                          <button
                            type="button"
                            onClick={() => onAddCardToStage(stage.value)}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors ${useChevron ? 'text-slate-400 hover:bg-slate-200 hover:text-slate-700' : 'bg-white/70 text-slate-700 hover:bg-white'}`}
                            aria-label={`Add ${cardType || 'record'} to ${stage.label}`}
                          >
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m7-7H5" />
                            </svg>
                          </button>
                        </Tooltip>
                      ) : null}
                    </div>
                    <Tooltip title={t('views:board.collapseColumn')}>
                      <button
                        type="button"
                        onClick={() => setCollapsedStages((current) => ({ ...current, [stage.value]: true }))}
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors ${useChevron ? 'nexcrm-board-header-collapse' : 'bg-white/70 text-slate-700 hover:bg-white'}`}
                        aria-label={`Collapse ${stage.label}`}
                      >
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="m15 19-7-7 7-7" />
                        </svg>
                      </button>
                    </Tooltip>
                    {!useChevron && showColumnCount ? (
                      <span className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {items.length}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div
                  onDragOver={(event) => {
                    if (!canDrag) {
                      return;
                    }

                    event.preventDefault();
                    setHoverStage(stage.value);
                  }}
                  onDragLeave={() => {
                    if (hoverStage === stage.value) {
                      setHoverStage('');
                    }
                  }}
                  onDrop={(event) => handleDrop(event, stage.value)}
                  className={`mt-1.5 flex min-h-[28rem] flex-1 flex-col rounded-xl border border-slate-200 bg-slate-50 transition-colors ${useChevron ? 'nexcrm-deal-column-body' : ''} ${
                    isActiveDropZone ? 'bg-primary-50 ring-2 ring-inset ring-primary-200' : ''
                  }`}
                >
                  <div className={`space-y-3 p-3 ${useChevron ? 'nexcrm-deal-column-scroll' : ''}`}>
                    {items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-4 py-8 text-center text-xs text-slate-400">{t('views:board.dropHere')}</div>
                    ) : null}

                    {items.map((item) => {
                      const title = cardTitle
                        ? (typeof cardTitle === 'function' ? cardTitle(item) : item[cardTitle])
                        : '';
                      const subtitle = cardSubtitle
                        ? typeof cardSubtitle === 'function'
                          ? cardSubtitle(item)
                          : item[cardSubtitle]
                        : '';
                      const dragProps = {
                        draggable: canDrag,
                        onDragStart: (event) => {
                          if (!canDrag) return;
                          event.dataTransfer.effectAllowed = 'move';
                          setDraggingCardId(item.id);
                          setMoveError('');
                        },
                        onDragEnd: () => {
                          setDraggingCardId(null);
                          setHoverStage('');
                        },
                        onClick: () => {
                          if (!draggingCardId) onCardClick?.(item);
                        },
                        onKeyDown: (event) => {
                          if ((event.key === 'Enter' || event.key === ' ') && !draggingCardId) {
                            event.preventDefault();
                            onCardClick?.(item);
                          }
                        },
                        tabIndex: 0,
                        'aria-grabbed': draggingCardId === item.id,
                      };

                      return (
                        <motion.div
                          key={item.id}
                          layout
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.18 } }}
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          {...dragProps}
                          className={`group/select relative rounded-md ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 ${selectedRows.includes(item.id) ? 'ring-2 ring-primary-300' : ''}`}
                        >
                          {selectable ? (
                            <div
                              className={`absolute end-2 top-2 z-10 transition-opacity duration-150 md:group-hover/select:opacity-100 md:group-focus-within/select:opacity-100 ${selectedRows.includes(item.id) ? 'opacity-100' : 'opacity-100 md:opacity-0'}`}
                              onMouseDown={(event) => event.stopPropagation()}
                              onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') event.stopPropagation(); }}
                            >
                              <Checkbox
                                checked={selectedRows.includes(item.id)}
                                onChange={() => toggleSelect(item.id)}
                                aria-label={t('views:board.selectCard')}
                                className="shadow-sm"
                              />
                            </div>
                          ) : null}
                          {cardType === 'deal' ? (
                            <DealBoardCard
                              deal={item}
                              title={title}
                              stageColor={stageColor}
                              pending={pendingCardId === item.id}
                              onOpen={() => onCardClick?.(item)}
                              onPreview={() => setPreviewDeal({ deal: item, stageColor, stageLabel: stage.label })}
                              onAddTask={() => openTaskModal(item)}
                              onEmail={() => setEmailDeal(item)}
                              onEdit={() => onCardEdit?.(item)}
                            />
                          ) : cardType === 'contact' ? (
                            <ContactBoardCard
                              contact={item}
                              title={title}
                              pending={pendingCardId === item.id}
                              onOpen={() => onCardClick?.(item)}
                              onEmail={onCardEmail ? () => onCardEmail(item) : undefined}
                              onFollowUp={onCardFollowUp ? () => onCardFollowUp(item) : undefined}
                              onEdit={onCardEdit ? () => onCardEdit(item) : undefined}
                              onCompanyClick={(company) => onRelatedRecordClick?.('company', company)}
                            />
                          ) : cardType === 'task' ? (
                            <TaskBoardCard
                              task={item}
                              title={title}
                              pending={pendingCardId === item.id}
                              onOpen={() => onCardClick?.(item)}
                              onEdit={onCardEdit ? () => onCardEdit(item) : undefined}
                            />
                          ) : (
                            <RecordBoardCard
                              item={item}
                              title={title}
                              subtitle={subtitle}
                              avatar={cardAvatar ? cardAvatar(item) : undefined}
                              badge={cardBadge ? (typeof cardBadge === 'function' ? cardBadge(item) : null) : null}
                              rows={cardRows ? cardRows(item) : null}
                              meta={cardMeta ? cardMeta(item) : null}
                              pending={pendingCardId === item.id}
                              onOpen={() => onCardClick?.(item)}
                              onEdit={onCardEdit ? () => onCardEdit(item) : undefined}
                              onEmail={onCardEmail ? () => onCardEmail(item) : undefined}
                              onFollowUp={onCardFollowUp ? () => onCardFollowUp(item) : undefined}
                            />
                          )}
                        </motion.div>
                      );
                    })}

                    {onAddCardToStage ? (
                      <button
                        type="button"
                        onClick={() => onAddCardToStage(stage.value)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-200 px-3 py-2 text-sm font-medium text-slate-500 transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
                      >
                        <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m7-7H5" />
                        </svg>
                        Add {(cardType || 'record').replace(/^\w/, (c) => c.toUpperCase())}
                      </button>
                    ) : null}
                  </div>

                  {hideColumnSummary ? null : cardType === 'deal' ? (
                    <div className="mt-auto leading-5 nexcrm-deal-column-footer">
                      <p><span className="font-semibold text-slate-700">{formatCurrency(summary.totalAmount)}</span> | Total amount</p>
                      <p className="flex items-center gap-1">
                        <span className="font-semibold text-slate-700">{formatCurrency(summary.weightedAmount)} ({summary.probability}%)</span>
                        <span>| Weighted amount</span>
                        <Tooltip title={t('views:cards.weightedAmount')} description="Weighted amount = Total amount x Stage probability percentage">
                          <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-slate-300 text-[9px] font-bold text-slate-600">i</span>
                        </Tooltip>
                      </p>
                    </div>
                  ) : (
                    // Non-deal boards have no money total — show a record count instead.
                    <div className={`mt-auto ${useChevron ? 'nexcrm-deal-column-footer' : 'border-t border-slate-200 bg-slate-100/95 px-3 py-2 text-[11px] text-slate-500'}`}>
                      <span className="font-semibold text-slate-700">{items.length}</span> {columnSummaryLabel}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {onAddColumn ? <AddSectionTile onAdd={onAddColumn} /> : null}
        </div>
      </div>
      </div>

      <DealPreviewPanel
        deal={previewDeal?.deal}
        stageColor={previewDeal?.stageColor}
        stageLabel={previewDeal?.stageLabel}
        onClose={() => setPreviewDeal(null)}
        onOpenRecord={() => {
          const next = previewDeal?.deal;
          setPreviewDeal(null);
          if (next) onCardClick?.(next);
        }}
        onNavigateRelated={(type, record) => {
          setPreviewDeal(null);
          onRelatedRecordClick?.(type, record);
        }}
      />

      <Modal
        isOpen={!!taskDeal}
        onClose={() => setTaskDeal(null)}
        title={t('views:list.addTask')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setTaskDeal(null)}>{t('common:actions.cancel')}</Button>
            <Button onClick={saveTask} disabled={savingTask}>{savingTask ? t('common:actions.loading') : 'Save Task'}</Button>
          </div>
        }
      >
        {taskError ? <p className="mb-4 text-sm text-red-600">{taskError}</p> : null}
        <div className="space-y-4">
          <Input label={t('views:quickAdd.taskTitle')} id="board-task-title" value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} />
          <Input label="Due Date" id="board-task-due" type="date" value={taskForm.due_date} onChange={(event) => setTaskForm({ ...taskForm, due_date: event.target.value })} />
          <Select
            label="Priority"
            id="board-task-priority"
            value={taskForm.priority}
            onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value })}
            options={TASK_PRIORITY_OPTIONS}
          />
          <Input label={t('views:cards.linkedDeal')} id="board-task-deal" value={taskDeal?.title || ''} readOnly />
        </div>
      </Modal>

      <Modal
        isOpen={!!emailDeal}
        onClose={() => setEmailDeal(null)}
        title="Send Email"
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setEmailDeal(null)}>{t('common:actions.cancel')}</Button>
            <Button onClick={() => setEmailDeal(null)}>Send</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input label="To" id="board-email-to" value={emailDeal?.contact?.email || ''} readOnly />
          <Input label="Subject" id="board-email-subject" defaultValue={emailDeal ? `Regarding ${emailDeal.title}` : ''} />
          <Textarea label="Message" id="board-email-message" rows={6} />
        </div>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
}
