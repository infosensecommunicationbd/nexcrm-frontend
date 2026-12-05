import { useState } from 'react';
import Button from '../../components/ui/Button';
import { useTranslation } from 'react-i18next';
import Modal from '../../components/ui/Modal';

// Chrome Web Store listing is not live yet — keep the store link hidden until it is.
// Set this to the published URL once the extension is approved.
const CHROME_WEB_STORE_URL = null;

// Kept in sync with extension/manifest.json (bump both when the package changes).
const EXTENSION_VERSION = '0.3.8';


/**
 * Self-contained "Download Extension" button + install instructions modal.
 * Rendered inside the App Vault toolbar (just before "+ Add app") via
 * RecordsView's `primaryActionLeading` slot.
 */
export default function InstallExtensionButton() {
  const { t } = useTranslation('billing');
  const [showInstall, setShowInstall] = useState(false);
  const INSTALL_STEPS = [
    { title: t('extension.steps.downloadTitle'), detail: t('extension.steps.downloadDetail') },
    { title: t('extension.steps.extensionsTitle'), detail: t('extension.steps.extensionsDetail') },
    { title: t('extension.steps.devModeTitle'), detail: t('extension.steps.devModeDetail') },
    { title: t('extension.steps.loadTitle'), detail: t('extension.steps.loadDetail') },
    { title: t('extension.steps.pinTitle'), detail: t('extension.steps.pinDetail') },
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setShowInstall(true)}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 focus-visible:ring-offset-2"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
        </svg>
        {t('extension.downloadExtension')}
      </button>

      <Modal
        isOpen={showInstall}
        onClose={() => setShowInstall(false)}
        title={t('extension.installTitle')}
        size="lg"
        footer={
          <>
            <span className="me-auto text-xs text-slate-400">{t('extension.version', { version: EXTENSION_VERSION })}</span>
            <a href="/nexcrm-extension.zip" download>
              <Button variant="primary">
                <svg className="me-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                </svg>
                {t('extension.downloadZip')}
              </Button>
            </a>
            <Button variant="secondary" onClick={() => setShowInstall(false)}>
              {t('common:actions.close')}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          {t('extension.intro')}
        </p>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-relaxed text-emerald-800">
          <svg className="mt-0.5 h-4 w-4 flex-none" fill="none" viewBox="0 0 24 24" strokeWidth={1.7} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
          </svg>
          <span>{t('extension.securityNote')}</span>
        </div>

        <ol className="mt-4 space-y-3.5">
          {INSTALL_STEPS.map((step, index) => (
            <li key={step.title} className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-5 w-5 flex-none items-center justify-center rounded-full bg-primary-600 text-[11px] font-semibold text-white">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-800">{step.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-500">
          <span className="font-semibold text-slate-700">{t('extension.goodToKnow')}</span> {t('extension.goodToKnowDetail')}
        </p>

        <p className="mt-4 text-center text-xs text-slate-400">
          {t('extension.worksIn')}
        </p>

        {CHROME_WEB_STORE_URL ? (
          <a
            href={CHROME_WEB_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 block text-center text-sm font-medium text-primary-600 hover:text-primary-700"
          >
            {t('extension.orInstallFromStore')}
          </a>
        ) : null}
      </Modal>
    </>
  );
}
