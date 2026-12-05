import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FloatingPopover from './FloatingPopover';

const SEARCH_THRESHOLD = 8;

export default function Select({
  label,
  id,
  name,
  options = [],
  value,
  onChange,
  error,
  className = '',
  required = false,
  disabled = false,
  placeholder,
  searchable = 'auto',
  creatable = false,
  ...rest
}) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(-1);
  const buttonRef = useRef(null);
  const searchInputRef = useRef(null);
  const listRef = useRef(null);

  const showSearch =
    searchable === true || (searchable === 'auto' && options.length >= SEARCH_THRESHOLD);

  const currentValue = value ?? '';
  const selectedOption = useMemo(
    () => options.find((o) => String(o.value) === String(currentValue)),
    [options, currentValue]
  );

  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();
  // Underscore/slash-insensitive matching so IANA-style values like
  // "America/Los_Angeles" are found by typing "los angeles".
  const matchNorm = (s) => String(s ?? '').toLowerCase().replace(/[_/]+/g, ' ');
  const queryNorm = matchNorm(trimmedQuery);
  const filteredOptions = useMemo(() => {
    if (!showSearch || !queryNorm) return options;
    // Also match an optional `keywords` field so e.g. an airport code finds a timezone.
    return options.filter((o) => matchNorm(`${o.label ?? ''} ${o.value ?? ''} ${o.keywords ?? ''}`).includes(queryNorm));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, queryNorm, showSearch]);

  // Creatable: when the typed query doesn't match an existing option, offer it
  // as a custom value the user can commit (type-your-own combobox behavior).
  const hasExactMatch = useMemo(
    () => options.some(
      (o) => String(o.label ?? '').toLowerCase() === normalizedQuery
        || String(o.value ?? '').toLowerCase() === normalizedQuery
    ),
    [options, normalizedQuery]
  );
  const displayOptions = useMemo(() => {
    if (creatable && trimmedQuery && !hasExactMatch) {
      return [...filteredOptions, { value: trimmedQuery, label: t('select.useCustom', { value: trimmedQuery }), __create: true }];
    }
    return filteredOptions;
  }, [creatable, trimmedQuery, hasExactMatch, filteredOptions]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIdx(-1);
      return;
    }
    const selIdx = displayOptions.findIndex(
      (o) => String(o.value) === String(currentValue)
    );
    setActiveIdx(selIdx >= 0 ? selIdx : 0);
    if (showSearch) {
      const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setActiveIdx((idx) => {
      if (displayOptions.length === 0) return -1;
      if (idx < 0 || idx >= displayOptions.length) return 0;
      return idx;
    });
  }, [displayOptions.length, open]);

  useEffect(() => {
    if (!open || activeIdx < 0 || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-opt-idx="${activeIdx}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIdx, open]);

  const emitChange = (nextValue) => {
    const fieldName = name ?? id;
    const syntheticEvent = {
      target: { name: fieldName, value: nextValue, type: 'select-one' },
      currentTarget: { name: fieldName, value: nextValue, type: 'select-one' },
    };
    onChange?.(syntheticEvent);
  };

  const handleSelect = (opt) => {
    if (!opt || opt.disabled) return;
    emitChange(opt.value);
    setOpen(false);
    requestAnimationFrame(() => buttonRef.current?.focus());
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIdx((i) => Math.min((i < 0 ? -1 : i) + 1, displayOptions.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIdx((i) => Math.max((i <= 0 ? 0 : i) - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const opt = displayOptions[activeIdx];
      if (opt) handleSelect(opt);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIdx(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIdx(Math.max(displayOptions.length - 1, 0));
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      requestAnimationFrame(() => buttonRef.current?.focus());
    }
  };

  const handleButtonKeyDown = (event) => {
    if (disabled) return;
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen(true);
    }
  };

  const hasCurrentValue = currentValue !== '' && currentValue != null;
  const isPlaceholder = selectedOption
    ? (selectedOption.value === '' || selectedOption.value == null)
    : !hasCurrentValue;
  // Show the raw value when it isn't one of the options (custom/creatable value) —
  // but not while the option list is still empty (relations load lazily): a
  // preselected owner id used to read as "2" until the member list arrived.
  const showRawValue = hasCurrentValue && (creatable || options.length > 0);
  const triggerText = selectedOption?.label
    ?? (showRawValue ? String(currentValue) : (placeholder ?? t('select.placeholder')));

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-700">
          {label}
          {required && <span className="ms-0.5 text-red-500">*</span>}
        </label>
      )}
      <button
        ref={buttonRef}
        type="button"
        id={id}
        name={name}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleButtonKeyDown}
        className={`flex h-11 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-start text-base shadow-sm transition-colors focus:outline-none focus:ring-2 md:h-9 md:text-sm ${
          disabled ? 'cursor-not-allowed bg-slate-50 opacity-70' : 'hover:border-slate-300'
        } ${
          error
            ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
            : 'border-slate-200 focus:border-primary-400 focus:ring-primary-100'
        }`}
        {...rest}
      >
        <span className={`truncate ${isPlaceholder ? 'text-slate-400' : 'text-slate-900'}`}>
          {triggerText}
        </span>
        <svg
          className="h-4 w-4 shrink-0 text-slate-400"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={2}
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
        </svg>
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        matchTriggerWidth
        minWidth={180}
        zIndex={110}
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex flex-col" onKeyDown={handleKeyDown}>
          {showSearch && (
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <svg
                  className="pointer-events-none absolute start-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m21 21-4.35-4.35M10 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z"
                  />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('select.searchPlaceholder')}
                  className="w-full rounded-md border border-slate-200 bg-white py-2.5 ps-8 pe-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 md:py-1.5 md:text-sm"
                />
              </div>
            </div>
          )}
          <ul
            ref={listRef}
            className="max-h-60 overflow-auto py-1"
            role="listbox"
          >
            {displayOptions.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-400">{t('select.noResults')}</li>
            ) : (
              displayOptions.map((opt, idx) => {
                const isSelected = String(opt.value) === String(currentValue);
                const isActive = idx === activeIdx;
                return (
                  <li key={`${opt.value}-${idx}`}>
                    <button
                      type="button"
                      data-opt-idx={idx}
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => handleSelect(opt)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-start text-base transition-colors md:py-1.5 md:text-sm ${
                        opt.disabled
                          ? 'cursor-not-allowed text-slate-300'
                          : 'text-slate-700'
                      } ${isActive && !opt.disabled ? 'bg-primary-50 text-primary-700' : ''} ${
                        isSelected ? 'font-semibold text-primary-700' : ''
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && (
                        <svg
                          className="h-4 w-4 shrink-0 text-primary-600"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={3}
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </FloatingPopover>
    </div>
  );
}
