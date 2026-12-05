import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../ui/Button';
import clientService from '../../services/clientService';
import projectService from '../../services/projectService';
import { useToast } from '../ui/Toast';
import { getErrorMessage } from '../../utils/apiError';

/**
 * Non-blocking, dismissible banner that offers to create a portal Client from a
 * record's company/contact and (optionally) link them to a project. Never
 * auto-creates — the user must click "Create & Link". Dismissal persists per
 * record id via localStorage so it doesn't nag.
 *
 * Props:
 *  - storageKey   localStorage key for the per-record dismissal (required)
 *  - companyName  pre-fill the client's name/company
 *  - email        pre-fill the client's email (from the primary contact)
 *  - contactId    link the new client back to this contact
 *  - projectId    if set, also attach the new client to this project
 *  - onCreated(user)  called after a successful create (e.g. refetch)
 */
export default function CreateClientPrompt({
  storageKey,
  companyName,
  email,
  contactId,
  projectId,
  onCreated,
}) {
  const { t } = useTranslation('records');
  const toast = useToast();
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(storageKey) === '1'; } catch { return false; }
  });
  const [saving, setSaving] = useState(false);

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(storageKey, '1'); } catch { /* ignore */ }
  };

  const createAndLink = async () => {
    setSaving(true);
    try {
      const res = await clientService.create({
        name: companyName || email || t('clients.newClientFallback'),
        company_name: companyName || null,
        email: email || null,
        contact_id: contactId || null,
      });
      const user = res?.data;
      const userId = user?.id;
      if (projectId && userId) {
        try { await projectService.assignClient(projectId, { user_id: userId }); }
        catch (e) { console.error('Client created but linking to project failed', e); }
      }
      toast.success(t('clients.clientCreated'));
      dismiss();
      onCreated?.(user);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'client' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{companyName ? t('clients.createClientFrom', { name: companyName }) : t('clients.createClient')}</p>
          <p className="mt-0.5 text-xs text-slate-600">{t('clients.portalAccessHint')}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button size="sm" onClick={createAndLink} disabled={saving}>{saving ? t('clients.creating') : t('clients.createAndLink')}</Button>
        <Button size="sm" variant="secondary" onClick={dismiss}>{t('clients.dismiss')}</Button>
      </div>
    </div>
  );
}
