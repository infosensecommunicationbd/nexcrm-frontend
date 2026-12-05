import { useState } from 'react';
import { Button } from '../../components';
import SpreadsheetImport from '../../components/imports/SpreadsheetImport';
import { useTranslation } from 'react-i18next';
import { Glyph, WIZARD } from './wizardShared';

const ICON_SHEET = 'M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 0 1-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0 1 12 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125m19.5 0v1.5c0 .621-.504 1.125-1.125 1.125M2.25 5.625v1.5c0 .621.504 1.125 1.125 1.125m0 0h17.25m-17.25 0h7.5c.621 0 1.125.504 1.125 1.125M3.375 8.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m17.25-3.75h-7.5c-.621 0-1.125.504-1.125 1.125m8.625-1.125c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125M12 10.875v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 10.875c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125M13.125 12h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125M20.625 12c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5M12 14.625v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 14.625c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125m0 1.5v-1.5m0 0c0-.621.504-1.125 1.125-1.125m0 0h7.5';
const ICON_USER_PLUS = 'M19 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0ZM4 19.235v-.11a6.375 6.375 0 0 1 12.75 0v.109A12.318 12.318 0 0 1 10.374 21c-2.331 0-4.512-.645-6.374-1.766Z';

/**
 * Step 4 — two paths: open the shared SpreadsheetImport (target 'contact') or
 * skip straight to the dashboard. `onFinish` runs the wizard's save + redirect.
 */
export default function StepImportContacts({ finishing, importedCount, onImported, onFinish }) {
  const { t } = useTranslation('portal');
  const [showImport, setShowImport] = useState(false);

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
            <Glyph d={ICON_SHEET} className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-900">{WIZARD.IMPORT_TITLE}</p>
          <p className="mt-1 flex-1 text-xs text-slate-500">{WIZARD.IMPORT_DESC}</p>
          {importedCount > 0 ? (
            <p className="mt-2 text-xs font-medium text-emerald-700">
              {t('onboarding.contactsImported', { count: importedCount })}
            </p>
          ) : null}
          <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => setShowImport(true)} disabled={finishing}>
            {WIZARD.IMPORT_ACTION}
          </Button>
        </div>

        <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
            <Glyph d={ICON_USER_PLUS} className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-900">{WIZARD.MANUAL_TITLE}</p>
          <p className="mt-1 flex-1 text-xs text-slate-500">{WIZARD.MANUAL_DESC}</p>
          <Button size="sm" className="mt-3 w-full" onClick={onFinish} disabled={finishing}>
            {finishing ? WIZARD.FINISHING : WIZARD.MANUAL_ACTION}
          </Button>
        </div>
      </div>

      <SpreadsheetImport
        target="contact"
        label={t('onboarding.contactsLabel')}
        defaultSource="upload"
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onImported={(result) => onImported?.(result)}
      />
    </>
  );
}
