import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FloatingPopover from '../ui/FloatingPopover';

const menuItemClass =
  'flex w-full items-center gap-2 px-3 py-2 text-start text-sm text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100';

export default function TableColumnMenu({
  columnLabel,
  columnKey,
  onSort,
  onRemove,
  onAddColumn,
  onFreeze,
  isFrozen = false,
  onViewInsights,
  onFilter,
  onMoveLeft,
  onMoveRight,
}) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);

  return (
    <div className="inline-flex">
      <button
        ref={buttonRef}
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((current) => !current);
        }}
        className="ms-1 rounded p-0.5 text-slate-400 opacity-0 transition-opacity hover:text-slate-600 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 group-hover:opacity-100"
        aria-label={t('table.columnMenuFor', { label: columnLabel })}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        className="w-48 rounded-lg border border-slate-200 bg-white py-1 shadow-xl"
        group="records-table-columns"
      >
        <div>
          <div className="border-b border-slate-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {columnLabel}
          </div>

          <button
            type="button"
            onClick={() => {
              onSort?.(columnKey, 'asc');
              setOpen(false);
            }}
            className={menuItemClass}
          >
            <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
            </svg>
            {t('table.sortAscending')}
          </button>

          <button
            type="button"
            onClick={() => {
              onSort?.(columnKey, 'desc');
              setOpen(false);
            }}
            className={menuItemClass}
          >
            <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h9m5-4v12m0 0l-4-4m4 4l4-4" />
            </svg>
            {t('table.sortDescending')}
          </button>

          <div className="my-1 border-t border-slate-100" />

          <button
            type="button"
            onClick={() => {
              onFilter?.(columnKey);
              setOpen(false);
            }}
            className={menuItemClass}
          >
            <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18l-7 8v5l-4 3v-8L3 4z" />
            </svg>
            {t('table.filterByColumn')}
          </button>

          <button
            type="button"
            onClick={() => {
              onRemove?.(columnKey);
              setOpen(false);
            }}
            className={menuItemClass}
          >
            <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3l18 18M10.6 10.6A2 2 0 0012 14a2 2 0 001.4-3.4M9.88 4.24A9.12 9.12 0 0112 4c5 0 9 5 9 8a9.77 9.77 0 01-2.12 3.8M6.1 6.1C4.2 7.35 3 9.4 3 12c0 3 4 8 9 8a8.8 8.8 0 004.1-1" />
            </svg>
            {t('table.hideColumn')}
          </button>

          <button
            type="button"
            onClick={() => {
              onMoveLeft?.(columnKey);
              setOpen(false);
            }}
            className={menuItemClass}
          >
            <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 17l-5-5m0 0l5-5m-5 5h12" />
            </svg>
            {t('table.moveColumnLeft')}
          </button>

          <button
            type="button"
            onClick={() => {
              onMoveRight?.(columnKey);
              setOpen(false);
            }}
            className={menuItemClass}
          >
            <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
            {t('table.moveColumnRight')}
          </button>

          <div className="my-1 border-t border-slate-100" />

          <button
            type="button"
            onClick={() => {
              onFreeze?.(columnKey);
              setOpen(false);
            }}
            className={menuItemClass}
          >
            {isFrozen ? (
              <svg className="h-4 w-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
              </svg>
            ) : (
              <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            )}
            {isFrozen ? t('table.unfreezeColumn') : t('table.freezeColumn')}
          </button>

          <button
            type="button"
            onClick={() => {
              onViewInsights?.(columnKey);
              setOpen(false);
            }}
            className={menuItemClass}
          >
            <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 19V5m0 14h16M8 16V9m4 7V7m4 9v-4" />
            </svg>
            {t('table.viewColumnInsights')}
          </button>

          <div className="my-1 border-t border-slate-100" />

          <button
            type="button"
            onClick={() => {
              onAddColumn?.();
              setOpen(false);
            }}
            className={menuItemClass}
          >
            <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            {t('table.addColumn')}
          </button>
        </div>
      </FloatingPopover>
    </div>
  );
}
