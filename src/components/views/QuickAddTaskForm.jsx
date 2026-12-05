import { useTranslation } from 'react-i18next';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import OverlayPortal from '../ui/OverlayPortal';

function CalendarIcon({ className = 'h-3.5 w-3.5' }) {
  const { t } = useTranslation('views');
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  );
}

function FlagIcon({ className = 'h-3.5 w-3.5' }) {
  const { t } = useTranslation('views');
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 21V4m0 0h13l-2 5 2 5H3" />
    </svg>
  );
}

function InboxIcon({ className = 'h-3.5 w-3.5' }) {
  const { t } = useTranslation('views');
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
    </svg>
  );
}

function SendIcon({ className = 'h-4 w-4' }) {
  const { t } = useTranslation('views');
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
    </svg>
  );
}

function CloseIcon({ className = 'h-3 w-3' }) {
  const { t } = useTranslation('views');
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

const PRIORITY_OPTIONS = [
  { value: 'high', label: 'High', dot: 'bg-red-500' },
  { value: 'medium', label: 'Medium', dot: 'bg-amber-500' },
  { value: 'low', label: 'Low', dot: 'bg-emerald-500' },
  { value: 'none', label: 'None', dot: 'bg-slate-400' },
];

function formatChipDate(iso) {
  if (!iso) return 'No date';
  const [year, month, day] = String(iso).slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return iso;
  const today = new Date();
  const todayY = today.getFullYear();
  const todayM = today.getMonth() + 1;
  const todayD = today.getDate();
  if (year === todayY && month === todayM && day === todayD) return 'Today';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[month - 1]}`;
}

function ChipPopover({ open, onClose, children, anchorRef }) {
  const { t } = useTranslation('views');
  const popoverRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!open || !anchorRef?.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    setPos({ top: rect.bottom + 6, left: rect.left });
  }, [open, anchorRef]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (
        popoverRef.current && !popoverRef.current.contains(event.target) &&
        anchorRef?.current && !anchorRef.current.contains(event.target)
      ) {
        onClose();
      }
    };
    const handleScrollOrResize = () => {
      if (!anchorRef?.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + 6, left: rect.left });
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, onClose, anchorRef]);

  if (!open) return null;
  return (
    <OverlayPortal>
      <div
        ref={popoverRef}
        style={{ position: 'fixed', top: pos.top, left: pos.left }}
        className="z-[120] min-w-[200px] rounded-lg border border-slate-200 bg-white p-2 shadow-xl"
      >
        {children}
      </div>
    </OverlayPortal>
  );
}

function DateChipPopover({ value, onChange, onClose }) {
  const { t } = useTranslation('views');
  const [draft, setDraft] = useState(value || '');
  return (
    <div className="space-y-2">
      <p className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Due date</p>
      <input
        type="date"
        value={draft || ''}
        onChange={(event) => setDraft(event.target.value)}
        autoFocus
        className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm text-slate-800 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-200"
      />
      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          className="rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
          onClick={() => { onChange(null); onClose(); }}
        >{t('common:actions.clearAll')}</button>
        <button
          type="button"
          className="rounded-md bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-700"
          onClick={() => { onChange(draft || null); onClose(); }}
        >{t('common:actions.apply')}</button>
      </div>
    </div>
  );
}

export default function QuickAddTaskForm({
  defaultDueDate = null,
  defaultProjectId = '',
  defaultSectionId = null,
  projects = [],
  onCancel,
  onSubmit,
}) {
  const { t } = useTranslation('views');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [priority, setPriority] = useState('none');
  const [projectId, setProjectId] = useState(defaultProjectId || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [datePopoverOpen, setDatePopoverOpen] = useState(false);
  const [priorityPopoverOpen, setPriorityPopoverOpen] = useState(false);
  const [projectPopoverOpen, setProjectPopoverOpen] = useState(false);

  const dateAnchorRef = useRef(null);
  const priorityAnchorRef = useRef(null);
  const projectAnchorRef = useRef(null);
  const titleRef = useRef(null);

  useEffect(() => { titleRef.current?.focus(); }, []);

  const submit = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Title is required.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSubmit?.({
        title: trimmed,
        description: description.trim() || null,
        due_date: dueDate || null,
        priority,
        project_id: projectId ? Number(projectId) : null,
        section_id: defaultSectionId || null,
      });
      setTitle('');
      setDescription('');
    } catch (err) {
      setError(err?.message || 'Failed to add task');
    } finally {
      setSaving(false);
    }
  };

  const projectName = (() => {
    if (!projectId) return 'Inbox';
    const found = projects.find((p) => String(p.id) === String(projectId));
    return found?.name || 'Inbox';
  })();

  const priorityOption = PRIORITY_OPTIONS.find((p) => p.value === priority) || PRIORITY_OPTIONS[PRIORITY_OPTIONS.length - 1];

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm" onClick={(event) => event.stopPropagation()}>
      <input
        ref={titleRef}
        value={title}
        onChange={(event) => { setTitle(event.target.value); if (error) setError(''); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
          if (event.key === 'Escape') onCancel?.();
        }}
        placeholder="Task name"
        className="w-full border-0 bg-transparent px-1 text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-0"
      />
      <input
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
          if (event.key === 'Escape') onCancel?.();
        }}
        placeholder="Description"
        className="mt-1 w-full border-0 bg-transparent px-1 text-sm text-slate-500 placeholder:text-slate-400 focus:outline-none focus:ring-0"
      />

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {/* Date chip */}
        <div className="relative">
          <button
            ref={dateAnchorRef}
            type="button"
            onClick={() => setDatePopoverOpen((current) => !current)}
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors ${
              dueDate
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            <CalendarIcon />
            <span>{formatChipDate(dueDate)}</span>
            {dueDate ? (
              <span
                role="button"
                tabIndex={0}
                onClick={(event) => { event.stopPropagation(); setDueDate(null); }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.stopPropagation();
                    setDueDate(null);
                  }
                }}
                className="ms-1 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-emerald-700 hover:bg-emerald-200"
                aria-label={t('views:list.clearDate')}
              >
                <CloseIcon />
              </span>
            ) : null}
          </button>
          <ChipPopover open={datePopoverOpen} onClose={() => setDatePopoverOpen(false)} anchorRef={dateAnchorRef}>
            <DateChipPopover
              value={dueDate}
              onChange={setDueDate}
              onClose={() => setDatePopoverOpen(false)}
            />
          </ChipPopover>
        </div>

        {/* Priority chip */}
        <div className="relative">
          <button
            ref={priorityAnchorRef}
            type="button"
            onClick={() => setPriorityPopoverOpen((current) => !current)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
          >
            <FlagIcon />
            <span className="inline-flex items-center gap-1">
              <span className={`h-2 w-2 rounded-full ${priorityOption.dot}`} />
              {priorityOption.label}
            </span>
          </button>
          <ChipPopover open={priorityPopoverOpen} onClose={() => setPriorityPopoverOpen(false)} anchorRef={priorityAnchorRef}>
            <div className="flex flex-col">
              {PRIORITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm transition-colors hover:bg-slate-50 ${
                    opt.value === priority ? 'bg-slate-50 font-semibold text-slate-800' : 'text-slate-700'
                  }`}
                  onClick={() => { setPriority(opt.value); setPriorityPopoverOpen(false); }}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${opt.dot}`} />
                  {opt.label}
                </button>
              ))}
            </div>
          </ChipPopover>
        </div>
      </div>

      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
        {/* Project picker on the left */}
        <div className="relative">
          <button
            ref={projectAnchorRef}
            type="button"
            onClick={() => setProjectPopoverOpen((current) => !current)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100"
          >
            <InboxIcon />
            <span>{projectName}</span>
            <svg className="h-3 w-3 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          <ChipPopover open={projectPopoverOpen} onClose={() => setProjectPopoverOpen(false)} anchorRef={projectAnchorRef}>
            <div className="max-h-56 overflow-y-auto">
              <button
                type="button"
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm transition-colors hover:bg-slate-50 ${
                  !projectId ? 'bg-slate-50 font-semibold text-slate-800' : 'text-slate-700'
                }`}
                onClick={() => { setProjectId(''); setProjectPopoverOpen(false); }}
              >
                <InboxIcon className="h-3.5 w-3.5 text-slate-400" />{t('projects:tasks.inbox')}</button>
              {projects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm transition-colors hover:bg-slate-50 ${
                    String(projectId) === String(project.id) ? 'bg-slate-50 font-semibold text-slate-800' : 'text-slate-700'
                  }`}
                  onClick={() => { setProjectId(String(project.id)); setProjectPopoverOpen(false); }}
                >
                  <span className="h-2 w-2 rounded-full bg-primary-400" />
                  <span className="truncate">{project.name}</span>
                </button>
              ))}
            </div>
          </ChipPopover>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100"
            aria-label={t('common:actions.cancel')}
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving || !title.trim()}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-red-500 text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t('views:board.addTask')}
          >
            <SendIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
