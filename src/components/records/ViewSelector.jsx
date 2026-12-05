import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useConfirm } from '../ui/ConfirmDialog';
import { usePrompt } from '../ui/PromptDialog';
import FloatingPopover from '../ui/FloatingPopover';
import Tooltip from '../ui/Tooltip';

function DotsIcon() {
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
      <circle cx="12" cy="6" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="12" cy="18" r="1.5" />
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

export default function ViewSelector({
  label,
  totalCount = 0,
  savedViews = [],
  activeViewId = 'default',
  onSelectView,
  onCreateView,
  onAddView,
  onSaveView,
  onDeleteView,
  onRenameView,
}) {
  const { t } = useTranslation('records');
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [prompt, PromptDialogEl] = usePrompt();

  const activeView = useMemo(
    () => savedViews.find((view) => view.id === activeViewId),
    [activeViewId, savedViews]
  );

  const viewLabel = activeView?.name || label;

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

  return (
    <div className="min-w-0">
      <Tooltip title={viewLabel} disabled={open}>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="group inline-flex h-10 max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
        >
          <span className="truncate">{viewLabel}</span>
          <span className="inline-flex shrink-0 rounded-full bg-slate-700 px-1.5 py-0.5 text-xs font-bold text-white">
            {totalCount.toLocaleString()}
          </span>
          <span className="inline-flex items-center justify-center text-slate-400 transition-colors group-hover:text-slate-600">
            <DotsIcon />
          </span>
        </button>
      </Tooltip>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        className="w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        group="records-toolbar"
      >
        <div>
          <button
            type="button"
            onClick={() => {
              onCreateView?.();
              setOpen(false);
            }}
            className="block w-full px-4 py-3 text-start text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100"
          >
            {t('views.createNewView')}
          </button>
          <button
            type="button"
            onClick={() => {
              onAddView?.();
              setOpen(false);
            }}
            className="block w-full px-4 py-3 text-start text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100"
          >
            {t('views.addView')}
          </button>
          <div className="border-t border-slate-100" />
          <button
            type="button"
            onClick={() => {
              onSaveView?.();
              setOpen(false);
            }}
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
                            setOpen(false);
                          }}
                          className={`min-w-0 flex-1 truncate rounded-md px-2 py-1 text-start text-sm transition-colors hover:bg-white focus-visible:outline-none ${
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
      </FloatingPopover>
      <ConfirmDialogEl />
      <PromptDialogEl />
    </div>
  );
}
