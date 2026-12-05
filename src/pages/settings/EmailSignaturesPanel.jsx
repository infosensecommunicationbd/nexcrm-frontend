import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card } from '../../components';
import ManageSignaturesModal from '../../components/gmail/ManageSignaturesModal';
import useAuth from '../../hooks/useAuth';

/**
 * Settings → Email Signatures.
 *
 * The home for a user's email signatures — surfaces the existing signatures
 * feature (otherwise only reachable mid-email-compose) as its own Settings
 * panel. It does NOT re-implement signature CRUD: it reads the signatures off
 * the authed user and opens the shared <ManageSignaturesModal>, which persists
 * them itself (PATCH /settings/ui-preferences) and refreshes auth. On modal
 * close we re-pull the user so this list reflects any edits.
 */
export default function EmailSignaturesPanel() {
  const { t } = useTranslation('settings');
  const { user, checkAuth } = useAuth();
  const signatures = user?.email_signatures ?? [];
  // The default id usually lives on the user directly; fall back to the copy
  // nested inside ui_preferences just in case.
  const defaultId = user?.default_signature_id ?? user?.ui_preferences?.default_signature_id ?? null;

  const [modalOpen, setModalOpen] = useState(false);
  const [startInCreate, setStartInCreate] = useState(false);

  const openManage = (create = false) => {
    setStartInCreate(create);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setStartInCreate(false);
    // Reflect any edits the modal persisted.
    checkAuth();
  };

  const hasSignatures = signatures.length > 0;

  return (
    <div className="w-full space-y-4">
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-slate-900">{t('signatures.title')}</h3>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              {t('signatures.description')}
            </p>
          </div>
          {hasSignatures && (
            <Button className="flex-shrink-0" onClick={() => openManage(false)}>
              {t('signatures.manage')}
            </Button>
          )}
        </div>

        {hasSignatures ? (
          <ul className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {signatures.map((sig) => {
              const isDefault = sig.id === defaultId;
              return (
                <li key={sig.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-800">
                      {sig.name || t('signatures.untitled')}
                    </span>
                    {isDefault && <Badge color="navy">{t('signatures.default')}</Badge>}
                  </div>
                  {/* Bodies are server-sanitized on save; this mirrors how the
                      composer renders them. Contained in a bordered, scrollable box. */}
                  <div
                    className="max-h-36 overflow-auto rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
                    // eslint-disable-next-line react/no-danger
                    dangerouslySetInnerHTML={{
                      __html: sig.body || `<span style="color:#94a3b8">${t('signatures.blank')}</span>`,
                    }}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 px-4 py-12 text-center">
            <p className="text-sm text-slate-500">{t('signatures.empty')}</p>
            <p className="mt-1 text-xs text-slate-400">{t('signatures.emptyHint')}</p>
            <Button className="mt-4" onClick={() => openManage(true)}>
              {t('signatures.create')}
            </Button>
          </div>
        )}
      </Card>

      <ManageSignaturesModal open={modalOpen} onClose={closeModal} startInCreate={startInCreate} />
    </div>
  );
}
