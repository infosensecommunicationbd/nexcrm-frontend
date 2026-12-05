import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Select from '../../ui/Select';
import Tooltip from '../../ui/Tooltip';
import { CopyButton } from './CopyButton';

const editInputClass = 'flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';

/**
 * Inline-editable field: click the value to edit, Enter/✓ commits, Esc/✕ cancels.
 * `onSave(value)` is awaited; a thrown error surfaces inline. A no-op edit (value
 * unchanged) closes silently without calling onSave.
 *
 * Shared across all CRM record detail pages. Merges the richest local variants:
 *  - `copyable`, `extraIcon`, `hideEmpty`, `validator` (from the Contact page)
 *  - `display(value)` render-prop for custom read-mode rendering (from the Deal page)
 */
export default function InlineField({
  label,
  value,
  onSave,
  type = 'text',
  options,
  copyable,
  validator,
  placeholder,
  hideEmpty,
  extraIcon,
  display,
  emptyActionable = true,
  labelHint,
  readOnly = false,
}) {
  const { t } = useTranslation('records');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  const [err, setErr] = useState('');
  const inputRef = useRef(null);

  useEffect(() => { setDraft(value ?? ''); }, [value]);
  useEffect(() => {
    if (editing && inputRef.current) inputRef.current.focus();
  }, [editing]);

  const cancel = () => { setDraft(value ?? ''); setErr(''); setEditing(false); };
  const commit = async (next = draft) => {
    if (validator) {
      const e = validator(next);
      if (e) { setErr(e); return; }
    }
    if ((next || '') === (value || '')) { setEditing(false); return; }
    try {
      await onSave?.(next);
      setErr('');
      setEditing(false);
    } catch (_) {
      setErr(t('fields.couldNotSave'));
    }
  };

  // Ensure a "clear to none" row exists so a dropdown value can be unset.
  const selectOptions = useMemo(() => {
    if (!options) return [];
    return options.some((o) => o.value === '') ? options : [{ value: '', label: '—' }, ...options];
  }, [options]);

  if (!editing && !value && hideEmpty) return null;

  const readValue = () => {
    if (display) return display(value);
    if (!value) {
      // An empty, editable field reads as a subtle call-to-action rather than a
      // muted "--", so it's clear the field can be filled in by clicking.
      if (emptyActionable && !readOnly) {
        return <span className="text-primary-600/80">{placeholder || t('fields.addLabel', { label: String(label || '').toLowerCase() })}</span>;
      }
      return <span className="text-slate-400">{placeholder || '--'}</span>;
    }
    if (options) return options.find((o) => o.value === value)?.label || value;
    return value;
  };

  return (
    <div className="group">
      <p className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
        {labelHint ? (
          <Tooltip title={labelHint}>
            <span className="inline-flex cursor-help text-slate-300 hover:text-slate-500" aria-label={labelHint}>
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </Tooltip>
        ) : null}
      </p>
      {editing ? (
        <div className="flex items-center gap-1.5">
          {options ? (
            // Choosing an option saves immediately; ✕ backs out.
            <Select
              className="flex-1"
              options={selectOptions}
              value={draft}
              onChange={(e) => { setDraft(e.target.value); commit(e.target.value); }}
              searchable="auto"
              placeholder="—"
            />
          ) : type === 'textarea' ? (
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') cancel(); }}
              rows={3}
              className={`${editInputClass} py-2`}
              placeholder={placeholder}
            />
          ) : (
            <input
              ref={inputRef}
              type={type}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') cancel();
                if (e.key === 'Enter') commit();
              }}
              className={editInputClass}
              placeholder={placeholder}
            />
          )}
          {!options && (
            <Tooltip title={t('common:actions.save')}>
              <button type="button" onClick={() => commit()} className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-600 transition-colors hover:bg-emerald-100">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
              </button>
            </Tooltip>
          )}
          <Tooltip title={t('common:actions.cancel')}>
            <button type="button" onClick={cancel} className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:bg-slate-100">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </Tooltip>
        </div>
      ) : readOnly ? (
        <div className="flex items-center gap-1 -ms-1">
          <Tooltip title={value || ''} disabled={!value}>
            <span
              className={`flex-1 text-start text-sm font-medium text-slate-800 rounded px-1 py-0.5 ${type === 'textarea' ? 'whitespace-pre-wrap break-words' : 'break-words md:truncate'}`}
            >
              {readValue()}
            </span>
          </Tooltip>
          {copyable && value ? <CopyButton value={value} label={t('fields.copyLabel', { label: String(label || '').toLowerCase() })} /> : null}
          {extraIcon}
        </div>
      ) : (
        <div className="flex items-center gap-1 -ms-1">
          <Tooltip title={value || t('fields.clickToEdit')}>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className={`flex-1 cursor-pointer text-start text-sm font-medium text-slate-800 rounded px-1 py-0.5 hover:bg-slate-50 ${type === 'textarea' ? 'whitespace-pre-wrap break-words' : 'break-words md:truncate'}`}
            >
              {readValue()}
            </button>
          </Tooltip>
          {copyable && value ? <CopyButton value={value} label={t('fields.copyLabel', { label: String(label || '').toLowerCase() })} /> : null}
          {extraIcon}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="shrink-0 -m-1 p-2 opacity-100 text-slate-400 hover:text-primary-600 transition-opacity md:m-0 md:p-0 md:opacity-40 md:group-hover:opacity-100"
            aria-label={t('common:actions.edit')}
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </button>
        </div>
      )}
      {err && <p className="mt-1 text-[11px] text-rose-600">{err}</p>}
    </div>
  );
}
