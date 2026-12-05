import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

function SearchIcon() {
  return (
    <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m21 21-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
  );
}

export default function SearchBar({
  value = '',
  placeholder,
  onChange,
  debounceMs = 250,
  onDebouncedChange,
}) {
  const { t } = useTranslation('records');
  const resolvedPlaceholder = placeholder ?? t('common:actions.search');
  const [draft, setDraft] = useState(value);

  const commitValue = (nextValue) => {
    onChange?.(nextValue);
    onDebouncedChange?.(nextValue);
  };

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (!onDebouncedChange) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      onDebouncedChange(draft);
    }, debounceMs);

    return () => window.clearTimeout(timer);
  }, [draft, debounceMs, onDebouncedChange]);

  return (
    <div className="relative min-w-0 flex-1">
      <div className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 shadow-sm transition-colors focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-100 md:h-8">
        <span aria-hidden="true">
          <SearchIcon />
        </span>
        <input
          type="text"
          value={draft}
          onChange={(event) => {
            const nextValue = event.target.value;
            setDraft(nextValue);
            onChange?.(nextValue);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitValue(draft);
            }

            if (event.key === 'Escape' && draft) {
              event.preventDefault();
              setDraft('');
              commitValue('');
            }
          }}
          placeholder={resolvedPlaceholder}
          aria-label={resolvedPlaceholder}
          className="w-full min-w-0 bg-transparent text-base text-slate-800 placeholder-slate-400 focus:outline-none md:text-sm"
        />
        {draft ? (
          <button
            type="button"
            onClick={() => {
              setDraft('');
              commitValue('');
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
            aria-label={t('toolbar.clearSearch')}
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        ) : null}
      </div>
    </div>
  );
}
