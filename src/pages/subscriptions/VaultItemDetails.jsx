import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge, Card, Button, LoadingState, EmptyState, ErrorState,
  RecordDetailShell, RecordMetaCard, InlineField,
} from '../../components';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import { FolderChip } from './VaultItemList';
import { folderOptions, vaultAccessLabel } from './vaultAccess';
import { getErrorMessage } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import { saved } from '../../constants/messages';
import vaultService from '../../services/vaultService';
import AppIcon from './AppIcon';
import VaultSecretsPanel from './VaultSecretsPanel';
import VaultItemFormModal from './VaultItemFormModal';
import DocumentShareModal from '../../components/documents/DocumentShareModal';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useTranslation } from 'react-i18next';


const ICONS = {
  overview: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
};

/** Scheme-safe href for a stored url/access_link. */
function hrefFor(link) {
  if (!link) return null;
  const s = String(link).trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  return `https://${s}`;
}

export default function VaultItemDetails() {
  const { t } = useTranslation('billing');
  const VAULT_PERMS = [
    { value: 'view', label: t('vault.perms.view') },
    { value: 'manage', label: t('vault.perms.manage') },
  ];
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);
  // Which encrypted field the edit form should focus when opened from a
  // panel button ("Add password", "Replace codes", …); null = plain Edit.
  const [editFocus, setEditFocus] = useState(null);
  const [folders, setFolders] = useState([]);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveValue, setMoveValue] = useState('');
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    vaultService.listFolders()
      .then((res) => setFolders(res?.data?.folders || []))
      .catch(() => {});
  }, []);

  const fetchItem = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await vaultService.getItem(id);
      setItem(res.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the item' }));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchItem(); }, [fetchItem]);

  // Non-secret fields only — the encrypted secret/notes/2FA are changed via the
  // form modal, never inline (they're never returned by getItem).
  const saveField = async (field, value) => {
    if (!item?.can_edit) {
      toast.error(t('vault.noPermissionEdit'));
      throw new Error('forbidden');
    }
    await vaultService.updateItem(id, { [field]: value === '' ? null : value });
    await fetchItem({ silent: true });
    toast.success(saved);
  };

  const handleDelete = async () => {
    if (!item?.can_manage) {
      toast.error(t('vault.noPermissionDelete'));
      return;
    }
    const ok = await confirm({ title: t('vault.deleteItem'), message: t('vault.deleteItemMessage', { name: item.name }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await vaultService.deleteItem(id); navigate('/ourapps'); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the item' })); }
  };

  const openMove = () => {
    setMoveValue(item?.vault_folder_id ? String(item.vault_folder_id) : '');
    setMoveOpen(true);
  };

  const doMove = async () => {
    setMoving(true);
    try {
      const res = await vaultService.moveItems([Number(id)], moveValue ? Number(moveValue) : null);
      if (res?.data?.failed?.length) toast.error(res?.message || t('vault.couldNotMoveCredential'));
      else toast.success(res?.message || t('vault.moved'));
      setMoveOpen(false);
      await fetchItem({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'move', entity: 'the credential' }));
    } finally {
      setMoving(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchItem} />;
  if (!item) return <EmptyState title={t('vaultDetails.itemNotFound')} />;

  const isSub = item.type === 'subscription';
  // Prefer ACL flags from the resource; if missing (pre-deploy), allow edit so
  // the detail page stays usable for admins/creators (API still enforces policy).
  const canEdit = item.can_edit !== false;
  const canManage = item.can_manage !== false;
  const link = item.url || item.access_link;
  const linkHref = hrefFor(link);
  const avatar = (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl">
      <AppIcon name={item.name} url={link} iconUrl={item.icon_url} size={40} />
    </div>
  );
  const badges = <Badge color={isSub ? 'blue' : 'gray'}>{isSub ? t('vault.app') : t('vault.login')}</Badge>;
  const subtitle = <span>{item.username || '—'}</span>;

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      {linkHref && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => window.open(linkHref, '_blank', 'noopener,noreferrer')}
        >
          {t('vaultDetails.openLink')}
        </Button>
      )}
      {canManage && (
        <Button variant="secondary" size="sm" onClick={() => setSharing(true)}>{t('vault.share')}</Button>
      )}
      {canEdit && (
        <Button variant="secondary" size="sm" onClick={() => { setEditFocus(null); setEditing(true); }}>{t('vault.edit')}</Button>
      )}
    </div>
  );

  const menuItems = [
    ...(canEdit ? [{ label: t('vault.moveToFolderEllipsis'), onClick: openMove }] : []),
    ...(canManage ? [{ label: t('vault.deleteItem'), danger: true, onClick: handleDelete }] : []),
  ];

  return (
    <>
      <RecordDetailShell
        pageTitle={item.name}
        avatar={avatar}
        title={item.name}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate('/ourapps')}
        backLabel={t('vaultDetails.backLabel')}
        actions={headerActions}
        menuItems={menuItems}
        tabs={[{ key: 'overview', label: t('vaultDetails.overview'), icon: ICONS.overview }]}
        activeTab="overview"
        onTabChange={() => {}}
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <Card className="!p-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('vaultDetails.details')}</h3>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <InlineField
                  label={t('vaultDetails.name')}
                  value={item.name}
                  onSave={canEdit ? (v) => saveField('name', v) : undefined}
                />
                <InlineField
                  label={t('vaultDetails.username')}
                  value={item.username}
                  copyable
                  onSave={canEdit ? (v) => saveField('username', v) : undefined}
                />
                {isSub ? (
                  <InlineField
                    label={t('vaultDetails.accessLink')}
                    value={item.access_link}
                    copyable
                    onSave={canEdit ? (v) => saveField('access_link', v) : undefined}
                  />
                ) : (
                  <InlineField
                    label={t('vaultDetails.url')}
                    value={item.url}
                    copyable
                    onSave={canEdit ? (v) => saveField('url', v) : undefined}
                  />
                )}
              </div>
              <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-400">{t('vaultDetails.folder')}</p>
                  <div className="flex items-center gap-2">
                    {item.folder ? (
                      <FolderChip folder={item.folder} onClick={(f) => navigate(`/ourapps?folder=${f.id}`)} />
                    ) : (
                      <span className="text-sm text-slate-400">{t('vaultDetails.unfiled')}</span>
                    )}
                    {canEdit && (
                      <button type="button" onClick={openMove} className="text-xs font-medium text-primary-600 hover:text-primary-700">
                        {item.folder ? t('vaultDetails.move') : t('vaultDetails.addToFolder')}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-400">{t('vaultDetails.yourAccess')}</p>
                  <p className="text-sm text-slate-600">
                    {vaultAccessLabel(item.access_via)}
                    {' '}
                    <span className="text-slate-400">{canManage ? t('vaultDetails.manageSuffix') : canEdit ? t('vaultDetails.editSuffix') : t('vaultDetails.viewSuffix')}</span>
                  </p>
                </div>
              </div>
              <VaultSecretsPanel
                item={item}
                canEdit={canEdit}
                onEdit={(field) => { setEditFocus(field); setEditing(true); }}
                onChanged={() => fetchItem({ silent: true })}
              />
            </Card>
          </div>
          <div className="space-y-3">
            <RecordMetaCard
              createdAt={item.created_at}
              updatedAt={item.updated_at}
              owner={item.creator?.name}
            />
          </div>
        </div>
      </RecordDetailShell>

      {canEdit && (
        <VaultItemFormModal
          isOpen={editing}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); setEditFocus(null); fetchItem({ silent: true }); toast.success(saved); }}
          type={item.type || 'subscription'}
          item={item}
          folders={folders}
          focusField={editFocus}
        />
      )}
      {canEdit && (
        <Modal
          isOpen={moveOpen}
          onClose={() => setMoveOpen(false)}
          title={t('vaultDetails.moveToFolder')}
          size="sm"
          footer={(
            <>
              <Button variant="secondary" onClick={() => setMoveOpen(false)} disabled={moving}>{t('common:actions.cancel')}</Button>
              <Button onClick={doMove} disabled={moving}>{moving ? t('vault.moving') : t('vault.move')}</Button>
            </>
          )}
        >
          <div className="space-y-3">
            <Select
              label={t('vaultDetails.folder')}
              id="vd-move"
              options={folderOptions(folders, item.folder)}
              value={moveValue}
              onChange={(e) => setMoveValue(e.target.value)}
            />
            <p className="text-xs text-slate-400">{t('vaultDetails.moveHint')}</p>
          </div>
        </Modal>
      )}
      {canManage && (
        <DocumentShareModal
          isOpen={sharing}
          onClose={() => setSharing(false)}
          shareableType="vault"
          shareableId={item.id}
          name={item.name}
          allowClients={false}
          permissions={VAULT_PERMS}
          description={t('vault.shareDescription')}
          onChanged={() => fetchItem({ silent: true })}
        />
      )}
      <ConfirmDialogEl />
    </>
  );
}
