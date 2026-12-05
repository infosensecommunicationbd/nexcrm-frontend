import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useSubmitLock from '../../hooks/useSubmitLock';
import { Button, PageHeader, Modal, Input, Select, Badge, LoadingState, Spinner } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import FloatingPopover from '../../components/ui/FloatingPopover';
import Tooltip from '../../components/ui/Tooltip';
import FolderTree from '../../components/documents/FolderTree';
import DocumentShareModal from '../../components/documents/DocumentShareModal';
import { DocumentRow as Row, DocumentAction as Action } from '../../components/documents/DocumentRow';
import documentsService from '../../services/documentsService';
import documentFolderService from '../../services/documentFolderService';
import cloudDocumentsService from '../../services/cloudDocumentsService';
import driveService from '../../services/driveService';
import { downloadFileWithAuth, fetchFileObjectUrl } from '../../utils/downloadFile';
import { formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';
import { created, updated, deleted } from '../../constants/messages';

const MAX_BYTES = 20 * 1024 * 1024;
const D = (res) => res?.data?.data ?? res?.data ?? res;

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${n} B`;
}

const canEdit = (p) => p === 'edit' || p === 'manage';
const canManage = (p) => p === 'manage';

const isImage = (m) => /^image\//.test(m || '');
const isPdf = (m) => (m || '').toLowerCase().includes('pdf');
const salesPreviewable = (d) => isImage(d.mime_type) || isPdf(d.mime_type);

// Inline icon-button used for folder row actions (replaces the old emoji glyphs).
function IconButton({ title, description, onClick, danger, children }) {
  return (
    <Tooltip title={title} description={description}>
    <button
      type="button"
      aria-label={title}
      onClick={onClick}
      className={`flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 ${danger ? 'hover:text-red-600' : 'hover:text-primary-600'}`}
    >
      {children}
    </button>
    </Tooltip>
  );
}

const ICONS = {
  share: <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7M16 6l-4-4-4 4M12 2v13" /></svg>,
  rename: <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>,
  move: <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 7l-4 5 4 5M16 7l4 5-4 5M4 12h16" /></svg>,
  archive: <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8M10 12h4" /></svg>,
  unarchive: <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>,
  trash: <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>,
};

export default function Documents() {
  const { t } = useTranslation('sales');
  const toast = useToast();
  const [folders, setFolders] = useState([]);
  const [currentFolderId, setCurrentFolderId] = useState(null);
  const [contents, setContents] = useState({ folders: [], sales_documents: [], cloud_documents: [] });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [creatingCloud, setCreatingCloud] = useState(false);
  // null = status not resolved yet (still loading); true/false = known.
  const [driveConnected, setDriveConnected] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [search, setSearch] = useState('');

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameName, setRenameName] = useState('');
  const [moveTarget, setMoveTarget] = useState(null); // { kind, item }
  const [moveDest, setMoveDest] = useState('');
  const [shareTarget, setShareTarget] = useState(null); // { type, id, name }
  const [previewDoc, setPreviewDoc] = useState(null); // { kind:'cloud'|'sales', doc, url? }
  const [previewLoading, setPreviewLoading] = useState(false);
  const [cloudKind, setCloudKind] = useState('doc');
  const [cloudTitle, setCloudTitle] = useState('');
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState(() => {
    try { return localStorage.getItem('nexcrm_docs_view') || 'list'; } catch { return 'list'; }
  });
  const setView = (m) => { setViewMode(m); try { localStorage.setItem('nexcrm_docs_view', m); } catch { /* ignore */ } };
  const [archivedView, setArchivedView] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  // Collapse the whole folder panel (not just the tree) so the content reads wider.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('nexcrm_docs_sidebar_collapsed') === '1'; } catch { return false; }
  });
  const toggleSidebar = () => setSidebarCollapsed((c) => {
    const next = !c;
    try { localStorage.setItem('nexcrm_docs_sidebar_collapsed', next ? '1' : '0'); } catch { /* ignore */ }
    return next;
  });

  const fileRef = useRef(null);
  const addRef = useRef(null);
  const [confirm, ConfirmDialogEl] = useConfirm();

  // Documents only live inside folders, never loose at the root.
  const openCloud = (kind) => { if (!currentFolderId) return; setCloudKind(kind); setCloudTitle(''); setCloudModalOpen(true); };

  const loadFolders = useCallback(async () => {
    try { setFolders(D(await documentFolderService.list()) || []); } catch (e) { console.error('Failed to load folders', e); }
  }, []);

  const loadContents = useCallback(async () => {
    setLoading(true);
    try {
      // Archived view is GLOBAL — every archived item regardless of folder.
      const res = archivedView
        ? await documentFolderService.archivedContents()
        : (currentFolderId
          ? await documentFolderService.contents(currentFolderId, { archived: 'hide' })
          : await documentFolderService.rootContents({ archived: 'hide' }));
      const data = D(res) || {};
      setContents({
        folders: data.folders || [],
        sales_documents: data.sales_documents || [],
        cloud_documents: data.cloud_documents || [],
      });
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: 'the folder' }));
    } finally { setLoading(false); }
  }, [currentFolderId, archivedView, toast]);

  const refreshDriveStatus = useCallback(() => {
    driveService.getStatus()
      .then((r) => setDriveConnected(!!(D(r)?.connected)))
      .catch(() => setDriveConnected(false));
  }, []);

  useEffect(() => { loadFolders(); }, [loadFolders]);
  useEffect(() => { loadContents(); }, [loadContents]);
  useEffect(() => { refreshDriveStatus(); }, [refreshDriveStatus]);
  // After the OAuth round-trip the user returns to this tab — re-check status so
  // the "not connected" banner clears without a manual refresh.
  useEffect(() => {
    window.addEventListener('focus', refreshDriveStatus);
    return () => window.removeEventListener('focus', refreshDriveStatus);
  }, [refreshDriveStatus]);

  const connectDrive = async () => {
    try {
      const res = await driveService.getAuthorizeUrl();
      const url = res?.data?.data?.authorize_url ?? res?.data?.authorize_url;
      if (url) window.location.href = url;
    } catch (err) { toast.error(getErrorMessage(err, { action: 'load', entity: 'Google Drive' })); }
  };

  // Google Doc/Sheet creation needs a resolved, connected Drive. While the status
  // is still loading (null) keep those menu items disabled.
  const driveReady = driveConnected === true;

  const refresh = () => { loadFolders(); loadContents(); };

  // Breadcrumb path from the flat folder list.
  const breadcrumb = useMemo(() => {
    const byId = Object.fromEntries(folders.map((f) => [f.id, f]));
    const path = [];
    let id = currentFolderId;
    let guard = 0;
    while (id && byId[id] && guard++ < 50) {
      path.unshift(byId[id]);
      id = byId[id].parent_id;
    }
    return path;
  }, [folders, currentFolderId]);

  const currentFolder = currentFolderId ? folders.find((f) => f.id === currentFolderId) : null;
  const currentCanEdit = !currentFolder || canEdit(currentFolder.effective_permission);

  // Client-side name filter over the current folder's contents.
  const q = search.trim().toLowerCase();
  const filteredCloud = useMemo(
    () => (q ? contents.cloud_documents.filter((d) => (d.title || '').toLowerCase().includes(q)) : contents.cloud_documents),
    [contents.cloud_documents, q],
  );
  const filteredSales = useMemo(
    () => (q ? contents.sales_documents.filter((d) => (d.name || '').toLowerCase().includes(q)) : contents.sales_documents),
    [contents.sales_documents, q],
  );
  const hasDocs = contents.sales_documents.length > 0 || contents.cloud_documents.length > 0;
  const hasFilteredDocs = filteredSales.length > 0 || filteredCloud.length > 0;

  // ---- actions -----------------------------------------------------------
  const { busy: creatingFolder, guard: guardFolder } = useSubmitLock();
  const createFolder = guardFolder(async () => {
    if (!newFolderName.trim()) return;
    try {
      await documentFolderService.create({ name: newFolderName.trim(), parent_id: currentFolderId });
      setNewFolderOpen(false); setNewFolderName('');
      refresh();
      toast.success(created('Folder'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the folder' })); }
  });

  const renameFolder = async () => {
    if (!renameTarget || !renameName.trim()) return;
    try {
      await documentFolderService.update(renameTarget.id, { name: renameName.trim() });
      setRenameTarget(null);
      refresh();
      toast.success(updated('Folder'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the folder' })); }
  };

  const deleteFolder = async (folder) => {
    const ok = await confirm({ title: t('documents.deleteFolder'), message: t('documents.deleteFolderMessage', { name: folder.name }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await documentFolderService.remove(folder.id); refresh(); toast.success(deleted('Folder')); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the folder' })); }
  };

  const handleUpload = async (fileList) => {
    if (!currentFolderId) return; // no loose documents at the root — only inside a folder
    if (!fileList || !fileList.length) return;
    const over = Array.from(fileList).find((f) => f.size > MAX_BYTES);
    if (over) { toast.error(t('documents.fileExceedsLimit', { name: over.name })); return; }
    setUploading(true);
    try {
      for (const f of fileList) {
        await documentsService.upload(f, { document_folder_id: currentFolderId });
      }
      loadContents();
      toast.success(fileList.length > 1 ? t('documents.filesUploaded', { count: fileList.length }) : t('documents.fileUploaded'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'save', entity: 'the upload' })); }
    finally { setUploading(false); }
  };

  const createCloud = async () => {
    if (!cloudTitle.trim()) return;
    setCreatingCloud(true);
    try {
      const res = await cloudDocumentsService.create({ title: cloudTitle.trim(), doc_type: cloudKind, document_folder_id: currentFolderId });
      const createdDoc = D(res);
      setCloudModalOpen(false); setCloudTitle('');
      loadContents();
      toast.success(created(cloudKind === 'sheet' ? 'Spreadsheet' : 'Document'));
      if (createdDoc?.web_view_link) window.open(createdDoc.web_view_link, '_blank', 'noopener');
    } catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the document' })); }
    finally { setCreatingCloud(false); }
  };

  const doMove = async () => {
    if (!moveTarget) return;
    const dest = moveDest === '' ? null : Number(moveDest);
    try {
      if (moveTarget.kind === 'folder') await documentFolderService.update(moveTarget.item.id, { parent_id: dest });
      else if (moveTarget.kind === 'sales') await documentFolderService.moveSalesDocument(moveTarget.item.id, dest);
      else await documentFolderService.moveCloudDocument(moveTarget.item.id, dest);
      setMoveTarget(null);
      refresh();
      toast.success(moveTarget.kind === 'folder' ? updated('Folder') : updated('Document'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the item' })); }
  };

  const downloadSales = async (doc) => {
    try { await downloadFileWithAuth(`/sales-documents/${doc.id}/download`, doc.original_name || doc.name); }
    catch { toast.error(t('documents.downloadFailed')); }
  };

  // ---- public share link (DocSend-style) --------------------------------
  // Patch a sales document's `share` payload in place so the UI reflects the
  // link state without a full reload.
  const patchSalesShare = (id, share) => setContents((c) => ({
    ...c,
    sales_documents: c.sales_documents.map((d) => (d.id === id ? { ...d, share } : d)),
  }));

  const copyShareLink = async (doc) => {
    try {
      // Reuse the existing link if one is already on the row; else create it.
      let share = doc.share;
      if (!share?.url) {
        share = D(await documentsService.share(doc.id))?.share || null;
        patchSalesShare(doc.id, share);
      }
      if (share?.url) {
        await navigator.clipboard.writeText(share.url);
        toast.success(t('documents.shareLinkCopied'));
      }
    } catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the share link' })); }
  };

  const revokeShareLink = async (doc) => {
    const ok = await confirm({ title: t('documents.revokeShareLink'), message: t('documents.revokeMessage', { name: doc.name }), confirmLabel: t('documents.revoke'), variant: 'danger', requireText: false });
    if (!ok) return;
    try {
      await documentsService.unshare(doc.id);
      patchSalesShare(doc.id, null);
      toast.success(t('documents.shareLinkRevoked'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the share link' })); }
  };

  // ---- preview / open ----------------------------------------------------
  const openCloudPreview = (doc) => setPreviewDoc({ kind: 'cloud', doc });

  const openSalesPreview = async (doc) => {
    if (!salesPreviewable(doc)) { downloadSales(doc); return; }
    setPreviewLoading(true);
    try {
      const url = await fetchFileObjectUrl(`/sales-documents/${doc.id}/download`);
      setPreviewDoc({ kind: 'sales', doc, url });
    } catch { toast.error(t('documents.couldNotPreview')); }
    finally { setPreviewLoading(false); }
  };

  const closePreview = () => setPreviewDoc((p) => { if (p?.url) window.URL.revokeObjectURL(p.url); return null; });

  // Open a protected file in a new tab. Open the tab synchronously (user gesture)
  // then point it at the fetched blob so popup blockers don't kill it.
  const openSalesNewTab = async (doc) => {
    const w = window.open('', '_blank');
    try {
      const url = await fetchFileObjectUrl(`/sales-documents/${doc.id}/download`);
      if (w) w.location = url; else window.open(url, '_blank');
    } catch { if (w) w.close(); toast.error(t('documents.couldNotOpen')); }
  };

  const archiveDoc = async (kind, doc) => {
    const ok = await confirm({ title: t('documents.archiveDocument'), message: t('documents.archiveDocumentMessage', { name: kind === 'sales' ? doc.name : doc.title }), confirmLabel: t('documents.archive'), variant: 'danger', requireText: false });
    if (!ok) return;
    try {
      await (kind === 'sales' ? documentsService.archive(doc.id) : cloudDocumentsService.archive(doc.id));
      loadContents();
      toast.success(t('documents.documentArchived'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the document' })); }
  };

  const unarchiveDoc = async (kind, doc) => {
    const ok = await confirm({ title: t('documents.unarchiveDocument'), message: t('documents.unarchiveDocumentMessage', { name: kind === 'sales' ? doc.name : doc.title }), confirmLabel: t('documents.unarchive'), variant: 'info' });
    if (!ok) return;
    try {
      await (kind === 'sales' ? documentsService.unarchive(doc.id) : cloudDocumentsService.unarchive(doc.id));
      loadContents();
      toast.success(t('documents.documentUnarchived'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the document' })); }
  };

  const archiveFolder = async (folder) => {
    const ok = await confirm({ title: t('documents.archiveFolder'), message: t('documents.archiveFolderMessage', { name: folder.name }), confirmLabel: t('documents.archive'), variant: 'danger', requireText: false });
    if (!ok) return;
    try { await documentFolderService.archive(folder.id); refresh(); toast.success(t('documents.folderArchived')); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the folder' })); }
  };

  const unarchiveFolder = async (folder) => {
    const ok = await confirm({ title: t('documents.unarchiveFolder'), message: t('documents.unarchiveFolderMessage', { name: folder.name }), confirmLabel: t('documents.unarchive'), variant: 'info' });
    if (!ok) return;
    try { await documentFolderService.unarchive(folder.id); refresh(); toast.success(t('documents.folderUnarchived')); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the folder' })); }
  };

  // Action sets reused by both list and card views. In the Archived view, Share/Move
  // give way to Unarchive (you restore an item before re-organizing it).
  const cloudActions = (d) => (
    <>
      <Action onClick={() => openCloudPreview(d)}>{t('documents.preview')}</Action>
      {d.web_view_link && <a className="text-primary-600 hover:underline" href={d.web_view_link} target="_blank" rel="noopener noreferrer">{t('documents.open')}</a>}
      {!archivedView && canManage(d.effective_permission) && <Action onClick={() => setShareTarget({ type: 'cloud', id: d.id, name: d.title })}>{t('documents.share')}</Action>}
      {!archivedView && canEdit(d.effective_permission) && <Action onClick={() => { setMoveTarget({ kind: 'cloud', item: d }); setMoveDest(d.document_folder_id || ''); }}>{t('documents.move')}</Action>}
      {!archivedView && canEdit(d.effective_permission) && <Action onClick={() => archiveDoc('cloud', d)}>{t('documents.archive')}</Action>}
      {archivedView && canEdit(d.effective_permission) && <Action onClick={() => unarchiveDoc('cloud', d)}>{t('documents.unarchive')}</Action>}
      {canEdit(d.effective_permission) && <Action danger onClick={() => deleteCloud(d)}>{t('common:actions.delete')}</Action>}
    </>
  );

  const salesActions = (d) => {
    // Public DocSend-style link: only uploaded (non-employee) files; Google docs
    // carry Google's own shareable link via "Open".
    const canShareLink = !archivedView && !d.is_employee_document && canEdit(d.effective_permission);
    const hasLink = !!d.share?.url;
    return (
      <>
        {salesPreviewable(d) && <Action onClick={() => openSalesPreview(d)}>{t('documents.preview')}</Action>}
        <Action onClick={() => openSalesNewTab(d)}>{t('documents.open')}</Action>
        <Action onClick={() => downloadSales(d)}>{t('documents.download')}</Action>
        {canShareLink && (
          hasLink
            ? (
              <>
                <Action onClick={() => copyShareLink(d)}>
                  {t('documents.copyShareLink')}{d.share.view_count != null ? ` · ${t('documents.views', { count: d.share.view_count })}` : ''}
                </Action>
                <Action danger onClick={() => revokeShareLink(d)}>{t('documents.revokeLink')}</Action>
              </>
            )
            : <Action onClick={() => copyShareLink(d)}>{t('documents.getShareLink')}</Action>
        )}
        {!archivedView && canManage(d.effective_permission) && <Action onClick={() => setShareTarget({ type: 'sales', id: d.id, name: d.name })}>{t('documents.share')}</Action>}
        {!archivedView && canEdit(d.effective_permission) && <Action onClick={() => { setMoveTarget({ kind: 'sales', item: d }); setMoveDest(d.document_folder_id || ''); }}>{t('documents.move')}</Action>}
        {!archivedView && canEdit(d.effective_permission) && <Action onClick={() => archiveDoc('sales', d)}>{t('documents.archive')}</Action>}
        {archivedView && canEdit(d.effective_permission) && <Action onClick={() => unarchiveDoc('sales', d)}>{t('documents.unarchive')}</Action>}
        {/* Employee-document mirrors are deleted from the HR module, not here. */}
        {canEdit(d.effective_permission) && !d.is_employee_document && <Action danger onClick={() => deleteSales(d)}>{t('common:actions.delete')}</Action>}
      </>
    );
  };

  const deleteSales = async (doc) => {
    const ok = await confirm({ title: t('documents.deleteDocument'), message: t('documents.deleteDocumentMessage', { name: doc.name }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await documentsService.remove(doc.id); loadContents(); toast.success(deleted('Document')); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the document' })); }
  };

  const deleteCloud = async (doc) => {
    const ok = await confirm({ title: t('documents.deleteDocument'), message: t('documents.deleteCloudMessage', { name: doc.title }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await cloudDocumentsService.remove(doc.id); loadContents(); toast.success(deleted('Document')); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the document' })); }
  };

  const folderOptions = [{ value: '', label: t('documents.allDocumentsRoot') }, ...folders.map((f) => ({ value: f.id, label: f.name }))];

  // Header actions (sets the top-bar title via PageHeader; holds Archived + Add New).
  const headerActions = (
    <>
      <Button size="sm" variant={archivedView ? 'primary' : 'secondary'} onClick={() => setArchivedView((v) => !v)}>
        {archivedView ? t('documents.backToActive') : t('documents.archived')}
      </Button>
      {!archivedView && (
        <div ref={addRef} className="relative">
          <Button size="sm" onClick={() => setAddOpen((o) => !o)} disabled={!currentCanEdit}>{`+ ${t('documents.addNew')}`}</Button>
          <FloatingPopover open={addOpen} anchorRef={addRef} onClose={() => setAddOpen(false)} placement="bottom-end" className="w-48 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
            {[
              { label: t('documents.newFolder'), onClick: () => setNewFolderOpen(true) },
              // Documents only go inside a folder — no Upload/Doc/Sheet at the root.
              ...(currentFolderId ? [
                { label: t('documents.uploadFile'), onClick: () => fileRef.current?.click() },
                // Disabled while drive status is still loading (null) or disconnected.
                { label: t('documents.newDoc'), onClick: () => openCloud('doc'), disabled: !driveReady },
                { label: t('documents.newSheet'), onClick: () => openCloud('sheet'), disabled: !driveReady },
              ] : []),
              ...(currentFolder && canManage(currentFolder.effective_permission)
                ? [{ label: t('documents.shareThisFolder'), onClick: () => setShareTarget({ type: 'folder', id: currentFolder.id, name: currentFolder.name }) }]
                : []),
            ].map((it) => (
              <button
                key={it.label}
                type="button"
                disabled={it.disabled}
                onClick={() => { setAddOpen(false); it.onClick(); }}
                className="flex w-full items-center gap-2 px-3 py-2 text-start text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {it.label}
              </button>
            ))}
          </FloatingPopover>
        </div>
      )}
    </>
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title={t('documents.title')} actions={headerActions} />

      <div className="flex min-h-0 min-w-0 flex-1 gap-4">
      {/* Folder panel (hidden in the global Archived view). Collapses to a slim rail
          so the documents content can be viewed wider. */}
      {!archivedView && (
        sidebarCollapsed ? (
          <div className="hidden shrink-0 md:block">
            <Tooltip title={t('documents.showFolders')} description={t('documents.showFoldersDesc')}>
            <button type="button" onClick={toggleSidebar} aria-label={t('documents.showFoldersLabel')}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition-colors hover:text-primary-600 hover:border-slate-300">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
            </Tooltip>
          </div>
        ) : (
          <aside className="hidden w-60 shrink-0 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 md:block">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800">{t('documents.folders')}</h2>
              <Tooltip title={t('documents.hideFolders')} description={t('documents.hideFoldersDesc')}>
              <button type="button" onClick={toggleSidebar} aria-label={t('documents.hideFoldersLabel')}
                className="text-slate-400 transition-colors hover:text-primary-600">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              </Tooltip>
            </div>
            <FolderTree folders={folders} currentFolderId={currentFolderId} onSelect={setCurrentFolderId} />
          </aside>
        )
      )}

      {/* Main content column — drop a file anywhere here to upload into the open folder. */}
      <div
        className="relative flex min-h-0 min-w-0 flex-1 flex-col"
        onDragOver={(e) => { if (!archivedView) { e.preventDefault(); setDragActive(true); } }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setDragActive(false); }}
        onDrop={(e) => {
          if (archivedView) return;
          e.preventDefault();
          setDragActive(false);
          handleUpload(e.dataTransfer.files);
        }}
      >
        {dragActive && !archivedView && (
          <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary-400 bg-primary-50/80 text-primary-700">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" /></svg>
            <p className="text-sm font-medium">{currentFolderId ? t('documents.dropToUpload') : t('documents.openFolderToUpload')}</p>
          </div>
        )}
        {/* Breadcrumb (active) or Archived heading */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {archivedView ? (
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8M10 12h4" /></svg>
              {t('documents.archivedDocuments')}
            </div>
          ) : currentFolderId ? (
            <div className="flex items-center gap-1 text-sm text-slate-500">
              <button type="button" onClick={() => setCurrentFolderId(null)} className="hover:text-primary-600">{t('documents.allDocuments')}</button>
              {breadcrumb.map((f) => (
                <span key={f.id} className="flex items-center gap-1">
                  <span className="text-slate-300">/</span>
                  <button type="button" onClick={() => setCurrentFolderId(f.id)} className="hover:text-primary-600">{f.name}</button>
                </span>
              ))}
            </div>
          ) : (
            <div />
          )}
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { handleUpload(e.target.files); e.target.value = ''; }} />
        </div>

        {!driveReady && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <span>{t('documents.connectDriveHint')}</span>
            {driveConnected === false && (
              <Button size="sm" variant="secondary" onClick={connectDrive}>{t('documents.connect')}</Button>
            )}
          </div>
        )}

        {loading ? (
          <LoadingState className="py-12" spinnerClassName="h-8 w-8" />
        ) : (
          <div className="space-y-4">
            {/* Child folders */}
            {contents.folders.length > 0 && (
              <div>
                {(currentFolderId || archivedView) && <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{t('documents.folders')}</h3>}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {contents.folders.map((f) => (
                    <div key={f.id} className="group flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 hover:shadow-sm">
                      <button type="button" onClick={() => { if (!archivedView) setCurrentFolderId(f.id); }} className={`flex min-w-0 flex-1 items-center gap-2 text-start ${archivedView ? 'cursor-default' : ''}`}>
                        <svg className="h-5 w-5 shrink-0 text-amber-500" fill="currentColor" viewBox="0 0 20 20"><path d="M2 5a2 2 0 012-2h4l2 2h6a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2V5z" /></svg>
                        <span className="truncate text-sm font-medium text-slate-700">{f.name}</span>
                        {f.is_system && <span className="shrink-0"><Badge color="gray">{t('documents.defaultFolder')}</Badge></span>}
                      </button>
                      <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                        {!archivedView && canManage(f.effective_permission) && (
                          <IconButton title={t('documents.share')} description={t('documents.shareFolderDesc')} onClick={() => setShareTarget({ type: 'folder', id: f.id, name: f.name })}>{ICONS.share}</IconButton>
                        )}
                        {!archivedView && canEdit(f.effective_permission) && !f.is_system && (
                          <IconButton title={t('documents.rename')} description={t('documents.renameFolderDesc')} onClick={() => { setRenameTarget(f); setRenameName(f.name); }}>{ICONS.rename}</IconButton>
                        )}
                        {!archivedView && canEdit(f.effective_permission) && !f.is_system && (
                          <IconButton title={t('documents.move')} description={t('documents.moveFolderDesc')} onClick={() => { setMoveTarget({ kind: 'folder', item: f }); setMoveDest(f.parent_id || ''); }}>{ICONS.move}</IconButton>
                        )}
                        {!archivedView && canEdit(f.effective_permission) && !f.is_system && (
                          <IconButton title={t('documents.archive')} description={t('documents.archiveFolderDesc')} onClick={() => archiveFolder(f)}>{ICONS.archive}</IconButton>
                        )}
                        {archivedView && canEdit(f.effective_permission) && (
                          <IconButton title={t('documents.unarchive')} description={t('documents.unarchiveFolderDesc')} onClick={() => unarchiveFolder(f)}>{ICONS.unarchive}</IconButton>
                        )}
                        {canManage(f.effective_permission) && !f.is_system && (
                          <IconButton title={t('common:actions.delete')} description={t('documents.deleteFolderDesc')} danger onClick={() => deleteFolder(f)}>{ICONS.trash}</IconButton>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Documents (uploads + Google) — hidden at a clean root; docs live inside folders. */}
            {(currentFolderId || archivedView || hasDocs) && (
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('documents.documents')}</h3>
                <div className="flex items-center gap-2">
                  {hasDocs && (
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t('documents.searchDocuments')}
                      className="w-48"
                    />
                  )}
                  <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                    <Tooltip title={t('documents.listView')} description={t('documents.listViewDesc')}>
                    <button type="button" onClick={() => setView('list')}
                      className={`rounded-md p-1.5 transition-colors ${viewMode === 'list' ? 'bg-white text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 10h16M4 14h16M4 18h16" /></svg>
                    </button>
                    </Tooltip>
                    <Tooltip title={t('documents.cardView')} description={t('documents.cardViewDesc')}>
                    <button type="button" onClick={() => setView('card')}
                      className={`rounded-md p-1.5 transition-colors ${viewMode === 'card' ? 'bg-white text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
                    </button>
                    </Tooltip>
                  </div>
                </div>
              </div>
              {!hasDocs ? (
                <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-sm text-slate-400">{archivedView ? t('documents.noArchivedDocuments') : t('documents.folderEmpty')}</p>
              ) : !hasFilteredDocs ? (
                <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-sm text-slate-400">{t('documents.noResults')}</p>
              ) : viewMode === 'list' ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {filteredCloud.map((d) => (
                    <Row key={`c-${d.id}`}
                      icon={<span className={`text-[10px] font-bold ${d.doc_type === 'sheet' ? 'text-green-600' : 'text-primary-600'}`}>{d.doc_type === 'sheet' ? 'XLS' : 'DOC'}</span>}
                      title={d.title} subtitle={`${d.doc_type === 'sheet' ? t('documents.googleSheet') : t('documents.googleDoc')}${d.created_by ? ` · ${d.created_by}` : ''}`}>
                      {cloudActions(d)}
                    </Row>
                  ))}
                  {filteredSales.map((d) => (
                    <Row key={`s-${d.id}`}
                      icon={<span className="text-[10px] font-bold text-slate-500">{t('documents.file')}</span>}
                      title={d.name} subtitle={`${formatBytes(d.size)}${d.uploaded_by ? ` · ${d.uploaded_by}` : ''} · ${d.created_at ? formatDate(d.created_at) : ''}`}>
                      {salesActions(d)}
                    </Row>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredCloud.map((d) => (
                    <DocCard key={`c-${d.id}`}
                      badge={d.doc_type === 'sheet' ? 'XLS' : 'DOC'}
                      badgeClass={d.doc_type === 'sheet' ? 'text-green-600' : 'text-primary-600'}
                      title={d.title} subtitle={`${d.doc_type === 'sheet' ? t('documents.googleSheet') : t('documents.googleDoc')}${d.created_by ? ` · ${d.created_by}` : ''}`}>
                      {cloudActions(d)}
                    </DocCard>
                  ))}
                  {filteredSales.map((d) => (
                    <DocCard key={`s-${d.id}`}
                      badge={t('documents.file')} badgeClass="text-slate-500"
                      title={d.name} subtitle={`${formatBytes(d.size)}${d.uploaded_by ? ` · ${d.uploaded_by}` : ''}`}>
                      {salesActions(d)}
                    </DocCard>
                  ))}
                </div>
              )}
            </div>
            )}
          </div>
        )}
      </div>
      </div>

      {/* New folder */}
      <Modal isOpen={newFolderOpen} onClose={() => setNewFolderOpen(false)} title={t('documents.newFolder')}
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setNewFolderOpen(false)}>{t('common:actions.cancel')}</Button><Button onClick={createFolder} disabled={!newFolderName.trim()} loading={creatingFolder}>{creatingFolder ? t('documents.creating') : t('documents.create')}</Button></div>}>
        <Input value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} placeholder={t('documents.folderName')} autoFocus disabled={creatingFolder} onKeyDown={(e) => e.key === 'Enter' && createFolder()} />
      </Modal>

      {/* Rename */}
      <Modal isOpen={!!renameTarget} onClose={() => setRenameTarget(null)} title={t('documents.renameFolder')}
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setRenameTarget(null)}>{t('common:actions.cancel')}</Button><Button onClick={renameFolder} disabled={!renameName.trim()}>{t('common:actions.save')}</Button></div>}>
        <Input value={renameName} onChange={(e) => setRenameName(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Enter' && renameFolder()} />
      </Modal>

      {/* Move */}
      <Modal isOpen={!!moveTarget} onClose={() => setMoveTarget(null)} title={t('documents.moveToFolder')}
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setMoveTarget(null)}>{t('common:actions.cancel')}</Button><Button onClick={doMove}>{t('documents.move')}</Button></div>}>
        <Select id="move-dest" label={t('documents.destination')} options={folderOptions} value={moveDest} onChange={(e) => setMoveDest(e.target.value)} />
      </Modal>

      {/* New cloud doc */}
      <Modal isOpen={cloudModalOpen} onClose={() => setCloudModalOpen(false)} title={cloudKind === 'sheet' ? t('documents.newSpreadsheet') : t('documents.newDocument')}
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCloudModalOpen(false)}>{t('common:actions.cancel')}</Button><Button onClick={createCloud} disabled={creatingCloud || !cloudTitle.trim()}>{creatingCloud ? t('documents.creating') : t('documents.create')}</Button></div>}>
        <Input value={cloudTitle} onChange={(e) => setCloudTitle(e.target.value)} placeholder={t('documents.titleLabel')} autoFocus onKeyDown={(e) => e.key === 'Enter' && createCloud()} />
        <p className="mt-2 text-xs text-slate-400">{t('documents.cloudCreatedHint')}</p>
      </Modal>

      {/* Preview (Google docs via embed, uploaded files via authed blob) */}
      <Modal isOpen={!!previewDoc} onClose={closePreview} title={previewDoc?.doc?.title || previewDoc?.doc?.name || t('documents.preview')} size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-3">
            {previewDoc?.kind === 'cloud'
              ? <a className="text-sm text-primary-600 hover:underline" href={previewDoc?.doc?.web_view_link} target="_blank" rel="noopener noreferrer">{t('documents.openInGoogle')}</a>
              : <a className="text-sm text-primary-600 hover:underline" href={previewDoc?.url} target="_blank" rel="noopener noreferrer">{t('documents.openInNewTab')}</a>}
            <Button variant="secondary" onClick={closePreview}>{t('documents.close')}</Button>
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

      {previewLoading && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/20">
          <Spinner className="h-8 w-8" />
        </div>
      )}

      {shareTarget && (
        <DocumentShareModal isOpen onClose={() => setShareTarget(null)} shareableType={shareTarget.type} shareableId={shareTarget.id} name={shareTarget.name} onChanged={refresh} />
      )}

      <ConfirmDialogEl />
    </div>
  );
}

function DocCard({ badge, badgeClass, title, subtitle, children }) {
  return (
    <div className="group flex flex-col rounded-xl border border-slate-200 bg-white p-4 hover:shadow-md">
      <div className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-bold ${badgeClass || 'text-slate-500'}`}>{badge}</div>
      <p className="truncate text-center text-sm font-medium text-slate-800" title={title}>{title}</p>
      <p className="mt-0.5 truncate text-center text-xs text-slate-400">{subtitle}</p>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs">{children}</div>
    </div>
  );
}
