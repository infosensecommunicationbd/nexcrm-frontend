import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Modal, Input, LoadingState } from '../index';
import driveService from '../../services/driveService';
import cloudDocumentsService from '../../services/cloudDocumentsService';
import { useTranslation } from 'react-i18next';
import { useConfirm } from '../ui/ConfirmDialog';

const unwrap = (res) => res?.data?.data ?? res?.data ?? null;

const DocIcon = ({ type }) => (
  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${type === 'sheet' ? 'bg-green-50 text-green-600' : 'bg-primary-50 text-primary-600'}`}>
    <span className="text-[10px] font-bold">{type === 'sheet' ? 'XLS' : 'DOC'}</span>
  </div>
);

/**
 * Lists and creates Google Docs/Sheets for a record (or standalone when no
 * documentable is given). Preview embeds the read-only Google viewer; editing
 * opens the real Google editor in a new tab.
 */
export default function CloudDocuments({ documentableType, documentableId }) {
  const { t } = useTranslation('portal');
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [drive, setDrive] = useState(null); // { connected, configured, google_email }
  const [expandedId, setExpandedId] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createType, setCreateType] = useState('doc');
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);

  const [confirm, ConfirmDialogEl] = useConfirm();

  const params = documentableType && documentableId
    ? { documentable_type: documentableType, documentable_id: documentableId }
    : {};

  const fetchDocs = useCallback(() => {
    setLoading(true);
    cloudDocumentsService.list(params)
      .then((res) => setDocs(unwrap(res) || []))
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentableType, documentableId]);

  useEffect(() => {
    driveService.getStatus().then((res) => setDrive(unwrap(res))).catch(() => setDrive(null));
    fetchDocs();
  }, [fetchDocs]);

  const openCreate = (type) => {
    setCreateType(type);
    setTitle('');
    setError(null);
    setShowCreate(true);
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await cloudDocumentsService.create({
        title: title.trim(),
        doc_type: createType,
        ...params,
      });
      const created = unwrap(res);
      setShowCreate(false);
      fetchDocs();
      // Jump straight into editing the new document.
      if (created?.web_view_link) window.open(created.web_view_link, '_blank', 'noopener');
    } catch (err) {
      const msg = err?.response?.data?.message || t('docs.createDocumentFailed');
      setError(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (doc) => {
    if (!doc) return;
    const ok = await confirm({
      title: t('docs.deleteDocumentTitle'),
      message: t('docs.deleteCloudLong', { title: doc.title }),
      confirmLabel: t('common:actions.delete'), variant: 'danger',
    });
    if (!ok) return;
    try {
      await cloudDocumentsService.remove(doc.id);
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    } catch { /* ignore */ }
  };

  const driveUnavailable = drive && (drive.configured === false || drive.connected === false);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-slate-800">{t('docs.cloudHeading', { count: docs.length })}</h3>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => openCreate('doc')} disabled={driveUnavailable}>{t('docs.newWordDocument')}</Button>
          <Button size="sm" onClick={() => openCreate('sheet')} disabled={driveUnavailable}>{t('docs.newSpreadsheetButton')}</Button>
        </div>
      </div>

      {driveUnavailable && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {drive.configured === false
            ? t('docs.driveNotConfigured')
            : (
              <>
                {t('docs.driveConnectPrompt')}{' '}
                <Link to="/settings?tab=integrations" className="font-semibold underline">{t('docs.openSettingsIntegrations')}</Link>
              </>
            )}
        </div>
      )}

      {loading ? (
        <LoadingState message={t('docs.loadingDocuments')} className="py-12" spinnerClassName="h-8 w-8" />
      ) : docs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white py-12 text-center">
          <svg className="mx-auto mb-3 h-12 w-12 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
          </svg>
          <p className="mb-1 text-sm text-slate-500">{t('docs.noDocumentsYet')}</p>
          <p className="text-xs text-slate-400">{t('docs.createToStart')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {docs.map((doc) => {
            const expanded = expandedId === doc.id;
            return (
              <div key={doc.id} className="rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center gap-3 px-4 py-3">
                  <DocIcon type={doc.doc_type} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800" title={doc.title}>{doc.title}</p>
                    <p className="text-xs text-slate-400">{doc.doc_type === 'sheet' ? t('common.googleSheet') : t('common.googleDoc')}{doc.created_by ? ` · ${doc.created_by}` : ''}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : doc.id)}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                  >
                    {expanded ? t('docs.hidePreview') : t('common.preview')}
                  </button>
                  {doc.web_view_link && (
                    <a
                      href={doc.web_view_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg bg-primary-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-primary-700"
                    >
                      {t('docs.openInGoogleButton')}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(doc)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    title={t('common:actions.delete')}
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
                {expanded && doc.embed_link && (
                  <div className="border-t border-slate-100 p-2">
                    <iframe
                      title={doc.title}
                      src={doc.embed_link}
                      className="h-[480px] w-full rounded-lg"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create modal */}
      <Modal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        title={createType === 'sheet' ? t('docs.newSpreadsheet') : t('docs.newWordDocument')}
        footer={(
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowCreate(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleCreate} disabled={creating || !title.trim()}>
              {creating ? t('docs.creating') : t('docs.create')}
            </Button>
          </div>
        )}
      >
        <label className="mb-1 block text-sm font-medium text-slate-700">{t('docs.titleLabel')}</label>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={createType === 'sheet' ? t('docs.sheetExample') : t('docs.docExample')}
          onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
          autoFocus
        />
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <p className="mt-2 text-xs text-slate-400">{t('docs.createdInDriveShort')}</p>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
}
