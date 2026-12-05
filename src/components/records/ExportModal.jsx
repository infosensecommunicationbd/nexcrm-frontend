import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import Checkbox from '../ui/Checkbox';
import OverlayPortal from '../ui/OverlayPortal';

const FORMAT_OPTIONS = [
  { value: 'csv', label: 'CSV' },
  { value: 'xlsx', labelKey: 'export.excel' },
];

const LANGUAGE_OPTIONS = [
  { value: 'en', labelKey: 'export.english' },
  { value: 'es', labelKey: 'export.spanish' },
  { value: 'fr', labelKey: 'export.french' },
];

function buildDefaultState(moduleLabel) {
  return {
    exportName: i18n.t('records:export.defaultName', { name: moduleLabel || i18n.t('records:export.recordsFallback') }),
    format: 'csv',
    language: 'en',
    scope: 'current_view',
    includeAllEmails: false,
    exportCurrentProperties: true,
    exportAllProperties: false,
    includeAssociations: true,
    includeAssociatedRecordNames: true,
    includeAssociatedRecordIds: true,
  };
}

export default function ExportModal({
  isOpen,
  onClose,
  onExport,
  moduleLabel = '',
  totalCount = 0,
}) {
  const { t } = useTranslation('records');
  const defaultState = useMemo(() => buildDefaultState(moduleLabel), [moduleLabel]);
  const [form, setForm] = useState(defaultState);
  const [showCustomize, setShowCustomize] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setForm(defaultState);
      setShowCustomize(true);
    }
  }, [defaultState, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleExport = () => {
    onExport?.({
      name: form.exportName,
      format: form.format,
      language: form.language,
      scope: form.scope,
      includeAllEmails: form.includeAllEmails,
      exportCurrentProperties: form.exportCurrentProperties,
      exportAllProperties: form.exportAllProperties,
      includeAssociations: form.includeAssociations,
      includeAssociatedRecordNames: form.includeAssociatedRecordNames,
      includeAssociatedRecordIds: form.includeAssociatedRecordIds,
    });
    onClose?.();
  };

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[95] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />

        <div role="dialog" aria-modal="true" className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between bg-primary-600 px-6 py-4 text-white">
            <h2 className="text-lg font-semibold">{t('export.title')}</h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md text-white/80 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              aria-label={t('common:actions.cancel')}
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="max-h-[80vh] overflow-y-auto px-6 py-5">
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{t('export.sendTo')}</p>
                    <p className="mt-1 text-sm text-slate-600">
                      {t('export.sendToDesc')}
                    </p>
                  </div>
                  <a href="#" onClick={(event) => event.preventDefault()} className="text-sm font-medium text-primary-600 hover:text-primary-700">
                    {t('export.notGettingEmails')}
                  </a>
                </div>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900">{t('export.prepare')}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {t('export.exporting', { name: moduleLabel || t('export.currentViewFallback'), count: totalCount.toLocaleString() })}
                </p>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">{t('export.exportName')}</label>
                <input
                  type="text"
                  value={form.exportName}
                  onChange={(event) => updateField('exportName', event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">{t('export.fileFormat')}</label>
                  <select
                    value={form.format}
                    onChange={(event) => updateField('format', event.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  >
                    {FORMAT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.labelKey ? t(option.labelKey) : option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">{t('export.language')}</label>
                  <select
                    value={form.language}
                    onChange={(event) => updateField('language', event.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  >
                    {LANGUAGE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.labelKey ? t(option.labelKey) : option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-4 py-3">
                  <p className="text-sm font-semibold text-slate-900">{t('export.scope')}</p>
                  <p className="mt-1 text-sm text-slate-600">{t('export.scopeDesc')}</p>
                </div>

                <div className="space-y-2 p-4">
                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 px-4 py-3 transition-colors hover:bg-slate-50">
                    <input
                      type="radio"
                      checked={form.scope === 'current_view'}
                      onChange={() => updateField('scope', 'current_view')}
                      className="mt-1 h-4 w-4 border-slate-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span>
                      <span className="block text-sm font-medium text-slate-900">{t('export.currentView')}</span>
                      <span className="block text-xs text-slate-500">{t('export.currentViewDesc')}</span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 px-4 py-3 transition-colors hover:bg-slate-50">
                    <input
                      type="radio"
                      checked={form.scope === 'all'}
                      onChange={() => updateField('scope', 'all')}
                      className="mt-1 h-4 w-4 border-slate-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span>
                      <span className="block text-sm font-medium text-slate-900">{t('export.allRecords')}</span>
                      <span className="block text-xs text-slate-500">{t('export.allRecordsDesc')}</span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => setShowCustomize((current) => !current)}
                  className="flex w-full items-center justify-between px-4 py-3 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100"
                >
                  <span className="text-sm font-semibold text-slate-900">{t('export.customize')}</span>
                  <svg className={`h-4 w-4 text-slate-400 transition-transform ${showCustomize ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {showCustomize ? (
                  <div className="space-y-4 border-t border-slate-100 px-4 py-4">
                    <div className="flex items-center gap-3 cursor-pointer" onClick={() => updateField('includeAllEmails', !form.includeAllEmails)}>
                      <Checkbox checked={form.includeAllEmails} onChange={() => updateField('includeAllEmails', !form.includeAllEmails)} />
                      <span className="text-sm text-slate-700">{t('export.includeAllEmails')}</span>
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-medium text-slate-800">{t('export.propertiesIncluded')}</p>
                      <label className="flex items-start gap-3">
                        <input
                          type="radio"
                          checked={form.exportCurrentProperties}
                          onChange={() => {
                            updateField('exportCurrentProperties', true);
                            updateField('exportAllProperties', false);
                          }}
                          className="mt-1 h-4 w-4 border-slate-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span className="text-sm text-slate-700">{t('export.currentProperties')}</span>
                      </label>
                      <label className="flex items-start gap-3">
                        <input
                          type="radio"
                          checked={form.exportAllProperties}
                          onChange={() => {
                            updateField('exportCurrentProperties', false);
                            updateField('exportAllProperties', true);
                          }}
                          className="mt-1 h-4 w-4 border-slate-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span className="text-sm text-slate-700">{t('export.allProperties')}</span>
                      </label>
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-medium text-slate-800">{t('export.associations')}</p>
                      <div className="flex items-center gap-3 cursor-pointer" onClick={() => updateField('includeAssociations', !form.includeAssociations)}>
                        <Checkbox checked={form.includeAssociations} onChange={() => updateField('includeAssociations', !form.includeAssociations)} />
                        <span className="text-sm text-slate-700">{t('export.includeAssociations')}</span>
                      </div>
                      <div className="flex items-center gap-3 cursor-pointer" onClick={() => updateField('includeAssociatedRecordNames', !form.includeAssociatedRecordNames)}>
                        <Checkbox checked={form.includeAssociatedRecordNames} onChange={() => updateField('includeAssociatedRecordNames', !form.includeAssociatedRecordNames)} />
                        <span className="text-sm text-slate-700">{t('export.includeAssocNames')}</span>
                      </div>
                      <div className="flex items-center gap-3 cursor-pointer" onClick={() => updateField('includeAssociatedRecordIds', !form.includeAssociatedRecordIds)}>
                        <Checkbox checked={form.includeAssociatedRecordIds} onChange={() => updateField('includeAssociatedRecordIds', !form.includeAssociatedRecordIds)} />
                        <span className="text-sm text-slate-700">{t('export.includeAssocIds')}</span>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
            >
              {t('common:actions.cancel')}
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 focus-visible:ring-offset-2"
            >
              {t('common:actions.export')}
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
