import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useConfirm } from '../ui/ConfirmDialog';
import { usePrompt } from '../ui/PromptDialog';
import FloatingPopover from '../ui/FloatingPopover';
import { VIEW_TYPE_OPTIONS } from './constants';
import Tooltip from '../ui/Tooltip';

function ViewIcon({ type }) {
  if (type === 'board') {
    return (
      <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 4h6M9 20h6M4 9h16M4 15h16" />
      </svg>
    );
  }

  if (type === 'report') {
    return (
      <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 19h16M7 16V8m5 8V4m5 12v-6" />
      </svg>
    );
  }

  if (type === 'calendar') {
    return (
      <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3v4m8-4v4M5 11h14M5 7h14M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    );
  }

  return (
    <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
    </svg>
  );
}

function BackIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
    </svg>
  );
}

// Steps: 'menu' -> 'name' -> 'type' (for create new)
//        'menu' -> 'save-name' (for save current)
const STEP_MENU = 'menu';
const STEP_NAME = 'name';
const STEP_TYPE = 'type';
const STEP_SAVE_NAME = 'save-name';

export default function CreateViewMenu({
  allowedViewTypes = null,
  onCreateView,
  onAddView,
  onSaveView,
  savedViews = [],
  activeViewId = 'default',
  onSelectView,
  onDeleteView,
  onRenameView,
}) {
  const { t } = useTranslation('records');
  // Only offer view types this list actually supports — otherwise creating one
  // (e.g. a board on a table-only list) silently falls back to the table view.
  const viewTypeOptions = allowedViewTypes && allowedViewTypes.length > 0
    ? VIEW_TYPE_OPTIONS.filter((option) => allowedViewTypes.includes(option.id))
    : VIEW_TYPE_OPTIONS;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(STEP_MENU);
  const [viewName, setViewName] = useState('');
  const buttonRef = useRef(null);
  const inputRef = useRef(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [prompt, PromptDialogEl] = usePrompt();

  const reset = useCallback(() => {
    setStep(STEP_MENU);
    setViewName('');
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
    reset();
  }, [reset]);

  const handleToggle = useCallback(() => {
    setOpen((current) => {
      if (current) reset();
      return !current;
    });
  }, [reset]);

  const handleDelete = async (event, view) => {
    event.stopPropagation();
    const ok = await confirm({
      title: t('views.deleteView'),
      message: t('views.deleteViewConfirm', { name: view.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    onDeleteView?.(view.id);
  };

  const handleRename = async (event, view) => {
    event.stopPropagation();
    const next = await prompt({
      title: t('views.renameView'),
      label: t('views.viewName'),
      placeholder: t('views.viewNamePlaceholder'),
      defaultValue: view.name,
      confirmLabel: t('views.rename'),
      validate: (value) => (value ? null : t('views.nameRequired')),
    });
    if (!next || next === view.name) return;
    onRenameView?.(view.id, next);
  };

  const handleCreateNewClick = () => {
    setViewName('');
    setStep(STEP_NAME);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleSaveCurrentClick = () => {
    setViewName('');
    setStep(STEP_SAVE_NAME);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleNameNext = () => {
    if (!viewName.trim()) return;
    setStep(STEP_TYPE);
  };

  const handleTypeSelect = (typeId) => {
    onCreateView?.(typeId, viewName.trim());
    handleClose();
  };

  const handleSaveConfirm = () => {
    if (!viewName.trim()) return;
    onSaveView?.(viewName.trim());
    handleClose();
  };

  const renderMenu = () => (
    <div>
      <button
        type="button"
        onClick={handleCreateNewClick}
        className="block w-full px-4 py-3 text-start text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100"
      >
        {t('views.createNewView')}
      </button>
      <div className="border-t border-slate-100" />
      <button
        type="button"
        onClick={handleSaveCurrentClick}
        className="block w-full px-4 py-3 text-start text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100"
      >
        {t('views.saveCurrentView')}
      </button>

      {savedViews.length > 0 ? (
        <>
          <div className="border-t border-slate-100 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {t('views.savedViews')}
          </div>
          <div className="max-h-56 overflow-auto py-1">
            {savedViews.map((view) => {
              const isActive = view.id === activeViewId;
              return (
                <div
                  key={view.id}
                  className={`group/view flex items-center gap-1 px-2 py-1 ${
                    isActive ? 'bg-primary-50' : ''
                  }`}
                >
                  <Tooltip title={view.name}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectView?.(view.id);
                        handleClose();
                      }}
                      className={`min-w-0 flex-1 truncate rounded-md px-2 py-1 text-left text-sm transition-colors hover:bg-white focus-visible:outline-none ${
                        isActive ? 'text-primary-700' : 'text-slate-700'
                      }`}
                    >
                      {view.name}
                    </button>
                  </Tooltip>
                  {onRenameView && (
                    <Tooltip title={t('views.renameView')}>
                      <button
                        type="button"
                        onClick={(e) => handleRename(e, view)}
                        className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-700 group-hover/view:opacity-100"
                        aria-label={t('views.renameView')}
                      >
                        <PencilIcon />
                      </button>
                    </Tooltip>
                  )}
                  {onDeleteView && (
                    <Tooltip title={t('views.deleteView')}>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, view)}
                        className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover/view:opacity-100"
                        aria-label={t('views.deleteView')}
                      >
                        <TrashIcon />
                      </button>
                    </Tooltip>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );

  const renderNameStep = () => (
    <div className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          aria-label={t('common:actions.back')}
        >
          <BackIcon />
        </button>
        <span className="text-sm font-semibold text-slate-700">{t('views.nameYourView')}</span>
      </div>
      <input
        ref={inputRef}
        type="text"
        value={viewName}
        onChange={(e) => setViewName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') handleNameNext();
          if (e.key === 'Escape') handleClose();
        }}
        placeholder={t('views.enterViewName')}
        className="mb-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder-slate-400 outline-none transition-colors focus:border-primary-300 focus:ring-2 focus:ring-primary-100"
        autoFocus
      />
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleClose}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
        >
          {t('common:actions.cancel')}
        </button>
        <button
          type="button"
          onClick={handleNameNext}
          disabled={!viewName.trim()}
          className="rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('common:actions.next')}
        </button>
      </div>
    </div>
  );

  const renderTypeStep = () => (
    <div className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setStep(STEP_NAME)}
          className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          aria-label={t('common:actions.back')}
        >
          <BackIcon />
        </button>
        <span className="text-sm font-semibold text-slate-700">{t('views.chooseViewType')}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {viewTypeOptions.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => handleTypeSelect(option.id)}
            className="flex min-h-[3rem] w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
          >
            <ViewIcon type={option.id} />
            <span>{option.labelKey ? t(option.labelKey) : option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  const renderSaveNameStep = () => (
    <div className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          aria-label={t('common:actions.back')}
        >
          <BackIcon />
        </button>
        <span className="text-sm font-semibold text-slate-700">{t('views.saveCurrentView')}</span>
      </div>
      <input
        ref={inputRef}
        type="text"
        value={viewName}
        onChange={(e) => setViewName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') handleSaveConfirm();
          if (e.key === 'Escape') handleClose();
        }}
        placeholder={t('views.enterViewName')}
        className="mb-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder-slate-400 outline-none transition-colors focus:border-primary-300 focus:ring-2 focus:ring-primary-100"
        autoFocus
      />
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleClose}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
        >
          {t('common:actions.cancel')}
        </button>
        <button
          type="button"
          onClick={handleSaveConfirm}
          disabled={!viewName.trim()}
          className="rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('common:actions.save')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="shrink-0">
      <Tooltip title={t('views.createNewView')} description={t('views.createNewViewDesc')} disabled={open}>
        <button
          ref={buttonRef}
          type="button"
          onClick={handleToggle}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 transition-colors hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
          aria-label={t('views.createNewViewLabel')}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v14m-7-7h14" />
          </svg>
        </button>
      </Tooltip>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={handleClose}
        placement="bottom-start"
        className="w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        group="records-toolbar"
      >
        {step === STEP_MENU && renderMenu()}
        {step === STEP_NAME && renderNameStep()}
        {step === STEP_TYPE && renderTypeStep()}
        {step === STEP_SAVE_NAME && renderSaveNameStep()}
      </FloatingPopover>
      <ConfirmDialogEl />
      <PromptDialogEl />
    </div>
  );
}
