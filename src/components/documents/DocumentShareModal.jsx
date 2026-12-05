import { useCallback, useEffect, useMemo, useState } from 'react';
import Modal from '../ui/Modal';
import Select from '../ui/Select';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import LoadingState from '../ui/LoadingState';
import { useConfirm } from '../ui/ConfirmDialog';
import documentShareService from '../../services/documentShareService';
import employeeService from '../../services/employeeService';
import clientService from '../../services/clientService';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { useTranslation } from 'react-i18next';
import { fetchAllPages } from '../../utils/exportCsv';

// Permission labels are resolved through i18n at render time (docs.perm*).

// Audience kinds, ordered Employees → Departments → Clients. Labels are
// resolved through i18n at render time (docs.kind*).
const KINDS = {
  user: { labelKey: 'docs.kindEmployee', badge: 'blue' },
  department: { labelKey: 'docs.kindDepartment', badge: 'orange' },
  client: { labelKey: 'docs.kindClient', badge: 'green' },
};

// Pull the array out of an ApiResponse wrapper (handles plain arrays + paginated).
const pick = (w) => w?.data?.items ?? w?.data ?? [];

/**
 * Manage who can access a shareable — employees, HR departments, and (optionally)
 * clients — each at view / edit / manage. One search picker adds anyone; the list
 * below shows everyone with access. Folder grants cascade to contents.
 *
 * Reused for Vault credentials (shareableType="vault"): pass `allowClients={false}`
 * (internal-only), a 2-level `permissions` set (View reveal / Manage), and a vault
 * `description`. The backend share engine is the same (DocumentAccessGrant).
 */
export default function DocumentShareModal({
  isOpen,
  onClose,
  shareableType,
  shareableId,
  name,
  onChanged,
  allowClients = true,
  permissions,
  description,
}) {
  const { t } = useTranslation('portal');
  const perms = permissions || [
    { value: 'view', label: t('docs.permView') },
    { value: 'edit', label: t('docs.permEdit') },
    { value: 'manage', label: t('docs.permManage') },
  ];
  const kindLabel = (type) => t(KINDS[type].labelKey);
  const [grants, setGrants] = useState({ users: [], departments: [], clients: [] });
  const [employees, setEmployees] = useState([]);
  const [clients, setClients] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirm, ConfirmDialogEl] = useConfirm();

  useAutoDismiss(error, setError, 6000);

  // The single "add" picker: a composite "type:id" value + a permission.
  const [pickValue, setPickValue] = useState('');
  const [pickPerm, setPickPerm] = useState('view');

  const load = useCallback(async () => {
    if (!shareableId) return;
    setLoading(true);
    setError(null);
    try {
      const [g, emp, dep, cliRows] = await Promise.all([
        documentShareService.getGrants(shareableType, shareableId),
        // Page through EVERY internal user — the default page size is 15, which
        // silently hid older teammates from the picker in larger orgs.
        fetchAllPages(employeeService.getCrmAssignable, { sort_by: 'name', sort_order: 'asc' }),
        documentShareService.listDepartments(),
        // Page through every client (the API caps per_page at 100).
        allowClients ? fetchAllPages(clientService.getAll) : Promise.resolve(null),
      ]);
      const data = g.data?.data ?? {};
      setGrants({ users: data.users ?? [], departments: data.departments ?? [], clients: data.clients ?? [] });
      setEmployees(Array.isArray(emp) ? emp : pick(emp));
      setDepartments(dep.data?.data ?? []);
      setClients(allowClients && cliRows ? cliRows : []);
    } catch (err) {
      setError(err.message || t('docs.loadSharingFailed'));
    } finally {
      setLoading(false);
    }
  }, [shareableType, shareableId, allowClients]);

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen, load]);

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message || t('docs.actionFailed'));
    } finally {
      setBusy(false);
    }
  };

  const grantTo = (granteeType, granteeId, permission) => run(() => documentShareService.grant({
    shareable_type: shareableType,
    shareable_id: shareableId,
    grantee_type: granteeType,
    grantee_id: Number(granteeId),
    permission,
  }));

  const revoke = async (row) => {
    const ok = await confirm({
      title: t('docs.removeAccessTitle'),
      message: row.name ? t('docs.removeAccessMessage', { name: row.name }) : t('docs.removeAccessMessageFallback'),
      confirmLabel: t('common:actions.remove'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    run(() => documentShareService.revoke(shareableType, shareableId, row.type, row.id));
  };

  // Everyone/everything currently with access, ordered Employees → Departments → Clients.
  const accessRows = useMemo(() => [
    ...grants.users.map((x) => ({ ...x, type: 'user' })),
    ...grants.departments.map((x) => ({ ...x, type: 'department' })),
    ...grants.clients.map((x) => ({ ...x, type: 'client' })),
  ], [grants]);

  // Combined "add" options — exclude anyone already granted (by type:id).
  const addOptions = useMemo(() => {
    const granted = new Set(accessRows.map((r) => `${r.type}:${r.id}`));
    const out = [{ value: '', label: allowClients ? t('docs.addPeopleClients') : t('docs.addPeopleNoClients') }];
    const push = (items, type, toLabel) => items.forEach((it) => {
      const key = `${type}:${it.id}`;
      if (!granted.has(key)) out.push({ value: key, label: `${toLabel(it)} — ${kindLabel(type)}` });
    });
    push(employees, 'user', (e) => (e.email ? `${e.name} (${e.email})` : e.name));
    push(departments, 'department', (d) => d.name);
    push(clients, 'client', (c) => (c.email ? `${c.name} (${c.email})` : c.name));
    return out;
  }, [employees, departments, clients, accessRows, allowClients]);

  const handleAdd = () => {
    if (!pickValue) return;
    const [granteeType, granteeId] = pickValue.split(':');
    grantTo(granteeType, granteeId, pickPerm).then(() => setPickValue(''));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('docs.shareTitle', { name: name || '' })}
      size="lg"
      footer={<Button variant="secondary" onClick={onClose}>{t('common:actions.done')}</Button>}
    >
      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {loading ? (
        <LoadingState message={t('common:actions.loading')} className="py-8" spinnerClassName="h-8 w-8" />
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-slate-500">
            {description || (
              <>
                {shareableType === 'folder' ? t('docs.shareIntroFolder') : t('docs.shareIntroDocument')}
              </>
            )}
          </p>

          {/* One combined picker to add anyone */}
          <div className="flex items-end gap-2">
            <Select
              id="share-add"
              label={t('docs.addLabel')}
              searchable
              options={addOptions}
              value={pickValue}
              onChange={(e) => setPickValue(e.target.value)}
              className="flex-1"
            />
            <Select
              id="share-add-perm"
              label={t('docs.accessLabel')}
              options={perms}
              value={pickPerm}
              onChange={(e) => setPickPerm(e.target.value)}
              className="w-32"
            />
            <Button onClick={handleAdd} disabled={busy || !pickValue}>{t('common:actions.add')}</Button>
          </div>

          {/* Everyone with access */}
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">{t('docs.whoHasAccess')}</h3>
            {accessRows.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-400">
                {t('docs.noAccessYet')}
              </p>
            ) : (
              <div className="space-y-2">
                {accessRows.map((row) => (
                  <div key={`${row.type}:${row.id}`} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                    <Badge color={KINDS[row.type].badge}>{kindLabel(row.type)}</Badge>
                    <div className="min-w-0 flex-1 truncate text-sm">
                      <span className="font-medium text-slate-800">{row.name}</span>
                      {row.email && <span className="text-slate-400"> · {row.email}</span>}
                    </div>
                    <Select
                      id={`perm-${row.type}-${row.id}`}
                      options={perms}
                      value={row.permission}
                      onChange={(e) => grantTo(row.type, row.id, e.target.value)}
                      className="w-32"
                      disabled={busy}
                    />
                    <button
                      type="button"
                      onClick={() => revoke(row)}
                      disabled={busy}
                      className="text-sm text-red-500 hover:text-red-700 disabled:opacity-50"
                    >
                      {t('common:actions.remove')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      <ConfirmDialogEl />
    </Modal>
  );
}
