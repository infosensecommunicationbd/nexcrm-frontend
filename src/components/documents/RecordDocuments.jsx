import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../ui/Button';
import LoadingState from '../ui/LoadingState';
import Modal from '../ui/Modal';
import Input from '../ui/Input';
import Badge from '../ui/Badge';
import { useConfirm } from '../ui/ConfirmDialog';
import { DocumentRow as Row, DocumentAction as Action } from './DocumentRow';
import documentsService from '../../services/documentsService';
import cloudDocumentsService from '../../services/cloudDocumentsService';
import driveService from '../../services/driveService';
import { downloadFileWithAuth, fetchFileObjectUrl } from '../../utils/downloadFile';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../utils/formatters';
import { PROJECT_VISIBILITY_LABELS } from '../../constants/crmOptions';

const MAX_BYTES = 20 * 1024 * 1024;
const D = (res) => res?.data?.data ?? res?.data ?? res;
const canEditPerm = (p) => p === 'edit' || p === 'manage';
const isImage = (m) => /^image\//.test(m || '');
const isPdf = (m) => (m || '').toLowerCase().includes('pdf');
const salesPreviewable = (d) => isImage(d.mime_type) || isPdf(d.mime_type);

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${n} B`;
}

/**
 * One unified Documents surface for any CRM record — uploaded files + Google
 * Docs/Sheets together. Everything is stored centrally (auto-filed into the
 * record's sub-folder under its category folder) and also appears in the
 * Documents module. Replaces the old split "Files" + "Documents" tabs.
 */
export default function RecordDocuments({
  documentableType,
  documentableId,
  showClientVisibleToggle = documentableType === 'project',
  canEdit = true,
  canDelete = true,
  onFlash,
  onChange,
}) {
  const { t } = useTranslation('portal');
  const [salesDocs, setSalesDocs] = useState([]);
  const [cloudDocs, setCloudDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [creatingCloud, setCreatingCloud] = useState(false);
  const [driveConnected, setDriveConnected] = useState(true);
  const [cloudKind, setCloudKind] = useState('doc');
  const [cloudTitle, setCloudTitle] = useState('');
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [archivedView, setArchivedView] = useState(false);

  const fileRef = useRef(null);
  const [confirm, ConfirmDialogEl] = useConfirm();

  const meta = { documentable_type: documentableType, documentable_id: documentableId };
  const flash = (m) => onFlash?.(m);

  const load = useCallback(async () => {
    if (!documentableId) return;
    setLoading(true);
    const listParams = { ...meta, archived: archivedView ? 'only' : 'hide' };
    try {
      const [sales, cloud] = await Promise.all([
        documentsService.list(listParams),
        cloudDocumentsService.list(listParams),
      ]);
      setSalesDocs(D(sales) || []);
      setCloudDocs(D(cloud) || []);
      // Signal the parent (e.g. a detail page) to refresh any doc count/sidebar
      // after every successful (re)load — including the reload that follows an
      // upload / create / delete inside this component.
      onChange?.();
    } catch {
      flash(t('docs.loadFailed'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentableType, documentableId, archivedView]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    driveService.getStatus().then((r) => setDriveConnected(!!(D(r)?.connected))).catch(() => setDriveConnected(false));
  }, []);

  const handleUpload = async (fileList) => {
    if (!fileList || !fileList.length) return;
    const over = Array.from(fileList).find((f) => f.size > MAX_BYTES);
    if (over) { flash(t('docs.tooLarge', { name: over.name })); return; }
    setUploading(true);
    try {
      for (const f of fileList) {
        await documentsService.upload(f, { ...meta, client_visible: false });
      }
      load();
    } catch (err) { flash(err?.response?.data?.message || t('docs.uploadFailed')); }
    finally { setUploading(false); }
  };

  const createCloud = async () => {
    if (!cloudTitle.trim()) return;
    setCreatingCloud(true);
    try {
      const res = await cloudDocumentsService.create({ title: cloudTitle.trim(), doc_type: cloudKind, ...meta });
      const created = D(res);
      setCloudModalOpen(false); setCloudTitle('');
      load();
      if (created?.web_view_link) window.open(created.web_view_link, '_blank', 'noopener');
    } catch (err) { flash(err?.response?.data?.message || t('docs.createFailed')); }
    finally { setCreatingCloud(false); }
  };

  const downloadSales = async (doc) => {
    try { await downloadFileWithAuth(`/sales-documents/${doc.id}/download`, doc.original_name || doc.name); }
    catch { flash(t('docs.downloadFailed')); }
  };

  const openCloudPreview = (doc) => setPreviewDoc({ kind: 'cloud', doc });

  const openSalesPreview = async (doc) => {
    if (!salesPreviewable(doc)) { downloadSales(doc); return; }
    try {
      const url = await fetchFileObjectUrl(`/sales-documents/${doc.id}/download`);
      setPreviewDoc({ kind: 'sales', doc, url });
    } catch { flash(t('docs.previewFailed')); }
  };

  const closePreview = () => setPreviewDoc((p) => { if (p?.url) window.URL.revokeObjectURL(p.url); return null; });

  // Open the tab synchronously (user gesture) then point it at the fetched blob.
  const openSalesNewTab = async (doc) => {
    const w = window.open('', '_blank');
    try {
      const url = await fetchFileObjectUrl(`/sales-documents/${doc.id}/download`);
      if (w) w.location = url; else window.open(url, '_blank');
    } catch { if (w) w.close(); flash(t('docs.openFailed')); }
  };

  const deleteSales = async (doc) => {
    const ok = await confirm({ title: t('docs.deleteTitle'), message: t('docs.deleteSalesMessage', { name: doc.name }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await documentsService.remove(doc.id); load(); }
    catch (err) { flash(err?.response?.data?.message || t('docs.deleteFailed')); }
  };

  const deleteCloud = async (doc) => {
    const ok = await confirm({ title: t('docs.deleteTitle'), message: t('docs.deleteCloudMessage', { title: doc.title }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await cloudDocumentsService.remove(doc.id); load(); }
    catch (err) { flash(err?.response?.data?.message || t('docs.deleteFailed')); }
  };

  const toggleClientVisible = async (doc) => {
    const next = !doc.client_visible;
    setSalesDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, client_visible: next } : d)));
    try {
      await documentsService.setClientVisible(doc.id, next);
    } catch {
      setSalesDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, client_visible: !next } : d)));
      flash(t('docs.visibilityFailed'));
    }
  };

  const setArchive = async (kind, doc, on) => {
    const label = doc.name || doc.title || 'this document';
    const ok = await confirm(on
      ? {
          title: t('docs.archiveTitle'),
          message: t('docs.archiveMessage', { name: label }),
          confirmLabel: t('docs.archiveConfirm'),
          variant: 'danger',
          requireText: false,
        }
      : {
          title: t('docs.unarchiveTitle'),
          message: t('docs.unarchiveMessage', { name: label }),
          confirmLabel: t('docs.unarchiveConfirm'),
          variant: 'info',
        });
    if (!ok) return;
    const svc = kind === 'sales' ? documentsService : cloudDocumentsService;
    try {
      await (on ? svc.archive(doc.id) : svc.unarchive(doc.id));
      load();
    } catch (err) { flash(err?.response?.data?.message || (on ? t('docs.archiveFailed') : t('docs.restoreFailed'))); }
  };

  const total = salesDocs.length + cloudDocs.length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-800">{loading ? t('docs.heading') : t('docs.headingWithCount', { count: total })}</h3>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && !archivedView && (
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? t('docs.uploading') : t('docs.uploadFile')}
            </Button>
          )}
          {canEdit && !archivedView && (
            <Button size="sm" variant="secondary" onClick={() => { setCloudKind('doc'); setCloudTitle(''); setCloudModalOpen(true); }} disabled={!driveConnected}>{t('docs.newDoc')}</Button>
          )}
          {canEdit && !archivedView && (
            <Button size="sm" variant="secondary" onClick={() => { setCloudKind('sheet'); setCloudTitle(''); setCloudModalOpen(true); }} disabled={!driveConnected}>{t('docs.newSheet')}</Button>
          )}
          <Button size="sm" variant={archivedView ? 'primary' : 'secondary'} onClick={() => setArchivedView((v) => !v)}>
            {archivedView ? t('docs.backToActive') : t('docs.archived')}
          </Button>
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { handleUpload(e.target.files); e.target.value = ''; }} />
        </div>
      </div>

      {!driveConnected && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {t('docs.driveConnectHint')}
        </div>
      )}

      {loading ? (
        <LoadingState className="py-12" spinnerClassName="h-8 w-8" />
      ) : total === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-sm text-slate-400">
          {archivedView ? t('docs.emptyArchived') : t('docs.empty')}
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {cloudDocs.map((d) => (
            <Row key={`c-${d.id}`}
              icon={<span className={`text-[10px] font-bold ${d.doc_type === 'sheet' ? 'text-green-600' : 'text-primary-600'}`}>{d.doc_type === 'sheet' ? 'XLS' : 'DOC'}</span>}
              title={d.title} subtitle={`${d.doc_type === 'sheet' ? t('common.googleSheet') : t('common.googleDoc')}${d.created_by ? ` · ${d.created_by}` : ''}`}>
              <Action onClick={() => openCloudPreview(d)}>{t('common.preview')}</Action>
              {d.web_view_link && <a className="text-primary-600 hover:underline" href={d.web_view_link} target="_blank" rel="noopener noreferrer">{t('common.open')}</a>}
              {canEdit && canEditPerm(d.effective_permission) && (
                archivedView
                  ? <Action onClick={() => setArchive('cloud', d, false)}>{t('docs.unarchiveConfirm')}</Action>
                  : <Action onClick={() => setArchive('cloud', d, true)}>{t('docs.archiveConfirm')}</Action>
              )}
              {canDelete && canEditPerm(d.effective_permission) && <Action danger onClick={() => deleteCloud(d)}>{t('common:actions.delete')}</Action>}
            </Row>
          ))}
          {salesDocs.map((d) => (
            <Row key={`s-${d.id}`}
              icon={<span className="text-[10px] font-bold text-slate-500">FILE</span>}
              title={d.name} subtitle={`${formatBytes(d.size)}${d.uploaded_by ? ` · ${d.uploaded_by}` : ''} · ${d.created_at ? formatDate(d.created_at) : ''}`}>
              {showClientVisibleToggle && (
                canEdit ? (
                  <button type="button" onClick={() => toggleClientVisible(d)}
                    title={d.client_visible ? t('docs.visibleToClientTitle') : t('docs.internalTitle')}>
                    <Badge color={d.client_visible ? 'green' : 'gray'} size="sm">
                      {d.client_visible ? t('docs.clientVisible') : t('docs.internal')}
                    </Badge>
                  </button>
                ) : (
                  <Badge color={d.client_visible ? 'green' : 'gray'} size="sm">
                    {d.client_visible ? t('docs.clientVisible') : t('docs.internal')}
                  </Badge>
                )
              )}
              {salesPreviewable(d) && <Action onClick={() => openSalesPreview(d)}>{t('common.preview')}</Action>}
              <Action onClick={() => openSalesNewTab(d)}>{t('common.open')}</Action>
              <Action onClick={() => downloadSales(d)}>{t('common.download')}</Action>
              {canEdit && canEditPerm(d.effective_permission) && (
                archivedView
                  ? <Action onClick={() => setArchive('sales', d, false)}>{t('docs.unarchiveConfirm')}</Action>
                  : <Action onClick={() => setArchive('sales', d, true)}>{t('docs.archiveConfirm')}</Action>
              )}
              {canDelete && canEditPerm(d.effective_permission) && <Action danger onClick={() => deleteSales(d)}>{t('common:actions.delete')}</Action>}
            </Row>
          ))}
        </div>
      )}

      {/* New cloud doc */}
      <Modal isOpen={cloudModalOpen} onClose={() => setCloudModalOpen(false)} title={cloudKind === 'sheet' ? t('docs.newSpreadsheet') : t('docs.newDocument')}
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCloudModalOpen(false)}>{t('common:actions.cancel')}</Button><Button onClick={createCloud} disabled={creatingCloud || !cloudTitle.trim()}>{creatingCloud ? t('docs.creating') : t('docs.create')}</Button></div>}>
        <Input value={cloudTitle} onChange={(e) => setCloudTitle(e.target.value)} placeholder={t('docs.titlePlaceholder')} autoFocus onKeyDown={(e) => e.key === 'Enter' && createCloud()} />
        <p className="mt-2 text-xs text-slate-400">{t('docs.createdInDrive')}</p>
      </Modal>

      {/* Preview (Google docs via embed, uploaded files via authed blob) */}
      <Modal isOpen={!!previewDoc} onClose={closePreview} title={previewDoc?.doc?.title || previewDoc?.doc?.name || t('docs.previewTitle')} size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-3">
            {previewDoc?.kind === 'cloud'
              ? <a className="text-sm text-primary-600 hover:underline" href={previewDoc?.doc?.web_view_link} target="_blank" rel="noopener noreferrer">{t('docs.openInGoogle')}</a>
              : <a className="text-sm text-primary-600 hover:underline" href={previewDoc?.url} target="_blank" rel="noopener noreferrer">{t('docs.openInNewTab')}</a>}
            <Button variant="secondary" onClick={closePreview}>{t('common:actions.close')}</Button>
          </div>
        }>
        {previewDoc?.kind === 'cloud' && previewDoc.doc.embed_link && (
          <iframe title={previewDoc.doc.title} src={previewDoc.doc.embed_link} className="h-[60vh] w-full rounded-lg" />
        )}
        {previewDoc?.kind === 'sales' && previewDoc.url && (
          isImage(previewDoc.doc.mime_type)
            ? <img src={previewDoc.url} alt={previewDoc.doc.name} className="mx-auto max-h-[60vh] rounded-lg object-contain" />
            : <iframe title={previewDoc.doc.name} src={previewDoc.url} className="h-[60vh] w-full rounded-lg" />
        )}
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
}
