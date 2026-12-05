import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { RecordsView } from '../../components';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Tooltip from '../../components/ui/Tooltip';
import vaultService from '../../services/vaultService';
import { folderOptions } from './vaultAccess';
import { getErrorMessage } from '../../utils/apiError';
import { fetchAllPages } from '../../utils/exportCsv';
import VaultItemFormModal from './VaultItemFormModal';
import DocumentShareModal from '../../components/documents/DocumentShareModal';
import AppIcon from './AppIcon';
import HoverQuickActions from '../../components/table/HoverQuickActions';
import PasswordCell from './PasswordCell';
import TotpCell from './TotpCell';
import BackupCodesCell from './BackupCodesCell';
import InstallExtensionButton from './InstallExtensionButton';
import { useTranslation } from 'react-i18next';

// Vault credentials are internal-only (no clients) and use two levels:
// view = can reveal the secret, manage = edit + re-share.

const dash = <span className="text-slate-300">—</span>;
const copyText = (val) =>
  (navigator.clipboard?.writeText ? navigator.clipboard.writeText(val).then(() => true).catch(() => false) : false);

/** Make a stored url/access_link safe for <a href> (scheme-less values become https). */
function hrefFor(link) {
  if (!link) return null;
  const s = String(link).trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  return `https://${s}`;
}

const SHARE_ICON = (
  <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z" />
);



/** Folder chip used in the table + detail page. */
export function FolderChip({ folder, onClick }) {
  if (!folder) return null;
  const body = (
    <span className="inline-flex max-w-[12rem] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: folder.color || '#94a3b8' }} />
      <span className="truncate">{folder.name}</span>
    </span>
  );
  if (!onClick) return body;
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(folder); }} className="hover:opacity-80">
      {body}
    </button>
  );
}

/** One row in the folder rail: selectable, with an optional hover menu. */
function RailRow({ active, onClick, label, color, count, menu, menuOpen, onMenuToggle }) {
  const { t } = useTranslation('billing');
  return (
    <div className={`group relative flex items-center rounded-lg ${active ? 'bg-primary-50 text-primary-700' : 'text-slate-700 hover:bg-slate-50'}`}>
      <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm">
        {color !== undefined ? (
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color || '#94a3b8' }} />
        ) : (
          <svg className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z" />
          </svg>
        )}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {typeof count === 'number' && (
          <span className={`ms-1 shrink-0 text-[11px] ${active ? 'text-primary-500' : 'text-slate-400'}`}>{count}</span>
        )}
      </button>
      {menu && (
        <>
          <button
            type="button"
            aria-label={t('vault.folderActions')}
            onClick={(e) => { e.stopPropagation(); onMenuToggle(); }}
            className={`me-1 shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 ${menuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20"><path d="M6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" /></svg>
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={onMenuToggle} aria-hidden="true" />
              <div className="absolute end-1 top-8 z-20 w-36 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                {menu.map((m) => (
                  <button
                    key={m.label}
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onMenuToggle(); m.onClick(); }}
                    className={`block w-full px-3 py-1.5 text-start text-sm hover:bg-slate-50 ${m.danger ? 'text-red-600' : 'text-slate-700'}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// Prefer server ACL flags; fall back to isAdmin until the API is deployed.
function canEdit(row, isAdmin) {
  if (typeof row?.can_edit === 'boolean') return row.can_edit;
  return !!isAdmin;
}
function canManage(row, isAdmin) {
  if (typeof row?.can_manage === 'boolean') return row.can_manage;
  return !!isAdmin;
}

/**
 * Lists vault items of a given `type` ('subscription' | 'login' | 'all') in the
 * shared DataTable. Search is server-side; sorting is client-side so the row
 * number stays consistent. Kebab actions (Edit/Share/Delete) follow per-row
 * `can_edit` / `can_manage` ACL from the API; view-only recipients only Open + reveal.
 */
// isAdmin = may create/share; seesAll = org owner / super-admin (sees every item,
// so an empty list really is an empty vault rather than "nothing shared yet").
export default function VaultItemList({ type, isAdmin, seesAll = isAdmin }) {
  const { t } = useTranslation('billing');
  const VAULT_PERMS = [
    { value: 'view', label: t('vault.perms.view') },
    { value: 'manage', label: t('vault.perms.manage') },
  ];
  const VAULT_FOLDER_DESCRIPTION = t('vault.folderShareDescription');
  const [confirm, ConfirmDialogEl] = useConfirm();
  const isSub = type === 'subscription';
  // App Vault lists every credential the user can see — logins (saved from the
  // extension) AND subscriptions — so nothing is hidden by a type filter.
  const showAll = !type || type === 'all';
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const toast = useToast();
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [filterValues, setFilterValues] = useState({ type: '' });

  // Auto-open the create form when arriving from Quick Add (/ourapps?action=create).
  // Admin-gated — employees have no "+ Add" affordance, so don't pop an empty modal.
  const [formOpen, setFormOpen] = useState(() => isAdmin && searchParams.get('action') === 'create');
  const [editItem, setEditItem] = useState(null);
  const [shareItem, setShareItem] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedRows, setSelectedRows] = useState([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Folders (flat, shareable as a unit). folderId: '' = all items, 'none' = unfiled, id = one folder.
  const [folders, setFolders] = useState([]);
  const [folderId, setFolderId] = useState(() => searchParams.get('folder') || '');
  const [folderModal, setFolderModal] = useState(null); // { mode: 'create' | 'rename', folder?, name }
  const [folderSaving, setFolderSaving] = useState(false);
  const [folderMenuId, setFolderMenuId] = useState(null);
  const [shareFolder, setShareFolder] = useState(null);
  const [moveTarget, setMoveTarget] = useState(null); // { ids: number[], value: '' | folderId, current? }
  const [moving, setMoving] = useState(false);

  // Collapse the whole folder panel to a slim rail so the table reads wider
  // (same pattern as Documents). Remembered per browser.
  const [railCollapsed, setRailCollapsed] = useState(() => {
    try { return localStorage.getItem('nexcrm_vault_sidebar_collapsed') === '1'; } catch { return false; }
  });
  const toggleRail = () => setRailCollapsed((c) => {
    const next = !c;
    try { localStorage.setItem('nexcrm_vault_sidebar_collapsed', next ? '1' : '0'); } catch { /* ignore */ }
    return next;
  });

  const fetchFolders = useCallback(async () => {
    try {
      const res = await vaultService.listFolders();
      setFolders(res?.data?.folders || []);
    } catch {
      // The rail is optional — the list still works without it.
    }
  }, []);

  useEffect(() => { fetchFolders(); }, [fetchFolders]);

  const selectedFolder = useMemo(
    () => folders.find((f) => String(f.id) === String(folderId)) || null,
    [folders, folderId],
  );

  const selectFolder = (value) => {
    setFolderId(value);
    setSelectedRows([]);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('folder', value); else next.delete('folder');
    setSearchParams(next, { replace: true });
  };

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      // The backend paginates (per_page capped at 100), so page through every
      // page — otherwise orgs with 100+ items silently lose the overflow, and
      // the client-side type filter/sort + metric cards only see the first page.
      const params = showAll ? { search } : { type, search };
      if (folderId) params.folder_id = folderId;
      setItems(await fetchAllPages(vaultService.listItems, params));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: 'items' }));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, search, showAll, folderId]);

  // ----- folder actions -----
  const saveFolder = async () => {
    const name = (folderModal?.name || '').trim();
    if (!name) return;
    setFolderSaving(true);
    try {
      if (folderModal.mode === 'rename') {
        await vaultService.updateFolder(folderModal.folder.id, { name });
        toast.success(t('vault.folderRenamed'));
        setFolderModal(null);
        fetchFolders();
        fetchItems();
      } else {
        const res = await vaultService.createFolder({ name });
        toast.success(t('vault.folderCreated'));
        setFolderModal(null);
        await fetchFolders();
        if (res?.data?.id) selectFolder(String(res.data.id));
      }
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'the folder' }));
    } finally {
      setFolderSaving(false);
    }
  };

  const confirmDeleteFolder = async (folder) => {
    const n = folder.items_count || 0;
    const ok = await confirm({
      title: t('vault.deleteFolder'),
      message: t('vault.deleteFolderMessage', { name: folder.name, count: n }),
      confirmLabel: t('vault.deleteFolderConfirmLabel'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      const res = await vaultService.deleteFolder(folder.id);
      toast.success(res?.message || t('vault.folderDeleted'));
      if (String(folderId) === String(folder.id)) selectFolder('');
      fetchFolders();
      fetchItems();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'the folder' }));
    }
  };

  const doMove = async () => {
    if (!moveTarget?.ids?.length) return;
    setMoving(true);
    try {
      const res = await vaultService.moveItems(moveTarget.ids, moveTarget.value ? Number(moveTarget.value) : null);
      if (res?.data?.failed?.length) toast.error(res?.message || t('vault.someCredentialsNotMoved'));
      else toast.success(res?.message || t('vault.moved'));
      setMoveTarget(null);
      setSelectedRows([]);
      fetchFolders();
      fetchItems();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'move', entity: 'the credentials' }));
    } finally {
      setMoving(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(fetchItems, 300);
    return () => clearTimeout(t);
  }, [fetchItems]);

  // Strip the one-shot Quick Add trigger from the URL after we've consumed it,
  // so switching tabs or remounting doesn't re-open the form.
  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      next.delete('type');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAdd = () => { setEditItem(null); setFormOpen(true); };

  const confirmDelete = async (target) => {
    if (!target) return;
    const ok = await confirm({
      title: t('vault.deleteItem'),
      message: t('vault.deleteItemMessage', { name: target.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await vaultService.deleteItem(target.id);
      toast.success(t('vault.itemDeleted'));
      fetchItems();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'the item' }));
    } finally {
      setDeleting(false);
    }
  };

  // App Vault mixes apps/subscriptions and saved logins, so a Type quick-filter
  // is only meaningful there; fixed-type lists pass no filters (button hidden).
  const filters = useMemo(() => (showAll ? [{
    key: 'type',
    label: t('vault.type'),
    options: [
      { value: '', label: t('vault.allTypes') },
      { value: 'subscription', label: t('vault.appsAndSubscriptions') },
      { value: 'login', label: t('vault.logins') },
    ],
  }] : []), [showAll]);

  // Client-side type filter + sort so the table stays stable across reveals.
  const rows = useMemo(() => {
    let arr = [...items];
    if (filterValues.type) arr = arr.filter((r) => r.type === filterValues.type);
    if (sortBy) {
      arr.sort((a, b) => {
        const av = (a[sortBy] ?? '').toString().toLowerCase();
        const bv = (b[sortBy] ?? '').toString().toLowerCase();
        if (av < bv) return sortOrder === 'asc' ? -1 : 1;
        if (av > bv) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return arr;
  }, [items, sortBy, sortOrder, filterValues]);

  const handleCellSave = async (row, key, value) => {
    if (!canEdit(row, isAdmin)) throw new Error(t('vault.noPermissionEdit'));
    let v = value;
    const prev = { [key]: row[key] };
    setItems((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try { await vaultService.updateItem(row.id, { [key]: v }); }
    catch (err) { setItems((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = useMemo(() => {
    const cols = [
      {
        // Inline rename is gated in handleCellSave via can_edit ACL.
        key: 'name', label: t('vault.name'), editable: true, editType: 'text',
        render: (_, row) => (
          <span className="inline-flex min-w-0 items-center gap-2">
            <AppIcon name={row.name} url={row.url || row.access_link} iconUrl={row.icon_url} size={28} />
            <span className="min-w-0">
              <span className="block truncate font-medium text-slate-800">{row.name}</span>
              {showAll && (
                <span className="mt-0.5 block text-[11px] text-slate-400">
                  {row.type === 'login' ? t('vault.login') : t('vault.app')}
                </span>
              )}
            </span>
          </span>
        ),
      },
      {
        key: 'folder', label: t('vault.folder'), sortable: false,
        render: (_, row) => (row.folder ? <FolderChip folder={row.folder} onClick={(f) => selectFolder(String(f.id))} /> : dash),
      },
      {
        key: 'link', label: t('vault.link'), sortable: false,
        render: (_, row) => {
          const link = row.url || row.access_link;
          const href = hrefFor(link);
          if (!href) return dash;
          return (
            <a href={href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex max-w-[16rem] items-center gap-1 truncate text-primary-600 hover:underline">
              <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" /></svg>
              <span className="truncate">{link}</span>
            </a>
          );
        },
      },
      {
        key: 'username', label: t('vault.username'), sortable: false,
        render: (_, row) => {
          if (!row.username) return dash;
          const acts = [
            { key: 'copy', icon: 'copy', label: t('vaultCells.copy'), onClick: () => copyText(row.username) },
          ];
          return (
            <span className="relative flex min-w-0 max-w-full items-center gap-2">
              <span className="min-w-0 flex-shrink truncate font-medium text-slate-700">{row.username}</span>
              <HoverQuickActions actions={acts} />
            </span>
          );
        },
      },
      { key: 'password', label: t('vault.password'), sortable: false, render: (_, row) => <PasswordCell itemId={row.id} hasSecret={row.has_secret} /> },
      { key: 'totp', label: t('vault.twoFa'), sortable: false, render: (_, row) => <TotpCell item={row} /> },
      { key: 'backup_codes', label: t('vault.backupCodes'), sortable: false, render: (_, row) => <BackupCodesCell item={row} onChanged={fetchItems} /> },
    ];
    if (showAll) {
      cols.splice(1, 0, {
        key: 'type', label: t('vault.type'), sortable: true,
        render: (_, row) => (
          <Badge color={row.type === 'login' ? 'gray' : 'blue'}>
            {row.type === 'login' ? t('vault.login') : t('vault.app')}
          </Badge>
        ),
      });
    }
    return cols;
  }, [fetchItems, showAll]);

  // Per-row actions honour server ACL (creators + manage-shares can edit/share/delete;
  // org-admins always can via can_* flags). View-only recipients only get Open.
  // DataTable RowActionMenu filters with action.hidden?.(row).
  // View / Edit / Share / Delete render as an always-visible icon strip (the
  // shared DataTable inlines View/Edit/Delete by label and anything with an
  // `icon`); "Move to folder…" stays in the kebab.
  const actions = useMemo(() => [
    { label: t('vault.view'), onClick: (row) => navigate(`/ourapps/${row.id}`) },
    {
      label: t('vault.edit'),
      hidden: (row) => !canEdit(row, isAdmin),
      onClick: (row) => { setEditItem(row); setFormOpen(true); },
    },
    {
      label: t('vault.share'),
      icon: SHARE_ICON,
      hidden: (row) => !canManage(row, isAdmin),
      onClick: (row) => setShareItem(row),
    },
    {
      label: t('vault.moveToFolderEllipsis'),
      hidden: (row) => !canEdit(row, isAdmin),
      onClick: (row) => setMoveTarget({ ids: [row.id], value: row.vault_folder_id ? String(row.vault_folder_id) : '', current: row.folder }),
    },
    {
      label: t('vault.delete'),
      variant: 'danger',
      hidden: (row) => !canManage(row, isAdmin),
      onClick: (row) => confirmDelete(row),
    },
  ], [navigate, isAdmin]);

  const handleBulkDelete = useCallback(async () => {
    if (selectedRows.length === 0) return;
    const ok = await confirm({
      title: t('vault.deleteItems'),
      message: t('vault.deleteItemsMessage', { count: selectedRows.length }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    setBulkDeleting(true);
    try {
      const results = await Promise.allSettled(selectedRows.map((id) => vaultService.deleteItem(id)));
      const failed = results.filter((r) => r.status === 'rejected').length;
      const okCount = results.length - failed;
      if (okCount > 0) {
        if (failed) toast.error(t('vault.deletedPartial', { ok: okCount, failed }));
        else toast.success(t('vault.deletedItems', { count: okCount }));
      } else {
        toast.error(t('vault.couldNotDeleteSelected'));
      }
      setSelectedRows([]);
      fetchItems();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'the selected items' }));
    } finally {
      setBulkDeleting(false);
    }
  }, [selectedRows, fetchItems, confirm]);

  // Selection only for rows the user can manage (avoids bulk-delete 403 noise).
  const selectable = useMemo(() => rows.some((r) => canManage(r, isAdmin)), [rows, isAdmin]);

  const bulkActions = useMemo(() => (selectable ? [
    { label: t('vault.moveToEllipsis'), onClick: () => setMoveTarget({ ids: selectedRows, value: '' }) },
    { label: bulkDeleting ? t('vault.deleting') : t('vault.delete'), variant: 'danger', onClick: handleBulkDelete },
  ] : []), [selectable, bulkDeleting, handleBulkDelete, selectedRows]);

  // First-time empty state: only when the vault is genuinely empty (not a
  // no-results search/filter). RecordsView's emptyMessage is a plain string, so
  // we render a fuller explanatory card above the table instead.
  const showEmptyState =
    !loading && rows.length === 0 && !search.trim() && !filterValues.type && !folderId;

  const folderEmptyMessage = folderId === 'none'
    ? t('vault.noUnfiled')
    : t('vault.noCredentialsInFolder', { name: selectedFolder?.name || t('vault.thisFolder') });

  // Collapsed: a slim icon rail that stays useful — every folder is still one
  // click away (tooltip shows the name + count), so the space isn't wasted.
  const railIconBtn = (active) =>
    `flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
      active ? 'bg-primary-50 text-primary-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
    }`;
  const folderRail = railCollapsed ? (
    <aside className="hidden w-12 shrink-0 flex-col items-center gap-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 md:flex">
      <Tooltip title={t('vault.showFolders')} description={t('vault.showFoldersDesc')}>
        <button type="button" onClick={toggleRail} aria-label={t('vault.showFoldersLabel')} className={railIconBtn(false)}>
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </Tooltip>
      <div className="my-1 h-px w-6 bg-slate-200" />
      <Tooltip title={t('vault.allItems')} description={t('vault.allItemsDesc')}>
        <button type="button" onClick={() => selectFolder('')} aria-label={t('vault.allItems')} className={railIconBtn(folderId === '')}>
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
          </svg>
        </button>
      </Tooltip>
      <Tooltip title={t('vault.unfiled')} description={t('vault.unfiledDesc')}>
        <button type="button" onClick={() => selectFolder('none')} aria-label={t('vault.unfiled')} className={railIconBtn(folderId === 'none')}>
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z" />
          </svg>
        </button>
      </Tooltip>
      {folders.length > 0 && <div className="my-1 h-px w-6 bg-slate-200" />}
      {folders.map((f) => (
        <Tooltip key={f.id} title={f.name} description={t('vault.credentialsCount', { count: f.items_count || 0 })}>
          <button
            type="button"
            onClick={() => selectFolder(String(f.id))}
            aria-label={f.name}
            className={railIconBtn(String(folderId) === String(f.id))}
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" style={{ color: f.color || undefined }}>
              <path d="M19.5 21a3 3 0 0 0 3-3v-4.5a3 3 0 0 0-3-3h-15a3 3 0 0 0-3 3V18a3 3 0 0 0 3 3h15ZM1.5 10.146V6a3 3 0 0 1 3-3h5.379a2.25 2.25 0 0 1 1.59.659l2.122 2.121c.14.141.331.22.53.22H19.5a3 3 0 0 1 3 3v1.146A4.483 4.483 0 0 0 19.5 9h-15a4.483 4.483 0 0 0-3 1.146Z" />
            </svg>
          </button>
        </Tooltip>
      ))}
      <div className="my-1 h-px w-6 bg-slate-200" />
      <Tooltip title={t('vault.newFolder')} description={t('vault.newFolderDesc')}>
        <button type="button" onClick={() => setFolderModal({ mode: 'create', name: '' })} aria-label={t('vault.newFolder')} className={railIconBtn(false)}>
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
        </button>
      </Tooltip>
    </aside>
  ) : (
    <aside className="hidden w-56 shrink-0 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 md:block">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-800">{t('vault.folders')}</h2>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setFolderModal({ mode: 'create', name: '' })}
            aria-label={t('vault.newFolder')}
            title={t('vault.newFolder')}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-primary-600"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
          </button>
          <Tooltip title={t('vault.hideFolders')} description={t('vault.hideFoldersDesc')}>
            <button
              type="button"
              onClick={toggleRail}
              aria-label={t('vault.hideFoldersLabel')}
              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-primary-600"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          </Tooltip>
        </div>
      </div>
      <nav className="space-y-0.5">
        <RailRow active={folderId === ''} onClick={() => selectFolder('')} label={t('vault.allItems')} />
        <RailRow active={folderId === 'none'} onClick={() => selectFolder('none')} label={t('vault.unfiled')} />
        {folders.length > 0 && (
          <p className="mb-1 mt-3 px-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">{t('vault.folders')}</p>
        )}
        {folders.map((f) => (
          <RailRow
            key={f.id}
            active={String(folderId) === String(f.id)}
            onClick={() => selectFolder(String(f.id))}
            label={f.name}
            color={f.color || null}
            count={f.items_count}
            menu={f.can_manage ? [
              { label: t('vault.share'), onClick: () => setShareFolder(f) },
              { label: t('vault.rename'), onClick: () => setFolderModal({ mode: 'rename', folder: f, name: f.name }) },
              { label: t('vault.delete'), danger: true, onClick: () => confirmDeleteFolder(f) },
            ] : null}
            menuOpen={folderMenuId === f.id}
            onMenuToggle={() => setFolderMenuId((cur) => (cur === f.id ? null : f.id))}
          />
        ))}
        {folders.length === 0 && (
          <p className="mt-3 px-2 text-xs leading-relaxed text-slate-400">
            {t('vault.noFoldersYet')}
          </p>
        )}
      </nav>
    </aside>
  );

  const metrics = [
    { label: t('vault.items'), value: (rows || []).length },
    { label: t('vault.apps'), value: (rows || []).filter((r) => r.type === 'subscription').length },
    { label: t('vault.loginsLabel'), value: (rows || []).filter((r) => r.type === 'login').length },
    { label: t('vault.withPassword'), value: (rows || []).filter((r) => r.has_secret).length },
    { label: t('vault.with2fa'), value: (rows || []).filter((r) => r.has_totp).length },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-4">
      {folderRail}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {showEmptyState && (
        <Card className="mb-4">
          <div className="flex flex-col items-center px-4 py-8 text-center">
            <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-600">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
              </svg>
            </span>
            <h3 className="text-base font-semibold text-slate-900">
              {seesAll ? t('vault.emptyVaultTitle') : t('vault.nothingSharedTitle')}
            </h3>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              {seesAll
                ? t('vault.emptyVaultDesc')
                : isAdmin
                  ? t('vault.emptyAdminDesc')
                  : t('vault.emptyMemberDesc')}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <InstallExtensionButton />
              {isAdmin && (
                <Button onClick={openAdd}>{showAll || isSub ? t('vault.addNewApp') : t('vault.addCredentialButton')}</Button>
              )}
            </div>
          </div>
        </Card>
      )}

      <RecordsView
        moduleLabel={t('vault.title')}
        storageKey={`vault-${type || 'all'}`}
        columns={columns}
        data={rows}
        metrics={metrics}
        loading={loading}
        emptyMessage={folderId ? folderEmptyMessage : (seesAll ? t('vault.noItemsYet', { kind: showAll ? t('vault.kindItems') : (isSub ? t('vault.kindApps') : t('vault.kindCredentials')) }) : t('vault.nothingSharedTitle'))}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('vault.searchPlaceholder', { kind: showAll ? t('vault.kindAppVault') : (isSub ? t('vault.kindApps') : t('vault.kindCredentials')) })}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        actions={actions}
        selectable={selectable}
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        onCellSave={handleCellSave}
        bulkActions={bulkActions}
        primaryActionLeading={<InstallExtensionButton />}
        primaryAction={isAdmin ? { label: showAll || isSub ? t('vault.addNewApp') : t('vault.addCredentialButton'), onClick: openAdd } : null}
        importConfig={{ target: 'vault_item', label: t('vault.title'), onImported: fetchItems }}
        allowedViewTypes={['table']}
      />

      </div>

      <VaultItemFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => { toast.success(t('vault.itemSaved')); fetchItems(); fetchFolders(); }}
        type={editItem ? (editItem.type || 'subscription') : (showAll ? 'subscription' : type)}
        item={editItem}
        folders={folders}
        defaultFolderId={selectedFolder?.can_manage ? selectedFolder.id : ''}
      />
      <DocumentShareModal
        isOpen={Boolean(shareFolder)}
        onClose={() => setShareFolder(null)}
        shareableType="vault_folder"
        shareableId={shareFolder?.id}
        name={shareFolder ? t('vault.folderShareSuffix', { name: shareFolder.name }) : ''}
        allowClients={false}
        permissions={VAULT_PERMS}
        description={VAULT_FOLDER_DESCRIPTION}
        onChanged={() => { fetchFolders(); fetchItems(); }}
      />
      <Modal
        isOpen={Boolean(folderModal)}
        onClose={() => setFolderModal(null)}
        title={folderModal?.mode === 'rename' ? t('vault.renameFolder') : t('vault.newFolderTitle')}
        size="sm"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setFolderModal(null)} disabled={folderSaving}>{t('common:actions.cancel')}</Button>
            <Button onClick={saveFolder} disabled={folderSaving || !(folderModal?.name || '').trim()}>
              {folderSaving ? t('common:actions.saving') : (folderModal?.mode === 'rename' ? t('common:actions.save') : t('vault.createFolder'))}
            </Button>
          </>
        )}
      >
        <form onSubmit={(e) => { e.preventDefault(); saveFolder(); }} className="space-y-3">
          <Input
            label={t('vault.folderName')}
            id="vf-name"
            value={folderModal?.name || ''}
            onChange={(e) => setFolderModal((m) => ({ ...m, name: e.target.value }))}
            placeholder={t('vault.folderNamePlaceholder')}
            autoFocus
            required
          />
          {folderModal?.mode !== 'rename' && (
            <p className="text-xs text-slate-400">{t('vault.folderHint')}</p>
          )}
        </form>
      </Modal>
      <Modal
        isOpen={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        title={moveTarget?.ids?.length > 1 ? t('vault.moveCredentialsTitle', { count: moveTarget.ids.length }) : t('vault.moveToFolder')}
        size="sm"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setMoveTarget(null)} disabled={moving}>{t('common:actions.cancel')}</Button>
            <Button onClick={doMove} disabled={moving}>{moving ? t('vault.moving') : t('vault.move')}</Button>
          </>
        )}
      >
        <div className="space-y-3">
          <Select
            label={t('vault.folder')}
            id="vf-move"
            options={folderOptions(folders, moveTarget?.current)}
            value={moveTarget?.value ?? ''}
            onChange={(e) => setMoveTarget((m) => ({ ...m, value: e.target.value }))}
          />
          <p className="text-xs text-slate-400">{t('vault.moveHint')}</p>
        </div>
      </Modal>
      <DocumentShareModal
        isOpen={Boolean(shareItem)}
        onClose={() => setShareItem(null)}
        shareableType="vault"
        shareableId={shareItem?.id}
        name={shareItem?.name}
        allowClients={false}
        permissions={VAULT_PERMS}
        description={t('vault.shareDescription')}
        onChanged={fetchItems}
      />

      <ConfirmDialogEl />
    </div>
  );
}
