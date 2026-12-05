/**
 * ViewTabs — horizontal, one-click switcher for saved views (HubSpot-style).
 *
 * Each saved view becomes a tab with a three-dot context menu offering
 * Rename, Clone, Manage Sharing, and Delete.
 *
 * The "default" (unsaved) view is the first tab and has no context menu.
 */

import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useConfirm } from '../ui/ConfirmDialog';
import { usePrompt } from '../ui/PromptDialog';
import FloatingPopover from '../ui/FloatingPopover';
import Tooltip from '../ui/Tooltip';

const DEFAULT_VIEW_ID = 'default';

function DotsIcon() {
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="5" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="19" r="2" />
    </svg>
  );
}

function MenuItem({ children, onClick, danger = false, disabled = false, title }) {
  const button = (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100 ${
        disabled
          ? 'cursor-not-allowed text-slate-300'
          : danger
            ? 'text-red-600 hover:bg-red-50'
            : 'text-slate-700 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );

  if (!title) return button;
  return <Tooltip title={title}>{button}</Tooltip>;
}

function ViewTabMenu({ view, onRename, onClone, onDelete, onManageSharing }) {
  const { t } = useTranslation('records');
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const isDefault = view.isDefault;
  // Recipients of a shared view can use and clone it, but can't rename, delete,
  // or re-share someone else's view — only the owner manages those.
  const isRecipient = !isDefault && view.isShared === true;

  return (
    <div className="inline-flex">
      <Tooltip title={t('views.viewOptions')} description={t('views.viewOptionsDesc')} disabled={open}>
        <button
          ref={buttonRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((c) => !c);
          }}
          className="me-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
          aria-label={t('views.menuFor', { name: view.name })}
        >
          <DotsIcon />
        </button>
      </Tooltip>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        className="w-44 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-xl"
        group="view-tab-menu"
      >
        <div>
          <MenuItem
            disabled={isDefault || isRecipient}
            title={
              isDefault
                ? t('views.cannotRenameDefault')
                : isRecipient
                  ? t('views.cannotRenameShared')
                  : undefined
            }
            onClick={() => {
              setOpen(false);
              onRename?.(view);
            }}
          >
            <svg className={`h-4 w-4 ${isDefault ? 'text-slate-300' : 'text-slate-400'}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
            </svg>
            {t('views.rename')}
          </MenuItem>

          <MenuItem
            disabled={isDefault}
            title={isDefault ? t('views.cannotCloneDefault') : undefined}
            onClick={() => {
              setOpen(false);
              onClone?.(view);
            }}
          >
            <svg className={`h-4 w-4 ${isDefault ? 'text-slate-300' : 'text-slate-400'}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 0 0-3.375-3.375h-1.5a1.125 1.125 0 0 1-1.125-1.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H9.75" />
            </svg>
            {t('views.clone')}
          </MenuItem>

          <MenuItem
            disabled={isDefault || isRecipient}
            title={
              isDefault
                ? t('views.cannotShareDefault')
                : isRecipient
                  ? t('views.cannotShareShared')
                  : undefined
            }
            onClick={() => {
              setOpen(false);
              onManageSharing?.(view);
            }}
          >
            <svg className={`h-4 w-4 ${isDefault || isRecipient ? 'text-slate-300' : 'text-slate-400'}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0-12.814a2.25 2.25 0 1 0 0-2.186m0 2.186a2.25 2.25 0 1 0 0 2.186m0-2.186c-.18.324-.283.696-.283 1.093s.103.77.283 1.093" />
            </svg>
            {t('views.manageSharing')}
          </MenuItem>

          <div className="my-1 border-t border-slate-100" />

          <MenuItem
            danger
            disabled={isDefault || isRecipient}
            title={
              isDefault
                ? t('views.cannotDeleteDefault')
                : isRecipient
                  ? t('views.cannotDeleteShared')
                  : undefined
            }
            onClick={() => {
              setOpen(false);
              onDelete?.(view);
            }}
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
            </svg>
            {t('common:actions.delete')}
          </MenuItem>
        </div>
      </FloatingPopover>
    </div>
  );
}

export default function ViewTabs({
  savedViews = [],
  activeViewId = DEFAULT_VIEW_ID,
  defaultLabel,
  onSelectView,
  onDeleteView,
  onRenameView,
  onCloneView,
  onManageSharing,
}) {
  const { t } = useTranslation('records');
  const resolvedDefaultLabel = defaultLabel ?? t('settings.all');
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [prompt, PromptDialogEl] = usePrompt();

  const handleDelete = async (view) => {
    const ok = await confirm({
      title: t('views.deleteView'),
      message: t('views.deleteViewConfirm', { name: view.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    onDeleteView?.(view.id);
  };

  const handleRename = async (view) => {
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

  const handleClone = (view) => {
    onCloneView?.(view.id);
  };

  const tabs = [
    { id: DEFAULT_VIEW_ID, name: resolvedDefaultLabel, isDefault: true },
    ...savedViews,
  ];

  return (
    <>
      <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
        {tabs.map((view) => {
          const isActive = view.id === activeViewId;
          return (
            <div
              key={view.id}
              className={`group/tab relative flex h-7 shrink-0 items-center rounded-md border transition-colors ${
                isActive
                  ? 'border-primary-200 bg-primary-50 shadow-sm'
                  : 'border-transparent bg-transparent hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Tooltip
                title={view.isDefault ? resolvedDefaultLabel : view.name}
                description={view.isDefault ? t('views.currentlyViewing', { name: String(resolvedDefaultLabel).toLowerCase() }) : t('views.switchToView')}
              >
                <button
                  type="button"
                  onClick={() => onSelectView?.(view.id)}
                  className={`flex h-full max-w-[180px] items-center gap-1.5 truncate ps-2.5 pe-1 text-xs font-medium focus-visible:outline-none ${
                    isActive ? 'text-primary-700' : 'text-slate-600'
                  }`}
                >
                  <span className="truncate">{view.name}</span>
                  {!view.isDefault && (view.isShared || (view.visibility && view.visibility !== 'private')) ? (
                    <Tooltip
                      title={view.isShared ? (view.ownerName ? t('views.sharedWithYouBy', { name: view.ownerName }) : t('views.sharedWithYou')) : t('views.sharedView')}
                      description={view.isShared ? t('views.sharedRecipientDesc') : t('views.sharedTeammatesDesc')}
                    >
                      <svg className="h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-label={t('views.sharedView')}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z" />
                      </svg>
                    </Tooltip>
                  ) : null}
                </button>
              </Tooltip>
              {!view.isDefault && (
                <ViewTabMenu
                  view={view}
                  onRename={handleRename}
                  onClone={handleClone}
                  onDelete={handleDelete}
                  onManageSharing={onManageSharing}
                />
              )}
            </div>
          );
        })}
      </div>
      <ConfirmDialogEl />
      <PromptDialogEl />
    </>
  );
}
