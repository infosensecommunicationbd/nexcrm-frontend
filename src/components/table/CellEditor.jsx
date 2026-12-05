import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/* Inline cell editor body, mounted inside a FloatingPopover by DataTable.
   - text/email: a single input + Save/Cancel (Enter saves, Esc cancels)
   - name:       First + Last inputs + Save/Cancel (returns { first_name, last_name })
   - select:     a searchable option list; clicking an option commits immediately
   On a failed save the popover stays open and shows an inline error. */

const PANEL = 'rounded-lg border border-slate-200 bg-white p-3 shadow-xl';
const INPUT =
  'w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-200 disabled:bg-slate-50';

function CheckIcon() {
  return (
    <svg className="h-3.5 w-3.5 shrink-0 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
    </svg>
  );
}

function Buttons({ saving, onCancel, onSave }) {
  const { t } = useTranslation('common');
  return (
    <div className="mt-2.5 flex justify-end gap-2">
      <button type="button" onClick={onCancel} disabled={saving} className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60">{t('actions.cancel')}</button>
      <button type="button" onClick={onSave} disabled={saving} className="rounded-md bg-primary-600 px-3 py-1 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60">{saving ? t('actions.saving') : t('actions.save')}</button>
    </div>
  );
}

function Title({ children }) {
  return <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{children}</p>;
}

function TextEditor({ type, label, initialValue, saving, error, onCommit, onCancel }) {
  const initial = initialValue == null ? '' : String(initialValue);
  const [val, setVal] = useState(initial);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);

  const commit = () => {
    if (val === initial) { onCancel(); return; }
    onCommit(val);
  };

  return (
    <div className={PANEL} style={{ minWidth: 264 }}>
      <Title>{`Edit ${label}`}</Title>
      <input
        ref={ref}
        type={type}
        value={val}
        disabled={saving}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
        }}
        className={INPUT}
      />
      {error ? <p className="mt-1.5 text-xs text-red-600">{error}</p> : null}
      <Buttons saving={saving} onCancel={onCancel} onSave={commit} />
    </div>
  );
}

function NameEditor({ label, initialValue, saving, error, onCommit, onCancel }) {
  const { t } = useTranslation('common');
  const initFirst = initialValue?.first_name || '';
  const initLast = initialValue?.last_name || '';
  const [first, setFirst] = useState(initFirst);
  const [last, setLast] = useState(initLast);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);

  const commit = () => {
    if (first === initFirst && last === initLast) { onCancel(); return; }
    onCommit({ first_name: first.trim(), last_name: last.trim() });
  };
  const onKey = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
  };

  return (
    <div className={PANEL} style={{ minWidth: 300 }}>
      <Title>{`Edit ${label}`}</Title>
      <div className="flex gap-2">
        <input ref={ref} value={first} disabled={saving} placeholder={t('table.firstName')} onChange={(e) => setFirst(e.target.value)} onKeyDown={onKey} className={INPUT} />
        <input value={last} disabled={saving} placeholder={t('table.lastName')} onChange={(e) => setLast(e.target.value)} onKeyDown={onKey} className={INPUT} />
      </div>
      {error ? <p className="mt-1.5 text-xs text-red-600">{error}</p> : null}
      <Buttons saving={saving} onCancel={onCancel} onSave={commit} />
    </div>
  );
}

function SelectEditor({ options, initialValue, saving, error, onCommit }) {
  const { t } = useTranslation('common');
  const [query, setQuery] = useState('');
  const searchRef = useRef(null);
  const showSearch = options.length >= 8;
  useEffect(() => { if (showSearch) searchRef.current?.focus(); }, [showSearch]);

  const q = query.trim().toLowerCase();
  const filtered = !q ? options : options.filter((o) => `${o.label ?? ''} ${o.value ?? ''}`.toLowerCase().includes(q));

  return (
    <div className={`${PANEL} p-1.5`} style={{ minWidth: 220 }}>
      {showSearch ? (
        <input ref={searchRef} value={query} disabled={saving} placeholder={t('table.searchPlaceholder')} onChange={(e) => setQuery(e.target.value)} className={`${INPUT} mb-1.5`} />
      ) : null}
      <div className="max-h-64 overflow-y-auto">
        {filtered.map((o) => {
          const active = String(o.value) === String(initialValue ?? '');
          return (
            <button
              key={String(o.value)}
              type="button"
              disabled={saving}
              onClick={() => onCommit(o.value)}
              className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-slate-100 disabled:opacity-60 ${active ? 'bg-primary-50 font-semibold text-primary-700' : 'text-slate-700'}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                {o.icon ? <span className="shrink-0">{o.icon}</span> : null}
                <span className="truncate">{o.label}</span>
              </span>
              {active ? <CheckIcon /> : null}
            </button>
          );
        })}
        {filtered.length === 0 ? <p className="px-2.5 py-2 text-xs text-slate-400">{t('table.noMatches')}</p> : null}
      </div>
      {error ? <p className="px-2.5 py-1.5 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}

// Date cell: a native date input (value sliced to YYYY-MM-DD). Kept separate from
// TextEditor because .select() isn't valid on a date input.
function DateEditor({ label, initialValue, saving, error, onCommit, onCancel }) {
  const initial = initialValue ? String(initialValue).slice(0, 10) : '';
  const [val, setVal] = useState(initial);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);

  const commit = () => {
    if (val === initial) { onCancel(); return; }
    onCommit(val || null);
  };

  return (
    <div className={PANEL} style={{ minWidth: 264 }}>
      <Title>{`Edit ${label}`}</Title>
      <input
        ref={ref}
        type="date"
        value={val}
        disabled={saving}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
        }}
        className={INPUT}
      />
      {error ? <p className="mt-1.5 text-xs text-red-600">{error}</p> : null}
      <Buttons saving={saving} onCancel={onCancel} onSave={commit} />
    </div>
  );
}

// Progress cell: a 0-100 slider + number box (5% steps on the slider, any whole
// number typed). Used by the Tasks table; the parent decides whether the cell is
// editable (subtask-driven progress is read-only there).
function ProgressEditor({ label, initialValue, saving, error, onCommit, onCancel }) {
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
  const initial = clamp(initialValue);
  const [val, setVal] = useState(initial);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);

  const commit = () => {
    if (val === initial) { onCancel(); return; }
    onCommit(val);
  };

  return (
    <div className={PANEL} style={{ minWidth: 264 }}>
      <Title>{`Edit ${label}`}</Title>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={val}
          disabled={saving}
          onChange={(e) => setVal(clamp(e.target.value))}
          className="h-1.5 flex-1 cursor-pointer accent-primary-600"
          aria-label={`${label} percent`}
        />
        <div className="flex items-center gap-1">
          <input
            ref={ref}
            type="number"
            min={0}
            max={100}
            value={val}
            disabled={saving}
            onChange={(e) => setVal(clamp(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); commit(); }
              if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
            }}
            className={`${INPUT} w-16 text-right`}
          />
          <span className="text-xs text-slate-500">%</span>
        </div>
      </div>
      <div className="mt-2 flex gap-1">
        {[0, 25, 50, 75, 100].map((p) => (
          <button
            key={p}
            type="button"
            disabled={saving}
            onClick={() => setVal(p)}
            className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${val === p ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
          >
            {p}%
          </button>
        ))}
      </div>
      {error ? <p className="mt-1.5 text-xs text-red-600">{error}</p> : null}
      <Buttons saving={saving} onCancel={onCancel} onSave={commit} />
    </div>
  );
}

// Characters a phone field may contain (kept in step with utils/phone.js and
// the backend App\Rules\PhoneNumber): digits, space, + - . ( ) / and ext/x/#.
const PHONE_KEEP = /[^0-9+\-.()\/#xX\s]/g;

export default function CellEditor({ editType = 'text', label = '', options = [], initialValue, onSave, onCancel }) {
  const { t } = useTranslation('common');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const commit = async (value) => {
    setError('');
    setSaving(true);
    try {
      await onSave(value);
      // On success the parent (DataTable) clears editingCell, unmounting this.
    } catch (e) {
      setError(e?.message || t('table.couldNotSave'));
      setSaving(false);
    }
  };

  if (editType === 'select') {
    return <SelectEditor options={options} initialValue={initialValue} saving={saving} error={error} onCommit={commit} />;
  }
  if (editType === 'date') {
    return <DateEditor label={label} initialValue={initialValue} saving={saving} error={error} onCommit={commit} onCancel={onCancel} />;
  }
  if (editType === 'name') {
    return <NameEditor label={label} initialValue={initialValue} saving={saving} error={error} onCommit={commit} onCancel={onCancel} />;
  }
  if (editType === 'progress' || editType === 'percent') {
    return <ProgressEditor label={label} initialValue={initialValue} saving={saving} error={error} onCommit={commit} onCancel={onCancel} />;
  }
  if (editType === 'tel' || editType === 'phone') {
    // Strip anything that can't be part of a phone number before saving; the
    // backend PhoneNumber rule is the final gate (a 422 shows inline here).
    const commitPhone = (v) => commit(String(v ?? '').replace(PHONE_KEEP, '').replace(/\s{2,}/g, ' ').trim());
    return <TextEditor type="tel" label={label} initialValue={initialValue} saving={saving} error={error} onCommit={commitPhone} onCancel={onCancel} />;
  }
  const inputType = editType === 'email' ? 'email' : editType === 'number' ? 'number' : 'text';
  return (
    <TextEditor
      type={inputType}
      label={label}
      initialValue={initialValue}
      saving={saving}
      error={error}
      onCommit={commit}
      onCancel={onCancel}
    />
  );
}
